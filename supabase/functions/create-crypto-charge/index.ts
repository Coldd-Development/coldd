// Creates a coldd order for a crypto payment and returns the URL to send the
// buyer to: coldd's own payment screen (/checkout/crypto/) for NOWPayments,
// a hosted page for any other provider.
//
// The payment screen calls back into this function with an `action`
// (coins / pay / status) for the order it was given; see payAction below.
//
// Mirrors create-paypal-order / create-checkout-session: same server-side
// repricing, same pending-order-before-provider ordering, same optional
// sign-in. Prices are always recomputed from the database - the client sends
// slugs and quantities, never amounts.
//
// Note what this function does NOT do: it never marks anything paid. Crypto
// settles on-chain minutes later, often after the buyer has closed the tab, so
// fulfilment belongs exclusively to the signed webhook.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { reserveOrderDeals } from "../_shared/deal_reserve.ts";
import { termsAcceptance } from "../_shared/terms.ts";
import { type PricedLine, priceItems, resolveCoupon, spendTierDiscount, clampCombinedDiscount, activeSaleEvent, saleEventDiscount, stackDiscounts } from "../_shared/coupon.ts";
import { resolveCampaignCode } from "../_shared/campaign.ts";
import { resolveProductReferral } from "../_shared/referrals.ts";
import { activeProvider, cryptoIsTest, npCoins, npCreatePayment, npGetPayment, npMinUsd } from "../_shared/crypto.ts";
import { isSiteInMaintenance, testPaymentsBlocked } from "../_shared/maintenance.ts";
import { clientIp, orderCreateLimited, tooMany } from "../_shared/rate_limit.ts";
import { genClaimToken, sha256Hex, verifyOrderAccess } from "../_shared/order_access.ts";
import { sendOrderReceipt } from "../_shared/email.ts";
import { priceAddons, insertOrderAddons } from "../_shared/addons.ts";
import { cleanCountry } from "../_shared/gst.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), "Content-Type": "application/json" },
  });
}

// ---- coldd's own crypto payment screen --------------------------------------
// /checkout/crypto/?order=<id>&t=<guest token> calls this function with:
//   status  - the order summary, the current payment (if any) and its live status
//   coins   - the coins the store accepts, with minimums for the popular ones
//   pay     - create (or reuse) a payment in one coin: address + exact amount
// Access is the success page's rule (verifyOrderAccess): the account's JWT, or
// the guest claim token from the redirect. Nothing here marks an order paid;
// the signed webhook still does that.

const PAY_ACTIONS = new Set(["status", "coins", "pay"]);
const MAX_PAYMENTS_PER_ORDER = 12;

type StoredPay = {
  id: string; coin: string; name: string; network: string; logo: string;
  address: string; amount: number; extra_id: string; expires_at: string | null;
  created_at: string; n: number;
};

function publicPay(p: StoredPay | null) {
  if (!p || !p.id) return null;
  return {
    coin: p.coin, name: p.name, network: p.network, logo: p.logo, address: p.address,
    amount: p.amount, extraId: p.extra_id || "", expiresAt: p.expires_at, createdAt: p.created_at,
  };
}

// deno-lint-ignore no-explicit-any
async function orderSummary(admin: any, order: any) {
  const [{ data: items }, { data: addons }] = await Promise.all([
    admin.from("order_items").select("title, qty, unit_price_usd").eq("order_id", order.id),
    admin.from("order_addons").select("title, unit_price_usd").eq("order_id", order.id),
  ]);
  const credit = Number(order.store_credit_applied) || 0;
  return {
    id: order.id,
    short: String(order.id).slice(0, 8),
    totalUsd: Number(order.total_usd) || 0,
    creditUsd: credit,
    dueUsd: Number(order.crypto_settle_amount) || 0,
    items: [
      ...(items ?? []).map((i: { title: string; qty: number; unit_price_usd: number }) => ({ title: i.title, qty: Number(i.qty) || 1, usd: Number(i.unit_price_usd) || 0 })),
      ...(addons ?? []).map((a: { title: string; unit_price_usd: number }) => ({ title: a.title, qty: 1, usd: Number(a.unit_price_usd) || 0, addon: true })),
    ],
    cancelUrl: credit > 0 ? `/checkout/?credit_cancel_order=${order.id}` : "/checkout/?canceled=1",
  };
}

