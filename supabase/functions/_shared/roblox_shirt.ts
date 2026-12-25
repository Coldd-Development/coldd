// "Pay with a shirt": the coldd group's classic shirt "coldd payments" is
// repriced to one order's Robux total while that order holds it, so a buyer
// whose account can't buy gamepasses can pay by buying the shirt.
//
// Classic clothing is a Collectible Item now; its price is set through
// itemconfiguration.roblox.com/v1/collectibles/{collectibleItemId} (the call
// Creator Hub makes) with ROBLOX_API_KEY (permission marketplace.item:write),
// or signed in as ROBLOX_CREATOR_COOKIE, the account that owns the group, when
// the key does not work. Regional pricing stays off or buyers in some countries
// would pay less than the order total.
import { groupGet, robloxFallbackConfigured, robloxFetch, robloxKeyFetch, robloxSession } from "./roblox.ts";

export const SHIRT_ASSET_ID = "139180297115581";
export const SHIRT_COLLECTIBLE_ID = "9aa052f2-b0d9-4b9c-aa2a-7623b7c2871b";
export const SHIRT_URL = `https://www.roblox.com/catalog/${SHIRT_ASSET_ID}`;
export const SHIRT_HOLD_SECONDS = 300;

export type ShirtState = { ok: boolean; price: number | null; forSale: boolean | null; updated: string | null };

// The shirt as Roblox's public catalog shows it (no sign-in).
export async function shirtPublicState(): Promise<ShirtState> {
  try {
    const res = await fetch(`https://economy.roblox.com/v2/assets/${SHIRT_ASSET_ID}/details?ts=${Date.now()}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) { await res.body?.cancel(); return { ok: false, price: null, forSale: null, updated: null }; }
    const d = await res.json().catch(() => ({}));
    return {
      ok: true,
      price: typeof d.PriceInRobux === "number" ? d.PriceInRobux : null,
      forSale: typeof d.IsForSale === "boolean" ? d.IsForSale : null,
      updated: d.Updated ?? null,
    };
  } catch {
    return { ok: false, price: null, forSale: null, updated: null };
  }
}

// Sets the shirt's price (whole Robux) with regional pricing off.
export async function setShirtPrice(priceRobux: number): Promise<{ ok: boolean; status: number; body: string; via?: "key" | "cookie" }> {
  const price = Math.round(priceRobux);
  if (!(price >= 5 && price <= 1_000_000)) return { ok: false, status: 0, body: "price out of range" };
  const url = `https://itemconfiguration.roblox.com/v1/collectibles/${SHIRT_COLLECTIBLE_ID}`;
  // Creator Hub's configure page always sends the whole sale setup with a price. These are the
  // shirt's own settings: on sale (saleStatus 0), sold in the shop and all experiences
  // (saleLocationType 1), no per-user limit, not resellable (2), no regional pricing.
  const payload = JSON.stringify({
    saleLocationConfiguration: { saleLocationType: 1, places: [] },
    saleStatus: 0,
    quantityLimitPerUser: 0,
    resaleRestriction: 2,
    priceInRobux: price,
    priceOffset: 0,
    isFree: false,
    optOutFromRegionalPricing: true,
  });
  const keyed = await robloxKeyFetch("shirt-price", url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: payload,
    signal: AbortSignal.timeout(8000),
  });
  if (keyed) return { ok: true, status: keyed.status, body: (await keyed.text().catch(() => "")).slice(0, 500), via: "key" };

  const s = await robloxSession("ROBLOX_CREATOR_COOKIE");
  if (!s) return { ok: false, status: 0, body: "The API key did not work and ROBLOX_CREATOR_COOKIE is not set" };
  const send = (csrf: string) => robloxFetch(s, url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
    body: payload,
    signal: AbortSignal.timeout(15000),
  });
  let res = await send("");
  const token = res.headers.get("x-csrf-token");
  if (res.status === 403 && token) {
    await res.body?.cancel();
    res = await send(token);
  }
  const body = (await res.text()).slice(0, 500);
  return { ok: res.ok, status: res.status, body, via: "cookie" };
}

