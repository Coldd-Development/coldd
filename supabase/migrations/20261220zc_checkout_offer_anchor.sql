-- Checkout price anchor (2026-12-20). Owner: "this upsell should have a price
-- anchor, maybe do one big discount on a high value item and the rest 10%",
-- then "price anchoring should be everywhere".
--
-- checkout_cross_sell_scored(): the old get_checkout_cross_sell body, returning
-- every candidate with its score, a base_score that leaves out the shopper's
-- session interest (the server never sees it, so only base_score can be ranked
-- the same way by the browser and by priceItems), and the legal floor columns.
-- Internal: not callable by anon or authenticated.
--
-- get_checkout_cross_sell(): same output as before, now read from it.
--
-- get_checkout_offers(): the checkout offers. The anchor is decided here, never
-- by the browser: among the 8 best candidates by base_score, the highest list
-- price whose 30% price (after min_sale_usd, max_discount_pct and the 1 cent
-- floor) is still at least 20% off; it comes first with is_anchor and that
-- price. Everything else keeps the 10% deal. priceItems calls it with no
-- interest and the buyer's user id, so it names the same anchor.

create or replace function public.checkout_cross_sell_scored(p_slugs text[], p_interest jsonb default '{}'::jsonb, p_user_id uuid default null::uuid)
 returns table(product_slug text, list_price_usd numeric, deal_price_usd numeric, score double precision, base_score double precision, disallow_sales boolean, min_sale_usd numeric, max_discount_pct numeric)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with active as (
    select p.id, p.slug, p.title, p.platform, p.cat, p.price_usd, p.rating, p.reviews_count,
           coalesce(array(
             select distinct btrim(t) from unnest(string_to_array(lower(coalesce(p.subcat, '')), ',')) t where btrim(t) <> ''
           ), '{}') as tags
    from products p where p.is_active
  ),
  n as (select greatest(count(*), 1)::numeric as n from active),
  tag_df as (
    select t as tag, count(*)::numeric as df from active, unnest(active.tags) t group by t
  ),
  tag_w as (select tag, ln(1 + (select n from n) / df) as w from tag_df),
  ctx as (select a.* from active a where a.slug = any(p_slugs)),
  ctx_tags as (select distinct t as tag from ctx, unnest(ctx.tags) t),
  ctx_tag_w as (select tw.tag, tw.w from tag_w tw join ctx_tags using (tag)),
  ctx_tag_total as (select coalesce(sum(w), 0) as total from ctx_tag_w),
  terms as materialized (select product_id, unnest(terms) as term from public.catalog_signal_terms()),
  term_df as (select term, count(distinct product_id)::numeric as df from terms group by term),
  term_w as (select term, ln(1 + (select n from n) / df) as w from term_df),
  ctx_terms as (select distinct term from terms where product_id in (select id from ctx)),
  ctx_term_w as (select w.term, w.w from term_w w join ctx_terms using (term)),
  ctx_term_total as (select coalesce(sum(w), 0) as total from ctx_term_w),
  genre_sum as (
    select t.product_id, sum(cw.w) as s from terms t join ctx_term_w cw using (term) group by t.product_id
  ),
  owned as (
    select distinct oi.product_id
    from order_items oi join orders o on o.id = oi.order_id and o.status = 'paid'
    where (case when auth.role() = 'service_role' then coalesce(p_user_id, auth.uid()) else auth.uid() end) is not null
      and o.user_id = (case when auth.role() = 'service_role' then coalesce(p_user_id, auth.uid()) else auth.uid() end)
  ),
  shared as (
    select product_slug, (score - min(score) over ()) / nullif(max(score) over () - min(score) over (), 0) as q
    from public.catalog_demand_cache where score is not null
  ),
  ctx_singles as (select count(*) as n from ctx where ctx.title !~* '\m(pack|packs|bundle|bundles|kit|collection)\M|[0-9]+ *[+]'),
  ctx_avg as (select coalesce(avg(price_usd), 0) as avg_price from ctx),
  sess_cats as (
    select key as cat, (value)::numeric as c from jsonb_each_text(coalesce(p_interest -> 'cats', '{}'::jsonb))
  ),
  sess_cat_max as (select greatest(coalesce(max(c), 0), 1) as m from sess_cats),
  sess_terms as (
    select key as term, (value)::numeric as c from jsonb_each_text(coalesce(p_interest -> 'terms', '{}'::jsonb))
  ),
  sess_term_sum as (
    select t.product_id, sum(st.c) as s from sess_terms st join terms t on t.term = st.term group by t.product_id
  ),
  cand as (
    select a.id, a.slug, a.price_usd, a.cat, a.rating, a.reviews_count,
      pl.min_sale_usd,
      coalesce(pl.max_discount_pct, 0) as max_discount_pct,
      coalesce(pl.disallow_sales, false) as disallow_sales,
      case when (select total from ctx_tag_total) > 0 then
        coalesce((select sum(cw.w) from ctx_tag_w cw where cw.tag = any(a.tags)), 0)
        / (select total from ctx_tag_total)
      else 0 end as style,
      case when (select total from ctx_term_total) > 0 then
        coalesce(gs.s, 0) / (select total from ctx_term_total)
      else 0 end as genre,
      case when a.cat in (select cat from ctx) then 1 else 0 end as samecat,
      coalesce((select c from sess_cats sc where sc.cat = a.cat), 0) / (select m from sess_cat_max) as sess_cat,
      least(1, coalesce(ss.s, 0) / 6.0) as sess_terms,
      coalesce(sh.q, 0) as q,
      case when a.title ~* '\m(pack|packs|bundle|bundles|kit|collection)\M|[0-9]+ *[+]' then 1 else 0 end as is_pack,
      case when (select avg_price from ctx_avg) > 0
             and a.price_usd between 0.4 * (select avg_price from ctx_avg) and 2.5 * (select avg_price from ctx_avg)
           then 1 else 0 end as pricefit
    from active a
    left join product_legal pl on pl.product_id = a.id
    left join genre_sum gs on gs.product_id = a.id
    left join sess_term_sum ss on ss.product_id = a.id
    left join shared sh on sh.product_slug = a.slug
    where a.slug <> all(p_slugs)
      and a.platform in (select platform from ctx)
      and a.id not in (select product_id from owned)
  ),
  scored as (
    select c.*,
      45 * least(1, c.style)
      + 100 * least(1, c.genre)
      + 55 * c.samecat
      + 20 * c.sess_cat
      + 15 * c.sess_terms
      + 50 * c.q
      + case when (select n from ctx_singles) > 0 and c.is_pack = 1 then 30 * least(1, c.genre) else 0 end
      + 8 * c.pricefit as score,
      45 * least(1, c.style)
      + 100 * least(1, c.genre)
      + 55 * c.samecat
      + 50 * c.q
      + case when (select n from ctx_singles) > 0 and c.is_pack = 1 then 30 * least(1, c.genre) else 0 end
      + 8 * c.pricefit as base_score
    from cand c
  ),
  priced as (
    select s.*,
      s.price_usd as list_price_usd,
      case
        when s.disallow_sales then s.price_usd
        else greatest(
          round(s.price_usd * 0.90, 2),
          coalesce(s.min_sale_usd, 0),
          case when s.max_discount_pct > 0 then round(s.price_usd * (1 - s.max_discount_pct / 100.0), 2) else 0 end
        )
      end as deal_price_usd
    from scored s
  )
  select slug as product_slug, list_price_usd, least(deal_price_usd, list_price_usd) as deal_price_usd,
    score::double precision, base_score::double precision, disallow_sales, min_sale_usd, max_discount_pct::numeric
  from priced
