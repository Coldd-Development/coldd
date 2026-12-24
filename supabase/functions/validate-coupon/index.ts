// supabase/functions/validate-coupon/index.ts
//
// Deploy with:
//   supabase functions deploy validate-coupon
//
// No new secrets required - reuses SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY
// / SUPABASE_ANON_KEY already relied on by the other functions.
//
// Lets checkout.html show a real, server-computed discount before the
// shopper commits to paying, without exposing the coupons table itself
// (no client read policy - this is the only way to check a code). Auth is
// optional, same as create-checkout-session, so guests can apply codes too.
// Uses the same pricing/scope-matching logic as create-checkout-session
// (via _shared/coupon.ts) so the number shown here always matches what
// actually gets charged.
//
// Every reply carries `quote`: what this cart will be charged in USD and in
// Robux with every discount on it. checkout shows that total instead of its own
// sum, which cannot know a product's price limits. { quote: true } without a
// code asks for the quote alone.
//
// Rate limited per caller IP (supabase/rate_limits.sql) - this is the one
// guest-callable function that confirms whether a guessed code is valid,
// so without a limit it's a free oracle for brute-forcing discount codes.
// A shopper trying a code or two never notices; a script trying thousands
// gets 429s.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { type SaleEvent, type PricedLine, activeSaleEvent, applyDealsToRobux, priceItems, resolveCoupon, robuxTotals, usdTotals } from "../_shared/coupon.ts";
import { priceRobuxItems } from "../_shared/roblox.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";
const RATE_LIMIT_MAX = 20;
const QUOTE_LIMIT_MAX = 60; // no code in the request, so nothing to guess
const RATE_LIMIT_WINDOW_SECONDS = 60;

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

// deno-lint-ignore no-explicit-any
async function quoteFor(admin: any, items: any[], lines: PricedLine[], sale: SaleEvent | null, couponUsd: number) {
  const rbx = await priceRobuxItems(admin, items);
  if (rbx.ok) applyDealsToRobux(rbx.lines, lines);
  return { usd: usdTotals(lines, sale, couponUsd), robux: rbx.ok ? robuxTotals(rbx.lines, lines, sale, couponUsd) : null };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);
    const body = await req.json().catch(() => ({}));
    const quoteOnly = !!body.quote && !String(body.code || "").trim();

    // Cloudflare's cf-connecting-ip is the real client; the first
    // x-forwarded-for hop is whatever the client sent. No IP at all shares one
    // bucket rather than skipping the check.
    const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",").pop() || "unknown").trim();
    const { data: allowed, error: rlErr } = await admin.rpc("check_rate_limit", {
      p_key: `${quoteOnly ? "quote" : "coupon"}:${ip}`,
      p_max: quoteOnly ? QUOTE_LIMIT_MAX : RATE_LIMIT_MAX,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
    });
    // Fail open on the limiter itself erroring - a broken rate-limit table
    // must never take down checkout's discount-code field.
    if (!rlErr && allowed === false) {
      return json({ ok: false, error: "Too many attempts. Please wait a minute and try again." }, 429);
    }

    // Who is asking decides which offers and deals price the cart, and whether an
    // unpaid order holding the code is their own. Guests have no account.
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: userData } = await userClient.auth.getUser();
    const buyerId = userData?.user?.id ?? null;

    // Items flagged addonOnly are add-ons for a product the buyer already owns: no product to price.
    const items = (Array.isArray(body.items) ? body.items : []).filter((i: { addonOnly?: boolean }) => !i?.addonOnly);

    const priced = quoteOnly && !items.length
      ? { ok: true as const, lines: [] as PricedLine[], subtotal: 0 }
      : await priceItems(admin, items, { bundleToken: body.bundleToken ? String(body.bundleToken) : undefined, userId: buyerId });
    if (!priced.ok) return json({ ok: false, error: priced.error }, 400);
    const sale = await activeSaleEvent(admin);

    if (quoteOnly) return json({ ok: true, quote: await quoteFor(admin, items, priced.lines, sale, 0) });

    const result = await resolveCoupon(admin, String(body.code || ""), priced.lines, buyerId);
    if (!result.ok) return json({ ok: false, error: result.error }, 400);

    return json({
      ok: true,
      code: result.code,
      discountUsd: result.discount,
      subtotalUsd: priced.subtotal,
      totalUsd: Math.max(0, Math.round((priced.subtotal - result.discount) * 100) / 100),
      note: result.note,
      quote: await quoteFor(admin, items, priced.lines, sale, result.discount),
    });
  } catch (err) {
    console.error("[validate-coupon] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
