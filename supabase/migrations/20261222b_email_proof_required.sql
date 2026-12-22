-- 1. An account made with someone else's email and a password: when the real owner of the
--    inbox signs in with Google or Discord, Supabase links them to that same account. The
--    password, sessions and links added before that moment belong to whoever made it, so
--    they are removed as the verified identity arrives.
create or replace function public.secure_account_on_verified_identity()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_email text;
  v_password text;
begin
  if new.provider = 'email' then return new; end if;
  if not coalesce((new.identity_data->>'email_verified')::boolean, false) then return new; end if;
  select u.email, u.encrypted_password into v_email, v_password from auth.users u where u.id = new.user_id;
  if coalesce(v_email, '') = '' or lower(coalesce(new.identity_data->>'email', '')) <> lower(v_email) then return new; end if;
  if coalesce(v_password, '') = '' then return new; end if;
  if exists (select 1 from public.profiles p
             where p.id = new.user_id and p.email_verified is true and lower(coalesce(p.email, '')) = lower(v_email))
     or exists (select 1 from auth.identities i
                where i.user_id = new.user_id and i.id <> new.id and i.provider <> 'email'
                  and lower(coalesce(i.identity_data->>'email', '')) = lower(v_email)
                  and coalesce((i.identity_data->>'email_verified')::boolean, false))
  then return new; end if;

  update auth.users set encrypted_password = '' where id = new.user_id;
  delete from auth.sessions where user_id = new.user_id;
  delete from auth.one_time_tokens where user_id = new.user_id;
  delete from public.roblox_accounts where user_id = new.user_id;
  perform public.drop_unproven_identities(new.user_id, v_email);
  return new;
end;
$function$;
revoke all on function public.secure_account_on_verified_identity() from public, anon, authenticated;

drop trigger if exists trg_secure_account_on_verified_identity on auth.identities;
create trigger trg_secure_account_on_verified_identity
  after insert on auth.identities
  for each row execute function public.secure_account_on_verified_identity();

-- 2. A password account has to prove its email before it can order or claim a prize.
--    Guests, Roblox accounts (no email) and Google/Discord accounts are not affected.
create or replace function public.email_check_needed(p_user uuid)
returns boolean
language sql
stable security definer
set search_path to 'public', 'auth'
as $function$
  select exists (
    select 1 from auth.users u
    where u.id = p_user
      and coalesce(u.encrypted_password, '') <> ''
      and coalesce(u.email, '') <> ''
      and u.email !~* '@roblox\.coldd\.internal$'
      and not public.email_proven(u.id, u.email)
  );
$function$;
revoke all on function public.email_check_needed(uuid) from public, anon, authenticated;
grant execute on function public.email_check_needed(uuid) to service_role;

create or replace function public.my_email_check_needed()
returns boolean
language sql
stable security definer
set search_path to 'public'
as $function$ select public.email_check_needed(auth.uid()); $function$;
revoke all on function public.my_email_check_needed() from public, anon;
grant execute on function public.my_email_check_needed() to authenticated;

create or replace function public.require_proven_email()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_row jsonb := to_jsonb(new);
  v_buyer uuid;
begin
  if tg_table_name = 'orders' and v_row->>'status' is distinct from 'pending' then return new; end if;
  v_buyer := coalesce((v_row->>'purchased_by_user_id')::uuid, (v_row->>'user_id')::uuid);
  if v_buyer is not null and public.email_check_needed(v_buyer) then
    raise exception 'Verify your email first.' using errcode = 'P0001', hint = 'email_unverified';
  end if;
  return new;
end;
$function$;
revoke all on function public.require_proven_email() from public, anon, authenticated;

drop trigger if exists aa_require_proven_email on public.orders;
create trigger aa_require_proven_email before insert on public.orders
  for each row execute function public.require_proven_email();
drop trigger if exists aa_require_proven_email on public.prize_claims;
create trigger aa_require_proven_email before insert on public.prize_claims
  for each row execute function public.require_proven_email();

-- 3. Trigger functions nobody needs to call.
revoke execute on function public.sale_alert_order(), public.sale_alert_bbb(), public.sale_alert_platform(), public.sale_alert_parcel_ledger() from public, anon, authenticated;

notify pgrst, 'reload schema';
