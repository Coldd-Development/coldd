-- Finances v2 (2026-12-04): sale -> payout -> bank.
-- Two kinds of income:
--   MoR (Tebex for BuiltByBit, ClearlyDev while fin_settings.clearlydev_mor, Roblox DevEx):
--     income = what the platform pays out, at the RBA rate on the day it was sent;
--     conversion and withdrawal fees are expenses; no GST (overseas customer).
--   Own sales (Creator Store, Payhip, Parcel USD, coldd.dev, PayPal, PayID, commissions):
--     income = full sale price on the sale date at that day's RBA rate; platform and
--     payment fees are expenses; GST by buyer country (Creator Store GST handled by
--     Roblox while fin_settings.creatorstore_platform_gst).
-- Payouts record what landed in the bank; the gap between what was sold and what landed
-- is booked as conversion when each payout arrives (cumulative to its covers_to date).
-- Every table is owner-only through finance_allowed(), like the finance_* tables.
-- Data (bank rows, payouts) is entered through the admin; nothing financial lives here.

create table if not exists public.fin_settings (
  id boolean primary key default true check (id),
  clearlydev_mor boolean not null default true,
  creatorstore_platform_gst boolean not null default true,
  unknown_country_is_au boolean not null default true,
  bbb_ad_fee_gst boolean not null default false,
  fy_start date not null default '2026-07-01',
  bank_rules jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.fin_settings (id) values (true) on conflict do nothing;

create table if not exists public.fin_fx_rates (
  day date primary key,
  usd_aud numeric not null check (usd_aud > 0),
  source text not null,
  fetched_at timestamptz not null default now()
);

create table if not exists public.fin_payouts (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('tebex','clearlydev','creatorstore','stripe','paypal','payhip','nowpayments','devex','payid','other')),
  paid_on date not null,
  sent_on date,
  sent_amount numeric,
  sent_currency text,
  landed_aud numeric,
  extra_fee numeric not null default 0,
  extra_fee_currency text,
  covers_to date,
  external_id text,
  note text,
  origin text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, external_id)
);
create index if not exists fin_payouts_paid_on on public.fin_payouts (paid_on);

create table if not exists public.fin_bank_txns (
  id uuid primary key default gen_random_uuid(),
  txn_date date not null,
  amount numeric not null,
  description text not null,
  balance numeric,
  bank_ref text not null unique,
  kind text not null default 'unsorted' check (kind in ('unsorted','payout','expense','transfer','personal','income','ignore')),
  payout_id uuid references public.fin_payouts(id) on delete set null,
  expense_id uuid references public.finance_expenses(id) on delete set null,
  note text,
  imported_at timestamptz not null default now()
);
create index if not exists fin_bank_txns_date on public.fin_bank_txns (txn_date);

