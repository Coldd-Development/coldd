-- Notifications are written only by the server (service role). A signed-in
-- user may read their own rows and mark them read, nothing else: before this,
-- authenticated held INSERT/UPDATE/DELETE on every column, so a user could
-- rewrite the title, body and link of their own notifications.
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
