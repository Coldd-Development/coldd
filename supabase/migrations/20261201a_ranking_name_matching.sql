-- Shop ranking name matching (2026-12-01). A sale on another platform now counts for a
-- coldd.dev product by the same rules the admin Analytics and Orders pages use
-- (admin.js untagName / canonName / matchProduct): leading [TAG]s are dropped, a name
-- alias is applied, then an exact name wins, else one name's words must all be inside
-- the other's with only generic extra words, and numbers must agree unless they are a
-- descriptive tail. Before this only exact titles counted: "Combat VFX Asset Pack"
-- (BuiltByBit, ClearlyDev) never counted for "Combat VFX Pack", and "[COMPLETE] ..."
-- Creator Store names never matched.
-- A sale's names: its saved item list (multi-product ClearlyDev orders), else its name
-- split on ", " only when it holds more than one product, else the whole name (single
-- "City, Country" sales used to be split in two and missed).
-- Priced aliases (two products sharing a name) are left out: the ranking has no single
-- price per name to pick one with.

-- untagName: "[COMPLETE] Catch a Fish" -> "Catch a Fish"
create or replace function public.pm_untag(s text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(coalesce(s, ''), '^\s*(\[[^\]]*\]\s*)+', '')
$$;

-- bbbNorm: lower case letters and digits only, tags dropped
create or replace function public.pm_norm(s text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(public.pm_untag(s), '[^a-zA-Z0-9]+', '', 'g'))
$$;

-- pmWords: distinct words without stop words, bundle/bundles/packs/kit read as pack
create or replace function public.pm_words(s text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct w), '{}') from (
    select case x when 'bundle' then 'pack' when 'bundles' then 'pack' when 'packs' then 'pack' when 'kit' then 'pack' else x end as w
    from regexp_split_to_table(regexp_replace(replace(lower(public.pm_untag(s)), '&', ' and '), '[^a-z0-9]+', ' ', 'g'), ' ') x
  ) z
  where w <> '' and w not in ('the', 'a', 'an', 'and', 'of', 'for', 'with', 'roblox', 'asset', 'assets')
$$;

-- pmExtraOk, for a longer name that starts with the shorter one: what is left over must
-- not be just a number (or a number and a short word).
create or replace function public.pm_extra_ok(longer text, shorter text) returns boolean
language sql immutable set search_path = '' as $$
  select substr(longer, length(shorter) + 1) !~ '\d'
      or length(regexp_replace(substr(longer, length(shorter) + 1), '\d+', '', 'g')) >= 4
$$;

-- The product names one platform sale stands for.
create or replace function public.platform_sale_names(p_name text, p_qty integer, p_items jsonb)
returns setof text
language sql immutable set search_path = '' as $$
  with f as (
    select coalesce(case when jsonb_typeof(p_items) = 'array' then jsonb_array_length(p_items) end, 0) >= 2 as has_items
  )
  select btrim(i->>'name')
  from f, jsonb_array_elements(case when f.has_items then p_items else '[]'::jsonb end) i
  where coalesce(btrim(i->>'name'), '') <> ''
  union all
  select btrim(x)
  from f, regexp_split_to_table(case when not f.has_items and coalesce(p_qty, 1) > 1 then coalesce(p_name, '') else '' end, ',\s+') x
  where btrim(x) <> ''
  union all
  select p_name from f where not f.has_items and coalesce(p_qty, 1) <= 1 and coalesce(p_name, '') <> ''
$$;

