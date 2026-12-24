// supabase/functions/reseller-profile/index.ts
//
// Deploy with:
//   supabase functions deploy reseller-profile
//
// Backs the "Seller profile" tab in account settings (dashboard). That tab
// is only shown to a buyer who holds at least one paid resell licence.
//
// Same seller-info shape as the post-purchase onboarding popup
// (submit-reseller-info): contact channel (email OR discord) + repeatable
// { platform, url } selling locations + free-text notes. One row per resell
// order_item in public.resellers; this function keeps them all in sync so
// the buyer has a single seller identity to edit.
//
// Body:
//   { action: "get" }
//     -> { ok, profile: { contactType, contactValue, sellingLocations, notes } | null,
//          account: { email: string|null, discord: string|null },
//          licenses: [{ slug, title, orderId, createdAt }] }
//   { action: "update", contactType, contactValue, sellingLocations, notes? }
//     -> { ok }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cleanTitle, hasContactInfo, itemsMissingInfo, licenceState, stopInfoReminders } from "../_shared/resell_info.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(), "Content-Type": "application/json" } });
}

type ResellItem = { id: string; product_id: string; product_slug: string; title: string; orders: { id: string; created_at: string } };


// Selling links are drawn as links in the admin: only http(s), never javascript: or data:.
// A bare "builtbybit.com/..." gets https:// in front.
function safeLink(raw: string): string {
  const s = raw.trim().slice(0, 500);
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return "";
  return "https://" + s.replace(/^\/+/, "");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return json({ ok: false, error: "Please sign in." }, 401);
    const uid = userData.user.id;

    const admin = createClient(supabaseUrl, serviceKey);

    // Every paid resell order_item this user owns - the set of licences the
    // seller profile covers.
    const { data: itemRows } = await admin
      .from("order_items")
      .select("id, product_id, product_slug, title, orders!inner(id, created_at, user_id, status, is_test)")
      .eq("licence", "resell")
      .eq("orders.user_id", uid)
      .eq("orders.status", "paid")
      .eq("orders.is_test", false);
    const items = (itemRows || []) as unknown as ResellItem[];
    if (!items.length) return json({ ok: false, error: "You don't hold a resell licence." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "get");

    if (action === "get") {
      const { data: rows } = await admin
        .from("resellers")
        .select("order_item_id, contact_type, contact_value, email, discord, selling_locations, selling_notes, status, info_waived_at, created_at")
        .in("order_item_id", items.map((it) => it.id))
        .order("created_at", { ascending: false });
      const byItem = new Map((rows || []).map((row) => [row.order_item_id, row]));
      const r = (rows || []).find((row) => hasContactInfo(row));
      const profile = r
        ? {
          contactType: r.contact_type === "discord" ? "discord" : "email",
          contactValue: r.contact_value || "",
          email: r.email || (r.contact_type !== "discord" ? r.contact_value : "") || "",
          discord: r.discord || (r.contact_type === "discord" ? r.contact_value : "") || "",
          sellingLocations: Array.isArray(r.selling_locations) ? r.selling_locations : [],
          notes: r.selling_notes || "",
        }
        : null;
      const licenses = items
        .map((it) => ({ slug: it.product_slug, title: cleanTitle(it.title), orderId: it.orders?.id, createdAt: it.orders?.created_at, state: licenceState(byItem.get(it.id)) }))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

      // Linked contact details, so the form can pre-fill instead of asking
      // from scratch. A synthetic Roblox @*.coldd.internal address is not a
      // real contact - treat it as absent.
      const rawEmail = String(userData.user.email || "");
      const email = rawEmail && !/@roblox\.coldd\.internal$/i.test(rawEmail) && !/@.*\.coldd\.internal$/i.test(rawEmail) ? rawEmail : null;
      const identities = (userData.user.identities || []) as Array<{ provider?: string; identity_data?: Record<string, unknown> }>;
      const di = identities.find((i) => i.provider === "discord");
      const dd = (di?.identity_data || {}) as Record<string, unknown>;
      // The username, never the display name (custom_claims.global_name): only the username finds an account.
      const discord = String(dd.full_name || dd.name || dd.user_name || "").replace(/#0$/, "") || null;

      return json({ ok: true, profile, account: { email, discord }, licenses });
    }

    if (action === "update") {
      const legacyType = body.contactType === "discord" ? "discord" : "email";
      const legacyValue = String(body.contactValue || "").trim();
      const email = String(body.email ?? (legacyType === "email" ? legacyValue : "")).trim().slice(0, 200);
      const discord = String(body.discord ?? (legacyType === "discord" ? legacyValue : "")).trim().slice(0, 100) || null;
      if (!EMAIL_RE.test(email)) return json({ ok: false, error: "Enter a valid email." }, 400);
      const locations = (Array.isArray(body.sellingLocations) ? body.sellingLocations : [])
        .map((l: { platform?: unknown; url?: unknown }) => ({
          platform: String(l && l.platform || "").trim().slice(0, 120),
          url: safeLink(String(l && l.url || "")),
        }))
        .filter((l: { platform: string; url: string }) => l.platform && l.url);
      if (!locations.length) {
        return json({ ok: false, error: "Add at least one place you'll be selling, with a link." }, 400);
      }
      const notes = body.notes ? String(body.notes).trim().slice(0, 2000) : null;
      const summary = locations.map((l: { platform: string; url: string }) => `${l.platform}: ${l.url}`).join("  •  ").slice(0, 500);

      // The required screen fills in only the licences still waiting; the seller profile saves all of them.
      let targets = items;
      if (body.onlyMissing === true) {
        const missing = await itemsMissingInfo(admin, items.map((it) => it.id));
        if (!missing) return json({ ok: false, error: "Could not save your seller profile." }, 500);
        targets = items.filter((it) => missing.has(it.id));
        if (!targets.length) return json({ ok: true });
      }

      const rows = targets.map((it) => ({
        user_id: uid,
        order_id: it.orders?.id,
        order_item_id: it.id,
        product_id: it.product_id,
        email,
        discord,
        contact_type: "email",
        contact_value: email,
        selling_locations: locations,
        selling_where: summary,
        selling_notes: notes,
        source: "purchase",
      }));
      const { error: upErr } = await admin.from("resellers").upsert(rows, { onConflict: "order_item_id" });
      if (upErr) return json({ ok: false, error: "Could not save your seller profile." }, 500);
      await stopInfoReminders(admin, [...new Set(targets.map((it) => it.orders?.id).filter(Boolean))]);
      return json({ ok: true });
    }

    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (err) {
    console.error("[reseller-profile] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
