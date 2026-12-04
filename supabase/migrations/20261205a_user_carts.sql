-- A signed-in buyer's cart and currency, so they follow the account across devices (a cart
-- filled on PC was empty on the phone, and the currency reset to USD). app.js keeps
-- localStorage as the working copy: the first sync on a device merges both carts, after that
-- the side changed last (items_at / currency_at) wins. Each account reads and writes only its row.
create table if not exists public.user_carts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and octet_length(items::text) <= 200000),
  items_at timestamptz,
  currency text check (currency is null or currency ~ '^([A-Z]{3}|robux)$'),
  currency_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.user_carts enable row level security;
drop policy if exists user_carts_own on public.user_carts;
create policy user_carts_own on public.user_carts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
