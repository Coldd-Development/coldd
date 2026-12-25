// supabase/functions/creator-store-sync/index.ts
//
// Background Creator Store sync: reads the seller-payments ledger every few
// minutes and writes each sale to public.platform_sales (platform
// 'creatorstore'), so Creator Store counts on the admin dashboard without the
// transactions page being open. The Tampermonkey userscript still syncs too
// when the page is open; both use the same payment id, so a sale is one row.
//
//   supabase functions deploy creator-store-sync --no-verify-jwt
//   cron: creator-store-sync, every 5 minutes, POST {"action":"sync"} with x-cron-secret
//
// Auth: the shared x-cron-secret (CRON_SECRET), or a signed-in admin.
// Sales and payouts are read with ROBLOX_API_KEY first (permission creator-store.payout:read)
// and with the cookie below whenever the key does not work (sellerReader).
// Secret: ROBLOX_CREATOR_COOKIE = the .ROBLOSECURITY of the account that owns
// the Creator Store items. It is used only for read-only requests (the
// sales list and the payouts below), never logged, never returned. Signing that session out
// on Roblox kills it immediately; the admin then shows "cookie expired".
//
// Payouts once an hour the same way (read-only): Roblox's seller payouts, balance and
// totals (marketplace-fiat-service/v1/seller/payouts, /balance, /payouts-total). See syncPayouts.
// {"action":"payouts"} runs just that step.
//
// Reviews (the comments under each asset on the Creator Store) every 15 minutes through
// Roblox's public asset-reviews API, without the cookie: one count request per asset we have
// sold, and the comments are read only for an asset whose count went up (all of them once a
// day for edits and replies). Saved through _shared/platform_reviews.ts.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isCronCall } from "../_shared/cron.ts";
import { notifyRobloxCookieBroken, robloxFetch, robloxKeyFetch, robloxSession, skipRobloxKey, type RobloxSession } from "../_shared/roblox.ts";
import { flushSaleAlerts } from "../_shared/sale_alerts.ts";
import { buildMatcher, savePlatformReviews, sweepUnmatched, type PlatformReview } from "../_shared/platform_reviews.ts";
import { readAll } from "../_shared/read_all.ts";

const API = "https://apis.roblox.com/marketplace-fiat-service/v1/seller/payments";
const DIVISOR = 1_000_000_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 400;          // first run walks the whole history; later runs stop early
const OVERLAP_MS = 3 * 86400000; // re-read the last 3 days each run (late or changed payments)
const BUDGET_MS = 120000;
const REVIEWS_API = "https://apis.roblox.com/asset-reviews-api/v1/assets/";
const REVIEWS_EVERY_MS = 15 * 60 * 1000;
const REVIEW_GAP_MS = 400;
const PAYOUTS_EVERY_MS = 60 * 60 * 1000;

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": "https://coldd.dev",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
      "Content-Type": "application/json",
    },
  });
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// A tag before the name ("[COMPLETE] Catch a Fish") is not part of the product's name.
const norm = (s: string) => String(s || "").replace(/^\s*(?:\[[^\]]*\]\s*)+/, "").toLowerCase().replace(/[^a-z0-9]+/g, "");

// The first all-digit value of several possible field paths.
function firstId(...vals: unknown[]) {
  for (const v of vals) { const s = String(v ?? ""); if (/^\d+$/.test(s)) return s; }
  return "";
}

// Same id rule as the userscript, so the two never make duplicate rows. Roblox puts the asset
// under basePayment.productKey.productTargetId and the buyer under purchaser.entity.longValue
// (the userscript's paths); the older field names are kept as fallbacks.
function toRow(p: Obj) {
  const base = p.basePayment || {};
  const when = new Date(base.paymentDateTime || 0);
  if (isNaN(when.getTime())) return null;
  const assetId = firstId(base.productKey?.productTargetId, base.productKey?.targetId, base.assetId, base.productId);
  const buyerId = firstId(p.purchaser?.entity?.longValue, p.purchaser?.entity?.id, p.purchaserId, p.purchaser?.id);
  const gross = (Number(base.totalAmount?.quantity?.significand) || 0) / DIVISOR;
  const net = (Number(p.netAmount?.quantity?.significand) || 0) / DIVISOR;
  const currency = String(base.totalAmount?.currencyCode || base.totalAmount?.currency || "USD").toUpperCase();
  return {
    external_id: String(base.paymentId || `${base.paymentDateTime}|${p.purchaserId || p.purchaserName}|${base.assetId || base.productId || ""}`).slice(0, 200),
    sold_at: when.toISOString(),
    product_name: String(base.productName || "Unknown asset").slice(0, 300),
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
    amount: Math.round(gross * 10000) / 10000,
    net_amount: Math.round(net * 10000) / 10000,
    buyer_name: p.purchaserName ? String(p.purchaserName).slice(0, 200) : null,
    buyer_ref: buyerId || null,
    raw: { assetId, assetType: base.assetType || null },
  };
}

