create or replace function public.robux_sale_price(p public.products)
 returns integer
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with v as (
    select coalesce(p.robux_price, 0)::float8 as r,
           coalesce(p.price_usd, 0)::float8 as u,
           coalesce(p.was_price, 0)::float8 as w,
           coalesce(l.disallow_sales, false) as ds,
           greatest(0, least(100, coalesce(l.max_discount_pct, 0)))::float8 as mp,
           coalesce(l.min_sale_robux, 0)::float8 as ms,
           coalesce(l.can_be_free, false) as cf
    from (select 1) one
    left join public.product_legal l on l.product_id = p.id
  ),
  s as (
    select v.*, floor((1 - u / w) * 100 + 0.5) as pct
    from v
    where not coalesce(p.robux_disabled, false) and not ds and r > 0 and u > 0 and w > u
  ),
  f as (
    select s.r, greatest(
             floor(s.r * (100 - s.pct) / 100 + 0.5),
             s.ms,
             case when s.mp > 0 then floor(s.r * (1 - s.mp / 100) + 0.5) else 0 end,
             case when s.cf then 0 else 1 end
           ) as sale
    from s
    where s.pct > 0
  )
  select case when f.sale < f.r then f.sale::integer end from f;
$function$;

revoke all on function public.robux_sale_price(public.products) from public;
grant execute on function public.robux_sale_price(public.products) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
