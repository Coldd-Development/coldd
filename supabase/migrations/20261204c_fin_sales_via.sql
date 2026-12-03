-- Finances v2: coldd.dev sales carry how they were paid (via) and fees already in AUD (fees_aud),
-- so each payout (Stripe, PayPal, crypto) is compared with only the sales it paid out.
-- fin_payouts.covers_from: first sale day a payout covers (defaults to the day after the
-- previous payout's covers_to for the same source).
alter table public.fin_payouts add column if not exists covers_from date;

drop function if exists public.fin_sales_daily(date, date);
create function public.fin_sales_daily(p_from date, p_to date)
returns table (day date, platform text, via text, sales int, gross numeric, fees numeric, fees_aud numeric,
               ad_fees numeric, refunds numeric, au_gross numeric, unknown_gross numeric, foreign_gross numeric,
               gross_aud numeric, gst_aud numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.finance_allowed() then raise exception 'not allowed'; end if;
  return query
  with s as (
    select (b.created_at at time zone 'Australia/Sydney')::date d, 'builtbybit'::text p, 'tebex'::text v, 1 n,
           b.price_final g, coalesce(b.fee,0) f, null::numeric faud, coalesce(b.ad_fee,0) - coalesce(b.ad_fee_credit,0) a,
           0::numeric r, null::text c, null::numeric gaud, null::numeric gst
      from bbb2_purchases b
     where b.created_at >= (p_from::timestamp at time zone 'Australia/Sydney')
       and b.created_at < ((p_to + 1)::timestamp at time zone 'Australia/Sydney')
    union all
    select (ps.sold_at at time zone 'Australia/Sydney')::date, ps.platform, ps.platform, coalesce(ps.quantity,1),
           case when ps.status = 'refunded' then 0 else coalesce(ps.amount_usd, ps.amount) end,
           case when ps.status = 'refunded' then 0 else greatest(coalesce(ps.amount_usd, ps.amount) - coalesce(ps.net_usd, ps.net_amount, coalesce(ps.amount_usd, ps.amount)), 0) end,
           null, 0, case when ps.status = 'refunded' then coalesce(ps.amount_usd, ps.amount) else 0 end,
           null, null, null
      from platform_sales ps
     where ps.currency <> 'ROBUX' and ps.platform in ('clearlydev','creatorstore','payhip','parcel')
       and ps.sold_at >= (p_from::timestamp at time zone 'Australia/Sydney')
       and ps.sold_at < ((p_to + 1)::timestamp at time zone 'Australia/Sydney')
    union all
    select (coalesce(o.paid_at, o.created_at) at time zone 'Australia/Sydney')::date, 'coldd',
           coalesce(nullif(o.payment_provider,''), 'stripe'), 1,
           case when o.status = 'refunded' then 0 else o.total_usd end,
           case when o.status = 'refunded' or upper(coalesce(o.processor_fee_currency,'')) = 'AUD' then 0 else coalesce(o.processor_fee,0) end,
           case when o.status <> 'refunded' and upper(coalesce(o.processor_fee_currency,'')) = 'AUD' then o.processor_fee end,
           0, case when o.status = 'refunded' then o.total_usd else 0 end,
           upper(o.buyer_country), case when o.status = 'refunded' then 0 else o.total_aud end,
           case when o.status = 'refunded' then 0 else coalesce(o.gst_aud,0) end
      from orders o
     where o.status in ('paid','completed','refunded') and not coalesce(o.is_test,false)
       and coalesce(o.payment_provider,'') <> 'robux' and coalesce(o.total_usd,0) > 0
       and coalesce(o.paid_at, o.created_at) >= (p_from::timestamp at time zone 'Australia/Sydney')
       and coalesce(o.paid_at, o.created_at) < ((p_to + 1)::timestamp at time zone 'Australia/Sydney')
  )
  select s.d, s.p, s.v, sum(s.n)::int, sum(s.g), sum(s.f), sum(s.faud), sum(s.a), sum(s.r),
         sum(case when s.c = 'AU' then s.g else 0 end),
         sum(case when s.c is null or s.c = '' then s.g else 0 end),
         sum(case when s.c is not null and s.c <> '' and s.c <> 'AU' then s.g else 0 end),
         sum(s.gaud), sum(s.gst)
    from s group by s.d, s.p, s.v;
end $$;
revoke all on function public.fin_sales_daily(date, date) from public, anon;
grant execute on function public.fin_sales_daily(date, date) to authenticated;
