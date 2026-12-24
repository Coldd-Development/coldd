// supabase/functions/_shared/parcel_licence.ts
//
// coldd.dev/parcel/<slug>: the download link we put in a Parcel listing's file field.
//
// The link is the same for every buyer and the slug is public, so the link proves
// nothing. The caller signs in, and Parcel is asked whether that Discord or Roblox
// account holds a licence for the listing.
//
// Only the account this very session signed in with counts (parcelAccount). Its id comes
// from places a user cannot write: the Discord identity Supabase Auth got from Discord, and
// roblox_accounts (service role only). Never read discord_id or roblox_id from profiles or
// user_metadata here, and never accept a password or Google session: it says nothing about
// who bought on Parcel.
//
// Anything that is not a clear yes from Parcel is a no.
//
// Which listing a slug belongs to is read from Parcel itself: every listing whose file is
// this link counts, so a new listing works as soon as its file is set.
//
// Secret: PARCEL_API_KEY (the hub key).

const API = "https://v2.parcelroblox.com";
const LIST_MS = 10 * 60 * 1000;
export const PARCEL_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

export type ParcelAccount = { platform: "discord" | "roblox"; id: string; name: string; avatar: string };
export type ParcelVerdict = "owned" | "not_owned" | "no_listing" | "unavailable";

type Fetch = typeof fetch;

// How and when this session was signed in, from the caller's token. The token must already
// have been checked (auth.getUser).
export function sessionSignIn(token: string): { method: string; at: number } | null {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
    // deno-lint-ignore no-explicit-any
    const all = (Array.isArray(claims.amr) ? claims.amr : []).filter((a: any) => typeof a?.method === "string" && Number(a.timestamp) > 0);
    // deno-lint-ignore no-explicit-any
    all.sort((a: any, b: any) => Number(b.timestamp) - Number(a.timestamp));
    return all.length ? { method: all[0].method, at: Number(all[0].timestamp) * 1000 } : null;
  } catch (_err) {
    return null;
  }
}

// Supabase stamps the Discord identity, and roblox-signin stamps roblox_accounts, at the
// moment of each sign-in, so a session that began right then was opened by that account.
const follows = (at: number, stamp: unknown, withinMs: number): boolean => {
  const t = Date.parse(String(stamp || ""));
  return Number.isFinite(t) && at - t > -30_000 && at - t < withinMs;
};

