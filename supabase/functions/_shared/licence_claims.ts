// supabase/functions/_shared/licence_claims.ts
//
// Bringing purchases from other marketplaces into a coldd.dev Library (called by claim-account).
// Who a buyer is has to be proven first:
//   Creator Store        the Roblox account linked to this coldd account
//   Parcel               the same, or the Discord account linked to it
//   Payhip, ClearlyDev   the email address used there, with a code sent to it (or this coldd
//                        account's own address, once proven)
//   BuiltByBit           signing in with BuiltByBit (_shared/bbb_licence.ts)
// The matching itself is SQL: licence_sales() and import_licences(), migrations 20261225b and c.
//
//   "licences"             what each proven account bought and what is already in the Library
//   "licences-code"        { email }           emails a 6-digit code
//   "licences-confirm"     { email, code }     proves the address
//   "licences-add"         { termsAccepted }   adds everything found. One agreement to the Terms
//                                              covers all of them but BuiltByBit, now and later
//   "licences-remove"      { account }         forgets a confirmed address or BuiltByBit account.
//                                              Products already added stay
//   "licences-bbb-start"   {}                  the BuiltByBit sign-in address
//   "licences-bbb-finish"  { code, state }     proves the account and adds its licences
//   "licences-test"        { platform, who }   owner only: what that buyer would get. Saves nothing

import { bbbAuthorizeUrl, bbbConfigured, bbbLicences, bbbLicensedProducts, bbbMember, licenceActive } from "./bbb_licence.ts";
import { drainEmailQueue, queueEmail } from "./email_delivery.ts";
import { codeEmailHtml } from "./email_design.ts";
import { clientNet, tooMany } from "./rate_limit.ts";
import { termsAcceptance } from "./terms.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PLACEHOLDER_RE = /@roblox\.coldd\.internal$/i;
const CODE_MINUTES = 10;
const RESEND_SECONDS = 30;
const EMAIL_PLATFORMS = ["payhip", "clearlydev"];

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
type Answer = [Obj, number?];

const fail = (error: string, status = 400, more: Obj = {}): Answer => [{ ok: false, ...more, error }, status];
const cleanEmail = (v: unknown) => String(v || "").trim().toLowerCase();
const emailOk = (e: string) => e.length <= 254 && EMAIL_RE.test(e) && !PLACEHOLDER_RE.test(e);

async function sha256(v: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
function sixDigits(): string {
  const limit = Math.floor(0xffffffff / 1_000_000) * 1_000_000;
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= limit);
  return String(b[0] % 1_000_000).padStart(6, "0");
}
const codeHash = (uid: string, email: string, code: string) => sha256(["licence", uid, email, code].join(":"));

// deno-lint-ignore no-explicit-any
async function saveEmail(admin: any, uid: string, email: string): Promise<boolean> {
  const { error } = await admin.from("licence_accounts").upsert(
    EMAIL_PLATFORMS.map((platform) => ({ platform, account: "email:" + email, user_id: uid, name: email, proven_at: new Date().toISOString() })),
    { onConflict: "platform,account" },
  );
  if (error) console.error("[licence-claims] email not saved:", error.message);
  return !error;
}

// deno-lint-ignore no-explicit-any
async function ownEmail(admin: any, user: Obj): Promise<string> {
  const email = cleanEmail(user.email);
  if (!emailOk(email)) return "";
  const { data } = await admin.rpc("email_proven", { p_user: user.id, p_email: email });
  return data === true ? email : "";
}

