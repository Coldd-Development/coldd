-- "Build more for less" on /success: each product 25% off (3-day token, as before) and a
-- "Buy all for 50% off" offer that only lasts while the buyer is on that page.
--
-- order_id ties both tokens to the order they were offered after, so a reload reuses them
-- and the 50% offer is made once per order. The 50% token is created with a 3-minute
-- life that the open page keeps extending (heartbeat); leaving the page voids it (or it
-- runs out). Pressing the button sets claimed_at and gives 30 minutes to pay.
alter table public.bundle_deals add column if not exists order_id uuid;
alter table public.bundle_deals add column if not exists claimed_at timestamptz;
create index if not exists bundle_deals_order_id_idx on public.bundle_deals (order_id) where order_id is not null;
