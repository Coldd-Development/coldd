// supabase/functions/_shared/licence_import.ts
//
// Products bought on another marketplace, kept in the buyer's coldd.dev Library. The rules
// (one licence, one account; matched to the real sale) are in import_licence(), migrations
// 20261224e and 20261225b. Callers must already have proven that the marketplace account is the buyer's.

import { bbbHeldProducts } from "./bbb_licence.ts";
import { parcelStillHeld } from "./parcel_licence.ts";
import { termsAcceptance } from "./terms.ts";

export type ImportPlatform = "parcel" | "builtbybit" | "creatorstore" | "payhip" | "clearlydev";

export type ImportTerms = { ok: boolean; accepted: { at: string; terms: string } | null };

// Buyers agree to our Terms before a licence is added here (Terms 1.6(d)), once per product. Every
// import goes through this. BuiltByBit is left out: its own terms cover those sales.
// deno-lint-ignore no-explicit-any
export async function importTerms(admin: any, userId: string, platform: ImportPlatform, productId: string, body: { termsAccepted?: unknown }): Promise<ImportTerms> {
  if (platform === "builtbybit") return { ok: true, accepted: null };
  const { data } = await admin.from("order_items").select("id, orders!inner(id)")
    .eq("product_id", productId).eq("orders.user_id", userId).eq("orders.status", "paid").eq("orders.is_test", false)
    .not("orders.terms_accepted", "is", null).limit(1);
  if (data?.length) return { ok: true, accepted: null };
  // Agreed once for every marketplace on the import page.
  const { data: consent } = await admin.from("licence_consents").select("accepted").eq("user_id", userId).maybeSingle();
  if (consent?.accepted) return { ok: true, accepted: consent.accepted };
  const now = termsAcceptance({ termsAccepted: body.termsAccepted });
  return { ok: !!now, accepted: now && { at: now.at, terms: now.terms } };
}

// Returns the order that holds the licence, or null. Never throws: the buyer still gets the file.
// deno-lint-ignore no-explicit-any
export async function importLicence(admin: any, userId: string, platform: ImportPlatform, account: string, productId: string, terms: ImportTerms): Promise<string | null> {
  if (!terms.ok) return null;
  try {
    const { data, error } = await admin.rpc("import_licence", { p_user: userId, p_platform: platform, p_account: account, p_product: productId });
    if (error) console.error("[licence-import] not added to the Library:", platform, error.message);
    if (error || !data) return null;
    if (terms.accepted) {
      const { error: saveErr } = await admin.from("orders").update({ terms_accepted: terms.accepted }).eq("id", data).not("imported_from", "is", null);
      if (saveErr) console.error("[licence-import] Terms acceptance not saved:", saveErr.message);
    }
    return data;
  } catch (err) {
    console.error("[licence-import] not added to the Library:", platform, err);
    return null;
  }
}

// After a Roblox account is linked or signs in: the Creator Store products it bought join the
// Library, once this person has agreed to the Terms for imports. Never slows the sign-in down.
// deno-lint-ignore no-explicit-any
export function addLicencesInBackground(admin: any, userId: string): Promise<void> {
  const run = Promise.resolve(admin.rpc("add_licences_for_user", { p_user: userId }))
    // deno-lint-ignore no-explicit-any
    .then(({ error }: any) => { if (error) console.error("[licence-import] not added after sign-in:", error.message); })
    .catch((err: unknown) => console.error("[licence-import] not added after sign-in:", err));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(run);
  return run;
}

const MARKET: Record<string, string> = { parcel: "Parcel", builtbybit: "BuiltByBit", creatorstore: "the Creator Store", payhip: "Payhip", clearlydev: "ClearlyDev" };
export const licenceEnded = (from?: string | null) => ({ ok: false, code: "LICENCE_ENDED", error: "This licence has ended on " + (MARKET[String(from)] || "that marketplace") + "." });

type ImportedOrder = { id: string; imported_from?: string | null; import_ref?: string | null; platform_sales?: unknown };

const parcelIds = (refs: string[]) =>
  [...new Set(refs)].map((r) => /^(roblox|discord):(\d{1,21})$/.exec(r)).filter((m) => !!m)
    .map((m) => ({ platform: m![1] as "roblox" | "discord", id: m![2] }));

// Asked on every download from the Library. A licence the marketplace has ended leaves it.
// deno-lint-ignore no-explicit-any
export async function importedStillValid(admin: any, order: ImportedOrder, slug: string, f: typeof fetch = fetch): Promise<boolean> {
  const parts = String(order.import_ref || "").split(":");
  const sale = (Array.isArray(order.platform_sales) ? order.platform_sales[0] : order.platform_sales) as { buyer_ref?: string | null; status?: string | null } | null | undefined;
  let held = true;
  if (order.imported_from === "parcel") {
    held = await parcelStillHeld(slug, parcelIds([parts.slice(1, 3).join(":"), String(sale?.buyer_ref || "")]), f);
  } else if (order.imported_from === "builtbybit") {
    const products = await bbbHeldProducts(admin, parts[2], f);
    held = !products || products.includes(parts[3]);
  } else if (sale?.status === "refunded") {
    held = false;
  }
  if (held) return true;
  const { error } = await admin.from("orders").update({ status: "revoked", refund_reason: "Licence ended on " + (MARKET[String(order.imported_from)] || "a marketplace") })
    .eq("id", order.id).eq("status", "paid").not("imported_from", "is", null);
  if (error) console.error("[licence-import] could not end the licence:", error.message);
  return false;
}
