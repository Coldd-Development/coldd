// Takes an order's coupon use and deal token when the order is created
// (reserve_order_deals in migration 20261214e). A pending order that is
// canceled or fails gives them back, so a limited code or a one-time deal
// cannot be spread over many unpaid orders.
//
// A buyer who left an earlier checkout unpaid (back button, a refresh, a closed
// tab) would otherwise be blocked by their own open order until it expires, so
// that order is closed first, once nothing shows a payment on its way:
//   Stripe  its session is not complete, and is expired
//   crypto  the provider has seen no coins for its address
//   Robux   the buyer does not own its gamepass, which is taken off sale
// An order that may be getting paid is left alone and the buyer is told so.
import Stripe from "https://esm.sh/stripe@17?target=deno";
import { ownUnpaidHolds } from "./coupon.ts";
import { npGetPayment } from "./crypto.ts";
import { findOwnedGamePasses, getValidRobloxToken } from "./roblox.ts";
import { getLeasedPass, releasePass } from "./roblox_pool.ts";

type Miss = "coupon" | "bundle" | "order" | "error" | null;

// deno-lint-ignore no-explicit-any
async function reserve(admin: any, orderId: string): Promise<Miss> {
  const { data, error } = await admin.rpc("reserve_order_deals", { p_order: orderId });
  if (error) {
    console.error("[deal-reserve] reserve_order_deals failed:", error.message);
    return "error";
  }
  return (data as Miss) ?? null;
}

let stripeClient: Stripe | null = null;
function stripe(): Stripe {
  if (!stripeClient) {
    stripeClient = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
      httpClient: Stripe.createFetchHttpClient(),
      apiVersion: "2024-06-20",
    });
  }
  return stripeClient;
}

type Held = {
  id: string; user_id: string | null; purchased_by_user_id: string | null; payment_provider: string | null; currency: string | null;
  stripe_checkout_session_id: string | null; crypto_pay: { id?: string } | null; roblox_buyer_id: string | null;
};
const HELD_COLS = "id, user_id, purchased_by_user_id, payment_provider, currency, stripe_checkout_session_id, crypto_pay, roblox_buyer_id";

// Makes sure no payment can be on its way for an unpaid order, and stops new
// ones where that is possible. false: leave the order alone.
// deno-lint-ignore no-explicit-any
async function stopPayment(admin: any, o: Held): Promise<boolean> {
  try {
    if (o.payment_provider === "stripe") {
      if (!o.stripe_checkout_session_id) return true;
      const s = await stripe().checkout.sessions.retrieve(o.stripe_checkout_session_id);
      if (s.status === "complete") return false;
      if (s.status === "open") await stripe().checkout.sessions.expire(s.id);
      return true;
    }
    if (o.payment_provider === "paypal") return true;
    if (o.payment_provider === "crypto") {
      if (!o.crypto_pay?.id) return true; // no address was ever given out
      const p = await npGetPayment(String(o.crypto_pay.id));
      return ["waiting", "expired"].includes(p.status) && !(p.actuallyPaid > 0);
    }
    if (String(o.currency || "").toLowerCase() === "robux") {
      const { data: shirt, error } = await admin.from("roblox_shirt_holds").select("order_id").eq("order_id", o.id).maybeSingle();
      if (error || shirt) return false;
      const pass = await getLeasedPass(admin, o.id);
      if (!pass) return true;
      const token = await getValidRobloxToken(admin, String(o.purchased_by_user_id || o.user_id));
      if (!token) return false;
      const passId = String(pass.gamepass_id);
      const owned = await findOwnedGamePasses(token.accessToken, String(o.roblox_buyer_id || token.robloxId), [passId]);
      if (owned.has(passId)) return false;
      await releasePass(admin, o.id, String(pass.universe_id), passId);
      return true;
    }
  } catch (e) {
    console.error("[deal-reserve] could not close order", o.id, (e as Error).message);
  }
  return false;
}

// deno-lint-ignore no-explicit-any
async function closeOwnOpenOrders(admin: any, orderId: string, buyerId: string | null): Promise<{ closed: boolean; paying: boolean }> {
  const result = { closed: false, paying: false };
  const { data: me } = await admin.from("orders").select("coupon_code, bundle_token").eq("id", orderId).maybeSingle();
  if (!me) return result;
  const held: Held[] = [];
  if (me.coupon_code) {
    const { data: coupon } = await admin.from("coupons").select("usage_limit").eq("code", me.coupon_code).maybeSingle();
    held.push(...(await ownUnpaidHolds(admin, me.coupon_code, coupon?.usage_limit ?? null, buyerId, HELD_COLS) as Held[]));
  }
  if (me.bundle_token) {
    const { data: deal } = await admin.from("bundle_deals").select("used_order_id").eq("token", me.bundle_token).maybeSingle();
    if (deal?.used_order_id && deal.used_order_id !== orderId) {
      const { data } = await admin.from("orders").select(HELD_COLS).eq("id", deal.used_order_id).eq("status", "pending").maybeSingle();
      if (data && buyerId && (data.purchased_by_user_id || data.user_id) === buyerId) held.push(data as Held);
    }
  }
  const seen = new Set<string>([orderId]);
  for (const o of held) {
    if (seen.has(o.id)) continue;
    seen.add(o.id);
    if (!(await stopPayment(admin, o))) { result.paying = true; continue; }
    const { data: done } = await admin.from("orders").update({ status: "canceled" }).eq("id", o.id).eq("status", "pending").select("id");
    if (done?.length) result.closed = true;
  }
  return result;
}

// Call right after the order row is inserted. On failure the new order is
// canceled and the error is ready to show to the buyer.
// deno-lint-ignore no-explicit-any
export async function reserveOrderDeals(admin: any, orderId: string, buyerId: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  let miss = await reserve(admin, orderId);
  let paying = false;
  if (miss === "coupon" || miss === "bundle") {
    const own = await closeOwnOpenOrders(admin, orderId, buyerId);
    paying = own.paying;
    if (own.closed) miss = await reserve(admin, orderId);
  }
  if (!miss) return { ok: true };
  await admin.from("orders").update({ status: "canceled" }).eq("id", orderId).eq("status", "pending");
  return {
    ok: false,
    error: paying && (miss === "coupon" || miss === "bundle")
      ? "You already used this discount on an order that may still be getting paid. Check your dashboard, or try again in 15 minutes."
      : miss === "coupon"
      ? "That discount code has reached its usage limit. Remove it from your cart and try again."
      : miss === "bundle"
      ? "This deal has already been used. Remove it from your cart and try again."
      : "Could not create order.",
  };
}
