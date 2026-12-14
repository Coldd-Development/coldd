/* Finances (owner only). Looks and works like Legacy Finances: cards, the income chart, GST, the
   weekly log, the expense log and Settings. The numbers follow the ATO rules:
   - Merchant of record (Tebex for BuiltByBit, ClearlyDev while fin_settings.clearlydev_mor, Roblox
     DevEx): income is what the platform pays out, at the RBA rate on the day it was sent. Their own
     fees (BuiltByBit ad fees included) never touch the books; conversion to A$ and withdrawal fees
     are expenses. No GST: the sale is to an overseas business.
   - Own sales (Creator Store, Payhip, Parcel, coldd.dev, direct PayPal, PayID, commissions): income
     is the full price on the sale day at that day's RBA rate, less any GST in it; platform fees are
     expenses. GST by buyer country from the GST start date (no known country counts as Australian
     while fin_settings.unknown_country_is_au; Creator Store GST is left to Roblox while
     fin_settings.creatorstore_platform_gst). A payout of own sales against the sales it covers
     gives the conversion.
   Expenses, PAYG instalments, TCG and job pay are the same rows Legacy Finances uses.
   Charts, the donut and dropdowns come from admin.js (window.ADM_UI); admin.js calls
   window.FINANCES.render() when the page opens. */
