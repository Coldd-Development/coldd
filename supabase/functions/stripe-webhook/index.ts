// supabase/functions/stripe-webhook/index.ts
//
// IMPORTANT: this function is called by Stripe's servers directly, so it
// never receives a Supabase user JWT. It MUST be deployed with the JWT
// verification switch turned off, or every delivery will 401 before this
// code even runs:
//
//   supabase functions deploy stripe-webhook --no-verify-jwt
//
// Required secrets (set once):
//   supabase secrets set STRIPE_SECRET_KEY=sk_test_...
//   supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...          <- from the
//     Stripe Dashboard webhook endpoint you create pointing at this
//     function's URL, subscribed to checkout.session.completed.
//
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically by
// the Edge Functions runtime.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@17?target=deno";
import { sendOrderReceipt } from "../_shared/email.ts";
import { resolveGiftReceipt } from "../_shared/gift.ts";
import { recordMarketingOptIn } from "../_shared/marketing.ts";
import { isCronCall } from "../_shared/cron.ts";
import { applyOrderGst, recordGstRefund, type GatewayMoney } from "../_shared/gst.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  httpClient: Stripe.createFetchHttpClient(),
  apiVersion: "2024-06-20",
});

// Adaptive Pricing lets a buyer pay in their own currency. On API versions
// before 2025-03-31 (ours is 2024-06-20, and webhook events use the account's
// default version) the session's currency and amount_total are what the buyer
// paid (e.g. AUD) and currency_conversion holds the amount in the currency the
// session was made in; from 2025-03-31 the session keeps its own currency and
// the buyer's side moves to presentment_details. Read the session's own money
// either way, so an AUD payment of a USD order is not held as a mismatch.
type SessionMoneyIn = { currency?: string | null; amount_total?: number | null; currency_conversion?: { source_currency?: string | null; amount_total?: number | null } | null };
function sessionMoney(session: SessionMoneyIn) {
  const conv = session.currency_conversion;
  if (conv && conv.source_currency && typeof conv.amount_total === "number") {
    return { currency: String(conv.source_currency).toLowerCase(), cents: conv.amount_total };
  }
  return { currency: String(session.currency || "").toLowerCase(), cents: Number(session.amount_total ?? NaN) };
}

