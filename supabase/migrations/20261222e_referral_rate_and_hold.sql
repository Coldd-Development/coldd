-- Referrals: 30% of the referred product line (was 20%), and earnings are held for
-- 72 hours after the sale (was 14 days). No order had a referrer yet, so no earlier
-- sale changes value.
do $$
declare
  d text;
  n int;
begin
  d := pg_get_viewdef('public.referral_order_earnings'::regclass);
  n := (length(d) - length(replace(d, '* 0.20', ''))) / length('* 0.20');
  if n <> 2 then raise exception 'referral_order_earnings: expected the rate twice, found %', n; end if;
  execute 'create or replace view public.referral_order_earnings with (security_invoker = true) as '
    || replace(d, '* 0.20', '* 0.30');

  d := pg_get_functiondef('public.referral_balances(uuid)'::regprocedure);
  n := (length(d) - length(replace(d, '14 days', ''))) / length('14 days');
  if n <> 1 then raise exception 'referral_balances: expected the hold once, found %', n; end if;
  execute replace(d, '14 days', '72 hours');

  d := pg_get_functiondef('public.referral_notify_due()'::regprocedure);
  n := (length(d) - length(replace(d, '14 days', ''))) / length('14 days');
  if n <> 3 then raise exception 'referral_notify_due: expected the hold 3 times, found %', n; end if;
  execute replace(replace(d, '14 days', '72 hours'), '16 days', '5 days');
end $$;
