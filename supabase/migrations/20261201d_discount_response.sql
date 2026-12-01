-- How sales respond to a discount, learned from every past BuiltByBit sale event (2026-12-01).
--
-- For each sale event (purchases sharing a sale_event_id, at most 31 days long) and each
-- listing that had sold for at least 30 days before it: sales during the event vs the
-- listing's own normal daily rate over the 90 days before (event days left out), times the
-- event's length. Grouped by discount size (25 / 40 / 50 / 70 %).
-- Rows: product_slug '*' = all listings pooled, else per coldd product (bbb_imports link, else
-- the same name, like the ranking). The weekly-deals job turns these into a lift curve per
-- product (its own data shrunk toward the pooled curve) and picks the discount that brings in
-- the most money: (1 - discount) x lift.
-- 2026-12-01 pooled: 25% off 1.53x sales, 40% off 2.18x, 50% off 2.17x.

create or replace function public.catalog_discount_response()
returns table(product_slug text, bucket int, during numeric, expected numeric)
language sql
stable
security definer
set search_path = public
as $$
  with nm as (select name, slug from public.catalog_sale_name_matches()),
  plink as (
    select p.slug, b.resource_id from bbb_imports b join products p on p.id = b.product_id
    union
    select nm.slug, r.resource_id from bbb2_resources r join nm on nm.name = r.title
    where not exists (select 1 from bbb_imports b where b.resource_id = r.resource_id)
  ),
  buys as (
    select resource_id, created_at::date as d, sale_event_id,
           case when price_list > 0 then 100 * (1 - price_final / price_list) else 0 end as pct
    from bbb2_purchases
    where price_list > 0 and content_type = 'resource' and bundle_id is null
  ),
  ev as (
    select sale_event_id, min(d) as d0, max(d) as d1, avg(pct) as pct
    from buys where sale_event_id is not null
    group by sale_event_id having max(d) - min(d) <= 31
  ),
  evday as (select distinct gs::date as d from ev, generate_series(ev.d0, ev.d1, interval '1 day') gs),
  daily as (select resource_id, d, count(*)::numeric as n from buys group by 1, 2),
  daily_ne as (select x.* from daily x where not exists (select 1 from evday e where e.d = x.d)),
  firstsale as (select resource_id, min(d) as d from buys group by 1),
  ev_base as (
    select ev.sale_event_id, count(*)::numeric as basedays
    from ev cross join lateral generate_series(ev.d0 - 90, ev.d0 - 1, interval '1 day') g
    where not exists (select 1 from evday e where e.d = g::date)
    group by ev.sale_event_id
  ),
  dur as (select ev.sale_event_id, x.resource_id, sum(x.n) as n from ev join daily x on x.d between ev.d0 and ev.d1 group by 1, 2),
  base as (select ev.sale_event_id, x.resource_id, sum(x.n) as n from ev join daily_ne x on x.d between ev.d0 - 90 and ev.d0 - 1 group by 1, 2),
  per as (
    select ev.pct, f.resource_id, coalesce(du.n, 0) as during,
           coalesce(ba.n, 0) / nullif(eb.basedays, 0) * (ev.d1 - ev.d0 + 1) as expected
    from ev
    join firstsale f on f.d < ev.d0 - 30
    left join ev_base eb on eb.sale_event_id = ev.sale_event_id
    left join dur du on du.sale_event_id = ev.sale_event_id and du.resource_id = f.resource_id
    left join base ba on ba.sale_event_id = ev.sale_event_id and ba.resource_id = f.resource_id
  ),
  bucketed as (
    select resource_id, case when pct < 30 then 25 when pct < 45 then 40 when pct < 60 then 50 else 70 end as bucket, during, coalesce(expected, 0) as expected
    from per
  )
  select '*'::text, bucket, sum(during), round(sum(expected), 3) from bucketed group by bucket
  union all
  select pl.slug, b.bucket, sum(b.during), round(sum(b.expected), 3)
  from bucketed b join plink pl on pl.resource_id = b.resource_id
  group by pl.slug, b.bucket;
$$;
revoke all on function public.catalog_discount_response() from public, anon, authenticated;
