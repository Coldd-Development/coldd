-- Referrers hear about their own sales. Until now only cash-out events sent a
-- bell notification and an email (queue_referral_message on referral_payouts);
-- a referral sale and the end of its 14-day hold were silent.
--   * "sale": once per order, soon after it is paid: what they earned and the
--     date it can be cashed out.
--   * "ready": once per order when the hold ends, grouped per referrer per run,
--     only the part that is really available (debt and reserved cash-outs
--     already taken off).
-- referral_order_notices records which notice went out, so each one is sent
-- once even when two runs overlap. Emails go through referral_email_outbox
-- like the cash-out ones (sent by cron-lifecycle-emails); payout_id is now
-- optional and `kind` names the new rows.
-- The function runs from pg_cron, where auth.role() is empty and the
-- referral_order_earnings view returns nothing, so it sets service_role
-- claims for its own transaction first.

create table if not exists public.referral_order_notices (
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('sale', 'ready')),
  referrer_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (order_id, kind)
);
alter table public.referral_order_notices enable row level security;
revoke all on public.referral_order_notices from public, anon, authenticated;

alter table public.referral_email_outbox alter column payout_id drop not null;
alter table public.referral_email_outbox add column if not exists order_id uuid references public.orders(id) on delete cascade;
alter table public.referral_email_outbox add column if not exists kind text;
alter table public.referral_email_outbox drop constraint if exists referral_email_outbox_target;
alter table public.referral_email_outbox add constraint referral_email_outbox_target
  check (payout_id is not null or kind in ('sale', 'ready'));

create or replace function public.referral_amount_text(p_currency text, p_amount numeric)
returns text language sql immutable set search_path = public as $$
  select case p_currency
    when 'usd' then '$' || to_char(p_amount, 'FM999999990.00')
    when 'store_usd' then '$' || to_char(p_amount, 'FM999999990.00') || ' store credit'
    when 'robux' then 'R$ ' || to_char(p_amount, 'FM999,999,990')
    when 'store_robux' then 'R$ ' || to_char(p_amount, 'FM999,999,990') || ' store credit'
  end
$$;

create or replace function public.referral_join(p text[])
returns text language sql immutable set search_path = public as $$
  select case
    when coalesce(cardinality(p), 0) = 0 then null
    when cardinality(p) = 1 then p[1]
    else array_to_string(p[1:cardinality(p) - 1], ', ') || ' and ' || p[cardinality(p)]
  end
$$;

create or replace function public.referral_notify_due()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o record;
  r record;
  c record;
  amounts text;
  parts text[];
  product text;
  heading text;
  message text;
  recipient text;
  done uuid[];
  b jsonb;
  avail numeric;
  part numeric;
  sales int := 0;
  ready int := 0;
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  for o in
    select x.id, x.referrer_id, coalesce(x.paid_at, x.created_at) as paid
    from public.orders x
    where x.status = 'paid' and not x.is_test and x.referrer_id is not null
      and coalesce(x.paid_at, x.created_at) > now() - interval '2 days'
      and not exists (select 1 from public.referral_order_notices n where n.order_id = x.id and n.kind = 'sale')
    order by 3
  loop
    insert into public.referral_order_notices(order_id, kind, referrer_id)
      values (o.id, 'sale', o.referrer_id) on conflict do nothing;
    if not found then continue; end if;
    select public.referral_join(array_agg(public.referral_amount_text(e.currency, e.amount)
        order by array_position(array['usd', 'robux', 'store_usd', 'store_robux'], e.currency))), max(e.product)
      into amounts, product
      from public.referral_order_earnings e
      where e.order_id = o.id and e.referrer_id = o.referrer_id and e.amount > 0;
    if amounts is null then continue; end if;
    heading := 'You made a referral sale';
    message := 'You earned ' || amounts || ' from ' || product || '. You can cash it out from '
      || to_char((o.paid + interval '14 days') at time zone 'UTC', 'FMDD Mon YYYY') || '.';
    insert into public.notifications(user_id, title, body, url)
      values (o.referrer_id, heading, message, '/dashboard?panel=referrals');
    select email into recipient from public.profiles where id = o.referrer_id;
    if recipient is not null then
      insert into public.referral_email_outbox(order_id, kind, revision, recipient, subject, body)
        values (o.id, 'sale', 0, recipient, heading, message);
    end if;
    sales := sales + 1;
  end loop;

  for r in
    select x.referrer_id
    from public.orders x
    where x.status = 'paid' and not x.is_test and x.referrer_id is not null
      and coalesce(x.paid_at, x.created_at) <= now() - interval '14 days'
      and coalesce(x.paid_at, x.created_at) > now() - interval '16 days'
      and not exists (select 1 from public.referral_order_notices n where n.order_id = x.id and n.kind = 'ready')
    group by x.referrer_id
  loop
    with ins as (
      insert into public.referral_order_notices(order_id, kind, referrer_id)
      select x.id, 'ready', x.referrer_id
      from public.orders x
      where x.referrer_id = r.referrer_id and x.status = 'paid' and not x.is_test
        and coalesce(x.paid_at, x.created_at) <= now() - interval '14 days'
        and coalesce(x.paid_at, x.created_at) > now() - interval '16 days'
      on conflict do nothing
      returning order_id
    )
    select array_agg(order_id) into done from ins;
    if done is null then continue; end if;

    b := public.referral_balances(r.referrer_id);
    parts := array[]::text[];
    for c in
      select e.currency, sum(e.amount) as amount, count(distinct e.order_id) as n, max(e.product) as product
      from public.referral_order_earnings e
      where e.order_id = any(done) and e.referrer_id = r.referrer_id
      group by e.currency
      order by array_position(array['usd', 'robux', 'store_usd', 'store_robux'], e.currency)
    loop
      avail := coalesce((b -> c.currency ->> 'available')::numeric, 0);
      part := least(c.amount, avail);
      if part > 0 then
        parts := parts || public.referral_amount_text(c.currency, part);
      end if;
    end loop;
    amounts := public.referral_join(parts);
    if amounts is null then continue; end if;

    select case when count(distinct e.order_id) = 1 then max(e.product) else count(distinct e.order_id) || ' sales' end
      into product
      from public.referral_order_earnings e
      where e.order_id = any(done) and e.referrer_id = r.referrer_id and e.amount > 0;
    heading := 'Referral earnings ready';
    message := amounts || ' from ' || product || case when cardinality(parts) > 1 then ' are' else ' is' end || ' ready to cash out.';
    insert into public.notifications(user_id, title, body, url)
      values (r.referrer_id, heading, message, '/dashboard?panel=referrals');
    select email into recipient from public.profiles where id = r.referrer_id;
    if recipient is not null then
      insert into public.referral_email_outbox(order_id, kind, revision, recipient, subject, body)
        values (done[1], 'ready', 0, recipient, heading, message);
    end if;
    ready := ready + 1;
  end loop;

  return jsonb_build_object('sale', sales, 'ready', ready);
end;
$$;
revoke all on function public.referral_notify_due() from public, anon, authenticated;
grant execute on function public.referral_notify_due() to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'referral-notices';
select cron.schedule('referral-notices', '*/5 * * * *', $$select public.referral_notify_due()$$);
