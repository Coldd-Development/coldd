// supabase/functions/admin-campaign-links/index.ts
//
// Deploy with:
//   supabase functions deploy admin-campaign-links
//
// Same auth/is_admin gate as the other admin-* functions. Manages
// campaign_links (see supabase/campaign_links.sql) - admin-created
// trackable marketing links, distinct from the user-to-user referral
// program. "list" returns each link with visitors, sign-ups, paid orders
// and revenue plus a daily series (campaign_link_stats, migration
// 20261213b); "detail" returns the attributed orders for one link.
//
// Body: { action: "list", days? }
//       { action: "detail", code }
//       { action: "create", code, label, destination }
//       { action: "create_many", labels: string[], destination }
//       { action: "update", id, patch: { label?, active? } }
//       { action: "delete", id }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

function slugify(raw: string) {
  return raw.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

// Links are served as coldd.dev/<code>, so a code may never be the name of a page or
// file at the top of the site (real pages win on the server and the link would be dead).
const RESERVED = new Set([
  "about", "admin", "assets", "cdn", "checkout", "claim", "contact", "dashboard", "faq", "fonts", "forgot",
  "lock", "market", "marketplace", "mp-logos", "og", "privacy-policy", "product", "refund-policy", "discord",
  "resell-license", "reset", "reviews", "scripts", "shop", "signin", "signup", "success", "supabase",
  "terms-of-service", "vendor", "go", "404", "index", "callback", "roblox-callback", "tiktok-callback",
  "youtube-callback", "download", "gate-probe-check", "blog", "tutorials", "cart", "account", "api",
  "login", "logout", "register", "help", "support", "docs", "terms", "privacy", "search", "sitemap",
]);

// Must be a site-relative path (starts with "/", never "//" - that's
// protocol-relative and would point off-site) so the generated link can
// never send a click somewhere other than coldd.dev.
function sanitizeDestination(raw: string) {
  let path = String(raw || "/").trim();
  if (!path) path = "/";
  if (!/^\/(?![\/\\])[^\s<>"]*$/.test(path)) path = "/";
  return path.slice(0, 200);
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
    if (profileErr || !profile?.is_admin || profile.role === "support") return json({ ok: false, error: "Admin access required." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "list") {
      const days = Math.min(Math.max(Number(body.days) || 30, 1), 365);
      const [linksRes, statsRes] = await Promise.all([
        admin.from("campaign_links").select("*").order("created_at", { ascending: false }),
        admin.rpc("campaign_link_stats", { p_days: days }),
      ]);
      if (linksRes.error) return json({ ok: false, error: linksRes.error.message }, 500);
      if (statsRes.error) return json({ ok: false, error: statsRes.error.message }, 500);

      type Stat = { code: string; visitors: number; loads: number; signups: number; orders: number; revenue: number; daily: number[][] };
      const stats = (statsRes.data || {}) as { days?: string[]; links?: Stat[] };
      const byCode: Record<string, Stat> = {};
      for (const s of stats.links ?? []) byCode[s.code] = s;

      const rows = (linksRes.data ?? []).map((l) => {
        const s = byCode[l.code];
        const visitors = Number(s?.visitors) || 0;
        const orders = Number(s?.orders) || 0;
        const revenue = Number(s?.revenue) || 0;
        return {
          id: l.id,
          code: l.code,
          label: l.label,
          destination: l.destination || "/",
          active: l.active,
          createdAt: l.created_at,
          visitors,
          loads: Number(s?.loads) || 0,
          signups: Number(s?.signups) || 0,
          orders,
          revenue,
          daily: s?.daily ?? [],
          clicks: l.clicks,
          conversions: orders,
          conversionRate: visitors > 0 ? orders / visitors : null,
        };
      });

      return json({ ok: true, days: stats.days ?? [], links: rows });
    }

    if (action === "detail") {
      const code = String(body.code || "").trim().toLowerCase();
      if (!code) return json({ ok: false, error: "Missing code." }, 400);

      const { data: orders, error } = await admin
        .from("orders")
        .select("id, status, total_usd, currency, created_at, paid_at, user_id, is_test")
        .eq("campaign_code", code)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) return json({ ok: false, error: error.message }, 500);

      // orders.user_id references auth.users, not profiles, so PostgREST
      // can't embed profiles(...) off it - fetch the buyer rows separately
      // by id and join in code.
      const userIds = Array.from(new Set((orders ?? []).map((o) => o.user_id).filter(Boolean)));
      const profileById: Record<string, { username?: string; email?: string }> = {};
      if (userIds.length) {
        const { data: profs } = await admin.from("profiles").select("id, username, email").in("id", userIds);
        for (const p of profs ?? []) profileById[p.id] = p;
      }

      return json({
        ok: true,
        orders: (orders ?? []).map((o) => {
          const prof = o.user_id ? profileById[o.user_id] : null;
          return {
            id: o.id,
            status: o.status,
            totalUsd: o.total_usd,
            currency: o.currency,
            createdAt: o.created_at,
            paidAt: o.paid_at,
            isTest: !!o.is_test,
            buyer: prof ? (prof.username || prof.email) : (o.user_id ? "Deleted account" : "Guest"),
          };
        }),
      });
    }

    if (action === "create") {
      const code = slugify(String(body.code || ""));
      const label = String(body.label || "").trim().slice(0, 200);
      const destination = sanitizeDestination(String(body.destination || "/"));
      if (!code || !label) return json({ ok: false, error: "Code and label are required." }, 400);
      if (RESERVED.has(code)) return json({ ok: false, error: "That code is the name of a page on the site." }, 400);

      const { data, error } = await admin.from("campaign_links").insert({
        code, label, destination, created_by: userData.user.id,
      }).select().single();
      if (error) {
        if (error.code === "23505") return json({ ok: false, error: "That code is already in use." }, 400);
        return json({ ok: false, error: error.message }, 500);
      }
      return json({ ok: true, link: data });
    }

    if (action === "create_many") {
      const destination = sanitizeDestination(String(body.destination || "/"));
      const labels = (Array.isArray(body.labels) ? body.labels : [])
        .map((x: unknown) => String(x || "").trim().slice(0, 200))
        .filter(Boolean);
      if (!labels.length) return json({ ok: false, error: "Add at least one name." }, 400);
      if (labels.length > 100) return json({ ok: false, error: "Up to 100 links at a time." }, 400);

      const { data: existing, error: exErr } = await admin.from("campaign_links").select("code");
      if (exErr) return json({ ok: false, error: exErr.message }, 500);
      const taken = new Set([...RESERVED, ...(existing ?? []).map((r) => r.code as string)]);
      const rows = [];
      for (const label of labels) {
        const base = slugify(label).slice(0, 54).replace(/-+$/, "");
        if (!base) return json({ ok: false, error: `"${label}" needs at least one letter or number.` }, 400);
        let code = base, n = 2;
        while (taken.has(code)) code = base + "-" + n++;
        taken.add(code);
        rows.push({ code, label, destination, created_by: userData.user.id });
      }
      const { data, error } = await admin.from("campaign_links").insert(rows).select();
      if (error) return json({ ok: false, error: error.message }, 500);
      return json({ ok: true, links: data });
    }

    if (action === "update") {
      const id = String(body.id || "");
      if (!id) return json({ ok: false, error: "Missing id." }, 400);
      const patchIn = body.patch || {};
      const patch: Record<string, unknown> = {};
      if (typeof patchIn.label === "string") patch.label = patchIn.label.trim().slice(0, 200);
      if (typeof patchIn.destination === "string") patch.destination = sanitizeDestination(patchIn.destination);
      if (typeof patchIn.active === "boolean") patch.active = patchIn.active;
      if (!Object.keys(patch).length) return json({ ok: false, error: "Nothing to update." }, 400);

      const { error } = await admin.from("campaign_links").update(patch).eq("id", id);
      if (error) return json({ ok: false, error: error.message }, 500);
      return json({ ok: true });
    }

    if (action === "delete") {
      const id = String(body.id || "");
      if (!id) return json({ ok: false, error: "Missing id." }, 400);
      const { error } = await admin.from("campaign_links").delete().eq("id", id);
      if (error) return json({ ok: false, error: error.message }, 500);
      return json({ ok: true });
    }

    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (err) {
    console.error("[admin-campaign-links] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
