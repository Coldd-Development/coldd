// Keeps coldd signed in to ClearlyDev from the owner's browser.
// - Reads only ClearlyDev's session cookie (ory_...) and sends it only to coldd's own server:
//   on a new sign-in, at browser start, every 30 minutes and when the button is clicked.
// - When ClearlyDev has signed the browser out, signs back in with Discord in a background tab.
//   ClearlyDev asks Discord for prompt=none, so nothing is clicked or typed: it works while
//   the browser is signed in to Discord, and otherwise the button shows "!".
// - Reloads itself when the files in its folder have a new version.
// config.js holds this PC's key (written by scripts/setup-clearlydev-signin.cjs, never committed).
importScripts('config.js');

const ENDPOINT = 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/platform-sales-ingest';
const AUTH = 'https://auth.clearlydev.com';
const LOGIN = AUTH + '/self-service/login/browser?return_to=' + encodeURIComponent('https://dashboard.clearlydev.com/');
const RETRY_MS = 25 * 60 * 1000;
const MAX_FAILS = 4;
const TAB_MS = 25000;

const isSession = (c) => /^(__Secure-|__Host-)?ory_(?!.*continuity)/i.test(c.name) && /(^|\.)clearlydev\.com$/.test(c.domain);

function badge(text, title) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: text === 'OK' ? '#2e9e5b' : text === '...' ? '#888888' : '#d13c3c' });
  chrome.action.setTitle({ title });
}

async function allCookies() {
  try { return await chrome.cookies.getAll({ domain: 'clearlydev.com', partitionKey: {} }); }
  catch (_) { return await chrome.cookies.getAll({ domain: 'clearlydev.com' }); }
}

function post(body) {
  return fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-signin-key': SIGNIN_KEY },
    body: JSON.stringify(body),
  });
}

// 'ok', 'signedout' or 'error'
async function send() {
  const all = await allCookies();
  const cookies = all.filter(isSession);
  if (!cookies.length) return 'signedout';
  try {
    const res = await post({ clearlydev_signin: cookies.map((c) => c.name + '=' + c.value).join('; ') });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) return 'signedout';
    if (!data.ok) { badge('!', 'coldd: ' + (data.error || 'HTTP ' + res.status)); return 'error'; }
    await chrome.storage.local.set({ fails: 0 });
    badge('OK', 'ClearlyDev is connected' + (data.expires_at ? ' until ' + new Date(data.expires_at).toLocaleString() : ''));
    return 'ok';
  } catch (_) {
    badge('!', 'Could not reach coldd, trying again later');
    return 'error';
  }
}

const values = (cookies) => cookies.filter(isSession).map((c) => c.name + '=' + c.value).sort().join(';');

async function discordUrl() {
  const flow = await (await fetch(LOGIN, { credentials: 'include', headers: { Accept: 'application/json' } })).json();
  const csrf = flow.ui.nodes.find((n) => n.attributes.name === 'csrf_token').attributes.value;
  const action = new URL(flow.ui.action);
  if (action.origin !== AUTH) throw new Error('unexpected login address');
  const res = await fetch(action.href, {
    method: 'POST', credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ method: 'oidc', provider: 'discord', csrf_token: csrf }),
  });
  const url = new URL((await res.json()).redirect_browser_to);
  const back = new URL(url.searchParams.get('redirect_uri'));
  if (url.origin !== 'https://discord.com' || back.origin !== AUTH || url.searchParams.get('prompt') !== 'none') throw new Error('unexpected Discord address');
  return url.href;
}

async function signIn(manual) {
  const { fails = 0, triedAt = 0 } = await chrome.storage.local.get(['fails', 'triedAt']);
  if (!manual && (fails >= MAX_FAILS || Date.now() - triedAt < RETRY_MS)) {
    badge('!', 'Signed out of ClearlyDev. Click to try signing in again.');
    return false;
  }
  await chrome.storage.local.set({ triedAt: Date.now(), fails: fails + 1 });
  badge('...', 'Signing back in to ClearlyDev with Discord');
  let tab = null;
  try {
    const before = values(await allCookies());
    tab = await chrome.tabs.create({ url: await discordUrl(), active: false });
    for (const end = Date.now() + TAB_MS; Date.now() < end;) {
      await new Promise((r) => setTimeout(r, 1000));
      const now = values(await allCookies());
      if (now && now !== before) return true;
    }
  } catch (e) {
    console.warn('sign-in failed:', e.message);
  } finally {
    if (tab) chrome.tabs.remove(tab.id).catch(() => {});
  }
  badge('!', 'Could not sign in to ClearlyDev by itself. Check this browser is signed in to Discord, then click here.');
  return false;
}

async function newVersion() {
  try {
    const disk = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json();
    return disk.version !== chrome.runtime.getManifest().version;
  } catch (_) { return false; }
}

let running = null;
function check(manual) {
  if (!running) running = (async () => {
    if (await newVersion()) { chrome.runtime.reload(); return; }
    if (await send() === 'signedout' && await signIn(manual)) await send();
  })().finally(() => { running = null; });
  return running;
}

function start() {
  chrome.alarms.create('regular', { periodInMinutes: 30 });
  check(false);
}
chrome.cookies.onChanged.addListener(({ cookie }) => {
  if (isSession(cookie)) chrome.alarms.create('soon', { delayInMinutes: 0.5 });
});
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
chrome.alarms.onAlarm.addListener(() => { check(false); });
chrome.action.onClicked.addListener(() => { check(true); });
