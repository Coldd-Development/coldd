-- Emailed welcome codes are read and written by edge functions only. RLS with no
-- policies already blocks the browser; the default table grants go too.
revoke all on table public.marketing_email_codes from anon, authenticated;
