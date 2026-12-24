-- Licences bought on another marketplace, added to the buyer's coldd.dev Library.
--
-- An import is an order with source 'granted' (so sales figures, rankings and sale alerts
-- skip it already) plus:
--   imported_from     the marketplace
--   import_ref        <marketplace>:<account that was proven>:<product id>
--   platform_sale_id  the matching sale in platform_sales, which holds the real date and price
-- paid_at stays empty: nothing was paid here, and the emails sent after a purchase go by it.
--
-- One licence sits in one coldd account at a time. When the same marketplace account, or the
-- same sale, is proven from another coldd account, the licence moves there.

alter table public.orders
  add column if not exists imported_from text,
  add column if not exists import_ref text,
  add column if not exists platform_sale_id uuid references public.platform_sales(id) on delete set null;

alter table public.orders drop constraint if exists orders_imported_from_check;
alter table public.orders add constraint orders_imported_from_check check (
  (imported_from is null and import_ref is null)
  or (imported_from in ('parcel', 'builtbybit', 'creatorstore', 'payhip', 'clearlydev') and import_ref is not null and source = 'granted')
);

create unique index if not exists orders_import_ref_key on public.orders (import_ref) where import_ref is not null and status = 'paid';
create unique index if not exists orders_import_sale_key on public.orders (platform_sale_id) where platform_sale_id is not null and status = 'paid';

-- p_account: 'roblox:<id>', 'discord:<id>', 'builtbybit:<id>' or 'email:<address>', already
-- proven by the caller. Returns the order that now holds the licence, or null.
create or replace function public.import_licence(p_user uuid, p_platform text, p_account text, p_product uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ref   text := p_platform || ':' || p_account || ':' || p_product;
  v_slug  text;
  v_title text;
  v_sale  uuid;
  v_order uuid;
begin
  if p_user is null or p_product is null or p_account is null or p_account !~ '^(roblox|discord|builtbybit|email):[^[:space:]]{1,200}$' then
    return null;
  end if;
  select p.slug, p.title into v_slug, v_title from public.products p where p.id = p_product and p.is_active;
  if v_slug is null then return null; end if;

  perform pg_advisory_xact_lock(hashtextextended('licence-import:' || p_product, 0));

  select s.id into v_sale
    from public.platform_sales s
   where s.platform = p_platform
     and s.status = 'paid'
     and (s.buyer_ref = p_account
          or (p_account like 'discord:%' and s.raw->'discord'->>'id' = substr(p_account, 9))
          or (p_account like 'email:%' and lower(s.buyer_email) = lower(substr(p_account, 7))))
     and (s.product_id = p_product
          or (s.product_id is null and exists (
                select 1 from public.catalog_name_match_cache c
                 where c.slug = v_slug and lower(btrim(c.name)) = lower(btrim(s.product_name)))))
   order by s.sold_at desc
   limit 1;

  select o.id into v_order
    from public.orders o
   where o.status = 'paid'
     and o.imported_from = p_platform
     and (o.import_ref = v_ref or o.platform_sale_id = v_sale)
   order by (o.import_ref = v_ref) desc, o.created_at
   limit 1;
  if v_order is not null then
    update public.orders o
       set import_ref = v_ref,
           user_id = p_user,
           platform_sale_id = case
             when o.platform_sale_id is not null then o.platform_sale_id
             when exists (select 1 from public.orders x where x.platform_sale_id = v_sale and x.status = 'paid') then null
             else v_sale end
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
                             imported_from, import_ref, platform_sale_id, review_email_sent_at)
  values (p_user, 'paid', 'usd', 0, 0, 0, 'granted', p_platform, v_ref, v_sale, now())
  returning id into v_order;
  insert into public.order_items (order_id, product_id, product_slug, title, licence, unit_price_usd, qty)
  values (v_order, p_product, v_slug, v_title, 'standard', 0, 1);
  return v_order;
end
$function$;

revoke all on function public.import_licence(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.import_licence(uuid, text, text, uuid) to service_role;

-- No receipt for an import: the marketplace already sent one.
create or replace function public.queue_paid_order_receipt()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
 if new.status='paid' and new.imported_from is null and (tg_op='INSERT' or old.status is distinct from 'paid') then
 insert into email_delivery_queue(dedupe_key,kind,category,order_id) values('receipt/'||new.id,'service','receipt',new.id) on conflict(dedupe_key) do nothing;
 end if;
 return new;
end $function$;

notify pgrst, 'reload schema';
