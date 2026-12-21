-- Pay with a shirt (owner, 2026-12-21): the shirt keeps the last order's price
-- after its hold ends or the order is paid. The price only changes when another
-- order takes the shirt. So with no live hold the wanted price is whatever the
-- shirt has now, and the sweep only repairs a live hold whose price did not land.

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
  return jsonb_build_object('price', coalesce(s.price_robux, s.live_price_robux, s.base_price_robux), 'order', s.order_id,
    'live', s.live_price_robux, 'base', s.base_price_robux);
end $$;

create or replace function public.shirt_sweep_due()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from roblox_shirt_state s
     where s.order_id is not null and s.expires_at > now()
       and exists (select 1 from orders o where o.id = s.order_id and o.status = 'pending')
       and coalesce(s.live_price_robux, -1) <> s.price_robux
       and s.updated_at < now() - interval '20 seconds');
$$;

revoke all on function public.shirt_desired_price() from public, anon, authenticated;
revoke all on function public.shirt_sweep_due() from public, anon, authenticated;
