// supabase/functions/_shared/roblox.ts
//
// Thin client for Roblox's Game Passes Open Cloud API (beta), shared
// between admin-upsert-product and admin-delete-product. Schema
// confirmed against Roblox's published OpenAPI spec (Roblox/creator-docs
// on GitHub, content/en-us/reference/cloud/game-passes-http-service/
// v1.json) rather than guessed - requests are multipart/form-data, not
// JSON, and price is a plain integer (whole Robux, no decimals).

const ROBLOX_API_BASE = "https://apis.roblox.com/game-passes/v1";

function apiKey() {
  return (Deno.env.get("ROBLOX_API_KEY") || "").trim();
}

// Every game-pass call goes through here. The Open Cloud key is tried first;
// when Roblox refuses it (401/403: expired, revoked, missing scope) the same
// request is sent signed in as ROBLOX_CREATOR_COOKIE, the way Creator Hub
// itself calls these paths, so checkout keeps working while the key is fixed.
// Roblox expires a key nobody used for 60 days (the checkout key did around
// 2026-11-06, two months after the last Robux lease), hence the fallback.
let keyRefused = false;
async function passFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const key = apiKey();
  if (key && !keyRefused) {
    const headers = new Headers(init.headers);
    headers.set("x-api-key", key);
    const res = await fetch(url, { ...init, headers });
    if (res.status !== 401 && res.status !== 403) return res;
    await res.body?.cancel();
    keyRefused = true;
    console.error(`[roblox] ROBLOX_API_KEY refused (HTTP ${res.status}), using the group cookie for game passes`);
  }
  const s = await robloxSession("ROBLOX_CREATOR_COOKIE");
  if (!s) return new Response(JSON.stringify({ errorMessage: "No ROBLOX_API_KEY that works and no ROBLOX_CREATOR_COOKIE" }), { status: 401 });
  let res = await robloxFetch(s, url, init);
  const csrf = res.headers.get("x-csrf-token");
  if (res.status === 403 && csrf) {
    await res.body?.cancel();
    const headers = new Headers(init.headers);
    headers.set("x-csrf-token", csrf);
    res = await robloxFetch(s, url, { ...init, headers });
  }
  return res;
}

// The Open Cloud key on the other calls that take it since December 2026 (Creator Store
// money, the shirt's price, the group audit log). Null means "use the cookie": there is no
// key, Roblox answered anything but 2xx, or it did not answer. A refused key (missing
// permission, expired) is left alone for ten minutes per area, so a run does not pay for a
// second refusal. These calls are marked experimental by Roblox, so the cookie path stays.
export type RobloxKeyArea = "creator-store" | "shirt-price" | "audit-log";
const KEY_OFF_MS = 10 * 60 * 1000;
const keyOffUntil = new Map<RobloxKeyArea, number>();

export function skipRobloxKey(area: RobloxKeyArea, why: string): void {
  keyOffUntil.set(area, Date.now() + KEY_OFF_MS);
  console.warn(`[roblox] ${area}: ${why}, using the cookie`);
}

export async function robloxKeyFetch(area: RobloxKeyArea, url: string, init: RequestInit = {}): Promise<Response | null> {
  const key = apiKey();
  if (!key || Date.now() < (keyOffUntil.get(area) ?? 0)) return null;
  const headers = new Headers(init.headers);
  headers.set("x-api-key", key);
  try {
    const res = await fetch(url, { ...init, headers });
    if (res.ok) return res;
    await res.body?.cancel();
    if (res.status === 401 || res.status === 403) skipRobloxKey(area, `ROBLOX_API_KEY refused (HTTP ${res.status})`);
    else console.warn(`[roblox] ${area}: HTTP ${res.status} with the key, using the cookie`);
  } catch (err) {
    console.warn(`[roblox] ${area}: no answer with the key, using the cookie:`, err instanceof Error ? err.name : "error");
  }
  return null;
}

export type GamePassConfig = {
  gamePassId: number;
  name: string;
  description: string;
  isForSale: boolean;
  iconAssetId: number;
  priceInformation?: { defaultPriceInRobux?: number | null };
};

