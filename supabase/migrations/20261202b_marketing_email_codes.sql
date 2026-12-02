-- The first-order 10% popup used to show its code for any typed email, so anyone
-- could collect codes with made-up addresses. Now a 6-digit code is emailed first
-- and the discount code is only revealed once it is entered (marketing-signup),
-- unless the visitor is signed in with a coldd-verified email (profiles.email_verified).
-- Separate from email_otps (account verification) so the two never overwrite each other.
create table if not exists public.marketing_email_codes (
  email text primary key,
  code_hash text not null,
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts int not null default 0
);

-- Only the service role (inside marketing-signup) touches this table.
alter table public.marketing_email_codes enable row level security;
