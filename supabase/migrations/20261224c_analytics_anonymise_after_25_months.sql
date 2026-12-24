-- LIVE since 2026-12-24, approved by the owner. No row is deleted: analytics older than 25 months only
-- lose what could recognise a browser (Privacy Policy 6.3). First affects data in November 2028.
create or replace function public.privacy_retention_run(p_batch integer default 20000)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_salt text := gen_random_uuid()::text || gen_random_uuid()::text;
  v_out jsonb := '{}'::jsonb;
  v_n integer;
begin
  update page_views t set
    session_id = 'a:' || substr(md5(t.session_id || v_salt), 1, 24),
    visitor_id = case when t.visitor_id is null then null else 'a:' || substr(md5(t.visitor_id || v_salt), 1, 24) end,
    created_at = date_trunc('day', t.created_at at time zone 'Australia/Sydney') at time zone 'Australia/Sydney',
    ip_key = null
  where t.id in (select id from page_views where created_at < (date_trunc('day', now() at time zone 'Australia/Sydney') - interval '25 months') at time zone 'Australia/Sydney'
                 and session_id not like 'a:%' order by created_at limit p_batch);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('page_views', v_n);

  update client_events t set
    session_id = 'a:' || substr(md5(coalesce(t.session_id, t.id::text) || v_salt), 1, 24),
    visitor_id = case when t.visitor_id is null then null else 'a:' || substr(md5(t.visitor_id || v_salt), 1, 24) end,
    created_at = date_trunc('day', t.created_at at time zone 'Australia/Sydney') at time zone 'Australia/Sydney',
    ip_key = null,
    meta = case when t.meta ->> 'q' ~ '@|(\d[ ().+-]*){6,}' then t.meta - 'q' else t.meta end
  where t.id in (select id from client_events where created_at < (date_trunc('day', now() at time zone 'Australia/Sydney') - interval '25 months') at time zone 'Australia/Sydney'
                 and (session_id is null or session_id not like 'a:%') order by created_at limit p_batch);
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('client_events', v_n);
  return v_out;
end $$;

revoke all on function public.privacy_retention_run(integer) from public, anon, authenticated;
grant execute on function public.privacy_retention_run(integer) to service_role;

select cron.schedule('privacy-retention', '50 3 * * *', $$select public.privacy_retention_run()$$);
