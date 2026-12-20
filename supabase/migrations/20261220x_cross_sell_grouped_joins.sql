create or replace function public.get_checkout_cross_sell(p_slugs text[], p_limit integer default 3, p_interest jsonb default '{}'::jsonb, p_user_id uuid default null::uuid)
 returns table(product_slug text, list_price_usd numeric, deal_price_usd numeric, score numeric)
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
  limit greatest(1, coalesce(p_limit, 3))
;
$function$;