const EVENTS = [
  "checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed",
  "checkout.session.expired", "charge.refunded", "charge.dispute.created", "charge.dispute.closed",
];

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  // Setup, cron secret only: adds any event this function handles that the
  // Stripe endpoint is not subscribed to yet. Never removes one.
  if (req.headers.get("x-cron-secret") !== null) {
    if (!(await isCronCall(req))) return new Response("Not permitted", { status: 403 });
    const { action } = await req.json().catch(() => ({ action: "" }));
    if (action !== "register" && action !== "status") return new Response("Unknown action", { status: 400 });
    const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/stripe-webhook`;
    try {
      let hook = (await stripe.webhookEndpoints.list({ limit: 100 })).data.find((w: Stripe.WebhookEndpoint) => w.url === url);
      if (!hook) return Response.json({ ok: false, error: "No Stripe endpoint for this function." }, { status: 404 });
      const have = hook.enabled_events;
      if (action === "register" && !have.includes("*") && EVENTS.some((e) => !have.includes(e))) {
        hook = await stripe.webhookEndpoints.update(hook.id, {
          enabled_events: [...new Set([...have, ...EVENTS])] as Stripe.WebhookEndpointUpdateParams.EnabledEvent[],
        });
      }
      return Response.json({ ok: true, livemode: hook.livemode, status: hook.status, events: hook.enabled_events });
    } catch (e) {
      return Response.json({ ok: false, error: (e as Error).message }, { status: 502 });
    }
  }

  const signature = req.headers.get("stripe-signature") ?? "";
  // Signature verification needs the exact raw byte string Stripe signed -
  // read as text, never as parsed-then-reserialized JSON.
  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    // constructEventAsync (not the sync constructEvent) - the sync version
    // calls into Node's crypto module and does not work in Deno. This is the
    // single easiest thing to get wrong here.
    event = await stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      Deno.env.get("STRIPE_WEBHOOK_SECRET")!,
    );
  } catch (err) {
    console.error("[stripe-webhook] signature verification failed:", err);
    return new Response("Invalid signature", { status: 400 });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      if(session.payment_status!=="paid")return new Response(JSON.stringify({received:true,pending:true}),{status:200});
      const orderId = session.metadata?.order_id;
      const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;

      if (orderId) {
        // The session must be the one this order made, for the amount and
        // currency it was made for. Anything else is held for the owner.
        const { data: expect } = await admin.from("orders").select("stripe_checkout_session_id, stripe_charge_amount, stripe_charge_currency").eq("id", orderId).maybeSingle();
        const wantCents = Math.round(Number(expect?.stripe_charge_amount ?? NaN) * 100);
        const paid = sessionMoney(session as unknown as SessionMoneyIn);
        const gotCents = paid.cents;
        const sameSession = !!expect && expect.stripe_checkout_session_id === session.id;
        const sameMoney = String(expect?.stripe_charge_currency || "").toLowerCase() === paid.currency
          && Number.isFinite(wantCents) && Number.isFinite(gotCents) && Math.abs(gotCents - wantCents) <= Math.max(5, Math.round(wantCents * 0.01));
        if (!sameSession || !sameMoney) {
          console.error("[stripe-webhook] session does not match its order:", orderId, session.id);
          await admin.from("admin_todos").insert({ title: `Stripe payment ${session.id} does not match order ${orderId} (session or amount). Check it in Stripe before giving access.`.slice(0, 300), kind: "payment_check", message_id: "stripe-mismatch:" + session.id });
          return new Response(JSON.stringify({ received: true, held: true }), { status: 200 });
        }
        // Idempotent: only rows still 'pending' get flipped, so a replayed
        // webhook delivery (Stripe retries on anything but a 2xx) is a no-op -
        // .select() lets us tell whether this delivery was the one that
        // actually transitioned the order, so the receipt below only goes out
        // once per order. The coupon use was taken when the order was created.
        const { data: updated, error } = await admin
          .from("orders")
          .update({ status: "paid", stripe_payment_intent_id: paymentIntentId, receipt_email: session.customer_details?.email || session.customer_email || null, paid_at: new Date().toISOString() })
          .eq("id", orderId)
          .eq("status", "pending")
          .select("coupon_code, user_id, purchased_by_user_id, marketing_opt_in")
          .single();
        if (error && error.code !== "PGRST116") throw error;

        // Payment details from Stripe: the method and fee (Analytics), and the card and billing
        // country plus the AUD amount Stripe settled (GST). Read before the receipt so a tax
        // invoice can show the GST. Never allowed to fail the webhook.
        if (paymentIntentId) {
          try {
            const pi = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] });
            const ch = pi.latest_charge as Stripe.Charge | null;
            const d = ch?.payment_method_details;
            let bt = ch?.balance_transaction as Stripe.BalanceTransaction | string | null | undefined;
            if (!(bt && typeof bt === "object")) {
              // The balance transaction can appear a moment after the charge: try once more.
              await new Promise((r) => setTimeout(r, 1500));
              bt = ((await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge.balance_transaction"] })).latest_charge as Stripe.Charge | null)?.balance_transaction as Stripe.BalanceTransaction | string | null | undefined;
            }
            const method = d ? (d.type === "card" && d.card?.wallet?.type ? d.card.wallet.type : d.type) : null;
            const patch: Record<string, unknown> = {};
            if (method) patch.payment_method = method;
            // Stripe's actual fee on this payment, in the account's settlement currency.
            if (bt && typeof bt === "object" && typeof bt.fee === "number") {
              patch.processor_fee = bt.fee / 100;
              patch.processor_fee_currency = String(bt.currency || "").toUpperCase();
            }
            if (Object.keys(patch).length) await admin.from("orders").update(patch).eq("id", orderId);
            // GST: the account settles in AUD, so the balance transaction is what was paid in
            // AUD (exchange_rate is Stripe's own conversion). Afterpay/Zip only serve Australia.
            const bnpl = d?.type === "afterpay_clearpay" || d?.type === "zip";
            const billing = ch?.billing_details?.address?.country || (bnpl ? "AU" : null);
            let money: GatewayMoney | null = null;
            if (bt && typeof bt === "object" && typeof bt.amount === "number" && String(bt.currency).toLowerCase() === "aud") {
              money = { totalAud: bt.amount / 100, fxRate: typeof bt.exchange_rate === "number" ? bt.exchange_rate : 1, fxSource: "stripe_balance_transaction" };
            }
            await applyOrderGst(admin, orderId, { card: d?.card?.country ?? null, billing }, money);
          } catch (e) { console.error("[stripe-webhook] payment details:", (e as Error).message); }
        }

        if (updated) {
          // Awaited, not fire-and-forget: a Deno Edge Function's isolate can
          // be torn down as soon as the response below is sent, which would
          // silently drop an un-awaited send before Resend ever received it.
          // Stripe Checkout always collects an email on its own hosted page,
          // even for guests, so this is present regardless of account status.
          const guestEmail = session.customer_details?.email || session.customer_email || null;
          // For a gift order the buyer's own email (from Stripe's own
          // hosted page) already IS the correct receipt address - but the
          // gift lookup below also fires the recipient's "you received a
          // gift" notification, so it always runs; its returned email only
          // overrides guestEmail when actually present.
          const giftEmail = await resolveGiftReceipt(admin, { id: orderId, user_id: updated.user_id, purchased_by_user_id: updated.purchased_by_user_id });
          const receipt = await sendOrderReceipt(admin, orderId, giftEmail || guestEmail);
          if (!receipt.ok) console.error("[stripe-webhook] receipt email failed:", receipt.error);
          if (updated.marketing_opt_in) await recordMarketingOptIn(admin, guestEmail, updated.purchased_by_user_id || updated.user_id);
        }
      }
    } else if (event.type === "charge.refunded") {
      // A refund (from the admin or the Stripe dashboard) takes its share of the GST back,
      // dated on the refund. Each Stripe refund id is recorded once.
      const charge = event.data.object as Stripe.Charge;
      const piId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id ?? null;
      if (piId) {
        const { data: o } = await admin.from("orders").select("id").eq("stripe_payment_intent_id", piId).maybeSingle();
        if (o) {
          const refunds = await stripe.refunds.list({ payment_intent: piId, limit: 100, expand: ["data.balance_transaction"] });
          for (const r of refunds.data) {
            if (r.status !== "succeeded") continue;
            const rbt = r.balance_transaction as Stripe.BalanceTransaction | string | null;
            const refundAud = rbt && typeof rbt === "object" && String(rbt.currency).toLowerCase() === "aud" ? Math.abs(rbt.amount) / 100 : null;
            await recordGstRefund(admin, { orderId: o.id, externalId: "stripe:" + r.id, source: "stripe", refundAud, refundedAt: new Date(r.created * 1000) });
          }
          // A full refund made in the Stripe dashboard closes the order too, so its downloads stop.
          if (charge.refunded) {
            await admin.from("orders").update({ status: "refunded", refund_reason: "Refunded in Stripe" }).eq("id", o.id).eq("status", "paid");
          }
        }
      }
    } else if (event.type === "charge.dispute.created") {
      // A chargeback: the buyer asked their bank for the money back, so the
      // order stops unlocking files until the dispute is settled.
      const dispute = event.data.object as Stripe.Dispute;
      const pi = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id ?? null;
      if (pi) {
        const { data: hit } = await admin.from("orders")
          .update({ status: "revoked", refund_reason: "Card dispute " + dispute.id })
          .eq("stripe_payment_intent_id", pi).eq("status", "paid").select("id");
        for (const r of hit ?? []) {
          await admin.from("admin_todos").insert({ title: `Card dispute ${dispute.id} opened on order ${r.id}. Its downloads are off; answer the dispute in Stripe.`.slice(0, 300), kind: "payment_check", message_id: "dispute:" + dispute.id + ":" + r.id });
        }
      }
    } else if (event.type === "charge.dispute.closed") {
      // Terms 4.1(d): when the payment stands, the buyer gets their downloads
      // back. The exact reason must match, so an order staff revoked for
      // something else stays revoked.
      const dispute = event.data.object as Stripe.Dispute;
      if (dispute.status === "won" || dispute.status === "warning_closed") {
        const { data: hit, error } = await admin.from("orders").update({ status: "paid", refund_reason: null })
          .eq("status", "revoked").eq("refund_reason", "Card dispute " + dispute.id).select("id");
        if (error) throw error;
        for (const r of hit ?? []) {
          await admin.from("admin_todos").insert({ title: `Card dispute ${dispute.id} on order ${r.id} closed and the payment stands. Its downloads are back on.`.slice(0, 300), kind: "payment_check", message_id: "dispute-closed:" + dispute.id + ":" + r.id });
        }
      }
    } else if (event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.order_id;
      if (orderId) {
        const {error}=await admin.from("orders").update({ status: "failed" }).eq("id", orderId).eq("status","pending");
        if(error)throw error;
      }
    }
  } catch (err) {
    console.error("[stripe-webhook] handler error:", err);
    return new Response("Payment processing failed; please retry.", {status:500});
  }

  // Always ack quickly so Stripe doesn't retry unhandled event types.
  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
