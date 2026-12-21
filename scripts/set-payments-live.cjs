#!/usr/bin/env node
// Switches card (Stripe) and PayPal checkout to LIVE payments (real money).
// Run it from anywhere:   node C:\Users\User\coldd\scripts\set-payments-live.cjs
// Only one side:          add --stripe-only or --paypal-only
//
// It asks for each value in turn and reads it from the clipboard (copy it, then press
// Enter), so no key passes through a chat, the screen or the repo:
//   1. Stripe live secret key: dashboard.stripe.com, live mode, Developers > API keys
//      (sk_live_... or a restricted rk_live_...).
//   2. PayPal live Client ID and 3. Secret: developer.paypal.com > Apps & Credentials >
//      Live > your app.
// Each key is checked with Stripe / PayPal before anything is saved. Then it:
//   - makes sure the Stripe account can take live charges;
//   - creates the live Stripe webhook for stripe-webhook with the events it handles (or,
//     when one already exists for that address, asks for its signing secret, because
//     Stripe only shows a secret when the webhook is created);
//   - lists the checkout's Stripe methods (Klarna, Afterpay...) that are not switched on
//     in live mode yet, so those buttons can be fixed before a buyer hits them;
//   - saves STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PAYPAL_CLIENT_ID,
//     PAYPAL_CLIENT_SECRET and PAYPAL_ENV=live as Supabase secrets (a temporary file,
//     deleted straight after), then clears the clipboard.
// After it: the PayPal webhook is registered for live with paypal-webhook {"action":"register"}.
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const readline = require('readline');

const PROJECT_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co';
const STRIPE_HOOK_URL = PROJECT_URL + '/functions/v1/stripe-webhook';
const STRIPE_EVENTS = [
  'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'checkout.session.expired', 'charge.refunded', 'charge.dispute.created',
];
const STRIPE_METHODS = ['link', 'klarna', 'afterpay_clearpay', 'zip', 'mb_way', 'satispay', 'bancontact', 'blik', 'eps', 'p24', 'bizum', 'pay_by_bank', 'pix', 'apple_pay', 'google_pay'];

function readClipboard() {
  if (process.platform === 'win32') return spawnSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8' }).stdout || '';
  if (process.platform === 'darwin') return spawnSync('pbpaste', [], { encoding: 'utf8' }).stdout || '';
  return spawnSync('sh', ['-c', 'xclip -o -selection clipboard 2>/dev/null || wl-paste 2>/dev/null'], { encoding: 'utf8' }).stdout || '';
}
function clearClipboard() {
  if (process.platform === 'win32') spawnSync('powershell', ['-NoProfile', '-Command', 'Set-Clipboard -Value $null']);
  else if (process.platform === 'darwin') spawnSync('sh', ['-c', 'printf "" | pbcopy']);
}
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((res) => rl.question(q, res));
function stop(msg) { console.error('\n' + msg + '\nNothing was saved.'); rl.close(); process.exit(1); }

async function copied(what, check) {
  for (let i = 0; i < 3; i++) {
    await ask('Copy the ' + what + ', then press Enter... ');
    const v = readClipboard().trim();
    const bad = !v || /\s/.test(v) ? 'The clipboard is empty or has spaces in it.' : check(v);
    if (!bad) return v;
    console.log('  ' + bad + ' Try again.');
  }
  stop('Gave up after 3 tries on the ' + what + '.');
}

