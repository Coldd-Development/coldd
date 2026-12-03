// supabase/functions/_shared/finance_sync.ts
//
// Feeds Finances (v2) with two things it cannot get from the sales tables:
//   1. rates:  the RBA's daily USD/AUD rate (table F11.1) into fin_fx_rates. The RBA
//              quotes US$ per A$1; we store A$ per US$1. Frankfurter (ECB) fills in only
//              if the RBA file cannot be read.
//   2. stripe: every Stripe balance transaction (charges, refunds, fees, payouts) with the
//              charge's card and billing country, into fin_stripe_txns, and every Stripe
//              payout into fin_payouts (source 'stripe'), each payout's covers_to = the
//              newest transaction it paid out. Read-only against Stripe.
// Runs inside mailbox-poll (action fin_sync, cron finance-sync hourly): the project is at
// its edge function limit.

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

const RBA_CSV = "https://www.rba.gov.au/statistics/tables/csv/f11.1-data.csv";
const FROM_DAY = "2026-06-01";
const BUDGET_MS = 110000;
const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
function rbaDay(s: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const mm = MONTHS[m[2].toLowerCase()];
  return mm ? `${m[3]}-${mm}-${m[1].padStart(2, "0")}` : null;
}

// deno-lint-ignore no-explicit-any
async function syncRates(admin: any) {
  const rows: Obj[] = [];
  try {
    const res = await fetch(RBA_CSV, { headers: { "User-Agent": "Mozilla/5.0 (finance-sync)" } });
    if (!res.ok) throw new Error(`RBA ${res.status}`);
    const lines = (await res.text()).split(/\r?\n/);
    let col = -1;
    for (const line of lines) {
      const cells = line.split(",");
      if (cells[0] === "Series ID") { col = cells.indexOf("FXRUSD"); continue; }
      if (col < 0) continue;
      const day = rbaDay(cells[0] || "");
      const v = Number(cells[col]);
      if (day && day >= FROM_DAY && v > 0) rows.push({ day, usd_aud: +(1 / v).toFixed(6), source: "RBA F11.1" });
    }
    if (col < 0) throw new Error("RBA file had no FXRUSD column");
  } catch (e) {
    // Fallback: ECB reference rates through Frankfurter, only for days the RBA did not give us.
    const today = new Date().toISOString().slice(0, 10);
    const r = await fetch(`https://api.frankfurter.dev/v1/${FROM_DAY}..${today}?base=USD&symbols=AUD`);
    const d = await r.json();
    for (const [day, v] of Object.entries(d?.rates || {})) {
      const aud = Number((v as Obj).AUD);
      if (aud > 0) rows.push({ day, usd_aud: aud, source: "ECB (Frankfurter)" });
    }
    if (!rows.length) throw e;
  }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from("fin_fx_rates").upsert(rows.slice(i, i + 500), { onConflict: "day" });
    if (error) throw error;
  }
  return rows.length;
}

async function stripe(path: string, key: string): Promise<Obj> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch("https://api.stripe.com/v1/" + path, { headers: { Authorization: `Bearer ${key}` } });
    if (res.status === 429) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    const d = await res.json();
    if (!res.ok) throw new Error(`Stripe ${res.status}: ${d?.error?.message || "error"}`);
    return d;
  }
  throw new Error("Stripe rate limit");
}

const cents = (v: unknown) => Math.round(Number(v || 0)) / 100;

function txnRow(bt: Obj): Obj {
  const src: Obj = typeof bt.source === "object" && bt.source ? bt.source : {};
  const isCharge = src.object === "charge";
  const card: Obj = src.payment_method_details?.card || {};
  return {
    id: bt.id,
    created: new Date(bt.created * 1000).toISOString(),
    type: bt.type,
    amount: cents(bt.amount),
    fee: cents(bt.fee),
    net: cents(bt.net),
    currency: String(bt.currency || "").toUpperCase(),
    exchange_rate: bt.exchange_rate ?? null,
    source_id: typeof bt.source === "string" ? bt.source : (src.id ?? null),
    charge_amount: isCharge ? cents(src.amount) : null,
    charge_currency: isCharge ? String(src.currency || "").toUpperCase() : null,
    card_country: isCharge ? (card.country ?? null) : null,
    billing_country: isCharge ? (src.billing_details?.address?.country ?? null) : null,
    description: (isCharge ? (src.description || bt.description) : bt.description) ?? null,
    statement: isCharge ? (src.calculated_statement_descriptor ?? null) : null,
    application: isCharge ? (src.application ?? null) : null,
    payment_intent: isCharge ? (src.payment_intent ?? null) : null,
    synced_at: new Date().toISOString(),
  };
}

