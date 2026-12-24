// supabase/functions/admin-weekly-deals/index.ts
//
// Deploy with:
//   supabase functions deploy admin-weekly-deals --no-verify-jwt
//
// Required secret (set once):
//   supabase secrets set CRON_SECRET=<random-value>
//
// --no-verify-jwt is intentional, same reason as lock-check: the weekly
// cron job (pg_cron + pg_net, see the matching migration) calls this with
// no user session at all, just the CRON_SECRET header. Every other action
// (revert/exclude/include, and a manual "Run now" from the admin panel)
// carries a real admin JWT instead and is checked the normal way.
//
// Powers the homepage "This week's deals" grid: picks which products get
// discounted and by how much, writing straight to products.price_usd /
// was_price - the exact same fields the admin product editor's own "Was
// price" field already writes for a manual sale, so nothing downstream
// (catalog cards, checkout, cart) needs to know this ran at all.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isCronCall } from "../_shared/cron.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), "Content-Type": "application/json" },
  });
}

const DEFAULT_MAX_DISCOUNT_PCT = 40;
const DEFAULT_DISCOUNT_STEP_PCT = 5;
const PICK_COUNT = 4;

async function loadSettings(admin: ReturnType<typeof createClient>) {
  const { data } = await admin.from("weekly_deal_settings").select("max_discount_pct, discount_step_pct").eq("id", true).maybeSingle();
  return {
    maxDiscountPct: data?.max_discount_pct ?? DEFAULT_MAX_DISCOUNT_PCT,
    discountStepPct: data?.discount_step_pct ?? DEFAULT_DISCOUNT_STEP_PCT,
  };
}

type ProductRow = {
  id: string;
  slug: string;
  title: string;
  price_usd: number;
  was_price: number | null;
  weekly_deal_auto: boolean;
  weekly_deal_excluded: boolean;
  is_active: boolean;
};

async function revertAuto(admin: ReturnType<typeof createClient>, ids?: string[]) {
  let q = admin
    .from("products")
    .update({ weekly_deal: false, weekly_deal_auto: false, weekly_deal_pct: null })
    .eq("weekly_deal_auto", true);
  if (ids && ids.length) q = q.in("id", ids);
  const { data: toRevert } = await q.select("id, was_price");
  // price_usd/was_price need each row's own was_price, which .update()
  // can't reference per-row - a second pass per row is unavoidable here,
  // but this only ever runs over a handful of currently-discounted
  // products (PICK_COUNT is 4), never the whole catalog.
  for (const row of toRevert ?? []) {
    if (row.was_price != null) {
      await admin.from("products").update({ price_usd: row.was_price, was_price: null }).eq("id", row.id);
    }
  }
  return toRevert ?? [];
}

// ---------------------------------------------------------------------------
// Which products, and how deep (rebuilt 2026-12-01 on the shared store score)
//
// WHICH products: the shared product score from refresh_catalog_demand_cache (every 10
// minutes): sales on every channel counted by money, conversion from BuiltByBit's funnel and
// coldd.dev, reviews, trend, season (Christmas products in December...), refunds. The same
// number the shop, cross-sell, dashboard and emails rank by, so the deals follow what sells
// across all channels rather than coldd.dev's own small numbers. Anything discounted in the
// last two weeks counts 40% less (rotation), products already on a manual sale are skipped
// (no discount on a discount), and each extra pick from the same category counts 15% less
// (variety without a hard cap).
//
// HOW DEEP: learned from every past BuiltByBit sale event (catalog_discount_response): how
// many times its normal sales a listing sold at 25 / 40 / 50 / 70% off. Each product's own
// history is shrunk toward the pooled curve (20 expected sales of weight), a Thompson draw is
// taken per depth, and the depth that brings in the most money wins: (1 - discount) x lift.
// 2026-12-01 pooled: 25% off 1.57x sales (+18% money), 40% off 2.17x (+30%), 50% off
// 2.18x (+9%), so ~40% is the usual answer, less for products whose own data says so.
// Settings (max discount, step) and each product's legal floor / max discount still apply.
// Every deal is still logged in weekly_deal_history with the views / units it earned.
// ---------------------------------------------------------------------------
const ROTATE_OUT_DAYS = 14;
const MAX_ARMS = 8;
const LIFT_PRIOR_WEIGHT = 20; // expected sales' worth of the pooled curve behind each product's own data

