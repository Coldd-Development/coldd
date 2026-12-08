#!/usr/bin/env node
// Saves your ClearlyDev dashboard sign-in as the Supabase secret CLEARLYDEV_COOKIE,
// without printing it or writing it into the repo. The ClearlyDev dashboard sync
// (sales-mail-poll, every 5 minutes) uses it to read reviews, customer messages,
// disputes and copyright cases. ClearlyDev sign-ins last 14 days; the admin's Tasks
// warn 3 days before it runs out.
//
// 1. In your normal browser, open https://dashboard.clearlydev.com (sign in if asked).
// 2. F12 -> Network, reload the page, click a request to api.clearlydev.com
//    (for example "profile"), then under Request Headers copy the value of "cookie".
// 3. From the repo folder run:   node scripts/set-clearlydev-cookie.cjs
// 4. Don't sign out of ClearlyDev in that browser: signing out ends the saved sign-in too.
//
// It reads the cookie from the clipboard, keeps only the sign-in cookie, checks with
// ClearlyDev that it is signed in and when it expires, saves the secret, then clears
// the clipboard. The temporary file handed to the Supabase CLI is deleted straight after.

const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');

function readClipboard() {
  if (process.platform === 'win32') return spawnSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8' }).stdout || '';
  if (process.platform === 'darwin') return spawnSync('pbpaste', [], { encoding: 'utf8' }).stdout || '';
  return spawnSync('sh', ['-c', 'xclip -o -selection clipboard 2>/dev/null || wl-paste 2>/dev/null'], { encoding: 'utf8' }).stdout || '';
}
function clearClipboard() {
  if (process.platform === 'win32') spawnSync('powershell', ['-NoProfile', '-Command', 'Set-Clipboard -Value $null']);
  else if (process.platform === 'darwin') spawnSync('sh', ['-c', 'printf "" | pbcopy']);
}

(async () => {
  const fromPipe = !process.stdin.isTTY;
  const text = (fromPipe ? fs.readFileSync(0, 'utf8') : readClipboard()).trim().replace(/^cookie:\s*/i, '');
  const pairs = text.split(/;\s*/).map((p) => p.trim()).filter((p) => /^[^=\s]+=\S+$/.test(p));
  // The sign-in is an Ory session cookie (ory_...); analytics and Cloudflare cookies are left out.
  const session = pairs.filter((p) => /^ory_/i.test(p));
  const keep = session.length ? session : pairs.filter((p) => !/^(_ga|_gcl|_gid|featurebase|__cf_bm|cf_clearance|_cfuvid)/i.test(p));
  if (!keep.length) {
    console.error('No ClearlyDev cookie on the clipboard. Copy the "cookie" request header from the dashboard first, then run this again.');
    process.exit(1);
  }
  const cookie = keep.join('; ');

  // Checked with curl: ClearlyDev's Cloudflare shows Node's own fetch a bot check. The
  // header goes through a temporary file so the cookie never appears on a command line.
  let who;
  const hdr = path.join(os.tmpdir(), 'coldd-clearlydev-h-' + crypto.randomBytes(6).toString('hex') + '.txt');
  try {
    fs.writeFileSync(hdr, 'Cookie: ' + cookie + '\n', { mode: 0o600 });
    const r = spawnSync('curl', ['-s', '-w', '\n%{http_code}', '-H', '@' + hdr, '-H', 'Accept: application/json', '-H', 'Origin: https://dashboard.clearlydev.com',
      '-A', 'coldd-dashboard-sync/1.0 (+https://coldd.dev)', 'https://auth.clearlydev.com/sessions/whoami'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('curl failed' + (r.error ? ': ' + r.error.message : ''));
    const out = String(r.stdout || ''), cut = out.lastIndexOf('\n');
    const status = Number(out.slice(cut + 1)), body = out.slice(0, cut);
    if (status === 401 || status === 403) {
      console.error('ClearlyDev says this cookie is not signed in (HTTP ' + status + '). Copy it again from a tab that is signed in to the dashboard.');
      process.exit(1);
    }
    if (status !== 200) throw new Error('HTTP ' + status);
    who = JSON.parse(body);
    if (who.active === false) { console.error('That ClearlyDev sign-in is no longer active. Sign in again and copy a fresh cookie.'); process.exit(1); }
  } catch (e) {
    console.error('Could not check the cookie with ClearlyDev (' + e.message + '). Nothing was saved.');
    process.exit(1);
  } finally {
    try { fs.unlinkSync(hdr); } catch (_) { /* already gone */ }
  }

  const quote = (v) => '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  const file = path.join(os.tmpdir(), 'coldd-clearlydev-' + crypto.randomBytes(6).toString('hex') + '.env');
  let ok = false;
  try {
    fs.writeFileSync(file, 'CLEARLYDEV_COOKIE=' + quote(cookie) + '\n', { mode: 0o600 });
    const win = process.platform === 'win32';
    const r = spawnSync('supabase', ['secrets', 'set', '--env-file', win ? '"' + file + '"' : file], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'ignore', 'pipe'], shell: win, encoding: 'utf8' });
    ok = r.status === 0;
    if (!ok) console.error('Supabase CLI could not save the secret:', (r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' '));
  } finally {
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
  }
  if (!ok) process.exit(1);
  if (!fromPipe) clearClipboard();
  const t = (who.identity && who.identity.traits) || {};
  const name = t.username || t.name && (t.name.first || t.name) || t.email || 'your account';
  const exp = who.expires_at ? new Date(who.expires_at) : null;
  console.log('Saved CLEARLYDEV_COOKIE for ' + (typeof name === 'string' ? name : 'your account') + (exp ? ', signed in until ' + exp.toLocaleString() : '') + '.');
  if (!fromPipe) console.log('Clipboard cleared.');
  console.log('The ClearlyDev dashboard sync picks it up within 5 minutes and the admin warning clears.');
})();
