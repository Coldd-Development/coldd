-- manage_referral_payout: a NULL p_action slipped past the action check
-- (NULL not in (...) is NULL, so the guard never fired) and the CASE then set
-- the payout to changes_requested with no reason. Reject NULL explicitly.
do $$
declare d text;
begin
  select pg_get_functiondef('public.manage_referral_payout(uuid,uuid,text,text,text)'::regprocedure) into d;
  if position('if p_action not in (''mark_paid'',''deny'',''request_changes'')' in d) = 0 then
    raise exception 'manage_referral_payout: action check not found';
  end if;
  d := replace(d, 'if p_action not in (''mark_paid'',''deny'',''request_changes'')',
                  'if p_action is null or p_action not in (''mark_paid'',''deny'',''request_changes'')');
  execute d;
end $$;
