-- Signed-out visitors only get the review columns the pages show. user_id,
-- the marketplace ids and the moderation fields stay private (signed-in
-- accounts keep table-level SELECT; RLS still limits rows).

revoke select on public.reviews from anon;
grant select (id, product_id, stars, text, status, user_name, reply, reply_at, created_at, updated_at,
  source, byline, avatar_url, listing_name, recommended, home_pin) on public.reviews to anon;
