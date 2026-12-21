-- Nightly off-site backup (owner, 2026-12-21: "back up both our database, all data
-- we hold and all files, everything"). A GitHub Actions job in a private repo dumps
-- the database through this read-only login, copies every file from the Storage Box
-- and Supabase Storage, encrypts it all and stores it in Backblaze B2.
--
-- coldd_backup can read everything (pg_read_all_data, BYPASSRLS so pg_dump is not
-- stopped by row security) and write nothing except its own run log. It starts
-- without a login: scripts/setup-backups.cjs gives it a random password on the
-- owner's PC (sent as a SCRAM hash, so the password itself never reaches the server
-- logs) and puts it straight into the job's secret.
--
-- Tested 12-21: it reads every table (auth.users included) and cannot write or
-- decrypt the vault. Read-everything includes login sessions, so its password is as
-- sensitive as the service role key: it lives only in the private repo's secret and
-- the owner's recovery kit. A narrower grant was tried and fails: postgres cannot
-- grant SELECT on 11 auth and 8 storage tables.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'coldd_backup') then
    create role coldd_backup nologin bypassrls;
  end if;
end $$;

grant pg_read_all_data to coldd_backup;
alter role coldd_backup set statement_timeout = 0;

create table if not exists public.backup_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  ok boolean not null,
  step text,
  db_bytes bigint,
  storage_box_files integer,
  storage_box_bytes bigint,
  supabase_files integer,
  seconds integer,
  run_url text
);
alter table public.backup_runs enable row level security;
revoke all on public.backup_runs from anon, authenticated;
grant insert on public.backup_runs to coldd_backup;
grant usage on sequence public.backup_runs_id_seq to coldd_backup;

-- Phone alert (the same "problem" alerts as a broken checkout), checked daily at
-- 22:00 UTC (9am Hobart in summer, six hours after the 3am run), at most one a day:
-- when the latest run failed, or no run has succeeded for 28 hours (the job stopped
-- running at all). Nothing is sent before the first run.
create or replace function public.backup_overdue_alert()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text := 'backup:' || to_char(now() at time zone 'utc', 'YYYYMMDD');
  v_last timestamptz;
  v_ok boolean;
  v_step text;
  n int;
begin
  select ok, step into v_ok, v_step from backup_runs order by at desc limit 1;
  if not found then return; end if;
  select max(at) into v_last from backup_runs where ok;
  if v_ok and v_last > now() - interval '28 hours' then return; end if;
  insert into sale_alerts (source, ref, product, more, amount, currency, sold_at, push_id, alert_title, alert_body)
  values ('problem', v_ref, null, 0, 0, 'USD', now(), 'backup-' || to_char(now() at time zone 'utc', 'YYYYMMDD'),
          'Backup failed',
          case when v_ok then 'The nightly backup has not run' else 'Failed at: ' || coalesce(v_step, 'unknown step') end
          || '. Last good backup: '
          || coalesce(to_char(v_last at time zone 'Australia/Hobart', 'DD Mon HH24:MI'), 'none yet'))
  on conflict (ref) do nothing;
  get diagnostics n = row_count;
  if n > 0 then perform sale_alert_kick(); end if;
exception when others then
  raise warning 'backup overdue alert: %', sqlerrm;
end;
$$;
revoke all on function public.backup_overdue_alert() from public, anon, authenticated;

select cron.unschedule('backup-overdue-alert') where exists (select 1 from cron.job where jobname = 'backup-overdue-alert');
select cron.schedule('backup-overdue-alert', '0 22 * * *', 'select public.backup_overdue_alert()');