export async function createGamepass(
  universeId: string,
  opts: { name: string; description?: string; price: number }
): Promise<GamePassConfig> {
  const form = new FormData();
  form.set("name", opts.name.slice(0, 50));
  if (opts.description) form.set("description", opts.description.slice(0, 1000));
  form.set("isForSale", "true");
  form.set("price", String(Math.max(0, Math.round(opts.price))));

  const res = await passFetch(`${ROBLOX_API_BASE}/universes/${universeId}/game-passes`, {
    method: "POST",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Roblox rejected game-pass create for universe ${universeId} (HTTP ${res.status}). ` +
        `The ROBLOX_API_KEY needs "game-passes" write access for THIS experience - ` +
        `add it at create.roblox.com/dashboard/credentials (the game-passes scope is per-experience), ` +
        `or the key has expired.`,
      );
    }
    throw new Error((data && data.errorMessage) || `Roblox gamepass create failed (${res.status})`);
  }
  return data as GamePassConfig;
}

export async function updateGamepass(
  universeId: string,
  gamePassId: string,
  opts: { price?: number; isForSale?: boolean; name?: string; description?: string }
): Promise<void> {
  const form = new FormData();
  if (opts.name != null) form.set("name", opts.name.slice(0, 50));
  if (opts.description != null) form.set("description", opts.description.slice(0, 1000));
  if (opts.price != null) form.set("price", String(Math.max(0, Math.round(opts.price))));
  if (opts.isForSale != null) form.set("isForSale", String(opts.isForSale));

  const res = await passFetch(`${ROBLOX_API_BASE}/universes/${universeId}/game-passes/${gamePassId}`, {
    method: "PATCH",
    body: form,
  });
  if (res.ok) { await res.body?.cancel(); return; }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `Roblox rejected game-pass update for universe ${universeId} (HTTP ${res.status}) - ` +
      `the ROBLOX_API_KEY is expired or missing "game-passes" access, and the group cookie was refused too.`,
    );
  }
  throw new Error((data && data.errorMessage) || `Roblox gamepass update failed (${res.status})`);
}

// Reads one game pass's current live state (name, price, for-sale). Used to
// confirm a pool pass hasn't been renamed or re-priced by hand before a
// buyer is pointed at it. Returns null if it can't be read (caller decides
// whether that's fatal).
export async function getGamepass(universeId: string, gamePassId: string): Promise<GamePassConfig | null> {
  try {
    const res = await passFetch(
      `${ROBLOX_API_BASE}/universes/${universeId}/game-passes/${gamePassId}/creator`,
    );
    if (!res.ok) {
      console.error("[roblox] getGamepass failed", universeId, gamePassId, res.status);
      return null;
    }
    return (await res.json()) as GamePassConfig;
  } catch (err) {
    console.error("[roblox] getGamepass error", err);
    return null;
  }
}

export type RobloxContainer = { id: string; universe_id: string; gamepass_count: number };

// Roblox's hard limit on game passes per universe.
export const GAMEPASS_HARD_CAP = 50;
// Slots kept free in every container for game passes staff create and
// manage BY HAND (a promo pass, a donation pass, whatever). The pool will
// keep leasing passes it already has right up to the cap, but it stops
// GROWING once this much headroom is left, so a manual pass never fails to
// create because auto-provisioning ate the last slot. See the "manual game
// pass" note in roblox_pool.ts.
export const MANUAL_PASS_RESERVE = 6;

// Live count of every game pass in a universe, straight from Roblox, so
// passes created by hand are counted the same as ones the pool made -
// there is no local number to keep in sync and nothing drifts. Returns
// null if the listing can't be completed (caller falls back to the stored
// gamepass_count).
export async function listGamepassCount(universeId: string): Promise<number | null> {
  try {
    let total = 0;
    let pageToken = "";
    for (let guard = 0; guard < 20; guard++) {
      const url = new URL(`${ROBLOX_API_BASE}/universes/${universeId}/game-passes/creator`);
      url.searchParams.set("pageSize", "100");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
      const res = await passFetch(url.toString());
      if (!res.ok) {
        console.error("[roblox] listGamepassCount failed", universeId, res.status);
        return null;
      }
      // deno-lint-ignore no-explicit-any
      const data: any = await res.json().catch(() => ({}));
      total += Array.isArray(data.gamePasses) ? data.gamePasses.length : 0;
      pageToken = data.nextPageToken || "";
      if (!pageToken) return total;
    }
    return total; // hit the page guard - close enough for a cap check
  } catch (err) {
    console.error("[roblox] listGamepassCount error", universeId, err);
    return null;
  }
}

// Picks the oldest active container that still has room to GROW the pool
// (live pass count below the cap minus the manual reserve). Returns null
// when every container is full - callers must then hard-block rather than
// serve a wrong pass, since Roblox has no API to create a new universe.
// Also self-heals the stored gamepass_count from the live figure whenever
// it reads one, so the admin panel display stops drifting.
// deno-lint-ignore no-explicit-any
export async function pickContainer(admin: any): Promise<RobloxContainer | null> {
  const { data, error } = await admin
    .from("roblox_containers")
    .select("id, universe_id, gamepass_count")
    .eq("active", true)
    .order("created_at", { ascending: true });
  if (error || !data || !data.length) return null;

  const growCap = GAMEPASS_HARD_CAP - MANUAL_PASS_RESERVE;
  for (const c of data as RobloxContainer[]) {
    const live = await listGamepassCount(c.universe_id);
    const count = live == null ? Number(c.gamepass_count) || 0 : live;
    if (live != null && live !== Number(c.gamepass_count)) {
      await admin.from("roblox_containers").update({ gamepass_count: live }).eq("id", c.id);
    }
    if (count < growCap) return { ...c, gamepass_count: count };
  }
  return null;
}

/* ================================================================
   ROBUX CHECKOUT (create-robux-order / verify-robux-order)
   ================================================================ */

export const ROBUX_PER_USD = 80; // matches app.js's ROBUX_PER_USD/admin.js's fallback

export const RESELL_MULT = 3; // must match _shared/coupon.ts / app.js

// A resell licence costs the product's own resell price (set in the admin
// editor, shown on every page), and 3x the price only when none is set. The
// order functions charged the flat 3x until 2026-12-20 while all 205 resell
// products showed their own price: up to US$160 under or US$12 over.
// deno-lint-ignore no-explicit-any
export function resellUsdOf(product: any): number {
  const set = Number(product?.resell_price_usd);
  return set > 0 ? set : Math.round(Number(product?.price_usd) * RESELL_MULT);
}

export type RobuxCartItem = { slug: string; qty: number; licence?: string };
export type RobuxPricedLine = {
  slug: string;
  title: string;
  unitRobux: number;
  unitPriceUsd: number;
  qty: number;
  productId: string;
  licence: string;
  // product_legal limits in Robux terms, mirroring _shared/coupon.ts's
  // PricedLine. floorRobux is the lowest this unit may be sold for in
  // Robux; disallowSales lines are dropped from every Robux headroom sum.
  disallowSales: boolean;
  floorRobux: number;
};

// Robux price for one licence of a product, mirroring the standard
// licence's logic: an admin-set Robux price wins; otherwise convert the
// licence's USD price at ROBUX_PER_USD. `> 0` (not `!= null`) so a stray
// 0 in the field falls back to the estimate rather than selling for free.
// deno-lint-ignore no-explicit-any
// A product on sale (was_price above price_usd) takes the same percentage off
// its Robux price as the storefront badge shows (catalog.js robuxSaleOf), held
// at the product_legal Robux floor. null when it is not on sale for Robux.
// deno-lint-ignore no-explicit-any
export function robuxSalePrice(product: any, legal: any): number | null {
  const robux = Number(product.robux_price) || 0, usd = Number(product.price_usd) || 0, was = Number(product.was_price) || 0;
  if (product.robux_disabled || legal?.disallow_sales || !(robux > 0) || !(usd > 0) || !(was > usd)) return null;
  const pct = Math.round((1 - usd / was) * 100);
  if (!(pct > 0)) return null;
  const maxPct = Math.max(0, Math.min(100, Number(legal?.max_discount_pct) || 0));
  const floor = Math.max(Number(legal?.min_sale_robux) || 0, maxPct > 0 ? Math.round(robux * (1 - maxPct / 100)) : 0, legal?.can_be_free ? 0 : 1);
  const sale = Math.max(Math.round(robux * (100 - pct) / 100), floor);
  return sale < robux ? sale : null;
}

// deno-lint-ignore no-explicit-any
export function robuxUnitPrice(product: any, resell: boolean, legal?: any): { unitRobux: number; unitPriceUsd: number } {
  if (resell) {
    // Same resell basis as _shared/coupon.ts priceItems, so the two never
    // disagree on the same order.
    const resellUsd = resellUsdOf(product);
    const unitRobux = Number(product.resell_robux_price) > 0
      ? Number(product.resell_robux_price)
      : Math.round(resellUsd * ROBUX_PER_USD);
    return { unitRobux, unitPriceUsd: resellUsd };
  }
  const unitRobux = robuxSalePrice(product, legal)
    ?? (Number(product.robux_price) > 0
    ? Number(product.robux_price)
    : Math.round(Number(product.price_usd) * ROBUX_PER_USD));
  return { unitRobux, unitPriceUsd: Number(product.price_usd) };
}

// Robux-specific pricing: only requires the product to be a Roblox item
// (not resell), and rejects resell licences - Robux pricing doesn't
// support resell anywhere else in this codebase either (see
// product.html/app.js's cart+checkout fix).
//
// This used to also require product.roblox_gamepass_id - a per-product
// gamepass, from a design where each product had its own pass to buy.
// That model was replaced by the pool (see roblox_pool.ts: one shared
// pass, leased and re-priced per order), which needs no per-product
// gamepass at all. The old field is unpopulated on nearly every product
// (only ever set on whichever product happened to get one under the old
// flow), so this gate was hard-blocking Robux checkout for almost the
// entire catalog with "isn't available for Robux checkout yet."
// deno-lint-ignore no-explicit-any
export async function priceRobuxItems(
  admin: any,
  items: RobuxCartItem[],
): Promise<{ ok: true; lines: RobuxPricedLine[]; totalRobux: number } | { ok: false; error: string }> {
  if (!items.length) return { ok: false, error: "Your cart is empty." };
  if (items.length > 20) return { ok: false, error: "Too many items in one order." };

  const slugs = Array.from(new Set(items.map((i) => String(i.slug || ""))));
  const { data: products, error } = await admin
    .from("products")
    .select("id, slug, title, price_usd, was_price, robux_price, robux_disabled, platform, resell_available, resell_price_usd, resell_robux_price, product_legal(min_sale_robux, disallow_sales, max_discount_pct, can_be_free)")
    .in("slug", slugs)
    .eq("is_active", true);
  if (error) return { ok: false, error: "Could not load products." };

  // deno-lint-ignore no-explicit-any
  const bySlug = new Map<string, any>((products ?? []).map((p: any) => [p.slug, p]));
  const lines: RobuxPricedLine[] = [];
  for (const raw of items) {
    const slug = String(raw.slug || "");
    const qty = Math.max(1, Math.min(20, Math.floor(Number(raw.qty) || 1)));
    const isResell = raw.licence === "resell";
    const product = bySlug.get(slug);
    if (!product) return { ok: false, error: `"${slug}" is no longer available.` };
    if (!(Number(product.price_usd) > 0)) return { ok: false, error: "Join Discord to unlock free products: https://discord.gg/coldd" };
    if (product.robux_disabled) {
      return { ok: false, error: `${product.title} cannot be bought with Robux.` };
    }
    if (product.platform !== "Roblox") {
      return { ok: false, error: `${product.title} isn't available for Robux checkout yet.` };
    }
    if (isResell) {
      return { ok: false, error: `Resell licences can't be bought with Robux (${product.title}).` };
    }
    if (isResell && !product.resell_available) {
      return { ok: false, error: `${product.title} doesn't offer a resell licence.` };
    }
    const legal = Array.isArray(product.product_legal) ? product.product_legal[0] : product.product_legal;
    const { unitRobux, unitPriceUsd } = robuxUnitPrice(product, isResell, legal);
    const disallowSales = !!legal?.disallow_sales;
    const minSaleRobux = Number(legal?.min_sale_robux) || 0;
    const maxPct = Math.max(0, Math.min(100, Number(legal?.max_discount_pct) || 0));
    const canBeFree = !!legal?.can_be_free;
    // Same rule as coupon.ts's floorUsd, in Robux: the highest of the
    // min_sale_robux floor, what max_discount_pct% off this unit reaches,
    // and (unless can_be_free) a non-zero minimum.
    const pctFloorRobux = maxPct > 0 ? Math.round(unitRobux * (1 - maxPct / 100)) : 0;
    const floorRobux = Math.max(minSaleRobux, pctFloorRobux, canBeFree ? 0 : 1);
    lines.push({
      slug,
      title: product.title + (isResell ? " (Resell licence)" : ""),
      unitRobux,
      unitPriceUsd,
      qty,
      productId: product.id,
      licence: isResell ? "resell" : "standard",
      disallowSales,
      floorRobux,
    });
  }

  const totalRobux = lines.reduce((sum, li) => sum + li.unitRobux * li.qty, 0);
  return { ok: true, lines, totalRobux };
}

