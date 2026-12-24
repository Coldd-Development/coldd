# Restoring the coldd backup

Every night `backup.sh` copies the database, every file on the Hetzner Storage Box, every file in Supabase Storage and (weekly) the code into the Backblaze B2 bucket, encrypted. You only need this if you lose access to Supabase, Hetzner or GitHub.

You need the recovery kit that `setup-backups.cjs` saved (keep it in a password manager). Its values are used below.

## 1. Install rclone

Download it from rclone.org (Windows: the zip, then run `rclone.exe` from that folder).

## 2. Tell rclone where the backup is

Run these once, with the values from the recovery kit:

```
rclone config create b2 b2 account <b2_key_id> key <b2_key>
rclone config create enc crypt remote b2:<b2_bucket>/coldd password <crypt_password> password2 <crypt_salt>
```

`rclone config create` obscures the passwords itself. If the B2 key is gone, sign in to backblaze.com and make a new application key for the bucket.

## 3. See what is there

```
rclone lsd enc:
rclone ls enc:database
```

Folders: `database` (last 40 nights), `database-monthly` (1st of each month, kept 12 months), `storage-box` (all CDN files: product files, images, licence proofs, receipts), `supabase-storage` (Supabase buckets), `code` (weekly git bundles).

## 4. Download

```
rclone copy enc:storage-box ./restore/storage-box --progress
rclone copy enc:database/coldd-YYYY-MM-DD.dump ./restore/
```

Files come back decrypted, with their original names and folders.

## 5. Put the database back

Make a new Supabase project, then restore the dump into it with Postgres 17 tools (`pg_restore` comes with the PostgreSQL installer, or use Docker `postgres:17`):

```
pg_restore --no-owner --no-privileges -d "<new project's connection string>" coldd-YYYY-MM-DD.dump
```

The dump has the `public` (orders, products, licences, finances, everything the site stores), `auth` (accounts) and `storage` (bucket file records) schemas. Edge functions and migrations come from the code bundle: `git clone coldd-code-YYYY-MM-DD.bundle coldd`.

## 6. Put the files back

Upload `restore/storage-box` to the new storage host with the same folder layout (`coldd/public/...`, `coldd/private/...`); the site's `cdn:` paths are relative to it.

## Keys that are not in the backup

API keys and passwords (Stripe, PayPal, Roblox, Discord, mailboxes, the CDN secret) are not backed up. Make new ones on each provider's site and set them again with the scripts in `coldd/scripts/`.
