// Crypto payment provider adapter.
//
// Everything above this file talks to CryptoProvider, never to a vendor
// directly. That boundary exists for a specific reason: Coinbase Commerce was
// the original choice and turned out to be unavailable to Australian
// merchants, NOWPayments (the second) settles to a wallet with no automated
// bank payout, and the same kind of surprise could happen again. Swapping
// provider should be one implementation here plus new secrets - not a
// rewrite of the order flow.
//
// The interface is deliberately the narrowest thing that supports a hosted
// redirect checkout:
//   createCharge  - mint a payment page for an order we have already priced
//   verifyWebhook - prove an inbound status callback really came from them
//
// NOWPayments is the active implementation (CRYPTO_PROVIDER unset). Since
// 2026-12-03 its orders pay on coldd's own screen (/checkout/crypto/, the
// npCoins / npCreatePayment / npGetPayment calls below) instead of the hosted
// invoice; createCharge stays for the RelayPay path. RelayPay is not an option
// for this business (owner, 2026-12-03) and stays only as code - see
// activeProvider().

import { usdTo } from "./fx.ts";

export type ChargeResult =
  | { ok: true; url: string; providerId: string; settleAmount: number; settleCurrency: string }
  | { ok: false; error: string };

export interface CryptoProvider {
  readonly name: string;
  createCharge(input: {
    orderId: string;
    amountUsd: number;
    description: string;
    returnUrl: string;
    cancelUrl: string;
    callbackUrl: string;
    /** Required by RelayPay; ignored by providers that don't need it. */
    customerName: string;
    customerEmail: string;
  }): Promise<ChargeResult>;
  /**
   * Returns the coldd order id when the payload is authentic AND represents a
   * settled payment. Anything else returns null - the caller must never
   * fulfil on an unverified or non-final callback.
   *
   * settleAmount/settleCurrency are whatever currency the charge was actually
   * created in (see createCharge's return) - NOT always USD. NOWPayments
   * invoices in USD, so the two happen to be the same there; RelayPay invoices
   * (and settles) in AUD, converted from the order's USD total at charge time.
   * The caller must compare this against the order's own stored
   * crypto_settle_amount/crypto_settle_currency, never against total_usd
   * directly - comparing an AUD figure to a USD total would either reject
   * every real payment or (worse) accept a short one.
   */
  verifyWebhook(rawBody: string, headers: Headers): Promise<
    // outcomeAmount/outcomeCurrency: what the provider actually passes on to us, when it says.
    { orderId: string; providerId: string; settleAmount: number; settleCurrency: string; outcomeAmount?: number; outcomeCurrency?: string } | null
  >;
}

const NOWPAY_BASE = "https://api.nowpayments.io/v1";

/** Statuses NOWPayments uses for "the money is actually there". */
const SETTLED = new Set(["finished", "confirmed"]);

function nowpaymentsKey(): string {
  const k = (Deno.env.get("NOWPAYMENTS_API_KEY") ?? "").trim();
  if (!k) throw new Error("Crypto payments are not configured.");
  return k;
}

/** HMAC-SHA512 over the JSON body, keys sorted - NOWPayments' IPN scheme. */
async function hmacSha512Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Recursively key-sorted stringify. The IPN signature is computed over this
 *  exact form, so re-serialising the parsed body any other way will not match. */
function sortedStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(sortedStringify).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + sortedStringify(obj[k])).join(",") + "}";
}

