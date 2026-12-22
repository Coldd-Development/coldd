import { codeEmailHtml } from "../_shared/email_design.ts";
// supabase/functions/password-reset-code/index.ts
//
// Deploy with:
//   supabase functions deploy password-reset-code --no-verify-jwt
//
// Reset-by-code, fully handled here so it does not depend on the Supabase dashboard's
// "Reset password" email template (which sends a link, not a code):
//   send   { email }                       -> emails a 6-character code (always answers ok, so it cannot
//                                             be used to find out which emails have accounts)
//   verify { email, code, newPassword }    -> checks the code, sets the new password
//   sign_in { email, password }            -> password sign-in with attempt limits, returns the session
//   sign_up { email, password, username }  -> account creation with a per-IP limit
// The browser signs in and up through here, never straight at Supabase Auth, whose
// only guard is a loose per-IP one. The service key skips Auth's captcha check, so
// with captcha protection switched on in the dashboard this is the only way in.
// Uses the same SMTP secrets as email-otp. Codes are stored hashed, expire after 10 minutes,
// allow 5 attempts, and a new one cannot be requested within 30 seconds.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { clientNet } from "../_shared/rate_limit.ts";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const EXPIRY_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30;
const SIGNIN_WINDOW_SECONDS = 900;
const SIGNIN_MAX_PER_EMAIL_AND_IP = 5;
const SIGNIN_MAX_PER_EMAIL = 50;
const SIGNIN_MAX_PER_IP = 60;
const TOO_MANY_SIGNINS = "Too many attempts. Try again in 15 minutes or reset your password.";
const ALLOWED_ORIGIN = "https://coldd.dev";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(), "Content-Type": "application/json" } });
}
function generateCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}
async function hashCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// A sign-in is refused when the counter cannot be read: no unlimited guessing.
// deno-lint-ignore no-explicit-any
async function under(admin: any, key: string, max: number, seconds: number): Promise<boolean> {
  const { data, error } = await admin.rpc("check_rate_limit", { p_key: key, p_max: max, p_window_seconds: seconds });
  if (error) console.error("[password-reset-code] limiter failed:", error.message);
  return !error && data === true;
}
function authPost(url: string, serviceKey: string, req: Request, path: string, body: unknown) {
  return fetch(url + "/auth/v1/" + path, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
      "User-Agent": (req.headers.get("user-agent") || "coldd").slice(0, 300),
    },
    body: JSON.stringify(body),
  });
}

function emailHtml(code: string): string { return codeEmailHtml("Reset your password", "Enter this code on the coldd.dev reset page with your new password.", code, EXPIRY_MINUTES); }
function emailText(code: string) {
  return "Reset your password\n\nEnter this code on the coldd reset page. It expires in " + EXPIRY_MINUTES + " minutes.\n\n    " + code +
    "\n\nDidn't request this? You can ignore this email. Never share your password or verification code.\n\nQuestions? support@coldd.dev\ncoldd Development - https://coldd.dev";
}

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