// Waits until the public catalog shows the price (item details are cached
// briefly on Roblox's side).
export async function waitForShirtPrice(priceRobux: number, maxMs = 20_000): Promise<{ seen: boolean; ms: number; state: ShirtState }> {
  const want = Math.round(priceRobux);
  const start = Date.now();
  let state = await shirtPublicState();
  while (!(state.price === want && state.forSale) && Date.now() - start < maxMs) {
    await new Promise((r) => setTimeout(r, 1500));
    state = await shirtPublicState();
  }
  return { seen: state.price === want && state.forSale === true, ms: Date.now() - start, state };
}

// Brings the shirt to the live hold's price. With no live hold the shirt keeps
// whatever price it has (owner, 2026-12-21: it only changes when another order
// takes it). Two calls can overlap (two holds back to back, or the sweep
// repairing one), so after each write it reads the wanted price again and
// writes once more if it moved: the last write is always the current one.
// deno-lint-ignore no-explicit-any
export async function syncShirtPrice(admin: any): Promise<{ ok: boolean; price: number | null; error?: string }> {
  let wrote: number | null = null;
  for (let i = 0; i < 3; i++) {
    const { data, error } = await admin.rpc("shirt_desired_price");
    if (error || !data) return { ok: false, price: wrote, error: error?.message || "no state" };
    const want = Number(data.price);
    if (wrote === want || (wrote === null && Number(data.live) === want)) return { ok: true, price: want };
    const set = await setShirtPrice(want);
    if (!set.ok) {
      console.error("[roblox_shirt] price write failed", set.status, set.body);
      return { ok: false, price: wrote, error: `Roblox ${set.status}` };
    }
    wrote = want;
    await admin.rpc("shirt_set_live", { p_price: want });
  }
  return { ok: true, price: wrote };
}

