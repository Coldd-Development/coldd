-- Account lookup by email: unused (its browser helper is gone), and it told
-- anyone whether an address had an account.
drop function if exists public.email_exists(text);
