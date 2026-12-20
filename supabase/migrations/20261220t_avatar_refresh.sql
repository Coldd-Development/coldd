-- Profile pictures that came from Roblox or Discord go stale:
--   * Roblox headshots are 30-day CDN links (tr.rbxcdn.com/30DAY-...), and the
--     sign-in refresh only runs when someone signs in again, which a kept
--     session never does. 5 of 6 stored on 2026-12-20 answered 404.
--   * A Discord avatar link dies when the user changes their picture. Supabase
--     keeps the newest link in auth user_metadata at each Discord sign-in, but
--     profiles.avatar_url was never updated from it. 5 of 30 answered 404,
--     the owner's included.
-- cron-lifecycle-emails refreshes them every 6 hours (_shared/avatars.ts);
-- this lists the rows it looks at. Uploaded pictures (cdn.coldd.dev) are
-- never touched.

create or replace function public.avatar_refresh_candidates()
returns table(id uuid, roblox_id text, discord_id text, avatar_url text, meta_avatar text)
language sql stable security definer set search_path = public, auth as $$
  select p.id, p.roblox_id, p.discord_id, p.avatar_url, u.raw_user_meta_data ->> 'avatar_url'
  from public.profiles p
  left join auth.users u on u.id = p.id
  where (p.roblox_id is not null and (p.avatar_url is null or p.avatar_url ~ '^https://([a-z0-9-]+\.)?(rbxcdn|roblox)\.com/'))
     or p.avatar_url like 'https://cdn.discordapp.com/%'
     or (p.avatar_url is null and u.raw_user_meta_data ->> 'avatar_url' like 'https://cdn.discordapp.com/%')
$$;
revoke all on function public.avatar_refresh_candidates() from public, anon, authenticated;
grant execute on function public.avatar_refresh_candidates() to service_role;
