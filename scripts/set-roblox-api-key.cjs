#!/usr/bin/env node
// Saves a Roblox Open Cloud API key as the ROBLOX_API_KEY Supabase secret (Robux
// checkout's game passes), without ever printing it or writing it into the repo.
//
// Roblox expires a key nobody used for 60 days. The daily roblox-api-key-keepalive
// cron uses it so that does not happen again; until a working key is saved, checkout
// falls back to the group cookie (see passFetch in supabase/functions/_shared/roblox.ts).
//
// 1. create.roblox.com/dashboard/credentials -> API Keys -> "coldd Checkout"
//    -> Regenerate Key (or Create API Key: game-pass read + write, both experiences
//    10584012201 and 6156094414, no IP limit, no expiry date). Copy the key.
// 2. From the repo folder run:   node scripts/set-roblox-api-key.cjs
//
// It reads the key from the clipboard, asks Roblox (api-keys/v1/introspect) that it is
// enabled, not expired and has game-pass write access, saves the secret, then clears
// the clipboard. The temporary file handed to the Supabase CLI is deleted straight after.

const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');

const UNIVERSES = ['6156094414'];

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
  const key = (fromPipe ? fs.readFileSync(0, 'utf8') : readClipboard()).trim();
  if (!key || /\s/.test(key) || key.length < 100) {
    console.error('No API key on the clipboard. Copy the key from Creator Hub first, then run this again.');
    process.exit(1);
  }

  let info;
  try {
    const res = await fetch('https://apis.roblox.com/api-keys/v1/introspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: key }),
    });
    if (!res.ok) {
      console.error('Roblox did not accept this as an API key (HTTP ' + res.status + '). Nothing was saved.');
      process.exit(1);
    }
    info = await res.json();
  } catch (e) {
    console.error('Could not check the key with Roblox (' + e.message + '). Nothing was saved.');
    process.exit(1);
  }
  if (!info.enabled || info.expired) {
    console.error('Roblox says this key is ' + (!info.enabled ? 'disabled' : 'expired') + '. Regenerate it in Creator Hub and copy the new one.');
    process.exit(1);
  }
  const pass = (info.scopes || []).find((s) => s.name === 'game-pass');
  const ops = (pass && pass.operations) || [];
  const missing = UNIVERSES.filter((u) => !(pass && (pass.universeIds || []).includes(u)));
  if (!ops.includes('read') || !ops.includes('write') || missing.length) {
    console.error('This key needs the game-pass scope with read + write on experience ' + UNIVERSES.join(', ') +
      (missing.length ? ' (missing: ' + missing.join(', ') + ')' : '') + '. Add it in Creator Hub, then run this again.');
    process.exit(1);
  }

  const quote = (v) => '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  const file = path.join(os.tmpdir(), 'coldd-roblox-key-' + crypto.randomBytes(6).toString('hex') + '.env');
  let ok = false;
  try {
    fs.writeFileSync(file, 'ROBLOX_API_KEY=' + quote(key) + '\n', { mode: 0o600 });
    const win = process.platform === 'win32';
    const r = spawnSync('supabase', ['secrets', 'set', '--env-file', win ? '"' + file + '"' : file], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'ignore', 'pipe'], shell: win, encoding: 'utf8' });
    ok = r.status === 0;
    if (!ok) console.error('Supabase CLI could not save the secret:', (r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' '));
  } finally {
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
  }
  if (!ok) process.exit(1);
  if (!fromPipe) clearClipboard();
  console.log('Saved ROBLOX_API_KEY ("' + (info.name || 'unnamed') + '", account id ' + info.authorizedUserId + ', game-pass ' + ops.join('+') + ').');
  if (!fromPipe) console.log('Clipboard cleared.');
  console.log('Robux checkout uses it from the next order; the cookie fallback stays as the spare.');
})();
