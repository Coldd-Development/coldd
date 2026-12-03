-- Finances (admin-finances.js) loads everything in one request: the admin page sends about
-- 70 requests on load, and 20 more for Finances queued behind them for a database connection
-- (9 to 23 s on 2026-12-04). Runs as the caller, so every table's owner-only RLS still applies.
create or replace function public.fin_page_data(p_from date default '2026-06-01')
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if not public.finance_allowed() then
    return jsonb_build_object('allowed', false);
  end if;
  return jsonb_build_object(
    'allowed', true,
    'sales', coalesce((select jsonb_agg(to_jsonb(s)) from public.fin_sales_daily(p_from, (now() at time zone 'Australia/Sydney')::date) s), '[]'::jsonb),
    'fx', coalesce((select jsonb_agg(jsonb_build_object('day', r.day, 'usd_aud', r.usd_aud) order by r.day) from public.fin_fx_rates r), '[]'::jsonb),
    'payouts', coalesce((select jsonb_agg(to_jsonb(p) order by p.paid_on desc, p.created_at desc) from public.fin_payouts p), '[]'::jsonb),
    'bank', coalesce((select jsonb_agg(to_jsonb(b) order by b.txn_date desc, b.bank_ref) from public.fin_bank_txns b), '[]'::jsonb),
    'manual', coalesce((select jsonb_agg(to_jsonb(m) order by m.sold_on desc) from public.fin_manual_sales m), '[]'::jsonb),
    'exp', coalesce((select jsonb_agg(to_jsonb(e) order by e.spent_on desc, e.created_at desc) from public.finance_expenses e), '[]'::jsonb),
    'cats', coalesce((select jsonb_agg(c.name order by c.name) from public.finance_expense_categories c), '[]'::jsonb),
    'fs', (select to_jsonb(f) from public.fin_settings f where f.id limit 1),
    'ts', (select to_jsonb(t) from public.finance_settings t where t.id limit 1),
    'gst', (select jsonb_build_object('gst_start_date', g.gst_start_date, 'abn', g.abn) from public.gst_settings g limit 1),
    'inst', coalesce((select jsonb_agg(to_jsonb(i)) from public.finance_instalments i), '[]'::jsonb),
    'weeks', coalesce((select jsonb_agg(to_jsonb(w) order by w.week_ending) from public.finance_weeks w), '[]'::jsonb),
    'sync', coalesce((select jsonb_agg(to_jsonb(y)) from public.fin_sync_state y), '[]'::jsonb),
    'inbox', coalesce((select jsonb_agg(x order by x->>'sent_at' desc) from (
      select jsonb_build_object('id', r.id, 'message_id', r.message_id, 'account', r.account, 'sent_at', r.sent_at, 'mail_from', r.mail_from, 'subject', r.subject,
        'vendor', r.vendor, 'status', r.status, 'expense_id', r.expense_id, 'files', r.files, 'error', r.error) as x
      from public.finance_receipt_inbox r where r.status in ('waiting', 'unmatched', 'failed') order by r.sent_at desc limit 100) q), '[]'::jsonb),
    'mail', coalesce((select jsonb_agg(jsonb_build_object('account', s.account, 'login_ok', s.login_ok, 'last_error', s.last_error, 'last_run_at', s.last_run_at, 'last_ok_at', s.last_ok_at)) from public.mailbox_poll_state s), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.fin_page_data(date) from public, anon;
grant execute on function public.fin_page_data(date) to authenticated;
