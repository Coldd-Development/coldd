// A resell licence is valid once we have the holder's contact information, or once
// staff approved in writing that they can go without it (Resell Licence Terms 2.2).
// Both live on the licence's resellers row (one per order_items row).
import { queueEmail } from "./email_delivery.ts";
import { ctaButtonHtml, itemsTableHtml, renderBodyMd, wrapTransactionalEmail } from "./email.ts";
import { emailHeading } from "./email_design.ts";
import { notifyUser } from "./notify.ts";

export const SELLER_PROFILE_PATH = "/dashboard?panel=account&tab=seller";
const SITE_URL = "https://coldd.dev";
const HOUR = 3_600_000;
const GIVE_UP_HOURS = 14 * 24;

export type InfoRow = { order_item_id?: string | null; contact_value?: string | null; email?: string | null; info_waived_at?: string | null; status?: string | null };

export function hasContactInfo(row: InfoRow | null | undefined): boolean {
  return !!row && !!String(row.contact_value || row.email || "").trim();
}

export type LicenceState = "valid" | "approved" | "needs_info" | "inactive";
export function licenceState(row: InfoRow | null | undefined): LicenceState {
  if (row?.status === "inactive") return "inactive";
  if (hasContactInfo(row)) return "valid";
  return row?.info_waived_at ? "approved" : "needs_info";
}

/** Which of these order_items still need contact information. Null when it could not be read. */
// deno-lint-ignore no-explicit-any
export async function itemsMissingInfo(admin: any, itemIds: string[]): Promise<Set<string> | null> {
  if (!itemIds.length) return new Set();
  const { data, error } = await admin.from("resellers").select("order_item_id, contact_value, email, info_waived_at, status").in("order_item_id", itemIds);
  if (error) return null;
  const byItem = new Map<string, InfoRow>((data || []).map((r: InfoRow) => [String(r.order_item_id), r]));
  return new Set(itemIds.filter((id) => licenceState(byItem.get(id)) === "needs_info"));
}

/** The information is in (or was waived), so a reminder still waiting to go out must not. */
// deno-lint-ignore no-explicit-any
export async function stopInfoReminders(admin: any, orderIds: string[]) {
  if (!orderIds.length) return;
  const { error } = await admin.from("email_delivery_queue")
    .update({ status: "suppressed", last_error: "Contact information received" })
    .eq("category", "resell_info").eq("status", "pending").in("order_id", orderIds);
  if (error) console.error("[resell-info] could not stop reminders:", error.message);
}

export function cleanTitle(title: string): string {
  return String(title || "").replace(/\s*\(Resell licen[cs]e\)\s*$/i, "");
}

const STEPS = [
  { hours: 24, subject: (n: number) => n > 1 ? "Your resell licences aren't valid yet" : "Your resell licence isn't valid yet" },
  { hours: 72, subject: (n: number) => n > 1 ? "Reminder: your resell licences aren't valid yet" : "Reminder: your resell licence isn't valid yet" },
  { hours: 168, subject: (n: number) => n > 1 ? "Last reminder: your resell licences aren't valid yet" : "Last reminder: your resell licence isn't valid yet" },
];

export function reminderStep(paidAt: string, now: number) {
  const age = (now - Date.parse(paidAt)) / HOUR;
  if (!(age >= STEPS[0].hours) || age >= GIVE_UP_HOURS) return null;
  return STEPS.filter((s) => age >= s.hours).pop() || null;
}

export function reminderHtml(titles: string[], heading: string): string {
  const many = titles.length > 1;
  const them = many ? "them" : "it", lic = many ? "resell licences" : "resell licence";
  return wrapTransactionalEmail(
    emailHeading(heading) +
      renderBodyMd(
        `We don't have your contact information yet, so your ${lic} for the ${many ? "products" : "product"} below ${many ? "aren't" : "isn't"} valid. ` +
          `Until we have it, you may not sell, advertise or distribute ${them}.\n\n` +
          `Sign in to the account you bought ${them} with and fill in your seller profile. It takes about a minute.`,
      ) +
      itemsTableHtml(titles.map((title) => ({ title }))) +
      ctaButtonHtml(SITE_URL + SELLER_PROFILE_PATH, "Provide contact information") +
      `<p style="margin:24px 0 0;padding:14px 16px;background:#1f2127;border:1px solid #6b5a2c;border-radius:6px;font-size:14px;line-height:1.5;color:#e2e6ec;"><strong style="color:#ffffff;">Keep it up to date.</strong> If you start selling on another platform, add it to your seller profile.<br><br><strong style="color:#ffffff;">Read the full <a href="${SITE_URL}/resell-license" style="color:#ff8079;">Resell Licence Terms</a>.</strong> If you break them, your licence can be revoked with no refund.</p>` +
      `<p style="margin:24px 0 0;font-size:13px;color:#aab2c0;">Can't give us this? Reply to this email. Your licence is only valid without it if we approve that in writing. See § 2.2 of the <a href="${SITE_URL}/resell-license#s2-2" style="color:#ff8079;">Resell Licence Terms</a>.</p>`,
  );
}

