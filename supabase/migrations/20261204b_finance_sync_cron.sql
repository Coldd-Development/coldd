-- Finances v2: hourly Finances sync (RBA rates + Stripe transactions and payouts).
-- Runs inside mailbox-poll (action fin_sync): the project is at its edge function limit.
alter table public.fin_stripe_txns add column if not exists application text;
select cron.schedule('finance-sync', '17 * * * *', $$
  select net.http_post(
    url := 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/mailbox-poll',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'), 'Content-Type', 'application/json'),
    body := '{"action":"fin_sync"}'::jsonb,
    timeout_milliseconds := 120000
  );
$$);
