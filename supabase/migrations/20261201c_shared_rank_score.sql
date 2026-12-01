-- One shared product score, worked out on the server every 10 minutes (2026-12-01).
--
-- Before this the shop (app.js conversionScore), checkout cross-sell, dashboard
-- recommendations and the weekly deals each had their own copy of the ranking maths.
-- refresh_catalog_demand_cache now stores a finished `score` per product (plus the parts
-- it is made of) in catalog_demand_cache, catalog_demand_signals() serves it, and every
-- list reads that one number. Only visitor-specific choices (interest places, owned
-- products, page variety, the learning place) are still made in the browser.
--
-- What the score is made of (all channels count the same; coldd.dev is one channel among
-- BuiltByBit, Creator Store, ClearlyDev, Payhip and Parcel, never extra weight):
--   money     each sale counted by what it brought in (USD), 30-day half-life over 180 days,
--             log-scaled against the best product; +120 for the best (was: sale counts)
--   keep      revenue-share products count a little less (50% share = -10% of the money part)
--   conv      expected revenue per product view: (purchases / views) from BuiltByBit's
--             90-day funnel plus coldd.dev views and orders, shrunk to the store average,
--             times price and keep; up to +25
--   bbb       demand for similar BuiltByBit listings (theme), +12 (unchanged)
--   views     coldd.dev product page views (14 days), +10 (unchanged)
--   reviews   Bayesian star average around 4.5 plus review count; below 4.5 now counts
--             1.5x harder
--   sale      a discount still helps, less than before: 6 + 0.15 per % off (50% = +13.5,
--             was +30)
--   fresh     new-product boost from the real release date (BuiltByBit listing if earlier)
--   price     4 x ln(1 + price) (unchanged)
--   resell    +8 when a resell licence exists (unchanged)
--   priority  +200 admin override (unchanged)
--   trend     selling faster in the last 14 days than its usual pace (>= 3 sales), up to +15
--   season    keyword match against catalog_seasons for the current date, up to +30
--   refunds   -60 x refunds / (refunds + sales + 5) over 365 days
--   learned   coldd.dev click-through from logged impressions, capped at +/-10 and only
--             counted as evidence builds (500 impressions for full weight)
-- The coldd.dev-only revenue rank (catalog_revenue_rank, +10) is no longer added: coldd.dev
-- orders are already in money.

-- ---------------------------------------------------------------------------------------
-- Seasons: keyword detection with a date ramp (starts, full strength between the peak
-- dates, fades out). Matched on whole words; a title match counts fully, description or
-- subcategory 40%. Used by the shop score, weekly deals and anything reading the score.
-- ---------------------------------------------------------------------------------------
create table if not exists public.catalog_seasons (
  name text primary key,
  keywords text[] not null,
  start_m int not null, start_d int not null,
  peak_start_m int not null, peak_start_d int not null,
  peak_end_m int not null, peak_end_d int not null,
  end_m int not null, end_d int not null,
  weight numeric not null default 1
);
alter table public.catalog_seasons enable row level security;
revoke all on public.catalog_seasons from anon, authenticated;

insert into public.catalog_seasons (name, keywords, start_m, start_d, peak_start_m, peak_start_d, peak_end_m, peak_end_d, end_m, end_d, weight) values
  ('Christmas', array['christmas','xmas','santa','santas','snowman','gingerbread','reindeer','krampus','nutcracker','mistletoe','festive','ornament','ornaments','wreath','elf','elves','sleigh','yule','candy cane','candy canes','north pole','holly'], 11, 10, 12, 1, 12, 25, 12, 28, 1),
  ('New Year', array['new year','new years','fireworks','firework','countdown'], 12, 20, 12, 28, 1, 1, 1, 4, 0.6),
  ('Winter', array['winter','snow','snowy','blizzard','igloo','ski','skiing','snowball','snowflake','snowflakes'], 11, 20, 12, 5, 2, 5, 2, 28, 0.4),
  ('Lunar New Year', array['lunar new year','chinese new year','lunar','lanterns'], 1, 12, 1, 22, 2, 12, 2, 20, 0.6),
  ('Valentine''s Day', array['valentine','valentines','cupid','romance','romantic'], 1, 25, 2, 5, 2, 14, 2, 15, 0.8),
  ('Easter', array['easter'], 3, 12, 3, 25, 4, 20, 4, 25, 0.8),
  ('Summer', array['summer','beach','tropical','surf','surfing','seaside'], 5, 25, 6, 15, 8, 20, 9, 5, 0.4),
  ('Halloween', array['halloween','pumpkin','pumpkins','spooky','haunted','ghost','ghosts','witch','witches','graveyard','skeleton','skeletons','trick or treat','jack o lantern'], 9, 20, 10, 10, 10, 31, 11, 2, 1)
