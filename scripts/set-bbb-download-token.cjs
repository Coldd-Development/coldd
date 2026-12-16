#!/usr/bin/env node
// Saves a BuiltByBit v2 API key as the Supabase secret BUILTBYBIT_DOWNLOAD_TOKEN, without
// printing it or writing it into the repo. admin-bbb-import (download_link) uses it to pull
// our own listings' files through BuiltByBit's download API, which refuses the older
// "Private" creator key (BUILTBYBIT_API_TOKEN) with "requires the Token authentication type".
//
// 1. On BuiltByBit, open your account's API Credentials page and create an API key with the
//    resource download (discover) permissions ticked. Copy the key.
// 2. From the repo folder run:   node scripts/set-bbb-download-token.cjs
//
// It reads the key from the clipboard, asks BuiltByBit who it belongs to (so a wrong or
// old-style key is caught before anything is saved), saves the secret, then clears the
// clipboard. The temporary file handed to the Supabase CLI is deleted straight after.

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
  const key = (fromPipe ? fs.readFileSync(0, 'utf8') : readClipboard()).trim().replace(/^(token|private)\s+/i, '');
  if (!key || /\s/.test(key) || key.length < 10 || key.length > 500) {
    console.error('No BuiltByBit key on the clipboard. Copy the key from the API Credentials page, then run this again.');
    process.exit(1);
  }

  let who = null, warn = '';
  try {
    const r = await fetch('https://api.builtbybit.com/v2/members/self', { headers: { Authorization: 'Token ' + key, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    const d = await r.json().catch(() => ({}));
    const msg = String((d && d.error && d.error.message) || d.message || '');
    if (/requires the token authentication type/i.test(msg)) {
      console.error('That is an old-style "Private" key, which the download API refuses. Create a new API key on the API Credentials page and copy that one. Nothing was saved.');
      process.exit(1);
    }
    if (r.status === 401) { console.error('BuiltByBit did not accept that key (401). Copy it again. Nothing was saved.'); process.exit(1); }
    if (r.ok) { const m = (d.data && (d.data.member || d.data.self || d.data)) || {}; who = m.username || m.name || null; }
    else warn = 'BuiltByBit answered ' + r.status + (msg ? ' (' + msg + ')' : '') + ' to the account check; saved anyway, the download test will show if the key works.';
  } catch (e) {
    warn = 'Could not reach BuiltByBit to check the key (' + e.message + '); saved anyway.';
  }

  const file = path.join(os.tmpdir(), 'coldd-bbb-' + crypto.randomBytes(6).toString('hex') + '.env');
  let ok = false;
  try {
    fs.writeFileSync(file, 'BUILTBYBIT_DOWNLOAD_TOKEN="' + key.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"\n', { mode: 0o600 });
    const win = process.platform === 'win32';
    const r = spawnSync('supabase', ['secrets', 'set', '--env-file', win ? '"' + file + '"' : file], { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'ignore', 'pipe'], shell: win, encoding: 'utf8' });
    ok = r.status === 0;
    if (!ok) console.error('Supabase CLI could not save the secret:', (r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' '));
  } finally {
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
  }
  if (!ok) process.exit(1);
  if (!fromPipe) clearClipboard();
  console.log('Saved BUILTBYBIT_DOWNLOAD_TOKEN' + (who ? ' for ' + who : '') + '.');
  if (warn) console.log(warn);
  if (!fromPipe) console.log('Clipboard cleared.');
})();
