-- Coupon limits and deal tokens (security audit H3 + M3).
--
-- Coupon usage went up only after payment, as a read-then-write in three
-- webhooks, and never for Robux or store-credit orders, so a limited code could
-- be used by any number of pending orders at once. Post-purchase deal tokens
-- were never spent, so one token worked for any number of orders.
--
-- Now an order takes its coupon use and its deal token when it is created
-- (reserve_order_deals, called by the order functions), gives both back when a
-- pending order is canceled or fails, and the webhooks no longer count uses.
-- An order that turns paid without a reservation (orders from before this
-- change) still counts its coupon use then.

alter table public.orders add column if not exists coupon_reserved boolean not null default false;
alter table public.orders add column if not exists bundle_token text;
alter table public.bundle_deals add column if not exists used_order_id uuid;

-- Returns null when everything the order uses is reserved, otherwise what is
-- used up: 'coupon', 'bundle' or 'order' (not a pending order).
create or replace function public.reserve_order_deals(p_order uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders;
  held uuid;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.status <> 'pending' then return 'order'; end if;

  if o.bundle_token is not null then
    select used_order_id into held from public.bundle_deals where token = o.bundle_token for update;
    if not found then return 'bundle'; end if;
    if held is not null and held <> o.id then return 'bundle'; end if;
  end if;

  if o.coupon_code is not null and not o.coupon_reserved then
    update public.coupons set usage_count = usage_count + 1
     where code = upper(o.coupon_code) and active
       and (usage_limit is null or usage_count < usage_limit);
    if not found then return 'coupon'; end if;
    update public.orders set coupon_reserved = true where id = o.id;
  end if;

  if o.bundle_token is not null then
    update public.bundle_deals set used_order_id = o.id where token = o.bundle_token;
  end if;
  return null;
end $$;
revoke all on function public.reserve_order_deals(uuid) from public, anon, authenticated;
grant execute on function public.reserve_order_deals(uuid) to service_role;

create or replace function public.order_deal_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is not distinct from old.status then return new; end if;
  if old.status = 'pending' and new.status in ('canceled', 'failed') then
    if new.coupon_reserved and new.coupon_code is not null then
      update public.coupons set usage_count = greatest(0, usage_count - 1) where code = upper(new.coupon_code);
    end if;
    new.coupon_reserved := false;
    if new.bundle_token is not null then
      update public.bundle_deals set used_order_id = null where token = new.bundle_token and used_order_id = new.id;
    end if;
  elsif new.status = 'paid' and old.status = 'pending' then
    if new.coupon_code is not null and not new.coupon_reserved then
      update public.coupons set usage_count = usage_count + 1 where code = upper(new.coupon_code);
      new.coupon_reserved := true;
    end if;
    if new.bundle_token is not null then
      update public.bundle_deals set used_order_id = new.id where token = new.bundle_token and used_order_id is null;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.order_deal_usage() from public, anon, authenticated;

drop trigger if exists order_deal_usage on public.orders;
create trigger order_deal_usage
  before update of status on public.orders
  for each row execute function public.order_deal_usage();

-- Unpaid orders used to stay pending for ever, holding a reserved code. Stripe
-- sessions end within 24 hours (and send checkout.session.expired), PayPal
-- approvals are short-lived; Robux leases end within the hour and crypto
-- payments get a week. A canceled order can never turn paid (trigger
-- referral_order_safety), so these windows are generous on purpose.
select cron.schedule(
  'cancel-stale-pending-orders',
  '17 * * * *',
  $$
  update public.orders set status = 'canceled'
   where status = 'pending'
     and (((payment_provider = 'stripe' or (payment_provider is null and lower(coalesce(currency, '')) = 'robux')) and created_at < now() - interval '2 days')
       or (payment_provider = 'paypal' and created_at < now() - interval '1 day')
       or (payment_provider = 'crypto' and created_at < now() - interval '7 days'));
  $$
);