on conflict (name) do update set keywords = excluded.keywords, start_m = excluded.start_m, start_d = excluded.start_d,
  peak_start_m = excluded.peak_start_m, peak_start_d = excluded.peak_start_d, peak_end_m = excluded.peak_end_m,
  peak_end_d = excluded.peak_end_d, end_m = excluded.end_m, end_d = excluded.end_d, weight = excluded.weight;

-- 0..1 strength of a season on day d (handles windows that wrap over New Year).
create or replace function public.catalog_season_ramp(s public.catalog_seasons, d date)
returns numeric language sql immutable as $$
  select coalesce(max(
    case
      when d < a or d > z then 0
      when d < pa then (d - a)::numeric / greatest(1, pa - a)
      when d <= pz then 1
      else (z - d)::numeric / greatest(1, z - pz)
    end), 0)
  from (
    select a, pa, pz, z from (
      select y,
        make_date(y, s.start_m, s.start_d) as a,
        make_date(y + case when (s.peak_start_m, s.peak_start_d) < (s.start_m, s.start_d) then 1 else 0 end, s.peak_start_m, s.peak_start_d) as pa,
        make_date(y + case when (s.peak_end_m, s.peak_end_d) < (s.start_m, s.start_d) then 1 else 0 end, s.peak_end_m, s.peak_end_d) as pz,
        make_date(y + case when (s.end_m, s.end_d) < (s.start_m, s.start_d) then 1 else 0 end, s.end_m, s.end_d) as z
      from (select extract(year from d)::int + o as y from generate_series(-1, 0) o) yy
    ) w
  ) win;
$$;

-- ---------------------------------------------------------------------------------------
-- The parts that need sales / funnel / refunds / seasons / impressions, per active product.
-- ---------------------------------------------------------------------------------------
create or replace function public.catalog_rank_parts()
returns table(product_slug text, released_at timestamptz, money_rank numeric, conv_rank numeric, trend numeric,
              season numeric, season_name text, refund_rate numeric, keep numeric, imp30 int, clk30 int)
