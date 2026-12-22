-- Admin reads ran is_admin() once per row (2026-12-23): a 1,000-row page of bbb2_purchases
-- took 633 ms and 11,850 block reads, and opening the admin (57 reads at once) froze the
-- shop for 70 s. (select is_admin()) gives the same answer once per request. Only rules that
-- are exactly is_admin() change; who can read what stays the same. Applied live one table per
-- transaction (a commit after each alter): all in one deadlocked with live reads.
do $do$
declare
  r record;
begin
  set local lock_timeout = '3s';
  for r in select tablename, policyname from pg_policies
           where schemaname = 'public' and qual = 'is_admin()' and cmd in ('SELECT', 'ALL') order by tablename, policyname loop
    execute format('alter policy %I on public.%I using ((select public.is_admin()))', r.policyname, r.tablename);
  end loop;
end
$do$;
