// supabase/functions/get-post-purchase-upsell/index.ts
//
// Deploy with:
//   supabase functions deploy get-post-purchase-upsell
//
// Backs the success page's "Build more for less" - same trust model as
// get-order-by-session (possession of the Stripe session id or order id
// is the capability; no auth check needed, guest checkout included) since
// this is called from the exact same page, right after that lookup
// already succeeded.
//
// Finds other active products sharing a genre with what was just bought
// (the same get_checkout_cross_sell ranking the checkout uses) and makes two
// offers on them:
//   - each one ITEM_PCT off: a bundle_deals token that lasts EXPIRES_DAYS, as before.
//   - all of them ALL_PCT off: a second token that only lives while the buyer is
//     on the success page. It is made once per order, never sent to the browser
//     until "Buy all" is pressed, kept alive by the open page (action "ping",
//     every minute, ALL_TTL_SECONDS each time), voided when the page is left
//     (action "leave"), and turned into a CLAIM_SECONDS window to pay by
//     action "claim". A reload counts as leaving: the offer is gone after it.
//
// Body: { sessionId | orderId, action?: "offer" | "ping" | "leave" | "claim" }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { verifyOrderAccess } from "../_shared/order_access.ts";
import { mintBundleDeal } from "../_shared/discount_codes.ts";
import { allocateCents } from "../_shared/coupon.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";
const ITEM_PCT = 25;
// Price anchor (owner 2026-12-20): the highest-priced offer that floors still
// let go at least ANCHOR_MIN_REAL_PCT off takes ANCHOR_PCT, the rest ITEM_PCT.
// Picked once when the order's token is minted and stored on it (anchor_slug,
// anchor_pct), so a reload and checkout always agree.
const ANCHOR_PCT = 40;
const ANCHOR_MIN_REAL_PCT = 30;
const ALL_PCT = 50; // every offered product together, on this page only
const LIMIT = 6;
const EXPIRES_DAYS = 3;
const ALL_TTL_SECONDS = 180; // the open page extends this every minute
const ALL_MAX_SECONDS = 60 * 60; // never kept alive longer than an hour on one page
const CLAIM_SECONDS = 30 * 60; // time to pay after pressing "Buy all"
const NONFREE_MIN_USD = 0.01; // must match _shared/coupon.ts

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), "Content-Type": "application/json" },
  });
}

const isoIn = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

// deno-lint-ignore no-explicit-any
type Row = any;

