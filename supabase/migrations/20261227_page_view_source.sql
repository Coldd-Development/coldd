-- Which site a visit came from (google.com, chatgpt.com), sent by the page-view beacon with the
-- first page of a visit, and only after the visitor accepts optional storage. A site name, never
-- a full address. The admin's Marketing page counts visits, carts and orders per source.
alter table public.page_views add column if not exists source text
  check (source is null or length(source) <= 80);
