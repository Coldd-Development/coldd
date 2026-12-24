// supabase/functions/_shared/parcel_licence.ts
//
// coldd.dev/parcel/<slug>: the download link we put in a Parcel listing's file field.
//
// The link is the same for every buyer and the slug is public, so the link proves
// nothing. The caller signs in, and Parcel is asked whether that Discord or Roblox
// account holds a licence for the listing.
//
// The ids come only from places a user cannot write: the Discord identity Supabase Auth
// got from Discord, and roblox_accounts (service role only). Never read discord_id or
// roblox_id from profiles or user_metadata here.
//
// Which listing a slug belongs to is read from Parcel itself: every listing whose file is
// this link counts, so a new listing works as soon as its file is set.
//
// Secret: PARCEL_API_KEY (the hub key).

const API = "https://v2.parcelroblox.com";
const LIST_MS = 10 * 60 * 1000;
export const PARCEL_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

export type ParcelIds = { discord: string | null; roblox: string | null };
export type ParcelVerdict = "owned" | "not_owned" | "no_listing" | "unavailable";

type Fetch = typeof fetch;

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

export async function parcelLicence(slug: string, ids: ParcelIds, f: Fetch = fetch): Promise<ParcelVerdict> {
  const products = await listingIds(slug, f);
  if (products === null) return "unavailable";
  if (!products.length) return "no_listing";
  const asks: Promise<boolean | null>[] = [];
  for (const [kind, id] of [["roblox", ids.roblox], ["discord", ids.discord]] as const) {
    if (!id) continue;
    for (const pid of products) {
      asks.push(parcelGet(`/whitelist/check/${kind}/${encodeURIComponent(id)}?product_id=${encodeURIComponent(pid)}`, f).then((r) => {
        if (r.status === 200) return r.body?.data?.owns_license === true;
        if (r.status === 404) return false;
        console.error("[parcel] licence check failed:", kind, r.status);
        return null;
      }));
    }
  }
  const answers = await Promise.all(asks);
  if (answers.some((a) => a === true)) return "owned";
  return answers.some((a) => a === null) ? "unavailable" : "not_owned";
}

export function resetParcelListings(): void { listed = null; }
