// Takes an order's coupon use and deal token when the order is created
// (reserve_order_deals in migration 20261214e). A pending order that is
// canceled or fails gives them back, so a limited code or a one-time deal
// cannot be spread over many unpaid orders.
//
// A buyer who left an earlier checkout unpaid (back button on Stripe or PayPal)
// would otherwise be blocked by their own open order until it expires, so
// that order is closed first: its Stripe session is expired, then it is
// canceled. Crypto and Robux orders are left alone, because a payment can
// still arrive for them.
import Stripe from "https://esm.sh/stripe@17?target=deno";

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

type Held = { id: string; user_id: string | null; purchased_by_user_id: string | null; payment_provider: string | null; stripe_checkout_session_id: string | null };
const HELD_COLS = "id, user_id, purchased_by_user_id, payment_provider, stripe_checkout_session_id";

// deno-lint-ignore no-explicit-any
async function closeOwnOpenOrders(admin: any, orderId: string, buyerId: string): Promise<boolean> {
  const { data: me } = await admin.from("orders").select("coupon_code, bundle_token").eq("id", orderId).maybeSingle();
  if (!me) return false;
  const held: Held[] = [];
  if (me.coupon_code) {
    const { data } = await admin.from("orders").select(HELD_COLS)
      .eq("status", "pending").eq("coupon_reserved", true).eq("coupon_code", me.coupon_code).neq("id", orderId).limit(10);
    held.push(...((data ?? []) as Held[]));
  }
  if (me.bundle_token) {
    const { data: deal } = await admin.from("bundle_deals").select("used_order_id").eq("token", me.bundle_token).maybeSingle();
    if (deal?.used_order_id && deal.used_order_id !== orderId) {
      const { data } = await admin.from("orders").select(HELD_COLS).eq("id", deal.used_order_id).eq("status", "pending").maybeSingle();
      if (data) held.push(data as Held);
    }
  }
  let closed = false;
  for (const o of held) {
    if ((o.purchased_by_user_id || o.user_id) !== buyerId) continue;
    if (o.payment_provider === "stripe") {
      if (o.stripe_checkout_session_id) {
        try {
          const s = await stripe().checkout.sessions.retrieve(o.stripe_checkout_session_id);
          if (s.status === "complete") continue;
          if (s.status === "open") await stripe().checkout.sessions.expire(s.id);
        } catch (e) {
          console.error("[deal-reserve] could not close Stripe session:", (e as Error).message);
          continue;
        }
      }
    } else if (o.payment_provider !== "paypal") {
      continue;
    }
    const { data: done } = await admin.from("orders").update({ status: "canceled" }).eq("id", o.id).eq("status", "pending").select("id");
    if (done?.length) closed = true;
  }
  return closed;
}

// Call right after the order row is inserted. On failure the new order is
// canceled and the error is ready to show to the buyer.
// deno-lint-ignore no-explicit-any
export async function reserveOrderDeals(admin: any, orderId: string, buyerId: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  let miss = await reserve(admin, orderId);
  if ((miss === "coupon" || miss === "bundle") && buyerId && await closeOwnOpenOrders(admin, orderId, buyerId)) {
    miss = await reserve(admin, orderId);
  }
  if (!miss) return { ok: true };
  await admin.from("orders").update({ status: "canceled" }).eq("id", orderId).eq("status", "pending");
  return {
    ok: false,
    error: miss === "coupon"
      ? "That discount code has reached its usage limit. Remove it from your cart and try again."
      : miss === "bundle"
      ? "This deal has already been used. Remove it from your cart and try again."
      : "Could not create order.",
  };
}
