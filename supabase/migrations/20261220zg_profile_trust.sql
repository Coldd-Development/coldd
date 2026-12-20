-- Tamper audit 2026-12-20: profile fields other people could abuse.
--
-- 1. Staff-looking usernames. Any account could call itself "coldd Support"
--    or "Admin" and that name is printed on its public reviews. Non-staff
--    accounts can no longer change to a reserved name (clear error on the
--    account page); one picked at sign-up becomes "Member" (the sign-up
--    trigger swallows errors, so raising there would leave no profile).
--    Staff (is_admin or a role) and the service role are exempt; existing
--    names are left alone.
create or replace function public.username_reserved(p_name text) returns boolean
language sql immutable parallel safe set search_path to 'public' as $$
  with n as (select translate(lower(coalesce(p_name, '')), '013457@$|!', 'oleastasli') as v),
  s as (select v, regexp_replace(v, '[^a-z0-9]', '', 'g') as flat from n)
  select flat like '%coldd%'
      or flat ~ '^(admin|administrator|moderator|staff|support|owner|helpdesk)'
      or flat ~ '(admin|administrator|moderator|staff|support)$'
      or exists (
        select 1 from regexp_split_to_table(s.v, '[^a-z0-9]+') t
        where t ~ '^(admin|administrator|moderator|mod|mods|staff|support|owner|helpdesk|system)s?[0-9]*$'
      )
  from s;
$$;
revoke execute on function public.username_reserved(text) from public, anon, authenticated;

create or replace function public.protect_profile_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.username is distinct from old.username
       and not (coalesce(old.is_admin, false) or old.role is not null)
       and public.username_reserved(new.username) then
      raise exception 'That username is reserved. Please pick another one.' using errcode = '22023';
    end if;
    new.is_admin := old.is_admin;
    new.role := old.role;
    new.banned := old.banned;
    new.ban_reason := old.ban_reason;
  else
    if public.username_reserved(new.username) then
      new.username := 'Member';
    end if;
    new.is_admin := false;
    new.role := null;
    new.banned := false;
    new.ban_reason := null;
  end if;
  return new;
end;
$function$;

-- 2. Marketing opt-ins of other people. Email sign-ups are confirmed
--    automatically, so an account can hold someone else's address. Turning
--    promotions off on such an account unsubscribed the real owner's
--    marketing_optins row, and its promotions=false (or a ban) blocked every
--    marketing email to that address. Both now only count for an account
--    that proved the address (email_proven), same as the opt-in side.
create or replace function public.sync_profile_email_preference()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare opted boolean;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if new.marketing_unsubscribed is distinct from old.marketing_unsubscribed then opted := not new.marketing_unsubscribed;
  elsif new.notification_prefs->>'promotions' is distinct from old.notification_prefs->>'promotions' then opted := coalesce((new.notification_prefs->>'promotions')::boolean, false);
  else return new; end if;
  new.marketing_unsubscribed := not opted;
  new.notification_prefs := coalesce(new.notification_prefs, '{}') || jsonb_build_object('promotions', opted);
  if public.email_proven(new.id, new.email) then
    if not opted then
      update marketing_optins set unsubscribed_at = now() where lower(email) = lower(new.email) and unsubscribed_at is null;
    else
      update marketing_optins set unsubscribed_at = null where lower(email) = lower(new.email);
    end if;
  end if;
  return new;
end $function$;

create or replace function public.email_marketing_allowed(p_email text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$
  select p_email is not null and p_email !~* '@roblox\.coldd\.internal$'
  and not exists(select 1 from email_suppressions where email = lower(p_email))
  and not exists(select 1 from profiles where lower(email) = lower(p_email) and (coalesce(banned, false) or marketing_unsubscribed or notification_prefs->>'promotions' = 'false') and public.email_proven(id, email))
  and (exists(select 1 from marketing_optins where lower(email) = lower(p_email) and unsubscribed_at is null)
    or exists(select 1 from profiles p where lower(p.email) = lower(p_email) and p.notification_prefs->>'promotions' = 'true'
              and not p.marketing_unsubscribed and public.email_proven(p.id, p.email)));
$function$;
