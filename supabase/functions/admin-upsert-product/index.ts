// supabase/functions/admin-upsert-product/index.ts
//
// Deploy with:
//   supabase functions deploy admin-upsert-product
//
// No new secrets required - reuses the auto-injected SUPABASE_URL /
// SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY.
//
// Backend for the admin panel's product create/edit form (admin.html +
// admin.js). Creates or updates a row in public.products plus its matching
// public.product_legal row. Gated on profiles.is_admin - this is the real,
// server-side enforcement that the client-side Discord-ID whitelist in
// supabase-init.js can't provide on its own.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { staffAudit } from "../_shared/staff_audit.ts";
import { notifyUser } from "../_shared/notify.ts";
import { storedFileExists } from "../_shared/files.ts";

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

// Auto-announces a new product launch or a pushed version/update, so the
// admin doesn't have to remember to hand-write a matching Releases entry
// every time. Best-effort - failure here never blocks the product save.
async function autoCreateRelease(
  admin: ReturnType<typeof createClient>,
  opts: { productSlug: string; title: string; summary: string; kind: string; version?: string },
) {
  try {
    const base = (opts.version ? `${opts.productSlug}-${opts.version}` : `${opts.productSlug}-launch`)
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "release";
    const slug = `${base}-${Date.now().toString(36)}`;
    await admin.from("content").insert({
      type: "release",
      slug,
      visible: true,
      data: {
        version: opts.version || "",
        kind: opts.kind,
        title: opts.title,
        date: new Date().toISOString().slice(0, 10),
        affects: [opts.productSlug],
        summary: opts.summary,
        details: "",
      },
    });
  } catch (err) {
    console.error("[admin-upsert-product] auto-release failed (non-blocking):", err);
  }
}

function slugify(s: string) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function uniqueSlug(admin: ReturnType<typeof createClient>, base: string, excludeId?: string) {
  let slug = base || "product";
  let n = 2;
  for (;;) {
    let q = admin.from("products").select("id").eq("slug", slug).limit(1);
    if (excludeId) q = q.neq("id", excludeId);
    const { data } = await q;
    if (!data || data.length === 0) return slug;
    slug = `${base}-${n++}`;
  }
}

// ---- Per-product add-ons (Setup Service, Thumbnail Access, ...) -------------
// The editor sends the product's whole add-on list with every save:
//   addons: [{ id?, title, description, priceUsd, priceRobux?, storagePath?, fileName?, removeFile? }]
// An entry with a known id is updated in place, one without is created, and a
// saved add-on missing from the list is deleted. Orders already placed keep
// their own snapshot (order_addons), so editing or deleting is always safe.
type AddonIn = {
  id?: string;
  title: string;
  description: string;
  price_usd: number;
  price_robux: number | null;
  storagePath?: string | null;
  fileName?: string | null;
  removeFile?: boolean;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseAddons(raw: unknown, robuxOk: boolean): { ok: true; addons: AddonIn[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: true, addons: [] };
  if (raw.length > 10) return { ok: false, error: "A product can have at most 10 add-ons." };
  const out: AddonIn[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i] && typeof raw[i] === "object" ? raw[i] : {};
    const n = i + 1;
    const title = String(a.title || "").trim();
    if (!title) return { ok: false, error: `Add-on ${n}: enter a title.` };
    if (title.length > 80) return { ok: false, error: `Add-on ${n}: the title is over 80 characters.` };
    if (seen.has(title.toLowerCase())) return { ok: false, error: `Add-on ${n}: "${title}" is listed twice.` };
    seen.add(title.toLowerCase());
    const description = String(a.description || "").trim();
    if (description.length > 300) return { ok: false, error: `Add-on ${n}: the description is over 300 characters.` };
    const priceUsd = Math.round((Number(a.priceUsd) || 0) * 100) / 100;
    if (!(priceUsd > 0) || priceUsd > 10000) return { ok: false, error: `Add-on ${n}: enter a USD price above $0.` };
    const rbx = Math.round(Number(a.priceRobux) || 0);
    out.push({
      id: typeof a.id === "string" && UUID_RE.test(a.id) ? a.id : undefined,
      title,
      description,
      price_usd: priceUsd,
      // Only Roblox products sold for Robux keep a Robux price.
      price_robux: robuxOk && rbx > 0 ? rbx : null,
      storagePath: typeof a.storagePath === "string" && a.storagePath ? a.storagePath.slice(0, 500) : null,
      fileName: typeof a.fileName === "string" && a.fileName ? a.fileName.slice(0, 200) : null,
      removeFile: !!a.removeFile,
    });
  }
  return { ok: true, addons: out };
}