// The one scope Robux checkout's ownership fallback actually depends on.
// A space-separated OAuth scope string ("openid profile
// user.inventory-item:read") is checked by substring, not exact match -
// Roblox may grant scopes in any order or alongside others.
export const ROBLOX_INVENTORY_SCOPE = "user.inventory-item:read";
export function hasInventoryScope(scope: string | null | undefined): boolean {
  return !!scope && scope.split(/\s+/).includes(ROBLOX_INVENTORY_SCOPE);
}

export type RobloxTokenSet = { accessToken: string; robloxId: string };

// Loads the caller's linked Roblox account, refreshing the OAuth token if
// it's expired (Roblox access tokens are short-lived). Returns null if
// there's no link at all - callers should prompt the user to link.
// deno-lint-ignore no-explicit-any
export async function getValidRobloxToken(admin: any, userId: string): Promise<RobloxTokenSet | null> {
  const { data: acct, error } = await admin
    .from("roblox_accounts")
    .select("roblox_id, access_token, refresh_token, expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !acct) return null;

  const expiresAt = new Date(acct.expires_at).getTime();
  if (expiresAt > Date.now() + 60_000) {
    return { accessToken: acct.access_token, robloxId: acct.roblox_id };
  }

  const clientId = Deno.env.get("ROBLOX_OAUTH_CLIENT_ID")!;
  const clientSecret = Deno.env.get("ROBLOX_OAUTH_CLIENT_SECRET")!;
  const tokenRes = await fetch("https://apis.roblox.com/oauth/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: acct.refresh_token,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    console.error("[roblox] token refresh failed:", tokenRes.status, tokenData?.error || tokenData?.error_description || "unknown");
    return null;
  }

  const newExpiresAt = new Date(Date.now() + (Number(tokenData.expires_in) || 3600) * 1000).toISOString();
  await admin
    .from("roblox_accounts")
    .update({
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || acct.refresh_token,
      expires_at: newExpiresAt,
    })
    .eq("user_id", userId);

  return { accessToken: tokenData.access_token, robloxId: acct.roblox_id };
}

// Thrown when Roblox rejects the inventory call for auth reasons (401/403)
// rather than "not found" - most commonly a token authorized before
// user.inventory-item:read was requested (refreshing an existing token
// keeps its original scope; only a fresh /authorize round-trip grants a
// newly-added scope). Callers should tell the buyer to re-link, not
// treat this as "just wait and retry."
export class RobloxInsufficientScopeError extends Error {
  constructor(status: number) {
    super(`Roblox inventory check rejected with HTTP ${status} - likely missing the inventory scope.`);
    this.name = "RobloxInsufficientScopeError";
  }
}

// Checks which of the given gamePassIds appear in the target user's
// Roblox inventory, using their own OAuth token (requires the
// user.inventory-item:read scope, granted at link time). Filter syntax
// confirmed against Roblox's docs (create.roblox.com/docs/cloud/reference/
// patterns#list-inventory-items): semicolon-separated field=value pairs,
// gamePassIds takes a comma-separated list. Paginates defensively even
// though a single filtered request should normally fit on one page.
export async function findOwnedGamePasses(
  accessToken: string,
  robloxUserId: string,
  gamePassIds: string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  if (!gamePassIds.length) return found;

  let pageToken: string | undefined;
  do {
    // gamePassIds already implies the game-pass type filter - Roblox's
    // docs are explicit that the type field (gamePasses=true) and an ID
    // field (gamePassIds=...) can't be combined in the same filter.
    const params = new URLSearchParams({
      filter: `gamePassIds=${gamePassIds.join(",")}`,
      maxPageSize: "100",
    });
    if (pageToken) params.set("pageToken", pageToken);

    const res = await fetch(
      `https://apis.roblox.com/cloud/v2/users/${robloxUserId}/inventory-items?${params.toString()}`,
      { headers: { Authorization: "Bearer " + accessToken } },
    );
    if (res.status === 401 || res.status === 403) {
      throw new RobloxInsufficientScopeError(res.status);
    }
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      console.error("[roblox] inventory check failed:", res.status, bodyText);
      throw new Error(`Roblox inventory check failed (HTTP ${res.status}): ${bodyText.slice(0, 200)}`);
    }
    const data = await res.json().catch(() => ({}));
    // deno-lint-ignore no-explicit-any
    (data.inventoryItems || []).forEach((item: any) => {
      const id = item.gamePassDetails && item.gamePassDetails.gamePassId;
      if (id) found.add(String(id));
    });
    pageToken = data.nextPageToken || undefined;
  } while (pageToken);

  return found;
}