// A free asset (the public ODM sounds, old test uploads) still shows in Roblox's sales list as a
// payment of 0. It is not a sale, so it is never stored and never alerts.
const isPaid = (r: ReturnType<typeof toRow>) => !!r && (r.amount > 0 || r.net_amount > 0);

// Roblox money: { currencyCode, quantity: { significand, exponent } } (exponent -9 when missing).
function money(m: Obj | undefined) {
  const q = m?.quantity;
  if (!q) return null;
  const exp = q.exponent == null ? -9 : Number(q.exponent);
  const v = Number(q.significand) * Math.pow(10, exp);
  return Number.isFinite(v) ? { amount: Math.round(v * 10000) / 10000, currency: String(m?.currencyCode || "USD").toUpperCase() } : null;
}

const SELLER_GET = () => ({ headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });

// The key reads the money of the account that made it. It is only trusted when its newest
// sales are ones already stored, so a key from another account (an empty or different list)
// can never look like "no new sales".
async function keyIsSeller(admin: Obj): Promise<boolean> {
  const res = await robloxKeyFetch("creator-store", `${API}?pageInfo.pageSize=${PAGE_SIZE}&pageInfo.previous=false&purchasePriceFilter=PURCHASE_PRICE_FILTER_ALL`, SELLER_GET());
  if (!res) return false;
  const d = await res.json().catch(() => null) as Obj | null;
  const list: Obj[] = Array.isArray(d?.sellerPayments) ? d!.sellerPayments : [];
  const ids = list.map(toRow).filter(isPaid).map((r) => (r as Obj).external_id);
  if (ids.length) {
    const { data: have } = await admin.from("platform_sales").select("external_id").eq("platform", "creatorstore").in("external_id", ids).limit(1);
    if ((have || []).length) return true;
  }
  skipRobloxKey("creator-store", "the key's sales are not the stored ones");
  return false;
}

// Reads one seller page: the key when it is trusted, else the cookie.
type SellerReader = { used: Set<"key" | "cookie">; get: (url: string) => Promise<Response> };
function sellerReader(sess: RobloxSession | null, keyOk: boolean): SellerReader {
  const used = new Set<"key" | "cookie">();
  return {
    used,
    async get(url) {
      const res = keyOk ? await robloxKeyFetch("creator-store", url, SELLER_GET()) : null;
      if (res) { used.add("key"); return res; }
      if (!sess) throw new Error("The API key did not work and ROBLOX_CREATOR_COOKIE is not set");
      used.add("cookie");
      return await robloxFetch(sess, url, SELLER_GET());
    },
  };
}

// The seller's payouts (Creator Hub > Payouts), newest first, plus the balance and all-time totals.
async function readPayouts(reader: SellerReader, deadline: number) {
  const base = "https://apis.roblox.com/marketplace-fiat-service/v1/seller/";
  const get = async (path: string) => {
    const res = await reader.get(base + path);
    if (res.status === 401 || res.status === 403) throw new Error(`Roblox rejected the cookie (${res.status})`);
    if (!res.ok) throw new Error(`Roblox returned ${res.status} for ${path.split("?")[0]}`);
    return await res.json() as Obj;
  };
  const payouts: Obj[] = [];
  let cursor = "";
  for (let page = 0; page < 50 && Date.now() < deadline; page++) {
    const d = await get(`payouts?pageInfo.cursor=${encodeURIComponent(cursor)}&pageInfo.pageSize=100&pageInfo.previous=false`);
    for (const p of (Array.isArray(d.payouts) ? d.payouts : []) as Obj[]) {
      const when = new Date(p.payoutDateTime || 0), m = money(p.amount);
      if (isNaN(when.getTime()) || when.getTime() <= 0 || !m) continue;
      payouts.push({ at: when.toISOString(), status: String(p.status || ""), ...m });
    }
    if (!d.pageInfo?.hasMore || !d.pageInfo?.nextCursor) break;
    cursor = String(d.pageInfo.nextCursor);
    await sleep(250);
  }
  const bal = await get("balance").catch(() => null);
  const tot = await get("payouts-total").catch(() => null);
  return {
    payouts,
    balance: bal ? { total: money(bal.totalBalance), available: money(bal.availableBalance), pending: money(bal.pendingBalance) } : null,
    totals: tot ? { paid: money(tot.totalPayoutAmount), pending: money(tot.totalPendingPayoutAmount) } : null,
  };
}

