// ClearlyDev vendor dashboard sync, run by sales-mail-poll every 5 minutes.
//
// ClearlyDev has no working vendor API key (its Settings > API and Webhooks pages are
// placeholders), so this reads the same endpoints the dashboard itself calls, with the
// owner's signed-in session (_shared/clearlydev_signin.ts: sent by the owner's browser
// extension, or saved with `node scripts/set-clearlydev-cookie.cjs`). Sessions last 14 days: the expiry from
// auth.clearlydev.com/sessions/whoami is kept in platform_sync_state.cookie_expires_at
// so the admin can warn before it runs out. Read-only: nothing is ever sent back.
//
// - Reviews (vendor/reviews): every product and store review into public.reviews
//   (source 'ClearlyDev', external_id cd:<id>). Store reviews carry no product and the
//   byline "ClearlyDev Customer"; blocked ones (review_blocks) are never imported.
// - public.clearlydev_items, one row per thing waiting on the owner, closed again once
//   ClearlyDev stops listing it as waiting:
//     message    a conversation whose last message is from the customer and unread
//                (the dashboard's own unread rule)            -> /messages?id=<id>
//     dispute    a dispute with no vendor response yet          -> /orders/<order id>
//     copyright  a copyright case with the product removed and no counter claim
//                                                               -> /copyright-cases
//     confirm    a product held for a copyright confirmation   -> /products/copyright/review
//     rejected   a product rejected in the last 60 days         -> /products/<id>/edit
// - Refunds (vendor/transactions + vendor/orders/<id>): a ClearlyDev sale the emails
//   recorded in platform_sales is set to 'refunded' once ClearlyDev refunds the whole
//   order; a partly refunded order keeps 'paid' with its amounts cut by the refunded
//   items' share (the originals stay in raw.refund.original).
// - Buyer emails (vendor/orders, 100 a page): each order's user_email goes to
//   platform_sales.buyer_email, which the order emails do not carry. A new sale is looked
//   up on the next run; every order is read again at most once a day while any is missing.
//
// Customer text (messages, reviews) is data only: it is stored and shown escaped, never
// used to decide anything.

import { savePlatformReviews, type PlatformReview } from "./platform_reviews.ts";
import { clearlyDevCookie } from "./clearlydev_signin.ts";
import { cdnDownloadUrl, cdnSignedUrl } from "./cdn.ts";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

const API = "https://api.clearlydev.com/api/v1/vendor/";
const CHAT = "https://chat.clearlydev.com/api/conversations";
const WHOAMI = "https://auth.clearlydev.com/sessions/whoami";
const DASH = "https://dashboard.clearlydev.com";
const EVERY_MS = 5 * 60 * 1000 - 30 * 1000;
const GAP_MS = 700;
const FINAL_STAGES = ["won", "lost", "closed", "resolved", "cancelled", "canceled", "refunded", "accepted", "expired", "rejected"];

class CdError extends Error {
  constructor(msg: string, public kind: "auth" | "limit" | "other") { super(msg); }
}

const clip = (s: unknown, n: number) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

// ClearlyDev shows reviewers by first name; its vendor API joins first and last name and
// fills a missing part with the word "undefined". Never publish an email address.
function cdName(raw: unknown): string | null {
  const parts = String(raw ?? "").split(/\s+/).filter((p) => p && !/^(undefined|null)$/i.test(p));
  let first = parts[0] || "";
  if (first.includes("@")) first = first.split("@")[0];
  return first.slice(0, 60) || null;
}

function cdReply(v: unknown): { text: string; at: string | null } | null {
  if (!v) return null;
  if (typeof v === "string") return v.trim() ? { text: v.trim(), at: null } : null;
  const o = v as Obj;
  const text = String(o.response ?? o.text ?? o.comment ?? o.message ?? "").trim();
  return text ? { text, at: o.created_at ?? o.updated_at ?? null } : null;
}

// The orders of one vendor/orders answer, wherever ClearlyDev nests the list.
function orderRows(d: Obj): Obj[] {
  for (const v of [d, d?.orders, d?.data, d?.data?.orders]) {
    if (Array.isArray(v) && (!v.length || v[0]?.order_id != null)) return v as Obj[];
  }
  return [];
}

// Saves the buyer's email on ClearlyDev sales that miss it. `full` reads every order, else
// only the newest two pages, and only when a sale of the last 3 days has none yet.
export async function fillClearlyDevEmails(admin: Obj, get: (url: string) => Promise<Obj>, full: boolean): Promise<Obj> {
  const missing = async () => {
    const { data, count, error } = await admin.from("platform_sales").select("sold_at", { count: "exact" })
      .eq("platform", "clearlydev").is("buyer_email", null).order("sold_at", { ascending: false }).limit(1);
    if (error) throw new Error("count missing emails: " + error.message);
    return { n: Number(count) || 0, newest: data?.[0]?.sold_at ? Date.parse(data[0].sold_at) : 0 };
  };
  const before = await missing();
  if (!before.n) return { missing: 0 };
  if (!full && before.newest < Date.now() - 3 * 86400000) return { missing: before.n, skipped: true };
  const sum = { pages: 0, orders: 0, with_email: 0, known: 0, filled: 0, same: 0, different: 0 };
  // Orders ClearlyDev lists that are not in our sales, counted by status and paid or free.
  const notInSales: Record<string, { n: number; from: string; to: string }> = {};
  const seen = new Set<string>();
  for (let page = 1; page <= (full ? 40 : 2); page++) {
    const d = await get(API + `orders?page=${page}&limit=100`);
    const rows = orderRows(d).filter((r) => !seen.has(String(r.order_id)));
    if (!rows.length) {
      if (page === 1) throw new Error("ClearlyDev orders came back empty or in a new shape: " + clip(Object.keys(d || {}).join(", "), 120));
      break;
    }
    rows.forEach((r) => seen.add(String(r.order_id)));
    const batch = rows.filter((r) => /@/.test(String(r.user_email || ""))).map((r) => ({ ref: String(r.order_id), email: String(r.user_email).slice(0, 254) }));
    sum.pages++; sum.orders += rows.length; sum.with_email += batch.length;
    if (batch.length) {
      const { data, error } = await admin.rpc("fill_platform_sale_emails", { p_platform: "clearlydev", p_rows: batch });
      if (error) throw new Error("save buyer emails: " + error.message);
      for (const k of ["known", "filled", "same", "different"] as const) sum[k] += Number(data?.[k]) || 0;
    }
    if (full) {
      const { data: have, error } = await admin.from("platform_sales").select("external_id").eq("platform", "clearlydev").in("external_id", rows.map((r) => String(r.order_id)));
      if (error) throw new Error("compare orders: " + error.message);
      const ours = new Set(((have || []) as Obj[]).map((r) => String(r.external_id)));
      for (const r of rows) {
        if (ours.has(String(r.order_id))) continue;
        const key = clip(r.status || "unknown", 20) + (Number(r.vendor_amount) > 0 ? " paid" : " free"), day = String(r.created_at || "").slice(0, 10);
        const g = notInSales[key] ||= { n: 0, from: day, to: day };
        g.n++; if (day < g.from) g.from = day; if (day > g.to) g.to = day;
      }
    }
  }
  return { ...sum, ...(full ? { not_in_sales: notInSales } : {}), full, missing: (await missing()).n };
}

