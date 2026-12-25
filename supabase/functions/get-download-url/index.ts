// supabase/functions/get-download-url/index.ts
//
// Deploy with:
//   supabase functions deploy get-download-url
//
// No new secrets required - reuses the auto-injected SUPABASE_URL /
// SUPABASE_SERVICE_ROLE_KEY, plus SUPABASE_ANON_KEY (already set for
// email-otp/create-checkout-session).
//
// This is the actual enforcement point for "you must have paid to
// download": the product-files Storage bucket is private with no public
// policies, so this signed URL is the only way a file ever leaves it.
//
// Access model (shared with get-order-by-session / submit-reseller-info via
// _shared/order_access.ts):
//   - Account order (orders.user_id set): caller MUST present a JWT for that
//     user. The id in the success URL is only a lookup key, never a bearer
//     token - forwarding the link gets the recipient nothing.
//   - Guest order (orders.user_id null): caller MUST present the one-time
//     `claim_token` (?t= in the success redirect, hashed in
//     orders.claim_token_hash), and only for GUEST_WINDOW_MS after payment.
//     A bare Stripe session id - which also shows up in the Stripe
//     dashboard and webhook logs - is not enough. Past the window the guest
//     claims a free account with their checkout email.
// A signed-in caller can omit the ids/token entirely and use their normal
// owned-orders lookup (e.g. redownloading later from the dashboard).
//
// Every link given out is saved in download_log (Terms 1.1(d): one successful
// download per licence). The link goes through dl.php, which calls back here with
// action "sent" and the bytes it sent; the buyer's page then confirms the whole
// file arrived with action "received". A record that can't be saved never stops the
// download: the buyer gets the plain link instead.
//
// Action "parcel" ({ slug, check? }) is the page behind coldd.dev/parcel/<slug>: Parcel buyers have
// no order here, so Parcel is asked whether the signed-in Discord or Roblox account owns
// the listing (_shared/parcel_licence.ts, secret PARCEL_API_KEY). check: true only answers
// yes or no (and whether the Terms box is still needed), so the page shows its download button to
// owners alone; the click asks again, refuses without the box (body.termsAccepted), adds the product to the buyer's Library (_shared/licence_import.ts) and records the download.
// Downloading it later from the Library asks Parcel again too, and BuiltByBit for its licences; the other marketplaces go by the refunds on our records.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cdnSignatureOk, cdnTrackedUrl, isCdnPath } from "../_shared/cdn.ts";
import { downloadName, signPrivateDownload } from "../_shared/download.ts";
import { verifyOrderAccess } from "../_shared/order_access.ts";
import { clientIp, clientNet, tooMany } from "../_shared/rate_limit.ts";
import { importedStillValid, importLicence, importTerms, licenceEnded } from "../_shared/licence_import.ts";
import { PARCEL_SLUG_RE, parcelAccount, parcelGift, parcelLicence } from "../_shared/parcel_licence.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";
const SIGNED_URL_TTL_SECONDS = 120;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

type Start = { orderId?: string; slug?: string; addonId?: string; userId?: string | null; via: "account" | "guest"; ip: string };

// deno-lint-ignore no-explicit-any
async function trackedDownload(admin: any, storagePath: string, name: string, s: Start, ttl = SIGNED_URL_TTL_SECONDS): Promise<string | null> {
  try {
    if (isCdnPath(storagePath)) {
      const { data: logId, error } = await admin.rpc("download_log_start", {
        p_order: s.orderId ?? null, p_slug: s.slug ?? null, p_addon: s.addonId ?? null, p_user: s.userId ?? null,
        p_path: storagePath, p_file: name, p_via: s.via, p_ip: s.ip,
      });
      if (logId) return await cdnTrackedUrl(storagePath, name, String(logId), ttl);
      console.error("[get-download-url] download not recorded:", error?.message ?? "no order found");
    }
  } catch (err) {
    console.error("[get-download-url] download not recorded:", err);
  }
  return await signPrivateDownload(admin, storagePath, name, ttl);
}