async function stripe(key, method, p, form) {
  const res = await fetch('https://api.stripe.com/v1' + p, {
    method,
    headers: { Authorization: 'Bearer ' + key, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function setupStripe() {
  console.log('\n--- Stripe (live) ---');
  const key = await copied('Stripe LIVE secret key (sk_live_... or rk_live_...)', (v) =>
    /^(sk|rk)_test_/.test(v) ? 'That is a TEST key. Switch the Stripe dashboard to live mode and copy the live key.' :
    !/^(sk|rk)_live_/.test(v) ? 'That does not look like a Stripe live secret key.' : null);

  const acct = await stripe(key, 'GET', '/account');
  if (!acct.ok) stop('Stripe did not accept the key (HTTP ' + acct.status + ': ' + ((acct.data.error || {}).message || 'unknown') + ').');
  if (!acct.data.charges_enabled) stop('Stripe says this account cannot take live charges yet. Finish activating it in the Stripe dashboard, then run this again.');
  console.log('  Key OK: live charges on (' + (acct.data.country || '?') + ', ' + String(acct.data.default_currency || '?').toUpperCase() + ').');

  const hooks = await stripe(key, 'GET', '/webhook_endpoints?limit=100');
  if (!hooks.ok) stop('Could not read the Stripe webhooks (HTTP ' + hooks.status + '). A restricted key needs Webhook Endpoints: write.');
  const existing = (hooks.data.data || []).find((h) => h.url === STRIPE_HOOK_URL);
  let secret;
  if (existing) {
    const missing = STRIPE_EVENTS.filter((e) => !(existing.enabled_events || []).includes(e) && !(existing.enabled_events || []).includes('*'));
    if (missing.length || existing.status !== 'enabled') {
      const form = { disabled: 'false' };
      [...new Set([...(existing.enabled_events || []), ...STRIPE_EVENTS])].forEach((e, i) => { form['enabled_events[' + i + ']'] = e; });
      const up = await stripe(key, 'POST', '/webhook_endpoints/' + existing.id, form);
      if (!up.ok) stop('Could not update the existing live webhook (HTTP ' + up.status + ').');
      console.log('  Existing live webhook updated (events added: ' + (missing.join(', ') || 'none') + ').');
    } else {
      console.log('  A live webhook for stripe-webhook already exists.');
    }
    console.log('  Stripe only shows its signing secret in the dashboard: Developers > Webhooks > that endpoint > Signing secret > Reveal.');
    secret = await copied('webhook signing secret (whsec_...)', (v) => /^whsec_/.test(v) ? null : 'That does not look like a webhook signing secret.');
  } else {
    const form = { url: STRIPE_HOOK_URL, description: 'coldd.dev checkout (stripe-webhook)' };
    STRIPE_EVENTS.forEach((e, i) => { form['enabled_events[' + i + ']'] = e; });
    const made = await stripe(key, 'POST', '/webhook_endpoints', form);
    if (!made.ok || !made.data.secret) stop('Could not create the live webhook (HTTP ' + made.status + ': ' + ((made.data.error || {}).message || 'unknown') + ').');
    secret = made.data.secret;
    console.log('  Live webhook created for stripe-webhook (' + STRIPE_EVENTS.length + ' events).');
  }

  const cfg = await stripe(key, 'GET', '/payment_method_configurations?limit=20');
  if (cfg.ok) {
    const def = (cfg.data.data || []).find((c) => c.is_default) || (cfg.data.data || [])[0];
    if (def) {
      const off = STRIPE_METHODS.filter((m) => !def[m] || def[m].available !== true);
      if (off.length) console.log('  Not switched on in live mode yet (their checkout buttons will fail until they are): ' + off.join(', ') + '.\n  Turn them on in Stripe > Settings > Payment methods, or tell Claude to hide them.');
      else console.log('  Every checkout payment method is on in live mode.');
    }
  } else {
    console.log('  (Could not read the payment method settings, HTTP ' + cfg.status + '. Check Stripe > Settings > Payment methods by hand.)');
  }
  return { STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: secret };
}

async function setupPaypal() {
  console.log('\n--- PayPal (live) ---');
  const id = await copied('PayPal LIVE Client ID', (v) => v.length < 40 ? 'That looks too short for a PayPal Client ID.' : null);
  const secret = await copied('PayPal LIVE Secret', (v) => v === id ? 'That is the Client ID again: copy the Secret.' : v.length < 40 ? 'That looks too short for a PayPal Secret.' : null);
  const res = await fetch('https://api-m.paypal.com/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    const sandbox = await fetch('https://api-m.sandbox.paypal.com/v1/oauth2/token', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    }).catch(() => null);
    stop(sandbox && sandbox.ok ? 'Those are SANDBOX credentials. Switch developer.paypal.com to Live and copy the live app\'s Client ID and Secret.'
      : 'PayPal live did not accept that Client ID + Secret (HTTP ' + res.status + ').');
  }
  console.log('  Live credentials OK.');
  return { PAYPAL_CLIENT_ID: id, PAYPAL_CLIENT_SECRET: secret, PAYPAL_ENV: 'live' };
}

(async () => {
  const onlyStripe = process.argv.includes('--stripe-only'), onlyPaypal = process.argv.includes('--paypal-only');
  if (!process.stdin.isTTY) stop('Run this in a terminal (it asks you to copy each key in turn).');
  console.log('This switches coldd.dev checkout to LIVE payments: buyers (and testers) will be charged real money.');
  const go = (await ask('Type LIVE to continue: ')).trim();
  if (go !== 'LIVE') stop('Cancelled.');

  const secrets = {};
  if (!onlyPaypal) Object.assign(secrets, await setupStripe());
  if (!onlyStripe) Object.assign(secrets, await setupPaypal());
  rl.close();

  const quote = (v) => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  const file = path.join(os.tmpdir(), 'coldd-pay-' + crypto.randomBytes(6).toString('hex') + '.env');
  let ok = false;
  try {
    fs.writeFileSync(file, Object.entries(secrets).map(([k, v]) => k + '=' + quote(v)).join('\n') + '\n', { mode: 0o600 });
    const win = process.platform === 'win32';
    const r = spawnSync('supabase', ['secrets', 'set', '--project-ref', 'ekinmytmudjwfaqaqswp', '--env-file', win ? '"' + file + '"' : file],
      { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'ignore', 'pipe'], shell: win, encoding: 'utf8' });
    ok = r.status === 0;
    if (!ok) console.error('Supabase CLI could not save the secrets:', (r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' '));
  } finally {
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
  }
  clearClipboard();
  if (!ok) process.exit(1);
  console.log('\nSaved: ' + Object.keys(secrets).join(', ') + '. Clipboard cleared.');
  console.log('Checkout uses them from the next order. Tell Claude it is done so it registers the live PayPal webhook and checks both.');
})();