// deno-lint-ignore no-explicit-any
async function syncStripe(admin: any, key: string, deadline: number) {
  const { data: st } = await admin.from("fin_sync_state").select("*").eq("id", "stripe").maybeSingle();
  // Re-read the last 3 days every run (refunds, late fees); first run starts at FROM_DAY.
  const since = st?.cursor ? Math.max(0, Number(st.cursor) - 3 * 86400) : Math.floor(new Date(FROM_DAY + "T00:00:00Z").getTime() / 1000);
  let after: string | null = null, saved = 0, newest = Number(st?.cursor || 0);
  while (Date.now() < deadline) {
    const q = `balance_transactions?limit=100&created[gte]=${since}&expand[]=data.source` + (after ? `&starting_after=${after}` : "");
    const d = await stripe(q, key);
    const rows = (d.data || []).map(txnRow);
    if (rows.length) {
      const { error } = await admin.from("fin_stripe_txns").upsert(rows, { onConflict: "id" });
      if (error) throw error;
      saved += rows.length;
      for (const bt of d.data) newest = Math.max(newest, Number(bt.created));
    }
    if (!d.has_more || !d.data.length) break;
    after = d.data[d.data.length - 1].id;
  }

  // Payouts: every one from FROM_DAY, and which transactions each one paid out.
  let pAfter: string | null = null, payouts = 0;
  const fromTs = Math.floor(new Date(FROM_DAY + "T00:00:00Z").getTime() / 1000);
  while (Date.now() < deadline) {
    const d = await stripe(`payouts?limit=100&created[gte]=${fromTs}` + (pAfter ? `&starting_after=${pAfter}` : ""), key);
    for (const po of d.data || []) {
      if (Date.now() >= deadline) break;
      const { data: known } = await admin.from("fin_payouts").select("id, covers_from, covers_to, landed_aud").eq("source", "stripe").eq("external_id", po.id).maybeSingle();
      let coversTo: string | null = known?.covers_to ?? null, coversFrom: string | null = known?.covers_from ?? null;
      if (!coversTo && po.status === "paid") {
        // Link this payout's transactions (automatic payouts only list their own).
        let tAfter: string | null = null, maxTs = 0, minTs = 0;
        const ids: string[] = [];
        while (Date.now() < deadline) {
          const t = await stripe(`balance_transactions?limit=100&payout=${po.id}` + (tAfter ? `&starting_after=${tAfter}` : ""), key);
          for (const bt of t.data || []) {
            if (bt.type === "payout") continue;
            ids.push(bt.id); maxTs = Math.max(maxTs, Number(bt.created)); minTs = minTs ? Math.min(minTs, Number(bt.created)) : Number(bt.created);
          }
          if (!t.has_more || !t.data.length) break;
          tAfter = t.data[t.data.length - 1].id;
        }
        if (ids.length) await admin.from("fin_stripe_txns").update({ payout_id: po.id }).in("id", ids);
        const sydney = (ts: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(ts * 1000));
        if (maxTs) coversTo = sydney(maxTs);
        if (minTs && !coversFrom) coversFrom = sydney(minTs);
      }
      const arrival = new Date(po.arrival_date * 1000).toISOString().slice(0, 10);
      const row: Obj = {
        source: "stripe", external_id: po.id, paid_on: arrival, sent_on: new Date(po.created * 1000).toISOString().slice(0, 10),
        sent_amount: cents(po.amount), sent_currency: String(po.currency || "").toUpperCase(),
        landed_aud: String(po.currency).toLowerCase() === "aud" && po.status === "paid" ? cents(po.amount) : (known?.landed_aud ?? null),
        covers_from: coversFrom, covers_to: coversTo, origin: "stripe-sync",
        ...(po.status === "paid" ? {} : { note: `Stripe status: ${po.status}` }),
        updated_at: new Date().toISOString(),
      };
      const { error } = await admin.from("fin_payouts").upsert(row, { onConflict: "source,external_id" });
      if (error) throw error;
      payouts++;
    }
    if (!d.has_more || !(d.data || []).length) break;
    pAfter = d.data[d.data.length - 1].id;
  }
  await admin.from("fin_sync_state").upsert({ id: "stripe", cursor: String(newest || since), last_run_at: new Date().toISOString(), last_ok_at: new Date().toISOString(), last_error: null });
  return { saved, payouts };
}

// deno-lint-ignore no-explicit-any
export async function runFinanceSync(admin: any, want = "all"): Promise<Obj> {
  const deadline = Date.now() + BUDGET_MS;
  const out: Obj = { ok: true };
  if (want === "all" || want === "rates") {
    try { out.rates = await syncRates(admin); } catch (e) { out.rates_error = String((e as Error).message || e); }
  }
  if (want === "all" || want === "stripe") {
    const key = Deno.env.get("STRIPE_SECRET_KEY");
    if (!key) out.stripe_error = "STRIPE_SECRET_KEY not set";
    else {
      try { out.stripe = await syncStripe(admin, key, deadline); }
      catch (e) {
        out.stripe_error = String((e as Error).message || e);
        await admin.from("fin_sync_state").upsert({ id: "stripe", last_run_at: new Date().toISOString(), last_error: out.stripe_error });
      }
    }
  }
  return out;
}
