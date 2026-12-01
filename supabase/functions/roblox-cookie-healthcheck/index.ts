// supabase/functions/roblox-cookie-healthcheck/index.ts
//
// Deploy with:
//   supabase functions deploy roblox-cookie-healthcheck --no-verify-jwt
//
// Called on a schedule by pg_cron/pg_net (see roblox_cookie_cron.sql),
// not by users - so it verifies a shared secret header instead of a
// Supabase user JWT (same reasoning as stripe-webhook's --no-verify-jwt,
// but authenticated with our own secret since Roblox doesn't sign
// anything back to us the way Stripe does).
//
// Validates the group cookies (groupSessions: the owner's main account, then
// the alt as a spare) via a cheap authenticated Roblox call and records the
// result through
// reportFallbackCookie (roblox_cookie_health + a Discord alert only on a
// healthy -> broken transition). admin-robux-revenue reports there too,
// every minute, so this is the backstop for when that sync is off.
//
// Required secrets:
//   CRON_SECRET (or the older ROBLOX_CRON_SECRET) - must match the
//                                x-cron-secret header the cron job sends
//   ROBLOX_CREATOR_COOKIE     - the owner's main account .ROBLOSECURITY
//   ROBLOX_FALLBACK_COOKIE    - optional spare: an alt account in the group
//   ROBLOX_ALERT_WEBHOOK_URL  - optional Discord webhook for alerts

import { groupSessions, reportFallbackCookie, robloxFetch } from "../_shared/roblox.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  try {
    // The cron job sends the shared CRON_SECRET (vault cron_secret) like every other
    // job; ROBLOX_CRON_SECRET is still accepted from the original setup.
    const sent = req.headers.get("x-cron-secret") || "";
    const allowed = [Deno.env.get("CRON_SECRET"), Deno.env.get("ROBLOX_CRON_SECRET")].filter((s): s is string => !!s);
    if (!sent || !allowed.includes(sent)) {
      return json({ ok: false, error: "Unauthorized." }, 401);
    }

    const sessions = await groupSessions();
    if (!sessions.length) {
      // No group cookie configured - nothing to check, not an error.
      return json({ ok: true, skipped: true });
    }

    // Healthy when any group cookie is still signed in (main first, then the spare).
    // Only a rejected cookie counts as broken; a Roblox outage (5xx, 429) is not.
    let status = 0;
    for (const s of sessions) {
      // robloxFetch also keeps a cookie Roblox rotates on this request.
      const res = await robloxFetch(s, "https://users.roblox.com/v1/users/authenticated", {
        signal: AbortSignal.timeout(20000),
      });
      await res.body?.cancel();
      status = res.status;
      if (res.ok) {
        await reportFallbackCookie(true);
        return json({ ok: true, healthy: true });
      }
      if (status !== 401 && status !== 403) return json({ ok: true, healthy: null, status });
    }
    await reportFallbackCookie(false, `Health check got HTTP ${status} from users.roblox.com - Roblox rejected every group cookie (ROBLOX_CREATOR_COOKIE, then ROBLOX_FALLBACK_COOKIE).`);
    return json({ ok: true, healthy: false });
  } catch (err) {
    console.error("[roblox-cookie-healthcheck] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
