-- Download records (Terms 1.1(d): one successful download per licence).
--
-- One row per download link given to a buyer: which order and item, the exact file version,
-- account or guest, the time and the IP address. The file server (dl.php) then reports the bytes
-- it sent. `sent` joins the pieces of a paused and resumed download, and finished_at is set once
-- the pieces cover the whole file.
--
-- Written by get-download-url (service role) only; staff read it on the order page.

create table if not exists public.download_log (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders(id) on delete cascade,
  order_item_id  uuid references public.order_items(id) on delete set null,
  order_addon_id uuid references public.order_addons(id) on delete set null,
  product_slug   text,
  title          text,
  storage_path   text not null,
  file_name      text,
  via            text not null check (via in ('account', 'guest')),
  ip             text,
  requested_at   timestamptz not null default now(),
  file_bytes     bigint,
  sent           int8multirange not null default '{}',
  sent_bytes     bigint not null default 0,
  last_sent_at   timestamptz,
  finished_at    timestamptz
);

create index if not exists download_log_order_idx on public.download_log (order_id, requested_at desc);
create index if not exists download_log_item_idx on public.download_log (order_item_id) where order_item_id is not null;
create index if not exists download_log_addon_idx on public.download_log (order_addon_id) where order_addon_id is not null;

alter table public.download_log enable row level security;
revoke all on public.download_log from public, anon, authenticated;
grant select on public.download_log to authenticated;
grant select, insert, update, delete on public.download_log to service_role;

drop policy if exists download_log_select_admin on public.download_log;
create policy download_log_select_admin on public.download_log
  for select to authenticated using ((select public.is_admin()));

-- Saves that a link was given out and returns its id. The caller has already checked access.
-- With no order given (a download from the dashboard) the row goes on the buyer's paid order that
-- has not had a finished download yet, newest first, so two licences each get their own record.
-- A second click before the file starts reuses the same row.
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
              exists (select 1 from public.download_log d where d.order_item_id = i.id and d.finished_at is not null),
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
     and d.sent_bytes = 0
     and d.requested_at > now() - interval '2 minutes'
   order by d.requested_at desc limit 1;
  if v_id is not null then return v_id; end if;

  insert into public.download_log (order_id, order_item_id, order_addon_id, product_slug, title, storage_path, file_name, via, ip)
  values (v_order, v_item, p_addon, v_slug, v_title, p_path, p_file, p_via, p_ip)
  returning id into v_id;
  return v_id;
end
$fn$;

-- Adds the bytes the file server sent (first and last byte, both included) to a record.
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
         finished_at = coalesce(d.finished_at, case when v_sent @> int8range(0, p_size) then now() end)
   where d.id = p_id;
end
$fn$;

revoke execute on function public.download_log_start(uuid, text, uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.download_log_sent(uuid, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.download_log_start(uuid, text, uuid, uuid, text, text, text, text) to service_role;
grant execute on function public.download_log_sent(uuid, bigint, bigint, bigint) to service_role;

notify pgrst, 'reload schema';
