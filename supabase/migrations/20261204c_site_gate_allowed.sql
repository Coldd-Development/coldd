-- Server-side maintenance gate (gate.php on the origin): may the calling
-- account see the site while it is in maintenance? Staff or the tester list.
create or replace function public.site_gate_allowed()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select auth.uid() is not null and (
    coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
    or coalesce((select auth.uid() = any (s.maintenance_allow_user_ids) from public.site_status s where s.id = true), false)
  );
$$;
revoke all on function public.site_gate_allowed() from public;
grant execute on function public.site_gate_allowed() to anon, authenticated;
