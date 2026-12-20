-- Tamper audit 2026-12-20 (#2, medium). The shop ranking and the weekly
-- deals (admin-weekly-deals picks its 4 deals of up to 40% from the same
-- score) counted raw beacon rows: product page views (track-pageview),
-- list impressions and product clicks (track-event). The only limit was 400
-- beacons per IP per 10 minutes, so a script could push one product up (or
-- spam a rival's page views to sink its conversion rate) and choose next
-- week's deal.
--
-- Both functions now store ip_key, a daily HMAC of the caller's IP
-- (_shared/visitor_key.ts). The scores count distinct ip_key per product, so
-- one IP adds at most one view, one impression and one click per product per
-- day. Rows from before this change have no key and count once per row, as
-- before (a list_view row naming the same product twice now counts once).
--
-- The counting lines are patched inside the live definitions, so nothing
-- else in these long functions is retyped; each replace must match or the
-- migration stops.
alter table public.page_views add column if not exists ip_key text;
alter table public.client_events add column if not exists ip_key text;

do $migration$
declare
  d text;
  n text;
  function_name text;
  pairs text[][];
  i int;
begin
  -- catalog_rank_parts: site_v (conversion denominator), imp, clk
  d := pg_get_functiondef('public.catalog_rank_parts()'::regprocedure);
  n := d;
  pairs := array[
    array[$a$'/$', '') as slug, count(*) as v
    from page_views where path like '/product/%'$a$,
          $a$'/$', '') as slug, count(distinct coalesce(ip_key, 'row:' || id::text)) as v
    from page_views where path like '/product/%'$a$],
    array[$a$select x.id as slug, count(*) as n from client_events e$a$,
          $a$select x.id as slug, count(distinct coalesce(e.ip_key, 'row:' || e.id::text)) as n from client_events e$a$],
    array[$a$select e.meta ->> 'id' as slug, count(*) as n from client_events e$a$,
          $a$select e.meta ->> 'id' as slug, count(distinct coalesce(e.ip_key, 'row:' || e.id::text)) as n from client_events e$a$]
  ];
  for i in 1 .. array_length(pairs, 1) loop
    if position(pairs[i][1] in n) = 0 then raise exception 'catalog_rank_parts: pattern % not found', i; end if;
    n := replace(n, pairs[i][1], pairs[i][2]);
  end loop;
  execute n;

  -- catalog_demand_signals_compute: vw (views, 14 days)
  d := pg_get_functiondef('public.catalog_demand_signals_compute()'::regprocedure);
  n := d;
  if position($a$'/$', '') as slug, count(*) as n
    from page_views$a$ in n) = 0 then raise exception 'catalog_demand_signals_compute: vw not found'; end if;
  n := replace(n, $a$'/$', '') as slug, count(*) as n
    from page_views$a$, $a$'/$', '') as slug, count(distinct coalesce(ip_key, 'row:' || id::text)) as n
    from page_views$a$);
  execute n;
end
$migration$;
