-- Licence imports for every marketplace (20261224e built them for Parcel).
--
-- Who a buyer is on each marketplace, already proven before anything here is called:
--   creatorstore         the linked Roblox account (roblox_accounts)
--   payhip, clearlydev   an email address confirmed with a code (licence_accounts)
--   builtbybit           a BuiltByBit sign-in (licence_accounts)
-- One agreement to the Terms (licence_consents) covers every marketplace except BuiltByBit,
-- including what the buyer buys there later. licences_catch_up() adds those later purchases
-- and ends the licences of refunded sales.
--
-- An email address is never written into orders.import_ref, only its sha256.

alter table public.orders add column if not exists bbb_purchase_id bigint;

-- One sale can hold several products, so it backs one import per product.
drop index if exists public.orders_import_sale_key;
create unique index orders_import_sale_key on public.orders (platform_sale_id, right(import_ref, 36)) where platform_sale_id is not null and status = 'paid';
create unique index if not exists orders_import_bbb_key on public.orders (bbb_purchase_id) where bbb_purchase_id is not null and status = 'paid';
create index if not exists platform_sales_buyer_ref_idx on public.platform_sales (buyer_ref) where buyer_ref is not null;
create index if not exists bbb2_purchases_buyer_idx on public.bbb2_purchases (buyer_id);

create table if not exists public.licence_accounts (
  platform   text not null check (platform in ('payhip', 'clearlydev', 'builtbybit')),
  account    text not null check (account ~ '^(email|builtbybit):[^[:space:]]{1,254}$' and account = lower(account)),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text,
  proven_at  timestamptz not null default now(),
  checked_at timestamptz,
  primary key (platform, account)
);
create index if not exists licence_accounts_user_idx on public.licence_accounts (user_id);

create table if not exists public.licence_consents (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  accepted jsonb not null
);

create table if not exists public.licence_email_codes (
  user_id    uuid not null references auth.users(id) on delete cascade,
  email      text not null,
  code_hash  text not null,
  sent_at    timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts   integer not null default 0,
  primary key (user_id, email)
);

alter table public.licence_accounts enable row level security;
alter table public.licence_consents enable row level security;
alter table public.licence_email_codes enable row level security;
revoke all on public.licence_accounts, public.licence_consents, public.licence_email_codes from anon, authenticated;
grant all on public.licence_accounts, public.licence_consents, public.licence_email_codes to service_role;

-- The product on sale here for a name something was sold under. Two products can share a name
-- (a free one and a paid one): the dearer one, never both.
create or replace function public.licence_product_named(p_name text)
returns uuid
language sql
stable
security definer
set search_path to ''
as $function$
  select p.id
    from public.catalog_name_match_cache c
    join public.products p on p.slug = c.slug and p.is_active
   where c.name = p_name
   order by p.price_usd desc nulls last, p.created_at, p.id
   limit 1
$function$;

-- The products still on sale here behind a set of BuiltByBit listings.
create or replace function public.licence_bbb_products(p_resources bigint[])
returns table (resource_id bigint, product_id uuid)
language sql
stable
security definer
set search_path to ''
as $function$
  select i.resource_id, p.id
    from public.bbb_imports i
    join public.products p on p.id = i.product_id and p.is_active
   where i.resource_id = any (p_resources)
  union
  select r.resource_id, n.id
    from public.bbb2_resources r
    cross join lateral public.licence_product_named(r.title) n(id)
   where r.resource_id = any (p_resources) and n.id is not null
     and not exists (select 1 from public.bbb_imports i where i.resource_id = r.resource_id and i.product_id is not null)
$function$;

-- What one marketplace account has bought and still holds, one row per product still on sale here.
create or replace function public.licence_sales(p_platform text, p_account text)
returns table (product_id uuid, slug text, title text, image text, sale_id uuid, purchase_id bigint, sold_at timestamptz)
language sql
stable
security definer
set search_path to ''
as $function$
  with sales as (
    select s.id, s.product_id, s.product_name, s.quantity, s.raw, s.sold_at
      from public.platform_sales s
     where s.platform = p_platform and s.status = 'paid'
       and case
         when p_platform = 'creatorstore' then s.buyer_ref = substring(p_account from '^roblox:(\d{1,20})$')
         when p_platform = 'parcel' then s.buyer_ref = p_account
           or (p_account like 'discord:%' and s.raw->'discord'->>'id' = substr(p_account, 9))
         when p_platform in ('payhip', 'clearlydev') then s.buyer_email = lower(substring(p_account from '^email:(.+)$'))
         else false end
  ),
  bbb as (
    select b.purchase_id, b.resource_id, b.created_at
      from public.bbb2_purchases b
     where p_platform = 'builtbybit' and b.content_type = 'resource'
       and b.buyer_id = substring(p_account from '^builtbybit:(\d{1,18})$')::bigint
  ),
  hits as (
    select s.product_id, s.id as sale_id, null::bigint as purchase_id, s.sold_at
      from sales s where s.product_id is not null
    union all
    select public.licence_product_named(n.name), s.id, null, s.sold_at
      from sales s
      cross join lateral public.platform_sale_names(s.product_name, s.quantity, s.raw->'items') n(name)
     where s.product_id is null
       and not coalesce(s.raw->'refund'->'items' ? n.name, false)
    union all
    select m.product_id, null, b.purchase_id, b.created_at
      from bbb b
      join public.licence_bbb_products(array(select x.resource_id from bbb x)) m on m.resource_id = b.resource_id
  )
  select distinct on (p.id) p.id, p.slug, p.title, p.image, h.sale_id, h.purchase_id, h.sold_at
    from hits h
    join public.products p on p.id = h.product_id and p.is_active
   order by p.id, h.sold_at desc
