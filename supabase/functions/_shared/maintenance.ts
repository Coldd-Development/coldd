// supabase/functions/_shared/maintenance.ts
//
// site-gate.js's maintenance overlay is purely a client-side visual gate -
// it hides the page, it doesn't stop anything. Removing the overlay div in
// DevTools (or just hitting an Edge Function directly, no browser involved
// at all) always went straight through to a fully working checkout,
// maintenance mode or not. This is the actual enforcement point: call it
// from any order-creation function, right after auth resolves the caller,
// and refuse to start a new order while the site is down - unless the
// caller is staff, matching site-gate.js's own admin-bypass behavior.
//
// Pass the caller's user id to also honour the per-user maintenance
// allowlist (site_status.maintenance_allow_user_ids) - the same list
// site-gate.js uses to let specific non-admin accounts through the
// overlay. Callers keep their own separate is_admin staff check.

// deno-lint-ignore no-explicit-any
export async function isSiteInMaintenance(admin: any, userId?: string | null): Promise<boolean> {
  const { data } = await admin
    .from("site_status")
    .select("mode, maintenance_allow_user_ids")
    .eq("id", true)
    .maybeSingle();
  if (data?.mode !== "maintenance") return false;
  if (userId && Array.isArray(data?.maintenance_allow_user_ids) && data.maintenance_allow_user_ids.includes(userId)) {
    return false;
  }
  return true;
}

// A payment provider still on test keys (Stripe sk_test_, PayPal sandbox, RelayPay
// sandbox) marks a fake payment as paid, and a paid order unlocks the real files.
// Until the live keys are in, only staff and allowlisted testers may start such an order.
// deno-lint-ignore no-explicit-any
export async function testPaymentsBlocked(admin: any, userId?: string | null): Promise<boolean> {
  if (!userId) return true;
  const [{ data: profile }, { data: status }] = await Promise.all([
    admin.from("profiles").select("is_admin").eq("id", userId).maybeSingle(),
    admin.from("site_status").select("maintenance_allow_user_ids").eq("id", true).maybeSingle(),
  ]);
  if (profile?.is_admin) return false;
  const allow = status?.maintenance_allow_user_ids;
  return !(Array.isArray(allow) && allow.includes(userId));
}
