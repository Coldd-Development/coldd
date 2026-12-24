// supabase/functions/_shared/coupon.ts
//
// The single place every discount in the system is computed and every
// product_legal limit is enforced. Shared by validate-coupon and all four
// checkout functions (Stripe / PayPal / crypto / Robux) so the amount
// shown to the shopper before payment always matches what's charged.
//
// product_legal limits, enforced by every path here:
//   min_sale_usd / min_sale_robux  - absolute price floor
//   max_discount_pct               - cap on the discount PERCENTAGE
//   disallow_sales                 - no discount at all, ever
//   can_be_free                    - if false, the price may not reach $0
// They collapse into one number per line - floorUsd / floorRobux - that
// every discount path clamps against, so no caller has to know the rules.

import { type RobuxPricedLine, resellUsdOf } from "./roblox.ts";

// If can_be_free is false and nothing else sets a floor, the price may
// still be discounted but never all the way to zero.
const NONFREE_MIN_USD = 0.01;
const NONFREE_MIN_ROBUX = 1;

export const RESELL_MULT = 3; // must match app.js's RESELL_MULT and create-checkout-session's

const CROSS_SELL_POOL = 16;
const CROSS_SELL_MAX = 4;
export const CROSS_SELL_PCT = 10; // must match get_checkout_offers' 0.90 deal price
export const CROSS_SELL_ANCHOR_PCT = 30; // must match get_checkout_offers' 0.70 anchor price

export type CartItem = { slug: string; qty: number; licence?: string; crossSell?: boolean; addonOnly?: boolean };

export type PricedLine = {
  slug: string;
  title: string;
  unitPrice: number;
  qty: number;
  licence: string;
  platform: string;
  cat: string | null;
  productId: string;
  // Legal limits for this product, from product_legal (all default open for
  // a product with no row - same as every other reader of that table):
  //   minSaleUsd     - absolute price floor (product_legal.min_sale_usd)
  //   maxDiscountPct  - cap on the discount % off baseUnitPrice (0 = none)
  //   disallowSales   - barred from any discount at all
  //   floorUsd        - the effective per-unit price floor every discount
  //                     path below clamps to: the higher of minSaleUsd and
  //                     the price maxDiscountPct implies. Precomputed here
  //                     so callers never re-derive it (and never disagree).
  minSaleUsd: number;
  maxDiscountPct: number;
  disallowSales: boolean;
  canBeFree: boolean;
  floorUsd: number;
  // The licence-adjusted list price before any line-level deal, and the
  // bundle percentage that was actually applied to this line (0 = none).
  // dealPct is the percentage the line-level deal took off baseUnitPrice
  // (a bundle, a bundle token or the checkout cross-sell); the Robux
  // checkout takes the same percentage off the line's Robux price.
  baseUnitPrice: number;
  bundlePct: number;
  dealPct: number;
  // The product's price before its own sale (products.was_price), standard
  // licence only; 0 when it isn't on sale. A sale event never stacks on it.
  wasUsd?: number;
};