;
$function$;

revoke execute on function public.checkout_cross_sell_scored(text[], jsonb, uuid) from public, anon, authenticated;

create or replace function public.get_checkout_cross_sell(p_slugs text[], p_limit integer default 3, p_interest jsonb default '{}'::jsonb, p_user_id uuid default null::uuid)
 returns table(product_slug text, list_price_usd numeric, deal_price_usd numeric, score numeric)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select s.product_slug, s.list_price_usd, s.deal_price_usd, round(s.score::numeric, 3) as score
  from public.checkout_cross_sell_scored(p_slugs, p_interest, p_user_id) s
  order by score desc
  limit greatest(1, coalesce(p_limit, 3));
$function$;

create or replace function public.get_checkout_offers(p_slugs text[], p_limit integer default 4, p_interest jsonb default '{}'::jsonb, p_user_id uuid default null::uuid)
 returns table(product_slug text, list_price_usd numeric, deal_price_usd numeric, score numeric, is_anchor boolean)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with s as materialized (
    select * from public.checkout_cross_sell_scored(p_slugs, p_interest, p_user_id)
  ),
  ranked as (
    select s.*, row_number() over (order by s.base_score desc, s.product_slug) as rn from s
  ),
  anchor as (
    select r.product_slug, r.list_price_usd, r.base_score,
      least(r.list_price_usd, greatest(
        round(r.list_price_usd * 0.70, 2),
        coalesce(r.min_sale_usd, 0),
        case when r.max_discount_pct > 0 then round(r.list_price_usd * (1 - r.max_discount_pct / 100.0), 2) else 0 end,
        0.01
      )) as anchor_price
    from ranked r
    where r.rn <= 8 and not r.disallow_sales and r.list_price_usd > 0
  ),
  pick as (
    select a.product_slug, a.anchor_price
    from anchor a
    where a.anchor_price <= round(a.list_price_usd * 0.80, 2)
    order by a.list_price_usd desc, a.base_score desc, a.product_slug
    limit 1
  )
  select s.product_slug, s.list_price_usd, coalesce(pick.anchor_price, s.deal_price_usd) as deal_price_usd,
    round(s.score::numeric, 3) as score, pick.product_slug is not null as is_anchor
  from s left join pick on pick.product_slug = s.product_slug
  order by (pick.product_slug is not null) desc, s.score desc, s.product_slug
  limit greatest(1, coalesce(p_limit, 4));
$function$;

revoke execute on function public.get_checkout_offers(text[], integer, jsonb, uuid) from public;
grant execute on function public.get_checkout_offers(text[], integer, jsonb, uuid) to anon, authenticated, service_role;
