// supabase/functions/admin-manage-order/index.ts
//
// Deploy with:
//   supabase functions deploy admin-manage-order
//
// Same auth/is_admin gate as the other admin-* functions. Three actions:
//
//   complete - manually flips a 'pending' order to 'paid'. Real orders
//   normally reach 'paid' automatically via stripe-webhook the moment
//   Stripe confirms payment, so this is only for edge cases (e.g. an
//   out-of-band/manual payment) - it does NOT charge anything.
//
//   refund - actually calls Stripe's refund API against the order's real
//   payment_intent (not just flipping a status flag - a refund that
//   doesn't touch Stripe wouldn't actually return the customer's money).
//   Only allowed on 'paid' orders with a real stripe_payment_intent_id.
//
//   revoke - cuts off download access (get-download-url's ownership check
//   requires status = 'paid') WITHOUT touching payment - for a policy
//   violation or a chargeback dispute where access should stop immediately
//   but the money isn't being returned through this order record. Distinct
//   from refund on purpose; see supabase/orders_revoked_status.sql.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@17?target=deno";
import { notifyUser } from "../_shared/notify.ts";
import { applyOrderGst, recordGstRefund } from "../_shared/gst.ts";
import { paypalFetch, paypalToken } from "../_shared/paypal.ts";
import { staffAudit } from "../_shared/staff_audit.ts";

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

    const { data: profile, error: profileErr } = await admin
      .from("profiles")
      .select("is_admin, role")
      .eq("id", userData.user.id)
      .single();
    // Money and access changes need an owner or admin, not any staff flag
    // (tamper audit 2026-12-20), and every one is logged server-side.
    if (profileErr || !profile?.is_admin || !["owner", "admin"].includes(String(profile.role || ""))) return json({ ok: false, error: "Admin access required." }, 403);
    const callerId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const orderId = String(body.orderId || "");
    const action = body.action === "refund" ? "refund" : body.action === "complete" ? "complete" : body.action === "revoke" ? "revoke" : null;
    if (!orderId || !action) return json({ ok: false, error: "Missing orderId or action." }, 400);

    const { data: order, error: orderErr } = await admin.from("orders").select("*").eq("id", orderId).single();
    if (orderErr || !order) return json({ ok: false, error: "Order not found." }, 404);

    if (action === "complete") {
      if (order.status !== "pending") return json({ ok: false, error: "Only pending orders can be marked completed." }, 400);
      // Marking an order paid unlocks its files without any payment, so an
      // admin can never do it for an order they placed or will receive.
      if (profile.role !== "owner" && (order.user_id === callerId || order.purchased_by_user_id === callerId)) {
        return json({ ok: false, error: "You can't complete your own order. Ask the owner." }, 403);
      }
      const { error: updErr } = await admin
        .from("orders")
        .update({ status: "paid", paid_at: order.paid_at ?? new Date().toISOString() })
        .eq("id", orderId);
      if (updErr) return json({ ok: false, error: "Could not update the order." }, 500);
      // Paid by hand: the country picked at checkout stands for GST.
      await applyOrderGst(admin, orderId, {}, null);
      await staffAudit(admin, callerId, `marked order ${orderId} paid by hand (${order.total_usd ?? "?"} USD, user ${order.user_id ?? "guest"})`);
      if (order.user_id) await notifyUser(admin, order.user_id, "Order completed", "Your order has been marked completed - your download is ready.", "/dashboard");
      return json({ ok: true });
    }

    if (action === "revoke") {
      if (order.status !== "paid") return json({ ok: false, error: "Only paid orders can have their license revoked." }, 400);
      // Reusing refund_reason rather than adding a revoked_reason column -
      // the two are mutually exclusive states (an order is refunded XOR
      // revoked, never both), so one "why this order lost access" field
      // covers both without ambiguity.
      const reason = body.reason ? String(body.reason).slice(0, 500) : "Revoked by staff";
      const { error: updErr } = await admin
        .from("orders")
        .update({ status: "revoked", refund_reason: reason })
        .eq("id", orderId);
      if (updErr) return json({ ok: false, error: "Could not revoke the license." }, 500);
      await staffAudit(admin, callerId, `revoked order ${orderId}: ${reason}`);
      if (order.user_id) await notifyUser(admin, order.user_id, "License revoked", reason, "/dashboard");
      return json({ ok: true });
    }

    // action === "refund"
    if (order.status !== "paid") return json({ ok: false, error: "Only paid orders can be refunded." }, 400);
    if (order.payment_provider === "store_credit") {
      const {error}=await admin.from("orders").update({status:"refunded",refund_reason:String(body.reason||"Store credit refunded").slice(0,500)}).eq("id",orderId).eq("status","paid");
      if(error) return json({ok:false,error:"Could not refund store credit."},500);
      await staffAudit(admin, callerId, `refunded store-credit order ${orderId}`);
      return json({ok:true});
    }
    // Each refund also records its GST adjustment (recordGstRefund), dated today, keyed on the
    // gateway's refund id so the Stripe webhook's charge.refunded copy is not counted twice.
    if (order.stripe_payment_intent_id) {
      const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
        httpClient: Stripe.createFetchHttpClient(),
        apiVersion: "2024-06-20",
      });
      try {
        const refund = await stripe.refunds.create({ payment_intent: order.stripe_payment_intent_id, expand: ["balance_transaction"] });
        const rbt = refund.balance_transaction as Stripe.BalanceTransaction | string | null;
        const refundAud = rbt && typeof rbt === "object" && String(rbt.currency).toLowerCase() === "aud" ? Math.abs(rbt.amount) / 100 : null;
        await recordGstRefund(admin, { orderId, externalId: "stripe:" + refund.id, source: "stripe", refundAud });
      } catch (stripeErr) {
        console.error("[admin-manage-order] stripe refund error:", stripeErr);
        return json({ ok: false, error: "Stripe could not process the refund." }, 500);
      }
    } else if (order.paypal_capture_id) {
      const token = await paypalToken();
      const res = await paypalFetch(`/v2/payments/captures/${order.paypal_capture_id}/refund`, { method: "POST", token, body: "{}" });
      if (!res.ok) {
        console.error("[admin-manage-order] paypal refund error:", res.status, res.data?.name, res.data?.message);
        return json({ ok: false, error: "PayPal could not process the refund." }, 500);
      }
      await recordGstRefund(admin, { orderId, externalId: "paypal:" + String(res.data?.id || order.paypal_capture_id), source: "paypal", refundAud: null });
    } else {
      return json({ ok: false, error: "This order has no payment on file to refund." }, 400);
    }

    const reason = body.reason ? String(body.reason).slice(0, 500) : "Refunded by staff";
    const { error: updErr } = await admin
      .from("orders")
      .update({ status: "refunded", refund_reason: reason })
      .eq("id", orderId);
    if (updErr) return json({ ok: false, error: "Refund succeeded on Stripe but the order record could not be updated - check Stripe directly." }, 500);
    await staffAudit(admin, callerId, `refunded order ${orderId} (${order.payment_provider || "?"}): ${reason}`);
    if (order.user_id) await notifyUser(admin, order.user_id, "Order refunded", reason, "/dashboard");

    return json({ ok: true });
  } catch (err) {
    console.error("[admin-manage-order] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
