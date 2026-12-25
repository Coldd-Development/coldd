// supabase/functions/_shared/bbb_licence.ts
//
// BuiltByBit licences and the "sign in with BuiltByBit" that proves whose they are.
// Official API only (https://builtbybit.gitbook.io/api):
//   GET /v2/resources/creator/licenses?buyer_ids=<member>  every licence one buyer holds from us.
//     A permanent licence counts while `active`; a timed one between start_date and end_date.
//     The docs call these booleans, but the API sends permanent as 1 and active as true.
//   OAuth: account/external/authorize -> /oauth2/token -> /v2/members/self, then the token is
//     revoked: we only need to know who they are.
// Secrets: BUILTBYBIT_API_TOKEN (the sync's token), BBB_OAUTH_CLIENT_ID, BBB_OAUTH_CLIENT_SECRET,
// optional BBB_IMPORT_REDIRECT_URI (must be registered on the BuiltByBit application).

const API = "https://api.builtbybit.com";
const AUTHORIZE = "https://builtbybit.com/account/external/authorize";
const STATE_SECONDS = 15 * 60;
const RECHECK_MS = 6 * 3600 * 1000;
const PER_PAGE = 100;
const MAX_WAIT_MS = 20000;

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

export function licenceActive(l: Obj, now = Date.now()): boolean {
  if (l.content_type !== "resource") return false;
  if (Number(l.permanent) === 1) return Number(l.active) === 1;
  const start = Number(l.start_date) || 0, end = Number(l.end_date) || 0;
  return start * 1000 <= now && end * 1000 > now;
}

