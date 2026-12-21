// supabase/functions/paypal-webhook/index.ts
//
// Refunds, reversals and disputes made in PayPal itself (not from the admin)
// close the order so its downloads stop, the same way stripe-webhook handles
// charge.refunded and charge.dispute.created for cards.
//
// Every event is checked with PayPal's verify-webhook-signature API against
// this endpoint's own webhook id before anything changes; the raw body is sent
// back unchanged so PayPal checks exactly what it signed.
//
// Events: PAYMENT.CAPTURE.REFUNDED, PAYMENT.CAPTURE.REVERSED, CUSTOMER.DISPUTE.CREATED, CUSTOMER.DISPUTE.RESOLVED.
//
// Setup, once per PayPal environment (sandbox now, again after switching
// PAYPAL_ENV to live): POST {"action":"register"} with the x-cron-secret header.
// It creates the webhook for this URL in the PayPal app (or fixes its event
// list) and returns its id. The id is read from PayPal on each cold start, so
// no extra secret is needed. {"action":"status"} only reads it.
//
// verify_jwt = false (PayPal sends no Supabase JWT); see supabase/config.toml.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isCronCall } from "../_shared/cron.ts";
import { paypalBase, paypalEnv, paypalToken } from "../_shared/paypal.ts";
import { recordGstRefund } from "../_shared/gst.ts";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

