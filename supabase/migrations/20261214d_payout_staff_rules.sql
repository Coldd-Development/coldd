-- Staff can no longer resolve their own referral payout (the owner excepted),
-- and support staff cannot resolve payouts at all (security audit M5).
CREATE OR REPLACE FUNCTION public.manage_referral_payout(p_actor uuid, p_id uuid, p_action text, p_note text DEFAULT NULL::text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.referral_payouts; b jsonb; total_reserved numeric; earned numeric; credit_currency text;
begin
 if not exists(select 1 from public.profiles where id=p_actor and is_admin and coalesce(role,'admin')<>'support') then return jsonb_build_object('ok',false,'error','Admin access required.'); end if;
 select * into p from public.referral_payouts where id=p_id;
 if not found then return jsonb_build_object('ok',false,'error','Payout not found.'); end if;
 perform pg_advisory_xact_lock(hashtext(p.user_id::text));
 select * into p from public.referral_payouts where id=p_id for update;
 if p.user_id=p_actor and not exists(select 1 from public.profiles where id=p_actor and role='owner') then return jsonb_build_object('ok',false,'error','Another staff member has to resolve your own payout.'); end if;
 if p.status not in ('requested','changes_requested') then return jsonb_build_object('ok',false,'error','This payout has already been resolved. Refresh the page.'); end if;
 if p_action not in ('mark_paid','deny','request_changes') or (p_action='request_changes' and coalesce(length(trim(p_note)),0)<5) then
   return jsonb_build_object('ok',false,'error','Explain which payment details need correcting.'); end if;
 if p_action='mark_paid' then
   if p.status<>'requested' then return jsonb_build_object('ok',false,'error','Wait for the corrected payment details before paying.'); end if;
   if not p.is_test then
    b:=public.referral_balances(p.user_id);
    earned:=(b->p.source_currency->>'earned')::numeric;
    total_reserved:=(b->p.source_currency->>'reserved')::numeric;
    if total_reserved>earned then return jsonb_build_object('ok',false,'error','Earnings no longer cover the reserved payouts. Review refunded orders and deny excess requests first.'); end if;
   end if;
   if p.method='usd' and p.paypal_email is null or p.method='robux' and p.gamepass_url is null then
    return jsonb_build_object('ok',false,'error','Request the missing payment details first.'); end if;
   if p.method<>'store_credit' and coalesce(length(trim(p_reference)),0)<3 then return jsonb_build_object('ok',false,'error','Enter the payment transaction reference.'); end if;
   if p.method='store_credit' and not p.is_test then
    credit_currency:=case when p.source_currency in ('robux','store_robux') then 'robux' else 'usd' end;
    insert into public.store_credit_ledger(user_id,currency,amount,payout_id,kind)
    values(p.user_id,credit_currency,case when credit_currency='robux' then p.amount_robux else p.amount_usd end,p.id,'payout');
   end if;
 end if;
 update public.referral_payouts set status=case p_action when 'mark_paid' then 'paid' when 'deny' then 'denied' else 'changes_requested' end,
 note=nullif(left(trim(p_note),500),''),change_reason=case when p_action='request_changes' then left(trim(p_note),500) else null end,
 transfer_reference=case when p_action='mark_paid' then nullif(left(trim(p_reference),200),'') else null end,
 reviewed_by=p_actor,resolved_at=case when p_action='request_changes' then null else now() end,updated_at=now(),revision=revision+1 where id=p.id;
 return jsonb_build_object('ok',true);
end;
$function$;
