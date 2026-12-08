-- Defence in depth. The browser roles held TRUNCATE, TRIGGER and REFERENCES on
-- most public tables (Supabase's default grants). PostgREST never issues those,
-- but TRUNCATE ignores row level security, so a future SQL path for anon or
-- authenticated would empty a table whatever its policies say. Nothing in the
-- site needs them. New tables made by postgres no longer get them either.
do $$
declare
  t record;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
  loop
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated', t.relname);
  end loop;
end $$;

alter default privileges for role postgres in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;

alter function public.catalog_season_ramp(public.catalog_seasons, date) set search_path = public;
