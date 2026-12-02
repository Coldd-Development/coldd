-- GST (Australia). Prices are GST-inclusive and never change at checkout: for an Australian
-- buyer the GST is 1/11 of what they actually paid, overseas buyers are a GST-free export,
-- Robux orders are out of scope (null). Edge functions write these with the service role;
-- the settings and adjustments are owner-only (finance_allowed()).

-- 1. Settings: one row. gst_start_date null = GST off; orders paid before it carry gst_aud = 0.
create table if not exists public.gst_settings (
  id int primary key default 1 check (id = 1),
  gst_start_date date,
  abn text check (abn is null or abn ~ '^[0-9]{11}$'),
  updated_at timestamptz not null default now()
);
insert into public.gst_settings (id) values (1) on conflict (id) do nothing;
alter table public.gst_settings enable row level security;
drop policy if exists finance_owner_only on public.gst_settings;
create policy finance_owner_only on public.gst_settings for all to authenticated
  using ((select public.finance_allowed())) with check ((select public.finance_allowed()));

-- Public part of the settings: whether GST is being charged today (checkout shows the
-- "Includes GST" line only then). The ABN is printed on tax invoices by the edge functions.
create or replace function public.gst_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select gst_start_date <= (now() at time zone 'Australia/Sydney')::date from public.gst_settings where id = 1), false);
$$;
revoke execute on function public.gst_active() from public;
grant execute on function public.gst_active() to anon, authenticated;

-- 2. Order columns.
alter table public.orders
  add column if not exists declared_country text check (declared_country is null or declared_country ~ '^[A-Z]{2}$'),
  add column if not exists evidence_country text check (evidence_country is null or evidence_country ~ '^[A-Z]{2}$'),
  add column if not exists buyer_country text check (buyer_country is null or buyer_country ~ '^[A-Z]{2}$'),
  add column if not exists country_source text check (country_source is null or country_source in ('card', 'billing', 'paypal', 'declared')),
  add column if not exists fx_rate_aud numeric,
  add column if not exists fx_source text,
  add column if not exists total_aud numeric(12, 2),
  add column if not exists gst_aud numeric(12, 2),
  add column if not exists gst_applies boolean;
comment on column public.orders.declared_country is 'ISO 3166 alpha-2 country the buyer picked at checkout.';
comment on column public.orders.evidence_country is 'Country from the gateway: card issuer, billing address or PayPal payer address.';
comment on column public.orders.buyer_country is 'The country used for GST: AU when any source is AU, else the evidence, else the declared one.';
comment on column public.orders.country_source is 'Where buyer_country came from: card | billing | paypal | declared.';
comment on column public.orders.fx_rate_aud is 'AUD per unit of the charged currency used for total_aud.';
comment on column public.orders.fx_source is 'stripe_balance_transaction | paypal_receivable | ecb_daily:<date> | aud.';
comment on column public.orders.total_aud is 'What the buyer actually paid (after coupons and store credit), in AUD.';
comment on column public.orders.gst_aud is 'round(total_aud / 11, 2) when gst_applies and paid on/after gst_start_date, else 0. Null for Robux.';

-- 3. Refund adjustments: a negative GST amount dated on the refund, so the quarter it
--    happened in can subtract it. external_id (refund id) keeps webhook replays idempotent.
create table if not exists public.gst_adjustments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  external_id text unique,
  source text not null check (source in ('stripe', 'paypal', 'admin', 'store_credit')),
  refund_aud numeric(12, 2) not null,
  gst_aud numeric(12, 2) not null check (gst_aud <= 0),
  refunded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists gst_adjustments_order_idx on public.gst_adjustments (order_id);
create index if not exists gst_adjustments_refunded_idx on public.gst_adjustments (refunded_at);
alter table public.gst_adjustments enable row level security;
drop policy if exists finance_owner_only on public.gst_adjustments;
create policy finance_owner_only on public.gst_adjustments for all to authenticated
  using ((select public.finance_allowed())) with check ((select public.finance_allowed()));

-- 4. Daily USD->AUD rate (ECB via Frankfurter), cached once per day, used when a gateway
--    has no conversion of its own (crypto, a Stripe charge already in AUD needs none).
create table if not exists public.fx_daily (
  day date not null,
  base text not null,
  quote text not null,
  rate numeric not null check (rate > 0),
  source text not null default 'ecb',
  fetched_at timestamptz not null default now(),
  primary key (day, base, quote)
);
alter table public.fx_daily enable row level security;