/* ================================================================
   GROUP-TRANSACTION FALLBACK (Phase D) - only runs if
   ROBLOX_FALLBACK_COOKIE is set. This is the legacy, cookie-authenticated
   economy.roblox.com API (not Open Cloud, not in the published OpenAPI
   spec the rest of this file was verified against) - its exact response
   shape could not be confirmed ahead of time without a live cookie, so
   this is best-effort and fails soft (logs + returns false) rather than
   throwing, on the assumption the primary inventory check already
   covers the common case and this is a secondary safety net.
   ================================================================ */

/* ================================================================
   ROBLOX WEB SESSIONS (cookie rotation)
   Roblox rotates .ROBLOSECURITY: some responses carry a replacement in
   Set-Cookie (every few hours to days) and the old value is rejected a
   few months later. Every request made with a session goes through
   keepRotatedCookie, which switches to the replacement at once and saves
   it in the vault (roblox_cookie_set, see migration
   20261201_roblox_cookie_rotation.sql), so the next run starts from it.
   The Supabase secret is only the starting value: setting a new one
   (scripts/set-roblox-cookie.cjs) changes its hash and takes over again.
   ================================================================ */

export type RobloxCookieSecret = "ROBLOX_CREATOR_COOKIE" | "ROBLOX_FALLBACK_COOKIE";
export type RobloxSession = { secret: RobloxCookieSecret; cookie: string; seed: string };

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function serviceRpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    console.error(`[roblox] ${fn} failed:`, res.status);
    await res.body?.cancel();
    return null;
  }
  return await res.json().catch(() => null);
}