// deno-lint-ignore no-explicit-any
export function parcelAccount(user: any, robloxRow: any, token: string): ParcelAccount | null {
  const via = sessionSignIn(token);
  if (!via) return null;
  if (via.method === "oauth") {
    // deno-lint-ignore no-explicit-any
    const row = (user?.identities ?? []).find((i: any) => i.provider === "discord");
    const d = row?.identity_data ?? {};
    const id = String(d.provider_id || d.sub || "");
    if (!row || !/^\d{15,21}$/.test(id) || !follows(via.at, row.updated_at, 120_000)) return null;
    const avatar = String(d.avatar_url || "");
    return {
      platform: "discord", id,
      name: String(d.custom_claims?.global_name || d.full_name || d.name || "").replace(/#0$/, "").slice(0, 60),
      avatar: avatar.startsWith("https://cdn.discordapp.com/") ? avatar : "",
    };
  }
  if (via.method === "otp") {
    const id = String(robloxRow?.roblox_id || "");
    if (!/^\d{1,20}$/.test(id) || !follows(via.at, robloxRow?.linked_at, 300_000)) return null;
    return { platform: "roblox", id, name: String(robloxRow?.roblox_username || "").slice(0, 60), avatar: "" };
  }
  return null;
}

async function parcelGet(path: string, f: Fetch): Promise<{ status: number; body: any }> {
  const key = Deno.env.get("PARCEL_API_KEY") || "";
  if (!key) return { status: 0, body: null };
  try {
    const r = await f(API + path, { headers: { Authorization: key }, signal: AbortSignal.timeout(12000) });
    return { status: r.status, body: await r.json().catch(() => null) };
  } catch (_err) {
    return { status: 0, body: null };
  }
}

export function slugOfParcelLink(file: unknown): string | null {
  const m = /^https:\/\/coldd\.dev\/parcel\/([a-z0-9][a-z0-9-]{0,119})\/?$/i.exec(String(file || "").trim());
  return m ? m[1].toLowerCase() : null;
}

let listed: { at: number; map: Map<string, string[]> } | null = null;

async function readListings(f: Fetch): Promise<Map<string, string[]> | null> {
  const r = await parcelGet("/products/all", f);
  const rows = r.body?.data?.products;
  if (r.status !== 200 || !Array.isArray(rows)) {
    console.error("[parcel] could not read the listings:", r.status);
    return null;
  }
  const map = new Map<string, string[]>();
  for (const p of rows) {
    const slug = slugOfParcelLink(p?.filepath);
    if (slug && p?.id) map.set(slug, [...(map.get(slug) ?? []), String(p.id)]);
  }
  listed = { at: Date.now(), map };
  return map;
}

// A slug missing from the kept list is looked up again, at most once a minute, so a listing
// that was only just switched to the link does not wait out the ten minutes.
async function listingIds(slug: string, f: Fetch): Promise<string[] | null> {
  const age = listed ? Date.now() - listed.at : Infinity;
  if (listed && age < LIST_MS && (listed.map.has(slug) || age < 60_000)) return listed.map.get(slug) ?? [];
  const fresh = await readListings(f);
  if (fresh) return fresh.get(slug) ?? [];
  return listed ? listed.map.get(slug) ?? null : null;
}

type ParcelId = Pick<ParcelAccount, "platform" | "id">;

export async function parcelLicence(slug: string, account: ParcelId, f: Fetch = fetch): Promise<ParcelVerdict> {
  const products = await listingIds(slug, f);
  if (products === null) return "unavailable";
  if (!products.length) return "no_listing";
  const answers = await Promise.all(products.map(async (pid) => {
    const r = await parcelGet(`/whitelist/check/${account.platform}/${encodeURIComponent(account.id)}?product_id=${encodeURIComponent(pid)}`, f);
    const owns = r.body?.data?.owns_license;
    if (r.status === 200 && typeof owns === "boolean") return owns;
    if (r.status === 404) return false;
    console.error("[parcel] licence check failed:", account.platform, r.status);
    return null;
  }));
  if (answers.some((a) => a === true)) return "owned";
  return answers.some((a) => a === null) ? "unavailable" : "not_owned";
}

// For a product already in someone's Library: false only when Parcel clearly says that none
// of these accounts holds the licence any more (refunded, revoked or transferred). An error,
// a 404 or a listing that no longer uses our link says nothing, so it is not a false.
export async function parcelStillHeld(slug: string, accounts: ParcelId[], f: Fetch = fetch): Promise<boolean> {
  const products = await listingIds(slug, f);
  if (!products?.length || !accounts.length) return true;
  const answers = await Promise.all(accounts.flatMap((a) => products.map(async (pid) => {
    const r = await parcelGet(`/whitelist/check/${a.platform}/${encodeURIComponent(a.id)}?product_id=${encodeURIComponent(pid)}`, f);
    return !(r.status === 200 && r.body?.data?.owns_license === false);
  })));
  return answers.some(Boolean);
}

export function resetParcelListings(): void { listed = null; }

// One discount per person, given with their first ever download here and never again:
// not for downloading again, and not for other things they already own.
//
// The code is worked out from the account's own id, so the coupons row is also the record
// that it was given. Never delete these rows, even once used or expired. 0 switches it off.
export const PARCEL_GIFT_PCT = 10;
const GIFT_DAYS = 14;

async function giftCode(who: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(Deno.env.get("CDN_UPLOAD_SECRET") || ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("parcel-gift|" + who)));
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return "PARCEL-" + Array.from(sig.slice(0, 8), (b) => abc[b % 32]).join("");
}

// Both accounts are checked when the person has linked both, whichever they signed in with.
// deno-lint-ignore no-explicit-any
export async function parcelGift(admin: any, me: ParcelAccount, user: any, robloxRow: any, pct = PARCEL_GIFT_PCT): Promise<{ code: string; pct: number; until: string } | null> {
  if (!(pct > 0) || !Deno.env.get("CDN_UPLOAD_SECRET")) return null;
  try {
    // deno-lint-ignore no-explicit-any
    const d = (user?.identities ?? []).find((i: any) => i.provider === "discord")?.identity_data;
    const who = new Set([`${me.platform}:${me.id}`]);
    if (d?.provider_id || d?.sub) who.add("discord:" + String(d.provider_id || d.sub));
    if (robloxRow?.roblox_id) who.add("roblox:" + String(robloxRow.roblox_id));
    const codes = await Promise.all([...who].map(giftCode));
    const { data: given, error } = await admin.from("coupons").select("code").in("code", codes);
    if (error || !Array.isArray(given) || given.length) return null;
    const ends = Date.now() + GIFT_DAYS * 86_400_000;
    const { error: failed } = await admin.from("coupons").insert({
      code: codes[0], type: "pct", val: pct, active: true, usage_limit: 1, usage_count: 0,
      expires_at: new Date(ends).toISOString().slice(0, 10), scope: "sitewide",
    });
    if (failed) return null;
    return { code: codes[0], pct, until: new Date(ends - 86_400_000).toISOString().slice(0, 10) };
  } catch (_err) {
    return null;
  }
}
