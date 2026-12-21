#!/usr/bin/env node
// One-time setup of the nightly off-site backup (backups/ in this repo).
// Run it from anywhere:   node C:\Users\User\coldd\scripts\setup-backups.cjs
//
// Before running it, have ready (see backups/RESTORE.md for what is backed up):
//   - an EMPTY private GitHub repo for the job (e.g. Coldd-Development/coldd-backups);
//   - a Backblaze B2 application key for the backup bucket (Read and Write);
//   - a read-only Hetzner Storage Box sub-account (username + password);
//   - optional: a Supabase Storage S3 access key (Project Settings > Storage).
//
// It asks for each value in turn and reads it from the clipboard (copy, then press
// Enter; pasting at the prompt also works and is never shown), checks the
// Backblaze key, gives the read-only database login coldd_backup a random password
// (sent to Supabase as a SCRAM hash), makes the encryption passwords, saves a
// recovery kit file for the owner's password manager, puts the one GitHub secret
// (BACKUP_CONFIG) on the clipboard, then pushes the job to the private repo, which
// starts the first backup. No value is printed, and none passes through Claude.
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const readline = require('readline');

const REPO_DIR = path.join(__dirname, '..');
const TEMPLATE = path.join(REPO_DIR, 'backups');
const PROJECT_REF = 'ekinmytmudjwfaqaqswp';
const win = process.platform === 'win32';

function readClipboard() {
  if (win) return spawnSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8' }).stdout || '';
  if (process.platform === 'darwin') return spawnSync('pbpaste', [], { encoding: 'utf8' }).stdout || '';
  return spawnSync('sh', ['-c', 'xclip -o -selection clipboard 2>/dev/null || wl-paste 2>/dev/null'], { encoding: 'utf8' }).stdout || '';
}
function writeClipboard(text) {
  if (win) return spawnSync('clip', [], { input: text }).status === 0;
  if (process.platform === 'darwin') return spawnSync('pbcopy', [], { input: text }).status === 0;
  return spawnSync('sh', ['-c', 'xclip -selection clipboard 2>/dev/null || wl-copy 2>/dev/null'], { input: text }).status === 0;
}
function clearClipboard() {
  if (win) spawnSync('powershell', ['-NoProfile', '-Command', 'Set-Clipboard -Value $null']);
  else writeClipboard('');
}
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((res) => rl.question(q, (a) => res(a.trim())));
const askHidden = (q) => new Promise((res) => {
  const write = rl._writeToOutput;
  rl._writeToOutput = (str) => { if (str.includes(q) || str === '\r\n' || str === '\n') write.call(rl, str); };
  rl.question(q, (a) => { rl._writeToOutput = write; res(a.trim()); });
});
function stop(msg) { console.error('\n' + msg + '\nNothing more was changed.'); clearClipboard(); rl.close(); process.exit(1); }

const seen = new Set();
async function copied(what, check) {
  for (let i = 0; i < 3; i++) {
    const typed = await askHidden('  Copy the ' + what + ', then press Enter (nothing is shown here)... ');
    const v = typed || readClipboard().trim();
    const bad = !v || /\s/.test(v) ? 'The clipboard is empty or has spaces in it.'
      : seen.has(v) ? 'That is a value you already gave for something else.'
      : check(v);
    if (!bad) { seen.add(v); return v; }
    console.log('  ' + bad + ' Try again.');
  }
  stop('Gave up after 3 tries on the ' + what + '.');
}

function scramHash(password) {
  const salt = crypto.randomBytes(16);
  const salted = crypto.pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  const clientKey = crypto.createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = crypto.createHash('sha256').update(clientKey).digest();
  const serverKey = crypto.createHmac('sha256', salted).update('Server Key').digest();
  return 'SCRAM-SHA-256$4096:' + salt.toString('base64') + '$' + storedKey.toString('base64') + ':' + serverKey.toString('base64');
}
const randomSecret = () => crypto.randomBytes(32).toString('base64url');

