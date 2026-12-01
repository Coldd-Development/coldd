-- "New product" boost counts from the product's real release, not from when it was added here.
--
-- Products imported from BuiltByBit (admin-bbb-import) get created_at = the import time, so a
-- listing that had been selling on BuiltByBit for months ranked as brand new for 60 days
-- (111 imports carried ~15 points each on 2026-12-01). The release date is now the earliest of
-- the product's own created_at and the published_at of every BuiltByBit listing that is this
-- product (bbb_imports link, or the same name by catalog_sale_name_matches, like sales).
--
-- It is worked out in the 10-minute refresh (refresh_catalog_demand_cache), so every new
-- import is handled automatically, and served with the ranks by catalog_demand_signals().
-- app.js uses it for the recency part of conversionScore only; the Newest sort and the
-- home "New releases" strip still use created_at.

alter table public.catalog_demand_cache add column if not exists released_at timestamptz;

create or replace function public.catalog_release_dates()
returns table(product_slug text, released_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  with nm as (select name, slug from public.catalog_sale_name_matches()),
  bbb as (
    select p.slug, r.published_at
    from public.bbb_imports b
    join public.products p on p.id = b.product_id
    join public.bbb2_resources r on r.resource_id = b.resource_id
    union all
    select nm.slug, r.published_at
    from public.bbb2_resources r
    join nm on nm.name = r.title
  )
  select p.slug, least(p.created_at, min(bbb.published_at))
  from public.products p
  left join bbb on bbb.slug = p.slug
  group by p.slug, p.created_at;
$$;
revoke all on function public.catalog_release_dates() from public, anon, authenticated;

create or replace function public.refresh_catalog_demand_cache()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  drop table if exists _demand;
  create temp table _demand on commit drop as select * from public.catalog_demand_signals_compute();
  delete from public.catalog_demand_cache where product_slug not in (select product_slug from _demand where product_slug is not null);
  insert into public.catalog_demand_cache (product_slug, bbb_rank, views_rank, sales_rank, computed_at)
  select product_slug, coalesce(bbb_rank, 0), coalesce(views_rank, 0), coalesce(sales_rank, 0), now() from _demand where product_slug is not null
  on conflict (product_slug) do update set bbb_rank = excluded.bbb_rank, views_rank = excluded.views_rank, sales_rank = excluded.sales_rank, computed_at = excluded.computed_at;

  update public.catalog_demand_cache c set released_at = d.released_at
  from public.catalog_release_dates() d
  where d.product_slug = c.product_slug and c.released_at is distinct from d.released_at;

  drop table if exists _terms;
  create temp table _terms on commit drop as select * from public.catalog_signal_terms_compute();
  delete from public.catalog_terms_cache where product_id not in (select product_id from _terms where product_id is not null);
  insert into public.catalog_terms_cache (product_id, product_slug, terms)
  select product_id, product_slug, coalesce(terms, '{}') from _terms where product_id is not null
  on conflict (product_id) do update set product_slug = excluded.product_slug, terms = excluded.terms;
end;
$$;

-- The return type gains released_at, so the function is replaced (same grants as before).
drop function if exists public.catalog_demand_signals();
create function public.catalog_demand_signals()
returns table(product_slug text, bbb_rank numeric, views_rank numeric, sales_rank numeric, released_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select c.product_slug, c.bbb_rank, c.views_rank, c.sales_rank, c.released_at from public.catalog_demand_cache c
  union all
  select s.product_slug, s.bbb_rank, s.views_rank, s.sales_rank, null::timestamptz from public.catalog_demand_signals_compute() s
  where not exists (select 1 from public.catalog_demand_cache);
$$;
grant execute on function public.catalog_demand_signals() to anon, authenticated;

select public.refresh_catalog_demand_cache();