export async function priceItems(
  admin: any,
  items: CartItem[],
  opts?: { bundleToken?: string; userId?: string | null },
): Promise<{ ok: true; lines: PricedLine[]; subtotal: number; bundleToken?: string | null } | { ok: false; error: string }> {
  if (!items.length) return { ok: false, error: "Your cart is empty." };
  if (items.length > 50) return { ok: false, error: "Too many items in one order." };

  const slugs = Array.from(new Set(items.map((i) => String(i.slug || ""))));
  const { data: products, error } = await admin
    .from("products")
    .select("id, slug, title, price_usd, was_price, resell_available, resell_price_usd, platform, cat, product_legal(min_sale_usd, disallow_sales, max_discount_pct, can_be_free)")
    .in("slug", slugs)
    .eq("is_active", true);
  if (error) return { ok: false, error: "Could not load products." };

  // A bundle deal ("Build more for less" on the success page, or a
  // wishlist reminder email) is a hand-picked list of slugs at their own
  // item_pct, plus bundle_pct MORE off those same lines if every slug in
  // the deal is actually present in this cart - not just some of them.
  // Expired/unknown tokens are silently ignored (same "quietly doesn't
  // apply" rule a stale coupon code gets) rather than failing checkout.
  let bundle: { slugs: string[]; item_pct: number; bundle_pct: number; anchor_slug?: string | null; anchor_pct?: number | null } | null = null;
  if (opts?.bundleToken) {
    const { data: row } = await admin
      .from("bundle_deals")
      .select("slugs, item_pct, bundle_pct, anchor_slug, anchor_pct, expires_at, source, active, user_id, used_order_id")
      .eq("token", opts.bundleToken)
      .maybeSingle();
    // A deal made for one account only works for that account, and a deal an
    // order has already been paid with is spent (reserve_order_deals takes it
    // when the order is created).
    let spent = false;
    if (row?.used_order_id) {
      const { data: used } = await admin.from("orders").select("status").eq("id", row.used_order_id).maybeSingle();
      spent = !!used && !["pending", "canceled", "failed"].includes(used.status);
    }
    if (row && row.active !== false && row.source !== "curated" && (!row.expires_at || new Date(row.expires_at) > new Date())
      && (!row.user_id || row.user_id === (opts?.userId ?? null)) && !spent) {
      bundle = row;
    }
  }
  const bundleFullySatisfied = bundle ? bundle.slugs.every((s) => slugs.includes(s)) : false;

  // The checkout cross-sell discount is only for products the server itself would
  // offer next to the full-price lines in this cart (top CROSS_SELL_POOL picks, the
  // client sees 4 of them), and for at most CROSS_SELL_MAX lines. The crossSell flag
  // comes from the browser, so on its own it could take 10% off any product.
  // The price anchor (one bigger CROSS_SELL_ANCHOR_PCT deal) is named by
  // get_checkout_offers, never by the browser: ranked without session interest
  // and with the buyer's own user id, exactly as the checkout page asked for it,
  // so the page and this function agree on which product it is.
  const crossSellOk = new Set<string>();
  let crossSellAnchor: string | null = null;
  if (items.some((i) => i.crossSell)) {
    const anchors = Array.from(new Set(items.filter((i) => !i.crossSell && !i.addonOnly).map((i) => String(i.slug || "")).filter(Boolean)));
    if (anchors.length) {
      const { data: picks } = await admin.rpc("get_checkout_offers", { p_slugs: anchors, p_limit: CROSS_SELL_POOL, p_interest: {}, p_user_id: opts?.userId ?? null });
      for (const r of (picks ?? []) as { product_slug: string; is_anchor?: boolean }[]) {
        crossSellOk.add(String(r.product_slug));
        if (r.is_anchor) crossSellAnchor = String(r.product_slug);
      }
    }
  }
  let crossSellLeft = CROSS_SELL_MAX;
  const crossSellUsed = new Set<string>();

  // Curated bundles (admin Sales & Discounts > Bundles) apply by themselves:
  // when EVERY product in a live bundle is in the cart, each of its products
  // takes the bundle's percentage - no token, no code. A product in several
  // bundles takes the best one. Membership counts any licence, but the
  // discount itself only ever lands on standard-licence lines (see below).
  // Only worth a query when the cart could possibly complete a bundle.
  const curatedPctBySlug = new Map<string, number>();
  if (slugs.length >= 2) {
    const { data: curated } = await admin
      .from("bundle_deals")
      .select("slugs, bundle_pct")
      .eq("source", "curated")
      .eq("active", true);
    for (const b of (curated ?? []) as { slugs: string[]; bundle_pct: number }[]) {
      if (!Array.isArray(b.slugs) || b.slugs.length < 2) continue;
      if (!b.slugs.every((s) => slugs.includes(s))) continue;
      const pct = Number(b.bundle_pct) || 0;
      for (const s of b.slugs) if (pct > (curatedPctBySlug.get(s) || 0)) curatedPctBySlug.set(s, pct);
    }
  }

  const bySlug = new Map<string, any>((products ?? []).map((p: any) => [p.slug, p]));
  const lines: PricedLine[] = [];
  for (const raw of items) {
    const slug = String(raw.slug || "");
    const qty = Math.max(1, Math.min(20, Math.floor(Number(raw.qty) || 1)));
    const licence = raw.licence === "resell" ? "resell" : "standard";
    const product = bySlug.get(slug);
    if (!product) return { ok: false, error: `"${slug}" is no longer available.` };
    if (!(Number(product.price_usd) > 0)) return { ok: false, error: "Join Discord to unlock free products: https://discord.gg/coldd" };
    if (licence === "resell" && !product.resell_available) {
      return { ok: false, error: `${product.title} doesn't offer a resell licence.` };
    }
    const baseUnitPrice = licence === "resell" ? resellUsdOf(product) : Number(product.price_usd);
    const legalRaw = Array.isArray(product.product_legal) ? product.product_legal[0] : product.product_legal;
    const minSaleUsd = Number(legalRaw?.min_sale_usd) || 0;
    const disallowSales = !!legalRaw?.disallow_sales;
    const canBeFree = !!legalRaw?.can_be_free;
    const maxDiscountPct = Math.max(0, Math.min(100, Number(legalRaw?.max_discount_pct) || 0));
    // The lowest this unit may ever be sold for. Every discount path clamps
    // to this one number, so all four product_legal limits are enforced
    // together without any caller knowing about any of them:
    //   - min_sale_usd: the contractual dollar floor
    //   - max_discount_pct: the price that % off the (licence-adjusted) base reaches
    //   - can_be_free = false: may be discounted, but not to exactly $0
    // (disallow_sales is handled separately - those lines are dropped from
    // every headroom sum, so they never take any discount at all.)
    const pctFloorUsd = maxDiscountPct > 0
      ? Math.round(baseUnitPrice * (1 - maxDiscountPct / 100) * 100) / 100
      : 0;
    const floorUsd = Math.max(minSaleUsd, pctFloorUsd, canBeFree ? 0 : NONFREE_MIN_USD);
    // The checkout cross-sell upsell ("people also get this") bakes its
    // discount straight into the line price rather than the order-level
    // discount_usd a coupon/marketing-optin uses - it's a special price on
    // a specific item being added right now, not a reduction applied
    // across the whole order. Same floor rule as every other discount
    // path: never below floorUsd (min_sale_usd or the max_discount_pct
    // cap), and disallow_sales means no discount at all (the item can
    // still be added, just at full price).
    let unitPrice = baseUnitPrice;
    // Only a standard licence takes it (the page never offers a discounted
    // resell licence), and each product at most once per order.
    let crossSellPct = 0;
    if (raw.crossSell && licence === "standard" && !disallowSales && crossSellOk.has(slug) && !crossSellUsed.has(slug) && crossSellLeft > 0) {
      crossSellLeft--;
      crossSellUsed.add(slug);
      const pct = slug === crossSellAnchor ? CROSS_SELL_ANCHOR_PCT : CROSS_SELL_PCT;
      const discounted = Math.round(baseUnitPrice * (1 - pct / 100) * 100) / 100;
      const floored = floorUsd > 0 ? Math.max(discounted, floorUsd) : discounted;
      if (floored < baseUnitPrice) { unitPrice = floored; crossSellPct = Math.max(1, Math.round((1 - floored / baseUnitPrice) * 100)); }
    }
    let bundlePctApplied = 0;
    let bundleLabelPct = 0;
    let bundleFromCurated = false;
    // A token's anchor product takes anchor_pct instead of item_pct; with the
    // whole deal in the cart every product takes item_pct + bundle_pct when
    // that is bigger (get-post-purchase-upsell prices its rows the same way).
    const tokenBasePct = bundle && bundle.slugs.includes(slug)
      ? (bundle.anchor_slug === slug && Number(bundle.anchor_pct) > 0 ? Number(bundle.anchor_pct) : Number(bundle.item_pct))
      : 0;
    const tokenPct = tokenBasePct > 0
      ? Math.max(tokenBasePct, bundleFullySatisfied ? Number(bundle!.item_pct) + Number(bundle!.bundle_pct) : 0)
      : 0;
    const curatedPct = curatedPctBySlug.get(slug) || 0;
    if ((tokenPct > 0 || curatedPct > 0) && !disallowSales && licence !== "resell") {
      const pct = Math.max(tokenPct, curatedPct);
      bundleFromCurated = curatedPct >= tokenPct;
      const discounted = Math.round(baseUnitPrice * (1 - pct / 100) * 100) / 100;
      const floored = floorUsd > 0 ? Math.max(discounted, floorUsd) : discounted;
      if (floored < unitPrice) { unitPrice = floored; bundlePctApplied = pct; bundleLabelPct = Math.max(1, Math.round((1 - floored / baseUnitPrice) * 100)); }
    }
    lines.push({
      slug,
      title: product.title + (licence === "resell" ? " (Resell licence)" : "")
        + (crossSellPct ? ` (${crossSellPct}% off)` : "")
        + (bundlePctApplied ? (bundleFromCurated ? ` (Bundle ${bundleLabelPct}% off)` : ` (${bundleLabelPct}% off)`) : ""),
      unitPrice,
      qty,
      licence,
      platform: product.platform,
      cat: product.cat,
      productId: product.id,
      minSaleUsd,
      maxDiscountPct,
      disallowSales,
      canBeFree,
      floorUsd,
      baseUnitPrice,
      bundlePct: bundlePctApplied,
      dealPct: bundlePctApplied || crossSellPct,
      wasUsd: licence === "standard" && Number(product.was_price) > baseUnitPrice ? Number(product.was_price) : 0,
    });
  }

  // Lines taking the same bundle % are rounded together, so "50% off all 6" is exactly half
  // of their total instead of six separately rounded halves (a few cents over; 2026-12-04).
  // Lines held up by their own floor keep it.
  const groups = new Map<number, PricedLine[]>();
  for (const li of lines) {
    if (!li.bundlePct || li.qty !== 1 || li.unitPrice <= li.floorUsd) continue;
    const g = groups.get(li.bundlePct) || []; g.push(li); groups.set(li.bundlePct, g);
  }
  for (const [pct, group] of groups) {
    if (group.length < 2) continue;
    const prices = allocateCents(group.map((li) => li.baseUnitPrice * (1 - pct / 100)));
    group.forEach((li, i) => { li.unitPrice = Math.max(prices[i], li.floorUsd); });
  }

  const subtotal = lines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  return { ok: true, lines, subtotal, bundleToken: bundle && opts?.bundleToken ? opts.bundleToken : null };
}

