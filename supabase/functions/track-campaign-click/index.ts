// supabase/functions/track-campaign-click/index.ts
//
// Deploy with:
//   supabase functions deploy track-campaign-click --use-api --project-ref ekinmytmudjwfaqaqswp
// (verify_jwt false, from config.toml)
//
// Public. Two jobs for admin-made campaign links (?cmp=CODE):
//
//   { code, path }                      a visit (also { action: "visit", ... }).
//     campaign_track_visit() keeps one row per visitor per link per day,
//     keyed on a daily-salted hash of IP + user agent (no IP stored), rate
//     limited per IP, and bumps the raw page-load counter atomically.
//
//   { action: "signup", code }          with the new account's session.
//     Credits the link with the sign-up when the account is under a day
//     old. One row per account, first link wins.
//
// Always answers { ok: true } so the page never logs an error over this.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGIN = "https://coldd.dev";
const SIGNUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;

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

function clientIp(req: Request) {
  const xff = (req.headers.get("x-forwarded-for") || "").split(",").map((s) => s.trim()).filter(Boolean);
  return (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || xff[xff.length - 1] || "unknown").trim();
}

function cleanCode(raw: unknown) {
  return String(raw || "").trim().toLowerCase().slice(0, 60);
}

function cleanPath(raw: unknown) {
  const p = String(raw || "/").slice(0, 200);
  return /^\/(?![\/\\])/.test(p) ? p : "/";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "visit");
    const code = cleanCode(body.code);
    if (!code) return json({ ok: true, counted: false });

    if (action === "signup") {
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
      const authHeader = req.headers.get("Authorization") ?? "";
      const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData } = await userClient.auth.getUser();
      const user = userData?.user;
      if (!user) return json({ ok: true, counted: false });
      const age = Date.now() - new Date(user.created_at).getTime();
      if (!(age >= 0 && age <= SIGNUP_MAX_AGE_MS)) return json({ ok: true, counted: false });
      const { data: link } = await admin.from("campaign_links").select("code").eq("code", code).eq("active", true).maybeSingle();
      if (!link) return json({ ok: true, counted: false });
      const { error } = await admin.from("campaign_signups").upsert(
        { user_id: user.id, code },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
      if (error) console.error("[track-campaign-click] signup insert:", error.message);
      return json({ ok: true, counted: !error });
    }

    const { data: counted, error } = await admin.rpc("campaign_track_visit", {
      p_code: code,
      p_ip: clientIp(req),
      p_ua: (req.headers.get("user-agent") || "").slice(0, 400),
      p_path: cleanPath(body.path),
    });
    if (error) console.error("[track-campaign-click] visit:", error.message);
    return json({ ok: true, counted: counted === true });
  } catch (err) {
    console.error("[track-campaign-click] error:", err);
    return json({ ok: true, counted: false });
  }
});
