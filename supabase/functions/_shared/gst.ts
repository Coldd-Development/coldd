// supabase/functions/_shared/gst.ts
//
// Australian GST for coldd.dev orders (2026-12-02).
//
// Prices are GST-inclusive and never change at checkout. For an Australian buyer the GST
// is 1/11 of what they actually paid (after coupons and store credit); overseas buyers are
// a GST-free export; Robux orders are out of scope (all GST columns stay null).
//
// Country, from up to four sources:
//   declared  the country picked at checkout (orders.declared_country, required)
//   card      the card's issuing country (Stripe payment_method_details.card.country)
//   billing   the billing address country (Stripe billing_details; Afterpay/Zip are AU)
//   paypal    the PayPal payer's address country
// gst_applies is true when ANY source is AU, or when no source has a country at all.
// buyer_country is AU in that case, otherwise the gateway's country (card, billing,
// paypal), otherwise the declared one; country_source says which one was used.
//
// total_aud comes from the gateway's own conversion where there is one (Stripe balance
// transaction, PayPal seller_receivable_breakdown), otherwise a daily ECB rate (fx_daily).
// gst_aud = round(total_aud / 11, 2) when gst_applies and the order was paid on or after
// gst_settings.gst_start_date (Sydney date), else 0.

// deno-lint-ignore-file no-explicit-any
type Admin = any;

// ISO 3166-1 alpha-2, officially assigned codes.
const ISO = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW";
export const ISO_COUNTRIES = new Set(ISO.split(" "));

export function cleanCountry(v: unknown): string | null {
  const c = String(v ?? "").trim().toUpperCase();
  return ISO_COUNTRIES.has(c) ? c : null;
}

export type CountrySource = "card" | "billing" | "paypal" | "declared";
export type CountryEvidence = { declared?: unknown; card?: unknown; billing?: unknown; paypal?: unknown };
export type CountryDecision = {
  evidence_country: string | null;
  buyer_country: string | null;
  country_source: CountrySource | null;
  gst_applies: boolean;
};

export function decideCountry(e: CountryEvidence): CountryDecision {
  const order: Array<[CountrySource, string | null]> = [
    ["card", cleanCountry(e.card)],
    ["billing", cleanCountry(e.billing)],
    ["paypal", cleanCountry(e.paypal)],
    ["declared", cleanCountry(e.declared)],
  ];
  const known = order.filter(([, c]) => !!c) as Array<[CountrySource, string]>;
  const evidence = known.find(([s]) => s !== "declared")?.[1] ?? null;
  if (!known.length) return { evidence_country: null, buyer_country: null, country_source: null, gst_applies: true };
  const au = known.find(([, c]) => c === "AU");
  const [source, country] = au ?? known[0];
  return { evidence_country: evidence, buyer_country: country, country_source: source, gst_applies: !!au };
}

// The calendar day in Sydney (GST periods are Australian dates).
export function sydneyDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function gstAmount(totalAud: number | null, applies: boolean, paidAt: Date, startDate: string | null): number {
  if (!applies || !startDate || !(Number(totalAud) > 0)) return 0;
  if (sydneyDay(paidAt) < startDate) return 0;
  return round2(Number(totalAud) / 11);
}

export async function gstSettings(admin: Admin): Promise<{ gst_start_date: string | null; abn: string | null }> {
  const { data } = await admin.from("gst_settings").select("gst_start_date, abn").eq("id", 1).maybeSingle();
  return { gst_start_date: data?.gst_start_date ?? null, abn: data?.abn ?? null };
}

// AUD per 1 unit of `currency` on that day (ECB via Frankfurter), cached in fx_daily.
export async function audRate(admin: Admin, currency: string, when: Date): Promise<{ rate: number; source: string }> {
  const cur = currency.toUpperCase();
  if (cur === "AUD") return { rate: 1, source: "aud" };
  const day = when.toISOString().slice(0, 10);
  const { data: cached } = await admin.from("fx_daily").select("rate, source").eq("day", day).eq("base", cur).eq("quote", "AUD").maybeSingle();
  if (cached?.rate) return { rate: Number(cached.rate), source: String(cached.source) };
  const today = new Date().toISOString().slice(0, 10);
  const res = await fetch(`https://api.frankfurter.app/${day >= today ? "latest" : day}?from=${encodeURIComponent(cur)}&to=AUD`);
  if (!res.ok) throw new Error(`No ${cur}/AUD rate for ${day}.`);
  const d = await res.json();
  const rate = Number(d?.rates?.AUD);
  if (!(rate > 0)) throw new Error(`Bad ${cur}/AUD rate for ${day}.`);
  const source = "ecb_daily:" + String(d?.date || day);
  await admin.from("fx_daily").upsert({ day, base: cur, quote: "AUD", rate, source }, { onConflict: "day,base,quote" });
  return { rate, source };
}

export type GatewayMoney = { totalAud: number; fxRate: number; fxSource: string };