// Standard normal + gamma samplers (Marsaglia-Tsang) for Thompson sampling.
function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function gammaSample(k: number): number {
  if (k < 1) return gammaSample(k + 1) * Math.pow(Math.random(), 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0, v = 0;
    do { x = randn(); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function pickArms(step: number, max: number): number[] {
  const all: number[] = [];
  for (let p = step; p <= max; p += step) all.push(p);
  if (all.length <= MAX_ARMS) return all;
  const out: number[] = [];
  for (let i = 0; i < MAX_ARMS; i++) out.push(all[Math.round((i * (all.length - 1)) / (MAX_ARMS - 1))]);
  return Array.from(new Set(out));
}

// Close any open history rows: how many views / units / revenue each deal earned.
async function finalizeHistory(admin: ReturnType<typeof createClient>) {
  const { data: open } = await admin.from("weekly_deal_history").select("id, product_id, started_at").is("ended_at", null);
  if (!open?.length) return;
  const nowIso = new Date().toISOString();
  const ids = Array.from(new Set(open.map((r: { product_id: string }) => r.product_id)));
  const { data: prods } = await admin.from("products").select("id, slug").in("id", ids);
  const slugById = new Map((prods ?? []).map((p: { id: string; slug: string }) => [p.id, p.slug]));
  for (const row of open as Array<{ id: number; product_id: string; started_at: string }>) {
    const slug = slugById.get(row.product_id);
    let views = 0, units = 0, revenue = 0;
    if (slug) {
      const { count } = await admin.from("page_views").select("id", { count: "exact", head: true })
        .in("path", [`/product/${slug}`, `/product/${slug}/`]).gte("created_at", row.started_at).lte("created_at", nowIso);
      views = count || 0;
      const { data: items } = await admin.from("order_items").select("qty, unit_price_usd, licence, orders!inner(status, created_at)")
        .eq("product_id", row.product_id).eq("orders.status", "paid").is("orders.imported_from", null).gte("orders.created_at", row.started_at).lte("orders.created_at", nowIso);
      for (const it of items ?? []) {
        // deno-lint-ignore no-explicit-any
        const r = it as any;
        if (r.licence === "resell") continue;
        const q = Number(r.qty) || 0;
        units += q;
        revenue += q * (Number(r.unit_price_usd) || 0);
      }
    }
    await admin.from("weekly_deal_history").update({ ended_at: nowIso, views, units, revenue }).eq("id", row.id);
  }
}

type Resp = Map<number, { d: number; e: number }>;
// One Thompson draw of a product's lift curve, then the depth that brings in the most money.
function chooseDepth(allowed: number[], pooled: Resp, own: Resp | undefined) {
  const pts: Array<[number, number]> = [[0, 1]];
  for (const [b, pr] of [...pooled.entries()].sort((x, y) => x[0] - y[0])) {
    if (pr.e <= 0) continue;
    const pooledLift = (pr.d + 1) / (pr.e + 1);
    const mine = own?.get(b) || { d: 0, e: 0 };
    const shape = mine.d + LIFT_PRIOR_WEIGHT * pooledLift;
    const rate = mine.e + LIFT_PRIOR_WEIGHT;
    pts.push([b, gammaSample(shape) / rate]);
  }
  const liftAt = (x: number) => {
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        return y0 + (y1 - y0) * ((x - x0) / Math.max(1, x1 - x0));
      }
    }
    return pts[pts.length - 1][1];
  };
  let best = allowed[0], bestVal = -1;
  for (const a of allowed) {
    const val = (1 - a / 100) * liftAt(a);
    if (val > bestVal) { bestVal = val; best = a; }
  }
  return { pct: best, value: bestVal };
}

async function runAlgorithm(admin: ReturnType<typeof createClient>, actorName: string, dryRun = false) {
  // Close last week's rows with their results, then restore real prices so we
  // always score from true baseline prices (re-running can never compound).
  if (!dryRun) {
    await finalizeHistory(admin);
    await revertAuto(admin);
  }

  const { maxDiscountPct: MAX_DISCOUNT_PCT, discountStepPct: DISCOUNT_STEP_PCT } = await loadSettings(admin);
  const arms = pickArms(DISCOUNT_STEP_PCT, MAX_DISCOUNT_PCT);

  const { data: products, error: prodErr } = await admin
    .from("products")
    .select("id, slug, title, cat, price_usd, was_price, weekly_deal_auto, weekly_deal_excluded, product_legal(min_sale_usd, disallow_sales, max_discount_pct)")
    .eq("is_active", true);
  if (prodErr) throw new Error(prodErr.message);
  const now = Date.now();

  // The shared store score and its season (see the note above).
  const { data: cache, error: cacheErr } = await admin.from("catalog_demand_cache").select("product_slug, score, season_name");
  if (cacheErr) throw new Error(cacheErr.message);
  const shared = new Map<string, { score: number; season: string | null }>();
  for (const r of (cache ?? []) as Array<{ product_slug: string; score: number | null; season_name: string | null }>) {
    shared.set(r.product_slug, { score: Number(r.score) || 0, season: r.season_name });
  }

  // How sales responded to each discount size on BuiltByBit, pooled and per product.
  const { data: resp, error: respErr } = await admin.rpc("catalog_discount_response");
  if (respErr) throw new Error(respErr.message);
  const pooled: Resp = new Map();
  const perProduct = new Map<string, Resp>();
  for (const r of (resp ?? []) as Array<{ product_slug: string; bucket: number; during: number; expected: number }>) {
    const row = { d: Number(r.during) || 0, e: Number(r.expected) || 0 };
    if (r.product_slug === "*") pooled.set(Number(r.bucket), row);
    else {
      if (!perProduct.has(r.product_slug)) perProduct.set(r.product_slug, new Map());
      perProduct.get(r.product_slug)!.set(Number(r.bucket), row);
    }
  }

  // Rotation: anything discounted in the last two weeks.
  const { data: hist } = await admin.from("weekly_deal_history").select("product_id, started_at");
  const recentlyDealt = new Set<string>();
  for (const h of (hist ?? []) as Array<{ product_id: string; started_at: string }>) {
    if (now - new Date(h.started_at).getTime() < ROTATE_OUT_DAYS * 86400000) recentlyDealt.add(h.product_id);
  }

  type Legal = { min_sale_usd: number; disallow_sales: boolean; max_discount_pct: number };
  type Row = ProductRow & { cat: string; product_legal: Legal | Legal[] | null };
  type Cand = { id: string; slug: string; title: string; cat: string; price: number; pct: number; value: number; score: number; season: string | null; opp: number };
  const cands: Cand[] = [];
  for (const p of (products ?? []) as unknown as Row[]) {
    if (p.weekly_deal_excluded) continue;
    const legal = Array.isArray(p.product_legal) ? p.product_legal[0] : p.product_legal;
    if (legal?.disallow_sales) continue;
    // Already on a manual sale (a was-price the admin set): no discount on a discount.
    if (!p.weekly_deal_auto && p.was_price != null && Number(p.was_price) > Number(p.price_usd)) continue;
    // A dry run sees live discounted prices; score from the real (pre-deal) price.
    const price = (p.weekly_deal_auto && p.was_price != null ? Number(p.was_price) : Number(p.price_usd)) || 0;
    if (price <= 0) continue;
    let maxPct = MAX_DISCOUNT_PCT;
    const minSaleUsd = Number(legal?.min_sale_usd) || 0;
    if (minSaleUsd > 0 && minSaleUsd < price) maxPct = Math.min(maxPct, Math.floor(100 * (1 - minSaleUsd / price)));
    else if (minSaleUsd >= price) continue;
    const legalMax = Number(legal?.max_discount_pct) || 0;
    if (legalMax > 0) maxPct = Math.min(maxPct, Math.floor(legalMax));
    const allowed = arms.filter((a) => a <= maxPct);
    if (!allowed.length) continue;

    const s = shared.get(p.slug) || { score: 0, season: null };
    const depth = chooseDepth(allowed, pooled, perProduct.get(p.slug));
    // Opportunity: the shared score, a little more where the discount adds more money,
    // less if it was a deal in the last two weeks, small jitter so near-ties rotate.
    // A product whose best depth still brings in less than full price is a poor deal pick.
    let opp = Math.max(0, s.score) * (0.9 + 0.2 * Math.min(1, Math.max(0, depth.value - 1) / 0.4)) * Math.min(1, depth.value);
    if (recentlyDealt.has(p.id)) opp *= 0.6;
    opp *= 0.95 + Math.random() * 0.1;
    cands.push({ id: p.id, slug: p.slug, title: p.title, cat: p.cat, price, pct: depth.pct, value: depth.value, score: s.score, season: s.season, opp });
  }

  // Greedy picks; each extra pick from a category counts 15% less (variety, not a hard cap).
  const picks: Array<{ c: Cand; pct: number }> = [];
  const perCat = new Map<string, number>();
  const pool = cands.slice();
  while (picks.length < PICK_COUNT && pool.length) {
    let bi = -1, bv = -1;
    pool.forEach((c, i) => {
      const v = c.opp * Math.pow(0.85, perCat.get(c.cat) || 0);
      if (v > bv) { bv = v; bi = i; }
    });
    if (bi < 0) break;
    const c = pool.splice(bi, 1)[0];
    perCat.set(c.cat, (perCat.get(c.cat) || 0) + 1);
    picks.push({ c, pct: c.pct });
  }

  if (dryRun) {
    return picks.map((p) => ({ slug: p.c.slug, title: p.c.title, pct: p.pct, score: Math.round(p.c.score * 10) / 10, moneyVsFullPrice: Math.round(p.c.value * 100) / 100, season: p.c.season }));
  }

  for (const { c, pct } of picks) {
    const discPrice = Math.round(c.price * (1 - pct / 100) * 100) / 100;
    await admin.from("products").update({
      price_usd: discPrice, was_price: c.price, weekly_deal: true, weekly_deal_auto: true, weekly_deal_pct: pct,
    }).eq("id", c.id);
    await admin.from("weekly_deal_history").insert({
      product_id: c.id, pct, price_before: c.price, price_after: discPrice, demand_score: Math.round(c.score * 1000) / 1000,
    });
  }

  await admin.from("admin_audit_log").insert({
    actor_id: null,
    actor_name: actorName,
    action: picks.length
      ? `Weekly deals: ${picks.map((p) => `${p.c.title} (-${p.pct}%)`).join(", ")}`
      : "Weekly deals: no eligible products found",
  });

  return picks.map((p) => ({ slug: p.c.slug, title: p.c.title, pct: p.pct }));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    const isCron = await isCronCall(req);
    if (isCron && action !== "run") return json({ ok: false, error: "Not permitted." }, 403);

    let actorName = "system (weekly deals cron)";
    if (!isCron) {
      // Every non-cron action needs a real signed-in admin - the cron
      // secret only ever authorizes 'run', never exclude/include/revert.
      const authHeader = req.headers.get("Authorization") ?? "";
      const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData, error: userErr } = await userClient.auth.getUser();
      if (userErr || !userData?.user) return json({ ok: false, error: "Please sign in." }, 401);
      const { data: profile, error: profileErr } = await admin
        .from("profiles")
        .select("is_admin, role, username")
        .eq("id", userData.user.id)
        .single();
      if (profileErr || !profile?.is_admin || profile.role === "support") return json({ ok: false, error: "Admin access required." }, 403);
      actorName = profile.username || "admin";
    }

    if (action === "run") {
      const picks = await runAlgorithm(admin, isCron ? actorName : `${actorName} (manual run)`, body.dryRun === true);
      return json({ ok: true, picks });
    }

    if (action === "getSettings") {
      const settings = await loadSettings(admin);
      return json({ ok: true, ...settings });
    }

    if (action === "updateSettings") {
      if (isCron) return json({ ok: false, error: "Not permitted." }, 403);
      const maxDiscountPct = Math.round(Number(body.maxDiscountPct));
      const discountStepPct = Math.round(Number(body.discountStepPct));
      if (!Number.isFinite(maxDiscountPct) || maxDiscountPct <= 0 || maxDiscountPct > 90) {
        return json({ ok: false, error: "Max discount must be between 1 and 90." }, 400);
      }
      if (!Number.isFinite(discountStepPct) || discountStepPct <= 0 || discountStepPct > maxDiscountPct) {
        return json({ ok: false, error: "Discount step must be between 1 and the max discount." }, 400);
      }
      const { error: settingsErr } = await admin.from("weekly_deal_settings").upsert({
        id: true,
        max_discount_pct: maxDiscountPct,
        discount_step_pct: discountStepPct,
        updated_at: new Date().toISOString(),
      });
      if (settingsErr) throw new Error(settingsErr.message);
      await admin.from("admin_audit_log").insert({
        actor_id: null,
        actor_name: actorName,
        action: `Weekly deals settings: max ${maxDiscountPct}%, step ${discountStepPct}%`,
      });
      return json({ ok: true });
    }

    if (action === "revertAll") {
      if (isCron) return json({ ok: false, error: "Not permitted." }, 403);
      const reverted = await revertAuto(admin);
      await admin.from("admin_audit_log").insert({ actor_id: null, actor_name: actorName, action: `Reverted all ${reverted.length} weekly deal(s)` });
      return json({ ok: true, reverted: reverted.length });
    }

    if (action === "revert" || action === "exclude" || action === "include") {
      if (isCron) return json({ ok: false, error: "Not permitted." }, 403);
      const productId = String(body.productId || "");
      if (!productId) return json({ ok: false, error: "productId is required." }, 400);

      if (action === "revert") {
        await revertAuto(admin, [productId]);
        await admin.from("admin_audit_log").insert({ actor_id: null, actor_name: actorName, action: `Reverted weekly deal on product ${productId}` });
      } else if (action === "exclude") {
        await admin.from("products").update({ weekly_deal_excluded: true }).eq("id", productId);
        await revertAuto(admin, [productId]);
        await admin.from("admin_audit_log").insert({ actor_id: null, actor_name: actorName, action: `Excluded product ${productId} from weekly deals` });
      } else {
        await admin.from("products").update({ weekly_deal_excluded: false }).eq("id", productId);
        await admin.from("admin_audit_log").insert({ actor_id: null, actor_name: actorName, action: `Re-included product ${productId} in weekly deals` });
      }
      return json({ ok: true });
    }

    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (err) {
    console.error("[admin-weekly-deals] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