// Rounds a set of prices to cents so their sum is the rounded sum of the exact prices:
// each starts rounded down, and the cents left over go to the largest remainders.
export function allocateCents(exact: number[]): number[] {
  const cents = exact.map((v) => Math.floor(v * 100 + 1e-7));
  const target = Math.round(exact.reduce((s, v) => s + v, 0) * 100);
  let left = target - cents.reduce((s, c) => s + c, 0);
  const order = exact.map((v, i) => ({ i, r: v * 100 - cents[i] })).sort((a, b) => b.r - a.r);
  for (let k = 0; k < order.length && left > 0; k++, left--) cents[order[k].i] += 1;
  return cents.map((c) => c / 100);
}

// Total dollars every line in `lines` could legally give up before any one
// of them hits its own floorUsd (the min_sale_usd dollar floor or the
// max_discount_pct cap, whichever is tighter) - shared by every discount
// path below (coupons, the marketing opt-in discount, the checkout
// cross-sell upsell) so they all answer "how far can this go" the same
// way. disallow_sales lines contribute zero, same as everywhere else that
// field is read.
export function legalHeadroom(lines: PricedLine[]): number {
  return lines
    .filter((li) => !li.disallowSales)
    .reduce((sum, li) => sum + Math.max(0, li.unitPrice - li.floorUsd) * li.qty, 0);
}