language sql
stable
security definer
set search_path = public
as $$
  with nm as (select name, slug from public.catalog_sale_name_matches()),
  prod as (
    select p.id, p.slug, p.title, p.created_at, coalesce(p.price_usd, 0) as price,
           lower(coalesce(p.title, '')) as t_title,
           lower(coalesce(p.subcat, '') || ' ' || coalesce(p.description, '')) as t_more
    from products p where p.is_active
  ),
  -- every BuiltByBit listing that IS this product: the import link first, else the same name
  plink as (
    select p.slug, b.resource_id from bbb_imports b join products p on p.id = b.product_id
    union
    select nm.slug, r.resource_id from bbb2_resources r join nm on nm.name = r.title
    where not exists (select 1 from bbb_imports b where b.resource_id = r.resource_id)
  ),
  sales as (
    -- coldd.dev paid orders (no tests, no free grants)
    select p.slug, coalesce(o.paid_at, o.created_at) as t, coalesce(oi.unit_price_usd, 0) * greatest(coalesce(oi.qty, 1), 1) as usd, greatest(coalesce(oi.qty, 1), 1) as n
    from order_items oi
    join orders o on o.id = oi.order_id and o.status = 'paid' and not coalesce(o.is_test, false) and coalesce(o.source, '') <> 'granted'
    join products p on p.id = oi.product_id
    union all
    -- BuiltByBit
    select pl.slug, bp.created_at, coalesce(bp.price_final, 0), 1
    from bbb2_purchases bp join plink pl on pl.resource_id = bp.resource_id
    union all
    -- Creator Store, ClearlyDev, Payhip, Parcel by product id ...
    select pp.slug, s.sold_at, coalesce(s.amount_usd, 0), greatest(coalesce(s.quantity, 1), 1)
    from platform_sales s join products pp on pp.id = s.product_id
    where coalesce(s.status, '') <> 'refunded'
    union all
    -- ... else by each product name in the sale (the amount split between them)
    select nm.slug, s.sold_at, coalesce(s.amount_usd, 0) / greatest(1, cnt.k), 1
    from platform_sales s
    cross join lateral (select count(*) as k from public.platform_sale_names(s.product_name, s.quantity, s.raw -> 'items')) cnt
    cross join lateral public.platform_sale_names(s.product_name, s.quantity, s.raw -> 'items') sn(name)
    join nm on nm.name = sn.name
    where s.product_id is null and coalesce(s.status, '') <> 'refunded'
  ),
  money as (
    select slug,
           sum(usd * power(0.5, extract(epoch from (now() - t)) / 86400.0 / 30.0)) filter (where t > now() - interval '180 days') as m,
           coalesce(sum(n) filter (where t > now() - interval '14 days'), 0) as n14,
           coalesce(sum(n) filter (where t > now() - interval '180 days' and t <= now() - interval '14 days'), 0) as nprev,
           coalesce(sum(n) filter (where t > now() - interval '365 days'), 0) as n365
    from sales where slug is not null group by slug
  ),
  refunds as (
    select slug, count(*) as r from (
      select pp.slug from platform_sales s join products pp on pp.id = s.product_id
      where s.status = 'refunded' and s.sold_at > now() - interval '365 days'
      union all
      select nm.slug from platform_sales s
      cross join lateral public.platform_sale_names(s.product_name, s.quantity, s.raw -> 'items') sn(name)
      join nm on nm.name = sn.name
      where s.product_id is null and s.status = 'refunded' and s.sold_at > now() - interval '365 days'
      union all
      select p.slug from order_items oi join orders o on o.id = oi.order_id and o.status in ('refunded', 'partially_refunded')
      join products p on p.id = oi.product_id where o.created_at > now() - interval '365 days' and not coalesce(o.is_test, false)
    ) x group by slug
  ),
  funnel as (
    select pl.slug, sum(f.page_views) as v, sum(f.purchases) as b
    from bbb2_funnel f join plink pl on pl.resource_id = f.resource_id
    where f.period = '90' group by pl.slug
  ),
  site_v as (
    select regexp_replace(regexp_replace(path, '^/product/', ''), '/$', '') as slug, count(*) as v
    from page_views where path like '/product/%' and created_at > now() - interval '90 days' group by 1
  ),
  site_b as (
    select p.slug, sum(greatest(coalesce(oi.qty, 1), 1)) as b
    from order_items oi
    join orders o on o.id = oi.order_id and o.status = 'paid' and not coalesce(o.is_test, false) and coalesce(o.source, '') <> 'granted'
      and coalesce(o.paid_at, o.created_at) > now() - interval '90 days'
    join products p on p.id = oi.product_id group by p.slug
  ),
  g as (select (coalesce(sum(b), 0) + 1)::numeric / (coalesce(sum(v), 0) + 100) as gconv from funnel),
  keep as (
    select p.slug,
           case when l.license_types @> array['revenue_share'] then greatest(0, 1 - coalesce(l.revenue_share_pct, 50) / 100.0) else 1 end as k
    from prod p left join product_legal l on l.product_id = p.id
  ),
  ev as (
    select p.slug,
           (coalesce(f.b, 0) + coalesce(sb.b, 0) + 300 * g.gconv) / (coalesce(f.v, 0) + coalesce(sv.v, 0) + 300) * p.price * k.k as ev
    from prod p cross join g
    left join funnel f on f.slug = p.slug
    left join site_v sv on sv.slug = p.slug
    left join site_b sb on sb.slug = p.slug
    join keep k on k.slug = p.slug
  ),
  -- released: earliest of created_at and its BuiltByBit listings' publish dates
  rel as (
    select p.slug, least(p.created_at, min(r.published_at)) as released_at
    from prod p left join plink pl on pl.slug = p.slug left join bbb2_resources r on r.resource_id = pl.resource_id
    group by p.slug, p.created_at
  ),
  seas as (
    select p.slug, s.name,
           s.weight * public.catalog_season_ramp(s, (now() at time zone 'utc')::date)
           * case when p.t_title ~ ('\m(' || array_to_string(s.keywords, '|') || ')\M') then 1
                  when p.t_more ~ ('\m(' || array_to_string(s.keywords, '|') || ')\M') then 0.4 else 0 end as v
    from prod p cross join catalog_seasons s
  ),
  seas_best as (select distinct on (slug) slug, name, v from seas where v > 0 order by slug, v desc),
  -- coldd.dev list impressions / clicks (client_events list_view / product_click, 30 days)
  imp as (
    select x.id as slug, count(*) as n from client_events e
    cross join lateral jsonb_array_elements_text(coalesce(e.meta -> 'ids', '[]'::jsonb)) x(id)
    where e.type = 'list_view' and e.created_at > now() - interval '30 days' group by x.id
  ),
  clk as (
    select e.meta ->> 'id' as slug, count(*) as n from client_events e
    where e.type = 'product_click' and e.created_at > now() - interval '30 days' group by 1
  )
  select p.slug,
         rel.released_at,
         round(coalesce(ln(1 + coalesce(m.m, 0)) / nullif(max(ln(1 + coalesce(m.m, 0))) over (), 0), 0)::numeric, 4),
         round(coalesce(ln(1 + 100 * e.ev) / nullif(max(ln(1 + 100 * e.ev)) over (), 0), 0)::numeric, 4),
         -- trend: last 14 days vs its own usual pace (over the days it was live before that);
         -- products live under 6 weeks have no usual pace yet (the fresh boost covers them)
         round(case when coalesce(m.n14, 0) >= 3 and rel.released_at < now() - interval '42 days'
                    then least(1, greatest(0, ln((m.n14 + 1) / (m.nprev * 14.0
                           / greatest(14, least(166, extract(epoch from (now() - rel.released_at))::numeric / 86400 - 14)) + 1)) / ln(4)))
                    else 0 end::numeric, 4),
         round(coalesce(sb.v, 0)::numeric, 4),
         sb.name,
         round((coalesce(rf.r, 0)::numeric / (coalesce(rf.r, 0) + coalesce(m.n365, 0) + 5)), 4),
         round(k.k::numeric, 4),
         coalesce(imp.n, 0)::int,
         coalesce(clk.n, 0)::int
  from prod p
  join rel on rel.slug = p.slug
  join keep k on k.slug = p.slug
  join ev e on e.slug = p.slug
  left join money m on m.slug = p.slug
  left join refunds rf on rf.slug = p.slug
  left join seas_best sb on sb.slug = p.slug
  left join imp on imp.slug = p.slug
  left join clk on clk.slug = p.slug;