-- Every sale name in use (BuiltByBit listing titles, platform sale names) and the
-- product(s) it is for. Exact names can point to several products with the same title
-- (as before); other matches point to the single best product, like matchProduct.
create or replace function public.catalog_sale_name_matches()
returns table(name text, slug text)
language sql stable security definer set search_path = 'public' as $$
  with prods as (
    select p.slug, p.title, public.pm_norm(p.title) as n, public.pm_words(p.title) as w from products p
  ),
  names as (
    select distinct x.name from (
      select r.title as name from bbb2_resources r
      union all
      select sn.name
      from platform_sales s
      cross join lateral public.platform_sale_names(s.product_name, s.quantity, s.raw->'items') sn(name)
      where s.product_id is null
    ) x
    where coalesce(x.name, '') <> ''
  ),
  alias as (
    select distinct on (public.pm_norm(a.alias)) public.pm_norm(a.alias) as k, a.canonical
    from product_name_aliases a
    where coalesce(a.price_usd, 0) <= 0 and coalesce(a.alias, '') <> '' and coalesce(a.canonical, '') <> ''
    order by public.pm_norm(a.alias), a.canonical
  ),
  q as (
    select nm.name, public.pm_norm(c.c) as t, public.pm_words(c.c) as tw
    from names nm
    left join alias al on al.k = public.pm_norm(nm.name)
    cross join lateral (select coalesce(al.canonical, public.pm_untag(nm.name)) as c) c
  ),
  exact as (
    select q.name, p.slug from q join prods p on p.n = q.t where q.t <> ''
  ),
  cand as (
    select distinct q.name, pw.slug
    from q
    cross join lateral unnest(q.tw) qw(w)
    join (select pr.slug, u.w from prods pr cross join lateral unnest(pr.w) u(w)) pw on pw.w = qw.w
    where q.t <> '' and not exists (select 1 from exact e where e.name = q.name)
  ),
  fit as (
    select c.name, p.slug, p.title, p.n, q.t, q.tw, p.w as pw, (q.tw <@ p.w) as a_in_b
    from cand c
    join q on q.name = c.name
    join prods p on p.slug = c.slug
    where cardinality(p.w) > 0 and (q.tw <@ p.w or p.w <@ q.tw)
  ),
  scored as (
    select f.name, f.slug, f.title, f.n,
           least(cardinality(f.tw), cardinality(f.pw))::numeric
             / (cardinality(f.tw) + cardinality(f.pw) - least(cardinality(f.tw), cardinality(f.pw))) as score
    from fit f
    cross join lateral (
      select length(f.n) >= 8 and length(f.t) >= 8
             and ((position(f.n in f.t) = 1 and public.pm_extra_ok(f.t, f.n))
               or (position(f.t in f.n) = 1 and public.pm_extra_ok(f.n, f.t))) as tail
    ) tl
    where not exists (
      select 1
      from unnest(case when f.a_in_b then f.pw else f.tw end) e(w)
      where not (e.w = any(case when f.a_in_b then f.tw else f.pw end))
        and not (case when e.w ~ '\d' then tl.tail
                      else e.w = any(array['pack', 'vfx', 'template', 'templates', 'system', 'map', 'game', 'full', 'complete', 'mega',
                                           'set', 'collection', 'model', 'models', 'animation', 'animations', 'effect', 'effects',
                                           'edition', 'version', 'premium', 'ultimate', 'hd', 'free', 'custom', 'scripted'])
                           or tl.tail end)
    )
  ),
  fuzzy as (
    select distinct on (s.name) s.name, s.slug
    from scored s
    order by s.name, s.score desc, length(s.n) desc, s.title, s.slug
  )
  select e.name, e.slug from exact e
  union
  select f.name, f.slug from fuzzy f;
$$;

revoke all on function public.pm_untag(text) from public, anon, authenticated;
revoke all on function public.pm_norm(text) from public, anon, authenticated;
revoke all on function public.pm_words(text) from public, anon, authenticated;
revoke all on function public.pm_extra_ok(text, text) from public, anon, authenticated;
revoke all on function public.platform_sale_names(text, integer, jsonb) from public, anon, authenticated;
revoke all on function public.catalog_sale_name_matches() from public, anon, authenticated;

-- PART 2 --

