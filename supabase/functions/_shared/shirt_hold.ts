// "Can't access the gamepass?" on the Robux checkout: the buyer pays by buying
// the coldd group's shirt instead, priced to the order's Robux total for 5
// minutes. One shirt, so one order holds it at a time. Served by
// verify-robux-order (the project is at its edge function limit):
//   { action: "shirt_hold", orderId }    takes the shirt and sets its price. Answers
//                                        held (with the end time), busy (with when it
//                                        frees up), owned (their account already has
//                                        the shirt) or an error.
//   { action: "shirt_release", orderId } gives the shirt back early ("Use the gamepass").
// The shirt keeps the last order's price after a hold ends or is paid; only the next
// order's hold changes it. roblox-shirt-admin {"action":"sweep"} (pg_cron, every 30 s,
// only when needed) repairs a live hold whose price did not land on Roblox.
import { getValidRobloxToken } from "./roblox.ts";
import { getLeasedPass } from "./roblox_pool.ts";
import { ownsShirt, SHIRT_HOLD_SECONDS, SHIRT_URL, syncShirtPrice, waitForShirtPrice } from "./roblox_shirt.ts";

export type ShirtActionResult = { status: number; body: Record<string, unknown> };

// deno-lint-ignore no-explicit-any
export async function shirtAction(admin: any, userId: string, action: string, body: Record<string, unknown>): Promise<ShirtActionResult> {
  const json = (b: Record<string, unknown>, status = 200): ShirtActionResult => ({ status, body: b });
  const orderId = String(body.orderId || "");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ ok: false, error: "Missing order." }, 400);
  const { data: order } = await admin.from("orders")
    .select("id, user_id, purchased_by_user_id, currency, status, total_robux, roblox_buyer_id, created_at")
    .eq("id", orderId).maybeSingle();
  if (!order) return json({ ok: false, error: "Order not found." }, 404);
  if (order.user_id !== userId && order.purchased_by_user_id !== userId) return json({ ok: false, error: "This isn't your order." }, 403);
  if (order.currency !== "robux") return json({ ok: false, error: "Not a Robux order." }, 400);

  if (action === "shirt_release") {
    const released = await admin.rpc("shirt_hold_release", { p_order: orderId });
    if (released.data) await syncShirtPrice(admin);
    return json({ ok: true });
  }
  if (action !== "shirt_hold") return json({ ok: false, error: "Unknown action." }, 400);

  if (order.status === "paid") return json({ ok: true, paid: true });
  if (order.status !== "pending") return json({ ok: false, error: "This order is no longer open. Start the order again." }, 400);
  if (Date.now() - Date.parse(order.created_at) > 6 * 3600_000) {
    return json({ ok: false, code: "ORDER_OLD", error: "This order is too old to pay with the shirt. Start the order again." }, 400);
  }

  const tokenSet = await getValidRobloxToken(admin, userId);
  const buyerId = String(order.roblox_buyer_id || tokenSet?.robloxId || "");
  if (!buyerId) return json({ ok: false, code: "NOT_LINKED", error: "Link your Roblox account first." }, 400);

  const pass = await getLeasedPass(admin, orderId);
  const price = Math.round(Number(pass?.lease_price_robux ?? order.total_robux ?? 0));
  if (!(price >= 5)) return json({ ok: false, code: "PRICE", error: "This order can't be paid with the shirt." }, 400);

  if (tokenSet && String(tokenSet.robloxId) === buyerId && await ownsShirt(tokenSet.accessToken, buyerId)) {
    return json({ ok: true, owned: true, url: SHIRT_URL });
  }

  const { data: take, error: takeErr } = await admin.rpc("shirt_hold_take", {
    p_order: orderId, p_buyer: buyerId, p_price: price, p_seconds: SHIRT_HOLD_SECONDS,
  });
  if (takeErr || !take) return json({ ok: false, error: "Could not hold the shirt. Try again in a minute." }, 500);
  if (take.busy) return json({ ok: true, busy: true, until: take.until });
  if (!take.ok) {
    return json({ ok: false, code: take.code, error: take.code === "TOO_MANY" ? "You've held the shirt too many times for this order. Use the gamepass, or contact support." : "This order can't be paid with the shirt." }, 400);
  }

  const synced = await syncShirtPrice(admin);
  const live = synced.ok && synced.price === price ? (await waitForShirtPrice(price, 8000)).state : null;
  if (!synced.ok || synced.price !== price || !live || live.price !== price || !live.forSale) {
    await admin.rpc("shirt_hold_release", { p_order: orderId });
    await syncShirtPrice(admin);
    console.error("[robux-shirt] price not set", JSON.stringify({ orderId, price, synced, live }));
    return json({ ok: false, code: "PRICE_FAILED", error: "Roblox didn't take the new price just now. Nothing was charged." }, 502);
  }

  await admin.from("orders").update({ roblox_pay_method: "shirt", roblox_buyer_id: order.roblox_buyer_id || buyerId }).eq("id", orderId).eq("status", "pending");
  return json({ ok: true, held: true, until: take.until, priceRobux: price, url: SHIRT_URL, holdSeconds: SHIRT_HOLD_SECONDS, catalogPrice: live.price });
}
