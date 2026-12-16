-- catalog_sale_name_matches follows admin.js matchProduct again (2026-12-16):
-- 1. A name that is a BuiltByBit listing NOT imported into the shop is a product of its own: it never
--    name-matches a product imported from another listing ("Steal an Egg Template" landed on
--    "Steal an Egg Map Template", "Sci-Fi City Props" on "Sci Fi City").
-- 2. A name that is the title of an imported listing is that listing's product, whatever the shop calls
--    it ("Hospital Building 2" is the shop's "Hospital Building"), unless a listing of the same name is
--    not in the shop or the name is imported as several products.
-- 3. Priced aliases apply when every single-product sale of the name is within 10% (min US$0.50) of the
--    alias price, as admin.js canonName does per sale ("Steal an Egg Template Map" at US$9.99 is
--    "Steal an Egg Template Map 2").
create or replace function public.catalog_sale_name_matches()
 returns table(name text, slug text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with prods as (
    select p.slug, p.title, public.pm_norm(p.title) as n, public.pm_words(p.title) as w,
           exists (select 1 from bbb_imports b where b.product_id = p.id) as imp
    from products p
  ),
  lst as (
    select public.pm_norm(r.title) as k,
           min(p.slug) as slug,
           count(distinct p.slug) as nslug,
           bool_or(p.slug is null) as free
    from bbb2_resources r
    left join bbb_imports b on b.resource_id = r.resource_id
    left join products p on p.id = b.product_id
    where coalesce(r.title, '') <> ''
    group by 1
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
  sale_px as (
    select public.pm_norm(s.product_name) as k, min(s.amount_usd) as lo, max(s.amount_usd) as hi,
           bool_or(coalesce(s.amount_usd, 0) <= 0) as nopx
    from platform_sales s
    where s.product_id is null and coalesce(s.quantity, 1) <= 1
      and jsonb_typeof(s.raw->'items') is distinct from 'array'
    group by 1
  ),
  alias_px as (
    select distinct on (public.pm_norm(a.alias)) public.pm_norm(a.alias) as k, a.canonical
    from product_name_aliases a
    join sale_px sp on sp.k = public.pm_norm(a.alias)
    where a.price_usd > 0 and coalesce(a.alias, '') <> '' and coalesce(a.canonical, '') <> '' and not sp.nopx
      and abs(sp.lo - a.price_usd) <= greatest(0.5, a.price_usd * 0.1)
      and abs(sp.hi - a.price_usd) <= greatest(0.5, a.price_usd * 0.1)
    order by public.pm_norm(a.alias), a.canonical
  ),
  q as (
    select nm.name, public.pm_norm(c.c) as t, public.pm_words(c.c) as tw
    from names nm
    left join alias_px ap on ap.k = public.pm_norm(nm.name)
    left join alias al on al.k = public.pm_norm(nm.name)
    cross join lateral (select coalesce(ap.canonical, al.canonical, public.pm_untag(nm.name)) as c) c
  ),
  exact as (
    select q.name, p.slug from q join prods p on p.n = q.t where q.t <> ''
  ),
  linked as (
    select q.name, l.slug
    from q join lst l on l.k = q.t
    where q.t <> '' and l.nslug = 1 and not l.free
      and not exists (select 1 from exact e where e.name = q.name)
  ),
  cand as (
    select distinct q.name, pw.slug
    from q
    cross join lateral unnest(q.tw) qw(w)
    join (select pr.slug, pr.imp, u.w from prods pr cross join lateral unnest(pr.w) u(w)) pw on pw.w = qw.w
    where q.t <> ''
      and not exists (select 1 from exact e where e.name = q.name)
      and not exists (select 1 from linked k where k.name = q.name)
      and not (pw.imp and exists (select 1 from lst l where l.k = q.t and l.nslug = 0))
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
  select k.name, k.slug from linked k
  union
  select f.name, f.slug from fuzzy f;
$function$;
