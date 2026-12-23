// supabase/functions/_shared/cdn.ts
//
// Talks to upload.php (repo root) + cdn/download.php on the Ultimate Hosting account.
// Inert until CDN_UPLOAD_URL, CDN_DOWNLOAD_URL (optional), CDN_UPLOAD_SECRET
// and CDN_PUBLIC_URL are set as Supabase secrets - callers fall back to
// Supabase Storage when cdnEnabled() is false, so nothing breaks before setup.
//
//   supabase secrets set CDN_UPLOAD_URL=https://cdn.coldd.dev/upload.php \
//     CDN_UPLOAD_SECRET=<same value as cdn-config.php> CDN_PUBLIC_URL=https://cdn.coldd.dev
//   (CDN_DOWNLOAD_URL defaults to <CDN_PUBLIC_URL>/download.php)
//
// Private files (paid downloads, legal docs) are stored in products.storage_path
// etc. with a "cdn:" prefix, e.g. "cdn:my-pack/files/3f9a1c02-my-pack.zip".
// Anything without the prefix is a legacy Supabase Storage object and keeps
// working through the old code path.

const PRIVATE_PREFIX = "cdn:";
const UPLOAD_TTL = 300;
const PRIVATE_UPLOAD_TTL = 3600; // big files upload in many chunks
const DOWNLOAD_TTL = 600;

export function cdnEnabled(): boolean {
  return Deno.env.get("STORAGE_DRIVER") !== "supabase" &&
    !!(Deno.env.get("CDN_UPLOAD_URL") && Deno.env.get("CDN_UPLOAD_SECRET") && Deno.env.get("CDN_PUBLIC_URL"));
}

export function isCdnPath(p: string | null | undefined): boolean {
  return !!p && p.startsWith(PRIVATE_PREFIX);
}
export function stripCdnPrefix(p: string): string {
  return isCdnPath(p) ? p.slice(PRIVATE_PREFIX.length) : p;
}
export function withCdnPrefix(p: string): string {
  return PRIVATE_PREFIX + p;
}

export function cdnPublicUrl(path: string): string {
  return `${Deno.env.get("CDN_PUBLIC_URL")!.replace(/\/+$/, "")}/${path}`;
}

async function hmacHex(msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("CDN_UPLOAD_SECRET")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Signed upload/delete URL. `path` has NO "cdn:" prefix. vis "priv" = not web-reachable. */
export async function cdnSignedUrl(
  action: "upload" | "delete",
  path: string,
  opts: { maxBytes?: number; overwrite?: boolean; priv?: boolean } = {},
): Promise<string> {
  const priv = !!opts.priv;
  const exp = Math.floor(Date.now() / 1000) + (priv ? PRIVATE_UPLOAD_TTL : UPLOAD_TTL);
  const max = opts.maxBytes ?? 0;
  const ow = opts.overwrite ? "1" : "0";
  const vis = priv ? "priv" : "pub";
  const sig = await hmacHex(["v2", action, path, exp, max, ow, vis].join("|"));
  const q = new URLSearchParams({ action, path, exp: String(exp), max: String(max), ow, vis, sig });
  return `${Deno.env.get("CDN_UPLOAD_URL")}?${q}`;
}

/** Short-lived download link for a private "cdn:" path. Caller must have verified access. */
export async function cdnDownloadUrl(storagePath: string, filename: string, ttlSeconds = DOWNLOAD_TTL): Promise<string> {
  const path = stripCdnPrefix(storagePath);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = await hmacHex(["v2", "download", path, exp, filename].join("|"));
  const base = Deno.env.get("CDN_DOWNLOAD_URL") || `${Deno.env.get("CDN_PUBLIC_URL")!.replace(/\/+$/, "")}/download.php`;
  return `${base}?${new URLSearchParams({ path, name: filename, exp: String(exp), sig })}`;
}

/** Same as cdnDownloadUrl, but through dl.php (repo root), which reports the bytes it sent for `logId`
 *  (a download_log row) back to get-download-url. */
export async function cdnTrackedUrl(storagePath: string, filename: string, logId: string, ttlSeconds = DOWNLOAD_TTL): Promise<string> {
  const path = stripCdnPrefix(storagePath);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = await hmacHex(["v2", "dl", path, exp, logId, filename].join("|"));
  return `${Deno.env.get("CDN_PUBLIC_URL")!.replace(/\/+$/, "")}/dl.php?${new URLSearchParams({ path, name: filename, log: logId, exp: String(exp), sig })}`;
}

/** True when `sig` is the file server's signature over `parts` (dl.php report_sent). */
export async function cdnSignatureOk(parts: (string | number)[], sig: string): Promise<boolean> {
  const want = await hmacHex(parts.join("|"));
  if (sig.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

/** Short-lived inline link (view.php, repo root) for a private finance/ file shown inside the admin
 *  pages: real Content-Type, Range for video, CORS for coldd.dev. Caller must have verified access. */
export async function cdnViewUrl(storagePath: string, type: string, ttlSeconds = 3600): Promise<string> {
  const path = stripCdnPrefix(storagePath);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = await hmacHex(["v2", "view", path, exp, type].join("|"));
  return `${Deno.env.get("CDN_PUBLIC_URL")!.replace(/\/+$/, "")}/view.php?${new URLSearchParams({ path, type, exp: String(exp), sig })}`;
}

/** Uploads bytes to a NEW private path (no "cdn:" prefix) in 4 MB pieces, each retried, the same
 *  way the admin pages do. Throws with upload.php's message when it fails. */
export async function cdnPutPrivate(path: string, bytes: Uint8Array): Promise<void> {
  if (!bytes.byteLength) throw new Error("empty file");
  const url = await cdnSignedUrl("upload", path, { maxBytes: 2 * 1024 * 1024 * 1024, priv: true });
  const CHUNK = 4 * 1024 * 1024;
  for (let off = 0; off < bytes.byteLength;) {
    const end = Math.min(off + CHUNK, bytes.byteLength), last = end >= bytes.byteLength ? 1 : 0;
    let next = -1, err = "";
    for (let tries = 0; tries < 3 && next < 0; tries++) {
      const fd = new FormData();
      fd.append("file", new Blob([bytes.slice(off, end)]), "chunk");
      try {
        const res = await fetch(`${url}&offset=${off}&last=${last}`, { method: "POST", body: fd });
        const j = await res.json().catch(() => ({})) as { ok?: boolean; error?: string; have?: number };
        if (res.ok && j.ok) next = end;
        else if (res.status === 409 && typeof j.have === "number" && j.have > off && j.have < bytes.byteLength) next = j.have;
        else { err = j.error || `upload failed (${res.status})`; if (res.status >= 400 && res.status < 500) break; }
      } catch (e) {
        err = (e as Error).message;
      }
    }
    if (next < 0) throw new Error(err || "upload failed");
    off = next;
  }
}

/** Deletes a private file on the CDN host. Best effort: returns false instead of throwing. */
export async function cdnDeletePrivate(storagePath: string): Promise<boolean> {
  try {
    const res = await fetch(await cdnSignedUrl("delete", stripCdnPrefix(storagePath), { priv: true }), { method: "POST" });
    return res.ok;
  } catch {
    return false;
  }
}