type Item = { id: string; title: string; orders: { id: string; user_id: string | null; purchased_by_user_id: string | null; receipt_email: string | null; paid_at: string } };

// 24 hours, 3 days and 1 week after payment, once each per order, only while the
// information is missing. A run that was missed sends the latest one that is due.
// deno-lint-ignore no-explicit-any
export async function runResellInfoReminders(admin: any, now = Date.now()) {
  const { data, error } = await admin.from("order_items")
    .select("id, title, orders!inner(id, user_id, purchased_by_user_id, receipt_email, paid_at, status, is_test, imported_from)")
    .eq("licence", "resell").eq("orders.status", "paid").eq("orders.is_test", false)
    .is("orders.imported_from", null).not("orders.user_id", "is", null)
    .gt("orders.paid_at", new Date(now - GIVE_UP_HOURS * HOUR).toISOString())
    .lte("orders.paid_at", new Date(now - STEPS[0].hours * HOUR).toISOString())
    .limit(500);
  if (error) throw new Error("resell licences: " + error.message);
  const items = (data || []) as Item[];
  const missing = await itemsMissingInfo(admin, items.map((i) => i.id));
  if (!missing) throw new Error("resell licences: seller info could not be read");

  const orders = new Map<string, { order: Item["orders"]; titles: string[] }>();
  for (const it of items) {
    if (!missing.has(it.id)) continue;
    const o = orders.get(it.orders.id) || { order: it.orders, titles: [] };
    o.titles.push(cleanTitle(it.title));
    orders.set(it.orders.id, o);
  }

  let sent = 0, skipped = 0;
  for (const { order, titles } of orders.values()) {
    const step = reminderStep(order.paid_at, now);
    if (!step) continue;
    const mark = { automation_key: "resell_info", dedupe_key: `${order.id}/${step.hours}` };
    const { error: markErr } = await admin.from("email_automation_sends").insert(mark);
    if (markErr) {
      if (markErr.code !== "23505") console.error("[resell-info] could not record a reminder:", markErr.message);
      continue;
    }
    const subject = step.subject(titles.length);
    const to = await reminderAddress(admin, order);
    if (to) {
      const queued = await queueEmail(admin, {
        dedupe_key: `resell-info/${order.id}/${step.hours}`, category: "resell_info", kind: "service", order_id: order.id,
        recipient: to, subject, html: reminderHtml(titles, subject), reply_to: "support@coldd.dev",
      });
      if (!queued.ok) {
        console.error("[resell-info] reminder not queued:", queued.error);
        await admin.from("email_automation_sends").delete().eq("automation_key", mark.automation_key).eq("dedupe_key", mark.dedupe_key);
        continue;
      }
      sent++;
    } else skipped++;
    await notifyUser(admin, order.user_id!, subject, "Give us your contact information in your seller profile before you sell " + (titles.length > 1 ? "these products." : titles[0] + "."), SELLER_PROFILE_PATH);
  }
  return { sent, skipped };
}

// The address the receipt went to. A gift's receipt went to the person who paid, so
// the licence holder is mailed at their own account address, if they proved it is theirs.
// deno-lint-ignore no-explicit-any
async function reminderAddress(admin: any, order: Item["orders"]): Promise<string | null> {
  const gift = !!order.purchased_by_user_id && order.purchased_by_user_id !== order.user_id;
  if (!gift && order.receipt_email) return order.receipt_email;
  const { data } = await admin.auth.admin.getUserById(order.user_id);
  const email = String(data?.user?.email || "");
  if (!email || /\.coldd\.internal$/i.test(email)) return null;
  const { data: proven } = await admin.rpc("email_proven", { p_user: order.user_id, p_email: email });
  return proven === true ? email : null;
}