-- Same as 20261125a, with every sale name going through catalog_sale_name_matches().
create or replace function public.catalog_demand_signals_compute()
returns table(product_slug text, bbb_rank numeric, views_rank numeric, sales_rank numeric)
language sql
stable
security definer
set search_path to 'public'
as $$
  with nm_map as (
    select name, slug from public.catalog_sale_name_matches()
  ),
  titles as (
    select 'p:' || slug as id, coalesce(title, '') || ' ' || coalesce(description, '') as title from products where is_active
    union all
    select 'r:' || resource_id::text, coalesce(title, '') || ' ' || coalesce(summary, '') from bbb2_resources
  ),
  title_tokens as (
    select id, t as tok
    from titles, lateral (select distinct x as t from regexp_split_to_table(lower(title), '[^a-z0-9]+') x where length(x) >= 3) s
  ),
  tok_df as (select tok, count(*)::numeric as df from title_tokens group by tok),
  tot as (select greatest(count(*), 1)::numeric as n from titles),
  common(w) as (
    select tok from tok_df, tot where tok_df.df > 0.10 * tot.n and tot.n >= 50
  ),
  res as (
    select r.resource_id, r.title,
           array(select distinct t from regexp_split_to_table(lower(r.title), '[^a-z0-9]+') t
                 where length(t) >= 3 and t not in (select w from common)) as toks
    from bbb2_resources r
  ),
  wt as (
    select p.resource_id,
           sum(power(0.5, extract(epoch from (now() - p.created_at)) / 86400.0 / 30.0)) as w
    from bbb2_purchases p
    where p.created_at > now() - interval '120 days'
    group by p.resource_id
  ),
  rw as (select res.title, res.toks, wt.w from res join wt using (resource_id)),
  prod as (
    select pr.slug,
           array(select distinct t from regexp_split_to_table(lower(pr.title), '[^a-z0-9]+') t
                 where length(t) >= 3 and t not in (select w from common)) as toks
    from products pr
    where pr.is_active
  ),
  bbb as (
    -- direct: listings sold under this product's name; theme: similar listings
    select prod.slug,
           coalesce(sum(rw.w) filter (where mm.slug is not null), 0) as direct,
           coalesce(sum(
             rw.w * 0.5 *
             cardinality(array(select unnest(prod.toks) intersect select unnest(rw.toks)))::numeric /
             greatest(1, least(cardinality(prod.toks), cardinality(rw.toks)))
           ) filter (where mm.slug is null and cardinality(array(select unnest(prod.toks) intersect select unnest(rw.toks))) > 0), 0) as theme
    from prod
    left join rw on true
    left join nm_map mm on mm.name = rw.title and mm.slug = prod.slug
    group by prod.slug
  ),
  vw as (
    select regexp_replace(regexp_replace(path, '^/product/', ''), '/$', '') as slug, count(*) as n
    from page_views
    where path like '/product/%' and created_at > now() - interval '14 days'
    group by 1
  ),
  sales as (
    -- coldd.dev: paid orders (no tests, no free grants)
    select p.slug, coalesce(o.paid_at, o.created_at) as t
    from order_items oi
    join orders o on o.id = oi.order_id and o.status = 'paid' and not coalesce(o.is_test, false) and coalesce(o.source, '') <> 'granted'
    join products p on p.id = oi.product_id
    union all
    -- BuiltByBit: purchases of a listing sold under one of the product's names
    select mm.slug, bp.created_at
    from bbb2_purchases bp
    join bbb2_resources r on r.resource_id = bp.resource_id
    join nm_map mm on mm.name = r.title
    union all
    -- Creator Store, ClearlyDev, Payhip, Parcel: by product id
    select pp.slug, s.sold_at
    from platform_sales s
    join products pp on pp.id = s.product_id
    where coalesce(s.status, '') <> 'refunded'
    union all
    -- ... else by each product name in the sale
    select mm.slug, s.sold_at
    from platform_sales s
    cross join lateral public.platform_sale_names(s.product_name, s.quantity, s.raw->'items') sn(name)
    join nm_map mm on mm.name = sn.name
    where s.product_id is null and coalesce(s.status, '') <> 'refunded'
  ),
  sw as (
    select slug, sum(power(0.5, extract(epoch from (now() - t)) / 86400.0 / 30.0)) as w
    from sales
    where slug is not null and t > now() - interval '180 days'
    group by slug
  ),
  m as (
    select bbb.slug,
           0.7 * ln(1 + bbb.direct) + 0.3 * ln(1 + bbb.theme) as b,
           ln(1 + coalesce(vw.n, 0)) as v,
           ln(1 + coalesce(sw.w, 0)) as s
    from bbb
    left join vw on vw.slug = bbb.slug
    left join sw on sw.slug = bbb.slug
  )
  select m.slug,
         round((m.b / nullif(max(m.b) over (), 0))::numeric, 4),
         round((m.v / nullif(max(m.v) over (), 0))::numeric, 4),
         round((m.s / nullif(max(m.s) over (), 0))::numeric, 4)
  from m;
$$;
revoke all on function public.catalog_demand_signals_compute() from public, anon, authenticated;

-- PART 3 --

-- coldd.dev revenue rank (shop sort, checkout cross-sell): skip test orders and free
-- grants, like the sales count above. A $1.79 test order was the only revenue, so it
-- alone gave one product the full revenue boost.
create or replace function public.catalog_revenue_rank()
returns table(product_slug text, rank numeric)
language sql
stable
security definer
set search_path to 'public'
as $$
  with rev as (
    select p.slug, sum(oi.unit_price_usd * oi.qty) as revenue
    from order_items oi
    join orders o on o.id = oi.order_id and o.status = 'paid' and not coalesce(o.is_test, false) and coalesce(o.source, '') <> 'granted'
    join products p on p.id = oi.product_id
    where oi.licence <> 'resell'
    group by p.slug
  )
  select slug as product_slug,
         round((revenue / nullif(max(revenue) over (), 0))::numeric, 4) as rank
  from rev;
$$;

select public.refresh_catalog_demand_cache();