/** Constant-time compare, so a bad signature cannot be brute-forced by timing. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const nowPayments: CryptoProvider = {
  name: "nowpayments",

  async createCharge(input) {
    const res = await fetch(`${NOWPAY_BASE}/invoice`, {
      method: "POST",
      headers: { "x-api-key": nowpaymentsKey(), "Content-Type": "application/json" },
      body: JSON.stringify({
        price_amount: Math.round(input.amountUsd * 100) / 100,
        price_currency: "usd",
        // Our order id round-trips through the provider so the webhook can be
        // correlated without trusting anything the browser sends back.
        order_id: input.orderId,
        order_description: input.description,
        ipn_callback_url: input.callbackUrl,
        success_url: input.returnUrl,
        cancel_url: input.cancelUrl,
      }),
    });

    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* keep null */ }

    if (!res.ok || !data?.invoice_url) {
      // Never echo the provider body - it can quote request fields back and
      // this lands in function logs.
      return { ok: false, error: `Crypto provider rejected the charge (${res.status}).` };
    }
    return {
      ok: true,
      url: String(data.invoice_url),
      providerId: String(data.id ?? ""),
      settleAmount: Math.round(input.amountUsd * 100) / 100,
      settleCurrency: "usd",
    };
  },

  async verifyWebhook(rawBody, headers) {
    const secret = (Deno.env.get("NOWPAYMENTS_IPN_SECRET") ?? "").trim();
    if (!secret) return null;

    const sent = headers.get("x-nowpayments-sig") ?? "";
    if (!sent) return null;

    let parsed: any;
    try { parsed = JSON.parse(rawBody); } catch { return null; }

    const expected = await hmacSha512Hex(secret, sortedStringify(parsed));
    if (!timingSafeEqual(sent.toLowerCase(), expected.toLowerCase())) return null;

    // Authentic, but only settled states may fulfil. "waiting", "confirming",
    // "sending", "partially_paid", "failed" and "expired" all mean the funds
    // are not (or never will be) fully there.
    const status = String(parsed.payment_status ?? "").toLowerCase();
    if (!SETTLED.has(status)) return null;

    // Second underpayment guard, independent of status. `partially_paid`
    // normally catches a short send, but the crypto-side figures are the
    // authoritative record of what actually arrived, so check them directly
    // when present. A dust-level shortfall is tolerated because exchanges and
    // network fees routinely shave the last decimal places off a transfer.
    const due = Number(parsed.pay_amount ?? NaN);
    const got = Number(parsed.actually_paid ?? NaN);
    if (Number.isFinite(due) && Number.isFinite(got) && due > 0) {
      if (got < due * 0.995) return null;
    }

    const orderId = String(parsed.order_id ?? "");
    if (!orderId) return null;

    return {
      orderId,
      providerId: String(parsed.payment_id ?? parsed.invoice_id ?? ""),
      // price_amount is the USD figure WE set on the invoice. The caller still
      // re-checks it against the order's stored charge amount, so a
      // tampered-but-signed payload cannot under-pay.
      settleAmount: Number(parsed.price_amount ?? NaN),
      settleCurrency: "usd",
      outcomeAmount: Number(parsed.outcome_amount ?? NaN),
      outcomeCurrency: String(parsed.outcome_currency ?? ""),
    };
  },
};

// ---- In-site payment screen (NOWPayments payment API) ----------------------
// The hosted invoice above sends the buyer to nowpayments.io. These calls let
// coldd draw its own payment screen at /checkout/crypto/ instead: list the coins
// the store accepts, create a payment in one coin (an address and an exact
// amount), and read that payment's status. Settlement is unchanged: the same
// signed IPN reaches crypto-webhook, which alone marks the order paid.

export type NpCoin = { code: string; name: string; network: string; logo: string; extraId: boolean };

export type NpPayment = {
  id: string;
  status: string;
  address: string;
  amount: number;
  coin: string;
  network: string;
  extraId: string;
  expiresAt: string | null;
};

/** Shown first, in this order, when the store accepts them. */
const POPULAR_COINS = [
  "usdcsol", "usdcmatic", "usdcbase", "usdc", "usdtsol", "usdttrc20", "usdtmatic", "usdtbsc", "usdterc20",
  "btc", "eth", "sol", "ltc", "bnbbsc", "trx", "xrp", "doge", "ton",
];

class NpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