// deno-lint-ignore no-explicit-any
async function overview(admin: any, user: Obj): Promise<Answer> {
  const [accounts, roblox, found, consent, me] = await Promise.all([
    admin.from("licence_accounts").select("platform, account, name").eq("user_id", user.id).order("proven_at"),
    admin.from("roblox_accounts").select("roblox_username").eq("user_id", user.id).maybeSingle(),
    admin.rpc("licences_for_user", { p_user: user.id }),
    admin.from("licence_consents").select("user_id").eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
  ]);
  if (accounts.error || roblox.error || found.error || consent.error) {
    console.error("[licence-claims] not read:", (accounts.error || roblox.error || found.error || consent.error).message);
    return fail("Could not load your purchases. Please try again.", 500);
  }
  const discord = (user.identities ?? []).find((i: Obj) => i.provider === "discord")?.identity_data;
  const mine = (accounts.data ?? []) as Obj[];
  const own = cleanEmail(user.email);
  return [{
    ok: true,
    terms: !consent.data,
    roblox: roblox.data ? roblox.data.roblox_username || "Roblox" : null,
    discord: discord ? discord.custom_claims?.global_name || discord.full_name || discord.name || "Discord" : null,
    // Both email marketplaces share one confirmed address.
    emails: [...new Set(mine.filter((a) => a.account.startsWith("email:")).map((a) => a.account.slice(6)))],
    ownEmail: emailOk(own) ? own : null,
    bbbReady: bbbConfigured(),
    bbb: mine.filter((a) => a.platform === "builtbybit").map((a) => ({ account: a.account, name: a.name || a.account.split(":")[1] })),
    owner: me.data?.role === "owner",
    products: (found.data ?? []).map((r: Obj) => ({ platform: r.platform, slug: r.slug, title: r.title, image: r.image, inLibrary: r.in_library })),
  }];
}

