-- Proof of what the buyer agreed to at checkout: {at, terms, resell?}.
-- Null on older orders and when the page did not report a ticked box.
alter table public.orders add column if not exists terms_accepted jsonb;

-- An order whose downloads were paused by a card or PayPal dispute may become
-- paid again when the dispute closes in our favour (Terms 4.1(d)). Every other
-- order can still only become paid from pending.
create or replace function public.referral_order_safety()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
 if new.stripe_checkout_session_id like 'cs_test_%' then new.is_test:=true;end if;
 if tg_op='UPDATE' then
  if new.status='paid' and old.status<>'paid' and old.status<>'pending'
     and not (old.status='revoked' and coalesce(old.refund_reason,'') ~ '^(Card|PayPal) dispute ')
  then raise exception 'Only pending orders can become paid';end if;
  if (old.status='paid' and new.status='refunded') or (old.status='pending' and new.status in ('canceled','failed')) or (new.status='paid' and new.is_test and old.status='pending') then
   insert into public.store_credit_ledger(user_id,currency,amount,order_id,kind)
   select coalesce(old.purchased_by_user_id,old.user_id),currency,-amount,old.id,'refund' from public.store_credit_ledger where order_id=old.id and kind='purchase' on conflict(order_id,kind) do nothing;
  end if;
 end if;
 return new;
end $function$;
