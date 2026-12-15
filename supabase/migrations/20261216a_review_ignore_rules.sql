-- Reviews the owner never wants imported, by listing name (every reviewer) or by one
-- reviewer on one listing (external_author set, e.g. roblox:<id>). The Parcel feed reader
-- skips matching reviews before saving them; names compare case- and space-insensitively.
-- Service role only: no policies.

create table if not exists public.review_ignore_rules (
  id bigint generated always as identity primary key,
  source text not null default 'Parcel',
  listing_name text not null,
  external_author text,
  note text,
  created_at timestamptz not null default now(),
  created_by uuid
);

create unique index if not exists review_ignore_rules_key
  on public.review_ignore_rules (source, lower(btrim(listing_name)), coalesce(external_author, ''));

alter table public.review_ignore_rules enable row level security;
revoke all on table public.review_ignore_rules from anon, authenticated;
