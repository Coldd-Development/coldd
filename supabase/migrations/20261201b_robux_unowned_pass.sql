-- Robux checkout without the cookie (2026-12-01).
--
-- When a Robux order leases a pool pass, leasePassForOrder asks Roblox (with the
-- buyer's own OAuth token) whether the buyer already owns it. The pass that came
-- back NOT owned is recorded here. verify-robux-order normally proves payment from
-- the group sale ledger (needs the cookie); when the ledger can't be read, a pass
-- that was not owned when the order started and is owned now was bought during this
-- order's lease, the only time it is on sale, at this order's price, so the order is
-- confirmed straight away (roblox_verification_method = 'pool_ownership').
-- Written only by edge functions: clients have SELECT on orders and nothing else.

alter table public.orders add column if not exists roblox_unowned_pass_id text;

comment on column public.orders.roblox_unowned_pass_id is
  'Pool gamepass the buyer was confirmed NOT to own when this order leased it (Roblox inventory API, buyer token). Lets verify-robux-order confirm by ownership when the group sale ledger is unavailable.';
