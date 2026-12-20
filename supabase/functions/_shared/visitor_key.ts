// A per-day key for the caller's IP, stored with every page view and client
// event so the shop ranking and the weekly deals count one view, impression
// or click per visitor per product per day instead of raw beacon rows
// (tamper audit 2026-12-20: a script could send 400 beacons per IP every 10
// minutes and pick next week's 40% deal). HMAC with a server secret and the
// UTC date: it cannot be turned back into the IP and changes every day.
let keyPromise: Promise<CryptoKey> | null = null;

function hmacKey(): Promise<CryptoKey> {
  if (!keyPromise) {
    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "coldd";
    keyPromise = crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  }
  return keyPromise;
}

export async function visitorDayKey(ip: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(), new TextEncoder().encode(day + "|" + ip)));
  return Array.from(sig.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}
