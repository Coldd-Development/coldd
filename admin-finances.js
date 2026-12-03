/* Finances (owner only): sale -> payout -> bank, worked out from the fin_* tables.
   Merchant-of-record platforms (Tebex for BuiltByBit, ClearlyDev while fin_settings.clearlydev_mor,
   Roblox DevEx): income is what the platform pays out, at the RBA rate on the day it was sent;
   conversion and withdrawal fees are expenses; no GST. BuiltByBit ad fees come out of the balance
   before a payout, so they are added back as income and booked as an expense on the sale date.
   Own sales (Creator Store, Payhip, Parcel, coldd.dev, PayPal, PayID, commissions): income is the
   full sale price on the sale date at that day's RBA rate; fees are expenses; GST by buyer country
   (unknown counts as Australian while fin_settings.unknown_country_is_au); Creator Store GST is
   left to Roblox while fin_settings.creatorstore_platform_gst. A payout of own sales is compared
   with the sales it covers (covers_from..covers_to): the gap is conversion.
   Expenses, PAYG instalments, TCG and job income are the same rows Legacy Finances uses.
   admin.js routes here: renderPanel('finances') calls window.FINANCES.render(). */
(function () {
  'use strict';
  var SALES_FROM = '2026-06-01', DAY = 86400000, RCPT = 'finance-receipts';
  var F = { access: null, loading: null, D: null, err: '', tab: 'overview', fy: null, per: null, form: null, bankView: 'unsorted', expCat: '', busy: false, signed: {} };

  var PLAT = {
    builtbybit: { name: 'BuiltByBit', logo: '/mp-logos/builtbybit.png' },
    clearlydev: { name: 'ClearlyDev', logo: '/mp-logos/clearlydev.png' },
    creatorstore: { name: 'Creator Store', logo: '/mp-logos/creatorstore.png' },
    payhip: { name: 'Payhip', logo: '/mp-logos/payhip.png' },
    parcel: { name: 'Parcel', logo: '/mp-logos/parcel.png' },
    coldd: { name: 'coldd.dev', logo: '/logo.png' },
    paypal: { name: 'PayPal (direct)' },
    payid: { name: 'PayID' },
    commission: { name: 'Commissions' },
    devex: { name: 'Roblox DevEx', logo: '/mp-logos/robux.png' },
    other: { name: 'Other' }
  };
  var ORDER = ['builtbybit', 'clearlydev', 'creatorstore', 'payhip', 'parcel', 'coldd', 'paypal', 'payid', 'commission', 'devex', 'other'];
  var SRC = { tebex: 'Tebex (BuiltByBit)', clearlydev: 'ClearlyDev', creatorstore: 'Creator Store', stripe: 'Stripe (coldd.dev)', paypal: 'PayPal', payhip: 'Payhip', nowpayments: 'Kraken (crypto)', devex: 'Roblox DevEx', payid: 'PayID', other: 'Other' };
  var SRC_PLAT = { tebex: 'builtbybit', clearlydev: 'clearlydev', creatorstore: 'creatorstore', stripe: 'coldd', paypal: 'paypal', payhip: 'payhip', nowpayments: 'coldd', devex: 'devex', payid: 'payid', other: 'other' };
  var PLAT_SRC = { builtbybit: 'tebex', clearlydev: 'clearlydev', creatorstore: 'creatorstore', payhip: 'payhip', coldd: 'stripe', devex: 'devex' };
  var KINDS = [['unsorted', 'To sort'], ['payout', 'Payout'], ['expense', 'Expense'], ['income', 'Other income'], ['transfer', 'Own transfer'], ['personal', 'Personal'], ['ignore', 'Ignore']];
  var MANUAL = [['payid', 'PayID'], ['paypal', 'PayPal (direct)'], ['commission', 'Commission'], ['other', 'Other']];
  var BASE_CATS = ['Developer payment', 'Licence purchase', 'Giveaway payout', 'Refunds', 'AI tools', 'Software subscriptions', 'Utility subscriptions', 'Marketing', 'Robux purchases', 'Fees'];
  var PAY_METHODS = ['Debit Card', 'PayPal', 'Wise', 'Coinbase', 'Bank Transfer'];
  var DEFAULT_RULES = [
    { match: 'TEBEX', kind: 'payout', source: 'tebex', sign: 'in' },
    { match: 'STRIPE', kind: 'payout', source: 'stripe', sign: 'in' },
    { match: 'PAYPAL', kind: 'payout', source: 'paypal', sign: 'in' },
    { match: 'KRAKEN', kind: 'payout', source: 'nowpayments', sign: 'in' },
    { match: 'PAYHIP', kind: 'payout', source: 'payhip', sign: 'in' },
    { match: 'TRANSFER TO XX', kind: 'transfer', sign: 'out' },
    { match: 'TRANSFER FROM XX', kind: 'transfer', sign: 'in' }
  ];

  /* ---- Helpers ---- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function sb() { return window.coldSupabase; }
  function q(p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date()); }
  function dD(s) { return new Date(s + 'T00:00:00Z'); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function add(s, n) { return iso(new Date(dD(s).getTime() + n * DAY)); }
  function fyOf(s) { var y = +s.slice(0, 4); return +s.slice(5, 7) >= 7 ? y : y - 1; }
  function fyLabel(y) { return y + '-' + String((y + 1) % 100).padStart(2, '0'); }
  function short(s) { return s ? dD(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''; }
  function long(s) { return s ? dD(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''; }
  function monthName(k) { return dD(k + '-01').toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function fmt(v, d) { return Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function m(v) { v = num(v); return (v < -0.004 ? '-' : '') + '$' + fmt(v, 2); }
  function m0(v) { v = Math.round(num(v)); return (v < 0 ? '-' : '') + '$' + fmt(v, 0); }
  function k(v) { return Math.abs(num(v)) >= 1000 ? m0(v) : m(v); }
  function usd(v) { v = num(v); return (v < -0.004 ? '-' : '') + 'US$' + fmt(v, 2); }
  function pct(v, d) { return (num(v) * 100).toFixed(d == null ? 1 : d).replace(/\.0+$/, '') + '%'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function inNum(s) { s = String(s == null ? '' : s).replace(/[$,\s]|US|AU/gi, ''); if (s === '') return null; var v = Number(s); return isFinite(v) ? v : NaN; }
  function inVal(v) { return v == null || v === '' ? '' : Number(v).toFixed(2); }
  function neg(v, txt) { return '<span class="' + (v > 0.004 ? 'is-neg' : v < -0.004 ? 'is-up' : 'is-muted') + '">' + (txt == null ? (v > 0.004 ? '-' + m(v) : v < -0.004 ? '+' + m(-v) : m(0)) : txt) + '</span>'; }
  function badge(txt, cls) { return '<span class="dt-badge' + (cls ? ' ' + cls : '') + '">' + esc(txt) + '</span>'; }
  function platCell(key) {
    var p = PLAT[key] || { name: key };
    return '<span class="fin2-plat">' + (p.logo ? '<img src="' + esc(p.logo) + '" alt="" />' : '<i></i>') + '<span>' + esc(p.name) + '</span></span>';
  }
  var toastEl = null, toastT = 0;
  function toast(msg, ok) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'adm-toast'; toastEl.addEventListener('click', function () { toastEl.classList.remove('show'); }); document.body.appendChild(toastEl); }
    clearTimeout(toastT); toastEl.textContent = msg; toastEl.className = 'adm-toast show' + (ok ? ' ok' : ' err');
    if (ok) toastT = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }
  function fail(e) { toast('Could not save: ' + ((e && e.message) || 'error'), false); }
  function sha1(s) {
    var data = new TextEncoder().encode(s);
    return crypto.subtle.digest('SHA-1', data).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
  }
  function fld(label, html, cls) { return '<label class="adm-field' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span>' + html + '</label>'; }
  function inp(id, val, attrs) { return '<input class="adm-input" id="' + id + '" value="' + esc(val == null ? '' : val) + '"' + (attrs || '') + ' />'; }
  function sel(id, opts, val) {
    return '<select class="adm-input" id="' + id + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(val == null ? '' : val) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
  }
  function val(id) { var el = $(id); return el ? String(el.value).trim() : ''; }

  /* ---- Exchange rates (A$ per US$1, RBA; the latest earlier day for weekends) ---- */
  function rate(D, day) {
    var a = D.fxDays, lo = 0, hi = a.length - 1, at = -1;
    if (!a.length) return num(D.ts && D.ts.usd_aud_rate) || 1.5;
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
  function chunks(from, to) { var out = [], s = from; while (s <= to) { var e = add(s, 80); if (e > to) e = to; out.push([s, e]); s = add(e, 1); } return out; }
  function pageAll(make) {
    var out = [];
    function next(lo) { return q(make().range(lo, lo + 999)).then(function (rows) { out = out.concat(rows || []); return rows && rows.length === 1000 ? next(lo + 1000) : out; }); }
    return next(0);
  }
  function load(force) {
    if (F.loading && !force) return F.loading;
    var t = today();
    var sales = Promise.all(chunks(SALES_FROM, t).map(function (c) { return q(sb().rpc('fin_sales_daily', { p_from: c[0], p_to: c[1] })); }))
      .then(function (parts) { return [].concat.apply([], parts); });
    F.loading = Promise.all([
      sales,
      pageAll(function () { return sb().from('fin_fx_rates').select('day, usd_aud').order('day'); }),
      pageAll(function () { return sb().from('fin_payouts').select('*').order('paid_on', { ascending: false }).order('created_at', { ascending: false }); }),
      pageAll(function () { return sb().from('fin_bank_txns').select('*').order('txn_date', { ascending: false }).order('bank_ref'); }),
      pageAll(function () { return sb().from('fin_manual_sales').select('*').order('sold_on', { ascending: false }); }),
      pageAll(function () { return sb().from('finance_expenses').select('id, spent_on, amount, category, vendor, note, notes, payment_method, receipts, bank_ref, gst_aud, source, created_at').gte('spent_on', SALES_FROM).order('spent_on', { ascending: false }).order('created_at', { ascending: false }); }),
      q(sb().from('finance_expense_categories').select('name').order('name')),
      q(sb().from('fin_settings').select('*').eq('id', true).maybeSingle()),
      q(sb().from('finance_settings').select('*').eq('id', true).maybeSingle()),
      q(sb().from('gst_settings').select('gst_start_date, abn').limit(1).maybeSingle()),
      q(sb().from('finance_instalments').select('*')),
      pageAll(function () { return sb().from('finance_weeks').select('*').order('week_ending'); }),
      q(sb().from('fin_sync_state').select('*'))
    ]).then(function (r) {
      var D = { raw: r[0], fxRows: r[1], payouts: r[2], bank: r[3], manual: r[4], exp: r[5], cats: (r[6] || []).map(function (c) { return c.name; }),
        fs: r[7] || { clearlydev_mor: true, creatorstore_platform_gst: true, unknown_country_is_au: true, bbb_ad_fee_gst: false, bank_rules: [] },
        ts: r[8] || {}, gst: r[9], inst: r[10] || [], weeks: r[11], sync: r[12] || [] };
      F.D = D; prep(D); F.err = '';
      return D;
    }, function (e) { F.loading = null; F.err = (e && e.message) || 'Could not load'; throw e; });
    return F.loading;
  }
  function reload() { F.loading = null; return load(true).then(renderBody, function () { renderBody(); }); }

  // One row per sale day, platform and payment route, with A$ values worked out once.
  function prep(D) {
    D.fxDays = D.fxRows.map(function (r) { return r.day; });
    D.fxVal = D.fxRows.map(function (r) { return num(r.usd_aud); });
    D.rows = [];
    D.raw.forEach(function (s) {
      var g = num(s.gross), rt = rate(D, s.day);
      D.rows.push({ day: s.day, platform: s.platform, via: s.via, n: num(s.sales), gUsd: g, gAud: s.gross_aud != null ? num(s.gross_aud) : g * rt,
        feeUsd: num(s.fees), feeAud: num(s.fees) * rt + num(s.fees_aud), adUsd: num(s.ad_fees), adAud: num(s.ad_fees) * rt, refUsd: num(s.refunds),
        au: g > 0 ? num(s.au_gross) / g : 0, unk: g > 0 ? num(s.unknown_gross) / g : 1, fo: g > 0 ? num(s.foreign_gross) / g : 0,
        gst: s.platform === 'coldd' ? num(s.gst_aud) : null });
    });
    D.manual.forEach(function (x) {
      var cur = String(x.currency || 'AUD').toUpperCase(), c = String(x.buyer_country || '').toUpperCase();
      D.rows.push({ day: x.sold_on, platform: x.platform, via: x.platform, n: 1, gUsd: cur === 'USD' ? num(x.amount) : 0, gAud: toAud(D, num(x.amount), cur, x.sold_on) || 0,
        feeUsd: 0, feeAud: toAud(D, num(x.fee), cur, x.sold_on) || 0, adUsd: 0, adAud: 0, refUsd: 0,
        au: c === 'AU' ? 1 : 0, unk: c ? 0 : 1, fo: c && c !== 'AU' ? 1 : 0, gst: null, manual: x });
    });
    D.byRef = {}; D.bank.forEach(function (b) { D.byRef[b.bank_ref] = b; });
    D.expById = {}; D.exp.forEach(function (e) { D.expById[e.id] = e; });
    D.poById = {}; D.payouts.forEach(function (p) { D.poById[p.id] = p; });
    prepPayouts(D);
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
    var c = { mor: isMorSrc(src), sentAud: sentAud, feeAud: feeAud, landed: landed, income: 0, conv: null, booked: false, coverFrom: null, coverTo: p.covers_to || null,
      salesNet: null, cur: cur, rba: cur === 'USD' ? rate(D, day) : null, got: cur === 'USD' && sent && landed != null ? landed / sent : null, note: '' };
    if (c.mor) {
      c.income = (sentAud || 0) + feeAud;
      if (landed == null) c.note = 'Add what landed';
      else if (sent == null) c.note = 'Add the amount sent';
      else { c.conv = sentAud - landed; c.booked = true; }
      return c;
    }
    c.coverFrom = p.covers_from || (prevTo ? add(prevTo, 1) : null);
    if (src === 'payid' || src === 'other' || src === 'devex') return c;
    if (landed == null) { c.note = 'Add what landed'; return c; }
    if (!c.coverTo || !c.coverFrom) { c.note = 'Set the sale days it covers'; return c; }
    if (c.coverFrom < SALES_FROM) { c.note = 'Covers sales before ' + long(SALES_FROM); return c; }
    var net = 0;
    D.rows.forEach(function (r) { if (r.day >= c.coverFrom && r.day <= c.coverTo && coversRow(src, r)) net += r.gAud - r.feeAud; });
    c.salesNet = net; c.conv = net - landed - feeAud;
    // Conversion is a few percent at most; a bigger gap means the payout and its sales do not line up.
    if (net > 0 && Math.abs(c.conv) <= Math.max(5, landed * 0.1)) c.booked = true;
    else c.note = net > 0 ? 'Does not match its sales' : 'No sales in those days';
    return c;
  }

  /* ---- The figures for a date range ---- */
  function compute(from, to) {
    var D = F.D, fs = D.fs, gs = gstFrom();
    var R = { from: from, to: to, plat: {}, income: 0, gst: 0, credits: 0, fees: 0, ad: 0, conv: 0, wfee: 0, logged: 0, cats: {}, months: {},
      g1: 0, taxable: 0, gstFree: 0, platGst: 0, unbooked: 0 };
    function P(key) { return R.plat[key] || (R.plat[key] = { key: key, mor: isMorPlat(key), n: 0, gUsd: 0, sold: 0, fees: 0, ad: 0, income: 0, paid: 0, payouts: 0, conv: 0, wfee: 0, au: 0, unk: 0, fo: 0, gst: 0, platGst: 0 }); }
    function M(day) { var key = day.slice(0, 7); return R.months[key] || (R.months[key] = { inc: 0, exp: 0, gst: 0, cred: 0 }); }
    D.rows.forEach(function (r) {
      if (r.day < from || r.day > to) return;
      var p = P(r.platform), mm = M(r.day), on = gs && r.day >= gs;
      p.n += r.n; p.gUsd += r.gUsd; p.sold += r.gAud; p.ad += r.adAud;
      if (p.mor) {
        p.income += r.adAud; R.income += r.adAud; R.ad += r.adAud; mm.inc += r.adAud; mm.exp += r.adAud;
        if (on) { R.g1 += r.adAud; R.gstFree += r.adAud; if (fs.bbb_ad_fee_gst) { R.credits += r.adAud / 11; mm.cred += r.adAud / 11; } }
        return;
      }
      p.income += r.gAud; p.fees += r.feeAud; R.income += r.gAud; R.fees += r.feeAud; mm.inc += r.gAud; mm.exp += r.feeAud;
      p.au += r.gAud * r.au; p.unk += r.gAud * r.unk; p.fo += r.gAud * r.fo;
      if (!on) return;
      R.g1 += r.gAud;
      var gst = 0;
      if (r.platform === 'creatorstore' && fs.creatorstore_platform_gst) { R.platGst += r.gAud; p.platGst += r.gAud; return; }
      if (r.gst != null) gst = r.gst;
      else gst = r.gAud * (r.au + (fs.unknown_country_is_au ? r.unk : 0)) / 11;
      p.gst += gst; R.gst += gst; mm.gst += gst; R.taxable += gst * 11; R.gstFree += r.gAud - gst * 11;
    });
    D.payouts.forEach(function (po) {
      if (po.paid_on < from || po.paid_on > to) return;
      var c = D.po[po.id], p = P(SRC_PLAT[po.source] || 'other'), mm = M(po.paid_on), on = gs && po.paid_on >= gs;
      p.paid += c.landed || 0; p.payouts++;
      if (c.mor) {
        p.income += c.income; R.income += c.income; mm.inc += c.income;
        if (on) { R.g1 += c.income; R.gstFree += c.income; }
      }
      R.wfee += c.feeAud; p.wfee += c.feeAud; mm.exp += c.feeAud;
      if (c.booked) { R.conv += c.conv; p.conv += c.conv; mm.exp += c.conv; }
      else if (c.note) R.unbooked++;
    });
    D.exp.forEach(function (e) {
      if (e.spent_on < from || e.spent_on > to) return;
      var a = num(e.amount), mm = M(e.spent_on);
      R.logged += a; R.cats[e.category] = (R.cats[e.category] || 0) + a; mm.exp += a;
      if (gs && e.spent_on >= gs && e.gst_aud != null) { R.credits += num(e.gst_aud); mm.cred += num(e.gst_aud); }
    });
    R.expenses = R.fees + R.ad + R.conv + R.wfee + R.logged;
    R.incomeEx = R.income - R.gst; R.expEx = R.expenses - R.credits; R.profit = R.incomeEx - R.expEx;
    return R;
  }
  // Net sold on each payout platform since the last sale day its newest payout covers (today's rate).
  function waiting() {
    var D = F.D, t = today(), out = {};
    ['builtbybit', 'clearlydev', 'creatorstore', 'payhip'].forEach(function (key) {
      var src = PLAT_SRC[key], last = D.payouts.filter(function (p) { return p.source === src; })
        .map(function (p) { return p.covers_to || p.sent_on || p.paid_on; }).sort().pop();
      var net = 0, usdNet = 0;
      D.rows.forEach(function (r) { if (r.platform === key && (!last || r.day > last)) { net += r.gAud - r.feeAud - r.adAud; usdNet += r.gUsd - r.feeUsd - r.adUsd; } });
      out[key] = { since: last ? add(last, 1) : null, aud: usdNet ? usdNet * rate(D, t) : net, usd: usdNet };
    });
    return out;
  }

  /* ---- Tax: income tax reserve (same rules as Legacy Finances) and GST to hold ---- */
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
  function quarters(fy) {
    var y2 = fy + 1;
    return [{ q: 1, from: fy + '-07-01', to: fy + '-09-30', due: fy + '-10-28', label: 'Jul to Sep' }, { q: 2, from: fy + '-10-01', to: fy + '-12-31', due: y2 + '-02-28', label: 'Oct to Dec' },
      { q: 3, from: y2 + '-01-01', to: y2 + '-03-31', due: y2 + '-04-28', label: 'Jan to Mar' }, { q: 4, from: y2 + '-04-01', to: y2 + '-06-30', due: y2 + '-07-28', label: 'Apr to Jun' }];
  }
  function weeksIn(from, to) { return F.D.weeks.filter(function (w) { return w.week_ending >= from && w.week_ending <= to; }); }
  function sumW(ws, f) { return ws.reduce(function (s, w) { return s + num(w[f]); }, 0); }
  function reserve() {
    var D = F.D, t = today(), fy = fyOf(t), from = fy + '-07-01', R = compute(from, t), ws = weeksIn(from, add(t, 6));
    var tr = sumW(ws, 'tcg_revenue'), te = sumW(ws, 'tcg_expenses'), oi = sumW(ws, 'other_income'), W = sumW(ws, 'other_withheld');
    var P = R.profit + tr - te + oi, rev = R.incomeEx + tr, rateI = num(D.ts.instalment_rate), tax = taxOn(P);
    var L = Math.max(tax.total - W, rev * rateI, 0), fl = fyLabel(fy);
    var paid = D.inst.filter(function (x) { return x.fy === fl; }).reduce(function (s, x) { return s + num(x.amount_paid); }, 0);
    var gs = gstFrom(), gstHold = 0;
    if (gs) quarters(fy - 1).concat(quarters(fy)).forEach(function (qq) {
      if (qq.to < gs || qq.from > t || qq.due < t) return;
      var r = compute(qq.from < gs ? gs : qq.from, qq.to < t ? qq.to : t); gstHold += r.gst - r.credits;
    });
    return { fy: fy, R: R, P: P, tax: tax, W: W, tr: tr, te: te, oi: oi, rev: rev, rate: rateI, L: L, paid: paid, need: L - paid, gstHold: gstHold, total: L - paid + Math.max(0, gstHold) };
  }

  /* ---- Rendering ---- */
  function period() {
    var fy = F.fy, qs = quarters(fy);
    if (F.per === 'fy') return { from: fy + '-07-01', to: (fy + 1) + '-06-30', label: 'FY ' + fyLabel(fy) };
    var qq = qs[+F.per.slice(1) - 1];
    return { from: qq.from, to: qq.to, label: 'Q' + qq.q + ' ' + qq.label + ' ' + fyLabel(fy), q: qq };
  }
  function renderTools() {
    var tools = $('fin2Tools'); if (!tools) return;
    var fys = [], t = today();
    for (var y = fyOf(SALES_FROM); y <= fyOf(t); y++) fys.push(y);
    tools.innerHTML = (fys.length > 1 ? sel('fin2Fy', fys.map(function (y) { return [y, 'FY ' + fyLabel(y)]; }), F.fy) : '') +
      '<div class="adm-seg" role="group" aria-label="Period">' + ['q1', 'q2', 'q3', 'q4', 'fy'].map(function (p) {
        return '<button type="button" data-f2-per="' + p + '"' + (F.per === p ? ' class="active"' : '') + '>' + (p === 'fy' ? 'Year' : p.toUpperCase()) + '</button>';
      }).join('') + '</div>';
    tools.hidden = false;
    var tabs = $('fin2Tabs');
    tabs.innerHTML = [['overview', 'Overview'], ['sales', 'Sales'], ['payouts', 'Payouts'], ['bank', 'Bank'], ['expenses', 'Expenses'], ['tax', 'Tax and BAS'], ['settings', 'Settings']].map(function (x) {
      var n = x[0] === 'bank' ? F.D.bank.filter(function (b) { return b.kind === 'unsorted'; }).length : 0;
      return '<button type="button" data-f2-tab="' + x[0] + '"' + (F.tab === x[0] ? ' class="active" aria-current="page"' : '') + '>' + x[1] + (n ? ' <em>' + n + '</em>' : '') + '</button>';
    }).join('');
    tabs.hidden = false;
  }
  function renderBody() {
    var body = $('fin2Body'); if (!body) return;
    if (F.err && !F.D) { body.innerHTML = '<div class="adm-hp"><p class="adm-empty">Could not load Finances: ' + esc(F.err) + '</p></div>'; return; }
    if (!F.D) { body.innerHTML = '<div class="adm-hp"><p class="adm-empty">Loading…</p></div>'; return; }
    renderTools();
    var host = $('fin2SettingsHost'); if (host) host.hidden = F.tab !== 'settings';
    var fn = { overview: vOverview, sales: vSales, payouts: vPayouts, bank: vBank, expenses: vExpenses, tax: vTax, settings: vSettings }[F.tab] || vOverview;
    body.innerHTML = fn();
  }
  function card(title, sub, inner, right) {
    return '<div class="adm-hp"><div class="adm-hp-head"><div class="adm-hp-title"><h2>' + title + '</h2>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>' + (right || '') + '</div>' + inner + '</div>';
  }
  function kpi(label, value, sub, title) {
    return '<div class="adm-kpi-cell adm-fin-kpi"' + (title ? ' title="' + esc(title) + '"' : '') + '><span class="adm-kpi-label">' + esc(label) + '</span>' +
      '<span class="adm-kpi-value"><b>' + value + '</b></span>' + (sub ? '<span class="adm-fin-kpi-sub">' + sub + '</span>' : '') + '</div>';
  }
  function line(label, v, cls) { return '<div class="adm-fin-line' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + v + '</b></div>'; }
  function table(head, rows, foot, cls) {
    return '<div class="adm-plat-tablewrap"><table class="adm-plat-table fin2-table' + (cls ? ' ' + cls : '') + '"><thead><tr>' + head.map(function (h) { return '<th scope="col">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.join('') : '<tr><td colspan="' + head.length + '" class="adm-empty">Nothing here yet.</td></tr>') + '</tbody>' + (foot ? '<tfoot>' + foot + '</tfoot>' : '') + '</table></div>';
  }
  function platRows(R) { return ORDER.filter(function (key) { var p = R.plat[key]; return p && (p.n || p.income || p.paid || p.payouts); }).map(function (key) { return R.plat[key]; }); }

  function vOverview() {
    var per = period(), R = compute(per.from, per.to), res = reserve(), wt = waiting(), gs = gstFrom();
    var rows = platRows(R).map(function (p) {
      var w = wt[p.key];
      return '<tr><th scope="row">' + platCell(p.key) + '</th><td>' + (p.mor ? badge('Merchant of record') : badge('Own sales', 'ok')) + '</td>' +
        '<td>' + (p.n ? k(p.sold) + '<small>' + plural(p.n, 'sale') + '</small>' : '<span class="is-muted">–</span>') + '</td>' +
        '<td>' + (p.mor ? (p.ad ? neg(p.ad) + '<small>ad fees</small>' : '<span class="is-muted">–</span>') : neg(p.fees)) + '</td>' +
        '<td class="is-strong">' + k(p.income) + '</td><td>' + (p.payouts ? k(p.paid) + '<small>' + plural(p.payouts, 'payout') + '</small>' : '<span class="is-muted">–</span>') + '</td>' +
        '<td>' + (w ? (w.since ? k(w.aud) + '<small>since ' + esc(short(w.since)) + '</small>' : '<small>no payouts recorded</small>') : '<span class="is-muted">–</span>') + '</td></tr>';
    });
    var foot = '<tr><th scope="row">Total</th><td></td><td>' + k(platRows(R).reduce(function (s, p) { return s + p.sold; }, 0)) + '</td><td>' + neg(R.fees + R.ad) + '</td><td>' + k(R.income) + '</td><td>' +
      k(platRows(R).reduce(function (s, p) { return s + p.paid; }, 0)) + '</td><td></td></tr>';
    var waitSum = 0, waitNone = 0;
    Object.keys(wt).forEach(function (key) { if (wt[key].since) waitSum += wt[key].aud; else if (Math.abs(wt[key].aud) > 0.5) waitNone++; });
    var expLines = line('Platform and payment fees', neg(R.fees)) + line('BuiltByBit ad fees', neg(R.ad)) + line('Conversion to A$', neg(R.conv)) + line('Withdrawal fees', neg(R.wfee)) +
      Object.keys(R.cats).sort(function (a, b) { return R.cats[b] - R.cats[a]; }).map(function (c) { return line(esc(c), neg(R.cats[c])); }).join('') +
      line('Total expenses', m(R.expenses), 'is-total');
    var fyR = compute(F.fy + '-07-01', (F.fy + 1) + '-06-30');
    var legacy = {};
    F.D.weeks.forEach(function (w) { var key = w.week_ending.slice(0, 7); legacy[key] = (legacy[key] || 0) + num(w.revenue); });
    var months = Object.keys(fyR.months).sort().map(function (key) {
      var mm = fyR.months[key];
      return '<tr><th scope="row">' + esc(monthName(key)) + '</th><td>' + k(mm.inc) + '</td><td>' + neg(mm.exp) + '</td><td class="is-strong">' + k(mm.inc - mm.gst - (mm.exp - mm.cred)) + '</td><td>' + (gs ? m(mm.gst - mm.cred) : '<span class="is-muted">–</span>') + '</td>' +
        '<td>' + (legacy[key] ? k(legacy[key]) : '<span class="is-muted">–</span>') + '</td></tr>';
    });
    return '<div class="adm-hp adm-kpi"><div class="adm-kpi-grid">' +
        kpi('Income', k(R.income), per.label + (R.gst ? ', ' + m(R.gst) + ' of it GST' : '')) +
        kpi('Expenses', k(R.expenses), R.income > 0 ? pct(R.expenses / R.income) + ' of income' : '') +
        kpi('Profit', k(R.profit), R.incomeEx > 0 ? pct(R.profit / R.incomeEx) + ' margin, ex GST' : 'ex GST') +
        kpi('Tax account should hold', k(res.total), m(Math.max(0, res.need)) + ' income tax' + (gs ? ' + ' + m(Math.max(0, res.gstHold)) + ' GST' : ''),
          'Income tax owed this year so far (' + m(res.L) + ') less PAYG instalments paid (' + m(res.paid) + ')' + (gs ? ', plus GST for quarters not lodged yet (' + m(res.gstHold) + ')' : '') + '.') +
      '</div></div>' +
      card('Sales to bank', 'every platform, from the sale to your account', table(['Platform', 'Kind', 'Sold', 'Fees', 'Income', 'Paid out', 'Not paid out yet'], rows, foot) +
        '<p class="adm-hint fin2-note">Merchant of record: income is the payout (at the RBA rate the day it was sent), plus BuiltByBit ad fees added back. Own sales: income is the full price on the sale day. A$ at the RBA rate. ' +
        (waitSum ? k(waitSum) + ' sold is still on platforms. ' : '') + (waitNone ? plural(waitNone, 'platform') + ' with sales ' + (waitNone === 1 ? 'has' : 'have') + ' no payouts recorded yet (Payouts tab). ' : '') +
        (R.unbooked ? plural(R.unbooked, 'payout') + ' in this period need details before their conversion counts.' : '') + '</p>') +
      card('Expenses', per.label, expLines) +
      card('Month by month', 'FY ' + fyLabel(F.fy), table(['Month', 'Income', 'Expenses', 'Profit (ex GST)', 'Net GST', 'Legacy bank log'], months, null) +
        '<p class="adm-hint fin2-note">Legacy bank log is the weekly deposits from Legacy Finances, kept to cross-check: deposits land after payout delays, so months differ.</p>');
  }

  function vSales() {
    var per = period(), R = compute(per.from, per.to), gs = gstFrom(), fs = F.D.fs;
    var rows = platRows(R).filter(function (p) { return p.n; }).map(function (p) {
      return '<tr><th scope="row">' + platCell(p.key) + '</th><td>' + p.n + '</td><td>' + (p.gUsd ? usd(p.gUsd) : '<span class="is-muted">–</span>') + '</td><td>' + k(p.sold) + '</td>' +
        '<td>' + (p.mor ? '<small>kept by ' + (p.key === 'builtbybit' ? 'Tebex' : PLAT[p.key].name) + '</small>' : neg(p.fees)) + '</td>' +
        '<td>' + (p.mor ? '<small>overseas (MoR)</small>' : k(p.au)) + '</td><td>' + (p.mor ? '' : k(p.unk)) + '</td><td>' + (p.mor ? '' : k(p.fo)) + '</td>' +
        '<td>' + (p.mor ? '<span class="is-muted">GST-free</span>' : p.platGst ? '<small>Roblox handles</small>' : gs ? m(p.gst) : '<span class="is-muted">not registered</span>') + '</td></tr>';
    });
    var f = F.form && F.form.type === 'sale' ? F.form : null, x = f && f.id ? F.D.manual.filter(function (s) { return s.id === f.id; })[0] : (f && f.prefill) || null;
    var form = f ? '<div class="fin2-form">' + (f.id ? '<p class="adm-fin-editing">Editing the sale from ' + esc(long(x.sold_on)) + '</p>' : '') + '<div class="adm-fin-form adm-fin-form4">' +
        fld('Date', inp('f2sDate', x ? x.sold_on : today(), ' type="date"')) +
        fld('How it was paid', sel('f2sPlat', MANUAL, x ? x.platform : 'payid')) +
        fld('Currency', sel('f2sCur', [['AUD', 'A$'], ['USD', 'US$']], x ? x.currency : 'AUD')) +
        fld('Amount', inp('f2sAmt', x ? inVal(x.amount) : '', ' inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
        fld('Fee', inp('f2sFee', x ? inVal(x.fee) : '', ' inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
        fld('Buyer country', inp('f2sCountry', x ? x.buyer_country : '', ' maxlength="2" placeholder="AU, US… blank if unknown" autocomplete="off"')) +
        fld('What was sold', inp('f2sDesc', x ? x.description : '', ' maxlength="300" placeholder="e.g. Commission: UI for a client"'), 'adm-fin-span2') +
        fld('Note', inp('f2sNote', x ? x.note : '', ' maxlength="500"'), 'adm-fin-span2') +
      '</div><div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" data-f2="sale-save">' + (f.id ? 'Save changes' : 'Add sale') + '</button>' +
        '<button class="btn btn-ghost adm-btn-sm" type="button" data-f2="form-close">Cancel</button>' + (f.id ? '<button class="btn btn-ghost adm-btn-sm fin2-del" type="button" data-f2="sale-del">Delete</button>' : '') + '</div></div>' : '';
    var man = F.D.manual.filter(function (s) { return s.sold_on >= per.from && s.sold_on <= per.to; }).map(function (s) {
      var cur = String(s.currency || 'AUD').toUpperCase();
      return '<tr class="fin2-click" data-f2-sale="' + esc(s.id) + '" tabindex="0"><th scope="row">' + esc(short(s.sold_on)) + '</th><td>' + esc((MANUAL.filter(function (x2) { return x2[0] === s.platform; })[0] || [0, s.platform])[1]) + '</td>' +
        '<td>' + esc(s.description || '') + '</td><td>' + (cur === 'USD' ? usd(s.amount) : m(s.amount)) + '</td><td>' + (num(s.fee) ? neg(toAud(F.D, num(s.fee), cur, s.sold_on)) : '<span class="is-muted">–</span>') + '</td><td>' + esc(s.buyer_country || 'Unknown') + '</td></tr>';
    });
    return card('Sales by platform', per.label + ', A$ at the RBA rate on each sale day', table(['Platform', 'Sales', 'Sold (US$)', 'Sold (A$)', 'Fees', 'Australia', 'Unknown', 'Overseas', 'GST'], rows, null) +
        '<p class="adm-hint fin2-note">' + (gs ? 'GST from ' + esc(long(gs)) + ': 1/11 of Australian sales' + (fs.unknown_country_is_au ? ' and sales with no known country' : '') + '. coldd.dev uses the GST worked out at checkout.' : 'GST is off: set the start date and ABN in Site Management > GST.') +
        (fs.creatorstore_platform_gst ? ' Creator Store GST is left to Roblox (Settings).' : '') + '</p>') +
      card('Sales outside the platforms', 'PayID, direct PayPal, commissions', form + table(['Date', 'Paid by', 'What', 'Amount', 'Fee', 'Country'], man, null),
        f ? '' : '<button class="btn btn-secondary adm-btn-sm" type="button" data-f2="sale-new">Add sale</button>');
  }

  function payoutForm() {
    var f = F.form, p = f.id ? F.D.poById[f.id] : f.prefill || {};
    return '<div class="fin2-form">' + (f.id ? '<p class="adm-fin-editing">Editing the ' + esc(SRC[p.source] || p.source) + ' payout from ' + esc(long(p.paid_on)) + (/^stripe/.test(p.origin) ? ' (synced from Stripe: amounts come from Stripe)' : '') + '</p>' : '') +
      '<div class="adm-fin-form adm-fin-form4">' +
        fld('From', sel('f2pSrc', Object.keys(SRC).map(function (s) { return [s, SRC[s]]; }), p.source || 'tebex')) +
        fld('Sent on', inp('f2pSent', p.sent_on || '', ' type="date"')) +
        fld('Amount sent', inp('f2pAmt', inVal(p.sent_amount), ' inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
        fld('Sent in', sel('f2pCur', [['USD', 'US$'], ['AUD', 'A$']], p.sent_currency || 'USD')) +
        fld('Landed in the bank on', inp('f2pPaid', p.paid_on || today(), ' type="date"')) +
        fld('Landed (A$)', inp('f2pLanded', inVal(p.landed_aud), ' inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
        fld('Withdrawal fee', inp('f2pFee', num(p.extra_fee) ? inVal(p.extra_fee) : '', ' inputmode="decimal" autocomplete="off" placeholder="e.g. 2.00 for ClearlyDev"')) +
        fld('Fee in', sel('f2pFeeCur', [['USD', 'US$'], ['AUD', 'A$']], p.extra_fee_currency || p.sent_currency || 'USD')) +
        fld('First sale day it covers', inp('f2pFrom', p.covers_from || '', ' type="date"')) +
        fld('Last sale day it covers', inp('f2pTo', p.covers_to || '', ' type="date"')) +
        fld('Note', inp('f2pNote', p.note || '', ' maxlength="500"'), 'adm-fin-span2') +
      '</div><p class="adm-hint">For Tebex and ClearlyDev, enter the US$ amount from the withdrawal and the A$ that landed. Sale days are optional for merchant-of-record payouts; for own sales they let the page work out conversion.</p>' +
      '<div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" data-f2="payout-save">' + (f.id ? 'Save changes' : 'Add payout') + '</button><button class="btn btn-ghost adm-btn-sm" type="button" data-f2="form-close">Cancel</button>' +
        (f.id && !/^stripe/.test(p.origin) ? '<button class="btn btn-ghost adm-btn-sm fin2-del" type="button" data-f2="payout-del">Delete</button>' : '') + '</div></div>';
  }
  function vPayouts() {
    var per = period(), D = F.D, wt = waiting();
    var list = D.payouts.filter(function (p) { return p.paid_on >= per.from && p.paid_on <= per.to; });
    var rows = list.map(function (p) {
      var c = D.po[p.id], sent = p.sent_amount == null ? '<span class="is-muted">–</span>' : (c.cur === 'USD' ? usd(p.sent_amount) : m(p.sent_amount)) + (p.sent_on ? '<small>' + esc(short(p.sent_on)) + '</small>' : '');
      var conv = c.booked ? neg(c.conv) + (c.got && c.rba ? '<small>' + c.got.toFixed(4) + ' vs RBA ' + c.rba.toFixed(4) + '</small>' : '') : '<span class="is-muted">–</span>';
      var cov = c.coverTo ? (c.coverFrom ? esc(short(c.coverFrom)) + ' to ' : 'to ') + esc(short(c.coverTo)) : '<span class="is-muted">–</span>';
      return '<tr class="fin2-click" data-f2-payout="' + esc(p.id) + '" tabindex="0"><th scope="row">' + esc(short(p.paid_on)) + '</th><td>' + esc(SRC[p.source] || p.source) + (c.mor ? '<small>merchant of record</small>' : '') + '</td>' +
        '<td>' + sent + '</td><td>' + (c.landed == null ? '<span class="is-muted">–</span>' : m(c.landed)) + '</td><td>' + (c.mor ? k(c.income) : '<span class="is-muted">counted at sale</span>') + '</td>' +
        '<td>' + conv + '</td><td>' + (c.feeAud ? neg(c.feeAud) : '<span class="is-muted">–</span>') + '</td><td>' + cov + '</td><td>' + (c.note ? badge(c.note, 'warn') : badge('OK', 'ok')) + '</td></tr>';
    });
    var waitRows = Object.keys(wt).filter(function (key) { return Math.abs(wt[key].aud) > 0.005; }).map(function (key) {
      var w = wt[key];
      return '<tr><th scope="row">' + platCell(key) + '</th><td>' + (w.usd ? usd(w.usd) : '') + '</td><td>' + k(w.aud) + '</td><td>' + (w.since ? 'since ' + esc(long(w.since)) : 'no payouts recorded yet') + '</td></tr>';
    });
    return card('Payouts', per.label, (F.form && F.form.type === 'payout' ? payoutForm() : '') +
        table(['Landed', 'From', 'Sent', 'Landed (A$)', 'Income', 'Conversion', 'Fee', 'Covers sales', ''], rows, null) +
        '<p class="adm-hint fin2-note">Stripe payouts sync on their own every hour. Tebex, ClearlyDev, Creator Store, Payhip and DevEx payouts come from you: add them here, or import the bank statement and turn deposits into payouts on the Bank tab.</p>',
        F.form && F.form.type === 'payout' ? '' : '<button class="btn btn-secondary adm-btn-sm" type="button" data-f2="payout-new">Add payout</button>') +
      card('Not paid out yet', 'net sold since each platform\'s last recorded payout, at today\'s rate', table(['Platform', 'US$', 'A$', ''], waitRows, null));
  }

  function bankLink(b) {
    var D = F.D;
    if (b.kind === 'payout') {
      var p = b.payout_id && D.poById[b.payout_id];
      return p ? '<button type="button" class="fin2-link" data-f2-payout="' + esc(p.id) + '">' + esc(SRC[p.source] || p.source) + ' payout</button>' : '<button type="button" class="btn btn-secondary adm-btn-sm" data-f2-mkpayout="' + esc(b.id) + '">Add payout</button>';
    }
    if (b.kind === 'expense') {
      var e = b.expense_id && D.expById[b.expense_id];
      return e ? '<button type="button" class="fin2-link" data-f2-exp="' + esc(e.id) + '">' + esc(e.vendor || e.category) + '</button>' : '<button type="button" class="btn btn-secondary adm-btn-sm" data-f2-mkexp="' + esc(b.id) + '">Add expense</button>';
    }
    if (b.kind === 'income') return '<button type="button" class="btn btn-secondary adm-btn-sm" data-f2-mksale="' + esc(b.id) + '">Add sale</button>';
    return '';
  }
  function vBank() {
    var D = F.D, per = period(), v = F.bankView;
    var inPer = D.bank.filter(function (b) { return b.txn_date >= per.from && b.txn_date <= per.to; });
    var counts = { unsorted: 0, in: 0, payout: 0, expense: 0 };
    inPer.forEach(function (b) { if (b.kind === 'unsorted') counts.unsorted++; if (b.amount > 0) counts.in++; if (b.kind === 'payout') counts.payout++; if (b.kind === 'expense') counts.expense++; });
    var list = inPer.filter(function (b) { return v === 'all' || (v === 'unsorted' ? b.kind === 'unsorted' : v === 'in' ? b.amount > 0 : b.kind === v); });
    var rows = list.slice(0, 400).map(function (b) {
      return '<tr><th scope="row">' + esc(short(b.txn_date)) + '</th><td class="fin2-desc">' + esc(b.description) + '</td><td class="' + (b.amount > 0 ? 'is-up' : '') + '">' + (b.amount > 0 ? '+' : '') + m(b.amount) + '</td>' +
        '<td><select class="adm-input fin2-kind" data-f2-kind="' + esc(b.id) + '" aria-label="Kind">' + KINDS.map(function (x) { return '<option value="' + x[0] + '"' + (b.kind === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></td>' +
        '<td>' + bankLink(b) + '</td></tr>';
    });
    var seg = '<div class="adm-seg fin2-subseg" role="group" aria-label="Show">' + [['unsorted', 'To sort', counts.unsorted], ['in', 'Deposits', counts.in], ['payout', 'Payouts', counts.payout], ['expense', 'Expenses', counts.expense], ['all', 'All', inPer.length]].map(function (x) {
      return '<button type="button" data-f2-bank="' + x[0] + '"' + (v === x[0] ? ' class="active"' : '') + '>' + x[1] + ' <em>' + x[2] + '</em></button>';
    }).join('') + '</div>';
    var last = D.bank.length ? D.bank[0].txn_date : null;
    return card('Bank statement', last ? 'CommBank, imported up to ' + esc(long(last)) : 'CommBank', '<div class="fin2-drop" id="fin2Drop"><label class="btn btn-primary adm-btn-sm">Import NetBank CSV<input type="file" id="fin2Csv" accept=".csv,text/csv" hidden /></label>' +
        '<span>or drop the CSV here. Export it from NetBank: account > Export > CSV. Rows already imported are skipped.</span></div>' + (F.importMsg ? '<p class="adm-hint fin2-note">' + esc(F.importMsg) + '</p>' : '')) +
      card('Transactions', per.label, seg + table(['Date', 'Description', 'Amount', 'Kind', 'Linked to'], rows, null, 'fin2-bank') +
        (list.length > 400 ? '<p class="adm-hint">Showing the newest 400 of ' + list.length + '.</p>' : '') +
        '<p class="adm-hint fin2-note">Deposits from Tebex, Stripe, PayPal, Kraken and Payhip become payouts on import, and card charges are linked to expenses already logged. Own transfers and personal spending stay out of the books.</p>');
  }

  function expForm() {
    var f = F.form, D = F.D, e = f.id ? D.expById[f.id] : f.prefill || {};
    var cats = BASE_CATS.concat(D.cats).filter(function (c, i, a) { return a.indexOf(c) === i; }).sort();
    var vendors = D.exp.map(function (x) { return x.vendor; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
    f.receipts = f.receipts || (e.receipts || []).slice(); f.added = f.added || []; f.removed = f.removed || [];
    return '<div class="fin2-form">' + (f.id ? '<p class="adm-fin-editing">Editing the ' + esc(m(e.amount)) + ' expense from ' + esc(long(e.spent_on)) + '</p>' : '') +
      '<div class="adm-fin-form adm-fin-form4">' +
        fld('Date', inp('f2eDate', e.spent_on || today(), ' type="date"')) +
        fld('Amount (A$)', inp('f2eAmt', inVal(e.amount), ' inputmode="decimal" autocomplete="off" placeholder="0.00"')) +
        fld('Category', '<input class="adm-input" id="f2eCat" list="f2eCats" value="' + esc(e.category || '') + '" placeholder="Choose or type a new one" autocomplete="off" /><datalist id="f2eCats">' + cats.map(function (c) { return '<option value="' + esc(c) + '"></option>'; }).join('') + '</datalist>') +
        fld('Paid to', '<input class="adm-input" id="f2eVendor" maxlength="80" list="f2eVendors" value="' + esc(e.vendor || '') + '" autocomplete="off" /><datalist id="f2eVendors">' + vendors.map(function (c) { return '<option value="' + esc(c) + '"></option>'; }).join('') + '</datalist>') +
        fld('Payment processor', sel('f2ePay', PAY_METHODS.map(function (p) { return [p, p]; }), e.payment_method || 'Debit Card')) +
        fld('GST credit (A$)', '<span class="fin2-gstin">' + inp('f2eGst', e.gst_aud == null ? '' : inVal(e.gst_aud), ' inputmode="decimal" autocomplete="off" placeholder="none"') + '<button type="button" class="btn btn-ghost adm-btn-sm" data-f2="gst-11" title="1/11 of the amount, for an Australian tax invoice that includes GST">1/11</button></span>') +
        fld('Reason', inp('f2eNote', e.note || '', ' maxlength="300" placeholder="e.g. Thumbnails for Catch a Fish"'), 'adm-fin-span2') +
        fld('Notes', '<textarea class="adm-input adm-fin-notes" id="f2eNotes" maxlength="1000" rows="3">' + esc(e.notes || '') + '</textarea>', 'adm-fin-span2') +
        '<div class="adm-field adm-fin-span2"><span>Receipts</span><div class="fin2-rcpts" id="f2eRcpts">' + rcptList(f) + '</div></div>' +
      '</div><p class="adm-hint">GST credit only for a tax invoice from an Australian GST-registered business (it shows GST or an ABN). Overseas services like Anthropic or Discord have none unless they charged Australian GST.</p>' +
      '<div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" data-f2="exp-save">' + (f.id ? 'Save changes' : 'Add expense') + '</button><button class="btn btn-ghost adm-btn-sm" type="button" data-f2="form-close">Cancel</button>' +
        (f.id ? '<button class="btn btn-ghost adm-btn-sm fin2-del" type="button" data-f2="exp-del">Delete</button>' : '') + '</div></div>';
  }
  function rcptList(f) {
    return f.receipts.map(function (r) {
      return '<span class="fin2-rcpt"><button type="button" class="fin2-link" data-f2-open="' + esc(r.path) + '">' + esc(r.name || 'Receipt') + '</button><button type="button" class="fin2-x" data-f2-unrcpt="' + esc(r.path) + '" aria-label="Remove">×</button></span>';
    }).join('') + (f.uploading ? '<span class="adm-hint">Uploading…</span>' : '') +
      '<label class="btn btn-ghost adm-btn-sm">Add receipt<input type="file" id="f2eFiles" accept="image/*,application/pdf" multiple hidden /></label>';
  }
  function vExpenses() {
    var per = period(), R = compute(per.from, per.to), D = F.D;
    var list = D.exp.filter(function (e) { return e.spent_on >= per.from && e.spent_on <= per.to && (!F.expCat || e.category === F.expCat); });
    var cats = Object.keys(R.cats).sort();
    var rows = list.map(function (e) {
      var n = (e.receipts || []).length;
      return '<tr class="fin2-click" data-f2-exp="' + esc(e.id) + '" tabindex="0"><th scope="row">' + esc(short(e.spent_on)) + '</th><td>' + esc(e.vendor || '') + (e.note ? '<small>' + esc(e.note) + '</small>' : '') + '</td><td>' + esc(e.category) + '</td>' +
        '<td>' + m(e.amount) + '</td><td>' + (e.gst_aud == null ? '<span class="is-muted">–</span>' : m(e.gst_aud)) + '</td><td>' + (n ? plural(n, 'receipt') : '<span class="is-muted">none</span>') + '</td></tr>';
    });
    var filter = sel('fin2ExpCat', [['', 'All categories']].concat(cats.map(function (c) { return [c, c]; })), F.expCat);
    return card('Expenses', per.label, line('Logged expenses', m(R.logged)) + line('Platform and payment fees (from sales)', m(R.fees)) + line('BuiltByBit ad fees (from sales)', m(R.ad)) +
        line('Conversion to A$ (from payouts)', m(R.conv)) + line('Withdrawal fees (from payouts)', m(R.wfee)) + line('Total', m(R.expenses), 'is-total') +
        (gstFrom() ? line('GST credits', m(R.credits)) : '')) +
      card('Expense log', plural(list.length, 'expense'), (F.form && F.form.type === 'exp' ? expForm() : '') + '<div class="fin2-filter">' + filter + '</div>' +
        table(['Date', 'Paid to', 'Category', 'Amount', 'GST credit', 'Receipts'], rows, null),
        F.form && F.form.type === 'exp' ? '' : '<button class="btn btn-secondary adm-btn-sm" type="button" data-f2="exp-new">Add expense</button>');
  }

  function vTax() {
    var D = F.D, fy = F.fy, fl = fyLabel(fy), gs = gstFrom(), t = today(), res = reserve(), rateI = num(D.ts.instalment_rate);
    var qRows = quarters(fy).map(function (qq) {
      var R = compute(qq.from, qq.to), gFrom = gs && gs > qq.from ? gs : qq.from, G = gs && gs <= qq.to ? compute(gFrom, qq.to) : null;
      var ws = weeksIn(qq.from, qq.to), t1 = R.incomeEx + sumW(ws, 'tcg_revenue');
      var rec = D.inst.filter(function (x) { return x.fy === fl && x.quarter === qq.q; })[0] || null;
      return '<tr' + (qq.from > t ? ' class="is-empty"' : '') + '><th scope="row">Q' + qq.q + ' <small>' + esc(qq.label) + '</small></th>' +
        '<td>' + (G ? m(G.g1) : '<span class="is-muted">–</span>') + '</td><td>' + (G ? m(G.gst) : '<span class="is-muted">–</span>') + '</td><td>' + (G ? m(G.credits) : '<span class="is-muted">–</span>') + '</td>' +
        '<td class="is-strong">' + (G ? m(G.gst - G.credits) : '<span class="is-muted">–</span>') + '</td><td>' + m(t1) + '<small>' + m(t1 * rateI) + ' at ' + pct(rateI, 2) + '</small></td>' +
        '<td><input class="adm-fin-in" type="text" inputmode="decimal" autocomplete="off" data-f2-inst="' + qq.q + '" value="' + esc(rec && rec.amount_paid != null ? inVal(rec.amount_paid) : '') + '" placeholder="–" aria-label="Q' + qq.q + ' PAYG paid" /></td>' +
        '<td><input class="adm-input adm-fin-date" type="date" data-f2-instd="' + qq.q + '" value="' + esc(rec && rec.paid_on || '') + '" aria-label="Q' + qq.q + ' paid on" /></td><td>' + esc(long(qq.due)) + '</td></tr>';
    });
    var per = period(), detail = '';
    if (per.q && gs && gs <= per.to) {
      var G = compute(gs > per.from ? gs : per.from, per.to);
      detail = card('BAS for ' + esc(per.label), gs > per.from ? 'from your GST start date, ' + esc(long(gs)) : 'simpler BAS', line('G1 Total sales (including GST)', m(G.g1)) +
        line('&nbsp;&nbsp;Australian (taxable) sales', m(G.taxable)) + line('&nbsp;&nbsp;GST-free: merchant-of-record payouts and overseas buyers', m(G.gstFree)) +
        (G.platGst ? line('&nbsp;&nbsp;Creator Store (GST handled by Roblox)', m(G.platGst)) : '') +
        line('1A GST on sales', m(G.gst)) + line('1B GST on purchases', m(G.credits)) + line(G.gst - G.credits >= 0 ? 'GST to pay' : 'GST refund', m(Math.abs(G.gst - G.credits)), 'is-total') +
        '<p class="adm-hint fin2-note">Cash basis. Lodge by ' + esc(long(per.q.due)) + '. TCG sales are not included: add them to G1 yourself if they are under this ABN.</p>');
    }
    var ws = weeksIn(fy + '-07-01', (fy + 1) + '-06-30');
    var wRows = ws.slice().reverse().map(function (w) {
      function cell(f) { return '<td><input class="adm-fin-in" type="text" inputmode="decimal" autocomplete="off" data-f2-week="' + esc(w.week_ending) + '" data-f2-wf="' + f + '" value="' + esc(w[f] == null || num(w[f]) === 0 ? '' : inVal(w[f])) + '" placeholder="–" /></td>'; }
      return '<tr><th scope="row">' + esc(short(w.week_ending)) + '</th>' + cell('tcg_revenue') + cell('tcg_expenses') + cell('other_income') + cell('other_withheld') + '</tr>';
    });
    return card('GST and PAYG instalments', 'FY ' + fl, (gs ? '' : '<p class="adm-hint fin2-note">GST is off until you set the start date and ABN in Site Management > GST; until then G1, 1A and 1B stay empty.</p>') +
        table(['Quarter', 'G1 sales', '1A GST', '1B credits', 'Net GST', 'PAYG income (T1)', 'PAYG paid', 'Paid on', 'Due'], qRows, null, 'fin2-bas')) + detail +
      card('Income tax', 'this year so far', line('coldd profit (ex GST)', m(res.R.profit)) + line('TCG profit', m(res.tr - res.te)) + line('Job pay and other income', m(res.oi)) + line('Taxable income', m(res.P), 'is-total') +
        line('Tax on brackets', m(res.tax.income)) + line('Low income tax offset', '-' + m(res.tax.lito)) + line('Medicare levy', m(res.tax.medicare)) +
        (res.W ? line('Tax withheld from your pay', '-' + m(res.W)) : '') + line('Owed so far (at least the instalment rate on income)', m(res.L), 'is-total') +
        line('PAYG instalments paid', '-' + m(res.paid)) + line('Income tax to hold', m(res.need), 'is-total') +
        (gs ? line('GST for quarters not lodged yet', m(res.gstHold)) + line('Tax account should hold', m(res.total), 'is-total') : '')) +
      card('TCG and job income', 'by week, the same rows as Legacy Finances', table(['Week ending', 'TCG sales', 'TCG costs', 'Job pay', 'Tax withheld'], wRows, null, 'fin2-weeks'),
        '<button class="btn btn-secondary adm-btn-sm" type="button" data-f2="week-add">Add week</button>');
  }

  function vSettings() {
    var D = F.D, fs = D.fs, gs = D.gst || {};
    function sw(key, title, sub) {
      return '<div class="fin2-switch"><div><b>' + title + '</b><span>' + sub + '</span></div><label class="switch"><input type="checkbox" data-f2-set="' + key + '"' + (fs[key] ? ' checked' : '') + ' /><span class="track"></span></label></div>';
    }
    var rules = (fs.bank_rules || []).map(function (r, i) {
      return '<tr><th scope="row">' + esc(r.match) + '</th><td>' + esc((KINDS.filter(function (x) { return x[0] === r.kind; })[0] || [0, r.kind])[1]) + '</td><td>' + esc(r.source ? SRC[r.source] || r.source : '') + '</td><td>' + (r.sign === 'in' ? 'Deposits' : r.sign === 'out' ? 'Payments' : 'Both') + '</td>' +
        '<td><button type="button" class="btn btn-ghost adm-btn-sm" data-f2-unrule="' + i + '">Remove</button></td></tr>';
    });
    var st = {}; D.sync.forEach(function (s) { st[s.id] = s; });
    function syncLine(id, label) { var s = st[id]; return line(label, s ? (s.last_ok_at ? 'OK ' + new Date(s.last_ok_at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) : 'never') + (s.last_error ? ' <span class="is-neg">' + esc(s.last_error) + '</span>' : '') : 'never'); }
    return card('How income is counted', 'working assumptions, change them when the platforms confirm',
        sw('clearlydev_mor', 'ClearlyDev is the merchant of record', 'Income is what ClearlyDev pays out. Off: every ClearlyDev sale counts at full price with GST by buyer country.') +
        sw('creatorstore_platform_gst', 'Roblox handles GST on Creator Store sales', 'Creator Store sales stay out of 1A. Off: GST by buyer country (unknown counts as Australian).') +
        sw('unknown_country_is_au', 'Sales with no known buyer country count as Australian', 'The safe default for GST.') +
        sw('bbb_ad_fee_gst', 'BuiltByBit ad fees include Australian GST', 'Claims 1/11 of the ad fees as GST credits. Only with a tax invoice showing GST.')) +
      card('GST registration', '', line('GST start date', gs.gst_start_date ? esc(long(gs.gst_start_date)) : 'Not set') + line('ABN', gs.abn ? esc(gs.abn) : 'Not set') +
        '<p class="adm-hint fin2-note">Set both in Site Management > GST. Checkout starts adding GST to Australian orders from the start date.</p>') +
      card('Bank rules', 'sort imported transactions by their description',
        table(['Description contains', 'Kind', 'Payout from', 'Applies to', ''], rules, null) +
        '<div class="adm-fin-form adm-fin-form4 fin2-ruleform">' + fld('Description contains', inp('f2rMatch', '', ' maxlength="80" placeholder="e.g. CLEARLYDEV"')) +
          fld('Kind', sel('f2rKind', KINDS.filter(function (x) { return x[0] !== 'unsorted'; }), 'payout')) +
          fld('Payout from', sel('f2rSrc', [['', 'None']].concat(Object.keys(SRC).map(function (s) { return [s, SRC[s]]; })), '')) +
          fld('Applies to', sel('f2rSign', [['in', 'Deposits'], ['out', 'Payments'], ['', 'Both']], 'in')) + '</div>' +
        '<div class="adm-fin-actions"><button class="btn btn-secondary adm-btn-sm" type="button" data-f2="rule-add">Add rule</button></div>' +
        '<p class="adm-hint fin2-note">Built in: Tebex, Stripe, PayPal, Kraken and Payhip deposits are payouts; transfers to and from your own accounts are own transfers. Your rules run first.</p>') +
      card('Sync', 'RBA rates and Stripe, every hour', syncLine('rates', 'RBA exchange rates') + syncLine('stripe', 'Stripe transactions and payouts') +
        '<div class="adm-fin-actions"><button class="btn btn-secondary adm-btn-sm" type="button" data-f2="sync"' + (F.busy ? ' disabled' : '') + '>' + (F.busy ? 'Syncing…' : 'Sync now') + '</button></div>');
  }

  /* ---- Saving ---- */
  function save(promise, okMsg) {
    F.busy = true;
    return q(promise).then(function (d) { F.busy = false; if (okMsg) toast(okMsg, true); return reload().then(function () { return d; }); }, function (e) { F.busy = false; fail(e); throw e; });
  }
  function closeForm() {
    var f = F.form;
    if (f && f.type === 'exp' && f.added && f.added.length) sb().storage.from(RCPT).remove(f.added);
    F.form = null; renderBody();
  }
  function saveSale() {
    var f = F.form, date = val('f2sDate'), amt = inNum(val('f2sAmt')), fee = inNum(val('f2sFee')), c = val('f2sCountry').toUpperCase();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast('Pick a date.', false);
    if (!(amt > 0)) return toast('Enter an amount above zero.', false);
    if (fee != null && !(fee >= 0)) return toast('The fee must be a number.', false);
    if (c && !/^[A-Z]{2}$/.test(c)) return toast('Use a two-letter country code, like AU or US.', false);
    var row = { sold_on: date, platform: val('f2sPlat'), currency: val('f2sCur'), amount: amt, fee: fee || 0, buyer_country: c || null, description: val('f2sDesc'), note: val('f2sNote') || null, updated_at: new Date().toISOString() };
    F.form = null;
    save(f.id ? sb().from('fin_manual_sales').update(row).eq('id', f.id) : sb().from('fin_manual_sales').insert(row), f.id ? 'Sale saved' : 'Sale added').catch(function () { F.form = f; renderBody(); });
  }
  function savePayout() {
    var f = F.form, paid = val('f2pPaid'), amt = inNum(val('f2pAmt')), landed = inNum(val('f2pLanded')), fee = inNum(val('f2pFee'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paid)) return toast('Pick the day it landed in the bank.', false);
    if (amt == null && landed == null) return toast('Enter the amount sent or the amount that landed.', false);
    if ((amt != null && !(amt > 0)) || (landed != null && !(landed > 0)) || (fee != null && !(fee >= 0))) return toast('Amounts must be numbers above zero.', false);
    var from = val('f2pFrom') || null, to = val('f2pTo') || null;
    if (from && to && from > to) return toast('The first sale day is after the last one.', false);
    var row = { source: val('f2pSrc'), sent_on: val('f2pSent') || null, sent_amount: amt, sent_currency: amt != null ? val('f2pCur') : null, paid_on: paid, landed_aud: landed,
      extra_fee: fee || 0, extra_fee_currency: fee ? val('f2pFeeCur') : null, covers_from: from, covers_to: to, note: val('f2pNote') || null, updated_at: new Date().toISOString() };
    var bankId = f.bankId;
    F.form = null;
    var p = f.id ? sb().from('fin_payouts').update(row).eq('id', f.id).select('id') : sb().from('fin_payouts').insert(row).select('id');
    save(p.then(function (r) {
      if (r.error || !bankId || !r.data || !r.data[0]) return r;
      return sb().from('fin_bank_txns').update({ kind: 'payout', payout_id: r.data[0].id }).eq('id', bankId).then(function (r2) { return r2.error ? r2 : r; });
    }), f.id ? 'Payout saved' : 'Payout added').catch(function () { F.form = f; renderBody(); });
  }
  function saveExpense() {
    var f = F.form, date = val('f2eDate'), amt = inNum(val('f2eAmt')), cat = val('f2eCat'), gst = inNum(val('f2eGst'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast('Pick a date.', false);
    if (!(amt > 0)) return toast('Enter an amount above zero.', false);
    if (!cat) return toast('Choose a category.', false);
    if (cat.length > 40) return toast('Keep the category under 40 characters.', false);
    if (gst != null && !(gst >= 0 && gst <= amt / 11 + 0.01)) return toast('GST credit can be at most 1/11 of the amount.', false);
    if (f.uploading) return toast('Wait for the receipt to finish uploading.', false);
    var D = F.D, row = { spent_on: date, amount: amt, category: cat, vendor: val('f2eVendor') || null, payment_method: val('f2ePay') || null, note: val('f2eNote') || null,
      notes: val('f2eNotes') || null, gst_aud: gst, receipts: f.receipts || [], updated_at: new Date().toISOString() };
    var bank = f.bankId && D.bank.filter(function (b) { return b.id === f.bankId; })[0];
    if (!f.id && bank) { row.source = 'bank'; row.bank_ref = bank.bank_ref; }
    var newCat = BASE_CATS.concat(D.cats).indexOf(cat) < 0 ? sb().from('finance_expense_categories').insert({ name: cat }) : Promise.resolve({});
    var removed = (f.removed || []).slice();
    F.form = null;
    save(newCat.then(function () {
      return f.id ? sb().from('finance_expenses').update(row).eq('id', f.id).select('id') : sb().from('finance_expenses').insert(row).select('id');
    }).then(function (r) {
      if (r.error) return r;
      if (removed.length) sb().storage.from(RCPT).remove(removed);
      if (!bank || !r.data || !r.data[0]) return r;
      return sb().from('fin_bank_txns').update({ kind: 'expense', expense_id: r.data[0].id }).eq('id', bank.id).then(function (r2) { return r2.error ? r2 : r; });
    }), f.id ? 'Expense saved' : 'Expense added').catch(function () { F.form = f; renderBody(); });
  }
  function prepFile(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1024 * 1024) return Promise.resolve(file);
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { resolve(b && b.size < file.size ? b : file); }, 'image/jpeg', 0.88);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }
  function uploadFiles(files) {
    var f = F.form, list = Array.prototype.slice.call(files || []).slice(0, 10);
    if (!f || f.type !== 'exp' || !list.length) return;
    f.uploading = (f.uploading || 0) + list.length; drawRcpts();
    var chain = Promise.resolve();
    list.forEach(function (file) {
      chain = chain.then(function () { return prepFile(file); }).then(function (blob) {
        if (blob.size > 10 * 1024 * 1024) throw new Error('it is over 10 MB');
        var type = blob.type || file.type || '';
        if (!/^image\/|^application\/pdf$/.test(type)) throw new Error('only images and PDFs');
        var ext = type === 'application/pdf' ? 'pdf' : type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'image/gif' ? 'gif' : /hei[cf]/.test(type) ? 'heic' : 'jpg';
        var path = today().slice(0, 7) + '/' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)) + '.' + ext;
        return sb().storage.from(RCPT).upload(path, blob, { contentType: type, upsert: false }).then(function (r) {
          if (r.error) throw r.error;
          if (F.form === f) { f.receipts.push({ path: path, name: String(file.name || 'receipt').slice(0, 120), type: type, size: blob.size }); f.added.push(path); }
          else sb().storage.from(RCPT).remove([path]);
        });
      }).catch(function (e) { toast('Could not add ' + (file.name || 'the receipt') + ': ' + ((e && e.message) || 'upload failed'), false); })
        .then(function () { f.uploading = Math.max(0, f.uploading - 1); if (F.form === f) drawRcpts(); });
    });
  }
  function drawRcpts() { var box = $('f2eRcpts'); if (box && F.form) box.innerHTML = rcptList(F.form); }
  function openReceipt(path) {
    var w = window.open('', '_blank');
    sb().storage.from(RCPT).createSignedUrl(path, 3600).then(function (r) {
      var url = r && r.data && r.data.signedUrl;
      if (url && w) w.location = url; else { if (w) w.close(); toast('Could not open the receipt.', false); }
    });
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
    var D = F.D, desc = t.description.toUpperCase(), rules = (D.fs.bank_rules || []).concat(DEFAULT_RULES);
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
    F.importMsg = 'Reading ' + file.name + '…'; renderBody();
    file.text().then(function (text) {
      var rows = parseNetbank(text);
      if (!rows.length) throw new Error('No transactions found. Export the CSV from NetBank (date, amount, description, balance).');
      return Promise.all(rows.map(function (t) { return sha1(t.raw); })).then(function (hashes) {
        // Expenses imported from the bank before (Legacy Finances) carry cba:<posted day>:<amount>:<sha1(description)>.
        var seen = {}, legacy = {};
        D.exp.forEach(function (e) {
          var x = /^cba:(\d{4}-\d{2}-\d{2}):([\d.]+):([0-9a-f]+)/.exec(e.bank_ref || ''), key;
          if (x) { key = x[1] + '|' + Number(x[2]).toFixed(2); (legacy[key] = legacy[key] || []).push({ e: e, h: x[3] }); }
        });
        var linkedExp = {}, linkedPo = {};
        D.bank.forEach(function (b) { if (b.expense_id) linkedExp[b.expense_id] = 1; if (b.payout_id) linkedPo[b.payout_id] = 1; });
        var fresh = [];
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
        if (!fresh.length) return { added: 0, total: rows.length, payouts: 0 };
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
      F.importMsg = r.added ? plural(r.added, 'new transaction') + ' imported (' + (r.total - r.added) + ' already there): ' + r.linked + ' linked to expenses or payouts, ' + plural(r.payouts, 'new payout') + ' from deposits, ' + r.unsorted + ' to sort.' : 'Nothing new: ' + (r.total === 1 ? 'that transaction was' : 'all ' + r.total + ' transactions were') + ' already imported.';
      F.bankView = 'unsorted';
      return reload();
    }).catch(function (e) { F.importMsg = 'Import failed: ' + ((e && e.message) || 'error'); renderBody(); });
  }

  /* ---- Events ---- */
  function nextSunday(s) { var w = dD(s).getUTCDay(); return add(s, w === 0 ? 7 : 7 - w); }
  function onClick(e) {
    var t = e.target, b, D = F.D;
    if (!t.closest || !t.closest('#adm-panel-finances, .adm-range-dock')) return;
    if ((b = t.closest('[data-f2-per]'))) { F.per = b.getAttribute('data-f2-per'); renderBody(); return; }
    if (!D) return;
    if ((b = t.closest('[data-f2-tab]'))) { F.tab = b.getAttribute('data-f2-tab'); if (F.form && F.form.type !== { sales: 'sale', payouts: 'payout', expenses: 'exp' }[F.tab]) closeForm(); else renderBody(); window.scrollTo(0, 0); return; }
    if ((b = t.closest('[data-f2-bank]'))) { F.bankView = b.getAttribute('data-f2-bank'); renderBody(); return; }
    if ((b = t.closest('[data-f2-open]'))) { openReceipt(b.getAttribute('data-f2-open')); return; }
    if ((b = t.closest('[data-f2-unrcpt]'))) {
      var f = F.form, path = b.getAttribute('data-f2-unrcpt');
      f.receipts = f.receipts.filter(function (r) { return r.path !== path; });
      if (f.added.indexOf(path) >= 0) { f.added = f.added.filter(function (x) { return x !== path; }); sb().storage.from(RCPT).remove([path]); } else f.removed.push(path);
      drawRcpts(); return;
    }
    if ((b = t.closest('[data-f2-mkpayout]'))) {
      var bk = D.bank.filter(function (x) { return x.id === b.getAttribute('data-f2-mkpayout'); })[0], r = bk && ruleFor(bk);
      F.form = { type: 'payout', bankId: bk.id, prefill: { source: r && r.source || 'tebex', paid_on: bk.txn_date, landed_aud: bk.amount } }; F.tab = 'payouts'; renderBody(); window.scrollTo(0, 0); return;
    }
    if ((b = t.closest('[data-f2-mkexp]'))) {
      var bx = D.bank.filter(function (x) { return x.id === b.getAttribute('data-f2-mkexp'); })[0], vd = /Value Date:\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(bx.description);
      F.form = { type: 'exp', bankId: bx.id, prefill: { spent_on: vd ? vd[3] + '-' + vd[2] + '-' + vd[1] : bx.txn_date, amount: Math.abs(bx.amount), payment_method: 'Debit Card', notes: 'CommBank: ' + bx.description } };
      F.tab = 'expenses'; renderBody(); window.scrollTo(0, 0); return;
    }
    if ((b = t.closest('[data-f2-mksale]'))) {
      var bs = D.bank.filter(function (x) { return x.id === b.getAttribute('data-f2-mksale'); })[0];
      F.form = { type: 'sale', prefill: { sold_on: bs.txn_date, platform: 'payid', currency: 'AUD', amount: bs.amount, description: bs.description.slice(0, 300) } }; F.tab = 'sales'; renderBody(); window.scrollTo(0, 0); return;
    }
    if ((b = t.closest('[data-f2-sale]'))) { F.form = { type: 'sale', id: b.getAttribute('data-f2-sale') }; renderBody(); return; }
    if ((b = t.closest('[data-f2-payout]'))) { F.form = { type: 'payout', id: b.getAttribute('data-f2-payout') }; F.tab = 'payouts'; renderBody(); window.scrollTo(0, 0); return; }
    if ((b = t.closest('[data-f2-exp]'))) { if (F.form && F.form.type === 'exp') closeForm(); F.form = { type: 'exp', id: b.getAttribute('data-f2-exp') }; F.tab = 'expenses'; renderBody(); window.scrollTo(0, 0); return; }
    if ((b = t.closest('[data-f2-unrule]'))) {
      var rules = (D.fs.bank_rules || []).slice(); rules.splice(+b.getAttribute('data-f2-unrule'), 1);
      save(sb().from('fin_settings').update({ bank_rules: rules, updated_at: new Date().toISOString() }).eq('id', true), 'Rule removed'); return;
    }
    if (!(b = t.closest('[data-f2]'))) return;
    var a = b.getAttribute('data-f2');
    if (a === 'form-close') closeForm();
    else if (a === 'sale-new') { F.form = { type: 'sale' }; renderBody(); }
    else if (a === 'sale-save') saveSale();
    else if (a === 'sale-del') { if (window.confirm('Delete this sale?')) { var id = F.form.id; F.form = null; save(sb().from('fin_manual_sales').delete().eq('id', id), 'Sale deleted'); } }
    else if (a === 'payout-new') { F.form = { type: 'payout' }; renderBody(); }
    else if (a === 'payout-save') savePayout();
    else if (a === 'payout-del') { if (window.confirm('Delete this payout? Bank rows linked to it go back to To sort.')) { var pid = F.form.id; F.form = null; save(sb().from('fin_bank_txns').update({ kind: 'unsorted', payout_id: null }).eq('payout_id', pid).then(function () { return sb().from('fin_payouts').delete().eq('id', pid); }), 'Payout deleted'); } }
    else if (a === 'exp-new') { F.form = { type: 'exp' }; renderBody(); }
    else if (a === 'exp-save') saveExpense();
    else if (a === 'exp-del') {
      var ex = D.expById[F.form.id];
      if (ex && window.confirm('Delete this ' + m(ex.amount) + ' expense' + ((ex.receipts || []).length ? ' and its receipts' : '') + '? This cannot be undone.')) {
        var paths = (ex.receipts || []).map(function (r) { return r.path; }).concat(F.form.added || []); F.form = null;
        save(sb().from('fin_bank_txns').update({ kind: 'unsorted', expense_id: null }).eq('expense_id', ex.id).then(function () { return sb().from('finance_expenses').delete().eq('id', ex.id); }), 'Expense deleted')
          .then(function () { if (paths.length) sb().storage.from(RCPT).remove(paths); });
      }
    }
    else if (a === 'gst-11') { var amt = inNum(val('f2eAmt')); if (amt > 0) $('f2eGst').value = (Math.round(amt / 11 * 100) / 100).toFixed(2); }
    else if (a === 'rule-add') {
      var match = val('f2rMatch'); if (!match) { toast('Enter the text to look for.', false); return; }
      var list = (D.fs.bank_rules || []).concat([{ match: match.toUpperCase(), kind: val('f2rKind'), source: val('f2rSrc') || null, sign: val('f2rSign') || null }]);
      save(sb().from('fin_settings').update({ bank_rules: list, updated_at: new Date().toISOString() }).eq('id', true), 'Rule added');
    }
    else if (a === 'week-add') {
      var fy = F.fy, ws = weeksIn(fy + '-07-01', (fy + 1) + '-06-30'), last = ws.length ? ws[ws.length - 1].week_ending : null;
      var we = last ? add(last, 7) : nextSunday(add(fy + '-07-01', -1));
      save(sb().from('finance_weeks').upsert({ week_ending: we, updated_at: new Date().toISOString() }, { onConflict: 'week_ending', ignoreDuplicates: true }), 'Week added');
    }
    else if (a === 'sync') {
      F.busy = true; renderBody();
      sb().functions.invoke('mailbox-poll', { body: { action: 'fin_sync' } }).then(function (r) {
        F.busy = false;
        if (r.error || (r.data && r.data.ok === false)) toast('Sync failed: ' + ((r.data && r.data.error) || (r.error && r.error.message) || 'error'), false); else toast('Synced', true);
        return reload();
      });
    }
  }
  function onChange(e) {
    var t = e.target, D = F.D, v;
    if (!t.closest || !t.closest('#adm-panel-finances, .adm-range-dock') || !D) return;
    if (t.id === 'fin2Fy') { F.fy = +t.value; renderBody(); return; }
    if (t.id === 'fin2ExpCat') { F.expCat = t.value; renderBody(); return; }
    if (t.id === 'fin2Csv') { importCsv(t.files && t.files[0]); t.value = ''; return; }
    if (t.id === 'f2eFiles') { uploadFiles(t.files); t.value = ''; return; }
    if ((v = t.getAttribute('data-f2-kind'))) {
      var bk = D.bank.filter(function (x) { return x.id === v; })[0], kind = t.value, patch = { kind: kind };
      if (kind !== 'payout') patch.payout_id = null;
      if (kind !== 'expense') patch.expense_id = null;
      if (bk) { bk.kind = kind; }
      save(sb().from('fin_bank_txns').update(patch).eq('id', v)); return;
    }
    if ((v = t.getAttribute('data-f2-set'))) { var p = {}; p[v] = t.checked; p.updated_at = new Date().toISOString(); save(sb().from('fin_settings').update(p).eq('id', true), 'Saved'); return; }
    if ((v = t.getAttribute('data-f2-inst')) || (v = t.getAttribute('data-f2-instd'))) {
      var qn = +v, fl = fyLabel(F.fy), rec = D.inst.filter(function (x) { return x.fy === fl && x.quarter === qn; })[0] || {};
      var amtEl = t.closest('tr').querySelector('[data-f2-inst]'), dEl = t.closest('tr').querySelector('[data-f2-instd]'), amt = inNum(amtEl.value);
      if (amt != null && !(amt >= 0)) { toast('Enter a number.', false); return; }
      save(sb().from('finance_instalments').upsert({ fy: fl, quarter: qn, amount_paid: amt, paid_on: dEl.value || null, note: rec.note || null, updated_at: new Date().toISOString() }, { onConflict: 'fy,quarter' }), 'Saved');
      return;
    }
    if ((v = t.getAttribute('data-f2-week'))) {
      var n = inNum(t.value); if (n != null && !(n >= 0)) { toast('Enter a number.', false); return; }
      var row = { week_ending: v, updated_at: new Date().toISOString() }; row[t.getAttribute('data-f2-wf')] = n || 0;
      save(sb().from('finance_weeks').update(row).eq('week_ending', v), 'Saved');
    }
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var r = e.target.closest && e.target.closest('tr.fin2-click');
    if (r && e.target === r) { e.preventDefault(); r.click(); }
  }
  function onDrop(e) {
    var zone = e.target.closest && e.target.closest('#fin2Drop, #f2eRcpts');
    if (!zone) return;
    e.preventDefault();
    if (e.type === 'dragover') { zone.classList.add('is-over'); return; }
    zone.classList.remove('is-over');
    if (e.type !== 'drop') return;
    var files = e.dataTransfer && e.dataTransfer.files;
    if (zone.id === 'fin2Drop') importCsv(files && files[0]); else uploadFiles(files);
  }

  /* ---- Entry ---- */
  function render() {
    var lock = $('fin2Locked'), body = $('fin2Body');
    if (!body || !sb()) return;
    if (F.fy == null) { var t = today(); F.fy = fyOf(t); F.per = 'q' + quarters(F.fy).filter(function (qq) { return qq.from <= t; }).length; }
    var check = F.access === null ? sb().rpc('finance_allowed').then(function (r) { F.access = !r.error && r.data === true; return F.access; }) : Promise.resolve(F.access);
    check.then(function (ok) {
      var navLock = $('admNavFinLock'); if (navLock) navLock.hidden = ok;
      if (lock) lock.hidden = ok;
      if (!ok) { body.innerHTML = ''; $('fin2Tools').hidden = true; $('fin2Tabs').hidden = true; return; }
      renderBody();
      if (!F.D) load().then(renderBody, renderBody);
    });
  }
  function wire() {
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKey);
    ['dragover', 'dragleave', 'drop'].forEach(function (ev) { document.addEventListener(ev, onDrop); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  window.FINANCES = { render: render };
})();