// deno-lint-ignore no-explicit-any
async function sendCode(req: Request, admin: any, user: Obj, email: string): Promise<Answer> {
  if (!emailOk(email)) return fail("Enter the email address you used there.");
  if (await ownEmail(admin, user) === email) {
    return await saveEmail(admin, user.id, email) ? await addProven(admin, user, true) : fail("Could not save that address. Please try again.", 500);
  }
  const { data: last } = await admin.from("licence_email_codes").select("sent_at").eq("user_id", user.id).eq("email", email).maybeSingle();
  if (last && Date.now() - new Date(last.sent_at).getTime() < RESEND_SECONDS * 1000) return fail("We just sent a code. Wait a moment before asking for another.", 429);
  const limits = await Promise.all([
    tooMany(admin, "lic-code-u:" + user.id, 8, 3600),
    tooMany(admin, "lic-code-ip:" + clientNet(req), 20, 3600),
    tooMany(admin, "lic-code:" + await sha256(email), 5, 3600),
    tooMany(admin, "lic-code-all", 300, 3600),
  ]);
  if (limits.some(Boolean)) return fail("Too many codes requested. Please try again later.", 429);

  // The answer is the same whether or not the address has bought anything, and the email goes out
  // after it, so this cannot be used to look people up. Staff always get one, to try it.
  const [{ data: bought }, { data: me }] = await Promise.all([
    admin.from("platform_sales").select("id").in("platform", EMAIL_PLATFORMS).eq("buyer_email", email).eq("status", "paid").limit(1),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);
  const code = sixDigits();
  const { error } = await admin.from("licence_email_codes").upsert({
    user_id: user.id, email, code_hash: await codeHash(user.id, email, code), sent_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(), attempts: 0,
  }, { onConflict: "user_id,email" });
  if (error) return fail("Could not send a code right now. Please try again.", 500);
  if (bought?.length || me?.is_admin === true) {
    const send = (async () => {
      const key = "licence-code/" + crypto.randomUUID();
      const queued = await queueEmail(admin, {
        dedupe_key: key, kind: "service", category: "verification_code", recipient: email, subject: "Your coldd verification code",
        html: codeEmailHtml("Confirm your purchase email", "Enter this code on coldd.dev to add the products you bought with this email address to your account.", code, CODE_MINUTES),
      });
      if (!queued.ok) throw new Error(queued.error);
      await drainEmailQueue(admin, key);
    })().catch((err) => console.error("[licence-claims] code not sent:", (err as Error).message));
    // deno-lint-ignore no-explicit-any
    const later = (globalThis as any).EdgeRuntime?.waitUntil;
    // deno-lint-ignore no-explicit-any
    if (later) (globalThis as any).EdgeRuntime.waitUntil(send); else await send;
  }
  return [{ ok: true, sent: true }];
}

// After an account is proven. Someone who agreed to the Terms before gets the products at once.
// deno-lint-ignore no-explicit-any
async function addProven(admin: any, user: Obj, proven = false): Promise<Answer> {
  const { data: added, error } = await admin.rpc("add_licences_for_user", { p_user: user.id });
  if (error) console.error("[licence-claims] not added:", error.message);
  const [now, status] = await overview(admin, user);
  return [{ ...now, proven: proven || undefined, added: Number(added) || 0 }, status];
}

const CODE_ERRORS: Record<string, string> = {
  expired: "That code has expired. Send a new one.",
  tries: "Too many tries. Send a new code.",
  wrong: "That code isn't right. Check the email and try again.",
};

// deno-lint-ignore no-explicit-any
async function confirmCode(req: Request, admin: any, user: Obj, email: string, typed: string): Promise<Answer> {
  if (!emailOk(email) || !/^\d{6}$/.test(typed)) return fail(CODE_ERRORS.wrong);
  if (await tooMany(admin, "lic-try:" + user.id, 30, 3600) || await tooMany(admin, "lic-try-ip:" + clientNet(req), 60, 3600)) return fail("Too many tries. Please try again later.", 429);
  const { data: verdict, error } = await admin.rpc("licence_code_check", { p_user: user.id, p_email: email, p_hash: await codeHash(user.id, email, typed) });
  if (error) return fail("Could not check that code. Please try again.", 500);
  if (verdict !== "ok") return fail(CODE_ERRORS[verdict] || CODE_ERRORS.expired);
  if (!(await saveEmail(admin, user.id, email))) return fail("Could not save that address. Please try again.", 500);
  return await addProven(admin, user);
}

// deno-lint-ignore no-explicit-any
async function removeAccount(admin: any, user: Obj, account: string): Promise<Answer> {
  if (!/^(email|builtbybit):\S+$/.test(account)) return fail("Unknown account.");
  const { error } = await admin.from("licence_accounts").delete().eq("user_id", user.id).eq("account", account.toLowerCase());
  if (error) return fail("Could not remove that account. Please try again.", 500);
  return await overview(admin, user);
}

// deno-lint-ignore no-explicit-any
async function addAll(admin: any, user: Obj, body: Obj): Promise<Answer> {
  const { data: consent, error: readErr } = await admin.from("licence_consents").select("accepted").eq("user_id", user.id).maybeSingle();
  if (readErr) return fail("Could not add your products. Please try again.", 500);
  if (!consent) {
    const now = termsAcceptance({ termsAccepted: body.termsAccepted });
    if (!now) return fail("Agree to the Terms of Service to add your products.", 403, { code: "terms" });
    const { error } = await admin.from("licence_consents").insert({ user_id: user.id, accepted: { at: now.at, terms: now.terms } });
    if (error && error.code !== "23505") return fail("Could not add your products. Please try again.", 500);
  }
  const own = await ownEmail(admin, user);
  if (own) await saveEmail(admin, user.id, own);
  const { data: added, error } = await admin.rpc("add_licences_for_user", { p_user: user.id });
  if (error) {
    console.error("[licence-claims] not added:", error.message);
    return fail("Could not add your products. Please try again.", 500);
  }
  const [now, status] = await overview(admin, user);
  return [{ ...now, added: Number(added) || 0 }, status];
}

// deno-lint-ignore no-explicit-any
async function bbbFinish(admin: any, user: Obj, body: Obj): Promise<Answer> {
  const member = await bbbMember(user.id, String(body.code || "").slice(0, 2000), String(body.state || ""));
  if ("error" in member) return fail(member.error, 400);
  const products = await bbbLicensedProducts(admin, member.id);
  if (!products) return fail("BuiltByBit isn't answering right now. Please try again in a minute.", 503);
  const account = "builtbybit:" + member.id, now = new Date().toISOString();
  const { error: saveErr } = await admin.from("licence_accounts").upsert({ platform: "builtbybit", account, user_id: user.id, name: member.name || null, proven_at: now, checked_at: now }, { onConflict: "platform,account" });
  if (saveErr) return fail("Could not save your BuiltByBit account. Please try again.", 500);
  const { data: rows, error } = await admin.rpc("import_licences", { p_user: user.id, p_platform: "builtbybit", p_account: account, p_held: products });
  if (error) {
    console.error("[licence-claims] BuiltByBit not added:", error.message);
    return fail("Could not add your products. Please try again.", 500);
  }
  const [out, status] = await overview(admin, user);
  return [{ ...out, member: member.name, added: (rows ?? []).filter((r: Obj) => r.added).length }, status];
}

// deno-lint-ignore no-explicit-any
async function testAs(admin: any, body: Obj): Promise<Answer> {
  const platform = String(body.platform || ""), who = String(body.who || "").trim();
  let account = "";
  if (platform === "creatorstore" || platform === "parcel") {
    let id = /^\d{1,20}$/.test(who) ? who : "";
    if (!id && /^\w{3,20}$/.test(who)) {
      const res = await fetch("https://users.roblox.com/v1/usernames/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usernames: [who], excludeBannedUsers: false }) });
      id = String((await res.json().catch(() => null))?.data?.[0]?.id || "");
    }
    if (id) account = "roblox:" + id;
  } else if (EMAIL_PLATFORMS.includes(platform)) {
    if (emailOk(cleanEmail(who))) account = "email:" + cleanEmail(who);
  } else if (platform === "builtbybit") {
    let id = /^\d{1,18}$/.test(who) ? who : "";
    if (!id && who) {
      const { data } = await admin.from("bbb2_purchases").select("buyer_id").ilike("buyer_name", who.replace(/[\\%_]/g, "\\$&")).order("created_at", { ascending: false }).limit(1);
      id = String(data?.[0]?.buyer_id || "");
    }
    if (id) account = "builtbybit:" + id;
  }
  if (!account) return fail("No buyer found by that name.", 404);
  const { data, error } = await admin.rpc("licence_sales", { p_platform: platform, p_account: account });
  if (error) return fail("Could not look that buyer up.", 500);
  const products = (data ?? []).map((r: Obj) => ({ id: r.product_id, platform, slug: r.slug, title: r.title, image: r.image, inLibrary: false }));
  if (platform !== "builtbybit") return [{ ok: true, products }];
  const id = account.split(":")[1];
  const all = await bbbLicences(admin, id);
  if (!all) return [{ ok: true, products, live: null }];
  const { data: matched } = await admin.rpc("licence_bbb_products", { p_resources: all.filter((l) => licenceActive(l)).map((l) => Number(l.content_id)) });
  const live = [...new Set((matched ?? []).map((r: Obj) => String(r.product_id)))];
  return [{
    ok: true, products,
    live: {
      products: live,
      missing: products.filter((p: Obj) => !live.includes(p.id)).map((p: Obj) => p.slug),
      licences: all.map((l) => ({ type: l.content_type, listing: l.content_id, permanent: l.permanent, active: l.active, start: l.start_date, end: l.end_date })),
    },
  }];
}

// Staff only for now (owner, 2026-12-26): set to true to open importing to every buyer, together with
// IMPORT_OPEN in app.js. Parcel downloads don't come through here and stay automatic for everyone.
const OPEN_TO_BUYERS = false;

// user is null only for a scheduled-job call to "licences-test".
// deno-lint-ignore no-explicit-any
export async function licenceClaims(req: Request, admin: any, user: Obj | null, action: string, body: Obj): Promise<Answer> {
  if (action === "licences-test") {
    if (user) {
      const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (me?.role !== "owner") return fail("Not allowed.", 403);
    }
    return await testAs(admin, body);
  }
  if (!user) return fail("Please sign in.", 401);
  if (!OPEN_TO_BUYERS) {
    const { data: me } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (me?.is_admin !== true) return fail("Not allowed.", 403);
  }
  if (await tooMany(admin, "licences:" + user.id, 60, 600)) return fail("Too many tries. Wait a few minutes and try again.", 429);
  if (action === "licences") return await overview(admin, user);
  if (action === "licences-code") return await sendCode(req, admin, user, cleanEmail(body.email));
  if (action === "licences-confirm") return await confirmCode(req, admin, user, cleanEmail(body.email), String(body.code || "").replace(/\s/g, ""));
  if (action === "licences-add") return await addAll(admin, user, body);
  if (action === "licences-remove") return await removeAccount(admin, user, String(body.account || ""));
  if (action === "licences-bbb-start") {
    const url = await bbbAuthorizeUrl(user.id);
    return url ? [{ ok: true, url }] : fail("BuiltByBit sign-in isn't available yet.", 503, { code: "BBB_NOT_CONFIGURED" });
  }
  if (action === "licences-bbb-finish") return await bbbFinish(admin, user, body);
  return fail("Unknown action.");
}
