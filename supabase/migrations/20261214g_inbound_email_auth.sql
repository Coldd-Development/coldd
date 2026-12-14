-- Sales emails remember whether the sender passed the receiving server's check
-- (security audit M7), so a failed parse is only retried for a checked sender.
alter table public.inbound_emails add column if not exists auth_ok boolean;