export async function syncClearlyDevDashboard(admin: Obj, opts: { force?: boolean } = {}): Promise<Obj> {
  const started = new Date();
  // One run per 5 minutes: the conditional update claims the timer, so overlapping
  // cron runs never both read the dashboard.
  const cutoff = new Date(started.getTime() - (opts.force ? 0 : EVERY_MS)).toISOString();
  const claim = await admin.from("platform_sync_state")
    .update({ last_run_at: started.toISOString(), updated_at: started.toISOString() })
    .eq("platform", "clearlydev-dash")
    .or(`last_run_at.is.null,last_run_at.lt."${cutoff}"`)
    .select("cookie_ok, refunds_checked_at, info");
  if (claim.error) throw new Error("claim clearlydev-dash: " + claim.error.message);
  if (!claim.data?.length) return { skipped: true };
  const prevOk = claim.data[0].cookie_ok as boolean | null;
  const prevRefundsAt = claim.data[0].refunds_checked_at as string | null;
  let refundsCheckedAt: string | null = null;
  const info = (claim.data[0].info || {}) as Obj;
  let emailsFullAt: string | null = null;

  async function saveState(patch: Obj) {
    const { error } = await admin.from("platform_sync_state").update({ updated_at: new Date().toISOString(), ...patch }).eq("platform", "clearlydev-dash");
    if (error) throw new Error("save clearlydev-dash state: " + error.message);
  }

  const cookie = await clearlyDevCookie();
  if (!cookie) {
    await saveState({ last_error: "No ClearlyDev sign-in saved", cookie_ok: null });
    // A forced run still says whether ClearlyDev answers this server at all (a JSON 401
    // means reachable; an HTML 403 is Cloudflare's bot check).
    if (!opts.force) return { configured: false };
    const probe = await fetch(WHOAMI, { headers: { Accept: "application/json", Origin: DASH, "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" } })
      .then(async (r) => ({ status: r.status, type: r.headers.get("content-type"), body: clip(await r.text(), 60) }), (e) => ({ error: (e as Error).message }));
    return { configured: false, probe };
  }

  let last = 0;
  async function get(url: string): Promise<Obj> {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await fetch(url, {
      headers: {
        Cookie: cookie, Accept: "application/json",
        Origin: DASH, Referer: DASH + "/",
        "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)",
      },
    });
    const host = new URL(url).host;
    if (res.status === 401 || res.status === 403) throw new CdError(`ClearlyDev rejected the sign-in (${res.status} from ${host})`, "auth");
    if (res.status === 429) throw new CdError(`ClearlyDev asked us to slow down (429, Retry-After ${res.headers.get("retry-after") || "?"})`, "limit");
    const text = await res.text();
    if (!res.ok) throw new CdError(`${host} answered ${res.status}: ${clip(text, 120)}`, "other");
    try { return JSON.parse(text); } catch (_) { throw new CdError(`${host} did not answer JSON (likely a bot check): ${clip(text, 80)}`, "other"); }
  }

  const summary: Obj = { reviews: null, refunds: null, emails: null, open: {} as Record<string, number>, closed: 0, opened: 0 };
  const items: Obj[] = [];
  const done = new Set<string>();
  // Unknown until whoami answers: a run cut short by a rate limit keeps the last verdict.
  let error = "", cookieOk: boolean | null = prevOk, expires: string | null = null;

  try {
    const who = await get(WHOAMI);
    if (who?.active === false) throw new CdError("ClearlyDev says the session is no longer active", "auth");
    expires = who?.expires_at ?? null;
    cookieOk = true;

    // Messages: the dashboard counts a conversation as unread when its last message was
    // sent TO the vendor and has no readAt.
    const convs = await get(CHAT);
    if (!Array.isArray(convs)) throw new CdError("Unexpected conversations answer", "other");
    // Our chat id is the sign-in's identity id. A buyer can be a vendor too, so never pick
    // "us" by participant type. Fallback: the one id that is in every conversation.
    const inConvs = new Map<string, number>();
    for (const c of convs as Obj[]) for (const id of new Set(((c.participants || []) as Obj[]).map((p) => String(p.id)))) inConvs.set(id, (inConvs.get(id) || 0) + 1);
    let myId = String(who?.identity?.id || "");
    if (!inConvs.has(myId)) {
      const top = [...inConvs.entries()].sort((a, b) => b[1] - a[1]);
      myId = convs.length > 1 && top.length && top[0][1] === convs.length && (top.length < 2 || top[1][1] < top[0][1]) ? top[0][0] : "";
    }
    for (const c of (myId ? convs : []) as Obj[]) {
      const lm = c.lastMessage;
      if (!lm || lm.readAt || String(lm.recipientId) !== myId) continue;
      const them = ((c.participants || []) as Obj[]).find((p) => String(p.id) !== myId);
      const said = clip(lm.content, 90) || (lm.attachments?.length ? "Sent an attachment" : "");
      items.push({
        kind: "message", external_id: String(c._id), title: "Customer message",
        detail: clip([them?.name, said].filter(Boolean).join(": "), 300) || null,
        url: `${DASH}/messages?id=${encodeURIComponent(String(c._id))}`, event_at: lm.createdAt ?? c.updatedAt ?? null,
      });
    }
    if (myId || !convs.length) done.add("message");

    // Disputes, newest first: one with no vendor response that ClearlyDev has not
    // decided yet needs a reply (shown on the order's page in the dashboard).
    const dsp = await get(API + "disputes");
    for (const d of (dsp?.disputes || []) as Obj[]) {
      const stage = String(d.stage || "").toLowerCase();
      if (FINAL_STAGES.includes(stage) || d.accepted || String(d.vendor_description || "").trim()) continue;
      items.push({
        kind: "dispute", external_id: String(d.id), title: "Dispute response",
        detail: clip([d.product_name || d.bundle_slug, d.user_reason, d.price_at_purchase ? "$" + d.price_at_purchase : ""].filter(Boolean).join(" · "), 300) || null,
        url: `${DASH}/orders/${encodeURIComponent(String(d.order_id))}`, event_at: d.created_at ?? null,
      });
    }
    done.add("dispute");

    // Copyright cases: "Product Removed" (action_required) until a counter claim is in.
    const dm = await get(API + "dmca");
    for (const k of (dm?.cases || []) as Obj[]) {
      if (k.status !== "action_required" || k.counter_claim) continue;
      const by = k.respond_by ? "respond by " + new Date(k.respond_by).toISOString().slice(0, 10) : "";
      items.push({
        kind: "copyright", external_id: String(k.case_id ?? k.id ?? k.case_ref), title: "Copyright case",
        detail: clip([k.product_name, k.case_ref, by].filter(Boolean).join(" · "), 300) || null,
        url: `${DASH}/copyright-cases`, event_at: k.created_at ?? null,
      });
    }
    done.add("copyright");

    // Products ClearlyDev is holding: copyright confirmation, or rejected recently.
    const held = await get(API + "products?page=1&limit=50&status=copyright_confirmation");
    for (const p of (held?.products || []) as Obj[]) {
      items.push({
        kind: "confirm", external_id: String(p.product_id ?? p.bundle_id), title: "Copyright confirmation",
        detail: clip(p.name, 300) || null, url: `${DASH}/products/copyright/review`, event_at: p.updated_at ?? null,
      });
    }
    done.add("confirm");
    const rej = await get(API + "products?page=1&limit=50&status=rejected");
    for (const p of (rej?.products || []) as Obj[]) {
      const at = p.rejection_time || p.updated_at;
      if (at && Date.now() - new Date(at).getTime() > 60 * 86400000) continue;
      items.push({
        kind: "rejected", external_id: String(p.product_id ?? p.bundle_id), title: "Product rejected",
        detail: clip([p.name, p.rejection_reason].filter(Boolean).join(" · "), 300) || null,
        url: `${DASH}/products/${encodeURIComponent(String(p.product_id))}/edit`, event_at: at ?? null,
      });
    }
    done.add("rejected");

    // Refunds. ClearlyDev drops a refunded item's sale entry and adds a "refund" entry
    // (negative amount, the order id) dated when it was refunded, newest first. Read back
    // to the last check (all of it the first time); the order's own page then says which
    // items were refunded. Sales come from the emails: this only marks them.
    const sinceMs = prevRefundsAt ? Date.parse(prevRefundsAt) - 2 * 86400000 : 0;
    const refundTx = new Map<string, Set<string>>();
    for (let page = 1; page <= 40; page++) {
      const tx = await get(API + `transactions?page=${page}&limit=100`);
      const rows = (tx?.transactions || []) as Obj[];
      for (const t of rows) {
        if (String(t.type).toLowerCase() !== "refund" || !t.order_id) continue;
        const k = String(t.order_id);
        if (!refundTx.has(k)) refundTx.set(k, new Set());
        refundTx.get(k)!.add(String(t.id));
      }
      const oldest = rows.length ? Date.parse(rows[rows.length - 1].date) : 0;
      if (!tx?.meta?.hasNextPage || !rows.length || (sinceMs && oldest < sinceMs)) break;
    }
    const rf = { orders: refundTx.size, refunded: 0, partial: 0, notInSales: 0 };
    let rfDone = true;
    if (refundTx.size) {
      const { data: sales, error: sErr } = await admin.from("platform_sales")
        .select("id, external_id, status, amount, amount_usd, net_amount, net_usd, raw")
        .eq("platform", "clearlydev").in("external_id", [...refundTx.keys()]);
      if (sErr) throw new Error("read clearlydev sales: " + sErr.message);
      const byOrder = new Map(((sales || []) as Obj[]).map((r) => [String(r.external_id), r]));
      rf.notInSales = [...refundTx.keys()].filter((k) => !byOrder.has(k)).length;
      let looked = 0;
      for (const [order, txIds] of refundTx) {
        const sale = byOrder.get(order);
        if (!sale || sale.status === "refunded") continue;
        const prior = (sale.raw?.refund || null) as Obj | null;
        const seen = new Set<string>((prior?.tx || []) as string[]);
        if ([...txIds].every((id) => seen.has(id))) continue;
        if (looked >= 10) { rfDone = false; break; }
        looked++;
        const od = (await get(API + "orders/" + encodeURIComponent(order)))?.data;
        const all = (od?.items || []) as Obj[];
        const back = all.filter((i) => i.refunded);
        const full = String(od?.order?.status || "").toLowerCase() === "refunded" || (all.length > 0 && back.length === all.length);
        if (!full && !back.length) continue;
        const price = (i: Obj) => Number(i.price_at_purchase) || 0;
        // Item prices are dollars; order.total_amount is in cents, so the share comes from the items.
        const total = all.reduce((n, i) => n + price(i), 0);
        const backValue = back.reduce((n, i) => n + price(i), 0);
        const original = (prior?.original || { amount: sale.amount, amount_usd: sale.amount_usd, net_amount: sale.net_amount, net_usd: sale.net_usd }) as Obj;
        const refund = {
          at: back.map((i) => i.refund_timestamp).filter(Boolean).sort().pop() || new Date().toISOString(),
          amount: Math.round(backValue * 100) / 100, items: back.map((i) => clip(i.product_name || i.item_slug, 120)).filter(Boolean),
          dispute: back.some((i) => !!i.dispute), tx: [...new Set([...seen, ...txIds])], original,
        };
        const raw = { ...(sale.raw || {}), refund };
        const nowIso = new Date().toISOString();
        if (full) {
          const { error: uErr } = await admin.from("platform_sales").update({ status: "refunded", raw, updated_at: nowIso })
            .eq("id", sale.id).neq("status", "refunded");
          if (uErr) throw new Error("mark refunded: " + uErr.message);
          rf.refunded++;
        } else {
          const keep = total > 0 ? Math.max(0, (total - backValue) / total) : 1;
          const cut = (v: unknown) => v == null ? null : Math.round(Number(v) * keep * 10000) / 10000;
          const { error: uErr } = await admin.from("platform_sales").update({
            amount: cut(original.amount), amount_usd: cut(original.amount_usd),
            net_amount: cut(original.net_amount), net_usd: cut(original.net_usd), raw, updated_at: nowIso,
          }).eq("id", sale.id).eq("status", sale.status);
          if (uErr) throw new Error("mark part refund: " + uErr.message);
          rf.partial++;
        }
      }
    }
    summary.refunds = rf;
    if (rfDone) refundsCheckedAt = started.toISOString();

    // Reviews: product and store reviews, all pages.
    const list: PlatformReview[] = [];
    for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
      const rv = await get(API + `reviews?page=${page}&limit=100`);
      pages = Number(rv?.totalPages) || 1;
      for (const r of (rv?.reviews || []) as Obj[]) {
        if (!r?.review_id || r.flagged) continue;
        const store = r.review_type === "vendor" || !r.product_id;
        const reply = cdReply(r.store_response);
        const avatar = String(r.reviewer_avatar || "");
        // No name on ClearlyDev ("undefined undefined"): show it as a ClearlyDev customer.
        const name = cdName(r.reviewer_name);
        list.push({
          external_id: "cd:" + r.review_id, source: "ClearlyDev", store,
          byline: store && name ? "ClearlyDev Customer" : null,
          listing_name: store ? "" : String(r.product_name || ""), listing_ref: store ? "store" : String(r.product_id),
          stars: Number(r.rating) >= 1 && Number(r.rating) <= 5 ? Math.round(Number(r.rating)) : null, recommended: null,
          text: [r.title, r.comment].map((x) => String(x ?? "").trim()).filter(Boolean).join("\n\n"),
          user_name: name || "ClearlyDev Customer",
          avatar_url: /^https:\/\//.test(avatar) && !/placeholder/i.test(avatar) ? avatar : null,
          external_author: r.reviewer_id ? "cd:" + r.reviewer_id : null,
          reply: reply?.text ?? null, reply_at: reply?.at ?? null,
          created_at: r.created_at,
        });
      }
    }
    // Reviews older than a week arrive already seen, so the first import does not
    // raise the "New reviews needing a look" task for old ones.
    const weekAgo = Date.now() - 7 * 86400000;
    const old = list.filter((r) => new Date(r.created_at).getTime() < weekAgo);
    const fresh = list.filter((r) => new Date(r.created_at).getTime() >= weekAgo);
    const a = await savePlatformReviews(admin, old, { markSeen: true });
    const b = await savePlatformReviews(admin, fresh);
    summary.reviews = { read: list.length, added: a.added + b.added, updated: a.updated + b.updated, matched: a.matched + b.matched, unmatched: a.unmatched + b.unmatched };

    // Buyer emails, last: a problem here never holds up the parts above.
    const full = !!opts.force || !(Date.parse(info.emails_full_at || "") > started.getTime() - 86400000);
    summary.emails = await fillClearlyDevEmails(admin, get, full);
    if (full) emailsFullAt = started.toISOString();
  } catch (e) {
    error = (e as Error).message;
    if (e instanceof CdError && e.kind === "auth") cookieOk = false;
  }

  // Open items: upsert what is waiting now, close what no longer is (only for the kinds
  // that were read in full this run, so a failed request never closes anything).
  const now = new Date().toISOString();
  if (items.length) {
    const { data: before } = await admin.from("clearlydev_items").select("kind, external_id, open").in("kind", [...done]);
    const wasOpen = new Set(((before || []) as Obj[]).filter((r) => r.open).map((r) => r.kind + "|" + r.external_id));
    const { error: upErr } = await admin.from("clearlydev_items").upsert(
      items.map((i) => ({ ...i, open: true, closed_at: null, updated_at: now })), { onConflict: "kind,external_id" });
    if (upErr) error = error || "save items: " + upErr.message;
    summary.opened = items.filter((i) => !wasOpen.has(i.kind + "|" + i.external_id)).length;
  }
  for (const kind of done) {
    const keep = items.filter((i) => i.kind === kind).map((i) => i.external_id);
    summary.open[kind] = keep.length;
    let q = admin.from("clearlydev_items").update({ open: false, closed_at: now, updated_at: now }).eq("kind", kind).eq("open", true);
    if (keep.length) q = q.not("external_id", "in", `(${keep.map((k) => `"${k.replace(/"/g, "")}"`).join(",")})`);
    const { data: closed, error: clErr } = await q.select("external_id");
    if (clErr) error = error || "close items: " + clErr.message;
    summary.closed += (closed || []).length;
  }

  if (cookieOk === false && prevOk !== false) {
    const hook = Deno.env.get("ROBLOX_ALERT_WEBHOOK_URL");
    if (hook) await fetch(hook, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: ":warning: ClearlyDev dashboard sync: the saved sign-in stopped working. Sign in to dashboard.clearlydev.com, copy the cookie, then run `node scripts/set-clearlydev-cookie.cjs`." }),
    }).catch(() => {});
  }
  await saveState({
    cookie_ok: cookieOk, last_error: error || null, last_written: items.length,
    ...(expires ? { cookie_expires_at: expires } : {}),
    ...(refundsCheckedAt ? { refunds_checked_at: refundsCheckedAt } : {}),
    ...(emailsFullAt ? { info: { ...info, emails_full_at: emailsFullAt } } : {}),
    ...(error ? {} : { last_ok_at: new Date().toISOString() }),
  });
  return { ...summary, items: items.length, expires_at: expires, error: error || undefined };
}