// A flat percentage off, used by the checkout "get 10% off" marketing
// opt-in and the genre cross-sell upsell - same floor-respecting cap as a
// coupon, just without a code to look up.
export function flatPctDiscount(lines: PricedLine[], pct: number): { discount: number; capped: boolean } {
  const eligible = lines.filter((li) => !li.disallowSales);
  const eligibleSubtotal = eligible.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  const raw = eligibleSubtotal * (pct / 100);
  const headroom = legalHeadroom(lines);
  const cap = Math.round(Math.min(raw, headroom) * 100) / 100;
  const discount = Math.max(0, cap);
  return { discount, capped: discount < Math.round(raw * 100) / 100 };
}

// Automatic "spend $X, get Y% off" tiers - no code needed, applies itself
// off the cart's real subtotal. Ordered highest threshold first so the
// loop below can just take the first (best) tier the cart actually
// clears. Tuned for a catalog full of individually cheap products: the
// point is pulling someone from "one $15 item" toward "a cart worth
// clearing the next tier", not rewarding a cart that was already going
// to be big regardless.
// Robux thresholds are set explicitly, NOT usd * ROBUX_PER_USD - Robux
// prices run richer than the flat 80:1 estimate (a product's admin-set
// robux_price is deliberately higher), so each tier gets its own Robux
// gate tuned to real cart sizes in Robux mode.
export const SPEND_TIERS: { minSubtotal: number; minRobux: number; pct: number }[] = [
  { minSubtotal: 200, minRobux: 50000, pct: 25 },
  { minSubtotal: 100, minRobux: 26000, pct: 20 },
  { minSubtotal: 75, minRobux: 20000, pct: 15 },
  { minSubtotal: 50, minRobux: 13000, pct: 10 },
  { minSubtotal: 30, minRobux: 8000, pct: 5 },
];

