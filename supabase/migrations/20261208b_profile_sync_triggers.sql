-- Profiles are created and kept in step by the database, not the browser.
--
-- Since the 2026-09-26 column grants the browser's profiles.upsert
-- (upsertBasicProfile, callback.html) is refused: its payload carries
-- email, discord_id, guilds and member_info, which authenticated may not
-- UPDATE, and ON CONFLICT checks UPDATE rights even when no row conflicts.
-- Rows were only being created later by get-referral-code, and Discord
-- sign-ups since then never got discord_id or avatar_url.
--
-- Both triggers swallow their own errors: a profile problem must never
-- block a sign-up or a sign-in.

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, username, updated_at)
  values (
    new.id,
    new.email,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data->>'username'), ''),
      nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data->>'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Member'
    ), 32),
    now()
  )
  on conflict (id) do nothing;
  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;

drop trigger if exists trg_create_profile_for_new_user on auth.users;
create trigger trg_create_profile_for_new_user
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create or replace function public.sync_profile_from_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  av text := nullif(new.identity_data->>'avatar_url', '');
begin
  if new.provider = 'discord' then
    if av is not null and (char_length(av) > 500 or av !~ '^https://[^[:space:]''"()<>\\]+$') then
      av := null;
    end if;
    update public.profiles p
       set discord_id = left(new.provider_id, 40),
           avatar_url = coalesce(p.avatar_url, av),
           updated_at = now()
     where p.id = new.user_id
       and (p.discord_id is distinct from left(new.provider_id, 40)
            or (p.avatar_url is null and av is not null));
  end if;
  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.sync_profile_from_identity() from public, anon, authenticated;

drop trigger if exists trg_sync_profile_from_identity on auth.identities;
create trigger trg_sync_profile_from_identity
  after insert or update on auth.identities
  for each row execute function public.sync_profile_from_identity();

-- Backfill: accounts with no profile row, then Discord fields.
insert into public.profiles (id, email, username, updated_at)
select u.id, u.email,
       left(coalesce(
         nullif(btrim(u.raw_user_meta_data->>'username'), ''),
         nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
         nullif(btrim(u.raw_user_meta_data->>'name'), ''),
         nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
         'Member'
       ), 32),
       now()
  from auth.users u
 where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

update public.profiles p
   set discord_id = left(i.provider_id, 40),
       avatar_url = coalesce(p.avatar_url,
         case when i.identity_data->>'avatar_url' ~ '^https://[^[:space:]''"()<>\\]+$'
                   and char_length(i.identity_data->>'avatar_url') <= 500
              then i.identity_data->>'avatar_url' end),
       updated_at = now()
  from auth.identities i
 where i.user_id = p.id and i.provider = 'discord'
   and (p.discord_id is null or p.avatar_url is null);
