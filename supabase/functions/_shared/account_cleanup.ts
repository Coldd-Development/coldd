// supabase/functions/_shared/account_cleanup.ts
//
// Everything Privacy Policy section 6.4(a) says goes when an account is deleted and that no
// foreign key takes with it. Used by delete-account (self) and admin-delete-user (staff), so
// both leave the same things behind. A failed step is logged and never blocks the deletion.
//
// Kept on purpose: orders and download records, resell licence records, the staff log and
// marketplace records.

import { cdnEnabled, cdnSignedUrl } from "./cdn.ts";

const AVATAR_EXTS = ["jpg", "jpeg", "png", "webp", "gif"];
const PRIZE_BUCKET = "prize-claims";

// Before the auth user is deleted: these rows are found by its id or email.
// deno-lint-ignore no-explicit-any
export async function clearAccountRows(admin: any, userId: string, email: string | null | undefined): Promise<void> {
  // deno-lint-ignore no-explicit-any
  const step = async (name: string, run: PromiseLike<any>) => {
    try {
      const { error } = await run;
      if (error) console.error(`[account-cleanup] ${name} failed:`, error.message);
    } catch (err) {
      console.error(`[account-cleanup] ${name} failed:`, err);
    }
  };
  await Promise.all([
    step("cart_snapshots", admin.from("cart_snapshots").delete().eq("user_id", userId)),
    step("bundle_deals", admin.from("bundle_deals").delete().eq("user_id", userId)),
    step("marketing_optins", admin.from("marketing_optins").delete().eq("user_id", userId)),
    step("cart_discount_grants", admin.from("cart_discount_grants").delete().eq("user_id", userId)),
    step("referral_order_notices", admin.from("referral_order_notices").delete().eq("referrer_id", userId)),
    step("referral_payouts", admin.from("referral_payouts").delete().eq("user_id", userId).neq("status", "paid")),
    step("orders referred", admin.from("orders").update({ referrer_id: null }).eq("referrer_id", userId)),
    step("payouts reviewed", admin.from("referral_payouts").update({ reviewed_by: null }).eq("reviewed_by", userId)),
    step("client_errors", admin.from("client_errors").update({ user_id: null }).eq("user_id", userId)),
  ]);

  // By email only when this account has proven it owns the address: an auto-confirmed
  // sign-up must not wipe someone else's opt-in or codes.
  if (!email) return;
  const { data: proven } = await admin.rpc("email_proven", { p_user: userId, p_email: email });
  if (proven !== true) return;
  await Promise.all(["marketing_optins", "marketing_email_codes", "email_otps", "password_reset_codes"]
    .map((t) => step(t, admin.from(t).delete().eq("email", email.toLowerCase()))));
}

// After the auth user is gone: the pictures it uploaded.
// deno-lint-ignore no-explicit-any
export async function deleteAccountFiles(admin: any, userId: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return;
  try {
    const { data: files } = await admin.storage.from(PRIZE_BUCKET).list(userId, { limit: 1000 });
    const paths = (files || []).map((f: { name: string }) => `${userId}/${f.name}`);
    if (paths.length) {
      const { error } = await admin.storage.from(PRIZE_BUCKET).remove(paths);
      if (error) console.error("[account-cleanup] prize screenshots failed:", error.message);
    }
  } catch (err) {
    console.error("[account-cleanup] prize screenshots failed:", err);
  }
  const names = AVATAR_EXTS.map((ext) => `avatars/${userId}.${ext}`);
  if (cdnEnabled()) {
    await Promise.all(names.map(async (path) => {
      try {
        await fetch(await cdnSignedUrl("delete", path), { method: "POST" });
      } catch (err) {
        console.error("[account-cleanup] profile picture failed:", err);
      }
    }));
  }
  try {
    await admin.storage.from("product-media").remove(names);
  } catch (err) {
    console.error("[account-cleanup] profile picture failed:", err);
  }
}
