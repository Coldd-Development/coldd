-- coldd's own crypto payment screen (/checkout/crypto/, 2026-12-03).
-- The open NOWPayments payment for a pending crypto order: coin, network,
-- address, exact amount, memo/tag, expiry and how many payments the order has
-- had. Written by create-crypto-charge (action "pay"), read back by its
-- "status" action. crypto_charge_id keeps the latest NOWPayments payment id.
alter table public.orders add column if not exists crypto_pay jsonb;

comment on column public.orders.crypto_pay is
  'Open NOWPayments payment shown on /checkout/crypto/: {id, coin, name, network, logo, address, amount, extra_id, expires_at, created_at, n}.';
