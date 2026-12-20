-- Tamper audit 2026-12-20 (pages C1). Product and bundle images are written
-- into style="background-image:url('...')" attributes on every shop,
-- product, checkout and dashboard page. A link holding a quote, bracket,
-- backslash or space could close that attribute and run script for every
-- visitor, so a hijacked staff session could plant it once for everyone.
-- The database now refuses such links on products.image, every
-- products.gallery entry and bundle_deals.image (no row had one). catalog.js
-- imgUrl also turns one into /banner.jpg.
create or replace function public.image_urls_safe(p jsonb) returns boolean
language sql immutable parallel safe set search_path to 'public' as $$
  select p is null or jsonb_typeof(p) <> 'array' or not exists (
    select 1 from jsonb_array_elements(p) g
    where jsonb_typeof(g) <> 'string' or (g #>> '{}') ~ '["''()<>\\[:space:]]'
  );
$$;

alter table public.products drop constraint if exists products_image_safe;
alter table public.products add constraint products_image_safe
  check (image is null or image !~ '["''()<>\\[:space:]]');
alter table public.products drop constraint if exists products_gallery_safe;
alter table public.products add constraint products_gallery_safe
  check (public.image_urls_safe(gallery));
alter table public.bundle_deals drop constraint if exists bundle_deals_image_safe;
alter table public.bundle_deals add constraint bundle_deals_image_safe
  check (image is null or image !~ '["''()<>\\[:space:]]');