// deno-lint-ignore no-explicit-any
async function syncAddons(admin: any, productId: string, addons: AddonIn[]): Promise<string | null> {
  const { data: existing, error: loadErr } = await admin.from("product_addons").select("id").eq("product_id", productId);
  if (loadErr) return "Product saved, but add-ons could not be loaded (has the add-ons SQL been run?).";
  const have = new Set<string>((existing ?? []).map((r: { id: string }) => r.id));
  const keep = new Set<string>();
  const now = new Date().toISOString();
  for (let i = 0; i < addons.length; i++) {
    const a = addons[i];
    const row: Record<string, unknown> = {
      product_id: productId,
      title: a.title,
      description: a.description,
      price_usd: a.price_usd,
      price_robux: a.price_robux,
      sort_order: i,
      active: true,
      updated_at: now,
    };
    if (a.removeFile) { row.storage_path = null; row.file_name = null; }
    else if (a.storagePath) { row.storage_path = a.storagePath; row.file_name = a.fileName; }
    if (a.id && have.has(a.id)) {
      const { error } = await admin.from("product_addons").update(row).eq("id", a.id).eq("product_id", productId);
      if (error) return `Product saved, but add-on "${a.title}" failed to save.`;
      keep.add(a.id);
    } else {
      const { data, error } = await admin.from("product_addons").insert(row).select("id").single();
      if (error || !data) return `Product saved, but add-on "${a.title}" failed to save.`;
      keep.add(data.id);
    }
  }
  const drop = [...have].filter((id) => !keep.has(id));
  if (drop.length) {
    const { error } = await admin.from("product_addons").delete().in("id", drop).eq("product_id", productId);
    if (error) return "Product saved, but removed add-ons could not be deleted.";
  }
  return null;
}

const LICENSE_TYPES = ["ownership", "resell_plus", "resell_rights", "revenue_share"];

