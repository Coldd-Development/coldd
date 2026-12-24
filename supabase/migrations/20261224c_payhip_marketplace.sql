-- Payhip becomes a marketplace in the admin: listing marks and tasks accept 'payhip'.
-- 'sitedev' was offered in the admin's Add task box but never allowed here, so those tasks failed to save.
alter table public.marketplace_listings drop constraint if exists marketplace_listings_marketplace_check;
alter table public.marketplace_listings add constraint marketplace_listings_marketplace_check
  check (marketplace = any (array['builtbybit','clearlydev','parcel','creatorstore','payhip']));
alter table public.marketplace_tasks drop constraint if exists marketplace_tasks_marketplace_check;
alter table public.marketplace_tasks add constraint marketplace_tasks_marketplace_check
  check (marketplace = any (array['builtbybit','clearlydev','parcel','creatorstore','payhip','site','sitedev']));