// deno-lint-ignore no-explicit-any
async function recordSent(admin: any, b: any): Promise<Response> {
  const log = String(b.log || ""), sig = String(b.sig || "");
  const [from, to, size, exp] = [b.from, b.to, b.size, b.exp].map(Number);
  if (!UUID_RE.test(log) || ![from, to, size, exp].every(Number.isSafeInteger) || exp * 1000 < Date.now() ||
    !(await cdnSignatureOk(["v2", "sent", log, from, to, size, exp], sig))) return json({ ok: false, error: "Invalid report." }, 403);
  const { error } = await admin.rpc("download_log_sent", { p_id: log, p_from: from, p_to: to, p_size: size });
  if (error) {
    console.error("[get-download-url] could not record sent bytes:", error.message);
    return json({ ok: false, error: "Could not save." }, 500);
  }
  return json({ ok: true });
}

// The log id is random and only ever given to the buyer inside their link, so holding it is the proof.
// deno-lint-ignore no-explicit-any
async function recordReceived(admin: any, b: any): Promise<Response> {
  const log = String(b.log || ""), bytes = Number(b.bytes);
  if (!UUID_RE.test(log) || !Number.isSafeInteger(bytes) || bytes <= 0) return json({ ok: false, error: "Invalid report." }, 400);
  const { error } = await admin.rpc("download_log_received", { p_id: log, p_bytes: bytes });
  if (error) {
    console.error("[get-download-url] could not record received file:", error.message);
    return json({ ok: false, error: "Could not save." }, 500);
  }
  return json({ ok: true });
}

