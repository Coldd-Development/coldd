-- Robux payment problems -> owner's phone (owner, 2026-12-21: "if someone fucks up
-- where we are going to lose money send me an alert to my iphone").
--
-- Every 2 minutes robux_payment_problems_scan() looks at group-ledger sales
-- (robux_sales, synced every minute) of the checkout passes and the payment shirt
-- that are 15+ minutes old and did not pay an order, and queues one phone alert
-- per sale (sale_alerts, source 'problem', sent through the same Bark phones,
-- quiet hours and retries as sale alerts). It alerts when a coldd buyer's Robux
-- did not complete their order:
--   - bought from a different Roblox account than the order's linked one;
--   - paid less than the order costs;
--   - paid for an order that was already paid (paid twice);
--   - paid enough but the order was never completed (page closed early).
-- It stays quiet for strangers: people buying the shirt at its normal price as
-- clothing (it was the "Y2K top", 13 sales before), and pool passes bought with
-- no order behind them (8 since August, none from a buyer who ordered).

alter table public.sale_alerts add column if not exists alert_title text;
alter table public.sale_alerts add column if not exists alert_body text;
alter table public.sale_alerts add column if not exists roblox_user_id bigint;

create or replace function public.robux_payment_problems_scan() returns int
language plpgsql security definer set search_path = public as $$
declare
  s record; o record; n int := 0; body text; paid int; ref8 text; base int;
  shirt constant bigint := 139180297115581;
begin
  select base_price_robux into base from roblox_shirt_state where id = 1;
  for s in
    select r.* from robux_sales r
     where r.created_at >= timestamptz '2026-12-21 02:00:00+00'
       and r.created_at < now() - interval '15 minutes'
       and r.created_at > now() - interval '3 days'
       and ((r.item_type = 'Asset' and r.item_id = shirt)
         or (r.item_type = 'GamePass' and r.item_id::text in (select p.gamepass_id::text from roblox_pool_passes p)))
       and not exists (select 1 from sale_alerts a where a.ref = 'problem:rbx:' || r.id_hash)
     order by r.created_at
     limit 50
  loop
    body := null;
    paid := greatest(1, round(s.amount / 0.7))::int;
    if s.item_id = shirt then
      continue when exists (select 1 from orders x where x.roblox_sale_ref = s.id_hash);
      select x.id, x.status, hh.price_robux into o
        from roblox_shirt_holds hh join orders x on x.id = hh.order_id
       where hh.buyer_roblox_id = s.buyer_id::text
         and hh.held_at <= s.created_at + interval '2 minutes'
         and hh.held_at > s.created_at - interval '1 day'
       order by hh.held_at desc limit 1;
      if found then
        ref8 := '#' || upper(left(o.id::text, 8));
        if o.status = 'paid' then
          body := format('{buyer} paid R$%s for the shirt again, but order %s was already paid. They paid twice.', to_char(paid, 'FM999,999,990'), ref8);
        elsif s.amount < floor(o.price_robux * 0.7) - 1 then
          body := format('{buyer} paid R$%s for the shirt, but order %s costs R$%s. The order was not completed.', to_char(paid, 'FM999,999,990'), ref8, to_char(o.price_robux, 'FM999,999,990'));
        else
          body := format('{buyer} paid R$%s for order %s with the shirt, but the order was not completed.', to_char(paid, 'FM999,999,990'), ref8);
        end if;
      else
        select x.id into o
          from roblox_shirt_holds hh join orders x on x.id = hh.order_id
         where s.created_at between hh.held_at - interval '2 minutes' and hh.expires_at + interval '2 minutes'
         order by hh.held_at desc limit 1;
        if found then
          body := format('{buyer} paid R$%s for the shirt from a different Roblox account while order %s was holding it. No order was completed.', to_char(paid, 'FM999,999,990'), '#' || upper(left(o.id::text, 8)));
        elsif abs(paid - coalesce(base, 199)) > 2 then
          body := format('{buyer} paid R$%s for the shirt, which is not its normal price, and no order matched it.', to_char(paid, 'FM999,999,990'));
        end if;
      end if;
    else
      continue when exists (select 1 from orders x
                             where x.status = 'paid' and x.roblox_gamepass_id::text = s.item_id::text
                               and x.roblox_buyer_id::text = s.buyer_id::text
                               and x.created_at between s.created_at - interval '1 day' and s.created_at + interval '5 minutes'
                               and coalesce(x.roblox_pay_method, 'gamepass') = 'gamepass');
      select x.id, x.status, x.roblox_buyer_id, x.total_robux into o
        from orders x
       where x.roblox_gamepass_id::text = s.item_id::text
         and x.created_at between s.created_at - interval '1 day' and s.created_at + interval '1 minute'
       order by x.created_at desc limit 1;
      if found then
        ref8 := '#' || upper(left(o.id::text, 8));
        if coalesce(o.roblox_buyer_id::text, '') <> s.buyer_id::text then
          body := format('{buyer} paid R$%s for the gamepass of order %s from a different Roblox account. No order was completed.', to_char(paid, 'FM999,999,990'), ref8);
        elsif o.status = 'paid' then
          body := format('{buyer} paid R$%s for order %s again after it was paid. They paid twice.', to_char(paid, 'FM999,999,990'), ref8);
        elsif s.amount < floor(coalesce(o.total_robux, 0) * 0.7) - 1 then
          body := format('{buyer} paid R$%s for order %s, which costs R$%s. The order was not completed.', to_char(paid, 'FM999,999,990'), ref8, to_char(o.total_robux, 'FM999,999,990'));
        else
          body := format('{buyer} paid R$%s for order %s, but the order was not completed.', to_char(paid, 'FM999,999,990'), ref8);
        end if;
      end if;
    end if;
    if body is not null then
      insert into sale_alerts (source, ref, product, more, amount, currency, sold_at, push_id, alert_title, alert_body, roblox_user_id)
      values ('problem', 'problem:rbx:' || s.id_hash, null, 0, paid, 'ROBUX', s.created_at,
              'problem-' || regexp_replace(s.id_hash, '[^A-Za-z0-9]', '', 'g'), 'Robux payment needs you', body, s.buyer_id)
      on conflict (ref) do nothing;
      n := n + 1;
    end if;
  end loop;
  if n > 0 then perform sale_alert_kick(); end if;
  return n;
end $$;
revoke all on function public.robux_payment_problems_scan() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'robux-payment-problems';
select cron.schedule('robux-payment-problems', '*/2 * * * *', $$select public.robux_payment_problems_scan();$$);
