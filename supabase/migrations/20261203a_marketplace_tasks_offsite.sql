-- Marketplace tasks for listings that have no coldd.dev product (old marketplace-only
-- items to take down) keep product_id empty. Only coldd.dev ('site') tasks must name a product.
alter table public.marketplace_tasks drop constraint if exists marketplace_tasks_product_or_sitedev;
alter table public.marketplace_tasks add constraint marketplace_tasks_product_or_sitedev
  check (product_id is not null or marketplace <> 'site');
