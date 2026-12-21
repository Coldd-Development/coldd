-- Price anchor on the order-complete offers (owner 2026-12-20: "price
-- anchoring should be everywhere"). A deal token can name one product that
-- takes a bigger percentage than the rest (anchor_pct instead of item_pct).
-- get-post-purchase-upsell picks it once when the token is minted (the
-- highest-priced offer that floors still let go at least 30% off), and
-- _shared/coupon.ts priceItems charges it from the stored token, so a reload
-- or the dashboard can never show a different anchor than checkout charges.
-- When every product of the deal is in the cart, item_pct + bundle_pct
-- still applies to all of them if it is bigger.
alter table public.bundle_deals add column if not exists anchor_slug text;
alter table public.bundle_deals add column if not exists anchor_pct numeric(5,2);
alter table public.bundle_deals drop constraint if exists bundle_deals_anchor_pct_check;
alter table public.bundle_deals add constraint bundle_deals_anchor_pct_check
  check (anchor_pct is null or (anchor_pct > 0 and anchor_pct <= 90 and anchor_slug is not null));
