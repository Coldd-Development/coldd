-- client_errors.page_url is location.href. On /success that carries the guest
-- order's claim token (?t=, a bearer secret for 2 hours) and on auth pages a
-- code or state, all readable by staff. Those values are now redacted, and the
-- IP fallback no longer trusts the client-written first X-Forwarded-For hop.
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
    nullif(h->>'x-real-ip', ''),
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
  new.page_url := left(regexp_replace(
    new.page_url,
    '([?&#](t|token|code|state|claim|access_token|refresh_token|provider_token)=)[^&#]*',
    '\1REDACTED', 'gi'), 1000);
  new.user_agent := left(new.user_agent, 400);
  if new.context is not null and pg_column_size(new.context) > 4000 then
    new.context := jsonb_build_object('dropped', 'context over 4 KB');
  end if;
  return new;
end;
$$;

revoke all on function public.client_errors_guard() from public, anon, authenticated;
