// Per-IP / per-user request limits on top of public.check_rate_limit.
//
// The client IP: Cloudflare's cf-connecting-ip, then x-real-ip, then the LAST
// x-forwarded-for hop (the first hop is whatever the caller typed).
// A limiter error lets the request through: a broken limiter must never stop
// a real buyer from paying.

export function clientIp(req: Request): string {
  return (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",").pop() || "unknown").trim().slice(0, 64) || "unknown";
}

// One IPv6 customer holds a whole /64, so limits count the network, not the address.
export function clientNet(req: Request): string {
  const ip = clientIp(req).toLowerCase();
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return full.slice(0, 4).map((p) => p.replace(/^0+(?=.)/, "")).join(":");
}

// deno-lint-ignore no-explicit-any
export async function tooMany(admin: any, key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc("check_rate_limit", { p_key: key.slice(0, 200), p_max: max, p_window_seconds: windowSeconds });
    return !error && data === false;
  } catch {
    return false;
  }
}

// New orders (card, PayPal, crypto share one budget): 20 per IP and per
// account in 10 minutes, 400 site-wide.
// deno-lint-ignore no-explicit-any
export async function orderCreateLimited(admin: any, req: Request, userId?: string | null): Promise<boolean> {
  if (await tooMany(admin, "order-new:" + clientIp(req), 20, 600)) return true;
  if (userId && await tooMany(admin, "order-new-u:" + userId, 20, 600)) return true;
  return await tooMany(admin, "order-new-all", 400, 600);
}