// deno-lint-ignore no-explicit-any
async function parcelDownload(req: Request, admin: any, userClient: any, body: any): Promise<Response> {
  const slug = String(body.slug || "").toLowerCase();
  if (!PARCEL_SLUG_RE.test(slug)) return json({ ok: false, code: "no_listing", error: "This link isn't right. Use the link Parcel sent you." }, 400);
  if (await tooMany(admin, "parcel-dl:" + clientNet(req), 60, 600)) return json({ ok: false, code: "slow_down", error: "Too many tries. Wait a few minutes and try again." }, 429);
  const { data: auth } = await userClient.auth.getUser();
  const user = auth?.user;
  if (!user) return json({ ok: false, code: "signin", error: "Please sign in." }, 401);
  if (await tooMany(admin, "parcel-dl-u:" + user.id, 30, 600)) return json({ ok: false, code: "slow_down", error: "Too many tries. Wait a few minutes and try again." }, 429);

  const { data: rbx, error: rbxErr } = await admin.from("roblox_accounts").select("roblox_id, roblox_username, linked_at").eq("user_id", user.id).maybeSingle();
  if (rbxErr) return json({ ok: false, code: "unavailable", error: "Could not check your purchase. Please try again." }, 500);
  const me = parcelAccount(user, rbx, (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""));
  if (!me) return json({ ok: false, code: "signin", error: "Please sign in." }, 401);
  const account = { platform: me.platform, name: me.name, avatar: me.avatar };

  const verdict = await parcelLicence(slug, me);
  if (verdict === "unavailable") return json({ ok: false, code: "unavailable", account, error: "Parcel isn't answering right now. Please try again in a minute." }, 503);
  if (verdict === "no_listing") return json({ ok: false, code: "no_listing", account, error: "This product can't be downloaded here. Message us on Discord and we'll help." }, 404);
  if (verdict !== "owned") return json({ ok: false, code: "not_owned", account, error: "This account hasn't bought this product." }, 403);

  const { data: product, error } = await admin.from("products").select("id, storage_path, title").eq("slug", slug).maybeSingle();
  if (error) return json({ ok: false, code: "unavailable", error: "Could not get your file. Please try again." }, 500);
  if (!product?.storage_path) return json({ ok: false, code: "no_listing", error: "This product can't be downloaded here. Message us on Discord and we'll help." }, 404);
  const terms = await importTerms(admin, user.id, "parcel", product.id, body);
  if (body.check === true) return json({ ok: true, owned: true, account, terms: !terms.ok });
  if (!terms.ok) return json({ ok: false, code: "terms", account, error: "Refresh the page and agree to the Terms of Service to download." }, 403);
  const filename = downloadName(product.storage_path, product.title);
  const orderId = await importLicence(admin, user.id, "parcel", `${me.platform}:${me.id}`, product.id, terms);
  const url = orderId
    ? await trackedDownload(admin, product.storage_path, filename, { orderId, slug, userId: user.id, via: "account", ip: clientIp(req) }, 60)
    : await signPrivateDownload(admin, product.storage_path, filename, 60);
  if (!url) return json({ ok: false, code: "unavailable", account, error: "Could not get your file. Please try again." }, 500);
  return json({ ok: true, url, filename, account, inLibrary: !!orderId, gift: await parcelGift(admin, me, user, rbx) });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const body = await req.json().catch(() => ({}));
    if (body.action === "sent") return await recordSent(createClient(supabaseUrl, serviceKey), body);
    if (body.action === "received") return await recordReceived(createClient(supabaseUrl, serviceKey), body);
    if (body.action === "parcel") {
      return await parcelDownload(req, createClient(supabaseUrl, serviceKey), createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } }), body);
    }
    const ip = clientIp(req);
    const slug = String(body.slug || "");
    const sessionId = String(body.sessionId || "");
    const token = String(body.token || "");
    // v4 UUID only - a non-uuid orderId would throw a Postgres 22P02.
    const orderId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(body.orderId || ""))
      ? String(body.orderId)
      : "";
    const orderAddonId = UUID_RE.test(String(body.orderAddonId || "")) ? String(body.orderAddonId) : "";
    if (!slug && !orderAddonId) return json({ ok: false, error: "Missing product." }, 400);

    const admin = createClient(supabaseUrl, serviceKey);
    let callerId: string | null | undefined;
    const getCallerId = async (): Promise<string | null> => {
      if (callerId !== undefined) return callerId;
      callerId = null;
      if (authHeader) {
        const c = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
        const { data } = await c.auth.getUser();
        callerId = data?.user?.id ?? null;
      }
      return callerId;
    };
    const callerIsStaff = async (): Promise<boolean> => {
      const uid = await getCallerId();
      if (!uid) return false;
      const { data } = await admin.from("profiles").select("is_admin").eq("id", uid).maybeSingle();
      return data?.is_admin === true;
    };

    // An add-on's deliverable (e.g. the unwatermarked thumbnail). Same access
    // model as a product file - account order needs the buyer's JWT, guest
    // order needs the claim token - checked against the add-on's own order.
    if (orderAddonId) {
      const { data: oa, error: oaErr } = await admin
        .from("order_addons")
        .select("storage_path, file_name, title, orders!inner(status, user_id, purchased_by_user_id, paid_at, created_at, claim_token_hash, is_test)")
        .eq("id", orderAddonId)
        .maybeSingle();
      if (oaErr) return json({ ok: false, error: "Could not verify ownership." }, 500);
      if (!oa || !oa.storage_path) return json({ ok: false, error: "This add-on has no file to download." }, 404);
      const addonOrder = Array.isArray(oa.orders) ? oa.orders[0] : oa.orders;
      const addonVerdict = await verifyOrderAccess(addonOrder, getCallerId, token, { requirePaid: true, ownerOnly: true, allowTest: addonOrder?.is_test ? await callerIsStaff() : false });
      if (!addonVerdict.ok) return json({ ok: false, code: addonVerdict.code, error: addonVerdict.error }, addonVerdict.status);
      const addonName = oa.file_name || downloadName(oa.storage_path, oa.title);
      const addonUrl = await trackedDownload(admin, oa.storage_path, addonName, { addonId: orderAddonId, via: addonVerdict.via === "account" ? "account" : "guest", ip });
      if (!addonUrl) return json({ ok: false, error: "Could not generate download link." }, 500);
      return json({ ok: true, url: addonUrl, filename: addonName });
    }

    let owned = false;
    const start: Start = { slug, via: "account", ip };
    if (sessionId || orderId) {
      // Account order -> caller must be signed in as the buyer.
      // Guest order  -> caller must present the one-time ?t= claim token.
      // (see _shared/order_access.ts)
      const q = admin
        .from("orders")
        .select("id, status, user_id, purchased_by_user_id, paid_at, created_at, claim_token_hash, is_test, imported_from, import_ref, platform_sales(buyer_ref, status), order_items(product_slug)");
      const { data: order, error: orderErr } = await (
        sessionId ? q.eq("stripe_checkout_session_id", sessionId) : q.eq("id", orderId)
      ).maybeSingle();
      if (orderErr) return json({ ok: false, error: "Could not verify ownership." }, 500);

      const verdict = await verifyOrderAccess(order, getCallerId, token, { requirePaid: true, ownerOnly: true, allowTest: order?.is_test ? await callerIsStaff() : false });
      if (!verdict.ok) return json({ ok: false, code: verdict.code, error: verdict.error }, verdict.status);

      owned = (order!.order_items || []).some((i: { product_slug: string }) => i.product_slug === slug);
      if (!owned) return json({ ok: false, error: "That product isn't on this order." }, 403);
      if (order!.imported_from && !(await importedStillValid(admin, order!, slug))) return json(licenceEnded(order!.imported_from), 403);
      start.orderId = order!.id;
      start.via = verdict.via === "account" ? "account" : "guest";
    } else {
      if (!authHeader) return json({ ok: false, error: "Please sign in." }, 401);
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData, error: userErr } = await userClient.auth.getUser();
      if (userErr || !userData?.user) return json({ ok: false, error: "Please sign in." }, 401);

      // Ownership check: does this user have a PAID order containing this slug?
      // Test-mode orders count for staff only.
      callerId = userData.user.id;
      const staff = await callerIsStaff();
      let ownQ = admin
        .from("order_items")
        .select("id, orders!inner(id, user_id, status, is_test, imported_from, import_ref, platform_sales(buyer_ref, status))")
        .eq("product_slug", slug)
        .eq("orders.user_id", userData.user.id)
        .eq("orders.status", "paid");
      if (!staff) ownQ = ownQ.eq("orders.is_test", false);
      const { data: rows, error: ownedErr } = await ownQ.limit(50);
      if (ownedErr) return json({ ok: false, error: "Could not verify ownership." }, 500);
      // deno-lint-ignore no-explicit-any
      const held = (rows ?? []).map((r: any) => Array.isArray(r.orders) ? r.orders[0] : r.orders);
      // deno-lint-ignore no-explicit-any
      owned = held.some((o: any) => !o.imported_from);
      if (!owned && held.length) {
        for (const o of held) if (await importedStillValid(admin, o, slug)) owned = true;
        if (!owned) return json(licenceEnded(held[0].imported_from), 403);
      }
      start.userId = userData.user.id;
    }
    if (!owned) return json({ ok: false, error: "You don't own this product." }, 403);

    const { data: product, error: productErr } = await admin
      .from("products")
      .select("storage_path, title")
      .eq("slug", slug)
      .single();
    if (productErr || !product) return json({ ok: false, error: "Product not found." }, 404);

    const dlName = downloadName(product.storage_path, product.title);
    const url = await trackedDownload(admin, product.storage_path, dlName, start);
    if (!url) return json({ ok: false, error: "Could not generate download link." }, 500);

    return json({ ok: true, url, filename: dlName });
  } catch (err) {
    console.error("[get-download-url] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
