-- Roblox expires an Open Cloud API key nobody used for 60 days. The checkout key
-- ("coldd Checkout", ROBLOX_API_KEY) is only used when someone pays with Robux, so
-- with no Robux order after 2026-09-07 it expired around 2026-11-06 and every Robux
-- checkout failed. Once a day roblox-shirt-admin {"action":"api_key"} introspects it
-- and makes one game-pass read with it, which counts as use. 03:17 UTC daily.
select cron.unschedule(jobid) from cron.job where jobname = 'roblox-api-key-keepalive';

select cron.schedule(
  'roblox-api-key-keepalive',
  '17 3 * * *',
  $$
  select net.http_post(
    url := 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/roblox-shirt-admin',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{"action":"api_key","universeId":"6156094414"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
