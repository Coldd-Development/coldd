-- Pay with a shirt: the coldd group's one classic shirt ("coldd payments") is
-- held by one Robux order at a time for 5 minutes and priced to that order's
-- total. roblox_shirt_state is the single live hold; roblox_shirt_holds keeps
-- every order's first hold time (a late purchase still counts from it, but
-- only from the order's linked Roblox account). orders.roblox_sale_ref takes
-- the group-ledger sale that paid an order, so one purchase pays one order.

create table if not exists public.roblox_shirt_state (
  id smallint primary key default 1 check (id = 1),
  order_id uuid references public.orders(id) on delete set null,
  price_robux integer,
  expires_at timestamptz,
  base_price_robux integer not null default 199 check (base_price_robux >= 5),
  live_price_robux integer,
  updated_at timestamptz not null default now()
);
insert into public.roblox_shirt_state (id, live_price_robux) values (1, 199) on conflict (id) do nothing;
alter table public.roblox_shirt_state enable row level security;

create table if not exists public.roblox_shirt_holds (
  order_id uuid primary key references public.orders(id) on delete cascade,
  buyer_roblox_id text not null,
  price_robux integer not null check (price_robux >= 5),
  held_at timestamptz not null default now(),
  expires_at timestamptz not null,
  holds integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.roblox_shirt_holds enable row level security;

alter table public.orders add column if not exists roblox_pay_method text;
alter table public.orders drop constraint if exists orders_roblox_pay_method_check;
alter table public.orders add constraint orders_roblox_pay_method_check check (roblox_pay_method is null or roblox_pay_method in ('gamepass', 'shirt'));
alter table public.orders add column if not exists roblox_sale_ref text;
create unique index if not exists orders_roblox_sale_ref_key on public.orders (roblox_sale_ref) where roblox_sale_ref is not null;

-- Takes the shirt for an order. Busy while another pending order's hold runs.
-- The same order asking again while its hold runs gets the same end time; once
-- it has ended it may hold again, at most 6 times per order.
create or replace function public.shirt_hold_take(p_order uuid, p_buyer text, p_price integer, p_seconds integer default 300)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s roblox_shirt_state; h roblox_shirt_holds; until timestamptz;
begin
  if p_price is null or p_price < 5 then return jsonb_build_object('ok', false, 'code', 'PRICE'); end if;
  select * into s from roblox_shirt_state where id = 1 for update;
  if s.order_id is not null and s.order_id <> p_order and s.expires_at > now()
     and exists (select 1 from orders o where o.id = s.order_id and o.status = 'pending') then
    return jsonb_build_object('ok', false, 'busy', true, 'until', s.expires_at);
  end if;
  if s.order_id = p_order and s.expires_at > now() then
    return jsonb_build_object('ok', true, 'until', s.expires_at, 'price', s.price_robux, 'again', true);
  end if;
  select * into h from roblox_shirt_holds where order_id = p_order;
  if found and h.holds >= 6 then return jsonb_build_object('ok', false, 'code', 'TOO_MANY'); end if;
  until := now() + make_interval(secs => greatest(60, least(p_seconds, 600)));
  update roblox_shirt_state set order_id = p_order, price_robux = p_price, expires_at = until, updated_at = now() where id = 1;
  insert into roblox_shirt_holds (order_id, buyer_roblox_id, price_robux, held_at, expires_at)
  values (p_order, p_buyer, p_price, now(), until)
  on conflict (order_id) do update set expires_at = excluded.expires_at, price_robux = excluded.price_robux,
    buyer_roblox_id = excluded.buyer_roblox_id, holds = roblox_shirt_holds.holds + 1, updated_at = now();
  return jsonb_build_object('ok', true, 'until', until, 'price', p_price);
end $$;

-- Ends an order's live hold (paid, gave up, or the price could not be set).
create or replace function public.shirt_hold_release(p_order uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update roblox_shirt_state set order_id = null, price_robux = null, expires_at = null, updated_at = now()
   where id = 1 and order_id = p_order;
  if found then update roblox_shirt_holds set expires_at = least(expires_at, now()), updated_at = now() where order_id = p_order; end if;
  return found;
end $$;

-- The price the shirt should have right now: the live hold's price, else the
-- base price. Ends a hold that ran out or whose order is no longer pending.
create or replace function public.shirt_desired_price()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s roblox_shirt_state;
begin
  select * into s from roblox_shirt_state where id = 1 for update;
  if s.order_id is not null and (s.expires_at <= now()
     or not exists (select 1 from orders o where o.id = s.order_id and o.status = 'pending')) then
    update roblox_shirt_state set order_id = null, price_robux = null, expires_at = null, updated_at = now() where id = 1;
    s.order_id := null; s.price_robux := null;
  end if;
  return jsonb_build_object('price', coalesce(s.price_robux, s.base_price_robux), 'order', s.order_id,
    'live', s.live_price_robux, 'base', s.base_price_robux);
end $$;

create or replace function public.shirt_set_live(p_price integer)
returns void language sql security definer set search_path = public as $$
  update roblox_shirt_state set live_price_robux = p_price, updated_at = now() where id = 1;
$$;

revoke all on function public.shirt_hold_take(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.shirt_hold_release(uuid) from public, anon, authenticated;
revoke all on function public.shirt_desired_price() from public, anon, authenticated;
revoke all on function public.shirt_set_live(integer) from public, anon, authenticated;