// The newest cookie for a secret: the vault copy when it grew from the current
// secret, else the secret itself. Null when the secret is not set.
export async function robloxSession(secret: RobloxCookieSecret): Promise<RobloxSession | null> {
  const env = (Deno.env.get(secret) || "").trim();
  if (!env) return null;
  const seed = await sha256Hex(env);
  let cookie = env;
  try {
    const stored = await serviceRpc("roblox_cookie_get", { p_name: secret, p_seed: seed });
    if (typeof stored === "string" && stored) cookie = stored;
  } catch (err) {
    console.error("[roblox] could not read the stored cookie:", err);
  }
  return { secret, cookie, seed };
}

// Pass every response to a request made with s.cookie. A replacement cookie in
// Set-Cookie is used from now on and saved for the next run. Never throws.
export async function keepRotatedCookie(s: RobloxSession, res: Response): Promise<void> {
  if (res.status === 401 || res.status === 403) return;
  let fresh = "";
  try {
    for (const c of res.headers.getSetCookie()) {
      const m = c.match(/^\s*\.ROBLOSECURITY=([^;]+)/i);
      // An expiring cookie is a sign-out, not a replacement.
      if (!m || /max-age=0|expires=thu, 01[- ]jan[- ]1970/i.test(c)) continue;
      fresh = m[1].trim();
    }
  } catch {
    return;
  }
  if (!fresh || fresh === s.cookie) return;
  const old = s.cookie;
  s.cookie = fresh;
  try {
    const saved = await serviceRpc("roblox_cookie_set", { p_name: s.secret, p_value: fresh, p_old: old, p_seed: s.seed });
    const note = saved === true ? "saved" : saved === false ? "a newer one was already stored" : "COULD NOT SAVE";
    console.log(`[roblox] ${s.secret} rotated by Roblox: ${note}`);
  } catch (err) {
    console.error("[roblox] could not save the rotated cookie:", err);
  }
}