// Robux equivalent of legalHeadroom(): total Robux every line could give
// up before any one hits its floorRobux (min_sale_robux, the
// max_discount_pct cap in Robux terms, or the "not free" $0 guard).
// disallow_sales lines contribute zero, same as the USD side. The Robux
// discount paths below (coupon conversion + spend tier) are aggregate, not
// per-line, so this is an aggregate backstop - the tightest guarantee the
// proportional Robux model can give without pricing every line in Robux.
export function robuxLegalHeadroom(lines: RobuxPricedLine[]): number {
  return lines
    .filter((li) => !li.disallowSales)
    .reduce((sum, li) => sum + Math.max(0, li.unitRobux - li.floorRobux) * li.qty, 0);
}

// Robux orders can't reuse spendTierDiscount() as-is: that compares a
// line list's own USD subtotal against SPEND_TIERS, but a product's real
// admin-set robux_price often has no fixed ratio to its USD price (see
// priceRobuxItems' own comment on this) - a cart that's genuinely small
// in Robux terms could still cross a USD threshold through one product
// priced disproportionately cheap in Robux, unlocking a discount that
// looks like it came from nowhere against the number actually on
// screen. This evaluates AND grants the discount against the real Robux
// total instead, gated on each tier's own explicit minRobux (see
// SPEND_TIERS) rather than a converted USD figure - so the ladder, the
// discount, and the visible total can never disagree with each other in
// Robux mode, regardless of how any one product's cross-currency pricing
// happens to sit. `headroomRobux` caps the grant so it can never push a
// line past its product_legal floor.
export function spendTierDiscountRobux(
  totalRobux: number,
  headroomRobux = Infinity,
): { discountRobux: number; pct: number; minRobux: number } {
  for (const tier of SPEND_TIERS) {
    if (totalRobux >= tier.minRobux) {
      const raw = Math.round(totalRobux * (tier.pct / 100));
      return { discountRobux: Math.max(0, Math.min(raw, headroomRobux)), pct: tier.pct, minRobux: tier.minRobux };
    }
  }
  return { discountRobux: 0, pct: 0, minRobux: 0 };
}

// Robux equivalent of clampCombinedDiscount(): a coupon discount plus a
// sale-event discount plus a spend-tier discount, each individually
// floor-safe, re-clamped together so their sum can't overshoot the
// aggregate Robux headroom (or turn the order negative).
export function clampCombinedDiscountRobux(lines: RobuxPricedLine[], totalRawRobuxDiscount: number): number {
  const headroom = robuxLegalHeadroom(lines);
  const totalRobux = lines.reduce((sum, li) => sum + li.unitRobux * li.qty, 0);
  return Math.max(0, Math.round(Math.min(totalRawRobuxDiscount, headroom, totalRobux)));
}

// Resell licences count toward reaching a tier, but the % only comes off standard licences
// (resell licences are never discounted, same as bundles; 2026-12-04).
// The tier is picked on what the cart costs AFTER the sale event (saleDiscount), so a $100
// cart at 50% off counts as $50 (2026-12-24). The % is still worked out on the full subtotal
// because stackDiscounts() applies it to what the sale left. Must match app.js.
export function spendTierDiscount(lines: PricedLine[], saleDiscount: number): { discount: number; pct: number; minSubtotal: number } {
  const subtotal = lines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  const afterSale = Math.round((subtotal - Math.max(0, saleDiscount)) * 100) / 100;
  for (const tier of SPEND_TIERS) {
    if (afterSale >= tier.minSubtotal) {
      const r = flatPctDiscount(lines.filter((li) => li.licence !== "resell"), tier.pct);
      return { discount: r.discount, pct: tier.pct, minSubtotal: tier.minSubtotal };
    }
  }
  return { discount: 0, pct: 0, minSubtotal: 0 };
}

// Discounts stack in sequence, never added on one base (tamper audit
// 2026-12-20): each part (sale event, coupon, spend tier) is worked out on
// the full subtotal, then applied to what the earlier ones left, so a 30%
// code with the 50% tier is 65% off, not 80%, and a 20% sale on top can no
// longer take a cart to 100% (the $0.01 floor). app.js computeDiscount and
// computeRobuxDiscount use the same formula. Scoped parts are treated as a
// share of the whole subtotal, which can only round in the shop's favour.
export function stackDiscounts(subtotal: number, parts: number[]): number {
  if (!(subtotal > 0)) return 0;
  let keep = 1;
  for (const d of parts) keep *= 1 - Math.min(1, Math.max(0, Number(d) || 0) / subtotal);
  return Math.round(subtotal * (1 - keep) * 100) / 100;
}

