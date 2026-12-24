#!/usr/bin/env bash
# coldd nightly off-site backup. Runs in the private coldd-backups repo (GitHub
# Actions, see nightly-backup.yml); scripts/setup-backups.cjs in the coldd repo
# sets it up. Everything goes into Backblaze B2 through rclone's crypt layer, so
# Backblaze only ever holds encrypted files with encrypted names.
#
#   database/            pg_dump of public, auth and storage, every night, kept 40 days
#   database-monthly/    the dump from the 1st of each month, kept 12 months
#   storage-box/         every file on the Hetzner Storage Box (copy only, never deletes)
#   supabase-storage/    every file in Supabase Storage buckets (copy only)
#   Customer uploads (profile pictures, prize screenshots) are left out of both, so a
#   deleted account does not live on in them (Privacy Policy section 6).
#   code/                weekly git bundle of the coldd repo, kept 100 days
#
# One secret, BACKUP_CONFIG (JSON), holds every credential. Each run writes a row
# to public.backup_runs; the database sends a phone alert when no run has
# succeeded for 36 hours.
set -euo pipefail

START=$(date +%s)
DAY=$(date -u +%F)
STEP="setup"
DB_BYTES=""; BOX_FILES=""; BOX_BYTES=""; SB_FILES=""
PROJECT_REF="ekinmytmudjwfaqaqswp"
POOLER_HOST="aws-0-eu-central-1.pooler.supabase.com"
CODE_REPO="https://github.com/Coldd-Development/coldd.git"
PG_IMAGE="postgres:17"

cfg() { jq -r --arg k "$1" '.[$k] // empty' <<<"$BACKUP_CONFIG"; }
mask() { [ -n "${1:-}" ] && echo "::add-mask::$1"; return 0; }

if [ -z "${BACKUP_CONFIG:-}" ]; then echo "BACKUP_CONFIG secret is missing."; exit 1; fi
for k in b2_key db_password box_password sb_s3_secret crypt_password crypt_salt; do mask "$(cfg "$k")"; done

export PGPASSWORD="$(cfg db_password)" PGSSLMODE=require
DB_USER="coldd_backup.${PROJECT_REF}"
psql_run() { docker run --rm -e PGPASSWORD -e PGSSLMODE "$PG_IMAGE" psql -h "$POOLER_HOST" -p 5432 -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -qAt -c "$1"; }

sqlnum() { if [ -n "$1" ]; then echo "$1"; else echo "null"; fi; }
log_run() {
  local ok="$1" step="$2" secs=$(( $(date +%s) - START ))
  local step_sql="null"
  if [ -n "$step" ]; then step_sql="'$step'"; fi
  psql_run "insert into public.backup_runs (ok, step, db_bytes, storage_box_files, storage_box_bytes, supabase_files, seconds, run_url)
            values ($ok, $step_sql, $(sqlnum "$DB_BYTES"), $(sqlnum "$BOX_FILES"), $(sqlnum "$BOX_BYTES"), $(sqlnum "$SB_FILES"), $secs, '${RUN_URL:-}')" \
    || echo "Could not write the run log."
}
DONE=""
finish() {
  local rc=$?
  if [ -z "$DONE" ]; then echo "Backup failed during: $STEP (exit $rc)"; log_run false "$STEP"; exit 1; fi
}
trap finish EXIT

ENC_PASS=$(rclone obscure "$(cfg crypt_password)"); mask "$ENC_PASS"
ENC_SALT=$(rclone obscure "$(cfg crypt_salt)"); mask "$ENC_SALT"
BOX_PASS=$(rclone obscure "$(cfg box_password)"); mask "$BOX_PASS"

