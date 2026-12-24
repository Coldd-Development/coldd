import { queueEmail, drainEmailQueue } from "../_shared/email_delivery.ts";
// supabase/functions/marketing-signup/index.ts
//
// Deploy with:
//   supabase functions deploy marketing-signup --no-verify-jwt
//
// The 10% discount is minted for ONE entry point only: the site-wide
// "get 10% off for your email" popup (source=popup). The signup checkbox
// (source=signup) and the checkout box (source=checkout) are
// consent-only - they record the opt-in and mint no code. Auth is
// optional; a signed-in one also gets profiles.notification_prefs.promotions
// synced so it shows up in their own Notifications settings.
//
// The popup code is only revealed for an email the visitor has shown they
// own (2026-12-02: made-up addresses were collecting codes):
//   - signed in, and the typed email is the account's own email with
//     profiles.email_verified (verified through coldd's emailed code; a
//     Discord, Google or Roblox sign-up alone does not count), or
//   - a 6-digit code emailed to the address (first call, no `verifyCode`)
//     and sent back (second call, `verifyCode`). marketing_email_codes keeps
//     its hash for VERIFY_MINUTES, MAX_ATTEMPTS tries, RESEND_SECONDS apart.
//
// Re-submitting the same email returns the SAME code it already has
// (marketing_optins.discount_code) rather than minting a new one every
// time - otherwise the popup would be a free unlimited-code generator for
// anyone willing to resubmit the form.
//
// The code is also emailed to the address the visitor typed (best-effort
// via Resend - a send failure never fails the signup, since the popup
// already shows the code on screen). A repeat submission re-sends the
// existing code, which doubles as a "resend my code" path.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { clientNet, tooMany } from "../_shared/rate_limit.ts";
import { mintOneTimeCoupon } from "../_shared/discount_codes.ts";
import { escapeHtml, sendSingle, unsubscribeHeaders, wrapCampaignEmail, wrapTransactionalEmail } from "../_shared/email.ts";
import { codeEmailHtml } from "../_shared/email_design.ts";

const ALLOWED_ORIGIN = "https://coldd.dev";
const DISCOUNT_PCT = 10;
const CODE_VALID_DAYS = 14;
const VERIFY_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 30;

