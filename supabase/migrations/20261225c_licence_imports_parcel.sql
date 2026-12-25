-- Parcel purchases on the import page too, matched with our own order records: by the linked
-- Roblox account, or by the Discord account this person signs in with. Downloading from
-- coldd.dev/parcel/<slug> keeps working as before (20261224e) and both end up as one licence.

create index if not exists platform_sales_parcel_discord_idx on public.platform_sales ((raw->'discord'->>'id')) where platform = 'parcel';

-- Every account this person has proven. needs_terms: false only for BuiltByBit.
create or replace function public.licence_proven_accounts(p_user uuid)
returns table (platform text, account text, name text, since timestamptz, needs_terms boolean)
language sql
stable
security definer
set search_path to ''
as $function$
  select m.platform, 'roblox:' || r.roblox_id, r.roblox_username, null::timestamptz, true
    from public.roblox_accounts r cross join (values ('creatorstore'), ('parcel')) m(platform)
   where r.user_id = p_user
  union all
  select 'parcel', 'discord:' || i.provider_id,
         coalesce(i.identity_data->'custom_claims'->>'global_name', i.identity_data->>'full_name', i.identity_data->>'name'), null, true
    from auth.identities i
   where i.user_id = p_user and i.provider = 'discord' and i.provider_id ~ '^\d{1,25}$'
  union all
  select a.platform, a.account, coalesce(a.name, substr(a.account, strpos(a.account, ':') + 1)),
         case when a.platform = 'builtbybit' then a.proven_at end, a.platform <> 'builtbybit'
    from public.licence_accounts a where a.user_id = p_user
$function$;

create or replace function public.add_licences_for_user(p_user uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_terms jsonb;
  v_acc   record;
  v_added integer := 0;
begin
  select c.accepted into v_terms from public.licence_consents c where c.user_id = p_user;
  for v_acc in select * from public.licence_proven_accounts(p_user) a where v_terms is not null or not a.needs_terms loop
    v_added := v_added + (select count(*) from public.import_licences(p_user, v_acc.platform, v_acc.account,
      case when v_acc.needs_terms then v_terms end, null, v_acc.since) x where x.added);
  end loop;
  return v_added;
end
$function$;

-- One row per product, the marketplace it is already held from first.
create or replace function public.licences_for_user(p_user uuid)
returns table (platform text, account_name text, slug text, title text, image text, sold_at timestamptz, in_library boolean)
language sql
stable
security definer
set search_path to ''
as $function$
  select x.platform, x.name, x.slug, x.title, x.image, x.sold_at, x.held
    from (
      select distinct on (l.product_id) a.platform, a.name, l.slug, l.title, l.image, l.sold_at,
             exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
                      where o.user_id = p_user and o.status = 'paid' and not o.is_test and i.product_id = l.product_id) as held
        from public.licence_proven_accounts(p_user) a
        cross join lateral public.licence_sales(a.platform, a.account) l
       order by l.product_id,
                exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
                         where o.user_id = p_user and o.status = 'paid' and i.product_id = l.product_id and o.imported_from = a.platform) desc,
                l.sold_at desc) x
   order by x.held, x.sold_at desc
$function$;

create or replace function public.licences_catch_up(p_all boolean default false)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user  uuid;
  v_ended uuid[];
  v_added integer := 0;
begin
  with ended as (
    update public.orders o
       set status = 'revoked',
           refund_reason = 'Refunded on ' || case s.platform when 'payhip' then 'Payhip' when 'clearlydev' then 'ClearlyDev' when 'parcel' then 'Parcel' else 'the Creator Store' end
      from public.platform_sales s
     where s.id = o.platform_sale_id and o.status = 'paid' and o.imported_from = s.platform
       and (s.status = 'refunded'
            or (jsonb_typeof(s.raw->'refund'->'items') = 'array' and exists (
                  select 1 from jsonb_array_elements_text(s.raw->'refund'->'items') x(name)
                   where public.licence_product_named(x.name)::text = right(o.import_ref, 36))))
    returning o.user_id)
  select array_agg(distinct e.user_id) into v_ended from ended e where e.user_id is not null;

  for v_user in
    select r.user_id
      from public.licence_consents c
      join public.roblox_accounts r on r.user_id = c.user_id
      join public.platform_sales s on s.status = 'paid'
       and ((s.platform = 'creatorstore' and s.buyer_ref = r.roblox_id) or (s.platform = 'parcel' and s.buyer_ref = 'roblox:' || r.roblox_id))
     where (p_all or s.created_at > now() - interval '3 days')
       and not exists (select 1 from public.orders o where o.platform_sale_id = s.id)
    union
    select i.user_id
      from public.licence_consents c
      join auth.identities i on i.user_id = c.user_id and i.provider = 'discord'
      join public.platform_sales s on s.platform = 'parcel' and s.status = 'paid' and s.raw->'discord'->>'id' = i.provider_id
     where (p_all or s.created_at > now() - interval '3 days')
       and not exists (select 1 from public.orders o where o.platform_sale_id = s.id)
    union
    select a.user_id
      from public.licence_consents c
      join public.licence_accounts a on a.user_id = c.user_id and a.platform in ('payhip', 'clearlydev')
      join public.platform_sales s on s.buyer_email = substr(a.account, 7) and s.platform = a.platform and s.status = 'paid'
     where (p_all or s.created_at > now() - interval '3 days')
       and not exists (select 1 from public.orders o where o.platform_sale_id = s.id)
    union
    select a.user_id
      from public.licence_accounts a
      join public.bbb2_purchases b on b.buyer_id = substring(a.account from '^builtbybit:(\d{1,18})$')::bigint
     where a.platform = 'builtbybit' and b.content_type = 'resource' and b.created_at >= a.proven_at
       and (p_all or b.created_at > now() - interval '3 days')
       and not exists (select 1 from public.orders o where o.bbb_purchase_id = b.purchase_id)
    union
    select unnest(v_ended)
  loop
    begin
      v_added := v_added + public.add_licences_for_user(v_user);
    exception when others then
      raise warning 'licences_catch_up: %', sqlerrm;
    end;
  end loop;

  delete from public.licence_email_codes c where c.expires_at < now() - interval '1 day';
  return v_added;
end
$function$;

revoke all on function public.licence_proven_accounts(uuid) from public, anon, authenticated;
grant execute on function public.licence_proven_accounts(uuid) to service_role;

notify pgrst, 'reload schema';
