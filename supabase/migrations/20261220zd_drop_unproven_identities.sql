-- Tamper audit 2026-12-20 (#1, high). The 12-14 fix only removed Roblox links
-- when the owner of an inbox proved it for the first time (password reset or
-- email code). Whoever registered the address first can also link their own
-- Discord or Google sign-in (linking needs no email proof) and kept it after
-- the real owner reset the password, so "Sign in with Discord" still opened
-- the account.
--
-- drop_unproven_identities() removes every non-email sign-in on the account
-- except ones whose provider verified this same email (those are the inbox
-- owner's own, and email_proven() already counts them as proof). Service role
-- only; password-reset-code and email-otp call it next to the Roblox unlink.
create or replace function public.drop_unproven_identities(p_user uuid, p_email text)
 returns integer
 language sql
 security definer
 set search_path to 'public', 'auth'
as $function$
  with gone as (
    delete from auth.identities i
    where i.user_id = p_user
      and i.provider <> 'email'
      and not (
        lower(coalesce(i.identity_data->>'email', '')) = lower(coalesce(p_email, ''))
        and coalesce(p_email, '') <> ''
        and coalesce((i.identity_data->>'email_verified')::boolean, false)
      )
    returning 1
  )
  select count(*)::integer from gone;
$function$;

revoke execute on function public.drop_unproven_identities(uuid, text) from public, anon, authenticated;
grant execute on function public.drop_unproven_identities(uuid, text) to service_role;