// deno-lint-ignore no-explicit-any
async function payAction(admin: any, body: any, user: { id: string } | null, supabaseUrl: string): Promise<Response> {
  const action = String(body.action);
  const orderId = String(body.orderId || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
    return json({ ok: false, error: "Order not found." }, 404);
  }
  const { data: order } = await admin
    .from("orders")
    .select("id, status, user_id, purchased_by_user_id, claim_token_hash, created_at, paid_at, payment_provider, crypto_provider, crypto_settle_amount, crypto_settle_currency, crypto_pay, total_usd, store_credit_applied")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || order.payment_provider !== "crypto" || order.crypto_provider !== "nowpayments") {
    return json({ ok: false, error: "Order not found." }, 404);
  }
  const access = await verifyOrderAccess(order, async () => user?.id ?? null, String(body.t || ""));
  if (!access.ok) return json({ ok: false, code: access.code, error: access.error }, access.status);

  const stored: StoredPay | null = order.crypto_pay && order.crypto_pay.id ? order.crypto_pay : null;

  if (action === "status") {
    const summary = await orderSummary(admin, order);
    if (order.status === "paid") return json({ ok: true, paid: true, order: summary });
    if (order.status !== "pending") return json({ ok: true, paid: false, closed: order.status, order: summary });
    let live: { status: string; actuallyPaid: number } | null = null;
    if (stored) {
      try { const p = await npGetPayment(stored.id); live = { status: p.status, actuallyPaid: p.actuallyPaid }; }
      catch (e) { console.error("status: payment lookup failed", e instanceof Error ? e.message : e); }
    }
    return json({ ok: true, paid: false, order: summary, pay: publicPay(stored), live });
  }

  if (order.status !== "pending") {
    return json({ ok: false, code: order.status === "paid" ? "PAID" : "CLOSED", error: order.status === "paid" ? "This order is already paid." : "This order is no longer open. Start again from checkout." }, 409);
  }
  const dueUsd = Number(order.crypto_settle_amount);
  if (!(dueUsd > 0) || String(order.crypto_settle_currency || "").toLowerCase() !== "usd") {
    return json({ ok: false, error: "This order cannot be paid with crypto. Start again from checkout." }, 409);
  }

  if (action === "coins") {
    const coins = await npCoins();
    // Minimums only for the first few (one provider call each); the rest are checked when picked.
    const mins = new Map<string, number | null>();
    await Promise.all(coins.slice(0, 12).map(async (c) => { mins.set(c.code, await npMinUsd(c.code)); }));
    return json({
      ok: true,
      dueUsd,
      coins: coins.map((c) => ({ ...c, minUsd: mins.has(c.code) ? mins.get(c.code) : null })),
    });
  }

  // action === "pay"
  const coin = String(body.coin || "").toLowerCase();
  const meta = (await npCoins()).find((c) => c.code === coin);
  if (!meta) return json({ ok: false, error: "That coin isn't available. Pick another one." }, 400);

  // Same coin again (a reload, or "back" then the same pick): hand back the open payment
  // rather than minting a new address, while it has a few minutes left and is still waiting.
  if (stored && stored.coin === coin && !body.renew) {
    const exp = Date.parse(stored.expires_at || "");
    const fresh = Number.isFinite(exp) ? exp - Date.now() > 3 * 60 * 1000 : Date.now() - Date.parse(stored.created_at) < 20 * 60 * 1000;
    if (fresh) {
      try {
        const p = await npGetPayment(stored.id);
        if (p.status === "waiting") return json({ ok: true, pay: publicPay(stored), live: { status: p.status, actuallyPaid: p.actuallyPaid } });
      } catch { /* fall through to a new payment */ }
    }
  }

  const n = (Number(stored?.n) || 0) + 1;
  if (n > MAX_PAYMENTS_PER_ORDER) {
    return json({ ok: false, error: "Too many payment attempts on this order. Start again from checkout." }, 429);
  }
  const created = await npCreatePayment({
    orderId: order.id,
    amountUsd: dueUsd,
    coin,
    description: `coldd order ${String(order.id).slice(0, 8)}`,
    callbackUrl: `${supabaseUrl}/functions/v1/crypto-webhook`,
  });
  if (!created.ok) {
    if (created.tooSmall) {
      const minUsd = await npMinUsd(coin);
      return json({ ok: false, code: "TOO_SMALL", minUsd, error: minUsd ? `${meta.name} needs an order of at least $${minUsd.toFixed(2)}. Pick another coin.` : created.error }, 400);
    }
    return json({ ok: false, error: created.error }, 502);
  }
  const p = created.payment;
  const pay: StoredPay = {
    id: p.id, coin, name: meta.name, network: p.network || meta.network, logo: meta.logo,
    address: p.address, amount: p.amount, extra_id: p.extraId, expires_at: p.expiresAt,
    created_at: new Date().toISOString(), n,
  };
  await admin.from("orders").update({ crypto_pay: pay, crypto_charge_id: p.id }).eq("id", order.id).eq("status", "pending");
  return json({ ok: true, pay: publicPay(pay), live: { status: p.status || "waiting", actuallyPaid: 0 } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const siteUrl = Deno.env.get("SITE_URL") ?? ALLOWED_ORIGIN;

    let user: { id: string; email?: string } | null = null;
    if (authHeader) {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData } = await userClient.auth.getUser();
      if (userData?.user) user = userData.user;
    }

    const body = await req.json().catch(() => ({}));
    // The payment screen's calls for an order that already exists (no country, no repricing).
    if (PAY_ACTIONS.has(String(body.action || ""))) {
      const payAdmin = createClient(supabaseUrl, serviceKey);
      if (String(body.action) === "pay" && await tooMany(payAdmin, "crypto-pay:" + clientIp(req), 30, 600)) {
        return json({ ok: false, error: "Too many attempts. Please wait a few minutes and try again." }, 429);
      }
      return await payAction(payAdmin, body, user, supabaseUrl);
    }
    // The buyer's country, picked at checkout (no prefill, no IP guess): GST needs it.
    // Saved as declared_country; the gateway's own country is checked after payment.
    const declaredCountry = cleanCountry(body.country);
    if (!declaredCountry) return json({ ok: false, error: "Choose your country to continue." }, 400);
    const admin = createClient(supabaseUrl, serviceKey);

    // See create-checkout-session's identical check for why this exists -
    // the maintenance overlay is a client-side visual gate only.
    if (await isSiteInMaintenance(admin, user?.id)) {
      let isStaff = false;
      if (user) {
        const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
        isStaff = !!profile?.is_admin;
      }
      if (!isStaff) return json({ ok: false, error: "coldd is temporarily down for maintenance. Please check back shortly." }, 503);
    }
    if (cryptoIsTest() && await testPaymentsBlocked(admin, user?.id)) {
      return json({ ok: false, error: "Crypto checkout is not open yet." }, 503);
    }
    if (await orderCreateLimited(admin, req, user?.id)) {
      return json({ ok: false, error: "Too many checkout attempts. Please wait a few minutes and try again." }, 429);
    }

    // Items flagged addonOnly are add-ons for a product the buyer already owns: no product line to price.
    const allItems = Array.isArray(body.items) ? body.items : [];
    const productItems = allItems.filter((i: { addonOnly?: boolean }) => !i?.addonOnly);
    const priced = productItems.length
      ? await priceItems(admin, productItems, { bundleToken: body.bundleToken ? String(body.bundleToken) : undefined, userId: user?.id ?? null })
      : { ok: true as const, lines: [] as PricedLine[], subtotal: 0 };
    if (!priced.ok) return json({ ok: false, error: priced.error }, 400);
    const { lines, subtotal } = priced;
    const bundleTokenUsed = (priced as { bundleToken?: string | null }).bundleToken ?? null;
    // Resell licences need an account: the licence is tied to the buyer, so guests are sent to sign up first.
    if (!user && lines.some((l) => l.licence === "resell")) return json({ ok: false, error: "Create a free account or sign in to buy a resell licence." }, 401);

    // Per-product add-ons ride on top of the priced lines, outside every discount - see _shared/addons.ts.
    const addonPriced = await priceAddons(admin, allItems, { userId: user?.id ?? null, gift: !!body.giftRecipientUserId });
    if (!addonPriced.ok) return json({ ok: false, error: addonPriced.error }, 400);
    const { addons, totalUsd: addonsUsd } = addonPriced;
    if (subtotal <= 0 && addonsUsd <= 0) return json({ ok: false, error: "Order total must be greater than zero." }, 400);

    const saleEvent = await activeSaleEvent(admin);
    const saleDisc = saleEventDiscount(lines, saleEvent).discount;

    let discount = 0;
    let appliedCouponCode: string | null = null;
    if (body.couponCode) {
      const couponResult = await resolveCoupon(admin, String(body.couponCode), lines, user?.id ?? null);
      if (couponResult.ok) {
        discount = couponResult.discount;
        appliedCouponCode = couponResult.code;
      }
    }
    const marketingOptIn = !!body.marketingOptIn;
    discount = clampCombinedDiscount(lines, stackDiscounts(subtotal, [saleDisc, discount, spendTierDiscount(lines, saleDisc).discount]));
    const productsTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
    if (productsTotal <= 0 && addonsUsd <= 0) return json({ ok: false, error: "Order total must be greater than zero." }, 400);
    const total = Math.round((productsTotal + addonsUsd) * 100) / 100;

    const provider = activeProvider();
    const campaignCode = await resolveCampaignCode(admin, body.campaignCode);
    const productReferral = await resolveProductReferral(admin, body.refCode, body.refSlug, lines, user?.id ?? null);

    // Gifting: same server-side re-verification as create-checkout-session -
    // never trust the recipient id the client got from lookup-gift-recipient
    // without a fresh existence check here.
    let giftRecipientId: string | null = null;
    if (user && body.giftRecipientUserId) {
      const recipientId = String(body.giftRecipientUserId);
      if (recipientId === user.id) return json({ ok: false, error: "You can't gift an order to yourself." }, 400);
      const { data: recipientProfile } = await admin.from("profiles").select("id").eq("id", recipientId).maybeSingle();
      if (!recipientProfile) return json({ ok: false, error: "Gift recipient not found." }, 400);
      giftRecipientId = recipientId;
    }

    // RelayPay requires a name and email on the create-transaction call;
    // NOWPayments ignores both. Signed-in buyers use their account email and
    // (when set) their username; guests must supply both at checkout - see
    // the coCryptoGuestName/Email fields in checkout/index.html.
    let customerName = "";
    let customerEmail = "";
    if (user) {
      customerEmail = user.email ?? "";
      const { data: profile } = await admin.from("profiles").select("username").eq("id", user.id).maybeSingle();
      customerName = profile?.username || customerEmail;
    } else {
      customerName = String(body.guestName || "").trim();
      customerEmail = String(body.guestEmail || "").trim();
    }
    if (!customerName || !customerEmail) {
      return json({ ok: false, error: "A name and email are required to pay with crypto." }, 400);
    }

    const { data: order, error: orderErr } = await admin
      .from("orders")
      .insert({
        user_id: giftRecipientId || (user ? user.id : null),
        purchased_by_user_id: giftRecipientId ? user!.id : null,
        status: "pending",
        subtotal_usd: Math.round((subtotal + addonsUsd) * 100) / 100,
        discount_usd: discount,
        total_usd: total,
        coupon_code: appliedCouponCode,
        bundle_token: bundleTokenUsed,
        sale_event_slug: saleEvent && saleDisc > 0 ? saleEvent.slug : null,
        receipt_email: customerEmail,
        payment_provider: "crypto",
        declared_country: declaredCountry,
        crypto_provider: provider.name,
        campaign_code: campaignCode,
        marketing_opt_in: marketingOptIn,
        terms_accepted: termsAcceptance(body),
        referrer_id: productReferral?.referrerId ?? null,
        ref_product_slug: productReferral?.slug ?? null,
      })
      .select()
      .single();
    if (orderErr || !order) return json({ ok: false, error: "Could not create order." }, 500);
    // Takes one use of a limited code and spends a one-time deal now, so
    // neither can be spread over several unpaid orders.
    if (appliedCouponCode || bundleTokenUsed) {
      const reserved = await reserveOrderDeals(admin, order.id, user?.id ?? null);
      if (!reserved.ok) return json({ ok: false, error: reserved.error }, 409);
    }

    const { error: itemsErr } = lines.length === 0 ? { error: null } : await admin.from("order_items").insert(
      lines.map((li) => ({
        order_id: order.id,
        product_id: li.productId,
        product_slug: li.slug,
        title: li.title,
        licence: li.licence,
        unit_price_usd: li.unitPrice,
        qty: li.qty,
      })),
    );
    if (itemsErr) {
      await admin.from("orders").update({ status: "canceled" }).eq("id", order.id);
      return json({ ok: false, error: "Could not create order items." }, 500);
    }
    if (!(await insertOrderAddons(admin, order.id, addons))) {
      await admin.from("orders").update({ status: "canceled" }).eq("id", order.id);
      return json({ ok: false, error: "Could not record your add-ons." }, 500);
    }

    // Store credit is reserved on the order first and the invoice only covers the rest. A pending
    // order that is canceled or expires gets the credit back (referral_order_safety trigger).
    let creditApplied = 0;
    if (body.useStoreCredit) {
      if (!user) { await admin.from("orders").update({ status: "canceled" }).eq("id", order.id); return json({ ok: false, error: "Please sign in to use store credit." }, 401); }
      const { data: credit, error: creditError } = await admin.rpc("apply_store_credit", { p_user_id: user.id, p_order_id: order.id, p_currency: "usd", p_amount: body.storeCreditAmount ?? null, p_min_remainder: 0.50 });
      if (creditError || !credit?.ok) { await admin.from("orders").update({ status: "canceled" }).eq("id", order.id); return json({ ok: false, error: credit?.error || "Could not apply store credit." }, 400); }
      creditApplied = Number(credit.applied);
      if (credit.paid) {
        const { data: buyer } = await admin.auth.admin.getUserById(user.id);
        if (buyer?.user?.email) await sendOrderReceipt(admin, order.id, buyer.user.email).catch(console.error);
        return json({ ok: true, url: `${siteUrl}/success?order_id=${order.id}`, orderId: order.id });
      }
    }

    // Guest orders carry a one-time claim token in the return URL (see
    // _shared/order_access.ts); account orders are gated on the buyer's JWT.
    const isGuest = !(giftRecipientId || user);
    const claimToken = isGuest ? genClaimToken() : "";
    if (isGuest) {
      await admin.from("orders").update({ claim_token_hash: await sha256Hex(claimToken) }).eq("id", order.id);
    }

    const amountDue = Math.round((total - creditApplied) * 100) / 100;

    // NOWPayments: the buyer picks a coin and pays on coldd's own screen, which creates the
    // payment through payAction. Only the amount to invoice is fixed here.
    if (provider.name === "nowpayments") {
      const { error: settleErr } = await admin.from("orders")
        .update({ crypto_settle_amount: amountDue, crypto_settle_currency: "usd" })
        .eq("id", order.id);
      if (settleErr) {
        await admin.from("orders").update({ status: "failed" }).eq("id", order.id);
        return json({ ok: false, error: "Could not start crypto checkout." }, 500);
      }
      const payUrl = `${siteUrl}/checkout/crypto/?order=${order.id}${isGuest ? `&t=${claimToken}` : ""}`;
      return json({ ok: true, url: payUrl, orderId: order.id });
    }

    const charge = await provider.createCharge({
      orderId: order.id,
      amountUsd: amountDue,
      description: `coldd order ${String(order.id).slice(0, 8)}`,
      // The success page only ever POLLS the order; it cannot mark it paid.
      returnUrl: `${siteUrl}/success/?provider=crypto&orderId=${order.id}${isGuest ? `&t=${claimToken}` : ""}`,
      cancelUrl: creditApplied > 0 ? `${siteUrl}/checkout/?credit_cancel_order=${order.id}` : `${siteUrl}/checkout/?canceled=1`,
      callbackUrl: `${supabaseUrl}/functions/v1/crypto-webhook`,
      customerName,
      customerEmail,
    });

    if (!charge.ok) {
      await admin.from("orders").update({ status: "failed" }).eq("id", order.id);
      return json({ ok: false, error: charge.error }, 502);
    }

    await admin.from("orders")
      .update({
        crypto_charge_id: charge.providerId,
        crypto_settle_amount: charge.settleAmount,
        crypto_settle_currency: charge.settleCurrency,
      })
      .eq("id", order.id);

    return json({ ok: true, url: charge.url, orderId: order.id });
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    console.error("create-crypto-charge error", detail);
    const known = detail.startsWith("Crypto payments are not configured");
    return json(
      { ok: false, error: known ? detail : "Unexpected error starting crypto checkout." },
      known ? 503 : 500,
    );
  }
});
