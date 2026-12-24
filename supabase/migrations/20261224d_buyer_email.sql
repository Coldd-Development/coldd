-- The buyer's email on a marketplace sale, in a column of its own (it used to sit in
-- buyer_name when a marketplace gave no other name). Needed later to match a buyer to
-- their purchases. Admins only: platform_sales has admin-only row access and no anon grant.
set local lock_timeout = '5s';

alter table public.platform_sales add column if not exists buyer_email text;

create index if not exists platform_sales_buyer_email_idx
  on public.platform_sales (buyer_email) where buyer_email is not null;

-- Every path that writes a sale (Payhip webhook, ingest, imports) sends the email as the
-- buyer's name when that is all it has: copy it over, always lower case.
create or replace function public.platform_sale_buyer_email()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  new.buyer_email := nullif(lower(btrim(new.buyer_email)), '');
  if new.buyer_email is null and btrim(coalesce(new.buyer_name, '')) ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    new.buyer_email := lower(btrim(new.buyer_name));
  end if;
  return new;
end;
$$;
revoke all on function public.platform_sale_buyer_email() from public, anon, authenticated;

drop trigger if exists platform_sale_buyer_email on public.platform_sales;
create trigger platform_sale_buyer_email before insert or update of buyer_name, buyer_email
  on public.platform_sales for each row execute function public.platform_sale_buyer_email();

-- Fills the emails a marketplace lists per order ([{ref, email}], ref = external_id).
-- Never replaces one already saved; says how many agreed or differed.
create or replace function public.fill_platform_sale_emails(p_platform text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_filled int; v_same int; v_diff int; v_known int;
begin
  with r as (
    select distinct on (x.ref) x.ref, lower(btrim(x.email)) as email
    from jsonb_to_recordset(p_rows) as x(ref text, email text)
    where x.ref is not null and x.email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    order by x.ref
  )
  select count(*), count(*) filter (where s.buyer_email = r.email),
         count(*) filter (where s.buyer_email is not null and s.buyer_email <> r.email)
    into v_known, v_same, v_diff
  from r join public.platform_sales s on s.platform = p_platform and s.external_id = r.ref;

  update public.platform_sales s set buyer_email = r.email
  from (select distinct on (x.ref) x.ref, lower(btrim(x.email)) as email
        from jsonb_to_recordset(p_rows) as x(ref text, email text)
        where x.ref is not null and x.email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
        order by x.ref) r
  where s.platform = p_platform and s.external_id = r.ref and s.buyer_email is null;
  get diagnostics v_filled = row_count;
  return jsonb_build_object('known', v_known, 'filled', v_filled, 'same', v_same, 'different', v_diff);
end;
$$;
revoke all on function public.fill_platform_sale_emails(text, jsonb) from public, anon, authenticated;
grant execute on function public.fill_platform_sale_emails(text, jsonb) to service_role;

-- Sales already saved with the email as the name.
update public.platform_sales set buyer_email = lower(btrim(buyer_name))
where buyer_email is null and btrim(coalesce(buyer_name, '')) ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$';

notify pgrst, 'reload schema';
