// The free products the Discord bot posts in the server's forum: { bot: 'free_products', report? }.
// Called by discord_feed.ts once the bot's key is checked. Every link is short-lived.
import { signPrivateDownload } from "./download.ts";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
const LINK_SECONDS = 1800;

async function shortHash(s: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(d.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fileName(title: string, storagePath: string): string {
  const ext = (String(storagePath).split("/").pop() || "").match(/\.[a-z0-9]{1,8}$/i)?.[0].toLowerCase() ?? "";
  const base = title.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return (base || "product") + ext;
}

export async function freeProducts(sb: Obj): Promise<Obj> {
  const { data: rows, error } = await sb.from("products")
    .select("id, slug, title, cat, image, storage_path, created_at")
    .eq("is_active", true).eq("price_usd", 0).order("created_at", { ascending: true }).limit(500);
  if (error) throw new Error("products: " + error.message);
  const { data: legal, error: legalError } = await sb.from("product_legal").select("product_id").eq("can_be_free", false);
  if (legalError) throw new Error("legal: " + legalError.message);
  const blocked = new Set((legal || []).map((l: Obj) => l.product_id));
  const { data: cats, error: catError } = await sb.from("products").select("cat").eq("is_active", true).limit(5000);
  if (catError) throw new Error("categories: " + catError.message);

  const products: Obj[] = [];
  for (const p of rows || []) {
    const path = String(p.storage_path || "");
    if (blocked.has(p.id) || !path || /placeholder/i.test(path) || !/^https:\/\//.test(p.image || "")) continue;
    const name = fileName(p.title, path);
    const file = await signPrivateDownload(sb, path, name, LINK_SECONDS);
    if (!file) continue;
    products.push({
      id: String(p.id), title: p.title, category: p.cat, image: p.image, file, file_name: name,
      page: `https://coldd.dev/product/${p.slug}`,
      version: await shortHash([p.title, p.image, path].join("|")),
    });
  }
  return { products, categories: [...new Set((cats || []).map((c: Obj) => c.cat).filter(Boolean))].sort() };
}