// fetch() signed in as the session, keeping any rotated cookie.
export async function robloxFetch(s: RobloxSession, url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Cookie", `.ROBLOSECURITY=${s.cookie}`);
  const res = await fetch(url, { ...init, headers });
  await keepRotatedCookie(s, res);
  return res;
}

// Sessions that can read the group's sales, in order: the owner's main account
// (ROBLOX_CREATOR_COOKIE, the same one creator-store-sync uses) first, then the
// old alt (ROBLOX_FALLBACK_COOKIE) as a spare when it is set. So there is one
// cookie to keep fresh, and the alt only gets a request when the main one is
// rejected (the owner's call, 2026-12-01, after the alt's cookie expired).
export async function groupSessions(): Promise<RobloxSession[]> {
  const found = await Promise.all([robloxSession("ROBLOX_CREATOR_COOKIE"), robloxSession("ROBLOX_FALLBACK_COOKIE")]);
  const out: RobloxSession[] = [];
  for (const s of found) if (s && !out.some((o) => o.cookie === s.cookie)) out.push(s);
  return out;
}

export function robloxFallbackConfigured(): boolean {
  return !!((Deno.env.get("ROBLOX_CREATOR_COOKIE") || "").trim() || (Deno.env.get("ROBLOX_FALLBACK_COOKIE") || "").trim());
}