create table if not exists public.fin_manual_sales (
  id uuid primary key default gen_random_uuid(),
  sold_on date not null,
  platform text not null check (platform in ('payid','paypal','commission','other')),
  description text not null default '',
  currency text not null default 'AUD',
  amount numeric not null,
  fee numeric not null default 0,
  buyer_country text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fin_stripe_txns (
  id text primary key,
  created timestamptz not null,
  type text not null,
  amount numeric not null,
  fee numeric not null default 0,
  net numeric not null,
  currency text not null,
  exchange_rate numeric,
  source_id text,
  charge_amount numeric,
  charge_currency text,
  card_country text,
  billing_country text,
  description text,
  statement text,
  payment_intent text,
  payout_id text,
  synced_at timestamptz not null default now()
);
create index if not exists fin_stripe_txns_created on public.fin_stripe_txns (created);
create index if not exists fin_stripe_txns_pi on public.fin_stripe_txns (payment_intent);

create table if not exists public.fin_sync_state (
  id text primary key,
  cursor text,
  last_run_at timestamptz,
  last_ok_at timestamptz,
  last_error text
);

-- GST credit on an expense (the GST inside its amount, from a tax invoice). Null = none.
alter table public.finance_expenses add column if not exists gst_aud numeric;

-- Frozen copies of the Legacy Finances data as it stood when v2 started.
create table if not exists public.finance_expenses_legacy_20261204 as select * from public.finance_expenses;
create table if not exists public.finance_weeks_legacy_20261204 as select * from public.finance_weeks;

do $$
declare t text;
begin
  foreach t in array array['fin_settings','fin_fx_rates','fin_payouts','fin_bank_txns','fin_manual_sales','fin_stripe_txns','fin_sync_state','finance_expenses_legacy_20261204','finance_weeks_legacy_20261204'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.finance_allowed()) with check (public.finance_allowed())', t);
  end loop;
end $$;

-- Sales per local day (Australia/Sydney) and platform, in the sale currency (USD).
-- au / unknown / foreign split the gross by buyer country where it is known.
-- coldd.dev orders also carry their own AUD total and GST from checkout.
create or replace function public.fin_sales_daily(p_from date, p_to date)
returns table (day date, platform text, sales int, gross numeric, fees numeric, ad_fees numeric,
               refunds numeric, au_gross numeric, unknown_gross numeric, foreign_gross numeric,
               gross_aud numeric, gst_aud numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.finance_allowed() then raise exception 'not allowed'; end if;
  return query
  with s as (
    select (b.created_at at time zone 'Australia/Sydney')::date d, 'builtbybit'::text p, 1 n,
           b.price_final g, coalesce(b.fee,0) f, coalesce(b.ad_fee,0) - coalesce(b.ad_fee_credit,0) a,
           0::numeric r, null::text c, null::numeric gaud, null::numeric gst
      from bbb2_purchases b
     where b.created_at >= (p_from::timestamp at time zone 'Australia/Sydney')
       and b.created_at < ((p_to + 1)::timestamp at time zone 'Australia/Sydney')
    union all
    select (ps.sold_at at time zone 'Australia/Sydney')::date, ps.platform, coalesce(ps.quantity,1),
           case when ps.status = 'refunded' then 0 else coalesce(ps.amount_usd, ps.amount) end,
           case when ps.status = 'refunded' then 0 else greatest(coalesce(ps.amount_usd, ps.amount) - coalesce(ps.net_usd, ps.net_amount, coalesce(ps.amount_usd, ps.amount)), 0) end,
           0, case when ps.status = 'refunded' then coalesce(ps.amount_usd, ps.amount) else 0 end,
           null, null, null
      from platform_sales ps
     where ps.currency <> 'ROBUX' and ps.platform in ('clearlydev','creatorstore','payhip','parcel')
       and ps.sold_at >= (p_from::timestamp at time zone 'Australia/Sydney')
       and ps.sold_at < ((p_to + 1)::timestamp at time zone 'Australia/Sydney')
    union all
    select (coalesce(o.paid_at, o.created_at) at time zone 'Australia/Sydney')::date, 'coldd', 1,
           case when o.status = 'refunded' then 0 else o.total_usd end,
           case when o.status = 'refunded' then 0 else coalesce(o.processor_fee,0) end, 0,
           case when o.status = 'refunded' then o.total_usd else 0 end,
           upper(o.buyer_country), case when o.status = 'refunded' then 0 else o.total_aud end,
           case when o.status = 'refunded' then 0 else coalesce(o.gst_aud,0) end
      from orders o
     where o.status in ('paid','completed','refunded') and not coalesce(o.is_test,false)
       and coalesce(o.payment_provider,'') <> 'robux' and coalesce(o.total_usd,0) > 0
       and coalesce(o.paid_at, o.created_at) >= (p_from::timestamp at time zone 'Australia/Sydney')
       and coalesce(o.paid_at, o.created_at) < ((p_to + 1)::timestamp at time zone 'Australia/Sydney')
  )
  select s.d, s.p, sum(s.n)::int, sum(s.g), sum(s.f), sum(s.a), sum(s.r),
         sum(case when s.c = 'AU' then s.g else 0 end),
         sum(case when s.c is null or s.c = '' then s.g else 0 end),
         sum(case when s.c is not null and s.c <> '' and s.c <> 'AU' then s.g else 0 end),
         sum(s.gaud), sum(s.gst)
    from s group by s.d, s.p;
end $$;
revoke all on function public.fin_sales_daily(date, date) from public, anon;
grant execute on function public.fin_sales_daily(date, date) to authenticated;
