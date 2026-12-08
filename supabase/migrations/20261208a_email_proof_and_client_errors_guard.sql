-- Security review 2026-12-08 (tester findings).
--
-- 1. Email sign-ups are auto-confirmed, so an account's email address is
--    not proof the holder owns that inbox. email_proven() says whether it
--    is: coldd's emailed code was entered (profiles.email_verified) or a
--    Discord/Google sign-in vouches for the same address. Server code that
--    finds an account BY email (staff role, gifts, reseller links) or mails
--    marketing to it must check this first.
--
-- 2. client_errors: the browser logs errors here with the publishable key.
--    anon no longer holds SELECT/UPDATE/DELETE (RLS already hid every row;
--    now the request is refused outright), and a BEFORE INSERT guard caps
--    every field and drops rows past a per-IP and a global rate.

create or replace function public.email_proven(p_user uuid, p_email text)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(p_email, '') <> ''
    and p_email !~* '@roblox\.coldd\.internal$'
    and (
      exists (
        select 1 from public.profiles p
        where p.id = p_user and p.email_verified is true
          and lower(coalesce(p.email, '')) = lower(p_email)
      )
      or exists (
        select 1 from auth.identities i
        where i.user_id = p_user
          and i.provider <> 'email'
          and lower(coalesce(i.identity_data->>'email', '')) = lower(p_email)
          and coalesce((i.identity_data->>'email_verified')::boolean, false)
      )
    );
$$;

revoke all on function public.email_proven(uuid, text) from public, anon, authenticated;
grant execute on function public.email_proven(uuid, text) to service_role;

revoke select, update, delete on public.client_errors from anon;
revoke update, delete on public.client_errors from authenticated;

create or replace function public.client_errors_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  h json;
  ip text;
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  begin
    h := current_setting('request.headers', true)::json;
  exception when others then
    h := null;
  end;
  ip := coalesce(
    nullif(h->>'cf-connecting-ip', ''),
    nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''),
    'unknown'
  );

  if not public.check_rate_limit('client-errors:' || left(ip, 64), 20, 600) then
    return null;
  end if;
  if not public.check_rate_limit('client-errors:all', 300, 600) then
    return null;
  end if;

  if random() < 0.02 then
    delete from public.rate_limits
    where key like 'client-errors:%' and key <> 'client-errors:all'
      and window_start < now() - interval '1 day';
  end if;

  new.created_at := now();
  new.code := left(new.code, 40);
  new.kind := left(new.kind, 40);
  new.message := left(new.message, 2000);
  new.stack := left(new.stack, 8000);
  new.fn_name := left(new.fn_name, 120);
  new.page_url := left(new.page_url, 1000);
  new.user_agent := left(new.user_agent, 400);
  if new.context is not null and pg_column_size(new.context) > 4000 then
    new.context := jsonb_build_object('dropped', 'context over 4 KB');
  end if;
  return new;
end;
$$;

revoke all on function public.client_errors_guard() from public, anon, authenticated;

drop trigger if exists trg_client_errors_guard on public.client_errors;
create trigger trg_client_errors_guard
  before insert on public.client_errors
  for each row execute function public.client_errors_guard();
