-- Crypto payouts (2026-12-03): NOWPayments forwards every crypto sale to Kraken as USDC on
-- Solana (custody off). A job every 10 minutes (mailbox-poll, action kraken_sweep) sells the
-- USDC that arrived as deposits for AUD on Kraken's USDC/AUD market and withdraws the AUD it
-- made to the owner's bank, the account saved in Kraken under the name in withdraw_key.
--
-- Only money that arrived as a USDC deposit (from count_from on) is sold, and only the AUD
-- those sales made is withdrawn, so anything else the owner keeps on Kraken is never touched.
--
-- mode: off   = nothing runs
--       watch = reads balances and deposits and checks the bank withdrawal with Kraken
--               (WithdrawInfo, AddOrder validate-only), places nothing
--       live  = sells and withdraws. Only the owner switches this on, from Finances > Settings.
--
-- Kraken keys live in the function secrets KRAKEN_API_KEY / KRAKEN_API_SECRET, never here.
-- Everything is readable only by finance_allowed() (the owner), like the rest of Finances.

create table if not exists public.crypto_payout_settings (
  id boolean primary key default true check (id),
  mode text not null default 'watch' check (mode in ('off', 'watch', 'live')),
  withdraw_key text check (withdraw_key is null or char_length(withdraw_key) between 1 and 60),
  min_withdraw_aud numeric(12,2) not null default 5 check (min_withdraw_aud >= 1),
  -- Withdraw only while Kraken's fee is at most this % of the amount (AUD waits and builds up otherwise).
  max_fee_pct numeric(5,2) not null default 2 check (max_fee_pct between 0 and 20),
  count_from timestamptz not null default '2026-12-02T13:00:00Z',
  running_until timestamptz,
  last_run_at timestamptz,
  last_ok boolean,
  last_note text,
  last_state jsonb,
  updated_at timestamptz not null default now(),
  constraint crypto_payout_live_needs_bank check (mode <> 'live' or withdraw_key is not null)
);
-- The owner's bank as named in Kraken (2026-12-03). Account numbers stay in Kraken.
insert into public.crypto_payout_settings (id, withdraw_key) values (true, 'coldd development') on conflict (id) do nothing;

-- One row per Kraken event the job saw or made:
--   deposit  = USDC that arrived (ledger refid); usdc = amount after Kraken's deposit fee
--   sell     = a USDC -> AUD market order (order txid); usdc = filled volume,
--              aud = what it paid after Kraken's fee, fee_aud = that fee, rate = AUD per USDC
--   withdraw = AUD sent to the bank (withdrawal refid); aud = amount, fee_aud = Kraken's fee
create table if not exists public.crypto_payouts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('deposit', 'sell', 'withdraw')),
  kraken_ref text not null unique,
  status text not null check (status in ('received', 'open', 'closed', 'pending', 'success', 'failure')),
  usdc numeric(18,8),
  aud numeric(14,4),
  fee_aud numeric(12,4),
  rate numeric(12,6),
  happened_at timestamptz not null,
  detail jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crypto_payouts_happened on public.crypto_payouts (happened_at desc);

alter table public.crypto_payout_settings enable row level security;
alter table public.crypto_payouts enable row level security;
revoke all on public.crypto_payout_settings from anon, public, authenticated;
revoke all on public.crypto_payouts from anon, public, authenticated;
grant select on public.crypto_payout_settings to authenticated;
grant update (mode, withdraw_key, min_withdraw_aud, max_fee_pct, updated_at) on public.crypto_payout_settings to authenticated;
grant select on public.crypto_payouts to authenticated;

drop policy if exists crypto_payout_settings_owner on public.crypto_payout_settings;
create policy crypto_payout_settings_owner on public.crypto_payout_settings for all to authenticated
  using ((select public.finance_allowed())) with check ((select public.finance_allowed()));
drop policy if exists crypto_payouts_owner on public.crypto_payouts;
create policy crypto_payouts_owner on public.crypto_payouts for select to authenticated
  using ((select public.finance_allowed()));

-- Every 10 minutes. Sends the shared cron secret from the vault like the other jobs.
select cron.unschedule('crypto-payout') where exists (select 1 from cron.job where jobname = 'crypto-payout');
select cron.schedule('crypto-payout', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/mailbox-poll',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'), 'Content-Type', 'application/json'),
    body := '{"action":"kraken_sweep"}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
