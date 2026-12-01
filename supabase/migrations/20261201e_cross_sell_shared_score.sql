-- Checkout cross-sell and dashboard "Recommended for you" rank by the shared store score
-- (2026-12-01, see 20261201c_shared_rank_score.sql) instead of their own copies of the demand
-- maths. Cross-sell also puts the pack a cart single belongs to forward (a pack sharing the
-- cart's key words, when the cart holds singles).

create or replace function public.get_checkout_cross_sell(p_slugs text[], p_limit integer DEFAULT 3, p_interest jsonb DEFAULT '{}'::jsonb, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(product_slug text, list_price_usd numeric, deal_price_usd numeric, score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with active as (
    select p.id, p.slug, p.title, p.platform, p.cat, p.price_usd, p.rating, p.reviews_count,
           coalesce(array(
             select distinct btrim(t) from unnest(string_to_array(lower(coalesce(p.subcat, '')), ',')) t where btrim(t) <> ''
           ), '{}') as tags
    from products p where p.is_active
  ),
  n as (select greatest(count(*), 1)::numeric as n from active),
  -- style tags: idf over the active catalogue
  tag_df as (
    select t as tag, count(*)::numeric as df from active, unnest(active.tags) t group by t
  ),
  tag_w as (select tag, ln(1 + (select n from n) / df) as w from tag_df),
  ctx as (select a.* from active a where a.slug = any(p_slugs)),
  ctx_tags as (select distinct t as tag from ctx, unnest(ctx.tags) t),
  ctx_tag_total as (select coalesce(sum(w), 0) as total from tag_w join ctx_tags using (tag)),
  -- genre terms: idf over the catalogue's own recurring terms
  terms as (select product_id, unnest(terms) as term from public.catalog_signal_terms()),
  term_df as (select term, count(distinct product_id)::numeric as df from terms group by term),
  term_w as (select term, ln(1 + (select n from n) / df) as w from term_df),
  ctx_terms as (select distinct term from terms where product_id in (select id from ctx)),
  ctx_term_total as (select coalesce(sum(w), 0) as total from term_w join ctx_terms using (term)),
  owned as (
    select distinct oi.product_id
    from order_items oi join orders o on o.id = oi.order_id and o.status = 'paid'
    where (case when auth.role() = 'service_role' then coalesce(p_user_id, auth.uid()) else auth.uid() end) is not null
      and o.user_id = (case when auth.role() = 'service_role' then coalesce(p_user_id, auth.uid()) else auth.uid() end)
  ),
  -- the shared store score (refresh_catalog_demand_cache), 0..1 across the catalogue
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
  cand as (
    select a.id, a.slug, a.price_usd, a.cat, a.rating, a.reviews_count,
      pl.min_sale_usd,
      coalesce(pl.max_discount_pct, 0) as max_discount_pct,
      coalesce(pl.disallow_sales, false) as disallow_sales,
      -- style: weighted coverage of the context's tags that this candidate also has
      case when (select total from ctx_tag_total) > 0 then
        coalesce((select sum(tw.w) from tag_w tw join ctx_tags ct using (tag) where tw.tag = any(a.tags)), 0)
        / (select total from ctx_tag_total)
      else 0 end as style,
      case when (select total from ctx_term_total) > 0 then
        coalesce((select sum(w.w) from terms t join term_w w using (term) join ctx_terms ct using (term) where t.product_id = a.id), 0)
        / (select total from ctx_term_total)
      else 0 end as genre,
      case when a.cat in (select cat from ctx) then 1 else 0 end as samecat,
      coalesce((select c from sess_cats sc where sc.cat = a.cat), 0) / (select m from sess_cat_max) as sess_cat,
      least(1, coalesce((select sum(st.c) from sess_terms st join terms t on t.term = st.term where t.product_id = a.id), 0) / 6.0) as sess_terms,
      coalesce((select sh.q from shared sh where sh.product_slug = a.slug), 0) as q,
      case when a.title ~* '\m(pack|packs|bundle|bundles|kit|collection)\M|[0-9]+ *[+]' then 1 else 0 end as is_pack,
      case when (select avg_price from ctx_avg) > 0
             and a.price_usd between 0.4 * (select avg_price from ctx_avg) and 2.5 * (select avg_price from ctx_avg)
           then 1 else 0 end as pricefit
    from active a
    left join product_legal pl on pl.product_id = a.id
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
      -- how well it sells across every channel (the shared score), in place of the old
      -- BuiltByBit / views / coldd.dev revenue / reviews mix
      + 50 * c.q
      -- the cart holds singles and this is a pack covering them (shares their key words)
      + case when (select n from ctx_singles) > 0 and c.is_pack = 1 then 30 * least(1, c.genre) else 0 end
      + 8 * c.pricefit as score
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
  select slug as product_slug, list_price_usd, least(deal_price_usd, list_price_usd) as deal_price_usd, round(score::numeric, 3) as score
  from priced
  order by score desc
  limit greatest(1, coalesce(p_limit, 3));
$function$
;

create or replace function public.get_recommended_for_user(p_user_id uuid, p_limit integer DEFAULT 8)
 RETURNS TABLE(product_slug text, score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with owned as (
    select distinct oi.product_id
    from order_items oi
    join orders o on o.id = oi.order_id and o.status = 'paid'
    where o.user_id = p_user_id
      and (auth.role() = 'service_role' or p_user_id = auth.uid())
  ),
  bought_cats as (
    select distinct p.platform, p.cat
    from owned join products p on p.id = owned.product_id
  ),
  user_terms as (
    select distinct term
    from public.catalog_signal_terms() cst
    join owned on owned.product_id = cst.product_id
    cross join lateral unnest(cst.terms) as term
  ),
  cand_terms as (
    select cst.product_id, count(*) filter (where ut.term is not null) as shared, count(*) as total
    from public.catalog_signal_terms() cst
    cross join lateral unnest(cst.terms) as t(term)
    left join user_terms ut on ut.term = t.term
    group by cst.product_id
  ),
  shared as (select product_slug, score from public.catalog_demand_cache)
  select p.slug as product_slug,
    (
      140 * least(1, coalesce(ct.shared, 0)::numeric / 6.0)
      + 55
      -- the shared store score: sales on every channel by money, conversion, reviews, sale,
      -- newness, price, resell, priority, trend, season, refunds (refresh_catalog_demand_cache)
      + coalesce((select sh.score from shared sh where sh.product_slug = p.slug), 0)
    )::numeric as score
  from products p
  join bought_cats bc on bc.platform = p.platform and bc.cat = p.cat
  left join cand_terms ct on ct.product_id = p.id
  where p.is_active
    and p.id not in (select product_id from owned)
  order by score desc
  limit p_limit;
$function$
;
