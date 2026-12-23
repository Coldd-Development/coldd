-- What the file server sent is not what the buyer got: Cloudflare takes the whole file at once and
-- passes it on at the buyer's speed, so a download cut off half way still looked finished. The
-- buyer's page now counts the bytes that arrived and confirms them (received_at). The server's
-- figure stays as supporting evidence under its real name, sent_all_at.

alter table public.download_log rename column finished_at to sent_all_at;
alter table public.download_log add column if not exists received_bytes bigint;
alter table public.download_log add column if not exists received_at timestamptz;

create or replace function public.download_log_start(
  p_order uuid, p_slug text, p_addon uuid, p_user uuid,
  p_path text, p_file text, p_via text, p_ip text
) returns uuid
language plpgsql security definer set search_path = '' as $fn$
declare
  v_order uuid;
  v_item  uuid;
  v_title text;
  v_slug  text := p_slug;
  v_id    uuid;
begin
  if p_addon is not null then
    select a.order_id, a.title, a.product_slug into v_order, v_title, v_slug
      from public.order_addons a where a.id = p_addon;
  else
    select i.order_id, i.id, i.title into v_order, v_item, v_title
      from public.order_items i
      join public.orders o on o.id = i.order_id
     where i.product_slug = p_slug
       and case when p_order is not null then o.id = p_order
                else o.user_id = p_user and o.status = 'paid' end
     order by o.is_test nulls first,
              exists (select 1 from public.download_log d
                       where d.order_item_id = i.id and coalesce(d.received_at, d.sent_all_at) is not null),
              o.created_at desc
     limit 1;
  end if;
  if v_order is null then return null; end if;

  select d.id into v_id from public.download_log d
   where d.order_id = v_order
     and d.order_item_id is not distinct from v_item
     and d.order_addon_id is not distinct from p_addon
     and d.storage_path = p_path
     and d.ip is not distinct from p_ip
     and d.sent_bytes = 0 and d.received_at is null
     and d.requested_at > now() - interval '2 minutes'
   order by d.requested_at desc limit 1;
  if v_id is not null then return v_id; end if;

  insert into public.download_log (order_id, order_item_id, order_addon_id, product_slug, title, storage_path, file_name, via, ip)
  values (v_order, v_item, p_addon, v_slug, v_title, p_path, p_file, p_via, p_ip)
  returning id into v_id;
  return v_id;
end
$fn$;

create or replace function public.download_log_sent(p_id uuid, p_from bigint, p_to bigint, p_size bigint)
returns void
language plpgsql security definer set search_path = '' as $fn$
declare
  v_sent int8multirange;
begin
  if p_size <= 0 or p_from < 0 or p_to < p_from or p_to >= p_size then return; end if;
  select d.sent + int8multirange(int8range(p_from, p_to, '[]')) into v_sent
    from public.download_log d where d.id = p_id for update;
  if v_sent is null then return; end if;
  update public.download_log d
     set sent = v_sent,
         sent_bytes = (select coalesce(sum(upper(r) - lower(r)), 0) from unnest(v_sent) r),
         file_bytes = p_size,
         last_sent_at = now(),
         sent_all_at = coalesce(d.sent_all_at, case when v_sent @> int8range(0, p_size) then now() end)
   where d.id = p_id;
end
$fn$;

-- The buyer's page holds every byte of the file. Only the first confirmation counts, only within
-- a day of the click, and never with a size that differs from what the server sent.
create or replace function public.download_log_received(p_id uuid, p_bytes bigint)
returns void
language sql security definer set search_path = '' as $fn$
  update public.download_log d
     set received_at = now(), received_bytes = p_bytes
   where d.id = p_id
     and d.received_at is null
     and p_bytes > 0
     and d.requested_at > now() - interval '1 day'
     and (d.file_bytes is null or d.file_bytes = p_bytes);
$fn$;

revoke execute on function public.download_log_received(uuid, bigint) from public, anon, authenticated;
grant execute on function public.download_log_received(uuid, bigint) to service_role;

notify pgrst, 'reload schema';
