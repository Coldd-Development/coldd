-- The ranking refresh took 14.5 s of a 2-core database every 10 minutes (2026-12-23).
-- 10 s of it was catalog_sale_name_matches(), worked out twice from the same rows; most of
-- the rest compared every product with every BuiltByBit listing. The names are now kept in a
-- table and worked out again only when something they depend on changes, and the title
-- comparison goes through shared words. Same results; runs every 30 minutes.

create table if not exists public.catalog_name_match_cache (
  name text not null,
  slug text not null,
  primary key (name, slug)
);
create table if not exists public.catalog_name_match_state (
  id boolean primary key default true check (id),
  sig text not null,
  computed_at timestamptz not null default now()
);
alter table public.catalog_name_match_cache enable row level security;
alter table public.catalog_name_match_state enable row level security;
revoke all on public.catalog_name_match_cache, public.catalog_name_match_state from anon, authenticated;

create or replace function public.refresh_catalog_name_matches()
returns void language plpgsql security definer set search_path to 'public' as $fn$
declare
  v_sig text;
begin
  select md5(concat_ws('|',
    (select md5(string_agg(slug || chr(1) || coalesce(title, ''), chr(2) order by slug)) from products),
    (select md5(string_agg(resource_id::text || ':' || coalesce(product_id::text, ''), ',' order by resource_id, product_id)) from bbb_imports),
    (select md5(string_agg(resource_id::text || chr(1) || coalesce(title, ''), chr(2) order by resource_id)) from bbb2_resources),
    (select md5(string_agg(coalesce(alias, '') || chr(1) || coalesce(canonical, '') || chr(1) || coalesce(price_usd::text, ''), chr(2) order by id)) from product_name_aliases),
    (select md5(string_agg(h, '' order by h)) from (
      select distinct md5(coalesce(product_name, '') || chr(1) || coalesce(quantity::text, '') || chr(1)
        || coalesce((raw -> 'items')::text, '') || chr(1) || coalesce(amount_usd::text, '')) as h
      from platform_sales where product_id is null) s)
  )) into v_sig;
  if exists (select 1 from catalog_name_match_state st where st.sig = v_sig and st.computed_at > now() - interval '1 day')
     and exists (select 1 from catalog_name_match_cache) then
    return;
  end if;
  drop table if exists _names;
  create temp table _names on commit drop as
    select distinct m.name, m.slug from public.catalog_sale_name_matches() m where m.name is not null and m.slug is not null;
  delete from catalog_name_match_cache c where not exists (select 1 from _names n where n.name = c.name and n.slug = c.slug);
  insert into catalog_name_match_cache (name, slug) select n.name, n.slug from _names n on conflict do nothing;
  insert into catalog_name_match_state (id, sig, computed_at) values (true, v_sig, now())
    on conflict (id) do update set sig = excluded.sig, computed_at = excluded.computed_at;
end;
$fn$;

create or replace function public.catalog_name_matches()
returns table (name text, slug text) language sql stable security definer set search_path to 'public' as $fn$
  select c.name, c.slug from catalog_name_match_cache c
  union all
  select m.name, m.slug from public.catalog_sale_name_matches() m
  where not exists (select 1 from catalog_name_match_cache);
$fn$;
revoke all on function public.refresh_catalog_name_matches() from public, anon, authenticated;
revoke all on function public.catalog_name_matches() from public, anon, authenticated;
grant execute on function public.refresh_catalog_name_matches(), public.catalog_name_matches() to service_role;

do $do$
declare
  d text;
  n text;
  a int;
  b int;
begin
  d := pg_get_functiondef('public.catalog_rank_parts()'::regprocedure);
  n := replace(d, 'public.catalog_sale_name_matches()', 'public.catalog_name_matches()');
  if n = d then raise exception 'catalog_rank_parts: name source not found'; end if;
  execute n;

  d := pg_get_functiondef('public.catalog_demand_signals_compute()'::regprocedure);
  n := replace(d, 'public.catalog_sale_name_matches()', 'public.catalog_name_matches()');
  if n = d then raise exception 'demand: name source not found'; end if;
  d := n;
  n := replace(d, 'rw as (select res.title, res.toks, wt.w from', 'rw as (select res.resource_id as rid, res.title, res.toks, wt.w from');
  if n = d then raise exception 'demand: rw not found'; end if;
  a := position('  bbb as (' in n);
  b := position('  vw as (' in n);
  if a = 0 or b <= a then raise exception 'demand: bbb not found'; end if;
  n := substr(n, 1, a - 1) || $new$  -- direct: listings sold under this product's name; theme: similar listings, by shared title words
  pt as (select prod.slug, t.tok from prod cross join lateral unnest(prod.toks) t(tok)),
  rt as (select rw.rid, t.tok from rw cross join lateral unnest(rw.toks) t(tok)),
  shared as (select pt.slug, rt.rid, count(*)::numeric as k from pt join rt on rt.tok = pt.tok group by pt.slug, rt.rid),
  bbb_theme as (
    select s.slug, sum(rw.w * 0.5 * s.k / greatest(1, least(cardinality(prod.toks), cardinality(rw.toks)))) as theme
    from shared s
    join prod on prod.slug = s.slug
    join rw on rw.rid = s.rid
    where not exists (select 1 from nm_map mm where mm.name = rw.title and mm.slug = s.slug)
    group by s.slug
  ),
  bbb_direct as (select mm.slug, sum(rw.w) as direct from rw join nm_map mm on mm.name = rw.title group by mm.slug),
  bbb as (
    select prod.slug, coalesce(d.direct, 0) as direct, coalesce(t.theme, 0) as theme
    from prod
    left join bbb_direct d on d.slug = prod.slug
    left join bbb_theme t on t.slug = prod.slug
  ),
$new$ || substr(n, b);
  execute n;

  d := pg_get_functiondef('public.refresh_catalog_demand_cache()'::regprocedure);
  if position('refresh_catalog_name_matches' in d) = 0 then
    n := replace(d, E'begin\n  drop table if exists _demand;', E'begin\n  perform public.refresh_catalog_name_matches();\n  drop table if exists _demand;');
    if n = d then raise exception 'refresh: start not found'; end if;
    execute n;
  end if;
end
$do$;

select cron.alter_job((select jobid from cron.job where jobname = 'catalog-demand-cache'), schedule := '*/30 * * * *');
