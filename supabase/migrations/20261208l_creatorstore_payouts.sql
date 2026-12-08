-- Creator Store payouts: creator-store-sync reads Roblox's seller payouts and balance once an
-- hour. Each paid payout becomes a fin_payouts row (source creatorstore, origin roblox); the
-- balance and totals sit in platform_sync_state row 'creatorstore-payouts', column info.
alter table public.platform_sync_state add column if not exists info jsonb;
alter table public.platform_sync_state drop constraint if exists platform_sync_state_platform_check;
alter table public.platform_sync_state add constraint platform_sync_state_platform_check
  check (platform = any (array['clearlydev', 'parcel', 'creatorstore', 'payhip', 'creatorstore-reviews', 'clearlydev-dash', 'creatorstore-payouts']));
