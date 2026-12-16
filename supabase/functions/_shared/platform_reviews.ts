// Reviews left on BuiltByBit, the Roblox Creator Store, Parcel and ClearlyDev, stored in
// public.reviews (admin-bbb-v2-sync, creator-store-sync, the Parcel Discord feed and the
// ClearlyDev dashboard step of sales-mail-poll call this).
//
// Matching uses the admin's sales rules (admin.js matchProduct), against the products on the
// site (is_active): a BuiltByBit listing imported through bbb_imports is that product; else the
// listing name, after product_name_aliases, exact first, then one name's words all inside the
// other with only generic extra words, numbers agreeing. A wrong match is worse than none.
//
// A review with no product on the site yet is published straight away (shown without a product
// link) and marked hidden_reason 'unmatched'; sweepUnmatched runs every sync and links it to its
// product as soon as one with that name is on the site. Every platform works this way since
// 2026-12-13 (BuiltByBit used to drop reviews on listings not in the shop).
// New reviews have admin_reviewed_at null (the admin's "New reviews needing a look" task);
// a backfill passes markSeen so old reviews never raise it.

import { readAll } from "./read_all.ts";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

export type PlatformReview = {
  external_id: string;
  source: "BuiltByBit" | "Creator Store" | "Parcel" | "ClearlyDev";
  listing_name: string;
  // A review of the store itself (no product): never matched to a product, shown
  // only on /reviews with its byline under the name ("ClearlyDev Customer").
  store?: boolean;
  byline?: string | null;
  listing_ref: string;
  bbb_resource_id?: number | null;
  price_usd?: number | null;
  stars: number | null;
  recommended: boolean | null;
  text: string;
  user_name: string | null;
  avatar_url: string | null;
  // Who left it on the platform (Parcel: roblox:<id>), for replacing a reviewer's older review.
  external_author?: string | null;
  reply: string | null;
  reply_at: string | null;
  created_at: string;
};

const untag = (s: unknown) => String(s ?? "").replace(/^\s*(?:\[[^\]]*\]\s*)+/, "");
const nrm = (s: unknown) => untag(s).toLowerCase().replace(/[^a-z0-9]+/g, "");
const STOP = ["the", "a", "an", "and", "of", "for", "with", "roblox", "asset", "assets"];
const SAME: Record<string, string> = { bundle: "pack", bundles: "pack", packs: "pack", kit: "pack" };
const GENERIC = ["pack", "vfx", "template", "templates", "system", "map", "game", "full", "complete", "mega", "set", "collection",
  "model", "models", "animation", "animations", "effect", "effects", "edition", "version", "premium", "ultimate", "hd", "free", "custom", "scripted"];