const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const sydneyDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(iso));

// Each paid payout becomes a Finances payout row (fin_payouts, owner only), added once and never
// overwritten, so the owner's edits stay. Roblox pays in A$, so what landed is the amount itself.
// Sale days covered: a sale clears its 30-day escrow and is paid on the 1st of the next month
// (the admin forecast's rule). Roblox's day ends at midnight US Pacific, which is the evening of
// the same date in Sydney, so in Sydney days the payout in month M covers sales up to
// (1st of M) - 30 days, from the day after the previous payout's last day (the first one from the
// first sale). Checked 2026-12-08: the 1 Dec payout was within 1.2% of those days' sales; one day
// earlier (Pacific dates read as Sydney dates) it was 5% off.
// The balance and totals go to platform_sync_state 'creatorstore-payouts'.info for the admin.
async function syncPayouts(admin: Obj, reader: SellerReader, deadline: number): Promise<Obj> {
  const started = new Date().toISOString();
  const { error: timerErr } = await admin.from("platform_sync_state").upsert({ platform: "creatorstore-payouts", last_run_at: started, updated_at: started });
  if (timerErr) return { error: "payout timer: " + timerErr.message };
  try {
    const r = await readPayouts(reader, deadline);
    const paid = r.payouts.filter((p) => /SUCCEEDED|COMPLETED|PAID/i.test(p.status)).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const { data: first } = await admin.from("platform_sales").select("sold_at").eq("platform", "creatorstore").order("sold_at").limit(1).maybeSingle();
    let from: string | null = first?.sold_at ? sydneyDay(first.sold_at) : null;
    const rows = paid.map((p) => {
      const day = String(p.at).slice(0, 10), to = addDays(day.slice(0, 8) + "01", -30);
      const row = {
        source: "creatorstore", external_id: "roblox:" + p.at, origin: "roblox", paid_on: day, sent_on: day,
        sent_amount: p.amount, sent_currency: p.currency, landed_aud: p.currency === "AUD" ? p.amount : null, extra_fee: 0,
        covers_from: from && from <= to ? from : null, covers_to: to, note: "Creator Store payout (from Roblox)",
      };
      from = addDays(to, 1);
      return row;
    });
    let added = 0;
    if (rows.length) {
      const up = await admin.from("fin_payouts").upsert(rows, { onConflict: "source,external_id", ignoreDuplicates: true }).select("id");
      if (up.error) throw new Error("Could not save payouts: " + up.error.message);
      added = (up.data ?? []).length;
    }
    const last = paid[paid.length - 1];
    const info = {
      read_at: new Date().toISOString(), balance: r.balance, totals: r.totals, count: paid.length,
      last: last ? { on: String(last.at).slice(0, 10), amount: last.amount, currency: last.currency } : null,
    };
    await admin.from("platform_sync_state").upsert({
      platform: "creatorstore-payouts", last_run_at: started, updated_at: new Date().toISOString(),
      last_ok_at: new Date().toISOString(), last_error: null, last_written: added, info,
    });
    return { payouts: paid.length, added, info };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 500);
    await admin.from("platform_sync_state").upsert({ platform: "creatorstore-payouts", last_run_at: started, updated_at: new Date().toISOString(), last_error: msg });
    return { error: msg };
  }
}

