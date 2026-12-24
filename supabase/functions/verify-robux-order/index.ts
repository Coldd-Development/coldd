// supabase/functions/verify-robux-order/index.ts
//
// Deploy with:
//   supabase functions deploy verify-robux-order
//
// Confirms a Robux order after the buyer says they've bought the gamepass.
//
// POOL MODEL. The order was served ONE pooled pass, priced to its exact total,
// leased for a fixed window. Proving payment therefore means proving a SALE of
// that pass, for that amount, after that lease began.
//
// Inventory ownership is deliberately no longer used. Pooled passes are reused
// across buyers and orders, and gamepass ownership is permanent - so a buyer who
// legitimately paid for a pass last week still owns it forever, and an ownership
// check would hand them every later order that happened to draw the same pass,
// for free. That is not a hardening detail; it is the reason the old approach
// cannot survive pooling.
//
// Proof, in order (2026-12-01, so a dead Roblox cookie never stops checkout):
//   1. the live group sale ledger (cookie): pass + buyer + amount + after the lease;
//   2. when that can't be read: the stored copy of it (robux_sales);
//   3. the buyer's own inventory (their OAuth token, no cookie): the pass was
//      confirmed NOT owned when the lease began (orders.roblox_unowned_pass_id)
//      and is owned now. Also used when the ledger hasn't listed the sale yet.
// With none of them available, verification fails closed and the order waits
// for the admin override in the Orders panel. roblox_verification_method says
// which proof confirmed each order.
//
// Pay with a shirt (robux-shirt): an order that ever held the group shirt is
// also paid by a sale of the shirt in the group ledger (live, then the stored
// copy) by the order's linked Roblox account, after its first hold, for at
// least the order total, whose ledger key no other order has taken
// (orders.roblox_sale_ref is unique). A purchase after the hold ended still
// counts. A matching purchase by another account during the hold is reported
// back (SHIRT_WRONG_ACCOUNT), never counted.
//
// Body: { orderId }, or { action: "shirt_hold" | "shirt_release", orderId } (_shared/shirt_hold.ts)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { findOwnedGamePasses, findPoolSale, getValidRobloxToken } from "../_shared/roblox.ts";
import { getLeasedPass, releasePass } from "../_shared/roblox_pool.ts";
import { findShirtSale, findStoredShirtSale, syncShirtPrice, type ShirtSale } from "../_shared/roblox_shirt.ts";
import { shirtAction } from "../_shared/shirt_hold.ts";
import { sendOrderReceipt } from "../_shared/email.ts";
import { resolveGiftReceipt } from "../_shared/gift.ts";
import { recordMarketingOptIn } from "../_shared/marketing.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";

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