async function npFetch(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${NOWPAY_BASE}${path}`, {
    ...init,
    headers: { "x-api-key": nowpaymentsKey(), "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* keep null */ }
  if (!res.ok || data?.status === false) {
    // Only the provider's short code/message, never the body: it can quote request fields back.
    throw new NpError(res.status, String(data?.code ?? ""), String(data?.message ?? `HTTP ${res.status}`).slice(0, 200));
  }
  return data;
}

let coinCache: { at: number; coins: NpCoin[] } | null = null;
const minCache = new Map<string, { at: number; usd: number | null }>();
const CACHE_MS = 10 * 60 * 1000;

/** The coins this store accepts (dashboard "Coins" settings), popular ones first. */
export async function npCoins(): Promise<NpCoin[]> {
  if (coinCache && Date.now() - coinCache.at < CACHE_MS) return coinCache.coins;
  const [selected, full] = await Promise.all([npFetch("/merchant/coins"), npFetch("/full-currencies")]);
  const enabled = new Set<string>((selected?.selectedCurrencies ?? []).map((c: unknown) => String(c).toLowerCase()));
  const coins: NpCoin[] = (Array.isArray(full?.currencies) ? full.currencies : [])
    .filter((c: any) => c && c.enable !== false && enabled.has(String(c.code).toLowerCase()))
    .map((c: any) => {
      let logo = "";
      try {
        const u = new URL(String(c.logo_url || ""), "https://nowpayments.io");
        if (u.protocol === "https:" && u.hostname.endsWith("nowpayments.io")) logo = u.href;
      } catch { /* no logo */ }
      return {
        code: String(c.code).toLowerCase(),
        name: String(c.name || c.code),
        network: String(c.network || "").toLowerCase(),
        logo,
        extraId: !!c.extra_id_exists,
      };
    });
  const rank = (code: string) => { const i = POPULAR_COINS.indexOf(code); return i < 0 ? 999 : i; };
  coins.sort((a, b) => rank(a.code) - rank(b.code) || a.name.localeCompare(b.name));
  coinCache = { at: Date.now(), coins };
  return coins;
}

/** Smallest order (in USD) NOWPayments will take in this coin, or null when it will not say. */
export async function npMinUsd(code: string): Promise<number | null> {
  const hit = minCache.get(code);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.usd;
  let usd: number | null = null;
  try {
    const d = await npFetch(`/min-amount?currency_from=${encodeURIComponent(code)}&fiat_equivalent=usd`);
    const n = Number(d?.fiat_equivalent);
    usd = Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
  } catch { usd = null; }
  minCache.set(code, { at: Date.now(), usd });
  return usd;
}

function toPayment(d: any): NpPayment {
  const exp = d?.expiration_estimate_date || d?.valid_until || null;
  return {
    id: String(d?.payment_id ?? ""),
    status: String(d?.payment_status ?? "").toLowerCase(),
    address: String(d?.pay_address ?? ""),
    amount: Number(d?.pay_amount ?? NaN),
    coin: String(d?.pay_currency ?? "").toLowerCase(),
    network: String(d?.network ?? "").toLowerCase(),
    extraId: d?.payin_extra_id ? String(d.payin_extra_id) : "",
    expiresAt: exp && Number.isFinite(Date.parse(exp)) ? new Date(exp).toISOString() : null,
  };
}

/** One payment for an order we have already priced: an address and an exact amount in one coin. */
export async function npCreatePayment(input: {
  orderId: string;
  amountUsd: number;
  coin: string;
  description: string;
  callbackUrl: string;
}): Promise<{ ok: true; payment: NpPayment } | { ok: false; tooSmall: boolean; error: string }> {
  try {
    const d = await npFetch("/payment", {
      method: "POST",
      body: JSON.stringify({
        price_amount: Math.round(input.amountUsd * 100) / 100,
        price_currency: "usd",
        pay_currency: input.coin,
        order_id: input.orderId,
        order_description: input.description,
        ipn_callback_url: input.callbackUrl,
      }),
    });
    const payment = toPayment(d);
    if (!payment.id || !payment.address || !(payment.amount > 0)) {
      return { ok: false, tooSmall: false, error: "The crypto provider did not return a payment address." };
    }
    return { ok: true, payment };
  } catch (e) {
    const err = e instanceof NpError ? e : null;
    const tooSmall = !!err && /AMOUNT_MINIMAL|too small|less than min/i.test(`${err.code} ${err.message}`);
    console.error("npCreatePayment failed", err ? `${err.status} ${err.code} ${err.message}` : String(e));
    return { ok: false, tooSmall, error: tooSmall ? "This order is below the minimum for that coin." : "The crypto provider could not create a payment. Try another coin." };
  }
}

/** Live status of a payment: waiting, confirming, confirmed, sending, partially_paid, finished, failed, refunded, expired. */
export async function npGetPayment(id: string): Promise<{ status: string; actuallyPaid: number; amount: number }> {
  const d = await npFetch(`/payment/${encodeURIComponent(id)}`);
  return {
    status: String(d?.payment_status ?? "").toLowerCase(),
    actuallyPaid: Number(d?.actually_paid ?? 0) || 0,
    amount: Number(d?.pay_amount ?? NaN),
  };
}

const RELAYPAY_HOSTS: Record<string, string> = {
  sandbox: "https://api.sandbox.relaypay.io",
  production: "https://api.relaypay.io",
};

function relaypayBase(): string {
  const env = (Deno.env.get("RELAYPAY_ENV") ?? "sandbox").trim().toLowerCase();
  return RELAYPAY_HOSTS[env] ?? RELAYPAY_HOSTS.sandbox;
}

function relaypayCreds(): { publicKey: string; privateKey: string; merchantId: string; storeName: string } {
  const publicKey = (Deno.env.get("RELAYPAY_PUBLIC_KEY") ?? "").trim();
  const privateKey = (Deno.env.get("RELAYPAY_PRIVATE_KEY") ?? "").trim();
  const merchantId = (Deno.env.get("RELAYPAY_MERCHANT_ID") ?? "").trim();
  const storeName = (Deno.env.get("RELAYPAY_STORE_NAME") ?? "coldd").trim();
  if (!publicKey || !privateKey || !merchantId) throw new Error("Crypto payments are not configured.");
  return { publicKey, privateKey, merchantId, storeName };
}

/** RelayPay's signing scheme: hex SHA-256 of the exact request-body string
 *  concatenated with the private key (not HMAC - see their merchant docs).
 *  The same string used to sign must be the exact string sent, so callers
 *  build the JSON once and reuse it for both. */
async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const relayPay: CryptoProvider = {
  name: "relaypay",

  async createCharge(input) {
    // RelayPay settles in the fiat currency the charge was created in (there
    // is no separate invoice-vs-settlement currency), so a USD order total
    // has to become an AUD figure before it reaches them.
    let amountAud: number;
    try {
      amountAud = await usdTo(input.amountUsd, "AUD");
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Currency conversion failed." };
    }

    const { publicKey, privateKey, merchantId, storeName } = relaypayCreds();
    const payload = {
      amount: amountAud,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      storeName,
      merchantId,
      currency: "AUD",
      orderId: input.orderId,
      callbackUrlRedirect: input.returnUrl,
      callbackCancelUrlRedirect: input.cancelUrl,
      webHookUrl: input.callbackUrl,
    };
    // Sign the exact string we send - re-stringifying after signing (even
    // with identical data) can reorder keys and produce a different string,
    // which would make RelayPay's own signature check fail on their end.
    const body = JSON.stringify(payload);
    const signature = await sha256Hex(body + privateKey);

    const res = await fetch(`${relaypayBase()}/api/e-commerce/request`, {
      method: "POST",
      headers: {
        "x-api-key": publicKey,
        "x-merchant-id": merchantId,
        "x-api-signature": signature,
        "Content-Type": "application/json",
      },
      body,
    });

    if (!res.ok) {
      // Never echo the provider body - it can quote request fields back and
      // this lands in function logs.
      return { ok: false, error: `Crypto provider rejected the charge (${res.status}).` };
    }

    // Docs specify "Status 200: redirect url" without pinning down whether
    // that's a bare string or a JSON envelope - handle both rather than
    // guessing one and breaking silently the day it's the other.
    const text = await res.text();
    let redirectUrl = text.trim();
    try {
      const data = JSON.parse(text);
      redirectUrl = String(data?.redirectUrl ?? data?.url ?? data?.checkoutUrl ?? data?.paymentUrl ?? text).trim();
    } catch { /* plain-text body, keep as-is */ }
    if (!/^https?:\/\//.test(redirectUrl)) {
      return { ok: false, error: "Crypto provider did not return a checkout URL." };
    }

    return {
      ok: true,
      url: redirectUrl,
      // Not returned by this endpoint (only the webhook and the transaction
      // lookup endpoints carry RelayPay's own transactionId) - the webhook
      // fills this in on the order once the first status update arrives.
      providerId: "",
      settleAmount: amountAud,
      settleCurrency: "aud",
    };
  },

  async verifyWebhook(rawBody, headers) {
    const { privateKey } = relaypayCreds();
    const sent = headers.get("x-api-signature") ?? "";
    if (!sent) return null;

    const expected = await sha256Hex(rawBody + privateKey);
    if (!timingSafeEqual(sent.toLowerCase(), expected.toLowerCase())) return null;

    let parsed: any;
    try { parsed = JSON.parse(rawBody); } catch { return null; }

    // Authentic, but only a completed transaction may fulfil. "Pending" is
    // the normal in-flight state; "Cancelled"/"Failed"/"Expired" never settle.
    if (String(parsed.orderStatus ?? "") !== "Success") return null;

    const orderId = String(parsed.orderId ?? "");
    if (!orderId) return null;

    return {
      orderId,
      providerId: String(parsed.transactionId ?? ""),
      settleAmount: Number(parsed.amount ?? NaN),
      settleCurrency: "aud",
    };
  },
};

export function activeProvider(): CryptoProvider {
  // One switch point. A second provider is a new object above plus a case here.
  // Stays on nowpayments (the one already live and configured) until
  // RELAYPAY_* secrets are set and CRYPTO_PROVIDER=relaypay is flipped on -
  // that way this deploys with zero risk to live crypto checkout, and the
  // switch itself is a config change, not a code change.
  const name = (Deno.env.get("CRYPTO_PROVIDER") ?? "nowpayments").trim().toLowerCase();
  switch (name) {
    case "relaypay":
      return relayPay;
    case "nowpayments":
    default:
      return nowPayments;
  }
}

// True when crypto checkout would settle against a sandbox (no real money moves).
export function cryptoIsTest(): boolean {
  const name = (Deno.env.get("CRYPTO_PROVIDER") ?? "nowpayments").trim().toLowerCase();
  if (name !== "relaypay") return false;
  return (Deno.env.get("RELAYPAY_ENV") ?? "sandbox").trim().toLowerCase() !== "production";
}
