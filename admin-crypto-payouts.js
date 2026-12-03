/* Finances > Settings: Crypto payouts (Kraken USDC -> AUD -> bank). 2026-12-03.
   The job itself runs every 10 minutes in mailbox-poll (_shared/crypto_payout.ts). This card
   shows what it did and lets the owner switch it between Off, Watch only and Automatic.
   crypto_payout_settings / crypto_payouts are owner-only in the database (finance_allowed),
   so for anyone else the card stays empty. */
(function () {
  'use strict';
  var box = null, S = null, ROWS = [], loading = false, lastLoad = 0, msg = null;
  var MODES = [['off', 'Off'], ['watch', 'Watch only'], ['live', 'Automatic']];

  function sb() { return window.coldSupabase; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function aud(v) { return 'A$' + n(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function usdc(v) { return (Math.floor(n(v) * 10000) / 10000).toLocaleString('en-AU', { maximumFractionDigits: 4 }) + ' USDC'; }
  function ago(iso) {
    if (!iso) return 'never';
    var s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  }
  function when(iso) { return new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  function fyStart() { var d = new Date(), y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; return y + '-07-01'; }

  function css() {
    if (document.getElementById('cpa-css')) return;
    var st = document.createElement('style');
    st.id = 'cpa-css';
    st.textContent =
      '.cpa-facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin:14px 0}' +
      '.cpa-fact{padding:12px 14px;border-radius:var(--r-ctl,10px);background:var(--bg-3);border:1px solid var(--hairline)}' +
      '.cpa-fact small{display:block;font-size:12px;color:var(--fg-3);margin-bottom:4px}' +
      '.cpa-fact b{font-size:15px;color:var(--fg);font-variant-numeric:tabular-nums}' +
      '.cpa-fact span{display:block;font-size:12px;color:var(--fg-2);margin-top:3px}' +
      '.cpa-note{margin:10px 0 0;padding:10px 12px;border-radius:var(--r-ctl,10px);background:var(--bg-3);border:1px solid var(--hairline);font-size:13px;color:var(--fg-1)}' +
      '.cpa-mode{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:4px 0 6px}' +
      '.cpa-msg{font-size:13px;color:var(--fg-2)}' +
      '.cpa-msg.is-bad{color:var(--accent)}' +
      '.cpa-table td,.cpa-table th{white-space:nowrap}' +
      '.cpa-table .is-in{color:var(--price)}';
    document.head.appendChild(st);
  }

  function load() {
    if (loading || !sb()) return;
    loading = true;
    Promise.all([
      sb().from('crypto_payout_settings').select('mode,withdraw_key,min_withdraw_aud,max_fee_pct,last_run_at,last_ok,last_note,last_state').eq('id', true).maybeSingle(),
      sb().from('crypto_payouts').select('kind,kraken_ref,status,usdc,aud,fee_aud,rate,happened_at,detail').order('happened_at', { ascending: false }).limit(200)
    ]).then(function (r) {
      loading = false; lastLoad = Date.now();
      if (r[0].error || !r[0].data) { box.innerHTML = ''; box.hidden = true; return; }
      box.hidden = false;
      S = r[0].data; ROWS = r[1].data || [];
      render();
    }, function () { loading = false; lastLoad = Date.now(); });
  }

  function render() {
    var st = S.last_state || {}, bal = st.balances || {}, bank = st.bank || null;
    var fy = fyStart(), fyRows = ROWS.filter(function (r) { return r.happened_at >= fy; });
    var sold = 0, made = 0, fees = 0, sent = 0;
    fyRows.forEach(function (r) {
      if (r.kind === 'sell' && r.status === 'closed') { sold += n(r.usdc); made += n(r.aud); fees += n(r.fee_aud); }
      if (r.kind === 'withdraw' && r.status !== 'failure') { sent += n(r.aud); fees += n(r.fee_aud); }
    });
    var modeHint = S.mode === 'live'
      ? 'Every 10 minutes it sells the USDC that arrived from NOWPayments for AUD (from 5 USDC) and sends that AUD to ' + esc(S.withdraw_key || 'your bank') + ' (from ' + aud(S.min_withdraw_aud) + ').'
      : S.mode === 'watch'
        ? 'Checks Kraken every 10 minutes and shows what it would do. Nothing is sold or sent.'
        : 'Nothing runs.';
    box.innerHTML =
      '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Crypto payouts</h2><span>Kraken, checked ' + esc(ago(S.last_run_at)) + '</span></div>' +
        '<button class="btn btn-ghost adm-btn-sm" type="button" data-cpa-check>Check now</button></div>' +
      '<p class="adm-hint">Crypto sales reach Kraken as USDC. This sells them for AUD and sends the AUD to your bank. Only USDC that arrived as a deposit is sold, and only the AUD it made is sent, so anything else on Kraken is left alone.</p>' +
      '<div class="cpa-mode"><div class="adm-seg" role="group" aria-label="Crypto payouts">' +
        MODES.map(function (m) { return '<button type="button" data-cpa-mode="' + m[0] + '"' + (S.mode === m[0] ? ' class="active" aria-pressed="true"' : ' aria-pressed="false"') + '>' + m[1] + '</button>'; }).join('') +
      '</div><span class="cpa-msg' + (msg && msg.bad ? ' is-bad' : '') + '" role="status">' + esc(msg ? msg.text : '') + '</span></div>' +
      '<p class="adm-hint">' + modeHint + '</p>' +
      (S.last_note ? '<p class="' + (S.last_ok === false ? 'adm-fin-warn' : 'cpa-note') + '">' + esc(S.last_note) + '</p>' : '') +
      '<div class="cpa-facts">' +
        '<div class="cpa-fact"><small>On Kraken</small><b>' + usdc(bal.usdc) + '</b><span>' + aud(bal.aud) + '</span></div>' +
        '<div class="cpa-fact"><small>Waiting to sell</small><b>' + usdc(st.pendingUsdc) + '</b><span>Sells from 5 USDC</span></div>' +
        '<div class="cpa-fact"><small>Waiting to send</small><b>' + aud(st.pendingAud) + '</b><span>Sends from ' + aud(S.min_withdraw_aud) + '</span></div>' +
        '<div class="cpa-fact"><small>Bank in Kraken</small><b>' + esc(S.withdraw_key || 'Not set') + '</b><span>' +
          (bank ? (bank.ok ? esc((bank.method || 'OK') + ', fee ' + aud(bank.fee)) : 'Check failed: ' + esc(bank.error)) : 'Not checked yet') + '</span></div>' +
      '</div>' +
      '<div class="cpa-facts">' +
        '<div class="cpa-fact"><small>Sold this financial year</small><b>' + aud(made) + '</b><span>from ' + usdc(sold) + '</span></div>' +
        '<div class="cpa-fact"><small>Sent to bank</small><b>' + aud(sent) + '</b><span>this financial year</span></div>' +
        '<div class="cpa-fact"><small>Kraken fees</small><b>' + aud(fees) + '</b><span>trading + withdrawals</span></div>' +
      '</div>' +
      '<h3 class="adm-fin-h3">Settings</h3><div class="adm-fin-form">' +
        '<label class="adm-field"><span>Bank name in Kraken</span><input type="text" class="adm-input" id="cpaKey" maxlength="60" value="' + esc(S.withdraw_key || '') + '" /></label>' +
        '<label class="adm-field"><span>Send to bank from (A$)</span><input type="text" inputmode="decimal" class="adm-input" id="cpaMin" value="' + esc(n(S.min_withdraw_aud)) + '" /></label>' +
        '<label class="adm-field"><span>Most Kraken fee (%)</span><input type="text" inputmode="decimal" class="adm-input" id="cpaFee" value="' + esc(n(S.max_fee_pct)) + '" /><small class="adm-hint">AUD waits and builds up while the fee is higher.</small></label>' +
      '</div><div class="adm-fin-actions"><button class="btn btn-secondary adm-btn-sm" type="button" data-cpa-save>Save</button></div>' +
      (ROWS.length
        ? '<h3 class="adm-fin-h3">History</h3><div class="adm-plat-tablewrap"><table class="adm-plat-table cpa-table"><thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">USDC</th><th scope="col">AUD</th><th scope="col">Kraken fee</th><th scope="col">Status</th></tr></thead><tbody>' +
          ROWS.slice(0, 60).map(row).join('') + '</tbody></table></div>'
        : '<p class="adm-hint">Nothing has arrived on Kraken yet.</p>');
  }

  function row(r) {
    var what, u = '–', a = '–', f = '–', s;
    if (r.kind === 'deposit') { what = 'Received from NOWPayments'; u = '<span class="is-in">+' + usdc(r.usdc) + '</span>'; s = 'Received'; }
    else if (r.kind === 'sell') {
      what = 'Sold for AUD' + (r.rate ? ' <small class="adm-hint">at ' + n(r.rate).toFixed(4) + '</small>' : '');
      u = '-' + usdc(r.usdc); a = r.status === 'closed' ? '<span class="is-in">+' + aud(r.aud) + '</span>' : '–';
      f = r.status === 'closed' ? aud(r.fee_aud) : '–'; s = r.status === 'closed' ? 'Done' : 'Selling';
    } else {
      what = 'Sent to ' + esc((r.detail && r.detail.bank) || 'bank'); a = '-' + aud(r.aud); f = aud(r.fee_aud);
      s = r.status === 'success' ? 'Sent' : r.status === 'failure' ? 'Failed' : 'On its way';
    }
    return '<tr><th scope="row">' + esc(when(r.happened_at)) + '</th><td>' + what + '</td><td>' + u + '</td><td>' + a + '</td><td>' + f + '</td><td>' + esc(s) + '</td></tr>';
  }

  function say(text, bad) { msg = { text: text, bad: !!bad }; render(); }

  function setMode(mode) {
    if (!S || mode === S.mode) return;
    if (mode === 'live' && !S.withdraw_key) { say('Add the bank name first.', true); return; }
    if (mode === 'live' && !window.confirm('Turn on automatic payouts?\n\nEvery 10 minutes Kraken will sell the USDC that arrived from NOWPayments for AUD and send it to "' + S.withdraw_key + '".')) return;
    update({ mode: mode }, mode === 'live' ? 'Automatic payouts are on.' : mode === 'watch' ? 'Watch only: nothing is sold or sent.' : 'Payouts are off.');
  }

  function save() {
    var key = ($('cpaKey').value || '').trim(), min = Number(($('cpaMin').value || '').replace(/[^0-9.]/g, '')), fee = Number(($('cpaFee').value || '').replace(/[^0-9.]/g, ''));
    if (!key && S.mode === 'live') { say('Automatic payouts need the bank name.', true); return; }
    if (!(min >= 1)) { say('Send from must be at least A$1.', true); return; }
    if (!(fee >= 0 && fee <= 20)) { say('Most fee must be between 0 and 20%.', true); return; }
    update({ withdraw_key: key || null, min_withdraw_aud: min, max_fee_pct: fee }, 'Saved.');
  }
  function $(id) { return document.getElementById(id); }

  function update(patch, okText) {
    patch.updated_at = new Date().toISOString();
    sb().from('crypto_payout_settings').update(patch).eq('id', true).select('mode,withdraw_key,min_withdraw_aud,max_fee_pct,last_run_at,last_ok,last_note,last_state').then(function (r) {
      if (r.error || !r.data || !r.data.length) { say('Could not save: ' + (r.error ? r.error.message : 'not allowed'), true); return; }
      S = r.data[0]; say(okText, false);
    });
  }

  function check(btn) {
    btn.disabled = true; btn.textContent = 'Checking…';
    sb().functions.invoke('mailbox-poll', { body: { action: 'kraken_check' } }).then(function (r) {
      var d = r && r.data;
      if (d && d.busy) say('A check is already running. Try again in a minute.', false);
      else if (!d || r.error) say('Check failed. Try again shortly.', true);
      else msg = null;
      load();
    });
  }

  function wire() {
    box = document.getElementById('admFinCrypto');
    if (!box) return;
    css();
    box.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-cpa-mode],[data-cpa-save],[data-cpa-check]');
      if (!b || !S) return;
      if (b.hasAttribute('data-cpa-mode')) setMode(b.getAttribute('data-cpa-mode'));
      else if (b.hasAttribute('data-cpa-save')) save();
      else check(b);
    });
    // Loads when Finances > Settings is open, then every 30 s while it stays open.
    // A refused read (not the owner) waits a minute before trying again.
    setInterval(function () {
      var view = box.closest('.adm-fin-view'), body = $('admFinBody'), panel = $('adm-panel-finances');
      var shown = view && !view.hidden && body && !body.hidden && panel && !panel.hidden;
      if (shown && Date.now() - lastLoad > (S ? 30000 : lastLoad ? 60000 : 0)) load();
    }, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