(function () {
  'use strict';
  var SALES_FROM = '2026-06-01', DAY = 86400000, RCPT = 'finance-receipts';
  // Emailed receipts are shown with no remote images, fonts or scripts.
  var RCPT_CSP = '<meta http-equiv="Content-Security-Policy" content="default-src ' + "'none'" + '; style-src ' + "'unsafe-inline'" + '; img-src data:">';
  var F = { access: null, loading: null, D: null, err: '', built: false, view: 'main', range: 'month', sheet: 'weeks', gstQ: null,
    inc: { kind: 'payout' }, incFilter: { type: '', from: '', to: '', q: '' }, editId: null, form: null, formHome: null, panel: null,
    expPrefill: null, filter: { cats: [], from: '', to: '', q: '' }, bankView: 'unsorted', importMsg: '', busy: false, warm: {}, memo: {} };

  var PLAT = {
    builtbybit: ['BuiltByBit', 'var(--pf-builtbybit)'], clearlydev: ['ClearlyDev', 'var(--pf-clearlydev)'], creatorstore: ['Creator Store', 'var(--pf-creatorstore)'],
    payhip: ['Payhip', 'var(--pf-payhip)'], parcel: ['Parcel', 'var(--pf-parcel)'], coldd: ['coldd.dev', 'var(--pf-site)'], paypal: ['PayPal (direct)', '#c98500'],
    payid: ['PayID', '#199e70'], commission: ['Commissions', '#d55181'], devex: ['Roblox DevEx', '#0ca30c'], other: ['Other', '#7f8c99']
  };
  var ORDER = ['builtbybit', 'clearlydev', 'creatorstore', 'payhip', 'parcel', 'coldd', 'paypal', 'payid', 'commission', 'devex', 'other'];
  var SRC = { tebex: 'Tebex (BuiltByBit)', clearlydev: 'ClearlyDev', devex: 'Roblox DevEx', creatorstore: 'Creator Store', payhip: 'Payhip', paypal: 'PayPal', stripe: 'Stripe (coldd.dev)', nowpayments: 'Kraken (crypto)', payid: 'PayID', other: 'Other' };
  var SRC_PLAT = { tebex: 'builtbybit', clearlydev: 'clearlydev', creatorstore: 'creatorstore', stripe: 'coldd', paypal: 'paypal', payhip: 'payhip', nowpayments: 'coldd', devex: 'devex', payid: 'payid', other: 'other' };
  var MANUAL = { payid: 'PayID', paypal: 'PayPal (direct)', commission: 'Commission', other: 'Other' };
  var KINDS = [['unsorted', 'To sort'], ['payout', 'Payout'], ['expense', 'Expense'], ['income', 'Other income'], ['transfer', 'Own transfer'], ['personal', 'Personal'], ['ignore', 'Ignore']];
  var DEFAULT_RULES = [
    { match: 'TEBEX', kind: 'payout', source: 'tebex', sign: 'in' }, { match: 'STRIPE', kind: 'payout', source: 'stripe', sign: 'in' },
    { match: 'PAYPAL', kind: 'payout', source: 'paypal', sign: 'in' }, { match: 'KRAKEN', kind: 'payout', source: 'nowpayments', sign: 'in' },
    { match: 'PAYHIP', kind: 'payout', source: 'payhip', sign: 'in' }, { match: 'TRANSFER TO XX', kind: 'transfer', sign: 'out' }, { match: 'TRANSFER FROM XX', kind: 'transfer', sign: 'in' }
  ];
  var CATS = ['Developer payment', 'Licence purchase', 'Giveaway payout', 'Refunds', 'AI tools', 'Software subscriptions', 'Utility subscriptions', 'Marketing', 'Robux purchases', 'Fees'];
  var COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767', '#4fb3c8', '#a8a35a', '#b07cc6', '#7f8c99'];
  var AUTO = { 'Platform fees': '#a8a35a', 'Currency conversion': '#4fb3c8', 'Withdrawal fees': '#b07cc6' };
  var PAY = ['Debit Card', 'PayPal', 'Wise', 'Coinbase', 'Kraken', 'Bank Transfer'];
  var WEEK_FIELDS = ['tcg_revenue', 'tcg_expenses', 'other_income', 'other_withheld'];
  var CHEV = '<svg class="adm-dd-chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  var CLIP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';

  /* ---- Helpers ---- */
  function U() { return window.ADM_UI || {}; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function cnt(n) { return (Number(n) || 0).toLocaleString('en-US'); }
  function plural(n, w) { return cnt(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function sb() { return window.coldSupabase; }
  function q(p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function toast(msg, ok) { if (U().toast) U().toast(msg, ok); }
  function confirmBox(msg, o) { return window.coldDialog && window.coldDialog.confirm ? window.coldDialog.confirm(msg, o || {}) : Promise.resolve(window.confirm(msg)); }
  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date()); }
  function dD(s) { return new Date(s + 'T00:00:00Z'); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function add(s, n) { return iso(new Date(dD(s).getTime() + n * DAY)); }
  function sunday(s) { var w = dD(s).getUTCDay(); return w === 0 ? s : add(s, 7 - w); }
  function lastSunday(s) { return add(s, -dD(s).getUTCDay()); }
  function fyOf(s) { var y = +s.slice(0, 4); return +s.slice(5, 7) >= 7 ? y : y - 1; }
  function fyLabel(y) { return y + '-' + String((y + 1) % 100).padStart(2, '0'); }
  function short(s) { return s ? dD(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''; }
  function long(s) { return s ? dD(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''; }
  function monthName(s) { return dD(s).toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function fmt(v, d) { return Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function m(v) { v = num(v); return (v < -0.004 ? '-' : '') + '$' + fmt(v, 2); }
  function m0(v) { v = Math.round(num(v)); return (v < 0 ? '-' : '') + '$' + fmt(v, 0); }
  function k(v) { return Math.abs(num(v)) >= 1000 ? m0(v) : m(v); }
  function usd(v) { v = num(v); return (v < -0.004 ? '-' : '') + 'US$' + fmt(v, 2); }
  function pct(v, d) { return (num(v) * 100).toFixed(d == null ? 1 : d).replace(/\.0+$/, '') + '%'; }
  function share(v) { return U().sharePct ? U().sharePct(v) : Math.round(v) + '%'; }
  function inNum(s) {
    if (s == null) return null;
    s = String(s).replace(/US|AU|[A$,\s]/g, '');
    if (s === '' || s === '-') return null;
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }
  function inVal(v) { return v == null || v === '' ? '' : Number(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function ord(n) { var s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return n + s; }
  function weekLabel(we) { var d = dD(we), n = d.getUTCDate(); return d.toLocaleDateString('en-AU', { month: 'long', timeZone: 'UTC' }) + ' Week ' + Math.ceil(n / 7) + ' (' + ord(n) + ')'; }
  function weekDates(we) { return short(add(we, -6)) + ' to ' + short(we); }
  function line(label, v, cls) { return '<div class="adm-fin-line' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + v + '</b></div>'; }
  function badge(txt, cls) { return '<span class="dt-badge' + (cls ? ' ' + cls : '') + '">' + esc(txt) + '</span>'; }
  function ddHtml(id, label) {
    return '<div class="adm-dd adm-dd-inline adm-fin-pick" id="' + id + '"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + CHEV + '</button>' +
      '<div class="adm-dd-menu" role="listbox" aria-label="' + esc(label) + '" hidden></div></div>';
  }
  function dd(id, opts, value, onChange) {
    var d = U().makeDropdown($(id), { placeholder: 'Choose', onChange: onChange });
    d.setOptions(opts.map(function (o) { return { value: o[0], label: o[1] }; }), value);
    return d;
  }
  function fieldHtml(label, inner, cls, attrs) { return '<label class="adm-field' + (cls ? ' ' + cls : '') + '"' + (attrs || '') + '><span>' + label + '</span>' + inner + '</label>'; }
  function inputHtml(id, value, extra) { return '<input class="adm-input" id="' + id + '" value="' + esc(value == null ? '' : value) + '"' + (extra || '') + ' />'; }
  function val(id) { var el = $(id); return el ? String(el.value).trim() : ''; }
  function sha1(s) {
    return crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
  }

  /* ---- Exchange rates (A$ per US$1, RBA; the latest earlier day for weekends) ---- */
  function rate(D, day) {
    var a = D.fxDays, lo = 0, hi = a.length - 1, at = -1;
    if (!a.length) return 1.5;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (a[mid] <= day) { at = mid; lo = mid + 1; } else hi = mid - 1; }
    return D.fxVal[at < 0 ? 0 : at];
  }
  function toAud(D, amount, cur, day) {
    cur = String(cur || 'AUD').toUpperCase();
    if (cur === 'AUD') return amount;
    if (cur === 'USD') return amount * rate(D, day);
    return null;
  }
  function isMorPlat(p) { return p === 'builtbybit' || p === 'devex' || (p === 'clearlydev' && !!F.D.fs.clearlydev_mor); }
  function isMorSrc(s) { return s === 'tebex' || s === 'devex' || (s === 'clearlydev' && !!F.D.fs.clearlydev_mor); }
  function gstFrom() { return F.D.gst && F.D.gst.gst_start_date || null; }
  function coversRow(src, r) {
    if (src === 'creatorstore' || src === 'payhip' || src === 'clearlydev') return r.platform === src;
    if (src === 'stripe') return r.platform === 'coldd' && r.via === 'stripe';
    if (src === 'paypal') return (r.platform === 'coldd' && r.via === 'paypal') || r.platform === 'paypal';
    if (src === 'nowpayments') return r.platform === 'coldd' && r.via === 'crypto';
    return false;
  }

  /* ---- Loading ---- */
  // Everything in one request (fin_page_data): the admin page sends about 70 requests when it
  // opens, and 20 separate Finances requests queued behind them for a database connection.
  // Resolves with the data, or null when this account may not see Finances.
  function load(force) {
    if (F.loading && !force) return F.loading;
    F.loading = q(sb().rpc('fin_page_data', { p_from: SALES_FROM })).then(function (r) {
      F.access = !!(r && r.allowed);
      if (!F.access) { F.loading = null; return null; }
      if (!r.ts) throw new Error('No tax settings row');
      var D = { raw: r.sales || [], fxRows: r.fx || [], payouts: r.payouts || [], bank: r.bank || [], manual: r.manual || [], exp: r.exp || [], cats: r.cats || [],
        fs: r.fs || { clearlydev_mor: true, creatorstore_platform_gst: true, unknown_country_is_au: true, bank_rules: [] },
        ts: r.ts, gst: r.gst, inst: r.inst || [], weeks: r.weeks || [], sync: r.sync || [], inbox: r.inbox || [], mail: r.mail || [] };
      F.D = D; prep(D); F.err = '';
      return D;
    }, function (e) { F.loading = null; F.err = (e && e.message) || 'Could not load'; throw e; });
    return F.loading;
  }

  // One row per sale day, platform and payment route, in A$ at that day's RBA rate.
  function prep(D) {
    D.fxDays = D.fxRows.map(function (r) { return r.day; });
    D.fxVal = D.fxRows.map(function (r) { return num(r.usd_aud); });
    D.rows = [];
    D.raw.forEach(function (s) {
      var g = num(s.gross), rt = rate(D, s.day);
      D.rows.push({ day: s.day, platform: s.platform, via: s.via, n: num(s.sales), gAud: s.gross_aud != null ? num(s.gross_aud) : g * rt,
        feeAud: num(s.fees) * rt + num(s.fees_aud), au: g > 0 ? num(s.au_gross) / g : 0, unk: g > 0 ? num(s.unknown_gross) / g : 1,
        gst: s.platform === 'coldd' ? num(s.gst_aud) : null });
    });
    D.manual.forEach(function (x) {
      var cur = String(x.currency || 'AUD').toUpperCase(), c = String(x.buyer_country || '').toUpperCase();
      D.rows.push({ day: x.sold_on, platform: x.platform, via: x.platform, n: 1, gAud: toAud(D, num(x.amount), cur, x.sold_on) || 0,
        feeAud: toAud(D, num(x.fee), cur, x.sold_on) || 0, au: c === 'AU' ? 1 : 0, unk: c ? 0 : 1, gst: null, manual: x });
    });
    D.byRef = {}; D.bank.forEach(function (b) { D.byRef[b.bank_ref] = b; });
    D.expById = {}; D.exp.forEach(function (e) { D.expById[e.id] = e; });
    D.poById = {}; D.payouts.forEach(function (p) { D.poById[p.id] = p; });
    D.saleById = {}; D.manual.forEach(function (s) { D.saleById[s.id] = s; });
    prepPayouts(D);
    buildDays(D);
    F.memo = {};
  }
  function prepPayouts(D) {
    var bySrc = {};
    D.payouts.slice().sort(function (a, b) { return a.paid_on < b.paid_on ? -1 : a.paid_on > b.paid_on ? 1 : a.created_at < b.created_at ? -1 : 1; })
      .forEach(function (p) { (bySrc[p.source] = bySrc[p.source] || []).push(p); });
    D.po = {};
    Object.keys(bySrc).forEach(function (src) {
      var prevTo = null;
      bySrc[src].forEach(function (p) { D.po[p.id] = calcPayout(D, p, src, prevTo); if (p.covers_to) prevTo = p.covers_to; });
    });
  }
  function calcPayout(D, p, src, prevTo) {
    var day = p.sent_on || p.paid_on, cur = String(p.sent_currency || 'AUD').toUpperCase();
    var landed = p.landed_aud == null ? null : num(p.landed_aud), sent = p.sent_amount == null ? null : num(p.sent_amount);
    var sentAud = sent == null ? landed : toAud(D, sent, cur, day);
    var feeAud = num(p.extra_fee) ? toAud(D, num(p.extra_fee), p.extra_fee_currency || cur, day) || 0 : 0;
    var c = { mor: isMorSrc(src), day: day, sentAud: sentAud, feeAud: feeAud, landed: landed, income: 0, conv: null, booked: false, coverFrom: null, coverTo: p.covers_to || null,
      cur: cur, rba: cur === 'USD' ? rate(D, day) : null, note: '' };
    if (c.mor) {
      c.income = (sentAud || 0) + feeAud;
      if (landed == null) c.note = 'Add what landed';
      else if (sent == null) c.note = 'Add the US$ sent';
      else { c.conv = sentAud - landed; c.booked = true; }
      return c;
    }
    c.coverFrom = p.covers_from || (prevTo ? add(prevTo, 1) : null);
    if (src === 'payid' || src === 'other') return c;
    if (landed == null) { c.note = 'Add what landed'; return c; }
    if (!c.coverTo || !c.coverFrom) { c.note = 'Set the sale days it covers'; return c; }
    if (c.coverFrom < SALES_FROM) { c.note = 'Covers sales before ' + long(SALES_FROM); return c; }
    var net = 0;
    D.rows.forEach(function (r) { if (r.day >= c.coverFrom && r.day <= c.coverTo && coversRow(src, r)) net += r.gAud - r.feeAud; });
    c.conv = net - landed - feeAud;
    // Conversion is a few percent at most; a bigger gap means the payout and its sales do not line up.
    if (net > 0 && Math.abs(c.conv) <= Math.max(5, landed * 0.1)) c.booked = true;
    else c.note = net > 0 ? 'Does not match its sales' : 'No sales in those days';
    return c;
  }
  function saleGst(D, r) {
    var gs = gstFrom();
    if (!gs || r.day < gs) return 0;
    if (r.platform === 'creatorstore' && D.fs.creatorstore_platform_gst) return 0;
    if (r.gst != null) return r.gst;
    return r.gAud * (r.au + (D.fs.unknown_country_is_au ? r.unk : 0)) / 11;
  }
  // Every figure by day, so any period, week or month is a sum of days.
  function buildDays(D) {
    var gs = gstFrom(), days = {};
    function d(day) { return days[day] || (days[day] = { inc: 0, gst: 0, cred: 0, fees: 0, conv: 0, wfee: 0, logged: 0, gross: 0, g1: 0, taxable: 0, gstFree: 0, platGst: 0, cats: {}, nExp: {}, plat: {}, n: {} }); }
    function cat(x, c, v) { x.cats[c] = (x.cats[c] || 0) + v; }
    D.rows.forEach(function (r) {
      var x = d(r.day);
      x.gross += r.gAud; x.n[r.platform] = (x.n[r.platform] || 0) + r.n;
      if (isMorPlat(r.platform)) return;
      var gst = saleGst(D, r);
      x.inc += r.gAud - gst; x.gst += gst; x.plat[r.platform] = (x.plat[r.platform] || 0) + r.gAud - gst;
      if (r.feeAud) { x.fees += r.feeAud; cat(x, 'Platform fees', r.feeAud); }
      if (gs && r.day >= gs) {
        x.g1 += r.gAud;
        if (r.platform === 'creatorstore' && D.fs.creatorstore_platform_gst) x.platGst += r.gAud;
        else { x.taxable += gst * 11; x.gstFree += r.gAud - gst * 11; }
      }
    });
    D.payouts.forEach(function (p) {
      var c = D.po[p.id], plat = SRC_PLAT[p.source] || 'other';
      if (c.mor) {
        var x = d(c.day);
        x.inc += c.income; x.plat[plat] = (x.plat[plat] || 0) + c.income;
        if (gs && c.day >= gs) { x.g1 += c.income; x.gstFree += c.income; }
        if (c.feeAud) { x.wfee += c.feeAud; cat(x, 'Withdrawal fees', c.feeAud); }
        if (c.booked && c.conv) { var y = d(p.paid_on); y.conv += c.conv; cat(y, 'Currency conversion', c.conv); }
        return;
      }
      var z = d(p.paid_on);
      if (c.feeAud) { z.wfee += c.feeAud; cat(z, 'Withdrawal fees', c.feeAud); }
      if (c.booked && c.conv) { z.conv += c.conv; cat(z, 'Currency conversion', c.conv); }
    });
    D.exp.forEach(function (e) {
      var x = d(e.spent_on), a = num(e.amount), cr = gs && e.spent_on >= gs && e.gst_aud != null ? num(e.gst_aud) : 0;
      x.logged += a - cr; x.cred += cr; cat(x, e.category, a - cr); x.nExp[e.category] = (x.nExp[e.category] || 0) + 1;
    });
    D.days = days;
    D.dayKeys = Object.keys(days).sort();
  }

  /* ---- The figures for any run of days ---- */
  function sum(from, to) {
    var key = from + '|' + to;
    if (F.memo[key]) return F.memo[key];
    var D = F.D, R = { inc: 0, gst: 0, cred: 0, fees: 0, conv: 0, wfee: 0, logged: 0, gross: 0, g1: 0, taxable: 0, gstFree: 0, platGst: 0, cats: {}, nExp: {}, plat: {}, n: {} };
    var ks = D.dayKeys, lo = 0, hi = ks.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (ks[mid] < from) lo = mid + 1; else hi = mid; }
    for (var i = lo; i < ks.length && ks[i] <= to; i++) {
      var x = D.days[ks[i]], c;
      R.inc += x.inc; R.gst += x.gst; R.cred += x.cred; R.fees += x.fees; R.conv += x.conv; R.wfee += x.wfee; R.logged += x.logged;
      R.gross += x.gross; R.g1 += x.g1; R.taxable += x.taxable; R.gstFree += x.gstFree; R.platGst += x.platGst;
      for (c in x.cats) R.cats[c] = (R.cats[c] || 0) + x.cats[c];
      for (c in x.nExp) R.nExp[c] = (R.nExp[c] || 0) + x.nExp[c];
      for (c in x.plat) R.plat[c] = (R.plat[c] || 0) + x.plat[c];
      for (c in x.n) R.n[c] = (R.n[c] || 0) + x.n[c];
    }
    R.exp = R.fees + R.conv + R.wfee + R.logged; R.profit = R.inc - R.exp; R.net = R.gst - R.cred;
    F.memo[key] = R;
    return R;
  }

  /* ---- Tax maths (Legacy Finances' rules: brackets, low income offset, Medicare phase-in) ---- */
  function taxOn(p) {
    var s = F.D.ts, out = { income: 0, lito: 0, medicare: 0, total: 0 };
    if (!s || !(p > 0)) return out;
    var br = (s.tax_brackets || []).map(function (b) { return [Number(b[0]), Number(b[1])]; }).sort(function (a, b) { return a[0] - b[0]; });
    var cum = 0;
    for (var i = 0; i < br.length; i++) {
      var next = br[i + 1];
      if (next && p > next[0]) { cum += (next[0] - br[i][0]) * br[i][1]; continue; }
      out.income = cum + (p - br[i][0]) * br[i][1];
      break;
    }
    var full = +s.lito_full_to, mid = +s.lito_mid_to, mx = +s.lito_max;
    var lito = p <= full ? mx : p <= mid ? mx - (p - full) * s.lito_rate1 : mx - (mid - full) * s.lito_rate1 - (p - mid) * s.lito_rate2;
    out.lito = Math.min(Math.max(0, lito), out.income);
    out.medicare = p <= +s.medicare_threshold ? 0 : Math.min(p * s.medicare_rate, (p - s.medicare_threshold) * s.medicare_phase_in);
    out.total = out.income - out.lito + out.medicare;
    return out;
  }
  function brackets() {
    var br = (F.D.ts.tax_brackets || []).map(function (b) { return [Number(b[0]), Number(b[1])]; }).sort(function (a, b) { return a[0] - b[0]; });
    var cum = 0;
    return br.map(function (b, i) { var row = { start: b[0], rate: b[1], cum: cum }; if (br[i + 1]) cum += (br[i + 1][0] - b[0]) * b[1]; return row; });
  }
  function quarters(fy) {
    var y2 = fy + 1;
    return [{ q: 1, from: fy + '-07-01', to: fy + '-09-30', due: fy + '-10-28', label: 'Jul to Sep' }, { q: 2, from: fy + '-10-01', to: fy + '-12-31', due: y2 + '-02-28', label: 'Oct to Dec' },
      { q: 3, from: y2 + '-01-01', to: y2 + '-03-31', due: y2 + '-04-28', label: 'Jan to Mar' }, { q: 4, from: y2 + '-04-01', to: y2 + '-06-30', due: y2 + '-07-28', label: 'Apr to Jun' }];
  }
  // Every week of a financial year up to this week, each with its tax transfer: the rise in
  // max(tax on the year's total income (coldd, TCG, job pay) less tax withheld, instalment rate x
  // the year's revenue), split between coldd and TCG by the week's revenue, plus the week's GST.
  function fyRows(fy) {
    var key = 'rows' + fy;
    if (F.memo[key]) return F.memo[key];
    var D = F.D, start = fy + '-07-01', end = (fy + 1) + '-06-30', t = today(), stop = sunday(t < end ? t : end);
    var rateI = num(D.ts.instalment_rate), wk = {}, out = [], P = 0, Rv = 0, W = 0, Lprev = 0;
    D.weeks.forEach(function (w) { wk[w.week_ending] = w; });
    for (var we = sunday(start); we <= stop && start <= t; we = add(we, 7)) {
      var a = add(we, -6) < start ? start : add(we, -6), z = we > end ? end : we, S = sum(a, z);
      var w = we <= end ? wk[we] || null : null;
      var tr = w ? num(w.tcg_revenue) : 0, te = w ? num(w.tcg_expenses) : 0, oi = w ? num(w.other_income) : 0, wh = w ? num(w.other_withheld) : 0;
      P += S.profit + tr - te + oi; Rv += S.inc + tr; W += wh;
      var tax = taxOn(P), L = Math.max(tax.total - W, Rv * rateI, 0), comb = L - Lprev;
      Lprev = L;
      var itax = comb * (S.inc + tr > 0 ? S.inc / (S.inc + tr) : 1);
      out.push({ we: we, w: w, S: S, inc: S.inc, exp: S.exp, profit: S.profit, gst: S.net, tr: tr, te: te, oi: oi, wh: wh, P: P, R: Rv, W: W, L: L, tax: tax,
        itax: itax, colddT: itax + S.net, tcgT: comb - itax });
    }
    F.memo[key] = out;
    return out;
  }
  function instPaid(fl) { return F.D.inst.filter(function (x) { return x.fy === fl; }).reduce(function (s, x) { return s + num(x.amount_paid); }, 0); }
  // What the tax account should hold now: income tax owed this year so far less the instalments
  // paid, plus the GST of every quarter not due yet.
  function reserve() {
    var t = today(), fy = fyOf(t), rows = fyRows(fy), last = rows[rows.length - 1], owed = last ? last.L : 0, paid = instPaid(fyLabel(fy));
    var gs = gstFrom(), hold = 0;
    if (gs) quarters(fy - 1).concat(quarters(fy)).forEach(function (qq) {
      if (qq.to < gs || qq.from > t || qq.due < t) return;
      hold += sum(qq.from < gs ? gs : qq.from, qq.to < t ? qq.to : t).net;
    });
    return { owed: owed, paid: paid, need: owed - paid, gst: hold, total: owed - paid + Math.max(0, hold) };
  }
  function eofy() {
    var fy = fyOf(today()), rows = fyRows(fy);
    if (!rows.length) return null;
    var last = rows[rows.length - 1], tax = taxOn(last.P), paid = instPaid(fyLabel(fy));
    return { profit: last.P, tax: tax, paid: paid, wh: last.W, weeks: rows.length, refund: paid + last.W - tax.total };
  }
  function eofyLine(e) { return e.refund >= 0 ? m0(e.refund) + ' estimated refund' : m0(-e.refund) + ' owing, already in your transfers'; }
  function eofyTitle(e) {
    var free = (brackets().filter(function (b) { return b.rate > 0; })[0] || { start: 0 }).start;
    var taxTxt = e.tax.total > 0.005
      ? m(e.tax.total) + ' tax (' + m(e.tax.income) + ' income tax, less ' + m(e.tax.lito) + ' low income offset, plus ' + m(e.tax.medicare) + ' Medicare levy)'
      : '$0 tax' + (e.profit < free ? ' (under the ' + m0(free) + ' tax-free threshold)' : '');
    return 'End of financial year if it ended today (' + plural(e.weeks, 'week') + ' so far, no forecast): ' + m(e.profit) + ' taxable profit, ' + taxTxt +
      ', against ' + m(e.paid) + ' of PAYG instalments paid' + (e.wh > 0.005 ? ' and ' + m(e.wh) + ' withheld' : '') + '. ' +
      (e.refund >= 0 ? 'The ATO would refund ' + m(e.refund) + '.' : 'You would owe ' + m(-e.refund) + ', which your weekly tax transfers have already set aside.');
  }

  /* ---- Page skeleton (Legacy Finances' layout) ---- */
  function build() {
    var panel = $('adm-panel-finances'), head = panel.querySelector('.dash-head'), tools = $('fin2Tools'), body = $('fin2Body'), host = $('fin2SettingsHost');
    if (head) head.classList.add('adm-fin-head');
    if ($('fin2Tabs')) $('fin2Tabs').hidden = true;
    tools.innerHTML = '<div class="adm-seg" id="f2Range" role="group" aria-label="Period"><button type="button" data-f2-range="week">Last week</button><button type="button" data-f2-range="month" class="active">This month</button><button type="button" data-f2-range="year">Financial Year</button></div>' +
      '<div class="adm-dd adm-dd-inline adm-fin-monthdd" id="f2MonthDD"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + CHEV + '</button><div class="adm-dd-menu" role="listbox" aria-label="Month" hidden></div></div>' +
      '<button class="btn btn-ghost adm-btn-sm" type="button" id="f2SettingsBtn">Settings</button>';
    body.className = 'adm-fin-body';
    body.innerHTML =
      '<div class="adm-fin-view" id="f2Main">' +
        '<div class="adm-hp adm-kpi"><div class="adm-kpi-grid" id="f2Kpis"></div></div>' +
        '<div class="adm-hp"><div class="adm-hp-head"><div class="adm-hp-title"><h2>Income</h2></div>' +
          '<div class="adm-fin-legend"><span style="--pf:var(--accent)"><i></i>Income</span><span style="--pf:var(--price)"><i></i>Profit</span></div></div>' +
          '<div class="adm-plat-chart" id="f2Chart"></div><div id="f2IncMix"></div></div>' +
        '<div class="adm-hp adm-fin-gst" id="f2Gst"></div>' +
        '<div class="adm-hp"><div class="adm-hp-head"><div class="adm-hp-title"><h2>Weekly log</h2></div>' +
          '<div class="adm-fin-tools"><div class="adm-seg" id="f2SheetSeg" role="group" aria-label="Show"><button type="button" data-f2-sheet="weeks" class="active">Weeks</button><button type="button" data-f2-sheet="months">Months</button></div></div></div>' +
          '<div class="adm-fin-scroll"><table class="adm-plat-table adm-fin-sheet" id="f2WeekTable"></table></div></div>' +
        '<div class="adm-hp" id="f2IncCard"><div class="adm-hp-head"><div class="adm-hp-title"><h2>Income log</h2><span>payouts and direct sales</span></div>' +
          '<div class="adm-fin-tools"><div class="adm-seg" id="f2IncSeg" role="group" aria-label="Add"><button type="button" data-f2-inckind="payout" class="active">Payout</button><button type="button" data-f2-inckind="sale">Direct sale</button></div></div></div>' +
          '<div id="f2IncForm"></div><div id="f2IncList"></div></div>' +
        '<div class="adm-hp"><div class="adm-hp-head"><div class="adm-hp-title"><h2>Expenses</h2></div></div><div class="adm-plat-chart" id="f2ExpChart"></div><div id="f2Mix"></div></div>' +
        '<div class="adm-hp" id="f2ExpCard"><div class="adm-hp-head"><div class="adm-hp-title"><h2>Expense log</h2></div></div><div id="f2ExpForm"></div><div id="f2ExpList"></div></div>' +
      '</div>' +
      '<div class="adm-fin-view" id="f2SettingsView" hidden>' +
        '<div class="adm-hp" id="f2Inst"></div><div class="adm-hp" id="f2IncomeTax"></div><div class="adm-hp" id="f2Rules"></div><div class="adm-hp" id="f2Bank"></div>' +
        '<div class="adm-hp" id="f2TaxSet"></div><div class="adm-hp" id="f2Inbox"></div><div class="adm-hp" id="f2Sync"></div>' +
        '<p class="adm-hint" id="f2SetHint">Estimates from your own numbers using the ATO rates above. Not tax advice: check anything important with your accountant.</p>' +
      '</div>';
    if (host) { host.hidden = false; $('f2SettingsView').insertBefore(host, $('f2SetHint')); }
    F.monthDD = U().makeDropdown($('f2MonthDD'), { placeholder: 'Pick a month', onChange: function (v) { if (!v) return; F.range = 'm:' + v; F.gstQ = null; syncRange(); renderOverview(); renderGst(); } });
    U().wirePlatChart($('f2Chart'));
    U().wirePlatChart($('f2ExpChart'));
    wire(panel);
    F.built = true;
  }

  /* ---- Entry ---- */
  function render() {
    var lock = $('fin2Locked'), body = $('fin2Body'), tools = $('fin2Tools');
    if (!body || !sb() || !window.ADM_UI) return;
    if (!F.built) build();
    function show(ok) {
      var navLock = $('admNavFinLock'); if (navLock) navLock.hidden = ok;
      lock.hidden = ok; body.hidden = !ok; tools.hidden = !ok;
    }
    if (F.D) { show(true); renderView(); return; }
    lock.hidden = true; body.hidden = false; tools.hidden = true;
    $('f2Main').hidden = false; $('f2SettingsView').hidden = true;
    $('f2Kpis').innerHTML = '<p class="adm-empty">Loading…</p>';
    load().then(function (D) {
      if (!D) { show(false); return; }
      show(true); renderView();
    }, function () { $('f2Kpis').innerHTML = '<p class="adm-empty">Could not load finances: ' + esc(F.err) + '</p>'; });
  }
  function renderView() {
    if (!F.D) return;
    var main = F.view === 'main';
    $('f2Main').hidden = !main; $('f2SettingsView').hidden = main; $('f2Range').hidden = !main;
    renderMonthDD();
    $('f2SettingsBtn').textContent = main ? 'Settings' : 'Back to finances';
    if (main) { renderOverview(); renderGst(); renderSheet(); renderIncForm(); renderIncList(); renderExpForm(); renderExpList(); }
    else { renderInst(); renderIncomeTax(); renderRules(); renderBank(); renderTaxSet(); renderInbox(); renderSync(); }
  }
  // After a save: work the numbers out again and redraw what shows them (forms keep what is typed).
  function afterChange() {
    prep(F.D);
    if (F.view === 'main') { renderOverview(); renderGst(); renderSheet(); renderIncList(); renderExpList(); }
    else { renderInst(); renderIncomeTax(); renderRules(); renderBank(); renderTaxSet(); renderInbox(); renderSync(); }
  }

  /* ---- Periods: last week, this month, this financial year, a picked month ---- */
  function period() {
    var t = today();
    if (F.range === 'week') { var we = lastSunday(t); return { from: add(we, -6), to: we }; }
    if (F.range === 'year') return { from: fyOf(t) + '-07-01', to: t };
    if (/^m:\d{4}-\d{2}$/.test(F.range)) {
      var mm = F.range.slice(2), end = mm + '-' + String(new Date(+mm.slice(0, 4), +mm.slice(5, 7), 0).getDate()).padStart(2, '0');
      return { from: mm + '-01', to: end < t ? end : t };
    }
    var mo = t.slice(0, 7);
    return { from: mo + '-01', to: t };
  }
  function monthOptions() {
    var now = today().slice(0, 7), first = SALES_FROM.slice(0, 7), out = [], y = +now.slice(0, 4), mo = +now.slice(5, 7);
    F.D.exp.forEach(function (e) { var x = String(e.spent_on).slice(0, 7); if (x < first) first = x; });
    for (var i = 0; i < 120; i++) {
      var key = y + '-' + String(mo).padStart(2, '0');
      out.push({ value: key, label: new Date(y, mo - 1, 1).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) });
      if (key <= first) break;
      if (--mo < 1) { mo = 12; y--; }
    }
    return out;
  }
  function renderMonthDD() {
    var root = $('f2MonthDD'); if (!root || !F.monthDD) return;
    root.hidden = $('f2Range').hidden;
    F.monthDD.setOptions(monthOptions(), /^m:/.test(F.range) ? F.range.slice(2) : '');
    syncRange();
  }
  function syncRange() {
    document.querySelectorAll('#f2Range [data-f2-range]').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-f2-range') === F.range); });
    var mo = /^m:/.test(F.range) ? F.range.slice(2) : '', root = $('f2MonthDD');
    if (F.monthDD) F.monthDD.setValue(mo, true);
    if (root) root.classList.toggle('is-active', !!mo);
  }

  /* ---- Cards, income chart, expense chart ---- */
  function kpi(o) {
    return '<div class="adm-kpi-cell adm-fin-kpi"' + (o.title ? ' title="' + esc(o.title) + '"' : '') + '><span class="adm-kpi-label">' + esc(o.label) + '</span>' +
      '<span class="adm-kpi-value"><b>' + o.value + '</b></span>' + (o.sub ? '<span class="adm-fin-kpi-sub">' + o.sub + '</span>' : '') + '</div>';
  }
  function renderOverview() {
    var per = period(), R = sum(per.from, per.to), res = reserve(), e = eofy();
    $('f2Kpis').innerHTML = [
      kpi({ label: 'Income', value: k(R.inc), sub: k(R.gross) + ' gross sales',
        title: 'Income: your own sales at full price on the sale day (less any GST in them), plus what Tebex and ClearlyDev paid out, on the day it was sent. A$ at the RBA rate.\nGross sales: every sale on every platform at full price, before any fees.' }),
      kpi({ label: 'Expenses', value: k(R.exp), sub: R.inc > 0 ? pct(R.exp / R.inc) + ' of income' : '', title: 'Logged expenses, platform fees on your own sales, conversion to A$ and withdrawal fees, less GST credits.' }),
      kpi({ label: 'Profit margin', value: R.inc > 0 ? pct(R.profit / R.inc) : '–', sub: m(R.profit) + ' profit' }),
      kpi({ label: 'Tax reserve', value: m(res.total), sub: e ? eofyLine(e) : 'Should be in the tax account now',
        title: 'Tax reserve: ' + m(res.owed) + ' income tax owed this year so far, less ' + m(res.paid) + ' paid to the ATO' + (gstFrom() ? ', plus ' + m(Math.max(0, res.gst)) + ' GST for quarters not due yet' : '') + '.' + (e ? '\n' + eofyTitle(e) : '') })
    ].join('');
    renderIncChart(per);
    renderIncMix(R);
    renderExpChart(per);
    renderMix(R);
  }
  function axis(t) { return '$' + (U().axisNum ? U().axisNum(t) : t); }
  function dayBuckets(days) {
    return days.map(function (d) { return { start: new Date(d + 'T00:00:00+10:00'), end: new Date(add(d, 1) + 'T00:00:00+10:00'), short: short(d), long: dD(d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) }; });
  }
  function chartDays(per) {
    var out = [];
    for (var d = per.from; d <= per.to; d = add(d, 1)) out.push(d);
    return out;
  }
  function fyMonths() {
    var fy = fyOf(today()), out = [];
    for (var i = 0; i < 12; i++) { var d = new Date(fy, 6 + i, 1); out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); }
    return out;
  }
  function monthEnd(key) { return key + '-' + String(new Date(+key.slice(0, 4), +key.slice(5, 7), 0).getDate()).padStart(2, '0'); }
  function monthBuckets(ms) {
    return ms.map(function (x) {
      var d = new Date(+x.slice(0, 4), +x.slice(5, 7) - 1, 1);
      return { start: d, end: new Date(d.getFullYear(), d.getMonth() + 1, 1), short: d.toLocaleDateString('en-AU', { month: 'short' }), long: d.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) };
    });
  }
  // Tax transfers per week ending, across this financial year and the last.
  function transfers() {
    var fy = fyOf(today()), out = {};
    [fy - 1, fy].forEach(function (y) { fyRows(y).forEach(function (r) { out[r.we] = (out[r.we] || 0) + r.colddT; }); });
    return out;
  }
  function incTip(o) {
    return '<div style="--pf:var(--accent)"><i></i>Income<b>' + m(o.inc) + '</b></div>' +
      '<div style="--pf:var(--fg-3)"><i></i>Expenses<b>' + m(o.exp) + '</b></div>' +
      '<div style="--pf:var(--price)"><i></i>Profit<b>' + m(o.profit) + '</b></div>' +
      (gstFrom() ? '<div style="--pf:var(--fg-3)"><i></i>GST<b>' + m(o.gst) + '</b></div>' : '') +
      (o.tax == null ? '' : '<div class="adm-pc-tip-total">' + (o.many ? 'Tax transfers' : 'Tax transfer') + '<b>' + m(o.tax) + '</b></div>');
  }
  function renderIncChart(per) {
    var box = $('f2Chart'); if (!box) return;
    var tr = transfers(), add2 = function (a, b) { return a + b; }, rows, buckets, step, complete, upto, aria;
    if (F.range === 'year') {
      var ms = fyMonths(), now = ms.indexOf(today().slice(0, 7));
      rows = ms.map(function (x) {
        var S = sum(x + '-01', monthEnd(x)), t = 0;
        Object.keys(tr).forEach(function (we) { if (add(we, -3).slice(0, 7) === x) t += tr[we]; });
        return { inc: S.inc, exp: S.exp, profit: S.profit, gst: S.net, tax: t, many: true };
      });
      buckets = monthBuckets(ms); step = 1; complete = false; upto = now >= 0 ? now : ms.length - 1; aria = 'Income and profit by month, this financial year';
    } else {
      var days = chartDays(per);
      rows = days.map(function (d) { var S = sum(d, d); return { inc: S.inc, exp: S.exp, profit: S.profit, gst: S.net, tax: dD(d).getUTCDay() === 0 ? tr[d] || 0 : null }; });
      buckets = dayBuckets(days); step = Math.max(1, Math.ceil(days.length / 8)); complete = days.length && days[days.length - 1] < today(); upto = null; aria = 'Income and profit by day';
    }
    if (!rows.length || !rows.some(function (r) { return r.inc || r.exp; })) { box.__chart = null; box.innerHTML = '<p class="adm-empty">No income in this period yet.</p>'; return; }
    var inc = rows.map(function (r) { return r.inc; }), prof = rows.map(function (r) { return Math.max(0, r.profit); });
    box.__chart = {
      buckets: buckets, step: step, complete: complete, upto: upto, single: true, axis: axis, aria: aria,
      series: [{ key: 'inc', label: 'Income', color: 'var(--accent)', data: inc, total: inc.reduce(add2, 0) }, { key: 'profit', label: 'Profit', color: 'var(--price)', data: prof, total: prof.reduce(add2, 0) }],
      tip: function (i) { return incTip(rows[i]); }
    };
    U().drawPlatChart(box);
  }
  function renderIncMix(R) {
    var box = $('f2IncMix'); if (!box) return;
    var keys = ORDER.filter(function (p) { return Math.abs(R.plat[p] || 0) > 0.004 || R.n[p]; });
    if (!keys.length) { box.innerHTML = ''; return; }
    var tot = R.inc;
    var slices = keys.filter(function (p) { return (R.plat[p] || 0) > 0.004; }).map(function (p) {
      return { v: R.plat[p], color: PLAT[p][1], label: PLAT[p][0], tip: (tot > 0 ? share(R.plat[p] / tot * 100) + ', ' : '') + m(R.plat[p]) };
    });
    box.innerHTML = '<div class="adm-fin-mix">' +
      '<figure class="adm-pie">' + U().donutSvg(slices, { aria: 'Income by platform', center: k(tot), sub: 'income' }) + '</figure>' +
      '<div class="adm-mix-table" role="table" aria-label="Income by platform">' +
        '<div class="adm-mix-row is-head adm-fin-catrow" role="row"><span role="columnheader">Platform</span><span role="columnheader">Income</span><span role="columnheader">Share</span><span role="columnheader">Sales</span></div>' +
        keys.map(function (p) {
          var v = R.plat[p] || 0, mor = isMorPlat(p);
          return '<div class="adm-mix-row adm-fin-catrow" role="row" style="--pf:' + PLAT[p][1] + '"><span role="cell" class="adm-pf"><b class="adm-dot"></b>' + esc(PLAT[p][0]) +
              (mor ? '<small class="f2-mixnote">' + (v ? 'paid out' : 'no payout yet') + '</small>' : '') + '</span>' +
            '<span role="cell">' + m(v) + '</span><span role="cell">' + (tot > 0 && v > 0 ? share(v / tot * 100) : '–') + '</span><span role="cell">' + (R.n[p] ? cnt(R.n[p]) : '–') + '</span></div>';
        }).join('') + '</div></div>';
  }
  function allCats() {
    var out = CATS.slice();
    F.D.cats.forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); });
    F.D.exp.forEach(function (e) { if (out.indexOf(e.category) < 0) out.push(e.category); });
    return out;
  }
  function catColor(name) { if (AUTO[name]) return AUTO[name]; var all = allCats(), i = all.indexOf(name); return COLORS[(i < 0 ? all.length : i) % COLORS.length]; }
  function expTip(cats, total, i) {
    var lines = Object.keys(cats).filter(function (c) { return Math.abs(cats[c][i]) > 0.004; }).sort(function (a, b) { return cats[b][i] - cats[a][i]; }).map(function (c) {
      return '<div style="--pf:' + catColor(c) + '"><i></i>' + esc(c) + '<b>' + m(cats[c][i]) + '</b></div>';
    }).join('');
    return (lines || '<div>No expenses</div>') + '<div class="adm-pc-tip-total">Total<b>' + m(total[i]) + '</b></div>';
  }
  function renderExpChart(per) {
    var box = $('f2ExpChart'); if (!box) return;
    var ranges, buckets, step, complete, upto, aria;
    if (F.range === 'year') {
      var ms = fyMonths(), now = ms.indexOf(today().slice(0, 7));
      ranges = ms.map(function (x) { return [x + '-01', monthEnd(x)]; });
      buckets = monthBuckets(ms); step = 1; complete = false; upto = now >= 0 ? now : ms.length - 1; aria = 'Expenses by month, this financial year';
    } else {
      var days = chartDays(per);
      ranges = days.map(function (d) { return [d, d]; });
      buckets = dayBuckets(days); step = Math.max(1, Math.ceil(days.length / 8)); complete = days.length && days[days.length - 1] < today(); upto = null; aria = 'Expenses by day';
    }
    var total = [], cats = {};
    ranges.forEach(function (r, i) {
      var S = sum(r[0], r[1]);
      total.push(S.exp);
      Object.keys(S.cats).forEach(function (c) { (cats[c] = cats[c] || ranges.map(function () { return 0; }))[i] = S.cats[c]; });
    });
    if (!total.some(function (v) { return Math.abs(v) > 0.004; })) { box.__chart = null; box.innerHTML = '<p class="adm-empty">No expenses in this period.</p>'; return; }
    box.__chart = {
      buckets: buckets, step: step, complete: complete, upto: upto, single: true, axis: axis, aria: aria,
      series: [{ key: 'exp', label: 'Expenses', color: '#d95926', data: total, total: total.reduce(function (a, b) { return a + b; }, 0) }],
      tip: function (i) { return expTip(cats, total, i); }
    };
    U().drawPlatChart(box);
  }
  function renderMix(R) {
    var box = $('f2Mix'); if (!box) return;
    var cats = Object.keys(R.cats).filter(function (c) { return Math.abs(R.cats[c]) > 0.004; }).sort(function (a, b) { return R.cats[b] - R.cats[a]; });
    if (!cats.length) { box.innerHTML = '<p class="adm-empty">No expenses in this period.</p>'; return; }
    var spent = R.exp;
    var slices = cats.filter(function (c) { return R.cats[c] > 0; }).map(function (c) { return { v: R.cats[c], color: catColor(c), label: c, tip: (spent > 0 ? share(R.cats[c] / spent * 100) + ', ' : '') + m(R.cats[c]) }; });
    box.innerHTML = '<div class="adm-fin-mix">' +
      '<figure class="adm-pie">' + U().donutSvg(slices, { aria: 'Expenses by category', center: k(spent), sub: 'spent' }) + '</figure>' +
      '<div class="adm-mix-table" role="table" aria-label="Expenses by category">' +
        '<div class="adm-mix-row is-head adm-fin-catrow" role="row"><span role="columnheader">Category</span><span role="columnheader">Spent</span><span role="columnheader">Share</span><span role="columnheader">Entries</span></div>' +
        cats.map(function (c) {
          return '<div class="adm-mix-row adm-fin-catrow" role="row" style="--pf:' + catColor(c) + '"><span role="cell" class="adm-pf"><b class="adm-dot"></b>' + esc(c) + (AUTO[c] ? '<small class="f2-mixnote">worked out</small>' : '') + '</span>' +
            '<span role="cell">' + m(R.cats[c]) + '</span><span role="cell">' + (spent > 0 && R.cats[c] > 0 ? share(R.cats[c] / spent * 100) : '–') + '</span><span role="cell">' + (R.nExp[c] ? cnt(R.nExp[c]) : '–') + '</span></div>';
        }).join('') + '</div></div>' +
      (gstFrom() && R.cred > 0.004 ? '<p class="adm-hint f2-note">Amounts are after ' + m(R.cred) + ' of GST credits.</p>' : '');
  }

  /* ---- GST: the BAS for a quarter ---- */
  function renderGst() {
    var box = $('f2Gst'); if (!box) return;
    var gs = gstFrom(), t = today(), per = period(), fs = F.D.fs;
    var fy = F.gstQ ? F.gstQ.fy : fyOf(per.to), qs = quarters(fy);
    var qn = F.gstQ ? F.gstQ.q : Math.max(1, qs.filter(function (x) { return x.from <= per.to; }).length), qq = qs[qn - 1];
    var seg = '<div class="adm-seg" role="group" aria-label="Quarter">' + qs.map(function (x) {
      return '<button type="button" data-f2-q="' + fy + ':' + x.q + '"' + (x.q === qn ? ' class="active"' : '') + (x.from > t ? ' disabled' : '') + '>Q' + x.q + '</button>';
    }).join('') + '</div>';
    var b = !gs ? badge('Not registered yet', 'warn') : qq.to < gs ? badge('Before GST') : qq.to >= t ? badge('So far') : t <= qq.due ? badge('Lodge by ' + long(qq.due), 'warn') : badge('Was due ' + long(qq.due));
    var head = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>GST</h2><span>BAS Q' + qn + ' ' + esc(fyLabel(fy)) + ', ' + esc(qq.label) + '</span></div><div class="adm-fin-tools">' + seg + b + '</div></div>';
    var fig = U().anFig;
    if (!gs || qq.to < gs) {
      box.innerHTML = head + '<div class="adm-an-facts is-4">' + fig('G1 Total sales', '–', '', '', '') + fig('1A GST on sales', '–', '', '', '') + fig('1B GST on purchases', '–', '', '', '') + fig('GST to pay', '–', '', '', '') + '</div>' +
        '<p class="adm-hint f2-note">' + (gs ? 'This quarter ends before your GST start date (' + esc(long(gs)) + '): nothing to report.' : 'GST is off: set the start date and ABN in Site Management > GST. Until then no GST is worked out and checkout adds none.') + '</p>';
      return;
    }
    var from = qq.from < gs ? gs : qq.from, to = qq.to < t ? qq.to : t, G = sum(from, to), net = G.gst - G.cred;
    box.innerHTML = head +
      '<div class="adm-an-facts is-4">' +
        fig('G1 Total sales', m(G.g1), '', '', 'GST included') +
        fig('1A GST on sales', m(G.gst), '', '', '1/11 of Australian sales') +
        fig('1B GST on purchases', m(G.cred), '', '', 'from tax invoices') +
        fig(net >= 0 ? 'GST to pay' : 'GST refund', m(Math.abs(net)), '', '', qq.to >= t ? 'so far this quarter' : 'by ' + long(qq.due)) +
      '</div>' +
      '<div class="f2-gstlines">' + line('Australian sales, GST included', m(G.taxable)) + line('GST-free: overseas buyers and merchant-of-record payouts', m(G.gstFree)) +
        (G.platGst ? line('Creator Store, GST left to Roblox', m(G.platGst)) : '') + line('G1 Total sales', m(G.g1), 'is-total') + '</div>' +
      '<p class="adm-hint f2-note">Simpler BAS, cash basis' + (from > qq.from ? ', from your GST start date ' + esc(long(gs)) : '') + '. The BAS takes whole dollars: leave off the cents.' +
        (fs.unknown_country_is_au ? ' Sales with no known buyer country count as Australian.' : '') + ' TCG sales are not in here: add them if they are under this ABN.</p>';
  }

  /* ---- Weekly log (one scrolling panel: weeks or months) ---- */
  function renderSheet() {
    var table = $('f2WeekTable'); if (!table) return;
    document.querySelectorAll('#f2SheetSeg [data-f2-sheet]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-f2-sheet') === F.sheet); });
    if (F.sheet === 'months') { renderMonths(table); return; }
    var rows = fyRows(fyOf(today())), gs = gstFrom();
    if (!rows.length) { table.innerHTML = '<tbody><tr><td class="adm-empty">No weeks in this financial year yet.</td></tr></tbody>'; return; }
    function inp(r, f, label) {
      var v = r.w ? r.w[f] : null;
      return '<td><input class="adm-fin-in" type="text" inputmode="decimal" autocomplete="off" data-f2-week="' + r.we + '" data-f2-field="' + f + '" value="' + esc(v == null || num(v) === 0 ? '' : inVal(v)) + '" placeholder="–" aria-label="' + esc(label + ', ' + weekLabel(r.we)) + '" /></td>';
    }
    var tot = rows.reduce(function (s, r) { s.inc += r.inc; s.exp += r.exp; s.profit += r.profit; s.gst += r.gst; s.t += r.colddT; s.tt += r.tcgT; s.tr += r.tr; s.te += r.te; s.oi += r.oi; s.wh += r.wh; return s; },
      { inc: 0, exp: 0, profit: 0, gst: 0, t: 0, tt: 0, tr: 0, te: 0, oi: 0, wh: 0 });
    var latest = rows[rows.length - 1].we;
    table.innerHTML = '<thead><tr><th scope="col">Week</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Profit</th>' +
      (gs ? '<th scope="col" title="GST on the week\'s sales less GST credits on its expenses.">GST</th>' : '') +
      '<th scope="col" title="Move this from the coldd account to the tax account: income tax' + (gs ? ' plus GST' : '') + '.">coldd tax transfer</th>' +
      '<th scope="col" class="adm-fin-oth">TCG revenue</th><th scope="col">TCG expenses</th><th scope="col" title="Move this from the TCG account to the tax account.">TCG tax transfer</th>' +
      '<th scope="col" class="adm-fin-oth" title="Your job\'s gross pay (before tax) from the payslip, in the week you were paid. Any other taxable income goes here too.">Job pay</th>' +
      '<th scope="col" title="The tax your employer took out of that pay (PAYG withholding), from the payslip.">Tax withheld</th></tr></thead><tbody>' +
      rows.slice().reverse().map(function (r) {
        return '<tr' + (r.we === latest ? ' class="is-latest"' : '') + '><th scope="row" title="' + esc(weekDates(r.we)) + '">' + esc(weekLabel(r.we)) + '</th>' +
          '<td>' + m(r.inc) + '</td>' +
          '<td><button type="button" class="adm-fin-exp" data-f2-week-exp="' + r.we + '" title="See or log this week\'s expenses">' + m(r.exp) + '</button></td>' +
          '<td class="' + (r.profit < 0 ? 'is-neg' : '') + '">' + m(r.profit) + '</td>' +
          (gs ? '<td>' + m(r.gst) + '</td>' : '') +
          '<td class="adm-fin-transfer" title="' + esc('Income tax ' + m(r.itax) + (gs ? ' + GST ' + m(r.gst) : '')) + '">' + m(r.colddT) + '</td>' +
          '<td class="adm-fin-oth">' + inp(r, 'tcg_revenue', 'TCG revenue').slice(4) + inp(r, 'tcg_expenses', 'TCG expenses') +
          '<td class="adm-fin-transfer">' + m(r.tcgT) + '</td>' +
          '<td class="adm-fin-oth">' + inp(r, 'other_income', 'Job pay').slice(4) + inp(r, 'other_withheld', 'Tax withheld') + '</tr>';
      }).join('') + '</tbody>' +
      '<tfoot><tr><th scope="row">Financial year</th><td>' + m(tot.inc) + '</td><td>' + m(tot.exp) + '</td><td>' + m(tot.profit) + '</td>' + (gs ? '<td>' + m(tot.gst) + '</td>' : '') + '<td>' + m(tot.t) + '</td>' +
      '<td class="adm-fin-oth">' + m(tot.tr) + '</td><td>' + m(tot.te) + '</td><td>' + m(tot.tt) + '</td><td class="adm-fin-oth">' + m(tot.oi) + '</td><td>' + m(tot.wh) + '</td></tr></tfoot>';
  }
  function renderMonths(table) {
    var fy = fyOf(today()), rows = fyRows(fy), gs = gstFrom(), months = [];
    for (var i = 0; i < 12; i++) {
      var y = fy + (i >= 6 ? 1 : 0), mo = ((6 + i) % 12) + 1, key = y + '-' + String(mo).padStart(2, '0');
      var S = key + '-01' <= today() ? sum(key + '-01', monthEnd(key)) : null;
      // A week's transfers count in the month most of its days fall in (the sheet's rule).
      var inM = rows.filter(function (r) { return add(r.we, -3).slice(0, 7) === key; });
      months.push({ key: key, S: S, n: inM.length, t: inM.reduce(function (s, r) { return s + r.colddT; }, 0), tt: inM.reduce(function (s, r) { return s + r.tcgT; }, 0) });
    }
    var tot = months.reduce(function (s, o) { if (o.S) { s.inc += o.S.inc; s.exp += o.S.exp; s.profit += o.S.profit; s.gst += o.S.net; } s.t += o.t; s.tt += o.tt; s.n += o.n; return s; }, { inc: 0, exp: 0, profit: 0, gst: 0, t: 0, tt: 0, n: 0 });
    table.innerHTML = '<thead><tr><th scope="col">Month</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Profit</th><th scope="col">Avg weekly profit</th>' + (gs ? '<th scope="col">GST</th>' : '') +
      '<th scope="col">coldd tax transfers</th><th scope="col">TCG tax transfers</th></tr></thead><tbody>' +
      months.slice().reverse().map(function (o) {
        var S = o.S || { inc: 0, exp: 0, profit: 0, net: 0 };
        return '<tr' + (o.S ? '' : ' class="is-empty"') + '><th scope="row">' + esc(monthName(o.key + '-01')) + '</th><td>' + m(S.inc) + '</td><td>' + m(S.exp) + '</td>' +
          '<td class="' + (S.profit < 0 ? 'is-neg' : '') + '">' + m(S.profit) + '</td><td>' + (o.n ? m(S.profit / o.n) : '–') + '</td>' + (gs ? '<td>' + m(S.net) + '</td>' : '') + '<td>' + m(o.t) + '</td><td>' + m(o.tt) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th scope="row">Financial year</th><td>' + m(tot.inc) + '</td><td>' + m(tot.exp) + '</td><td>' + m(tot.profit) + '</td><td>' + (tot.n ? m(tot.profit / tot.n) : '–') + '</td>' +
      (gs ? '<td>' + m(tot.gst) + '</td>' : '') + '<td>' + m(tot.t) + '</td><td>' + m(tot.tt) + '</td></tr></tfoot>';
  }
  function saveWeekField(we, field, value) {
    var D = F.D, row = D.weeks.filter(function (w) { return w.week_ending === we; })[0], created = !row;
    if (WEEK_FIELDS.indexOf(field) < 0) return;
    if (!row) { row = { week_ending: we }; D.weeks.push(row); }
    var before = row[field];
    row[field] = value; afterChange();
    var patch = { week_ending: we, updated_at: new Date().toISOString() }; patch[field] = value == null ? 0 : value;
    sb().from('finance_weeks').upsert(patch, { onConflict: 'week_ending' }).select('*').then(function (r) {
      if (r.error || !r.data || !r.data.length) {
        if (created) D.weeks = D.weeks.filter(function (w) { return w !== row; }); else row[field] = before;
        afterChange();
        toast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false);
        return;
      }
      Object.keys(r.data[0]).forEach(function (x) { row[x] = r.data[0][x]; });
    });
  }

  /* ---- Income log: payouts and direct sales ---- */
  function incomeOfSale(s) {
    var D = F.D, cur = String(s.currency || 'AUD').toUpperCase(), aud = toAud(D, num(s.amount), cur, s.sold_on) || 0, c = String(s.buyer_country || '').toUpperCase();
    var r = { day: s.sold_on, platform: s.platform, gAud: aud, au: c === 'AU' ? 1 : 0, unk: c ? 0 : 1, gst: null };
    return aud - saleGst(D, r);
  }
  function renderIncForm() {
    var box = $('f2IncForm'); if (!box) return;
    var D = F.D, st = F.inc, seg = $('f2IncSeg');
    seg.hidden = !!st.id;
    seg.querySelectorAll('[data-f2-inckind]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-f2-inckind') === st.kind); });
    var html, today0 = today();
    if (st.kind === 'payout') {
      var p = st.id ? D.poById[st.id] || {} : st.prefill || {}, synced = st.id && /^stripe/.test(p.origin || ''), src = p.source || 'tebex', mor = isMorSrc(src);
      html = (st.id ? '<p class="adm-fin-editing">Editing the ' + esc(SRC[p.source] || p.source) + ' payout from ' + esc(long(p.sent_on || p.paid_on)) + (synced ? ' (synced from Stripe: the amounts come from Stripe)' : '') + '</p>' : '') +
        '<div class="adm-fin-form adm-fin-form4">' +
          '<div class="adm-field"><span>Paid by</span>' + ddHtml('f2PoSrc', 'Paid by') + '</div>' +
          fieldHtml('Sent on', inputHtml('f2PoSent', p.sent_on || (st.id ? '' : today0), ' type="date" max="' + add(today0, 1) + '"')) +
          fieldHtml('Amount sent', inputHtml('f2PoAmt', inVal(p.sent_amount), ' type="text" inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
          '<div class="adm-field"><span>Sent in</span>' + ddHtml('f2PoCur', 'Currency') + '</div>' +
          fieldHtml('Landed in the bank on', inputHtml('f2PoPaid', p.paid_on || '', ' type="date" max="' + add(today0, 1) + '"')) +
          fieldHtml('Landed (A$)', inputHtml('f2PoLanded', inVal(p.landed_aud), ' type="text" inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
          fieldHtml('Withdrawal fee', inputHtml('f2PoFee', num(p.extra_fee) ? inVal(p.extra_fee) : '', ' type="text" inputmode="decimal" autocomplete="off" placeholder="e.g. 2.00 for ClearlyDev"')) +
          fieldHtml('Note', inputHtml('f2PoNote', p.note || '', ' type="text" maxlength="500"')) +
          fieldHtml('First sale day it covers', inputHtml('f2PoFrom', p.covers_from || '', ' type="date"'), 'f2-own', mor ? ' hidden' : '') +
          fieldHtml('Last sale day it covers', inputHtml('f2PoTo', p.covers_to || '', ' type="date"'), 'f2-own', mor ? ' hidden' : '') +
        '</div>' +
        '<p class="adm-hint f2-note" id="f2PoHint">' + payoutHint(mor) + '</p>';
    } else {
      var s = st.id ? D.saleById[st.id] || {} : st.prefill || {};
      html = (st.id ? '<p class="adm-fin-editing">Editing the sale from ' + esc(long(s.sold_on)) + '</p>' : '') +
        '<div class="adm-fin-form adm-fin-form4">' +
          fieldHtml('Date', inputHtml('f2SaDate', s.sold_on || today0, ' type="date" max="' + add(today0, 1) + '"')) +
          '<div class="adm-field"><span>Paid by</span>' + ddHtml('f2SaPlat', 'Paid by') + '</div>' +
          fieldHtml('Amount', inputHtml('f2SaAmt', inVal(s.amount), ' type="text" inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
          '<div class="adm-field"><span>Currency</span>' + ddHtml('f2SaCur', 'Currency') + '</div>' +
          fieldHtml('Fee', inputHtml('f2SaFee', num(s.fee) ? inVal(s.fee) : '', ' type="text" inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
          fieldHtml('Buyer country', inputHtml('f2SaCountry', s.buyer_country || '', ' type="text" maxlength="2" autocomplete="off" placeholder="AU, US… blank if unknown"')) +
          fieldHtml('What was sold', inputHtml('f2SaDesc', s.description || '', ' type="text" maxlength="300" placeholder="e.g. Commission: UI for a client"'), 'adm-fin-span2') +
        '</div>' +
        '<p class="adm-hint f2-note">Sales paid to you directly (PayID, PayPal, commissions). Income is the full amount on the day; an Australian buyer (or no known country) means GST in it from your GST start date.</p>';
    }
    var synced2 = st.kind === 'payout' && st.id && /^stripe/.test((D.poById[st.id] || {}).origin || '');
    html += '<div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" id="f2IncSave">' + (st.id ? 'Save changes' : st.kind === 'payout' ? 'Add payout' : 'Add sale') + '</button>' +
      (st.id || st.prefill ? '<button class="btn btn-ghost adm-btn-sm" type="button" id="f2IncCancel">Cancel</button>' : '') +
      (st.id && !synced2 ? '<button class="btn btn-ghost adm-btn-sm adm-fin-ep-del" type="button" id="f2IncDel">Delete</button>' : '') + '</div>';
    box.innerHTML = html;
    if (st.kind === 'payout') {
      var pp = st.id ? D.poById[st.id] || {} : st.prefill || {};
      F.poSrc = dd('f2PoSrc', Object.keys(SRC).map(function (x) { return [x, SRC[x]]; }), pp.source || 'tebex', function (v) {
        var mor2 = isMorSrc(v);
        box.querySelectorAll('.f2-own').forEach(function (el) { el.hidden = mor2; });
        $('f2PoHint').textContent = payoutHint(mor2);
        if (F.poCur && !$('f2PoAmt').value) F.poCur.setValue(v === 'payid' ? 'AUD' : 'USD', true);
      });
      F.poCur = dd('f2PoCur', [['USD', 'US$'], ['AUD', 'A$']], pp.sent_currency || (pp.source === 'payid' ? 'AUD' : 'USD'));
    } else {
      var ss = st.id ? D.saleById[st.id] || {} : st.prefill || {};
      F.saPlat = dd('f2SaPlat', Object.keys(MANUAL).map(function (x) { return [x, MANUAL[x]]; }), ss.platform || 'payid');
      F.saCur = dd('f2SaCur', [['AUD', 'A$'], ['USD', 'US$']], ss.currency || 'AUD');
    }
  }
  function payoutHint(mor) {
    return mor ? 'Merchant of record: enter the US$ amount of the withdrawal and the A$ that landed. Income is the US$ amount at the RBA rate on the day it was sent; the gap to what landed is a conversion expense.'
      : 'Your own sales: they already count as income on the sale days. Add what landed and the sale days it paid out, and the gap is a conversion expense (or gain).';
  }
  function incCancel() { F.inc = { kind: F.inc.kind }; renderIncForm(); renderIncList(); }
  function saveIncome() {
    var st = F.inc, D = F.D, btn = $('f2IncSave'), p;
    if (st.kind === 'payout') {
      var src = F.poSrc.getValue(), sent = val('f2PoSent') || null, paid = val('f2PoPaid') || null, amt = inNum(val('f2PoAmt')), landed = inNum(val('f2PoLanded')), fee = inNum(val('f2PoFee'));
      var from = val('f2PoFrom') || null, to = val('f2PoTo') || null, cur = F.poCur.getValue() || 'USD';
      if (!src) return toast('Choose who paid it.', false);
      if (!sent && !paid) return toast('Enter the day it was sent or the day it landed.', false);
      if (amt == null && landed == null) return toast('Enter the amount sent or the amount that landed.', false);
      if (isNaN(amt) || isNaN(landed) || isNaN(fee)) return toast('That is not a number.', false);
      if ((amt != null && !(amt > 0)) || (landed != null && !(landed > 0)) || (fee != null && fee < 0)) return toast('Amounts must be above zero.', false);
      if (from && to && from > to) return toast('The first sale day is after the last one.', false);
      var row = { source: src, sent_on: sent, sent_amount: amt, sent_currency: amt != null ? cur : null, paid_on: paid || sent, landed_aud: landed,
        extra_fee: fee || 0, extra_fee_currency: fee ? cur : null, covers_from: isMorSrc(src) ? null : from, covers_to: isMorSrc(src) ? null : to, note: val('f2PoNote') || null, updated_at: new Date().toISOString() };
      if (!st.id) row.origin = st.bankId ? 'bank' : 'manual';
      p = st.id ? sb().from('fin_payouts').update(row).eq('id', st.id).select('*') : sb().from('fin_payouts').insert(row).select('*');
    } else {
      var date = val('f2SaDate'), samt = inNum(val('f2SaAmt')), sfee = inNum(val('f2SaFee')), c = val('f2SaCountry').toUpperCase();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast('Pick a date.', false);
      if (!(samt > 0)) return toast('Enter an amount above zero.', false);
      if (isNaN(sfee) || (sfee != null && sfee < 0)) return toast('The fee must be a number.', false);
      if (c && !/^[A-Z]{2}$/.test(c)) return toast('Use a two-letter country code, like AU or US.', false);
      var srow = { sold_on: date, platform: F.saPlat.getValue() || 'other', currency: F.saCur.getValue() || 'AUD', amount: samt, fee: sfee || 0, buyer_country: c || null,
        description: val('f2SaDesc') || null, updated_at: new Date().toISOString() };
      p = st.id ? sb().from('fin_manual_sales').update(srow).eq('id', st.id).select('*') : sb().from('fin_manual_sales').insert(srow).select('*');
    }
    btn.disabled = true;
    var bankId = st.bankId;
    p.then(function (r) {
      if (r.error || !r.data || !r.data.length) return r;
      if (!bankId) return r;
      var link = st.kind === 'payout' ? { kind: 'payout', payout_id: r.data[0].id } : { kind: 'income' };
      return sb().from('fin_bank_txns').update(link).eq('id', bankId).select('*').then(function (r2) {
        if (!r2.error && r2.data && r2.data[0]) D.bank = D.bank.map(function (b) { return b.id === bankId ? r2.data[0] : b; });
        return r;
      });
    }).then(function (r) {
      btn.disabled = false;
      if (r.error || !r.data || !r.data.length) { toast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
      var saved = r.data[0];
      if (st.kind === 'payout') D.payouts = D.payouts.filter(function (x) { return x.id !== saved.id; }).concat([saved]);
      else D.manual = D.manual.filter(function (x) { return x.id !== saved.id; }).concat([saved]);
      toast(st.id ? 'Saved.' : st.kind === 'payout' ? 'Payout added.' : 'Sale added.', true);
      F.inc = { kind: st.kind };
      afterChange(); renderIncForm();
    });
  }
  function deleteIncome() {
    var st = F.inc, D = F.D;
    if (!st.id) return;
    var isPo = st.kind === 'payout', rec = isPo ? D.poById[st.id] : D.saleById[st.id]; if (!rec) return;
    var what = isPo ? 'the ' + (SRC[rec.source] || rec.source) + ' payout from ' + long(rec.sent_on || rec.paid_on) : 'the sale from ' + long(rec.sold_on);
    confirmBox('Delete ' + what + '?' + (isPo ? ' A bank line linked to it goes back to To sort.' : '') + ' This cannot be undone.', { title: isPo ? 'Delete payout' : 'Delete sale', acceptLabel: 'Delete' }).then(function (ok) {
      if (!ok) return;
      var pre = isPo ? sb().from('fin_bank_txns').update({ kind: 'unsorted', payout_id: null }).eq('payout_id', rec.id) : Promise.resolve({});
      pre.then(function () { return sb().from(isPo ? 'fin_payouts' : 'fin_manual_sales').delete().eq('id', rec.id).select('id'); }).then(function (r) {
        if (r.error || !r.data || !r.data.length) { toast('Could not delete: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
        if (isPo) { D.payouts = D.payouts.filter(function (x) { return x.id !== rec.id; }); D.bank.forEach(function (b) { if (b.payout_id === rec.id) { b.kind = 'unsorted'; b.payout_id = null; } }); }
        else D.manual = D.manual.filter(function (x) { return x.id !== rec.id; });
        F.inc = { kind: st.kind };
        afterChange(); renderIncForm();
      });
    });
  }
  function renderIncList() {
    var box = $('f2IncList'); if (!box) return;
    var D = F.D, f = F.incFilter;
    if (!$('f2IncTable')) {
      box.innerHTML = '<div class="adm-fin-filters">' +
          '<div class="adm-dd adm-dd-inline" id="f2IncTypeDD"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + CHEV + '</button><div class="adm-dd-menu" role="listbox" aria-label="Show" hidden></div></div>' +
          '<label class="adm-fin-inline"><span>From</span><input type="date" class="adm-input" id="f2IncFrom" /></label>' +
          '<label class="adm-fin-inline"><span>To</span><input type="date" class="adm-input" id="f2IncTo" /></label>' +
          '<input type="search" class="adm-input adm-fin-search" id="f2IncQ" placeholder="Search platform, note or what was sold" autocomplete="off" />' +
          '<button type="button" class="btn btn-ghost adm-btn-sm" id="f2IncClear">Clear</button><span class="adm-fin-count" id="f2IncTotal"></span>' +
        '</div><div class="adm-fin-scroll adm-fin-scroll-list"><table class="adm-plat-table f2-inclist" id="f2IncTable"></table></div>';
      F.incTypeDD = U().makeDropdown($('f2IncTypeDD'), { placeholder: 'Payouts and sales', onChange: function (v) { F.incFilter.type = v || ''; renderIncList(); } });
      F.incTypeDD.setOptions([{ value: '', label: 'Payouts and sales' }, { value: 'payout', label: 'Payouts' }, { value: 'sale', label: 'Direct sales' }], f.type);
      ['f2IncFrom', 'f2IncTo', 'f2IncQ'].forEach(function (id) {
        $(id).addEventListener('input', function () { F.incFilter.from = $('f2IncFrom').value; F.incFilter.to = $('f2IncTo').value; F.incFilter.q = $('f2IncQ').value; renderIncList(); });
      });
      $('f2IncClear').addEventListener('click', function () { F.incFilter = { type: '', from: '', to: '', q: '' }; F.incTypeDD.setValue('', true); $('f2IncFrom').value = ''; $('f2IncTo').value = ''; $('f2IncQ').value = ''; renderIncList(); });
    }
    var ql = f.q.trim().toLowerCase(), items = [];
    if (f.type !== 'sale') D.payouts.forEach(function (p) {
      var c = D.po[p.id];
      items.push({ t: 'p', id: p.id, day: c.day, text: (SRC[p.source] || p.source) + ' ' + (p.note || ''), p: p, c: c, inc: c.mor ? c.income : 0 });
    });
    if (f.type !== 'payout') D.manual.forEach(function (s) { items.push({ t: 's', id: s.id, day: s.sold_on, text: (MANUAL[s.platform] || s.platform) + ' ' + (s.description || ''), s: s, inc: incomeOfSale(s) }); });
    items = items.filter(function (x) { return (!f.from || x.day >= f.from) && (!f.to || x.day <= f.to) && (!ql || x.text.toLowerCase().indexOf(ql) >= 0); })
      .sort(function (a, b) { return a.day < b.day ? 1 : a.day > b.day ? -1 : 0; });
    var total = items.reduce(function (s, x) { return s + x.inc; }, 0);
    $('f2IncTotal').textContent = items.length ? plural(items.length, 'entry').replace('entrys', 'entries') + ', ' + m(total) + ' income' : '';
    var table = $('f2IncTable');
    if (!items.length) { table.innerHTML = '<tbody><tr><td class="adm-empty">' + (D.payouts.length || D.manual.length ? 'Nothing matches these filters.' : 'No payouts or direct sales yet. Add Tebex and ClearlyDev withdrawals here.') + '</td></tr></tbody>'; return; }
    var editing = F.inc.id ? (F.inc.kind === 'payout' ? 'p:' : 's:') + F.inc.id : '';
    table.innerHTML = '<thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col">Sent</th><th scope="col">Landed</th><th scope="col">Income</th><th scope="col">Status</th></tr></thead><tbody>' +
      items.map(function (x) {
        var key = x.t + ':' + x.id;
        if (x.t === 'p') {
          var p = x.p, c = x.c;
          var sent = p.sent_amount == null ? '<span class="is-muted">–</span>' : (c.cur === 'USD' ? usd(p.sent_amount) : m(p.sent_amount));
          var status = c.note ? badge(c.note, 'warn') : c.booked && Math.abs(c.conv) > 0.004 ? '<span class="adm-fin-count">conversion ' + m(c.conv) + '</span>' : badge('OK', 'ok');
          return '<tr data-f2-inc="' + key + '" tabindex="0"' + (key === editing ? ' class="is-editing"' : '') + '><th scope="row">' + esc(long(x.day)) + '</th>' +
            '<td class="adm-fin-note">' + esc((SRC[p.source] || p.source) + ' payout') + '<small class="adm-fin-charge">' + esc((c.mor ? 'merchant of record' : 'own sales') + (p.paid_on && p.paid_on !== x.day ? ', landed ' + short(p.paid_on) : '') + (p.note ? ', ' + p.note : '')) + '</small></td>' +
            '<td>' + sent + '</td><td>' + (c.landed == null ? '<span class="is-muted">–</span>' : m(c.landed)) + '</td>' +
            '<td class="is-strong">' + (c.mor ? m(c.income) : '<span class="is-muted">at sale</span>') + '</td><td>' + status + '</td></tr>';
        }
        var s = x.s, cur = String(s.currency || 'AUD').toUpperCase();
        return '<tr data-f2-inc="' + key + '" tabindex="0"' + (key === editing ? ' class="is-editing"' : '') + '><th scope="row">' + esc(long(x.day)) + '</th>' +
          '<td class="adm-fin-note">' + esc(MANUAL[s.platform] || s.platform) + (s.description ? '<small class="adm-fin-charge">' + esc(s.description) + '</small>' : '') + '</td>' +
          '<td>' + (cur === 'USD' ? usd(s.amount) : m(s.amount)) + '</td><td><span class="is-muted">–</span></td><td class="is-strong">' + m(x.inc) + '</td>' +
          '<td><span class="adm-fin-count">' + esc(s.buyer_country ? s.buyer_country : 'country unknown') + '</span></td></tr>';
      }).join('') + '</tbody>';
  }
  function openIncome(key) {
    var t = key.slice(0, 1), id = key.slice(2);
    F.inc = { kind: t === 'p' ? 'payout' : 'sale', id: id };
    renderIncForm(); renderIncList();
    $('f2IncCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---- Expense log (Legacy Finances' form, list, expense panel and receipt viewer) ---- */
  function used(field, presets) {
    var count = {};
    F.D.exp.forEach(function (e) { var v = String(e[field] || '').trim(); if (v) count[v] = (count[v] || 0) + 1; });
    var out = Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b); });
    (presets || []).forEach(function (p) { if (!out.some(function (o) { return o.toLowerCase() === p.toLowerCase(); })) out.push(p); });
    return out;
  }
  function comboHtml(id, value, placeholder, max) {
    return '<div class="adm-fin-combo" id="' + id + '"><input type="text" class="adm-input" maxlength="' + (max || 80) + '" autocomplete="off" spellcheck="false" placeholder="' + esc(placeholder) + '" value="' + esc(value || '') + '" />' +
      '<div class="adm-fin-combo-menu" role="listbox" hidden></div></div>';
  }
  // A text box with suggestions: pick someone paid before, or keep typing to add someone new.
  function combo(root, getOptions, emptyText) {
    if (!root) return;
    var input = root.querySelector('input'), menu = root.querySelector('.adm-fin-combo-menu'), hi = -1, items = [];
    function build() {
      var qq = input.value.trim(), ql = qq.toLowerCase();
      var list = getOptions().filter(function (o) { return !ql || o.toLowerCase().indexOf(ql) >= 0; }).slice(0, 40);
      items = list.map(function (o) { return { v: o, label: o }; });
      if (qq && !list.some(function (o) { return o.toLowerCase() === ql; })) items.unshift({ v: qq, label: 'Add "' + qq + '"', add: true });
      if (hi >= items.length) hi = items.length - 1;
      menu.innerHTML = items.length
        ? items.map(function (it, i) { return '<button type="button" role="option" class="adm-fin-combo-opt' + (i === hi ? ' active' : '') + (it.add ? ' is-add' : '') + '" data-i="' + i + '">' + esc(it.label) + '</button>'; }).join('')
        : '<div class="adm-fin-combo-empty">' + esc(emptyText) + '</div>';
    }
    function open() { hi = -1; build(); menu.hidden = false; root.classList.add('open'); }
    function close() { menu.hidden = true; root.classList.remove('open'); }
    function choose(i) { var it = items[i]; if (!it) return; input.value = it.v; close(); }
    input.addEventListener('focus', open);
    input.addEventListener('click', function () { if (menu.hidden) open(); });
    input.addEventListener('input', function () { hi = input.value.trim() ? 0 : -1; build(); menu.hidden = false; root.classList.add('open'); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { if (menu.hidden) open(); else { hi = Math.min(items.length - 1, hi + 1); build(); } e.preventDefault(); }
      else if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); build(); e.preventDefault(); }
      else if (e.key === 'Enter') { if (!menu.hidden && hi >= 0) { choose(hi); e.preventDefault(); } else close(); }
      else if (e.key === 'Escape' || e.key === 'Tab') close();
    });
    menu.addEventListener('mousedown', function (e) { e.preventDefault(); });
    menu.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) choose(+b.getAttribute('data-i')); });
    input.addEventListener('blur', function () { setTimeout(close, 120); });
  }
  // A dropdown whose search box doubles as a text field: pick an option, or type a new one and press Enter.
  function pickHtml(id, label) {
    return '<div class="adm-dd adm-dd-inline adm-fin-pick" id="' + id + '"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + CHEV + '</button>' +
      '<div class="adm-dd-menu" role="listbox" aria-label="' + esc(label) + '" hidden><input type="text" class="adm-dd-search adm-input" maxlength="40" autocomplete="off" spellcheck="false" placeholder="Search or type a new one" aria-label="Search ' + esc(label) + '" /><div class="adm-fin-pick-list"></div></div></div>';
  }
  function pick(root, opts) {
    if (!root) return null;
    var btn = root.querySelector('.adm-dd-btn'), valEl = root.querySelector('.adm-dd-val'), menu = root.querySelector('.adm-dd-menu');
    var search = root.querySelector('.adm-dd-search'), list = root.querySelector('.adm-fin-pick-list'), value = opts.value || '', items = [], hi = -1;
    function label() { valEl.textContent = value || opts.placeholder; valEl.classList.toggle('placeholder', !value); }
    function build() {
      var qq = search.value.trim(), ql = qq.toLowerCase(), all = opts.options();
      items = all.filter(function (o) { return !ql || o.toLowerCase().indexOf(ql) >= 0; }).map(function (o) { return { v: o, label: o }; });
      if (qq && !all.some(function (o) { return o.toLowerCase() === ql; })) items.unshift({ v: qq, label: 'Add "' + qq + '"', add: true });
      if (hi >= items.length) hi = items.length - 1;
      list.innerHTML = items.map(function (it, i) {
        var on = !it.add && it.v === value;
        return '<button type="button" class="adm-dd-opt' + (on ? ' active' : '') + (i === hi ? ' is-hi' : '') + (it.add ? ' is-add' : '') + '" role="option" aria-selected="' + on + '" data-i="' + i + '"><span>' + esc(it.label) + '</span><span class="adm-dd-radio"></span></button>';
      }).join('') || '<div class="adm-fin-combo-empty">Type to add one</div>';
    }
    function open() { root.classList.add('open'); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); search.value = ''; hi = -1; build(); setTimeout(function () { search.focus(); }, 20); }
    function close() { root.classList.remove('open'); menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    function set(v) { value = String(v || '').trim(); label(); }
    function choose(i) { var it = items[i]; if (!it) return; set(it.v); close(); btn.focus(); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); if (menu.hidden) open(); else close(); });
    search.addEventListener('input', function () { hi = search.value.trim() ? 0 : -1; build(); });
    search.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { hi = Math.min(items.length - 1, hi + 1); build(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); build(); e.preventDefault(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (hi >= 0) choose(hi); else if (search.value.trim()) { set(search.value); close(); } }
      else if (e.key === 'Escape') { close(); btn.focus(); }
    });
    list.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) choose(+b.getAttribute('data-i')); });
    root.__finPickClose = close;
    label();
    return { get: function () { return value; }, set: set };
  }

  /* Receipts: photos, PDFs, screen recordings and saved emails. New ones go to the Storage Box like
     every other file (stored as "cdn:finance/receipts/...", sent in 4 MB pieces through upload.php and
     shown through view.php links that admin-get-upload-url mints for the owner only); older ones are
     still in the private finance-receipts bucket on Supabase. Links last an hour and are kept for the
     browser session. Legacy Finances uses the same helpers through window.ADM_RCPT. */
  var RC = (function () {
    var signed = (function () { try { var o = JSON.parse(sessionStorage.getItem('admFinSigned') || '{}'), now = Date.now(), out = {}; for (var x in o) if (o[x] && o[x].exp > now) out[x] = o[x]; return out; } catch (e) { return {}; } })();
    var warmed = {}, queue = null, CHUNK = 4 * 1024 * 1024, MAX = 2 * 1024 * 1024 * 1024;
    var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heic', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
    var BY_NAME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
    function save() { try { sessionStorage.setItem('admFinSigned', JSON.stringify(signed)); } catch (e) {} }
    function isCdn(p) { return /^cdn:/.test(p || ''); }
    function fresh(p) { var c = signed[p]; return c && c.exp > Date.now() ? c.url : null; }
    function keep(p, url) { signed[p] = { url: url, exp: Date.now() + 50 * 60000 }; }
    function call(body) {
      return sb().functions.invoke('admin-get-upload-url', { body: body }).then(function (r) {
        if (r.data && r.data.ok) return r.data;
        var ctx = r.error && r.error.context;
        return (ctx && ctx.json ? ctx.json().catch(function () { return {}; }) : Promise.resolve(r.data || {})).then(function (j) { throw new Error((j && j.error) || 'the file server did not answer'); });
      });
    }
    // Every link not signed yet, in one request per store (each one is a round trip).
    function signAll(paths) {
      var need = (paths || []).filter(function (p, i, a) { return p && a.indexOf(p) === i && !fresh(p); });
      if (!need.length) return Promise.resolve();
      var cdn = need.filter(isCdn), old = need.filter(function (p) { return !isCdn(p); }), jobs = [];
      if (old.length) jobs.push(sb().storage.from(RCPT).createSignedUrls(old, 3600).then(function (r) { (r && r.data || []).forEach(function (x) { if (x && x.path && x.signedUrl) keep(x.path, x.signedUrl); }); }));
      if (cdn.length) jobs.push(call({ kind: 'receiptView', paths: cdn }).then(function (d) { Object.keys(d.urls || {}).forEach(function (p) { keep(p, d.urls[p]); }); }));
      return Promise.all(jobs.map(function (j) { return j.catch(function () {}); })).then(save);
    }
    // One receipt's link; links asked for in the same moment (a list of thumbnails) go in one request.
    function sign(p) {
      var u = fresh(p); if (u) return Promise.resolve(u);
      if (!queue) { var q = queue = { paths: [] }; q.done = Promise.resolve().then(function () { queue = null; return signAll(q.paths); }); }
      queue.paths.push(p);
      return queue.done.then(function () { return fresh(p); });
    }
    function kind(r) { var t = r && r.type || ''; return /^image\//.test(t) ? 'img' : /^video\//.test(t) ? 'video' : t === 'text/html' ? 'email' : 'pdf'; }
    function chip(r) { return { video: 'VIDEO', email: 'EMAIL' }[kind(r)] || 'PDF'; }
    function media(r, url) {
      var k = kind(r), n = esc(r.name || 'Receipt');
      return k === 'img' ? '<img alt="' + n + '" src="' + esc(url) + '" />'
        : k === 'video' ? '<video controls playsinline preload="metadata" aria-label="' + n + '" src="' + esc(url) + '"></video>'
        : '<iframe title="' + n + '" src="' + esc(url) + '"></iframe>';
    }
    // Starts loading an expense's receipts before they are opened (videos only load when played).
    function warm(list) {
      list = (Array.isArray(list) ? list : []).slice(0, 6);
      if (!list.length) return;
      signAll(list.map(function (r) { return r.path; })).then(function () {
        list.forEach(function (r) {
          var u = fresh(r.path); if (!u || warmed[u] || kind(r) === 'video') return;
          warmed[u] = 1;
          if (kind(r) === 'img') { var im = new Image(); im.decoding = 'async'; im.src = u; }
          else fetch(u).catch(function () {});
        });
      });
    }
    function typeOf(f) { return EXT[f.type] ? f.type : BY_NAME[((/\.([a-z0-9]+)$/i.exec(f.name || '') || [])[1] || '').toLowerCase()] || ''; }
    // Big photos are shrunk to 2400 px on the long side (still easy to read); everything else goes as it is.
    function prep(f) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1.5 * 1024 * 1024) return Promise.resolve(f);
      return new Promise(function (resolve) {
        var url = URL.createObjectURL(f), img = new Image();
        img.onload = function () {
          var s = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(function (b) { resolve(b && b.size < f.size ? b : f); }, 'image/jpeg', 0.88);
        };
        img.onerror = function () { URL.revokeObjectURL(url); resolve(f); };
        img.src = url;
      });
    }
    function send(url, blob) {
      function piece(off, tries) {
        var end = Math.min(off + CHUNK, blob.size), last = end >= blob.size ? 1 : 0, fd = new FormData();
        fd.append('file', blob.slice(off, end), 'chunk');
        return fetch(url + '&offset=' + off + '&last=' + last, { method: 'POST', body: fd }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (r.status === 409 && typeof j.have === 'number' && j.have > off && j.have < blob.size) return piece(j.have, 3);
            if (!r.ok || !j.ok) { var e = new Error(j.error || 'upload failed (' + r.status + ')'); e.fatal = r.status >= 400 && r.status < 500; throw e; }
            return last ? null : piece(end, 3);
          });
        }).catch(function (e) {
          if (!e.fatal && tries > 1) return piece(off, tries - 1);
          throw e.fatal ? e : new Error('file storage is not answering, try again in a minute');
        });
      }
      return piece(0, 3);
    }
    // Resolves to the receipt entry to keep on the expense: { path, name, type, size }.
    function upload(f) {
      var type = typeOf(f);
      if (!type) return Promise.reject(new Error('receipts can be images, PDFs or videos (mp4, webm, mov)'));
      if (!f.size) return Promise.reject(new Error('the file is empty'));
      return prep(f).then(function (blob) {
        var t = EXT[blob.type] ? blob.type : type;
        if (blob.size > MAX) throw new Error('it is over 2 GB');
        return call({ kind: 'receipt', filename: 'receipt.' + EXT[t] }).then(function (d) {
          return send(d.uploadUrl, blob).then(function () { return { path: d.path, name: String(f.name || 'receipt').slice(0, 120), type: d.type || t, size: blob.size }; });
        });
      });
    }
    // Deletes files no longer on any expense (the server checks that again before deleting).
    function drop(paths) {
      paths = (paths || []).filter(Boolean); if (!paths.length) return;
      var cdn = paths.filter(isCdn), old = paths.filter(function (p) { return !isCdn(p); });
      if (old.length) sb().storage.from(RCPT).remove(old);
      if (cdn.length) call({ kind: 'receiptDelete', paths: cdn }).catch(function () {});
    }
    return { sign: sign, signAll: signAll, warm: warm, upload: upload, drop: drop, kind: kind, chip: chip, media: media,
      accept: 'image/*,application/pdf,video/mp4,video/webm,video/quicktime,.mov', hint: 'or drop images, PDFs and videos here' };
  })();
  window.ADM_RCPT = RC;
  function formState(e) {
    var key = e ? e.id : 'new';
    if (!F.form || F.form.key !== key) F.form = { key: key, receipts: (e && Array.isArray(e.receipts) ? e.receipts : []).slice(), added: [], removed: [], uploading: 0 };
    return F.form;
  }
  function signedUrl(path) { return RC.sign(path); }
  function signAll(paths) { return RC.signAll(paths); }
  function warmReceipts(list) { RC.warm(list); }
  function renderReceipts() {
    var box = $('f2Rcpts'), st = F.form; if (!box || !st) return;
    box.innerHTML = st.receipts.map(function (r, i) {
      var img = /^image\//.test(r.type || '');
      return '<div class="adm-fin-rcpt"><button type="button" class="adm-fin-rcpt-open" data-f2-rcpt-view="' + i + '" title="' + esc(r.name || 'Receipt') + '">' +
        (img ? '<img alt="' + esc(r.name || 'Receipt') + '" data-f2-rcpt-img="' + esc(r.path) + '" />' : '<span class="adm-fin-pdf">' + RC.chip(r) + '</span>') + '</button>' +
        '<button type="button" class="adm-fin-rcpt-del" data-f2-rcpt-del="' + esc(r.path) + '" aria-label="Remove receipt">×</button></div>';
    }).join('') + (st.uploading ? '<div class="adm-fin-rcpt is-loading" aria-label="Uploading"><span class="adm-fin-spin"></span></div>' : '');
    box.querySelectorAll('[data-f2-rcpt-img]').forEach(function (im) { signedUrl(im.getAttribute('data-f2-rcpt-img')).then(function (url) { if (url) im.src = url; }); });
    var hint = $('f2RcptHint'); if (hint) hint.hidden = st.receipts.length > 0 || st.uploading > 0;
  }
  function uploadFiles(files) {
    var st = F.form, list = Array.prototype.slice.call(files || []).slice(0, 10);
    if (!st || !list.length) return;
    st.uploading += list.length; renderReceipts();
    var chain = Promise.resolve();
    list.forEach(function (f) {
      chain = chain.then(function () { return RC.upload(f); }).then(function (rec) {
        if (F.form === st) { st.receipts.push(rec); st.added.push(rec.path); }
        else RC.drop([rec.path]);
      }).catch(function (e) { toast('Could not add ' + (f.name || 'the receipt') + ': ' + (e && e.message || 'upload failed'), false); })
        .then(function () { st.uploading = Math.max(0, st.uploading - 1); if (F.form === st) renderReceipts(); });
    });
  }
  function removeReceipt(path) {
    var st = F.form; if (!st) return;
    st.receipts = st.receipts.filter(function (r) { return r.path !== path; });
    // A receipt added in this edit is deleted now; one already saved goes when the change is saved.
    if (st.added.indexOf(path) >= 0) { st.added = st.added.filter(function (p) { return p !== path; }); RC.drop([path]); }
    else st.removed.push(path);
    renderReceipts();
  }
  // The receipt viewer: opens on the page, arrows step through an expense's receipts.
  function viewReceipts(list, start) {
    if (!list || !list.length) return;
    var box = $('f2Viewer');
    if (!box) {
      box = document.createElement('div');
      box.id = 'f2Viewer'; box.className = 'adm-fin-viewer'; box.hidden = true;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Receipt');
      box.innerHTML = '<div class="adm-fin-viewer-bar"><span class="adm-fin-viewer-name"></span><span class="adm-fin-viewer-count"></span>' +
        '<a class="btn btn-ghost adm-btn-sm adm-fin-viewer-orig" target="_blank" rel="noopener">Open original</a>' +
        '<button type="button" class="adm-fin-viewer-x" aria-label="Close">×</button></div><div class="adm-fin-viewer-body"></div>' +
        '<button type="button" class="adm-fin-viewer-nav is-prev" aria-label="Previous receipt">‹</button><button type="button" class="adm-fin-viewer-nav is-next" aria-label="Next receipt">›</button>';
      document.body.appendChild(box);
      box.addEventListener('click', function (e) {
        if (e.target === box || e.target.closest('.adm-fin-viewer-x')) { box.hidden = true; document.body.classList.remove('adm-fin-viewing'); return; }
        if (e.target.closest('.is-prev')) box.__show(box.__i - 1);
        if (e.target.closest('.is-next')) box.__show(box.__i + 1);
      });
      document.addEventListener('keydown', function (e) {
        if (box.hidden) return;
        if (e.key === 'Escape') { box.hidden = true; document.body.classList.remove('adm-fin-viewing'); }
        if (e.key === 'ArrowLeft') box.__show(box.__i - 1);
        if (e.key === 'ArrowRight') box.__show(box.__i + 1);
      });
    }
    box.__show = function (i) {
      var L = box.__list; if (!L || !L.length) return;
      i = (i + L.length) % L.length; box.__i = i;
      var r = L[i], body = box.querySelector('.adm-fin-viewer-body');
      box.querySelector('.adm-fin-viewer-name').textContent = r.name || 'Receipt';
      box.querySelector('.adm-fin-viewer-count').textContent = L.length > 1 ? (i + 1) + ' of ' + L.length : '';
      box.querySelectorAll('.adm-fin-viewer-nav').forEach(function (b) { b.hidden = L.length < 2; });
      body.innerHTML = '<span class="adm-fin-spin"></span>';
      signedUrl(r.path).then(function (url) {
        if (box.__i !== i) return;
        if (!url) { body.innerHTML = '<p class="adm-empty">Could not open this receipt.</p>'; return; }
        box.querySelector('.adm-fin-viewer-orig').href = url;
        if (r.type === 'text/html') {
          fetch(url).then(function (x) { return x.text(); }).then(function (html) {
            if (box.__i !== i) return;
            body.innerHTML = '<iframe sandbox="" class="adm-fin-mailframe" title="' + esc(r.name || 'Email') + '"></iframe>';
            body.querySelector('iframe').srcdoc = RCPT_CSP + html;
          }).catch(function () { body.innerHTML = '<p class="adm-empty">Could not open this email.</p>'; });
          return;
        }
        body.innerHTML = RC.media(r, url);
      });
    };
    box.__list = list; box.hidden = false; document.body.classList.add('adm-fin-viewing');
    box.__show(start || 0);
  }
  /* Expense panel: one expense with its receipts large on the left and the details (or the edit form) on the right. */
  function panelExpense() { return F.panel ? F.D.expById[F.panel.id] || null : null; }
  function showReceipt(el, r) {
    var tok = el.__tok = (el.__tok || 0) + 1;
    el.innerHTML = '<span class="adm-fin-spin"></span>';
    signedUrl(r.path).then(function (url) {
      if (el.__tok !== tok) return;
      if (!url) { el.innerHTML = '<p class="adm-empty">Could not open this receipt.</p>'; return; }
      if (r.type === 'text/html') {
        return fetch(url).then(function (x) { return x.text(); }).then(function (html) {
          if (el.__tok !== tok) return;
          el.innerHTML = '<iframe sandbox="" title="' + esc(r.name || 'Email') + '"></iframe>';
          el.querySelector('iframe').srcdoc = RCPT_CSP + html;
        });
      }
      el.innerHTML = RC.media(r, url);
    }).catch(function () { if (el.__tok === tok) el.innerHTML = '<p class="adm-empty">Could not open this receipt.</p>'; });
  }
  function openExpense(id) {
    if (!F.D.expById[id]) return;
    var box = $('f2ExpPanel');
    if (!box) {
      box = document.createElement('div');
      box.id = 'f2ExpPanel'; box.className = 'adm-fin-exppanel'; box.hidden = true;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Expense');
      box.innerHTML = '<div class="adm-fin-ep-card"><div class="adm-fin-ep-media"><div class="adm-fin-ep-view"></div><div class="adm-fin-ep-thumbs"></div></div>' +
        '<div class="adm-fin-ep-side"><button type="button" class="adm-fin-viewer-x adm-fin-ep-x" aria-label="Close">×</button><div class="adm-fin-ep-body"></div></div></div>';
      document.body.appendChild(box);
      box.addEventListener('click', panelClick);
      box.addEventListener('change', function (ev) { if (ev.target.id === 'f2ExpFiles') { uploadFiles(ev.target.files); ev.target.value = ''; } });
      document.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape' || !F.panel || F.panel.mode !== 'view') return;
        var v = $('f2Viewer'); if (v && !v.hidden) return;
        if (document.querySelector('.confirm-overlay:not([hidden])')) return;
        closePanel();
      });
    }
    if (F.panel && F.panel.mode === 'edit') { F.panel.mode = 'view'; cancelExpense(); }
    F.panel = { id: id, mode: 'view', i: 0 };
    box.hidden = false; document.body.classList.add('adm-fin-panel-open');
    renderPanel();
    box.querySelector('.adm-fin-ep-x').focus();
  }
  function renderPanelMedia(e) {
    var box = $('f2ExpPanel'), P = F.panel; if (!box || !P) return;
    var list = Array.isArray(e.receipts) ? e.receipts : [];
    if (P.i >= list.length) P.i = 0;
    var view = box.querySelector('.adm-fin-ep-view'), thumbs = box.querySelector('.adm-fin-ep-thumbs');
    thumbs.hidden = list.length < 2;
    thumbs.innerHTML = list.map(function (r, i) {
      return '<button type="button" class="adm-fin-ep-thumb' + (i === P.i ? ' is-on' : '') + '" data-ep-rcpt="' + i + '" title="' + esc(r.name || 'Receipt') + '" aria-label="' + esc('Show ' + (r.name || 'receipt')) + '">' +
        (/^image\//.test(r.type || '') ? '<img alt="" data-f2-rcpt-img="' + esc(r.path) + '" />' : '<span class="adm-fin-pdf">' + RC.chip(r) + '</span>') + '</button>';
    }).join('');
    warmReceipts(list);
    thumbs.querySelectorAll('[data-f2-rcpt-img]').forEach(function (im) { signedUrl(im.getAttribute('data-f2-rcpt-img')).then(function (u) { if (u) im.src = u; }); });
    if (!list.length) { view.__tok = (view.__tok || 0) + 1; view.innerHTML = '<div class="adm-fin-ep-none">' + CLIP + '<p>No receipt yet</p><small>Edit the expense to add one.</small></div>'; }
    else showReceipt(view, list[P.i]);
  }
  function renderPanel() {
    var box = $('f2ExpPanel'), P = F.panel, e = panelExpense();
    if (!box || !P) return;
    if (!e) { closePanel(); return; }
    renderPanelMedia(e);
    var body = box.querySelector('.adm-fin-ep-body');
    if (P.mode === 'edit') {
      var form = $('f2ExpForm');
      if (form && form.parentNode !== body) {
        if (!F.formHome) F.formHome = { parent: form.parentNode, next: form.nextSibling };
        body.innerHTML = '<h2 class="adm-fin-ep-title">Edit expense</h2>'; body.appendChild(form);
      }
      return;
    }
    panelRestoreForm();
    var list = Array.isArray(e.receipts) ? e.receipts : [], ch = charge(e), gs = gstFrom();
    var prod = e.product_id && U().allProducts ? U().allProducts().filter(function (p) { return p.dbId === e.product_id; })[0] : null;
    function row(label, v) { return v ? '<div class="adm-fin-ep-row"><dt>' + esc(label) + '</dt><dd>' + v + '</dd></div>' : ''; }
    body.innerHTML = '<p class="adm-fin-ep-date">' + esc(long(e.spent_on)) + '</p>' +
      '<h2 class="adm-fin-ep-title">' + esc(e.note || e.vendor || e.category) + '</h2>' +
      '<p class="adm-fin-ep-amt">' + m(e.amount) + '</p>' +
      '<dl class="adm-fin-ep-list">' +
        row('Category', '<span class="adm-pf' + (e.category === 'Uncategorised' ? ' adm-fin-unc' : '') + '" style="--pf:' + catColor(e.category) + '"><b class="adm-dot"></b>' + esc(e.category) + '</span>') +
        row('GST credit', e.gst_aud != null && num(e.gst_aud) > 0 ? m(e.gst_aud) + (gs && e.spent_on < gs ? ' (before your GST start date: not claimed)' : '') : 'None') +
        row('Paid to', esc(e.vendor || '')) +
        row('Payment processor', esc(e.payment_method || '')) +
        row('Associated product', prod ? esc(prod.title) : '') +
        row('Bank charge', ch ? '<span class="adm-fin-ep-mono">' + esc(ch) + '</span>' : '') +
        row('Notes', e.notes ? '<span class="adm-fin-ep-notes">' + esc(e.notes) + '</span>' : '') +
        row('Receipts', list.length ? esc(plural(list.length, 'file')) : 'None yet') +
        row('Added', esc(e.source === 'bank' ? 'From the bank statement' : e.source === 'sheet' ? 'From the Finance Tracker' : 'By hand') + (e.created_at && U().relTime ? ' · ' + esc(U().relTime(e.created_at)) : '')) +
      '</dl>' +
      '<div class="adm-fin-ep-actions"><button type="button" class="btn btn-primary adm-btn-sm" data-ep="edit">Edit</button>' +
        (list.length ? '<button type="button" class="btn btn-ghost adm-btn-sm" data-ep="full">Full screen</button>' : '') +
        '<button type="button" class="btn btn-ghost adm-btn-sm adm-fin-ep-del" data-ep="delete">Delete</button></div>';
  }
  function panelRestoreForm() {
    var form = $('f2ExpForm'), h = F.formHome; if (!form || !h) return;
    h.parent.insertBefore(form, h.next && h.next.parentNode === h.parent ? h.next : null);
    F.formHome = null;
  }
  function closePanel() {
    var box = $('f2ExpPanel'), P = F.panel; if (!P) return;
    if (P.mode === 'edit') { P.mode = 'view'; cancelExpense(); }
    F.panel = null; panelRestoreForm();
    if (box) { box.hidden = true; var v = box.querySelector('.adm-fin-ep-view'); v.__tok = (v.__tok || 0) + 1; v.innerHTML = ''; }
    document.body.classList.remove('adm-fin-panel-open');
    renderExpList();
  }
  function panelClick(ev) {
    var t = ev.target, b, P = F.panel; if (!P) return;
    if ((t === ev.currentTarget && P.mode === 'view') || t.closest('.adm-fin-ep-x')) { closePanel(); return; }
    if ((b = t.closest('[data-ep-rcpt]'))) { P.i = +b.getAttribute('data-ep-rcpt'); var cur = panelExpense(); if (cur) renderPanelMedia(cur); return; }
    if ((b = t.closest('[data-ep]'))) {
      var a = b.getAttribute('data-ep');
      if (a === 'edit') {
        if (F.form && F.form.added.length) RC.drop(F.form.added);
        F.form = null; F.editId = P.id; F.expPrefill = null; P.mode = 'edit';
        renderPanel(); renderExpForm(); renderExpList();
        return;
      }
      if (a === 'delete') { deleteExpense(P.id); return; }
      if (a === 'full') { var ex = panelExpense(); if (ex) viewReceipts(ex.receipts, P.i); return; }
    }
    // The edit form's own controls (the form is moved in here while editing).
    if (t.closest('#f2ExpSave')) { saveExpense(); return; }
    if (t.closest('#f2ExpCancel')) { P.mode = 'view'; cancelExpense(); renderPanel(); return; }
    if ((b = t.closest('[data-f2-rcpt-del]'))) { removeReceipt(b.getAttribute('data-f2-rcpt-del')); return; }
    if ((b = t.closest('[data-f2-rcpt-view]'))) { viewReceipts(F.form ? F.form.receipts : [], +b.getAttribute('data-f2-rcpt-view')); return; }
  }
  function bindDrop() {
    var zone = $('f2RcptZone'); if (!zone) return;
    ['dragenter', 'dragover'].forEach(function (t) { zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.remove('is-over'); }); });
    zone.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) uploadFiles(e.dataTransfer.files); });
  }
  function renderExpForm() {
    var box = $('f2ExpForm'); if (!box) return;
    var D = F.D, e = F.editId ? D.expById[F.editId] : null, pre = !e && F.expPrefill ? F.expPrefill : null;
    if (F.editId && !e) F.editId = null;
    var keep = F.form && F.form.key === (e ? e.id : 'new') && $('f2ExpAmt');
    var prev = keep ? { date: $('f2ExpDate').value, amt: $('f2ExpAmt').value, gst: $('f2ExpGst').checked, cat: F.catPick ? F.catPick.get() : '', vendor: $('f2ExpVendor').querySelector('input').value,
      pay: F.payPick ? F.payPick.get() : '', note: $('f2ExpNote').querySelector('input').value, notes: $('f2ExpNotes').value, prod: F.prodDD ? F.prodDD.getValue() : '' } : null;
    var src = prev ? null : e || pre || null;
    formState(e);
    var gstOn = prev ? prev.gst : !!(src && src.gst_aud != null && num(src.gst_aud) > 0);
    box.innerHTML = (e ? '<p class="adm-fin-editing">Editing the ' + esc(m(e.amount)) + ' expense from ' + esc(long(e.spent_on)) + '</p>' : pre ? '<p class="adm-fin-editing">From the bank statement: check it and add it</p>' : '') +
      '<div class="adm-fin-form adm-fin-form4">' +
        '<label class="adm-field"><span>Date</span><input type="date" class="adm-input" id="f2ExpDate" value="' + esc(prev ? prev.date : src && src.spent_on || today()) + '" max="' + esc(add(today(), 1)) + '" /></label>' +
        '<div class="adm-field"><span>Amount</span><input type="text" inputmode="decimal" class="adm-input" id="f2ExpAmt" placeholder="$0.00" value="' + esc(prev ? prev.amt : src ? inVal(src.amount) : '') + '" autocomplete="off" />' +
          '<label class="f2-gstchk" title="Only with a tax invoice from an Australian GST-registered business. Overseas services (most subscriptions) have no GST to claim."><input type="checkbox" id="f2ExpGst"' + (gstOn ? ' checked' : '') + ' />Includes Australian GST</label></div>' +
        '<div class="adm-field"><span>Category</span>' + pickHtml('f2ExpCat', 'Category') + '</div>' +
        '<div class="adm-field"><span>Paid to</span>' + comboHtml('f2ExpVendor', prev ? prev.vendor : src && src.vendor, 'Search or add') + '</div>' +
        '<div class="adm-field"><span>Payment processor</span>' + pickHtml('f2ExpPay', 'Payment processor') + '</div>' +
        '<div class="adm-field"><span>Associated product</span>' + ddHtml('f2ExpProd', 'Associated product') + '</div>' +
        '<div class="adm-field adm-fin-span2"><span>Reason</span>' + comboHtml('f2ExpNote', prev ? prev.note : src && src.note, 'Search or add', 300) + '</div>' +
        '<label class="adm-field adm-fin-span2"><span>Notes</span><textarea class="adm-input adm-fin-notes" id="f2ExpNotes" maxlength="1000" rows="4" placeholder="Anything else worth keeping">' + esc(prev ? prev.notes : src && src.notes || '') + '</textarea></label>' +
        '<div class="adm-field adm-fin-span2"><span>Receipts</span><div class="adm-fin-rcpt-zone" id="f2RcptZone"><div class="adm-fin-rcpt-list" id="f2Rcpts"></div>' +
          '<label class="adm-fin-rcpt-add">' + CLIP + '<span>Add receipt</span><input type="file" id="f2ExpFiles" accept="' + RC.accept + '" multiple hidden /></label>' +
          '<span class="adm-fin-rcpt-hint" id="f2RcptHint">' + RC.hint + '</span></div></div>' +
      '</div>' +
      '<div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" id="f2ExpSave">' + (e ? 'Save changes' : 'Add expense') + '</button>' +
        (e || pre ? '<button class="btn btn-ghost adm-btn-sm" type="button" id="f2ExpCancel">Cancel</button>' : '') + '</div>';
    F.catPick = pick($('f2ExpCat'), { options: allCats, value: prev ? prev.cat : src && src.category || '', placeholder: 'Choose a category' });
    F.payPick = pick($('f2ExpPay'), { options: function () { return used('payment_method', PAY).filter(function (p) { return PAY.indexOf(p) >= 0; }).concat(used('payment_method').filter(function (p) { return PAY.indexOf(p) < 0; })); },
      value: prev ? prev.pay : src ? src.payment_method || '' : 'Debit Card', placeholder: 'Choose' });
    combo($('f2ExpVendor'), function () { return used('vendor'); }, 'No one paid yet: type a name');
    combo($('f2ExpNote'), function () { return used('note'); }, 'No reasons yet: type one');
    F.prodDD = U().makeDropdown($('f2ExpProd'), { placeholder: 'None', searchable: true });
    var prods = U().allProducts ? U().allProducts() || [] : [];
    F.prodDD.setOptions([{ value: '', label: 'None' }].concat(prods.filter(function (p) { return p.dbId; }).slice().sort(function (a, b) { return String(a.title).localeCompare(String(b.title)); })
      .map(function (p) { return { value: p.dbId, label: p.title }; })), prev ? prev.prod : (src && src.product_id) || '');
    renderReceipts();
    bindDrop();
  }
  function cancelExpense() {
    var st = F.form;
    if (st && st.added.length) RC.drop(st.added);
    F.form = null; F.editId = null; F.expPrefill = null;
    renderExpForm(); renderExpList();
  }
  function saveExpense() {
    var st = F.form, D = F.D;
    var date = $('f2ExpDate').value, amt = inNum($('f2ExpAmt').value), cat = F.catPick ? F.catPick.get() : '';
    var vendor = $('f2ExpVendor').querySelector('input').value.trim() || null, pay = (F.payPick ? F.payPick.get() : '') || null;
    var note = $('f2ExpNote').querySelector('input').value.trim() || null, notes = $('f2ExpNotes').value.trim() || null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Pick a date.', false); return; }
    if (!(amt > 0)) { toast('Enter an amount above zero.', false); return; }
    if (st && st.uploading) { toast('Wait for the receipt to finish uploading.', false); return; }
    if (!cat) { toast('Choose a category.', false); return; }
    if (cat.length > 40) { toast('Keep the category under 40 characters.', false); return; }
    var btn = $('f2ExpSave');
    btn.disabled = true;
    var isNew = allCats().indexOf(cat) < 0;
    var saveCat = isNew ? sb().from('finance_expense_categories').insert({ name: cat }).then(function (r) { if (!r.error) D.cats.push(cat); }) : Promise.resolve();
    var row = { spent_on: date, amount: amt, category: cat, vendor: vendor, payment_method: pay, note: note, notes: notes, product_id: (F.prodDD && F.prodDD.getValue()) || null,
      gst_aud: $('f2ExpGst').checked ? Math.round(amt / 11 * 100) / 100 : null, receipts: st ? st.receipts : [], updated_at: new Date().toISOString() };
    var wasEdit = !!F.editId, pre = !wasEdit && F.expPrefill, editId = F.editId;
    if (pre && pre.bank) { row.source = 'bank'; row.bank_ref = pre.bank.bank_ref; }
    saveCat.then(function () {
      return wasEdit ? sb().from('finance_expenses').update(row).eq('id', editId).select('*') : sb().from('finance_expenses').insert(row).select('*');
    }).then(function (r) {
      if (r.error || !r.data || !r.data.length || !pre || !pre.bank) return r;
      return sb().from('fin_bank_txns').update({ kind: 'expense', expense_id: r.data[0].id }).eq('id', pre.bank.id).then(function () { pre.bank.kind = 'expense'; pre.bank.expense_id = r.data[0].id; return r; });
    }).then(function (r) {
      btn.disabled = false;
      if (r.error || !r.data || !r.data.length) { toast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
      if (st && st.removed.length) RC.drop(st.removed);
      var saved = r.data[0];
      D.exp = D.exp.filter(function (x) { return x.id !== saved.id; }).concat([saved]).sort(function (a, b) { return a.spent_on < b.spent_on ? 1 : a.spent_on > b.spent_on ? -1 : 0; });
      toast(wasEdit ? 'Expense saved.' : 'Expense logged.', true);
      F.form = null; F.editId = null; F.expPrefill = null;
      afterChange(); renderExpForm();
      if (F.panel && F.panel.id === saved.id) { F.panel.mode = 'view'; renderPanel(); }
    });
  }
  function deleteExpense(id) {
    var D = F.D, e = D.expById[id]; if (!e) return;
    var n = Array.isArray(e.receipts) ? e.receipts.length : 0;
    confirmBox('Delete the ' + m(e.amount) + ' ' + e.category + ' expense from ' + long(e.spent_on) + (n ? ' and its ' + (n === 1 ? 'receipt' : n + ' receipts') : '') + '? This cannot be undone.', { title: 'Delete expense', acceptLabel: 'Delete expense' }).then(function (ok) {
      if (!ok) return;
      sb().from('fin_bank_txns').update({ kind: 'unsorted', expense_id: null }).eq('expense_id', id).then(function () {
        return sb().from('finance_expenses').delete().eq('id', id).select('id');
      }).then(function (r) {
        if (r.error || !r.data || !r.data.length) { toast('Could not delete: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
        if (n) RC.drop(e.receipts.map(function (x) { return x.path; }));
        D.exp = D.exp.filter(function (x) { return x.id !== id; });
        D.bank.forEach(function (b) { if (b.expense_id === id) { b.kind = 'unsorted'; b.expense_id = null; } });
        if (F.editId === id) { F.form = null; F.editId = null; renderExpForm(); }
        if (F.panel && F.panel.id === id) closePanel();
        afterChange();
      });
    });
  }
  function renderExpList() {
    var box = $('f2ExpList'); if (!box) return;
    var D = F.D, f = F.filter;
    if (!$('f2FilterDD')) {
      box.innerHTML = '<div class="adm-fin-filters">' +
          '<div class="adm-dd adm-dd-inline" id="f2FilterDD"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + CHEV +
            '</button><div class="adm-dd-menu" role="listbox" aria-label="Categories" hidden></div></div>' +
          '<label class="adm-fin-inline"><span>From</span><input type="date" class="adm-input" id="f2From" /></label>' +
          '<label class="adm-fin-inline"><span>To</span><input type="date" class="adm-input" id="f2To" /></label>' +
          '<input type="search" class="adm-input adm-fin-search" id="f2Q" placeholder="Search reason, notes, who or how" autocomplete="off" />' +
          '<button type="button" class="btn btn-ghost adm-btn-sm" id="f2Clear">Clear</button><span class="adm-fin-count" id="f2ExpTotal"></span>' +
        '</div><div class="adm-fin-scroll adm-fin-scroll-list"><table class="adm-plat-table adm-fin-explist" id="f2ExpTable"></table></div>';
      F.filterDD = U().makeDropdown($('f2FilterDD'), { multi: true, searchable: true, placeholder: 'All categories', onChange: function (v) { F.filter.cats = v; renderExpList(); } });
      ['f2From', 'f2To', 'f2Q'].forEach(function (id) {
        $(id).addEventListener('input', function () { F.filter.from = $('f2From').value; F.filter.to = $('f2To').value; F.filter.q = $('f2Q').value; renderExpList(); });
      });
      $('f2Clear').addEventListener('click', function () { F.filter = { cats: [], from: '', to: '', q: '' }; F.filterDD.setValue([], true); $('f2From').value = ''; $('f2To').value = ''; $('f2Q').value = ''; renderExpList(); });
      var table0 = $('f2ExpTable');
      var warm = function (ev) {
        var tr = ev.target.closest && ev.target.closest('tr[data-f2-edit]'); if (!tr) return;
        var ex = F.D.expById[tr.getAttribute('data-f2-edit')];
        if (ex) warmReceipts(ex.receipts);
      };
      table0.addEventListener('mouseover', warm);
      table0.addEventListener('focusin', warm);
      table0.addEventListener('touchstart', warm, { passive: true });
    }
    F.filterDD.setOptions(allCats().map(function (c) { return { value: c, label: c }; }), f.cats);
    if ($('f2From').value !== f.from) $('f2From').value = f.from;
    if ($('f2To').value !== f.to) $('f2To').value = f.to;
    var ql = f.q.trim().toLowerCase();
    var list = D.exp.filter(function (e) {
      if (f.cats.length && f.cats.indexOf(e.category) < 0) return false;
      if (f.from && e.spent_on < f.from) return false;
      if (f.to && e.spent_on > f.to) return false;
      if (ql && ((e.vendor || '') + ' ' + (e.note || '') + ' ' + (e.notes || '') + ' ' + (e.payment_method || '') + ' ' + e.category).toLowerCase().indexOf(ql) < 0) return false;
      return true;
    });
    var total = list.reduce(function (s, e) { return s + num(e.amount); }, 0);
    $('f2ExpTotal').textContent = list.length ? cnt(list.length) + (list.length === 1 ? ' entry' : ' entries') + ', ' + m(total) : '';
    var table = $('f2ExpTable');
    if (!list.length) { table.innerHTML = '<tbody><tr><td class="adm-empty">' + (D.exp.length ? 'Nothing matches these filters.' : 'No expenses logged yet.') + '</td></tr></tbody>'; return; }
    table.innerHTML = '<thead><tr><th scope="col">Date</th><th scope="col">Reason</th><th scope="col">Paid to</th><th scope="col">Paid with</th><th scope="col">Amount</th><th scope="col"><span class="sr-only">Receipts and delete</span></th></tr></thead><tbody>' +
      list.map(function (e) {
        var n = Array.isArray(e.receipts) ? e.receipts.length : 0, ch = charge(e);
        return '<tr data-f2-edit="' + esc(e.id) + '" tabindex="0" aria-label="Open ' + esc((e.note || e.vendor || 'expense') + ', ' + long(e.spent_on)) + '"' + (F.editId === e.id ? ' class="is-editing"' : '') + '>' +
          '<th scope="row">' + esc(long(e.spent_on)) + '</th>' +
          '<td class="adm-fin-note">' + esc(e.note || '') + (ch ? '<small class="adm-fin-charge">' + esc(ch) + '</small>' : '') + '</td>' +
          '<td>' + esc(e.vendor || '') + '</td><td>' + esc(e.payment_method || '') + '</td>' +
          '<td class="is-strong">' + m(e.amount) + (e.gst_aud != null && num(e.gst_aud) > 0 ? '<small class="adm-fin-charge">GST ' + m(e.gst_aud) + '</small>' : '') + '</td>' +
          '<td class="adm-fin-rowact">' + (n ? '<button type="button" class="adm-fin-clip" data-f2-list-rcpt="' + esc(e.id) + '" title="' + (n === 1 ? 'Open the receipt' : 'Open the ' + n + ' receipts') + '">' + CLIP + (n > 1 ? '<span>' + n + '</span>' : '') + '</button>' : '') +
            '<button type="button" class="adm-fin-del" data-f2-del-exp="' + esc(e.id) + '" aria-label="Delete expense">×</button></td></tr>';
      }).join('') + '</tbody>';
    // Sign the shown receipts' links now, in one request, so opening one only waits for the file.
    var paths = [];
    list.forEach(function (e) { (Array.isArray(e.receipts) ? e.receipts : []).forEach(function (r) { paths.push(r.path); }); });
    if (paths.length) setTimeout(function () { signAll(paths); }, 300);
  }
  // The bank's own name for a charge, from an imported statement line ("CommBank: <name>, USD 9.00, value date ...").
  function charge(e) {
    var x = /^CommBank:\s*(.+)$/m.exec(e.notes || '');
    return x ? x[1].split(/,\s*(?:[A-Z]{3}\s[\d.,]+|posted\b|value date\b|charged\b)/)[0].trim() : '';
  }

  /* ---- Settings: instalments, income tax, how income is counted, bank, tax rates, receipts, sync ---- */
  function renderInst() {
    var D = F.D, t = today(), fy = fyOf(t), fl = fyLabel(fy), rows = fyRows(fy), rateI = num(D.ts.instalment_rate), res = reserve();
    var qs = quarters(fy).map(function (qq) {
      var inc = sum(qq.from, qq.to < t ? qq.to : t).inc + rows.filter(function (r) { return r.we >= qq.from && r.we <= qq.to; }).reduce(function (s, r) { return s + r.tr; }, 0);
      var rec = D.inst.filter(function (x) { return x.fy === fl && x.quarter === qq.q; })[0] || null;
      return { q: qq, income: inc, calc: inc * rateI, rec: rec, paid: rec && rec.amount_paid != null ? num(rec.amount_paid) : null };
    });
    $('f2Inst').innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Quarterly instalments</h2><span>' + esc(fl) + ', rate ' + esc(pct(rateI, 2)) + '</span></div>' +
        '<span class="adm-fin-reserve">Tax reserve <b>' + m(res.total) + '</b></span></div>' +
      '<div class="adm-plat-tablewrap"><table class="adm-plat-table adm-fin-inst"><thead><tr><th scope="col">Quarter</th><th scope="col">Instalment income</th><th scope="col">Calculated</th><th scope="col">Due</th><th scope="col">Paid</th><th scope="col">Paid on</th><th scope="col">Difference</th></tr></thead><tbody>' +
      qs.map(function (x) {
        var diff = x.paid == null ? '' : '<span class="' + (Math.abs(x.paid - x.calc) < 0.005 ? '' : x.paid > x.calc ? 'is-up' : 'is-neg') + '">' + (x.paid - x.calc >= 0 ? '+' : '') + m(x.paid - x.calc) + '</span>';
        return '<tr' + (x.q.from > t ? ' class="is-empty"' : '') + '><th scope="row">Q' + x.q.q + ' <small>' + esc(x.q.label) + '</small></th><td>' + m(x.income) + '</td><td class="is-strong">' + m(x.calc) + '</td>' +
          '<td>' + esc(long(x.q.due)) + '</td>' +
          '<td><input class="adm-fin-in" type="text" inputmode="decimal" autocomplete="off" data-f2-inst="' + x.q.q + '" data-f2-fy="' + esc(fl) + '" value="' + esc(x.paid == null ? '' : inVal(x.paid)) + '" placeholder="–" aria-label="Q' + x.q.q + ' amount paid" /></td>' +
          '<td><input class="adm-input adm-fin-date" type="date" data-f2-instd="' + x.q.q + '" data-f2-fy="' + esc(fl) + '" value="' + esc(x.rec && x.rec.paid_on || '') + '" aria-label="Q' + x.q.q + ' paid on" /></td>' +
          '<td>' + diff + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="adm-hint" style="margin-top:10px;">Instalment income is your coldd income (less GST) for the quarter plus TCG revenue for the weeks ending in it. The tax reserve is the income tax owed this year so far (' + m(res.owed) + ') less what you have paid (' + m(res.paid) + ')' +
        (gstFrom() ? ', plus ' + m(Math.max(0, res.gst)) + ' of GST for quarters not due yet' : '') + ', so a quarter the ATO charges more or less for is evened out.</p>';
  }
  function saveInstalment(fl, qn, field, value) {
    var D = F.D, rec = D.inst.filter(function (x) { return x.fy === fl && x.quarter === qn; })[0];
    var row = { fy: fl, quarter: qn, amount_paid: rec ? rec.amount_paid : null, paid_on: rec ? rec.paid_on : null, updated_at: new Date().toISOString() };
    row[field] = value;
    sb().from('finance_instalments').upsert(row, { onConflict: 'fy,quarter' }).select('*').then(function (r) {
      if (r.error || !r.data || !r.data.length) { toast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); renderInst(); return; }
      D.inst = D.inst.filter(function (x) { return !(x.fy === fl && x.quarter === qn); }).concat([r.data[0]]);
      afterChange();
    });
  }
  function renderIncomeTax() {
    var fy = fyOf(today()), rows = fyRows(fy), last = rows[rows.length - 1] || { P: 0, W: 0, tax: taxOn(0) };
    var br = brackets(), P = last.P, tx = last.tax, owing = Math.max(0, tx.total - last.W);
    var cP = rows.reduce(function (s, r) { return s + r.profit; }, 0), tP = rows.reduce(function (s, r) { return s + r.tr - r.te; }, 0), oI = rows.reduce(function (s, r) { return s + r.oi; }, 0);
    var pace = rows.length ? P / rows.length * 52 : 0, paceTax = taxOn(pace);
    var curB = br.filter(function (b) { return P >= b.start; }).pop() || br[0];
    $('f2IncomeTax').innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Income tax</h2><span>this year so far</span></div></div>' +
      line('coldd profit (less GST)', m(cP)) + line('TCG profit', m(tP)) + line('Job pay and other income', m(oI)) + line('Taxable income', m(P), 'is-total') +
      line('Tax on brackets', m(tx.income)) + line('Low income tax offset', '-' + m(tx.lito)) + line('Medicare levy', m(tx.medicare)) +
      (last.W ? line('Tax withheld from your pay', '-' + m(last.W)) : '') + line('Tax owing so far', m(owing), 'is-total') +
      '<p class="adm-hint" style="margin:10px 0 14px;">At this year\'s pace (' + plural(rows.length, 'week') + ' so far): about ' + m0(pace) + ' taxable income and ' + m0(paceTax.total) + ' tax for the full year.</p>' +
      '<div class="adm-plat-tablewrap"><table class="adm-plat-table"><thead><tr><th scope="col">Bracket from</th><th scope="col">Rate</th><th scope="col">Tax at start</th><th scope="col">Away</th></tr></thead><tbody>' +
      br.map(function (b) {
        var here = b === curB;
        return '<tr' + (here ? ' class="is-latest"' : '') + '><th scope="row">' + m0(b.start) + (here ? ' <small>you are here</small>' : '') + '</th><td>' + pct(b.rate, 0) + '</td><td>' + m0(b.cum) + '</td><td>' + (b.start > P ? m0(b.start - P) : '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function renderRules() {
    var D = F.D, fs = D.fs, gs = D.gst || {};
    function sw(key, title, sub) {
      return '<div class="fin2-switch"><div><b>' + title + '</b><span>' + sub + '</span></div><label class="switch"><input type="checkbox" data-f2-set="' + key + '"' + (fs[key] ? ' checked' : '') + ' /><span class="track"></span></label></div>';
    }
    $('f2Rules').innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>How income is counted</h2><span>working assumptions: change them when the platforms confirm</span></div></div>' +
      sw('clearlydev_mor', 'ClearlyDev is the merchant of record', 'Income is what ClearlyDev pays out. Off: every ClearlyDev sale counts at full price, with GST by buyer country.') +
      sw('creatorstore_platform_gst', 'Roblox handles GST on Creator Store sales', 'Creator Store sales stay out of 1A. Off: GST by buyer country.') +
      sw('unknown_country_is_au', 'Sales with no known buyer country count as Australian', 'The safe default for GST.') +
      '<h3 class="adm-fin-h3">GST registration</h3>' + line('GST start date', gs.gst_start_date ? esc(long(gs.gst_start_date)) : 'Not set') + line('ABN', gs.abn ? esc(gs.abn) : 'Not set') +
      '<p class="adm-hint f2-note">Set both in Site Management > GST. Checkout adds GST to Australian orders from the start date. Tebex (BuiltByBit) is always the merchant of record: its fees and ad fees never count; only what it pays you does.</p>';
  }
  function bankLink(b) {
    var D = F.D;
    if (b.kind === 'payout') {
      var p = b.payout_id && D.poById[b.payout_id];
      return p ? '<button type="button" class="adm-fin-exp" data-f2-open-inc="p:' + esc(p.id) + '">' + esc(SRC[p.source] || p.source) + ' payout</button>' : '<button type="button" class="btn btn-secondary adm-btn-sm" data-f2-mkpayout="' + esc(b.id) + '">Add payout</button>';
    }
    if (b.kind === 'expense') {
      var e = b.expense_id && D.expById[b.expense_id];
      return e ? '<button type="button" class="adm-fin-exp" data-f2-open-exp="' + esc(e.id) + '">' + esc(e.vendor || e.category) + '</button>' : '<button type="button" class="btn btn-secondary adm-btn-sm" data-f2-mkexp="' + esc(b.id) + '">Add expense</button>';
    }
    if (b.kind === 'income') return '<button type="button" class="btn btn-secondary adm-btn-sm" data-f2-mksale="' + esc(b.id) + '">Add sale</button>';
    return '';
  }
  function renderBank() {
    var D = F.D, v = F.bankView, counts = { unsorted: 0, in: 0, all: D.bank.length };
    D.bank.forEach(function (b) { if (b.kind === 'unsorted') counts.unsorted++; if (b.amount > 0) counts.in++; });
    var list = D.bank.filter(function (b) { return v === 'all' || (v === 'unsorted' ? b.kind === 'unsorted' : b.amount > 0); });
    var last = D.bank.length ? D.bank[0].txn_date : null;
    var rules = (D.fs.bank_rules || []).map(function (r, i) {
      return '<tr><th scope="row">' + esc(r.match) + '</th><td>' + esc((KINDS.filter(function (x) { return x[0] === r.kind; })[0] || [0, r.kind])[1]) + '</td><td>' + esc(r.source ? SRC[r.source] || r.source : '') + '</td><td>' + (r.sign === 'in' ? 'Deposits' : r.sign === 'out' ? 'Payments' : 'Both') + '</td>' +
        '<td><button type="button" class="adm-fin-del" data-f2-unrule="' + i + '" aria-label="Remove rule">×</button></td></tr>';
    });
    $('f2Bank').innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Bank statement</h2><span>' + (last ? 'CommBank, imported up to ' + esc(long(last)) : 'CommBank, nothing imported yet') + '</span></div>' +
        '<div class="adm-fin-tools"><div class="adm-seg" role="group" aria-label="Show">' + [['unsorted', 'To sort'], ['in', 'Deposits'], ['all', 'All']].map(function (x) {
          return '<button type="button" data-f2-bank="' + x[0] + '"' + (v === x[0] ? ' class="active"' : '') + '>' + x[1] + ' <em class="f2-count">' + counts[x[0]] + '</em></button>';
        }).join('') + '</div></div></div>' +
      '<div class="fin2-drop" id="f2Drop"><label class="btn btn-primary adm-btn-sm">Import NetBank CSV<input type="file" id="f2Csv" accept=".csv,text/csv" hidden /></label>' +
        '<span>or drop the CSV here. Export it from NetBank: account > Export > CSV. Lines already imported are skipped.</span></div>' +
      (F.importMsg ? '<p class="adm-hint f2-note">' + esc(F.importMsg) + '</p>' : '') +
      (list.length ? '<div class="adm-fin-scroll adm-fin-scroll-list"><table class="adm-plat-table fin2-bank"><thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Amount</th><th scope="col">Kind</th><th scope="col">Linked to</th></tr></thead><tbody>' +
        list.slice(0, 400).map(function (b) {
          return '<tr><th scope="row">' + esc(short(b.txn_date)) + '</th><td class="fin2-desc">' + esc(b.description) + '</td><td class="' + (b.amount > 0 ? 'is-up' : '') + '">' + (b.amount > 0 ? '+' : '') + m(b.amount) + '</td>' +
            '<td><select class="adm-input fin2-kind" data-f2-kind="' + esc(b.id) + '" aria-label="Kind">' + KINDS.map(function (x) { return '<option value="' + x[0] + '"' + (b.kind === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></td>' +
            '<td>' + bankLink(b) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="adm-empty">' + (v === 'unsorted' ? 'Nothing to sort.' : 'No lines here.') + '</p>') +
      '<h3 class="adm-fin-h3">Rules</h3>' +
      (rules.length ? '<div class="adm-plat-tablewrap"><table class="adm-plat-table"><thead><tr><th scope="col">Description contains</th><th scope="col">Kind</th><th scope="col">Payout from</th><th scope="col">Applies to</th><th scope="col"><span class="sr-only">Remove</span></th></tr></thead><tbody>' + rules.join('') + '</tbody></table></div>' : '') +
      '<div class="adm-fin-form adm-fin-form4 fin2-ruleform">' + fieldHtml('Description contains', inputHtml('f2rMatch', '', ' type="text" maxlength="80" placeholder="e.g. CLEARLYDEV"')) +
        '<div class="adm-field"><span>Kind</span>' + ddHtml('f2rKind', 'Kind') + '</div><div class="adm-field"><span>Payout from</span>' + ddHtml('f2rSrc', 'Payout from') + '</div><div class="adm-field"><span>Applies to</span>' + ddHtml('f2rSign', 'Applies to') + '</div></div>' +
      '<div class="adm-fin-actions"><button class="btn btn-secondary adm-btn-sm" type="button" id="f2RuleAdd">Add rule</button></div>' +
      '<p class="adm-hint f2-note">Built in: Tebex, Stripe, PayPal, Kraken and Payhip deposits are payouts; transfers to and from your own accounts are own transfers. Your rules run first. Own transfers and personal spending stay out of the books.</p>';
    F.rKind = dd('f2rKind', KINDS.filter(function (x) { return x[0] !== 'unsorted'; }), 'payout');
    F.rSrc = dd('f2rSrc', [['', 'None']].concat(Object.keys(SRC).map(function (x) { return [x, SRC[x]]; })), '');
    F.rSign = dd('f2rSign', [['in', 'Deposits'], ['out', 'Payments'], ['', 'Both']], 'in');
  }
  function renderTaxSet() {
    var s = F.D.ts;
    function field(id, label, v, hint) { return '<label class="adm-field"><span>' + label + '</span><input type="text" inputmode="decimal" class="adm-input" id="' + id + '" value="' + esc(String(v)) + '" />' + (hint ? '<small class="adm-hint">' + hint + '</small>' : '') + '</label>'; }
    var br = (s.tax_brackets || []).map(function (b) { return [Number(b[0]), Number(b[1])]; }).sort(function (a, b) { return a[0] - b[0]; });
    $('f2TaxSet').innerHTML = '<div class="dash-card-head"><h2>Tax settings</h2></div>' +
      '<p class="adm-hint">Rates for the current financial year. Check them each July against the ATO (your instalment rate is on your activity statement).</p>' +
      '<h3 class="adm-fin-h3">PAYG instalments</h3><div class="adm-fin-form">' + field('f2SetRate', 'Instalment rate (%)', +(s.instalment_rate * 100).toFixed(4)) + '</div>' +
      '<h3 class="adm-fin-h3">Income tax brackets</h3><div class="adm-fin-form adm-fin-brackets">' +
        br.map(function (b, i) { return field('f2SetB' + i, 'From ($)', b[0]) + field('f2SetR' + i, 'Rate (%)', +(b[1] * 100).toFixed(4)); }).join('') + '</div>' +
      '<h3 class="adm-fin-h3">Medicare levy</h3><div class="adm-fin-form">' +
        field('f2SetMedT', 'Low-income threshold ($)', +s.medicare_threshold) + field('f2SetMedR', 'Levy rate (%)', +(s.medicare_rate * 100).toFixed(4)) +
        field('f2SetMedP', 'Phase-in rate (%)', +(s.medicare_phase_in * 100).toFixed(4), 'Levy is the lower of the full rate and this rate on income over the threshold.') + '</div>' +
      '<h3 class="adm-fin-h3">Low income tax offset</h3><div class="adm-fin-form">' +
        field('f2SetLMax', 'Maximum offset ($)', +s.lito_max) + field('f2SetLFull', 'Full offset up to ($)', +s.lito_full_to) + field('f2SetLMid', 'First reduction ends at ($)', +s.lito_mid_to) +
        field('f2SetLR1', 'First reduction rate (%)', +(s.lito_rate1 * 100).toFixed(4)) + field('f2SetLR2', 'Second reduction rate (%)', +(s.lito_rate2 * 100).toFixed(4)) + '</div>' +
      '<div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" id="f2SetSave">Save settings</button></div>';
  }
  function saveTaxSet() {
    function v(id, isPct) { var n = inNum($(id).value); return n == null || isNaN(n) ? NaN : isPct ? n / 100 : n; }
    var br = [];
    for (var i = 0; $('f2SetB' + i); i++) br.push([v('f2SetB' + i), v('f2SetR' + i, true)]);
    var row = { instalment_rate: v('f2SetRate', true), tax_brackets: br, medicare_threshold: v('f2SetMedT'), medicare_rate: v('f2SetMedR', true), medicare_phase_in: v('f2SetMedP', true),
      lito_max: v('f2SetLMax'), lito_full_to: v('f2SetLFull'), lito_mid_to: v('f2SetLMid'), lito_rate1: v('f2SetLR1', true), lito_rate2: v('f2SetLR2', true) };
    var bad = Object.keys(row).filter(function (x) { return x === 'tax_brackets' ? br.some(function (b) { return !(b[0] >= 0) || !(b[1] >= 0 && b[1] < 1); }) : !(row[x] >= 0); });
    if (bad.length) { toast('Check the settings: every value must be a number of zero or more.', false); return; }
    if (br[0][0] !== 0) { toast('The first bracket must start at $0.', false); return; }
    row.updated_at = new Date().toISOString();
    sb().from('finance_settings').update(row).eq('id', true).select('*').then(function (r) {
      if (r.error || !r.data || !r.data.length) { toast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
      F.D.ts = r.data[0];
      toast('Tax settings saved.', true);
      afterChange();
    });
  }
  var INBOX_STATUS = { waiting: 'Waiting for the bank charge', unmatched: 'No matching expense', failed: 'Could not be saved' };
  function renderInbox() {
    var box = $('f2Inbox'); if (!box) return;
    var st = F.D.mail || [], rows = F.D.inbox || [];
    var on = st.filter(function (x) { return x.login_ok === true; }), bad = st.filter(function (x) { return x.login_ok === false; });
    var last = st.reduce(function (a, s) { return s.last_run_at && (!a || s.last_run_at > a) ? s.last_run_at : a; }, null);
    box.innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Emailed receipts</h2><span>' +
        (st.length ? esc(on.length + ' mailbox' + (on.length === 1 ? '' : 'es') + (last && U().relTime ? ', checked ' + U().relTime(last) : '')) : 'not set up yet') + '</span></div></div>' +
      (bad.length ? '<p class="adm-fin-warn">Can\'t log in to ' + esc(bad.map(function (x) { return x.account + '@coldd.dev'; }).join(', ')) + '. Run the mailbox command again with the new password.</p>' : '') +
      (rows.length ? '<div class="adm-plat-tablewrap"><table class="adm-plat-table adm-fin-inbox"><thead><tr><th scope="col">Received</th><th scope="col">Vendor</th><th scope="col">Subject</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Files</span></th></tr></thead><tbody>' +
        rows.map(function (r) {
          var n = Array.isArray(r.files) ? r.files.length : 0;
          return '<tr><th scope="row">' + esc(r.sent_at ? long(r.sent_at.slice(0, 10)) : '') + '</th><td>' + esc(r.vendor || '') + '</td><td class="adm-fin-note">' + esc(r.subject || '') + '<small class="adm-fin-charge">' + esc(r.mail_from || '') + '</small></td>' +
            '<td>' + esc(INBOX_STATUS[r.status] || r.status) + (r.error ? '<small class="adm-fin-charge">' + esc(r.error) + '</small>' : '') + '</td>' +
            '<td class="adm-fin-rowact">' + (n ? '<button type="button" class="adm-fin-clip" data-f2-inbox-rcpt="' + esc(r.id) + '" title="Open">' + CLIP + (n > 1 ? '<span>' + n + '</span>' : '') + '</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : (st.length ? '<p class="adm-empty">Every emailed receipt is attached to its expense.</p>' : '<p class="adm-hint">Receipts that reach billing@, frchrono@, management@, noreply@ or sales@ are attached to their bank charge automatically once the mailboxes are set up.</p>'));
  }
  function renderSync() {
    var st = {}; (F.D.sync || []).forEach(function (s) { st[s.id] = s; });
    function sl(id, label) { var s = st[id]; return line(label, s ? (s.last_ok_at ? 'OK ' + new Date(s.last_ok_at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) : 'never') + (s.last_error ? ' <span class="is-neg">' + esc(s.last_error) + '</span>' : '') : 'never'); }
    $('f2Sync').innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Sync</h2><span>RBA rates and Stripe, every hour</span></div></div>' +
      sl('rates', 'RBA exchange rates') + sl('stripe', 'Stripe transactions and payouts') +
      '<div class="adm-fin-actions"><button class="btn btn-secondary adm-btn-sm" type="button" id="f2SyncNow"' + (F.busy ? ' disabled' : '') + '>' + (F.busy ? 'Syncing…' : 'Sync now') + '</button></div>';
  }

  /* ---- Bank import (NetBank CSV: date, amount, description, balance; no header) ---- */
  function csvRows(text) {
    var rows = [], row = [], cell = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += ch; continue; }
      if (ch === '"') inQ = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function parseNetbank(text) {
    var out = [];
    csvRows(text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text).forEach(function (c) {
      if (c.length < 3) return;
      var d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(c[0]).trim()); if (!d) return;
      var amt = Number(String(c[1]).replace(/[$,+\s]/g, '')); if (!isFinite(amt) || amt === 0) return;
      var bal = c[3] != null && String(c[3]).trim() !== '' ? Number(String(c[3]).replace(/[$,+\s]/g, '')) : null;
      out.push({ txn_date: d[3] + '-' + d[2].padStart(2, '0') + '-' + d[1].padStart(2, '0'), amount: Math.round(amt * 100) / 100, raw: String(c[2] || '').trim(), description: String(c[2] || '').trim().replace(/\s+/g, ' '), balance: bal != null && isFinite(bal) ? bal : null });
    });
    return out;
  }
  function ruleFor(t) {
    var desc = t.description.toUpperCase(), rules = (F.D.fs.bank_rules || []).concat(DEFAULT_RULES);
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (!r.match || desc.indexOf(String(r.match).toUpperCase()) < 0) continue;
      if ((r.sign === 'in' && t.amount < 0) || (r.sign === 'out' && t.amount > 0)) continue;
      return r;
    }
    return null;
  }
  function importCsv(file) {
    var D = F.D;
    if (!file) return;
    F.importMsg = 'Reading ' + file.name + '…'; renderBank();
    file.text().then(function (text) {
      var rows = parseNetbank(text);
      if (!rows.length) throw new Error('No transactions found. Export the CSV from NetBank (date, amount, description, balance).');
      return Promise.all(rows.map(function (t) { return sha1(t.raw); })).then(function (hashes) {
        // Expenses imported from the bank before (Legacy Finances) carry cba:<posted day>:<amount>:<sha1(description)>.
        var seen = {}, legacy = {}, linkedExp = {}, linkedPo = {}, fresh = [];
        D.exp.forEach(function (e) {
          var x = /^cba:(\d{4}-\d{2}-\d{2}):([\d.]+):([0-9a-f]+)/.exec(e.bank_ref || ''), key;
          if (x) { key = x[1] + '|' + Number(x[2]).toFixed(2); (legacy[key] = legacy[key] || []).push({ e: e, h: x[3] }); }
        });
        D.bank.forEach(function (b) { if (b.expense_id) linkedExp[b.expense_id] = 1; if (b.payout_id) linkedPo[b.payout_id] = 1; });
        rows.forEach(function (t, i) {
          var h = hashes[i].slice(0, 12), ref = 'cba:' + t.txn_date + ':' + t.amount.toFixed(2) + ':' + h + (t.balance != null ? ':' + t.balance.toFixed(2) : '');
          if (seen[ref]) ref += ':' + (++seen[ref]); else seen[ref] = 1;
          if (D.byRef[ref]) return;
          t.bank_ref = ref; t.kind = 'unsorted';
          var abs = Math.abs(t.amount);
          if (t.amount < 0) {
            var cands = (legacy[t.txn_date + '|' + abs.toFixed(2)] || []).filter(function (x) { return !linkedExp[x.e.id]; });
            var old = cands.length === 1 ? cands[0].e : (cands.filter(function (x) { return x.h === h; })[0] || {}).e;
            if (!old) {
              var c = D.exp.filter(function (e) { return !linkedExp[e.id] && Math.abs(num(e.amount) - abs) < 0.005 && e.spent_on <= t.txn_date && e.spent_on >= add(t.txn_date, -5) && !/^cba:/.test(e.bank_ref || ''); });
              if (c.length === 1) old = c[0];
            }
            if (old && !linkedExp[old.id]) { t.kind = 'expense'; t.expense_id = old.id; linkedExp[old.id] = 1; }
          } else {
            var po = D.payouts.filter(function (p) { return !linkedPo[p.id] && p.landed_aud != null && Math.abs(num(p.landed_aud) - abs) < 0.005 && Math.abs(dD(p.paid_on) - dD(t.txn_date)) <= 3 * DAY; });
            if (po.length === 1) { t.kind = 'payout'; t.payout_id = po[0].id; linkedPo[po[0].id] = 1; }
          }
          if (t.kind === 'unsorted') { var r = ruleFor(t); if (r) { t.kind = r.kind; if (r.kind === 'payout' && r.source && t.amount > 0) t.newPayout = r.source; } }
          fresh.push(t);
        });
        if (!fresh.length) return { added: 0, total: rows.length, payouts: 0, linked: 0, unsorted: 0 };
        var mk = fresh.filter(function (t) { return t.newPayout; });
        var poIns = mk.length ? q(sb().from('fin_payouts').insert(mk.map(function (t) {
          return { source: t.newPayout, paid_on: t.txn_date, landed_aud: t.amount, origin: 'bank', note: 'From the bank statement: ' + t.description.slice(0, 200) };
        })).select('id')) : Promise.resolve([]);
        return poIns.then(function (ids) {
          mk.forEach(function (t, i) { if (ids[i]) t.payout_id = ids[i].id; });
          var ins = fresh.map(function (t) { return { txn_date: t.txn_date, amount: t.amount, description: t.description, balance: t.balance, bank_ref: t.bank_ref, kind: t.kind, payout_id: t.payout_id || null, expense_id: t.expense_id || null }; });
          var parts = [];
          for (var i = 0; i < ins.length; i += 500) parts.push(ins.slice(i, i + 500));
          return parts.reduce(function (p, part) { return p.then(function () { return q(sb().from('fin_bank_txns').upsert(part, { onConflict: 'bank_ref', ignoreDuplicates: true })); }); }, Promise.resolve())
            .then(function () { return { added: fresh.length, total: rows.length, payouts: mk.length, linked: fresh.filter(function (t) { return t.expense_id || (t.payout_id && !t.newPayout); }).length, unsorted: fresh.filter(function (t) { return t.kind === 'unsorted'; }).length }; });
        });
      });
    }).then(function (r) {
      F.importMsg = r.added ? plural(r.added, 'new line') + ' imported (' + (r.total - r.added) + ' already there): ' + r.linked + ' linked to expenses or payouts, ' + plural(r.payouts, 'new payout') + ' from deposits, ' + r.unsorted + ' to sort.' : 'Nothing new: ' + (r.total === 1 ? 'that line was' : 'all ' + r.total + ' lines were') + ' already imported.';
      F.bankView = 'unsorted';
      return load(true).then(renderView);
    }).catch(function (e) { F.importMsg = 'Import failed: ' + ((e && e.message) || 'error'); renderBank(); });
  }

  /* ---- Events ---- */
  function goMain(cardId) {
    F.view = 'main'; renderView();
    var el = $(cardId); if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }
  function wire(panel) {
    // The period bar can be pinned to the top of the screen (moved out of the panel), so it listens on the document.
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('#fin2Tools')) return;
      var b;
      if (e.target.closest('#f2SettingsBtn')) { F.view = F.view === 'main' ? 'settings' : 'main'; renderView(); window.scrollTo(0, 0); return; }
      if ((b = e.target.closest('[data-f2-range]'))) { F.range = b.getAttribute('data-f2-range'); F.gstQ = null; syncRange(); renderOverview(); renderGst(); }
    });
    document.addEventListener('click', function (e) {
      document.querySelectorAll('#adm-panel-finances .adm-fin-pick.open, #f2ExpPanel .adm-fin-pick.open').forEach(function (p) { if (!p.contains(e.target) && p.__finPickClose) p.__finPickClose(); });
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var row = ev.target.closest && ev.target.closest('tr[data-f2-edit], tr[data-f2-inc]');
      if (!row || ev.target !== row) return;
      ev.preventDefault(); row.click();
    });
    panel.addEventListener('click', function (e) {
      var b, D = F.D, t = e.target;
      if (!D) return;
      if ((b = t.closest('[data-f2-sheet]'))) { F.sheet = b.getAttribute('data-f2-sheet'); renderSheet(); return; }
      if ((b = t.closest('[data-f2-q]'))) { var qp = b.getAttribute('data-f2-q').split(':'); F.gstQ = { fy: +qp[0], q: +qp[1] }; renderGst(); return; }
      if ((b = t.closest('[data-f2-week-exp]'))) {
        var we = b.getAttribute('data-f2-week-exp');
        F.filter = { cats: [], from: add(we, -6), to: we, q: '' };
        if (F.filterDD) F.filterDD.setValue([], true);
        if ($('f2Q')) $('f2Q').value = '';
        renderExpList();
        if (!F.editId) $('f2ExpDate').value = we > today() ? today() : we;
        $('f2ExpCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if ((b = t.closest('[data-f2-inckind]'))) { F.inc = { kind: b.getAttribute('data-f2-inckind') }; renderIncForm(); renderIncList(); return; }
      if (t.closest('#f2IncSave')) { saveIncome(); return; }
      if (t.closest('#f2IncCancel')) { incCancel(); return; }
      if (t.closest('#f2IncDel')) { deleteIncome(); return; }
      if ((b = t.closest('tr[data-f2-inc]'))) { openIncome(b.getAttribute('data-f2-inc')); return; }
      if (t.closest('#f2ExpSave')) { saveExpense(); return; }
      if (t.closest('#f2ExpCancel')) { cancelExpense(); return; }
      if ((b = t.closest('[data-f2-rcpt-del]'))) { removeReceipt(b.getAttribute('data-f2-rcpt-del')); return; }
      if ((b = t.closest('[data-f2-rcpt-view]'))) { viewReceipts(F.form ? F.form.receipts : [], +b.getAttribute('data-f2-rcpt-view')); return; }
      if ((b = t.closest('[data-f2-inbox-rcpt]'))) { var ib = (D.inbox || []).filter(function (x) { return x.id === b.getAttribute('data-f2-inbox-rcpt'); })[0]; if (ib) viewReceipts(ib.files, 0); return; }
      if ((b = t.closest('[data-f2-list-rcpt]'))) { var ex = D.expById[b.getAttribute('data-f2-list-rcpt')]; if (ex) viewReceipts(ex.receipts, 0); return; }
      if ((b = t.closest('[data-f2-del-exp]'))) { deleteExpense(b.getAttribute('data-f2-del-exp')); return; }
      if ((b = t.closest('tr[data-f2-edit]'))) { openExpense(b.getAttribute('data-f2-edit')); return; }
      if (t.closest('#f2SetSave')) { saveTaxSet(); return; }
      if ((b = t.closest('[data-f2-bank]'))) { F.bankView = b.getAttribute('data-f2-bank'); renderBank(); return; }
      if ((b = t.closest('[data-f2-open-inc]'))) { goMain('f2IncCard'); openIncome(b.getAttribute('data-f2-open-inc')); return; }
      if ((b = t.closest('[data-f2-open-exp]'))) { goMain('f2ExpCard'); openExpense(b.getAttribute('data-f2-open-exp')); return; }
      if ((b = t.closest('[data-f2-mkpayout]'))) {
        var bk = D.bank.filter(function (x) { return x.id === b.getAttribute('data-f2-mkpayout'); })[0], rr = bk && ruleFor(bk);
        if (!bk) return;
        F.inc = { kind: 'payout', prefill: { source: rr && rr.source || 'tebex', paid_on: bk.txn_date, landed_aud: bk.amount }, bankId: bk.id };
        goMain('f2IncCard'); return;
      }
      if ((b = t.closest('[data-f2-mkexp]'))) {
        var bx = D.bank.filter(function (x) { return x.id === b.getAttribute('data-f2-mkexp'); })[0];
        if (!bx) return;
        var vd = /Value Date:\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(bx.description);
        if (F.form && F.form.added.length) RC.drop(F.form.added);
        F.form = null; F.editId = null;
        F.expPrefill = { spent_on: vd ? vd[3] + '-' + vd[2] + '-' + vd[1] : bx.txn_date, amount: Math.abs(bx.amount), payment_method: 'Debit Card', notes: 'CommBank: ' + bx.description, bank: bx };
        goMain('f2ExpCard'); return;
      }
      if ((b = t.closest('[data-f2-mksale]'))) {
        var bs = D.bank.filter(function (x) { return x.id === b.getAttribute('data-f2-mksale'); })[0];
        if (!bs) return;
        F.inc = { kind: 'sale', prefill: { sold_on: bs.txn_date, platform: 'payid', currency: 'AUD', amount: bs.amount, description: bs.description.slice(0, 300) }, bankId: bs.id };
        goMain('f2IncCard'); return;
      }
      if ((b = t.closest('[data-f2-unrule]'))) {
        var rules = (D.fs.bank_rules || []).slice(); rules.splice(+b.getAttribute('data-f2-unrule'), 1);
        saveFs({ bank_rules: rules }, 'Rule removed.'); return;
      }
      if (t.closest('#f2RuleAdd')) {
        var match = val('f2rMatch'); if (!match) { toast('Enter the text to look for.', false); return; }
        saveFs({ bank_rules: (D.fs.bank_rules || []).concat([{ match: match.toUpperCase(), kind: F.rKind.getValue() || 'payout', source: F.rSrc.getValue() || null, sign: F.rSign.getValue() || null }]) }, 'Rule added.');
        return;
      }
      if (t.closest('#f2SyncNow')) {
        F.busy = true; renderSync();
        sb().functions.invoke('mailbox-poll', { body: { action: 'fin_sync' } }).then(function (r) {
          F.busy = false;
          if (r.error || (r.data && r.data.ok === false)) toast('Sync failed: ' + ((r.data && r.data.error) || (r.error && r.error.message) || 'error'), false); else toast('Synced.', true);
          return load(true).then(renderView);
        });
      }
    });
    panel.addEventListener('change', function (e) {
      var el = e.target, D = F.D, v;
      if (!D) return;
      if (el.id === 'f2ExpFiles') { uploadFiles(el.files); el.value = ''; return; }
      if (el.id === 'f2Csv') { importCsv(el.files && el.files[0]); el.value = ''; return; }
      if (el.hasAttribute('data-f2-instd')) { saveInstalment(el.getAttribute('data-f2-fy'), +el.getAttribute('data-f2-instd'), 'paid_on', el.value || null); return; }
      if ((v = el.getAttribute('data-f2-set'))) { var p = {}; p[v] = el.checked; saveFs(p, 'Saved.'); return; }
      if ((v = el.getAttribute('data-f2-kind'))) {
        var kind = el.value, patch = { kind: kind };
        if (kind !== 'payout') patch.payout_id = null;
        if (kind !== 'expense') patch.expense_id = null;
        sb().from('fin_bank_txns').update(patch).eq('id', v).select('*').then(function (r) {
          if (r.error || !r.data || !r.data.length) { toast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); renderBank(); return; }
          D.bank = D.bank.map(function (b) { return b.id === v ? r.data[0] : b; });
          prep(D); renderBank();
        });
      }
    });
    // Weekly cells and instalments save when they lose focus (or on Enter; Escape undoes).
    panel.addEventListener('focusin', function (e) {
      var el = e.target;
      if (el.classList && el.classList.contains('adm-fin-in')) { el.dataset.was = el.value; var n = inNum(el.value); el.value = n == null || isNaN(n) ? '' : String(n); el.select(); }
    });
    panel.addEventListener('keydown', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('adm-fin-in')) return;
      if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
      if (e.key === 'Escape') { el.value = el.dataset.was || ''; el.dataset.cancel = '1'; el.blur(); }
    });
    panel.addEventListener('focusout', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('adm-fin-in') || !F.D) return;
      if (el.dataset.cancel) { delete el.dataset.cancel; return; }
      var n = inNum(el.value);
      if (isNaN(n)) { toast('That is not a number.', false); el.value = el.dataset.was || ''; return; }
      if (n != null && n < 0) { toast('Enter a number of zero or more.', false); el.value = el.dataset.was || ''; return; }
      if (el.hasAttribute('data-f2-inst')) {
        var fl = el.getAttribute('data-f2-fy'), qn = +el.getAttribute('data-f2-inst');
        var rec = F.D.inst.filter(function (x) { return x.fy === fl && x.quarter === qn; })[0];
        if ((rec && rec.amount_paid != null ? num(rec.amount_paid) : null) === n) { el.value = inVal(n); return; }
        saveInstalment(fl, qn, 'amount_paid', n);
        return;
      }
      var we = el.getAttribute('data-f2-week'), f = el.getAttribute('data-f2-field');
      if (!we || !f) return;
      var row = F.D.weeks.filter(function (w) { return w.week_ending === we; })[0];
      var old = row && row[f] != null && num(row[f]) !== 0 ? num(row[f]) : null;
      if (old === (n === 0 ? null : n)) { el.value = n ? inVal(n) : ''; return; }
      saveWeekField(we, f, n);
    });
    // CSV drop zone for the bank statement.
    ['dragover', 'dragleave', 'drop'].forEach(function (type) {
      panel.addEventListener(type, function (e) {
        var zone = e.target.closest && e.target.closest('#f2Drop'); if (!zone) return;
        e.preventDefault();
        if (type === 'dragover') { zone.classList.add('is-over'); return; }
        zone.classList.remove('is-over');
        if (type === 'drop') importCsv(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
      });
    });
    // Hover text for the donuts.
    var tip = document.createElement('div');
    tip.className = 'adm-pc-tip adm-donut-tip'; tip.hidden = true;
    document.body.appendChild(tip);
    panel.addEventListener('mouseover', function (e) {
      var s = e.target.closest && e.target.closest('.adm-donut [data-tip]');
      if (!s) { tip.hidden = true; return; }
      if (window.__admDonutTip) window.__admDonutTip(tip, s); else tip.textContent = s.getAttribute('data-tip') || '';
      tip.hidden = false;
    });
    panel.addEventListener('mousemove', function (e) {
      if (tip.hidden) return;
      var x = e.clientX + 14, y = e.clientY + 14;
      if (x + tip.offsetWidth > innerWidth - 8) x = e.clientX - tip.offsetWidth - 14;
      if (y + tip.offsetHeight > innerHeight - 8) y = e.clientY - tip.offsetHeight - 14;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    });
    panel.addEventListener('mouseleave', function () { tip.hidden = true; });
  }
  function saveFs(patch, msg) {
    var D = F.D;
    patch.updated_at = new Date().toISOString();
    sb().from('fin_settings').update(patch).eq('id', true).select('*').then(function (r) {
      if (r.error || !r.data || !r.data.length) { toast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); renderRules(); renderBank(); return; }
      D.fs = r.data[0];
      toast(msg, true);
      afterChange();
    });
  }

  window.FINANCES = { render: render };
  // Opened straight on /admin/finances/: ask for the data now, before admin.js sends its own
  // requests, so it is first in the queue (supabase-js waits for the saved sign-in itself).
  if (/^\/admin\/finances\/?$/.test(location.pathname) && sb()) load().catch(function () {});
})();
