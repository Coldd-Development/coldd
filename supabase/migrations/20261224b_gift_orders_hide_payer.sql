-- A gift: the person receiving it must not be able to read who paid (receipt_email and
--    purchased_by_user_id sit on the order row). They read it through my_gift_orders() instead.
drop policy if exists orders_select_own on public.orders;
create policy orders_select_own on public.orders for select using (
  (select auth.uid()) = purchased_by_user_id
  or ((select auth.uid()) = user_id and (purchased_by_user_id is null or purchased_by_user_id = user_id))
);

create or replace function public.owns_order(p_order uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from orders o where o.id = p_order and o.user_id = (select auth.uid())) $$;
revoke all on function public.owns_order(uuid) from public, anon;
grant execute on function public.owns_order(uuid) to authenticated, service_role;

drop policy if exists order_items_select_own on public.order_items;
create policy order_items_select_own on public.order_items for select to authenticated using (public.owns_order(order_id));
drop policy if exists order_addons_select_own on public.order_addons;
create policy order_addons_select_own on public.order_addons for select to authenticated using (public.owns_order(order_id));

create or replace function public.my_gift_orders()
returns jsonb language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'created_at', o.created_at, 'status', o.status, 'source', o.source, 'received_gift', true,
    'order_items', (select coalesce(jsonb_agg(jsonb_build_object(
        'product_slug', i.product_slug, 'title', i.title, 'qty', i.qty, 'licence', i.licence,
        'products', (select jsonb_build_object('image', p.image) from products p where p.slug = i.product_slug))), '[]'::jsonb)
      from order_items i where i.order_id = o.id),
    'order_addons', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'addon_id', a.addon_id)), '[]'::jsonb)
      from order_addons a where a.order_id = o.id)
  ) order by o.created_at desc), '[]'::jsonb)
  from orders o
  where o.user_id = (select auth.uid()) and o.purchased_by_user_id is not null and o.purchased_by_user_id <> o.user_id
$$;
revoke all on function public.my_gift_orders() from public, anon;
grant execute on function public.my_gift_orders() to authenticated, service_role;
notify pgrst, 'reload schema';