// Read-only check of Roblox's sales ledger against platform_sales for one window
// ({"action":"audit","from":ISO,"to":ISO}): counts and nets on both sides, payments that share a
// row key, and sales only one side has. Nothing is written.
async function auditSales(admin: Obj, reader: SellerReader, from: string, to: string) {
  const a = new Date(from), b = new Date(to);
  if (isNaN(a.getTime()) || isNaN(b.getTime()) || b <= a) throw new Error("Give from and to as ISO times.");
  const ledger: Obj[] = [];
  let cursor = "", sample: Obj | null = null;
  for (let page = 0; page < 40; page++) {
    const url = `${API}?pageInfo.cursor=${encodeURIComponent(cursor)}&pageInfo.pageSize=${PAGE_SIZE}&pageInfo.previous=false&purchasePriceFilter=PURCHASE_PRICE_FILTER_ALL&startDateTime=${encodeURIComponent(a.toISOString())}&endDateTime=${encodeURIComponent(b.toISOString())}`;
    const res = await reader.get(url);
    if (!res.ok) throw new Error(`Roblox returned ${res.status}`);
    const d = await res.json();
    for (const p of (Array.isArray(d.sellerPayments) ? d.sellerPayments : []) as Obj[]) {
      if (!sample) sample = { top: Object.keys(p), base: Object.keys(p.basePayment || {}) };
      const r = toRow(p);
      if (r && isPaid(r) && r.sold_at >= a.toISOString() && r.sold_at < b.toISOString()) ledger.push(r);
    }
    if (!d.pageInfo?.hasMore || !d.pageInfo?.nextCursor) break;
    cursor = String(d.pageInfo.nextCursor);
    await sleep(250);
  }
  const { data: rows } = await admin.from("platform_sales").select("external_id, sold_at, product_name, buyer_name, net_usd, status")
    .eq("platform", "creatorstore").gte("sold_at", a.toISOString()).lt("sold_at", b.toISOString()).limit(5000);
  const db = (rows ?? []) as Obj[];
  const byKey = new Map<string, Obj[]>();
  for (const r of ledger) byKey.set(r.external_id, [...(byKey.get(r.external_id) ?? []), r]);
  const have = new Set(db.map((r) => r.external_id));
  const pick = (r: Obj) => ({ at: r.sold_at, product: r.product_name, buyer: r.buyer_name, net: r.net_amount ?? r.net_usd, asset: r.raw?.assetId });
  const net = (list: Obj[], k: string) => Math.round(list.reduce((s, r) => s + (Number(r[k]) || 0), 0) * 100) / 100;
  return {
    sample,
    ledger: { n: ledger.length, net: net(ledger, "net_amount"), keys: byKey.size },
    stored: { n: db.length, net: net(db, "net_usd"), refunded: db.filter((r) => r.status === "refunded").length },
    shared: [...byKey.values()].filter((g) => g.length > 1).map((g) => g.map(pick)),
    onlyRoblox: ledger.filter((r) => !have.has(r.external_id)).map(pick),
    onlyOurs: db.filter((r) => !byKey.has(r.external_id)).map((r) => ({ at: r.sold_at, product: r.product_name, buyer: r.buyer_name, net: r.net_usd, status: r.status })),
  };
}

async function robloxJson(url: string): Promise<Obj | number | null> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (res.status === 429) return 429;
  if (!res.ok) return null;
  return await res.json().catch(() => null);
}

