#!/usr/bin/env node
// One-time setup of the ClearlyDev sign-in extension (scripts/clearlydev-signin).
// Run it from anywhere:   node C:\Users\User\coldd\scripts\setup-clearlydev-signin.cjs
//
// Makes a random key, saves it as the Supabase secret CLEARLYDEV_SIGNIN_KEY, and writes the
// extension with that key to a folder in your home folder. The key is never printed, and it
// can only be used to send a ClearlyDev sign-in. Running it again replaces the key.
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');

const src = path.join(__dirname, 'clearlydev-signin');
const out = path.join(os.homedir(), 'coldd-clearlydev-signin');
const key = crypto.randomBytes(32).toString('base64url');
const file = path.join(os.tmpdir(), 'coldd-cds-' + crypto.randomBytes(6).toString('hex') + '.env');
const win = process.platform === 'win32';

let r;
try {
  fs.writeFileSync(file, 'CLEARLYDEV_SIGNIN_KEY="' + key + '"\n', { mode: 0o600 });
  r = spawnSync('supabase', ['secrets', 'set', '--project-ref', 'ekinmytmudjwfaqaqswp', '--env-file', win ? '"' + file + '"' : file],
    { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'ignore', 'pipe'], shell: win, encoding: 'utf8' });
} finally {
  try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
}
if (r.status !== 0) {
  console.error('Supabase CLI could not save the key: ' + (r.stderr || '').split('\n').filter(Boolean).slice(-2).join(' '));
  process.exit(1);
}
fs.mkdirSync(out, { recursive: true });
for (const f of ['manifest.json', 'background.js']) fs.copyFileSync(path.join(src, f), path.join(out, f));
fs.writeFileSync(path.join(out, 'config.js'), "const SIGNIN_KEY = '" + key + "';\n", { mode: 0o600 });

console.log('Ready. The extension is in ' + out);
console.log('');
console.log('Add it to the browser you use for ClearlyDev:');
console.log('  1. Open opera://extensions (or chrome://extensions) and turn on Developer mode.');
console.log('  2. Click "Load unpacked" and choose ' + out);
console.log('  3. Sign in at https://dashboard.clearlydev.com. The button shows OK once it is connected.');
