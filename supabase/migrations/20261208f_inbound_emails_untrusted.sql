-- sales-mail-poll keeps a parsed order from a sender it does not trust (not
-- ClearlyDev, not one of our forwarding addresses, or failing DMARC) as
-- 'untrusted' instead of writing a sale.
alter table public.inbound_emails drop constraint if exists inbound_emails_status_check;
alter table public.inbound_emails add constraint inbound_emails_status_check
  check (status = any (array['received', 'parsed', 'ignored', 'failed', 'untrusted']));
