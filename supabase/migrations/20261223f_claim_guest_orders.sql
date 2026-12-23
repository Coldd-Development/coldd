-- The receipt, the success page and the expired-link message all tell a guest to make an account
-- with their checkout email to get their files back, but nothing ever joined the two. The dashboard
-- now calls this when it opens: paid guest orders bought with the caller's email become theirs, and
-- only once that email is proven (our emailed code, or Google / Discord). Only true guest orders
-- have a claim_token_hash, and guest_claimed_at means each is joined once, so an order left behind
-- by a deleted account is never handed to a new one.

alter table public.orders add column if not exists guest_claimed_at timestamptz;

create index if not exists orders_guest_email_idx on public.orders (lower(receipt_email))
  where user_id is null and claim_token_hash is not null;

create or replace function public.claim_my_guest_orders()
returns integer
language plpgsql security definer set search_path = '' as $fn$
declare
  v_user  uuid := auth.uid();
  v_email text;
  v_count integer;
begin
  if v_user is null then return 0; end if;
  select u.email into v_email from auth.users u where u.id = v_user;
  if public.email_proven(v_user, v_email) is not true then return 0; end if;
  update public.orders o
     set user_id = v_user, guest_claimed_at = now()
   where o.user_id is null
     and o.purchased_by_user_id is null
     and o.claim_token_hash is not null
     and o.guest_claimed_at is null
     and o.status = 'paid'
     and lower(o.receipt_email) = lower(v_email);
  get diagnostics v_count = row_count;
  return v_count;
end
$fn$;

revoke execute on function public.claim_my_guest_orders() from public, anon;
grant execute on function public.claim_my_guest_orders() to authenticated;

notify pgrst, 'reload schema';