// GET with the first group session Roblox accepts. When every one is
// rejected the last 401/403 comes back, so callers can still tell that apart.
export async function groupGet(url: string): Promise<Response | null> {
  let last: Response | null = null;
  for (const s of await groupSessions()) {
    last = await robloxFetch(s, url);
    if (last.status !== 401 && last.status !== 403) return last;
    await last.body?.cancel();
  }
  return last;
}

/**
 * Pool-model verification: proves a purchase of THIS pass, at THIS price, AFTER
 * this lease began.
 *
 * Ownership is useless once passes are pooled and reused. A gamepass is owned
 * forever, so a buyer who legitimately paid for pool pass #3 last week still
 * "owns" it - and an ownership check would hand them every future order free the
 * next time that pass came round. Only a sale record carries the amount and the
 * timestamp that distinguish one purchase from another.
 *
 * All three conditions are required. Dropping any one of them reintroduces a way
 * to pay less than the order is worth, or to reuse an older purchase.
 */
export async function findPoolSale(
  gamePassId: string,
  buyerRobloxId: string,
  expectedRobux: number,
  leasedAtIso: string,
): Promise<{ found: boolean; reason?: string; nearMiss?: boolean }> {
  const groupId = Deno.env.get("ROBLOX_GROUP_ID");
  if (!robloxFallbackConfigured() || !groupId) return { found: false, reason: "NOT_CONFIGURED" };

  try {
    const url = `https://economy.roblox.com/v2/groups/${groupId}/transactions?transactionType=Sale&limit=100&sortOrder=Desc`;
    const res = await groupGet(url);
    if (!res) return { found: false, reason: "NOT_CONFIGURED" };
    if (res.status === 401 || res.status === 403) {
      console.error("[roblox] sale lookup: every group cookie rejected", res.status);
      await reportFallbackCookie(false, `Pool sale lookup got HTTP ${res.status} - Roblox rejected every group cookie (ROBLOX_CREATOR_COOKIE, then ROBLOX_FALLBACK_COOKIE).`);
      return { found: false, reason: "COOKIE_BROKEN" };
    }
    if (!res.ok) return { found: false, reason: "LOOKUP_FAILED" };

    const data = await res.json().catch(() => ({}));
    // deno-lint-ignore no-explicit-any
    const rows: any[] = data.data || [];
    const leasedAt = Date.parse(leasedAtIso);

    const match = rows.find((row) => {
      const details = row.details || {};
      const agent = row.agent || {};
      if (String(details.id) !== String(gamePassId)) return false;
      if (String(agent.id) !== String(buyerRobloxId)) return false;

      // Amount. Roblox reports the group's share, which for a group-owned pass
      // is ~70% of the price (their marketplace cut is ~30%), floored to a
      // whole Robux - confirmed against a real sale: a 5 Robux order reported
      // as exactly 3 Robux (floor(5*0.7)=3), not the >=3.25 the old 0.65
      // multiplier required. That flat percentage was never actually wrong at
      // realistic prices (thousands of Robux, where 1 Robux of rounding is
      // noise) - it silently failed every low-value order, which is
      // extremely convenient to trip during a merely 5-Robux test purchase,
      // and murder for anyone testing cheap items. -1 is slack for a second
      // rounding step Roblox may apply on their end that isn't visible here.
      const amount = Math.abs(Number(row.currency?.amount ?? NaN));
      if (!Number.isFinite(amount)) return false;
      if (amount < Math.floor(expectedRobux * 0.7) - 1) return false;

      // Time. Must postdate the lease, or an older purchase of this same pooled
      // pass would satisfy a brand-new order.
      const created = Date.parse(row.created ?? "");
      if (!Number.isFinite(created) || !Number.isFinite(leasedAt)) return false;
      // Small allowance for clock skew between Roblox and us.
      return created >= leasedAt - 120_000;
    });

    let nearMissFound = false;
    if (!match) {
      // No log access via CLI in this environment - this is the only trail
      // for diagnosing a "not found" that should have matched. Look for a
      // same-pass/same-buyer row that failed on amount or timing alone, so a
      // future read of these logs can tell "not posted yet" apart from "the
      // 0.65 tolerance or clock-skew allowance is wrong for this order."
      const nearMiss = rows.find((row) => {
        const details = row.details || {};
        const agent = row.agent || {};
        return String(details.id) === String(gamePassId) && String(agent.id) === String(buyerRobloxId);
      });
      if (nearMiss) {
        nearMissFound = true;
        console.error(
          "[roblox] findPoolSale: same pass+buyer row exists but was rejected -",
          "amount:", nearMiss.currency?.amount, "expected:", expectedRobux, "* 0.65 =", expectedRobux * 0.65,
          "created:", nearMiss.created, "leasedAt:", leasedAtIso,
        );
      } else {
        console.error("[roblox] findPoolSale: no row at all for pass", gamePassId, "buyer", buyerRobloxId, "in last", rows.length, "sales");
      }
    }

    return { found: !!match, nearMiss: nearMissFound };
  } catch (err) {
    console.error("[roblox] pool sale lookup error:", err);
    return { found: false, reason: "LOOKUP_FAILED" };
  }
}

