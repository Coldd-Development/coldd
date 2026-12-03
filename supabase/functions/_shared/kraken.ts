// Kraken REST client (private endpoints) for the crypto payout job.
// Keys: KRAKEN_API_KEY / KRAKEN_API_SECRET (function secrets, set by the owner in Supabase).
// The key only needs: Funds query + withdraw, Query closed orders & trades, Create & modify
// orders, Query ledger entries. Errors carry Kraken's own error codes, never the request.

const API = "https://api.kraken.com";

export class KrakenError extends Error {
  constructor(readonly codes: string[]) { super(codes.join(", ") || "Kraken error"); }
}

export type KrakenKeys = { key: string; secret: string };

export function krakenKeys(): KrakenKeys | null {
  const key = (Deno.env.get("KRAKEN_API_KEY") || "").trim();
  const secret = (Deno.env.get("KRAKEN_API_SECRET") || "").trim();
  return key && secret ? { key, secret } : null;
}

// Kraken wants a nonce that only ever goes up for each key. Microseconds since 1970,
// bumped within one run in case two calls land in the same millisecond.
let lastNonce = 0;
function nextNonce(): string {
  const n = Math.max(Date.now() * 1000, lastNonce + 1);
  lastNonce = n;
  return String(n);
}

function b64ToBytes(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}

// API-Sign = base64(HMAC-SHA512(base64-decoded secret, path + SHA256(nonce + body))).
// Checked against the worked example in Kraken's REST authentication docs.
export async function krakenSign(path: string, nonce: string, body: string, secretB64: string): Promise<string> {
  const enc = new TextEncoder();
  const sha = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(nonce + body)));
  const p = enc.encode(path);
  const msg = new Uint8Array(p.length + sha.length);
  msg.set(p);
  msg.set(sha, p.length);
  let secret: Uint8Array<ArrayBuffer>;
  try { secret = b64ToBytes(secretB64); } catch { throw new KrakenError(["The Kraken private key is not valid base64"]); }
  const hk = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  return bytesToB64(new Uint8Array(await crypto.subtle.sign("HMAC", hk, msg)));
}

export async function krakenPrivate<T>(keys: KrakenKeys, method: string, params: Record<string, string> = {}): Promise<T> {
  const path = `/0/private/${method}`;
  const nonce = nextNonce();
  const body = new URLSearchParams({ nonce, ...params }).toString();
  const sig = await krakenSign(path, nonce, body, keys.secret);
  const res = await fetch(API + path, {
    method: "POST",
    headers: { "API-Key": keys.key, "API-Sign": sig, "Content-Type": "application/x-www-form-urlencoded; charset=utf-8" },
    body,
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new KrakenError([`HTTP ${res.status}`]);
  if (Array.isArray(data.error) && data.error.length) throw new KrakenError(data.error.map(String));
  return data.result as T;
}
