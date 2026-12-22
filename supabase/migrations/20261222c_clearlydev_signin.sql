-- Newest ClearlyDev dashboard sign-in, sent by the owner's browser extension
-- (scripts/clearlydev-signin). Kept encrypted in the vault as 'clearlydev_cookie', with
-- 'seed:<sha256 of the CLEARLYDEV_COOKIE secret>' as its description: saving a cookie by
-- hand changes that secret, so the stored copy is ignored until the extension sends again.
-- Service role only.

create or replace function public.clearlydev_cookie_get(p_seed text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'clearlydev_cookie'
    and description = 'seed:' || p_seed
  limit 1;
$$;

create or replace function public.clearlydev_cookie_set(p_value text, p_seed text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if coalesce(p_value, '') = '' or coalesce(p_seed, '') = '' then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('clearlydev_cookie'));
  select id into v_id from vault.secrets where name = 'clearlydev_cookie' limit 1;
  if v_id is null then
    perform vault.create_secret(p_value, 'clearlydev_cookie', 'seed:' || p_seed);
  else
    perform vault.update_secret(v_id, p_value, null, 'seed:' || p_seed);
  end if;
  return true;
end;
$$;

revoke all on function public.clearlydev_cookie_get(text) from public, anon, authenticated;
revoke all on function public.clearlydev_cookie_set(text, text) from public, anon, authenticated;
grant execute on function public.clearlydev_cookie_get(text) to service_role;
grant execute on function public.clearlydev_cookie_set(text, text) to service_role;
notify pgrst, 'reload schema';