$function$;

-- Returns the order that now holds the licence, or null. p_held: the marketplace itself has just
-- said this account holds the licence, so a sale on our records is not needed.
drop function if exists public.import_licence(uuid, text, text, uuid);
create function public.import_licence(p_user uuid, p_platform text, p_account text, p_product uuid, p_held boolean default false)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ref      text;
  v_slug     text;
  v_title    text;
  v_sale     uuid;
  v_purchase bigint;
  v_order    uuid;
begin
  if p_user is null or p_product is null or p_account is null or p_account !~ '^(roblox|discord|builtbybit|email):[^[:space:]]{1,254}$' then
    return null;
  end if;
  select p.slug, p.title into v_slug, v_title from public.products p where p.id = p_product and p.is_active;
  if v_slug is null then return null; end if;
  v_ref := p_platform || ':' || case when p_account like 'email:%'
      then 'email:' || encode(sha256(convert_to(lower(substr(p_account, 7)), 'UTF8')), 'hex')
      else p_account end || ':' || p_product;

  perform pg_advisory_xact_lock(hashtextextended('licence-import:' || p_product, 0));

  select l.sale_id, l.purchase_id into v_sale, v_purchase
    from public.licence_sales(p_platform, p_account) l where l.product_id = p_product;
  if v_sale is null and v_purchase is null and p_platform <> 'parcel' and not p_held then return null; end if;
  -- BuiltByBit ended it: only BuiltByBit saying it is active again brings it back.
  if v_purchase is not null and not p_held and exists (
       select 1 from public.orders o where o.bbb_purchase_id = v_purchase and o.status = 'revoked') then
    return null;
  end if;

  select o.id into v_order
    from public.orders o
   where o.status = 'paid'
     and o.imported_from = p_platform
     and (o.import_ref = v_ref or o.bbb_purchase_id = v_purchase
          or (o.platform_sale_id = v_sale and right(o.import_ref, 36) = p_product::text))
   order by (o.import_ref = v_ref) desc, o.created_at
   limit 1;
  if v_order is not null then
    update public.orders o
       set import_ref = v_ref,
           user_id = p_user,
           platform_sale_id = case
             when o.platform_sale_id is not null then o.platform_sale_id
             when exists (select 1 from public.orders x where x.platform_sale_id = v_sale and right(x.import_ref, 36) = p_product::text and x.status = 'paid') then null
             else v_sale end,
           bbb_purchase_id = case
             when o.bbb_purchase_id is not null then o.bbb_purchase_id
             when exists (select 1 from public.orders x where x.bbb_purchase_id = v_purchase and x.status = 'paid') then null
             else v_purchase end
     where o.id = v_order;
    return v_order;
  end if;

  select o.id into v_order
    from public.orders o
    join public.order_items i on i.order_id = o.id
   where o.user_id = p_user and o.status = 'paid' and not o.is_test and i.product_id = p_product
   order by o.created_at
   limit 1;
  if v_order is not null then return v_order; end if;

  insert into public.orders (user_id, status, currency, subtotal_usd, discount_usd, total_usd, source,
                             imported_from, import_ref, platform_sale_id, bbb_purchase_id, review_email_sent_at)
  values (p_user, 'paid', 'usd', 0, 0, 0, 'granted', p_platform, v_ref, v_sale, v_purchase, now())
  returning id into v_order;
  insert into public.order_items (order_id, product_id, product_slug, title, licence, unit_price_usd, qty)
  values (v_order, p_product, v_slug, v_title, 'standard', 0, 1);
  return v_order;
end
$function$;

