#!/usr/bin/env node
// Saves a fresh Roblox .ROBLOSECURITY cookie as a Supabase secret, without ever
// printing it or writing it into the repo.
//
//   ROBLOX_CREATOR_COOKIE   (default)    the owner's main account: Creator Store sales,
//                                         group Robux revenue and Robux order checks
//   ROBLOX_FALLBACK_COOKIE  (--spare)    optional alt in the group, only used when the
//                                         main cookie is rejected
//
// 1. Open a private/incognito window and sign in to roblox.com as that account.
// 2. F12 -> Application (Storage in Firefox) -> Cookies -> https://www.roblox.com,
//    click .ROBLOSECURITY and copy its value.
// 3. Close the private window WITHOUT signing out (signing out kills the cookie).
// 4. From the repo folder run:   node scripts/set-roblox-cookie.cjs
//    (or: node scripts/set-roblox-cookie.cjs --spare)
//
// It reads the cookie from the clipboard, checks with Roblox that it is signed in and
// shows which account it belongs to, saves the secret, then clears the clipboard.
// The temporary file handed to the Supabase CLI is deleted straight after.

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
  const spare = process.argv.includes('--spare');
  const secret = spare ? 'ROBLOX_FALLBACK_COOKIE' : 'ROBLOX_CREATOR_COOKIE';
  const fromPipe = !process.stdin.isTTY;
  const text = (fromPipe ? fs.readFileSync(0, 'utf8') : readClipboard()).trim();

  // The value itself, with or without a ".ROBLOSECURITY=" in front of it.
  const warned = text.match(/_\|WARNING:[^\s"';]+/);
  const bare = text.replace(/^\.?ROBLOSECURITY\s*=\s*/i, '').replace(/;$/, '');
  const cookie = warned ? warned[0] : (!/\s/.test(bare) && bare.length > 100 ? bare : '');
  if (!cookie) {
    console.error('No .ROBLOSECURITY value on the clipboard. Copy the cookie value first, then run this again.');
    process.exit(1);
  }

  let who;
  try {
    const res = await fetch('https://users.roblox.com/v1/users/authenticated', { headers: { Cookie: '.ROBLOSECURITY=' + cookie } });
    if (res.status === 401 || res.status === 403) {
      console.error('Roblox says this cookie is not signed in (HTTP ' + res.status + '). Copy it again from a window that is still signed in.');
      process.exit(1);
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    who = await res.json();
  } catch (e) {
    console.error('Could not check the cookie with Roblox (' + e.message + '). Nothing was saved.');
    process.exit(1);
  }

  const quote = (v) => '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  const file = path.join(os.tmpdir(), 'coldd-roblox-' + crypto.randomBytes(6).toString('hex') + '.env');
  let ok = false;
  try {
    fs.writeFileSync(file, secret + '=' + quote(cookie) + '\n', { mode: 0o600 });
    const win = process.platform === 'win32';
    const r = spawnSync('supabase', ['secrets', 'set', '--env-file', win ? '"' + file + '"' : file], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'ignore', 'pipe'], shell: win, encoding: 'utf8' });
    ok = r.status === 0;
    if (!ok) console.error('Supabase CLI could not save the secret:', (r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' '));
  } finally {
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
  }
  if (!ok) process.exit(1);
  if (!fromPipe) clearClipboard();
  console.log('Saved ' + secret + ' for Roblox account ' + who.name + ' (id ' + who.id + ').');
  if (!fromPipe) console.log('Clipboard cleared.');
  console.log('The Robux revenue sync picks it up within a minute (Creator Store sync within 5) and the admin warning clears.');
})();