// Works out and saves the order's country and GST columns. `money` is the gateway's own AUD
// figure when it has one; otherwise the paid amount (total_usd - store credit) is converted
// at the day's rate. Never throws: a failure is logged and the order keeps its other data.
// `opts.settings` replaces gst_settings for one call (the self-test); payments never pass it.
export async function applyOrderGst(admin: Admin, orderId: string, evidence: Omit<CountryEvidence, "declared">, money?: GatewayMoney | null, opts?: { settings?: { gst_start_date: string | null; abn: string | null } }) {
  try {
    const { data: o } = await admin.from("orders")
      .select("id, status, payment_provider, total_usd, total_robux, store_credit_applied, declared_country, paid_at, created_at")
      .eq("id", orderId).maybeSingle();
    if (!o) return null;
    if (o.payment_provider === "robux" || (Number(o.total_robux) > 0 && !(Number(o.total_usd) > 0))) {
      await admin.from("orders").update({ gst_applies: null, gst_aud: null, total_aud: null, fx_rate_aud: null, fx_source: null }).eq("id", orderId);
      return null;
    }
    const decision = decideCountry({ ...evidence, declared: o.declared_country });
    const paidAt = new Date(o.paid_at || o.created_at || Date.now());
    let totalAud: number, fxRate: number | null, fxSource: string | null;
    if (money && Number.isFinite(money.totalAud)) {
      totalAud = round2(money.totalAud); fxRate = money.fxRate; fxSource = money.fxSource;
    } else {
      const paidUsd = Math.max(0, round2((Number(o.total_usd) || 0) - (Number(o.store_credit_applied) || 0)));
      if (paidUsd > 0) {
        const fx = await audRate(admin, "USD", paidAt);
        totalAud = round2(paidUsd * fx.rate); fxRate = fx.rate; fxSource = fx.source;
      } else { totalAud = 0; fxRate = null; fxSource = null; }
    }
    const settings = opts?.settings ?? await gstSettings(admin);
    const gst = gstAmount(totalAud, decision.gst_applies, paidAt, settings.gst_start_date);
    const patch = { ...decision, total_aud: totalAud, fx_rate_aud: fxRate, fx_source: fxSource, gst_aud: gst };
    const { error } = await admin.from("orders").update(patch).eq("id", orderId);
    if (error) throw error;
    return patch;
  } catch (e) {
    console.error("[gst] could not apply GST to order", orderId, (e as Error).message);
    return null;
  }
}

// A refund takes the GST back in the period it happened: a negative adjustment in
// proportion to how much of the order was refunded. external_id (the refund id) keeps a
// replayed webhook or a second path for the same refund from counting it twice.
export async function recordGstRefund(admin: Admin, opts: { orderId: string; externalId: string | null; source: "stripe" | "paypal" | "admin" | "store_credit"; refundAud?: number | null; refundedAt?: Date }) {
  try {
    const { data: o } = await admin.from("orders").select("gst_aud, total_aud").eq("id", opts.orderId).maybeSingle();
    const gst = Number(o?.gst_aud) || 0;
    const total = Number(o?.total_aud) || 0;
    if (!(gst > 0) || !(total > 0)) return null;
    const refundAud = opts.refundAud != null && Number.isFinite(Number(opts.refundAud)) ? Math.min(total, Math.abs(Number(opts.refundAud))) : total;
    const adj = -round2(gst * (refundAud / total));
    if (adj === 0) return null;
    const row = {
      order_id: opts.orderId, external_id: opts.externalId, source: opts.source,
      refund_aud: round2(refundAud), gst_aud: adj, refunded_at: (opts.refundedAt ?? new Date()).toISOString(),
    };
    const q = opts.externalId
      ? admin.from("gst_adjustments").upsert(row, { onConflict: "external_id", ignoreDuplicates: true })
      : admin.from("gst_adjustments").insert(row);
    const { error } = await q;
    if (error) throw error;
    return row;
  } catch (e) {
    console.error("[gst] could not record refund adjustment", opts.orderId, (e as Error).message);
    return null;
  }
}

// What a receipt says about tax: a tax invoice with the ABN for an Australian buyer, a
// GST-free export line for anyone else, nothing for Robux or before GST starts.
export type ReceiptTax = { kind: "tax_invoice"; abn: string | null; gstAud: number } | { kind: "export" } | null;
export function receiptTax(order: { gst_applies?: boolean | null; gst_aud?: number | null; total_aud?: number | null; buyer_country?: string | null; payment_provider?: string | null; paid_at?: string | null; created_at?: string | null }, settings: { gst_start_date: string | null; abn: string | null }): ReceiptTax {
  if (order.payment_provider === "robux" || order.gst_applies == null) return null;
  // A free order (nothing paid) is not a taxable sale: no tax invoice, no export line.
  if (order.total_aud != null && !(Number(order.total_aud) > 0)) return null;
  if (!settings.gst_start_date) return null;
  const paidDay = sydneyDay(new Date(order.paid_at || order.created_at || Date.now()));
  if (paidDay < settings.gst_start_date) return null;
  if (order.gst_applies) return { kind: "tax_invoice", abn: settings.abn, gstAud: Number(order.gst_aud) || 0 };
  return { kind: "export" };
}

export function formatAbn(abn: string | null): string {
  const d = String(abn || "").replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : d;
}
