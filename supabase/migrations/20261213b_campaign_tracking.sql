-- Campaign link tracking v2 (2026-12-13, before the launch promos).
--
-- v1 kept one counter per link (campaign_links.clicks), bumped with a
-- read-then-write from the edge function: every page load counted, clicks
-- arriving together overwrote each other, and nothing said when they came.
--
-- v2:
--   campaign_visits   one row per visitor per link per day (Australia/Hobart
--                     date). The visitor is a hash of IP + user agent with a
--                     salt that changes every day and is deleted after two
--                     days, so no IP is stored and nothing on the device is
--                     needed (works without analytics consent).
--   campaign_signups  the link an account came from, one row per account.
--   campaign_track_visit()  called by track-campaign-click; per-IP rate
--                     limited, atomic counter bump.
--   campaign_link_stats()   per-link totals and a daily series for the admin.
-- All service role only.

create table if not exists public.campaign_salts (
  day date primary key,
  salt text not null default (gen_random_uuid()::text || gen_random_uuid()::text)
);
alter table public.campaign_salts enable row level security;
revoke all on public.campaign_salts from anon, authenticated;

create table if not exists public.campaign_visits (
  id bigint generated always as identity primary key,
  code text not null,
  day date not null,
  visitor text not null,
  hits integer not null default 1,
  path text,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  unique (code, day, visitor)
);
create index if not exists campaign_visits_day_idx on public.campaign_visits (day);
alter table public.campaign_visits enable row level security;
revoke all on public.campaign_visits from anon, authenticated;

create table if not exists public.campaign_signups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now()
);
create index if not exists campaign_signups_code_idx on public.campaign_signups (code);
alter table public.campaign_signups enable row level security;
revoke all on public.campaign_signups from anon, authenticated;

create or replace function public.campaign_track_visit(p_code text, p_ip text, p_ua text, p_path text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'Australia/Hobart')::date;
  v_salt text;
  v_hash text;
begin
  if p_code is null or not exists (select 1 from campaign_links where code = p_code and active) then
    return false;
  end if;
  if not public.check_rate_limit('cmp:' || left(coalesce(p_ip, '?'), 64), 40, 600) then
    return false;
  end if;
  insert into campaign_salts (day) values (v_day) on conflict (day) do nothing;
  select salt into v_salt from campaign_salts where day = v_day;
  delete from campaign_salts where day < v_day - 1;
  v_hash := left(encode(sha256(convert_to(v_salt || '|' || coalesce(p_ip, '') || '|' || left(coalesce(p_ua, ''), 400), 'UTF8')), 'hex'), 32);
  insert into campaign_visits (code, day, visitor, path)
    values (p_code, v_day, v_hash, left(coalesce(p_path, '/'), 200))
    on conflict (code, day, visitor) do update set hits = campaign_visits.hits + 1, last_at = now();
  update campaign_links set clicks = clicks + 1 where code = p_code;
  return true;
end;
$$;
revoke execute on function public.campaign_track_visit(text, text, text, text) from public, anon, authenticated;
grant execute on function public.campaign_track_visit(text, text, text, text) to service_role;

-- Paid, non-test orders only. daily = [visitors, signups, orders] per day,
-- oldest first, matching "days".
create or replace function public.campaign_link_stats(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with days as (
    select g::date as d
    from generate_series((now() at time zone 'Australia/Hobart')::date - (greatest(p_days, 1) - 1),
                         (now() at time zone 'Australia/Hobart')::date, interval '1 day') g
  ),
  v as (select code, count(*) as visitors, sum(hits) as loads from campaign_visits group by code),
  s as (select code, count(*) as signups from campaign_signups group by code),
  o as (
    select campaign_code as code, count(*) as orders, sum(total_usd) as revenue
    from orders
    where campaign_code is not null and status = 'paid' and not coalesce(is_test, false)
    group by 1
  ),
  vd as (
    select code, day, count(*) as n from campaign_visits
    where day >= (select min(d) from days) group by 1, 2
  ),
  sd as (
    select code, (created_at at time zone 'Australia/Hobart')::date as day, count(*) as n
    from campaign_signups where created_at >= now() - make_interval(days => greatest(p_days, 1) + 1) group by 1, 2
  ),
  od as (
    select campaign_code as code, (coalesce(paid_at, created_at) at time zone 'Australia/Hobart')::date as day, count(*) as n
    from orders
    where campaign_code is not null and status = 'paid' and not coalesce(is_test, false)
      and coalesce(paid_at, created_at) >= now() - make_interval(days => greatest(p_days, 1) + 1)
    group by 1, 2
  )
  select jsonb_build_object(
    'days', (select jsonb_agg(d order by d) from days),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', l.code,
        'visitors', coalesce(v.visitors, 0),
        'loads', coalesce(v.loads, 0),
        'signups', coalesce(s.signups, 0),
        'orders', coalesce(o.orders, 0),
        'revenue', coalesce(o.revenue, 0),
        'daily', (
          select jsonb_agg(jsonb_build_array(
            coalesce((select vd.n from vd where vd.code = l.code and vd.day = days.d), 0),
            coalesce((select sd.n from sd where sd.code = l.code and sd.day = days.d), 0),
            coalesce((select od.n from od where od.code = l.code and od.day = days.d), 0)
          ) order by days.d) from days
        )
      ))
      from campaign_links l
      left join v on v.code = l.code
      left join s on s.code = l.code
      left join o on o.code = l.code
    ), '[]'::jsonb)
  );
$$;
revoke execute on function public.campaign_link_stats(integer) from public, anon, authenticated;
grant execute on function public.campaign_link_stats(integer) to service_role;

-- campaign_links was readable by anon and authenticated at the table level
-- (RLS kept rows admin-only). Admin reads go through admin-campaign-links.
revoke all on public.campaign_links from anon, authenticated;
