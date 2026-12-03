#!/usr/bin/env node
// Saves the Kraken API key and private key as Supabase secrets (KRAKEN_API_KEY,
// KRAKEN_API_SECRET) for the crypto payout job, without printing them or writing them
// into the repo.
//
//   node scripts/set-kraken-keys.cjs
//
// Paste each key when asked (nothing shows while you paste). The temporary file handed to
// the Supabase CLI is deleted straight after.

const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const readline = require('readline');

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = function (s) { if (!muted) rl.output.write(s); else if (/[\r\n]/.test(s)) rl.output.write('\n'); };
    rl.question(question, (answer) => { rl.close(); resolve(String(answer || '').trim()); });
    muted = true;
  });
}

(async () => {
  if (!process.stdin.isTTY) { console.error('Run this in a terminal so it can ask for the keys.'); process.exit(1); }
  const key = await askHidden('Kraken API Key: ');
  const secret = await askHidden('Kraken Private Key: ');
  if (!key || !secret) { console.error('Both keys are needed. Nothing was saved.'); process.exit(1); }
  const decoded = Buffer.from(secret, 'base64');
  if (!/^[A-Za-z0-9+/=]+$/.test(secret) || decoded.length < 32) {
    console.error('That Private Key does not look right (it is a long string ending in ==). Nothing was saved.');
    process.exit(1);
  }
  if (secret.length < key.length) console.warn('Note: the Private Key is shorter than the API Key. Check they were not pasted the wrong way round.');

  const quote = (v) => '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  const file = path.join(os.tmpdir(), 'coldd-kraken-' + crypto.randomBytes(6).toString('hex') + '.env');
  let ok = false;
  try {
    fs.writeFileSync(file, 'KRAKEN_API_KEY=' + quote(key) + '\nKRAKEN_API_SECRET=' + quote(secret) + '\n', { mode: 0o600 });
    const win = process.platform === 'win32';
    const r = spawnSync('supabase', ['secrets', 'set', '--env-file', win ? '"' + file + '"' : file],
      { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'ignore', 'pipe'], shell: win, encoding: 'utf8' });
    ok = r.status === 0;
    if (!ok) console.error('Supabase CLI could not save the secrets:', (r.stderr || '').split('\n').filter(Boolean).slice(-3).join(' '));
  } finally {
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
  }
  if (!ok) process.exit(1);
  console.log('Saved KRAKEN_API_KEY and KRAKEN_API_SECRET.');
})();
