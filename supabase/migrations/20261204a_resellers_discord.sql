-- Seller information now asks for an email (required) and a Discord username (optional)
-- instead of one contact picked from Email/Discord tabs. contact_type/contact_value keep the
-- email for older readers; the Discord username lives here.
alter table public.resellers add column if not exists discord text check (discord is null or length(discord) <= 100);
comment on column public.resellers.discord is 'Optional Discord username the seller gave next to their (required) email.';
