drop function if exists public.robux_sale_price(public.products);

create or replace function public.robux_sale_price_of(p public.products)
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

revoke all on function public.robux_sale_price_of(public.products) from public, anon, authenticated;

alter table public.products add column if not exists robux_sale_price integer;

create or replace function public.products_robux_sale_price()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  new.robux_sale_price := public.robux_sale_price_of(new);
  return new;
end
$function$;

revoke all on function public.products_robux_sale_price() from public, anon, authenticated;

drop trigger if exists products_robux_sale_price on public.products;
create trigger products_robux_sale_price
  before insert or update of robux_price, price_usd, was_price, robux_disabled, robux_sale_price on public.products
  for each row execute function public.products_robux_sale_price();

create or replace function public.product_legal_robux_sale_sync()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare pid uuid := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
begin
  update public.products p
     set robux_sale_price = public.robux_sale_price_of(p)
   where p.id = pid
     and p.robux_sale_price is distinct from public.robux_sale_price_of(p);
  return null;
end
$function$;

revoke all on function public.product_legal_robux_sale_sync() from public, anon, authenticated;

drop trigger if exists product_legal_robux_sale_sync on public.product_legal;
create trigger product_legal_robux_sale_sync
  after insert or update of min_sale_robux, max_discount_pct, disallow_sales, can_be_free or delete on public.product_legal
  for each row execute function public.product_legal_robux_sale_sync();

update public.products p
   set robux_sale_price = public.robux_sale_price_of(p)
 where p.robux_sale_price is distinct from public.robux_sale_price_of(p);

grant select (robux_sale_price) on public.products to anon, authenticated;

notify pgrst, 'reload schema';