// Re-clamps the whole discount stack together - coupon + sale event +
// spend tier - since each is independently capped against the SAME
// headroom. Stacked without this, their sum could still legally overshoot
// a floor (or zero the order) even though no single one did.
export function clampCombinedDiscount(lines: PricedLine[], totalRawDiscount: number): number {
  const headroom = legalHeadroom(lines);
  const subtotal = lines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  return Math.round(Math.max(0, Math.min(totalRawDiscount, headroom, subtotal)) * 100) / 100;
}

// What a cart costs in dollars: the same sum every order function charges.
export function usdTotals(lines: PricedLine[], sale: SaleEvent | null, couponUsd: number): { subtotal: number; afterSale: number; discount: number; total: number; tierPct: number } {
  const subtotal = lines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  const saleDisc = saleEventDiscount(lines, sale).discount;
  const tier = spendTierDiscount(lines, saleDisc);
  const discount = clampCombinedDiscount(lines, stackDiscounts(subtotal, [saleDisc, couponUsd, tier.discount]));
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    afterSale: Math.max(0, Math.round((subtotal - saleDisc) * 100) / 100),
    discount,
    total: Math.max(0, Math.round((subtotal - discount) * 100) / 100),
    tierPct: tier.pct,
  };
}

// Takes each line's deal (bundle, bundle token or checkout cross-sell) off its
// Robux price, never below the product's own Robux floor. Both lists come from
// the same cart items, so they line up one to one.
export function applyDealsToRobux(lines: RobuxPricedLine[], usdLines: PricedLine[]): void {
  lines.forEach((li, i) => {
    const u = usdLines[i];
    if (!u || u.slug !== li.slug || li.licence === "resell" || li.disallowSales || !(u.dealPct > 0)) return;
    const floored = Math.max(Math.round(li.unitRobux * (1 - u.dealPct / 100)), li.floorRobux);
    if (floored < li.unitRobux) {
      li.unitRobux = floored;
      li.unitPriceUsd = u.unitPrice;
      li.title = u.title;
    }
  });
}

// What a cart costs in Robux. The sale comes off each product's own Robux price
// (the price its page and cart line show), so the lines add up to the total.
// Converting it with one percentage for the whole cart, as before 2026-12-24,
// moved the total away from them, since Robux prices have no fixed ratio to USD.
// The coupon is worked out in USD and taken off as the same share.
export function robuxTotals(lines: RobuxPricedLine[], usdLines: PricedLine[], sale: SaleEvent | null, couponUsd: number): { subtotal: number; afterUsd: number; total: number; tierPct: number } {
  const subtotal = lines.reduce((sum, li) => sum + li.unitRobux * li.qty, 0);
  const usdSubtotal = usdLines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  const afterSale = lines.reduce((sum, li, i) => {
    const u = usdLines[i], full = li.unitRobux * li.qty;
    if (!u || u.slug !== li.slug || li.disallowSales || !(u.unitPrice > 0)) return sum + full;
    const off = saleEventUnitOff(u, sale);
    return sum + (off > 0 ? Math.max(Math.round(full * (1 - off / u.unitPrice)), Math.min(full, li.floorRobux * li.qty)) : full);
  }, 0);
  let afterUsd = couponUsd > 0 && usdSubtotal > 0 ? Math.round(afterSale * (1 - Math.min(1, couponUsd / usdSubtotal))) : afterSale;
  // Held at the USD floors too, for a product with a dollar minimum but no Robux one.
  const wanted = stackDiscounts(usdSubtotal, [saleEventDiscount(usdLines, sale).discount, couponUsd]);
  const allowed = clampCombinedDiscount(usdLines, wanted);
  if (wanted > 0 && allowed < wanted) afterUsd = Math.round(subtotal - (subtotal - afterUsd) * (allowed / wanted));
  const tier = spendTierDiscountRobux(afterUsd, robuxLegalHeadroom(lines));
  const total = Math.max(0, subtotal - clampCombinedDiscountRobux(lines, subtotal - afterUsd + tier.discountRobux));
  return { subtotal, afterUsd, total, tierPct: tier.pct };
}

