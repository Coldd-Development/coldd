// The group shirt used for "pay with a shirt" (coldd development group).
// Called only with the cron secret (x-cron-secret, from pg_net), never from a browser.
// Actions:
//   info   - the shirt's current name, description, price and sale state (public data)
//   rename - { name, description }: sets them through develop.roblox.com, signed in as
//            ROBLOX_CREATOR_COOKIE (the account that owns the group)
import { isCronCall } from "../_shared/cron.ts";
import { robloxFetch, robloxSession } from "../_shared/roblox.ts";

const SHIRT_ASSET_ID = "139180297115581";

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
