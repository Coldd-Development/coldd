-- Short campaign links: coldd.dev/<code> is answered by gate.php, which reads this map
-- (code -> destination path) with the publishable key and keeps it for a minute.
-- Codes are posted publicly in communities, so the map holds nothing private.
create or replace function public.campaign_link_targets()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(code, coalesce(nullif(destination, ''), '/')), '{}'::jsonb)
  from public.campaign_links
  where active;
$$;

revoke all on function public.campaign_link_targets() from public;
grant execute on function public.campaign_link_targets() to anon, authenticated, service_role;
