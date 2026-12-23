-- Marketplace orders took up to 5 minutes to show after the checks were slowed during the
-- 2026-12-23 outage. Back to every minute on the larger server: the three checks together use
-- about 0.3 s of database time a round, and open admin pages only re-read sales when one arrives.
-- creator-store-sync must keep hitting minutes 0/15/30/45 (its deep check uses getUTCMinutes() % 15).
-- To slow them again: '1-59/5 * * * *', '*/5 * * * *' and '3-59/5 * * * *' in this order.
select cron.alter_job(jobid, schedule := '* * * * *') from cron.job where jobname = 'bbb-v2-sync';
select cron.alter_job(jobid, schedule := '* * * * *') from cron.job where jobname = 'creator-store-sync';
select cron.alter_job(jobid, schedule := '* * * * *') from cron.job where jobname = 'sales-mail-poll';
