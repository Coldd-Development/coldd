-- Owner (2026-12-21): "i dont care about that thats their fault i just want to know
-- when shit breaks". The buyer-mistake scan from 20261221d is removed; buyer mistakes
-- get a "contact us on Discord" message on the page instead, and the phone gets
-- breakage alerts (20261221f). sale_alerts keeps alert_title/alert_body/roblox_user_id.

select cron.unschedule(jobid) from cron.job where jobname = 'robux-payment-problems';
drop function if exists public.robux_payment_problems_scan();
