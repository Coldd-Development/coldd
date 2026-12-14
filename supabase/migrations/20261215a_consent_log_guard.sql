-- consent_log takes inserts straight from the browser (anon), so cap them the
-- same way client_errors is capped: 20 per IP and 300 overall in 10 minutes,
-- extra rows are dropped quietly, and the text fields are trimmed.

create or replace function public.consent_log_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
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
  ip := coalesce(nullif(h->>'cf-connecting-ip', ''), nullif(h->>'x-real-ip', ''), 'unknown');

  if not public.check_rate_limit('consent-log:' || left(ip, 64), 20, 600) then
    return null;
  end if;
  if not public.check_rate_limit('consent-log:all', 300, 600) then
    return null;
  end if;

  if random() < 0.02 then
    delete from public.rate_limits
    where key like 'consent-log:%' and key <> 'consent-log:all'
      and window_start < now() - interval '1 day';
  end if;

  new.created_at := now();
  new.visitor_id := left(new.visitor_id, 80);
  new.page := left(new.page, 300);
  return new;
end;
$$;

revoke all on function public.consent_log_guard() from public, anon, authenticated;

drop trigger if exists consent_log_guard on public.consent_log;
create trigger consent_log_guard
  before insert on public.consent_log
  for each row execute function public.consent_log_guard();
