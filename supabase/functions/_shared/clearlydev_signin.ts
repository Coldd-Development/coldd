// The ClearlyDev dashboard sign-in used by _shared/clearlydev_dash.ts.
//
// It arrives two ways, and the newest one wins:
// - scripts/clearlydev-signin, a small browser extension in the owner's browser, sends it to
//   platform-sales-ingest whenever the owner signs in to ClearlyDev. Kept in the vault
//   (clearlydev_cookie_set, migration 20261222c_clearlydev_signin.sql).
// - scripts/set-clearlydev-cookie.cjs saves it by hand as the secret CLEARLYDEV_COOKIE. That
//   changes the secret's hash, so an older copy in the vault is ignored.

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

const WHOAMI = "https://auth.clearlydev.com/sessions/whoami";
const DASH = "https://dashboard.clearlydev.com";

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const envCookie = () => String(Deno.env.get("CLEARLYDEV_COOKIE") || "").trim().replace(/^cookie:\s*/i, "");

async function rpc(fn: string, args: Obj): Promise<unknown> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    console.error(`[clearlydev] ${fn} failed:`, res.status);
    await res.body?.cancel();
    return null;
  }
  return await res.json().catch(() => null);
}

export async function clearlyDevCookie(): Promise<string> {
  const env = envCookie();
  try {
    const stored = await rpc("clearlydev_cookie_get", { p_seed: await sha256Hex(env) });
    if (typeof stored === "string" && stored) return stored;
  } catch (e) {
    console.error("[clearlydev] could not read the stored sign-in:", (e as Error).message);
  }
  return env;
}

// Only ClearlyDev's own session cookie (ory_...), nothing else from the browser.
export function cleanSignin(raw: unknown): string {
  const pairs = String(raw ?? "").slice(0, 20000).split(/;\s*/).map((p) => p.trim())
    .filter((p) => /^(__Secure-|__Host-)?ory_[A-Za-z0-9_-]*=[A-Za-z0-9._~+/=%|-]{20,6000}$/i.test(p) && !/^[^=]*continuity/i.test(p));
  return [...new Set(pairs)].slice(0, 4).join("; ");
}

// Checks a sign-in with ClearlyDev and stores it. The first account seen is remembered, and
// a sign-in for any other account is refused.
export async function saveClearlyDevSignin(admin: Obj, raw: unknown): Promise<{ status: number; body: Obj }> {
  const cookie = cleanSignin(raw);
  if (!cookie) return { status: 400, body: { ok: false, error: "No ClearlyDev sign-in in that request." } };

  const { data: state, error: readErr } = await admin.from("platform_sync_state").select("info, cookie_ok, cookie_expires_at").eq("platform", "clearlydev-dash").maybeSingle();
  if (readErr || !state) return { status: 500, body: { ok: false, error: "Could not read the sync state." } };
  if (state.cookie_ok === true && cookie === await clearlyDevCookie()) {
    return { status: 200, body: { ok: true, unchanged: true, expires_at: state.cookie_expires_at } };
  }

  const res = await fetch(WHOAMI, {
    headers: { Cookie: cookie, Accept: "application/json", Origin: DASH, Referer: DASH + "/", "User-Agent": "coldd-dashboard-sync/1.0 (+https://coldd.dev)" },
  });
  const who = await res.json().catch(() => null);
  if (res.status === 401) return { status: 409, body: { ok: false, error: "ClearlyDev says this browser is not signed in." } };
  const id = String(who?.identity?.id || "");
  if (!res.ok || !id || who.active === false) return { status: 502, body: { ok: false, error: `ClearlyDev did not confirm the sign-in (${res.status}).` } };
  const info = (state.info || {}) as Obj;
  if (info.identity && info.identity !== id) return { status: 403, body: { ok: false, error: "That is a different ClearlyDev account." } };

  if (await rpc("clearlydev_cookie_set", { p_value: cookie, p_seed: await sha256Hex(envCookie()) }) !== true) {
    return { status: 500, body: { ok: false, error: "Could not store the sign-in." } };
  }
  const now = new Date().toISOString();
  const { error } = await admin.from("platform_sync_state")
    .update({ info: { ...info, identity: id }, cookie_ok: true, cookie_expires_at: who.expires_at ?? null, last_error: null, updated_at: now })
    .eq("platform", "clearlydev-dash");
  if (error) return { status: 500, body: { ok: false, error: "Could not save the sync state." } };
  return { status: 200, body: { ok: true, expires_at: who.expires_at ?? null } };
}