async function sendResetMail(email: string, code: string) {
  const client = new SMTPClient({
    connection: {
      hostname: Deno.env.get("SMTP_HOST")!,
      port: Number(Deno.env.get("SMTP_PORT") ?? "465"),
      tls: true,
      auth: { username: Deno.env.get("SMTP_USER")!, password: Deno.env.get("SMTP_PASSWORD")! },
    },
  });
  try {
    await client.send({
      from: "coldd Development <" + Deno.env.get("SMTP_USER") + ">",
      to: email,
      replyTo: "support@coldd.dev",
      subject: "Reset your coldd password",
      content: emailText(code),
      html: emailHtml(code),
    });
  } finally {
    await client.close();
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders() });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const email = String(body.email || "").trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) return json({ ok: false, error: "Enter a valid email." }, 400);

    if (action === "sign_in") {
      const password = String(body.password || "");
      if (!password || password.length > 200) return json({ ok: false, error: "Invalid email or password." }, 400);
      const who = "signin:" + await hashCode(email);
      const ip = clientNet(req);
      const mine = who + ":" + ip;
      // Counted before the password is checked, so parallel guesses cannot slip past.
      // The narrow limit goes first: refused tries do not use up the account-wide one.
      if (!(await under(admin, mine, SIGNIN_MAX_PER_EMAIL_AND_IP, SIGNIN_WINDOW_SECONDS))) {
        return json({ ok: false, error: TOO_MANY_SIGNINS }, 429);
      }
      const wide = await Promise.all([
        under(admin, "signin-ip:" + ip, SIGNIN_MAX_PER_IP, SIGNIN_WINDOW_SECONDS),
        under(admin, who, SIGNIN_MAX_PER_EMAIL, SIGNIN_WINDOW_SECONDS),
      ]);
      if (wide.includes(false)) return json({ ok: false, error: TOO_MANY_SIGNINS }, 429);

      const res = await authPost(supabaseUrl, serviceKey, req, "token?grant_type=password", { email, password });
      const out = await res.json().catch(() => ({}));
      if (res.status === 429) return json({ ok: false, error: "Sign-in is busy. Please try again in a minute." }, 429);
      if (res.status >= 500) return json({ ok: false, error: "Something went wrong. Please try again." }, 502);
      if (!res.ok || !out.access_token || !out.refresh_token) {
        const unconfirmed = out.error_code === "email_not_confirmed";
        return json({ ok: false, error: unconfirmed ? "Please confirm your email first - check your inbox." : "Invalid email or password." }, 400);
      }
      await admin.from("rate_limits").delete().eq("key", mine);
      return json({ ok: true, access_token: out.access_token, refresh_token: out.refresh_token });
    }

    if (action === "sign_up") {
      const password = String(body.password || "");
      const username = String(body.username || "").trim().slice(0, 60);
      if (password.length < 8 || password.length > 72) return json({ ok: false, error: "Use 8 to 72 characters for your password." }, 400);
      if (!(await under(admin, "signup-ip:" + clientNet(req), 10, 3600))) {
        return json({ ok: false, error: "Too many new accounts from this connection. Please try again later." }, 429);
      }
      const res = await authPost(supabaseUrl, serviceKey, req, "signup", { email, password, data: { username } });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = res.status < 500 && typeof out.msg === "string" ? out.msg : "Something went wrong. Please try again.";
        return json({ ok: false, error: msg }, res.status === 429 ? 429 : res.status < 500 ? 400 : 502);
      }
      return json({ ok: true, access_token: out.access_token || null, refresh_token: out.refresh_token || null });
    }

    if (action === "send") {
      if (/@roblox\.coldd\.internal$/i.test(email)) return json({ ok: true });
      const [{ data: ipOk }, { data: allOk }] = await Promise.all([
        admin.rpc("check_rate_limit", { p_key: "pwreset:" + clientNet(req), p_max: 10, p_window_seconds: 3600 }),
        admin.rpc("check_rate_limit", { p_key: "pwreset:all", p_max: 300, p_window_seconds: 3600 }),
      ]);
      if (ipOk === false || allOk === false) {
        return json({ ok: false, error: "Too many reset requests. Please try again later." }, 429);
      }
      const { data: existing } = await admin.from("password_reset_codes").select("last_sent_at").eq("email", email).maybeSingle();
      if (existing && (Date.now() - new Date(existing.last_sent_at).getTime()) / 1000 < RESEND_COOLDOWN_SECONDS) {
        return json({ ok: false, error: "Please wait a moment before requesting another code." }, 429);
      }
      // Each new code brings 5 fresh guesses and lands in someone's inbox.
      if (!(await under(admin, "pwreset-mail:" + await hashCode(email), 5, 3600))) {
        return json({ ok: false, error: "Too many reset requests. Please try again later." }, 429);
      }
      const { data: userId } = await admin.rpc("auth_user_id_by_email", { p_email: email });
      // Same answer whether or not an account exists, cooldown included: an
      // unknown address gets a dead row so a quick second request also says wait.
      if (!userId) {
        await admin.from("password_reset_codes").upsert({
          email,
          code_hash: await hashCode(crypto.randomUUID()),
          expires_at: new Date().toISOString(),
          attempts: MAX_ATTEMPTS,
          last_sent_at: new Date().toISOString(),
        });
        return json({ ok: true });
      }

      const code = generateCode();
      const { error: upsertErr } = await admin.from("password_reset_codes").upsert({
        email,
        code_hash: await hashCode(code),
        expires_at: new Date(Date.now() + EXPIRY_MINUTES * 60_000).toISOString(),
        attempts: 0,
        last_sent_at: new Date().toISOString(),
      });
      if (upsertErr) return json({ ok: false, error: "Could not create code." }, 500);

      // Sent after the reply: waiting for the mail server made this answer slower for
      // addresses that have an account, which told them apart from the rest.
      const mail = sendResetMail(email, code).catch((e) => console.error("[password-reset-code] mail failed:", e));
      if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(mail);
      return json({ ok: true });
    }

    if (action === "verify") {
      const code = String(body.code || "").trim().toUpperCase();
      const newPassword = String(body.newPassword || "");
      if (code.length < CODE_LENGTH || code.length > 12) return json({ ok: false, error: "Incorrect or expired code." }, 400);
      if (newPassword.length < 8 || newPassword.length > 72) return json({ ok: false, error: "Use 8 to 72 characters for your password." }, 400);

      // Same answer for every address, so it says nothing about which ones have accounts.
      if (!(await under(admin, "pwreset-try:" + clientNet(req), 10, 600))) {
        return json({ ok: false, error: "Too many attempts. Wait 10 minutes, then request a new code." }, 429);
      }

      const { data: row } = await admin.from("password_reset_codes").select("code_hash, expires_at, attempts").eq("email", email).maybeSingle();
      if (!row || new Date(row.expires_at).getTime() < Date.now() || row.attempts >= MAX_ATTEMPTS) {
        return json({ ok: false, error: "Incorrect or expired code." }, 400);
      }
      const { data: mayTry } = await admin.rpc("claim_code_attempt", { p_table: "password_reset_codes", p_email: email, p_max: MAX_ATTEMPTS });
      if (mayTry !== true) return json({ ok: false, error: "Incorrect or expired code." }, 400);
      if (!constantTimeEqual(await hashCode(code), row.code_hash)) {
        return json({ ok: false, error: "Incorrect or expired code." }, 400);
      }
      const { data: userId } = await admin.rpc("auth_user_id_by_email", { p_email: email });
      if (!userId) return json({ ok: false, error: "Incorrect or expired code." }, 400);
      const { data: wasProven } = await admin.rpc("email_proven", { p_user: userId, p_email: email });
      const { data: target } = await admin.auth.admin.getUserById(userId as string);
      const providers = (target?.user?.app_metadata?.providers as string[] | undefined) || [String(target?.user?.app_metadata?.provider || "")];
      const { error: updErr } = await admin.auth.admin.updateUserById(userId as string, { password: newPassword });
      if (updErr) return json({ ok: false, error: "Could not update the password. Try a different one." }, 400);
      // Until now nobody had proven this inbox, so a Roblox link on the account
      // may belong to whoever registered the address first. The inbox owner can
      // link their own Roblox account again.
      if (wasProven !== true && providers.includes("email")) {
        const { error: unlinkErr } = await admin.from("roblox_accounts").delete().eq("user_id", userId);
        if (unlinkErr) console.error("[password-reset-code] roblox unlink failed:", unlinkErr.message);
        // The same goes for a Discord or Google sign-in linked before the inbox
        // was proven, unless that provider verified this same email.
        const { error: idErr } = await admin.rpc("drop_unproven_identities", { p_user: userId, p_email: email });
        if (idErr) console.error("[password-reset-code] identity unlink failed:", idErr.message);
      }
      await admin.from("password_reset_codes").delete().eq("email", email);
      // The new password starts with a clean slate of sign-in attempts.
      await admin.from("rate_limits").delete().like("key", "signin:" + await hashCode(email) + "%");
      // Whoever was signed in to this account before the reset is signed out.
      const { error: revokeErr } = await admin.rpc("revoke_user_sessions", { p_user: userId });
      if (revokeErr) console.error("[password-reset-code] session revoke failed:", revokeErr.message);
      return json({ ok: true });
    }

    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (err) {
    console.error("[password-reset-code] error:", err);
    return json({ ok: false, error: "Server error." }, 500);
  }
});
