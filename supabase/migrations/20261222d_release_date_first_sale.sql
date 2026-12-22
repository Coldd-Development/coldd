-- A product that sold on another marketplace before the date on file was released by then:
-- released_at = earliest of created_at, its BuiltByBit publish dates and its first sale.
do $mig$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.catalog_rank_parts()'::regprocedure);
  v_new := replace(v_def, E'  money as (\n    select slug,\n', E'  money as (\n    select slug, min(t) as first_sale,\n');
  if v_new = v_def then raise exception 'money part not found'; end if;
  v_def := v_new;
  v_new := replace(v_def, 'least(p.created_at, min(r.published_at)) as released_at', 'least(p.created_at, min(r.published_at), min(m.first_sale)) as released_at');
  if v_new = v_def then raise exception 'released part not found'; end if;
  v_def := v_new;
  v_new := replace(v_def, 'left join bbb2_resources r on r.resource_id = pl.resource_id
    group by p.slug, p.created_at', 'left join bbb2_resources r on r.resource_id = pl.resource_id
    left join money m on m.slug = p.slug
    group by p.slug, p.created_at');
  if v_new = v_def then raise exception 'join part not found'; end if;
  execute v_new;
end $mig$;