async function syncCreatorReviews(admin: Obj, firstRun: boolean, deep: boolean, deadline: number) {
  // Paged (PostgREST stops every read at 1,000 rows): past 1,000 sales, packs that last sold
  // before the newest 1,000 would silently drop out of the review scan.
  const sales = await readAll((a, b) => admin.from("platform_sales").select("id, asset:raw->>assetId, product_name, amount_usd, sold_at")
    .eq("platform", "creatorstore").order("sold_at", { ascending: false }).order("id").range(a, b));
  const assets = new Map<string, { name: string; price: number }>();
  for (const r of sales) {
    const id = String(r.asset || "");
    if (/^\d+$/.test(id) && !assets.has(id)) assets.set(id, { name: String(r.product_name || ""), price: Number(r.amount_usd) || 0 });
  }
  const stored = await readAll((a, b) => admin.from("reviews").select("id, listing_ref").eq("source", "Creator Store").order("id").range(a, b));
  const have = new Map<string, number>();
  for (const r of stored) have.set(String(r.listing_ref), (have.get(String(r.listing_ref)) ?? 0) + 1);
  const list: PlatformReview[] = [];
  let checked = 0, read = 0, limited = false;
  for (const [assetId, a] of assets) {
    if (Date.now() > deadline - 10000) break;
    const n = await robloxJson(REVIEWS_API + assetId + "/comments/count");
    await sleep(REVIEW_GAP_MS);
    if (n === 429) { limited = true; break; }
    checked++;
    const count = Number(n);
    if (!Number.isFinite(count) || count <= 0 || (!deep && count <= (have.get(assetId) ?? 0))) continue;
    let cursor = "";
    for (let page = 0; page < 20; page++) {
      const d = await robloxJson(REVIEWS_API + assetId + "/comments?limit=50" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
      await sleep(REVIEW_GAP_MS);
      if (d === 429) { limited = true; break; }
      if (!d || typeof d !== "object") break;
      read++;
      for (const c of (Array.isArray(d.commentResponses) ? d.commentResponses : []) as Obj[]) {
        const when = new Date(Number(c.createdUtc) || 0);
        if (!c.id || isNaN(when.getTime()) || when.getTime() <= 0) continue;
        const replyAt = c.reply?.createdUtc ? new Date(Number(c.reply.createdUtc)) : null;
        list.push({
          external_id: "cs:" + c.id, source: "Creator Store", listing_name: a.name, listing_ref: assetId, price_usd: a.price || null,
          stars: null, recommended: typeof c.isRecommended === "boolean" ? c.isRecommended : null,
          text: String(c.text ?? "").trim(), user_name: c.commentingUsername ? String(c.commentingUsername) : null,
          avatar_url: c.commentingUserId ? "uid:" + c.commentingUserId : null,
          reply: c.reply?.text ? String(c.reply.text).trim() : null,
          reply_at: replyAt && !isNaN(replyAt.getTime()) ? replyAt.toISOString() : null,
          created_at: when.toISOString(),
        });
      }
      if (!d.hasMore || !d.nextCursor) break;
      cursor = String(d.nextCursor);
    }
    if (limited) break;
  }
  // Reviewer headshots (public thumbnails API, 100 users a request).
  const uids = [...new Set(list.map((r) => String(r.avatar_url || "").replace(/^uid:/, "")).filter((u) => /^\d+$/.test(u)))];
  const shot = new Map<string, string>();
  for (let i = 0; i < uids.length && !limited; i += 100) {
    const d = await robloxJson("https://thumbnails.roblox.com/v1/users/avatar-headshot?size=150x150&format=Png&isCircular=false&userIds=" + uids.slice(i, i + 100).join(","));
    await sleep(REVIEW_GAP_MS);
    if (d && typeof d === "object") for (const t of (Array.isArray(d.data) ? d.data : []) as Obj[]) if (t.state === "Completed" && t.imageUrl) shot.set(String(t.targetId), String(t.imageUrl));
  }
  for (const r of list) r.avatar_url = shot.get(String(r.avatar_url || "").replace(/^uid:/, "")) ?? null;
  const matcher = await buildMatcher(admin);
  const saved = await savePlatformReviews(admin, list, { markSeen: firstRun, matcher });
  const swept = await sweepUnmatched(admin, matcher);
  return { assets: assets.size, checked, pages: read, limited, ...saved, swept };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "sync");
  if (action !== "sync" && action !== "payouts" && action !== "audit") return json({ ok: false, error: "Unknown action." }, 400);

  const isCron = await isCronCall(req);
  if (isCron && action !== "sync") return json({ ok: false, error: "Not permitted." }, 403);
  if (!isCron) {
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ ok: false, error: "Please sign in." }, 401);
    const { data: prof } = await admin.from("profiles").select("is_admin").eq("id", u.user.id).single();
    if (!prof?.is_admin) return json({ ok: false, error: "Admin access required." }, 403);
  }

  // The newest cookie: Roblox rotates it, and robloxFetch keeps the replacement (shared
  // with the Robux revenue sync, which signs in with the same account).
  const sess = await robloxSession("ROBLOX_CREATOR_COOKIE");
  const { data: prev } = await admin.from("platform_sync_state").select("*").eq("platform", "creatorstore").maybeSingle();
  async function saveState(patch: Obj) {
    await admin.from("platform_sync_state").upsert({ platform: "creatorstore", last_run_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...patch });
  }
  const keyOk = await keyIsSeller(admin);
  const reader = sellerReader(sess, keyOk);
  if (!sess && !keyOk) {
    await saveState({ last_error: "ROBLOX_CREATOR_COOKIE is not set", cookie_ok: null });
    return json({ ok: true, configured: false });
  }
  if (action === "payouts") {
    const p = await syncPayouts(admin, reader, Date.now() + 60000);
    return json({ ok: !p.error, ...p }, p.error ? 502 : 200);
  }
  if (action === "audit") {
    try { return json({ ok: true, ...(await auditSales(admin, reader, String(body.from || ""), String(body.to || ""))) }); }
    catch (e) { return json({ ok: false, error: (e as Error).message }, 502); }
  }

  // Incremental: stop once a whole page is older than (newest stored sale - 3 days).
  const { data: newestRow } = await admin.from("platform_sales").select("sold_at").eq("platform", "creatorstore").order("sold_at", { ascending: false }).limit(1).maybeSingle();
  let cutoff = newestRow?.sold_at ? new Date(newestRow.sold_at).getTime() - OVERLAP_MS : 0;
  // Sales saved before the asset id was read correctly: the whole history is read again (once
  // the first page proves the ids come through) so every purchased asset is known.
  const { count: blankAssets } = await admin.from("platform_sales").select("id", { count: "exact", head: true })
    .eq("platform", "creatorstore").eq("raw->>assetId", "");
  let refill = false;
  const deadline = Date.now() + BUDGET_MS;

  const rows: Obj[] = [];
  // Quick run (cron every minute): one page, stopping when it is all stored; the 3-day
  // re-read (late or changed payments) runs every 15 minutes.
  let deep = body.force === true || new Date().getUTCMinutes() % 15 === 0 || !newestRow;
  let cursor = "", pages = 0, error = "", cookieOk: boolean | null = true;
  try {
    while (pages < MAX_PAGES && Date.now() < deadline) {
      const url = `${API}?pageInfo.cursor=${encodeURIComponent(cursor)}&pageInfo.pageSize=${PAGE_SIZE}&pageInfo.previous=false&purchasePriceFilter=PURCHASE_PRICE_FILTER_ALL`;
      const res = await reader.get(url);
      if (res.status === 401 || res.status === 403) { cookieOk = false; throw new Error(`Roblox rejected the cookie (${res.status})`); }
      if (res.status === 429) { await sleep(3000); continue; }
      if (!res.ok) throw new Error(`Roblox returned ${res.status}`);
      const data = await res.json();
      pages++;
      const list: Obj[] = Array.isArray(data.sellerPayments) ? data.sellerPayments : [];
      let anyNew = false;
      for (const p of list) {
        const r = toRow(p);
        if (!r || !isPaid(r)) continue;
        if (new Date(r.sold_at).getTime() >= cutoff) anyNew = true;
        rows.push(r);
      }
      if (pages === 1 && (blankAssets ?? 0) > 0 && rows.some((r) => r.raw?.assetId)) { refill = true; cutoff = 0; deep = true; anyNew = true; }
      if (!data.pageInfo?.hasMore || !data.pageInfo?.nextCursor) break;
      if (cutoff && !anyNew) break;
      if (!deep) {
        const ids = list.map(toRow).filter(isPaid).map((r) => (r as Obj).external_id);
        if (ids.length) {
          const { data: have } = await admin.from("platform_sales").select("external_id").eq("platform", "creatorstore").in("external_id", ids);
          if ((have || []).length >= ids.length) break;
        }
      }
      cursor = data.pageInfo.nextCursor;
      await sleep(250);
    }
  } catch (e) {
    error = (e as Error).message;
  }

  // Product match by title, then upsert (re-sending the same sale updates it).
  let written = 0;
  // Listings uploaded by mistake (platform_sale_ignores) are never written.
  const { data: ign } = await admin.from("platform_sale_ignores").select("product_name").eq("platform", "creatorstore");
  const ignored = new Set(((ign || []) as Obj[]).map((r) => String(r.product_name).toLowerCase()));
  if (ignored.size) for (let i = rows.length - 1; i >= 0; i--) if (ignored.has(String(rows[i].product_name || "").toLowerCase())) rows.splice(i, 1);
  if (rows.length) {
    const byTitle = new Map<string, string>();
    const prods = await readAll((a, b) => admin.from("products").select("id, title").order("created_at").order("id").range(a, b));
    prods.forEach((p: Obj) => { const k = norm(p.title); if (k && !byTitle.has(k)) byTitle.set(k, p.id); });
    const seen = new Set<string>();
    const payload = rows.filter((r) => !seen.has(r.external_id) && seen.add(r.external_id)).map((r) => ({
      platform: "creatorstore", source: "api", status: "paid", quantity: 1,
      product_id: byTitle.get(norm(r.product_name)) || null,
      // Creator Store sells in USD; anything else is stored as-is and counted at face value.
      amount_usd: r.amount, net_usd: r.net_amount,
      updated_at: new Date().toISOString(), ...r,
    }));
    for (let i = 0; i < payload.length; i += 500) {
      const up = await admin.from("platform_sales").upsert(payload.slice(i, i + 500), { onConflict: "platform,external_id" });
      if (up.error) { error = error || "Could not save: " + up.error.message; break; }
      written += Math.min(500, payload.length - i);
    }
  }

  // After a full re-read, a sale still without an asset id is not in Roblox's history any more:
  // it is marked 'unknown' so it never starts another full re-read.
  if (refill && !error) {
    const { data: left } = await admin.from("platform_sales").select("id, raw").eq("platform", "creatorstore").eq("raw->>assetId", "").limit(500);
    for (const r of (left ?? []) as Obj[]) await admin.from("platform_sales").update({ raw: { ...(r.raw ?? {}), assetId: "unknown" } }).eq("id", r.id);
  }

  if (cookieOk === false && prev?.cookie_ok !== false) {
    await notifyRobloxCookieBroken("the main account cookie (ROBLOX_CREATOR_COOKIE) was rejected, and the API key did not work either, so Creator Store sales stop syncing. Sign in to Roblox in a private window, copy .ROBLOSECURITY, close the window without signing out, then run: node scripts/set-roblox-cookie.cjs");
  }
  const newest = rows.reduce((m, r) => (r.sold_at > m ? r.sold_at : m), prev?.newest_sale_at || "");
  await saveState({
    // Not tested when the key did the whole run (roblox-cookie-healthcheck still checks it).
    cookie_ok: cookieOk === false ? false : reader.used.has("cookie") ? cookieOk : null,
    info: { ...(prev?.info ?? {}), read_with: [...reader.used].join("+") || null },
    last_error: error || null,
    last_written: written,
    ...(error ? {} : { last_ok_at: new Date().toISOString() }),
    ...(newest ? { newest_sale_at: newest } : {}),
  });
  // New sales just saved: send their phone alerts now (the database trigger and the
  // sale-alerts cron job are the backups).
  await flushSaleAlerts(admin).catch(() => null);

  let reviews: Obj | undefined;
  const { data: rs } = await admin.from("platform_sync_state").select("last_run_at, last_ok_at").eq("platform", "creatorstore-reviews").maybeSingle();
  const reviewsAge = rs?.last_run_at ? Date.now() - new Date(rs.last_run_at).getTime() : Infinity;
  if (body.force === true || body.reviews === true || reviewsAge >= REVIEWS_EVERY_MS) {
    const now = new Date();
    try {
      // The timer row must save first, or every minute would read the reviews again.
      const { error: timerErr } = await admin.from("platform_sync_state").upsert({ platform: "creatorstore-reviews", last_run_at: now.toISOString(), updated_at: now.toISOString() });
      if (timerErr) throw new Error("review timer: " + timerErr.message);
      reviews = await syncCreatorReviews(admin, !rs?.last_ok_at, body.force === true || !rs?.last_ok_at || (now.getUTCHours() === 3 && now.getUTCMinutes() < 15), deadline + 30000);
      await admin.from("platform_sync_state").upsert({
        platform: "creatorstore-reviews", last_run_at: now.toISOString(), updated_at: new Date().toISOString(),
        last_written: (reviews.added ?? 0) + (reviews.updated ?? 0), last_error: reviews.limited ? "Roblox rate limit; carried on next run" : null,
        ...(reviews.limited ? {} : { last_ok_at: new Date().toISOString() }),
      });
    } catch (e) {
      await admin.from("platform_sync_state").upsert({ platform: "creatorstore-reviews", last_run_at: now.toISOString(), updated_at: new Date().toISOString(), last_error: (e as Error).message.slice(0, 500) });
    }
  }
  let payouts: Obj | undefined;
  const { data: pst } = await admin.from("platform_sync_state").select("last_run_at").eq("platform", "creatorstore-payouts").maybeSingle();
  const payoutsAge = pst?.last_run_at ? Date.now() - new Date(pst.last_run_at).getTime() : Infinity;
  if (cookieOk !== false && (body.force === true || payoutsAge >= PAYOUTS_EVERY_MS)) payouts = await syncPayouts(admin, reader, deadline + 30000);
  return json({ ok: !error, pages, read: rows.length, written, refill, blankAssets, withAsset: rows.filter((r) => r.raw?.assetId).length, reviews, payouts, error: error || undefined });
});
