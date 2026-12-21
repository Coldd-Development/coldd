-- Checkout breakage -> owner's phone (owner, 2026-12-21: "i just want to know when
-- shit breaks").
--
-- Every payment error a buyer sees is already logged to client_errors with its
-- ERR- reference. This trigger turns the ones that mean coldd is broken into a
-- phone alert (sale_alerts source 'problem', the same Bark phones and retries):
--   - a payment function answered 5xx (not the maintenance message);
--   - the order page gave up waiting for a paid order (kind checkout,
--     phase still_pending: the buyer paid and the order did not complete).
-- Buyer mistakes (4xx: not linked, wrong account, already owns...) never alert.
-- Only live pages count (page_url on coldd.dev, not the local preview harness).
-- At most one alert per function per hour and 24 a day, so a public error
-- logger can never flood the phone. Errors never block the client_errors insert.

create or replace function public.checkout_break_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare st int; label text; v_ref text; n int;
begin
  begin
    if coalesce(new.page_url, '') !~ '^https://(www\.)?coldd\.dev/' then return new; end if;
    if new.kind = 'checkout' then
      if coalesce(new.context->>'phase', '') <> 'still_pending' then return new; end if;
    else
      if coalesce(new.fn_name, '') not in ('create-checkout-session', 'create-paypal-order', 'capture-paypal-order',
          'create-crypto-charge', 'create-robux-order', 'verify-robux-order', 'cancel-credit-checkout', 'get-order-by-session') then
        return new;
      end if;
      st := case when coalesce(new.context->>'status', '') ~ '^\d{3}$' then (new.context->>'status')::int else 0 end;
      if st < 500 or coalesce(new.message, '') ilike '%maintenance%' then return new; end if;
    end if;
    label := case
      when new.kind = 'checkout' then 'Paid order did not complete'
      when new.fn_name in ('create-robux-order', 'verify-robux-order') then 'Robux checkout'
      when new.fn_name in ('create-paypal-order', 'capture-paypal-order') then 'PayPal checkout'
      when new.fn_name = 'create-crypto-charge' then 'Crypto checkout'
      when new.fn_name = 'create-checkout-session' then 'Card checkout'
      else 'Checkout' end;
    if (select count(*) from sale_alerts where source = 'problem' and ref like 'break:%' and created_at > now() - interval '1 day') >= 24 then
      return new;
    end if;
    v_ref := 'break:' || coalesce(new.fn_name, new.kind) || ':' || to_char(now() at time zone 'utc', 'YYYYMMDDHH24');
    insert into sale_alerts (source, ref, product, more, amount, currency, sold_at, push_id, alert_title, alert_body)
    values ('problem', v_ref, null, 0, 0, 'USD', now(), 'break-' || regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g'),
            'Checkout broke',
            label || ': ' || left(coalesce(new.message, 'unknown error'), 160) || ' (' || coalesce(new.code, 'no ref') || ')')
    on conflict (ref) do nothing;
    get diagnostics n = row_count;
    if n > 0 then perform sale_alert_kick(); end if;
  exception when others then
    raise warning 'checkout break alert: %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.checkout_break_alert() from public, anon, authenticated;

drop trigger if exists checkout_break_alert on public.client_errors;
create trigger checkout_break_alert after insert on public.client_errors
  for each row execute function public.checkout_break_alert();
