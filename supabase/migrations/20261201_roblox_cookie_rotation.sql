-- Roblox cookie rotation (2026-12-01).
--
-- Roblox rotates .ROBLOSECURITY: on some API responses it sends a replacement
-- in a Set-Cookie header ("a varying cadence of hours to days") and starts
-- rejecting the old value a few months later (DevForum, "Upcoming .ROBLOSECURITY
-- Cookie Format Changes", Feb 2026). The functions never saved the replacement,
-- so a cookie set once died a few months later (the alt's did on 2026-11-30).
--
-- The newest value of each cookie secret (ROBLOX_CREATOR_COOKIE,
-- ROBLOX_FALLBACK_COOKIE) is kept encrypted in the vault as
-- 'roblox_cookie:<secret name>', with 'seed:<sha256 of the secret>' as its
-- description. A fresh cookie set with scripts/set-roblox-cookie.cjs changes the
-- secret, so its hash no longer matches and the stored copy is ignored until the
-- next rotation replaces it. Only the service role (edge functions) can call these.

create or replace function public.roblox_cookie_get(p_name text, p_seed text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'roblox_cookie:' || p_name
    and description = 'seed:' || p_seed
  limit 1;
$$;

create or replace function public.roblox_cookie_set(p_name text, p_value text, p_old text, p_seed text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_cur text;
  v_desc text;
begin
  if coalesce(p_value, '') = '' or coalesce(p_seed, '') = ''
     or p_name not in ('ROBLOX_CREATOR_COOKIE', 'ROBLOX_FALLBACK_COOKIE') then
    return false;
  end if;
  -- One writer at a time per cookie.
  perform pg_advisory_xact_lock(hashtext('roblox_cookie:' || p_name));
  select id, decrypted_secret, description into v_id, v_cur, v_desc
  from vault.decrypted_secrets
  where name = 'roblox_cookie:' || p_name
  limit 1;
  if v_id is null then
    perform vault.create_secret(p_value, 'roblox_cookie:' || p_name, 'seed:' || p_seed);
    return true;
  end if;
  if v_cur = p_value then
    return false;
  end if;
  -- Replace only the cookie this request was using (or a copy left from an older
  -- secret), so a slow run can never put back a cookie that was already replaced.
  if v_desc is distinct from 'seed:' || p_seed or v_cur = p_old then
    perform vault.update_secret(v_id, p_value, null, 'seed:' || p_seed);
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.roblox_cookie_get(text, text) from public, anon, authenticated;
revoke all on function public.roblox_cookie_set(text, text, text, text) from public, anon, authenticated;
grant execute on function public.roblox_cookie_get(text, text) to service_role;
grant execute on function public.roblox_cookie_set(text, text, text, text) to service_role;