// Every licence a member holds from us, or null when BuiltByBit cannot say right now.
// It allows only a request every few seconds (429 with the wait in Retry-After), and the sales
// sync shares the token, so short waits are sat out here.
// deno-lint-ignore no-explicit-any
export async function bbbLicences(admin: any, memberId: string, f: typeof fetch = fetch): Promise<Obj[] | null> {
  const token = Deno.env.get("BUILTBYBIT_API_TOKEN") || "";
  if (!token || !/^\d{1,18}$/.test(memberId)) return null;
  try {
    const { data: st } = await admin.from("bbb2_state").select("cooldown_until").maybeSingle();
    let patience = MAX_WAIT_MS;
    const pause = async (ms: number) => {
      if (ms > patience) return false;
      patience -= ms;
      await new Promise((r) => setTimeout(r, ms));
      return true;
    };
    const cooling = st?.cooldown_until ? new Date(st.cooldown_until).getTime() - Date.now() : 0;
    if (cooling > 0 && !(await pause(cooling + 100))) return null;
    const all: Obj[] = [];
    for (let page = 1; page <= 5;) {
      const res = await f(`${API}/v2/resources/creator/licenses?buyer_ids=${memberId}&per_page=${PER_PAGE}&page=${page}`, {
        headers: { Authorization: `Private ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(10000),
      });
      if (res.status === 429) {
        const wait = Math.min(Math.max(Number(res.headers.get("retry-after")) || 30000, 1000), 600000);
        await admin.from("bbb2_state").update({ cooldown_until: new Date(Date.now() + wait).toISOString() }).eq("id", true);
        if (await pause(wait + 100 + Math.floor(Math.random() * 400))) continue;
        console.error("[bbb-licence] BuiltByBit asked for a wait of", wait);
        return null;
      }
      const body = await res.json().catch(() => null);
      const list = body?.data?.licenses;
      if (!res.ok || body?.result !== "success" || !Array.isArray(list)) {
        console.error("[bbb-licence] licences not read:", res.status);
        return null;
      }
      all.push(...(list as Obj[]).filter((l) => String(l.buyer_id) === memberId));
      if (page++ >= (Number(body.data.stats?.max_page) || 1)) return all;
    }
    console.error("[bbb-licence] more licences than expected for one buyer");
    return null;
  } catch (err) {
    console.error("[bbb-licence] licences not read:", (err as Error).message);
    return null;
  }
}

// The listings they hold a live licence for.
// deno-lint-ignore no-explicit-any
export async function bbbLicensedResources(admin: any, memberId: string, f: typeof fetch = fetch): Promise<number[] | null> {
  const all = await bbbLicences(admin, memberId, f);
  return all && [...new Set(all.filter((l) => licenceActive(l)).map((l) => Number(l.content_id)))];
}

// The same as products on sale here.
// deno-lint-ignore no-explicit-any
export async function bbbLicensedProducts(admin: any, memberId: string, f: typeof fetch = fetch): Promise<string[] | null> {
  const resources = await bbbLicensedResources(admin, memberId, f);
  if (!resources) return null;
  if (!resources.length) return [];
  const { data, error } = await admin.rpc("licence_bbb_products", { p_resources: resources });
  if (error) { console.error("[bbb-licence] products not matched:", error.message); return null; }
  return [...new Set((data ?? []).map((r: Obj) => String(r.product_id)))] as string[];
}

// For a Library download. Null means "no reason to stop it": BuiltByBit is not answering, or it
// confirmed this account's licences less than six hours ago.
// deno-lint-ignore no-explicit-any
export async function bbbHeldProducts(admin: any, memberId: string, f: typeof fetch = fetch): Promise<string[] | null> {
  const account = "builtbybit:" + memberId;
  const { data: acc } = await admin.from("licence_accounts").select("checked_at").eq("platform", "builtbybit").eq("account", account).maybeSingle();
  if (acc?.checked_at && Date.now() - new Date(acc.checked_at).getTime() < RECHECK_MS) return null;
  const products = await bbbLicensedProducts(admin, memberId, f);
  if (!products) return null;
  // One answer covers every product of this account, so the others are ended now too.
  const { data: held } = await admin.from("orders").select("id, import_ref").eq("imported_from", "builtbybit").eq("status", "paid").like("import_ref", `builtbybit:${account}:%`);
  const over = (held ?? []).filter((o: Obj) => !products.includes(String(o.import_ref).split(":")[3])).map((o: Obj) => o.id);
  if (over.length) {
    const { error } = await admin.from("orders").update({ status: "revoked", refund_reason: "Licence ended on BuiltByBit" }).in("id", over).eq("status", "paid");
    if (error) { console.error("[bbb-licence] could not end licences:", error.message); return products; }
  }
  await admin.from("licence_accounts").update({ checked_at: new Date().toISOString() }).eq("platform", "builtbybit").eq("account", account);
  return products;
}

// ---- sign in with BuiltByBit ------------------------------------------------

function config() {
  const id = Deno.env.get("BBB_OAUTH_CLIENT_ID") || "", secret = Deno.env.get("BBB_OAUTH_CLIENT_SECRET") || "";
  return id && secret ? { id, secret, redirect: Deno.env.get("BBB_IMPORT_REDIRECT_URI") || "https://coldd.dev/import/" } : null;
}
export const bbbConfigured = () => !!config();

const enc = new TextEncoder();
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const key = () => crypto.subtle.importKey("raw", enc.encode("licence-import:" + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

// The state is signed and names the coldd account that started, so a sign-in link made by
// someone else cannot attach a BuiltByBit account to this one, or the other way round.
async function signState(uid: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify({ uid, n: crypto.randomUUID(), exp: Math.floor(Date.now() / 1000) + STATE_SECONDS })));
  return body + "." + b64url(new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(body))));
}
async function stateOk(state: string, uid: string): Promise<boolean> {
  const [body, sig] = state.split(".");
  if (!body || !sig) return false;
  try {
    if (!(await crypto.subtle.verify("HMAC", await key(), unb64url(sig), enc.encode(body)))) return false;
    const p = JSON.parse(new TextDecoder().decode(unb64url(body)));
    return p.uid === uid && Number(p.exp) * 1000 > Date.now();
  } catch {
    return false;
  }
}

export async function bbbAuthorizeUrl(uid: string): Promise<string | null> {
  const c = config();
  if (!c) return null;
  return `${AUTHORIZE}?${new URLSearchParams({ client_id: c.id, redirect_uri: c.redirect, response_type: "code", state: await signState(uid) })}`;
}

export async function bbbMember(uid: string, code: string, state: string, f: typeof fetch = fetch): Promise<{ id: string; name: string } | { error: string }> {
  const c = config();
  if (!c) return { error: "BuiltByBit sign-in isn't available yet." };
  if (!code || !(await stateOk(state, uid))) return { error: "That BuiltByBit sign-in expired. Please try again." };
  const auth = { Authorization: "Basic " + btoa(`${c.id}:${c.secret}`), "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
  try {
    const tokRes = await f(API + "/oauth2/token", {
      method: "POST", headers: auth, signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: c.redirect }),
    });
    const tok = await tokRes.json().catch(() => null);
    const access = tok?.access_token || tok?.data?.access_token;
    if (!tokRes.ok || !access) {
      console.error("[bbb-licence] sign-in not accepted:", tokRes.status, String(tok?.error?.code || tok?.error || "").slice(0, 120));
      return { error: "BuiltByBit didn't accept that sign-in. Please try again." };
    }
    const selfRes = await f(API + "/v2/members/self", { headers: { Authorization: `Bearer ${access}`, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    const self = await selfRes.json().catch(() => null);
    f(API + "/oauth2/token/revoke", { method: "POST", headers: auth, body: new URLSearchParams({ token: access }) }).catch(() => {});
    const m = self?.data?.self;
    if (!selfRes.ok || !/^\d{1,18}$/.test(String(m?.user_id ?? ""))) {
      console.error("[bbb-licence] account not read:", selfRes.status);
      return { error: "Couldn't read your BuiltByBit account. Please try again." };
    }
    return { id: String(m.user_id), name: String(m.username || "").slice(0, 120) };
  } catch (err) {
    console.error("[bbb-licence] sign-in failed:", (err as Error).message);
    return { error: "BuiltByBit isn't answering right now. Please try again in a minute." };
  }
}