// Checks the group's recent Sale transactions for a purchase of the given
// gamePassId by the given Roblox buyer. Returns true/false; never throws.
export async function checkGroupTransactionForSale(
  gamePassId: string,
  buyerRobloxId: string,
): Promise<boolean> {
  const groupId = Deno.env.get("ROBLOX_GROUP_ID");
  if (!robloxFallbackConfigured() || !groupId) return false;

  try {
    const url = `https://economy.roblox.com/v2/groups/${groupId}/transactions?transactionType=Sale&limit=100&sortOrder=Desc`;
    const res = await groupGet(url);
    if (!res) return false;
    if (res.status === 401 || res.status === 403) {
      console.error("[roblox] every group cookie rejected:", res.status);
      await reportFallbackCookie(false, `Group transaction check got HTTP ${res.status} - Roblox rejected every group cookie (ROBLOX_CREATOR_COOKIE, then ROBLOX_FALLBACK_COOKIE).`);
      return false;
    }
    if (!res.ok) {
      console.error("[roblox] group transactions fetch failed:", res.status);
      return false;
    }
    const data = await res.json().catch(() => ({}));
    // deno-lint-ignore no-explicit-any
    const rows: any[] = data.data || [];
    return rows.some((row) => {
      const details = row.details || {};
      const agent = row.agent || {};
      return String(details.id) === String(gamePassId) && String(agent.id) === String(buyerRobloxId);
    });
  } catch (err) {
    console.error("[roblox] group transaction check error:", err);
    return false;
  }
}

// Records whether any group cookie (groupSessions) works in roblox_cookie_health (the admin
// shows a warning from it) and sends the Discord alert only when the cookie goes
// from working to rejected. Every user of the fallback cookie reports here: the
// revenue sync runs every minute and used to alert on every run (2026-12-01, about
// 300 alerts in 5 hours for one expired cookie). Never throws.
export async function reportFallbackCookie(ok: boolean, detail = ""): Promise<void> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    if (!ok) await notifyRobloxCookieBroken(detail);
    return;
  }
  const now = new Date().toISOString();
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  try {
    if (ok) {
      await fetch(`${url}/rest/v1/roblox_cookie_health?id=eq.true`, {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({ ok: true, last_checked_at: now, last_error: null }),
      });
      return;
    }
    // Only the update that flips ok from true to false gets a row back, so two
    // runs failing at the same moment still send one alert.
    const res = await fetch(`${url}/rest/v1/roblox_cookie_health?id=eq.true&ok=eq.true`, {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify({ ok: false, last_checked_at: now, last_error: detail.slice(0, 300) }),
    });
    if (!res.ok) {
      // Health row unavailable: alerting every time beats never alerting.
      await notifyRobloxCookieBroken(detail);
      return;
    }
    const flipped = await res.json().catch(() => []);
    if (Array.isArray(flipped) && flipped.length) {
      await notifyRobloxCookieBroken(detail);
      return;
    }
    // Already marked broken: keep the latest error and time, no new alert.
    await fetch(`${url}/rest/v1/roblox_cookie_health?id=eq.true`, {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ last_checked_at: now, last_error: detail.slice(0, 300) }),
    });
  } catch (err) {
    console.error("[roblox] cookie health update failed:", err);
  }
}

// Posts a Discord webhook alert (if configured). Sends every time it is called:
// for the group cookies use reportFallbackCookie, which sends it only once
// per break. creator-store-sync calls this directly for ROBLOX_CREATOR_COOKIE
// and keeps its own once-per-break state.
export async function notifyRobloxCookieBroken(detail: string): Promise<void> {
  const webhook = Deno.env.get("ROBLOX_ALERT_WEBHOOK_URL");
  if (!webhook) return;
  try {
    await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: `:warning: Roblox fallback cookie problem: ${detail}` }),
    });
  } catch (err) {
    console.error("[roblox] failed to post cookie-broken alert:", err);
  }
}