-- Every licence of one proven account. p_held: the products the marketplace just confirmed.
-- p_since: only purchases made after this. Returns the products, added = new in this Library.
create or replace function public.import_licences(p_user uuid, p_platform text, p_account text, p_terms jsonb default null,
                                                  p_held uuid[] default null, p_since timestamptz default null)
returns table (product_id uuid, order_id uuid, added boolean)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_product uuid;
  v_had     boolean;
  v_order   uuid;
begin
  if p_terms is null and p_platform <> 'builtbybit' then return; end if;
  for v_product in
    select x.id from unnest(p_held) x(id) where p_held is not null
    union
    select l.product_id from public.licence_sales(p_platform, p_account) l
     where p_held is null and (p_since is null or l.sold_at >= p_since)
    order by 1
  loop
    v_had := exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
                      where o.user_id = p_user and o.status = 'paid' and not o.is_test and i.product_id = v_product);
    v_order := public.import_licence(p_user, p_platform, p_account, v_product, p_held is not null);
    continue when v_order is null;
    if p_terms is not null then
      update public.orders o set terms_accepted = p_terms
       where o.id = v_order and o.imported_from is not null and o.terms_accepted is null;
    end if;
    product_id := v_product; order_id := v_order; added := not v_had;
    return next;
  end loop;
end
$function$;

-- Everything the accounts this person has proven can bring in. Returns how many were added.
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
  for v_acc in
    select 'creatorstore' as platform, 'roblox:' || r.roblox_id as account, null::timestamptz as since
      from public.roblox_accounts r where r.user_id = p_user and v_terms is not null
    union all
    select a.platform, a.account, case when a.platform = 'builtbybit' then a.proven_at end
      from public.licence_accounts a where a.user_id = p_user and (a.platform = 'builtbybit' or v_terms is not null)
  loop
    v_added := v_added + (select count(*) from public.import_licences(p_user, v_acc.platform, v_acc.account,
      case when v_acc.platform = 'builtbybit' then null else v_terms end, null, v_acc.since) x where x.added);
  end loop;
  return v_added;
end
$function$;

-- What the import page shows: every product each proven account bought, and whether it is in the Library.
create or replace function public.licences_for_user(p_user uuid)
returns table (platform text, account_name text, slug text, title text, image text, sold_at timestamptz, in_library boolean)
language sql
stable
security definer
set search_path to ''
as $function$
  with accounts as (
    select 'creatorstore' as platform, 'roblox:' || r.roblox_id as account, r.roblox_username as name
      from public.roblox_accounts r where r.user_id = p_user
    union all
    select a.platform, a.account, coalesce(a.name, substr(a.account, 7)) from public.licence_accounts a where a.user_id = p_user
  )
  select a.platform, a.name, l.slug, l.title, l.image, l.sold_at,
         exists (select 1 from public.orders o join public.order_items i on i.order_id = o.id
                  where o.user_id = p_user and o.status = 'paid' and not o.is_test and i.product_id = l.product_id)
    from accounts a
    cross join lateral public.licence_sales(a.platform, a.account) l
   order by a.platform, l.sold_at desc
$function$;

-- One try at an emailed code. 'ok' uses it up.
create or replace function public.licence_code_check(p_user uuid, p_email text, p_hash text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_hash text;
begin
  update public.licence_email_codes c set attempts = c.attempts + 1
   where c.user_id = p_user and c.email = p_email and c.expires_at > now() and c.attempts < 5
  returning c.code_hash into v_hash;
  if v_hash is null then
    return case when exists (select 1 from public.licence_email_codes c where c.user_id = p_user and c.email = p_email and c.expires_at > now())
      then 'tries' else 'expired' end;
  end if;
  if v_hash is distinct from p_hash then return 'wrong'; end if;
  delete from public.licence_email_codes c where c.user_id = p_user and c.email = p_email;
  return 'ok';
end
$function$;

-- Every few minutes: refunded sales end their licence, new purchases join the Library.
-- p_all looks at every purchase instead of the last three days (once a day).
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
      join public.platform_sales s on s.buyer_ref = r.roblox_id and s.platform = 'creatorstore' and s.status = 'paid'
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

do $$
declare f text;
begin
  foreach f in array array[
    'licence_product_named(text)', 'licence_bbb_products(bigint[])', 'licence_sales(text, text)', 'import_licence(uuid, text, text, uuid, boolean)',
    'import_licences(uuid, text, text, jsonb, uuid[], timestamptz)', 'add_licences_for_user(uuid)', 'licences_for_user(uuid)',
    'licence_code_check(uuid, text, text)', 'licences_catch_up(boolean)']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

select cron.schedule('licences-catch-up', '3-58/5 * * * *', 'select public.licences_catch_up()');
select cron.schedule('licences-catch-up-all', '25 4 * * *', 'select public.licences_catch_up(true)');

notify pgrst, 'reload schema';