function words(s: unknown): string[] {
  const out: string[] = [];
  untag(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().split(" ").forEach((w0) => {
    const w = SAME[w0] || w0;
    if (w && !STOP.includes(w) && !out.includes(w)) out.push(w);
  });
  return out;
}
function extraOk(longer: string, shorter: string) {
  const rest = longer.replace(shorter, "");
  if (!/\d/.test(rest)) return true;
  return rest.replace(/\d+/g, "").length >= 4;
}

type Prod = { id: string; n: string; w: string[]; imp: boolean };
export type Matcher = { match: (r: { listing_name: string; bbb_resource_id?: number | null; price_usd?: number | null }) => string | null };

export async function buildMatcher(admin: Obj): Promise<Matcher> {
  // Paged: PostgREST cuts every read at 1,000 rows whatever .limit() asks for.
  const [prodRows, aliasRows, importRows, resRows] = await Promise.all([
    readAll((a, b) => admin.from("products").select("id, title").eq("is_active", true).order("id").range(a, b)),
    readAll((a, b) => admin.from("product_name_aliases").select("alias, canonical, price_usd").order("id").range(a, b)),
    readAll((a, b) => admin.from("bbb_imports").select("resource_id, product_id").order("resource_id").range(a, b)),
    readAll((a, b) => admin.from("bbb2_resources").select("resource_id, title").order("resource_id").range(a, b)),
  ]);
  const active = new Set(prodRows.map((p) => String(p.id)));
  const imported = new Map<number, string>();
  const listingsOf = new Map<string, Set<number>>();
  for (const r of importRows) {
    if (!r.product_id || !active.has(String(r.product_id))) continue;
    imported.set(Number(r.resource_id), String(r.product_id));
    const s = listingsOf.get(String(r.product_id)) ?? new Set<number>();
    s.add(Number(r.resource_id));
    listingsOf.set(String(r.product_id), s);
  }
  const prods: Prod[] = prodRows.map((p) => ({ id: String(p.id), n: nrm(p.title), w: words(p.title), imp: listingsOf.has(String(p.id)) }));
  // BuiltByBit listing titles (as admin.js pmIndex): the product a listing of that name was imported
  // as, whether names it is imported as differ, and whether a listing of that name is not in the shop.
  const listing = new Map<string, { p: string | null; many: boolean; free: boolean }>();
  for (const r of resRows) {
    const n = nrm(r.title);
    if (!n) continue;
    const p = imported.get(Number(r.resource_id)) ?? null;
    const e = listing.get(n) ?? { p: null, many: false, free: false };
    if (!p) e.free = true;
    else if (e.p && e.p !== p) e.many = true;
    else e.p = p;
    listing.set(n, e);
  }
  const alias = new Map<string, { any: string | null; priced: Array<{ price: number; name: string }> }>();
  for (const r of aliasRows) {
    if (!r.alias || !r.canonical) continue;
    const k = nrm(r.alias);
    const e = alias.get(k) ?? { any: null, priced: [] };
    if (r.price_usd != null && Number(r.price_usd) > 0) e.priced.push({ price: Number(r.price_usd), name: String(r.canonical) });
    else e.any = String(r.canonical);
    alias.set(k, e);
  }
  const canon = (t: string, usd?: number | null) => {
    const e = alias.get(nrm(t));
    if (!e) return untag(t);
    if (usd && usd > 0) for (const p of e.priced) if (Math.abs(usd - p.price) <= Math.max(0.5, p.price * 0.1)) return p.name;
    return e.any || untag(t);
  };
  const byName = (title0: string, usd?: number | null): string | null => {
    const title = canon(title0, usd);
    const t = nrm(title);
    if (!t) return null;
    const exact = prods.find((x) => x.n === t);
    if (exact) return exact.id;
    // An imported listing's title is that listing's product, whatever the shop calls it; a listing
    // that is not in the shop never name-matches a product imported from another listing.
    const lst = listing.get(t);
    if (lst && lst.p && !lst.many && !lst.free) return lst.p;
    const lone = !!(lst && !lst.p);
    const tw = words(title);
    if (!tw.length) return null;
    let hit: string | null = null, best = 0, bestLen = 0;
    for (const x of prods) {
      if (!x.w.length || (lone && x.imp)) continue;
      const aInB = tw.every((w) => x.w.includes(w)), bInA = x.w.every((w) => tw.includes(w));
      if (!aInB && !bInA) continue;
      const extra = aInB ? x.w.filter((w) => !tw.includes(w)) : tw.filter((w) => !x.w.includes(w));
      const tail = x.n.length >= 8 && t.length >= 8 && ((t.indexOf(x.n) === 0 && extraOk(t, x.n)) || (x.n.indexOf(t) === 0 && extraOk(x.n, t)));
      const ok = extra.every((w) => (/\d/.test(w) ? tail : GENERIC.includes(w) || tail));
      if (!ok) continue;
      const inter = Math.min(tw.length, x.w.length), score = inter / (tw.length + x.w.length - inter);
      if (score > best || (score === best && x.n.length > bestLen)) { best = score; bestLen = x.n.length; hit = x.id; }
    }
    return hit;
  };
  return {
    match(r) {
      const rid = r.bbb_resource_id ? Number(r.bbb_resource_id) : 0;
      if (rid && imported.has(rid)) return imported.get(rid)!;
      const hit = byName(r.listing_name, r.price_usd);
      // A BuiltByBit review of a listing that is not in the shop never lands on a product imported
      // from ANOTHER listing by name alone ("Steal an Egg Template" is not "Steal an Egg Map
      // Template"); an alias is the owner saying they are the same product.
      if (rid && hit && listingsOf.has(hit) && !listingsOf.get(hit)!.has(rid) && nrm(canon(r.listing_name, r.price_usd)) === nrm(r.listing_name)) return null;
      return hit;
    },
  };
}

// Saves platform reviews by external_id. A new one is published on its product (or hidden as
// unmatched); one already stored gets its text and rating refreshed (the reviewer can edit it)
// but keeps its product, status and any reply, so an admin's own hide or reply is never undone.
export async function savePlatformReviews(admin: Obj, list: PlatformReview[], opts: { markSeen?: boolean; matcher?: Matcher } = {}) {
  const out = { read: list.length, added: 0, updated: 0, matched: 0, unmatched: 0, skipped: 0 };
  if (!list.length) return out;
  const seen = new Set<string>();
  list = list.filter((r) => r.external_id && !seen.has(r.external_id) && seen.add(r.external_id));
  // Reviews an admin deleted for good (review_blocks) are never imported again.
  const blocked = new Set<string>();
  for (let i = 0; i < list.length; i += 200) {
    const { data, error } = await admin.from("review_blocks").select("external_id").in("external_id", list.slice(i, i + 200).map((r) => r.external_id));
    if (error) throw new Error("read review blocks: " + error.message);
    for (const r of (data ?? []) as Obj[]) blocked.add(String(r.external_id));
  }
  if (blocked.size) list = list.filter((r) => !blocked.has(r.external_id));
  const have = new Map<string, Obj>();
  for (let i = 0; i < list.length; i += 200) {
    const { data, error } = await admin.from("reviews").select("id, external_id, text, stars, recommended, reply, user_name, avatar_url")
      .in("external_id", list.slice(i, i + 200).map((r) => r.external_id));
    if (error) throw new Error("read reviews: " + error.message);
    for (const r of (data ?? []) as Obj[]) have.set(String(r.external_id), r);
  }
  const matcher = opts.matcher ?? await buildMatcher(admin);
  const now = new Date().toISOString();
  const inserts: Obj[] = [];
  for (const r of list) {
    const old = have.get(r.external_id);
    if (old) {
      // A reply written on coldd.dev is never replaced: the platform's own reply only fills an
      // empty one.
      const takeReply = !!r.reply && !old.reply;
      const changed = old.text !== r.text || old.stars !== r.stars || old.recommended !== r.recommended || takeReply ||
        old.user_name !== r.user_name || (r.avatar_url && old.avatar_url !== r.avatar_url);
      if (!changed) continue;
      const { error } = await admin.from("reviews").update({
        text: r.text, stars: r.stars, recommended: r.recommended,
        ...(takeReply ? { reply: r.reply, reply_at: r.reply_at ?? now } : {}),
        user_name: r.user_name, ...(r.avatar_url ? { avatar_url: r.avatar_url } : {}),
        ...(r.external_author ? { external_author: r.external_author } : {}), updated_at: now,
      }).eq("id", old.id);
      if (error) throw new Error("update review: " + error.message);
      out.updated++;
      continue;
    }
    const pid = r.store ? null : matcher.match(r);
    if (pid) out.matched++; else if (!r.store) out.unmatched++;
    inserts.push({
      product_id: pid, user_id: null, stars: r.stars, recommended: r.recommended, text: r.text,
      status: "approved", hidden_reason: pid || r.store ? null : "unmatched", byline: r.byline ?? null,
      user_name: r.user_name, avatar_url: r.avatar_url, reply: r.reply, reply_at: r.reply ? (r.reply_at ?? r.created_at) : null,
      created_at: r.created_at, updated_at: now, source: r.source, external_id: r.external_id,
      listing_name: r.listing_name || null, listing_ref: r.listing_ref, auto_imported: true, external_author: r.external_author ?? null,
      admin_reviewed_at: opts.markSeen ? now : null,
    });
  }
  for (let i = 0; i < inserts.length; i += 200) {
    const { error } = await admin.from("reviews").upsert(inserts.slice(i, i + 200), { onConflict: "external_id", ignoreDuplicates: true });
    if (error) throw new Error("save reviews: " + error.message);
  }
  out.added = inserts.length;
  return out;
}

// Links reviews waiting for their product once it is on the site (their shown/hidden state is
// left as it is, so a review an admin hid stays hidden).
export async function sweepUnmatched(admin: Obj, matcher?: Matcher) {
  const data = await readAll((a, b) => admin.from("reviews").select("id, source, listing_name, listing_ref")
    .eq("hidden_reason", "unmatched").order("id").range(a, b)).catch(() => [] as Obj[]);
  if (!data.length) return 0;
  matcher = matcher ?? await buildMatcher(admin);
  let n = 0;
  for (const r of data as Obj[]) {
    const pid = matcher.match({
      listing_name: String(r.listing_name || ""),
      bbb_resource_id: r.source === "BuiltByBit" && /^\d+$/.test(String(r.listing_ref || "")) ? Number(r.listing_ref) : null,
    });
    if (!pid) continue;
    const { error: e } = await admin.from("reviews").update({ product_id: pid, hidden_reason: null, updated_at: new Date().toISOString() })
      .eq("id", r.id).eq("hidden_reason", "unmatched");
    if (!e) n++;
  }
  return n;
}
