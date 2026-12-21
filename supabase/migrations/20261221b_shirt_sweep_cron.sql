-- Pay with a shirt: every 30 s, when a hold ran out, its order stopped being
-- pending, or the shirt's price on Roblox is not the one it should have,
-- roblox-shirt-admin {"action":"sweep"} sets it right (shirt_desired_price).
create or replace function public.shirt_sweep_due()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from roblox_shirt_state s
     where (s.order_id is not null and (s.expires_at <= now()
              or not exists (select 1 from orders o where o.id = s.order_id and o.status = 'pending')))
        or (s.order_id is null and coalesce(s.live_price_robux, -1) <> s.base_price_robux)
        or (s.order_id is not null and coalesce(s.live_price_robux, -1) <> s.price_robux and s.updated_at < now() - interval '20 seconds'));
$$;
revoke all on function public.shirt_sweep_due() from public, anon, authenticated;

select cron.schedule('roblox-shirt-sweep', '30 seconds', $cron$
  select net.http_post(
    url := 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/roblox-shirt-admin',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{"action":"sweep"}'::jsonb, timeout_milliseconds := 60000)
  where public.shirt_sweep_due();
$cron$);
