-- Emailed-code checks read attempts, compared the code, then wrote attempts+1,
-- so guesses sent at the same moment all saw the old count and got far more
-- than the limit. claim_code_attempt() takes one attempt atomically BEFORE the
-- code is compared and says whether the caller may compare at all.
create or replace function public.claim_code_attempt(p_table text, p_email text, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  ok integer;
begin
  if p_table not in ('password_reset_codes', 'email_otps', 'marketing_email_codes') then
    raise exception 'claim_code_attempt: table not allowed';
  end if;
  execute format(
    'update public.%I set attempts = coalesce(attempts, 0) + 1 where email = $1 and coalesce(attempts, 0) < $2 and expires_at > now() returning 1',
    p_table)
    into ok using p_email, p_max;
  return ok is not null;
end $$;

revoke all on function public.claim_code_attempt(text, text, integer) from public, anon, authenticated;
grant execute on function public.claim_code_attempt(text, text, integer) to service_role;

-- A password reset left every existing session (and refresh token) working, so
-- whoever had the account kept it after the owner reset the password.
create or replace function public.revoke_user_sessions(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = auth, public
as $$
declare
  n integer;
begin
  delete from auth.sessions where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