$$;
revoke all on function public.catalog_rank_parts() from public, anon, authenticated;
revoke all on function public.catalog_season_ramp(public.catalog_seasons, date) from public, anon, authenticated;

alter table public.catalog_demand_cache
  add column if not exists money_rank numeric not null default 0,
  add column if not exists conv_rank numeric not null default 0,
  add column if not exists trend numeric not null default 0,
  add column if not exists season numeric not null default 0,
  add column if not exists season_name text,
  add column if not exists refund_rate numeric not null default 0,
  add column if not exists keep numeric not null default 1,
  add column if not exists imp30 int not null default 0,
  add column if not exists clk30 int not null default 0,
  add column if not exists score numeric,
  add column if not exists parts jsonb;

create or replace function public.refresh_catalog_demand_cache()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  gctr numeric;
begin
  drop table if exists _demand;
  create temp table _demand on commit drop as select * from public.catalog_demand_signals_compute();
  delete from public.catalog_demand_cache where product_slug not in (select product_slug from _demand where product_slug is not null);
  insert into public.catalog_demand_cache (product_slug, bbb_rank, views_rank, sales_rank, computed_at)
  select product_slug, coalesce(bbb_rank, 0), coalesce(views_rank, 0), coalesce(sales_rank, 0), now() from _demand where product_slug is not null
  on conflict (product_slug) do update set bbb_rank = excluded.bbb_rank, views_rank = excluded.views_rank, sales_rank = excluded.sales_rank, computed_at = excluded.computed_at;

  drop table if exists _parts;
  create temp table _parts on commit drop as select * from public.catalog_rank_parts();
  update public.catalog_demand_cache c set
    released_at = x.released_at, money_rank = x.money_rank, conv_rank = x.conv_rank, trend = x.trend,
    season = x.season, season_name = x.season_name, refund_rate = x.refund_rate, keep = x.keep,
    imp30 = x.imp30, clk30 = x.clk30
  from _parts x where x.product_slug = c.product_slug;

  -- store-wide click-through, the prior every product's own CTR is shrunk toward
  select (sum(clk30) + 2)::numeric / (sum(imp30) + 100) into gctr from public.catalog_demand_cache;

  update public.catalog_demand_cache c set score = round((s.total)::numeric, 2), parts = s.parts
  from (
    select c2.product_slug, q.parts, (select sum(v::numeric) from jsonb_each_text(q.parts) j(k, v)) as total
    from public.catalog_demand_cache c2
    join products p on p.slug = c2.product_slug
    cross join lateral (
      select
        coalesce(p.rating, 0)::numeric as rating, coalesce(p.reviews_count, 0)::numeric as reviews,
        coalesce(p.price_usd, 0)::numeric as price, coalesce(p.was_price, 0)::numeric as was,
        coalesce(c2.released_at, p.created_at) as rel,
        (coalesce(c2.clk30, 0) + 100 * gctr)::numeric / (coalesce(c2.imp30, 0) + 100) as ctr
    ) b
    cross join lateral (
      select jsonb_build_object(
        'money', round(120 * c2.money_rank * (0.8 + 0.2 * c2.keep), 1),
        'conv', round(25 * c2.conv_rank, 1),
        'bbb', round(12 * c2.bbb_rank, 1),
        'views', round(10 * c2.views_rank, 1),
        'reviews', round(case when b.reviews > 0 then
                     ((b.rating * b.reviews + 4.5 * 3) / (b.reviews + 3) - 4.5) * 40
                       * case when (b.rating * b.reviews + 4.5 * 3) / (b.reviews + 3) < 4.5 then 1.5 else 1 end
                     + ln(1 + b.reviews) * 8 else 0 end, 1),
        'sale', round(case when b.was > b.price and b.was > 0 then 6 + (1 - b.price / b.was) * 100 * 0.15 else 0 end, 1),
        'fresh', round(greatest(0, 20 - extract(epoch from (now() - b.rel))::numeric / 86400 / 3), 1),
        'price', round(ln(1 + b.price) * 4, 1),
        'resell', case when p.resell_available then 8 else 0 end,
        'priority', case when p.priority then 200 else 0 end,
        'trend', round(15 * c2.trend, 1),
        'season', round(30 * c2.season, 1),
        'refunds', round(-60 * c2.refund_rate, 1),
        'learned', round(least(10, greatest(-10, 10 * ln(b.ctr / gctr))) * least(1, coalesce(c2.imp30, 0) / 500.0), 1)
      ) as parts
    ) q
  ) s
  where s.product_slug = c.product_slug;

  drop table if exists _terms;
  create temp table _terms on commit drop as select * from public.catalog_signal_terms_compute();
  delete from public.catalog_terms_cache where product_id not in (select product_id from _terms where product_id is not null);
  insert into public.catalog_terms_cache (product_id, product_slug, terms)
  select product_id, product_slug, coalesce(terms, '{}') from _terms where product_id is not null
  on conflict (product_id) do update set product_slug = excluded.product_slug, terms = excluded.terms;
end;
$$;

-- Served to every page (return type grows, so the function is replaced; same grants).
drop function if exists public.catalog_demand_signals();
create function public.catalog_demand_signals()
returns table(product_slug text, bbb_rank numeric, views_rank numeric, sales_rank numeric, released_at timestamptz,
              score numeric, money_rank numeric, conv_rank numeric, trend numeric, season numeric, season_name text,
              imp30 int, clk30 int)
language sql
stable
security definer
set search_path = public
as $$
  select c.product_slug, c.bbb_rank, c.views_rank, c.sales_rank, c.released_at,
         c.score, c.money_rank, c.conv_rank, c.trend, c.season, c.season_name, c.imp30, c.clk30
  from public.catalog_demand_cache c
  union all
  select s.product_slug, s.bbb_rank, s.views_rank, s.sales_rank, null::timestamptz,
         null::numeric, 0::numeric, 0::numeric, 0::numeric, 0::numeric, null::text, 0, 0
  from public.catalog_demand_signals_compute() s
  where not exists (select 1 from public.catalog_demand_cache);
$$;
grant execute on function public.catalog_demand_signals() to anon, authenticated;
