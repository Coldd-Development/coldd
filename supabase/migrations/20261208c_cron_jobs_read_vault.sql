-- Every cron job that still carried the shared cron secret as a literal now
-- reads it from the vault (cron_secret), like crypto-payout and finance-sync,
-- so the secret can be rotated in one place and is never typed into a job.
-- Only literals equal to the vault value are replaced; per-function secrets
-- (file audit, lifecycle emails, Discord snapshot) are left as they are.
do $$
declare
  j record;
  s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  if s is null then
    raise exception 'vault cron_secret missing';
  end if;
  for j in
    select jobid, command from cron.job
    where command ~ '''x-cron-secret''\s*,\s*''[^'']+'''
  loop
    if exists (
      select 1 from regexp_matches(j.command, '''x-cron-secret''\s*,\s*''([^'']+)''', 'g') m
      where m[1] = s
    ) then
      perform cron.alter_job(
        job_id := j.jobid,
        command := regexp_replace(
          j.command,
          '''x-cron-secret''\s*,\s*''[^'']+''',
          '''x-cron-secret'', (select decrypted_secret from vault.decrypted_secrets where name = ''cron_secret'' limit 1)',
          'g'
        )
      );
    end if;
  end loop;
end $$;
