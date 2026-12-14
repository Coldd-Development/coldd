-- Referral commissions (security audit M4). A guest checkout could use the
-- buyer's own referral link and earn 20% back as withdrawable cash, and
-- commissions could be paid out before a chargeback had time to land.
--   * guest orders no longer earn a commission (resolveProductReferral refuses
--     them too, this keeps old rows and any other path out);
--   * referral_balances only counts commissions on orders paid more than 14
--     days ago as earned; newer ones are reported as held.

create or replace view public.referral_order_earnings with (security_invoker = true) as
WITH products_total AS (
         SELECT order_items.order_id,
            sum((order_items.unit_price_usd * (order_items.qty)::numeric)) AS usd,
            sum((COALESCE(order_items.unit_price_robux, order_items.unit_price_usd) * (order_items.qty)::numeric)) AS robux_weight
           FROM order_items
          GROUP BY order_items.order_id
        ), addons_total AS (
         SELECT order_addons.order_id,
            sum(COALESCE(order_addons.unit_price_robux, (0)::numeric)) AS robux
           FROM order_addons
          GROUP BY order_addons.order_id
        ), base AS (
         SELECT o.id AS order_id,
            o.referrer_id,
            o.created_at,
            i.title AS product,
                CASE
                    WHEN (lower(COALESCE(o.currency, 'usd'::text)) = 'robux'::text) THEN 'robux'::text
                    ELSE 'usd'::text
                END AS native,
                CASE
                    WHEN (lower(COALESCE(o.currency, 'usd'::text)) = 'robux'::text) THEN floor(((((GREATEST((0)::numeric, (COALESCE(o.total_robux, (0)::numeric) - COALESCE(a.robux, (0)::numeric))) * COALESCE(i.unit_price_robux, i.unit_price_usd)) * (i.qty)::numeric) / NULLIF(t.robux_weight, (0)::numeric)) * 0.20))
                    ELSE round((((i.unit_price_usd * (i.qty)::numeric) * GREATEST((0)::numeric, ((1)::numeric - (COALESCE(o.discount_usd, (0)::numeric) / NULLIF(t.usd, (0)::numeric))))) * 0.20), 2)
                END AS commission,
                CASE
                    WHEN (o.payment_provider = 'store_credit'::text) THEN (1)::numeric
                    ELSE LEAST((1)::numeric, GREATEST((0)::numeric, (o.store_credit_applied / NULLIF(
                    CASE
                        WHEN (lower(COALESCE(o.currency, 'usd'::text)) = 'robux'::text) THEN o.total_robux
                        ELSE o.total_usd
                    END, (0)::numeric))))
                END AS credit_ratio
           FROM (((orders o
             JOIN order_items i ON (((i.order_id = o.id) AND (i.product_slug = o.ref_product_slug))))
             JOIN products_total t ON ((t.order_id = o.id)))
             LEFT JOIN addons_total a ON ((a.order_id = o.id)))
          WHERE ((o.status = 'paid'::text) AND (NOT o.is_test) AND (o.referrer_id IS NOT NULL) AND (o.referrer_id IS DISTINCT FROM COALESCE(o.purchased_by_user_id, o.user_id)) AND (COALESCE(o.purchased_by_user_id, o.user_id) IS NOT NULL) AND ((auth.role() = 'service_role'::text) OR (auth.uid() = o.referrer_id) OR (EXISTS ( SELECT 1
                   FROM profiles p
                  WHERE ((p.id = auth.uid()) AND p.is_admin)))))
        ), split AS (
         SELECT base.order_id,
            base.referrer_id,
            base.created_at,
            base.product,
            base.native,
            base.commission,
            base.credit_ratio,
                CASE
                    WHEN (base.native = 'robux'::text) THEN floor((base.commission * ((1)::numeric - base.credit_ratio)))
                    ELSE round((base.commission * ((1)::numeric - base.credit_ratio)), 2)
                END AS cash_commission
           FROM base
        )
 SELECT split.order_id,
    split.referrer_id,
    split.created_at,
    split.product,
    split.native AS currency,
    split.cash_commission AS amount
   FROM split
  WHERE (split.credit_ratio < (1)::numeric)
UNION ALL
 SELECT split.order_id,
    split.referrer_id,
    split.created_at,
    split.product,
    ('store_'::text || split.native) AS currency,
    (split.commission - split.cash_commission) AS amount
   FROM split
  WHERE (split.credit_ratio > (0)::numeric);

create or replace function public.referral_balances(p_user_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
with e as (
  select e.currency, e.amount, coalesce(o.paid_at, o.created_at) < now() - interval '14 days' as settled
    from public.referral_order_earnings e
    join public.orders o on o.id = e.order_id
   where e.referrer_id = p_user_id
)
select jsonb_object_agg(k, jsonb_build_object('earned', earned, 'held', held, 'reserved', reserved, 'paid', paid,
  'available', greatest(0, earned - reserved), 'debt', greatest(0, reserved - earned))) from (
select k,
 coalesce((select sum(amount) from e where currency = k and settled), 0) earned,
 coalesce((select sum(amount) from e where currency = k and not settled), 0) held,
 coalesce((select sum(case when k in ('robux','store_robux') then amount_robux else amount_usd end) from public.referral_payouts
  where user_id = p_user_id and source_currency = k and status <> 'denied' and not is_test), 0) reserved,
 coalesce((select sum(case when k in ('robux','store_robux') then amount_robux else amount_usd end) from public.referral_payouts
  where user_id = p_user_id and source_currency = k and status = 'paid' and not is_test), 0) paid
from unnest(array['usd','robux','store_usd','store_robux']) k) b;
$function$;