// The buyer's own inventory (their OAuth token): Roblox won't sell a shirt to
// an account that already owns it. null when it can't be read.
export async function ownsShirt(accessToken: string, robloxUserId: string): Promise<boolean | null> {
  try {
    const params = new URLSearchParams({ filter: `assetIds=${SHIRT_ASSET_ID}`, maxPageSize: "10" });
    const res = await fetch(`https://apis.roblox.com/cloud/v2/users/${robloxUserId}/inventory-items?${params}`, {
      headers: { Authorization: "Bearer " + accessToken },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) { await res.body?.cancel(); return null; }
    const d = await res.json().catch(() => ({}));
    // deno-lint-ignore no-explicit-any
    return (d.inventoryItems || []).some((it: any) => String(it?.assetDetails?.assetId) === SHIRT_ASSET_ID);
  } catch {
    return null;
  }
}

export type ShirtSale = { ref: string; buyerId: string; buyerName: string | null; amount: number; at: string };
export type ShirtSaleLookup =
  | { ok: true; mine: ShirtSale | null; other: ShirtSale | null; short: ShirtSale | null }
  | { ok: false; reason: "NOT_CONFIGURED" | "COOKIE_BROKEN" | "LOOKUP_FAILED" };

// The group's sale ledger: a sale of the shirt by buyerId, after since, that
// paid at least the order total (the group gets 70% of the price, floored), and
// whose ledger key no other order has taken. "other" is a matching sale by a
// DIFFERENT account inside the hold window (the "bought on the wrong account"
// case), never counted as payment. "short" is the buyer's own purchase that paid
// less than the order (bought at another order's price): a buyer mistake, which
// the page sends to Discord. Paying more than the order counts as payment.
export async function findShirtSale(
  // deno-lint-ignore no-explicit-any
  admin: any,
  buyerId: string,
  priceRobux: number,
  sinceIso: string,
  windowEndIso: string,
  orderId: string,
): Promise<ShirtSaleLookup> {
  const groupId = Deno.env.get("ROBLOX_GROUP_ID");
  if (!robloxFallbackConfigured() || !groupId) return { ok: false, reason: "NOT_CONFIGURED" };
  const res = await groupGet(`https://economy.roblox.com/v2/groups/${groupId}/transactions?transactionType=Sale&limit=100&sortOrder=Desc`);
  if (!res) return { ok: false, reason: "NOT_CONFIGURED" };
  if (res.status === 401 || res.status === 403) { await res.body?.cancel(); return { ok: false, reason: "COOKIE_BROKEN" }; }
  if (!res.ok) { await res.body?.cancel(); return { ok: false, reason: "LOOKUP_FAILED" }; }
  const data = await res.json().catch(() => ({}));
  const since = Date.parse(sinceIso) - 120_000;
  const windowEnd = Date.parse(windowEndIso) + 120_000;
  const minAmount = Math.floor(priceRobux * 0.7) - 1;
  // deno-lint-ignore no-explicit-any
  const rows: ShirtSale[] = ((data.data || []) as any[])
    .filter((r) => String(r?.details?.id) === SHIRT_ASSET_ID && r?.idHash)
    .map((r) => ({
      ref: String(r.idHash),
      buyerId: String(r?.agent?.id ?? ""),
      buyerName: r?.agent?.name ? String(r.agent.name) : null,
      amount: Math.abs(Number(r?.currency?.amount ?? 0)),
      at: String(r.created ?? ""),
    }))
    .filter((r) => Number.isFinite(Date.parse(r.at)) && Date.parse(r.at) >= since);
  const picked = await pickShirtSale(admin, rows.filter((r) => r.amount >= minAmount), buyerId, windowEnd, orderId);
  let short = picked.mine ? null : rows.find((r) => r.buyerId === String(buyerId) && r.amount < minAmount) ?? null;
  if (short) {
    const { data: usedBy } = await admin.from("orders").select("id").eq("roblox_sale_ref", short.ref).neq("id", orderId).limit(1);
    if (usedBy && usedBy.length) short = null;
  }
  return { ok: true, ...picked, short };
}

// The same rules over the stored copy of the ledger (robux_sales, synced every
// minute), for when Roblox's ledger can't be read.
export async function findStoredShirtSale(
  // deno-lint-ignore no-explicit-any
  admin: any,
  buyerId: string,
  priceRobux: number,
  sinceIso: string,
  orderId: string,
): Promise<ShirtSale | null> {
  const { data } = await admin.from("robux_sales").select("id_hash, buyer_id, amount, created_at")
    .eq("item_id", Number(SHIRT_ASSET_ID)).eq("buyer_id", Number(buyerId))
    .gte("created_at", new Date(Date.parse(sinceIso) - 120_000).toISOString())
    .gte("amount", Math.floor(priceRobux * 0.7) - 1)
    .order("created_at").limit(10);
  // deno-lint-ignore no-explicit-any
  const rows: ShirtSale[] = ((data ?? []) as any[]).map((r) => ({ ref: String(r.id_hash), buyerId: String(r.buyer_id), buyerName: null, amount: Number(r.amount), at: String(r.created_at) }));
  return (await pickShirtSale(admin, rows, buyerId, Infinity, orderId)).mine;
}

// deno-lint-ignore no-explicit-any
async function pickShirtSale(admin: any, rows: ShirtSale[], buyerId: string, windowEnd: number, orderId: string) {
  if (!rows.length) return { mine: null, other: null };
  const { data: taken } = await admin.from("orders").select("id, roblox_sale_ref").in("roblox_sale_ref", rows.map((r) => r.ref));
  // deno-lint-ignore no-explicit-any
  const takenBy = new Map(((taken ?? []) as any[]).map((t) => [String(t.roblox_sale_ref), String(t.id)]));
  const free = rows.filter((r) => !takenBy.has(r.ref) || takenBy.get(r.ref) === orderId)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const mine = free.find((r) => r.buyerId === String(buyerId)) ?? null;
  const other = mine ? null : free.find((r) => r.buyerId !== String(buyerId) && Date.parse(r.at) <= windowEnd) ?? null;
  return { mine, other };
}
