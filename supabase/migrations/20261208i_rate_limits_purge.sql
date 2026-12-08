-- Per-IP rate-limit keys (beacons, bot pairing, password reset) add one row per
-- address. Rows whose window ended long ago carry no state: purge them daily.
select cron.schedule(
  'rate-limits-purge',
  '25 3 * * *',
  $$delete from public.rate_limits where window_start < now() - interval '2 days'$$
);
