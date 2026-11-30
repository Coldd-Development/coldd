-- Run this once in Supabase Dashboard -> SQL Editor.
--
-- Sends the shared cron secret from the vault (cron_secret, the same value
-- as the CRON_SECRET function secret) like the other cron jobs. The old
-- pasted ROBLOX_CRON_SECRET never matched, so every run answered 401 until
-- job 1 was switched to the vault on 2026-12-01.
--
-- Schedules roblox-cookie-healthcheck every 6 hours to validate the
-- group cookies (main account, then the alt as a spare) and alert (via
-- ROBLOX_ALERT_WEBHOOK_URL, if set) the moment it goes from healthy to
-- broken - so a dead cookie gets noticed within hours, not whenever a
-- Robux order happens to need the fallback and silently fails.

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'roblox-cookie-healthcheck',
  '0 */6 * * *',
  $$
  select net.http_post(
    url := 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/roblox-cookie-healthcheck',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'), 'Content-Type', 'application/json'),
    body := '{}'::jsonb
  );
  $$
);

-- To remove/replace the schedule later:
--   select cron.unschedule('roblox-cookie-healthcheck');
