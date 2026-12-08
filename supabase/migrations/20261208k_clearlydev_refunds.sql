-- ClearlyDev refunds: the dashboard sync (_shared/clearlydev_dash.ts) reads the vendor
-- transactions newest first back to the last check, so it keeps when that was.
alter table public.platform_sync_state add column if not exists refunds_checked_at timestamptz;