// Unpaid orders that hold a use of this code and that the buyer may drop to use
// the code again. A guest order has no account to compare, so it only counts for
// a single-use code, which was sent to one person.
export async function ownUnpaidHolds(admin: any, code: string, usageLimit: number | null, buyerId: string | null, cols: string): Promise<any[]> {
  const single = Number(usageLimit) === 1;
  if (!single && !buyerId) return [];
  let q = admin.from("orders").select(cols).eq("status", "pending").eq("coupon_reserved", true).eq("coupon_code", code);
  if (!single) q = q.or(`user_id.eq.${buyerId},purchased_by_user_id.eq.${buyerId}`);
  const { data } = await q.limit(10);
  return ((data ?? []) as any[]).filter((o) => {
    const owner = o.purchased_by_user_id || o.user_id;
    return owner ? owner === buyerId : single;
  });
}

export type CouponResolution =
  | { ok: true; code: string; discount: number; scopedSubtotal: number; note?: string }
  | { ok: false; error: string };

// Resolves a coupon against an already-priced cart. discount is in whole
// dollars (matches subtotal_usd/discount_usd's numeric(10,2) columns) -
// callers going to Stripe convert to cents themselves.
//
// Every discount path in this file - coupons here, the checkout cross-sell
// upsell, the marketing-signup code - has to respect product_legal's
// limits: min_sale_usd (the dollar floor the underlying license/reseller
// agreement sets), max_discount_pct (the cap on how big a % discount may
// be), and disallow_sales (no discount at all, ever). A coupon is never scoped
// to just the products it can legally discount, so rather than reject the
// whole code the moment ANY line in scope can't take the full discount,
// this caps the total to whatever every eligible line can still legally
// absorb and says so in `note` - the code still does something, it just
// doesn't pretend a product can go below a price it's contractually not
// allowed to.
//
// An order takes its use of the code when it is created, before it is paid, so a
// buyer who left a checkout unpaid would be told their own code is used up. It
// still resolves for them: reserveOrderDeals closes that order when they place
// the new one, once it has checked that no payment is on its way.
export async function resolveCoupon(admin: any, rawCode: string, lines: PricedLine[], buyerId: string | null): Promise<CouponResolution> {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) return { ok: false, error: "Enter a code." };

  const { data: coupon, error } = await admin.from("coupons").select("*").eq("code", code).maybeSingle();
  if (error) return { ok: false, error: "Could not check that code." };
  if (!coupon || !coupon.active) return { ok: false, error: "That code is invalid or no longer active." };
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    return { ok: false, error: "That code has expired." };
  }
  if (coupon.usage_limit != null && coupon.usage_count >= coupon.usage_limit
    && !(await ownUnpaidHolds(admin, coupon.code, coupon.usage_limit, buyerId, "id, user_id, purchased_by_user_id")).length) {
    return { ok: false, error: "That code has reached its usage limit." };
  }

  const matches = (li: PricedLine) => {
    if (coupon.scope === "platform") return li.platform === coupon.platform;
    if (coupon.scope === "category") return li.platform === coupon.platform && li.cat === coupon.category;
    return true; // sitewide
  };
  const scopedLines = lines.filter(matches);
  const scopedSubtotal = scopedLines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  if (scopedSubtotal <= 0) {
    return { ok: false, error: "That code doesn't apply to anything in your cart." };
  }

  // disallow_sales lines take zero discount and don't count toward scope at
  // all (matches admin-weekly-deals treating them as fully off-limits, not
  // just capped) - a code can still apply to the rest of the cart around
  // them.
  const eligibleLines = scopedLines.filter((li) => !li.disallowSales);
  const eligibleSubtotal = eligibleLines.reduce((sum, li) => sum + li.unitPrice * li.qty, 0);
  if (eligibleSubtotal <= 0) {
    return { ok: false, error: "That code doesn't apply to anything discountable in your cart." };
  }
  // How much every eligible (in-scope) line could give up in total before
  // any single one hits its own floorUsd (min_sale_usd or the
  // max_discount_pct cap) - a line with neither set can absorb its whole
  // price, same as before this check existed. Scoped to just this coupon's
  // matching lines, not legalHeadroom(lines) above (that one's sitewide,
  // for the marketing-optin discount).
  const couponHeadroom = eligibleLines.reduce((sum, li) => sum + Math.max(0, li.unitPrice - li.floorUsd) * li.qty, 0);

  const raw = coupon.type === "pct" ? scopedSubtotal * (Number(coupon.val) / 100) : Number(coupon.val);
  const cap = Math.min(scopedSubtotal, eligibleSubtotal, couponHeadroom);
  const discount = Math.round(Math.max(0, Math.min(raw, cap)) * 100) / 100;
  const wasCapped = discount < Math.round(Math.min(raw, scopedSubtotal) * 100) / 100;
  return {
    ok: true,
    code: coupon.code,
    discount,
    scopedSubtotal,
    note: wasCapped ? "Applied at the largest discount your cart currently qualifies for." : undefined,
  };
}

