-- Finances are owner-only, and the owner signs in with Discord. The other two ways in
-- could be met by someone else:
--   * frchrono@coldd.dev was never registered and email sign-ups are auto-confirmed,
--     so anyone could sign up with it, link their own Roblox account and sign in
--     through roblox-signin (a magic link session) to read every finance table.
--   * profiles.discord_id / roblox_id are columns, not proof of a sign-in.
-- Only the Discord identity Supabase Auth itself verified counts now.
create or replace function public.finance_allowed()
returns boolean
language sql
stable security definer
set search_path to ''
as $function$
  select auth.uid() is not null and exists (
    select 1 from auth.identities i
     where i.user_id = auth.uid() and i.provider = 'discord' and i.provider_id = '1327350011054526505'
  )
$function$;

revoke all on function public.finance_allowed() from public, anon;
grant execute on function public.finance_allowed() to authenticated, service_role;