type LegalPayload = {
  tos?: string;
  licenseTypes?: string[];
  revenueSharePct?: number | null;
  revenueSharePaymentPlatform?: string;
  revenueSharePaymentLink?: string;
  proofFiles?: string[];
  devProofFiles?: string[];
  contacts?: { label: string; value: string }[];
  licenseCost?: number;
  licenseCostCurrency?: "usd" | "robux";
  licensePurchasedAt?: string | null;
  minRegularUsd?: number;
  minRegularRobux?: number;
  minSaleUsd?: number;
  minSaleRobux?: number;
  maxDiscountPct?: number;
  canBeFree?: boolean;
  disallowSales?: boolean;
};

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
    const id: string | undefined = body.id || undefined;

    // A tab opened before someone else's change still holds the old copy, so only the
    // fields the editor says it changed are taken from it; the rest come from the row
    // on file. Pages that don't send `changed` keep the old full-replace behaviour.
    if (id && Array.isArray(body.changed)) {
      const changed = new Set(body.changed.map(String));
      const [{ data: cur }, { data: curLegal }] = await Promise.all([
        admin.from("products")
          .select("title, platform, price_usd, was_price, robux_price, robux_disabled, cat, subcat, description, long_description, image, gallery, video, test_url, resell_available, resell_price_usd, resell_robux_price, priority, featured, featured_order, is_active, tech, versions")
          .eq("id", id).maybeSingle(),
        admin.from("product_legal").select("*").eq("product_id", id).maybeSingle(),
      ]);
      if (!cur) return json({ ok: false, error: "This product no longer exists." }, 404);
      const onFile: Record<string, unknown> = {
        title: cur.title, platform: cur.platform, price: cur.price_usd, wasPrice: cur.was_price,
        robuxPrice: cur.robux_price, robuxDisabled: cur.robux_disabled, cat: cur.cat, subcat: cur.subcat,
        desc: cur.description, longDesc: cur.long_description, image: cur.image, gallery: cur.gallery,
        video: cur.video, testUrl: cur.test_url, resell: cur.resell_available, resellPrice: cur.resell_price_usd,
        resellRobuxPrice: cur.resell_robux_price, priority: cur.priority, featured: cur.featured,
        featuredOrder: cur.featured_order, visible: cur.is_active, tech: cur.tech, versions: cur.versions,
      };
      for (const k of Object.keys(onFile)) if (!changed.has(k)) body[k] = onFile[k];
      if (curLegal && Array.isArray(body.legalChanged)) {
        const sent = body.legal && typeof body.legal === "object" ? body.legal : {};
        const merged: Record<string, unknown> = {
          tos: curLegal.tos, licenseTypes: curLegal.license_types, revenueSharePct: curLegal.revenue_share_pct,
          revenueSharePaymentPlatform: curLegal.revenue_share_payment_platform, revenueSharePaymentLink: curLegal.revenue_share_payment_link,
          proofFiles: curLegal.proof_files, devProofFiles: curLegal.dev_proof_files, contacts: curLegal.contacts,
          licenseCost: curLegal.license_cost, licenseCostCurrency: curLegal.license_cost_currency, licensePurchasedAt: curLegal.license_purchased_at,
          minRegularUsd: curLegal.min_regular_usd, minRegularRobux: curLegal.min_regular_robux, minSaleUsd: curLegal.min_sale_usd,
          minSaleRobux: curLegal.min_sale_robux, maxDiscountPct: curLegal.max_discount_pct, canBeFree: curLegal.can_be_free,
          disallowSales: curLegal.disallow_sales,
        };
        for (const k of body.legalChanged.map(String)) if (k in merged && k in sent) merged[k] = sent[k];
        body.legal = merged;
      }
    }

    const title = String(body.title || "").trim();
    if (!title) return json({ ok: false, error: "Title is required." }, 400);

    // License type + revenue share terms (validated before anything is saved). The revenue
    // share fields are only kept while the type is revenue_share, so a product that switches
    // to another type never leaves stale payout data behind for the future tracker to read.
    const legalIn: LegalPayload = body.legal && typeof body.legal === "object" ? body.legal : {};
    const licenseTypes = Array.isArray(legalIn.licenseTypes)
      ? [...new Set(legalIn.licenseTypes.map(String).filter((t) => LICENSE_TYPES.includes(t)))]
      : [];
    const isRevShare = licenseTypes.includes("revenue_share");
    const revSharePct = isRevShare ? Math.round(Math.min(100, Math.max(0, Number(legalIn.revenueSharePct) || 0)) * 100) / 100 : null;
    if (isRevShare && !(revSharePct && revSharePct > 0)) {
      return json({ ok: false, error: "Enter the revenue share percentage (more than 0, up to 100)." }, 400);
    }
    // The bar: Resell Rights without Resell+ means we may not sell resell licences (the database
    // refuses it too: products_resell_guard).
    if (body.resell && licenseTypes.includes("resell_rights") && !licenseTypes.includes("resell_plus")) {
      return json({ ok: false, error: "Resell licences can't be sold on a Resell Rights product. Turn them off, or add Resell+ to the license types." }, 400);
    }

    // A legal file row with no stored path can never be opened. The editor used to save
    // rows that were still uploading; refuse any NEW pathless row (rows already on file
    // that way are kept until the admin removes them).
    if (Array.isArray(legalIn.proofFiles) || Array.isArray(legalIn.devProofFiles)) {
      const pathless = (list: unknown) => (Array.isArray(list) ? list : [])
        .filter((f) => !f || typeof f !== "object" || !(f as { path?: unknown }).path)
        .map((f) => typeof f === "string" ? f : String((f as { name?: unknown } | null)?.name ?? ""));
      let onFile: string[] = [];
      if (id) {
        const { data: prev } = await admin.from("product_legal").select("proof_files, dev_proof_files").eq("product_id", id).maybeSingle();
        onFile = [...pathless(prev?.proof_files), ...pathless(prev?.dev_proof_files)];
      }
      const fresh = [...pathless(legalIn.proofFiles), ...pathless(legalIn.devProofFiles)].filter((n) => !onFile.includes(n));
      if (fresh.length) {
        return json({ ok: false, error: `${fresh[0]} hasn't finished uploading. Wait for it to finish, or remove it, then save again.` }, 400);
      }
    }

    const platform = body.platform === "Minecraft" ? "Minecraft" : "Roblox";
    const price = Math.max(0, Number(body.price) || 0);
    // Only a real "was" price if it's actually higher than the current one -
    // otherwise this isn't a sale, it's just a number sitting in a field.
    const wasPrice = body.wasPrice != null && Number(body.wasPrice) > price ? Number(body.wasPrice) : null;
    const robuxPrice = body.robuxPrice != null ? Math.max(0, Number(body.robuxPrice) || 0) : 0;

    // Add-ons are validated up front so a bad row never half-saves the product.
    const addonsParsed = parseAddons(body.addons, platform === "Roblox" && !body.robuxDisabled);
    if (!addonsParsed.ok) return json({ ok: false, error: addonsParsed.error }, 400);

    // Every file this save newly points at must really be in storage, so a product can never
    // be saved pointing at a file that isn't there (an interrupted upload, a stale tab).
    // Paths already on file are not re-checked; the daily file check covers those.
    let prevStoragePath: string | null = null;
    {
      const onFile = new Set<string>();
      if (id) {
        const [{ data: pp }, { data: pl }, { data: pa }] = await Promise.all([
          admin.from("products").select("storage_path").eq("id", id).maybeSingle(),
          admin.from("product_legal").select("proof_files, dev_proof_files").eq("product_id", id).maybeSingle(),
          admin.from("product_addons").select("storage_path").eq("product_id", id),
        ]);
        if (pp?.storage_path) onFile.add(pp.storage_path);
        prevStoragePath = pp?.storage_path ?? null;
        for (const f of [...(Array.isArray(pl?.proof_files) ? pl.proof_files : []), ...(Array.isArray(pl?.dev_proof_files) ? pl.dev_proof_files : [])]) {
          if (f && typeof f === "object" && f.path) onFile.add(String(f.path));
        }
        for (const a of pa ?? []) if (a.storage_path) onFile.add(a.storage_path);
      }
      const incoming: { label: string; path: string; download?: boolean }[] = [];
      if (typeof body.storagePath === "string" && body.storagePath && body.storagePath !== "_shared/placeholder.zip") {
        incoming.push({ label: "The product file", path: body.storagePath, download: true });
      }
      for (const f of [...(Array.isArray(legalIn.proofFiles) ? legalIn.proofFiles : []), ...(Array.isArray(legalIn.devProofFiles) ? legalIn.devProofFiles : [])]) {
        const p = f && typeof f === "object" ? (f as { path?: unknown }).path : null;
        if (typeof p === "string" && p) incoming.push({ label: String((f as { name?: unknown }).name || "A legal file"), path: p });
      }
      for (const a of addonsParsed.addons) {
        if (a.storagePath && !a.removeFile) incoming.push({ label: `The "${a.title}" add-on file`, path: a.storagePath, download: true });
      }
      // A buyer's download may only be a product upload (<folder>/files|addons/<id>-<name>,
      // or an unreleased build), never a receipt, a legal paper or any other stored file.
      const DOWNLOAD_PATH_RE = /^(cdn:)?(?:[a-z0-9][a-z0-9._-]*\/(?:files|addons)|unreleased)\/[0-9a-f]{8}-[^/\\]+$/;
      for (const f of incoming) {
        if (f.download && !onFile.has(f.path) && !DOWNLOAD_PATH_RE.test(f.path)) {
          return json({ ok: false, error: `${f.label} is not a product upload. Upload it from the editor, then save.` }, 400);
        }
      }
      for (const f of incoming.filter((x) => !onFile.has(x.path))) {
        const ok = await storedFileExists(admin, f.path);
        if (ok === false) return json({ ok: false, error: `${f.label} is not in storage (the upload did not finish). Upload it again, then save.` }, 400);
        if (ok === null) return json({ ok: false, error: "File storage is not answering, so the files could not be checked. Try saving again in a minute." }, 503);
      }
    }

    // Enforce product_legal against the price an admin is trying to set by
    // hand - the same limits every automatic discount path already
    // respects. Uses the legal values coming in with this save (the editor
    // sends product + legal together), falling back to the row on file.
    {
      const lp = body.legal && typeof body.legal === "object" ? body.legal : null;
      let minRegUsd = 0, minRegRbx = 0, minUsd = 0, maxPct = 0, disallow = false, canFree = true, hasLegal = false;
      if (lp) {
        minRegUsd = Math.max(0, Number(lp.minRegularUsd) || 0);
        minRegRbx = Math.max(0, Number(lp.minRegularRobux) || 0);
        minUsd = Math.max(0, Number(lp.minSaleUsd) || 0);
        maxPct = Math.max(0, Math.min(100, Number(lp.maxDiscountPct) || 0));
        disallow = !!lp.disallowSales;
        canFree = !!lp.canBeFree;
        hasLegal = true;
      } else if (id) {
        const { data: row } = await admin
          .from("product_legal")
          .select("min_regular_usd, min_regular_robux, min_sale_usd, max_discount_pct, disallow_sales, can_be_free")
          .eq("product_id", id)
          .maybeSingle();
        if (row) {
          minRegUsd = Number(row.min_regular_usd) || 0;
          minRegRbx = Number(row.min_regular_robux) || 0;
          minUsd = Number(row.min_sale_usd) || 0;
          maxPct = Number(row.max_discount_pct) || 0;
          disallow = !!row.disallow_sales;
          canFree = !!row.can_be_free;
          hasLegal = true;
        }
      }
      if (hasLegal) {
        const onSale = wasPrice != null && wasPrice > price;
        const errs: string[] = [];
        if (onSale && disallow) errs.push('this product is marked "do not discount"');
        const regularPrice = onSale ? wasPrice! : price;
        if (minRegUsd > 0 && regularPrice > 0 && regularPrice < minRegUsd) errs.push(`the regular USD price is below the $${minRegUsd.toFixed(2)} minimum regular price`);
        if (onSale && minUsd > 0 && price > 0 && price < minUsd) errs.push(`the sale price is below the $${minUsd.toFixed(2)} minimum sale price`);
        if (onSale && maxPct > 0 && (1 - price / wasPrice!) * 100 > maxPct + 0.01) {
          errs.push(`that's a ${Math.round((1 - price / wasPrice!) * 100)}% discount, over the ${maxPct}% maximum`);
        }
        if (!canFree && price <= 0) errs.push("this product isn't allowed to be free");
        if (minRegRbx > 0 && robuxPrice > 0 && robuxPrice < minRegRbx) errs.push(`the Robux price is below the ${minRegRbx} minimum regular price`);
        if (errs.length) return json({ ok: false, error: `Can't save - ${errs.join("; ")}. Adjust the price or the product's Legal settings.` }, 400);
      }
    }

    // Public "try it" link: https on a roblox.com host only, so the FAQ link
    // can never point somewhere unexpected.
    let testUrl: string | null = null;
    if (body.testUrl != null && String(body.testUrl).trim() !== "") {
      try {
        const u = new URL(String(body.testUrl).trim());
        if (u.protocol !== "https:" || !(u.hostname === "roblox.com" || u.hostname.endsWith(".roblox.com"))) throw new Error("bad");
        testUrl = u.toString();
      } catch {
        return json({ ok: false, error: "The Roblox test link must be an https://www.roblox.com/... URL." }, 400);
      }
    }

    const productFields: Record<string, unknown> = {
      title,
      platform,
      page: platform === "Minecraft" ? "/minecraft" : "/shop",
      price_usd: price,
      was_price: wasPrice,
      priority: !!body.priority,
      featured: !!body.featured,
      featured_order: Math.max(0, Number(body.featuredOrder) || 0),
      cat: body.cat != null ? String(body.cat) : null,
      subcat: body.subcat != null
        ? (String(body.subcat).toLowerCase().split(",").map((v) => v.trim()).filter((v) => /^[a-z0-9-]+$/.test(v)).join(",") || null)
        : null,
      description: body.desc != null ? String(body.desc) : "",
      long_description: body.longDesc != null ? String(body.longDesc) : "",
      image: body.image != null ? String(body.image) : null,
      gallery: Array.isArray(body.gallery) ? body.gallery : [],
      video: body.video != null ? String(body.video) : null,
      test_url: testUrl,
      resell_available: !!body.resell,
      resell_price_usd: body.resell && body.resellPrice != null ? Number(body.resellPrice) : null,
      resell_robux_price: !body.robuxDisabled && body.resell && body.resellRobuxPrice != null ? Number(body.resellRobuxPrice) : null,
      robux_disabled: !!body.robuxDisabled,
      robux_price: !body.robuxDisabled && body.robuxPrice != null ? Number(body.robuxPrice) : null,
      is_active: !!body.visible,
      tech: body.tech && typeof body.tech === "object" ? body.tech : {},
    };
    if (Array.isArray(body.versions)) productFields.versions = body.versions;
    if (typeof body.storagePath === "string" && body.storagePath) productFields.storage_path = body.storagePath;

    // deno-lint-ignore no-explicit-any
    let existingProduct: { versions: any[] | null; slug: string; was_price: number | null } | null = null;
    if (id) {
      const { data } = await admin
        .from("products")
        .select("versions, slug, was_price")
        .eq("id", id)
        .maybeSingle();
      existingProduct = data;
    }

    let productId = id;
    if (id) {
      const { data: updated, error: updateErr } = await admin
        .from("products")
        .update(productFields)
        .eq("id", id)
        .select()
        .single();
      if (updateErr || !updated) return json({ ok: false, error: "Could not update product." }, 500);

      // Newly on sale (wasn't before, is now) - not "still on sale" or
      // "price nudged while already on sale", just the actual transition,
      // so editing an already-discounted product doesn't re-notify anyone
      // on every unrelated save.
      const wasOnSaleBefore = !!(existingProduct && Number(existingProduct.was_price) > 0);
      if (!wasOnSaleBefore && wasPrice != null) {
        const { data: wishlisters } = await admin.from("wishlist_items").select("user_id").eq("product_id", id);
        const pct = Math.round((1 - price / wasPrice) * 100);
        for (const w of wishlisters ?? []) {
          await notifyUser(
            admin,
            w.user_id,
            "An item on your wishlist is on sale",
            `${title} is now ${pct}% off.`,
            `/product?id=${existingProduct?.slug ?? id}`,
          );
        }
      }
    } else {
      const slug = await uniqueSlug(admin, slugify(title));
      const { data: created, error: insertErr } = await admin
        .from("products")
        .insert({ ...productFields, slug })
        .select()
        .single();
      if (insertErr || !created) return json({ ok: false, error: "Could not create product." }, 500);
      productId = created.id;
    }

    const legal: LegalPayload = body.legal && typeof body.legal === "object" ? body.legal : {};
    const legalFields = {
      product_id: productId,
      tos: legal.tos != null ? String(legal.tos) : "",
      license_types: licenseTypes,
      revenue_share_pct: revSharePct,
      revenue_share_payment_platform: isRevShare ? String(legal.revenueSharePaymentPlatform || "").trim().slice(0, 60) || null : null,
      revenue_share_payment_link: isRevShare ? String(legal.revenueSharePaymentLink || "").trim().slice(0, 300) || null : null,
      proof_files: Array.isArray(legal.proofFiles) ? legal.proofFiles : [],
      dev_proof_files: Array.isArray(legal.devProofFiles) ? legal.devProofFiles : [],
      contacts: Array.isArray(legal.contacts) ? legal.contacts : [],
      license_cost: Math.max(0, Number(legal.licenseCost) || 0),
      license_cost_currency: legal.licenseCostCurrency === "robux" ? "robux" : "usd",
      license_purchased_at: legal.licensePurchasedAt || null,
      ...(legal.minRegularUsd !== undefined ? { min_regular_usd: Math.max(0, Number(legal.minRegularUsd) || 0) } : {}),
      ...(legal.minRegularRobux !== undefined ? { min_regular_robux: Math.max(0, Number(legal.minRegularRobux) || 0) } : {}),
      min_sale_usd: Math.max(0, Number(legal.minSaleUsd) || 0),
      min_sale_robux: Math.max(0, Number(legal.minSaleRobux) || 0),
      max_discount_pct: Math.max(0, Math.min(100, Number(legal.maxDiscountPct) || 0)),
      can_be_free: !!legal.canBeFree,
      disallow_sales: !!legal.disallowSales,
      updated_at: new Date().toISOString(),
    };
    const { error: legalErr } = await admin.from("product_legal").upsert(legalFields);
    if (legalErr) return json({ ok: false, error: "Product saved, but legal info failed to save." }, 500);

    // Only touch add-ons when the editor sent the list (an older cached admin
    // page that doesn't know about add-ons must never wipe them).
    if (Array.isArray(body.addons) && productId) {
      const addonErr = await syncAddons(admin, productId, addonsParsed.addons);
      if (addonErr) return json({ ok: false, error: addonErr }, 500);
    }

    // Auto-announce: brand-new product launch, or a newly pushed version
    // on an existing one (versions is append-only, so a longer array means
    // a new entry landed at the end).
    if (!id && !!body.visible) {
      const { data: newRow } = await admin.from("products").select("slug").eq("id", productId).single();
      if (newRow?.slug) {
        await autoCreateRelease(admin, {
          productSlug: newRow.slug,
          title: `${title} launches`,
          summary: (productFields.description as string) || `${title} is now available.`,
          kind: "Feature",
        });
      }
    } else if (id && existingProduct && Array.isArray(body.versions)) {
      const oldVersions = existingProduct.versions || [];
      if (body.versions.length > oldVersions.length) {
        const latest = body.versions[body.versions.length - 1];
        await autoCreateRelease(admin, {
          productSlug: existingProduct.slug,
          title: `${title} - ${latest?.version || "update"}`,
          summary: latest?.changelog || `${title} was updated.`,
          kind: "Fix",
          version: latest?.version,
        });
        // Notify everyone who owns this product that a new version landed,
        // unless they've turned product-update notifications off.
        try {
          const { data: ownerItems } = await admin
            .from("order_items")
            .select("orders!inner(user_id, status)")
            .eq("product_slug", existingProduct.slug)
            .eq("orders.status", "paid");
          const ownerIds = [...new Set(
            (ownerItems ?? [])
              .map((r: { orders?: { user_id?: string } }) => r.orders?.user_id)
              .filter((u): u is string => !!u),
          )];
          if (ownerIds.length) {
            const { data: profs } = await admin.from("profiles").select("id, notification_prefs").in("id", ownerIds);
            const prefById = new Map((profs ?? []).map((p: { id: string; notification_prefs: Record<string, unknown> | null }) => [p.id, p.notification_prefs || {}]));
            const changelog = String(latest?.changelog || "").trim();
            const notifBody = (latest?.version ? `${latest.version} - ` : "") + (changelog ? changelog.slice(0, 160) : "A new version is available in your Licenses.");
            for (const uid of ownerIds) {
              const prefs = prefById.get(uid) as Record<string, unknown> | undefined;
              if (prefs && prefs.inAppProductUpdates === false) continue;
              await notifyUser(admin, uid, `${title} was updated`, notifBody, `/product?id=${existingProduct.slug}`);
            }
          }
        } catch (notifyErr) {
          console.error("[admin-upsert-product] owner update notify failed:", notifyErr);
        }
      }
    }

    if (typeof body.storagePath === "string" && body.storagePath && body.storagePath !== prevStoragePath) {
      await staffAudit(admin, userData.user.id, `product ${productId} download set to ${body.storagePath}`);
    }
    return json({ ok: true, id: productId });
  } catch (err) {
    console.error("[admin-upsert-product] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
