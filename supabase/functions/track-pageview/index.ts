// supabase/functions/track-pageview/index.ts
//
// Deploy with:
//   supabase functions deploy track-pageview --no-verify-jwt
//
// Public, unauthenticated - fires once per page load from catalog.js
// (loaded on every page). No PII: session_id is a random client-generated
// id that resets every browser session, not tied to any account.
//
// Body: { sessionId, path, visitorId, from }
// from is the name of the site that linked here (google.com, chatgpt.com), never the full
// address, so visits and orders can be counted per source. Named in the privacy policy, s 4.2.
// visitorId is a second random client id, this one persisted in
// localStorage rather than sessionStorage, so a repeat visit on a later
// day can be told apart from a brand-new visitor. Still no PII.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { visitorDayKey } from "../_shared/visitor_key.ts";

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
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => ({}));
    const sessionId = String(body.sessionId || "").slice(0, 64);
    const rawPath = String(body.path || "").slice(0, 200);
    // Paths are drawn as links in the admin's analytics: an on-site path only.
    const path = /^\/(?![\/\\])/.test(rawPath) ? rawPath : "/";
    const visitorId = String(body.visitorId || "").slice(0, 64) || null;
    const rawFrom = String(body.from || "").trim().toLowerCase().replace(/^www\./, "");
    const source = rawFrom.length <= 80 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(rawFrom) && !/(^|\.)coldd\.dev$/.test(rawFrom) ? rawFrom : null;
    if (!sessionId) return json({ ok: true });

    const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "unknown").trim();
    const { data: underLimit } = await admin.rpc("check_rate_limit", { p_key: "beacon:" + ip.slice(0, 64), p_max: 400, p_window_seconds: 600 });
    if (underLimit === false) return json({ ok: true });
    await admin.from("page_views").insert({ session_id: sessionId, path, visitor_id: visitorId, ip_key: await visitorDayKey(ip), source });
    return json({ ok: true });
  } catch (err) {
    console.error("[track-pageview] error:", err);
    return json({ ok: true }); // never block the page load over this
  }
});