const OFFER_WINDOW_MS = 24 * 60 * 60 * 1000;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => ({}));
    const sessionId = String(body.sessionId || "");
    const orderId = String(body.orderId || "");
    const action = String(body.action || "offer");
    if (!sessionId && !orderId) return json({ ok: false, error: "Missing order reference." }, 400);

    const query = admin.from("orders").select("id, user_id, purchased_by_user_id, claim_token_hash, is_test, status, paid_at, created_at, order_items(product_slug)");
    const { data: order } = await (orderId ? query.eq("id", orderId) : query.eq("stripe_checkout_session_id", sessionId)).maybeSingle();
    if (!order || order.status !== "paid") return json({ ok: true, items: [] });
    // Offers and the "Buy all" token are only for the buyer (their account, or
    // the guest link's token). Keeping an offer alive or ending it needs no proof.
    if (action !== "ping" && action !== "leave") {
      const authHeader = req.headers.get("Authorization") || "";
      const getUserId = async (): Promise<string | null> => {
        if (!authHeader) return null;
        const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
        const { data } = await userClient.auth.getUser();
        return data?.user?.id ?? null;
      };
      const access = await verifyOrderAccess(order, getUserId, String(body.token ?? body.t ?? ""), { requirePaid: true, windowMs: OFFER_WINDOW_MS });
      if (!access.ok) return json({ ok: true, items: [] });
    }
    // The offer belongs to the success page right after paying. Without a limit an
    // old order id minted a fresh discount token for anyone, again and again.
    const paidMs = new Date(order.paid_at || order.created_at).getTime();
    if (!(paidMs > Date.now() - OFFER_WINDOW_MS)) return json({ ok: true, items: [], state: "ended" });

    // The order's "buy all" offer, if one was made.
    const { data: allRowData } = await admin
      .from("bundle_deals")
      .select("token, slugs, created_at, expires_at, claimed_at")
      .eq("order_id", order.id)
      .eq("source", "post_purchase_all")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const allRow: Row = allRowData;
    const now = Date.now();
    const live = (r: Row) => !!r && (!r.expires_at || new Date(r.expires_at).getTime() > now);
    const allState = !allRow ? "none" : allRow.claimed_at ? (live(allRow) ? "claimed" : "ended") : (live(allRow) ? "active" : "ended");

    if (action === "ping") {
      if (allState !== "active") return json({ ok: true, state: allState });
      const cap = new Date(allRow.created_at).getTime() + ALL_MAX_SECONDS * 1000;
      const next = Math.min(cap, now + ALL_TTL_SECONDS * 1000);
      await admin.from("bundle_deals").update({ expires_at: new Date(next).toISOString() }).eq("token", allRow.token).is("claimed_at", null);
      return json({ ok: true, state: next > now ? "active" : "ended" });
    }
    if (action === "leave") {
      if (allState === "active") {
        await admin.from("bundle_deals").update({ expires_at: new Date(now).toISOString() }).eq("token", allRow.token).is("claimed_at", null);
      }
      return json({ ok: true, state: allState === "active" ? "ended" : allState });
    }
    if (action === "claim") {
      if (allState === "claimed") return json({ ok: true, state: "claimed", token: allRow.token, slugs: allRow.slugs, expiresAt: allRow.expires_at });
      if (allState !== "active") return json({ ok: false, state: allState, error: "This offer has ended." });
      const expiresAt = isoIn(CLAIM_SECONDS);
      const { data: claimed } = await admin
        .from("bundle_deals")
        .update({ claimed_at: new Date(now).toISOString(), expires_at: expiresAt })
        .eq("token", allRow.token).is("claimed_at", null).gt("expires_at", new Date(now).toISOString())
        .select("token, slugs, expires_at")
        .maybeSingle();
      if (!claimed) return json({ ok: false, state: "ended", error: "This offer has ended." });
      return json({ ok: true, state: "claimed", token: claimed.token, slugs: claimed.slugs, expiresAt: claimed.expires_at });
    }

    // deno-lint-ignore no-explicit-any
    const boughtSlugs: string[] = (order.order_items || []).map((i: any) => i.product_slug).filter(Boolean);
    if (!boughtSlugs.length) return json({ ok: true, items: [] });

    // A reload shows the same products and reuses the order's 25% token.
    const { data: eachRow } = await admin
      .from("bundle_deals")
      .select("token, slugs, expires_at, anchor_slug, anchor_pct")
      .eq("order_id", order.id)
      .eq("source", "post_purchase")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let candidateSlugs: string[] = eachRow && live(eachRow) ? eachRow.slugs : [];
    if (!candidateSlugs.length) {
      const { data: candidateRows } = await admin.rpc("get_checkout_cross_sell", { p_slugs: boughtSlugs, p_limit: LIMIT, p_user_id: order.user_id ?? null });
      // deno-lint-ignore no-explicit-any
      candidateSlugs = (candidateRows || []).map((r: any) => r.product_slug);
    }
    if (!candidateSlugs.length) return json({ ok: true, items: [] });

    const { data: products } = await admin
      .from("products")
      .select("slug, title, description, image, price_usd, product_legal(min_sale_usd, disallow_sales, max_discount_pct, can_be_free)")
      .in("slug", candidateSlugs)
      .eq("is_active", true)
      .gt("price_usd", 0);
    // deno-lint-ignore no-explicit-any
    const eligible = (products || []).filter((p: any) => {
      const legal = Array.isArray(p.product_legal) ? p.product_legal[0] : p.product_legal;
      return !legal?.disallow_sales;
    }).sort((a: Row, b: Row) => candidateSlugs.indexOf(a.slug) - candidateSlugs.indexOf(b.slug));
    if (!eligible.length) return json({ ok: true, items: [] });
    const slugs = eligible.map((p: { slug: string }) => p.slug);

    // deno-lint-ignore no-explicit-any
    const floorOf = (p: any) => {
      const legal = Array.isArray(p.product_legal) ? p.product_legal[0] : p.product_legal;
      const list = Number(p.price_usd);
      const minSaleUsd = Number(legal?.min_sale_usd) || 0;
      const maxPct = Math.max(0, Math.min(100, Number(legal?.max_discount_pct) || 0));
      const pctFloor = maxPct > 0 ? Math.round(list * (1 - maxPct / 100) * 100) / 100 : 0;
      return Math.max(minSaleUsd, pctFloor, legal?.can_be_free ? 0 : NONFREE_MIN_USD);
    };
    const priceAt = (list: number, floor: number, pct: number) => Math.min(list, Math.max(Math.round(list * (1 - pct / 100) * 100) / 100, floor));

    let token = eachRow && live(eachRow) ? eachRow.token : null;
    let tokenExpiresAt = eachRow && live(eachRow) ? eachRow.expires_at : null;
    let anchorSlug: string | null = token ? (eachRow?.anchor_slug || null) : null;
    let anchorPct = token && anchorSlug ? Number(eachRow?.anchor_pct) || 0 : 0;
    if (!token) {
      // deno-lint-ignore no-explicit-any
      const pick = eligible.filter((p: any) => {
        const list = Number(p.price_usd);
        return list > 0 && priceAt(list, floorOf(p), ANCHOR_PCT) <= Math.round(list * (1 - ANCHOR_MIN_REAL_PCT / 100) * 100) / 100;
      // deno-lint-ignore no-explicit-any
      }).sort((a: any, b: any) => Number(b.price_usd) - Number(a.price_usd))[0];
      anchorSlug = pick ? pick.slug : null;
      anchorPct = pick ? ANCHOR_PCT : 0;
      token = await mintBundleDeal(admin, {
        slugs, itemPct: ITEM_PCT, bundlePct: 0, source: "post_purchase",
        userId: order.user_id, orderId: order.id, expiresInDays: EXPIRES_DAYS,
        anchorSlug, anchorPct,
      });
      tokenExpiresAt = isoIn(EXPIRES_DAYS * 86_400);
    }
    if (!token) return json({ ok: true, items: [] });
    if (!anchorSlug || !slugs.includes(anchorSlug)) { anchorSlug = null; anchorPct = 0; }

    // The page-only offer: made once per order, only with 2+ products. Its
    // token stays on the server until "Buy all" is pressed. user_id stays
    // empty so the dashboard's get-my-bundle-deal never hands it out.
    let state = allState;
    if (state === "none" && eligible.length >= 2) {
      const allToken = await mintBundleDeal(admin, {
        slugs, itemPct: ITEM_PCT, bundlePct: ALL_PCT - ITEM_PCT, source: "post_purchase_all",
        orderId: order.id, expiresInSeconds: ALL_TTL_SECONDS,
        anchorSlug, anchorPct,
      });
      state = allToken ? "active" : "none";
    } else if (state !== "none" && allRow && allRow.slugs.join(",") !== slugs.join(",")) {
      // The 25% list changed after the 50% offer was made (a product went off sale): the
      // offer covers its own list, which is no longer what is shown.
      state = "ended";
    }

    // Prices exactly as priceItems() (_shared/coupon.ts) will charge them,
    // floors included, so the page never promises less than checkout takes.
    // deno-lint-ignore no-explicit-any
    const items = eligible.map((p: any) => {
      const list = Number(p.price_usd);
      const floor = floorOf(p);
      const isAnchor = p.slug === anchorSlug;
      return {
        slug: p.slug,
        title: p.title,
        description: p.description || "",
        image: p.image,
        priceUsd: list,
        itemPriceUsd: priceAt(list, floor, isAnchor ? anchorPct : ITEM_PCT),
        bundlePriceUsd: priceAt(list, floor, ALL_PCT),
        anchor: isAnchor,
        floorUsd: floor,
      };
    // deno-lint-ignore no-explicit-any
    }).sort((a: any, b: any) => Number(b.anchor) - Number(a.anchor));

    // "Buy all" prices are rounded together exactly as priceItems() does for a full bundle,
    // so the deal is exactly half the list total (floors aside).
    const free = items.filter((it: Row) => it.bundlePriceUsd > it.floorUsd);
    if (free.length >= 2) {
      const prices = allocateCents(free.map((it: Row) => it.priceUsd * (1 - ALL_PCT / 100)));
      free.forEach((it: Row, i: number) => { it.bundlePriceUsd = Math.max(prices[i], it.floorUsd); });
    }
    items.forEach((it: Row) => { delete it.floorUsd; });

    return json({
      // bundlePct describes `token` (no extra for taking them all); the 50% offer is `all`.
      ok: true, token, tokenExpiresAt, itemPct: ITEM_PCT, anchorPct: anchorSlug ? anchorPct : 0, bundlePct: 0, items,
      all: { state, pct: ALL_PCT, pingSeconds: 60, expiresAt: state === "claimed" ? allRow.expires_at : null },
    });
  } catch (err) {
    console.error("[get-post-purchase-upsell] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
