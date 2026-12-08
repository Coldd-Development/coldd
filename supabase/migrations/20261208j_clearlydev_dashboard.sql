-- ClearlyDev vendor dashboard sync (sales-mail-poll, step "dash", every 5 minutes).
-- Reads the dashboard's own API with the owner's signed-in session (secret
-- CLEARLYDEV_COOKIE): reviews go into public.reviews (source 'ClearlyDev'), and
-- anything waiting on the owner (unread customer messages, disputes with no
-- response, copyright cases with the product removed, products held for a
-- copyright confirmation or rejected) is kept here while it is open. The admin
-- shows each open row as a ClearlyDev task linking straight to the dashboard
-- page; the sync closes it once ClearlyDev no longer lists it as waiting.

alter table public.platform_sync_state drop constraint if exists platform_sync_state_platform_check;
alter table public.platform_sync_state add constraint platform_sync_state_platform_check
  check (platform = any (array['clearlydev', 'parcel', 'creatorstore', 'payhip', 'creatorstore-reviews', 'clearlydev-dash']));
-- When the stored dashboard session stops working (ClearlyDev sessions last 14 days).
alter table public.platform_sync_state add column if not exists cookie_expires_at timestamptz;

insert into public.platform_sync_state (platform, updated_at) values ('clearlydev-dash', now())
on conflict (platform) do nothing;

create table if not exists public.clearlydev_items (
  kind text not null check (kind in ('message', 'dispute', 'copyright', 'confirm', 'rejected')),
  external_id text not null,
  title text not null check (char_length(title) between 1 and 120),
  detail text check (char_length(detail) <= 300),
  url text not null check (url like 'https://dashboard.clearlydev.com/%'),
  event_at timestamptz,
  open boolean not null default true,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (kind, external_id)
);
create index if not exists clearlydev_items_open on public.clearlydev_items (open) where open;

alter table public.clearlydev_items enable row level security;
revoke all on public.clearlydev_items from anon, authenticated;
grant select on public.clearlydev_items to authenticated;
drop policy if exists clearlydev_items_admin_read on public.clearlydev_items;
create policy clearlydev_items_admin_read on public.clearlydev_items for select to authenticated using (public.is_admin());