function run(cmd, args, opts = {}) {
  const r = win ? spawnSync([cmd, ...args.map((a) => (/[\s"]/.test(a) ? '"' + a.replace(/"/g, '\\"') + '"' : a))].join(' '), { shell: true, encoding: 'utf8', ...opts })
    : spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') };
}

async function githubRepo() {
  console.log('\n--- 1. Private GitHub repo for the job ---');
  for (let i = 0; i < 3; i++) {
    const raw = await ask('  Paste the repo address (e.g. https://github.com/Coldd-Development/coldd-backups): ');
    const m = raw.replace(/\.git$/, '').match(/(?:github\.com[/:])?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/?$/);
    if (!m) { console.log('  That does not look like a GitHub repo address.'); continue; }
    const [owner, name] = [m[1], m[2]];
    if (name.toLowerCase() === 'coldd') { console.log('  That is the public site repo. Use a new, private one.'); continue; }
    const res = await fetch('https://api.github.com/repos/' + owner + '/' + name, { headers: { 'User-Agent': 'coldd-backup-setup' } }).catch(() => null);
    if (res && res.ok) {
      const info = await res.json().catch(() => ({}));
      if (info.private === false) { console.log('  That repo is PUBLIC: anyone could read the job logs. Make it private (Settings > Danger Zone) or use a new private repo.'); continue; }
    }
    return { owner, name, url: 'https://github.com/' + owner + '/' + name };
  }
  stop('No usable repo address.');
}

async function backblaze() {
  console.log('\n--- 2. Backblaze ---');
  const bucket = (await ask('  Bucket name (press Enter for coldd-storage): ')) || 'coldd-storage';
  console.log('  On backblaze.com: Application Keys > Add a New Application Key, bucket ' + bucket + ' only, Read and Write.');
  const keyId = await copied('keyID', (v) => /^[0-9a-f]{12,40}$/i.test(v) ? null : 'That does not look like a Backblaze keyID.');
  const key = await copied('applicationKey', (v) => v.length >= 20 ? null : 'That looks too short for an applicationKey.');
  const auth = await fetch('https://api.backblazeb2.com/b2api/v3/b2_authorize_account', { headers: { Authorization: 'Basic ' + Buffer.from(keyId + ':' + key).toString('base64') } }).catch(() => null);
  if (!auth || !auth.ok) stop('Backblaze did not accept that keyID + applicationKey' + (auth ? ' (HTTP ' + auth.status + ')' : '') + '.');
  const a = await auth.json();
  const api = (a.apiInfo || {}).storageApi || {};
  const allowed = api.allowed || {};
  const caps = allowed.capabilities || [];
  const missing = ['listFiles', 'readFiles', 'writeFiles', 'deleteFiles'].filter((c) => !caps.includes(c));
  if (missing.length) stop('That key is missing ' + missing.join(', ') + '. Make it with "Read and Write" access.');
  const buckets = allowed.buckets;
  if (buckets && !buckets.some((b) => b.name === bucket)) stop('That key is for bucket ' + buckets.map((b) => b.name).join(', ') + ', not ' + bucket + '.');
  if (!buckets) console.log('  Note: this key can reach every bucket. A key for ' + bucket + ' only is safer, but this works.');
  const lb = await fetch(api.apiUrl + '/b2api/v3/b2_list_buckets', { method: 'POST', headers: { Authorization: a.authorizationToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: a.accountId, bucketName: bucket }) }).catch(() => null);
  const lj = lb && lb.ok ? await lb.json().catch(() => ({})) : {};
  const b = (lj.buckets || [])[0];
  const lock = b && b.fileLockConfiguration;
  if (!b) console.log('  Could not read the bucket settings with this key; make sure Object Lock is on for ' + bucket + '.');
  else if (lock && lock.isClientAuthorizedToRead && lock.value && !lock.value.isFileLockEnabled) console.log('  WARNING: Object Lock is OFF on ' + bucket + '. Turn it on (30 days) so a stolen key cannot delete backups.');
  else console.log('  Key OK for bucket ' + bucket + '.');
  return { b2_bucket: bucket, b2_key_id: keyId, b2_key: key };
}

async function storageBox() {
  console.log('\n--- 3. Hetzner Storage Box (read-only sub-account) ---');
  console.log('  Hetzner Console > Storage Box > Sub-accounts > Create: leave the directory empty (whole box),');
  console.log('  tick SSH support, External reachability and Read-only.');
  let user = '';
  for (let i = 0; i < 3 && !/^u\d+(-sub\d+)?$/.test(user); i++) user = await ask('  Sub-account username (like u123456-sub1): ');
  if (!/^u\d+(-sub\d+)?$/.test(user)) stop('That does not look like a Storage Box username.');
  if (!/-sub\d+$/.test(user)) console.log('  Note: that is the MAIN account. A read-only sub-account is safer: the backup job can then never change the live files.');
  const host = (await ask('  Server (press Enter for ' + user + '.your-storagebox.de): ')) || user + '.your-storagebox.de';
  const pass = await copied('sub-account password', (v) => v.length >= 8 ? null : 'That looks too short for the password.');
  return { box_user: user, box_host: host, box_password: pass };
}

async function supabaseStorage() {
  console.log('\n--- 4. Supabase Storage (receipts and older files kept in Supabase) ---');
  const yes = (await ask('  Back these up too? You need an S3 access key from Supabase > Project Settings > Storage. (Y/n): ')).toLowerCase();
  if (yes === 'n' || yes === 'no') return {};
  const endpoint = (await ask('  Endpoint (press Enter for https://' + PROJECT_REF + '.storage.supabase.co/storage/v1/s3): ')) || 'https://' + PROJECT_REF + '.storage.supabase.co/storage/v1/s3';
  const id = await copied('Access key ID', (v) => v.length >= 16 ? null : 'That looks too short for an access key ID.');
  const secret = await copied('Secret access key', (v) => v.length >= 32 ? null : 'That looks too short for a secret access key.');
  return { sb_s3_endpoint: endpoint, sb_s3_key_id: id, sb_s3_secret: secret };
}

function databaseLogin() {
  console.log('\n--- 5. Database login ---');
  const password = randomSecret();
  const file = path.join(REPO_DIR, '.coldd-backup-' + crypto.randomBytes(6).toString('hex') + '.sql');
  let r;
  try {
    fs.writeFileSync(file, "alter role coldd_backup login password '" + scramHash(password) + "';\n", { mode: 0o600 });
    r = run('supabase', ['db', 'query', '--linked', '-f', path.basename(file)], { cwd: REPO_DIR });
  } finally {
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
  }
  if (!r.ok) stop('Supabase CLI could not set the backup login: ' + r.out.split('\n').filter(Boolean).slice(-2).join(' '));
  console.log('  Read-only login coldd_backup is ready.');
  return { db_password: password };
}

// The kit goes in the home folder, not the Desktop: a Desktop is often synced to OneDrive.
function recoveryKit(config, repo) {
  const file = path.join(os.homedir(), 'coldd-backup-recovery-kit.txt');
  const lines = [
    'coldd backup recovery kit (' + new Date().toISOString().slice(0, 10) + ')',
    '',
    'Put this in your password manager, then DELETE this file. Without crypt_password and',
    'crypt_salt the backups can never be decrypted, by anyone, including you.',
    '',
    'Backups: Backblaze B2 bucket ' + config.b2_bucket + ', folder coldd (encrypted with rclone crypt).',
    'Job: ' + repo.url + ' (GitHub secret BACKUP_CONFIG = the JSON below).',
    'How to restore: backups/RESTORE.md in the coldd repo (also in the job repo).',
    '',
    'rclone config create b2 b2 account ' + config.b2_key_id + ' key ' + config.b2_key,
    'rclone config create enc crypt remote b2:' + config.b2_bucket + '/coldd password ' + config.crypt_password + ' password2 ' + config.crypt_salt,
    '',
    'BACKUP_CONFIG:',
    JSON.stringify(config),
    '',
  ];
  fs.writeFileSync(file, lines.join(os.EOL), { mode: 0o600 });
  return file;
}

function pushJob(repo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coldd-backups-'));
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
  fs.copyFileSync(path.join(TEMPLATE, 'nightly-backup.yml'), path.join(dir, '.github', 'workflows', 'nightly-backup.yml'));
  fs.copyFileSync(path.join(TEMPLATE, 'backup.sh'), path.join(dir, 'backup.sh'));
  fs.copyFileSync(path.join(TEMPLATE, 'RESTORE.md'), path.join(dir, 'RESTORE.md'));
  fs.writeFileSync(path.join(dir, '.gitattributes'), '*.sh text eol=lf\n*.yml text eol=lf\n');
  const ident = (k, fallback) => run('git', ['-C', REPO_DIR, 'config', k]).out.trim() || fallback;
  const who = ['-c', 'user.name=' + ident('user.name', 'coldd backup'), '-c', 'user.email=' + ident('user.email', 'backup@coldd.dev')];
  const g = (...args) => run('git', ['-C', dir, ...who, ...args]);
  const remote = repo.url + '.git';
  let r = g('init', '-q', '-b', 'main');
  if (r.ok) r = g('add', '-A');
  if (r.ok) r = g('commit', '-q', '-m', 'Nightly coldd backup job');
  if (!r.ok) return { ok: false, out: r.out };
  r = g('push', '-q', remote, 'main');
  if (!r.ok) {
    const f = g('fetch', '-q', remote, 'main');
    if (f.ok) {
      const m = g('merge', '-q', '--allow-unrelated-histories', '-m', 'Add the backup job', 'FETCH_HEAD');
      if (m.ok) r = g('push', '-q', remote, 'main');
    }
  }
  return r;
}

(async () => {
  if (!process.stdin.isTTY) stop('Run this in a terminal (it asks you to copy each value in turn).');
  if (!fs.existsSync(path.join(TEMPLATE, 'backup.sh'))) stop('backups/backup.sh is missing from the coldd folder. Pull the latest code first.');
  console.log('coldd nightly backup setup. Never paste any of these values into a chat.');

  const repo = await githubRepo();
  const config = { ...(await backblaze()), ...(await storageBox()), ...(await supabaseStorage()) };
  Object.assign(config, databaseLogin(), { crypt_password: randomSecret(), crypt_salt: randomSecret() });

  const kit = recoveryKit(config, repo);
  console.log('\n--- 6. Recovery kit ---\n  Saved to ' + kit + (win ? ' (opened in Notepad)' : ''));
  console.log('  Copy all of it into your password manager, then delete the file. GitHub never shows a');
  console.log('  secret again, so without this kit the backups cannot be decrypted.');
  if (win) spawnSync('cmd', ['/c', 'start', '', 'notepad', kit]);
  await ask('  Press Enter once it is saved in your password manager... ');

  console.log('\n--- 7. GitHub secret ---');
  if (!writeClipboard(JSON.stringify(config))) stop('Could not put the secret on the clipboard.');
  const secretUrl = repo.url + '/settings/secrets/actions/new';
  if (win) spawnSync('cmd', ['/c', 'start', '', secretUrl]);
  console.log('  The secret is on your clipboard. On the page that just opened (' + secretUrl + '):');
  console.log('  Name: BACKUP_CONFIG   Secret: paste (Ctrl+V)   then click "Add secret".');
  await ask('  Press Enter once the secret is added... ');
  clearClipboard();

  console.log('\n--- 8. Starting the job ---');
  const pushed = pushJob(repo);
  rl.close();
  if (!pushed.ok) {
    console.error('  Could not push the job to ' + repo.url + ': ' + pushed.out.split('\n').filter(Boolean).slice(-2).join(' '));
    console.error('  Make sure the repo exists and you can push to it, then run this again.');
    process.exit(1);
  }
  console.log('  Pushed. The first backup is running now: ' + repo.url + '/actions');
  console.log('  The first one copies everything (about 12 GB) and can take up to an hour.');
  console.log('\nDone. Clipboard cleared. Tell Claude so it checks the first run.');
})();
