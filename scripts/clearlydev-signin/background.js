// Reads only ClearlyDev's session cookie (ory_...) and sends it only to coldd's own
// server. Runs when that cookie changes (a new sign-in), when the browser starts, every 6
// hours, and when the toolbar button is clicked. config.js holds this PC's key and is
// written by scripts/setup-clearlydev-signin.cjs; it is never committed.
importScripts('config.js');

const ENDPOINT = 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/platform-sales-ingest';
const isSession = (c) => /^(__Secure-|__Host-)?ory_(?!.*continuity)/i.test(c.name) && /(^|\.)clearlydev\.com$/.test(c.domain);

async function allCookies() {
  try { return await chrome.cookies.getAll({ domain: 'clearlydev.com', partitionKey: {} }); }
  catch (_) { return await chrome.cookies.getAll({ domain: 'clearlydev.com' }); }
}

// Nothing recognised: the cookie names (never their values) go to coldd's log to show why.
async function reportNames(all) {
  try {
    await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signin-key': SIGNIN_KEY },
      body: JSON.stringify({ clearlydev_signin: '', names: all.map((c) => c.name + '@' + c.domain) }),
    });
  } catch (_) { /* only a hint */ }
}

function badge(text, title) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: text === 'OK' ? '#2e9e5b' : '#d13c3c' });
  chrome.action.setTitle({ title });
}

async function send() {
  const all = await allCookies();
  const cookies = all.filter(isSession);
  if (!cookies.length) { badge('!', 'Sign in to ClearlyDev to keep reviews coming in'); await reportNames(all); return; }
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signin-key': SIGNIN_KEY },
      body: JSON.stringify({ clearlydev_signin: cookies.map((c) => c.name + '=' + c.value).join('; ') }),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) { badge('!', 'coldd: ' + (data.error || 'HTTP ' + res.status)); return; }
    badge('OK', 'ClearlyDev is connected' + (data.expires_at ? ' until ' + new Date(data.expires_at).toLocaleString() : ''));
  } catch (_) {
    badge('!', 'Could not reach coldd, trying again later');
  }
}

chrome.cookies.onChanged.addListener(({ removed, cookie }) => {
  if (!removed && isSession(cookie)) chrome.alarms.create('soon', { delayInMinutes: 0.5 });
});
chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create('regular', { periodInMinutes: 360 }); send(); });
chrome.runtime.onStartup.addListener(() => { chrome.alarms.create('regular', { periodInMinutes: 360 }); send(); });
chrome.alarms.onAlarm.addListener(send);
chrome.action.onClicked.addListener(send);
