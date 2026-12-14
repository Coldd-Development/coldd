-- Security audit 2026-12-14: function grants and marketing consent.
-- Several of these were already in place live; this commits them so the
-- repo (and any rebuild from it) matches.

-- check_rate_limit: Postgres grants EXECUTE to PUBLIC by default, and a
-- caller with a 0-second window could reset any limit. Server only.
revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- Robux pool RPCs: server only (a buyer must never set their own lease price).
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('lease_roblox_pass', 'set_roblox_pass_price', 'release_roblox_pass',
                               'increment_order_pass_switch_count', 'roblox_pool_stats')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Purchase-history RPCs answer only for the caller's own account.
create or replace function public.get_user_categories(p_user_id uuid)
 returns table(platform text, cat text)
 language sql stable security definer
 set search_path to 'public'
as $function$
  select distinct p.platform, p.cat
  from order_items oi
  join orders o on o.id = oi.order_id and o.status = 'paid'
  join products p on p.id = oi.product_id
  where o.user_id = p_user_id
    and (auth.role() = 'service_role' or p_user_id = auth.uid());
$function$;

create or replace function public.get_user_signal_terms(p_user_id uuid)
 returns text[]
 language sql stable security definer
 set search_path to 'public'
as $function$
  select coalesce(array_agg(distinct term), '{}')
  from public.catalog_signal_terms() cst
  join order_items oi on oi.product_id = cst.product_id
  join orders o on o.id = oi.order_id and o.status = 'paid'
  cross join lateral unnest(cst.terms) as term
  where o.user_id = p_user_id
    and (auth.role() = 'service_role' or p_user_id = auth.uid());
$function$;

create or replace function public.get_user_genres(p_user_id uuid)
 returns text[]
 language sql stable security definer
 set search_path to 'public'
as $function$
  select coalesce(array_agg(distinct g), '{}')
  from order_items oi
  join orders o on o.id = oi.order_id and o.status = 'paid'
  join products p on p.id = oi.product_id
  cross join lateral unnest(public.product_genres(p.title, p.description, p.cat, p.subcat)) as g
  where o.user_id = p_user_id
    and (auth.role() = 'service_role' or p_user_id = auth.uid());
$function$;

revoke all on function public.get_user_categories(uuid), public.get_user_signal_terms(uuid), public.get_user_genres(uuid) from public, anon;
grant execute on function public.get_user_categories(uuid), public.get_user_signal_terms(uuid), public.get_user_genres(uuid) to authenticated, service_role;

-- Marketing consent: email sign-ups are confirmed automatically, so a profile
-- only stands for its address once email_proven() says so. An unproven
-- profile can still opt OUT (that never sends mail), but it can no longer
-- re-subscribe an address or count as consent for campaigns.
create or replace function public.sync_profile_email_preference()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare opted boolean;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if new.marketing_unsubscribed is distinct from old.marketing_unsubscribed then opted := not new.marketing_unsubscribed;
  elsif new.notification_prefs->>'promotions' is distinct from old.notification_prefs->>'promotions' then opted := coalesce((new.notification_prefs->>'promotions')::boolean, false);
  else return new; end if;
  new.marketing_unsubscribed := not opted;
  new.notification_prefs := coalesce(new.notification_prefs, '{}') || jsonb_build_object('promotions', opted);
  if not opted then
    update marketing_optins set unsubscribed_at = now() where lower(email) = lower(new.email) and unsubscribed_at is null;
  elsif public.email_proven(new.id, new.email) then
    update marketing_optins set unsubscribed_at = null where lower(email) = lower(new.email);
  end if;
  return new;
end $function$;

create or replace function public.email_marketing_allowed(p_email text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select p_email is not null and p_email !~* '@roblox\.coldd\.internal$'
  and not exists(select 1 from email_suppressions where email = lower(p_email))
  and not exists(select 1 from profiles where lower(email) = lower(p_email) and (coalesce(banned, false) or marketing_unsubscribed or notification_prefs->>'promotions' = 'false'))
  and (exists(select 1 from marketing_optins where lower(email) = lower(p_email) and unsubscribed_at is null)
    or exists(select 1 from profiles p where lower(p.email) = lower(p_email) and p.notification_prefs->>'promotions' = 'true'
              and not p.marketing_unsubscribed and public.email_proven(p.id, p.email)));
$function$;
