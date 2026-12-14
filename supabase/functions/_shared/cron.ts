// Shared secret checks for scheduled jobs and webhooks, compared in constant time.
// pg_cron sends the vault `cron_secret` as x-cron-secret; the function holds it as
// CRON_SECRET. A few older jobs use their own secret (envName).

async function digest(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

export async function secretMatches(got: string | null | undefined, want: string | null | undefined): Promise<boolean> {
  const w = String(want || ""), g = String(got || "");
  if (!w || !g) return false;
  const [a, b] = await Promise.all([digest(w), digest(g)]);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export function isCronCall(req: Request, envName = "CRON_SECRET"): Promise<boolean> {
  return secretMatches(req.headers.get("x-cron-secret"), Deno.env.get(envName));
}