// A shirt purchase that matched everything but the account. Never payment.
async function shirtWrongAccount(other: ShirtSale) {
  let name = other.buyerName;
  if (!name && other.buyerId) {
    try {
      const r = await fetch(`https://users.roblox.com/v1/users/${other.buyerId}`, { signal: AbortSignal.timeout(5000) });
      if (r.ok) name = String((await r.json()).name || "") || null; else await r.body?.cancel();
    } catch { /* name stays unknown */ }
  }
  return json({ ok: true, verified: false, status: "pending", code: "SHIRT_WRONG_ACCOUNT", otherName: name });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return json({ ok: false, error: "Please sign in." }, 401);

    const admin = createClient(supabaseUrl, serviceKey);

    const reqBody = await req.json().catch(() => ({}));
    const action = String(reqBody.action || "");
    if (action === "shirt_hold" || action === "shirt_release") {
      const r = await shirtAction(admin, userData.user.id, action, reqBody);
      return json(r.body, r.status);
    }
    const orderId = String(reqBody.orderId || "");
    if (!orderId) return json({ ok: false, error: "Missing orderId." }, 400);

    const { data: order, error: orderErr } = await admin
      .from("orders").select("*").eq("id", orderId).single();
    if (orderErr || !order) return json({ ok: false, error: "Order not found." }, 404);
    // A gift order's user_id is the recipient, not the buyer - but it's
    // still the buyer who goes to Roblox and pays, so the buyer is who
    // calls verify. purchased_by_user_id is only ever set for gift orders,
    // so this doesn't loosen the check for a normal (non-gift) order.
    if (order.user_id !== userData.user.id && order.purchased_by_user_id !== userData.user.id) {
      return json({ ok: false, error: "This isn't your order." }, 403);
    }
    if (order.currency !== "robux") return json({ ok: false, error: "Not a Robux order." }, 400);

    if (order.status === "paid") return json({ ok: true, verified: true, status: "paid" });
    if (order.status !== "pending") {
      return json({ ok: false, error: `Order is ${order.status}, not pending.` }, 400);
    }

    // The lease is the source of truth for which pass and which price. If it
    // has already been reclaimed, the window closed and the order must be
    // restarted - re-pricing a pass mid-flight is exactly what the lease exists
    // to prevent.
    const pass = await getLeasedPass(admin, orderId);
    const { data: shirtHold } = await admin.from("roblox_shirt_holds")
      .select("buyer_roblox_id, price_robux, held_at, expires_at").eq("order_id", orderId).maybeSingle();
    if (!pass && !shirtHold) {
      return json({
        ok: true,
        verified: false,
        status: "pending",
        code: "LEASE_EXPIRED",
        message: "This order's payment window expired. Please start the order again - you have not been charged.",
      });
    }

    const tokenSet = await getValidRobloxToken(admin, userData.user.id);
    const buyerId = order.roblox_buyer_id || (tokenSet ? tokenSet.robloxId : null);
    if (!buyerId) {
      return json({ ok: false, error: "Link your Roblox account first.", code: "NOT_LINKED" }, 400);
    }

    // Marks the order paid once (the conditional update is the race guard),
    // hands back the pass and the shirt, and sends the receipt.
    const markPaid = async (method: string, saleRef: string | null) => {
      const patch: Record<string, unknown> = { status: "paid", paid_at: new Date().toISOString(), roblox_verification_method: method };
      if (saleRef) { patch.roblox_sale_ref = saleRef; patch.roblox_pay_method = "shirt"; }
      const { data: won, error: upErr } = await admin.from("orders").update(patch)
        .eq("id", orderId).eq("status", "pending").select("id").maybeSingle();
      if (upErr) {
        if ((upErr as { code?: string }).code === "23505") return "taken" as const;
        throw upErr;
      }
      if (pass) await releasePass(admin, orderId, String(pass.universe_id), String(pass.gamepass_id));
      if (shirtHold) {
        const released = await admin.rpc("shirt_hold_release", { p_order: orderId });
        if (released.data) await syncShirtPrice(admin).catch(() => null);
      }
      if (won) {
        const giftEmail = await resolveGiftReceipt(admin, { id: orderId, user_id: order.user_id, purchased_by_user_id: order.purchased_by_user_id });
        const receipt = await sendOrderReceipt(admin, orderId, giftEmail);
        if (!receipt.ok) console.error("[verify-robux-order] receipt email failed:", receipt.error);
        if (order.marketing_opt_in) await recordMarketingOptIn(admin, giftEmail, order.purchased_by_user_id || order.user_id);
      }
      return "paid" as const;
    };

    // A buyer mistake (wrong amount): the page asks them to contact us on Discord.
    // Paying more than the order is not a mistake: it completes the order.
    const paymentMismatch = () => json({ ok: true, verified: false, status: "pending", code: "PAYMENT_MISMATCH",
      message: "Your Roblox purchase didn't match this order's price, so we couldn't complete it." });

    let shirtOther: ShirtSale | null = null;
    let shirtLedgerDown = false;
    if (shirtHold) {
      const shirtBuyer = String(order.roblox_buyer_id || shirtHold.buyer_roblox_id);
      const shirtPrice = Number(shirtHold.price_robux);
      const look = await findShirtSale(admin, shirtBuyer, shirtPrice, String(shirtHold.held_at), String(shirtHold.expires_at), orderId);
      let shirtSale = look.ok ? look.mine : null;
      let shirtMethod = "shirt_sale";
      if (!shirtSale) {
        const stored = await findStoredShirtSale(admin, shirtBuyer, shirtPrice, String(shirtHold.held_at), orderId);
        if (stored) { shirtSale = stored; shirtMethod = "shirt_sale_stored"; }
      }
      if (shirtSale) {
        const r = await markPaid(shirtMethod, shirtSale.ref);
        if (r === "paid") return json({ ok: true, verified: true, status: "paid" });
      }
      if (look.ok && look.short) return paymentMismatch();
      shirtLedgerDown = !look.ok;
      shirtOther = look.ok ? look.other : null;
      if (!pass) {
        if (shirtOther) return shirtWrongAccount(shirtOther);
        if (shirtLedgerDown) {
          console.error("[verify-robux-order] shirt: sale ledger unavailable", orderId);
          return json({ ok: false, code: "VERIFY_UNAVAILABLE", error: "We can't confirm Robux payments right now. Contact support and we'll complete your order manually - your payment is safe." }, 503);
        }
        return json({ ok: true, verified: false, status: "pending", message: "We haven't seen your shirt purchase yet. Roblox can take a few minutes to report it - try again shortly." });
      }
    }
    if (!pass) return json({ ok: true, verified: false, status: "pending", code: "LEASE_EXPIRED", message: "This order's payment window ended. If you haven't paid yet, start the order again." });

    // Prefer the price actually set on Roblox for this lease over the order
    // total. If those ever disagree, the buyer could only have paid the former.
    const expectedRobux = Number(pass.lease_price_robux ?? order.total_robux ?? 0);
    if (!(expectedRobux > 0)) {
      return json({ ok: false, error: "This order has no confirmed price to verify against." }, 500);
    }

    const gamepassId = String(pass.gamepass_id);
    const leasedAtIso = String(pass.leased_at ?? order.created_at);
    const sale = await findPoolSale(gamepassId, String(buyerId), expectedRobux, leasedAtIso);
    let method = "pool_sale";

    if (!sale.found) {
      const ledgerDown = sale.reason === "NOT_CONFIGURED" || sale.reason === "COOKIE_BROKEN" || sale.reason === "LOOKUP_FAILED";
      let other: "pool_sale_stored" | "pool_ownership" | "not_yet" | "unavailable" = "unavailable";

      // 1) Ledger down: the stored copy of it (robux_sales, synced every minute)
      //    may already hold this sale. Same rules as findPoolSale.
      if (ledgerDown) {
        const { data: stored } = await admin.from("robux_sales").select("id_hash")
          .eq("item_id", Number(gamepassId)).eq("buyer_id", Number(buyerId))
          .gte("created_at", new Date(Date.parse(leasedAtIso) - 120_000).toISOString())
          .gte("amount", Math.floor(expectedRobux * 0.7) - 1)
          .limit(1);
        if (stored && stored.length) other = "pool_sale_stored";
      }

      // 2) No cookie needed: the buyer's own inventory (their OAuth token). The
      //    lease recorded this pass as NOT owned when the order began
      //    (orders.roblox_unowned_pass_id); owned now means it was bought during
      //    this lease, the only time it is on sale, at this order's price. Used
      //    when the ledger is down and when it just hasn't listed the sale yet
      //    (Roblox can take minutes), so the buyer never waits on either.
      //    Owner/admin accounts, which Roblox reports as owning every pass, never
      //    get a baseline (the lease swaps away from "owned" passes), so they
      //    never pass this check.
      if (other === "unavailable" && !sale.nearMiss && order.roblox_unowned_pass_id === gamepassId && tokenSet && String(tokenSet.robloxId) === String(buyerId)) {
        try {
          const owned = await findOwnedGamePasses(tokenSet.accessToken, String(buyerId), [gamepassId]);
          other = owned.has(gamepassId) ? "pool_ownership" : "not_yet";
        } catch (e) {
          console.error("[verify-robux-order] ownership check failed:", e instanceof Error ? e.message : e, orderId);
        }
      }

      if (other === "pool_sale_stored" || other === "pool_ownership") {
        method = other;
        if (ledgerDown) console.warn("[verify-robux-order] ledger unavailable (" + sale.reason + "), confirmed by " + other, orderId);
      } else if (ledgerDown && other === "unavailable") {
        // No proof available at all: fail closed. Never "assume paid".
        console.error("[verify-robux-order] sale ledger unavailable:", sale.reason, orderId);
        return json({
          ok: false,
          code: "VERIFY_UNAVAILABLE",
          error: "We can't confirm Robux payments right now. Contact support and we'll complete your order manually - your payment is safe.",
        }, 503);
      }
    }

    if (method === "pool_sale" && !sale.found) {
      if (shirtOther) return shirtWrongAccount(shirtOther);
      if (sale.nearMiss) return paymentMismatch();
      // Not bought yet (or no proof yet): the page keeps checking. Ownership on
      // its own is never trusted here: Roblox's inventory API reports passes an
      // account manages (group owner/admins) as owned, and pool passes are
      // reused. It only counts against the "not owned when the lease began"
      // baseline above.
      return json({
        ok: true,
        verified: false,
        status: "pending",
        message: "We haven't seen your purchase yet. Roblox can take a few minutes to report it - try again shortly.",
      });
    }

    await markPaid(method, null);
    return json({ ok: true, verified: true, status: "paid" });
  } catch (err) {
    console.error("[verify-robux-order] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