function sixDigits(): string {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return String(b[0] % 1_000_000).padStart(6, "0");
}
async function sha256(v: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Emails the discount code to the address the visitor typed. Best-effort:
// a Resend failure (or RESEND_API_KEY not set) must never fail the signup -
// the popup already shows the code on screen, this is just a copy for
// their inbox. `resend` softens the wording for a repeat request.
async function emailWelcomeCode(admin: any, to: string, code: string, resend: boolean): Promise<void> {
  try {
    const intro = resend
      ? "Here's your coldd welcome code again."
      : `Thanks for joining - here's your ${DISCOUNT_PCT}% off coldd welcome code.`;
    const body = `
<p style="margin:0 0 4px;font-size:32px;font-weight:700;color:#ffffff;font-family:Arial,Helvetica,sans-serif;">${DISCOUNT_PCT}% off your order</p>
<p style="margin:0 0 24px;">${intro}</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:24px;">
<tr><td align="center" style="background:#1f2127;border:1px solid #33363f;border-radius:6px;padding:18px;">
<p style="margin:0;font-family:'Courier New',Courier,monospace;font-size:24px;font-weight:700;letter-spacing:3px;color:#ff8079;">${escapeHtml(code)}</p>
</td></tr>
</table>
<p style="margin:0 0 24px;">Enter it at checkout to take ${DISCOUNT_PCT}% off. It works once${resend ? "" : `, and is valid for ${CODE_VALID_DAYS} days`}.</p>
<table cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#e2382f;border-radius:6px;">
<a href="https://coldd.dev/shop" style="display:inline-block;padding:13px 26px;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;font-family:Arial,Helvetica,sans-serif;">Browse the shop</a>
</td></tr></table>
`;
    // Code stays out of the subject - "...code: WELCOME-XYZ" reads as spam;
    // it's in the body where it belongs.
    const deliveryKey = 'welcome/'+crypto.randomUUID();
    const { data: opt } = await admin.from("marketing_optins").select("unsub_token").eq("email", to).maybeSingle();
    const unsubUrl = opt?.unsub_token ? `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-unsubscribe?t=${opt.unsub_token}` : null;
    const result = await queueEmail(admin, { dedupe_key: deliveryKey, kind: 'service', category: 'welcome_code', recipient: to, subject: `Your ${DISCOUNT_PCT}% off coldd code`, html: unsubUrl ? wrapCampaignEmail(body, unsubUrl) : wrapTransactionalEmail(body), headers: unsubUrl ? unsubscribeHeaders(unsubUrl) : null });
    if (!result.ok) throw new Error(result.error);
    await drainEmailQueue(admin, deliveryKey);
  } catch (err) {
    console.error("[marketing-signup] welcome code email failed:", err);
  }
}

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

function validEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const ip = clientNet(req);
    // Two calls per claim now (send the code, then check it), plus a resend or two.
    const { data: allowed, error: rateError } = await admin.rpc('check_rate_limit', { p_key: 'marketing-signup:'+ip, p_max: 12, p_window_seconds: 3600 });
    if (rateError || allowed === false) return json({ ok: false, error: 'Please wait before requesting another code.' }, 429);
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase().slice(0, 254);
    if (!validEmail(email)) return json({ ok: false, error: "Enter a real email address." }, 400);
    // Where the opt-in came from, for the consent record. Defaults to the
    // site popup; the signup form passes 'signup'.
    const source = ["popup", "signup", "checkout"].includes(String(body.source)) ? String(body.source) : "popup";

    // Optional session - only used to sync notification_prefs for a
    // signed-in visitor. A guest claiming a code is completely normal here.
    let userId: string | null = null;
    let userEmail = "";
    const authHeader = req.headers.get("Authorization") ?? "";
    if (authHeader) {
      const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData } = await userClient.auth.getUser();
      if (userData?.user) { userId = userData.user.id; userEmail = String(userData.user.email || "").toLowerCase(); }
    }

    // Sync the signed-in visitor's own Notifications setting so the opt-in
    // is visible and revocable from the account they're in - regardless of
    // where it came from.
    const syncPromotions = async () => {
      if (!userId) return;
      const { data: profile } = await admin.from("profiles").select("notification_prefs").eq("id", userId).maybeSingle();
      const prefs = Object.assign({}, profile?.notification_prefs || {}, { promotions: true });
      await admin.from("profiles").update({ notification_prefs: prefs }).eq("id", userId);
    };

    const { data: existing } = await admin
      .from("marketing_optins").select("discount_code").eq("email", email).maybeSingle();

    // The discount is a POPUP-only incentive. The signup checkbox and the
    // checkout box are consent-only now - they record the opt-in (and
    // resurrect it if the address had unsubscribed) but mint no code.
    // Anyone can call this with any address, so only the signed-in owner of a
    // proven address is added (consent must come from the address holder), and
    // only they learn whether it was already on the list.
    if (source !== "popup") {
      // Email sign-ups are confirmed automatically, so the account's address
      // only counts as theirs once email_proven() says so.
      let ownsEmail = !!userId && userEmail === email;
      if (ownsEmail) {
        const { data: proven } = await admin.rpc("email_proven", { p_user: userId, p_email: email });
        ownsEmail = proven === true;
      }
      if (!ownsEmail) return json({ ok: true, code: null });
      await admin.from("marketing_optins").upsert({
        email,
        user_id: userId,
        source,
        subscribed_at: new Date().toISOString(),
        unsubscribed_at: null,
      });
      await syncPromotions();
      return json({ ok: true, code: null, alreadySubscribed: !!existing });
    }

    // Popup path. First: does this visitor own the email?
    let owned = false;
    if (userId && userEmail === email) {
      const { data: proven } = await admin.rpc("email_proven", { p_user: userId, p_email: email });
      owned = proven === true;
    }
    if (!owned) {
      const typed = String(body.verifyCode || "").replace(/\D/g, "");
      const { data: pending } = await admin.from("marketing_email_codes").select("*").eq("email", email).maybeSingle();
      if (!typed) {
        // Send (or resend) the 6-digit code to the address.
        if (pending && (Date.now() - new Date(pending.sent_at).getTime()) / 1000 < RESEND_SECONDS) {
          return json({ ok: false, needsCode: true, error: "We just sent a code. Wait a moment before asking for another." }, 429);
        }
        // Anyone can type any address here: cap the mail one inbox can be sent, and the total.
        if (await tooMany(admin, "mkt-code:" + await sha256(email), 5, 3600) || await tooMany(admin, "mkt-code-all", 300, 3600)) {
          return json({ ok: false, needsCode: true, error: "Too many codes requested. Please try again later." }, 429);
        }
        const verify = sixDigits();
        const { error: saveErr } = await admin.from("marketing_email_codes").upsert({
          email, code_hash: await sha256(email + ":" + verify), sent_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + VERIFY_MINUTES * 60_000).toISOString(), attempts: 0,
        });
        if (saveErr) return json({ ok: false, error: "Could not send a code right now. Please try again." }, 500);
        const key = "mkt-verify/" + crypto.randomUUID();
        const sent = await queueEmail(admin, {
          dedupe_key: key, kind: "service", category: "verification_code", recipient: email,
          subject: "Your coldd verification code",
          html: codeEmailHtml("Confirm your email", "Enter this code on coldd.dev to get your " + DISCOUNT_PCT + "% off code.", verify, VERIFY_MINUTES),
        });
        if (!sent.ok) return json({ ok: false, error: "Could not send a code to that address. Check it and try again." }, 500);
        await drainEmailQueue(admin, key);
        return json({ ok: true, needsCode: true });
      }
      if (!pending) return json({ ok: false, needsCode: true, error: "That code has expired. Send a new one." });
      if (new Date(pending.expires_at).getTime() < Date.now()) return json({ ok: false, needsCode: true, error: "That code has expired. Send a new one." });
      if (pending.attempts >= MAX_ATTEMPTS) return json({ ok: false, needsCode: true, error: "Too many tries. Send a new code." });
      const { data: mayTry } = await admin.rpc("claim_code_attempt", { p_table: "marketing_email_codes", p_email: email, p_max: MAX_ATTEMPTS });
      if (mayTry !== true) return json({ ok: false, needsCode: true, error: "Too many tries. Send a new code." });
      if ((await sha256(email + ":" + typed)) !== pending.code_hash) {
        return json({ ok: false, needsCode: true, error: "That code is not right. Check the email and try again." });
      }
      await admin.from("marketing_email_codes").delete().eq("email", email);
    }

    // The email is theirs. A repeat claim gets the code it already has
    // rather than a fresh single-use one every time.
    if (existing?.discount_code) {
      await admin.from("marketing_optins").update({ unsubscribed_at: null }).eq("email", email);
      await syncPromotions();
      await emailWelcomeCode(admin, email, existing.discount_code, true);
      return json({ ok: true, code: existing.discount_code, alreadySubscribed: true });
    }

    // One welcome code per inbox (tamper audit 2026-12-20): Gmail dots, +tags
    // and googlemail.com reach the same mailbox, and each alias used to prove
    // itself and get its own code. Asked only after ownership is proven, so
    // nobody learns from this whether another address is on the list.
    const { data: aliasClaimed, error: aliasErr } = await admin.rpc("welcome_code_alias_claimed", { p_email: email });
    if (aliasErr) return json({ ok: false, error: "Could not generate a code right now. Please try again." }, 500);
    if (aliasClaimed === true) return json({ ok: false, error: "This inbox already has a welcome code. Check your email for it." });

    const code = await mintOneTimeCoupon(admin, { prefix: "WELCOME", pct: DISCOUNT_PCT, expiresInDays: CODE_VALID_DAYS });
    if (!code) return json({ ok: false, error: "Could not generate a code right now. Please try again." }, 500);

    await admin.from("marketing_optins").upsert({
      email,
      user_id: userId,
      source,
      subscribed_at: new Date().toISOString(),
      unsubscribed_at: null,
      discount_code: code,
    });

    await syncPromotions();
    await emailWelcomeCode(admin, email, code, false);

    return json({ ok: true, code, alreadySubscribed: false });
  } catch (err) {
    console.error("[marketing-signup] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