// ---- Sale events ---------------------------------------------------------
//
// A store-wide (or platform / category-scoped) percentage sale set up in
// the admin Sales tab. It lives in `content` as type 'sale_event' with
// { percentOff, scope, platform, category, startDate, endDate }, is shown
// in the announcement bar by app.js, and - via the two helpers here -
// applies automatically at checkout: effectively an automatic sitewide
// coupon with no code. It stacks with a real coupon and the spend tiers,
// and the whole stack is re-clamped by clampCombinedDiscount so no
// product_legal floor is ever breached.

export type SaleEvent = {
  slug: string;
  pct: number;
  scope: "sitewide" | "platform" | "category";
  platform: string | null;
  category: string | null;
  // Products this sale leaves out (slugs): ones marked "do not discount", or whose
  // price limits the sale would break. Saved with the sale by the admin, so the
  // storefront badge and the discount charged agree.
  exclude: string[];
};

// The one live sale event (first match if several overlap), or null.
// Dates are plain YYYY-MM-DD and inclusive on both ends, matching
// catalog.js's pickActiveSale so the bar and the checkout agree.
export async function activeSaleEvent(admin: any): Promise<SaleEvent | null> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await admin
    .from("content")
    .select("slug, data")
    .eq("type", "sale_event")
    .eq("visible", true)
    .order("created_at", { ascending: false });
  if (error || !Array.isArray(data)) return null;
  for (const row of data) {
    const d = (row as any).data || {};
    if (!d.startDate || !d.endDate) continue;
    if (today < String(d.startDate) || today > String(d.endDate)) continue;
    // percentOff is only clamped client-side (admin.js) today; re-clamp
    // here so this path is authoritative on its own.
    const pct = Math.max(0, Math.min(90, Math.round(Number(d.percentOff) || 0)));
    if (pct <= 0) continue;
    const scope = d.scope === "platform" || d.scope === "category" ? d.scope : "sitewide";
    const exclude = Array.isArray(d.excludeSlugs) ? d.excludeSlugs.map((x: unknown) => String(x)) : [];
    return { slug: String((row as any).slug || ""), pct, scope, platform: d.platform || null, category: d.category || null, exclude };
  }
  return null;
}

// The share of a line's price the sale takes off. A product already on its own
// sale gets the better of the two, never both: the event's percentage counts
// from its original price. Must match app.js's __saleRate.
export function saleEventRate(li: PricedLine, pct: number): number {
  const was = Number(li.wasUsd) || 0;
  if (!(was > li.baseUnitPrice) || !(li.baseUnitPrice > 0)) return pct / 100;
  return Math.max(0, 1 - (1 - pct / 100) * was / li.baseUnitPrice);
}

function saleCovers(li: PricedLine, sale: SaleEvent): boolean {
  if (sale.exclude && sale.exclude.indexOf(li.slug) >= 0) return false;
  if (sale.scope === "platform") return li.platform === sale.platform;
  if (sale.scope === "category") return li.platform === sale.platform && li.cat === sale.category;
  return true;
}

// What the sale takes off one unit, in whole cents, so a cart costs exactly the
// sum of the sale prices shown for its items. Must match app.js's __saleLineKeep.
export function saleEventUnitOff(li: PricedLine, sale: SaleEvent | null): number {
  if (!sale || sale.pct <= 0 || li.disallowSales || !saleCovers(li, sale)) return 0;
  return Math.round((li.unitPrice * saleEventRate(li, sale.pct) + 1e-9) * 100) / 100;
}

// The sale event's dollar discount for this cart - the scoped % off,
// capped by the legal headroom of just the lines the sale covers. Zero if
// there's no sale or nothing in scope.
export function saleEventDiscount(lines: PricedLine[], sale: SaleEvent | null): { discount: number; pct: number } {
  if (!sale || sale.pct <= 0) return { discount: 0, pct: 0 };
  const scoped = lines.filter((li) => saleCovers(li, sale));
  if (!scoped.length) return { discount: 0, pct: 0 };
  const raw = scoped.reduce((sum, li) => sum + saleEventUnitOff(li, sale) * li.qty, 0);
  return { discount: Math.max(0, Math.round((Math.min(raw, legalHeadroom(scoped)) + 1e-9) * 100) / 100), pct: sale.pct };
}
