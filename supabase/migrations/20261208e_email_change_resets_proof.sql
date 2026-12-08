-- email_proven() trusted profiles.email_verified + profiles.email, but an email
-- change (applied at once, mailer autoconfirm) kept the flag and never touched
-- profiles.email. Sign up as victim@x, switch to an inbox you own, verify it:
-- email_proven(uid, 'victim@x') said true (gifts, staff grants, reseller links).
--
-- 1. Changing the auth email now copies it to profiles.email and clears the flag.
-- 2. The flag only proves the CURRENT auth email.

create or replace function public.sync_profile_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(new.email, '')) is distinct from lower(coalesce(old.email, '')) then
    update public.profiles
       set email = new.email, email_verified = false, updated_at = now()
     where id = new.id;
  end if;
  return new;
exception when others then
  return new;
end $$;

revoke all on function public.sync_profile_email_change() from public, anon, authenticated;

drop trigger if exists trg_sync_profile_email_change on auth.users;
create trigger trg_sync_profile_email_change
  after update of email on auth.users
  for each row execute function public.sync_profile_email_change();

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
        join auth.users u on u.id = p.id
        where p.id = p_user and p.email_verified is true
          and lower(coalesce(p.email, '')) = lower(p_email)
          and lower(coalesce(u.email, '')) = lower(p_email)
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
