-- Tamper audit 2026-12-20: deals a shopper could mint on demand.
--
-- 1. Wishlist deals. authenticated could write wishlist_items.created_at and
--    reminder_sent_at, so a row backdated (or deleted and re-added with an
--    old date) made the next cron-lifecycle-emails run mint a fresh 12-20%
--    wishlist deal. Only user_id and product_id are writable now; the dates
--    are the server's. The cron also skips products offered to the same
--    shopper in the last 90 days, inactive ones and disallow_sales ones.
revoke insert, update on public.wishlist_items from anon, authenticated;
grant insert (user_id, product_id), update (user_id, product_id) on public.wishlist_items to authenticated;

-- 2. Cart codes. Emptying the cart deletes its snapshot (and the CART code
--    and step kept on it), so every new cart earned a new 10-15% CART code.
--    One code per shopper per 30 days now, recorded here; a repeat cart
--    gets the same code while it is still usable, else none.
create table if not exists public.cart_discount_grants (
  user_id uuid primary key,
  code text not null,
  granted_at timestamptz not null default now()
);
alter table public.cart_discount_grants enable row level security;
revoke all on public.cart_discount_grants from public, anon, authenticated;
grant select, insert, update, delete on public.cart_discount_grants to service_role;
insert into public.cart_discount_grants (user_id, code, granted_at)
select distinct on (user_id) user_id, discount_code, updated_at
from public.cart_snapshots
where user_id is not null and discount_code is not null
order by user_id, updated_at desc
on conflict (user_id) do nothing;

-- 3. Welcome codes. Every alias of one inbox (Gmail dots, +tags,
--    googlemail.com) proved ownership and got its own 15% WELCOME code.
--    marketing-signup now refuses a code when another alias of the same
--    inbox already has one.
create or replace function public.email_norm(p_email text) returns text
language sql immutable parallel safe set search_path to 'public' as $$
  with e as (select lower(btrim(coalesce(p_email, ''))) as v),
  p as (select split_part(v, '@', 1) as l, split_part(v, '@', 2) as d from e),
  q as (select l, case when d = 'googlemail.com' then 'gmail.com' else d end as d from p)
  select case when d = '' then l
              when d = 'gmail.com' then replace(split_part(l, '+', 1), '.', '') || '@' || d
              else split_part(l, '+', 1) || '@' || d end
  from q;
$$;
revoke execute on function public.email_norm(text) from public, anon, authenticated;
grant execute on function public.email_norm(text) to service_role;

create index if not exists marketing_optins_email_norm_idx
  on public.marketing_optins (public.email_norm(email)) where discount_code is not null;

create or replace function public.welcome_code_alias_claimed(p_email text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from marketing_optins
    where discount_code is not null
      and email_norm(email) = email_norm(p_email)
      and email <> lower(btrim(p_email))
  );
$$;
revoke execute on function public.welcome_code_alias_claimed(text) from public, anon, authenticated;
grant execute on function public.welcome_code_alias_claimed(text) to service_role;