const EVENTS = ["PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED", "CUSTOMER.DISPUTE.CREATED", "CUSTOMER.DISPUTE.RESOLVED"];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function hookUrl() {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/paypal-webhook`;
}

async function pp(path: string, token: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: Obj }> {
  const res = await fetch(`${paypalBase()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function findHook(token: string): Promise<Obj | null> {
  const r = await pp("/v1/notifications/webhooks", token);
  if (!r.ok) throw new Error(`PayPal webhooks list failed (${r.status})`);
  return ((r.data.webhooks || []) as Obj[]).find((w) => w.url === hookUrl()) || null;
}

let cachedHookId: string | null = null;

function captureIdFromRefund(refund: Obj): string | null {
  const up = ((refund.links || []) as Obj[]).find((l) => l.rel === "up" && /\/captures\//.test(String(l.href || "")));
  const m = up ? /\/captures\/([^/?#]+)/.exec(String(up.href)) : null;
  return m ? m[1] : null;
}

async function todo(admin: Obj, messageId: string, title: string) {
  await admin.from("admin_todos").insert({ title: title.slice(0, 300), kind: "payment_check", message_id: messageId.slice(0, 200) });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);
  const raw = await req.text();

  // One-time setup and status, cron secret only.
  if (req.headers.get("x-cron-secret") !== null) {
    if (!(await isCronCall(req))) return json({ ok: false, error: "Not permitted." }, 403);
    let body: Obj = {};
    try { body = JSON.parse(raw || "{}"); } catch { /* empty body */ }
    const token = await paypalToken();
    let hook = await findHook(token);
    if (body.action === "register") {
      if (!hook) {
        const r = await pp("/v1/notifications/webhooks", token, {
          method: "POST",
          body: JSON.stringify({ url: hookUrl(), event_types: EVENTS.map((name) => ({ name })) }),
        });
        if (!r.ok) return json({ ok: false, error: r.data.message || `PayPal said ${r.status}`, details: r.data.details }, 502);
        hook = r.data;
      } else {
        const have = ((hook.event_types || []) as Obj[]).map((e) => e.name);
        if (EVENTS.some((e) => !have.includes(e))) {
          const r = await pp(`/v1/notifications/webhooks/${hook.id}`, token, {
            method: "PATCH",
            body: JSON.stringify([{ op: "replace", path: "/event_types", value: [...new Set([...have, ...EVENTS])].map((name) => ({ name })) }]),
          });
          if (!r.ok) return json({ ok: false, error: r.data.message || `PayPal said ${r.status}` }, 502);
          hook = r.data;
        }
      }
    } else if (body.action !== "status") {
      return json({ ok: false, error: "Unknown action." }, 400);
    }
    return json({
      ok: true, env: paypalEnv(), registered: !!hook, id: hook?.id ?? null, url: hookUrl(),
      events: ((hook?.event_types || []) as Obj[]).map((e) => e.name),
    });
  }

  let event: Obj;
  try { event = JSON.parse(raw); } catch { return json({ ok: false, error: "Bad JSON." }, 400); }
  const type = String(event.event_type || "");

  try {
    const token = await paypalToken();
    if (!cachedHookId) cachedHookId = (await findHook(token))?.id ?? null;
    if (!cachedHookId) return json({ ok: false, error: "Webhook not registered." }, 503);

    const h = (k: string) => JSON.stringify(req.headers.get(k) ?? "");
    const verifyBody = `{"auth_algo":${h("paypal-auth-algo")},"cert_url":${h("paypal-cert-url")},` +
      `"transmission_id":${h("paypal-transmission-id")},"transmission_sig":${h("paypal-transmission-sig")},` +
      `"transmission_time":${h("paypal-transmission-time")},"webhook_id":${JSON.stringify(cachedHookId)},"webhook_event":${raw}}`;
    const v = await pp("/v1/notifications/verify-webhook-signature", token, { method: "POST", body: verifyBody });
    if (!v.ok || v.data.verification_status !== "SUCCESS") {
      console.warn("[paypal-webhook] signature check failed", v.status, type);
      return json({ ok: false, error: "Bad signature." }, 400);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const resource: Obj = event.resource || {};

    if (type === "PAYMENT.CAPTURE.REFUNDED") {
      const captureId = captureIdFromRefund(resource);
      if (!captureId) return json({ ok: true, skipped: "no capture link" });
      const { data: o } = await admin.from("orders").select("id, status, total_usd, total_aud").eq("paypal_capture_id", captureId).maybeSingle();
      if (!o) return json({ ok: true, skipped: "no order" });
      const amount = Number(resource.amount?.value);
      const usd = String(resource.amount?.currency_code || "").toUpperCase() === "USD";
      const refundAud = usd && amount > 0 && Number(o.total_usd) > 0 && Number(o.total_aud) > 0
        ? Number(o.total_aud) * Math.min(1, amount / Number(o.total_usd)) : null;
      await recordGstRefund(admin, { orderId: o.id, externalId: "paypal:" + String(resource.id || captureId), source: "paypal", refundAud, refundedAt: resource.create_time ? new Date(resource.create_time) : undefined });
      const cap = await pp(`/v2/payments/captures/${encodeURIComponent(captureId)}`, token);
      if (cap.ok && cap.data.status === "REFUNDED") {
        await admin.from("orders").update({ status: "refunded", refund_reason: "Refunded in PayPal" }).eq("id", o.id).eq("status", "paid");
      } else if (o.status === "paid") {
        await todo(admin, `pp-refund:${resource.id || captureId}`, `PayPal part refund on order ${o.id}; the order is still paid. Check it in PayPal.`);
      }
      return json({ ok: true });
    }

    if (type === "PAYMENT.CAPTURE.REVERSED") {
      const captureId = String(resource.id || "");
      if (!captureId) return json({ ok: true, skipped: "no capture id" });
      const { data: hit } = await admin.from("orders").update({ status: "revoked", refund_reason: "PayPal reversal" })
        .eq("paypal_capture_id", captureId).eq("status", "paid").select("id");
      for (const r of hit ?? []) await todo(admin, `pp-reversal:${captureId}`, `PayPal reversed the payment for order ${r.id}. Its downloads are off; check it in PayPal.`);
      return json({ ok: true });
    }

    if (type === "CUSTOMER.DISPUTE.CREATED") {
      const disputeId = String(resource.dispute_id || resource.id || "");
      const ids = ((resource.disputed_transactions || []) as Obj[]).map((t) => String(t.seller_transaction_id || "")).filter(Boolean);
      for (const captureId of ids) {
        const { data: hit } = await admin.from("orders").update({ status: "revoked", refund_reason: ("PayPal dispute " + disputeId).slice(0, 200) })
          .eq("paypal_capture_id", captureId).eq("status", "paid").select("id");
        for (const r of hit ?? []) await todo(admin, `pp-dispute:${disputeId}:${r.id}`, `PayPal dispute ${disputeId} opened on order ${r.id}. Its downloads are off; answer it in PayPal.`);
      }
      return json({ ok: true });
    }

    if (type === "CUSTOMER.DISPUTE.RESOLVED") {
      // Terms 4.1(d): when the payment stands, the buyer gets their downloads
      // back. Any outcome that is not clearly in our favour goes to staff.
      const disputeId = String(resource.dispute_id || resource.id || "");
      const outcome = String(resource.dispute_outcome?.outcome_code || "");
      if (!disputeId) return json({ ok: true, skipped: "no dispute id" });
      const reason = ("PayPal dispute " + disputeId).slice(0, 200);
      if (outcome === "RESOLVED_SELLER_FAVOUR" || outcome === "CANCELED_BY_BUYER") {
        const { data: hit, error } = await admin.from("orders").update({ status: "paid", refund_reason: null })
          .eq("status", "revoked").eq("refund_reason", reason).select("id");
        if (error) throw error;
        for (const r of hit ?? []) await todo(admin, `pp-dispute-closed:${disputeId}:${r.id}`, `PayPal dispute ${disputeId} on order ${r.id} closed and the payment stands. Its downloads are back on.`);
      } else if (outcome !== "RESOLVED_BUYER_FAVOUR") {
        const { data: held } = await admin.from("orders").select("id").eq("status", "revoked").eq("refund_reason", reason);
        for (const r of held ?? []) await todo(admin, `pp-dispute-closed:${disputeId}:${r.id}`, `PayPal dispute ${disputeId} on order ${r.id} closed (${outcome || "no outcome given"}). Check in PayPal whether the payment stands; its downloads are still off.`);
      }
      return json({ ok: true });
    }

    return json({ ok: true, skipped: type || "unknown event" });
  } catch (e) {
    console.error("[paypal-webhook] error", (e as Error).message);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
