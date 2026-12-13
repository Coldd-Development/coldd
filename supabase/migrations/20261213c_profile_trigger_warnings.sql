-- The profile triggers from 20261208b still never block a sign-up or a
-- sign-in, but a failure now leaves a WARNING in the Postgres logs instead of
-- vanishing. Bodies are otherwise unchanged.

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
  raise warning 'create_profile_for_new_user failed for %: % %', new.id, sqlstate, sqlerrm;
  return new;
end;
$$;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;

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
  raise warning 'sync_profile_from_identity failed for %: % %', new.user_id, sqlstate, sqlerrm;
  return new;
end;
$$;

revoke all on function public.sync_profile_from_identity() from public, anon, authenticated;
