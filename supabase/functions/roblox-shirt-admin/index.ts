// The group shirt used for "pay with a shirt" (coldd development group).
// Called only with the cron secret (x-cron-secret, from pg_net), never from a browser.
// Actions:
//   info   - the shirt's current name, description, price and sale state (public data)
//   pass_off_sale - { universeId, gamePassId }: takes a pool pass off sale (never puts one on)
//   rename - { name, description }: sets them through develop.roblox.com, signed in as
//            ROBLOX_CREATOR_COOKIE (the account that owns the group)
//   shirt_price - { price }: sets the shirt's Robux price (the checkout's call), then waits
//            until the public catalog shows it
//   sweep  - (pg_cron, every 30 s while a hold runs or the price is off) ends holds that ran
//            out or whose order is no longer pending, and sets the price the shirt should have
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isCronCall } from "../_shared/cron.ts";
import { getGamepass, robloxFetch, robloxSession, updateGamepass } from "../_shared/roblox.ts";
import { SHIRT_ASSET_ID, setShirtPrice, syncShirtPrice, waitForShirtPrice } from "../_shared/roblox_shirt.ts";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function info() {
  const res = await fetch(`https://economy.roblox.com/v2/assets/${SHIRT_ASSET_ID}/details`);
  if (!res.ok) return { ok: false, status: res.status };
  const d = await res.json().catch(() => ({}));
  return {
    ok: true,
    name: d.Name ?? null,
    description: d.Description ?? null,
    priceRobux: d.PriceInRobux ?? null,
    isForSale: d.IsForSale ?? null,
    creator: d.Creator ? { type: d.Creator.CreatorType, id: d.Creator.CreatorTargetId, name: d.Creator.Name } : null,
    updated: d.Updated ?? null,
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!(await isCronCall(req))) return json({ error: "unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "info");

  if (action === "info") return json(await info());

  if (action === "api_key") {
    const raw = Deno.env.get("ROBLOX_API_KEY") || "";
    const key = raw.trim();
    const shape = { set: !!raw, length: raw.length, trimmedLength: key.length, hasWhitespace: /\s/.test(raw) };
    if (!key) return json({ ok: false, shape });
    const res = await fetch("https://apis.roblox.com/api-keys/v1/introspect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: key }),
    });
    const text = await res.text();
    let report: unknown = text.slice(0, 600);
    try {
      const d = JSON.parse(text);
      report = {
        name: d.name ?? null,
        enabled: d.enabled ?? null,
        expired: d.expired ?? null,
        expirationTimeUtc: d.expirationTimeUtc ?? null,
        authorizedUserId: d.authorizedUserId ?? null,
        scopes: d.scopes ?? null,
        errors: d.errors ?? d.message ?? null,
      };
    } catch { /* keep the text */ }
    const universe = String(body.universeId || "");
    let probe: unknown = null;
    if (/^\d+$/.test(universe)) {
      const p = await fetch(`https://apis.roblox.com/game-passes/v1/universes/${universe}/game-passes/creator?pageSize=1`, { headers: { "x-api-key": key } });
      probe = { status: p.status, body: (await p.text()).slice(0, 300) };
    }
    return json({ ok: res.ok, status: res.status, shape, report, probe });
  }

  if (action === "pass_check") {
    const universeId = String(body.universeId || ""), gamePassId = String(body.gamePassId || "");
    if (!/^\d+$/.test(universeId) || !/^\d+$/.test(gamePassId)) return json({ error: "bad ids" }, 400);
    const before = await getGamepass(universeId, gamePassId);
    let touched: unknown = null;
    const livePrice = before?.priceInformation?.defaultPriceInRobux;
    if (body.touchSame && before && typeof livePrice === "number") {
      try { await updateGamepass(universeId, gamePassId, { isForSale: before.isForSale, price: livePrice }); touched = "ok"; }
      catch (e) { touched = e instanceof Error ? e.message : String(e); }
    }
    const after = touched ? await getGamepass(universeId, gamePassId) : null;
    return json({ ok: !!before, before, touched, after });
  }

  if (action === "pass_off_sale") {
    const universeId = String(body.universeId || ""), gamePassId = String(body.gamePassId || "");
    if (!/^\d+$/.test(universeId) || !/^\d+$/.test(gamePassId)) return json({ error: "bad ids" }, 400);
    const before = await getGamepass(universeId, gamePassId);
    if (!before) return json({ ok: false, error: "pass not readable" }, 502);
    let result: unknown = "already off sale";
    if (before.isForSale) {
      try { await updateGamepass(universeId, gamePassId, { isForSale: false }); result = "ok"; }
      catch (e) { result = e instanceof Error ? e.message : String(e); }
    }
    const after = await getGamepass(universeId, gamePassId);
    return json({ ok: after ? !after.isForSale : false, before: { isForSale: before.isForSale, price: before.priceInformation?.defaultPriceInRobux ?? null }, result, after: after ? { isForSale: after.isForSale } : null });
  }

  if (action === "sweep") {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const r = await syncShirtPrice(admin);
    return json(r, r.ok ? 200 : 502);
  }

  if (action === "shirt_price") {
    const price = Math.round(Number(body.price));
    if (!(price >= 5 && price <= 100000)) return json({ error: "bad price" }, 400);
    const before = await info();
    const t0 = Date.now();
    const set = await setShirtPrice(price);
    const ms = Date.now() - t0;
    const seen = set.ok ? await waitForShirtPrice(price, 30000) : null;
    return json({ ok: set.ok, status: set.status, roblox: set.body, ms, before, seen }, set.ok ? 200 : 502);
  }

  if (action === "rename") {
    const name = String(body.name || "").trim();
    const description = String(body.description ?? "").trim();
    if (!name || name.length > 50 || description.length > 1000) return json({ error: "bad name or description" }, 400);
    const s = await robloxSession("ROBLOX_CREATOR_COOKIE");
    if (!s) return json({ error: "ROBLOX_CREATOR_COOKIE not set" }, 500);
    const url = `https://develop.roblox.com/v1/assets/${SHIRT_ASSET_ID}`;
    const send = (csrf: string) => robloxFetch(s, url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify({ name, description }),
    });
    let res = await send("");
    const token = res.headers.get("x-csrf-token");
    if (res.status === 403 && token) {
      await res.body?.cancel();
      res = await send(token);
    }
    const text = (await res.text()).slice(0, 500);
    return json({ ok: res.ok, status: res.status, roblox: text, after: res.ok ? await info() : null }, res.ok ? 200 : 502);
  }

  return json({ error: "unknown action" }, 400);
});