export RCLONE_CONFIG_B2_TYPE=b2
export RCLONE_CONFIG_B2_ACCOUNT="$(cfg b2_key_id)"
export RCLONE_CONFIG_B2_KEY="$(cfg b2_key)"
export RCLONE_CONFIG_B2_HARD_DELETE=true
export RCLONE_CONFIG_ENC_TYPE=crypt
export RCLONE_CONFIG_ENC_REMOTE="b2:$(cfg b2_bucket)/coldd"
export RCLONE_CONFIG_ENC_PASSWORD="$ENC_PASS"
export RCLONE_CONFIG_ENC_PASSWORD2="$ENC_SALT"
export RCLONE_CONFIG_BOX_TYPE=sftp
export RCLONE_CONFIG_BOX_HOST="$(cfg box_host)"
export RCLONE_CONFIG_BOX_PORT=23
export RCLONE_CONFIG_BOX_USER="$(cfg box_user)"
export RCLONE_CONFIG_BOX_PASS="$BOX_PASS"
export RCLONE_CONFIG_BOX_SHELL_TYPE=none
export RCLONE_CONFIG_BOX_DISABLE_HASHCHECK=true
export RCLONE_CONFIG_SBS_TYPE=s3
export RCLONE_CONFIG_SBS_PROVIDER=Other
export RCLONE_CONFIG_SBS_ACCESS_KEY_ID="$(cfg sb_s3_key_id)"
export RCLONE_CONFIG_SBS_SECRET_ACCESS_KEY="$(cfg sb_s3_secret)"
export RCLONE_CONFIG_SBS_ENDPOINT="$(cfg sb_s3_endpoint)"
export RCLONE_CONFIG_SBS_REGION=eu-central-1
export RCLONE_CONFIG_SBS_FORCE_PATH_STYLE=true
export RCLONE_CONFIG_SBS_LIST_VERSION=2
RC=(--fast-list --transfers 8 --checkers 16 --retries 5 --low-level-retries 20 --stats 60s --stats-one-line --stats-log-level NOTICE)

STEP="database"
mkdir -p out
docker run --rm -e PGPASSWORD -e PGSSLMODE -v "$PWD/out:/out" "$PG_IMAGE" \
  pg_dump -h "$POOLER_HOST" -p 5432 -U "$DB_USER" -d postgres -Fc -Z 6 \
  --schema=public --schema=auth --schema=storage -f "/out/coldd-$DAY.dump"
ENTRIES=$(docker run --rm -v "$PWD/out:/out" "$PG_IMAGE" pg_restore --list "/out/coldd-$DAY.dump" | grep -c "TABLE DATA" || true)
if [ "${ENTRIES:-0}" -lt 100 ]; then echo "Database dump looks incomplete ($ENTRIES tables)."; false; fi
DB_BYTES=$(stat -c %s "out/coldd-$DAY.dump")
echo "Database: $DB_BYTES bytes, $ENTRIES tables."
rclone copyto "out/coldd-$DAY.dump" "enc:database/coldd-$DAY.dump" "${RC[@]}"
if [ "$(date -u +%d)" = "01" ]; then rclone copyto "out/coldd-$DAY.dump" "enc:database-monthly/coldd-$DAY.dump" "${RC[@]}"; fi
rclone delete enc:database-monthly --min-age 366d || echo "Old monthly dumps not pruned this time."
rclone delete enc:database --min-age 40d || echo "Old dumps not pruned this time."

STEP="storage box copy"
rclone copy box: enc:storage-box --exclude "**/avatars/**" --exclude "avatars/**" "${RC[@]}"
BOX_JSON=$(rclone size box: --json)
BOX_FILES=$(jq -r .count <<<"$BOX_JSON"); BOX_BYTES=$(jq -r .bytes <<<"$BOX_JSON")
echo "Storage Box: $BOX_FILES files, $BOX_BYTES bytes."
STEP="storage box check"
rclone check box: enc:storage-box --one-way --size-only --exclude "**/avatars/**" --exclude "avatars/**" "${RC[@]}"

if [ -n "$(cfg sb_s3_key_id)" ]; then
  STEP="supabase storage copy"
  rclone copy sbs: enc:supabase-storage --exclude "prize-claims/**" --exclude "**/avatars/**" "${RC[@]}"
  SB_FILES=$(rclone size sbs: --json | jq -r .count)
  echo "Supabase Storage: $SB_FILES files."
else
  echo "Supabase Storage keys not set: skipped."
fi

STEP="code"
HAS_CODE=$( (rclone lsf enc:code 2>/dev/null || true) | head -1 )
if [ "$(date -u +%u)" = "7" ] || [ -z "$HAS_CODE" ]; then
  git clone --quiet --mirror "$CODE_REPO" code.git
  git -C code.git bundle create "../out/coldd-code-$DAY.bundle" --all
  rclone copyto "out/coldd-code-$DAY.bundle" "enc:code/coldd-code-$DAY.bundle" "${RC[@]}"
  rclone delete enc:code --min-age 100d || echo "Old code bundles not pruned this time."
fi

log_run true ""
DONE=1
echo "Backup finished in $(( $(date +%s) - START )) s."