// Every product on the vendor account with its status (admin "cd_products" action of
// sales-mail-poll). Read-only: pages of 50, the same 700 ms gap as the sync. `status` narrows
// the list to one status; without it ClearlyDev returns whatever its default list holds.
export async function listClearlyDevProducts(opts: { status?: string } = {}): Promise<Obj> {
  const cookie = await clearlyDevCookie();
  if (!cookie) return { ok: false, error: "No ClearlyDev sign-in saved" };
  const out: Obj[] = [];
  let keys: string[] = [], total: unknown = null;
  for (let page = 1; page <= 40; page++) {
    if (page > 1) await new Promise((r) => setTimeout(r, GAP_MS));
    const q = new URLSearchParams({ page: String(page), limit: "50" });
    if (opts.status) q.set("status", opts.status);
    const res = await fetch(API + "products?" + q, {
      headers: { Cookie: cookie, Accept: "application/json", Origin: DASH, Referer: DASH + "/", "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" },
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, error: `products page ${page} answered ${res.status}: ${clip(text, 120)}`, products: out };
    let d: Obj;
    try { d = JSON.parse(text); } catch (_) { return { ok: false, error: "products did not answer JSON", products: out }; }
    const rows = (Array.isArray(d?.products) ? d.products : []) as Obj[];
    if (page === 1) { keys = rows[0] ? Object.keys(rows[0]) : []; total = d?.total ?? d?.pagination ?? d?.meta ?? null; }
    for (const p of rows) {
      const row: Obj = {};
      for (const [k, v] of Object.entries(p)) {
        if (v == null || typeof v === "object" || /desc|content|body|html|readme|instructions|file|download|url/i.test(k)) continue;
        row[k] = typeof v === "string" ? clip(v, 140) : v;
      }
      out.push(row);
    }
    if (rows.length < 50) break;
  }
  return { ok: true, keys, total, count: out.length, products: out };
}

// Lists the vendor API paths the signed-in dashboard's scripts call (download, file and asset
// ones with a little context), so a dashboard button can be matched to its endpoint. Sends the
// owner cookie to clearlydev.com hosts only and returns code snippets, never the cookie.
export async function scanClearlyDevDashboard(opts: { path?: string; grep?: string; raw?: boolean } = {}): Promise<Obj> {
  const custom = opts.grep && /^[a-z0-9_|-]{2,80}$/i.test(opts.grep) ? new RegExp(opts.grep, "gi") : null;
  const span = custom ? 260 : 140;
  const cookie = await clearlyDevCookie();
  if (!cookie) return { ok: false, error: "No ClearlyDev sign-in saved" };
  const page = DASH + "/" + String(opts.path || "products").replace(/^\/+/, "");
  const head = (u: string) => ({ ...(new URL(u).hostname.endsWith("clearlydev.com") ? { Cookie: cookie } : {}), Accept: "*/*", Referer: DASH + "/", "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" });
  const res = await fetch(page, { headers: head(page), redirect: "manual" });
  const html = await res.text();
  if (res.status >= 300) return { ok: false, error: `dashboard answered ${res.status}`, location: res.headers.get("location") };
  const seen = new Set<string>(), queue: string[] = [];
  const add = (ref: string, base: string) => {
    try { const u = new URL(ref.replace(/^["']|["']$/g, ""), base).href; if (!seen.has(u) && /\.m?js(\?|$)/.test(u) && /clearlydev\.com$/.test(new URL(u).hostname)) { seen.add(u); queue.push(u); } } catch (_) { /* not a url */ }
  };
  for (const m of html.matchAll(/(?:src|href)="([^"]+\.m?js[^"]*)"/g)) add(m[1], page);
  const paths = new Set<string>(), ctx: string[] = [];
  let files = 0;
  while (queue.length && files < 160) {
    const u = queue.shift()!; files++;
    let t = "";
    try { const r = await fetch(u, { headers: head(u) }); if (!r.ok) continue; t = await r.text(); } catch (_) { continue; }
    for (const m of t.matchAll(/["'`]((?:\.{0,2}\/)?(?:_next\/static\/[^"'`\s]+|assets\/[^"'`\s]+|static\/[^"'`\s]+)\.m?js)["'`]/g)) add(m[1].startsWith("/") || m[1].startsWith(".") ? m[1] : "/" + m[1], u);
    for (const m of t.matchAll(/["'`]([^"'`\s]{0,60}\/vendor\/[^"'`\s]{1,100})["'`]/g)) paths.add(m[1]);
    for (const m of t.matchAll(custom ?? /download|presign|signed[_-]?url|\/files?\b|\/assets?\//gi)) {
      if (ctx.length >= 80) break;
      const s = t.slice(Math.max(0, m.index! - span), m.index! + span);
      if (opts.raw || /\/vendor\/|api\/v1|fetch\(|\.get\(|\.post\(|\.put\(|axios|XMLHttpRequest|\$\{/.test(s)) ctx.push(clip(s, span * 2));
    }
  }
  return { ok: true, page, files, vendor_paths: [...paths].sort(), download_context: [...new Set(ctx)] };
}

// One product's file, as the dashboard's Download button gets it:
// GET vendor/products/<id>/download?vendorId=<our vendor id>. Returns where the file is
// (a signed link when ClearlyDev answers JSON) plus its name, size and type, never the bytes.
export async function clearlyDevDownloadLink(productId: string | number, vendorId?: string | number): Promise<Obj> {
  const cookie = await clearlyDevCookie();
  if (!cookie) return { ok: false, error: "No ClearlyDev sign-in saved" };
  const headers = { Cookie: cookie, Accept: "application/json, */*", Origin: DASH, Referer: DASH + "/", "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" };
  let vid = vendorId ? String(vendorId) : "";
  if (!vid) {
    const r = await fetch(API + "products?page=1&limit=1", { headers });
    const d = await r.json().catch(() => ({}));
    vid = String(d?.products?.[0]?.vendor_id ?? "");
    if (!vid) return { ok: false, step: "vendor", error: `could not read our vendor id (${r.status})` };
    await new Promise((res) => setTimeout(res, GAP_MS));
  }
  const u = new URL(API + "products/" + encodeURIComponent(String(productId)) + "/download");
  u.searchParams.set("vendorId", vid);
  const res = await fetch(u, { headers, redirect: "manual" });
  const type = res.headers.get("content-type") || "";
  const out: Obj = { ok: res.ok || (res.status >= 300 && res.status < 400), status: res.status, content_type: type, disposition: res.headers.get("content-disposition"), length: res.headers.get("content-length"), location: res.headers.get("location") };
  if (/json/i.test(type)) {
    const d = await res.json().catch(() => null);
    const pick = (o: unknown, depth = 0): Obj => {
      const r: Obj = {};
      if (!o || typeof o !== "object" || depth > 3) return r;
      for (const [k, v] of Object.entries(o as Obj)) {
        if (v && typeof v === "object") Object.assign(r, Object.fromEntries(Object.entries(pick(v, depth + 1)).map(([a, b]) => [k + "." + a, b])));
        else r[k] = typeof v === "string" ? v.slice(0, 2000) : v;
      }
      return r;
    };
    out.body = pick(d);
  } else if (!/octet|zip|rbx|application\/x-|binary/i.test(type)) {
    out.text = clip(await res.text().catch(() => ""), 300);
  } else {
    try { await res.body?.cancel(); } catch (_) { /* nothing to free */ }
  }
  return out;
}

// Copies one product's file from ClearlyDev to a NEW private CDN path, streaming it in 4 MB
// chunks (map files can be hundreds of MB, more than an edge function can hold). ClearlyDev's
// file host shows a bot check to ordinary PCs, so this must run here. Attaching the file to a
// product is a separate step; this only stores it and reports name, size and path.
export async function copyClearlyDevFile(productId: string, cdnPath: string, vendorId?: string): Promise<Obj> {
  const link = await clearlyDevDownloadLink(productId, vendorId);
  const url = String(link?.body?.["data.download_url"] || "");
  if (!url) return { ok: false, step: "link", status: link.status, error: link?.body?.message || link.error || "no download link" };
  const fileName = String(link.body["data.file_name"] || "");
  const res = await fetch(url, { headers: { "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" } });
  if (!res.ok || !res.body) return { ok: false, step: "fetch", status: res.status, error: clip(await res.text().catch(() => ""), 160) };
  const size = Number(res.headers.get("content-length") || link.body["data.file_size"] || 0);
  if (!size) { await res.body.cancel(); return { ok: false, step: "fetch", error: "unknown file size" }; }
  const up = await cdnSignedUrl("upload", cdnPath, { maxBytes: 2 * 1024 * 1024 * 1024, priv: true });
  const CHUNK = 4 * 1024 * 1024;
  const reader = res.body.getReader();
  let buf = new Uint8Array(0), off = 0, done = false;
  const send = async (bytes: Uint8Array, last: boolean) => {
    let err = "";
    for (let tries = 0; tries < 3; tries++) {
      const fd = new FormData();
      fd.append("file", new Blob([bytes as Uint8Array<ArrayBuffer>]), "chunk");
      try {
        const r = await fetch(`${up}&offset=${off}&last=${last ? 1 : 0}`, { method: "POST", body: fd });
        const j = await r.json().catch(() => ({})) as { ok?: boolean; error?: string };
        if (r.ok && j.ok) return;
        err = j.error || `upload failed (${r.status})`;
        if (r.status >= 400 && r.status < 500) break;
      } catch (e) { err = (e as Error).message; }
    }
    throw new Error(`CDN upload at ${off}: ${err}`);
  };
  while (!done || buf.byteLength) {
    while (!done && buf.byteLength < CHUNK) {
      const { value, done: d } = await reader.read();
      if (d) { done = true; break; }
      const next = new Uint8Array(buf.byteLength + value.byteLength);
      next.set(buf); next.set(value, buf.byteLength); buf = next;
    }
    const part = buf.slice(0, CHUNK);
    buf = buf.slice(part.byteLength);
    const last = done && buf.byteLength === 0;
    if (!part.byteLength && !last) continue;
    if (!part.byteLength) break;
    await send(part, last);
    off += part.byteLength;
  }
  if (off !== size) return { ok: false, step: "size", error: `copied ${off} bytes, expected ${size}`, path: cdnPath };
  return { ok: true, product_id: productId, file_name: fileName, size, path: cdnPath };
}


// Swaps the file on a ClearlyDev listing that ALREADY exists, the way the product editor's
// Upload button does: GET vendor/products/upload_session, POST the zip to it in base64 JSON
// chunks (file_id "main-zip"), then PUT vendor/products/<id> with product_files [session].
// Never creates a listing. The zip comes from our private CDN. dry: true only opens a session.
export async function replaceClearlyDevFile(productId: string, cdnPath: string, fileName: string, opts: { vendorId?: string; dry?: boolean } = {}): Promise<Obj> {
  const cookie = await clearlyDevCookie();
  if (!cookie) return { ok: false, error: "No ClearlyDev sign-in saved" };
  const base = { Cookie: cookie, Accept: "application/json", Origin: DASH, Referer: DASH + "/", "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" };
  const jsonHeaders = { ...base, "Content-Type": "application/json" };
  const before = await clearlyDevDownloadLink(productId, opts.vendorId);
  if (before.status === 404 && !/no downloadable/i.test(String(before?.body?.message || ""))) return { ok: false, step: "listing", error: "no such listing on ClearlyDev" };
  let vid = opts.vendorId ? String(opts.vendorId) : "";
  if (!vid) {
    const r = await fetch(API + "products?page=1&limit=1", { headers: base });
    const d = await r.json().catch(() => ({}));
    vid = String(d?.products?.[0]?.vendor_id ?? "");
    if (!vid) return { ok: false, step: "vendor", error: `could not read our vendor id (${r.status})` };
  }
  await new Promise((r) => setTimeout(r, GAP_MS));
  const sr = await fetch(API + "products/upload_session", { headers: jsonHeaders });
  const st = await sr.text();
  let sess: Obj = {};
  try { sess = JSON.parse(st); } catch (_) { /* reported below */ }
  const sessionId = String(sess?.sessionId ?? sess?.data?.sessionId ?? "");
  const minChunk = Number(sess?.minChunkSizeBytes ?? sess?.data?.minChunkSizeBytes ?? 0);
  if (!sr.ok || !sessionId) return { ok: false, step: "session", status: sr.status, error: clip(st, 160) };
  if (opts.dry) return { ok: true, dry: true, product_id: productId, session_opened: true, min_chunk: minChunk, current_file: before?.body?.["data.file_name"] ?? null, current_status: before.status };
  const dl = await cdnDownloadUrl(cdnPath, fileName, 900);
  const probe = await fetch(dl, { headers: { Range: "bytes=0-0" } });
  const total = Number(/\/(\d+)\s*$/.exec(probe.headers.get("content-range") || "")?.[1] || 0);
  try { await probe.body?.cancel(); } catch (_) { /* nothing to free */ }
  const res = await fetch(dl);
  const size = Number(res.headers.get("content-length") || 0) || total;
  if (!res.ok || !res.body || !size) { try { await res.body?.cancel(); } catch (_) { /* nothing */ } return { ok: false, step: "cdn", status: res.status, error: "could not read the zip from our CDN" }; }
  const n = Math.max(minChunk || 0, 10 * 1024 * 1024);
  const chunksTotal = Math.max(1, Math.ceil(size / n));
  const b64 = (u: Uint8Array) => { let out = ""; for (let i = 0; i < u.length; i += 0x8000) out += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(out); };
  const reader = res.body.getReader();
  let buf = new Uint8Array(0), done = false, sent = 0;
  for (let idx = 1; idx <= chunksTotal; idx++) {
    while (!done && buf.byteLength < n) {
      const { value, done: d } = await reader.read();
      if (d) { done = true; break; }
      const next = new Uint8Array(buf.byteLength + value.byteLength);
      next.set(buf); next.set(value, buf.byteLength); buf = next;
    }
    const part = buf.slice(0, n);
    buf = buf.slice(part.byteLength);
    if (!part.byteLength) return { ok: false, step: "chunk", error: `ran out of bytes at chunk ${idx} of ${chunksTotal}` };
    const body = JSON.stringify({ session_id: sessionId, file_id: "main-zip", chunk_index: idx, total_chunks: chunksTotal, filename: fileName, content_type: "application/zip", data: b64(part) });
    let err = "";
    for (let tries = 0; tries < 3; tries++) {
      const r = await fetch(API + "products/upload_session", { method: "POST", headers: jsonHeaders, body });
      if (r.ok) { err = ""; await r.body?.cancel(); break; }
      err = `${r.status} ${clip(await r.text().catch(() => ""), 160)}`;
      if (r.status >= 400 && r.status < 500 && r.status !== 429) break;
      await new Promise((w) => setTimeout(w, 2000 * (tries + 1)));
    }
    if (err) return { ok: false, step: "chunk", chunk: idx, total: chunksTotal, error: err };
    sent += part.byteLength;
  }
  if (sent !== size) return { ok: false, step: "size", error: `sent ${sent} bytes, expected ${size}` };
  const pu = new URL(API + "products/" + encodeURIComponent(productId));
  pu.searchParams.set("vendorId", vid);
  const vendorValue = /^\d+$/.test(vid) ? Number(vid) : vid;
  const pr = await fetch(pu, { method: "PUT", headers: jsonHeaders, body: JSON.stringify({ product_files: [sessionId], vendor_id: vendorValue }) });
  const pt = await pr.text();
  if (!pr.ok) return { ok: false, step: "save", status: pr.status, error: clip(pt, 200), uploaded: sent };
  await new Promise((r) => setTimeout(r, GAP_MS));
  const after = await clearlyDevDownloadLink(productId, vid);
  return { ok: true, product_id: productId, size, chunks: chunksTotal, saved: clip(pt, 200), now_file: after?.body?.["data.file_name"] ?? null, now_size: after?.body?.["data.file_size"] ?? null, now_status: after.status };
}

// The same swap in short steps, so a big zip never runs into the 150 s answer limit of one call.
// step "start": checks the listing, opens an upload session, reads the zip size; "chunks": sends
// chunks from..to (1-based) read from our CDN with Range; "save": puts the session on the listing
// and reads back ClearlyDev's file name and size. Never creates a listing.
export async function replaceClearlyDevFileStep(step: string, a: { productId: string; cdnPath: string; fileName: string; vendorId?: string; sessionId?: string; size?: number; chunkSize?: number; from?: number; to?: number }): Promise<Obj> {
  const cookie = await clearlyDevCookie();
  if (!cookie) return { ok: false, error: "No ClearlyDev sign-in saved" };
  const base = { Cookie: cookie, Accept: "application/json", Origin: DASH, Referer: DASH + "/", "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" };
  const jsonHeaders = { ...base, "Content-Type": "application/json" };
  const dl = await cdnDownloadUrl(a.cdnPath, a.fileName, 900);
  if (step === "start") {
    const before = await clearlyDevDownloadLink(a.productId, a.vendorId);
    if (before.status === 404 && !/no downloadable/i.test(String(before?.body?.message || ""))) return { ok: false, step, error: "no such listing on ClearlyDev" };
    let vid = a.vendorId ? String(a.vendorId) : "";
    if (!vid) {
      const r = await fetch(API + "products?page=1&limit=1", { headers: base });
      const d = await r.json().catch(() => ({}));
      vid = String(d?.products?.[0]?.vendor_id ?? "");
      if (!vid) return { ok: false, step, error: `could not read our vendor id (${r.status})` };
    }
    const probe = await fetch(dl, { headers: { Range: "bytes=0-0" } });
    const size = Number(/\/(\d+)\s*$/.exec(probe.headers.get("content-range") || "")?.[1] || 0);
    try { await probe.body?.cancel(); } catch (_) { /* nothing to free */ }
    if (!size) return { ok: false, step, error: `could not read the zip size from our CDN (${probe.status})` };
    const sr = await fetch(API + "products/upload_session", { headers: jsonHeaders });
    const st = await sr.text();
    let sess: Obj = {};
    try { sess = JSON.parse(st); } catch (_) { /* reported below */ }
    const sessionId = String(sess?.sessionId ?? sess?.data?.sessionId ?? "");
    if (!sr.ok || !sessionId) return { ok: false, step, status: sr.status, error: clip(st, 160) };
    const minC = Number(sess?.minChunkSizeBytes ?? sess?.data?.minChunkSizeBytes ?? 0) || 5 * 1024 * 1024;
    const n = Math.max(minC, Number(a.chunkSize) > 0 ? Number(a.chunkSize) : 10 * 1024 * 1024);
    return { ok: true, step, session_id: sessionId, vendor_id: vid, size, chunk_size: n, chunks: Math.max(1, Math.ceil(size / n)), before_status: before.status, before_file: before?.body?.["data.file_name"] ?? before?.body?.message ?? null };
  }
  if (step === "chunks") {
    const size = Number(a.size || 0), n = Number(a.chunkSize || 0), total = Math.max(1, Math.ceil(size / n));
    const from = Number(a.from || 1), to = Math.min(Number(a.to || from), total);
    if (!a.sessionId || !size || !n || from < 1 || to < from) return { ok: false, step, error: "session_id, size, chunk_size, from and to are needed" };
    const b64 = (u: Uint8Array) => { let out = ""; for (let i = 0; i < u.length; i += 0x8000) out += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(out); };
    for (let idx = from; idx <= to; idx++) {
      const start = (idx - 1) * n, end = Math.min(idx * n, size) - 1;
      const rr = await fetch(dl, { headers: { Range: `bytes=${start}-${end}` } });
      const part = new Uint8Array(await rr.arrayBuffer());
      if (rr.status !== 206 || part.byteLength !== end - start + 1) return { ok: false, step, chunk: idx, error: `CDN gave ${rr.status} with ${part.byteLength} bytes, expected ${end - start + 1}` };
      const body = JSON.stringify({ session_id: a.sessionId, file_id: "main-zip", chunk_index: idx, total_chunks: total, filename: a.fileName, content_type: "application/zip", data: b64(part) });
      let err = "";
      for (let tries = 0; tries < 3; tries++) {
        const r = await fetch(API + "products/upload_session", { method: "POST", headers: jsonHeaders, body });
        if (r.ok) { err = ""; await r.body?.cancel(); break; }
        err = `${r.status} ${clip(await r.text().catch(() => ""), 160)}`;
        if (r.status >= 400 && r.status < 500 && r.status !== 429) break;
        await new Promise((w) => setTimeout(w, 2000 * (tries + 1)));
      }
      if (err) return { ok: false, step, chunk: idx, total, error: err };
    }
    return { ok: true, step, sent_from: from, sent_to: to, total };
  }
  if (step === "save") {
    if (!a.sessionId || !a.vendorId) return { ok: false, step, error: "session_id and vendor_id are needed" };
    const pu = new URL(API + "products/" + encodeURIComponent(a.productId));
    pu.searchParams.set("vendorId", String(a.vendorId));
    const vendorValue = /^\d+$/.test(String(a.vendorId)) ? Number(a.vendorId) : a.vendorId;
    const pr = await fetch(pu, { method: "PUT", headers: jsonHeaders, body: JSON.stringify({ product_files: [a.sessionId], vendor_id: vendorValue }) });
    const pt = await pr.text();
    if (!pr.ok) return { ok: false, step, status: pr.status, error: clip(pt, 200) };
    await new Promise((r) => setTimeout(r, GAP_MS));
    const after = await clearlyDevDownloadLink(a.productId, String(a.vendorId));
    let saved: Obj = {};
    try { saved = JSON.parse(pt); } catch (_) { /* keep empty */ }
    return { ok: true, step, success: saved?.success ?? null, now_file: after?.body?.["data.file_name"] ?? null, now_size: after?.body?.["data.file_size"] ?? null, now_status: after.status };
  }
  return { ok: false, error: "step must be start, chunks or save" };
}

