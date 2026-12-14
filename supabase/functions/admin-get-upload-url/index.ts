// supabase/functions/admin-get-upload-url/index.ts
//
// Deploy with:
//   supabase functions deploy admin-get-upload-url
//
// Same auth pattern as the other admin-* functions. Mints a short-lived
// signed Storage upload URL so the admin's browser can PUT a file straight
// to Storage (thumbnail/gallery image, or the real product download file)
// without routing the bytes through this function. The caller then saves
// the returned `path` back onto the product row (image/gallery via
// admin-upsert-product, or products.storage_path for the download file).
//
// Requires two buckets to exist (create via Dashboard -> Storage):
//   - "product-media": PUBLIC bucket, for thumbnails/gallery images.
//   - "product-files": PRIVATE bucket, already created in the Phase A
//     purchase-flow setup - reused here for admin-uploaded product files.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cdnDeletePrivate, cdnEnabled, cdnPublicUrl, cdnSignedUrl, cdnViewUrl, withCdnPrefix } from "../_shared/cdn.ts";
import { recordUpload } from "../_shared/files.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";
const MEDIA_BUCKET = "product-media";
const FILES_BUCKET = "product-files";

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

function safeName(name: string) {
  return String(name || "file").toLowerCase().replace(/[^a-z0-9.\-]+/g, "-").slice(-100);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return json({ ok: false, error: "Please sign in." }, 401);

    const admin = createClient(supabaseUrl, serviceKey);

    const { data: profile, error: profileErr } = await admin
      .from("profiles")
      .select("is_admin, role")
      .eq("id", userData.user.id)
      .single();
    if (profileErr || !profile?.is_admin || profile.role === "support") return json({ ok: false, error: "Admin access required." }, 403);

    const body = await req.json().catch(() => ({}));

    // Finance receipts (2026-12-13): photos, PDFs, screen recordings and saved emails for the
    // owner's Finances pages live on the Storage Box under finance/receipts/, like every other
    // file (stored as "cdn:finance/receipts/..."). Only the owner may touch them: the same
    // finance_allowed() lock as the finance tables, checked with the caller's own session.
    //   { kind: "receipt", filename }       -> chunked private upload link
    //   { kind: "receiptView", paths: [] }  -> view.php links (inline, Range, CORS), 1 hour
    //   { kind: "receiptDelete", paths: [] } -> deletes files no expense or emailed receipt uses
    if (body.kind === "receipt" || body.kind === "receiptView" || body.kind === "receiptDelete") {
      if (!cdnEnabled()) return json({ ok: false, error: "File storage is not set up." }, 503);
      const { data: owner } = await userClient.rpc("finance_allowed");
      if (owner !== true) return json({ ok: false, error: "Owner access required." }, 403);
      const RCPT_TYPES: Record<string, string> = {
        jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", heif: "image/heif",
        pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", txt: "text/plain",
      };
      const rcptType = (p: unknown): string | null => {
        const s = String(p || "");
        const m = /^cdn:(finance\/receipts\/(?:[a-z0-9][a-z0-9_-]*\/){0,3}[a-z0-9][a-z0-9._-]{0,120}\.([a-z0-9]{2,5}))$/.exec(s);
        return m && !s.includes("..") ? RCPT_TYPES[m[2]] || null : null;
      };

      if (body.kind === "receipt") {
        const ext = (String(body.filename || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
        const e = ext === "jpeg" ? "jpg" : ext === "heif" ? "heic" : ext;
        if (!RCPT_TYPES[e] || e === "txt") return json({ ok: false, error: "Receipts can be images, PDFs or videos (mp4, webm, mov)." }, 400);
        const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date()).slice(0, 7);
        const path = `finance/receipts/${month}/${crypto.randomUUID()}.${e}`;
        return json({
          ok: true,
          driver: "cdn",
          chunked: true,
          path: withCdnPrefix(path),
          type: RCPT_TYPES[e],
          uploadUrl: await cdnSignedUrl("upload", path, { maxBytes: 2 * 1024 * 1024 * 1024, priv: true }),
        });
      }

      const paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter((p: string, i: number, a: string[]) => rcptType(p) && a.indexOf(p) === i);
      if (body.kind === "receiptView") {
        const urls: Record<string, string> = {};
        for (const p of paths.slice(0, 400)) urls[p] = await cdnViewUrl(p, rcptType(p)!);
        return json({ ok: true, urls });
      }

      // Delete: only files nothing points at any more (the page removes a receipt from its
      // expense first, then asks for the file to go).
      const deleted: string[] = [], kept: string[] = [];
      for (const p of paths.slice(0, 50)) {
        const [{ data: ex }, { data: ib }] = await Promise.all([
          admin.from("finance_expenses").select("id").contains("receipts", [{ path: p }]).limit(1),
          admin.from("finance_receipt_inbox").select("id").contains("files", [{ path: p }]).limit(1),
        ]);
        if ((ex && ex.length) || (ib && ib.length)) { kept.push(p); continue; }
        if (await cdnDeletePrivate(p)) deleted.push(p); else kept.push(p);
      }
      return json({ ok: true, deleted, kept });
    }

    // { kind: "gifCompanion", of: <GIF thumbnail URL>, variant: "jpg" | "sm" | "full" }
    // The admin panel turns every GIF thumbnail into a poster + two videos (made in the
    // browser, see admin.js makeGifCompanions) stored next to the GIF, which the storefront
    // plays instead of the GIF (catalog.js). Only those three names next to a CDN GIF.
    if (body.kind === "gifCompanion") {
      if (!cdnEnabled()) return json({ ok: false, error: "Video previews need the CDN." }, 400);
      const prefix = cdnPublicUrl("media/");
      const of = String(body.of || "");
      const m = of.startsWith(prefix) ? /^(media\/[a-z0-9][a-z0-9._\-/]*)\.gif$/.exec(of.slice(prefix.length - "media/".length)) : null;
      const suffix = ({ jpg: ".jpg", sm: ".sm.mp4", full: ".mp4" } as Record<string, string>)[String(body.variant)];
      if (!m || !suffix || m[1].includes("..")) return json({ ok: false, error: "Not a CDN GIF thumbnail." }, 400);
      const cdnPath = m[1] + suffix;
      return json({
        ok: true,
        driver: "cdn",
        path: cdnPath,
        uploadUrl: await cdnSignedUrl("upload", cdnPath, { maxBytes: 100 * 1024 * 1024, overwrite: true }),
        publicUrl: cdnPublicUrl(cdnPath),
      });
    }

    const kind = ["gallery", "productFile", "unreleasedFile", "legalDoc", "addonFile"].includes(body.kind) ? body.kind : "thumbnail";
    const filename = safeName(String(body.filename || "file"));

    // File types each upload area accepts. admin.js checks the same lists before uploading;
    // this is the server-side backstop. unreleasedFile (staging area) takes anything.
    const ALLOWED: Record<string, string[]> = {
      thumbnail: ["gif", "png", "jpg", "jpeg", "zip", "mp4"],
      gallery: ["gif", "png", "jpg", "jpeg", "zip", "mp4"],
      productFile: ["zip", "rbxm", "rbxl"],
      legalDoc: ["zip", "mp4", "png", "jpg", "jpeg", "pdf"],
      // The deliverable of a per-product add-on (e.g. an unwatermarked thumbnail).
      addonFile: ["zip", "rbxm", "rbxl", "png", "jpg", "jpeg", "gif", "pdf", "mp4"],
    };
    const allowed = ALLOWED[kind];
    if (allowed) {
      const ext = (filename.match(/\.([a-z0-9]+)$/) || [])[1] || "";
      if (!allowed.includes(ext)) {
        return json({ ok: false, error: `That file type is not accepted here. Accepted: ${allowed.filter((e) => e !== "jpg").map((e) => "." + e).join(", ")}.` }, 400);
      }
    }
    const unique = crypto.randomUUID().slice(0, 8);

    // legalDoc shares productFile's private bucket - proof-of-license/
    // proof-of-development uploads are internal paperwork, not public
    // product media, so they get no publicUrl back (see admin.js's
    // legal-doc list, which fetches a short-lived signed URL on click
    // instead of storing a permanent one).
    const bucket = kind === "unreleasedFile" || kind === "productFile" || kind === "legalDoc" || kind === "addonFile" ? FILES_BUCKET : MEDIA_BUCKET;
    const path = kind === "unreleasedFile"
      ? `unreleased/${unique}-${filename}`
      : (() => {
        const productSlug = safeName(String(body.productSlug || "untitled"));
        const subdir = kind === "productFile" ? "files" : kind === "addonFile" ? "addons" : kind === "gallery" ? "gallery" : kind === "legalDoc" ? "legal" : "thumbnails";
        return `${productSlug}/${subdir}/${unique}-${filename}`;
      })();

    // Every upload goes in the ledger before the browser sends the file, so its real path is on
    // record even if the product meant to point at it is never saved (see _shared/files.ts).
    const ledger = (storedPath: string) => recordUpload(admin, {
      storedPath,
      kind,
      productSlug: kind === "unreleasedFile" ? null : safeName(String(body.productSlug || "untitled")),
      originalName: String(body.filename || "file"),
      uploadedBy: userData.user.id,
    });

    // Public media (thumbnails/gallery) goes to the CDN host when configured;
    // private files always stay in Supabase Storage.
    if (bucket === MEDIA_BUCKET && cdnEnabled()) {
      const cdnPath = `media/${path}`; // NOT products/: the *.coldd.dev/product* Worker route would swallow it
      await ledger(cdnPublicUrl(cdnPath));
      return json({
        ok: true,
        driver: "cdn",
        path: cdnPath,
        uploadUrl: await cdnSignedUrl("upload", cdnPath, { maxBytes: 100 * 1024 * 1024 }),
        publicUrl: cdnPublicUrl(cdnPath),
      });
    }

    // Private files (paid downloads, staged files, legal docs) also live on the
    // hosting account, outside the web root. The stored path carries a "cdn:"
    // prefix so download/delete code knows which backend owns the file. The
    // browser sends it in chunks (offset/last query params) so file size isn't
    // capped by PHP's per-request limits.
    if (bucket === FILES_BUCKET && cdnEnabled()) {
      await ledger(withCdnPrefix(path));
      return json({
        ok: true,
        driver: "cdn",
        chunked: true,
        path: withCdnPrefix(path),
        uploadUrl: await cdnSignedUrl("upload", path, { maxBytes: 4 * 1024 * 1024 * 1024, priv: true }),
        publicUrl: null,
      });
    }

    const { data: signed, error: signErr } = await admin.storage
      .from(bucket)
      .createSignedUploadUrl(path);
    if (signErr || !signed) return json({ ok: false, error: "Could not create upload URL." }, 500);
    await ledger(bucket === MEDIA_BUCKET ? `${supabaseUrl}/storage/v1/object/public/${bucket}/${path}` : path);

    return json({
      ok: true,
      bucket,
      path,
      token: signed.token,
      uploadUrl: signed.signedUrl,
      publicUrl: bucket === MEDIA_BUCKET
        ? `${supabaseUrl}/storage/v1/object/public/${bucket}/${path}`
        : null,
    });
  } catch (err) {
    console.error("[admin-get-upload-url] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
