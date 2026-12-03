-- Crypto payouts run every minute instead of every 10 (owner, 2026-12-03: "make it happen
-- faster"). A quiet minute is one Kraken Balance call; the full run (deposits, sells,
-- withdrawals, bank check) happens when a balance changes, something is waiting or in flight,
-- and every 15 minutes regardless.
select cron.alter_job((select jobid from cron.job where jobname = 'crypto-payout'), schedule := '* * * * *');
