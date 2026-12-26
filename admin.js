(function () {
  'use strict';

  /* ================================================================
     ACCESS GATE
     Real check against the signed-in user's profiles.is_admin/role - the
     same flag every admin-* Edge Function checks server-side, not a
     separate client-side list. Async (needs a query), so the panel stays
     hidden until it resolves rather than optimistically showing it.
     ================================================================ */
  var gate = document.getElementById('admGate');
  var shell = document.getElementById('admShell');

  if (!window.coldAuth || !window.coldAuth.checkIsAdmin) {
    if (gate) gate.hidden = false;
    return;
  }
  window.coldAuth.checkIsAdmin().then(function (info) {
    if (!info.isAdmin) {
      if (gate) gate.hidden = false;
      if (shell) shell.hidden = true;
      return;
    }
    if (gate) gate.hidden = true;
    if (shell) shell.hidden = false;
    boot(info);
  });

  function boot(ADMIN) {
  window.__ADMIN_ID = ADMIN.id;

  // A focused <input type="number"> silently changes value on mouse wheel
  // scroll in every major browser - scroll the page while the cursor
  // happens to be over a still-focused price field (easy to do on a form
  // this long) and the number underneath it changes with no visual cue.
  // That's the most likely way a real robux_price ended up saved as a
  // flat 0 - blurring on wheel lets the page scroll normally without the
  // input eating it.
  document.addEventListener('wheel', function (e) {
    var el = document.activeElement;
    if (el && el.tagName === 'INPUT' && el.type === 'number' && e.target === el) el.blur();
  }, { passive: true });

  /* ================================================================
     UTILITIES
     ================================================================ */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Links that came from outside (page paths, marketplace and reseller links,
  // claim fields): only http(s) or a path on this site, never javascript: or data:.
  function safeHref(u) {
    u = String(u == null ? '' : u).trim();
    return /^https?:\/\/[^\s"'<>\\]+$/i.test(u) || /^\/(?![\/\\])[^\s"'<>\\]*$/.test(u) ? u : '#';
  }
  // A value for CSS url('...'): esc() turns ' into &#39;, which the browser
  // decodes back to ' inside a style attribute, so quotes, backslashes and
  // spaces are refused here instead of escaped.
  function cssUrl(u) {
    u = String(u == null ? '' : u).trim();
    return /^(?:https?:\/\/|\/(?![\/\\])|data:image\/[a-z0-9.+-]+;base64,)[^\s'"\\<>]*$/i.test(u) ? u : '';
  }
  // Emailed receipts are shown with no remote images, fonts or scripts.
  var RCPT_CSP = '<meta http-equiv="Content-Security-Policy" content="default-src ' + "'none'" + '; style-src ' + "'unsafe-inline'" + '; img-src data:">';
  function dialogAlert(message) {
    return window.coldDialog.alert(message, { title: 'Something went wrong' });
  }
  // Keep existing error paths concise while routing every former native alert
  // through the shared, styled dialog.
  function alert(message) { return dialogAlert(message); }
  function dialogConfirm(message, options) {
    return window.coldDialog.confirm(message, options || {});
  }
  function dialogPrompt(message, value, options) {
    return window.coldDialog.prompt(message, value, options || {});
  }
  function hsh(s) {
    var h = 5381; s = String(s);
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function rnd(seed) { return (hsh(seed) % 10000) / 10000; }
  function pick(arr, seed) { return arr[hsh(seed) % arr.length]; }

  // Sticky corner toast for save/failure feedback - a real transient popup
  // instead of static "Saved." text that's easy to miss. Auto-dismisses on
  // success, stays until clicked on failure.
  var admToastEl = null, admToastTimer = null;
  function admToast(message, ok) {
    if (!admToastEl) {
      admToastEl = document.createElement('div');
      admToastEl.className = 'adm-toast';
      admToastEl.addEventListener('click', function () { admToastEl.classList.remove('show'); });
      document.body.appendChild(admToastEl);
    }
    clearTimeout(admToastTimer);
    admToastEl.textContent = message;
    admToastEl.className = 'adm-toast show ' + (ok ? 'ok' : 'err');
    // force reflow so re-triggering restarts the slide-in animation
    void admToastEl.offsetWidth;
    admToastEl.classList.add('show');
    if (ok) admToastTimer = setTimeout(function () { admToastEl.classList.remove('show'); }, 3200);
  }
  var ROBUX_PER_USD = 80;
  var DEVEX_USD_PER_ROBUX = 0.0038;
  // Every admin AU$ figure converts from USD at this rate. 1.52 is only the
  // fallback: the live ECB rate (frankfurter.dev, cached 12 hours) replaces it
  // as soon as it loads, then the open panel redraws.
  var AUD_RATE = 1.52;
  (function loadAudRate() {
    var KEY = 'coldd_admin_fx_v1', cached = null;
    try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    if (cached && cached.rate > 0) AUD_RATE = cached.rate;
    if (cached && Date.now() - cached.at < 12 * 3600000) return;
    fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD').then(function (r) { return r.json(); }).then(function (d) {
      var rate = Number(d && d.rates && d.rates.AUD);
      if (!(rate > 0)) return;
      AUD_RATE = rate;
      try { localStorage.setItem(KEY, JSON.stringify({ rate: rate, at: Date.now() })); } catch (_) {}
      if (typeof renderAll === 'function') renderAll();
    }).catch(function () {});
  })();
  // A sale converts at the ECB rate of the day it was made (frankfurter.dev
  // daily history, cached 12 hours), so its AU$ never moves afterwards. A day
  // without a rate (weekend, holiday) takes the last rate before it; a sale
  // newer than the history takes the live rate above.
  var FX_DAYS = {}, FX_KEYS = [], FX_READY = false;
  (function loadAudHistory() {
    var KEY = 'coldd_admin_fx_hist_v1', cached = null;
    function use(rates) { FX_DAYS = rates; FX_KEYS = Object.keys(rates).sort(); FX_READY = true; }
    function done() { if (!FX_READY) { FX_READY = true; if (typeof renderAll === 'function') renderAll(); } }
    try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    if (cached && cached.rates) use(cached.rates);
    if (cached && Date.now() - cached.at < 12 * 3600000) return;
    fetch('https://api.frankfurter.dev/v1/2020-01-01..?base=USD&symbols=AUD').then(function (r) { return r.json(); }).then(function (d) {
      var rates = {};
      Object.keys((d && d.rates) || {}).forEach(function (day) { var v = Number(d.rates[day] && d.rates[day].AUD); if (v > 0) rates[day] = v; });
      if (!Object.keys(rates).length) { done(); return; }
      use(rates);
      try { localStorage.setItem(KEY, JSON.stringify({ rates: rates, at: Date.now() })); } catch (_) {}
      if (typeof renderAll === 'function') renderAll();
    }).catch(done);
  })();
  function audRateOn(t) {
    if (!FX_KEYS.length || !(t > 0)) return AUD_RATE;
    var day = new Date(t).toISOString().slice(0, 10);
    if (FX_DAYS[day]) return FX_DAYS[day];
    if (day > FX_KEYS[FX_KEYS.length - 1]) return AUD_RATE;
    var lo = 0, hi = FX_KEYS.length - 1, best = 0;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (FX_KEYS[mid] <= day) { best = mid; lo = mid + 1; } else hi = mid - 1; }
    return FX_DAYS[FX_KEYS[best]];
  }
  function usd(n) { return '$' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function usd0(n) { return '$' + Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function aud(n) { return 'A$' + (Math.round((Number(n) || 0) * AUD_RATE * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function robux(n) { return 'R$ ' + Math.round((Number(n) || 0) * ROBUX_PER_USD).toLocaleString('en-US'); }
  // Unlike robux(), which converts a USD figure into its Robux equivalent
  // for display, this formats a value that's already a real Robux amount
  // (e.g. websiteRevenue().robux, summed from orders.total_robux) - do not
  // multiply it by ROBUX_PER_USD again.
  function robuxRaw(n) { return 'R$ ' + Math.round(Number(n) || 0).toLocaleString('en-US'); }
  // What the group receives from a Robux sale: Roblox keeps 30%, rounded down
  // (a 99 R$ pass pays 70 R$), the same figure the group's sale ledger records.
  function rbxNet(price) { price = Math.round(Number(price) || 0); return price - Math.floor(price * 3 / 10); }
  // The Robux icon, for "Includes [robux] 1,234" style notes.
  var RBX_IC = '<img class="adm-rbx-ic" src="/mp-logos/robux.png" alt="Robux" width="14" height="14" />';
  function pct(n) { return (Math.round((Number(n) || 0) * 10) / 10) + '%'; }
  // Real robux orders were actually charged in Robux (via a Roblox
  // gamepass, not our checkout) - showing usd(o.total) for them would
  // display the USD-equivalent record-keeping figure as if it were the
  // real charge. Order-history amounts are fixed historical facts, not
  // live prices, so this never routes through the flat-conversion
  // window.__robux() either.
  function orderAmount(o) { return o.currency === 'robux' ? ('R$ ' + Math.round(o.totalRobux).toLocaleString('en-US')) : usd(o.total); }
  function fmtDate(d) { return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function fmtDateTime(d) { return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
  // A <input type="datetime-local">'s .value is always local wall-clock
  // time with no timezone info attached - the browser applies zero
  // conversion. Feeding it .toISOString() (always UTC) mislabels a UTC
  // instant as if it were already local, off by the admin's own UTC
  // offset; saving that value back then genuinely (and correctly)
  // interprets it as local and converts to UTC again, drifting the
  // stored instant by the offset on every single save. Building the
  // string from the Date's own local getters instead is what actually
  // round-trips.
  function toDatetimeLocalValue(d) {
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  // AdBlox's /servers and /logs endpoints return timestamps with no
  // timezone designator (e.g. "2026-08-12T14:25:15.268322"), even though
  // the account itself is UTC (confirmed via /stats, which does include an
  // explicit +00:00 on the same kind of field). Per the JS Date spec, a
  // date-time string with no offset parses as LOCAL time, not UTC - so
  // without this, every AdBlox time shown here was off by the browser's
  // UTC offset. Appending Z (only if nothing's there already) fixes the
  // parse without touching fields that already carry a real offset.
  function parseAdbloxUtc(s) {
    return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(s) ? s : s + 'Z');
  }
  function daysAgo(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; }
  function $(id) { return document.getElementById(id); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

  // .adm-row-menu-list (the ⋮ action menu on order/user rows) is
  // position:absolute inside a table wrapped in .dash-tablewrap, which
  // sets overflow-x:auto - and per the CSS overflow spec, setting only
  // overflow-x to a non-visible value forces the browser to compute
  // overflow-y as auto too, so the wrapper clips vertically as well. Any
  // row past the wrapper's visible height opened a menu that was clipped
  // right where its background should have painted, reading as
  // transparent. Portals the menu to <body> as position:fixed while open,
  // positioned from the trigger button's real screen coordinates, and
  // puts it back exactly where it came from on close - same technique the
  // mobile shop filter sheet already uses for the same class of problem.
  function closeAllRowMenus() {
    document.querySelectorAll('.adm-row-menu.open').forEach(function (m) { m.classList.remove('open'); });
    // NOT m.querySelector('.adm-row-menu-list') per menu - while open, the
    // list has been moved (portaled) to <body> by openRowMenu below, so
    // it's no longer a descendant of its .adm-row-menu wrapper at all.
    // Querying for it as a child silently found nothing, so the
    // hide/restore step below never ran on ANY close attempt once a menu
    // had been portaled even once - only the wrapper's 'open' class (a
    // cosmetic hover-state thing) actually came off. The list itself
    // stayed visible at its fixed screen position forever, which is what
    // "can't click off it, stays stuck open" actually was: every call to
    // this function, from every close path (outside click, action taken,
    // opening a different row), looked like it worked but silently did
    // nothing to the thing actually on screen. Iterating every currently-
    // visible list directly (wherever it now lives) and restoring it via
    // its own __ownerMenu back-reference (set in openRowMenu) instead of
    // trying to find it as a child fixes every one of those paths at once.
    document.querySelectorAll('.adm-row-menu-list').forEach(function (list) {
      if (list.hidden) return;
      list.hidden = true;
      list.removeAttribute('style');
      var owner = list.__ownerMenu;
      if (owner && owner.__rmHome) {
        owner.__rmHome.insertBefore(list, owner.__rmHomeNext);
        owner.__rmHome = null;
        owner.__rmHomeNext = null;
      }
    });
  }
  function openRowMenu(menu) {
    closeAllRowMenus();
    var btn = menu.querySelector('.adm-row-menu-btn');
    var list = menu.querySelector('.adm-row-menu-list');
    if (!btn || !list) return;
    menu.__rmHome = list.parentNode;
    menu.__rmHomeNext = list.nextSibling;
    list.__ownerMenu = menu;
    list.hidden = false;
    document.body.appendChild(list);
    var r = btn.getBoundingClientRect();
    var listW = list.offsetWidth || 180;
    var left = Math.max(8, Math.min(r.right - listW, window.innerWidth - listW - 8));
    var top = Math.min(r.bottom + 6, window.innerHeight - list.offsetHeight - 8);
    // right:auto is required, not decorative - .adm-row-menu-list's own CSS
    // sets right:0 for its normal (non-portaled) absolute position, and this
    // cssText assignment only overrides position/top/left. Left unset, that
    // leftover right:0 stretches the fixed-position box all the way to the
    // viewport's right edge with no explicit width - it becomes enormous
    // (looks like a plain rectangle) and, since it's real and clickable, ANY
    // "outside" click still lands inside .adm-row-menu-list and the
    // click-outside handler's closest() check sees it as an inside click
    // and never closes the menu.
    list.style.cssText = 'position:fixed; z-index:250; top:' + top + 'px; left:' + left + 'px; right:auto;';
    menu.classList.add('open');
  }
  // Every panel's own click listener (orders/users rows) only ever
  // reacts to clicks that land on ITS menu's trigger or items, then returns
  // without touching anything else - there was no handler anywhere that
  // closed an open menu on a genuine click elsewhere on the page, so once
  // opened it stayed open (and, since the list is portaled to <body> while
  // open, kept intercepting clicks) until something else happened to call
  // closeAllRowMenus. One global listener for the actual "outside" case.
  document.addEventListener('click', function (e) {
    if (e.target.closest('.adm-row-menu-btn') || e.target.closest('.adm-row-menu-list')) return;
    closeAllRowMenus();
  });

  // supabase-js's functions.invoke() does NOT put the parsed JSON body
  // into res.data on a non-2xx response - res.data is null and res.error
  // is a generic FunctionsHttpError whose .message is always literally
  // "Edge Function returned a non-2xx status code". The real error body
  // has to be read from res.error.context (the raw Response) instead, or
  // every custom error message from every admin Edge Function call gets
  // silently replaced by that one generic string. This wraps
  // functions.invoke() so every call site gets the real message.
  function logFnError(name, msg, status) {
    if (window.coldAuth && window.coldAuth.logClientError) {
      window.coldAuth.logClientError('edge_function', msg, null, { fnName: name, context: { status: status } });
    }
  }
  function invokeAdminFn(name, body, fallback) {
    return window.coldSupabase.functions.invoke(name, { body: body || {} }).then(function (res) {
      if (res.error) {
        var ctx = res.error.context;
        var parsed = (ctx && typeof ctx.json === 'function') ? ctx.json().catch(function () { return null; }) : Promise.resolve(null);
        return parsed.then(function (data) {
          var msg = (data && data.error) || res.error.message || fallback || 'Request failed.';
          logFnError(name, msg, ctx && ctx.status);
          var e = new Error(msg);
          // Some functions (admin-adblox-stats) flag a 429 from the
          // upstream API explicitly, distinct from any other failure, so
          // a caller polling on an interval can back off instead of
          // hammering an API that just told it to slow down.
          if (data && data.rateLimited) e.rateLimited = true;
          throw e;
        });
      }
      if (!res.data || !res.data.ok) {
        var failMsg = (res.data && res.data.error) || fallback || 'Request failed.';
        logFnError(name, failMsg);
        var e2 = new Error(failMsg);
        if (res.data && res.data.rateLimited) e2.rateLimited = true;
        throw e2;
      }
      return res.data;
    });
  }

  function lsGet(k, fallback) {
    try { var v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (_) { return fallback; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  function seedIfEmpty(key, gen) {
    var existing = null;
    try { existing = localStorage.getItem(key); } catch (_) {}
    if (existing != null) return lsGet(key, []);
    var data = gen();
    lsSet(key, data);
    return data;
  }

  /* ================================================================
     LIVE DATA - users, referrals, traffic, and abandoned carts below
     are all read from Supabase (see refreshUsers/refreshAdminReferrals/
     refreshTraffic/refreshAbandoned), same as Orders/Coupons/Reviews/
     Roblox containers/Posts/Staff. lsGet/lsSet now only persist
     harmless per-browser UI prefs (sort order, date-range selector),
     not the panel data itself.
     ================================================================ */
  var CATALOG = window.__CATALOG || [];
  // The admin reads five things at a time. All 70 at once took every database connection
  // and shop visitors waited behind them (2026-12-23). Saving is never held back.
  (function () {
    var rest = window.coldSupabase && window.coldSupabase.rest;
    if (!rest || typeof rest.fetch !== 'function') return;
    var send = rest.fetch, waiting = [], busy = 0;
    function next() {
      while (busy < 5 && waiting.length) waiting.shift()();
    }
    rest.fetch = function (url, opts) {
      var method = String((opts && opts.method) || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD' && String(url).indexOf('/rpc/') < 0) return send(url, opts);
      return new Promise(function (resolve, reject) {
        waiting.push(function () {
          busy++;
          var done = function () { busy--; next(); };
          Promise.resolve().then(function () { return send(url, opts); }).then(function (r) { done(); resolve(r); }, function (e) { done(); reject(e); });
        });
        next();
      });
    };
  })();

  // Real data from public.profiles, read via the signed-in admin's own
  // session (RLS: profiles_select_admin lets is_admin=true profiles see
  // every profile, not just their own). Writes (ban/unban) go through
  // admin-set-user-banned (service role, re-checks is_admin server-side).
  var USERS = [];
  function mapProfileRow(row) {
    return {
      id: row.id,
      name: row.username || (row.email ? row.email.split('@')[0] : 'user'),
      email: row.email || '',
      joined: row.created_at || new Date().toISOString(),
      status: row.banned ? 'banned' : 'active',
      banReason: row.ban_reason || null,
      isAdmin: !!row.is_admin,
      discordId: row.discord_id || null,
      robloxId: row.roblox_id || null,
      role: row.role || (row.is_admin ? 'admin' : 'customer'),
      emailVerified: !!row.email_verified,
      marketingUnsubscribed: !!row.marketing_unsubscribed,
      referralCode: row.referral_code || null
    };
  }
  function refreshUsers() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load users:', res.error.message); return; }
      USERS = (res.data || []).map(mapProfileRow);
      if (curPanel === 'sitemgmt') renderUsers();
      try { populateTesterOptions(); } catch (e) {}
    });
  }

  // Real data from public.coupons, read via the signed-in admin's own
  // session (RLS: coupons_select_admin). Writes go through
  // admin-upsert-coupon / admin-delete-coupon (service role).
  var COUPONS = [];
  function mapCouponRow(row) {
    return {
      code: row.code,
      type: row.type,
      val: Number(row.val) || 0,
      active: !!row.active,
      limit: row.usage_limit,
      usageCount: row.usage_count || 0,
      expiresAt: row.expires_at,
      scope: row.scope,
      platform: row.platform,
      category: row.category
    };
  }
  function refreshCoupons() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('coupons').select('*').order('code').then(function (res) {
      if (res.error) { console.error('[admin] failed to load coupons:', res.error.message); return; }
      COUPONS = (res.data || []).map(mapCouponRow);
      if (curPanel === 'sales') { renderEvents(); renderCoupons(); }
    });
  }

  // Sale Events replace the site's hardcoded "Spring Sale" announcement
  // banner with real admin-managed data - the
  // seed below matches that banner's original copy so nothing visually
  // changes until an admin edits or adds an event.
  var SALE_EVENTS = [];
  function mapSaleEventRow(row) {
    return Object.assign({ id: row.id, slug: row.slug, active: row.visible }, row.data || {});
  }
  function refreshSaleEvents() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('content').select('*').eq('type', 'sale_event').order('created_at', { ascending: false }).then(function (res) {
      if (res.error) { console.error('[admin] failed to load sale events:', res.error.message); return; }
      SALE_EVENTS = (res.data || []).map(mapSaleEventRow);
      if (curPanel === 'sales') renderEvents();
    });
  }

  // Real data from public.profiles (is_admin=true) - the same flag every
  // admin-* Edge Function checks server-side, not separate mock data.
  var STAFF = [];
  function refreshStaff() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('profiles').select('id, username, email, discord_id, role').eq('is_admin', true).then(function (res) {
      if (res.error) { console.error('[admin] failed to load staff:', res.error.message); return; }
      STAFF = (res.data || []).map(function (p) {
        return { id: p.id, name: p.username || (p.email ? p.email.split('@')[0] : 'user'), email: p.email, discordId: p.discord_id, role: p.role || 'admin' };
      });
      if (curPanel === 'sitemgmt') renderStaff();
    });
  }

  // Real data from public.profiles (referral_code) and public.orders
  // (referrer_id/ref_product_slug, set at checkout - see
  // _shared/referrals.ts), read via the signed-in admin's own session.
  // Referrals are per-product only: an order only counts if its
  // ref_product_slug matches one of its own order_items, and only that
  // line item's price earns 20% - never the rest of the cart. Earnings
  // are computed client-side as a display aggregate, not a ledger - the
  // actual source of truth for payouts is referral_payouts.
  var REFERRALS = [];
  function refreshAdminReferrals() {
    if(!window.coldSupabase)return Promise.resolve();
    return Promise.all([
      window.coldSupabase.from('profiles').select('id,username,email,referral_code').limit(20000),
      window.coldSupabase.from('referral_order_earnings').select('order_id,referrer_id,currency,amount').limit(20000),
      window.coldSupabase.from('referral_payouts').select('user_id,source_currency,amount_usd,amount_robux,status').eq('status','paid').limit(20000)
    ]).then(function(results){
      if(results.some(function(r){return r.error;}))return;
      REFERRALS=(results[0].data||[]).filter(function(p){return p.referral_code;}).map(function(p){
        var earns=(results[1].data||[]).filter(function(r){return r.referrer_id===p.id;});
        var paid=(results[2].data||[]).filter(function(r){return r.user_id===p.id;});
        return {ownerId:p.id,code:p.referral_code,owner:p.username||p.email||'user',sales:new Set(earns.map(function(r){return r.order_id;})).size,
          earnedUSD:earns.filter(function(r){return r.currency.indexOf('robux')<0;}).reduce(function(s,r){return s+Number(r.amount);},0),
          earnedRobux:earns.filter(function(r){return r.currency.indexOf('robux')>=0;}).reduce(function(s,r){return s+Number(r.amount);},0),
          paidUSD:paid.filter(function(r){return r.source_currency.indexOf('robux')<0;}).reduce(function(s,r){return s+Number(r.amount_usd||0);},0),
          paidRobux:paid.filter(function(r){return r.source_currency.indexOf('robux')>=0;}).reduce(function(s,r){return s+Number(r.amount_robux||0);},0)};
      });
      if(curPanel==='analytics')renderAnalytics();if(curPanel==='marketing')renderMarketing();
    });
  }

  var PAYOUTS = [];
  function refreshPayouts() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('referral_payouts').select('*').order('requested_at', { ascending: false }).limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load payouts:', res.error.message); return; }
      var rows = res.data || [];
      var userIds = rows.map(function (p) { return p.user_id; }).filter(function (v, i, arr) { return v && arr.indexOf(v) === i; });
      function apply(byId) {
        PAYOUTS = rows.map(function (p) {
          var prof = byId[p.user_id];
          return Object.assign({ owner: prof ? (prof.username || prof.email || 'user') : 'user' }, p);
        });
        if (curPanel === 'analytics' || curPanel === 'marketing' || curPanel === 'giveaways') renderPayouts();
        if (curPanel === 'home') renderHome();
      }
      if (!userIds.length) { apply({}); return; }
      return window.coldSupabase.from('profiles').select('id,username,email').in('id', userIds).then(function (pRes) {
        var byId = {};
        (pRes.data || []).forEach(function (p) { byId[p.id] = p; });
        apply(byId);
      });
    });
  }
  // Total earned-but-unpaid commission across every 'requested' payout,
  // converted to a single USD figure (robux via the real DevEx rate, same
  // as everywhere else money gets compared across currencies) so it can be
  // shown as one AUD number. store_credit counts too - it's commission
  // already earned and awaiting fulfillment, not yet a null cost just
  // because it isn't a bank transfer.
  function referralsOwedInfo() {
    var requested=PAYOUTS.filter(function(p){return p.status==='requested'||p.status==='changes_requested';});
    return {usdTotal:requested.filter(function(p){return p.source_currency.indexOf('robux')<0;}).reduce(function(s,p){return s+Number(p.amount_usd||0);},0),
      robuxTotal:requested.filter(function(p){return p.source_currency.indexOf('robux')>=0;}).reduce(function(s,p){return s+Number(p.amount_robux||0);},0),count:requested.length,
      names:requested.map(function(p){return p.owner;}).filter(function(v,i,a){return a.indexOf(v)===i;})};
  }
  // Referral payouts on the Prizes & Payouts page. Waiting requests first come,
  // first served; history newest first. US$ requests show their AU$ (today's
  // rate while waiting, the day it was paid once paid) with the US$ to send.
  var PO_FILTER = 'open';
  var PO_STATUS = { requested: ['Requested', 'warn'], changes_requested: ['Changes requested', 'info'], paid: ['Completed', 'ok'], denied: ['Denied', 'err'] };
  function poOpen(p) { return p.status === 'requested' || p.status === 'changes_requested'; }
  function poPaidAt(p) { return Date.parse(p.paid_at || p.updated_at || p.requested_at); }
  function renderPayouts() {
    renderPpKpis();
    var el = $('admPayoutsBody'); if (!el) return;
    var openN = PAYOUTS.filter(poOpen).length;
    document.querySelectorAll('#admPoTabs button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-po') === PO_FILTER); });
    document.querySelectorAll('#admPoTabs [data-po-count]').forEach(function (s) { s.textContent = openN ? String(openN) : ''; });
    var rows = PAYOUTS.filter(function (p) { return PO_FILTER === 'all' || (PO_FILTER === 'open' ? poOpen(p) : p.status === PO_FILTER); });
    if (PO_FILTER === 'open') rows = rows.slice().reverse();
    var now = Date.now();
    el.innerHTML = rows.map(function (p) {
      var rb = p.source_currency.indexOf('robux') >= 0;
      var pending = poOpen(p);
      var st = PO_STATUS[p.status] || PO_STATUS.requested;
      var method = p.method === 'usd' ? 'PayPal' : p.method === 'robux' ? 'Robux gamepass' : 'Store credit';
      var dest = p.method === 'usd' ? esc(p.paypal_email || 'PayPal email missing')
        : p.method === 'robux' ? (p.gamepass_url && /^https:\/\/www\.roblox\.com\/game-pass\/[0-9]+\/?$/.test(p.gamepass_url) ? '<a href="' + esc(p.gamepass_url) + '" target="_blank" rel="noopener">Open gamepass</a>' : 'Gamepass link missing')
        : 'Spendable at checkout';
      var amount = rb ? '<b>' + robuxRaw(p.amount_robux) + '</b>'
        : '<b>' + fmtA(usdToAudAt(p.amount_usd, pending ? now : poPaidAt(p))) + '</b><small>US$' + (Number(p.amount_usd) || 0).toFixed(2) + '</small>';
      var note = p.change_reason || p.note || p.transfer_reference || '';
      var due = Date.parse(p.updated_at || p.requested_at) + 72 * 3600000, late = pending && due < now;
      var actions = pending && can('admin') ? ((p.status === 'requested' ? '<button class="btn btn-ghost adm-btn-sm adm-payout-paid" type="button">' + (p.method === 'store_credit' ? 'Issue credit' : 'Mark paid') + '</button>' : '') + '<button class="btn btn-ghost adm-btn-sm adm-payout-changes" type="button">Request changes</button><button class="btn btn-ghost adm-btn-sm adm-payout-deny" type="button">Deny</button>') : '';
      return '<tr data-id="' + esc(p.id) + '">' +
        '<td><span class="adm-po-main">' + esc(p.owner) + '</span><span class="adm-po-sub">From ' + (rb ? 'Robux' : 'USD') + ' earnings' + (p.is_test ? ' · Sandbox test' : '') + '</span></td>' +
        '<td><span class="adm-po-main">' + method + '</span><span class="adm-po-sub">' + dest + '</span></td>' +
        '<td class="adm-po-amt">' + amount + '</td>' +
        '<td><span class="dt-badge ' + st[1] + '">' + st[0] + '</span>' + (note ? '<span class="adm-po-sub adm-po-note">' + esc(note) + '</span>' : '') + '</td>' +
        '<td><span class="adm-po-date">' + fmtDateTime(new Date(p.requested_at)) + '</span>' + (pending ? '<span class="adm-po-sub' + (late ? ' is-late' : '') + '">' + (late ? 'Overdue, was due ' : 'Due ') + fmtDateTime(new Date(due)) + '</span>' : '') + '</td>' +
        '<td class="adm-row-actions">' + actions + '</td></tr>';
    }).join('') || '<tr><td colspan="6" class="adm-empty">' + ({ open: 'No payouts waiting.', paid: 'No completed payouts yet.', denied: 'No denied payouts.', all: 'No payout requests yet.' }[PO_FILTER]) + '</td></tr>';
  }
  var poTabs = $('admPoTabs');
  if (poTabs) poTabs.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-po]'); if (!b) return;
    PO_FILTER = b.getAttribute('data-po') || 'open';
    renderPayouts();
  });
  var payoutsBody=$('admPayoutsBody');
  if(payoutsBody)payoutsBody.addEventListener('click',async function(e){
    var button=e.target.closest('button');var tr=e.target.closest('tr');if(!tr||!button||button.disabled||!can('admin'))return;
    var p=PAYOUTS.filter(function(p){return p.id===tr.getAttribute('data-id');})[0];if(!p)return;
    var action,note='',reference='';
    if(button.classList.contains('adm-payout-changes')){
      action='request_changes';note=await dialogPrompt('Tell '+p.owner+' exactly what to correct. We will email this message and keep the amount reserved.','',{title:'Request payment changes',inputLabel:'What needs correcting?',acceptLabel:'Request changes'});
      if(note===null)return;if(note.trim().length<5){alert('Please explain what needs correcting.');return;}
    }else if(button.classList.contains('adm-payout-deny')){
      action='deny';note=await dialogPrompt('Explain why this request is denied. The user receives this explanation by email.','',{title:'Deny payout',inputLabel:'Reason',acceptLabel:'Deny request'});if(note===null)return;if(note.trim().length<5){alert('Please enter a reason.');return;}
    }else if(button.classList.contains('adm-payout-paid')){
      action='mark_paid';
      if(p.method==='store_credit'){
        if(!(await dialogConfirm('Issue this store credit to '+p.owner+'? It will become spendable at checkout.',{title:'Issue store credit',acceptLabel:'Issue credit'})))return;
      }else{
        reference=await dialogPrompt('Only complete this after sending the PayPal payment or purchasing the gamepass. This button records the payment; it does not send money.','',{title:'Record completed payout',inputLabel:'Payment transaction reference',acceptLabel:'Mark completed'});
        if(reference===null)return;if(reference.trim().length<3){alert('Enter the payment transaction reference.');return;}
      }
    }else return;
    button.disabled=true;
    invokeAdminFn('admin-manage-referral-payout',{id:p.id,action:action,note:note,reference:reference},'Could not update payout.').then(function(){
      logAudit('Referral payout '+p.id+': '+action);return Promise.all([refreshPayouts(),refreshAdminReferrals()]);
    }).catch(function(err){alert(err.message||'Could not update payout.');}).finally(function(){button.disabled=false;});
  });

  // Real data from public.orders/order_items, read via the signed-in
  // admin's own session (RLS: orders_select_admin / order_items_select_admin
  // let is_admin=true profiles see every order, not just their own).
  // profiles are fetched separately (orders.user_id references auth.users,
  // not public.profiles, so PostgREST can't embed it directly) via
  // profiles_select_admin. Writes (complete/refund) go through the
  // admin-manage-order Edge Function (service role) - never written
  // directly from here.
  var ORDERS = [];
  // Flips true the first time refreshOrders() settles (success or error).
  // Until then the stat panels render a "Loading…" placeholder instead of
  // computing every figure from an empty ORDERS array and painting a
  // misleading 0 that only "fixes itself" once the fetch lands.
  var ORDERS_LOADED = false;
  function mapOrderRow(row, profile) {
    var items = row.order_items || [];
    var first = items[0] || {};
    var product = first.product_slug ? findProduct(first.product_slug) : null;
    var status = row.status === 'paid' ? 'completed' : (row.status === 'failed' || row.status === 'canceled') ? 'failed' : row.status;
    return {
      id: row.id,
      dbId: row.id,
      date: row.created_at,
      paidAt: row.paid_at || null,
      userId: row.user_id,
      userName: profile ? (profile.username || profile.email || 'user') : 'guest',
      userEmail: profile ? (profile.email || null) : null,
      productId: first.product_slug || null,
      title: items.length > 1 ? (first.title + ' +' + (items.length - 1) + ' more') : (first.title || 'Unknown item'),
      image: product ? product.image : '',
      cat: product ? product.cat : null,
      platform: product ? product.platform : null,
      licence: first.licence || 'standard',
      items: items.map(function (it) { return { slug: it.product_slug, title: it.title, licence: it.licence || 'standard', price: Number(it.unit_price_usd) || 0, qty: it.qty || 1 }; }),
      addons: (row.order_addons || []).map(function (a) { return { id: a.id, title: a.title, slug: a.product_slug, price: Number(a.unit_price_usd) || 0, needsTicket: !!a.needs_ticket, fileName: a.file_name || '' }; }),
      qty: items.reduce(function (s, it) { return s + (it.qty || 1); }, 0),
      unitPrice: Number(first.unit_price_usd) || 0,
      subtotal: Number(row.subtotal_usd) || 0,
      couponCode: row.coupon_code || null,
      saleEvent: row.sale_event_slug || null,
      discount: Number(row.discount_usd) || 0,
      total: Number(row.total_usd) || 0,
      totalRobux: Number(row.total_robux) || 0,
      currency: row.currency || 'usd',
      status: status,
      refCode: null,
      refundReason: row.refund_reason || null,
      stripePaymentIntentId: row.stripe_payment_intent_id,
      stripeCheckoutSessionId: row.stripe_checkout_session_id,
      paymentProvider: row.payment_provider || null,
      paymentMethod: row.payment_method || null,
      processorFee: row.processor_fee == null ? null : Number(row.processor_fee),
      processorFeeCur: row.processor_fee_currency || null,
      isTest: !!row.is_test,
      payCountry: row.evidence_country || row.buyer_country || null,
      saidCountry: row.declared_country || null,
      storeCreditApplied:Number(row.store_credit_applied||0),
      paypalOrderId: row.paypal_order_id || null,
      paypalCaptureId: row.paypal_capture_id || null,
      cryptoProvider: row.crypto_provider || null,
      cryptoChargeId: row.crypto_charge_id || null,
      cryptoPaymentId: row.crypto_payment_id || null,
      externalTransactionId: row.external_transaction_id || null,
      robloxGamepassId: row.roblox_gamepass_id || null,
      robloxBuyerId: row.roblox_buyer_id || null,
      robloxVerificationMethod: row.roblox_verification_method || null,
      source: row.source || 'website',
      // Real customer-to-customer gift (buyer paid, order was assigned to a
      // different user_id) - not to be confused with source:'granted' above,
      // which is the admin-tool free comp. purchased_by_user_id is only
      // ever set for a genuine paid gift order.
      purchasedByUserId: row.purchased_by_user_id || null,
      items: items
    };
  }
  var ORDERS_SIG = '';
  function refreshOrders() {
    if (!window.coldSupabase) return Promise.resolve();
    // Excludes 'parcel'/'robux' source rows - synthetic order records the
    // reverted Roblox group-revenue-sync feature wrote during testing (see
    // supabase/roblox_group_sync_teardown.sql, which deleted the ones that
    // had already accumulated). Belt-and-suspenders: keeps this list real
    // even if that function is ever re-invoked without being re-enabled here.
    return window.coldSupabase.from('orders').select('*, order_items(*)').not('source', 'in', '("parcel","robux")').is('imported_from', null).order('created_at', { ascending: false }).limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load orders:', res.error.message); if (!readAgain('orders', refreshOrders)) { ORDERS_LOADED = true; renderAll(); } return; }
      READ_TRIES.orders = 0;
      var rows = res.data || [];
      // Unchanged since the last read (the Orders page re-reads every 30 seconds):
      // keep the same list so nothing rebuilds or redraws.
      var sig = JSON.stringify(rows);
      if (ORDERS_LOADED && sig === ORDERS_SIG) return;
      ORDERS_SIG = sig;
      var userIds = rows.map(function (o) { return o.user_id; }).filter(function (v, i, arr) { return v && arr.indexOf(v) === i; });
      // Add-ons are in their own table; read them separately so a missing table never hides orders.
      var addonsLoad = window.coldSupabase.from('order_addons')
        .select('id, order_id, product_slug, title, unit_price_usd, needs_ticket, file_name').limit(20000)
        .then(function (r) { return (r && !r.error && r.data) || []; }, function () { return []; })
        .then(function (list) {
          var by = {};
          list.forEach(function (a) { (by[a.order_id] = by[a.order_id] || []).push(a); });
          rows.forEach(function (o) { o.order_addons = by[o.id] || []; });
        });
      if (!userIds.length) {
        return addonsLoad.then(function () {
          ORDERS = rows.map(function (o) { return mapOrderRow(o, null); });
          ORDERS_LOADED = true;
          renderAll();
        });
      }
      return addonsLoad.then(function () { return window.coldSupabase.from('profiles').select('id,username,email').in('id', userIds); }).then(function (pRes) {
        var byId = {};
        (pRes.data || []).forEach(function (p) { byId[p.id] = p; });
        ORDERS = rows.map(function (o) { return mapOrderRow(o, byId[o.user_id]); });
        ORDERS_LOADED = true;
        renderAll();
      });
    });
  }
  function callManageOrder(orderId, action, reason) {
    var body = { orderId: orderId, action: action };
    if (reason) body.reason = reason;
    return invokeAdminFn('admin-manage-order', body);
  }

  // Real data from public.reviews, read via the signed-in admin's own
  // session (RLS: reviews_select_admin). Writes (hide/reply/seen) go
  // through admin-moderate-review (service role).
  var REVIEWS = [];
  function mapReviewRow(row, profile) {
    return {
      id: row.id,
      dbId: row.id,
      productId: row.products ? row.products.slug : null,
      productTitle: row.products ? row.products.title : null, // null = general review
      user: profile ? (profile.username || profile.email || 'user') : (row.user_name || 'user'),
      stars: row.stars,
      text: row.text,
      date: row.created_at,
      status: row.status,
      adminReviewedAt: row.admin_reviewed_at,
      reply: row.reply ? { text: row.reply, date: row.reply_at } : null,
      source: row.source || 'Website',
      listingName: row.listing_name || '',
      hiddenReason: row.hidden_reason || null,
      recommended: row.recommended == null ? null : !!row.recommended,
      avatar: row.avatar_url || '',
      auto: !!row.auto_imported
    };
  }
  function refreshReviews() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('reviews').select('*, products(title, slug)').order('created_at', { ascending: false }).limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load reviews:', res.error.message); return; }
      var rows = res.data || [];
      var userIds = rows.map(function (r) { return r.user_id; }).filter(function (v, i, arr) { return v && arr.indexOf(v) === i; });
      function apply(byId) {
        REVIEWS = rows.map(function (r) { return mapReviewRow(r, byId[r.user_id]); });
        if (curPanel === 'reviews') renderReviews();
        if (curPanel === 'home') renderHome();
      }
      if (!userIds.length) { apply({}); return; }
      return window.coldSupabase.from('profiles').select('id,username,email').in('id', userIds).then(function (pRes) {
        var byId = {};
        (pRes.data || []).forEach(function (p) { byId[p.id] = p; });
        apply(byId);
      });
    });
  }
  function callModerateReview(id, action, reply) {
    var body = { id: id, action: action };
    if (reply != null) body.reply = reply;
    return invokeAdminFn('admin-moderate-review', body, 'Could not update review.');
  }

  // Real data from public.page_views (a row per page load, no PII - see
  // catalog.js's trackPageview beacon), read via the signed-in admin's own
  // session (RLS: page_views_select_admin). Grouped into one {date,
  // sessions, pageviews} bucket per day client-side.
  var TRAFFIC = [];
  var TRAFFIC_PAGES = [];   // [{ path, views, sessions }] over the 120d pull, top first
  var TOP_PAGES_OPEN = false, ABANDONED_OPEN = false;
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#admTopPagesMore, #admAbandonedMore') : null;
    if (!t) return;
    if (t.id === 'admTopPagesMore') TOP_PAGES_OPEN = !TOP_PAGES_OPEN; else ABANDONED_OPEN = !ABANDONED_OPEN;
    if (curPanel === 'marketing') renderMarketing(); else renderAnalytics();
  });
  var TRAFFIC_VISITORS = null; // { total, returning, rate } over the 120d pull
  var TRAFFIC_ROWS = [];    // [{ s: session_id, p: path, d: created_at }] - for the range-aware funnel
  // Pages that are not storefront traffic: the admin panel itself, sign-in and
  // OAuth callback plumbing, the maintenance gate. Dropped from every traffic
  // figure so analytics describe real visitors, not staff and redirects.
  var INTERNAL_PATH_RE = /^\/(admin|lock|callback|roblox-callback|tiktok-callback|youtube-callback|signin|signup|forgot|reset)(\/|\.html|$)/i;
  function normPath(p) { p = String(p || '/').split('?')[0].split('#')[0]; if (p.length > 1) p = p.replace(/\/+$/, ''); return p || '/'; }
  function isInternalPath(p) { return INTERNAL_PATH_RE.test(normPath(p)); }
  function refreshTraffic() {
    if (!window.coldSupabase) return Promise.resolve();
    var cutoff = daysAgo(119).toISOString();
    return window.coldSupabase.from('page_views').select('session_id, created_at, path, visitor_id, source').gte('created_at', cutoff).limit(50000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load traffic:', res.error.message); return; }
      var trafficData = (res.data || []).filter(function (r) { return !isInternalPath(r.path); });
      TRAFFIC_ROWS = trafficData.map(function (r) { return { s: r.session_id, p: normPath(r.path), d: r.created_at, src: r.source }; });
      var byDay = {}, byPath = {}, visitorDays = {};
      trafficData.forEach(function (row) {
        var day = row.created_at.slice(0, 10);
        if (!byDay[day]) byDay[day] = { pageviews: 0, sessions: {} };
        byDay[day].pageviews++;
        byDay[day].sessions[row.session_id] = true;
        var p = normPath(row.path);
        if (!byPath[p]) byPath[p] = { path: p, views: 0, sessions: {} };
        byPath[p].views++;
        byPath[p].sessions[row.session_id] = true;
        if (row.visitor_id) {
          if (!visitorDays[row.visitor_id]) visitorDays[row.visitor_id] = {};
          visitorDays[row.visitor_id][day] = true;
        }
      });
      var out = [];
      for (var d = 119; d >= 0; d--) {
        var iso = daysAgo(d).toISOString();
        var key = iso.slice(0, 10);
        var bucket = byDay[key];
        out.push({ date: iso, sessions: bucket ? Object.keys(bucket.sessions).length : 0, pageviews: bucket ? bucket.pageviews : 0 });
      }
      TRAFFIC = out;
      TRAFFIC_PAGES = Object.keys(byPath).map(function (k) {
        return { path: byPath[k].path, views: byPath[k].views, sessions: Object.keys(byPath[k].sessions).length };
      }).sort(function (a, b) { return b.views - a.views; });
      var vids = Object.keys(visitorDays);
      var returning = vids.filter(function (v) { return Object.keys(visitorDays[v]).length > 1; }).length;
      TRAFFIC_VISITORS = vids.length ? { total: vids.length, returning: returning, rate: returning / vids.length * 100 } : null;
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    if (curPanel === 'marketing') renderMarketing();
      if (curPanel === 'home') renderHome();
    });
  }

  // Funnel + on-site search, from public.client_events (add_to_cart /
  // checkout_started / search - written by track-event). Same 120-day
  // window as traffic; the render filters to the active range.
  var CLIENT_EVENT_ROWS = [];
  function refreshClientEvents() {
    if (!window.coldSupabase) return Promise.resolve();
    var cutoff = daysAgo(119).toISOString();
    return window.coldSupabase.from('client_events').select('type, session_id, meta, created_at').gte('created_at', cutoff).limit(50000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load client events:', res.error.message); return; }
      CLIENT_EVENT_ROWS = (res.data || []).map(function (r) { return { type: r.type, s: r.session_id, meta: r.meta || {}, d: r.created_at }; });
      if (curPanel === 'social') renderSocial();
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    });
  }

  var LIVE_SESSIONS = 0;
  function refreshLiveSessions() {
    if (!window.coldSupabase) return Promise.resolve();
    var cutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    return window.coldSupabase.from('page_views').select('session_id, path').gte('created_at', cutoff).limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load live sessions:', res.error.message); return; }
      var set = {}; (res.data || []).forEach(function (r) { if (!isInternalPath(r.path)) set[r.session_id] = true; });
      LIVE_SESSIONS = Object.keys(set).length;
      if (curPanel === 'home') renderHome();
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    if (curPanel === 'marketing') renderMarketing();
    });
  }

  var DISCORD_STATS = { memberCount: null, onlineCount: null, history: [] };
  function refreshDiscordStats() {
    return invokeAdminFn('admin-discord-stats', {}, 'Could not load Discord stats.').then(function (data) {
      DISCORD_STATS = { memberCount: data.memberCount, onlineCount: data.onlineCount, history: data.history || [] };
      if (curPanel === 'social') renderSocial();
      if (curPanel === 'home') renderHome();
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    if (curPanel === 'marketing') renderMarketing();
    }).catch(function (err) { console.error('[admin] discord stats:', err.message); });
  }
  // Net members gained/lost over the selected range. Discord's API has no
  // history of its own - only the current total - so this diffs against
  // our own daily snapshots (discord_member_snapshots). When the range
  // starts before our earliest snapshot, it falls back to that earliest
  // snapshot and flags the result `partial` so the label can say "since
  // <date>" instead of pretending to cover the whole range.
  // Returns { joins, sinceKey, partial } or null when there's no history
  // at all yet.
  function discordJoinsInRange() {
    var hist = DISCORD_STATS.history || [];
    if (DISCORD_STATS.memberCount == null || !hist.length) return null;
    var startKey = (RANGE_DAYS ? rangeStart() : new Date(hist[0].snapshot_date)).toISOString().slice(0, 10);
    var baseline = null, baseKey = null;
    for (var i = 0; i < hist.length; i++) {
      if (hist[i].snapshot_date <= startKey) { baseline = hist[i].member_count; baseKey = hist[i].snapshot_date; }
      else break;
    }
    var partial = false;
    if (baseline == null) { baseline = hist[0].member_count; baseKey = hist[0].snapshot_date; partial = RANGE_DAYS ? true : false; }
    return { joins: DISCORD_STATS.memberCount - baseline, sinceKey: baseKey, partial: partial };
  }

  var ADBLOX_STATS = null;
  var ADBLOX_ERROR = null;
  var ADBLOX_SERVERS = [];
  var ADBLOX_LOGS = [];
  var ADBLOX_NEXT_CURSOR = null;
  // AdBlox's documented budget is 60 requests/minute per API key
  // (docs.adblox.xyz/errors-and-rate-limits), shared across every
  // endpoint - this one call already spends 3 of that (stats+servers+
  // logs via Promise.all server-side). ADBLOX_COOLDOWN_UNTIL backs the
  // auto-refresh interval off for a minute if AdBlox ever actually
  // returns a 429 (e.g. a second admin tab polling at the same time),
  // instead of wiping the last-good numbers or immediately retrying
  // into the same limit.
  var ADBLOX_COOLDOWN_UNTIL = 0;
  var ADBLOX_STAT_PREV = null; // {today,last7d,last30d,allTime} from the last render, or null before the first one
  function refreshAdbloxStats() {
    return invokeAdminFn('admin-adblox-stats', {}, 'Could not load AdBlox stats.').then(function (data) {
      ADBLOX_STATS = data; ADBLOX_ERROR = null;
      ADBLOX_SERVERS = data.servers || [];
      ADBLOX_LOGS = data.logs || [];
      ADBLOX_NEXT_CURSOR = data.nextLogCursor || null;
      if (curPanel === 'marketing') renderMarketing();
    }).catch(function (err) {
      if (err.rateLimited) {
        ADBLOX_COOLDOWN_UNTIL = Date.now() + 60000;
        ADBLOX_ERROR = 'AdBlox rate limit hit - showing the last numbers pulled, will retry automatically.';
      } else {
        ADBLOX_STATS = null; ADBLOX_ERROR = err.message;
        ADBLOX_SERVERS = []; ADBLOX_LOGS = []; ADBLOX_NEXT_CURSOR = null;
      }
      if (curPanel === 'marketing') renderMarketing();
    });
  }
  var adbloxRefreshBtn = $('admAdbloxRefresh');
  if (adbloxRefreshBtn) adbloxRefreshBtn.addEventListener('click', function () {
    var label = adbloxRefreshBtn.querySelector('.btn-label'), spinner = adbloxRefreshBtn.querySelector('.btn-spinner');
    adbloxRefreshBtn.disabled = true; if (label) label.hidden = true; if (spinner) spinner.hidden = false;
    refreshAdbloxStats().then(function () {
      adbloxRefreshBtn.disabled = false; if (label) label.hidden = false; if (spinner) spinner.hidden = true;
    });
  });
  // Appends the next page of the audit log rather than replacing it, so
  // "Load more" grows the table instead of resetting scroll position.
  function loadMoreAdbloxLogs() {
    if (!ADBLOX_NEXT_CURSOR) return Promise.resolve();
    return invokeAdminFn('admin-adblox-stats', { logCursor: ADBLOX_NEXT_CURSOR }, 'Could not load more activity.').then(function (data) {
      ADBLOX_LOGS = ADBLOX_LOGS.concat(data.logs || []);
      ADBLOX_NEXT_CURSOR = data.nextLogCursor || null;
      if (curPanel === 'marketing') renderMarketing();
    });
  }

  // Real data from public.cart_snapshots - a row per checkout-page visit
  // with items in cart, deleted the moment an order actually gets created
  // (see app.js's deleteCartSnapshot()). Anything still here is, by
  // definition, an abandoned cart.
  var ABANDONED = [];
  function refreshAbandoned() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('cart_snapshots').select('*').order('updated_at', { ascending: false }).limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load abandoned carts:', res.error.message); return; }
      ABANDONED = (res.data || []).map(function (row) {
        var items = row.items || [];
        var first = items[0] || {};
        var title = items.length > 1 ? ((first.title || 'Item') + ' +' + (items.length - 1) + ' more') : (first.title || 'Unknown item');
        return {
          id: row.session_id, date: row.updated_at, title: title, image: first.image || '', value: Number(row.value_usd) || 0, email: row.email || null,
          // Added for the account-detail modal's cart activity section -
          // existing callers only ever read the fields above, so this is
          // purely additive.
          userId: row.user_id || null,
          items: items,
          abandonedStep: row.abandoned_step_sent != null ? row.abandoned_step_sent : null,
          recoveryEmailSentAt: row.abandoned_email_sent_at || null
        };
      });
      if (curPanel === 'home') renderHome();
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    if (curPanel === 'marketing') renderMarketing();
    });
  }

  // Real data from public.admin_audit_log (see supabase/admin_audit_log.sql)
  // - shared across every admin's browser, not per-device localStorage.
  var AUDIT = [];
  var AUDIT_PERSIST_ERROR = null;

  function logAudit(action) {
    var entry = { ts: new Date().toISOString(), actor: currentRole().name, action: action };
    AUDIT.unshift(entry);
    if (AUDIT.length > 300) AUDIT.length = 300;
    if (curPanel === 'sitemgmt') renderAudit();
    window.coldSupabase.from('admin_audit_log').insert({
      actor_id: ADMIN.id, actor_name: entry.actor, action: action
    }).then(function (res) {
      if (res.error) {
        console.error('[logAudit] failed to persist:', res.error.message);
        // Silently falling back to the in-memory copy is how this ends up
        // looking like a session-only log: the entries are right there on
        // screen, they just evaporate on reload. Say so instead.
        AUDIT_PERSIST_ERROR = res.error.message || 'unknown error';
        if (curPanel === 'sitemgmt') renderAudit();
      }
    });
  }

  // client_errors rows (see supabase/client_errors.sql) merge into the
  // same feed as staff actions, sorted chronologically together - kind:
  // 'error' distinguishes them for rendering (a code badge instead of a
  // staff name, and a Details button that opens the full report).
  function refreshAuditLog() {
    return Promise.all([
      window.coldSupabase.from('admin_audit_log')
        .select('actor_name, action, created_at')
        .order('created_at', { ascending: false })
        .limit(300),
      window.coldSupabase.from('client_errors')
        .select('code, kind, message, stack, fn_name, page_url, user_agent, user_id, context, created_at')
        .order('created_at', { ascending: false })
        .limit(300)
    ]).then(function (results) {
      var auditRes = results[0], errRes = results[1];
      if (auditRes.error) {
        console.error('[refreshAuditLog] failed:', auditRes.error.message);
        AUDIT_PERSIST_ERROR = auditRes.error.message || 'unknown error';
        if (curPanel === 'sitemgmt') renderAudit();
        return;
      }
      AUDIT_PERSIST_ERROR = null;
      var staffRows = (auditRes.data || []).map(function (row) {
        return { ts: row.created_at, actor: row.actor_name, action: row.action, kind: 'staff' };
      });
      var errorRows = errRes.error ? [] : (errRes.data || []).map(function (row) {
        return {
          ts: row.created_at, kind: 'error', errKind: row.kind, code: row.code,
          action: row.message, fnName: row.fn_name, stack: row.stack,
          pageUrl: row.page_url, userAgent: row.user_agent, userId: row.user_id, context: row.context
        };
      });
      AUDIT = staffRows.concat(errorRows).sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
      if (curPanel === 'sitemgmt') renderAudit();
    });
  }

  /* ================================================================
     ROLE - real, from profiles.is_admin/role (ADMIN, resolved by the
     access gate above before boot() ever runs).
     ================================================================ */
  var ROLES = { owner: 3, admin: 2, support: 1 };
  function currentRole() { return { name: ADMIN.username || 'You', role: ADMIN.role || 'admin' }; }
  function can(minRole) { return ROLES[currentRole().role] >= ROLES[minRole]; }

  /* ================================================================
     PRODUCT VIEW MODEL - real data from public.products/product_legal,
     read via the signed-in admin's own session (RLS: products_select_admin
     / product_legal_select_admin let is_admin=true profiles see everything,
     not just is_active=true rows). Writes go through the admin-upsert-product
     / admin-delete-product Edge Functions (service role, re-checks is_admin
     server-side) - never written directly from here.
     ================================================================ */
  function defaultLegal() {
    return { tos: '', licenseTypes: [], revenueSharePct: '', revenueSharePaymentPlatform: '', revenueSharePaymentLink: '', proofFiles: [], devProofFiles: [], contacts: [], licenseCost: 0, licenseCostCurrency: 'usd', licensePurchasedAt: '', minRegularUsd: 0, minRegularRobux: 0, minSaleUsd: 0, minSaleRobux: 0, maxDiscountPct: 0, canBeFree: false, disallowSales: false };
  }
  function toYouTubeEmbed(url) {
    url = (url || '').trim();
    if (!url) return '';
    var m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{6,})/);
    return m ? ('https://www.youtube.com/embed/' + m[1]) : url;
  }
  function defaultTech() {
    return { format: '', size: '', fileName: '', parts: '', meshParts: '', unions: '', scripts: '' };
  }
  function formatFileSize(bytes) {
    if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return bytes + ' B';
  }
  var PRODUCTS_CACHE = [], PRODUCTS_LOADED = false;
  function mapProductRow(row) {
    var legalRaw = Array.isArray(row.product_legal) ? (row.product_legal[0] || {}) : (row.product_legal || {});
    return {
      id: row.slug,
      dbId: row.id,
      title: row.title,
      price: Number(row.price_usd) || 0,
      priceNum: Number(row.price_usd) || 0,
      cat: row.cat,
      subcat: row.subcat,
      desc: row.description || '',
      longDesc: row.long_description || '',
      image: window.imgUrl(row.image),
      gallery: row.gallery || [],
      video: row.video || '',
      testUrl: row.test_url || '',
      resell: !!row.resell_available,
      resellPrice: row.resell_price_usd != null ? Number(row.resell_price_usd) : null,
      resellRobuxPrice: row.resell_robux_price != null ? Number(row.resell_robux_price) : null,
      robuxPrice: row.robux_price != null ? Number(row.robux_price) : null,
      robuxDisabled: !!row.robux_disabled,
      wasPrice: row.was_price != null ? Number(row.was_price) : null,
      priority: !!row.priority,
      featured: !!row.featured,
      featuredOrder: Number(row.featured_order) || 0,
      weeklyDeal: !!row.weekly_deal,
      weeklyDealPct: row.weekly_deal_pct != null ? Number(row.weekly_deal_pct) : null,
      weeklyDealAuto: !!row.weekly_deal_auto,
      weeklyDealExcluded: !!row.weekly_deal_excluded,
      tech: Object.assign(defaultTech(), row.tech || {}),
      legal: Object.assign(defaultLegal(), {
        tos: legalRaw.tos,
        licenseTypes: Array.isArray(legalRaw.license_types) ? legalRaw.license_types : [],
        revenueSharePct: legalRaw.revenue_share_pct != null ? Number(legalRaw.revenue_share_pct) : '',
        revenueSharePaymentPlatform: legalRaw.revenue_share_payment_platform || '',
        revenueSharePaymentLink: legalRaw.revenue_share_payment_link || '',
        proofFiles: legalRaw.proof_files, devProofFiles: legalRaw.dev_proof_files,
        contacts: legalRaw.contacts, licenseCost: legalRaw.license_cost, licenseCostCurrency: legalRaw.license_cost_currency,
        licensePurchasedAt: legalRaw.license_purchased_at, minRegularUsd: legalRaw.min_regular_usd, minRegularRobux: legalRaw.min_regular_robux,
        minSaleUsd: legalRaw.min_sale_usd, minSaleRobux: legalRaw.min_sale_robux,
        maxDiscountPct: legalRaw.max_discount_pct,
        canBeFree: legalRaw.can_be_free, disallowSales: legalRaw.disallow_sales,
        hasRow: !!legalRaw.product_id
      }),
      versions: row.versions || [],
      siteVersion: row.last_released_version || row.version || '',
      storagePath: row.storage_path || '',
      visible: !!row.is_active,
      platform: row.platform,
      page: row.page,
      createdAt: row.created_at || null,
      reviews: row.reviews_count || 0,
      rating: Number(row.rating) || 0
    };
  }
  var PRODUCT_COLS = 'id, slug, title, description, long_description, image, gallery, video, cat, subcat, platform, page, tech, price_usd, was_price, robux_price, robux_disabled, test_url, resell_available, resell_price_usd, resell_robux_price, roblox_gamepass_id, roblox_universe_id, version, versions, changelog, last_released_version, featured, featured_order, priority, rating, reviews_count, is_active, weekly_deal, weekly_deal_auto, weekly_deal_excluded, weekly_deal_pct, created_at, updated_at, product_legal(*)';
  function refreshProducts() {
    if (!window.coldSupabase) return Promise.resolve();
    // storage_path (the internal download path) isn't readable through the public
    // API, so '*' is out; admins get the paths from an admin-only RPC and merge them.
    var cols = PRODUCT_COLS;
    return Promise.all([
      window.coldSupabase.from('products').select(cols).order('title'),
      window.coldSupabase.rpc('admin_product_storage_paths')
    ]).then(function (both) {
      var res = both[0];
      if (res.error) { console.error('[admin] failed to load products:', res.error.message); if (!readAgain('products', refreshProducts) && !PRODUCTS_LOADED) { PRODUCTS_LOADED = true; renderAll(); } return; }
      PRODUCTS_LOADED = true;
      if (both[1] && both[1].error) readAgain('products', refreshProducts); else READ_TRIES.products = 0;
      var paths = {};
      ((both[1] && !both[1].error && both[1].data) || []).forEach(function (r) { paths[r.id] = r.storage_path; });
      (res.data || []).forEach(function (r) { r.storage_path = paths[r.id] || ''; });
      PRODUCTS_CACHE = (res.data || []).map(mapProductRow);
      renderAll();
    });
  }
  function allProducts() { return PRODUCTS_CACHE; }
  function findProduct(id) { return allProducts().filter(function (p) { return p.id === id; })[0]; }

  function upsertPayloadFor(p, overrides, changes) {
    var o = overrides || {};
    var changed = changes ? changes.changed : Object.keys(o).filter(function (k) { return k !== 'legal' && k !== 'addons' && k !== 'storagePath'; });
    var legalChanged = changes ? changes.legalChanged : (o.legal ? Object.keys(o.legal) : []);
    return Object.assign({
      id: p.dbId,
      title: p.title,
      platform: p.platform,
      price: p.priceNum,
      cat: p.cat,
      subcat: p.subcat,
      desc: p.desc,
      longDesc: p.longDesc,
      image: p.image,
      gallery: p.gallery,
      video: p.video,
      testUrl: p.testUrl,
      resell: p.resell,
      resellPrice: p.resellPrice,
      resellRobuxPrice: p.resellRobuxPrice,
      robuxPrice: p.robuxPrice,
      robuxDisabled: p.robuxDisabled,
      wasPrice: p.wasPrice,
      priority: p.priority,
      featured: p.featured,
      featuredOrder: p.featuredOrder,
      visible: p.visible,
      tech: p.tech,
      versions: p.versions,
      legal: p.legal
    }, o, { changed: changed, legalChanged: legalChanged });
  }
  function callUpsertProduct(payload) {
    return invokeAdminFn('admin-upsert-product', payload, 'Save failed.');
  }
  function callDeleteProduct(dbId) {
    return invokeAdminFn('admin-delete-product', { id: dbId }, 'Delete failed.');
  }

  /* ================================================================
     PRODUCT LIST SORT (persisted across sessions, default newest)
     ================================================================ */
  var PROD_SORT = lsGet('coldd_admin_prod_sort_v1', 'newest');
  if (PROD_SORT === 'rating-desc') PROD_SORT = 'newest';
  // Products as a grid of big covers (default) or a list.
  var PROD_VIEW = lsGet('coldd_admin_prod_view_v1', 'grid') === 'list' ? 'list' : 'grid';

  /* ================================================================
     DATE RANGE
     ================================================================ */
  var RANGE_DAYS = lsGet('coldd_admin_range_v1', 30); // 1, 7, 30, 365, 0(=all)
  if (RANGE_DAYS === 90) RANGE_DAYS = 365; // 90d became 1y (2026-11-24)
  function inRange(iso) {
    if (!RANGE_DAYS) return true;
    return new Date(iso) >= rangeStart();
  }
  function daysAgoStart(n) { var d = daysAgo(n - 1); d.setHours(0, 0, 0, 0); return d; }
  // Start of the active range. data-range=1 is a true rolling 24-hour
  // window (not "since local midnight"); every other value is N calendar
  // days back to local midnight.
  function rangeStart() {
    if (RANGE_DAYS === 1) return new Date(Date.now() - 24 * 60 * 60 * 1000);
    return daysAgoStart(RANGE_DAYS);
  }
  // The window immediately before the current range, same length - e.g.
  // for the last 7 days, this is the 7 days before that. No meaningful
  // comparison for "All time", so callers should skip % change there.
  function prevRangeWindow() {
    if (RANGE_DAYS === 1) {
      var now = Date.now();
      return { start: new Date(now - 48 * 60 * 60 * 1000), end: new Date(now - 24 * 60 * 60 * 1000) };
    }
    var n = RANGE_DAYS || 1;
    return { start: daysAgoStart(n * 2), end: daysAgoStart(n) };
  }
  function pctDelta(cur, prev) {
    if (!RANGE_DAYS) return '';
    if (!prev) return cur ? '<span class="ds-delta up">▲ New</span>' : '';
    var pct = ((cur - prev) / prev) * 100;
    var cls = pct > 0.5 ? 'up' : pct < -0.5 ? 'down' : 'flat';
    var arrow = cls === 'up' ? '▲' : cls === 'down' ? '▼' : '–';
    return '<span class="ds-delta ' + cls + '">' + arrow + ' ' + Math.abs(Math.round(pct * 10) / 10) + '%</span>';
  }
  (function stickyRange() {
    var ticking = false, dock = null;
    function home(seg) { if (seg && seg.__home && seg.parentNode !== seg.__home) seg.__home.appendChild(seg); }
    function check() {
      ticking = false;
      var pinned = null;
      document.querySelectorAll('.adm-an > .adm-home-head, .adm-mkt > .adm-home-head, .adm-fin > .adm-home-head').forEach(function (h) {
        if (!h.__seg) { h.__seg = h.querySelector('.adm-range') || h.querySelector('.adm-fin-tools'); if (h.__seg) h.__seg.__home = h; }
        // Pinned once the header has scrolled up under the site bar (never while the bar is hidden, e.g. locked Finances).
        var stuck = !!h.offsetParent && h.getBoundingClientRect().bottom < 64 && !!h.__seg && !h.__seg.hidden;
        h.classList.toggle('is-stuck', stuck);
        if (stuck && !pinned) pinned = h;
      });
      if (!dock) { dock = document.createElement('div'); dock.className = 'adm-range-dock'; dock.hidden = true; document.body.appendChild(dock); }
      var cur = dock.firstElementChild, want = pinned && pinned.__seg;
      if (cur && cur !== want) home(cur);
      if (want && want.parentNode !== dock) dock.appendChild(want);
      dock.hidden = !want;
    }
    function soon() { if (!ticking) { ticking = true; requestAnimationFrame(check); } }
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    window.addEventListener('popstate', soon);
    // Switching pages changes which header is on screen.
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-panel]')) setTimeout(soon, 60); });
  })();
  function setRange(n) {
    RANGE_DAYS = n; lsSet('coldd_admin_range_v1', n);
    document.querySelectorAll('.adm-range button').forEach(function (b) { b.classList.toggle('active', +b.getAttribute('data-range') === n); });
    if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    if (curPanel === 'marketing') renderMarketing();
    if (curPanel === 'social') renderSocial();
    if (curPanel === 'home') renderHome();
  }

  /* ================================================================
     CHART HELPER (inline SVG, no external deps)
     ================================================================ */
  // Round axis for the bar charts: about 4 steps on a 1/2/2.5/5 x 10^n scale, so
  // the numbers down the left are real values you can read each bar against.
  function niceScale(max) {
    if (!(max > 0)) return { top: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
    var raw = max / 4, pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / pow;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
    var top = Math.ceil(max / step - 1e-9) * step, ticks = [];
    for (var t = 0; t <= top + step / 2; t += step) ticks.push(+t.toFixed(10));
    return { top: top, ticks: ticks };
  }
  function axisNum(v) {
    var a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (a >= 1e4) return Math.round(v / 1e3) + 'k';
    if (a >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(+v.toFixed(2));
  }
  function axisUsd(v) { return '$' + axisNum(v); }
  function svgBars(data, opts) {
    opts = opts || {};
    var w = opts.width || 640, h = opts.height || 140;
    var rawMax = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([0]));
    var sc = niceScale(rawMax);
    var fmt = opts.fmt || axisNum;
    var n = data.length || 1;
    var gap = 2;
    var bw = Math.max(1, (w / n) - gap);
    var grid = sc.ticks.map(function (t) {
      var y = h - (t / sc.top) * h;
      return '<line class="adm-chart-grid" x1="0" x2="' + w + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" vector-effect="non-scaling-stroke"></line>';
    }).join('');
    var bars = data.map(function (d, i) {
      var bh = Math.max(1.5, (d.v / sc.top) * h);
      var x = i * (w / n);
      var y = h - bh;
      var op = 0.42 + 0.58 * (rawMax ? d.v / rawMax : 0);
      var tipText = esc(d.label) + ': ' + esc(d.tip != null ? d.tip : d.v);
      return '<rect class="adm-chart-bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="' + (opts.color || 'var(--accent)') + '" opacity="' + op.toFixed(2) + '" data-tip="' + tipText + '"></rect>';
    }).join('');
    var labels = sc.ticks.map(function (t) { return esc(fmt(t)); });
    var axisW = Math.max.apply(null, labels.map(function (l) { return l.length; })) + 1;
    var axis = sc.ticks.map(function (t, i) {
      return '<span style="bottom:' + (t / sc.top * 100).toFixed(2) + '%">' + labels[i] + '</span>';
    }).join('');
    var xl = (data.length > 1 && data[0].label)
      ? '<div class="adm-chart-x"><span>' + esc(data[0].label) + '</span><span>' + esc(data[data.length - 1].label) + '</span></div>' : '';
    return '<div class="adm-chart-wrap"><div class="adm-chart-axis" style="height:' + h + 'px;min-width:' + axisW + 'ch">' + axis + '</div>' +
      '<div class="adm-chart-main"><svg viewBox="0 0 ' + w + ' ' + h + '" class="adm-chart" style="height:' + h + 'px" preserveAspectRatio="none">' + grid + bars + '</svg>' + xl + '</div></div>';
  }

  // Donut / pie with a legend. segments: [{ label, value, color, display?,
  // tip? }] - `display` is trusted markup for the legend value cell,
  // `tip` overrides the hover text. Zero/negative segments are dropped.
  function donutChart(segments, opts) {
    opts = opts || {};
    segments = (segments || []).filter(function (s) { return s.value > 0; });
    var total = segments.reduce(function (a, s) { return a + s.value; }, 0);
    if (!total) return '<p class="adm-empty">No data in this range.</p>';
    var size = 168, c = size / 2, r = 64, sw = 28, circ = 2 * Math.PI * r, off = 0;
    var arcs = segments.map(function (s) {
      var dash = (s.value / total) * circ;
      var pctS = Math.round(s.value / total * 100);
      var tip = s.tip || (s.label + ' · ' + (s.plain != null ? s.plain : s.value) + ' · ' + pctS + '%');
      var seg = '<circle class="adm-donut-seg" cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="' + sw +
        '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (circ - dash).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) +
        '" data-tip="' + esc(tip) + '"></circle>';
      off += dash;
      return seg;
    }).join('');
    var center = opts.centerLabel
      ? '<text x="' + c + '" y="' + (c - 3) + '" class="adm-donut-c1">' + esc(opts.centerLabel) + '</text>' +
        '<text x="' + c + '" y="' + (c + 13) + '" class="adm-donut-c2">' + esc(opts.centerSub || '') + '</text>'
      : '';
    var legend = '<div class="adm-donut-key">' + segments.map(function (s) {
      return '<span><i style="background:' + s.color + '"></i><span class="adm-donut-lbl">' + esc(s.label) + '</span>' +
        '<b>' + (s.display != null ? s.display : esc(String(s.value))) + '</b>' +
        '<em>' + Math.round(s.value / total * 100) + '%</em></span>';
    }).join('') + '</div>';
    return '<div class="adm-donut-wrap"><svg class="adm-donut" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<g transform="rotate(-90 ' + c + ' ' + c + ')">' + arcs + '</g>' + center + '</svg>' + legend + '</div>';
  }

  // One delegated cursor-following tooltip for every chart on the page -
  // bars, donut segments, sparkline points. Survives the panel re-renders
  // (Marketing polls every 10s, Analytics on data refresh) that a
  // per-container listener wouldn't. The native <title> is dropped in
  // favour of this since it's slow and unstyled.
  var CHART_HIT = '.adm-chart-bar, .adm-donut-seg, .adm-spark-pt, .adm-hbar';
  (function () {
    var tipEl = null;
    function tip() {
      if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'adm-chart-tip'; tipEl.hidden = true; document.body.appendChild(tipEl); }
      return tipEl;
    }
    function clearHover() {
      document.querySelectorAll('.adm-chart-bar.hover, .adm-donut-seg.hover, .adm-spark-pt.hover, .adm-hbar.hover').forEach(function (x) { x.classList.remove('hover'); });
    }
    document.addEventListener('mousemove', function (e) {
      var t = e.target.closest ? e.target.closest(CHART_HIT) : null;
      var box = tip();
      if (!t || !t.getAttribute('data-tip')) {
        if (!box.hidden) { box.hidden = true; clearHover(); }
        return;
      }
      box.hidden = false;
      box.textContent = t.getAttribute('data-tip');
      box.style.left = (e.clientX + 14) + 'px';
      box.style.top = (e.clientY + 14) + 'px';
      if (!t.classList.contains('hover')) {
        clearHover();
        t.classList.add('hover');
      }
    });
    document.addEventListener('mouseleave', function () { var box = tip(); box.hidden = true; clearHover(); }, true);
  })();
  // Kept as a no-op - charts are wired globally now, but call sites still
  // invoke it.
  function attachChartTooltip() {}

  /* ================================================================
     AGGREGATION (all computed live from ORDERS for the active range)
     ================================================================ */
  function ordersInRange() { return ORDERS.filter(function (o) { return inRange(o.date); }); }
  // Sales-performance aggregations (revenue, order count, AOV, conversion,
  // best sellers, coupon stats) count real purchases only. A source:'granted'
  // row is a free admin comp - $0, no coupon, no checkout - and folding it in
  // inflated the order count over what Recent Orders shows and pulled AOV /
  // conversion toward zero. Grants still appear in full in the Orders panel.
  function completedInRange() {
    return ordersInRange().filter(function (o) { return !o.isTest && o.status === 'completed' && o.source !== 'granted'; });
  }
  function completedInWindow(start, end) {
    return ORDERS.filter(function (o) { var d = new Date(o.date); return !o.isTest && o.status === 'completed' && o.source !== 'granted' && d >= start && d < end; });
  }
  // Real USD and real Robux totals (not the USD-equivalent record-keeping
  // figure robux orders also carry) - for revenue stat tiles, not display
  // of any single order's actual charge.
  function websiteRevenue(list) {
    var usdTotal = 0, robuxTotal = 0;
    list.forEach(function (o) { if (o.currency === 'robux') robuxTotal += o.totalRobux; else usdTotal += o.total; });
    return { usd: usdTotal, robux: robuxTotal };
  }
  // Flattens completed orders' line items for product/category-level
  // aggregation (an order can contain multiple items, unlike the old
  // one-product-per-order mock ledger).
  function completedItemsInRange() {
    var out = [];
    completedInRange().forEach(function (o) {
      (o.items || []).forEach(function (it) {
        var product = findProduct(it.product_slug);
        out.push({
          productId: it.product_slug,
          title: it.title,
          image: product ? product.image : o.image,
          cat: product ? product.cat : o.cat,
          qty: it.qty || 1,
          revenue: (Number(it.unit_price_usd) || 0) * (it.qty || 1)
        });
      });
    });
    return out;
  }

  function revenueTotals() {
    var comp = completedInRange();
    var totalUSD = 0, byCurrency = { usd: 0, aud: 0, robux: 0 };
    comp.forEach(function (o) { totalUSD += o.total; byCurrency[o.currency] = (byCurrency[o.currency] || 0) + o.total; });
    return { totalUSD: totalUSD, byCurrency: byCurrency, count: comp.length };
  }
  function bestSellers(limit) {
    var map = {};
    completedItemsInRange().forEach(function (it) {
      map[it.productId] = map[it.productId] || { id: it.productId, title: it.title, image: it.image, units: 0, revenue: 0 };
      map[it.productId].units += it.qty;
      map[it.productId].revenue += it.revenue;
    });
    // BuiltByBit sales join the same list; a listing that matches a site product by title adds
    // to that product's row, otherwise it gets its own row.
    if (BBB.configured) {
      var bprods = allProducts();
      bbbBestSellers(RANGE_DAYS ? rangeStart() : null, new Date(Date.now() + 1000)).forEach(function (e) {
        var prod = bprods.filter(function (p) { return bbbNorm(p.title) === bbbNorm(e.title); })[0];
        var key = prod ? prod.id : 'bbb:' + e.id;
        var m = map[key] = map[key] || { id: key, title: prod ? prod.title : e.title, image: prod ? prod.image : '/mp-logos/builtbybit.png', units: 0, revenue: 0 };
        m.units += e.units; m.revenue += e.revenue;
        m.bbbUnits = (m.bbbUnits || 0) + e.units;
      });
    }
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.revenue - a.revenue; }).slice(0, limit || 6);
  }
  function revenueByCategory() {
    var map = {};
    completedItemsInRange().forEach(function (it) {
      map[it.cat] = (map[it.cat] || 0) + it.revenue;
    });
    return Object.keys(map).map(function (k) { return { label: k, v: map[k] }; }).sort(function (a, b) { return b.v - a.v; });
  }
  function dailyRevenueSeries() {
    var days = RANGE_DAYS || 120;
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = daysAgo(i);
      var key = d.toDateString();
      var v = 0;
      ORDERS.forEach(function (o) { if (!o.isTest && o.status === 'completed' && new Date(o.date).toDateString() === key) v += o.total; });
      out.push({ label: fmtDate(d), v: Math.round(v * 100) / 100, tip: usd(v) });
    }
    return out;
  }
  function trafficSeries() {
    var days = RANGE_DAYS || 120;
    var rows = TRAFFIC.slice(Math.max(0, TRAFFIC.length - days));
    return rows.map(function (r) { return { label: fmtDate(new Date(r.date)), v: r.pageviews, tip: r.pageviews + ' views' }; });
  }

  /* ----------------------------------------------------------------
     SITE ANALYTICS: payment mix, customer mix, refunds, AOV trend.
     All USD figures use o.total (the USD or USD-equivalent record-
     keeping value), matching the rest of the Analytics panel, so a
     Robux order still counts toward the mix at its book value.
     ---------------------------------------------------------------- */
  function paymentMethodLabel(o) {
    if (o.currency === 'robux') return 'Robux';
    var p = String(o.paymentProvider || '').toLowerCase();
    if (p === 'paypal') return 'PayPal';
    if (p === 'crypto' || p === 'nowpayments' || p === 'coinbase') return 'Crypto';
    if (!p || p === 'stripe' || p === 'card') return 'Card';
    return p.charAt(0).toUpperCase() + p.slice(1);
  }
  function methodColor(label) {
    return ({ Card: 'var(--accent)', PayPal: '#3b7bbf', Crypto: '#e8b84b', Robux: 'var(--price)' })[label] || 'var(--fg-3)';
  }
  function revenueByMethod() {
    var map = {};
    completedInRange().forEach(function (o) {
      var k = paymentMethodLabel(o);
      if (!map[k]) map[k] = { usd: 0, robux: 0 };
      map[k].usd += Number(o.total) || 0;
      if (o.currency === 'robux') map[k].robux += Number(o.totalRobux) || 0;
    });
    var total = Object.keys(map).reduce(function (s, k) { return s + map[k].usd; }, 0);
    return Object.keys(map).map(function (k) {
      return { label: k, v: map[k].usd, robux: map[k].robux, pct: total ? map[k].usd / total * 100 : 0 };
    }).sort(function (a, b) { return b.v - a.v; });
  }
  function repeatCustomerStats() {
    var byUser = {};
    ORDERS.forEach(function (o) {
      if (!o.isTest && o.status === 'completed' && o.source !== 'granted' && o.userId) byUser[o.userId] = (byUser[o.userId] || 0) + 1;
    });
    var ids = Object.keys(byUser);
    var repeat = ids.filter(function (id) { return byUser[id] >= 2; }).length;
    return { payers: ids.length, repeat: repeat, rate: ids.length ? repeat / ids.length * 100 : 0 };
  }
  function refundStats() {
    var inr = ordersInRange().filter(function (o) { return o.source !== 'granted'; });
    var refunded = inr.filter(function (o) { return o.status === 'refunded'; });
    var completed = inr.filter(function (o) { return !o.isTest && o.status === 'completed'; });
    var denom = completed.length + refunded.length;
    return {
      count: refunded.length,
      rate: denom ? refunded.length / denom * 100 : 0,
      usd: refunded.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0)
    };
  }
  function aovDailySeries() {
    var days = RANGE_DAYS || 120;
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = daysAgo(i), key = d.toDateString();
      var rev = 0, n = 0;
      ORDERS.forEach(function (o) {
        if (!o.isTest && o.status === 'completed' && o.source !== 'granted' && new Date(o.date).toDateString() === key) { rev += Number(o.total) || 0; n++; }
      });
      var v = n ? rev / n : 0;
      out.push({ label: fmtDate(d), v: Math.round(v * 100) / 100, tip: usd(v) + (n ? ' · ' + n + ' order' + (n === 1 ? '' : 's') : '') });
    }
    return out;
  }
  function categoryRevenueWindow(list) {
    var map = {};
    (list || []).forEach(function (o) {
      (o.items || []).forEach(function (it) {
        var product = findProduct(it.product_slug);
        var cat = product ? product.cat : o.cat;
        map[cat] = (map[cat] || 0) + (Number(it.unit_price_usd) || 0) * (it.qty || 1);
      });
    });
    return map;
  }

  // Visit -> product -> cart -> checkout -> paid, by distinct session over
  // the active range. Visitors/product/checkout come from page_views;
  // "added to cart" from client_events; "paid" is the completed order
  // count (orders carry no session id, so that last step isn't session-
  // deduped - it's a straight count).
  function funnelCounts() {
    var start = RANGE_DAYS ? rangeStart() : new Date(0);
    var sess = {}, prod = {}, chk = {}, cart = {};
    TRAFFIC_ROWS.forEach(function (r) {
      if (!r.s || new Date(r.d) < start) return;
      sess[r.s] = true;
      if (r.p === '/product' || r.p.indexOf('/product/') === 0) prod[r.s] = true;
      if (r.p === '/checkout') chk[r.s] = true;
    });
    // A session that added to cart or began checkout is a visitor, even if its
    // page view wasn't logged, so no later step can ever exceed "visited".
    CLIENT_EVENT_ROWS.forEach(function (e) {
      if (!e.s || new Date(e.d) < start) return;
      if (e.type === 'add_to_cart') { cart[e.s] = true; sess[e.s] = true; }
      if (e.type === 'checkout_started') { chk[e.s] = true; sess[e.s] = true; }
    });
    return {
      visitors: Object.keys(sess).length,
      product: Object.keys(prod).length,
      cart: Object.keys(cart).length,
      checkout: Object.keys(chk).length,
      paid: completedInRange().length
    };
  }
  function topSearches(limit) {
    var start = RANGE_DAYS ? rangeStart() : new Date(0);
    var map = {};
    CLIENT_EVENT_ROWS.forEach(function (e) {
      if (e.type !== 'search' || !e.meta || !e.meta.q || new Date(e.d) < start) return;
      var q = String(e.meta.q).toLowerCase().trim();
      if (!map[q]) map[q] = { q: q, count: 0, noResults: 0 };
      map[q].count++;
      if (e.meta.results === 0) map[q].noResults++;
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.count - a.count; }).slice(0, limit || 15);
  }
  function howHeard() {
    var start = RANGE_DAYS ? rangeStart() : new Date(0);
    var LABELS = { youtube: 'YouTube', tiktok: 'TikTok', discord: 'Discord', friend: 'A friend',
      search: 'Google / search', roblox: 'In a Roblox game', other: 'Somewhere else', x: 'X' };
    var map = {}, total = 0;
    CLIENT_EVENT_ROWS.forEach(function (e) {
      if (e.type !== 'how_heard' || !e.meta || !e.meta.id || new Date(e.d) < start) return;
      var k = String(e.meta.id);
      map[k] = (map[k] || 0) + 1; total++;
    });
    return Object.keys(map).map(function (k) {
      return { label: LABELS[k] || k, count: map[k], pct: total ? Math.round(map[k] / total * 100) : 0 };
    }).sort(function (a, b) { return b.count - a.count; });
  }
  function conversionRate() {
    var days = RANGE_DAYS || 120;
    var rows = TRAFFIC.slice(Math.max(0, TRAFFIC.length - days));
    var sessions = rows.reduce(function (s, r) { return s + r.sessions; }, 0);
    var orders = completedInRange().length;
    return sessions ? (orders / sessions) * 100 : 0;
  }
  function avgOrderValue() {
    var comp = completedInRange();
    if (!comp.length) return 0;
    return comp.reduce(function (s, o) { return s + o.total; }, 0) / comp.length;
  }
  function couponStats() {
    // usage_count/limit come straight off the coupons table (incremented
    // server-side in create-checkout-session). discountGiven/revenue are
    // computed live from the real orders table's coupon_code/discount_usd.
    // Every one-time WELCOME-xxxx code (one is minted per signup) is folded
    // into a single "Welcome offer" line, otherwise the list is one row per
    // subscriber.
    function key(code) { return /^WELCOME-/i.test(String(code)) ? 'WELCOME' : code; }
    var byCode = {};
    completedInRange().forEach(function (o) {
      if (!o.couponCode) return;
      var k = key(o.couponCode);
      byCode[k] = byCode[k] || { discountGiven: 0, revenue: 0 };
      byCode[k].discountGiven += o.discount;
      byCode[k].revenue += o.total;
    });
    var rows = [], welcome = null;
    COUPONS.forEach(function (c) {
      if (key(c.code) === 'WELCOME') {
        if (!welcome) { welcome = { code: 'WELCOME', label: 'Welcome offer', active: false, limit: 0, uses: 0, issued: 0 }; rows.push(welcome); }
        welcome.issued++; welcome.uses += c.usageCount || 0; welcome.active = welcome.active || c.active;
        return;
      }
      rows.push({ code: c.code, active: c.active, limit: c.limit, uses: c.usageCount });
    });
    return rows.map(function (r) {
      var s = byCode[r.code];
      r.discountGiven = s ? s.discountGiven : 0;
      r.revenue = s ? s.revenue : 0;
      return r;
    });
  }

  /* ================================================================
     NAV / PANEL SWITCHING
     ================================================================ */
  var PANELS = ['home', 'finances', 'legacy-finances', 'tasks', 'site', 'social', 'analytics', 'marketing', 'marketplaces', 'products', 'unreleased', 'product-edit', 'product-update', 'orders', 'order-detail', 'giveaways', 'giveaway-detail', 'resellers', 'reseller-edit', 'reviews', 'sales', 'sitemgmt', 'content', 'commissions', 'commission', 'leads', 'devs', 'payouts', 'services'];
  var curPanel = 'home';

  /* ---- URL routing ----
     Real per-section URLs so browser back/forward moves between admin
     sections instead of leaving /admin entirely. Top-level sections each
     get their own address; product-edit additionally nests the product's
     slug (/admin/products/<slug>/, pre-generated as a real file by
     gen-admin-pages.py, mirroring gen-product-pages.py for the storefront).
     Everything else that isn't a top-level section (a specific order, a
     reseller, the unreleased-files drawer) still gets a working pushState
     URL for back/forward during normal use, but has no static file of its
     own - those IDs are unbounded and not worth pre-rendering, so a hard
     refresh on one of those exact deep URLs falls back to its parent list. */
  var PANEL_PATH = {
    home: '/admin/', finances: '/admin/finances/', 'legacy-finances': '/admin/legacy-finances/', tasks: '/admin/tasks/', site: '/admin/site/', social: '/admin/social/', products: '/admin/products/', sales: '/admin/sales/',
    marketing: '/admin/marketing/', marketplaces: '/admin/marketplaces/', analytics: '/admin/analytics/', orders: '/admin/orders/',
    giveaways: '/admin/giveaways/', resellers: '/admin/resellers/', reviews: '/admin/reviews/', content: '/admin/content/',
    sitemgmt: '/admin/sitemgmt/',
    commissions: '/admin/commissions/', leads: '/admin/leads/', devs: '/admin/devs/', payouts: '/admin/payouts/', services: '/admin/services/'
  };
  var PANEL_PARENT = { 'product-edit': 'products', 'product-update': 'products', unreleased: 'products', 'order-detail': 'orders', 'giveaway-detail': 'giveaways', 'reseller-edit': 'resellers', commission: 'commissions' };
  function urlForPanel(name, extra) {
    if (PANEL_PATH[name]) return PANEL_PATH[name];
    var parent = PANEL_PARENT[name];
    if (parent && PANEL_PATH[parent]) return PANEL_PATH[parent] + (extra ? extra + '/' : '');
    return PANEL_PATH.home;
  }
  function showPanel(name, opts) {
    opts = opts || {};
    if (PANELS.indexOf(name) < 0) name = 'home';
    curPanel = name;
    PANELS.forEach(function (p) {
      var sec = $('adm-panel-' + p);
      if (sec) sec.hidden = (p !== name);
    });
    var navTarget = PANEL_PARENT[name] || name;
    document.querySelectorAll('.dash-nav a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-panel') === navTarget); });
    renderPanel(name);
    window.scrollTo(0, 0);
    if (typeof autoGrowAll === 'function') setTimeout(autoGrowAll, 0);
    if (!opts.skipUrl) {
      var url = urlForPanel(name, opts.extra);
      if (location.pathname !== url) history.pushState({ panel: name, extra: opts.extra || null }, '', url);
    }
  }
  // The Agency pages (admin-agency.js) route through this same engine.
  window.admShowPanel = showPanel;
  function findProductBySlug(slug) { return allProducts().filter(function (p) { return p.slug === slug; })[0]; }
  // Re-derives the panel from the current URL - used on boot and whenever
  // the user navigates with the browser's own back/forward buttons.
  function routeFromLocation() {
    var parts = location.pathname.replace(/^\/admin\/?/, '').replace(/\/$/, '').split('/').filter(Boolean);
    var section = parts[0], sub = parts[1];
    if (!section || !PANEL_PATH[section]) { showPanel('home', { skipUrl: true }); return; }
    if (section === 'products' && sub) {
      if (sub === 'new') { openProductCreate({ skipUrl: true }); return; }
      if (sub === 'unreleased') { showPanel('unreleased', { skipUrl: true, extra: 'unreleased' }); return; }
      // Products load asynchronously - poll the same way the older
      // ?product= query-param deep link already does further below.
      var tries = 0;
      (function wait() {
        var prod = findProductBySlug(sub);
        if (prod) openProductEdit(prod.id, { skipUrl: true });
        else if (tries++ < 40) setTimeout(wait, 150);
        else showPanel('products', { skipUrl: true });
      })();
      return;
    }
    // In-app back/forward to one claim (/admin/giveaways/<ref>/). There's no
    // static file at that depth, so this only fires on history navigation.
    if (section === 'giveaways' && sub) {
      var gwTries = 0;
      (function waitClaim() {
        var claim = PRIZE_CLAIMS.filter(function (c) { return c.ref === sub; })[0];
        if (claim) { viewClaimId = claim.id; showPanel('giveaway-detail', { skipUrl: true, extra: sub }); }
        else if (gwTries++ < 40 && !PRIZE_CLAIMS_LOADED) setTimeout(waitClaim, 150);
        else showPanel('giveaways', { skipUrl: true });
      })();
      return;
    }
    // In-app back/forward to one commission (/admin/commissions/<id>/); no static file at that depth.
    if (section === 'commissions' && sub && window.AGENCY) { window.AGENCY.open(sub, { skipUrl: true }); return; }
    showPanel(section, { skipUrl: true });
  }
  window.addEventListener('popstate', function () { routeFromLocation(); });
  function renderPanel(name) {
    if (name === 'home') renderHome();
    else if (name === 'legacy-finances') renderFinances();
    else if (name === 'finances') { if (window.FINANCES) window.FINANCES.render(); }
    else if (name === 'tasks') renderWork();
    else if (name === 'analytics') renderAnalytics();
    else if (name === 'site') renderSite();
    else if (name === 'social') renderSocial();
    else if (name === 'marketing') renderMarketing();
    else if (name === 'marketplaces') renderMarketplaces();
    else if (name === 'products') renderProducts();
    else if (name === 'unreleased') renderUnreleasedFiles();
    else if (name === 'orders') renderOrders();
    else if (name === 'order-detail') renderOrderDetail();
    else if (name === 'giveaways') { renderGiveaways(); renderPayouts(); if (Date.now() - PRIZE_CLAIMS_AT > 60000) refreshPrizeClaims(); }
    else if (name === 'giveaway-detail') renderGiveawayDetail();
    else if (name === 'resellers') renderResellers();
    else if (name === 'reviews') renderReviews();
    else if (name === 'sales') { renderEvents(); renderCoupons(); }
    else if (name === 'sitemgmt') {
      refreshSiteStatus(); renderRobloxContainers(); refreshRobloxCookieHealth(); refreshRobloxPool();
      renderStaff(); renderUsers(); renderAudit(); refreshAuditLog();
    }
    else if (name === 'content') { renderPosts(); renderTutorials(); renderReleases(); }
    else if (window.AGENCY && window.AGENCY.has(name)) window.AGENCY.render(name);
  }
  function renderAll() { renderPanel(curPanel); }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-panel]');
    if (a) { e.preventDefault(); showPanel(a.getAttribute('data-panel')); }
  });

  document.querySelectorAll('.adm-range button').forEach(function (b) {
    b.addEventListener('click', function () { setRange(+b.getAttribute('data-range')); });
  });

  /* ================================================================
     HOME PANEL
     ================================================================ */
  function pageviewsInWindow(start, end) {
    return TRAFFIC.filter(function (r) { var d = new Date(r.date); return d >= start && d < end; }).reduce(function (s, r) { return s + r.pageviews; }, 0);
  }
  function statTile(label, main, sub, deltaHtml, opts) {
    opts = opts || {};
    var attrs = opts.panel ? ' data-panel="' + esc(opts.panel) + '" style="cursor:pointer;"' : '';
    var title = opts.title ? ' title="' + esc(opts.title) + '"' : '';
    // opts.flash plays a brief "just updated" pulse on the number - only
    // ever passed true by a caller that already diffed against the
    // previous value, so a stat that hasn't actually changed (which is
    // most of them, most 10s ticks) never animates.
    var numClass = opts.flash ? ' ds-num-flash' : '';
    return '<div class="dash-stat glass"' + attrs + title + '><span class="ds-label">' + esc(label) + '</span><span class="ds-num' + numClass + '">' + main + '</span>' +
      (sub ? '<span class="ds-sub">' + sub + '</span>' : '') + (deltaHtml || '') + '</div>';
  }
  // Placeholder tiles shown while ORDERS is still loading, so the panels
  // never flash a computed-from-nothing 0.
  function loadingStats(n) {
    var one = '<div class="dash-stat glass"><span class="ds-label">Loading…</span><span class="ds-num"> - </span></div>';
    return new Array(n + 1).join(one);
  }
  /* ----------------------------------------------------------------
     Dashboard home (2026-11-23 redesign). Overview cards with their own
     24h / 7d / 30d / Lifetime filter, the latest website orders, Sales by
     platform (AU$ per month per marketplace, plus a rolling 30-day table)
     and Today's work. Every money figure is AU$: USD at AUD_RATE, Robux at
     the DevEx rate first (same conversion the rest of the admin uses).
     ---------------------------------------------------------------- */
  var sideWho = $('admSideWho');
  if (sideWho) sideWho.textContent = (ADMIN.username || 'Staff') + ' · ' + ({ owner: 'Owner', admin: 'Admin', support: 'Support' }[ADMIN.role] || 'Staff');
  var HOME_PERIOD = lsGet('coldd_admin_home_period_v1', 30); // 1, 7, 30, 0 (= lifetime)
  if ([1, 7, 30, 0].indexOf(HOME_PERIOD) < 0) HOME_PERIOD = 30;
  var DAY_MS = 86400000;
  // Fixed order: a platform keeps its colour (--pf-<key>) whatever the data does.
  // One fixed order everywhere (tables, chart tooltips, product badges).
  var HOME_PLATFORMS = [
    { key: 'site', label: 'coldd.dev' },
    { key: 'builtbybit', label: 'BuiltByBit' },
    { key: 'creatorstore', label: 'Creator Store' },
    { key: 'clearlydev', label: 'ClearlyDev' },
    { key: 'parcel', label: 'Parcel' },
    { key: 'payhip', label: 'Payhip' }
  ];
  // Platforms that also take Robux: their AU$ is real-money sales only, and the
  // Robux they took is shown beside it ("A$10.00 | R$ 1,000"), never converted.
  var PF_ROBUX = { site: true, parcel: true };
  var HOME_ICON = {
    redeem: 'M160-280v80h640v-80H160Zm0-440h88q-5-9-6.5-19t-1.5-21q0-50 35-85t85-35q30 0 55.5 15.5T460-826l20 26 20-26q18-24 44-39t56-15q50 0 85 35t35 85q0 11-1.5 21t-6.5 19h88q33 0 56.5 23.5T880-640v440q0 33-23.5 56.5T800-120H160q-33 0-56.5-23.5T80-200v-440q0-33 23.5-56.5T160-720Zm0 320h640v-240H596l84 114-64 46-136-184-136 184-64-46 82-114H160v240Zm228.5-331.5Q400-743 400-760t-11.5-28.5Q377-800 360-800t-28.5 11.5Q320-777 320-760t11.5 28.5Q343-720 360-720t28.5-11.5ZM600-720q17 0 28.5-11.5T640-760q0-17-11.5-28.5T600-800q-17 0-28.5 11.5T560-760q0 17 11.5 28.5T600-720Z',
    payments: 'M560-440q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35ZM280-320q-33 0-56.5-23.5T200-400v-320q0-33 23.5-56.5T280-800h560q33 0 56.5 23.5T920-720v320q0 33-23.5 56.5T840-320H280Zm80-80h400q0-33 23.5-56.5T840-480v-160q-33 0-56.5-23.5T760-720H360q0 33-23.5 56.5T280-640v160q33 0 56.5 23.5T360-400Zm440 240H120q-33 0-56.5-23.5T40-240v-440h80v440h680v80ZM280-400v-320 320Z',
    rocket_launch: 'm226-559 78 33q14-28 29-54t33-52l-56-11-84 84Zm142 83 114 113q42-16 90-49t90-75q70-70 109.5-155.5T806-800q-72-5-158 34.5T492-656q-42 42-75 90t-49 90Zm155-121.5q0-33.5 23-56.5t57-23q34 0 57 23t23 56.5q0 33.5-23 56.5t-57 23q-34 0-57-23t-23-56.5ZM565-220l84-84-11-56q-26 18-52 32.5T532-299l33 79Zm313-653q19 121-23.5 235.5T708-419l20 99q4 20-2 39t-20 33L538-80l-84-197-171-171-197-84 167-168q14-14 33.5-20t39.5-2l99 20q104-104 218-147t235-24ZM157-321q35-35 85.5-35.5T328-322q35 35 34.5 85.5T327-151q-25 25-83.5 43T82-76q14-103 32-161.5t43-83.5Zm57 56q-10 10-20 36.5T180-175q27-4 53.5-13.5T270-208q12-12 13-29t-11-29q-12-12-29-11.5T214-265Z',
    error: 'M508.5-291.5Q520-303 520-320t-11.5-28.5Q497-360 480-360t-28.5 11.5Q440-337 440-320t11.5 28.5Q463-280 480-280t28.5-11.5ZM440-440h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z',
    close: 'm256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z',
    add: 'M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z',
    chevron_right: 'M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z',
    open_in_new: 'M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h280v80H200v560h560v-280h80v280q0 33-23.5 56.5T760-120H200Zm188-212-56-56 372-372H560v-80h280v280h-80v-144L388-332Z',
    arrow_upward: 'M440-160v-487L216-423l-56-57 320-320 320 320-56 57-224-224v487h-80Z',
    arrow_downward: 'M440-800v487L216-537l-56 57 320 320 320-320-56-57-224 224v-487h-80Z'
  };
  function homeIcon(name, size) {
    var d = HOME_ICON[name] || (window.MSYM && window.MSYM[name]);
    if (!d) return '';
    var s = size || 16;
    return '<svg class="msym" viewBox="0 -960 960 960" width="' + s + '" height="' + s + '" fill="currentColor" aria-hidden="true"><path d="' + d + '"/></svg>';
  }
  function pfVar(key) { return 'var(--pf-' + key + ')'; }
  function pfMark(key) {
    if (key === 'site') return '<img class="adm-pf-logo" src="/logo.png" alt="" width="18" height="18" loading="lazy" />';
    return '<img class="adm-pf-logo" src="/mp-logos/' + key + '.png" alt="" width="18" height="18" loading="lazy" />';
  }

  function usdToAud(n) { return (Number(n) || 0) * AUD_RATE; }
  // A sale's AU$: its US$ at the rate of the day it happened.
  function usdToAudAt(n, t) { return (Number(n) || 0) * audRateOn(t); }
  function robuxToAud(n) { return (Number(n) || 0) * DEVEX_USD_PER_ROBUX * AUD_RATE; }
  // Formats a figure that is already AU$ (aud() above converts from USD).
  function fmtA(v, whole) {
    v = Number(v) || 0;
    var w = whole || Math.abs(v) >= 10000;
    return 'A$' + v.toLocaleString('en-AU', { minimumFractionDigits: w ? 0 : 2, maximumFractionDigits: w ? 0 : 2 });
  }
  // Platforms that sell mostly in Robux (Parcel): Robux first, its real AU$ sales greyed.
  var PF_RBX_MAIN = { parcel: true };
  function pfValue(key, aud, robux, whole) {
    if (PF_RBX_MAIN[key]) return robuxRaw(robux) + '<span class="adm-rbx"> | ' + fmtA(aud, whole) + '</span>';
    return PF_ROBUX[key] ? fmtA(aud, whole) + '<span class="adm-rbx"> | ' + robuxRaw(robux) + '</span>' : fmtA(aud, whole);
  }
  function plural(n, word) { return num(n) + ' ' + word + (n === 1 ? '' : 's'); }
  function fmtPctAbs(p) { p = Math.abs(p); return (p >= 100 ? Math.round(p) : Math.round(p * 10) / 10) + '%'; }

  // Every sale on every platform as { pf, t, aud, robux, n }. Money sales BEFORE FEES:
  // what the buyer paid, converted at the rate of the day of the sale. Robux sales are
  // what the group receives, after Roblox's 30% (rbxNet). Website orders
  // count once paid (no tests, no admin grants); BuiltByBit is FinalPrice;
  // platform_sales rows use the sale amount; Parcel's Robux sales come from the group
  // sale ledger (PARCEL_RBX). Refunds are left out.
  function homeSales() {
    var out = [];
    ORDERS.forEach(function (o) {
      if (o.isTest || o.status !== 'completed' || o.source === 'granted') return;
      var t = Date.parse(o.paidAt || o.date);
      if (o.currency === 'robux') out.push({ pf: 'site', t: t, aud: 0, robux: rbxNet(o.totalRobux), n: 1 });
      else out.push({ pf: 'site', t: t, aud: usdToAudAt(o.total, t), robux: 0, n: 1 });
    });
    if (BBB.configured) BBB.purchases.forEach(function (p) {
      if (!bbbIsUsd(p)) return;
      var bt = Date.parse(p.purchased_at);
      out.push({ pf: 'builtbybit', t: bt, aud: usdToAudAt(p.price, bt), robux: 0, n: 1 });
    });
    PSALES.forEach(function (s) {
      if (s.status === 'refunded') return;
      // One row is one order, however many items it held (a ClearlyDev cart can carry several).
      if (s.currency === 'ROBUX') out.push({ pf: s.platform, t: s.t, aud: 0, robux: psRbx(s), n: 1 });
      else out.push({ pf: s.platform, t: s.t, aud: usdToAudAt(s.usd, s.t), robux: 0, n: 1 });
    });
    // Parcel's Robux from the group ledger (what the group received) that no Parcel order covers:
    // revenue in its period only, never counted as orders (the ledger is not a purchase log).
    PARCEL_RBX.forEach(function (x) { out.push({ pf: 'parcel', t: x.t, aud: 0, robux: x.net, n: 0 }); });
    return out;
  }
  function sumSales(list, start, end, pf) {
    var r = { aud: 0, robux: 0, n: 0 };
    var s = start ? start.getTime() : -Infinity, e = end ? end.getTime() : Infinity;
    list.forEach(function (x) {
      if (x.t < s || x.t >= e || (pf && x.pf !== pf)) return;
      r.aud += x.aud; r.robux += x.robux; r.n += x.n;
    });
    return r;
  }
  // Rolling windows: the last 24 hours / 7 / 30 days against the same length before it.
  function homeWindow() {
    var now = Date.now(), p = HOME_PERIOD;
    if (!p) return { start: null, end: new Date(now + 60000), prevStart: null, prevEnd: null };
    return { start: new Date(now - p * DAY_MS), end: new Date(now + 60000), prevStart: new Date(now - 2 * p * DAY_MS), prevEnd: new Date(now - p * DAY_MS) };
  }
  function periodWord() { return HOME_PERIOD === 1 ? '24 hours' : HOME_PERIOD + ' days'; }
  function homeDelta(cur, prev, w) {
    if (!w.prevStart) return '<span class="adm-kpi-cmp">All time</span>';
    var against = 'previous ' + periodWord();
    if (!prev) return cur
      ? '<span class="adm-kpi-delta up">New</span><span class="adm-kpi-cmp">nothing in the ' + against + '</span>'
      : '';
    var pct = (cur - prev) / prev * 100;
    if (Math.abs(pct) < 0.5) return '';
    var cls = pct > 0 ? 'up' : 'down';
    return '<span class="adm-kpi-delta ' + cls + '">' + homeIcon(cls === 'up' ? 'arrow_upward' : 'arrow_downward', 13) + fmtPctAbs(pct) + '</span><span class="adm-kpi-cmp">vs ' + against + '</span>';
  }
  function viewsIn(start, end) {
    var s = start ? start.getTime() : -Infinity, e = end ? end.getTime() : Infinity, n = 0, ses = {};
    TRAFFIC_ROWS.forEach(function (r) {
      var t = r.t || (r.t = Date.parse(r.d));
      if (t >= s && t < e) { n++; ses[r.s] = 1; }
    });
    return { views: n, sessions: Object.keys(ses).length };
  }
  // cart_snapshots rows are deleted the moment an order is created, so every
  // row is a cart that has not been bought (yet). "Active" = touched in the window.
  function cartsIn(start, end) {
    var s = start ? start.getTime() : -Infinity, e = end ? end.getTime() : Infinity, r = { n: 0, aud: 0 };
    ABANDONED.forEach(function (c) { var t = Date.parse(c.date); if (t >= s && t < e) { r.n++; r.aud += usdToAud(c.value); } });
    return r;
  }

  // Lifetime page views: the traffic pull only covers 120 days, so the all-time
  // count is its own head-only count query (same internal paths excluded).
  var VIEWS_ALL = null;
  function refreshLifetimeViews() {
    var sb = window.coldSupabase;
    if (!sb) return Promise.resolve();
    var q = sb.from('page_views').select('created_at', { count: 'exact', head: true });
    ['admin', 'lock', 'callback', 'roblox-callback', 'tiktok-callback', 'youtube-callback', 'signin', 'signup', 'forgot', 'reset'].forEach(function (p) { q = q.not('path', 'ilike', '/' + p + '%'); });
    var first = sb.from('page_views').select('created_at').order('created_at', { ascending: true }).limit(1);
    return Promise.all([q, first]).then(function (r) {
      if (r[0].error) throw r[0].error;
      VIEWS_ALL = { views: r[0].count || 0, since: r[1] && r[1].data && r[1].data[0] ? r[1].data[0].created_at : null };
      if (curPanel === 'home') renderHomeKpis();
    }).catch(function (e) { console.error('[admin] lifetime views:', e && e.message); });
  }

  // public.platform_sales: ClearlyDev / Parcel / Creator Store / Payhip sales,
  // written by platform-sales-ingest (userscript, bots, email) or by hand.
  var PSALES = [], PSALES_LOADED = false, PSALES_SIG = '';
  // A read that failed (a busy database) is tried again, so its figures never stay at zero.
  // True while another try is coming; the caller then does not count the source as loaded.
  var READ_TRIES = {};
  function readAgain(key, fn) {
    var n = READ_TRIES[key] = (READ_TRIES[key] || 0) + 1;
    if (n > 5) return false;
    setTimeout(fn, [2000, 5000, 10000, 20000, 40000][n - 1]);
    return true;
  }
  // What the group received for a Robux platform sale: the recorded net, else the price less Roblox's 30%.
  function psRbx(s) { return s.netRbx != null ? s.netRbx : rbxNet(s.amount); }
  var PSYNC = {}; // platform_sync_state rows by platform (background syncs, e.g. creator-store-sync)
  var MAIL_FAILED = 0; // ClearlyDev order emails in the last 7 days the parser could not read
  function refreshPlatformSales() {
    if (!window.coldSupabase) return Promise.resolve();
    if (!PARCEL_RBX_LOADED) refreshParcelRobux();
    window.coldSupabase.from('inbound_emails').select('id', { count: 'exact', head: true }).eq('status', 'failed').gte('received_at', new Date(Date.now() - 7 * DAY_MS).toISOString()).then(function (r) {
      if (r.error) return;
      MAIL_FAILED = r.count || 0;
      renderWork();
    });
    window.coldSupabase.from('platform_sync_state').select('*').then(function (r) {
      if (r.error) return;
      PSYNC = {};
      (r.data || []).forEach(function (row) { PSYNC[row.platform] = row; });
      renderWork();
      if (curPanel === 'analytics') renderAnCreator();
    });
    return fetchAllRows(function () {
      return window.coldSupabase.from('platform_sales').select('id, platform, external_id, product_id, sold_at, product_name, buyer_name, currency, amount, amount_usd, net_amount, net_usd, quantity, status, source, method:raw->>method, sale_type:raw->>sale_type, items:raw->items').order('sold_at', { ascending: false }).order('id');
    }).then(function (res) {
      var firstLoad = !PSALES_LOADED;
      if (!res.error) READ_TRIES.platform = 0;
      if (!res.error || !readAgain('platform', refreshPlatformSales)) PSALES_LOADED = true;
      if (res.error) { console.error('[admin] platform sales:', res.error.message); if (curPanel === 'orders') renderOrders(); if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite(); return; }
      // Unchanged since the last read: keep the same list so nothing rebuilds or redraws.
      var sig = JSON.stringify(res.data || []);
      if (!firstLoad && sig === PSALES_SIG) return;
      PSALES_SIG = sig;
      PSALES = (res.data || []).map(function (r) {
        // A sale imported with only a date (the Payhip export, sales added by hand) sits
        // exactly on the hour: its time is not known.
        var tms = Date.parse(r.sold_at);
        return { dateOnly: (r.source === 'manual' || r.source === 'csv') && tms % 3600000 === 0,
          id: r.id, ext: r.external_id, productId: r.product_id, buyer: r.buyer_name, platform: r.platform, t: Date.parse(r.sold_at), name: untagName(r.product_name) || r.product_name, currency: r.currency, amount: Number(r.amount) || 0, usd: Number(r.amount_usd) || 0, net: r.net_usd == null ? null : Number(r.net_usd),
          // A Robux sale's net_amount is what the group received (Parcel orders take it from the group ledger).
          netRbx: r.currency === 'ROBUX' && r.net_amount != null ? Number(r.net_amount) : null, method: r.method || '', saleType: r.sale_type || '',
          qty: r.quantity || 1, status: r.status, source: r.source || '', items: pricedItems(r.items) };
      });
      if (curPanel === 'orders') renderOrders();
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
      if (curPanel === 'products') renderProducts();
      if (curPanel === 'home') renderHome();
    });
  }

  // Parcel's Robux sales, from the group sale ledger (developer products in the
  // group's Parcel hub; synced by admin-robux-revenue every minute). Revenue only:
  // the products are named after their price, so they count on the platform figures
  // but are not listed as orders or products. Sales the Discord bot matched to a
  // Parcel purchase message are orders in platform_sales (ledger_ref) and the RPC
  // leaves them out here, so nothing counts twice.
  // robux = the price the buyer paid (the number in the product name); net = what the
  // group received after Roblox's 30%, which is what the figures count.
  var PARCEL_RBX = [], PARCEL_RBX_LOADED = false, PARCEL_RBX_LOADING = false, PARCEL_RBX_SIG = '';
  function refreshParcelRobux() {
    if (!window.coldSupabase || PARCEL_RBX_LOADING) return Promise.resolve();
    PARCEL_RBX_LOADING = true;
    return window.coldSupabase.rpc('admin_parcel_robux').then(function (r) {
      PARCEL_RBX_LOADING = false;
      if (!r.error) READ_TRIES.parcel = 0;
      if (!r.error || !readAgain('parcel', refreshParcelRobux)) PARCEL_RBX_LOADED = true;
      if (r.error || !Array.isArray(r.data)) { if (r.error) console.error('[admin] parcel robux:', r.error.message); return; }
      var last = r.data[r.data.length - 1];
      var sig = r.data.length + ':' + (last ? last.join(',') : '');
      if (sig === PARCEL_RBX_SIG) return;
      PARCEL_RBX_SIG = sig;
      PARCEL_RBX = r.data.map(function (x) { return { t: Number(x[0]) * 1000, robux: Number(x[1]) || 0, net: Number(x[2]) || 0 }; });
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
      if (curPanel === 'home') renderHome();
    }, function () { PARCEL_RBX_LOADING = false; PARCEL_RBX_LOADED = true; });
  }

  function syncHomePeriod() {
    document.querySelectorAll('#admHomePeriod button').forEach(function (b) {
      var on = +b.getAttribute('data-period') === HOME_PERIOD;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  var homePeriodEl = $('admHomePeriod');
  if (homePeriodEl) homePeriodEl.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-period]');
    if (!b) return;
    HOME_PERIOD = +b.getAttribute('data-period');
    lsSet('coldd_admin_home_period_v1', HOME_PERIOD);
    syncHomePeriod();
    renderHomeKpis();
  });
  // Clickable cards are divs with role=link; Enter/Space opens them like a click.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target;
    if (!t || !t.matches || !t.matches('[data-panel][role="link"]')) return;
    e.preventDefault();
    t.click();
  });

  function renderHome() {
    var d = $('admHomeDate');
    if (d) d.textContent = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    syncHomePeriod();
    var sales = ORDERS_LOADED ? homeSales() : [];
    // The owner's greeting: today's gross sales (AU$, since midnight). Others see "Dashboard".
    var h1 = document.querySelector('#adm-panel-home .dash-head h1');
    if (h1) {
      if (REV_OWNER === null) revOwner().then(function () { if (curPanel === 'home') renderHome(); });
      if (REV_OWNER && ORDERS_LOADED) {
        var t0 = new Date(); t0.setHours(0, 0, 0, 0);
        var today = sumSales(sales, t0, new Date(Date.now() + 60000));
        h1.textContent = 'Hey ' + (ADMIN.username || 'there') + ', you\'ve made ' + fmtA(today.aud) + ' off Roblox today!';
        h1.classList.add('adm-hello');
      } else { h1.textContent = 'Dashboard'; h1.classList.remove('adm-hello'); }
    }
    renderHomeKpis(sales);
    renderHomeRecent();
    renderPlatforms(sales);
    renderWork();
  }

  function kpiCell(o) {
    var link = o.panel ? ' data-panel="' + o.panel + '" role="link" tabindex="0"' : '';
    return '<div class="adm-kpi-cell"' + link + (o.title ? ' title="' + esc(o.title) + '"' : '') + '>' +
      '<span class="adm-kpi-label">' + esc(o.label) + '</span>' +
      '<span class="adm-kpi-value"><b>' + o.value + '</b>' + (o.count ? '<em>' + o.count + '</em>' : '') + '</span>' +
      '<span class="adm-kpi-line">' + o.delta + '</span>' +
      '<span class="adm-kpi-sub">' + (o.sub || '&nbsp;') + '</span></div>';
  }
  function renderHomeKpis(sales) {
    var grid = $('admKpiGrid');
    if (!grid) return;
    if (!ORDERS_LOADED) {
      grid.innerHTML = ['Site revenue', 'Site views', 'Active carts', 'Global sales'].map(function (l) {
        return '<div class="adm-kpi-cell is-loading"><span class="adm-kpi-label">' + l + '</span><span class="adm-kpi-value"><b class="adm-skel"></b></span><span class="adm-kpi-line"><span class="adm-skel adm-skel-sm"></span></span><span class="adm-kpi-sub">&nbsp;</span></div>';
      }).join('');
      renderKpiFoot();
      return;
    }
    sales = sales || homeSales();
    var w = homeWindow();
    var site = sumSales(sales, w.start, w.end, 'site'), siteP = w.prevStart ? sumSales(sales, w.prevStart, w.prevEnd, 'site') : null;
    var all = sumSales(sales, w.start, w.end), allP = w.prevStart ? sumSales(sales, w.prevStart, w.prevEnd) : null;
    var v = w.start ? viewsIn(w.start, w.end) : null, vP = w.prevStart ? viewsIn(w.prevStart, w.prevEnd) : null;
    var c = cartsIn(w.start, w.end), cP = w.prevStart ? cartsIn(w.prevStart, w.prevEnd) : null;
    // AU$ is money actually paid; Robux sales are listed beside it, never converted.
    function robuxSub(r) { return r.robux ? '+ ' + robuxRaw(r.robux) + ' in Robux sales' : 'No Robux sales'; }

    var viewsCell;
    if (w.start) {
      viewsCell = kpiCell({ label: 'Site views', value: num(v.views), delta: homeDelta(v.views, vP.views, w), sub: plural(v.sessions, 'session'), panel: 'analytics' });
    } else {
      viewsCell = kpiCell({ label: 'Site views', value: VIEWS_ALL ? num(VIEWS_ALL.views) : '–', delta: homeDelta(0, 0, w),
        sub: VIEWS_ALL && VIEWS_ALL.since ? 'Since ' + fmtDate(new Date(VIEWS_ALL.since)) : 'Loading…', panel: 'analytics' });
    }
    var platformsNote = BBB.configured === null || !PSALES_LOADED ? 'Still loading some platforms' : robuxSub(all);
    grid.innerHTML = [
      kpiCell({ label: 'Site revenue', value: fmtA(site.aud, site.aud >= 1000), count: plural(site.n, 'order'), delta: homeDelta(site.aud, siteP && siteP.aud, w), sub: robuxSub(site), panel: 'orders' }),
      viewsCell,
      kpiCell({ label: 'Active carts', value: num(c.n), delta: homeDelta(c.n, cP && cP.n, w), sub: c.n ? fmtA(c.aud) + ' sitting in carts' : 'No open carts', panel: 'analytics' }),
      kpiCell({ label: 'Global sales', value: fmtA(all.aud, all.aud >= 1000), count: plural(all.n, 'sale'), delta: homeDelta(all.aud, allP && allP.aud, w), sub: platformsNote,
        title: 'coldd.dev, BuiltByBit, ClearlyDev, Parcel, Creator Store and Payhip together' })
    ].join('');
    renderKpiFoot();
  }
  function renderKpiFoot() {
    var foot = $('admKpiFoot');
    if (!foot) return;
    var owed = referralsOwedInfo();
    var owedAud = usdToAud(owed.usdTotal) + robuxToAud(owed.robuxTotal);
    foot.innerHTML =
      '<span><i class="adm-live-dot' + (LIVE_SESSIONS ? ' is-on' : '') + '"></i><b>' + num(LIVE_SESSIONS) + '</b> on the site right now</span>' +
      '<span>Referrals owed <b>' + fmtA(owedAud) + '</b>' + (owed.count ? ' across ' + plural(owed.count, 'request') : '') + '</span>';
  }

  /* ---- Recent orders (website only) ---- */
  function renderHomeRecent() {
    var box = $('admHomeRecent');
    if (!box) return;
    if (!ORDERS_LOADED) { box.innerHTML = '<p class="adm-empty">Loading orders…</p>'; return; }
    // Real sales only: an admin grant is a $0 comp and a test order is not a sale.
    var list = ORDERS.filter(function (o) { return !o.isTest && o.status === 'completed' && o.source !== 'granted'; }).slice(0, 5);
    if (!list.length) { box.innerHTML = '<p class="adm-empty">No website orders yet.</p>'; return; }
    box.innerHTML = list.map(function (o) {
      var amount = o.currency === 'robux' ? robuxRaw(o.totalRobux) : fmtA(usdToAudAt(o.total, Date.parse(o.paidAt || o.date)));
      var method = paymentMethodLabel(o);
      return '<button type="button" class="adm-ro-row" data-order="' + esc(o.id) + '">' +
        '<span class="adm-ro-prod"><span class="adm-ro-thumb"' + (o.image ? ' style="background-image:url(\'' + esc(cssUrl(o.image)) + '\')"' : '') + '></span>' +
          '<span class="adm-ro-name"><span class="adm-ro-title">' + esc(o.title) + '</span><span class="adm-ro-meta">' + esc(o.userName) + ' · ' + esc(method) + '</span></span></span>' +
        '<span class="adm-ro-buyer">' + esc(o.userName) + '</span>' +
        '<span class="adm-ro-method">' + esc(method) + '</span>' +
        '<span class="adm-ro-amt">' + amount + '</span>' +
        '<span class="adm-ro-time" title="' + esc(fmtDateTime(new Date(o.date))) + '">' + esc(relTime(o.paidAt || o.date)) + '</span>' +
      '</button>';
    }).join('');
  }
  var homeRecentEl = $('admHomeRecent');
  if (homeRecentEl) homeRecentEl.addEventListener('click', function (e) {
    var row = e.target.closest('[data-order]');
    if (!row) return;
    viewOrderId = row.getAttribute('data-order');
    showPanel('order-detail', { extra: viewOrderId });
  });

  /* ---- Sales by platform ---- */
  function homeMonths(n) {
    var now = new Date(), out = [];
    for (var i = n - 1; i >= 0; i--) {
      var s = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ start: s, end: new Date(s.getFullYear(), s.getMonth() + 1, 1), short: s.toLocaleDateString('en-AU', { month: 'short' }), long: s.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) });
    }
    return out;
  }
  // Sales-by-platform line chart, shared by the dashboard (12 months) and
  // Analytics (the selected range). Each chart box keeps its own data in
  // box.__chart = { buckets, series, step, aria }, so a resize can redraw it.
  function renderPlatforms(sales) {
    var chart = $('admPlatChart'), table = $('admPlatTable');
    if (!chart) return;
    if (!ORDERS_LOADED) {
      table.innerHTML = '';
      chart.innerHTML = '<div class="adm-skel adm-skel-chart"></div>';
      return;
    }
    chart.__chart = pfChartData(sales, homeMonths(12), 1, 'Monthly sales in AU$ for each platform over the last 12 months');
    drawPlatChart(chart);
    renderPlatTable(sales);
  }
  // Contiguous buckets ({ start, end, short, long }) -> one AU$ series per
  // platform, with the Robux each platform took kept beside it.
  function pfChartData(sales, buckets, step, aria) {
    var first = buckets[0].start.getTime(), ends = buckets.map(function (b) { return b.end.getTime(); }), last = ends[ends.length - 1];
    var byPf = {}, byPfR = {};
    HOME_PLATFORMS.forEach(function (p) { byPf[p.key] = buckets.map(function () { return 0; }); byPfR[p.key] = buckets.map(function () { return 0; }); });
    sales.forEach(function (x) {
      if (x.t < first || x.t >= last || !byPf[x.pf]) return;
      var lo = 0, hi = ends.length - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (x.t < ends[mid]) hi = mid; else lo = mid + 1; }
      byPf[x.pf][lo] += x.aud; byPfR[x.pf][lo] += x.robux;
    });
    var add = function (a, b) { return a + b; };
    return {
      buckets: buckets, step: step || 1, aria: aria,
      series: HOME_PLATFORMS.map(function (p) {
        var data = byPf[p.key];
        return { key: p.key, label: p.label, data: data, robux: byPfR[p.key], total: data.reduce(add, 0), robuxTotal: byPfR[p.key].reduce(add, 0) };
      })
    };
  }
  function drawPlatChart(box) {
    var CH = box && box.__chart;
    if (!CH) return;
    var months = CH.buckets, series = CH.series, n = months.length;
    var W = Math.max(320, box.clientWidth || 640), H = 236;
    var narrow = W < 560;
    // One line (CH.single) needs no end labels; the hover gives the breakdown.
    var padL = 56, padR = narrow || CH.single ? 16 : 118, padT = 12, padB = 28;
    var iw = W - padL - padR, ih = H - padT - padB;
    var max = 0, min = 0;
    // s.plot (when given) is what the line draws; s.data stays what the hover reports.
    series.forEach(function (s) { (s.plot || s.data).forEach(function (v) { if (v > max) max = v; if (v < min) min = v; }); });
    // CH.ref: a dashed reference line (a threshold), always inside the scale.
    if (CH.ref && CH.ref.v > max) max = CH.ref.v;
    var sc = niceScale(max - min), lo = 0;
    // Values below zero (followers lost): the same step, extended down past the lowest value.
    if (min < 0) {
      var st = sc.ticks[1] - sc.ticks[0];
      lo = Math.floor(min / st - 1e-9) * st;
      var hi = Math.max(st, Math.ceil(max / st - 1e-9) * st);
      sc = { top: hi, ticks: [] };
      for (var tk = lo; tk <= hi + st / 2; tk += st) sc.ticks.push(+tk.toFixed(10));
    }
    function X(i) { return padL + (n === 1 ? iw / 2 : i / (n - 1) * iw); }
    function Y(v) { return padT + ih - ((v - lo) / (sc.top - lo)) * ih; }
    var svg = '';
    sc.ticks.forEach(function (t) {
      if (CH.intTicks && t % 1) return;
      var y = Y(t).toFixed(1);
      svg += '<line class="pc-grid" x1="' + padL + '" x2="' + (padL + iw) + '" y1="' + y + '" y2="' + y + '"/>' +
        '<text class="pc-axis" x="' + (padL - 10) + '" y="' + y + '" dy="4" text-anchor="end">' + esc(CH.axis ? CH.axis(t) : 'A$' + axisNum(t)) + '</text>';
    });
    if (CH.ref) {
      var ry = Y(CH.ref.v).toFixed(1);
      svg += '<line class="pc-ref" x1="' + padL + '" x2="' + (padL + iw) + '" y1="' + ry + '" y2="' + ry + '"/>' +
        '<text class="pc-axis pc-ref-label" x="' + (padL + iw) + '" y="' + ry + '" dy="-6" text-anchor="end">' + esc(CH.ref.label) + '</text>';
    }
    // Axis labels counted back from the newest point, every step-th one.
    var step = (CH.step || 1) * (narrow ? 2 : 1);
    months.forEach(function (m, i) {
      if ((n - 1 - i) % step) return;
      svg += '<text class="pc-axis" x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(m.short) + '</text>';
    });
    // Flat-at-zero platforms first, so a platform with sales is never hidden under one without.
    var order = series.slice().sort(function (a, b) { return (a.total > 0) - (b.total > 0); });
    // CH.upto: the last point with data (later buckets are still to come and draw no line).
    var L = CH.upto != null ? Math.max(0, Math.min(n - 1, CH.upto)) : n - 1;
    order.forEach(function (s) {
      var pts = (s.plot || s.data).slice(0, L + 1).map(function (v, i) { return X(i).toFixed(1) + ' ' + Y(v).toFixed(1); });
      var color = s.color || pfVar(s.key);
      // The newest point is still filling up, so its segment is dashed.
      svg += '<path class="pc-line" style="stroke:' + color + '" d="M' + (L > 0 && !CH.complete ? pts.slice(0, L) : pts).join('L') + '"/>';
      if (L > 0 && !CH.complete) svg += '<path class="pc-line is-part" style="stroke:' + color + '" d="M' + pts.slice(L - 1).join('L') + '"/>';
    });
    // End labels with a short key line, level with their line's end. Labels that would overlap
    // form a group centred on their lines' ends; a label with room stays where its line ends.
    if (!narrow && !CH.single) {
      var labels = series.map(function (s) { return { s: s, t: Y((s.plot || s.data)[L]) }; }).sort(function (a, b) { return a.t - b.t; });
      var gap = 16, lTop = padT + 6, lBottom = padT + ih + 4, groups = [];
      var gTop = function (g) { var h = (g.items.length - 1) * gap; return Math.max(lTop, Math.min(lBottom - h, g.sum / g.items.length - h / 2)); };
      labels.forEach(function (l) {
        groups.push({ items: [l], sum: l.t });
        while (groups.length > 1) {
          var g = groups[groups.length - 1], p = groups[groups.length - 2];
          if (gTop(p) + p.items.length * gap <= gTop(g)) break;
          p.items = p.items.concat(g.items); p.sum += g.sum; groups.pop();
        }
      });
      groups.forEach(function (g) { var y0 = gTop(g); g.items.forEach(function (l, k) { l.y = y0 + k * gap; }); });
      var lx = padL + iw + 12;
      labels.forEach(function (l) {
        svg += '<line class="pc-key" style="stroke:' + (l.s.color || pfVar(l.s.key)) + '" x1="' + lx + '" x2="' + (lx + 10) + '" y1="' + l.y.toFixed(1) + '" y2="' + l.y.toFixed(1) + '"/>' +
          '<text class="pc-end" x="' + (lx + 16) + '" y="' + l.y.toFixed(1) + '" dy="4">' + esc(l.s.label) + '</text>';
      });
    }
    svg += '<line class="pc-cross" x1="0" x2="0" y1="' + padT + '" y2="' + (padT + ih) + '" visibility="hidden"/>';
    series.forEach(function (s) { svg += '<circle class="pc-dot" data-pf="' + s.key + '" r="4" cx="0" cy="0" style="fill:' + (s.color || pfVar(s.key)) + '" visibility="hidden"/>'; });
    box.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(CH.aria || 'Sales in AU$ for each platform') + '">' + svg + '</svg><div class="adm-pc-tip" hidden></div>';
    box.__pc = { X: X, Y: Y, n: n, L: L, padL: padL, iw: iw, W: W };
  }
  function wirePlatChart(box) {
    if (!box) return;
    function hide() {
      var tip = box.querySelector('.adm-pc-tip'); if (tip) tip.hidden = true;
      box.querySelectorAll('.pc-cross, .pc-dot').forEach(function (el) { el.setAttribute('visibility', 'hidden'); });
    }
    box.addEventListener('mousemove', function (e) {
      var pc = box.__pc, svg = box.querySelector('svg'), CH = box.__chart;
      if (!pc || !svg || !CH) return;
      var r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * (pc.W / r.width);
      if (x < pc.padL - 20 || x > pc.padL + pc.iw + 20) { hide(); return; }
      var i = Math.max(0, Math.min(pc.L != null ? pc.L : pc.n - 1, Math.round((x - pc.padL) / (pc.iw / Math.max(1, pc.n - 1)))));
      var cx = pc.X(i).toFixed(1);
      var cross = box.querySelector('.pc-cross');
      cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
      CH.series.forEach(function (s) {
        var dot = box.querySelector('.pc-dot[data-pf="' + s.key + '"]');
        if (!dot) return;
        var pv = (s.plot || s.data)[i];
        dot.setAttribute('cx', cx); dot.setAttribute('cy', pc.Y(pv).toFixed(1));
        dot.setAttribute('visibility', pv > 0 ? 'visible' : 'hidden');
      });
      // The total adds Robux at the DevEx rate (US$38 per 10,000), in AU$ at that
      // time's rate; each platform's own line still shows its Robux as Robux.
      var m = CH.buckets[i], total = 0, rbx = 0;
      CH.series.forEach(function (s) { total += s.data[i]; rbx += (s.robux && s.robux[i]) || 0; });
      if (rbx) total += rbx * DEVEX_USD_PER_ROBUX * audRateOn(m.start.getTime());
      var tip = box.querySelector('.adm-pc-tip');
      var head = '<h4>' + esc(m.long) + (i === (pc.L != null ? pc.L : pc.n - 1) && !CH.complete ? ' <span>so far</span>' : '') + '</h4>';
      // A chart can bring its own breakdown (CH.tip); platforms are always in the same
      // order (HOME_PLATFORMS), never re-sorted by value.
      if (CH.tip) tip.innerHTML = head + CH.tip(i);
      else tip.innerHTML = head +
        CH.series.map(function (s) { return '<div style="--pf:' + pfVar(s.key) + '"><i></i>' + esc(s.label) + '<b>' + pfValue(s.key, s.data[i], s.robux[i]) + '</b></div>'; }).join('') +
        '<div class="adm-pc-tip-total">All platforms<b>' + fmtA(total) + '</b></div>' +
        (rbx ? '<p class="adm-pc-tip-note">Includes ' + RBX_IC + ' ' + num(rbx) + '</p>' : '');
      tip.hidden = false;
      var bx = box.getBoundingClientRect(), left = (e.clientX - bx.left) + 16;
      if (left + tip.offsetWidth > bx.width) left = (e.clientX - bx.left) - tip.offsetWidth - 16;
      tip.style.left = Math.max(0, left) + 'px';
      tip.style.top = Math.max(0, Math.min(box.clientHeight - tip.offsetHeight, (e.clientY - bx.top) - tip.offsetHeight / 2)) + 'px';
    });
    box.addEventListener('mouseleave', hide);
    if (window.ResizeObserver) {
      var lastW = 0, t = null;
      new ResizeObserver(function () {
        var w = box.clientWidth;
        if (!w || Math.abs(w - lastW) < 4) return;
        lastW = w;
        clearTimeout(t); t = setTimeout(function () { drawPlatChart(box); }, 80);
      }).observe(box);
    }
  }
  wirePlatChart($('admPlatChart'));
  wirePlatChart($('admAnChart'));
  wirePlatChart($('admAnNetChart'));

  // A share as people read it: whole numbers from 10%, one decimal from 1%,
  // two below that, so a small platform never shows a flat 0%.
  // A BuiltByBit purchase's name: its listing's title; an add-on's title next to it.
  function bbbTitle(p, titles) {
    var base = p.resource_id != null ? titles[String(p.resource_id)] : '';
    if (p.addon) return base ? base + ' (' + p.addon + ' add-on)' : p.addon + ' (add-on)';
    return base || 'BuiltByBit listing ' + p.resource_id;
  }
  function sharePct(s) {
    if (!s) return '0%';
    if (s >= 9.95) return Math.round(s) + '%';
    if (s >= 0.995) return s.toFixed(1).replace(/\.0$/, '') + '%';
    return s >= 0.01 ? s.toFixed(2) + '%' : '<0.01%';
  }
  // Per-platform table. Dashboard: last 30 days against the 30 before. Analytics
  // passes its own window (no comparison columns for all time).
  function renderPlatTable(sales, o) {
    o = o || {};
    var table = $(o.id || 'admPlatTable');
    if (!table) return;
    var now = Date.now(), own = 'start' in o;
    var cS = own ? o.start : new Date(now - 30 * DAY_MS), cE = own ? o.end : new Date(now + 60000);
    var pS = own ? o.prevStart : new Date(now - 60 * DAY_MS), pE = own ? o.prevEnd : cS;
    var cmp = !!pS;
    var rows = HOME_PLATFORMS.filter(function (p) { return !o.only || p.key === o.only; })
      .map(function (p) { return { p: p, cur: sumSales(sales, cS, cE, p.key), prev: cmp ? sumSales(sales, pS, pE, p.key) : null }; });
    var tot = sumSales(sales, cS, cE), totP = cmp ? sumSales(sales, pS, pE) : null;
    // R$ sits under the A$ (not beside it), so the table fits without scrolling.
    function cell(key, r) {
      // Robux-first platforms (Parcel): Robux on top, its real AU$ sales under it.
      if (PF_RBX_MAIN[key]) return robuxRaw(r.robux) + '<small>' + fmtA(r.aud) + '</small>';
      return fmtA(r.aud) + (PF_ROBUX[key] ? '<small>' + robuxRaw(r.robux) + '</small>' : '');
    }
    function rbx(n) { return n ? '<small>' + robuxRaw(n) + '</small>' : ''; }
    // Shares and changes count Robux at the DevEx rate, like the chart's totals.
    var rate = DEVEX_USD_PER_ROBUX * audRateOn(now);
    function val(r) { return r.aud + r.robux * rate; }
    if (o.perf) rows.sort(function (a, b) { return val(b.cur) - val(a.cur) || b.cur.n - a.cur.n; });
    function change(cur, prev) {
      if (!prev) return cur ? '<span class="adm-chg up">New</span>' : '';
      var pct = (cur - prev) / prev * 100;
      if (Math.abs(pct) < 0.5) return '';
      var cls = pct > 0 ? 'up' : 'down';
      return '<span class="adm-chg ' + cls + '">' + homeIcon(cls === 'up' ? 'arrow_upward' : 'arrow_downward', 12) + fmtPctAbs(pct) + '</span>';
    }
    table.innerHTML = '<thead><tr><th scope="col">Platform</th><th scope="col">' + esc(o.curLabel || 'Last 30d') + '</th>' +
      (cmp ? '<th scope="col">' + esc(o.prevLabel || 'Previous 30d') + '</th><th scope="col">Change</th>' : '') +
      (o.perf ? '' : '<th scope="col">Share</th>') + '<th scope="col">' + (o.perf ? 'Order Volume' : 'Orders') + '</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var share = val(tot) ? val(r.cur) / val(tot) * 100 : 0;
        return '<tr style="--pf:' + pfVar(r.p.key) + '"><th scope="row"><span class="adm-pf">' + (o.perf ? '' : '<i></i>') + pfMark(r.p.key) + esc(r.p.label) + '</span></th>' +
          '<td class="is-strong">' + cell(r.p.key, r.cur) + '</td>' +
          (cmp ? '<td class="is-muted">' + cell(r.p.key, r.prev) + '</td><td>' + change(val(r.cur), val(r.prev)) + '</td>' : '') +
          (o.perf ? '' : '<td><span class="adm-share"><span class="adm-share-bar"><i style="width:' + (share ? Math.max(share, 1.5) : 0).toFixed(1) + '%"></i></span><span>' + sharePct(share) + '</span></span></td>') +
          '<td>' + num(r.cur.n) + '</td></tr>';
      }).join('') + '</tbody>' +
      '<tfoot><tr><th scope="row">All platforms</th><td>' + fmtA(tot.aud) + rbx(tot.robux) + '</td>' +
      (cmp ? '<td class="is-muted">' + fmtA(totP.aud) + rbx(totP.robux) + '</td><td>' + change(val(tot), val(totP)) + '</td>' : '') +
      (o.perf ? '' : '<td></td>') + '<td>' + num(tot.n) + '</td></tr></tfoot>';
  }

  /* ---- Today's work ----
     Automatic items (anything waiting on staff) first, then the tasks typed
     in here (public.admin_todos, shared by every admin). Ticked tasks stay
     visible, struck through, for the rest of the day. */
  var TODOS = [], TODOS_LOADED = false;
  var MAILBOX_STATE = [];
  // Things waiting on the owner in the ClearlyDev dashboard (clearlydev_items, kept open by
  // the dashboard step of sales-mail-poll): each one is a task that opens its dashboard page.
  var CD_ITEMS = [];
  function refreshTodos() {
    if (!window.coldSupabase) return Promise.resolve();
    window.coldSupabase.from('mailbox_poll_state').select('account, login_ok').then(function (r) { if (!r.error) { MAILBOX_STATE = r.data || []; renderWork(); } });
    window.coldSupabase.from('clearlydev_items').select('kind, external_id, title, detail, url, event_at, opened_at').eq('open', true)
      .order('event_at', { ascending: false, nullsFirst: false }).limit(200).then(function (r) { if (!r.error) { CD_ITEMS = r.data || []; renderWork(); } });
    var dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    return window.coldSupabase.from('admin_todos').select('*')
      .or('done.eq.false,done_at.gte."' + dayStart.toISOString() + '"')
      .order('created_at', { ascending: true }).limit(500).then(function (res) {
        TODOS_LOADED = true;
        if (res.error) { console.error('[admin] todos:', res.error.message); return; }
        TODOS = res.data || [];
        renderWork();
      });
  }
  function workAutoItems() {
    var items = [];
    if (ROBLOX_COOKIE_BROKEN) items.push({ tone: 'err', icon: 'error', text: 'Robux fallback cookie is broken', sub: 'Group-transaction checks are off until it is refreshed', panel: 'sitemgmt' });
    if (ROBLOX_CONTAINERS.length && ROBLOX_CONTAINERS.every(function (c) { return !c.active || c.gamepass_count >= 50; })) {
      items.push({ tone: 'err', icon: 'error', text: 'All Roblox container games are full', sub: 'Add one before creating more Robux products', panel: 'sitemgmt' });
    }
    // Background marketplace syncs (platform_sync_state): flag a dead cookie or one never set.
    [
      { key: 'creatorstore', label: 'Creator Store', secret: 'ROBLOX_CREATOR_COOKIE', dead: 'Creator Store sync cookie expired', fix: 'Sign in to Roblox in an incognito window and replace ROBLOX_CREATOR_COOKIE in Supabase secrets' },
      { key: 'clearlydev', label: 'ClearlyDev email', secret: 'SALES_IMAP_PASSWORD', dead: 'Can\'t log in to the sales mailbox', fix: 'Check the noreply@coldd.dev password in Migadu and update SALES_IMAP_PASSWORD in Supabase secrets' }
    ].forEach(function (sy) {
      var st = PSYNC[sy.key];
      if (st && st.cookie_ok === false) items.push({ tone: 'err', icon: 'error', text: sy.dead, sub: sy.fix });
      else if (st && /not set/.test(st.last_error || '')) items.push({ icon: 'error', text: sy.label + ' sync is off', sub: 'Add ' + sy.secret + ' in Supabase secrets to turn it on' });
    });
    // ClearlyDev dashboard sync: its saved sign-in lasts 14 days.
    var cdFix = 'Sign in to dashboard.clearlydev.com, copy the cookie, then run node scripts/set-clearlydev-cookie.cjs';
    var cds = PSYNC['clearlydev-dash'];
    if (cds && cds.cookie_ok === false) items.push({ tone: 'err', mk: 'clearlydev', text: 'ClearlyDev sign-in expired', sub: cdFix });
    else if (cds && /not set/.test(cds.last_error || '')) items.push({ mk: 'clearlydev', text: 'ClearlyDev dashboard sync is off', sub: 'Reviews, messages and disputes need it. ' + cdFix });
    else if (cds && cds.cookie_expires_at && new Date(cds.cookie_expires_at).getTime() - Date.now() < 3 * DAY_MS) {
      items.push({ tone: 'err', mk: 'clearlydev', text: 'ClearlyDev sign-in runs out ' + new Date(cds.cookie_expires_at).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), sub: cdFix });
    } else if (cds && cds.last_error && (!cds.last_ok_at || Date.now() - new Date(cds.last_ok_at).getTime() > 30 * 60000)) {
      items.push({ tone: 'err', mk: 'clearlydev', text: 'ClearlyDev dashboard sync is failing', sub: cds.last_error });
    }
    CD_ITEMS.forEach(function (c) {
      if (!/^https:\/\/dashboard\.clearlydev\.com\//.test(c.url || '')) return;
      items.push({ mk: 'clearlydev', text: c.title, sub: c.detail || 'ClearlyDev', at: c.event_at || c.opened_at, href: c.url });
    });
    MAILBOX_STATE.filter(function (m) { return m.login_ok === false; }).forEach(function (m) {
      items.push({ tone: 'err', icon: 'error', text: "Can't log in to " + m.account + '@coldd.dev', sub: 'Copy the new password message and run node scripts/set-mailbox-secrets.cjs' });
    });
    if (MAIL_FAILED) items.push({ tone: 'err', icon: 'error', text: plural(MAIL_FAILED, 'ClearlyDev email') + " couldn't be read", sub: 'Kept in inbound_emails (last 7 days) for a re-read' });
    var claims = (PRIZE_CLAIMS || []).filter(function (c) { return c.status === 'pending'; }).length;
    if (claims) items.push({ icon: 'redeem', text: plural(claims, 'prize claim') + ' to check', sub: 'Prizes & Payouts', panel: 'giveaways' });
    var payouts = PAYOUTS.filter(function (p) { return p.status === 'requested'; }).length;
    if (payouts) items.push({ icon: 'payments', text: plural(payouts, 'referral payout') + ' to send', sub: 'Prizes & Payouts', panel: 'giveaways' });
    var reviews = REVIEWS.filter(function (r) { return !r.adminReviewedAt; }).length;
    if (reviews) items.push({ icon: 'reviews', text: 'New reviews needing a look', sub: plural(reviews, 'new review') + ' in Reviews', panel: 'reviews' });
    if (UNRELEASED_FILES.length) items.push({ icon: 'rocket_launch', text: plural(UNRELEASED_FILES.length, 'product') + ' to release', sub: 'Products', panel: 'unreleased' });
    var open = mpOpenItems();
    MP_TASK_TARGETS.forEach(function (m) {
      var n = open.filter(function (i) { return i.mk === m.key; }).length;
      if (n) items.push({ mk: m.key, text: num(n) + ' ' + m.label + ' task' + (n === 1 ? '' : 's'), sub: 'Marketplaces', panel: 'marketplaces' });
    });
    return items;
  }
  // Draws Today's work everywhere it appears: the dashboard box, the Tasks
  // page, and the count beside Tasks in the sidebar.
  function renderWork() {
    var auto = workAutoItems();
    var open = TODOS.filter(function (t) { return !t.done; }), done = TODOS.filter(function (t) { return t.done; });
    var openN = auto.length + open.length;
    ['admWorkCount', 'admTasksCount'].forEach(function (id) { var c = $(id); if (c) c.textContent = openN ? openN + ' open' : ''; });
    var navCount = $('admTaskNavCount');
    if (navCount) { navCount.hidden = !openN; navCount.textContent = openN ? String(openN) : ''; }
    var html = auto.map(function (it) {
      var ico = it.mk ? (it.mk === 'site' ? mpLogo('site') : '<img src="/mp-logos/' + esc(it.mk) + '.png" alt="" width="18" height="18" loading="lazy" />') : homeIcon(it.icon, 17);
      var sub = it.sub ? esc(it.sub) + (it.at ? ' · ' + esc(relTime(it.at)) : '') : '';
      if (it.href) return '<a class="adm-work-item is-auto' + (it.tone ? ' tone-' + it.tone : '') + '" href="' + esc(it.href) + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="adm-work-ico">' + ico + '</span><span class="adm-work-text">' + esc(it.text) + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
        '<span class="adm-work-go">' + homeIcon('open_in_new', 16) + '</span></a>';
      if (!it.panel) return '<div class="adm-work-item is-auto' + (it.tone ? ' tone-' + it.tone : '') + '"><span class="adm-work-ico">' + ico + '</span><span class="adm-work-text">' + esc(it.text) + (sub ? '<small>' + sub + '</small>' : '') + '</span></div>';
      return '<a class="adm-work-item is-auto' + (it.tone ? ' tone-' + it.tone : '') + '" href="' + esc(urlForPanel(it.panel)) + '" data-panel="' + it.panel + '"' + (it.mk ? ' data-mp-filter="' + esc(it.mk) + '"' : '') + '>' +
        '<span class="adm-work-ico">' + ico + '</span>' +
        '<span class="adm-work-text">' + esc(it.text) + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</span>' +
        '<span class="adm-work-go">' + homeIcon('chevron_right', 18) + '</span></a>';
    }).join('');
    if (auto.length && (open.length || done.length)) html += '<div class="adm-work-sep" role="separator"></div>';
    html += open.concat(done).map(function (t) {
      return '<div class="adm-work-item is-task' + (t.done ? ' is-done' : '') + '" data-todo="' + esc(t.id) + '">' +
        '<button type="button" class="adm-work-check" aria-pressed="' + (t.done ? 'true' : 'false') + '" aria-label="' + (t.done ? 'Mark not done' : 'Mark done') + '"><span></span></button>' +
        '<span class="adm-work-text">' + esc(t.title) + '<small>' + esc((t.done ? 'Done' + (t.done_by_name ? ' by ' + t.done_by_name : '') : t.kind === 'email' ? (t.label || 'Email') + (t.mail_from ? ' from ' + t.mail_from : '') : t.kind === 'review_dispute' ? 'Review dispute' + (t.created_by_name ? ', added by ' + t.created_by_name : '') : 'Added' + (t.created_by_name ? ' by ' + t.created_by_name : '')) + ' · ' + relTime(t.done ? t.done_at : t.created_at)) + '</small></span>' +
        '<button type="button" class="adm-work-del" aria-label="Delete task">' + homeIcon('close', 16) + '</button></div>';
    }).join('');
    if (!html) html = '<p class="adm-work-empty">' + (TODOS_LOADED ? 'Nothing needs you today.' : 'Loading…') + '</p>';
    ['admWorkList', 'admTasksList'].forEach(function (id) { var l = $(id); if (l) l.innerHTML = html; });
  }
  function todoPatch(id, patch) {
    var t = TODOS.filter(function (x) { return x.id === id; })[0];
    if (t) Object.assign(t, patch);
    renderWork();
  }
  function bindWorkForm(formId, inputId) {
  var workForm = $(formId);
  if (workForm) workForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $(inputId), title = (input.value || '').trim().slice(0, 300);
    if (!title || !window.coldSupabase) return;
    input.value = '';
    var temp = { id: 'tmp-' + Date.now(), title: title, done: false, created_at: new Date().toISOString(), created_by_name: currentRole().name };
    TODOS.push(temp); renderWork();
    window.coldSupabase.from('admin_todos').insert({ title: title, created_by: ADMIN.id, created_by_name: currentRole().name }).select().single().then(function (res) {
      if (res.error) {
        TODOS = TODOS.filter(function (x) { return x !== temp; }); renderWork();
        input.value = title;
        admToast('Could not add the task: ' + res.error.message, false);
        return;
      }
      Object.assign(temp, res.data); renderWork();
    });
  });
  }
  bindWorkForm('admWorkForm', 'admWorkInput');
  bindWorkForm('admTasksForm', 'admTasksInput');
  function onWorkListClick(e) {
    // Marketplace counts open the Marketplaces panel already filtered to that platform.
    var mp = e.target.closest('[data-mp-filter]');
    if (mp) { MP_FILTER = mp.getAttribute('data-mp-filter'); return; }
    var item = e.target.closest('[data-todo]');
    if (!item) return;
    var id = item.getAttribute('data-todo');
    if (/^tmp-/.test(id)) return;
    var t = TODOS.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    if (e.target.closest('.adm-work-check')) {
      var before = { done: t.done, done_at: t.done_at, done_by_name: t.done_by_name };
      var patch = t.done ? { done: false, done_at: null, done_by_name: null } : { done: true, done_at: new Date().toISOString(), done_by_name: currentRole().name };
      todoPatch(id, patch);
      window.coldSupabase.from('admin_todos').update(patch).eq('id', id).then(function (res) {
        if (res.error) { todoPatch(id, before); admToast('Could not update the task.', false); }
      });
    } else if (e.target.closest('.adm-work-del')) {
      var idx = TODOS.indexOf(t);
      TODOS.splice(idx, 1); renderWork();
      window.coldSupabase.from('admin_todos').delete().eq('id', id).then(function (res) {
        if (res.error) { TODOS.splice(idx, 0, t); renderWork(); admToast('Could not delete the task.', false); }
      });
    }
  }
  ['admWorkList', 'admTasksList'].forEach(function (id) { var l = $(id); if (l) l.addEventListener('click', onWorkListClick); });
  // ---- One merged sales feed: website orders + BuiltByBit purchases, newest first.
  function feedEntries(opts) {
    opts = opts || {};
    var out = [];
    if (opts.channel !== 'bbb') ORDERS.forEach(function (o) {
      if (o.status === 'failed') return;
      if (opts.completedOnly && (o.isTest || o.status !== 'completed' || o.source === 'granted')) return;
      out.push({ ch: 'site', date: o.date, o: o });
    });
    if (opts.channel !== 'site' && BBB.configured === true) {
      var titles = bbbResourceTitleById();
      BBB.purchases.forEach(function (p) {
        out.push({ ch: 'bbb', date: p.purchased_at, p: p, title: bbbTitle(p, titles) });
      });
    }
    if (opts.since) out = out.filter(function (e) { return new Date(e.date) >= opts.since; });
    out.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    return out;
  }
  function channelBadge(ch) { return ch === 'bbb' ? '<span class="dt-badge ch-bbb">BuiltByBit</span>' : '<span class="dt-badge ch-site">Website</span>'; }
  function feedBbbRowHtml(e, withActions) {
    var p = e.p, net = (Number(p.price) || 0) - (Number(p.fee) || 0);
    return '<div class="dash-row"><span class="dr-thumb" style="background-image:url(\'/mp-logos/builtbybit.png\');background-size:contain;background-repeat:no-repeat;background-position:center"></span>' +
      '<div class="dr-main"><div class="dr-title">' + esc(e.title) + '</div><div class="dr-sub">' + fmtDateTime(new Date(e.date)) + ' · <span class="dt-mono">BBB-' + esc(p.purchase_id) + '</span> · ' + esc(bbbMethodName(p.gateway)) + ' · ' + statusBadge('completed') + '</div></div>' +
      channelBadge('bbb') + '<span class="p-price" data-fixed style="margin-left:12px;" title="Net after BuiltByBit\'s fee: ' + usd(net) + '">' + usd(p.price) + '</span>' +
      (withActions ? '<div class="dr-actions"></div>' : '') + '</div>';
  }
  function feedRowHtml(e) { return e.ch === 'bbb' ? feedBbbRowHtml(e, false) : orderRowHTML(e.o); }
  function orderRowHTML(o) {
    return '<div class="dash-row"><span class="dr-thumb" style="background-image:url(\'' + esc(cssUrl(o.image)) + '\')"></span>' +
      '<div class="dr-main"><div class="dr-title">' + esc(o.title) + '</div><div class="dr-sub">' + fmtDateTime(new Date(o.date)) + ' · ' + esc(o.id) + ' · ' + esc(o.userName) + '</div></div>' +
      statusBadge(o.status) + channelBadge('site') + '<span class="p-price" style="margin-left:12px;">' + orderAmount(o) + '</span></div>';
  }
  function statusBadge(status) {
    var cls = status === 'completed' ? 'ok' : (status === 'refunded' || status === 'revoked') ? 'err' : 'warn';
    var label = status.charAt(0).toUpperCase() + status.slice(1);
    return '<span class="dt-badge ' + cls + '">' + label + '</span>';
  }

  /* ================================================================
     MARKETING PANEL

     Split out of Analytics, which had grown to hold two unrelated jobs:
     how the store is performing, and how the audience is reached. The
     channel and email blocks state plainly that nothing is connected yet
     rather than rendering invented numbers.
     ================================================================ */
  var MKT_CHANNELS = [
    { key: 'discord', name: 'Discord', note: 'Members, presence, growth and daily swings.' },
    { key: 'x', name: 'X (Twitter)', note: 'Followers, posting cadence and recent-post engagement.', needs: 'Needs TWITTER_BEARER_TOKEN + TWITTER_USERNAME secrets' },
    { key: 'youtube', name: 'YouTube', note: 'Subscribers, views, long-form and Shorts, per-video engagement.', needs: 'Needs YOUTUBE_API_KEY + YOUTUBE_CHANNEL_ID secrets' },
    { key: 'tiktok', name: 'TikTok', note: 'Followers, likes, uploads and per-video engagement.', needs: 'Not connected yet - click Connect TikTok to authorize.' },
    { key: 'instagram', name: 'Instagram', note: 'Followers, reach and post engagement.', needs: 'Needs an Instagram business account linked to a Facebook page' }
  ];

  // TIKTOK_CLIENT_KEY is the public half of the OAuth pair (as opposed to
  // TIKTOK_CLIENT_SECRET, which never leaves the server - see
  // tiktok-oauth-exchange). Safe to embed client-side, same as any OAuth
  // app's client ID. Builds the same authorize URL TikTok's own docs show
  // for the Display API; scope covers exactly the two fields
  // admin-tiktok-stats reads (follower_count, likes_count, video_count).
  var TIKTOK_CLIENT_KEY = 'sbawte4ixv4nx3rgkb';
  var TIKTOK_REDIRECT_URI = 'https://coldd.dev/tiktok-callback';
  // OAuth state: a random value kept in this tab's sessionStorage and checked by
  // the callback page before it exchanges the code, so a crafted callback link
  // cannot connect someone else's account (same pattern as roblox-callback).
  function admOauthState(key) {
    var b = new Uint8Array(16); crypto.getRandomValues(b);
    var s = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    try { sessionStorage.setItem(key, s); } catch (e) {}
    return s;
  }
  function tiktokAuthorizeUrl() {
    var state = admOauthState('coldd_tiktok_oauth_state');
    var params = new URLSearchParams({
      client_key: TIKTOK_CLIENT_KEY,
      // video.list is what lets admin-tiktok-stats read per-video
      // view/like/comment/share counts for the engagement tiles; the two
      // user.info scopes cover the follower/likes/video totals.
      scope: 'user.info.basic,user.info.stats,video.list',
      response_type: 'code',
      redirect_uri: TIKTOK_REDIRECT_URI,
      state: state
    });
    return 'https://www.tiktok.com/v2/auth/authorize/?' + params.toString();
  }

  // Populated by refreshSocialStats(); each admin-*-stats function returns
  // { configured: false } when its secrets aren't set yet, rather than an
  // error, so the channel row can show a real "what's missing" hint
  // instead of a bare "Not connected" badge with no next step.
  var YOUTUBE_STATS = null, X_STATS = null, TIKTOK_STATS = null, YT_ANALYTICS = null;
  function refreshSocialStats() {
    return Promise.all([
      invokeAdminFn('admin-youtube-stats', {}).then(function (d) { YOUTUBE_STATS = d; }).catch(function () { YOUTUBE_STATS = null; }),
      invokeAdminFn('admin-x-stats', {}).then(function (d) { X_STATS = d; }).catch(function () { X_STATS = null; }),
      invokeAdminFn('admin-tiktok-stats', {}).then(function (d) { TIKTOK_STATS = d; }).catch(function () { TIKTOK_STATS = null; }),
      invokeAdminFn('admin-youtube-analytics', { days: 28 }).then(function (d) { YT_ANALYTICS = d; }).catch(function () { YT_ANALYTICS = null; })
    ]).then(function () {
      if (curPanel === 'marketing') renderMarketing();
      if (curPanel === 'social') renderSocial();
    });
  }
  // Kicks off the Google OAuth consent flow for the YouTube Analytics API.
  // The client id lives in a secret, so the authorize URL is built
  // server-side (youtube-oauth-url) and we just redirect to it.
  function connectYoutubeAnalytics(btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Opening Google…'; }
    invokeAdminFn('youtube-oauth-url', { redirectUri: 'https://coldd.dev/youtube-callback' }, 'Could not start the YouTube connect flow.')
      .then(function (d) { if (d && d.url) location.href = d.url + (d.url.indexOf('?') < 0 ? '?' : '&') + 'state=' + admOauthState('coldd_youtube_oauth_state'); else throw new Error('No URL returned.'); })
      .catch(function (err) { if (btn) { btn.disabled = false; btn.textContent = 'Connect YouTube Analytics'; } alert(err.message); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('#admConnectYtAnalytics');
    if (b) { e.preventDefault(); connectYoutubeAnalytics(b); }
  });

  /* ----------------------------------------------------------------
     SOCIAL: range-aware history maths

     Every platform stores one daily snapshot (social_media_stats /
     discord_member_snapshots). followers/member_count sit on the row;
     the richer counts (posts, views, videos, likes, engagement rate)
     live in the row's `extra` blob. These helpers turn that series into
     the "over the selected range" deltas, averages and sparklines the
     channel dropdowns show.
     ---------------------------------------------------------------- */
  function socialRangeStartKey() {
    return (RANGE_DAYS ? rangeStart() : new Date(0)).toISOString().slice(0, 10);
  }
  function socialRangeLabel() { return RANGE_DAYS ? 'over selected range' : 'since tracking began'; }
  function histRange(history) {
    var k = socialRangeStartKey();
    return (history || []).filter(function (r) { return r.snapshot_date >= k; });
  }
  function histBaseline(history, get) {
    var k = socialRangeStartKey(), base = null;
    for (var i = 0; i < (history || []).length; i++) {
      if (history[i].snapshot_date <= k) base = history[i]; else break;
    }
    if (!base && history && history.length) base = history[0];
    var v = base ? get(base) : null;
    return (v == null || isNaN(v)) ? null : Number(v);
  }
  function histCurrent(history, get) {
    if (!history || !history.length) return null;
    var v = get(history[history.length - 1]);
    return (v == null || isNaN(v)) ? null : Number(v);
  }
  // { abs, pct, cur, base } for a numeric getter over the active range, or
  // null when there isn't enough history yet to say.
  function histDelta(history, get) {
    var cur = histCurrent(history, get), base = histBaseline(history, get);
    if (cur == null || base == null) return null;
    return { abs: cur - base, pct: base ? (cur - base) / base * 100 : null, cur: cur, base: base };
  }
  function rangeDayCount(history) {
    var rows = histRange(history);
    if (rows.length >= 2) {
      var a = new Date(rows[0].snapshot_date), b = new Date(rows[rows.length - 1].snapshot_date);
      return Math.max(1, Math.round((b - a) / 86400000));
    }
    return RANGE_DAYS || Math.max(1, rows.length);
  }
  function biggestSwing(history, get) {
    var rows = histRange(history);
    if (rows.length < 2) return null;
    var up = null, down = null;
    for (var i = 1; i < rows.length; i++) {
      var diff = Number(get(rows[i])) - Number(get(rows[i - 1]));
      if (isNaN(diff)) continue;
      if (up == null || diff > up.diff) up = { diff: diff, date: rows[i].snapshot_date };
      if (down == null || diff < down.diff) down = { diff: diff, date: rows[i].snapshot_date };
    }
    return up ? { up: up, down: down } : null;
  }
  function socialDeltaSpan(d) {
    if (!d || d.abs == null) return '';
    var cls = d.abs > 0 ? 'up' : d.abs < 0 ? 'down' : 'flat';
    var arrow = cls === 'up' ? '▲' : cls === 'down' ? '▼' : '–';
    var pctPart = (d.pct != null && isFinite(d.pct)) ? ' · ' + Math.abs(Math.round(d.pct * 10) / 10) + '%' : '';
    return '<span class="ds-delta ' + cls + '">' + arrow + ' ' + (d.abs > 0 ? '+' : '') + Math.round(d.abs).toLocaleString('en-US') + pctPart + '</span>';
  }
  function num(n) { return (Number(n) || 0).toLocaleString('en-US'); }
  function signed(n) { n = Math.round(Number(n) || 0); return (n > 0 ? '+' : '') + n.toLocaleString('en-US'); }
  function signed1(n) { n = Math.round((Number(n) || 0) * 10) / 10; return (n > 0 ? '+' : '') + n.toLocaleString('en-US'); }
  function deltaTile(label, main, d, sub) { return statTile(label, main, sub || socialRangeLabel(), socialDeltaSpan(d)); }

  // Minimal inline sparkline (no axes/labels - the tile above carries the
  // number). Returns '' for < 2 points so a brand-new channel doesn't
  // render an empty box.
  function sparkline(values, opts) {
    values = (values || []).map(Number).filter(function (v) { return !isNaN(v); });
    if (values.length < 2) return '';
    opts = opts || {};
    var n = values.length;
    var w = 600, h = 90, padX = 8, padY = 14;
    var min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    var span = (max - min) || 1;
    var stepX = (w - padX * 2) / (n - 1);
    var color = opts.color || 'var(--accent)';
    var co = values.map(function (v, i) {
      return { x: padX + i * stepX, y: h - padY - ((v - min) / span) * (h - padY * 2), v: v };
    });
    var line = co.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
    var base = (h - padY + 5).toFixed(1);
    var area = 'M' + co[0].x.toFixed(1) + ',' + base + ' L' + co.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' L') + ' L' + co[n - 1].x.toFixed(1) + ',' + base + ' Z';
    var lbl = opts.label ? opts.label + ': ' : '';
    var pts = co.map(function (p) {
      return '<circle class="adm-spark-pt" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="9" data-tip="' + esc(lbl + num(p.v)) + '"></circle>' +
        '<circle class="adm-spark-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="2" fill="' + color + '"></circle>';
    }).join('');
    return '<svg class="adm-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
      '<path d="' + area + '" fill="' + color + '" fill-opacity="0.10" />' +
      '<polyline points="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" />' +
      pts + '</svg>';
  }
  function sparkCard(title, values, opts) {
    opts = opts || {};
    if (!opts.label) opts.label = title;
    var clean = (values || []).map(Number).filter(function (v) { return !isNaN(v); });
    var s = sparkline(values, opts);
    if (!s) return '';
    return '<div class="adm-spark-card"><div class="adm-spark-head"><span>' + esc(title) + '</span>' +
      '<span class="adm-sub">' + num(clean[0]) + ' → ' + num(clean[clean.length - 1]) + '</span></div>' + s + '</div>';
  }
  // Per-day positive change of a cumulative-ish metric across the range -
  // e.g. impressions on the trailing-100-posts window snapshotted daily,
  // where the day-over-day rise ≈ impressions picked up that day.
  function dailyDeltaSeries(history, get) {
    var rows = histRange(history);
    var out = [];
    for (var i = 1; i < rows.length; i++) {
      var a = Number(get(rows[i - 1])), b = Number(get(rows[i]));
      var v = (isNaN(a) || isNaN(b)) ? 0 : Math.max(0, b - a);
      out.push({ label: fmtDate(new Date(rows[i].snapshot_date)), v: v, tip: num(v) });
    }
    return out;
  }
  function statGrid(tiles) { return '<div class="dash-stats">' + tiles.filter(Boolean).join('') + '</div>'; }
  // Horizontal label|bar|value rows - reads cleanly with any number of
  // series (1 to 4), unlike svgBars which turns 1-2 series into giant slabs.
  function hbars(rows, opts) {
    opts = opts || {};
    var max = Math.max.apply(null, rows.map(function (r) { return Number(r.v) || 0; }).concat([1]));
    return '<div class="adm-hbars">' + rows.map(function (r) {
      var w = max ? ((Number(r.v) || 0) / max * 100) : 0;
      return '<div class="adm-hbar" data-tip="' + esc(r.label + ' · ' + (r.display != null ? r.display : r.v)) + '">' +
        '<span class="adm-hbar-lbl">' + esc(r.label) + '</span>' +
        '<span class="adm-hbar-track"><span class="adm-hbar-fill" style="width:' + w.toFixed(1) + '%;background:' + (r.color || opts.color || 'var(--accent)') + '"></span></span>' +
        '<span class="adm-hbar-val">' + esc(r.display != null ? r.display : String(r.v)) + '</span></div>';
    }).join('') + '</div>';
  }
  function engagementSection(title, sub, tiles) {
    tiles = tiles.filter(Boolean);
    if (!tiles.length) return '';
    return '<div class="adm-social-sub"><span>' + esc(title) + '</span>' + (sub ? '<span class="adm-sub">' + esc(sub) + '</span>' : '') + '</div>' + statGrid(tiles);
  }

  // Each connected channel expands into its own stat block: the primary
  // grid (followers/growth/cadence), a recent-content engagement grid
  // where the API allows it, and trend sparklines.
  function socialPanelBody(key) {
    if (key === 'discord') return discordPanel();
    if (key === 'x') return xPanel();
    if (key === 'youtube') return youtubePanel();
    if (key === 'tiktok') return tiktokPanel();
    return '';
  }

  function discordPanel() {
    var h = DISCORD_STATS.history || [];
    var mem = function (r) { return r.member_count; };
    var onl = function (r) { return r.online_count; };
    var dMem = histDelta(h, mem);
    var inr = histRange(h);
    var onlineVals = inr.map(function (r) { return r.online_count; }).filter(function (v) { return v != null && !isNaN(v); }).map(Number);
    var avgOnline = onlineVals.length ? Math.round(onlineVals.reduce(function (s, v) { return s + v; }, 0) / onlineVals.length) : null;
    var peakOnline = onlineVals.length ? Math.max.apply(null, onlineVals) : null;
    var perDay = dMem ? dMem.abs / rangeDayCount(h) : null;
    var swing = biggestSwing(h, mem);
    // Engagement = share of members online on an average day over the range
    // (a rough "how alive is the server" number, comparable week to week).
    var engagement = (avgOnline != null && DISCORD_STATS.memberCount)
      ? Math.round(avgOnline / DISCORD_STATS.memberCount * 1000) / 10 : null;
    var tiles = [
      deltaTile('Members', num(DISCORD_STATS.memberCount), dMem),
      statTile('Online now', DISCORD_STATS.onlineCount != null ? num(DISCORD_STATS.onlineCount) : '–', null, ''),
      statTile('Net members', dMem ? signed(dMem.abs) : '–', socialRangeLabel(), dMem && dMem.pct != null ? socialDeltaSpan(dMem) : ''),
      statTile('Members / day', perDay == null ? '–' : signed1(perDay), socialRangeLabel(), ''),
      statTile('Avg online', avgOnline == null ? '–' : num(avgOnline), socialRangeLabel(), ''),
      statTile('Peak online', peakOnline == null ? '–' : num(peakOnline), socialRangeLabel(), ''),
      statTile('Engagement', engagement == null ? '–' : engagement + '%', 'avg online ÷ members', ''),
      statTile('Biggest day', swing && swing.up ? signed(swing.up.diff) : '–',
        swing && swing.down && swing.down.diff < 0 ? signed(swing.down.diff) + ' worst' : null, '')
    ];
    return '<div class="dash-stats adm-grid-4">' + tiles.join('') + '</div>' +
      sparkCard('Members', inr.map(function (r) { return r.member_count; })) +
      sparkCard('Online', onlineVals, { color: 'var(--price)' });
  }

  function xPanel() {
    var s = X_STATS, h = s.history || [];
    var dFollow = histDelta(h, function (r) { return r.followers; });
    var dPosts = histDelta(h, function (r) { return r.extra && r.extra.tweetCount; });
    var tiles = [
      deltaTile('Followers', num(s.followersCount), dFollow),
      statTile('Follower growth', dFollow ? signed(dFollow.abs) : '–', socialRangeLabel(), dFollow && dFollow.pct != null ? socialDeltaSpan(dFollow) : ''),
      statTile('Posts published', dPosts ? signed(dPosts.abs) : '–', socialRangeLabel(), ''),
      statTile('Posts', num(s.tweetCount), 'lifetime', ''),
      statTile('Last post', relTime(s.latestPostAt), s.latestPostAt ? '' : 'no recent post', '')
    ];
    var eng = s.engagement;
    var engTiles = eng ? [
      statTile('Impressions', num(eng.impressions), 'last ' + eng.sampleSize + ' posts', ''),
      statTile('Interactions', num(eng.interactions), 'likes + reposts + replies + quotes', ''),
      statTile('Engagement rate', eng.engagementRate != null ? eng.engagementRate + '%' : '–',
        eng.engagementRate == null ? 'X did not report impressions' : 'interactions ÷ impressions', ''),
      statTile('Impressions / post', num(eng.avgImpressionsPerPost), 'average, last ' + eng.sampleSize + ' posts', ''),
      statTile('Interactions / post', num(eng.avgInteractionsPerPost), 'average, last ' + eng.sampleSize + ' posts', ''),
      statTile('Bookmarks', num(eng.bookmarks), 'last ' + eng.sampleSize + ' posts', '')
    ] : [];
    var profileTiles = [
      statTile('Following', num(s.followingCount), null, ''),
      statTile('Times listed', num(s.listedCount), 'X Lists including this account', ''),
      statTile('Likes given', num(s.likeCount), 'lifetime', '')
    ];
    var impSeries = dailyDeltaSeries(h, function (r) { return r.extra && r.extra.recentImpressions; });
    var impChart = impSeries.some(function (d) { return d.v > 0; })
      ? '<div class="adm-mini-head">Impressions gained · daily (recent posts)</div>' + svgBars(impSeries, { height: 108, color: 'var(--price)' })
      : '';
    return statGrid(tiles) +
      engagementSection('Recent post engagement', eng ? '' : 'Needs the paid X API tier that allows reading posts', engTiles) +
      engagementSection('Profile', '', profileTiles) +
      sparkCard('Followers', histRange(h).map(function (r) { return r.followers; })) +
      impChart;
  }

  function youtubePanel() {
    var s = YOUTUBE_STATS, h = s.history || [];
    // Empty channel (no videos / views / subs yet) - a wall of "–" tiles
    // reads as broken. Show one honest line + the analytics connect prompt.
    if (!s.videoCount && !s.viewCount && !s.subscriberCount) {
      return '<p class="adm-note" style="margin:4px 0 0;">This YouTube channel has no public videos or views yet - stats will populate once it does.</p>' +
        youtubeAnalyticsSection();
    }
    var dSubs = histDelta(h, function (r) { return r.followers; });
    var dViews = histDelta(h, function (r) { return r.extra && r.extra.viewCount; });
    var dVideos = histDelta(h, function (r) { return r.extra && r.extra.videoCount; });
    var viewsPerNewVid = (dViews && dVideos && dVideos.abs > 0) ? Math.round(dViews.abs / dVideos.abs) : null;
    var subsPerNewVid = (dSubs && dVideos && dVideos.abs > 0) ? Math.round(dSubs.abs / dVideos.abs) : null;
    var tiles = [
      deltaTile('Subscribers', s.subscriberCount != null ? num(s.subscriberCount) : '–', dSubs),
      deltaTile('Total views', num(s.viewCount), dViews),
      statTile('Videos published', dVideos ? signed(dVideos.abs) : '–', socialRangeLabel(), ''),
      statTile('Lifetime views / video', num(s.lifetimeViewsPerVideo), 'all ' + num(s.videoCount) + ' videos', ''),
      statTile('Views / new video', viewsPerNewVid == null ? '–' : num(viewsPerNewVid), socialRangeLabel(), ''),
      statTile('Subs / new video', subsPerNewVid == null ? '–' : num(subsPerNewVid), socialRangeLabel(), ''),
      statTile('Last upload', relTime(s.latestPostAt), s.latestPostAt ? '' : 'no recent upload', '')
    ];
    var eng = s.engagement;
    var engTiles = eng ? [
      statTile('Recent views', num(eng.views), 'last ' + eng.sampleSize + ' videos', ''),
      statTile('Likes', num(eng.likes), num(eng.avgLikesPerVideo) + ' avg / video', ''),
      statTile('Comments', num(eng.comments), num(eng.avgCommentsPerVideo) + ' avg / video', ''),
      statTile('Engagement rate', eng.engagementRate != null ? eng.engagementRate + '%' : '–', '(likes + comments) ÷ views', ''),
      statTile('Avg views / video', num(eng.avgViewsPerVideo), 'last ' + eng.sampleSize + ' videos', '')
    ] : [];
    return statGrid(tiles) +
      engagementSection('Recent video engagement', '', engTiles) +
      youtubeAnalyticsSection() +
      sparkCard('Subscribers', histRange(h).map(function (r) { return r.followers; })) +
      sparkCard('Total views', histRange(h).map(function (r) { return r.extra && r.extra.viewCount; }), { color: 'var(--price)' }) +
      videoTable((s.recentVideos || []).map(function (v) { return { title: v.title, publishedAt: v.publishedAt, views: v.views, likes: v.likes, comments: v.comments }; }), ['views', 'likes', 'comments']);
  }
  // The OAuth-only YouTube Analytics block: watch time, retention, traffic
  // sources. Shows a connect button until /youtube-callback has run.
  function youtubeAnalyticsSection() {
    var connectBtn = '<div class="adm-social-sub"><span>Audience &amp; retention</span></div>' +
      '<p class="adm-note" style="margin:0 0 10px;">Watch time, average view duration, % viewed and traffic sources need a one-time Google sign-in.</p>' +
      '<button type="button" id="admConnectYtAnalytics" class="btn btn-ghost adm-btn-sm">Connect YouTube Analytics</button>';
    if (!YT_ANALYTICS || !YT_ANALYTICS.ok || !YT_ANALYTICS.configured || !YT_ANALYTICS.watch) {
      return (YT_ANALYTICS && YT_ANALYTICS.configured === false) || !YT_ANALYTICS ? connectBtn : '';
    }
    var w = YT_ANALYTICS.watch;
    function hms(sec) { sec = Math.round(sec); var m = Math.floor(sec / 60); return m + ':' + String(sec % 60).padStart(2, '0'); }
    var tiles = [
      statTile('Watch time', num(Math.round(w.minutesWatched)) + ' min', 'last ' + w.days + ' days', ''),
      statTile('Avg view duration', hms(w.avgViewDuration), null, ''),
      statTile('Avg % viewed', (Math.round(w.avgViewPercentage * 10) / 10) + '%', 'retention', ''),
      statTile('Net subscribers', signed(w.subscribersGained - w.subscribersLost), '+' + num(w.subscribersGained) + ' / -' + num(w.subscribersLost), '')
    ];
    var ts = YT_ANALYTICS.trafficSources || [];
    var tsTable = ts.length
      ? '<div class="adm-mini-head">Traffic sources · last ' + w.days + ' days</div><div class="dash-tablewrap"><table class="dash-table"><thead><tr><th>Source</th><th>Views</th><th>Watch min</th></tr></thead><tbody>' +
        ts.map(function (r) { return '<tr><td>' + esc(r.source) + '</td><td>' + num(r.views) + '</td><td>' + num(Math.round(r.minutesWatched)) + '</td></tr>'; }).join('') + '</tbody></table></div>'
      : '';
    return '<div class="adm-social-sub"><span>Audience &amp; retention</span><span class="adm-sub">YouTube Analytics · ~2-day lag</span></div>' + statGrid(tiles) + tsTable;
  }

  function tiktokPanel() {
    var s = TIKTOK_STATS, h = s.history || [];
    var dFollow = histDelta(h, function (r) { return r.followers; });
    var dLikes = histDelta(h, function (r) { return r.extra && r.extra.likesCount; });
    var dVideos = histDelta(h, function (r) { return r.extra && r.extra.videoCount; });
    var tiles = [
      deltaTile('Followers', num(s.followerCount), dFollow),
      statTile('Follower growth', dFollow ? signed(dFollow.abs) : '–', socialRangeLabel(), dFollow && dFollow.pct != null ? socialDeltaSpan(dFollow) : ''),
      deltaTile('Total likes', num(s.likesCount), dLikes),
      statTile('Videos posted', dVideos ? signed(dVideos.abs) : '–', socialRangeLabel(), ''),
      statTile('Likes / video', num(s.lifetimeLikesPerVideo), 'lifetime average', ''),
      statTile('Last post', relTime(s.latestPostAt), s.latestPostAt ? '' : 'no recent post', '')
    ];
    var eng = s.engagement;
    var engTiles = eng ? [
      statTile('Recent views', num(eng.views), 'last ' + eng.sampleSize + ' videos', ''),
      statTile('Avg views / video', num(eng.avgViewsPerVideo), null, ''),
      statTile('Interactions', num(eng.interactions), 'likes + comments + shares', ''),
      statTile('Engagement rate', eng.engagementRate != null ? eng.engagementRate + '%' : '–', 'interactions ÷ views', ''),
      statTile('Shares', num(eng.shares), 'last ' + eng.sampleSize + ' videos', '')
    ] : [];
    return statGrid(tiles) +
      engagementSection('Recent video engagement', eng ? '' : 'Reconnect TikTok to grant the video.list scope', engTiles) +
      sparkCard('Followers', histRange(h).map(function (r) { return r.followers; })) +
      videoTable(s.recentVideos, ['views', 'likes', 'comments', 'shares']);
  }

  /* ----------------------------------------------------------------
     SOCIAL: cross-channel roll-ups (Audience overview card) + shared
     helpers for the per-video tables and "last post" tiles.
     ---------------------------------------------------------------- */
  function relTime(iso) {
    if (!iso) return '–';
    var then = new Date(iso).getTime();
    if (isNaN(then)) return '–';
    var s = Math.max(0, (Date.now() - then) / 1000);
    if (s < 3600) return Math.round(s / 60) + 'm ago';
    if (s < 86400) return Math.round(s / 3600) + 'h ago';
    if (s < 86400 * 30) return Math.round(s / 86400) + 'd ago';
    return Math.round(s / (86400 * 30)) + 'mo ago';
  }
  function videoTable(vids, cols) {
    if (!Array.isArray(vids) || !vids.length) return '';
    var head = '<th>Video</th><th>Posted</th>' + cols.map(function (c) { return '<th>' + esc(c.charAt(0).toUpperCase() + c.slice(1)) + '</th>'; }).join('');
    var rows = vids.slice(0, 12).map(function (v) {
      var title = (v.title && String(v.title).trim()) || v.id || 'Untitled';
      return '<tr><td title="' + esc(title) + '">' + esc(title.length > 44 ? title.slice(0, 42) + '…' : title) + '</td>' +
        '<td>' + esc(relTime(v.postedAt || v.publishedAt)) + '</td>' +
        cols.map(function (c) { return '<td>' + num(v[c]) + '</td>'; }).join('') + '</tr>';
    }).join('');
    return '<div class="adm-mini-head">Recent videos</div><div class="dash-tablewrap"><table class="dash-table adm-vidtable"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  // Every connected channel with its current audience size, range history
  // (normalised to {snapshot_date, followers, extra}), engagement rate and
  // last-post time. Channels that aren't connected are simply absent.
  function connectedChannels() {
    var out = [];
    if (DISCORD_STATS.memberCount != null) out.push({
      key: 'discord', name: 'Discord', color: '#5865F2', count: DISCORD_STATS.memberCount,
      history: (DISCORD_STATS.history || []).map(function (r) { return { snapshot_date: r.snapshot_date, followers: r.member_count }; }),
      engRate: null, latestPostAt: null
    });
    if (X_STATS && X_STATS.configured) out.push({
      key: 'x', name: 'X', color: '#8a8f98', count: X_STATS.followersCount, history: X_STATS.history || [],
      engRate: X_STATS.engagement ? X_STATS.engagement.engagementRate : null, latestPostAt: X_STATS.latestPostAt || null
    });
    if (YOUTUBE_STATS && YOUTUBE_STATS.configured && YOUTUBE_STATS.subscriberCount != null) out.push({
      key: 'youtube', name: 'YouTube', color: '#f0555a', count: YOUTUBE_STATS.subscriberCount, history: YOUTUBE_STATS.history || [],
      engRate: YOUTUBE_STATS.engagement ? YOUTUBE_STATS.engagement.engagementRate : null, latestPostAt: YOUTUBE_STATS.latestPostAt || null
    });
    if (TIKTOK_STATS && TIKTOK_STATS.configured) out.push({
      key: 'tiktok', name: 'TikTok', color: '#45cf8e', count: TIKTOK_STATS.followerCount, history: TIKTOK_STATS.history || [],
      engRate: TIKTOK_STATS.engagement ? TIKTOK_STATS.engagement.engagementRate : null, latestPostAt: TIKTOK_STATS.latestPostAt || null
    });
    return out;
  }
  // { total, delta, channels } - delta is null unless every channel has a
  // baseline snapshot at/before the range start.
  function totalAudience() {
    var chans = connectedChannels();
    var total = 0, prevTotal = 0, havePrev = chans.length > 0;
    chans.forEach(function (c) {
      total += c.count || 0;
      var d = histDelta(c.history, function (r) { return r.followers; });
      if (d) prevTotal += d.base; else { havePrev = false; }
    });
    return {
      total: total,
      delta: havePrev ? { abs: total - prevTotal, pct: prevTotal ? (total - prevTotal) / prevTotal * 100 : null } : null,
      channels: chans
    };
  }
  function contentPublishedInRange(c) {
    var d = histDelta(c.history, function (r) {
      if (!r.extra) return null;
      return r.extra.tweetCount != null ? r.extra.tweetCount : r.extra.videoCount;
    });
    return d && d.abs > 0 ? d.abs : 0;
  }

  function renderAudienceOverview() {
    var el = $('admAudienceOverview'); if (!el) return;
    var ta = totalAudience();
    var chans = ta.channels;
    if (!chans.length) { el.innerHTML = '<p class="adm-empty">No channels connected yet.</p>'; return; }

    var rates = chans.filter(function (c) { return c.engRate != null; });
    var blended = rates.length
      ? Math.round(rates.reduce(function (s, c) { return s + c.engRate; }, 0) / rates.length * 100) / 100
      : null;

    var tiles = [
      deltaTile('Total audience', num(ta.total), ta.delta),
      statTile('Audience growth', ta.delta ? signed(ta.delta.abs) : '–', socialRangeLabel(),
        ta.delta && ta.delta.pct != null ? socialDeltaSpan(ta.delta) : ''),
      statTile('Blended engagement', blended != null ? blended + '%' : '–',
        rates.length ? rates.length + ' of ' + chans.length + ' channels' : 'no engagement data yet', '')
    ];

    // R3 - audience mix (donut)
    var mix = '<div class="adm-mini-head">Audience mix</div>' + donutChart(chans.map(function (c) {
      return { label: c.name, value: c.count, color: c.color, display: esc(num(c.count)), plain: num(c.count) };
    }), { centerLabel: num(ta.total), centerSub: 'total' });

    // R5 - content published this range, by channel
    var outRows = chans.map(function (c) { return { label: c.name, v: contentPublishedInRange(c), color: c.color, display: String(contentPublishedInRange(c)) }; });
    var r5 = outRows.some(function (d) { return d.v > 0; })
      ? '<div class="adm-mini-head">Content published · ' + esc(socialRangeLabel()) + '</div>' + hbars(outRows)
      : '';

    // R7 - engagement rate by channel
    var engRows = rates.map(function (c) { return { label: c.name, v: c.engRate, color: c.color, display: c.engRate + '%' }; });
    var r7 = engRows.length
      ? '<div class="adm-mini-head">Engagement rate by channel</div>' + hbars(engRows)
      : '';

    // R6 - new followers by channel
    var r6rows = chans.map(function (c) {
      var d = histDelta(c.history, function (r) { return r.followers; });
      return { name: c.name, count: c.count, d: d, last: c.latestPostAt };
    }).sort(function (a, b) { return (b.d ? b.d.abs : -1e12) - (a.d ? a.d.abs : -1e12); });
    var r6 = '<div class="adm-mini-head">Growth by channel</div><div class="dash-tablewrap"><table class="dash-table"><thead><tr><th>Channel</th><th>Audience</th><th>Change</th><th>Last post</th></tr></thead><tbody>' +
      r6rows.map(function (r) {
        return '<tr><td>' + esc(r.name) + '</td><td>' + num(r.count) + '</td><td>' +
          (r.d ? socialDeltaSpan(r.d) : '<span class="adm-sub"> - </span>') + '</td><td>' +
          (r.last ? esc(relTime(r.last)) : '<span class="adm-sub"> - </span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    el.innerHTML = statGrid(tiles) + mix + r5 + r7 + r6;
  }

  // Re-rendering a container via innerHTML throws away the open/closed
  // state of every <details> inside it. renderMarketing() runs on a 10s
  // poll (AdBlox auto-refresh), so an expanded channel dropdown would snap
  // shut a few seconds after you opened it. Snapshot which
  // <details data-collapse-key> are open, swap the HTML, then restore them.
  function setHtmlPreservingCollapse(el, html) {
    if (!el) return;
    var wasOpen = {};
    el.querySelectorAll('details[data-collapse-key]').forEach(function (d) {
      if (d.open) wasOpen[d.getAttribute('data-collapse-key')] = true;
    });
    el.innerHTML = html;
    el.querySelectorAll('details[data-collapse-key]').forEach(function (d) {
      if (wasOpen[d.getAttribute('data-collapse-key')]) d.open = true;
    });
  }

  // Marketing overview change line: "+120 (3.2%) last 30 days".
  function mktDelta(d) {
    if (!d || !d.abs) return '';
    var cls = d.abs > 0 ? 'up' : 'down';
    return '<span class="adm-kpi-delta ' + cls + '">' + homeIcon(cls === 'up' ? 'arrow_upward' : 'arrow_downward', 13) + num(Math.abs(d.abs)) + (d.pct != null ? ' (' + fmtPctAbs(d.pct) + ')' : '') + '</span>' +
      '<span class="adm-kpi-cmp">' + (RANGE_DAYS ? 'last ' + anRangeWord() : 'since tracking began') + '</span>';
  }
  // A channel row's growth over the selected range, beside its count.
  function chanDelta(key) {
    var ch = connectedChannels().filter(function (x) { return x.key === key; })[0];
    var d = ch ? histDelta(ch.history, function (r) { return r.followers; }) : null;
    if (!d || !d.abs) return '';
    return '<span class="adm-chg ' + (d.abs > 0 ? 'up' : 'down') + '">' + (d.abs > 0 ? '+' : '-') + num(Math.abs(d.abs)) + '</span>';
  }
  function channelRow(c) {
    var connected = false, value = '', sub = c.note;
    if (c.key === 'discord' && DISCORD_STATS.memberCount != null) {
      connected = true;
      value = DISCORD_STATS.memberCount.toLocaleString('en-US') + ' members';
      sub = (DISCORD_STATS.onlineCount != null ? DISCORD_STATS.onlineCount.toLocaleString('en-US') + ' online' : c.note);
    } else if (c.key === 'youtube' && YOUTUBE_STATS && YOUTUBE_STATS.configured && YOUTUBE_STATS.subscriberCount != null) {
      connected = true;
      value = YOUTUBE_STATS.subscriberCount.toLocaleString('en-US') + ' subscribers';
      sub = YOUTUBE_STATS.viewCount.toLocaleString('en-US') + ' total views';
    } else if (c.key === 'x' && X_STATS && X_STATS.configured) {
      connected = true;
      value = X_STATS.followersCount.toLocaleString('en-US') + ' followers';
      sub = X_STATS.tweetCount.toLocaleString('en-US') + ' posts';
    } else if (c.key === 'tiktok' && TIKTOK_STATS && TIKTOK_STATS.configured) {
      connected = true;
      value = TIKTOK_STATS.followerCount.toLocaleString('en-US') + ' followers';
      sub = TIKTOK_STATS.videoCount.toLocaleString('en-US') + ' videos';
    } else if (c.needs) {
      sub = c.needs;
    }

    var summaryInner = '<div class="adm-channel-main"><span class="adm-channel-name">' + esc(c.name) + '</span>' +
      '<span class="adm-sub">' + esc(sub) + '</span></div>' +
      '<span class="adm-channel-trail">' +
      (connected
        ? '<span class="adm-channel-val">' + esc(value) + '</span>' + chanDelta(c.key)
        : (c.key === 'tiktok'
            ? '<a class="btn btn-ghost adm-btn-sm" href="' + esc(tiktokAuthorizeUrl()) + '">Connect TikTok</a>'
            : '<span class="dt-badge">Not connected</span>')) +
      (connected ? '<svg class="adm-collapse-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>' : '') +
      '</span>';

    if (!connected) return '<div class="adm-channel-row">' + summaryInner + '</div>';

    return '<details class="adm-collapse adm-channel-collapse" data-collapse-key="chan-' + esc(c.key) + '">' +
      '<summary class="adm-channel-row">' + summaryInner + '</summary>' +
      '<div class="adm-collapse-body">' + socialPanelBody(c.key) + '</div>' +
      '</details>';
  }

  /* ================================================================
     CAMPAIGN LINKS

     Admin-made trackable links (?cmp=CODE), separate from the user
     referral program. track-campaign-click counts one visitor per link
     per day (a daily-salted hash of IP + browser, nothing stored on the
     device) and credits sign-ups from accounts under a day old. Orders
     carry campaign_code when placed within 30 days of the click, guests
     included. Figures come from campaign_link_stats (paid, non-test
     orders); the daily series covers the last 30 days.
     ================================================================ */
  var CAMPAIGNS = [], CAMPAIGN_DAYS = [];
  function refreshCampaigns() {
    return invokeAdminFn('admin-campaign-links', { action: 'list', days: 30 }).then(function (d) {
      CAMPAIGNS = (d.links || []).slice().sort(function (a, b) {
        return (b.visitors || 0) - (a.visitors || 0) || (b.orders || 0) - (a.orders || 0) || String(b.createdAt).localeCompare(String(a.createdAt));
      });
      CAMPAIGN_DAYS = d.days || [];
      if (curPanel === 'marketing') renderMarketing();
    }).catch(function (err) { console.error('[admin] failed to load campaigns:', err.message); });
  }
  function campaignUrl(c) {
    return location.origin + '/' + encodeURIComponent(c.code);
  }
  function cmpDayLabel(s) {
    var d = new Date(s + 'T00:00:00');
    return isNaN(d) ? String(s) : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  }
  function cmpRevenue(v) { return v ? fmtA(usdToAud(v)) : '–'; }
  function renderCampaigns() {
    var body = $('admCampaignsBody'); if (!body) return;
    body.innerHTML = CAMPAIGNS.map(function (c) {
      return '<tr data-id="' + esc(c.id) + '" data-code="' + esc(c.code) + '">' +
        '<td><strong>' + esc(c.label) + '</strong><div class="adm-sub adm-campaign-url">' + esc(campaignUrl(c)) + '</div></td>' +
        '<td class="is-num">' + num(c.visitors) + '</td>' +
        '<td class="is-num">' + num(c.signups) + '</td>' +
        '<td class="is-num">' + num(c.orders) + '</td>' +
        '<td class="is-num">' + cmpRevenue(c.revenue) + '</td>' +
        '<td>' + (c.active ? '<span class="dt-badge ok">Active</span>' : '<span class="dt-badge mute">Paused</span>') + '</td>' +
        '<td class="adm-row-actions">' +
          '<button class="adm-icon-btn adm-campaign-copy" type="button" title="Copy link" aria-label="Copy link">' + ADM_ICON_COPY + '</button>' +
          '<button class="adm-icon-btn adm-campaign-info" type="button" title="Details" aria-label="Details">' + ADM_ICON_INFO + '</button>' +
          '<button class="adm-icon-btn adm-campaign-toggle" type="button" title="' + (c.active ? 'Pause' : 'Resume') + '">' + (c.active ? ADM_ICON_PAUSE : ADM_ICON_PLAY) + '</button>' +
          '<button class="adm-icon-btn adm-campaign-rename" type="button" title="Rename">' + ADM_ICON_EDIT + '</button>' +
          '<button class="adm-icon-btn adm-campaign-delete" type="button" title="Delete">' + ADM_ICON_TRASH + '</button>' +
        '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="adm-empty">No campaign links yet. Add some with + New links.</td></tr>';
    var copyAll = $('admCampaignCopyAll');
    if (copyAll) copyAll.style.display = CAMPAIGNS.some(function (c) { return c.active; }) ? '' : 'none';
    renderCampaignFigs();
    renderCampaignChart();
  }
  function renderCampaignChart() {
    var box = $('admCampaignChart'); if (!box) return;
    var data = CAMPAIGN_DAYS.map(function (day, i) {
      var v = 0, tops = [];
      CAMPAIGNS.forEach(function (c) {
        var n = (c.daily && c.daily[i] && c.daily[i][0]) || 0;
        v += n;
        if (n) tops.push([c.label, n]);
      });
      tops.sort(function (a, b) { return b[1] - a[1]; });
      var tip = plural(v, 'visitor') + (tops.length ? ' (' + tops.slice(0, 3).map(function (t) { return t[0] + ' ' + num(t[1]); }).join(', ') + (tops.length > 3 ? ', ...' : '') + ')' : '');
      return { label: cmpDayLabel(day), v: v, tip: tip };
    });
    if (!data.some(function (d) { return d.v; })) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<h3 class="adm-mkt-h3">Visitors per day <span>Last 30 days, all links</span></h3>' + svgBars(data, { height: 120 });
  }

  var campaignCreateForm = $('admCampaignCreateForm');
  if (campaignCreateForm) campaignCreateForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var namesEl = $('admCampaignNames'), destEl = $('admCampaignDestination'), msgEl = $('admCampaignCreateMsg');
    var seen = {};
    var names = String(namesEl.value || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(function (s) {
      var k = s.toLowerCase();
      if (!s || seen[k]) return false;
      seen[k] = 1;
      return true;
    });
    if (!names.length) { if (msgEl) msgEl.textContent = 'Add at least one name.'; return; }
    var btn = campaignCreateForm.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    invokeAdminFn('admin-campaign-links', { action: 'create_many', labels: names, destination: destEl.value || '/' }, 'Could not create links.').then(function (d) {
      var made = (d.links || []).length;
      namesEl.value = ''; destEl.value = '';
      if (msgEl) msgEl.textContent = 'Made ' + plural(made, 'link') + '. Copy them from the list below.';
      logAudit('Created ' + plural(made, 'campaign link') + ': ' + names.join(', ').slice(0, 300));
      return refreshCampaigns();
    }).catch(function (err) {
      if (msgEl) msgEl.textContent = err.message || 'Could not create links.';
    }).then(function () { if (btn) btn.disabled = false; });
  });

  var campaignCopyAll = $('admCampaignCopyAll');
  if (campaignCopyAll) campaignCopyAll.addEventListener('click', function () {
    var text = CAMPAIGNS.filter(function (c) { return c.active; }).map(function (c) { return c.label + ': ' + campaignUrl(c); }).join('\n');
    if (!text) return;
    var fallback = function () { dialogPrompt('Copy the links from the field below.', text, { title: 'Campaign links', inputLabel: 'Links', acceptLabel: 'Close' }); };
    if (!navigator.clipboard || !navigator.clipboard.writeText) { fallback(); return; }
    navigator.clipboard.writeText(text).then(function () {
      campaignCopyAll.textContent = 'Copied';
      setTimeout(function () { campaignCopyAll.textContent = 'Copy all'; }, 1400);
    }).catch(fallback);
  });

  var campaignsBody = $('admCampaignsBody');
  if (campaignsBody) campaignsBody.addEventListener('click', async function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var id = tr.getAttribute('data-id'), code = tr.getAttribute('data-code');
    var c = CAMPAIGNS.filter(function (x) { return x.id === id; })[0]; if (!c) return;

    if (e.target.closest('.adm-campaign-copy')) {
      copyCampaignLink(campaignUrl(c), e.target.closest('.adm-campaign-copy'));
    } else if (e.target.closest('.adm-campaign-info')) {
      openCampaignDetail(c);
    } else if (e.target.closest('.adm-campaign-toggle')) {
      invokeAdminFn('admin-campaign-links', { action: 'update', id: id, patch: { active: !c.active } }, 'Could not update campaign.').then(function () {
        logAudit((c.active ? 'Paused' : 'Resumed') + ' campaign link "' + c.label + '"');
        return refreshCampaigns();
      }).catch(function (err) { alert(err.message || 'Could not update campaign.'); });
    } else if (e.target.closest('.adm-campaign-rename')) {
      var newLabel = await dialogPrompt('Choose a clear internal label for this campaign link.', c.label, { title: 'Rename campaign link', inputLabel: 'Link label', acceptLabel: 'Rename' });
      if (newLabel == null || !newLabel.trim() || newLabel === c.label) return;
      invokeAdminFn('admin-campaign-links', { action: 'update', id: id, patch: { label: newLabel.trim() } }, 'Could not rename campaign.').then(function () {
        logAudit('Renamed campaign link "' + c.label + '" to "' + newLabel.trim() + '"');
        return refreshCampaigns();
      }).catch(function (err) { alert(err.message || 'Could not rename campaign.'); });
    } else if (e.target.closest('.adm-campaign-delete')) {
      if (!(await dialogConfirm('Delete “' + c.label + '” (?cmp=' + code + ')? Past orders keep their link, but new visits to it stop counting. Pause it instead to keep its figures.', { title: 'Delete campaign link', acceptLabel: 'Delete link' }))) return;
      invokeAdminFn('admin-campaign-links', { action: 'delete', id: id }, 'Could not delete campaign.').then(function () {
        logAudit('Deleted campaign link "' + c.label + '"');
        return refreshCampaigns();
      }).catch(function (err) { alert(err.message || 'Could not delete campaign.'); });
    }
  });

  function copyCampaignLink(url, btn) {
    var done = function () {
      if (!btn) return;
      var prev = btn.innerHTML;
      btn.innerHTML = ADM_ICON_CHECK;
      setTimeout(function () { btn.innerHTML = prev; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { dialogPrompt('Copy this link from the field below.', url, { title: 'Copy campaign link', inputLabel: 'Campaign URL', acceptLabel: 'Close' }); });
    } else {
      dialogPrompt('Copy this link from the field below.', url, { title: 'Copy campaign link', inputLabel: 'Campaign URL', acceptLabel: 'Close' });
    }
  }

  function openCampaignDetail(c) {
    var overlay = $('admCampaignDetailOverlay'); if (!overlay) return;
    $('admCampaignDetailTitle').textContent = c.label;
    $('admCampaignDetailSub').innerHTML = '<span class="adm-campaign-url">' + esc(campaignUrl(c)) + '</span> · added ' + fmtDate(new Date(c.createdAt));
    var vis = c.visitors || 0;
    $('admCampaignDetailStats').innerHTML = [
      statTile('Visitors', num(vis), c.loads ? plural(c.loads, 'page load') : null, ''),
      statTile('Sign-ups', num(c.signups), vis ? sharePct((c.signups || 0) / vis * 100) + ' of visitors' : null, ''),
      statTile('Orders', num(c.orders), vis ? sharePct((c.orders || 0) / vis * 100) + ' of visitors' : null, ''),
      statTile('Revenue', cmpRevenue(c.revenue), null, '')
    ].join('');
    var chart = $('admCampaignDetailChart');
    if (chart) {
      var data = CAMPAIGN_DAYS.map(function (day, i) {
        var r = (c.daily && c.daily[i]) || [0, 0, 0];
        var tip = plural(r[0] || 0, 'visitor') + (r[1] ? ', ' + plural(r[1], 'sign-up') : '') + (r[2] ? ', ' + plural(r[2], 'order') : '');
        return { label: cmpDayLabel(day), v: r[0] || 0, tip: tip };
      });
      chart.innerHTML = data.some(function (d) { return d.v; })
        ? '<h3 class="adm-mkt-h3" style="margin-top:0;">Visitors per day <span>Last 30 days</span></h3>' + svgBars(data, { height: 100 })
        : '';
    }
    $('admCampaignDetailBody').innerHTML = '<tr><td colspan="4" class="adm-empty">Loading…</td></tr>';
    overlay.hidden = false;

    invokeAdminFn('admin-campaign-links', { action: 'detail', code: c.code }, 'Could not load details.').then(function (d) {
      var orders = d.orders || [];
      $('admCampaignDetailBody').innerHTML = orders.map(function (o) {
        return '<tr><td>' + fmtDate(new Date(o.createdAt)) + '</td><td>' + esc(o.buyer) + '</td><td>' + usd(o.totalUsd) + '</td>' +
          '<td>' + statusBadge(o.status === 'paid' ? 'completed' : o.status) + (o.isTest ? ' <span class="dt-badge mute">Test</span>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="4" class="adm-empty">No orders from this link yet.</td></tr>';
    }).catch(function (err) {
      $('admCampaignDetailBody').innerHTML = '<tr><td colspan="4" class="adm-empty">' + esc(err.message || 'Could not load details.') + '</td></tr>';
    });
  }
  var campaignDetailClose = $('admCampaignDetailClose');
  if (campaignDetailClose) campaignDetailClose.addEventListener('click', function () { $('admCampaignDetailOverlay').hidden = true; });
  var campaignDetailOverlay = $('admCampaignDetailOverlay');
  if (campaignDetailOverlay) campaignDetailOverlay.addEventListener('click', function (e) { if (e.target === campaignDetailOverlay) campaignDetailOverlay.hidden = true; });

  /* ---- Marketing panels (rebuilt 2026-11-24) ----
     How buyers found us, campaign link totals, what people search for,
     abandoned carts, and email open / click rates. */
  function renderCampaignFigs() {
    var box = $('admCampaignFigs'); if (!box) return;
    var t = CAMPAIGNS.reduce(function (a, c) {
      a.vis += c.visitors || 0; a.sig += c.signups || 0; a.ord += c.orders || 0; a.rev += c.revenue || 0;
      if (c.active) a.live++;
      return a;
    }, { vis: 0, sig: 0, ord: 0, rev: 0, live: 0 });
    // Totals only once a link has had a visitor; all zeros say nothing.
    if (!CAMPAIGNS.length || !t.vis) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    var best = CAMPAIGNS.slice().sort(function (a, b) {
      return (b.revenue || 0) - (a.revenue || 0) || (b.signups || 0) - (a.signups || 0) || (b.visitors || 0) - (a.visitors || 0);
    })[0];
    var bestSub = best.revenue ? fmtA(usdToAud(best.revenue)) : best.signups ? plural(best.signups, 'sign-up') : plural(best.visitors || 0, 'visitor');
    box.innerHTML = [
      anFig('Visitors', num(t.vis), '', '', plural(t.live, 'active link')),
      anFig('Sign-ups', num(t.sig), '', '', sharePct(t.sig / t.vis * 100) + ' of visitors'),
      anFig('Orders', num(t.ord), '', '', t.rev ? fmtA(usdToAud(t.rev)) : sharePct(t.ord / t.vis * 100) + ' of visitors'),
      anFig('Best link', esc(best.label), '', '', bestSub)
    ].join('');
  }
  var campaignNewToggle = $('admCampaignNewToggle');
  if (campaignNewToggle) campaignNewToggle.addEventListener('click', function () {
    var box = $('admCampaignNew'), open = box.hidden;
    box.hidden = !open;
    campaignNewToggle.setAttribute('aria-expanded', String(open));
    campaignNewToggle.textContent = open ? 'Close' : '+ New links';
    if (open && $('admCampaignNames')) $('admCampaignNames').focus();
  });
  // Opened / clicked across every tracked send, over what was delivered.
  function emailRates() {
    var base = 0, opens = 0, clicks = 0, n = 0;
    EMAIL_CAMPAIGNS.forEach(function (c) {
      var ev = EMAIL_EVENTS_BY_CAMPAIGN[c.id]; if (!ev) return;
      var b = ev.delivered || ev.sent || c.sent_count || 0; if (!b) return;
      base += b; opens += Object.keys(ev.openers || {}).length; clicks += Object.keys(ev.clickers || {}).length; n++;
    });
    return base ? { open: opens / base * 100, click: clicks / base * 100, n: n } : null;
  }
  // How buyers found us: the thank-you page survey, as a pie with one colour per answer.
  var HEARD_SLOT = { 'Google / search': 1, 'A friend': 3, 'In a Roblox game': 4, 'TikTok': 5, 'Discord': 7, 'YouTube': 8 };
  function renderMktHeard() {
    var box = $('admMktHeard'); if (!box) return;
    var rows = howHeard(), tot = anSum(rows.map(function (r) { return r.count; }));
    if (!tot) { box.innerHTML = anEmpty('No survey answers in this range.'); return; }
    function col(l) { return HEARD_SLOT[l] ? 'var(--cat-' + HEARD_SLOT[l] + ')' : 'var(--cat-other)'; }
    var slices = rows.map(function (r) { return { v: r.count, color: col(r.label), label: r.label, tip: sharePct(r.count / tot * 100) + ', ' + plural(r.count, 'answer') }; });
    box.innerHTML = '<div class="adm-cat-wrap">' +
      '<figure class="adm-pie">' + donutSvg(slices, { size: 176, aria: 'How buyers found us', center: num(tot), sub: tot === 1 ? 'answer' : 'answers' }) + '</figure>' +
      '<div class="adm-cat-list" role="table" aria-label="How buyers found us">' + rows.map(function (r) {
        return '<div class="adm-cat-row" role="row"><span class="adm-cat-name" role="cell"><b class="adm-dot" style="--pf:' + col(r.label) + '"></b><span>' + esc(r.label) + '<small>' + plural(r.count, 'answer') + '</small></span></span>' +
          '<span class="adm-bar-val" role="cell">' + sharePct(r.count / tot * 100) + '</span></div>';
      }).join('') + '</div></div>';
  }
  // Which site each visit came from, with the carts and orders of the same visit. Recorded since
  // 26 December 2026, on the first page of a visit, for visitors who accepted optional cookies.
  var SOURCES_SINCE = new Date('2026-12-26T07:00:00Z');
  var SOURCE_NAMES = [[/(^|\.)google\.[a-z.]+$|googlequicksearchbox/, 'Google'], [/(^|\.)bing\.com$/, 'Bing'], [/duckduckgo/, 'DuckDuckGo'], [/(^|\.)yahoo\./, 'Yahoo'],
    [/chatgpt|openai/, 'ChatGPT'], [/perplexity/, 'Perplexity'], [/(^|\.)claude\.ai$/, 'Claude'], [/(^|\.)discord/, 'Discord'], [/youtube|youtu\.be/, 'YouTube'], [/tiktok/, 'TikTok'],
    [/builtbybit/, 'BuiltByBit'], [/devforum\.roblox/, 'Roblox DevForum'], [/(^|\.)roblox\.com$/, 'Roblox'], [/reddit/, 'Reddit'], [/^t\.co$|(^|\.)(x|twitter)\.com$/, 'X']];
  function sourceName(s) {
    if (!s) return 'Direct or unknown';
    if (s === 'gemini.google.com') return 'Gemini';
    var hit = SOURCE_NAMES.filter(function (x) { return x[0].test(s); })[0];
    return hit ? hit[1] : s;
  }
  function trafficSources() {
    var start = RANGE_DAYS ? rangeStart() : new Date(0), visits = {}, map = {};
    if (start < SOURCES_SINCE) start = SOURCES_SINCE;
    TRAFFIC_ROWS.forEach(function (r) {
      if (!r.s) return;
      var v = visits[r.s] || (visits[r.s] = { first: r.d, src: null });
      if (r.d < v.first) v.first = r.d;
      if (r.src) v.src = r.src;
      if (r.p === '/success') v.order = true;
    });
    CLIENT_EVENT_ROWS.forEach(function (e) { if (e.type === 'add_to_cart' && visits[e.s]) visits[e.s].cart = true; });
    Object.keys(visits).forEach(function (k) {
      var v = visits[k]; if (new Date(v.first) < start) return;
      var n = sourceName(v.src), m = map[n] || (map[n] = { label: n, visits: 0, carts: 0, orders: 0 });
      m.visits++; if (v.cart) m.carts++; if (v.order) m.orders++;
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.visits - a.visits; });
  }
  function renderMktSources() {
    var box = $('admMktSources'); if (!box) return;
    var rows = trafficSources(), tot = anSum(rows.map(function (r) { return r.visits; }));
    if (!tot) { box.innerHTML = anEmpty('No visits recorded in this range yet.'); return; }
    box.innerHTML = '<div class="adm-cat-list" role="table" aria-label="Where visitors come from">' + rows.slice(0, 12).map(function (r) {
      return '<div class="adm-cat-row" role="row"><span class="adm-cat-name" role="cell"><span>' + esc(r.label) + '<small>' + plural(r.carts, 'cart') + ', ' + plural(r.orders, 'order') + '</small></span></span>' +
        '<span class="adm-bar-val" role="cell">' + plural(r.visits, 'visit') + '<small>' + sharePct(r.visits / tot * 100) + '</small></span></div>';
    }).join('') + '</div>';
  }
  // What people search for on coldd.dev; a search with no results is something we don't sell yet.
  function renderMktSearches() {
    var box = $('admMktSearches'); if (!box) return;
    var start = RANGE_DAYS ? rangeStart() : new Date(0), total = 0, empty = 0;
    CLIENT_EVENT_ROWS.forEach(function (e) {
      if (e.type !== 'search' || !e.meta || !e.meta.q || new Date(e.d) < start) return;
      total++; if (e.meta.results === 0) empty++;
    });
    if (!total) { box.innerHTML = anEmpty('No searches in this range.'); return; }
    var list = topSearches(10), max = Math.max.apply(null, list.map(function (x) { return x.count; }));
    box.innerHTML = '<div class="adm-an-figs">' +
        anFig('Searches', num(total), '', '', plural(list.length, 'different search', 'different searches').replace('searchs', 'searches')) +
        anFig('No results', sharePct(empty / total * 100), '', '', plural(empty, 'search') .replace('searchs', 'searches') + ' found nothing') + '</div>' +
      '<div class="adm-bars">' + list.map(function (x) {
        return '<div class="adm-bar-row"><span class="adm-bar-name">' + esc(x.q) + '<small>' + (x.noResults ? (x.noResults === x.count ? 'Never found anything' : num(x.noResults) + ' with no results') : 'Found results') + '</small></span>' +
          '<span class="adm-bar-track" aria-hidden="true"><i style="width:' + Math.max(2, x.count / max * 100).toFixed(1) + '%' + (x.noResults === x.count ? ';background:var(--warn, #e0a83a)' : '') + '"></i></span>' +
          '<span class="adm-bar-val">' + num(x.count) + '<small>' + (x.count === 1 ? 'time' : 'times') + '</small></span></div>';
      }).join('') + '</div>' +
      '<p class="adm-an-note">Amber bars are searches that never found anything: products people want that we don\'t sell.</p>';
  }
  // Abandoned carts: carts touched but not bought (each row goes the moment it is bought).
  function renderMktCarts() {
    var figs = $('admCartFigs'), body = $('admAbandonedBody'); if (!body) return;
    var worth = ABANDONED.reduce(function (s, a) { return s + usdToAudAt(a.value, Date.parse(a.date)); }, 0);
    var mailed = ABANDONED.filter(function (a) { return a.recoveryEmailSentAt; }).length, withEmail = ABANDONED.filter(function (a) { return a.email; }).length;
    if (figs) figs.innerHTML = anFig('Open carts', num(ABANDONED.length), '', '', num(withEmail) + ' with an email') +
      anFig('Waiting', fmtA(worth), '', '', 'In carts right now') +
      anFig('Reminders sent', num(mailed), '', '', withEmail ? sharePct(mailed / withEmail * 100) + ' of carts with an email' : '');
    var show = ABANDONED_OPEN ? ABANDONED.slice(0, 50) : ABANDONED.slice(0, 6);
    body.innerHTML = show.map(function (a) {
      var state = a.recoveryEmailSentAt ? 'Reminder sent ' + fmtDate(new Date(a.recoveryEmailSentAt)) : a.email ? 'No reminder yet' : 'No email';
      return '<div class="adm-cust-row"><span class="adm-or-thumb"' + (a.image ? ' style="background-image:url(\'' + esc(cssUrl(window.imgUrl ? window.imgUrl(a.image) : a.image)) + '\')"' : '') + '></span>' +
        '<span class="adm-cust-name"><b title="' + esc(a.title) + '">' + esc(a.title) + '</b><small>' + esc(a.email || 'Guest') + ' · ' + esc(fmtDate(new Date(a.date))) + '</small></span>' +
        '<span class="adm-an-pval">' + fmtA(usdToAudAt(a.value, Date.parse(a.date))) + '<small>' + esc(state) + '</small></span></div>';
    }).join('') || anEmpty('No open carts.');
    var more = $('admAbandonedMore');
    if (more) { more.hidden = ABANDONED.length <= 6; more.textContent = ABANDONED_OPEN ? 'Show fewer' : 'Show all ' + Math.min(ABANDONED.length, 50) + ' carts'; }
  }
  // Hover text for the Marketing pie (Analytics wires its own).
  (function () {
    var panel = $('adm-panel-marketing'); if (!panel) return;
    var tip = document.createElement('div');
    tip.className = 'adm-pc-tip adm-donut-tip'; tip.hidden = true;
    document.body.appendChild(tip);
    panel.addEventListener('mouseover', function (e) {
      var s = e.target.closest && e.target.closest('.adm-donut [data-tip]');
      if (!s) { tip.hidden = true; return; }
      window.__admDonutTip(tip, s);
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
  })();
  /* ---- Social media page ----
     Growing the site through social: each platform's audience over time, a content plan that
     can promote a product, posting cadence against a steady target, the best recent content
     (YouTube long-form and Shorts are told apart by length, Shorts up to 3 minutes), and what
     buyers say brought them (the thank-you page survey). Platforms holds each channel's detail. */
  var SOC_PLATFORMS = [
    { key: 'youtube', label: 'YouTube', color: '#f0555a', perWeek: 1 },
    { key: 'shorts', label: 'YouTube Shorts', color: '#ff8a8e', perWeek: 3 },
    { key: 'tiktok', label: 'TikTok', color: '#45cf8e', perWeek: 3 },
    { key: 'x', label: 'X', color: '#8a8f98', perWeek: 5 },
    { key: 'instagram', label: 'Instagram', color: '#e0559b', perWeek: 3 },
    { key: 'discord', label: 'Discord', color: '#5865F2', perWeek: 2 }
  ];
  function socPf(k) { return SOC_PLATFORMS.filter(function (x) { return x.key === k; })[0] || { key: k, label: k, color: 'var(--fg-3)' }; }
  var SOC_POSTS = [], SOC_TOP = 'all';
  function refreshSocialPosts() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('social_posts').select('id, platform, planned_for, title, product_id, status, posted_at, created_at').order('planned_for', { ascending: true }).limit(1000).then(function (r) {
      if (r.error) { console.error('[admin] social posts:', r.error.message); return; }
      SOC_POSTS = r.data || [];
      if (curPanel === 'social') renderSocial();
    });
  }
  // Every video we can see: YouTube (long-form, or Shorts by length) and TikTok.
  function socVideos() {
    var out = [];
    ((YOUTUBE_STATS && YOUTUBE_STATS.recentVideos) || []).forEach(function (v) {
      out.push({ pf: v.isShort ? 'shorts' : 'youtube', title: v.title, t: Date.parse(v.publishedAt), views: v.views || 0, inter: (v.likes || 0) + (v.comments || 0),
        url: 'https://www.youtube.com/' + (v.isShort ? 'shorts/' : 'watch?v=') + encodeURIComponent(v.id) });
    });
    ((TIKTOK_STATS && TIKTOK_STATS.recentVideos) || []).forEach(function (v) {
      var t = typeof v.postedAt === 'number' ? v.postedAt * 1000 : Date.parse(v.postedAt);
      out.push({ pf: 'tiktok', title: v.title, t: t, views: v.views || 0, inter: (v.likes || 0) + (v.comments || 0) + (v.shares || 0), url: '' });
    });
    return out.filter(function (v) { return isFinite(v.t); });
  }
  function socDayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function socDayLabel(key) { return new Date(key + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }); }
  var socPfDD = makeDropdown($('admSocPfDD'), { placeholder: 'Platform' });
  var socProdDD = makeDropdown($('admSocProdDD'), { placeholder: 'Product (optional)', searchable: true });
  socPfDD.setOptions(SOC_PLATFORMS.map(function (p) { return { value: p.key, label: p.label }; }), '');
  function renderSocial() {
    var w = anWindow(), s = w.start ? w.start.getTime() : -Infinity, e = w.end.getTime(), now = Date.now();
    var ta = totalAudience(), vids = socVideos(), inR = vids.filter(function (v) { return v.t >= s && v.t < e; });
    var byPf = {}; inR.forEach(function (v) { byPf[v.pf] = (byPf[v.pf] || 0) + 1; });
    var views = anSum(inR.map(function (v) { return v.views; }));
    // Survey answers in the range: which ones are social.
    var heard = {}, heardTot = 0;
    CLIENT_EVENT_ROWS.forEach(function (x) { if (x.type !== 'how_heard' || !x.meta || !x.meta.id) return; var t = Date.parse(x.d); if (t < s || t >= e) return; heard[x.meta.id] = (heard[x.meta.id] || 0) + 1; heardTot++; });
    var heardSoc = (heard.youtube || 0) + (heard.tiktok || 0) + (heard.discord || 0);
    var kp = $('admSocKpis');
    if (kp) kp.innerHTML = [
      kpiCell({ label: 'Audience', value: ta.channels.length ? num(ta.total) : '–', delta: ta.delta ? mktDelta(ta.delta) : '', sub: ta.channels.length ? 'Followers and members on ' + plural(ta.channels.length, 'platform') : 'No platform connected' }),
      kpiCell({ label: 'Posts', value: num(inR.length), delta: '', sub: inR.length ? [['youtube', 'long-form'], ['shorts', 'Shorts'], ['tiktok', 'TikTok']].filter(function (x) { return byPf[x[0]]; }).map(function (x) { return num(byPf[x[0]]) + ' ' + x[1]; }).join(' · ') : 'No videos in this range' }),
      kpiCell({ label: 'Views on new posts', value: num(views), delta: '', sub: inR.length ? num(Math.round(views / inR.length)) + ' a post on average' : 'No videos in this range' }),
      kpiCell({ label: 'Buyers from social', value: heardTot ? sharePct(heardSoc / heardTot * 100) : '–', delta: '', sub: heardTot ? num(heardSoc) + ' of ' + plural(heardTot, 'survey answer') : 'No survey answers in this range' })
    ].join('');

    // Audience growth: each platform's followers day by day (the last snapshot carries forward).
    var gbox = $('admSocGrowth');
    if (gbox) {
      var chans = ta.channels.filter(function (c) { return (c.history || []).length; });
      if (!chans.length) { gbox.__chart = null; gbox.innerHTML = anEmpty('Connect a platform to see its growth.'); }
      else {
        var first = Infinity;
        chans.forEach(function (c) { c.history.forEach(function (r) { var t = Date.parse(r.snapshot_date + 'T00:00:00'); if (t < first) first = t; }); });
        var d0 = new Date(w.start ? Math.max(w.start.getTime(), first) : first); d0.setHours(0, 0, 0, 0);
        var days = [];
        for (var d = new Date(d0); d.getTime() <= now; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) days.push(d);
        var buckets = days.map(function (x) { return { start: x, end: new Date(x.getFullYear(), x.getMonth(), x.getDate() + 1), short: x.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }), long: x.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) }; });
        var series = chans.map(function (c) {
          var hist = c.history.slice().sort(function (a, b) { return a.snapshot_date < b.snapshot_date ? -1 : 1; }), j = 0, last = null;
          var tot = days.map(function (x) { var k = socDayKey(x); while (j < hist.length && hist[j].snapshot_date <= k) { if (hist[j].followers != null) last = Number(hist[j].followers); j++; } return last; });
          // Followers gained since the first day shown, so platforms of any size show their growth.
          var base = null; tot.forEach(function (v) { if (base == null && v != null) base = v; });
          var data = tot.map(function (v) { return v == null || base == null ? 0 : v - base; });
          return { key: c.key, label: c.name, color: c.color, data: data, tot: tot, total: anSum(data) };
        });
        gbox.__chart = { buckets: buckets, step: Math.max(1, Math.ceil(buckets.length / 8)), complete: true, intTicks: true, aria: 'Followers gained on each platform over time',
          axis: function (t) { return axisNum(t); }, series: series,
          tip: function (i) { return series.map(function (x) { return '<div style="--pf:' + x.color + '"><i></i>' + esc(x.label) + '<b>' + (x.data[i] >= 0 ? '+' : '') + num(x.data[i]) + ' <small>' + (x.tot[i] != null ? num(x.tot[i]) : '–') + ' total</small></b></div>'; }).join(''); } };
        drawPlatChart(gbox);
      }
    }

    // Content plan: what is coming up (overdue first), with the product each post promotes.
    var plan = $('admSocPlan');
    if (plan) {
      var prods = allProducts(), byId = {};
      prods.forEach(function (p) { byId[p.dbId] = p; });
      socProdDD.setOptions([{ value: '', label: 'No product' }].concat(prods.filter(function (p) { return p.visible; }).map(function (p) { return { value: p.dbId, label: p.title }; })), socProdDD.getValue() || '');
      var today = socDayKey(new Date());
      var open = SOC_POSTS.filter(function (p) { return p.status === 'planned'; });
      var postedN = SOC_POSTS.filter(function (p) { var t = Date.parse(p.posted_at || p.planned_for); return p.status === 'posted' && t >= s && t < e; }).length;
      plan.innerHTML = (open.length ? '<ul class="adm-soc-plan">' + open.slice(0, 40).map(function (p) {
        var pf = socPf(p.platform), pr = p.product_id ? byId[p.product_id] : null, late = p.planned_for < today;
        return '<li class="adm-soc-post' + (late ? ' is-late' : '') + (p.planned_for === today ? ' is-today' : '') + '" data-id="' + esc(p.id) + '">' +
          '<span class="adm-soc-date">' + (p.planned_for === today ? 'Today' : esc(socDayLabel(p.planned_for))) + (late ? '<small>Overdue</small>' : '') + '</span>' +
          '<span class="adm-soc-main"><b title="' + esc(p.title) + '">' + esc(p.title) + '</b><small><i style="background:' + pf.color + '"></i>' + esc(pf.label) + (pr ? ' · promotes ' + esc(pr.title) : '') + '</small></span>' +
          '<span class="adm-soc-act"><button type="button" class="adm-mp-done" data-soc="posted">Posted</button>' +
          '<button type="button" class="adm-mp-del" data-soc="delete" title="Delete" aria-label="Delete">' + ADM_ICON_TRASH + '</button></span></li>';
      }).join('') + '</ul>' : anEmpty('Nothing planned. Add the next post above.')) +
        '<p class="adm-soc-note">' + plural(postedN, 'planned post') + ' marked posted in this range.</p>';
    }

    // Posting cadence: posts in the last 4 weeks against a steady weekly target.
    var cad = $('admSocCadence');
    if (cad) {
      var lastT = {}, n28 = {};
      vids.forEach(function (v) { if (!lastT[v.pf] || v.t > lastT[v.pf]) lastT[v.pf] = v.t; if (v.t >= now - 28 * DAY_MS) n28[v.pf] = (n28[v.pf] || 0) + 1; });
      if (X_STATS && X_STATS.configured && X_STATS.latestPostAt) lastT.x = Math.max(lastT.x || 0, Date.parse(X_STATS.latestPostAt));
      // Platforms we cannot read posts from count the plan's posts marked posted.
      SOC_POSTS.forEach(function (p) {
        if (p.status !== 'posted' || ['x', 'instagram', 'discord'].indexOf(p.platform) < 0) return;
        var t = Date.parse(p.posted_at || p.planned_for);
        if (!lastT[p.platform] || t > lastT[p.platform]) lastT[p.platform] = t;
        if (t >= now - 28 * DAY_MS) n28[p.platform] = (n28[p.platform] || 0) + 1;
      });
      cad.innerHTML = '<div class="adm-bars">' + SOC_PLATFORMS.map(function (p) {
        var want = p.perWeek * 4, have = n28[p.key] || 0, ago = lastT[p.key] ? Math.floor((now - lastT[p.key]) / DAY_MS) : null;
        return '<div class="adm-bar-row"><span class="adm-bar-name">' + esc(p.label) + '<small>' + (ago == null ? 'No posts seen yet' : ago === 0 ? 'Posted today' : 'Last post ' + plural(ago, 'day') + ' ago') + '</small></span>' +
          '<span class="adm-bar-track" aria-hidden="true"><i style="width:' + (have ? Math.max(2, Math.min(100, have / want * 100)) : 0).toFixed(1) + '%;background:' + p.color + '"></i></span>' +
          '<span class="adm-bar-val">' + num(have) + ' of ' + num(want) + '<small>aim for ' + p.perWeek + ' a week</small></span></div>';
      }).join('') + '</div>';
    }

    // Top content in the range, by views.
    var top = $('admSocTop');
    if (top) {
      document.querySelectorAll('#admSocTopSeg [data-soc-top]').forEach(function (b) { var on = b.getAttribute('data-soc-top') === SOC_TOP; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
      var list = inR.filter(function (v) { return SOC_TOP === 'all' || v.pf === SOC_TOP; }).sort(function (a, b) { return b.views - a.views; }).slice(0, 10);
      top.innerHTML = list.length ? '<div class="adm-an-list">' + list.map(function (v, i) {
        var pf = socPf(v.pf), er = v.views ? v.inter / v.views * 100 : 0;
        var name = v.url ? '<a href="' + esc(safeHref(v.url)) + '" target="_blank" rel="noopener" title="' + esc(v.title) + '">' + esc(v.title || 'Untitled') + '</a>' : '<b title="' + esc(v.title) + '">' + esc(v.title || 'Untitled') + '</b>';
        return '<div class="adm-soc-vid"><span class="adm-an-rank">' + (i + 1) + '</span><span class="adm-soc-main">' + name +
          '<small><i style="background:' + pf.color + '"></i>' + esc(pf.label) + ' · ' + esc(new Date(v.t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })) + '</small></span>' +
          '<span class="adm-soc-num">' + num(v.views) + '<small>views</small></span><span class="adm-soc-num">' + pct(er) + '<small>engagement</small></span></div>';
      }).join('') + '</div>' : anEmpty(vids.length ? 'No videos in this range.' : 'Connect YouTube or TikTok to see your videos.');
    }

    // Platforms: each channel's own stats (moved from Marketing).
    if ($('admMktChannels')) setHtmlPreservingCollapse($('admMktChannels'), MKT_CHANNELS.map(channelRow).join(''));

    // Social to the site: what buyers answered on the thank-you page.
    var site = $('admSocSite');
    if (site) {
      var LABELS = { youtube: 'YouTube', tiktok: 'TikTok', discord: 'Discord', friend: 'A friend', search: 'Google / search', roblox: 'In a Roblox game', other: 'Somewhere else', x: 'X' };
      var SOCIAL = { youtube: '#f0555a', tiktok: '#45cf8e', discord: '#5865F2' };
      var keys = Object.keys(heard).sort(function (a, b) { return heard[b] - heard[a]; }), mx = Math.max.apply(null, keys.map(function (k) { return heard[k]; }).concat([1]));
      site.innerHTML = (heardTot ? '<div class="adm-bars">' + keys.map(function (k) {
        return '<div class="adm-bar-row"><span class="adm-bar-name">' + esc(LABELS[k] || k) + '<small>' + (SOCIAL[k] ? 'Social' : 'Other') + '</small></span>' +
          '<span class="adm-bar-track" aria-hidden="true"><i style="width:' + Math.max(2, heard[k] / mx * 100).toFixed(1) + '%' + (SOCIAL[k] ? ';background:' + SOCIAL[k] : ';opacity:.45') + '"></i></span>' +
          '<span class="adm-bar-val">' + plural(heard[k], 'buyer') + '<small>' + sharePct(heard[k] / heardTot * 100) + ' of answers</small></span></div>';
      }).join('') + '</div>' : anEmpty('No survey answers in this range.')) +
        '<p class="adm-soc-note">Put a campaign link (Marketing, Campaign links) in each post to count its visits and sales.</p>';
    }
  }
  wirePlatChart($('admSocGrowth'));
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#admSocTopSeg [data-soc-top]');
    if (b) { SOC_TOP = b.getAttribute('data-soc-top'); renderSocial(); }
  });
  var socAdd = $('admSocAdd');
  if (socAdd) {
    var socDate = $('admSocDate'); if (socDate && !socDate.value) socDate.value = socDayKey(new Date());
    socAdd.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!can('admin')) return;
      var pf = socPfDD.getValue(), date = $('admSocDate').value, title = $('admSocTitle').value.trim(), pid = socProdDD.getValue() || null;
      if (!pf || !date || !title) { admToast('Pick a platform and a date, and write the post', false); return; }
      window.coldSupabase.from('social_posts').insert({ platform: pf, planned_for: date, title: title, product_id: pid, created_by: ADMIN.id }).then(function (r) {
        if (r.error) { admToast('Could not add the post', false); return; }
        $('admSocTitle').value = '';
        admToast('Added to the plan', true);
        logAudit('Social media: planned "' + title + '" on ' + socPf(pf).label + ' for ' + date);
        return refreshSocialPosts();
      });
    });
  }
  var socPlanBox = $('admSocPlan');
  if (socPlanBox) socPlanBox.addEventListener('click', function (e) {
    var b = e.target.closest('[data-soc]'); if (!b || !can('admin')) return;
    var li = b.closest('[data-id]'), id = li && li.getAttribute('data-id'), act = b.getAttribute('data-soc');
    var post = SOC_POSTS.filter(function (p) { return p.id === id; })[0]; if (!post) return;
    b.disabled = true;
    var op = act === 'delete' ? window.coldSupabase.from('social_posts').delete().eq('id', id)
      : window.coldSupabase.from('social_posts').update({ status: 'posted', posted_at: new Date().toISOString() }).eq('id', id);
    op.then(function (r) {
      if (r.error) { b.disabled = false; admToast('Could not update the post', false); return; }
      logAudit('Social media: ' + (act === 'delete' ? 'deleted' : 'posted') + ' "' + post.title + '" on ' + socPf(post.platform).label);
      return refreshSocialPosts();
    });
  });

  function renderMarketing() {
    var sales = REFERRALS.reduce(function (s, r) { return s + r.sales; }, 0);
    var owed = REFERRALS.reduce(function (s, r) { return s + (r.earnedUSD - r.paidUSD); }, 0);

    if ($('admMktStats')) {
      var carts = cartsIn(RANGE_DAYS ? rangeStart() : null, new Date(Date.now() + 60000));
      // Where buyers found us (survey) and searches that found nothing, over the range.
      var heard = howHeard(), heardTot = anSum(heard.map(function (r) { return r.count; }));
      var start = RANGE_DAYS ? rangeStart() : new Date(0), sTot = 0, sEmpty = 0;
      CLIENT_EVENT_ROWS.forEach(function (e) { if (e.type !== 'search' || !e.meta || !e.meta.q || new Date(e.d) < start) return; sTot++; if (e.meta.results === 0) sEmpty++; });
      var missing = topSearches(10).filter(function (x) { return x.noResults && x.noResults === x.count; })[0];
      $('admMktStats').innerHTML = [
        kpiCell({ label: 'Abandoned carts', value: num(carts.n), delta: '', sub: carts.n ? fmtA(carts.aud) + ' left in carts' : 'No carts left in this range' }),
        kpiCell({ label: 'Referral sales', value: num(sales), delta: '', sub: owed > 0.005 ? 'US$' + owed.toFixed(2) + ' owed to referrers' : 'Nothing owed' }),
        kpiCell({ label: 'Buyers found us through', value: heardTot ? esc(heard[0].label) : '–', delta: '',
          sub: heardTot ? sharePct(heard[0].count / heardTot * 100) + ' of ' + plural(heardTot, 'answer') : 'No survey answers in this range' }),
        kpiCell({ label: 'Searches that found nothing', value: sTot ? sharePct(sEmpty / sTot * 100) : '–', delta: '',
          sub: sTot ? (missing ? 'Most wanted: "' + esc(missing.q) + '"' : num(sEmpty) + ' of ' + num(sTot) + ' searches') : 'No searches in this range' })
      ].join('');
    }



    renderCampaigns();

    if ($('admAdbloxStats')) {
      var adMsg = $('admAdbloxMsg');
      if (ADBLOX_STATS) {
        if (adMsg) adMsg.textContent = '';
        var s = ADBLOX_STATS.sent;
        // Auto-refreshing every 10s means most ticks change nothing - only
        // flash the tiles whose number actually moved since the last
        // render, not all four every time regardless.
        var adNow = { today: s ? s.today : 0, last7d: s ? s.last_7d : 0, last30d: s ? s.last_30d : 0, allTime: s ? s.all_time : 0 };
        var adPrev = ADBLOX_STAT_PREV;
        $('admAdbloxStats').innerHTML = adNow.allTime ? [
          anFig('Sent today', num(adNow.today), '', '', s ? num(s.yesterday) + ' yesterday' : ''),
          anFig('Last 7 days', num(adNow.last7d), '', '', ''),
          anFig('Last 30 days', num(adNow.last30d), '', '', ''),
          anFig('All time', num(adNow.allTime), '', '', '')
        ].join('') : '<p class="adm-mkt-line">No ads sent yet.</p>';
        ADBLOX_STAT_PREV = adNow;
      } else {
        $('admAdbloxStats').innerHTML = '';
        if (adMsg) adMsg.textContent = ADBLOX_ERROR || 'Loading…';
      }
    }

    if ($('admAdbloxServersBody')) {
      var srvWrap = $('admAdbloxServersBody').closest('.adm-po-wrap'), srvHead = srvWrap && srvWrap.previousElementSibling;
      if (srvWrap) srvWrap.hidden = !ADBLOX_SERVERS.length;
      if (srvHead && srvHead.classList.contains('adm-mkt-h3')) srvHead.hidden = !ADBLOX_SERVERS.length;
      var serversSorted = ADBLOX_SERVERS.slice().sort(function (a, b) { return (b.sent || 0) - (a.sent || 0); });
      $('admAdbloxServersBody').innerHTML = serversSorted.map(function (sv) {
        return '<tr><td>' +
          (sv.guild_icon_url ? '<span style="background-image:url(\'' + esc(cssUrl(sv.guild_icon_url)) + '\');background-size:cover;width:20px;height:20px;border-radius:50%;display:inline-block;vertical-align:middle;margin-right:8px;"></span>' : '') +
          esc(sv.guild_name || sv.guild_id) + '</td>' +
          '<td>' + (sv.sent || 0).toLocaleString('en-US') + '</td>' +
          '<td>' + (sv.failed ? esc(sv.failed) : '0') + '</td>' +
          '<td>' + (sv.last_sent_at ? fmtDateTime(parseAdbloxUtc(sv.last_sent_at)) : '–') + '</td></tr>';
      }).join('') || '<tr><td colspan="4" class="adm-empty">No server activity yet.</td></tr>';
    }

    if ($('admAdbloxLogsBody')) {
      $('admAdbloxLogsBody').innerHTML = ADBLOX_LOGS.map(function (lg) {
        var status = lg.status === 'sent' ? '<span class="dt-badge ok">Sent</span>' : lg.status === 'failed' ? '<span class="dt-badge err">Failed</span>' : '<span class="dt-badge warn">' + esc(lg.status) + '</span>';
        return '<tr><td>' + (lg.sent_at ? fmtDateTime(parseAdbloxUtc(lg.sent_at)) : '–') + '</td>' +
          '<td>' + esc(lg.ad_title || '') + '</td>' +
          '<td>' + esc(lg.guild_name || lg.guild_id || '') + '</td>' +
          '<td>' + esc(lg.channel_name || lg.channel_id || '') + '</td>' +
          '<td>' + status + (lg.error_message ? ' <span class="adm-sub" title="' + esc(lg.error_message) + '">⚠</span>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="5" class="adm-empty">No activity yet.</td></tr>';
      var loadMoreBtn = $('admAdbloxLoadMore');
      if (loadMoreBtn) loadMoreBtn.hidden = !ADBLOX_NEXT_CURSOR;
    }

    renderEmailMarketing();
    renderAutomations();
    renderMktHeard();
    renderMktSources();
    renderMktSearches();
    renderMktCarts();

    if ($('admReferralBody')) {
      $('admReferralBody').innerHTML = REFERRALS.map(function (r) {
        return '<tr><td class="dt-mono">' + esc(r.code) + '</td><td>' + esc(r.owner) + '</td><td>' + r.sales + '</td><td>' + fmtA(usdToAud(r.earnedUSD)) + (r.earnedRobux ? '<span class="adm-rbx"> | ' + robuxRaw(r.earnedRobux) + '</span>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="4" class="adm-empty">No referral codes yet.</td></tr>';
      if ($('admAffiliateOwed')) $('admAffiliateOwed').textContent = fmtA(usdToAud(owed)) + ' | ' + robuxRaw(Math.max(0, REFERRALS.reduce(function (s, r) { return s + r.earnedRobux - r.paidRobux; }, 0)));
      renderPayouts();
    }
  }

  /* ================================================================
     EMAIL MARKETING (part of the Marketing panel)
     ================================================================ */
  var EMAIL_STATS = { total: 0, optedIn: 0, unsubscribed: 0, allAccounts: 0 };
  var EMAIL_CAMPAIGNS = [];
  var EMAIL_RECIPIENTS = []; // consented addresses only: { email, username, status, joined, provider, optInSource, optInAt, unsubscribed }
  var EMAIL_CONFIGURED = null; // null = not checked yet
  var EMAIL_CAN_ANNOUNCE = false; // caller is whitelisted to send announcements
  var SYNTH_EMAIL_RE = /@roblox\.coldd\.internal$/i;

  var MARKETING_OPTINS = []; // [{ email, source, subscribed_at, discount_code, unsubscribed_at }]
  function refreshMarketingOptins() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('marketing_optins')
      .select('email, source, subscribed_at, discount_code, unsubscribed_at').limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load marketing opt-ins:', res.error.message); return; }
      MARKETING_OPTINS = (res.data || []).filter(function (r) { return r.email; });
    });
  }
  function refreshEmailStats() {
    if (!window.coldSupabase) return Promise.resolve();
    // The email list is the marketing CONSENT ledger - marketing_optins
    // (checkout box / discount popup / signup form) plus any account whose
    // Notifications > promotions toggle is on. Non-consented accounts and
    // synthetic Roblox logins are not part of it. profiles is loaded only
    // to enrich each consented address with account facts (name, provider,
    // ban state) and to fold in toggle-based opt-ins.
    return refreshMarketingOptins().then(function () {
    return window.coldSupabase.from('profiles')
      .select('id, email, username, marketing_unsubscribed, banned, created_at, discord_id, roblox_id, notification_prefs')
      .limit(20000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load subscriber stats:', res.error.message); return; }
      var profiles = (res.data || []).filter(function (r) { return r.email; });
      var byEmail = {};
      profiles.forEach(function (r) { byEmail[r.email.toLowerCase()] = r; });
      EMAIL_STATS.allAccounts = profiles.filter(function (r) { return !SYNTH_EMAIL_RE.test(r.email); }).length;

      // Start from the opt-in rows, keyed by lowercased email.
      var merged = {};
      MARKETING_OPTINS.forEach(function (o) {
        var lc = o.email.toLowerCase();
        if (SYNTH_EMAIL_RE.test(lc)) return;
        merged[lc] = { email: o.email, optInSource: o.source || 'unknown', optInAt: o.subscribed_at || null, unsubscribed: !!o.unsubscribed_at };
      });
      // Fold in accounts opted in via the promotions toggle only.
      profiles.forEach(function (r) {
        var lc = r.email.toLowerCase();
        if (SYNTH_EMAIL_RE.test(lc)) return;
        var promos = !!(r.notification_prefs && r.notification_prefs.promotions);
        if (!promos || merged[lc]) return;
        merged[lc] = { email: r.email, optInSource: 'account settings', optInAt: null, unsubscribed: !!r.marketing_unsubscribed };
      });

      EMAIL_RECIPIENTS = Object.keys(merged).map(function (lc) {
        var m = merged[lc];
        var p = byEmail[lc] || null;
        var unsub = m.unsubscribed || !!(p && p.marketing_unsubscribed);
        var banned = !!(p && p.banned);
        return {
          email: m.email,
          username: p ? (p.username || null) : null,
          provider: p ? (p.roblox_id ? 'Roblox' : p.discord_id ? 'Discord' : 'Email / Google') : 'Guest (no account)',
          optInSource: m.optInSource,
          optInAt: m.optInAt,
          joined: p ? (p.created_at || null) : (m.optInAt || null),
          unsubscribed: unsub,
          status: banned ? 'banned' : unsub ? 'unsubscribed' : 'optedin'
        };
      }).sort(function (a, b) { return (b.optInAt || b.joined || '').localeCompare(a.optInAt || a.joined || ''); });

      EMAIL_STATS.total = EMAIL_RECIPIENTS.length;
      EMAIL_STATS.optedIn = EMAIL_RECIPIENTS.filter(function (r) { return r.status === 'optedin'; }).length;
      EMAIL_STATS.unsubscribed = EMAIL_RECIPIENTS.filter(function (r) { return r.unsubscribed; }).length;
      if (curPanel === 'marketing') renderEmailMarketing();
    });
    });
  }
  // Every address in this list is a real marketing opt-in - the popout
  // just shows where/when it came from and whether it was later withdrawn.
  function emailConsentInfo(r) {
    var lines = [];
    lines.push(['Account', (r.username || (r.provider === 'Guest (no account)' ? 'Guest checkout / popup - no account' : '–'))]);
    if (r.joined) lines.push(['Signed up', fmtDateTime(new Date(r.joined)) + ' · via ' + r.provider]);
    lines.push(['Opted in', (r.optInAt ? fmtDateTime(new Date(r.optInAt)) + ' · ' : '') + 'via ' + (r.optInSource || 'unknown') +
      (r.unsubscribed ? ' (later unsubscribed)' : '')]);
    lines.push(['Consent basis', 'Explicit marketing opt-in.' + (r.unsubscribed ? ' Withdrawn - excluded from all marketing sends.' : ' Receives marketing and discount emails.')]);
    lines.push(['Marketing status', r.status === 'optedin' ? 'Opted in'
      : r.status === 'unsubscribed' ? 'Unsubscribed'
      : 'Banned (excluded)']);
    return lines;
  }
  // Per-recipient campaign history from email_events (Resend webhook).
  function emailEventsFor(email) {
    var lc = String(email || '').toLowerCase();
    var mine = EMAIL_EVENT_ROWS.filter(function (e) { return (e.recipient || '').toLowerCase() === lc; });
    var totals = { sent: 0, delivered: 0, opened: 0, clicked: 0, bounced: 0, complained: 0 };
    var byCampaign = {};
    mine.forEach(function (e) {
      var t = (e.type || '').replace('email.', '');
      if (totals[t] != null) totals[t]++;
      var k = e.campaign_id || '_none';
      if (!byCampaign[k]) byCampaign[k] = { campaignId: e.campaign_id, first: e.occurred_at, types: {} };
      byCampaign[k].types[t] = e.occurred_at;
      if (e.occurred_at < byCampaign[k].first) byCampaign[k].first = e.occurred_at;
    });
    var campaigns = Object.keys(byCampaign).map(function (k) {
      var c = byCampaign[k];
      var meta = EMAIL_CAMPAIGNS.filter(function (x) { return x.id === c.campaignId; })[0];
      return {
        subject: meta ? meta.subject : (c.campaignId ? 'Campaign ' + String(c.campaignId).slice(0, 8) : 'Lifecycle / automated email'),
        sentAt: c.types.sent || c.types.delivered || c.first,
        delivered: !!c.types.delivered,
        opened: c.types.opened || null,
        clicked: c.types.clicked || null,
        bounced: !!c.types.bounced
      };
    }).sort(function (a, b) { return (b.sentAt || '').localeCompare(a.sentAt || ''); });
    var openRate = totals.delivered ? totals.opened / totals.delivered * 100 : null;
    var clickRate = totals.delivered ? totals.clicked / totals.delivered * 100 : null;
    return { totals: totals, openRate: openRate, clickRate: clickRate, campaigns: campaigns, any: mine.length > 0 };
  }
  function refreshEmailCampaigns() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('email_campaigns').select('*').order('created_at', { ascending: false }).limit(200).then(function (res) {
      if (res.error) { console.error('[admin] failed to load campaigns:', res.error.message); return; }
      EMAIL_CAMPAIGNS = res.data || [];
      if (curPanel === 'marketing') renderEmailMarketing();
    });
  }
  // Resend delivery events (public.email_events, written by resend-webhook).
  // Grouped per campaign for open/click rates, kept raw for the
  // revenue-attribution window.
  var EMAIL_EVENTS_BY_CAMPAIGN = {};
  var EMAIL_EVENT_ROWS = [];
  function refreshEmailEvents() {
    if (!window.coldSupabase) return Promise.resolve();
    var cutoff = daysAgo(180).toISOString();
    return window.coldSupabase.from('email_events').select('type, recipient, campaign_id, occurred_at').gte('occurred_at', cutoff).limit(50000).then(function (res) {
      if (res.error) { console.error('[admin] failed to load email events:', res.error.message); return; }
      EMAIL_EVENT_ROWS = res.data || [];
      var by = {};
      EMAIL_EVENT_ROWS.forEach(function (e) {
        var k = e.campaign_id || '_none';
        if (!by[k]) by[k] = { sent: 0, delivered: 0, opened: 0, clicked: 0, bounced: 0, complained: 0, openers: {}, clickers: {} };
        var r = (e.recipient || '').toLowerCase();
        if (e.type === 'email.sent') by[k].sent++;
        else if (e.type === 'email.delivered') by[k].delivered++;
        else if (e.type === 'email.opened') { by[k].opened++; if (r) by[k].openers[r] = true; }
        else if (e.type === 'email.clicked') { by[k].clicked++; if (r) by[k].clickers[r] = true; }
        else if (e.type === 'email.bounced') by[k].bounced++;
        else if (e.type === 'email.complained') by[k].complained++;
      });
      EMAIL_EVENTS_BY_CAMPAIGN = by;
      if (curPanel === 'marketing') renderEmailMarketing();
    });
  }
  // Completed orders in range whose buyer received a marketing email in the
  // 7 days before the order. A directional attribution, not a hard claim -
  // last-touch-ish within a window.
  function emailAttributedRevenue() {
    var byRcpt = {};
    EMAIL_EVENT_ROWS.forEach(function (e) {
      if ((e.type !== 'email.delivered' && e.type !== 'email.sent') || !e.recipient) return;
      var r = e.recipient.toLowerCase();
      (byRcpt[r] = byRcpt[r] || []).push(new Date(e.occurred_at).getTime());
    });
    var WIN = 7 * 86400000, rev = 0, count = 0;
    completedInRange().forEach(function (o) {
      if (!o.userEmail) return;
      var sends = byRcpt[o.userEmail.toLowerCase()];
      if (!sends) return;
      var ot = new Date(o.date).getTime();
      if (sends.some(function (t) { return t <= ot && ot - t <= WIN; })) { rev += Number(o.total) || 0; count++; }
    });
    return { usd: rev, count: count };
  }
  function refreshEmailConfigStatus() {
    return invokeAdminFn('admin-send-campaign', { action: 'status' }, '').then(function (data) {
      EMAIL_CONFIGURED = !!data.configured;
      EMAIL_CAN_ANNOUNCE = !!data.canAnnounce;
      var aw = $('admCampaignAudienceWrap');
      if (aw) aw.hidden = !EMAIL_CAN_ANNOUNCE;
      if (curPanel === 'marketing') renderEmailMarketing();
    }).catch(function () { EMAIL_CONFIGURED = null; });
  }

  // Minimal formatting for campaign bodies: blank line = new paragraph,
  // **bold**. Anything richer would need a real editor, which this doesn't
  // have yet - this covers the actual shape of a newsletter/announcement.
  function simpleMarkdownToHtml(text) {
    var paras = String(text || '').replace(/\r\n/g, '\n').split(/\n{2,}/);
    return paras.map(function (p) {
      var line = esc(p.trim()).replace(/\n/g, '<br>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      return line ? '<p style="margin:0 0 16px;">' + line + '</p>' : '';
    }).join('');
  }

  function renderEmailMarketing() {
    var warnEl = $('admEmailConfigWarning');
    if (warnEl) {
      warnEl.innerHTML = EMAIL_CONFIGURED === false
        ? '<div class="dt-badge err" style="display:inline-block;margin-bottom:14px;">Email sending is not configured - set the RESEND_API_KEY secret to enable sends.</div>'
        : '';
    }

    if ($('admEmailStats')) {
      var att = emailAttributedRevenue();
      var er = emailRates();
      var sentAny = EMAIL_CAMPAIGNS.some(function (c) { return c.status === 'sent' || c.status === 'sending' || (c.sent_count || 0) > 0; });
      if ($('admEmailSentHead')) $('admEmailSentHead').hidden = !EMAIL_CAMPAIGNS.length;
      if ($('admEmailSentWrap')) $('admEmailSentWrap').hidden = !EMAIL_CAMPAIGNS.length;
      if (!sentAny) $('admEmailStats').innerHTML = '<p class="adm-mkt-line">No campaigns sent yet. ' + plural(EMAIL_STATS.optedIn, 'subscriber') + ' opted in, out of ' + plural(EMAIL_STATS.allAccounts, 'account') + '.</p>';
      else $('admEmailStats').innerHTML = [
        anFig('Subscribers', num(EMAIL_STATS.optedIn), '', '', num(EMAIL_STATS.unsubscribed) + ' unsubscribed, ' + num(EMAIL_STATS.allAccounts) + ' accounts in all'),
        anFig('Opened', er ? sharePct(er.open) : '–', '', '', er ? 'Across ' + plural(er.n, 'campaign') : 'No tracked sends yet'),
        anFig('Clicked', er ? sharePct(er.click) : '–', '', '', er ? 'Of delivered emails' : ''),
        anFig('Sales from email', fmtA(usdToAud(att.usd)), '', '', plural(att.count, 'order') + ' within 7 days of a send')
      ].join('');
    }

    renderEmailList();

    // NB: id is admEmailCampaignsBody, not admCampaignsBody - the Campaigns
    // (trackable links) card higher up the same panel already owns that id,
    // and getElementById returning the first match meant these rows used to
    // land in the wrong table.
    var body = $('admEmailCampaignsBody');
    if (body) {
      body.innerHTML = EMAIL_CAMPAIGNS.map(function (c) {
        var status = c.status === 'sent' ? '<span class="dt-badge ok">Sent</span>' : c.status === 'failed' ? '<span class="dt-badge err">Failed</span>' : c.status === 'sending' ? '<span class="dt-badge warn">Sending</span>' : '<span class="dt-badge">Draft</span>';
        var ev = EMAIL_EVENTS_BY_CAMPAIGN[c.id];
        var base = ev ? (ev.delivered || ev.sent || c.sent_count || 0) : (c.sent_count || 0);
        function rate(users) {
          if (!ev || !base) return '<span class="adm-sub"> - </span>';
          var n = Object.keys(users).length;
          return pct(n / base * 100) + ' <span class="adm-sub">(' + n + ')</span>';
        }
        return '<tr><td>' + fmtDateTime(new Date(c.created_at)) + '</td><td>' + esc(c.subject) + '</td><td>' + status + '</td><td>' + (c.sent_count || 0) + ' / ' + (c.recipient_count || 0) + '</td><td>' + (c.failed_count || 0) + '</td><td>' + rate(ev ? ev.openers : {}) + '</td><td>' + rate(ev ? ev.clickers : {}) + '</td></tr>';
      }).join('') || '<tr><td colspan="7" class="adm-empty">No campaigns sent yet.</td></tr>';
    }
  }

  var EMAIL_LIST_CAP = 500; // render ceiling; search still spans the whole list
  function emailListFiltered() {
    var q = ($('admEmailListSearch') && $('admEmailListSearch').value || '').trim().toLowerCase();
    if (!q) return EMAIL_RECIPIENTS;
    return EMAIL_RECIPIENTS.filter(function (r) { return r.email.toLowerCase().indexOf(q) !== -1; });
  }
  function renderEmailList() {
    var body = $('admEmailListBody');
    if (!body) return;
    var badge = {
      optedin: '<span class="dt-badge ok">Opted in</span>',
      unsubscribed: '<span class="dt-badge">Unsubscribed</span>',
      banned: '<span class="dt-badge err">Banned</span>'
    };
    var rows = emailListFiltered();
    var shown = rows.slice(0, EMAIL_LIST_CAP);
    body.innerHTML = shown.map(function (r) {
      return '<tr><td><button type="button" class="adm-email-info" data-email="' + esc(r.email) + '" title="Consent &amp; email history">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>' +
        '</button><span class="adm-email-addr">' + esc(r.email) + '</span></td>' +
        '<td>' + (badge[r.status] || '') + '</td><td>' +
        (r.joined ? fmtDate(new Date(r.joined)) : '–') + '</td></tr>';
    }).join('') || '<tr><td colspan="3" class="adm-empty">No matching addresses.</td></tr>';
    var note = $('admEmailListNote');
    if (note) {
      var base = EMAIL_STATS.optedIn.toLocaleString('en-US') + ' opted in' +
        (EMAIL_STATS.unsubscribed ? ' · ' + EMAIL_STATS.unsubscribed.toLocaleString('en-US') + ' later unsubscribed' : '') +
        '. Consented addresses only - non-opted-in accounts and Roblox logins are not shown.';
      note.textContent = rows.length > shown.length
        ? 'Showing first ' + shown.length + ' of ' + rows.length.toLocaleString('en-US') + ' matches - narrow the search to see the rest. ' + base
        : base;
    }
  }

  // Per-address consent + email-history popout.
  function openEmailInfo(email) {
    var r = EMAIL_RECIPIENTS.filter(function (x) { return x.email === email; })[0];
    if (!r) return;
    var ov = $('admEmailInfoOverlay'); if (!ov) return;
    $('admEmailInfoTitle').textContent = r.email;
    var stLabel = { optedin: 'Opted in', unsubscribed: 'Unsubscribed', banned: 'Banned' }[r.status] || r.status;
    $('admEmailInfoSub').innerHTML = (r.username ? esc(r.username) + ' · ' : '') + esc(r.provider) +
      ' · <span class="dt-badge ' + (r.status === 'optedin' ? 'ok' : r.status === 'banned' ? 'err' : '') + '">' + esc(stLabel) + '</span>';

    $('admEmailInfoConsent').innerHTML = emailConsentInfo(r).map(function (row) {
      return '<div class="adm-kv"><span>' + esc(row[0]) + '</span><span>' + esc(row[1]) + '</span></div>';
    }).join('');

    var ev = emailEventsFor(r.email);
    var t = ev.totals;
    if (!ev.any) {
      $('admEmailInfoStats').innerHTML = '<p class="adm-sub" style="margin:0;">No campaign emails have been sent to this address yet' +
        (EMAIL_EVENT_ROWS.length ? '.' : ' (delivery tracking starts once the Resend webhook is connected).') + '</p>';
      $('admEmailInfoHistory').innerHTML = '';
    } else {
      $('admEmailInfoStats').innerHTML = statGrid([
        statTile('Sent', num(t.sent || t.delivered), null, ''),
        statTile('Delivered', num(t.delivered), t.bounced ? num(t.bounced) + ' bounced' : null, ''),
        statTile('Opened', num(t.opened), ev.openRate != null ? pct(ev.openRate) + ' rate' : null, ''),
        statTile('Clicked', num(t.clicked), ev.clickRate != null ? pct(ev.clickRate) + ' rate' : null, ''),
        statTile('Marked spam', num(t.complained), null, '')
      ]);
      $('admEmailInfoHistory').innerHTML = '<div class="adm-mini-head">Emails sent to this address</div>' +
        ev.campaigns.map(function (c) {
          var chips = [];
          if (c.bounced) chips.push('<span class="dt-badge err">Bounced</span>');
          else if (c.delivered) chips.push('<span class="dt-badge ok">Delivered</span>');
          if (c.opened) chips.push('<span class="dt-badge">Opened</span>');
          if (c.clicked) chips.push('<span class="dt-badge">Clicked</span>');
          return '<details class="adm-collapse" data-collapse-key="em-' + esc(c.subject) + '" style="border:1px solid var(--hairline);border-radius:10px;padding:12px 14px;margin-top:8px;">' +
            '<summary style="display:flex;justify-content:space-between;gap:12px;align-items:center;cursor:pointer;list-style:none;">' +
              '<span>' + esc(c.subject) + '</span>' +
              '<span class="adm-sub" style="flex:0 0 auto;">' + (c.sentAt ? fmtDate(new Date(c.sentAt)) : '–') + '</span>' +
            '</summary>' +
            '<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;">' + (chips.join('') || '<span class="adm-sub">No delivery events recorded</span>') + '</div>' +
            (c.opened ? '<p class="adm-sub" style="margin:8px 0 0;">Opened ' + fmtDateTime(new Date(c.opened)) + '</p>' : '') +
            (c.clicked ? '<p class="adm-sub" style="margin:4px 0 0;">Clicked a link ' + fmtDateTime(new Date(c.clicked)) + '</p>' : '') +
          '</details>';
        }).join('');
    }
    ov.hidden = false;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.adm-email-info');
    if (b) { e.preventDefault(); openEmailInfo(b.getAttribute('data-email')); return; }
    var ov = $('admEmailInfoOverlay');
    if (ov && !ov.hidden && (e.target === ov || e.target.closest('#admEmailInfoClose'))) ov.hidden = true;
  });

  // Two source modes share one textarea: 'simple' runs it through the
  // markdown-lite converter above, 'html' sends it through untouched (the
  // admin is authoring real markup directly). Whichever mode is active
  // decides what bodyHtml() returns and what the preview iframe renders.
  var campaignMode = 'simple';
  var campaignAudience = 'marketing'; // 'marketing' | 'announcement'
  function campaignBodyHtml() {
    var raw = $('admCampaignBody').value;
    return campaignMode === 'html' ? raw : simpleMarkdownToHtml(raw);
  }
  var campaignAudienceSwitch = document.querySelector('.adm-campaign-audience');
  if (campaignAudienceSwitch) campaignAudienceSwitch.addEventListener('click', function (e) {
    var btn = e.target.closest('.bt-opt');
    if (!btn) return;
    campaignAudience = btn.getAttribute('data-audience');
    campaignAudienceSwitch.querySelectorAll('.bt-opt').forEach(function (o) {
      var active = o === btn;
      o.classList.toggle('active', active);
      o.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    var sendLabel = $('admCampaignSendBtn') && $('admCampaignSendBtn').querySelector('.btn-label');
    if (sendLabel) sendLabel.textContent = campaignAudience === 'announcement' ? 'Send announcement' : 'Send to opted-in subscribers';
    var hint = $('admCampaignAudienceHint');
    if (hint) hint.textContent = campaignAudience === 'announcement'
      ? 'Goes to every account (' + (EMAIL_STATS.allAccounts || 0).toLocaleString('en-US') + ') regardless of opt-in. For service messages only - ToS changes, outages.'
      : 'Goes to the ' + (EMAIL_STATS.optedIn || 0).toLocaleString('en-US') + ' opted-in subscribers only.';
  });
  var campaignModeSwitch = document.querySelector('.adm-campaign-mode');
  function setCampaignMode(mode) {
    campaignMode = mode === 'html' ? 'html' : 'simple';
    if (campaignModeSwitch) campaignModeSwitch.querySelectorAll('.bt-opt').forEach(function (o) {
      var active = o.getAttribute('data-mode') === campaignMode;
      o.classList.toggle('active', active);
      o.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    var bodyEl = $('admCampaignBody');
    var labelEl = $('admCampaignBodyLabel');
    if (bodyEl) bodyEl.placeholder = campaignMode === 'html'
      ? '<p>Write raw HTML here. It is sent to Resend exactly as written.</p>'
      : 'Write your email. Blank lines start a new paragraph, **text** for bold.';
    if (labelEl) labelEl.textContent = campaignMode === 'html' ? 'Body (raw HTML)' : 'Body';
    updateCampaignPreview();
  }
  if (campaignModeSwitch) campaignModeSwitch.addEventListener('click', function (e) {
    var btn = e.target.closest('.bt-opt');
    if (btn) setCampaignMode(btn.getAttribute('data-mode'));
  });

  /* ---- Email templates (reusable subject + body, stored per account) ---- */
  var TEMPLATES = [];
  var templateDropdown = makeDropdown($('admTemplateDD'), {
    valueInput: $('admTemplateSel'), placeholder: 'No saved templates',
    searchable: true
  });
  function templateMsg(text, ok) {
    var m = $('admTemplateMsg'); if (!m) return;
    m.textContent = text || '';
    m.style.color = text ? (ok ? 'var(--price)' : 'var(--accent)') : '';
  }
  function refreshTemplates() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('email_templates').select('*').order('name').then(function (res) {
      if (res.error) { console.error('[admin] templates load failed:', res.error.message); return; }
      TEMPLATES = res.data || [];
      var sel = templateDropdown.getValue();
      templateDropdown.setOptions(TEMPLATES.map(function (t) { return { value: t.id, label: t.name }; }),
        TEMPLATES.some(function (t) { return t.id === sel; }) ? sel : (TEMPLATES[0] ? TEMPLATES[0].id : ''));
      var bar = $('admTemplateBar');
      if (bar) bar.querySelector('#admTemplateDD .adm-dd-val').classList.toggle('placeholder', !TEMPLATES.length);
    });
  }
  var tplLoadBtn = $('admTemplateLoadBtn');
  if (tplLoadBtn) tplLoadBtn.addEventListener('click', function () {
    if (!can('admin')) return;
    var t = TEMPLATES.filter(function (x) { return x.id === templateDropdown.getValue(); })[0];
    if (!t) { templateMsg('Pick a template first.'); return; }
    $('admCampaignSubject').value = t.subject || '';
    $('admCampaignBody').value = t.body_text || '';
    setCampaignMode(t.mode || 'simple');
    updateCampaignPreview();
    templateMsg('Loaded "' + t.name + '".', true);
  });
  var tplSaveBtn = $('admTemplateSaveBtn');
  if (tplSaveBtn) tplSaveBtn.addEventListener('click', async function () {
    if (!can('admin')) return;
    var subject = $('admCampaignSubject').value.trim();
    var body = $('admCampaignBody').value;
    if (!subject && !body.trim()) { templateMsg('Nothing to save - write a subject or body first.'); return; }
    var existing = TEMPLATES.filter(function (x) { return x.id === templateDropdown.getValue(); })[0];
    var suggested = existing ? existing.name : '';
    var name = (await dialogPrompt('Name this email template so the team can find it later.', suggested, { title: 'Save email template', inputLabel: 'Template name', acceptLabel: 'Save template' }) || '').trim();
    if (!name) return;
    var match = TEMPLATES.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
    var row = { name: name, subject: subject, body_text: body, mode: campaignMode, updated_at: new Date().toISOString() };
    var q = match
      ? window.coldSupabase.from('email_templates').update(row).eq('id', match.id).select('id')
      : window.coldSupabase.from('email_templates').insert(row).select('id');
    tplSaveBtn.disabled = true;
    q.then(function (res) {
      tplSaveBtn.disabled = false;
      if (res.error || !res.data || !res.data.length) { templateMsg(res.error && res.error.message || 'Could not save the template.'); return; }
      logAudit((match ? 'Updated' : 'Saved') + ' email template "' + name + '"');
      templateMsg((match ? 'Updated' : 'Saved') + ' "' + name + '".', true);
      templateDropdown.setValue(res.data[0].id, true);
      refreshTemplates();
    });
  });
  var tplDelBtn = $('admTemplateDelBtn');
  if (tplDelBtn) tplDelBtn.addEventListener('click', async function () {
    if (!can('admin')) return;
    var t = TEMPLATES.filter(function (x) { return x.id === templateDropdown.getValue(); })[0];
    if (!t) { templateMsg('Pick a template first.'); return; }
    if (!(await dialogConfirm('Delete “' + t.name + '”?', { title: 'Delete email template', acceptLabel: 'Delete template' }))) return;
    window.coldSupabase.from('email_templates').delete().eq('id', t.id).select('id').then(function (res) {
      if (res.error) { templateMsg(res.error.message || 'Could not delete.'); return; }
      if (!res.data || !res.data.length) { templateMsg('Could not delete - you may not have permission.'); return; }
      logAudit('Deleted email template "' + t.name + '"');
      templateMsg('Deleted "' + t.name + '".', true);
      templateDropdown.setValue('', true);
      refreshTemplates();
    });
  });

  // Shared by the campaign composer and each automation's own preview -
  // same shell either way, since both send through the same Resend path.
  function emailPreviewDoc(bodyHtml) {
    return "<!doctype html><html lang=\"en\" xmlns:v=\"urn:schemas-microsoft-com:vml\" xmlns:o=\"urn:schemas-microsoft-com:office:office\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark\"><meta name=\"supported-color-schemes\" content=\"dark\"><title>coldd Development</title><style>@font-face{font-family:Archivo;src:url('https://coldd.dev/fonts/archivo-latin.woff2') format('woff2');font-weight:400 900}body,table,td,a{font-family:Archivo,Arial,Helvetica,sans-serif}p{margin:0 0 22px}a{color:#ff8079}img{border:0;outline:none;text-decoration:none}table{border-collapse:collapse}a:focus{outline:2px solid #ff8079}@media only screen and (max-width:620px){.email-wrap{width:100%!important}.email-pad{padding-left:24px!important;padding-right:24px!important}h1{font-size:32px!important}.code-text{font-size:32px!important;letter-spacing:4px!important}.receipt-meta,.receipt-amount{display:block!important;width:100%!important;text-align:left!important}.receipt-amount{padding-top:8px!important}} </style><!--[if mso]><style>body,table,td,a{font-family:Arial,Helvetica,sans-serif!important}</style><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]--></head><body style=\"margin:0;padding:0;background:#111217;color:#e2e6ec;\"><div style=\"display:none;max-height:0;overflow:hidden;mso-hide:all;\">A message from coldd Development.</div><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" bgcolor=\"#111217\"><tr><td align=\"center\" style=\"padding:24px 0;\"><!--[if mso]><table role=\"presentation\" width=\"600\"><tr><td><![endif]--><table class=\"email-wrap\" role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:600px;background:#191b21;color:#e2e6ec;\"><tr><td class=\"email-pad\" style=\"padding:30px 40px;border-bottom:1px solid #33363f;\"><table role=\"presentation\" width=\"100%\"><tr><td width=\"48\"><img src=\"https://coldd.dev/logo.png\" alt=\"\" width=\"34\" height=\"40\" style=\"display:block;object-fit:contain;\"></td><td style=\"font-size:28px;font-weight:800;letter-spacing:-1px;color:#f4f6f9;\">coldd</td><td align=\"right\" style=\"font-size:13px;color:#aab2c0;\">coldd.dev</td></tr></table></td></tr><tr><td class=\"email-pad\" style=\"padding:36px 40px 40px;font-size:16px;line-height:1.65;color:#e2e6ec;word-wrap:break-word;overflow-wrap:anywhere;\">__COLDD_EMAIL_BODY__</td></tr><tr><td class=\"email-pad\" bgcolor=\"#15161b\" style=\"padding:24px 40px 30px;font-size:13px;line-height:1.7;color:#aab2c0;\"><p style=\"margin:0 0 8px;\">coldd Development</p><p style=\"margin:0 0 12px;\">You opted in to product news and offers from coldd.</p><p style=\"margin:0;\"><a href=\"mailto:support@coldd.dev\" style=\"color:#c4cbd6;text-decoration:underline;\">support@coldd.dev</a> &nbsp;&nbsp; <a href=\"https://coldd.dev\" style=\"color:#c4cbd6;text-decoration:underline;\">Visit coldd.dev</a> &nbsp;&nbsp; <a href=\"https://coldd.dev/dashboard?actab=notifications\" style=\"color:#c4cbd6;text-decoration:underline;\">Unsubscribe</a></p></td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>".replace("__COLDD_EMAIL_BODY__", bodyHtml);
  }

  function updateCampaignPreview() {
    var frame = $('admCampaignPreviewFrame');
    if (!frame || $('admCampaignPreviewWrap').hidden) return;
    frame.srcdoc = emailPreviewDoc(campaignBodyHtml());
  }
  // Delegated rather than bound once to the button itself - this whole
  // panel re-renders sub-sections of itself repeatedly (every stats/
  // campaigns/automations refresh calls back into renderMarketing()), and
  // a listener bound directly to a node that later gets replaced by an
  // innerHTML rebuild elsewhere silently stops firing. Delegating from
  // document survives that regardless of which nodes get rebuilt.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('#admCampaignPreviewBtn');
    if (!btn) return;
    var wrap = $('admCampaignPreviewWrap');
    if (!wrap) return;
    var open = wrap.hidden;
    wrap.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = open ? 'Hide preview' : 'Preview';
    if (open) updateCampaignPreview();
  });
  document.addEventListener('input', function (e) {
    if (!e.target.closest('#admCampaignBody')) return;
    var wrap = $('admCampaignPreviewWrap');
    if (wrap && !wrap.hidden) updateCampaignPreview();
  });

  // Typed-code confirmation before a real send - same "type it out, no
  // paste" gate the account-deletion flow uses, because a campaign send
  // is just as irreversible and reaches far more people. The modal also
  // states the exact recipient count.
  function genCampaignCode() {
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789', groups = [];
    for (var g = 0; g < 4; g++) { var s = ''; for (var i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length)); groups.push(s); }
    return groups.join('-');
  }
  var campaignConfirm = (function () {
    var ov = $('admCampaignConfirmOverlay');
    if (!ov) return { open: function () {} };
    var codeEl = $('admCampaignConfirmCode'), inp = $('admCampaignConfirmInput'),
        goBtn = $('admCampaignConfirmGo'), cancelBtn = $('admCampaignConfirmCancel'),
        closeBtn = $('admCampaignConfirmClose'), cmsg = $('admCampaignConfirmMsg'),
        countEl = $('admCampaignConfirmCount'), summaryEl = $('admCampaignConfirmSummary'),
        warnEl = $('admCampaignConfirmWarn');
    var code = '', onConfirm = null;
    if (inp) inp.addEventListener('paste', function (e) { e.preventDefault(); });
    if (inp) inp.addEventListener('input', function () {
      goBtn.disabled = inp.value.trim().toLowerCase() !== code;
    });
    function close() { ov.hidden = true; onConfirm = null; document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    if (cancelBtn) cancelBtn.addEventListener('click', close);
    if (closeBtn) closeBtn.addEventListener('click', close);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    if (goBtn) goBtn.addEventListener('click', function () {
      if (goBtn.disabled || !onConfirm) return;
      var fn = onConfirm;
      goBtn.disabled = true;
      if (cmsg) cmsg.textContent = 'Sending…';
      fn(function (resultText, isErr) {
        if (isErr) { if (cmsg) { cmsg.textContent = resultText; cmsg.style.color = 'var(--accent)'; } goBtn.disabled = false; return; }
        close();
      });
    });
    return {
      open: function (opts) {
        code = genCampaignCode();
        onConfirm = opts.onConfirm;
        codeEl.textContent = code;
        inp.value = ''; goBtn.disabled = true;
        if (cmsg) { cmsg.textContent = ''; cmsg.style.color = ''; }
        countEl.textContent = 'This sends to ' + opts.count.toLocaleString('en-US') + ' ' + opts.audienceLabel + '.';
        summaryEl.textContent = 'Subject: "' + opts.subject + '"';
        warnEl.hidden = !opts.warn;
        if (opts.warn) warnEl.textContent = opts.warn;
        ov.hidden = false;
        document.addEventListener('keydown', onKey);
        setTimeout(function () { inp.focus(); }, 30);
      }
    };
  })();

  var campaignForm = $('admCampaignForm');
  if (campaignForm) {
    campaignForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var subject = $('admCampaignSubject').value.trim();
      var bodyText = $('admCampaignBody').value;
      var msg = $('admCampaignMsg');
      if (msg) msg.textContent = '';
      if (!subject || !bodyText.trim()) { if (msg) msg.textContent = 'Write a subject and body first.'; return; }
      var isAnnounce = campaignAudience === 'announcement';
      if (isAnnounce && !EMAIL_CAN_ANNOUNCE) { if (msg) msg.textContent = 'Announcements can only be sent from the site owner account.'; return; }
      var count = isAnnounce ? (EMAIL_STATS.allAccounts || 0) : (EMAIL_STATS.optedIn || 0);
      if (!count) { if (msg) msg.textContent = 'No recipients for this audience.'; return; }

      var sendBtn = $('admCampaignSendBtn');
      campaignConfirm.open({
        subject: subject,
        count: count,
        audienceLabel: isAnnounce ? ('account' + (count === 1 ? '' : 's') + ' - opted in or not') : ('opted-in subscriber' + (count === 1 ? '' : 's')),
        warn: isAnnounce ? 'Announcement - this is not a marketing email. Send it only for things every user must know (ToS changes, outages).' : '',
        onConfirm: function (done) {
          sendBtn.disabled = true;
          if (msg) msg.textContent = 'Sending…';
          invokeAdminFn('admin-send-campaign', { action: 'send', subject: subject, bodyHtml: campaignBodyHtml(), audience: campaignAudience }, 'Could not send campaign.').then(function (data) {
            if (msg) msg.textContent = (data.queuedCount != null ? 'Queued ' + data.queuedCount + ' emails for delivery' : 'Sent to ' + data.sentCount + ' of ' + data.recipientCount) + (data.failedCount ? ' (' + data.failedCount + ' failed)' : '') + '.';
            logAudit('Queued ' + (isAnnounce ? 'announcement' : 'marketing') + ' email "' + subject + '" to ' + (data.queuedCount != null ? data.queuedCount : data.sentCount) + ' recipients');
            campaignForm.reset();
            sendBtn.disabled = false;
            done();
            return refreshEmailCampaigns();
          }).catch(function (err) {
            sendBtn.disabled = false;
            if (msg) msg.textContent = err.message;
            done(err.message, true);
          });
        }
      });
    });
  }
  var campaignTestBtn = $('admCampaignTestBtn');
  if (campaignTestBtn) campaignTestBtn.addEventListener('click', function () {
    var subject = $('admCampaignSubject').value.trim();
    var bodyText = $('admCampaignBody').value;
    var testEmail = $('admCampaignTestEmail').value.trim();
    var msg = $('admCampaignMsg');
    if (!subject || !bodyText.trim()) { if (msg) msg.textContent = 'Write a subject and body first.'; return; }
    if (!testEmail) { if (msg) msg.textContent = 'Enter a test email address.'; return; }
    campaignTestBtn.disabled = true;
    if (msg) msg.textContent = 'Sending test…';
    invokeAdminFn('admin-send-campaign', { action: 'test', subject: subject, bodyHtml: campaignBodyHtml(), testEmail: testEmail }, 'Could not send test.').then(function () {
      if (msg) msg.textContent = 'Test sent to ' + testEmail + '.';
    }).catch(function (err) {
      if (msg) msg.textContent = err.message;
    }).then(function () {
      campaignTestBtn.disabled = false;
    });
  });

  /* ---- Broadcast notification (in-app bell, everyone at once) ---- */
  (function () {
    var form = $('admBroadcastForm');
    if (!form) return;
    var audienceSw = $('admBroadcastAudience'), kindSw = $('admBroadcastKind');
    var kindHint = $('admBroadcastKindHint'), msg = $('admBroadcastMsg');
    var sendBtn = $('admBroadcastSendBtn');
    var audience = 'all', kind = 'general';
    function wireSwitch(el, attr, set) {
      if (!el) return;
      el.addEventListener('click', function (e) {
        var b = e.target.closest('.bt-opt'); if (!b) return;
        el.querySelectorAll('.bt-opt').forEach(function (o) { var on = o === b; o.classList.toggle('active', on); o.setAttribute('aria-selected', on ? 'true' : 'false'); });
        set(b.getAttribute(attr));
      });
    }
    wireSwitch(audienceSw, 'data-audience', function (v) { audience = v; });
    wireSwitch(kindSw, 'data-kind', function (v) {
      kind = v;
      if (kindHint) kindHint.textContent = v === 'sale'
        ? 'Goes only to accounts that keep "Site-wide sale alerts" on.'
        : 'Goes to every account in the audience.';
    });

    var ov = $('admBroadcastConfirmOverlay');
    var codeEl = $('admBroadcastConfirmCode'), inp = $('admBroadcastConfirmInput'),
        goBtn = $('admBroadcastConfirmGo'), cancelBtn = $('admBroadcastConfirmCancel'),
        cmsg = $('admBroadcastConfirmMsg'), summaryEl = $('admBroadcastConfirmSummary'),
        warnEl = $('admBroadcastConfirmWarn');
    var code = '', pendingPayload = null;
    if (inp) { inp.addEventListener('paste', function (e) { e.preventDefault(); }); inp.addEventListener('input', function () { goBtn.disabled = inp.value.trim().toLowerCase() !== code; }); }
    function closeConfirm() { if (ov) ov.hidden = true; pendingPayload = null; }
    if (cancelBtn) cancelBtn.addEventListener('click', closeConfirm);
    if (ov) ov.addEventListener('click', function (e) { if (e.target === ov) closeConfirm(); });
    if (goBtn) goBtn.addEventListener('click', function () {
      if (goBtn.disabled || !pendingPayload) return;
      goBtn.disabled = true; if (cmsg) { cmsg.textContent = 'Sending…'; cmsg.style.color = ''; }
      var payload = pendingPayload;
      invokeAdminFn('admin-broadcast-notification', Object.assign({ action: 'send' }, payload), 'Could not send broadcast.').then(function (d) {
        if (msg) msg.textContent = 'Sent to ' + (d.sent || 0).toLocaleString('en-US') + ' account(s).';
        logAudit('Broadcast notification "' + payload.title + '" to ' + (d.sent || 0) + ' accounts');
        form.reset(); closeConfirm();
      }).catch(function (err) {
        if (cmsg) { cmsg.textContent = err.message || 'Failed.'; cmsg.style.color = 'var(--accent)'; }
        goBtn.disabled = false;
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!can('admin')) { if (msg) msg.textContent = 'Admin access required.'; return; }
      var title = $('admBroadcastTitle').value.trim();
      var body = $('admBroadcastBody').value.trim();
      var url = $('admBroadcastUrl').value.trim();
      if (msg) msg.textContent = '';
      if (!title) { if (msg) msg.textContent = 'Enter a title.'; return; }
      sendBtn.disabled = true;
      invokeAdminFn('admin-broadcast-notification', { action: 'count', audience: audience }, 'Could not check the audience.').then(function (d) {
        sendBtn.disabled = false;
        var count = d.count || 0;
        if (!count) { if (msg) msg.textContent = 'No accounts in that audience.'; return; }
        pendingPayload = { audience: audience, kind: kind, title: title, body: body || null, url: url || null };
        code = genCampaignCode();
        if (codeEl) codeEl.textContent = code;
        if (inp) inp.value = '';
        if (goBtn) goBtn.disabled = true;
        if (cmsg) { cmsg.textContent = ''; cmsg.style.color = ''; }
        if (summaryEl) summaryEl.textContent = '"' + title + '" → ' + count.toLocaleString('en-US') + (audience === 'customers' ? ' customer' : ' account') + (count === 1 ? '' : 's') + (kind === 'sale' ? ' (minus opt-outs)' : '') + '.';
        if (warnEl) { warnEl.hidden = false; warnEl.textContent = 'Every one of them sees this in their notification bell. There is no undo.'; }
        if (ov) ov.hidden = false;
        setTimeout(function () { if (inp) inp.focus(); }, 30);
      }).catch(function (err) {
        sendBtn.disabled = false;
        if (msg) msg.textContent = err.message || 'Could not check the audience.';
      });
    });
  })();

  var emailListSearch = $('admEmailListSearch');
  if (emailListSearch) emailListSearch.addEventListener('input', renderEmailList);
  var emailListCopyBtn = $('admEmailListCopyBtn');
  if (emailListCopyBtn) emailListCopyBtn.addEventListener('click', function () {
    var addrs = EMAIL_RECIPIENTS.filter(function (r) { return r.status === 'optedin'; })
      .map(function (r) { return r.email; });
    if (!addrs.length) { emailListCopyBtn.textContent = 'No opted-in addresses'; }
    else {
      var text = addrs.join(', ');
      var done = function () { emailListCopyBtn.textContent = 'Copied ' + addrs.length + ' addresses'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
      else done();
    }
    setTimeout(function () { emailListCopyBtn.textContent = 'Copy sendable addresses'; }, 2500);
  });

  /* ================================================================
     LIFECYCLE AUTOMATIONS (abandoned cart steps, review request,
     re-engagement) - admin-editable rows in email_automations, all
     evaluated by the same cron-lifecycle-emails run every 30 min.
     ================================================================ */
  var AUTOMATIONS = {};
  var AUTOMATION_META = [
    { key: 'abandoned_cart_1', label: 'Abandoned cart · step 1', hint: 'Hours after a cart goes stale.' },
    { key: 'abandoned_cart_2', label: 'Abandoned cart · step 2', hint: 'Hours after the cart was last updated. Marketing consent required.' },
    { key: 'abandoned_cart_3', label: 'Abandoned cart · step 3', hint: 'Hours after the cart was last updated. Marketing consent required.' },
    { key: 'post_purchase_review', label: 'Post-purchase review request', hint: 'Hours after an order is marked paid.' },
    { key: 'reengagement', label: 'Re-engagement', hint: 'Hours since last purchase (or signup, if they never bought) before we call the account lapsed. Sent once.' },
    { key: 'wishlist_reminder', label: 'Wishlist reminder', hint: 'Hours a wishlist item sits with no purchase since. Always includes a discount, so it only sends to accounts with real marketing consent.' },
    { key: 'signup_nudge', label: 'Signup nudge (no purchase)', hint: 'Hours after signup with no order yet. Marketing consent required.' },
    { key: 'wishlist_price_drop', label: 'Wishlist price drop', hint: 'Hours after the product sale price changed. Marketing consent required. One email per sale-price change.' },
    { key: 'getting_started', label: 'Getting started', hint: 'Hours after a paid order. Setup help + links to files and Discord. Marketing consent required.' },
    { key: 'resell_upgrade', label: 'Resell licence upgrade', hint: 'Hours after buying a standard licence for a resell-eligible product, if they don’t already own the resell licence. Marketing consent required.' },
    { key: 'review_incentive', label: 'Review request with discount', hint: 'Hours after a paid order with no review yet. Mints a discount code, so marketing consent required.' },
    { key: 'repeat_buyer', label: 'Repeat buyer thank-you', hint: 'Hours after a 2nd (or later) paid order. Mints a discount code, so marketing consent required. Once per account.' },
    { key: 'new_for_you', label: 'New products matching purchase history', hint: 'New products recommended to opted-in past buyers. One message per buyer and product.' },
    { key: 'winback', label: 'Win-back (lapsed)', hint: 'Hours since the last paid order. Discount scales with how long they’ve been gone (15/20/25%). Marketing consent required. Once per account.' }
  ];

  function refreshAutomations() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('email_automations').select('*').then(function (res) {
      if (res.error) { console.error('[admin] failed to load automations:', res.error.message); return; }
      AUTOMATIONS = {};
      (res.data || []).forEach(function (row) { AUTOMATIONS[row.key] = row; });
      if (curPanel === 'marketing') renderAutomations();
    });
  }

  function renderAutomations() {
    var el = $('admAutomationsBody'); if (!el) return;
    var html = AUTOMATION_META.map(function (meta) {
      var a = AUTOMATIONS[meta.key] || { enabled: false, delay_hours: 24, subject: '', body_md: '' };
      var statusBadge = a.enabled ? '<span class="dt-badge ok">On</span>' : '<span class="dt-badge">Off</span>';
      return '<details class="adm-collapse" data-collapse-key="auto-' + esc(meta.key) + '" style="background:rgba(255,255,255,0.02);margin-top:14px;padding:16px 18px;border-radius:10px;">' +
        '<summary class="dash-card-head" style="margin-bottom:0;"><div><h2 style="font-size:14px;">' + esc(meta.label) + '</h2></div><span style="display:flex;align-items:center;gap:10px;">' + statusBadge + '<svg class="adm-collapse-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></summary>' +
        '<div class="adm-form adm-collapse-body" style="flex-direction:column;align-items:stretch;gap:10px;max-height:none;margin-top:14px;" data-automation-key="' + meta.key + '">' +
        '<label class="adm-field-check"><input type="checkbox" class="am-enabled"' + (a.enabled ? ' checked' : '') + ' /><span>Enabled</span></label>' +
        '<label class="adm-field"><span>Delay (hours) - ' + esc(meta.hint) + '</span><input type="number" class="adm-input am-delay" min="1" value="' + esc(a.delay_hours) + '" style="max-width:140px;" /></label>' +
        '<label class="adm-field"><span>Subject</span><input type="text" class="adm-input am-subject" value="' + esc(a.subject) + '" /></label>' +
        '<label class="adm-field"><span>Body</span><textarea class="adm-input adm-textarea am-body" rows="4">' + esc(a.body_md) + '</textarea></label>' +
        '<div style="display:flex;gap:8px;align-items:center;"><button class="btn btn-primary adm-btn-sm am-save" type="button">Save</button>' +
        '<button class="btn btn-ghost adm-btn-sm am-preview" type="button" aria-expanded="false">Preview</button><span class="adm-edit-msg am-msg"></span></div>' +
        '<div class="adm-campaign-preview am-preview-wrap" hidden><div class="adm-campaign-preview-head">Preview</div>' +
        '<iframe class="adm-campaign-preview-frame am-preview-frame" title="Automation email preview" sandbox=""></iframe></div>' +
        '</div></details>';
    }).join('');
    setHtmlPreservingCollapse(el, html);

    el.querySelectorAll('.am-save').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wrap = btn.closest('[data-automation-key]');
        var key = wrap.getAttribute('data-automation-key');
        var msg = wrap.querySelector('.am-msg');
        var payload = {
          key: key,
          enabled: wrap.querySelector('.am-enabled').checked,
          delayHours: parseInt(wrap.querySelector('.am-delay').value, 10) || 1,
          subject: wrap.querySelector('.am-subject').value.trim(),
          bodyMd: wrap.querySelector('.am-body').value.trim()
        };
        btn.disabled = true;
        if (msg) msg.textContent = 'Saving…';
        invokeAdminFn('admin-update-automation', payload, 'Could not save.').then(function () {
          if (msg) msg.textContent = 'Saved.';
          logAudit((payload.enabled ? 'Enabled' : 'Updated') + ' automation "' + key + '"');
          return refreshAutomations();
        }).catch(function (err) {
          if (msg) msg.textContent = err.message;
        }).then(function () {
          btn.disabled = false;
        });
      });
    });

    // Renders live from whatever is currently typed, not the last-saved
    // body_md - same "preview what you're about to send" as campaigns.
    el.querySelectorAll('.am-preview').forEach(function (btn) {
      var row = btn.closest('[data-automation-key]');
      var previewWrap = row.querySelector('.am-preview-wrap');
      var frame = row.querySelector('.am-preview-frame');
      var bodyEl = row.querySelector('.am-body');
      function update() { frame.srcdoc = emailPreviewDoc(simpleMarkdownToHtml(bodyEl.value)); }
      btn.addEventListener('click', function () {
        var open = previewWrap.hidden;
        previewWrap.hidden = !open;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? 'Hide preview' : 'Preview';
        if (open) update();
      });
      bodyEl.addEventListener('input', function () { if (!previewWrap.hidden) update(); });
    });
  }

  /* ================================================================
     ANALYTICS PANEL
     ================================================================ */
  /* ---- Analytics (redesigned 2026-11-23) ----
     Every platform, before fees, for the selected range. */
  function anWindow() {
    var now = Date.now();
    if (!RANGE_DAYS) return { start: null, end: new Date(now + 60000), prevStart: null, prevEnd: null };
    var p = prevRangeWindow();
    return { start: rangeStart(), end: new Date(now + 60000), prevStart: p.start, prevEnd: p.end };
  }
  function anRangeWord() { return RANGE_DAYS === 1 ? '24 hours' : RANGE_DAYS === 365 ? 'year' : RANGE_DAYS + ' days'; }
  function anDelta(cur, prev, w) {
    if (!w.prevStart) return '';
    var against = 'previous ' + anRangeWord();
    if (!prev) return cur ? '<span class="adm-kpi-delta up">New</span><span class="adm-kpi-cmp">nothing in the ' + against + '</span>' : '';
    var pct = (cur - prev) / prev * 100;
    if (Math.abs(pct) < 0.5) return '';
    var cls = pct > 0 ? 'up' : 'down';
    return '<span class="adm-kpi-delta ' + cls + '">' + homeIcon(cls === 'up' ? 'arrow_upward' : 'arrow_downward', 13) + fmtPctAbs(pct) + '</span><span class="adm-kpi-cmp">vs ' + against + '</span>';
  }
  function anMini(label, value, sub) {
    return '<div class="adm-an-stat"><span>' + esc(label) + '</span><b>' + value + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  // Chart buckets for the range: hours for 24h, days up to 90d, months for 1y and all time.
  function anBuckets(sales) {
    var now = new Date(), out = [], i, s;
    if (RANGE_DAYS > 90) {
      var from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - RANGE_DAYS + 1);
      for (s = new Date(from.getFullYear(), from.getMonth(), 1); s <= now; s = new Date(s.getFullYear(), s.getMonth() + 1, 1)) {
        out.push({ start: s < from ? from : new Date(s), end: new Date(s.getFullYear(), s.getMonth() + 1, 1), short: s.toLocaleDateString('en-AU', { month: 'short', year: '2-digit' }),
          long: s.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) });
      }
      return { buckets: out, step: Math.max(1, Math.ceil(out.length / 12)) };
    }
    if (RANGE_DAYS === 1) {
      for (i = 23; i >= 0; i--) {
        s = new Date(now); s.setMinutes(0, 0, 0); s.setHours(s.getHours() - i);
        out.push({ start: s, end: new Date(s.getTime() + 3600000), short: s.toLocaleTimeString('en-AU', { hour: 'numeric' }), long: s.toLocaleString('en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) });
      }
      return { buckets: out, step: 4 };
    }
    if (RANGE_DAYS) {
      for (i = RANGE_DAYS - 1; i >= 0; i--) {
        s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        out.push({ start: s, end: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 1), short: s.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }), long: s.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'long' }) });
      }
      return { buckets: out, step: RANGE_DAYS <= 7 ? 1 : RANGE_DAYS <= 30 ? 5 : 15 };
    }
    var first = sales.reduce(function (m, x) { return x.t < m ? x.t : m; }, now.getTime());
    var f = new Date(first), n = (now.getFullYear() - f.getFullYear()) * 12 + now.getMonth() - f.getMonth() + 1;
    for (i = 0; i < n; i++) {
      s = new Date(f.getFullYear(), f.getMonth() + i, 1);
      out.push({ start: s, end: new Date(s.getFullYear(), s.getMonth() + 1, 1), short: s.toLocaleDateString('en-AU', { month: 'short', year: '2-digit' }), long: s.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) });
    }
    return { buckets: out, step: Math.max(1, Math.ceil(n / 8)) };
  }
  function renderAnKpis(sales, w) {
    var grid = $('admAnKpis'); if (!grid) return;
    var cur = sumSales(sales, w.start, w.end), prev = w.prevStart ? sumSales(sales, w.prevStart, w.prevEnd) : null;
    function moneyN(s, e) { var a = s ? s.getTime() : -Infinity, b = e.getTime(); return sales.filter(function (x) { return x.t >= a && x.t < b && x.aud > 0; }).length; }
    var n = moneyN(w.start, w.end), nP = w.prevStart ? moneyN(w.prevStart, w.prevEnd) : 0;
    var avg = n ? cur.aud / n : 0, avgP = nP ? prev.aud / nP : 0;
    var net = cur.aud - anFeesIn(w.start, w.end), netP = prev ? prev.aud - anFeesIn(w.prevStart, w.prevEnd) : null;
    grid.innerHTML = [
      kpiCell({ label: 'Gross sales', value: fmtA(cur.aud, cur.aud >= 1000), delta: anDelta(cur.aud, prev && prev.aud, w),
        sub: cur.robux ? '+ ' + robuxRaw(cur.robux) + ' in Robux sales' : 'No Robux sales', panel: 'orders' }),
      kpiCell({ label: 'Net revenue', value: fmtA(net, net >= 1000), delta: anDelta(net, netP, w), sub: fmtA(cur.aud - net, true) + ' in fees', title: 'Gross sales less what the platforms and payment processors took' }),
      kpiCell({ label: 'Order volume', value: num(cur.n), delta: anDelta(cur.n, prev && prev.n, w),
        sub: RANGE_DAYS > 1 ? (Math.round(cur.n / RANGE_DAYS * 10) / 10) + ' a day on average' : RANGE_DAYS ? 'In the last 24 hours' : 'Every order so far', panel: 'orders' }),
      kpiCell({ label: 'Average sale price', value: n ? fmtA(avg) : '–', delta: anDelta(avg, avgP, w), sub: n ? plural(n, 'money sale') : 'No money sales' })
    ].join('');
  }
  // Conversion: coldd.dev visits against the orders placed on the site.
  function renderAnConv(sales, w) {
    var box = $('admAnConv'); if (!box) return;
    var v = viewsIn(w.start, w.end), vP = w.prevStart ? viewsIn(w.prevStart, w.prevEnd) : null;
    var site = sumSales(sales, w.start, w.end, 'site'), siteP = w.prevStart ? sumSales(sales, w.prevStart, w.prevEnd, 'site') : null;
    var conv = v.sessions ? site.n / v.sessions * 100 : 0, convP = vP && vP.sessions ? siteP.n / vP.sessions * 100 : 0;
    var rpv = v.sessions ? site.aud / v.sessions : 0, rpvP = vP && vP.sessions ? siteP.aud / vP.sessions : 0;
    box.innerHTML =
      anFig('Site visits', num(v.sessions), '', anDelta(v.sessions, vP && vP.sessions, w), num(v.views) + ' page views' + (w.start ? '' : ', last 120 days')) +
      anFig('Site orders', num(site.n), '', anDelta(site.n, siteP && siteP.n, w), site.robux ? '+ ' + robuxRaw(site.robux) + ' in Robux' : fmtA(site.aud) + ' in sales') +
      anFig('Conversion rate', v.sessions ? pct(conv) : '–', '', anDelta(conv, convP, w), plural(site.n, 'order') + ' from ' + plural(v.sessions, 'visit')) +
      anFig('Revenue per visit', v.sessions ? fmtA(rpv) : '–', '', anDelta(rpv, rpvP, w), 'Site sales over site visits');
  }
  /* ---- Analytics below the platform chart (rebuilt 2026-11-24) ----
     Top products, platform mix, order volume, categories and price points. Product-level figures come from anAllItems():
     one entry per product sold on any platform, multi-product orders split the
     same way the Orders page splits them, matched to our products live (a
     product added to the database later is picked up on the next render). */
  // BuiltByBit's categories in our catalogue's words, for products we do not list.
  var AN_BBB_CAT = { 'Roblox models': 'Assets', 'Roblox maps': 'Maps', 'Roblox scripts': 'Scripts & UI', 'Roblox graphics & UI': 'Scripts & UI',
    'Roblox animations & VFX': 'Animations & VFX', 'Roblox clothing': 'Uniforms & Gear', 'Roblox vehicles': 'Vehicles',
    'Roblox game setups': 'Game Templates', 'Roblox weapons': 'Weapons', 'Minecraft builds': 'Minecraft' };
  // BuiltByBit lumps some of our categories together: "Roblox models" holds our Buildings
  // and Assets, "Roblox vehicles" our Vehicles and Boats, "Roblox graphics & UI" our
  // Graphics and Scripts & UI. Only used for listings that aren't one of our products
  // (those take the product's own category); the title splits them.
  var AN_BUILDING_RE = /\b(buildings?|house|houses|home|townhouse|apartments?|flats?|filler|hospital|station|school|hotel|motel|office|tower|mall|shopping|store|shop|shophouse|church|mosque|temple|warehouse|garage|bank|cafe|bakery|restaurant|diner|pharmacy|prison|jail|jailhouse|police|barracks|hangar|hanger|headquarters|hq|facility|base|compound|parliament|killhouse|blacksmith|shed|castle|palace|gate|depot|dealership|post|complex|range|airport)\b/i;
  var AN_ASSETISH_RE = /\b(assets?|props?)\b/i, AN_HAS_BUILDING_RE = /\b(buildings?|house|houses)\b/i;
  // A whole building named outright (not a pack or kit of parts) is always a Building.
  var AN_WHOLE_BUILDING_RE = /\b(townhouses?|apartments?|airport|hospital|school|hotel|motel|church|mosque|mansion|villa|skyscraper|headquarters|department)\b/i;
  var AN_KITISH_RE = /\b(packs?|kits?|props?|assets?)\b/i;
  var AN_BOAT_RE = /\b(boats?|motorboat|ships?|yacht|naval|navy|ferry|submarine|landing craft|littoral|frigate|destroyer|carrier|canoe|kayak|jet ?ski)\b/i;
  // Not "graphics": in a title that usually means a lighting / visual quality setup.
  var AN_GRAPHIC_RE = /\b(logos?|icons?|thumbnails?|banners?|textures?|decals?|gfx|emblems?)\b/i;
  var AN_BBB_PAIRS = { 'Roblox models': ['Buildings', 'Assets'], 'Roblox vehicles': ['Vehicles', 'Boats'], 'Roblox graphics & UI': ['Graphics', 'Scripts & UI'] };
  // What the title's words say for a lumped-together BuiltByBit category; sure = a clear word.
  function bbbRule(c, t) {
    if (c === 'Roblox models') {
      if (AN_ASSETISH_RE.test(t) && !AN_HAS_BUILDING_RE.test(t)) return { cat: 'Assets', sure: true };
      if (AN_HAS_BUILDING_RE.test(t) || (AN_WHOLE_BUILDING_RE.test(t) && !AN_KITISH_RE.test(t))) return { cat: 'Buildings', sure: true };
      return { cat: AN_BUILDING_RE.test(t) ? 'Buildings' : 'Assets', sure: false };
    }
    if (c === 'Roblox vehicles') return AN_BOAT_RE.test(t) ? { cat: 'Boats', sure: true } : { cat: 'Vehicles', sure: false };
    if (c === 'Roblox graphics & UI') return AN_GRAPHIC_RE.test(t) ? { cat: 'Graphics', sure: true } : { cat: 'Scripts & UI', sure: false };
    return null;
  }
  function bbbCategory(res) {
    var c = res.category || '', t = res.title || '', r = bbbRule(c, t);
    if (!r) return AN_BBB_CAT[c] || c;
    // No clear word: what our own catalogue does with names like it, else the rule.
    return r.sure ? r.cat : catGuess(t, AN_BBB_PAIRS[c]) || r.cat;
  }

  // ---- Categories that learn ----
  // Labelled names teach which words go with which category: every catalogue product
  // (its own category), every category set by hand and BuiltByBit listings whose category
  // is one of ours outright. A name with no label takes the category its words point to,
  // when they point clearly. It retrains whenever the products, labels or listings
  // change, so adding or moving a product on the site re-sorts similar names.
  var CAT_STOP = ['the', 'a', 'an', 'and', 'of', 'for', 'with', 'roblox', 'by', 'in', 'on', 'to', 'pack', 'packs', 'bundle', 'bundles', 'kit',
    'set', 'collection', 'edition', 'version', 'premium', 'ultimate', 'hd', 'free', 'custom', 'full', 'complete', 'mega', 'new', 'high', 'quality',
    'low', 'poly', 'realistic', 'detailed', 'best', 'cheap', 'ready', 'fully', 'scripted', 'unscripted', 'uncopylocked', 'open', 'source', 'x'];
  var CAT_SURE_MIN = 0.9, CAT_MODEL = null;
  function catWords(s) {
    var out = [];
    untagName(s).toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').forEach(function (w) {
      if (!w || w.length < 2 || /\d/.test(w) || CAT_STOP.indexOf(w) >= 0) return;
      if (w.length > 3 && /s$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.replace(/ies$/, 'y').replace(/s$/, '');
      if (out.indexOf(w) < 0) out.push(w);
    });
    return out;
  }
  function catModel() {
    var prods = allProducts(), res = BBB.resources || [];
    if (CAT_MODEL && CAT_MODEL.p === prods && CAT_MODEL.n === NAME_CAT && CAT_MODEL.r === res) return CAT_MODEL;
    var m = { p: prods, n: NAME_CAT, r: res, cats: {}, df: {} };
    function learn(title, cat, wt) {
      if (!title || !cat || cat === 'Minecraft' || cat === 'Uncategorised') return;
      var ws = catWords(title); if (!ws.length) return;
      var c = m.cats[cat] = m.cats[cat] || { docs: 0, w: {} };
      c.docs += wt;
      ws.forEach(function (w) { c.w[w] = (c.w[w] || 0) + wt; m.df[w] = (m.df[w] || 0) + 1; });
    }
    prods.forEach(function (p) { learn(p.title, p.cat, 3); });
    NAME_CAT_NAMES.forEach(function (x) { learn(x[0], x[1], 3); });
    res.forEach(function (r) { if (!AN_BBB_PAIRS[r.category]) learn(r.title, AN_BBB_CAT[r.category], 1); });
    CAT_MODEL = m;
    return m;
  }
  // The category a name's words point to (among cands, or any), or '' when unsure.
  // Naive Bayes over which words appear, flat prior (a category's size doesn't sway it),
  // only words at least two labelled names share.
  function catGuess(title, cands) {
    var m = catModel(), ws = catWords(title).filter(function (w) { return m.df[w] >= 2; });
    if (!ws.length) return '';
    cands = (cands || Object.keys(m.cats)).filter(function (c) { return m.cats[c] && m.cats[c].docs >= 3; });
    if (cands.length < 2) return '';
    var sc = cands.map(function (c) {
      var k = m.cats[c], s = 0;
      ws.forEach(function (w) { s += Math.log(((k.w[w] || 0) + 0.3) / (k.docs + 0.6)); });
      return s;
    });
    var mx = Math.max.apply(null, sc), z = 0;
    sc.forEach(function (s) { z += Math.exp(s - mx); });
    var best = cands[sc.indexOf(mx)];
    if (1 / z < CAT_SURE_MIN) return '';
    return ws.some(function (w) { return m.cats[best].w[w]; }) ? best : '';
  }
  // BuiltByBit listings imported into the catalogue (public.bbb_imports): resource id ->
  // product database id. Their sales belong to that product whatever either is called.
  var BBB_LINK = {}, BBB_LINK_BY = null;
  function refreshBbbLinks() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('bbb_imports').select('resource_id, product_id').then(function (r) {
      if (r.error) { console.error('[admin] BuiltByBit imports:', r.error.message); return; }
      var m = {};
      (r.data || []).forEach(function (x) { if (x.resource_id != null && x.product_id) m[String(x.resource_id)] = x.product_id; });
      if (JSON.stringify(m) === JSON.stringify(BBB_LINK)) return;
      BBB_LINK = m; AN_ITEMS = null;
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
      if (curPanel === 'orders') renderOrders(); else if (curPanel === 'home') renderHome();
    });
  }
  function bbbLinkedProduct(resourceId) {
    var dbId = BBB_LINK[String(resourceId)]; if (!dbId) return null;
    var prods = allProducts();
    if (!BBB_LINK_BY || BBB_LINK_BY.src !== prods) { BBB_LINK_BY = { src: prods, m: {} }; prods.forEach(function (p) { if (p.dbId) BBB_LINK_BY.m[p.dbId] = p; }); }
    return BBB_LINK_BY.m[dbId] || null;
  }
  var AN_ITEMS = null;
  function anAllItems() {
    var prods = allProducts();
    if (AN_ITEMS && AN_ITEMS.a === ORDERS && AN_ITEMS.b === BBB.purchases && AN_ITEMS.c === PSALES && AN_ITEMS.d === prods && AN_ITEMS.e === BBB.resources && AN_ITEMS.f === FX_KEYS && AN_ITEMS.g === BBB_LINK) return AN_ITEMS.list;
    var list = [], resById = {}, resByTitle = {};
    (BBB.resources || []).forEach(function (r) { resById[String(r.resource_id)] = r; var k = bbbNorm(r.title); if (k && !resByTitle[k]) resByTitle[k] = r; });
    function add(o) {
      var p = (o.res && bbbLinkedProduct(o.res.resource_id)) || matchProduct(o.id, o.title);
      var res = o.res || resByTitle[bbbNorm(canonName(o.title))] || null;
      // Our product's category, then one set by hand, then BuiltByBit's (split by the
      // title), then what the name's words point to.
      var cat = p && p.cat ? p.cat : nameCat(o.title) || (res && res.category ? bbbCategory(res) : '') || catGuess(o.title);
      var shown = p ? p.title : res && !o.res ? res.title : canonName(o.title || 'Unknown product');
      list.push({ pf: o.pf, t: o.t, aud: o.aud || 0, robux: o.robux || 0, title: shown,
        key: p ? 'p:' + p.id : 't:' + bbbNorm(shown), image: p && p.image ? window.imgUrl(p.image) : (res && res.cover_image_url) || '',
        cat: cat || 'Uncategorised', buyer: o.buyer || '', buyerName: o.buyerName || '', order: o.order });
    }
    ORDERS.forEach(function (o) {
      if (o.isTest || o.status !== 'completed' || o.source === 'granted') return;
      var t = Date.parse(o.paidAt || o.date), rb = o.currency === 'robux', who = o.userId || o.userEmail;
      var items = o.items && o.items.length ? o.items : [{ slug: o.productId, title: o.title }];
      var sh = items.length > 1 ? orderShares(items.map(function (it) { var p = findProduct(it.slug); return p && p.priceNum > 0 ? p.priceNum : 0; })) : [1];
      items.forEach(function (it, j) {
        add({ pf: 'site', t: t, id: it.slug, title: it.title, aud: rb ? 0 : usdToAudAt((Number(o.total) || 0) * sh[j], t), robux: rb ? rbxNet(o.totalRobux) * sh[j] : 0,
          buyer: who ? 'site:' + who : '', buyerName: o.userName, order: 'site:' + o.id });
      });
    });
    if (BBB.configured) BBB.purchases.forEach(function (p) {
      if (!bbbIsUsd(p)) return;
      var t = Date.parse(p.purchased_at), res = resById[String(p.resource_id)];
      add({ pf: 'builtbybit', t: t, id: null, title: res ? res.title : bbbTitle(p, {}), res: res, aud: usdToAudAt(p.price, t),
        buyer: p.buyer_id ? 'bbb:' + p.buyer_id : '', buyerName: p.buyer_name, order: 'bbb:' + p.purchase_id });
    });
    PSALES.forEach(function (s) {
      if (s.status === 'refunded') return;
      var rb = s.currency === 'ROBUX', names = saleNames(s), sh = saleShares(s, names);
      names.forEach(function (raw, j) {
        var nm = canonName(raw, rb ? 0 : s.usd * sh[j]);
        add({ pf: s.platform, t: s.t, id: names.length > 1 ? null : s.productId, title: nm, aud: rb ? 0 : usdToAudAt(s.usd * sh[j], s.t), robux: rb ? psRbx(s) * sh[j] : 0,
          buyer: s.buyer ? s.platform + ':' + String(s.buyer).toLowerCase() : '', buyerName: s.buyer, order: s.platform + ':' + s.id });
      });
    });
    AN_ITEMS = { a: ORDERS, b: BBB.purchases, c: PSALES, d: prods, e: BBB.resources, f: FX_KEYS, g: BBB_LINK, list: list };
    return list;
  }
  function anIn(list, s, e) {
    s = s ? s.getTime() : -Infinity; e = e ? e.getTime() : Infinity;
    return list.filter(function (x) { return x.t >= s && x.t < e; });
  }
  function anSum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  // How evenly something is spread over n slots, 0 (all in one) to 100 (even):
  // the Shannon entropy of the shares over its maximum.
  function divScore(vals) {
    var tot = anSum(vals);
    if (!(tot > 0) || vals.length < 2) return null;
    var h = 0;
    vals.forEach(function (v) { if (v > 0) { var p = v / tot; h -= p * Math.log(p); } });
    return Math.round(h / Math.log(vals.length) * 100);
  }
  function ptsDelta(cur, prev, w) {
    if (!w.prevStart || cur == null || prev == null) return '';
    var d = cur - prev;
    if (Math.abs(d) < 1) return '';
    var cls = d > 0 ? 'up' : 'down';
    return '<span class="adm-kpi-delta ' + cls + '">' + homeIcon(cls === 'up' ? 'arrow_upward' : 'arrow_downward', 13) + Math.abs(d) + ' pts</span><span class="adm-kpi-cmp">vs previous ' + anRangeWord() + '</span>';
  }
  function chgChip(cur, prev) {
    if (!prev) return cur ? '<span class="adm-chg up">New</span>' : '';
    var p = (cur - prev) / prev * 100;
    if (Math.abs(p) < 0.5) return '';
    var cls = p > 0 ? 'up' : 'down';
    return '<span class="adm-chg ' + cls + '">' + homeIcon(cls === 'up' ? 'arrow_upward' : 'arrow_downward', 12) + fmtPctAbs(p) + '</span>';
  }
  // One headline figure inside a panel.
  function anFig(label, value, suffix, delta, sub) {
    return '<div class="adm-an-fig"><span class="adm-an-fig-label">' + esc(label) + '</span>' +
      '<span class="adm-an-fig-val"><b>' + value + '</b>' + (suffix ? '<em>' + suffix + '</em>' : '') + '</span>' +
      (delta ? '<span class="adm-kpi-line">' + delta + '</span>' : '') +
      (sub ? '<span class="adm-an-fig-sub">' + sub + '</span>' : '') + '</div>';
  }
  function anEmpty(msg) { return '<p class="adm-empty">' + esc(msg) + '</p>'; }
  function moneyBoth(aud, robux) { return robux ? (aud ? fmtA(aud) + '<span class="adm-rbx"> | ' + robuxRaw(robux) + '</span>' : robuxRaw(robux)) : fmtA(aud); }

  // Best sellers across every platform; the same product on several platforms shares a row.
  function renderAnTop(w) {
    var box = $('admBestSellers'); if (!box) return;
    var map = {};
    var topSub = $('admAnTopSub'); if (topSub) topSub.textContent = AN_PF.top === 'all' ? 'Every platform' : anPfLabel('top');
    anIn(anAllItems(), w.start, w.end).forEach(function (x) {
      if (!anPfOk('top', x.pf)) return;
      var m = map[x.key] = map[x.key] || { title: x.title, image: '', pfs: {}, aud: 0, robux: 0, units: 0 };
      if (!m.image) m.image = x.image;
      m.pfs[x.pf] = true; m.aud += x.aud; m.robux += x.robux; m.units++;
    });
    // Robux sales count at their DevEx value in the A$ figure; the Robux (what the group
    // received after Roblox's cut) shows under it.
    var all = Object.keys(map).map(function (k) { var m = map[k]; m.v = anVal(m.aud, m.robux); return m; })
      .sort(function (a, b) { return (b.v - a.v) || (b.units - a.units); });
    var cnt = $('admBestCount'); if (cnt) cnt.textContent = '';
    box.innerHTML = all.length ? all.slice(0, 20).map(function (p, i) {
      var img = p.image || bbbCoverFor(p.title);
      var pfs = HOME_PLATFORMS.filter(function (x) { return p.pfs[x.key]; }).map(function (x) { return '<span title="' + esc(x.label) + '">' + pfMark(x.key) + '</span>'; }).join('');
      return '<div class="adm-an-prod"><span class="adm-an-rank">' + (i + 1) + '</span>' +
        '<span class="adm-or-thumb"' + (img ? ' style="background-image:url(\'' + esc(cssUrl(img)) + '\')"' : '') + '></span>' +
        '<span class="adm-an-pname"><b title="' + esc(p.title) + '">' + esc(p.title) + '</b><span class="adm-an-pfs">' + pfs + '<em>' + plural(p.units, 'sale') + '</em></span></span>' +
        '<span class="adm-an-pval">' + fmtA(p.v) + (p.robux ? '<small title="' + esc(robuxRaw(p.robux) + ' after Roblox\'s cut, ' + fmtA(anVal(0, p.robux)) + ' at DevEx') + '">' + robuxRaw(p.robux) + '</small>' : '') + '</span></div>';
    }).join('') : anEmpty('No sales in this range.');
  }

  // A donut: one slice per share, a hairline of surface between slices, the
  // total in the middle. Each slice carries its own hover text.
  window.__admDonutTip = function (tip, s) {
    var raw = s.getAttribute('data-tip') || '', cut = raw.indexOf('|');
    var h = document.createElement('h4'), d = document.createElement('div');
    h.textContent = cut < 0 ? raw : raw.slice(0, cut);
    var body = cut < 0 ? '' : raw.slice(cut + 1);
    if (s.getAttribute('data-tip-html') === '1') {
      var t = document.createElement('template');
      t.innerHTML = body;
      Array.prototype.forEach.call(t.content.childNodes, function (n) {
        if (n.nodeName === 'BR') d.appendChild(document.createElement('br'));
        else if (n.nodeName === 'SMALL') { var sm = document.createElement('small'); sm.textContent = n.textContent; d.appendChild(sm); }
        else d.appendChild(document.createTextNode(n.textContent));
      });
    } else d.textContent = body;
    tip.textContent = '';
    tip.appendChild(h);
    tip.appendChild(d);
  };
  function donutSvg(slices, o) {
    var size = o.size || 168, r = size / 2, ri = r * 0.62, cx = r, cy = r;
    var tot = anSum(slices.map(function (s) { return s.v; }));
    var out = '<svg class="adm-donut" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(o.aria || '') + '">';
    if (!(tot > 0)) out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((r + ri) / 2) + '" fill="none" style="stroke-width:' + (r - ri) + 'px" class="adm-donut-empty"/>';
    else {
      var live = slices.filter(function (s) { return s.v > 0; }), a0 = -Math.PI / 2;
      live.forEach(function (s) {
        // tipHtml: the slice's tip is already escaped HTML (a line break and a small note).
        var tip = esc(s.label) + '|' + (s.tipHtml ? esc(s.tip) : esc(s.tip || sharePct(s.v / tot * 100)));
        if (live.length === 1) {
          // One source has it all: a full ring (an arc can't close on itself).
          out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((r + ri) / 2) + '" fill="none" style="stroke:' + s.color + ';stroke-width:' + (r - ri) + 'px" data-tip="' + tip + (s.tipHtml ? '" data-tip-html="1' : '') + '"/>';
          return;
        }
        var a1 = a0 + s.v / tot * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0;
        function pt(rad, a) { return (cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2); }
        out += '<path d="M' + pt(r, a0) + 'A' + r + ' ' + r + ' 0 ' + big + ' 1 ' + pt(r, a1) + 'L' + pt(ri, a1) + 'A' + ri + ' ' + ri + ' 0 ' + big + ' 0 ' + pt(ri, a0) + 'Z" style="fill:' + s.color + '" data-tip="' + tip + (s.tipHtml ? '" data-tip-html="1' : '') + '"/>';
        a0 = a1;
      });
    }
    out += '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" class="adm-donut-num">' + esc(o.center || '') + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" class="adm-donut-sub">' + esc(o.sub || '') + '</text></svg>';
    var marks = '', b0 = -Math.PI / 2;
    if (tot > 0) slices.forEach(function (s) {
      if (!(s.v > 0)) return;
      var b1 = b0 + s.v / tot * Math.PI * 2, mid = (b0 + b1) / 2, rr = (r + ri) / 2;
      if (s.mark && s.v / tot >= 0.06) marks += '<span class="adm-donut-mark" style="left:' + (cx + rr * Math.cos(mid)).toFixed(1) + 'px;top:' + (cy + rr * Math.sin(mid)).toFixed(1) + 'px">' + s.mark + '</span>';
      b0 = b1;
    });
    return '<div class="adm-donut-wrap" style="width:' + size + 'px;height:' + size + 'px">' + out + marks + '</div>';
  }
  // Hover text for any donut slice on the Analytics page.
  (function wireDonuts() {
    var panel = $('adm-panel-analytics'); if (!panel) return;
    var tip = document.createElement('div');
    tip.className = 'adm-pc-tip adm-donut-tip'; tip.hidden = true;
    document.body.appendChild(tip);
    panel.addEventListener('mouseover', function (e) {
      var s = e.target.closest && e.target.closest('.adm-donut [data-tip]');
      if (!s) { tip.hidden = true; return; }
      window.__admDonutTip(tip, s);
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
  })();

  // Platform mix: how much of the revenue and of the orders each platform carries.
  function renderAnMix(sales, w) {
    var box = $('admAnMix'); if (!box) return;
    var keys = HOME_PLATFORMS.map(function (p) { return p.key; });
    function tally(s, e) { return keys.map(function (k) { return sumSales(sales, s, e, k); }); }
    var cur = tally(w.start, w.end), prev = w.prevStart ? tally(w.prevStart, w.prevEnd) : null;
    // Revenue counts Robux (Parcel, coldd.dev Robux orders) at its DevEx value; the hover says
    // how much of it was Robux.
    // Revenue is net: each platform's sales less the fees it and the payment processors took.
    var rev = cur.map(function (r, i) { return Math.max(0, anVal(r.aud, r.robux) - anFeesIn(w.start, w.end, keys[i])); }), ord = cur.map(function (r) { return r.n; });
    var totA = anSum(rev), totN = anSum(ord);
    if (!totN) { box.innerHTML = anEmpty('No sales in this range.'); return; }
    var revS = divScore(rev), ordS = divScore(ord);
    var revP = prev ? divScore(prev.map(function (r, i) { return Math.max(0, anVal(r.aud, r.robux) - anFeesIn(w.prevStart, w.prevEnd, keys[i])); })) : null, ordP = prev ? divScore(prev.map(function (r) { return r.n; })) : null;
    function robuxNote(i) {
      var rb = cur[i].robux;
      return rb ? robuxRaw(rb) + ' after Roblox\'s cut = ' + fmtA(anVal(0, rb)) + ' at DevEx' : '';
    }
    function lead(vals, tot, verb) {
      if (!tot) return 'No revenue in this range';
      var i = vals.indexOf(Math.max.apply(null, vals));
      return esc(HOME_PLATFORMS[i].label) + ' ' + verb + ' ' + sharePct(vals[i] / tot * 100);
    }
    function slices(vals, tot, money) {
      return keys.map(function (k, i) {
        var note = money ? robuxNote(i) : '';
        return { v: vals[i], color: pfVar(k), label: HOME_PLATFORMS[i].label, mark: pfMark(k), tipHtml: true,
          tip: esc(sharePct(tot ? vals[i] / tot * 100 : 0) + ', ' + (money ? fmtA(vals[i]) : plural(vals[i], 'order'))) + (note ? '<br><small>' + esc(note) + '</small>' : '') };
      });
    }
    box.innerHTML = '<div class="adm-an-figs">' +
        anFig('Revenue spread', revS == null ? '–' : revS, revS == null ? '' : '/ 100', ptsDelta(revS, revP, w), lead(rev, totA, 'brings in')) +
        anFig('Order spread', ordS == null ? '–' : ordS, ordS == null ? '' : '/ 100', ptsDelta(ordS, ordP, w), lead(ord, totN, 'takes')) + '</div>' +
      '<div class="adm-pies">' +
        '<figure class="adm-pie">' + donutSvg(slices(rev, totA, true), { aria: 'Revenue share by platform', center: totA ? fmtA(totA, true) : 'A$0', sub: 'net revenue' }) + '<figcaption>Net revenue</figcaption></figure>' +
        '<figure class="adm-pie">' + donutSvg(slices(ord, totN, false), { aria: 'Order share by platform', center: num(totN), sub: totN === 1 ? 'order' : 'orders' }) + '<figcaption>Orders</figcaption></figure>' +
      '</div>' +
      '<div class="adm-mix-table" role="table" aria-label="Share of revenue and orders by platform">' +
        '<div class="adm-mix-row is-head" role="row"><span role="columnheader">Platform</span><span role="columnheader">Revenue</span><span role="columnheader">Orders</span></div>' +
        keys.map(function (k, i) {
          return '<div class="adm-mix-row" role="row" style="--pf:' + pfVar(k) + '"><span role="cell" class="adm-pf"><b class="adm-dot"></b>' + pfMark(k) + esc(HOME_PLATFORMS[i].label) + '</span>' +
            '<span role="cell"' + (robuxNote(i) ? ' title="' + esc(fmtA(rev[i]) + ': ' + robuxNote(i)) + '"' : '') + '>' + (totA ? sharePct(rev[i] / totA * 100) : '–') + '</span><span role="cell">' + sharePct(ord[i] / totN * 100) + '</span></div>';
        }).join('') + '</div>';
  }

  // Order volume: orders per hour, day, week or month (the pills; the range
  // picks a sensible one until one is chosen), stacked by platform. A grouping
  // that would draw more than 750 bars for the range is switched off.
  var VOL_GRAIN = '';
  try { VOL_GRAIN = localStorage.getItem('coldd_admin_vol_grain_v1') || ''; } catch (_) {}
  var VOL_MAX = 750;
  function volAuto() { return RANGE_DAYS === 1 ? 'hour' : RANGE_DAYS && RANGE_DAYS <= 90 ? 'day' : 'month'; }
  function volFloor(d, g) {
    d = new Date(d);
    if (g === 'hour') { d.setMinutes(0, 0, 0); return d; }
    d.setHours(0, 0, 0, 0);
    if (g === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    if (g === 'month') d.setDate(1);
    return d;
  }
  function volNext(d, g) {
    d = new Date(d);
    if (g === 'hour') d.setHours(d.getHours() + 1);
    else if (g === 'day') d.setDate(d.getDate() + 1);
    else if (g === 'week') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    return d;
  }
  function volStart(sales, g) {
    if (RANGE_DAYS && g !== 'month') return RANGE_DAYS === 1 ? new Date(Date.now() - 23 * 3600000) : new Date(Date.now() - (RANGE_DAYS - 1) * DAY_MS);
    return new Date(sales.reduce(function (m, x) { return x.t < m ? x.t : m; }, Date.now()));
  }
  function volCount(sales, g) {
    var span = Date.now() - volStart(sales, g).getTime();
    return Math.ceil(span / (g === 'hour' ? 3600000 : g === 'day' ? DAY_MS : g === 'week' ? 7 * DAY_MS : 30.4 * DAY_MS)) + 1;
  }
  function volBuckets(sales, g) {
    var out = [], s = volFloor(volStart(sales, g), g), now = Date.now();
    while (s.getTime() <= now && out.length < VOL_MAX + 2) {
      var e = volNext(s, g), lab;
      if (g === 'hour') lab = { short: s.toLocaleTimeString('en-AU', { hour: 'numeric' }), long: s.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) };
      else if (g === 'day') lab = { short: s.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }), long: s.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'long' }) };
      else if (g === 'week') lab = { short: s.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }), long: 'Week of ' + s.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) };
      else lab = { short: s.toLocaleDateString('en-AU', { month: 'short', year: '2-digit' }), long: s.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) };
      out.push({ start: s, end: e, short: lab.short, long: lab.long });
      s = e;
    }
    var n = out.length;
    return { buckets: out, step: Math.max(1, Math.ceil(n / 8)) };
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#admVolGrain [data-grain]');
    if (!b || b.disabled) return;
    VOL_GRAIN = b.getAttribute('data-grain');
    try { localStorage.setItem('coldd_admin_vol_grain_v1', VOL_GRAIN); } catch (_) {}
    renderAnalytics();
  });
  function renderAnVolume(sales, w) {
    var box = $('admVolChart'); if (!box) return;
    var grain = VOL_GRAIN && volCount(sales, VOL_GRAIN) <= VOL_MAX ? VOL_GRAIN : volAuto();
    document.querySelectorAll('#admVolGrain [data-grain]').forEach(function (btn) {
      var g = btn.getAttribute('data-grain'), tooMany = volCount(sales, g) > VOL_MAX;
      btn.classList.toggle('active', g === grain);
      btn.setAttribute('aria-pressed', String(g === grain));
      btn.disabled = tooMany;
      btn.title = tooMany ? 'Too many bars for this range; pick a shorter range' : '';
    });
    var b = volBuckets(sales, grain), buckets = b.buckets, n = buckets.length;
    var first = buckets[0].start.getTime(), ends = buckets.map(function (x) { return x.end.getTime(); }), last = ends[n - 1];
    var series = HOME_PLATFORMS.filter(function (p) { return anPfOk('vol', p.key); }).map(function (p) { return { key: p.key, label: p.label, data: buckets.map(function () { return 0; }) }; });
    var at = {}; series.forEach(function (s, i) { at[s.key] = i; });
    sales.forEach(function (x) {
      if (x.t < first || x.t >= last || at[x.pf] == null) return;
      var lo = 0, hi = n - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (x.t < ends[mid]) hi = mid; else lo = mid + 1; }
      series[at[x.pf]].data[lo] += x.n;
    });
    // The same line chart as Sales by platform: one line of all orders, and each
    // platform's orders on hover.
    var allOrders = buckets.map(function (_, i) { return anSum(series.map(function (s) { return s.data[i]; })); });
    box.__chart = { buckets: buckets, step: b.step, single: true, intTicks: true, aria: 'Orders over the selected range',
      axis: function (t) { return axisNum(t); },
      series: [{ key: 'orders', label: 'Orders', color: 'var(--info)', data: allOrders, total: anSum(allOrders) }],
      tip: function (i) {
        return series.map(function (s) { return '<div style="--pf:' + pfVar(s.key) + '"><i></i>' + esc(s.label) + '<b>' + num(s.data[i]) + '</b></div>'; }).join('') +
          '<div class="adm-pc-tip-total">' + (AN_PF.vol === 'all' ? 'All platforms' : esc(anPfLabel('vol'))) + '<b>' + plural(allOrders[i], 'order') + '</b></div>';
      } };
    drawPlatChart(box);
    var totals = buckets.map(function (_, i) { return anSum(series.map(function (s) { return s.data[i]; })); });
    var cur = sumSales(sales, w.start, w.end), prev = w.prevStart ? sumSales(sales, w.prevStart, w.prevEnd) : null;
    var unit = grain;
    var per = cur.n / Math.max(1, n);
    var bi = totals.indexOf(Math.max.apply(null, totals));
    var stats = $('admVolStats');
    if (stats) stats.innerHTML = anFig('Orders', num(cur.n), '', anDelta(cur.n, prev && prev.n, w), '') +
      anFig('A' + (unit === 'hour' ? 'n hour' : ' ' + unit) + ' on average', per >= 10 ? num(Math.round(per)) : (Math.round(per * 10) / 10).toString(), '', '', RANGE_DAYS ? '' : 'Since the first sale') +
      anFig('Busiest ' + unit, totals[bi] ? num(totals[bi]) : '–', totals[bi] ? (totals[bi] === 1 ? 'order' : 'orders') : '', '', totals[bi] ? esc(buckets[bi].long) : '');
    var leg = $('admVolLegend');
    if (leg) leg.innerHTML = series.map(function (s) {
      return '<span style="--pf:' + pfVar(s.key) + '"><i></i>' + esc(s.label) + '<b>' + num(anSum(s.data)) + '</b></span>';
    }).join('');
  }
  wirePlatChart($('admVolChart'));

  // Return rate: the share of buyers in each period who had bought before. A buyer is matched
  // within one platform. Orders by the same buyer less than 5 minutes apart are one visit (a cart
  // split into several orders, a double click), so only real comebacks count. Worked out from
  // every stored sale, so the history is there from the start.
  var RET_GAP_MS = 5 * 60 * 1000;
  var RET_GRAIN = '';
  try { RET_GRAIN = localStorage.getItem('coldd_admin_ret_grain_v1') || ''; } catch (_) {}
  var RET_CACHE = { src: null, list: [], by: {} };
  function retVisits() {
    var items = anAllItems();
    if (RET_CACHE.src === items) return RET_CACHE.list;
    // One entry per order (its items' value added up), then orders under 5 minutes apart join one visit.
    var by = {}, ord = {}, out = [];
    items.forEach(function (x) {
      if (!x.buyer || !isFinite(x.t)) return;
      var o = ord[x.order];
      if (!o) { o = ord[x.order] = { id: x.order, pf: x.pf, t: x.t, v: 0, aud: 0, rbx: 0, items: [], name: '' }; (by[x.buyer] = by[x.buyer] || []).push(o); }
      o.v += anVal(x.aud, x.robux); o.aud += x.aud; o.rbx += x.robux; o.items.push(x);
      if (!o.name && x.buyerName) o.name = x.buyerName;
    });
    // A visit also keeps its orders, items and buyer name, its number for that buyer (n) and
    // when the buyer's order before it was (prev), for the Returning orders list.
    Object.keys(by).forEach(function (b) {
      var last = -Infinity, k = 0, cur = null;
      by[b].sort(function (p, q) { return p.t - q.t; }).forEach(function (o) {
        if (o.t - last >= RET_GAP_MS) {
          cur = { buyer: b, pf: o.pf, t: o.t, v: o.v, aud: o.aud, rbx: o.rbx, items: o.items.slice(), orders: [o.id], name: o.name, back: k > 0, n: k + 1, prev: k > 0 ? last : null };
          out.push(cur); k++;
        } else if (cur) { cur.v += o.v; cur.aud += o.aud; cur.rbx += o.rbx; cur.items = cur.items.concat(o.items); cur.orders.push(o.id); if (!cur.name) cur.name = o.name; }
        last = o.t;
      });
    });
    var byV = {};
    out.forEach(function (v) { (byV[v.buyer] = byV[v.buyer] || []).push(v); });
    RET_CACHE = { src: items, list: out, by: byV };
    return out;
  }
  // Time between a buyer's orders (every order, before the 5-minute merge), for the bands.
  var RET_BANDS = [[15, '5m', '5 to 15 minutes'], [30, '30m', '15 to 30 minutes'], [60, '1h', '30 minutes to an hour'], [1440, '24h', '1 hour to a day'],
    [10080, '1w', '1 day to a week'], [43200, '1m', '1 week to a month'], [131400, '3m', '1 to 3 months'], [262800, '6m', '3 to 6 months'], [Infinity, '1y', 'More than 6 months']];
  var RET_GAPS = { src: null, list: [] };
  function retGaps() {
    var items = anAllItems();
    if (RET_GAPS.src === items) return RET_GAPS.list;
    var by = {}, ord = {}, out = [];
    items.forEach(function (x) {
      if (!x.buyer || !isFinite(x.t)) return;
      var o = ord[x.order];
      if (!o) { o = ord[x.order] = { t: x.t, v: 0 }; (by[x.buyer] = by[x.buyer] || []).push(o); }
      o.v += anVal(x.aud, x.robux);
    });
    Object.keys(by).forEach(function (b) { var l = by[b].sort(function (p, q) { return p.t - q.t; }); for (var i = 1; i < l.length; i++) out.push({ t: l[i].t, v: l[i].v, min: (l[i].t - l[i - 1].t) / 60000 }); });
    RET_GAPS = { src: items, list: out };
    return out;
  }
  // Buyers seen in a list of visits, and how many of them were coming back.
  function retTally(list) {
    var b = {}, r = { buyers: 0, back: 0 };
    list.forEach(function (v) { var o = b[v.buyer] = b[v.buyer] || { back: false }; if (v.back) o.back = true; });
    Object.keys(b).forEach(function (k) { r.buyers++; if (b[k].back) r.back++; });
    r.rate = r.buyers ? r.back / r.buyers * 100 : 0;
    return r;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#admRetGrain [data-grain]');
    if (!b || b.disabled) return;
    RET_GRAIN = b.getAttribute('data-grain');
    try { localStorage.setItem('coldd_admin_ret_grain_v1', RET_GRAIN); } catch (_) {}
    renderAnalytics();
  });
  // Returning orders: the "Returning buyers" figure opens a list of every comeback visit in the
  // range, newest first. A row expands into that buyer's order history, where each order opens
  // (website orders their page, the rest the info popup).
  var RET_LIST = { open: false, n: 20, key: '', rows: [], exp: {} };
  try { RET_LIST.open = localStorage.getItem('coldd_admin_ret_orders_v1') === '1'; } catch (_) {}
  var RET_CHEV = '<svg class="adm-rto-chev" viewBox="0 -960 960 960" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M480-345 240-585l56-56 184 184 184-184 56 56-240 240Z"/></svg>';
  function retToggle(list) {
    var n = list.filter(function (v) { return v.back; }).length;
    if (!n) return '';
    return '<button type="button" class="adm-rto-toggle" data-ret-toggle aria-controls="admRetOrders" aria-expanded="' + RET_LIST.open + '">' + plural(n, 'returning order') + RET_CHEV + '</button>';
  }
  function retNth(n) { var v = n % 100, s = ['th', 'st', 'nd', 'rd']; return num(n) + (s[(v - 20) % 10] || s[v] || s[0]); }
  function retGapText(ms) {
    var m = ms / 60000, h = m / 60, d = h / 24;
    if (h < 1) return plural(Math.max(1, Math.round(m)), 'minute');
    if (d < 1) return plural(Math.round(h), 'hour');
    if (d < 60) return plural(Math.round(d), 'day');
    if (d < 730) return plural(Math.round(d / 30.44), 'month');
    return plural(Math.round(d / 365.25), 'year');
  }
  // A visit's products, each once, in the order they were bought.
  function retProducts(items) {
    var seen = {}, out = [];
    items.forEach(function (x) { if (!seen[x.key]) { seen[x.key] = 1; out.push(x); } });
    return out;
  }
  function retNames(prods) { return prods.map(function (x) { return x.title; }).join(', ') || 'Unknown product'; }
  function retTitle(prods) { return (prods[0] ? prods[0].title : 'Unknown product') + (prods.length > 1 ? ' + ' + num(prods.length - 1) + ' more' : ''); }
  function retThumb(x, cls) { return '<span class="' + cls + '"' + (x && x.image ? ' style="background-image:url(\'' + esc(cssUrl(x.image)) + '\')"' : '') + '></span>'; }
  function retWhen(t) {
    var d = new Date(t), yr = d.getFullYear() !== new Date().getFullYear();
    return { day: d.toLocaleDateString('en-AU', yr ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }),
      time: d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) };
  }
  // How long the buyer took to order again (a first order has nothing before it).
  function retGapCell(v) {
    return '<span class="adm-rto-gap">' + (v.prev != null ? esc(retGapText(v.t - v.prev)) + '<small>to repurchase</small>' : '–<small>first order</small>') + '</span>';
  }
  function retKey(v) { return v.buyer + '|' + v.t; }
  function retOrderRow(v, i) {
    var prods = retProducts(v.items), w = retWhen(v.t), key = retKey(v), open = !!RET_LIST.exp[key], hid = 'admRtoH' + i;
    var pf = HOME_PLATFORMS.filter(function (p) { return p.key === v.pf; })[0];
    var who = v.name || 'Unnamed buyer', gap = v.prev != null ? retGapText(v.t - v.prev) : '';
    return '<div class="adm-rto-item' + (open ? ' is-open' : '') + '">' +
      '<button type="button" class="adm-ro-row adm-rto-row" data-ret-exp="' + esc(key) + '" aria-expanded="' + open + '" aria-controls="' + hid + '" title="' + esc(retNames(prods)) + '">' +
        '<span class="adm-ro-prod">' + retThumb(prods[0], 'adm-ro-thumb') +
          '<span class="adm-ro-name"><span class="adm-ro-title">' + esc(retTitle(prods)) + '</span><span class="adm-rto-sub">' + esc(retNth(v.n) + ' order') + '</span>' +
          '<span class="adm-ro-meta">' + esc(who + ' · ' + w.day + (gap ? ' · ' + gap + ' to repurchase' : '')) + '</span></span></span>' +
        '<span class="adm-rto-buyer">' + pfMark(v.pf) + '<span><b>' + esc(who) + '</b><small>' + esc(pf ? pf.label : v.pf) + '</small></span></span>' +
        '<span class="adm-ro-amt">' + moneyBoth(v.aud, v.rbx) + '</span>' +
        '<span class="adm-rto-when">' + esc(w.day) + '<small>' + esc(w.time) + '</small></span>' +
        retGapCell(v) + '<span class="adm-rto-end">' + RET_CHEV + '</span>' +
      '</button>' + (open ? retHistory(v, hid) : '') +
    '</div>';
  }
  // Every visit by the row's buyer, newest first; each one opens its order.
  function retHistory(v, hid) {
    var list = ((RET_CACHE.by || {})[v.buyer] || [v]).slice().sort(function (a, b) { return b.t - a.t; });
    var aud = 0, rbx = 0;
    list.forEach(function (h) { aud += h.aud; rbx += h.rbx; });
    return '<div class="adm-rto-hist" id="' + hid + '">' +
      '<div class="adm-rto-hist-head"><b>Order history</b><span>' + esc(v.name || 'Unnamed buyer') + ' · ' + plural(list.length, 'order') + ' · ' + moneyBoth(aud, rbx) + ' in total · since ' + esc(retWhen(list[list.length - 1].t).day) + '</span></div>' +
      '<div class="adm-rto-hist-list">' + list.map(function (h) {
        var prods = retProducts(h.items), w = retWhen(h.t), pics = prods.length > 3 ? prods.slice(0, 2) : prods, more = prods.length - pics.length;
        return '<button type="button" class="adm-rto-h' + (h === v ? ' is-cur' : '') + '" data-ret-order="' + esc(h.orders[0]) + '"' + (h === v ? ' aria-current="true"' : '') + ' title="' + esc(retNames(prods)) + '">' +
          '<span class="adm-rto-thumbs">' + pics.map(function (x) { return retThumb(x, 'adm-rto-th'); }).join('') + (more > 0 ? '<span class="adm-rto-th adm-rto-th-more">+' + num(more) + '</span>' : '') + '</span>' +
          '<span class="adm-ro-name"><span class="adm-ro-title">' + esc(retNames(prods)) + '</span><span class="adm-rto-sub">' + esc(retNth(h.n) + ' order') + '</span>' +
            '<span class="adm-ro-meta">' + esc(w.day + (h.prev != null ? ' · ' + retGapText(h.t - h.prev) + ' to repurchase' : '')) + '</span></span>' +
          '<span class="adm-ro-amt">' + moneyBoth(h.aud, h.rbx) + '</span>' +
          '<span class="adm-rto-when">' + esc(w.day) + '<small>' + esc(w.time) + '</small></span>' +
          retGapCell(h) + '<span class="adm-rto-end">' + homeIcon('chevron_right', 18) + '</span>' +
        '</button>';
      }).join('') + '</div></div>';
  }
  function retOrdersBox() {
    var box = $('admRetOrders'), chart = $('admRetChart');
    if (!box && chart) { box = document.createElement('div'); box.id = 'admRetOrders'; box.className = 'adm-rto'; box.hidden = true; chart.parentNode.insertBefore(box, chart); }
    return box;
  }
  function renderRetOrders(list, w) {
    var key = (w.start ? Math.floor(w.start.getTime() / DAY_MS) : '') + '-' + Math.floor(w.end.getTime() / DAY_MS);
    if (key !== RET_LIST.key) { RET_LIST.key = key; RET_LIST.n = 20; }
    RET_LIST.rows = list.filter(function (v) { return v.back; }).sort(function (a, b) { return b.t - a.t; });
    drawRetOrders();
  }
  function drawRetOrders() {
    var box = retOrdersBox(); if (!box) return;
    var rows = RET_LIST.rows, show = !!(RET_LIST.open && rows.length);
    document.querySelectorAll('[data-ret-toggle]').forEach(function (b) { b.setAttribute('aria-expanded', String(show)); });
    box.hidden = !show;
    if (!show) { box.innerHTML = ''; return; }
    var left = rows.length - RET_LIST.n;
    box.innerHTML = '<div class="adm-ro-list">' + rows.slice(0, RET_LIST.n).map(retOrderRow).join('') + '</div>' +
      (left > 0 ? '<button type="button" class="btn btn-ghost adm-btn-sm adm-more-btn" data-ret-more>Show ' + num(Math.min(left, 20)) + ' more (' + num(left) + ' left)</button>' : '');
  }
  function retOpenOrder(id) {
    if (!id) return;
    if (id.indexOf('site:') === 0) { viewOrderId = id.slice(5); showPanel('order-detail', { extra: viewOrderId }); return; }
    var i = id.indexOf(':'), raw = id.slice(i + 1), key = id.slice(0, i) === 'bbb' ? 'bbb:' + raw : 'ps:' + raw + ':0';
    var r = allOrderRows().filter(function (x) { return x.key === key; })[0];
    if (r) openOrderInfo(r);
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-ret-toggle], [data-ret-more], [data-ret-order], [data-ret-exp]');
    if (!t) return;
    if (t.hasAttribute('data-ret-exp')) {
      var k = t.getAttribute('data-ret-exp');
      if (RET_LIST.exp[k]) delete RET_LIST.exp[k]; else RET_LIST.exp[k] = 1;
      drawRetOrders();
      var row = document.querySelector('#admRetOrders [data-ret-exp="' + CSS.escape(k) + '"]');
      if (row) { row.focus({ preventScroll: true }); if (RET_LIST.exp[k] && row.nextElementSibling) row.nextElementSibling.classList.add('is-in'); }
      return;
    }
    if (t.hasAttribute('data-ret-toggle')) {
      RET_LIST.open = !RET_LIST.open;
      try { localStorage.setItem('coldd_admin_ret_orders_v1', RET_LIST.open ? '1' : '0'); } catch (_) {}
      drawRetOrders();
      var box = $('admRetOrders');
      if (box && RET_LIST.open) { box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in'); }
      return;
    }
    if (t.hasAttribute('data-ret-more')) { RET_LIST.n += 20; drawRetOrders(); return; }
    retOpenOrder(t.getAttribute('data-ret-order'));
  });
  function renderAnReturn(w) {
    var box = $('admRetChart'); if (!box) return;
    var visits = retVisits();
    var auto = volAuto() === 'hour' ? 'day' : volAuto();
    var grain = RET_GRAIN && volCount(visits, RET_GRAIN) <= VOL_MAX ? RET_GRAIN : auto;
    document.querySelectorAll('#admRetGrain [data-grain]').forEach(function (btn) {
      var g = btn.getAttribute('data-grain'), tooMany = volCount(visits, g) > VOL_MAX;
      btn.classList.toggle('active', g === grain); btn.setAttribute('aria-pressed', String(g === grain));
      btn.disabled = tooMany; btn.title = tooMany ? 'Too many points for this range; pick a shorter range' : '';
    });
    var stats = $('admRetStats'), leg = $('admRetLegend');
    if (!visits.length) { box.__chart = null; box.innerHTML = anEmpty('No sales name a buyer yet.'); if (stats) stats.innerHTML = ''; if (leg) leg.innerHTML = ''; renderRetOrders([], w); return; }
    var b = volBuckets(visits, grain), buckets = b.buckets, n = buckets.length;
    var ends = buckets.map(function (x) { return x.end.getTime(); }), first = buckets[0].start.getTime(), last = ends[n - 1];
    var inB = buckets.map(function () { return []; });
    visits.forEach(function (v) {
      if (v.t < first || v.t >= last) return;
      var lo = 0, hi = n - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (v.t < ends[mid]) hi = mid; else lo = mid + 1; }
      inB[lo].push(v);
    });
    var tallies = inB.map(retTally), pfs = HOME_PLATFORMS;
    var byPf = inB.map(function (list) { var o = {}; pfs.forEach(function (p) { o[p.key] = retTally(list.filter(function (v) { return v.pf === p.key; })); }); return o; });
    var rates = tallies.map(function (t) { return Math.round(t.rate * 10) / 10; });
    box.__chart = { buckets: buckets, step: b.step, single: true, aria: 'Return rate over the selected range',
      axis: function (t) { return axisNum(t) + '%'; },
      series: [{ key: 'ret', label: 'Return rate', color: 'var(--info)', data: rates, total: anSum(rates) }],
      tip: function (i) {
        return pfs.filter(function (p) { return byPf[i][p.key].buyers; }).map(function (p) {
          var t = byPf[i][p.key];
          return '<div style="--pf:' + pfVar(p.key) + '"><i></i>' + esc(p.label) + '<b>' + pct(t.rate) + ' <small>' + num(t.back) + ' of ' + num(t.buyers) + '</small></b></div>';
        }).join('') + '<div class="adm-pc-tip-total">All platforms<b>' + pct(tallies[i].rate) + '</b></div>' +
          '<p class="adm-pc-tip-note">' + plural(tallies[i].back, 'returning buyer') + ' of ' + num(tallies[i].buyers) + '</p>';
      } };
    drawPlatChart(box);
    function inWin(s, e) { var a = s ? s.getTime() : -Infinity, z = e ? e.getTime() : Infinity; return visits.filter(function (v) { return v.t >= a && v.t < z; }); }
    var curV = inWin(w.start, w.end), prevV = w.prevStart ? inWin(w.prevStart, w.prevEnd) : null;
    var cur = retTally(curV), prev = prevV ? retTally(prevV) : null;
    // Returning revenue: what buyers who had bought before spent in the range (Robux at its DevEx value).
    function backRev(list) { return list.reduce(function (s, v) { return v.back ? s + v.v : s; }, 0); }
    var revBack = backRev(curV), revBackP = prevV ? backRev(prevV) : null;
    if (stats) stats.innerHTML = anFig('Return rate', pct(cur.rate), '', anDelta(cur.rate, prev && prev.rate, w), '') +
      anFig('Returning buyers', num(cur.back), '', anDelta(cur.back, prev && prev.back, w), retToggle(curV)) +
      anFig('Returning revenue', fmtA(revBack, revBack >= 1000), '', anDelta(revBack, revBackP, w), '');
    if (leg) leg.innerHTML = pfs.map(function (p) {
      var t = retTally(inWin(w.start, w.end).filter(function (v) { return v.pf === p.key; }));
      return t.buyers ? '<span style="--pf:' + pfVar(p.key) + '"><i></i>' + esc(p.label) + '<b>' + pct(t.rate) + '</b></span>' : '';
    }).join('');
    renderRetOrders(curV, w);
    // How long buyers took to order again, for repeat orders placed in the range.
    var bandsBox = $('admRetBands');
    if (bandsBox) {
      var s0 = w.start ? w.start.getTime() : -Infinity, e0 = w.end.getTime(), cnt = RET_BANDS.map(function () { return 0; }), money = cnt.slice();
      retGaps().forEach(function (gp) { if (gp.t < s0 || gp.t >= e0 || gp.min < 5) return; for (var i = 0; i < RET_BANDS.length; i++) if (gp.min < RET_BANDS[i][0]) { cnt[i]++; money[i] += gp.v; break; } });
      var totG = anSum(cnt), maxG = Math.max.apply(null, cnt.concat([1]));
      bandsBox.innerHTML = totG ? '<div class="adm-bars" role="table" aria-label="Time before ordering again">' + RET_BANDS.map(function (bd, i) {
        return '<div class="adm-bar-row" role="row" title="' + esc(fmtA(money[i]) + ' from these repeat orders') + '"><span class="adm-bar-name" role="cell">' + bd[1] + '<small>' + esc(bd[2]) + '</small></span>' +
          '<span class="adm-bar-track" role="cell" aria-hidden="true"><i style="width:' + (cnt[i] ? Math.max(1.5, cnt[i] / maxG * 100) : 0).toFixed(1) + '%"></i></span>' +
          '<span class="adm-bar-val" role="cell">' + plural(cnt[i], 'repeat order') + '<small>' + sharePct(cnt[i] / totG * 100) + ' of repeat orders</small></span></div>';
      }).join('') + '</div>' : '';
    }
  }
  wirePlatChart($('admRetChart'));

  // Creator Store payouts come from Roblox's balance (creator-store-sync reads Creator Hub hourly).
  // Roblox gives one owed total, so it is split between payout dates by sale date: a sale is paid in
  // the run on the 1st (about 20:00 UTC) that falls 30 days or more after it. The split always adds
  // up to Roblox's total. Coverage is the share of live products listed on Creator Store.
  function csDay(d) { return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function csRun(t) {
    var d = new Date(t + 30 * DAY_MS), r = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 20);
    return r >= d.getTime() ? r : Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 20);
  }
  function csRunDay(r) { var d = new Date(r); return csDay(new Date(d.getUTCFullYear(), d.getUTCMonth(), 1)); }
  function renderAnCreator() {
    var facts = $('admCsFacts'); if (!facts) return;
    var list = PSALES.filter(function (s) { return s.platform === 'creatorstore' && s.status !== 'refunded' && s.usd > 0; }).map(function (s) {
      return { t: s.t, usd: s.usd, aud: usdToAudAt(s.usd, s.t), net: usdToAudAt(s.net != null ? s.net : s.usd, s.t) };
    });
    var prods = allProducts().filter(function (p) { return p.visible; }), cov = { live: 0, upd: 0 };
    prods.forEach(function (p) { var st = mpStatus(p.dbId, 'creatorstore'); if (st === 'live') cov.live++; else if (st === 'needs_update') cov.upd++; });
    var cpi = PSYNC['creatorstore-payouts'] && PSYNC['creatorstore-payouts'].info;
    var csM = function (x) { return x && x.amount != null ? (x.currency === 'AUD' ? fmtA(x.amount) : x.currency + ' ' + Number(x.amount).toFixed(2)) : '–'; };
    var cb = (cpi && cpi.balance) || {}, cl = cpi && cpi.last, ct = (cpi && cpi.totals) || {}, now = Date.now();
    var paidRun = cl ? Date.UTC(+String(cl.on).slice(0, 4), +String(cl.on).slice(5, 7) - 1, 1, 20) : -Infinity;
    var inFlight = ct.pending && Number(ct.pending.amount) > 0;
    var readAt = cpi && cpi.read_at ? Date.parse(cpi.read_at) : now, runs = {}, seen = 0;
    list.forEach(function (s) {
      var r = csRun(s.t);
      if (r <= paidRun || (inFlight && r <= now)) return;
      var b = runs[r] = runs[r] || { run: r, usd: 0, n: 0 };
      b.usd += s.usd; b.n++;
      if (s.t <= readAt) seen += s.usd;
    });
    var owed = cb.total && cb.total.currency === 'AUD' ? Number(cb.total.amount) : null;
    var perUsd = owed != null && seen > 0 ? owed / seen : null;
    var keys = Object.keys(runs).map(Number).sort(function (a, b) { return a - b; });
    var p1 = keys.length ? runs[keys[0]] : null, p2 = keys.length > 1 ? runs[keys[1]] : null;
    var amt = function (p) { return p && perUsd != null ? fmtA(p.usd * perUsd) : '–'; };
    facts.innerHTML =
      anFig('Upcoming payout', amt(p1), '', '', p1 ? csRunDay(p1.run) + ', ' + plural(p1.n, 'sale') : 'Nothing waiting') +
      anFig('Next payout', amt(p2), '', '', p2 ? csRunDay(p2.run) + ', still adding sales' : 'No sales for it yet') +
      anFig('Last payout', csM(cl), '', '', cl ? csDay(new Date(cl.on + 'T00:00:00')) + (ct.paid ? ', ' + csM(ct.paid) + ' paid in total' : '') : 'None yet') +
      anFig('Coverage', prods.length ? sharePct(cov.live / prods.length * 100) : '–', '', '',
        num(cov.live) + ' of ' + plural(prods.length, 'live product') + ' listed' + (cov.upd ? ', ' + num(cov.upd) + ' to update' : ''));
    var note = $('admCsPaid');
    if (!note) { note = document.createElement('p'); note.id = 'admCsPaid'; note.className = 'adm-hint'; note.style.margin = '0 0 12px'; facts.parentNode.insertBefore(note, facts.nextSibling); }
    note.textContent = cpi ? 'Roblox owes ' + csM(cb.total) + ' (read ' + relTime(cpi.read_at) + '), split between payouts by sale date.' +
      (inFlight ? ' A payout of ' + csM(ct.pending) + ' is on its way.' : '') : 'Waiting for the first read of Roblox\'s balance.';
    note.hidden = !note.textContent;

    var box = $('admCsChart');
    if (box) {
      var b = anBuckets(list), buckets = b.buckets, n = buckets.length;
      var ends = buckets.map(function (x) { return x.end.getTime(); }), first = buckets[0].start.getTime(), last = ends[n - 1];
      var gross = buckets.map(function () { return 0; }), net = gross.slice(), cnt = gross.slice();
      list.forEach(function (s) {
        if (s.t < first || s.t >= last) return;
        var lo = 0, hi = n - 1;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (s.t < ends[mid]) hi = mid; else lo = mid + 1; }
        gross[lo] += s.aud; net[lo] += s.net; cnt[lo]++;
      });
      box.__chart = { buckets: buckets, step: b.step, single: true, aria: 'Creator Store revenue in AU$ over the selected range',
        series: [{ key: 'creatorstore', label: 'Creator Store', color: pfVar('creatorstore'), data: gross, total: anSum(gross) }],
        tip: function (i) {
          return '<div style="--pf:' + pfVar('creatorstore') + '"><i></i>Revenue<b>' + fmtA(gross[i]) + '</b></div>' +
            '<div><i></i>Roblox fees<b>' + fmtA(gross[i] - net[i]) + '</b></div>' +
            '<div class="adm-pc-tip-total">Net revenue<b>' + fmtA(net[i]) + '</b></div>';
        } };
      drawPlatChart(box);
    }

  }
  wirePlatChart($('admCsChart'));

  // Platform fees: what the platforms and payment processors keep from money sales, in AU$
  // at the rate of the sale's day. Robux is not included. Exact where the platform reports
  // it: Creator Store and Payhip nets, BuiltByBit's platform fee and featured-ad fee
  // (AdFeePayment; ad credit BuiltByBit covered is not a cost), ClearlyDev's net from its transactions ledger.
  // Estimated from published rates where it does not (XF_RATE): BuiltByBit's gateway fee for methods its table does not list,
  // ClearlyDev sales without a net yet, Parcel's and coldd.dev's card, PayPal and
  // crypto fees. Discounts are not fees (that money never reached us as a sale), so they are left out.
  var XF_CATS = [
    { key: 'proc', label: 'Payment Processor Fees', color: 'var(--pf-site)' },
    { key: 'payhip', label: 'Payhip Fees', color: 'var(--pf-payhip)' },
    { key: 'parcel', label: 'Parcel Fees', color: 'var(--pf-parcel)' },
    { key: 'creatorstore', label: 'Creator Store Fees', color: 'var(--pf-creatorstore)' },
    { key: 'clearlydev', label: 'ClearlyDev Fees', color: 'var(--pf-clearlydev)' },
    { key: 'bbb', label: 'BuiltByBit Fees', color: 'var(--pf-builtbybit)' },
    { key: 'bbbad', label: 'BuiltByBit Advertising', color: '#f08c2e' }
  ];
  // The platform each fee comes out of (Net sales by platform).
  var XF_PF = { proc: 'site', payhip: 'payhip', parcel: 'parcel', creatorstore: 'creatorstore', clearlydev: 'clearlydev', bbb: 'builtbybit', bbbad: 'builtbybit' };
  // Platform and processor fees taken in a window, in AU$ (one platform, or all of them).
  function anFeesIn(start, end, pf) {
    var s = start ? start.getTime() : -Infinity, e = end ? end.getTime() : Infinity;
    return extFees().reduce(function (sum, x) { return x.t >= s && x.t < e && (!pf || XF_PF[x.cat] === pf) ? sum + x.aud : sum; }, 0);
  }
  // Gross and Net sales charts: the lines picked in the platform menu. Global ('all') is every
  // platform added up; Robux joins a line at the DevEx rate, the hover keeps A$ and R$ apart.
  function anPickSeries(ch, sel) {
    var b = ch.buckets, every = ch.series, global = sel.indexOf('all') >= 0;
    var rate = function (i) { return DEVEX_USD_PER_ROBUX * audRateOn(b[i].start.getTime()); };
    var withPlot = function (s) {
      if (s.robuxTotal) s.plot = s.data.map(function (v, i) { return v + (s.robux[i] || 0) * rate(i); });
      return s;
    };
    var sumAt = function (f) { return b.map(function (_, i) { return every.reduce(function (a, s) { return a + (f(s)[i] || 0); }, 0); }); };
    var out = [];
    if (global) {
      var data = sumAt(function (s) { return s.data; }), rbx = sumAt(function (s) { return s.robux; });
      out.push(withPlot({ key: 'all', label: 'All platforms', color: 'var(--ok)', data: data, robux: rbx, total: anSum(data), robuxTotal: anSum(rbx) }));
    }
    every.forEach(function (s) { if (sel.indexOf(s.key) >= 0) out.push(withPlot(s)); });
    ch.series = out;
    ch.single = out.length === 1;
    ch.tip = function (i) {
      var rows = global ? every : out, aud = 0, rb = 0;
      rows.forEach(function (s) { aud += s.data[i]; rb += s.robux[i] || 0; });
      var html = rows.map(function (s) { return '<div style="--pf:' + pfVar(s.key) + '"><i></i>' + esc(s.label) + '<b>' + pfValue(s.key, s.data[i], s.robux[i]) + '</b></div>'; }).join('');
      if (global || rows.length > 1) html += '<div class="adm-pc-tip-total">' + (global ? 'All platforms' : 'Total') + '<b>' + fmtA(aud + rb * rate(i)) + '</b></div>' +
        (rb ? '<p class="adm-pc-tip-note">Includes ' + RBX_IC + ' ' + num(rb) + '</p>' : '');
      return html;
    };
    return ch;
  }
  // A platform chart's money less the fees taken from it (never below zero).
  function anNetOff(ch) {
    var b = ch.buckets, n = b.length, first = b[0].start.getTime(), ends = b.map(function (x) { return x.end.getTime(); }), last = ends[n - 1], at = {};
    ch.series.forEach(function (s) { at[s.key] = s; });
    extFees().forEach(function (x) {
      var s = at[XF_PF[x.cat]]; if (!s || x.t < first || x.t >= last) return;
      var lo = 0, hi = n - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (x.t < ends[mid]) hi = mid; else lo = mid + 1; }
      s.data[lo] -= x.aud;
    });
    ch.series.forEach(function (s) { s.data = s.data.map(function (v) { return Math.max(0, v); }); s.total = anSum(s.data); });
    return ch;
  }
  var XF_RATE = {
    clearlydev: { pct: 0.175, monthlyUsd: 2 },            // pct only for a sale with no recorded net (the ledger averages 17.5%); US$2 every month
    creatorstore: 0.098,                                  // only for a sale with no recorded net
    payhip: 0.143,                                        // only for a sale with no recorded net
    stripe: { pct: 0.035 + 0.02, fixedAud: 0.30 },        // international card + conversion to AU$
    paypal: { pct: 0.036, fixedAud: 0.30 },
    nowpayments: 0.005,
    coinbase: 0.01
  };
  // BuiltByBit's gateway fee for each payment method (creators.builtbybit.com/fees): a percentage and
  // a US$ fixed fee per checkout, the fixed part split across a cart's items by value. A method the
  // table does not list (BLIK, CashApp, crypto, Klarna...) uses the card rate.
  var BBB_GATEWAY = { 'credit/debit cards': [0.0249, 0.30], 'paypal': [0.0249, 0.40], 'pix': [0.0205, 0.20], 'alipay': [0.04, 0.26],
    'banco do brasil': [0.0335, 0.20], 'bancontact': [0, 0.55], 'belfius direct net': [0.016, 0.45], 'boleto bancario': [0.0345, 0.20], 'bradesco': [0.0335, 0.20],
    'efecty': [0.071, 0.20], 'eps': [0.02, 0.45], 'giropay': [0.02, 0.45], 'ideal': [0, 0.45], 'itau': [0.0335, 0.20], 'kbc/cbc': [0.016, 0.20], 'mach': [0.049, 0.20],
    'mercado pago': [0.041, 0.20], 'mercado pago (mx)': [0.057, 0.20], 'multicaja': [0.05, 0.20], 'nequi': [0.045, 0.20], 'oxxo': [0.042, 0.20], 'pegoefectivo': [0.049, 0.20],
    'pagofacil': [0.049, 0.20], 'paymaya wallet': [0.0349, 0.25], 'picpay': [0.0325, 0.20], 'przelewy24': [0.03, 0.45], 'pse': [0.067, 0.20], 'rapipago': [0.0445, 0.20],
    'sencillito': [0.051, 0.20], 'sepa bank transfer': [0, 0.45], 'servipag': [0.05, 0.20], 'sofort banking': [0.024, 0.45], 'spei bank transfers': [0.025, 0.20],
    'trustly': [0.04, 0.20], 'twint': [0.0285, 0.20], 'viabaloto': [0.06, 0.20], 'webpay': [0.05, 0.20] };
  function bbbGatewayRate(g) { return BBB_GATEWAY[String(g || '').trim().toLowerCase()] || BBB_GATEWAY['credit/debit cards']; }
  var XF_CACHE = { src: [], rows: null };
  function extFees() {
    var src = [ORDERS, BBB.purchases, PSALES, BBB.configured];
    if (XF_CACHE.rows && src.every(function (v, i) { return v === XF_CACHE.src[i]; })) return XF_CACHE.rows;
    var R = XF_RATE, out = [];
    function add(cat, t, aud, gross, n, src) { if (aud > 0 && isFinite(t)) out.push({ cat: cat, t: t, aud: aud, gross: gross, n: n, src: src || '' }); }
    ORDERS.forEach(function (o) {
      if (o.isTest || o.status !== 'completed' || o.source === 'granted' || o.currency === 'robux') return;
      var t = Date.parse(o.paidAt || o.date), aud = usdToAudAt(o.total, t);
      if (!(aud > 0)) return;
      var p = String(o.paymentProvider || '').toLowerCase(), c = String(o.cryptoProvider || '').toLowerCase();
      // The processor's own fee when it was recorded (Stripe balance transaction, PayPal capture), else its published rate.
      var fx = o.processorFee, fc = String(o.processorFeeCur || '').toUpperCase();
      var f = fx != null && fc === 'AUD' ? fx : fx != null && fc === 'USD' ? usdToAudAt(fx, t)
        : p === 'paypal' ? aud * R.paypal.pct + R.paypal.fixedAud
        : p === 'crypto' ? aud * (c === 'coinbase' ? R.coinbase : R.nowpayments)
        : aud * R.stripe.pct + R.stripe.fixedAud;
      add('proc', t, f, aud, 1);
    });
    if (BBB.configured) {
      var cart = {};
      BBB.purchases.forEach(function (p) { if (bbbIsUsd(p) && p.price > 0 && p.external_tid) cart[p.external_tid] = (cart[p.external_tid] || 0) + p.price; });
      BBB.purchases.forEach(function (p) {
        if (!bbbIsUsd(p)) return;
        var t = Date.parse(p.purchased_at);
        if (!(p.price > 0)) return;
        var share = p.external_tid && cart[p.external_tid] ? p.price / cart[p.external_tid] : 1;
        var gross = usdToAudAt(p.price, t);
        var gw = bbbGatewayRate(p.gateway);
        add('bbb', t, usdToAudAt(p.fee + p.price * gw[0] + gw[1] * share, t), gross, 1);
        if (p.adFee > 0) add('bbbad', t, usdToAudAt(p.adFee, t), gross, 1);
      });
    }
    var cdFirst = Infinity;
    PSALES.forEach(function (s) {
      if (s.status === 'refunded' || s.currency === 'ROBUX' || !(s.usd > 0)) return;
      var gross = usdToAudAt(s.usd, s.t), fee = function (rate) { return usdToAudAt(s.net != null ? s.usd - s.net : s.usd * rate, s.t); };
      if (s.platform === 'creatorstore') add('creatorstore', s.t, fee(R.creatorstore), gross, 1);
      else if (s.platform === 'clearlydev') { add('clearlydev', s.t, fee(R.clearlydev.pct), gross, 1); if (s.t < cdFirst) cdFirst = s.t; }
      else if (s.platform === 'payhip') add('payhip', s.t, fee(R.payhip), gross, 1);
      else if (s.platform === 'parcel') add('parcel', s.t, gross * R.stripe.pct + R.stripe.fixedAud, gross, 1);
    });
    // ClearlyDev's US$2 monthly charge, on the 1st of every month since the first sale.
    if (isFinite(cdFirst)) {
      var m = new Date(cdFirst); m = new Date(m.getFullYear(), m.getMonth() + 1, 1);
      for (; m.getTime() <= Date.now(); m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) add('clearlydev', m.getTime(), usdToAudAt(R.clearlydev.monthlyUsd, m.getTime()), 0, 0);
    }
    XF_CACHE = { src: src, rows: out };
    return out;
  }
  function renderAnFees(sales, w) {
    var box = $('admFeeChart'), mixBox = $('admFeeMix'); if (!box) return;
    var ofNet = $('admFeeOfNet'); if (ofNet) ofNet.innerHTML = '';
    var rows = extFees(), b = anBuckets(sales), buckets = b.buckets, n = buckets.length;
    var first = buckets[0].start.getTime(), ends = buckets.map(function (x) { return x.end.getTime(); }), last = ends[n - 1];
    var byCat = {}, total = buckets.map(function () { return 0; });
    XF_CATS.forEach(function (c) { byCat[c.key] = buckets.map(function () { return 0; }); });
    rows.forEach(function (x) {
      if (x.t < first || x.t >= last) return;
      var lo = 0, hi = n - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (x.t < ends[mid]) hi = mid; else lo = mid + 1; }
      byCat[x.cat][lo] += x.aud; total[lo] += x.aud;
    });
    if (!total.some(function (v) { return v > 0; })) { box.__chart = null; box.innerHTML = anEmpty('No fees in this range.'); }
    else {
      box.__chart = { buckets: buckets, step: b.step, single: true, aria: 'Platform fees in AU$ over the selected range',
        series: [{ key: 'fees', label: 'Platform fees', color: '#d95926', data: total, total: anSum(total) }],
        tip: function (i) {
          return XF_CATS.filter(function (c) { return byCat[c.key][i] > 0; }).map(function (c) {
            return '<div style="--pf:' + c.color + '"><i></i>' + esc(c.label) + '<b>' + fmtA(byCat[c.key][i]) + '</b></div>';
          }).join('') + '<div class="adm-pc-tip-total">Total<b>' + fmtA(total[i]) + '</b></div>';
        } };
      drawPlatChart(box);
    }
    if (!mixBox) return;
    var s = w.start ? w.start.getTime() : -Infinity, e = w.end ? w.end.getTime() : Infinity, by = {}, spent = 0;
    XF_CATS.forEach(function (c) { by[c.key] = { v: 0, g: 0, src: {} }; });
    rows.forEach(function (x) {
      if (x.t < s || x.t >= e) return;
      var r = by[x.cat]; r.v += x.aud; r.g += x.gross; spent += x.aud;
      if (x.src) r.src[x.src] = (r.src[x.src] || 0) + x.aud;
    });
    var cats = XF_CATS.filter(function (c) { return by[c.key].v > 0; }).sort(function (a, b) { return by[b.key].v - by[a.key].v; });
    if (!cats.length) { mixBox.innerHTML = anEmpty('No fees in this range.'); return; }
    var gross = sumSales(sales, w.start, w.end).aud;
    // Net revenue = gross sales less what the platforms and processors kept.
    var netRev = gross - spent;
    if (ofNet && netRev > 0) { ofNet.innerHTML = '<b>' + sharePct(spent / netRev * 100) + '</b><span>of net revenue</span>'; ofNet.title = fmtA(spent) + ' in platform fees against ' + fmtA(netRev) + ' net revenue (gross sales ' + fmtA(gross) + ' less platform and processor fees)'; }
    var slices = cats.map(function (c) { return { v: by[c.key].v, color: c.color, label: c.label, tip: sharePct(by[c.key].v / spent * 100) + ', ' + fmtA(by[c.key].v) }; });
    mixBox.innerHTML = '<div class="adm-fin-mix">' +
      '<figure class="adm-pie">' + donutSvg(slices, { aria: 'Platform fees by category', center: fmtA(spent, spent >= 1000), sub: gross > 0 ? sharePct(spent / gross * 100) + ' of sales' : 'in fees' }) + '</figure>' +
      '<div class="adm-mix-table" role="table" aria-label="Platform fees by category">' +
        '<div class="adm-mix-row is-head adm-fin-catrow" role="row"><span role="columnheader">Category</span><span role="columnheader">Fees</span><span role="columnheader">Share</span><span role="columnheader" title="Fees as a share of the sales they were taken from">Rate</span></div>' +
        cats.map(function (c) {
          var r = by[c.key];
          return '<div class="adm-mix-row adm-fin-catrow" role="row" style="--pf:' + c.color + '"><span role="cell" class="adm-pf"><b class="adm-dot"></b>' + esc(c.label) + '</span>' +
            '<span role="cell">' + fmtA(r.v) + '</span><span role="cell">' + sharePct(r.v / spent * 100) + '</span><span role="cell">' + (r.g > 0 ? sharePct(r.v / r.g * 100) : '–') + '</span></div>';
        }).join('') + '</div></div>';
  }
  wirePlatChart($('admFeeChart'));

  // Categories: revenue by product category (our catalogue's; BuiltByBit's for listings
  // we don't sell here; the category set on a marketplace-only name in
  // product_name_aliases). Ranked like BuiltByBit's Top categories: revenue and sales,
  // the rank's move and the change against the previous period. Every category keeps
  // its own colour; Minecraft isn't counted. Uncategorised sits last and opens to list
  // its products with a way to fix them.
  var AN_CAT_COLOR = { 'Game Templates': 1, 'Maps': 2, 'Scripts & UI': 3, 'Graphics': 4, 'Buildings': 5, 'Assets': 6,
    'Uniforms & Gear': 7, 'Boats': 8, 'Weapons': 9, 'Vehicles': 10, 'Animations & VFX': 11 };
  var AN_CAT_OPEN = {};
  var AN_CAT_CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  function anVal(aud, robux) { return (aud || 0) + (robux || 0) * DEVEX_USD_PER_ROBUX * audRateOn(Date.now()); }
  function catColor(c) {
    if (c === 'Uncategorised') return 'var(--cat-unc)';
    return AN_CAT_COLOR[c] ? 'var(--cat-' + AN_CAT_COLOR[c] + ')' : 'var(--cat-other)';
  }
  function anCatItems(x) {
    return Object.keys(x.items).map(function (k) { return x.items[k]; }).sort(function (a, b) { return b.v - a.v; });
  }
  // What is in Uncategorised: each product, where it sold, and a way to fix it.
  function anCatUncList(x) {
    var items = anCatItems(x), shown = items.slice(0, 40);
    return '<div class="adm-cat-sub"><p class="adm-cat-hint">No category on coldd.dev, on BuiltByBit or in the name list. Set a category on the product to sort it.</p>' +
      shown.map(function (it) {
        var pid = it.key.indexOf('p:') === 0 ? it.key.slice(2) : '';
        var logos = Object.keys(it.pfs).map(pfMark).join('');
        var thumb = it.image ? '<span class="adm-cat-thumb" style="background-image:url(\'' + esc(cssUrl(it.image)) + '\')"></span>' : '<span class="adm-cat-thumb is-logo">' + pfMark(Object.keys(it.pfs)[0]) + '</span>';
        var inner = thumb + '<span class="adm-cat-sub-name"><b title="' + esc(it.title) + '">' + esc(it.title) + '</b><small>' + logos + plural(it.n, 'sale') + (pid ? '' : ' · not on coldd.dev') + '</small></span>' +
          '<span class="adm-cat-sub-val">' + moneyBoth(it.aud, it.robux) + '</span>' +
          (pid ? '<span class="adm-cat-fix">Set category</span>' : '<span></span>');
        return pid ? '<a class="adm-cat-sub-row" href="/admin/products/' + esc(pid) + '/" data-cat-pid="' + esc(pid) + '">' + inner + '</a>'
          : '<div class="adm-cat-sub-row">' + inner + '</div>';
      }).join('') + (items.length > shown.length ? '<p class="adm-cat-hint">And ' + num(items.length - shown.length) + ' more</p>' : '') + '</div>';
  }
  // Rank move against the previous period. Something new counts as if it had been just below the
  // last one ranked then, so a newcomer that climbs past others shows how far it went.
  function rankMove(was, k, rank) {
    var n = Object.keys(was).length, pr = was[k] || n + 1, nu = !was[k];
    if (nu && pr <= rank) return '<b class="up" title="New this period">New</b>';
    return pr > rank ? '<b class="up"' + (nu ? ' title="New this period"' : '') + '>▲ ' + (pr - rank) + '</b>' : pr < rank ? '<b class="down">▼ ' + (rank - pr) + '</b>' : '<b class="same">–</b>';
  }
  // A category's five best sellers in the range.
  function anCatTopList(x) {
    return '<div class="adm-cat-sub">' + anCatItems(x).slice(0, 5).map(function (it) {
      var pid = it.key.indexOf('p:') === 0 ? it.key.slice(2) : '';
      var logos = Object.keys(it.pfs).map(pfMark).join('');
      var thumb = it.image ? '<span class="adm-cat-thumb" style="background-image:url(\'' + esc(cssUrl(it.image)) + '\')"></span>' : '<span class="adm-cat-thumb is-logo">' + pfMark(Object.keys(it.pfs)[0]) + '</span>';
      var inner = thumb + '<span class="adm-cat-sub-name"><b title="' + esc(it.title) + '">' + esc(it.title) + '</b><small>' + logos + plural(it.n, 'sale') + '</small></span>' +
        '<span class="adm-cat-sub-val">' + moneyBoth(it.aud, it.robux) + '</span><span></span>';
      return pid ? '<a class="adm-cat-sub-row" href="/admin/products/' + esc(pid) + '/" data-cat-pid="' + esc(pid) + '">' + inner + '</a>' : '<div class="adm-cat-sub-row">' + inner + '</div>';
    }).join('') + '</div>';
  }
  function renderAnCats(w) {
    var box = $('admAnCats'); if (!box) return;
    var all = anAllItems().filter(function (x) { return !/minecraft/i.test(x.cat) && anPfOk('cats', x.pf); });
    var cur = anIn(all, w.start, w.end), prev = w.prevStart ? anIn(all, w.prevStart, w.prevEnd) : null;
    if (!cur.length) { box.innerHTML = anEmpty('No sales in this range.'); return; }
    function group(list) {
      var g = {};
      list.forEach(function (x) {
        var c = g[x.cat] = g[x.cat] || { aud: 0, robux: 0, n: 0, v: 0, items: {} };
        var v = anVal(x.aud, x.robux);
        c.aud += x.aud; c.robux += x.robux; c.n++; c.v += v;
        var it = c.items[x.key] = c.items[x.key] || { key: x.key, title: x.title, image: x.image, pfs: {}, n: 0, aud: 0, robux: 0, v: 0 };
        it.n++; it.aud += x.aud; it.robux += x.robux; it.v += v; it.pfs[x.pf] = 1;
      });
      return g;
    }
    function ranked(g) { return g ? Object.keys(g).filter(function (c) { return c !== 'Uncategorised'; }).sort(function (a, b) { return g[b].v - g[a].v; }) : []; }
    var g = group(cur), gp = prev ? group(prev) : null;
    var tot = anSum(Object.keys(g).map(function (c) { return g[c].v; }));
    var was = {}; ranked(gp).forEach(function (c, i) { was[c] = i + 1; });
    function money(x) { return x.aud || !x.robux ? fmtA(x.aud) : robuxRaw(x.robux); }
    function sub(x) { return (x.aud && x.robux ? robuxRaw(x.robux) + ' · ' : '') + plural(x.n, 'sale'); }
    function change(c, rank) {
      if (!gp) return '';
      var move = rankMove(was, c, rank);
      var pv = gp[c] ? gp[c].v : 0, pct = pv ? (g[c].v - pv) / pv * 100 : null;
      return '<span class="adm-catr-chg adm-catr-move">' + move + '</span><span class="adm-catr-chg adm-catr-pct">' + (pct == null ? '' : '<small class="' + (pct >= 0 ? 'up' : 'down') + '">' + (pct >= 0 ? '+' : '−') + fmtPctAbs(pct) + '</small>') + '</span>';
    }
    var rows = ranked(g).map(function (c, i) {
      var id = 'c:' + c, open = !!AN_CAT_OPEN[id];
      return '<div class="adm-catr-grp' + (open ? ' is-open' : '') + '" role="listitem">' +
        '<button type="button" class="adm-catr-row is-btn is-cat" data-cat-open="' + esc(id) + '" aria-expanded="' + open + '">' +
          '<span class="adm-catr-rank">' + (i + 1) + '</span>' +
          '<span class="adm-catr-name"><b title="' + esc(c) + '">' + esc(c) + '</b><span class="adm-catr-meta"><span class="adm-catr-share">' + sharePct(tot ? g[c].v / tot * 100 : 0) + '</span>' + change(c, i + 1) + '</span></span>' +
          '<span class="adm-catr-val"><b>' + money(g[c]) + '</b><small>' + sub(g[c]) + '</small></span>' +
          '<span class="adm-catr-chev">' + AN_CAT_CHEV + '</span>' +
        '</button>' + (open ? anCatTopList(g[c]) : '') + '</div>';
    });
    var unc = g.Uncategorised;
    if (unc) {
      var open = !!AN_CAT_OPEN.unc, nItems = Object.keys(unc.items).length;
      rows.push('<div class="adm-catr-unc' + (open ? ' is-open' : '') + '" role="listitem">' +
        '<button type="button" class="adm-catr-row is-btn is-cat" data-cat-open="unc" aria-expanded="' + open + '">' +
          '<span class="adm-catr-rank"></span>' +
          '<span class="adm-catr-name"><b>Uncategorised</b><span class="adm-catr-meta"><span class="adm-catr-note">' + plural(nItems, 'product') + ' to sort</span></span></span>' +
          '<span class="adm-catr-val"><b>' + money(unc) + '</b><small>' + sub(unc) + '</small></span>' +
          '<span class="adm-catr-chev">' + AN_CAT_CHEV + '</span>' +
        '</button>' + (open ? anCatUncList(unc) : '') + '</div>');
    }
    // The pie carries the colours (hover a slice for its category); the list has none.
    var slices = ranked(g).map(function (c) { return { v: g[c].v, color: catColor(c), label: c, tip: sharePct(tot ? g[c].v / tot * 100 : 0) + ', ' + money(g[c]) }; });
    if (unc) slices.push({ v: unc.v, color: catColor('Uncategorised'), label: 'Uncategorised', tip: sharePct(tot ? unc.v / tot * 100 : 0) + ', ' + money(unc) });
    box.innerHTML = '<div class="adm-catr-pie">' + donutSvg(slices, { size: 176, aria: 'Revenue share by category', center: tot ? fmtA(tot, true) : 'A$0', sub: 'revenue' }) + '</div>' +
      '<div class="adm-catr' + (gp ? '' : ' no-chg') + '" role="list" aria-label="Revenue by category">' + rows.join('') + '</div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cat-open]');
    if (b) { var id = b.getAttribute('data-cat-open'); AN_CAT_OPEN[id] = !AN_CAT_OPEN[id]; renderAnCats(anWindow()); return; }
    var a = e.target.closest && e.target.closest('[data-cat-pid]');
    if (a && !(e.ctrlKey || e.metaKey || e.shiftKey || e.button)) { e.preventDefault(); openProductEdit(a.getAttribute('data-cat-pid')); }
  });

  // Payment methods: how buyers paid, the same method counted together across platforms.
  // Cards everywhere (coldd.dev card / Apple Pay / Google Pay / Link, BuiltByBit cards,
  // Creator Store, ClearlyDev and Parcel's Stripe) are "Debit card"; PayPal is BuiltByBit's
  // and Payhip's; crypto is coldd.dev's and BuiltByBit's; Robux is coldd.dev's and Parcel's;
  // methods both coldd.dev and BuiltByBit take (Klarna, Afterpay/Clearpay, BLIK, Pix,
  // Bancontact, EPS, Przelewy24, iDeal, pay by bank / Open Banking) share one name.
  var PM_SITE = { card: 'Debit card', apple_pay: 'Debit card', google_pay: 'Debit card', samsung_pay: 'Debit card', link: 'Debit card',
    klarna: 'Klarna', afterpay_clearpay: 'Afterpay', zip: 'Zip', mb_way: 'MB WAY', satispay: 'Satispay', bancontact: 'Bancontact',
    blik: 'BLIK', eps: 'EPS', p24: 'Przelewy24', bizum: 'Bizum', pay_by_bank: 'Open Banking', pix: 'Pix', ideal: 'iDeal', giropay: 'Giropay' };
  function pmOfGateway(g) {
    var s = String(g || '').trim(), l = s.toLowerCase();
    if (!s || l === 'n/a') return 'Other';
    if (/card/.test(l)) return 'Debit card';
    if (/paypal/.test(l)) return 'PayPal';
    if (/crypto/.test(l)) return 'Crypto';
    if (/afterpay|clearpay/.test(l)) return 'Afterpay';
    if (/klarna/.test(l)) return 'Klarna';
    if (/open ba/.test(l)) return 'Open Banking';
    if (/przelewy|^p24$/.test(l)) return 'Przelewy24';
    if (l === 'ideal') return 'iDeal';
    if (l === 'blik') return 'BLIK';
    return s.replace(/\s*\([A-Z]{2}\)$/, '');
  }
  var PM_COLOR = { 'Debit card': '#3987e5', 'PayPal': '#c98500', 'Crypto': '#9085e9', 'Robux': '#199e70', 'Afterpay': '#4fb3c8', 'Klarna': '#d55181', 'Other methods': '#7f8c99' };
  var PM_SPARE = ['#d95926', '#0ca30c', '#e66767', '#a8a35a', '#b07cc6', '#5c9ce6', '#c46a3d'];
  function pmColor(m) {
    if (PM_COLOR[m]) return PM_COLOR[m];
    var h = 0; for (var i = 0; i < m.length; i++) h = (h * 31 + m.charCodeAt(i)) >>> 0;
    return PM_SPARE[h % PM_SPARE.length];
  }
  var PM_CACHE = { src: [], rows: null };
  function pmSales() {
    var src = [ORDERS, BBB.purchases, PSALES, PARCEL_RBX, BBB.configured];
    if (PM_CACHE.rows && src.every(function (v, i) { return v === PM_CACHE.src[i]; })) return PM_CACHE.rows;
    var out = [];
    ORDERS.forEach(function (o) {
      if (o.isTest || o.status !== 'completed' || o.source === 'granted') return;
      var t = Date.parse(o.paidAt || o.date), p = String(o.paymentProvider || '').toLowerCase();
      if (o.currency === 'robux') { out.push({ src: 'site', pm: 'Robux', t: t, aud: 0, robux: rbxNet(o.totalRobux) }); return; }
      var pm = p === 'paypal' ? 'PayPal' : p === 'crypto' ? 'Crypto' : (PM_SITE[String(o.paymentMethod || '').toLowerCase()] || 'Debit card');
      out.push({ src: 'site', pm: pm, t: t, aud: usdToAudAt(o.total, t), robux: 0 });
    });
    if (BBB.configured) BBB.purchases.forEach(function (p) {
      if (!bbbIsUsd(p)) return;
      var t = Date.parse(p.purchased_at);
      out.push({ src: 'builtbybit', pm: pmOfGateway(p.gateway), t: t, aud: usdToAudAt(p.price, t), robux: 0 });
    });
    PSALES.forEach(function (s) {
      if (s.status === 'refunded') return;
      if (s.currency === 'ROBUX') { out.push({ src: s.platform, pm: 'Robux', t: s.t, aud: 0, robux: psRbx(s) }); return; }
      out.push({ src: s.platform, pm: s.platform === 'payhip' ? 'PayPal' : 'Debit card', t: s.t, aud: usdToAudAt(s.usd, s.t), robux: 0 });
    });
    PARCEL_RBX.forEach(function (x) { out.push({ src: 'parcel', pm: 'Robux', t: x.t, aud: 0, robux: x.net, n: 0 }); });
    PM_CACHE = { src: src, rows: out };
    return out;
  }
  // Platform filters on the Analytics panels ('all' = every platform), remembered per panel.
  // gross is a list: 'all' (Global) is one line of every platform added up, plus a line per platform picked.
  var AN_PF = { gross: ['all'], top: 'all', vol: 'all', cats: 'all', aov: 'all', pm: 'all' };
  function anGrossSel(v) {
    var list = Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : [];
    var out = ['all'].concat(HOME_PLATFORMS.map(function (p) { return p.key; })).filter(function (k) { return list.indexOf(k) >= 0; });
    return out.length ? out : ['all'];
  }
  try {
    var anPfSaved = JSON.parse(localStorage.getItem('coldd_admin_an_pf_v1') || '{}') || {};
    Object.keys(AN_PF).forEach(function (k) {
      if (k === 'gross') { if (anPfSaved.gross != null) AN_PF.gross = anGrossSel(anPfSaved.gross); }
      else if (typeof anPfSaved[k] === 'string') AN_PF[k] = anPfSaved[k];
    });
    if (!anPfSaved.pm) AN_PF.pm = localStorage.getItem('coldd_admin_pm_src_v1') || 'all';
  } catch (_) {}
  function anPfOk(key, pf) { return AN_PF[key] === 'all' || pf === AN_PF[key]; }
  function anPfLabel(key) { var p = HOME_PLATFORMS.filter(function (x) { return x.key === AN_PF[key]; })[0]; return p ? p.label : ''; }
  document.querySelectorAll('[data-an-pf]').forEach(function (el) {
    var key = el.getAttribute('data-an-pf'), multi = key === 'gross';
    var drop = makeDropdown(el, { multi: multi, onChange: function (v) {
      if (multi) {
        AN_PF.gross = anGrossSel(v);
        if (AN_PF.gross.join() !== (v || []).join()) drop.setValue(AN_PF.gross, true);
      } else AN_PF[key] = v || 'all';
      try { localStorage.setItem('coldd_admin_an_pf_v1', JSON.stringify(AN_PF)); } catch (_) {}
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    } });
    drop.setOptions([{ value: 'all', label: 'Global' }].concat(HOME_PLATFORMS.map(function (p) { return { value: p.key, label: p.label }; })), AN_PF[key]);
  });
  function renderAnPm(w) {
    var box = $('admAnPm'); if (!box) return;
    var all = pmSales().filter(function (x) { return anPfOk('pm', x.src); });
    function inWin(a, b) { var s = a ? a.getTime() : -Infinity, e = b ? b.getTime() : Infinity; return all.filter(function (x) { return x.t >= s && x.t < e; }); }
    var cur = inWin(w.start, w.end), prev = w.prevStart ? inWin(w.prevStart, w.prevEnd) : null;
    if (!cur.length) { box.innerHTML = anEmpty(AN_PF.pm === 'all' ? 'No sales in this range.' : 'No ' + esc(anPfLabel('pm')) + ' sales in this range.'); return; }
    function group(list) {
      var g = {};
      list.forEach(function (x) { var c = g[x.pm] = g[x.pm] || { aud: 0, robux: 0, n: 0, v: 0 }; c.aud += x.aud; c.robux += x.robux; c.n += x.n == null ? 1 : x.n; c.v += anVal(x.aud, x.robux); });
      return g;
    }
    function order(g) { return Object.keys(g).sort(function (a, b) { return g[b].v - g[a].v || g[b].n - g[a].n; }); }
    var g = group(cur), gp = prev ? group(prev) : null, keys = order(g);
    var tot = anSum(keys.map(function (k) { return g[k].v; }));
    var was = {}; if (gp) order(gp).forEach(function (k, i) { was[k] = i + 1; });
    function money(x) { return x.aud || !x.robux ? fmtA(x.aud) : robuxRaw(x.robux); }
    function sub(x) { return (x.aud && x.robux ? robuxRaw(x.robux) + ' · ' : '') + plural(x.n, 'sale'); }
    function change(k, rank) {
      if (!gp) return '';
      var move = rankMove(was, k, rank);
      var pv = gp[k] ? gp[k].v : 0, pct = pv ? (g[k].v - pv) / pv * 100 : null;
      return '<span class="adm-catr-chg adm-catr-move">' + move + '</span><span class="adm-catr-chg adm-catr-pct">' + (pct == null ? '' : '<small class="' + (pct >= 0 ? 'up' : 'down') + '">' + (pct >= 0 ? '+' : '−') + fmtPctAbs(pct) + '</small>') + '</span>';
    }
    var rows = keys.map(function (k, i) {
      return '<div class="adm-catr-row is-pm" role="listitem">' +
        '<span class="adm-catr-rank">' + (i + 1) + '</span>' +
        '<span class="adm-catr-name"><b title="' + esc(k) + '">' + esc(k) + '</b><span class="adm-catr-meta"><span class="adm-catr-share">' + sharePct(tot ? g[k].v / tot * 100 : 0) + '</span>' + change(k, i + 1) + '</span></span>' +
        '<span class="adm-catr-val"><b>' + money(g[k]) + '</b><small>' + sub(g[k]) + '</small></span></div>';
    });
    var slices = keys.map(function (k) { return { v: g[k].v, color: pmColor(k), label: k, tip: sharePct(tot ? g[k].v / tot * 100 : 0) + ', ' + money(g[k]) }; });
    box.innerHTML = '<div class="adm-catr-pie">' + donutSvg(slices, { size: 176, aria: 'Revenue share by payment method', center: tot ? fmtA(tot, true) : 'A$0', sub: 'revenue' }) + '</div>' +
      '<div class="adm-pm-scroll" tabindex="0" role="region" aria-label="Payment methods"><div class="adm-catr' + (gp ? '' : ' no-chg') + '" role="list" aria-label="Revenue by payment method">' + rows.join('') + '</div></div>';
  }

  // Price points: what each product sold for, in AU$ bands.
  var AN_BANDS = [[0, 5, 'Under A$5'], [5, 10, 'A$5 to A$10'], [10, 20, 'A$10 to A$20'], [20, 40, 'A$20 to A$40'], [40, 80, 'A$40 to A$80'], [80, Infinity, 'A$80 and up']];
  // Average Order Value: money orders (Robux orders have no AU$ price) over the range, its line
  // over time, and what products sold for in price bands (Robux at its DevEx value there).
  function renderAnPrices(w) {
    var box = $('admAnPrices'), facts = $('admAovFacts'), chart = $('admAovChart'); if (!box) return;
    var orders = homeSales().filter(function (x) { return x.n > 0 && x.aud > 0 && anPfOk('aov', x.pf); });
    function aovIn(a, z) { var s = a ? a.getTime() : -Infinity, e = z ? z.getTime() : Infinity, t = 0, n = 0; orders.forEach(function (x) { if (x.t >= s && x.t < e) { t += x.aud; n++; } }); return { aov: n ? t / n : 0, n: n }; }
    var cur = aovIn(w.start, w.end), prev = w.prevStart ? aovIn(w.prevStart, w.prevEnd) : null;
    var list = anIn(anAllItems(), w.start, w.end).filter(function (x) { return anPfOk('aov', x.pf); })
      .map(function (x) { return { aud: anVal(x.aud, x.robux) }; }).filter(function (x) { return x.aud > 0; });
    var none = AN_PF.aov === 'all' ? 'No sales in this range.' : 'No ' + esc(anPfLabel('aov')) + ' sales in this range.';
    if (!list.length || !cur.n) {
      box.innerHTML = ''; if (facts) facts.innerHTML = '';
      if (chart) { chart.__chart = null; chart.innerHTML = anEmpty(none); }
      return;
    }
    var b = AN_BANDS.map(function () { return { n: 0, aud: 0 }; });
    list.forEach(function (x) { for (var i = 0; i < AN_BANDS.length; i++) if (x.aud < AN_BANDS[i][1]) { b[i].n++; b[i].aud += x.aud; break; } });
    var totA = anSum(b.map(function (x) { return x.aud; })), maxN = Math.max.apply(null, b.map(function (x) { return x.n; }));
    var sorted = list.map(function (x) { return x.aud; }).sort(function (x, y) { return x - y; }), med = sorted[sorted.length >> 1];
    var topRev = 0; b.forEach(function (x, i) { if (x.aud > b[topRev].aud) topRev = i; });
    if (facts) facts.innerHTML = anFig('Average order value', fmtA(cur.aov), '', anDelta(cur.aov, prev && prev.aov, w), '') +
      anFig('Typical price', fmtA(med), '', '', '') +
      anFig('Most revenue from', esc(AN_BANDS[topRev][2]), '', '', sharePct(b[topRev].aud / totA * 100) + ' of revenue');
    if (chart) {
      var bk = anBuckets(orders), buckets = bk.buckets, n = buckets.length, ends = buckets.map(function (x) { return x.end.getTime(); });
      var first = buckets[0].start.getTime(), last = ends[n - 1], sum = buckets.map(function () { return 0; }), cnt = sum.slice();
      orders.forEach(function (x) {
        if (x.t < first || x.t >= last) return;
        var lo = 0, hi = n - 1;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (x.t < ends[mid]) hi = mid; else lo = mid + 1; }
        sum[lo] += x.aud; cnt[lo]++;
      });
      var aov = sum.map(function (v, i) { return cnt[i] ? v / cnt[i] : 0; });
      chart.__chart = { buckets: buckets, step: bk.step, single: true, aria: 'Average order value in AU$ over the selected range',
        series: [{ key: 'aov', label: 'Average order value', color: 'var(--info)', data: aov, total: anSum(aov) }],
        tip: function (i) { return '<div style="--pf:var(--info)"><i></i>Average order value<b>' + fmtA(aov[i]) + '</b></div><div class="adm-pc-tip-total">' + plural(cnt[i], 'order') + '<b>' + fmtA(sum[i]) + '</b></div>'; } };
      drawPlatChart(chart);
    }
    box.innerHTML = '<div class="adm-bars" role="table" aria-label="Sales by price">' + b.map(function (x, i) {
        return '<div class="adm-bar-row" role="row"><span class="adm-bar-name" role="cell">' + esc(AN_BANDS[i][2]) + '<small>' + plural(x.n, 'sale') + '</small></span>' +
          '<span class="adm-bar-track" role="cell" aria-hidden="true"><i style="width:' + (x.n ? Math.max(1.5, x.n / maxN * 100) : 0).toFixed(1) + '%"></i></span>' +
          '<span class="adm-bar-val" role="cell">' + fmtA(x.aud) + '<small>' + sharePct(x.aud / totA * 100) + ' of revenue</small></span></div>';
      }).join('') + '</div>';
  }
  wirePlatChart($('admAovChart'));

  // Site: coldd.dev's own traffic (page views are kept 120 days), conversion, the checkout
  // funnel and the most viewed pages.
  function renderSite() {
    var w = anWindow(), s = w.start ? w.start.getTime() : -Infinity, e = w.end.getTime();
    var rows = TRAFFIC_ROWS.filter(function (r) { var t = r.t || (r.t = Date.parse(r.d)); return t >= s && t < e; });
    var v = viewsIn(w.start, w.end), cmp = RANGE_DAYS && RANGE_DAYS <= 60;
    var vP = cmp ? viewsIn(w.prevStart, w.prevEnd) : null, wc = cmp ? w : { prevStart: null };
    var old = !RANGE_DAYS || RANGE_DAYS > 119 ? ', last 120 days' : '';
    var kp = $('admSiteKpis');
    if (kp) kp.innerHTML = [
      kpiCell({ label: 'Visits', value: num(v.sessions), delta: anDelta(v.sessions, vP && vP.sessions, wc), sub: 'Browser sessions' + old }),
      kpiCell({ label: 'Page views', value: num(v.views), delta: anDelta(v.views, vP && vP.views, wc), sub: 'Every page opened' + old }),
      kpiCell({ label: 'Pages per visit', value: v.sessions ? String(Math.round(v.views / v.sessions * 10) / 10) : '–', delta: '', sub: 'Page views over visits' }),
      kpiCell({ label: 'On the site now', value: num(LIVE_SESSIONS), delta: '', sub: 'Visits in the last 5 minutes' })
    ].join('');
    var box = $('admSiteChart');
    if (box) {
      var pts = rows.map(function (r) { return { t: r.t }; });
      if (!pts.length) { box.__chart = null; box.innerHTML = anEmpty('No visits in this range.'); }
      else {
        var bk = anBuckets(pts), buckets = bk.buckets, n = buckets.length, ends = buckets.map(function (x) { return x.end.getTime(); });
        var first = buckets[0].start.getTime(), last = ends[n - 1], ses = buckets.map(function () { return {}; }), views = buckets.map(function () { return 0; });
        rows.forEach(function (r) {
          if (r.t < first || r.t >= last) return;
          var lo = 0, hi = n - 1;
          while (lo < hi) { var mid = (lo + hi) >> 1; if (r.t < ends[mid]) hi = mid; else lo = mid + 1; }
          ses[lo][r.s] = 1; views[lo]++;
        });
        var visits = ses.map(function (o) { return Object.keys(o).length; });
        box.__chart = { buckets: buckets, step: bk.step, single: true, intTicks: true, aria: 'Site visits over the selected range',
          axis: function (t) { return axisNum(t); },
          series: [{ key: 'visits', label: 'Visits', color: 'var(--info)', data: visits, total: anSum(visits) }],
          tip: function (i) { return '<div style="--pf:var(--info)"><i></i>Visits<b>' + num(visits[i]) + '</b></div><div class="adm-pc-tip-total">Page views<b>' + num(views[i]) + '</b></div>'; } };
        drawPlatChart(box);
      }
    }
    if (salesReady()) renderAnConv(homeSales(), w);
    // Conversion over time: site orders, conversion rate or revenue per visit for each period.
    var cv = $('admConvChart');
    if (cv) {
      document.querySelectorAll('#admConvView [data-cv]').forEach(function (b) { var on = b.getAttribute('data-cv') === SITE_CV; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
      if (!rows.length || !salesReady()) { cv.__chart = null; cv.innerHTML = anEmpty(rows.length ? 'Loading sales…' : 'No visits in this range.'); }
      else {
        var cbk = anBuckets(rows), cbs = cbk.buckets, cn = cbs.length, cends = cbs.map(function (x) { return x.end.getTime(); }), cfirst = cbs[0].start.getTime(), clast = cends[cn - 1];
        var cses = cbs.map(function () { return {}; }), cord = cbs.map(function () { return 0; }), caud = cord.slice();
        function at(t) { var lo = 0, hi = cn - 1; while (lo < hi) { var mid = (lo + hi) >> 1; if (t < cends[mid]) hi = mid; else lo = mid + 1; } return lo; }
        rows.forEach(function (r) { if (r.t >= cfirst && r.t < clast) cses[at(r.t)][r.s] = 1; });
        homeSales().forEach(function (x) { if (x.pf !== 'site' || !(x.n > 0) || x.t < cfirst || x.t >= clast) return; var i = at(x.t); cord[i] += x.n; caud[i] += x.aud; });
        var cvis = cses.map(function (o) { return Object.keys(o).length; });
        var crate = cvis.map(function (v, i) { return v ? Math.round(cord[i] / v * 1000) / 10 : 0; }), crpv = cvis.map(function (v, i) { return v ? caud[i] / v : 0; });
        var cdata = SITE_CV === 'orders' ? cord : SITE_CV === 'rpv' ? crpv : crate;
        var clabel = SITE_CV === 'orders' ? 'Site orders' : SITE_CV === 'rpv' ? 'Revenue per visit' : 'Conversion rate';
        cv.__chart = { buckets: cbs, step: cbk.step, single: true, intTicks: SITE_CV === 'orders', aria: clabel + ' over the selected range',
          axis: SITE_CV === 'rate' ? function (t) { return axisNum(t) + '%'; } : SITE_CV === 'orders' ? function (t) { return axisNum(t); } : null,
          series: [{ key: 'cv', label: clabel, color: 'var(--price)', data: cdata, total: anSum(cdata) }],
          tip: function (i) {
            return '<div><i></i>Visits<b>' + num(cvis[i]) + '</b></div><div><i></i>Site orders<b>' + num(cord[i]) + '</b></div>' +
              '<div><i></i>Revenue per visit<b>' + fmtA(crpv[i]) + '</b></div><div class="adm-pc-tip-total">Conversion rate<b>' + pct(crate[i]) + '</b></div>';
          } };
        drawPlatChart(cv);
      }
    }
    var fun = $('admSiteFunnel');
    if (fun) {
      var prod = {}, cart = {}, chk = {};
      rows.forEach(function (r) { if (/^\/product\//.test(r.p)) prod[r.s] = 1; });
      CLIENT_EVENT_ROWS.forEach(function (x) { var t = Date.parse(x.d); if (t < s || t >= e) return; if (x.type === 'add_to_cart') cart[x.s] = 1; else if (x.type === 'checkout_started') chk[x.s] = 1; });
      var ordersN = salesReady() ? sumSales(homeSales(), w.start, w.end, 'site').n : 0;
      var steps = [['Visited the site', v.sessions], ['Viewed a product', Object.keys(prod).length], ['Added to cart', Object.keys(cart).length], ['Started checkout', Object.keys(chk).length], ['Ordered', ordersN]];
      var top = steps[0][1] || 1;
      fun.innerHTML = v.sessions ? '<div class="adm-bars">' + steps.map(function (st, i) {
        var prevN = i ? steps[i - 1][1] : 0;
        return '<div class="adm-bar-row"><span class="adm-bar-name">' + esc(st[0]) + '<small>' + (i ? (prevN ? pct(st[1] / prevN * 100) + ' of the step before' : '–') : 'Every visit') + '</small></span>' +
          '<span class="adm-bar-track" aria-hidden="true"><i style="width:' + (st[1] ? Math.max(1.5, st[1] / top * 100) : 0).toFixed(1) + '%"></i></span>' +
          '<span class="adm-bar-val">' + num(st[1]) + '<small>' + pct(st[1] / top * 100) + ' of visits</small></span></div>';
      }).join('') + '</div>' : anEmpty('No visits in this range.');
    }
    var pg = $('admSitePages');
    if (pg) {
      var byP = {};
      rows.forEach(function (r) { var o = byP[r.p] = byP[r.p] || { p: r.p, views: 0, ses: {} }; o.views++; o.ses[r.s] = 1; });
      var list = Object.keys(byP).map(function (k) { var o = byP[k]; o.visits = Object.keys(o.ses).length; return o; }).sort(function (a, b) { return b.views - a.views; }).slice(0, 30);
      pg.innerHTML = list.length ? list.map(function (o, i) {
        return '<div class="adm-site-page"><span class="adm-an-rank">' + (i + 1) + '</span><a class="adm-site-path" href="' + esc(safeHref(o.p)) + '" target="_blank" rel="noopener" title="' + esc(o.p) + '">' + esc(o.p) + '</a>' +
          '<span class="adm-site-num">' + num(o.views) + '<small>' + plural(o.visits, 'visit') + '</small></span></div>';
      }).join('') : anEmpty('No page views in this range.');
    }
  }
  var SITE_CV = 'rate';
  try { SITE_CV = localStorage.getItem('coldd_admin_site_cv_v1') || 'rate'; } catch (_) {}
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#admConvView [data-cv]');
    if (!b) return;
    SITE_CV = b.getAttribute('data-cv');
    try { localStorage.setItem('coldd_admin_site_cv_v1', SITE_CV); } catch (_) {}
    renderSite();
  });
  wirePlatChart($('admSiteChart'));
  wirePlatChart($('admConvChart'));

  function renderAnalytics() {
    document.querySelectorAll('.adm-range button').forEach(function (b) { b.classList.toggle('active', +b.getAttribute('data-range') === RANGE_DAYS); });
    // The Robux panel has its own data (the group ledger and Roblox's summary): drawn straight away.
    renderGroupRobux();
    var w = anWindow();
    if (!salesReady()) {
      var kp = $('admAnKpis');
      if (kp) kp.innerHTML = ['Gross sales', 'Net revenue', 'Order volume', 'Average sale price'].map(function (l) {
        return '<div class="adm-kpi-cell is-loading"><span class="adm-kpi-label">' + l + '</span><span class="adm-kpi-value"><b class="adm-skel"></b></span><span class="adm-kpi-line"><span class="adm-skel adm-skel-sm"></span></span><span class="adm-kpi-sub">&nbsp;</span></div>';
      }).join('');
      var ch = $('admAnChart'); if (ch) ch.innerHTML = '<div class="adm-skel adm-skel-chart"></div>';
      return;
    }
    var sales = homeSales();
    renderAnKpis(sales, w);
    // A panel's platform filter keeps only that platform's sales.
    function only(key) { return AN_PF[key] === 'all' ? sales : sales.filter(function (x) { return x.pf === AN_PF[key]; }); }
    var chart = $('admAnChart');
    if (chart) {
      var b = anBuckets(sales);
      chart.__chart = anPickSeries(pfChartData(sales, b.buckets, b.step, 'Gross sales in AU$ over the selected range'), AN_PF.gross);
      drawPlatChart(chart);
    }
    var label = RANGE_DAYS === 1 ? '24h' : RANGE_DAYS + 'd';
    var netBox = $('admAnNetChart');
    if (netBox) {
      var nb = anBuckets(sales);
      netBox.__chart = anPickSeries(anNetOff(pfChartData(sales, nb.buckets, nb.step, 'Net sales in AU$, after platform and processor fees, over the selected range')), AN_PF.gross);
      drawPlatChart(netBox);
    }
    // Platform performance shows every platform, whatever the Gross sales chart is filtered to.
    renderPlatTable(sales, { id: 'admAnPlatTable', start: w.start, end: w.end, prevStart: w.prevStart, prevEnd: w.prevEnd,
      curLabel: RANGE_DAYS ? 'Last ' + label : 'All time', prevLabel: 'Previous ' + label, only: null, perf: true });
    renderAnTop(w);
    renderAnMix(sales, w);
    renderAnVolume(only('vol'), w);
    renderAnReturn(w);
    renderAnCreator();
    renderAnFees(sales, w);
    renderAnCats(w);
    renderAnPrices(w);
    renderAnPm(w);
  }

  /* ================================================================
     PRODUCTS PANEL
     ================================================================ */
  var ADM_ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>';
  var ADM_ICON_KEBAB = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="12" cy="5" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="12" cy="19" r="1.75"/></svg>';
  var ADM_ICON_EDIT = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
  var ADM_ICON_EXT = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';
  var ADM_ICON_INFO = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>';
  var ADM_ICON_PAUSE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  var ADM_ICON_PLAY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M7 4v16l14-8Z"/></svg>';
  var ADM_ICON_COPY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  var ADM_ICON_CHECK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

  // Units actually sold for a product: completed, paid orders only - not
  // pending/failed attempts, refunds, or free admin grants - and counting
  // line-item quantities, not one-per-order. Matches the "completed &&
  // source !== 'granted'" basis every revenue figure in this panel uses.
  function purchaseCount(id) {
    var n = 0;
    ORDERS.forEach(function (o) {
      if (o.status !== 'completed' || o.source === 'granted') return;
      (o.items || []).forEach(function (it) {
        if (it.product_slug === id) n += Math.max(1, Number(it.qty) || 1);
      });
    });
    return n;
  }
  function sortProducts(list) {
    var mode = PROD_SORT || 'newest', ps = salesReady() ? productSales() : {};
    var withMeta = list.map(function (p, i) {
      return { p: p, i: i, sales: (ps[p.id] || {}).units || purchaseCount(p.id), created: Date.parse(p.createdAt) || 0 };
    });
    withMeta.sort(function (a, b) {
      if (mode === 'oldest') return (a.created - b.created) || (a.i - b.i);
      if (mode === 'sales-desc') return (b.sales - a.sales) || (a.i - b.i);
      if (mode === 'sales-asc') return (a.sales - b.sales) || (a.i - b.i);
      if (mode === 'price-desc') return (b.p.priceNum - a.p.priceNum) || (a.i - b.i);
      if (mode === 'price-asc') return (a.p.priceNum - b.p.priceNum) || (a.i - b.i);
      return (b.created - a.created) || (a.i - b.i); // newest (default)
    });
    return withMeta.map(function (m) { return m.p; });
  }
  // Sales of each coldd.dev product on every platform (matched by product),
  // all time and over the last two 30-day windows.
  var PROD_SALES = null;
  function productSales() {
    var list = anAllItems();
    if (PROD_SALES && PROD_SALES.src === list) return PROD_SALES.map;
    var map = {}, now = Date.now(), a = now - 30 * DAY_MS, b = now - 60 * DAY_MS;
    list.forEach(function (x) {
      if (x.key.indexOf('p:') !== 0) return;
      var id = x.key.slice(2), m = map[id] = map[id] || { units: 0, aud: 0, robux: 0, u30: 0, a30: 0 };
      m.units++; m.aud += x.aud; m.robux += x.robux;
      if (x.t >= a) { m.u30++; m.a30 += x.aud; }
    });
    PROD_SALES = { src: list, map: map };
    return map;
  }
  function renderProdKpis(all, ready) {
    var grid = $('admProdKpis'); if (!grid) return;
    grid.classList.add('adm-pr-over');
    var live = all.filter(function (p) { return p.visible; });
    function loading(l) { return '<div class="adm-kpi-cell is-loading"><span class="adm-kpi-label">' + l + '</span><span class="adm-kpi-value"><b class="adm-skel"></b></span><span class="adm-kpi-line"></span><span class="adm-kpi-sub">&nbsp;</span></div>'; }
    function delta(c, p) {
      var d = p ? (c - p) / p * 100 : null;
      return d == null || Math.abs(d) < 0.5 ? '' : '<span class="adm-kpi-delta ' + (d > 0 ? 'up' : 'down') + '">' + homeIcon(d > 0 ? 'arrow_upward' : 'arrow_downward', 13) + fmtPctAbs(d) + '</span><span class="adm-kpi-cmp">vs previous 30 days</span>';
    }
    var best = 'This month\'s best seller';
    // Global coverage from the Marketplaces ticks: live products listed on every marketplace,
    // and how many listings are still missing (needs-update counts as listed).
    var everywhere = 0, missing = 0, byMk = {};
    live.forEach(function (p) {
      var all = true;
      MARKETPLACES.forEach(function (m) { if (!mpWanted(p, m.key)) return; var st = mpStatus(p.dbId, m.key); if (st !== 'live' && st !== 'needs_update') { all = false; missing++; byMk[m.label] = (byMk[m.label] || 0) + 1; } });
      if (all) everywhere++;
    });
    var covTitle = Object.keys(byMk).map(function (k) { return k + ': ' + byMk[k] + ' missing'; }).join(', ');
    var cells = ['<div class="adm-kpi-cell"' + (covTitle ? ' title="' + esc(covTitle) + '"' : '') + '><span class="adm-kpi-label">Products</span><span class="adm-kpi-value"><b>' + num(live.length) + '</b><em>live</em></span>' +
      (live.length ? '<span class="adm-kpi-sub">' + sharePct(everywhere / live.length * 100) + ' on every marketplace · ' + plural(missing, 'listing') + ' missing</span>' : '') + '</div>'];
    if (!ready) { grid.innerHTML = cells.concat(['Sold in 30 days', 'Gross revenue', best].map(loading)).join(''); return; }
    var list = anAllItems(), now = Date.now(), cS = new Date(now - 30 * DAY_MS), cE = new Date(now + 60000), pS = new Date(now - 60 * DAY_MS);
    var cur = anIn(list, cS, cE), prev = anIn(list, pS, cS);
    // Gross and net the way Analytics counts them: money sales in AU$, net = less platform and processor fees.
    var sales = homeSales(), g = sumSales(sales, cS, cE), gP = sumSales(sales, pS, cS), net = g.aud - anFeesIn(cS, cE);
    cells.push('<div class="adm-kpi-cell"><span class="adm-kpi-label">Sold in 30 days</span><span class="adm-kpi-value"><b>' + num(cur.length) + '</b><em>sales</em></span>' +
      '<span class="adm-kpi-line">' + delta(cur.length, prev.length) + '</span></div>');
    cells.push('<div class="adm-kpi-cell"><span class="adm-kpi-label">Gross revenue</span><span class="adm-kpi-value"><b>' + fmtA(g.aud, true) + '</b></span>' +
      '<span class="adm-kpi-line">' + delta(g.aud, gP.aud) + '</span><span class="adm-kpi-sub">' + fmtA(net, true) + ' net after fees</span></div>');
    // This month's best seller, ranked like Analytics' Top products (Robux at its DevEx value).
    var m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
    var map = {};
    anIn(list, m0, cE).forEach(function (x) { var m = map[x.key] = map[x.key] || { key: x.key, title: x.title, image: '', v: 0, n: 0 }; if (!m.image) m.image = x.image; m.v += anVal(x.aud, x.robux); m.n++; });
    var top = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return (b.v - a.v) || (b.n - a.n); })[0];
    if (!top) cells.push('<div class="adm-kpi-cell"><span class="adm-kpi-label">' + best + '</span><span class="adm-kpi-value"><b>–</b></span><span class="adm-kpi-sub">No sales this month yet</span></div>');
    else {
      var pid = top.key.indexOf('p:') === 0 ? top.key.slice(2) : '', img = top.image || bbbCoverFor(top.title);
      cells.push('<div class="adm-kpi-cell adm-pr-best"' + (pid ? ' data-pid="' + esc(pid) + '" role="button" tabindex="0" aria-label="Edit ' + esc(top.title) + '"' : '') + '><span class="adm-kpi-label">' + best + '</span>' +
        '<span class="adm-pr-best-row"><span class="adm-pr-best-img"' + (img ? ' style="background-image:url(\'' + esc(cssUrl(img)) + '\')"' : '') + '></span>' +
        '<span class="adm-pr-best-txt"><b>' + esc(top.title) + '</b><small>' + fmtA(top.v) + ' from ' + plural(top.n, 'sale') + '</small></span></span></div>');
    }
    grid.innerHTML = cells.join('');
  }
  var prodKpiBox = $('admProdKpis');
  if (prodKpiBox) prodKpiBox.addEventListener('click', function (e) { var b = e.target.closest('.adm-pr-best[data-pid]'); if (b) openProductEdit(b.getAttribute('data-pid')); });
  if (prodKpiBox) prodKpiBox.addEventListener('keydown', function (e) { var b = e.target.closest('.adm-pr-best[data-pid]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openProductEdit(b.getAttribute('data-pid')); } });
  function renderProducts() {
    var body = $('admProdBody'); if (!body) return;
    var q = (($('admProdSearch') || {}).value || '').trim().toLowerCase();
    var all = allProducts(), ready = salesReady(), ps = ready ? productSales() : {};
    renderProdKpis(all, ready);
    var rows = sortProducts(all.filter(function (p) {
      return !q || p.title.toLowerCase().indexOf(q) >= 0 || String(p.cat || '').toLowerCase().indexOf(q) >= 0;
    }));
    var sum = $('admProdSum'); if (sum) sum.textContent = plural(rows.length, 'product');
    // Grid (big covers, the default) or List; the same markup, laid out by .is-grid / .is-list.
    body.classList.toggle('is-grid', PROD_VIEW === 'grid'); body.classList.toggle('is-list', PROD_VIEW !== 'grid');
    var head = body.parentNode && body.parentNode.querySelector('.adm-pr-head'); if (head) head.hidden = PROD_VIEW === 'grid';
    document.querySelectorAll('#admProdView [data-pr-view]').forEach(function (b) { var on = b.getAttribute('data-pr-view') === PROD_VIEW; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    var ICON_VIEW = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
    body.innerHTML = rows.map(function (p) {
      var s = ps[p.id] || { units: 0, aud: 0, robux: 0 };
      var img = p.image ? ' style="background-image:url(\'' + esc(cssUrl(p.image)) + '\')"' : '';
      return '<div class="adm-pr-row' + (p.visible ? '' : ' is-hidden') + '" data-id="' + esc(p.id) + '" tabindex="0" role="button" aria-label="Edit ' + esc(p.title) + '">' +
        '<span class="adm-pr-img' + (p.image ? '' : ' is-empty') + '"' + img + '>' + (p.image ? '' : esc(String(p.title || '?').charAt(0).toUpperCase())) + (p.visible ? '' : '<em>Hidden</em>') + '</span>' +
        '<span class="adm-pr-main"><b title="' + esc(p.title) + '">' + esc(p.title) + '</b><small>' + esc(p.cat || 'Uncategorised') + '</small></span>' +
        '<span class="adm-pr-num adm-pr-price">' + (p.priceNum > 0 ? '$' + p.priceNum.toFixed(2) : 'Free') + (p.robuxPrice > 0 && !p.robuxDisabled ? '<small>' + robuxRaw(p.robuxPrice) + '</small>' : '') + '</span>' +
        '<span class="adm-pr-num adm-pr-sales">' + (ready ? '<span class="adm-pr-sold">' + num(s.units) + ' sold</span><small>' + (s.aud || !s.robux ? fmtA(s.aud, true) : '') + (s.robux ? (s.aud ? ' | ' : '') + robuxRaw(s.robux) : '') + '</small>' : '<span class="adm-skel adm-skel-amt"></span>') + '</span>' +
        '<span class="adm-pr-act">' +
          '<a class="adm-icon-btn adm-prod-view" href="/product/' + esc(p.id) + '/" target="_blank" rel="noopener" title="View on coldd.dev" aria-label="View on coldd.dev">' + ICON_VIEW + '</a>' +
          '<button class="adm-icon-btn adm-prod-download" type="button" title="Download product file" aria-label="Download">' + ADM_ICON_DOWNLOAD + '</button>' +
          '<button class="adm-icon-btn adm-prod-edit" type="button" title="Edit product" aria-label="Edit">' + ADM_ICON_EDIT + '</button>' +
        '</span></div>';
    }).join('') || anEmpty('No products match.');
  }
  var prodBody = $('admProdBody');
  if (prodBody) prodBody.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.target.closest('a, button')) return;
    var row = e.target.closest('.adm-pr-row[data-id]'); if (row) { e.preventDefault(); openProductEdit(row.getAttribute('data-id')); }
  });
  if (prodBody) prodBody.addEventListener('click', function (e) {
    if (e.target.closest('.adm-prod-view')) return;
    var tr = e.target.closest('.adm-pr-row[data-id]'); if (!tr) return;
    var id = tr.getAttribute('data-id');
    var p = findProduct(id); if (!p) return;
    if (e.target.closest('.adm-prod-toggle')) {
      if (!can('admin')) return;
      var toggleBtn = e.target.closest('.adm-prod-toggle');
      toggleBtn.disabled = true;
      callUpsertProduct(upsertPayloadFor(p, { visible: !p.visible })).then(function () {
        logAudit((p.visible ? 'Unreleased' : 'Released') + ' product "' + p.title + '"');
        admToast((p.visible ? 'Unreleased' : 'Released') + ' "' + p.title + '"', true);
        return refreshProducts();
      }).catch(function (err) {
        toggleBtn.disabled = false;
        admToast(err.message || 'Could not update product', false);
      });
    } else if (e.target.closest('.adm-prod-download')) {
      var dlBtn = e.target.closest('.adm-prod-download');
      dlBtn.disabled = true;
      invokeAdminFn('admin-get-download-url', { productId: p.dbId }, 'Could not download the product file.').then(function (d) {
        dlBtn.disabled = false;
        window.open(d.url, '_blank', 'noopener');
      }).catch(function (err) {
        dlBtn.disabled = false;
        alert(err.message || 'Could not download the product file.');
      });
    } else {
      openProductEdit(id);
    }
  });
  var prodSearch = $('admProdSearch');
  if (prodSearch) prodSearch.addEventListener('input', renderProducts);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#admProdView [data-pr-view]');
    if (!b) return;
    PROD_VIEW = b.getAttribute('data-pr-view') === 'list' ? 'list' : 'grid';
    lsSet('coldd_admin_prod_view_v1', PROD_VIEW);
    renderProducts();
  });

  /* ---- Product edit panel ---- */
  var ADM_ICON_TRASH = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';
  var CATEGORIES_BY_PLATFORM = {};
  window.__CATEGORIES.forEach(function (category) {
    var platform = category.platform;
    if (!CATEGORIES_BY_PLATFORM[platform]) CATEGORIES_BY_PLATFORM[platform] = [];
    CATEGORIES_BY_PLATFORM[platform].push(category.label);
  });
  var editContacts = [];
  var editProofFiles = [];
  var editDevProofFiles = [];
  var editGallery = [];
  var pendingStoragePath = null; // set when a new product file upload succeeds, sent on next save
  var draftSlug = null; // lazily-created placeholder path prefix for uploads before the product has a real slug

  // Uploads a file to Storage via admin-get-upload-url, then PUTs the bytes
  // straight there (bytes never pass through our own server/functions).
  // kind: 'thumbnail' | 'gallery' | 'productFile'. productSlug is only ever
  // used as a Storage path prefix for organization - it doesn't need to
  // match the product's real slug, so a brand-new unsaved product gets a
  // throwaway draft identifier instead of blocking uploads until first save.
  // Which file types each upload area accepts (extension, lower case). The same lists are
  // enforced server-side in admin-get-upload-url; kinds not listed here (staged unreleased
  // files) take anything.
  var UPLOAD_ALLOWED = {
    thumbnail: ['gif', 'png', 'jpg', 'jpeg', 'zip', 'mp4'],
    gallery: ['gif', 'png', 'jpg', 'jpeg', 'zip', 'mp4'],
    productFile: ['zip', 'rbxm', 'rbxl'],
    legalDoc: ['zip', 'mp4', 'png', 'jpg', 'jpeg', 'pdf'],
    addonFile: ['zip', 'rbxm', 'rbxl', 'png', 'jpg', 'jpeg', 'gif', 'pdf', 'mp4']
  };
  function uploadAllowedMsg(kind, file) {
    var list = UPLOAD_ALLOWED[kind];
    if (!list) return null;
    var m = /\.([a-z0-9]+)$/i.exec(file.name || '');
    var ext = m ? m[1].toLowerCase() : '';
    if (list.indexOf(ext) >= 0) return null;
    var shown = list.filter(function (e) { return e !== 'jpg'; }).map(function (e) { return '.' + e; });
    return file.name + ' is not an accepted file type. Accepted: ' + shown.join(', ') + '.';
  }
  /* Upload tray (bottom-right, next to the toasts): one animated progress card per upload, so a big
     file visibly moves instead of the page feeling stuck until it finishes. Each card shows the file
     name, bytes sent, speed and a bar; it turns into a tick when done (and fades away) or a red
     message if it failed (stays until dismissed). */
  var upTrayEl = null;
  function upTray() {
    if (upTrayEl) return upTrayEl;
    upTrayEl = document.createElement('div');
    upTrayEl.className = 'adm-uptray';
    upTrayEl.setAttribute('role', 'region');
    upTrayEl.setAttribute('aria-label', 'Uploads');
    document.body.appendChild(upTrayEl);
    return upTrayEl;
  }
  // Keeps toasts clear of the tray: they sit just above it while uploads are showing.
  function upTraySync() {
    var n = upTrayEl ? upTrayEl.children.length : 0;
    document.documentElement.style.setProperty('--adm-uptray-h', n ? (upTrayEl.offsetHeight + 12) + 'px' : '0px');
    document.body.classList.toggle('adm-uploading', n > 0);
  }
  function fmtRate(bps) { return bps > 0 ? formatFileSize(bps) + '/s' : ''; }
  function uploadTrack(file) {
    var card = document.createElement('div');
    card.className = 'adm-up';
    var ext = (/\.([a-z0-9]+)$/i.exec(file.name || '') || [, 'file'])[1].toUpperCase().slice(0, 4);
    card.innerHTML =
      '<span class="adm-up-ic">' + esc(ext) + '</span>' +
      '<div class="adm-up-main"><div class="adm-up-top"><span class="adm-up-name"></span><span class="adm-up-pct">0%</span></div>' +
      '<div class="adm-up-bar"><span class="adm-up-fill"></span></div>' +
      '<div class="adm-up-sub">Preparing…</div></div>' +
      '<button type="button" class="adm-up-x" aria-label="Cancel upload" title="Cancel upload">×</button>';
    card.querySelector('.adm-up-name').textContent = file.name;
    var fill = card.querySelector('.adm-up-fill'), pctEl = card.querySelector('.adm-up-pct'), sub = card.querySelector('.adm-up-sub'), x = card.querySelector('.adm-up-x');
    upTray().appendChild(card);
    void card.offsetWidth; card.classList.add('in'); upTraySync();
    var t0 = Date.now(), closed = false, finished = false, onCancel = null;
    function close() {
      if (closed) return; closed = true;
      card.classList.remove('in'); card.classList.add('out');
      setTimeout(function () { card.remove(); upTraySync(); }, 260);
    }
    // While the upload runs, × cancels it; once it has finished or failed, × just dismisses the card.
    x.addEventListener('click', function () {
      if (!finished && onCancel) onCancel();
      close();
    });
    return {
      onCancel: function (fn) { onCancel = fn; },
      // sent / total in bytes. Without a real byte count (storage that can't report it) the bar just animates.
      progress: function (sent, total) {
        if (closed) return;
        card.classList.remove('indeterminate');
        var f = total > 0 ? Math.max(0, Math.min(1, sent / total)) : 0;
        fill.style.width = (f * 100).toFixed(1) + '%';
        pctEl.textContent = Math.floor(f * 100) + '%';
        var secs = Math.max(0.25, (Date.now() - t0) / 1000);
        sub.textContent = formatFileSize(sent) + ' of ' + formatFileSize(total) + (sent > 0 ? ' · ' + fmtRate(sent / secs) : '');
      },
      indeterminate: function (msg) { card.classList.add('indeterminate'); sub.textContent = msg || 'Uploading…'; pctEl.textContent = ''; },
      done: function () {
        finished = true; x.hidden = true;
        if (closed) return;
        card.classList.remove('indeterminate'); card.classList.add('ok');
        fill.style.width = '100%'; pctEl.textContent = '✓'; sub.textContent = formatFileSize(file.size) + ' uploaded';
        setTimeout(close, 1800);
      },
      fail: function (msg) {
        finished = true;
        if (closed) return;
        card.classList.remove('indeterminate'); card.classList.add('err');
        pctEl.textContent = '!'; sub.textContent = msg || 'Upload failed'; x.title = 'Dismiss'; x.setAttribute('aria-label', 'Dismiss');
      },
      cancelled: function () { finished = true; close(); }
    };
  }
  // Every upload still running. Saving waits on this being empty: a file row
  // saved mid-upload has no stored path yet, and that empty path used to be
  // written to the product for good ("no stored file to open").
  var ACTIVE_UPLOADS = [];
  function uploadCancelledError() { var e = new Error('Upload cancelled.'); e.cancelled = true; return e; }
  function uploadsBusyMsg() {
    var n = ACTIVE_UPLOADS.length;
    return n ? (n === 1 ? '1 file is' : n + ' files are') + ' still uploading. Wait for ' + (n === 1 ? 'it' : 'them') + ' to finish, or cancel, before saving.' : '';
  }
  window.addEventListener('beforeunload', function (e) {
    if (!ACTIVE_UPLOADS.length) return;
    e.preventDefault(); e.returnValue = '';
  });
  // POST with upload progress (fetch can't report it). Resolves {status, ok, json()} like the pieces of a
  // fetch Response the callers below already use.
  function xhrPost(url, body, onProgress, ctl) {
    return new Promise(function (resolve, reject) {
      if (ctl && ctl.cancelled) { reject(uploadCancelledError()); return; }
      var xhr = new XMLHttpRequest();
      if (ctl) ctl.xhr = xhr;
      xhr.open('POST', url);
      xhr.upload.onprogress = function (e) { if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total); };
      xhr.onerror = function () { reject(new TypeError('network')); };
      xhr.onabort = function () { reject(ctl && ctl.cancelled ? uploadCancelledError() : new TypeError('aborted')); };
      xhr.onload = function () {
        var text = xhr.responseText;
        resolve({ status: xhr.status, ok: xhr.status >= 200 && xhr.status < 300, json: function () { try { return Promise.resolve(JSON.parse(text)); } catch (e) { return Promise.reject(e); } } });
      };
      xhr.send(body);
    });
  }
  // The returned promise carries .cancel(), which stops the upload and rejects
  // it with err.cancelled set.
  function uploadToStorageRaw(kind, file, slugOverride) {
    var tracker = uploadTrack(file);
    var ctl = { cancelled: false, xhr: null };
    ctl.cancel = function () {
      if (ctl.cancelled) return;
      ctl.cancelled = true;
      if (ctl.xhr) try { ctl.xhr.abort(); } catch (_) {}
    };
    tracker.onCancel(ctl.cancel);
    ACTIVE_UPLOADS.push(ctl);
    function settle() { var i = ACTIVE_UPLOADS.indexOf(ctl); if (i !== -1) ACTIVE_UPLOADS.splice(i, 1); }
    var p = uploadToStorageRaw2(kind, file, slugOverride, tracker, ctl).then(function (r) {
      // Supabase Storage uploads can't be aborted mid-flight; a cancel still drops the result.
      if (ctl.cancelled) throw uploadCancelledError();
      settle(); tracker.done(); return r;
    }).catch(function (err) {
      settle();
      if (ctl.cancelled) { tracker.cancelled(); throw uploadCancelledError(); }
      tracker.fail((err && err.message) || 'Upload failed');
      throw err;
    });
    p.cancel = ctl.cancel;
    return p;
  }
  function uploadToStorageRaw2(kind, file, slugOverride, tracker, ctl) {
    var typeMsg = uploadAllowedMsg(kind, file);
    if (typeMsg) return Promise.reject(new Error(typeMsg));
    var slug = slugOverride || $('admEditId').value;
    if (!slug) {
      if (!draftSlug) draftSlug = 'draft-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      slug = draftSlug;
    }
    // Public images are capped at 100 MB by the upload server (admin-get-upload-url).
    // Say so up front, with the file's real size, instead of the server's bare "File is too large."
    if ((kind === 'thumbnail' || kind === 'gallery') && file.size > 100 * 1024 * 1024) {
      return Promise.reject(new Error(file.name + ' is ' + formatFileSize(file.size) + ', over the 100 MB image limit.'));
    }
    return invokeAdminFn('admin-get-upload-url', { kind: kind, productSlug: slug, filename: file.name }, 'Could not prepare upload.').then(function (d) {
      // driver:'cdn' = signed POST to cdn.coldd.dev/upload.php (Ultimate Hosting);
      // no driver = Supabase Storage, used until the CDN secrets are set.
      if (d.driver === 'cdn' && d.chunked) {
        // Private files go up in 4MB pieces so size isn't limited by PHP's
        // per-request caps; each piece is retried a few times so a blip on a
        // multi-hundred-MB upload doesn't force a restart.
        var CHUNK = 4 * 1024 * 1024;
        var sendChunk = function (offset, tries) {
          var end = Math.min(offset + CHUNK, file.size);
          var body = new FormData();
          body.append('file', file.slice(offset, end), 'chunk');
          var last = end >= file.size ? 1 : 0;
          return xhrPost(d.uploadUrl + '&offset=' + offset + '&last=' + last, body, function (loaded) { tracker.progress(offset + Math.min(end - offset, loaded), file.size); }, ctl).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (j) {
              if (r.status === 409 && typeof j.have === 'number' && j.have > offset && j.have < file.size) return sendChunk(j.have, 3); // earlier attempt had landed; resume after it
              if (!r.ok || !j.ok) { var e = new Error(j.error || 'Upload failed (' + r.status + ').'); e.fatal = r.status >= 400 && r.status < 500; throw e; }
              return last ? null : sendChunk(end, 3);
            });
          }).catch(function (e) {
            if (ctl.cancelled) throw uploadCancelledError();
            if (!e.fatal && tries > 1) return sendChunk(offset, tries - 1);
            throw new Error(e.fatal ? e.message : 'File storage is temporarily unavailable. Please try again shortly.');
          });
        };
        tracker.progress(0, file.size);
        return sendChunk(0, 3).then(function () { return { path: d.path, publicUrl: d.publicUrl }; });
      }
      if (d.driver === 'cdn') {
        // The upload server saves the image, then copies it to the Storage Box. When that copy is
        // slow, Cloudflare can drop the response even though the file was stored, so a dropped or
        // 5xx response is retried. "Already exists" on a retry means an earlier try landed; that
        // counts as done once the image is confirmed live (the path is unique to this upload).
        var done = function () { return { path: d.path, publicUrl: d.publicUrl }; };
        var landed = function () {
          // An <img> load, not fetch: media on the CDN carries no CORS header.
          if (!d.publicUrl || !/\.(png|jpe?g|gif|webp|avif)$/i.test(d.publicUrl)) return Promise.resolve(false);
          return new Promise(function (res) {
            var img = new Image();
            img.onload = function () { res(true); };
            img.onerror = function () { res(false); };
            img.src = d.publicUrl + '?check=' + Date.now();
          });
        };
        var sendImage = function (tries) {
          var fd = new FormData();
          fd.append('file', file);
          tracker.progress(0, file.size);
          var retry = function (failMsg) {
            if (ctl.cancelled) throw uploadCancelledError();
            if (tries <= 1) throw new Error(failMsg);
            return new Promise(function (res) { setTimeout(res, tries === 3 ? 2000 : 5000); }).then(function () { return sendImage(tries - 1); });
          };
          return xhrPost(d.uploadUrl, fd, function (loaded) { tracker.progress(Math.min(file.size, loaded), file.size); }, ctl).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (j) {
              if (r.ok && j.ok) return done();
              if (r.status === 409 && tries < 3) return landed().then(function (ok) { if (ok) return done(); throw new Error(j.error || 'Upload failed.'); });
              if (r.status >= 500) return retry(j.error || 'Image storage is temporarily unavailable. Please try again shortly.');
              throw new Error(j.error || 'Upload failed (' + r.status + ').');
            });
          }, function (e) {
            if (e && e.cancelled) throw e;
            return retry('Image storage is temporarily unavailable. Please try again shortly.');
          });
        };
        return sendImage(3);
      }
      tracker.indeterminate('Uploading ' + formatFileSize(file.size) + '…');
      return window.coldSupabase.storage.from(d.bucket).uploadToSignedUrl(d.path, d.token, file).then(function (upRes) {
        if (upRes.error) throw new Error(upRes.error.message || 'Upload failed.');
        return { path: d.path, publicUrl: d.publicUrl };
      });
    });
  }

  // Every upload reports back with the same corner toast as "Product created":
  // green and auto-dismissing on success, red and sticky (click to dismiss) on failure.
  function uploadToStorage(kind, file, slugOverride) {
    var raw = uploadToStorageRaw(kind, file, slugOverride);
    var p = raw.then(function (r) {
      admToast('Uploaded ' + file.name, true);
      return r;
    }, function (err) {
      if (err && err.cancelled) admToast('Cancelled ' + file.name, true);
      else admToast(file.name + ' failed to upload: ' + ((err && err.message) || 'try again'), false);
      if (err && typeof err === 'object') err.toasted = true;
      throw err;
    });
    p.cancel = raw.cancel;
    return p;
  }

  /* ---- GIF thumbnail video previews ----------------------------------------
     The storefront plays a GIF thumbnail as video (catalog.js): <base>.jpg poster,
     <base>.sm.mp4 (640px, cards) and <base>.mp4 (full size, product page), stored next to
     the GIF. They are made here, in the admin's browser (WebCodecs decodes the GIF and
     encodes H.264; mp4-muxer packs the file), as soon as a GIF thumbnail is uploaded, and
     again when a product whose GIF has none is opened. Each run counts as an upload, so
     the product can't be saved until its previews exist. Without browser support the GIF
     simply plays as before. */
  var GIF_MEDIA = /^https:\/\/cdn\.coldd\.dev\/(media\/.+)\.gif$/i;
  var gifPreviewRuns = {};
  var muxerLoad = null;
  function gifPreviewSupported() {
    return 'ImageDecoder' in window && 'VideoEncoder' in window && 'VideoFrame' in window && 'OffscreenCanvas' in window;
  }
  function loadMuxer() {
    if (window.Mp4Muxer) return Promise.resolve(window.Mp4Muxer);
    if (!muxerLoad) muxerLoad = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = '/vendor/mp4-muxer-5.2.1.js';
      s.onload = function () { window.Mp4Muxer ? resolve(window.Mp4Muxer) : reject(new Error('Video packer failed to load.')); };
      s.onerror = function () { muxerLoad = null; reject(new Error('Video packer failed to load.')); };
      document.head.appendChild(s);
    });
    return muxerLoad;
  }
  // Decodes the GIF once and encodes both videos and the poster from the same frames.
  async function encodeGifPreviews(blob, ctl, onFrame) {
    var M = await loadMuxer();
    var dec = new ImageDecoder({ data: await blob.arrayBuffer(), type: 'image/gif' });
    await dec.tracks.ready;
    await dec.completed;
    var count = dec.tracks.selectedTrack.frameCount;
    var probe = (await dec.decode({ frameIndex: 0 })).image;
    var W = probe.displayWidth, H = probe.displayHeight;
    probe.close();
    function even(n) { return Math.max(2, n - (n % 2)); }
    var fw = even(Math.min(W, 1920)), fh = even(Math.round(H * fw / W));
    var sw = even(Math.min(640, fw)), sh = even(Math.round(fh * sw / fw));
    function track(w, h, bitrate) {
      var muxer = new M.Muxer({ target: new M.ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h }, fastStart: 'in-memory' });
      var t = { w: w, h: h, muxer: muxer, failed: null, canvas: new OffscreenCanvas(w, h) };
      t.ctx = t.canvas.getContext('2d');
      t.enc = new VideoEncoder({ output: function (chunk, meta) { muxer.addVideoChunk(chunk, meta); }, error: function (e) { t.failed = e; } });
      t.enc.configure({ codec: w * h > 921600 ? 'avc1.640033' : 'avc1.64001f', width: w, height: h, bitrate: bitrate, bitrateMode: 'variable', framerate: 50, latencyMode: 'quality', avc: { format: 'avc' } });
      return t;
    }
    // About 10 Mbps at 1080p, scaled with size (VFX has a lot of fine motion).
    var full = track(fw, fh, Math.min(12e6, Math.max(3e6, fw * fh * 5))), small = track(sw, sh, 2.5e6);
    var posterAt = Math.floor(count * 0.45), poster = null, ts = 0;
    try {
      for (var i = 0; i < count; i++) {
        if (ctl.cancelled) throw uploadCancelledError();
        var img = (await dec.decode({ frameIndex: i })).image;
        // Browsers play GIF delays under 2cs as 10cs; match that so the video runs at the GIF's speed.
        var dur = img.duration && img.duration >= 20000 ? img.duration : 100000;
        for (var t of [full, small]) {
          if (t.failed) throw t.failed;
          t.ctx.fillStyle = '#000'; t.ctx.fillRect(0, 0, t.w, t.h);
          t.ctx.drawImage(img, 0, 0, t.w, t.h);
          var vf = new VideoFrame(t.canvas, { timestamp: ts, duration: dur });
          t.enc.encode(vf, { keyFrame: i % 100 === 0 });
          vf.close();
          while (t.enc.encodeQueueSize > 6) await new Promise(function (r) { setTimeout(r, 4); });
        }
        if (i === posterAt) poster = await small.canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
        img.close();
        ts += dur;
        onFrame(i + 1, count);
      }
      var out = {};
      for (var key of ['full', 'small']) {
        var tr = key === 'full' ? full : small;
        await tr.enc.flush();
        if (tr.failed) throw tr.failed;
        tr.muxer.finalize();
        out[key] = new Blob([tr.muxer.target.buffer], { type: 'video/mp4' });
      }
      out.poster = poster;
      return out;
    } finally {
      [full, small].forEach(function (t) { if (t.enc.state !== 'closed') t.enc.close(); });
      dec.close();
    }
  }
  // blob: the GIF (null = fetch it from the site, same origin as cdn.coldd.dev's files).
  function makeGifPreviews(gifUrl, blob, label) {
    var m = GIF_MEDIA.exec(gifUrl || '');
    if (!m || !gifPreviewSupported()) return Promise.resolve(false);
    if (gifPreviewRuns[gifUrl]) return gifPreviewRuns[gifUrl];
    var info = { name: 'Video preview: ' + (label || m[1].split('/').pop() + '.gif'), size: 0 };
    var tracker = uploadTrack(info);
    var ctl = { cancelled: false, xhr: null };
    ctl.cancel = function () { ctl.cancelled = true; if (ctl.xhr) try { ctl.xhr.abort(); } catch (_) {} };
    tracker.onCancel(ctl.cancel);
    ACTIVE_UPLOADS.push(ctl);
    tracker.indeterminate('Reading GIF…');
    var run = (blob ? Promise.resolve(blob) : fetch('/' + m[1] + '.gif').then(function (r) {
      if (!r.ok) throw new Error('Could not read the GIF (' + r.status + ').');
      return r.blob();
    })).then(function (gif) {
      return encodeGifPreviews(gif, ctl, function (done, total) {
        tracker.indeterminate(done < total ? 'Encoding video… ' + Math.floor(done * 100 / total) + '%' : 'Uploading previews…');
      });
    }).then(function (files) {
      info.size = files.poster.size + files.small.size + files.full.size;
      var parts = [['jpg', files.poster, 'image/jpeg'], ['sm', files.small, 'video/mp4'], ['full', files.full, 'video/mp4']];
      return parts.reduce(function (p, part) {
        return p.then(function () {
          if (ctl.cancelled) throw uploadCancelledError();
          return invokeAdminFn('admin-get-upload-url', { kind: 'gifCompanion', of: gifUrl, variant: part[0] }, 'Could not prepare upload.').then(function (d) {
            var fd = new FormData();
            fd.append('file', part[1], d.path.split('/').pop());
            return xhrPost(d.uploadUrl, fd, null, ctl).then(function (r) {
              return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) throw new Error(j.error || 'Upload failed (' + r.status + ').'); });
            });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      tracker.done();
      return true;
    }, function (err) {
      if (ctl.cancelled) { tracker.cancelled(); return false; }
      console.warn('[admin] GIF video preview failed:', err);
      tracker.fail('Preview not made (the GIF still shows): ' + ((err && err.message) || 'error'));
      return false;
    }).then(function (ok) {
      var i = ACTIVE_UPLOADS.indexOf(ctl); if (i !== -1) ACTIVE_UPLOADS.splice(i, 1);
      delete gifPreviewRuns[gifUrl];
      return ok;
    });
    gifPreviewRuns[gifUrl] = run;
    return run;
  }
  // For a product opened in the editor: make the previews if its GIF has none yet. The
  // check uses a one-off URL so it can never leave a cached "missing" answer behind.
  function ensureGifPreviews(gifUrl, label) {
    var m = GIF_MEDIA.exec(gifUrl || '');
    if (!m || !gifPreviewSupported() || gifPreviewRuns[gifUrl]) return;
    fetch('/' + m[1] + '.sm.mp4?check=' + Date.now(), { method: 'HEAD' }).then(function (r) {
      if (r.status === 404) makeGifPreviews(gifUrl, null, label);
    }).catch(function () {});
  }

  // The placeholder is the products table's column default, so a product that
  // has never had a real upload still reads as having a file. Say so plainly
  // rather than leaving the admin to guess.
  var PLACEHOLDER_PATH = '_shared/placeholder.zip';
  // The product file shows as a card (type badge, name, Download and Remove)
  // instead of a line of text. "removed" holds a pending removal per panel; it
  // saves with the product, like a pending upload does.
  var FILE_REMOVED = { edit: false, upd: false };
  function fileExtOf(name) { var m = /\.([a-z0-9]{1,5})$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : 'file'; }
  function fileNoteMsg(el, text, warn) {
    if (!el) return;
    el.hidden = false;
    el.innerHTML = '<div class="adm-filecard-main"><span class="' + (warn ? 'adm-note-warn' : 'adm-sub') + '">' + esc(text) + '</span></div>';
  }
  function setFileNote(el, storagePath, pendingName) {
    if (!el) return;
    var scope = el.id === 'admUpdFileNote' ? 'upd' : 'edit';
    var name, status, canDownload = false;
    if (pendingName) {
      name = pendingName; status = 'Uploaded, saves with the product';
    } else if (storagePath && storagePath !== PLACEHOLDER_PATH && !FILE_REMOVED[scope]) {
      // Strip the 8-char storage prefix so this matches the filename the buyer
      // actually receives (see _shared/download.ts downloadName).
      name = storagePath.split('/').pop().replace(/^[0-9a-f]{8}-/i, '');
      status = 'Attached'; canDownload = true;
    } else {
      el.hidden = true; el.innerHTML = '';
      return;
    }
    el.hidden = false;
    el.innerHTML = '<span class="adm-filecard-ic">' + esc(fileExtOf(name)) + '</span>' +
      '<div class="adm-filecard-main"><strong>' + esc(name) + '</strong><span class="adm-sub">' + status + '</span></div>' +
      '<div class="adm-filecard-acts">' +
        (canDownload ? '<button type="button" class="adm-mp-done" data-fc="download" data-scope="' + scope + '">Download</button>' : '') +
        '<button type="button" class="adm-mp-del" data-fc="remove" data-scope="' + scope + '" title="Remove file" aria-label="Remove file">' + ADM_ICON_TRASH + '</button>' +
      '</div>';
  }

  /* ---- Reusable custom dropdown (replaces native <select> everywhere in admin) ----
     root must contain .adm-dd-btn (with .adm-dd-val + chevron) and .adm-dd-menu,
     matching the markup already used for the product category picker.

     opts.searchable: injects a filter input at the top of the menu - for the
     user/product pickers (grant form, reseller product), which can run to
     hundreds of unsorted rows otherwise (a tester flagged scrolling a long,
     non-alphabetical user list to find one person as unusable).
     opts.multi: value becomes a comma-joined list of selected values instead
     of one, checkboxes instead of radio dots, clicking an option toggles it
     without closing the menu. Only the product picker in the grant form
     needs this (granting several products to one user at once). */
  function makeDropdown(root, opts) {
    opts = opts || {};
    if (!root) return { setOptions: function () {}, setValue: function () {}, getValue: function () { return ''; }, close: function () {} };
    var btn = root.querySelector('.adm-dd-btn');
    var valEl = root.querySelector('.adm-dd-val');
    var menu = root.querySelector('.adm-dd-menu');
    var valueInput = opts.valueInput || null;
    var placeholder = opts.placeholder || 'Select…';
    var multi = !!opts.multi;
    var current = multi ? [] : '';
    var optionList = [];

    function close() { root.classList.remove('open'); if (menu) menu.hidden = true; if (btn) btn.setAttribute('aria-expanded', 'false'); }
    function open() {
      root.classList.add('open'); if (menu) menu.hidden = false; if (btn) btn.setAttribute('aria-expanded', 'true');
      var search = menu ? menu.querySelector('.adm-dd-search') : null;
      if (search) { search.value = ''; filterOptions(''); setTimeout(function () { search.focus(); }, 30); }
    }
    function labelFor(value) {
      var found = optionList.filter(function (o) { return o.value === value; })[0];
      return found ? found.label : value;
    }
    function filterOptions(q) {
      q = (q || '').trim().toLowerCase();
      if (!menu) return;
      Array.prototype.forEach.call(menu.querySelectorAll('.adm-dd-opt'), function (o) {
        var label = (o.getAttribute('data-label') || '').toLowerCase();
        o.hidden = !!q && label.indexOf(q) < 0;
      });
    }
    function syncButtonLabel() {
      if (!valEl) return;
      var empty = multi ? current.length === 0 : !current;
      var text;
      if (empty) text = placeholder;
      else if (!multi) text = labelFor(current);
      else if (current.length <= 3) text = current.map(function (v) { return labelFor(v); }).join(', ');
      else text = current.length + ' selected';
      valEl.textContent = text;
      valEl.classList.toggle('placeholder', empty);
    }
    function setValue(value, silent) {
      current = multi ? (Array.isArray(value) ? value.slice() : (value ? String(value).split(',').filter(Boolean) : [])) : (value || '');
      syncButtonLabel();
      if (valueInput) valueInput.value = multi ? current.join(',') : current;
      if (menu) Array.prototype.forEach.call(menu.querySelectorAll('.adm-dd-opt'), function (o) {
        var v = o.getAttribute('data-value');
        var isActive = multi ? current.indexOf(v) >= 0 : v === current;
        o.classList.toggle('active', isActive);
        o.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      if (!silent && typeof opts.onChange === 'function') opts.onChange(current);
    }
    function toggleValue(v) {
      var i = current.indexOf(v);
      var next = current.slice();
      if (i >= 0) next.splice(i, 1); else next.push(v);
      setValue(next);
    }
    function setOptions(list, selected) {
      optionList = list.map(function (o) { return typeof o === 'string' ? { value: o, label: o } : o; });
      if (menu) {
        var searchHtml = opts.searchable ? '<input type="text" class="adm-dd-search adm-input" placeholder="Search…" />' : '';
        menu.innerHTML = searchHtml + optionList.map(function (o) {
          return '<button type="button" class="adm-dd-opt" data-value="' + esc(o.value) + '" data-label="' + esc(o.label) + '" role="option" aria-selected="false"><span>' + esc(o.label) + '</span><span class="adm-dd-radio' + (multi ? ' adm-dd-check' : '') + '"></span></button>';
        }).join('');
        Array.prototype.forEach.call(menu.querySelectorAll('.adm-dd-opt'), function (o) {
          o.addEventListener('click', function () {
            if (multi) toggleValue(o.getAttribute('data-value'));
            else { setValue(o.getAttribute('data-value')); close(); }
          });
        });
        var search = menu.querySelector('.adm-dd-search');
        if (search) {
          search.addEventListener('input', function () { filterOptions(search.value); });
          // Enter picks the first visible match, so typing "ani" + Enter is the whole interaction.
          search.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') { close(); if (btn) btn.focus(); return; }
            if (e.key !== 'Enter') return;
            e.preventDefault();
            var first = Array.prototype.filter.call(menu.querySelectorAll('.adm-dd-opt'), function (o) { return !o.hidden; })[0];
            if (first) first.click();
          });
        }
      }
      setValue((selected != null ? selected : current), true);
    }
    if (btn) btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (menu && menu.hidden) open(); else close();
    });
    // Searchable dropdowns: typing a letter on the focused button opens the list with that letter pre-filled.
    if (btn && opts.searchable) btn.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ') return;
      e.preventDefault();
      open();
      var search = menu ? menu.querySelector('.adm-dd-search') : null;
      if (search) { search.value = e.key; filterOptions(e.key); }
    });
    document.addEventListener('click', function (e) { if (!root.contains(e.target)) close(); });

    return { setOptions: setOptions, setValue: setValue, getValue: function () { return current; }, close: close };
  }

  var prodSortDropdown = makeDropdown($('admProdSortDD'), {
    onChange: function (v) { PROD_SORT = v || 'newest'; lsSet('coldd_admin_prod_sort_v1', PROD_SORT); renderProducts(); }
  });
  prodSortDropdown.setOptions([
    { value: 'newest', label: 'Newest' },
    { value: 'oldest', label: 'Oldest' },
    { value: 'sales-desc', label: 'Highest Sales' },
    { value: 'sales-asc', label: 'Lowest Sales' },
    { value: 'price-desc', label: 'Price: High to Low' },
    { value: 'price-asc', label: 'Price: Low to High' }
  ], PROD_SORT);

  var subcatDropdown = makeDropdown($('admEditSubcatDD'), { valueInput: $('admEditSubcat'), placeholder: 'Select subcategories', searchable: true, multi: true });
  function populateSubcatSelect(cat, selected) {
    var subs = Object.entries(window.__SUBCAT_LABELS[cat] || {});
    var opts = subs.map(function (s) { return { value: s[0], label: s[1] }; });
    // A product can sit in several sub-categories: "selected" is a
    // comma-separated list. Keep any stored value that is no longer in the list
    // visible so saving doesn't silently drop it.
    var sel = selected ? String(selected).split(',').map(function (v) { return v.trim(); }).filter(Boolean) : [];
    sel.forEach(function (v) { if (!opts.some(function (o) { return o.value === v; })) opts.push({ value: v, label: v }); });
    subcatDropdown.setOptions(opts, sel);
  }
  var catDropdown = makeDropdown($('admEditCatDD'), {
    valueInput: $('admEditCat'), placeholder: 'Select category', searchable: true,
    onChange: function (cat) {
      populateSubcatSelect(cat, null);
      // Hand focus to Subcategory so the next keystroke starts searching it.
      var sb = $('admEditSubcatDD') && $('admEditSubcatDD').querySelector('.adm-dd-btn');
      if (sb && cat) sb.focus();
    }
  });
  function populateCategorySelect(platform, selected, subcatToKeep) {
    var cats = CATEGORIES_BY_PLATFORM[platform] || [];
    if (selected && cats.indexOf(selected) < 0) cats = cats.concat([selected]);
    // No default category on a new product - defaulting to the first one in
    // the list silently let "Finished Games & Templates" through on
    // anything the admin forgot to categorize, since the required-field
    // check saw a non-empty value either way.
    var finalCat = selected || '';
    catDropdown.setOptions(cats, finalCat);
    populateSubcatSelect(finalCat, subcatToKeep);
  }
  function setEditPlatform(platform, catToKeep, subcatToKeep) {
    $('admEditPlatform').value = platform;
    populateCategorySelect(platform, catToKeep, subcatToKeep);
    updateDevexAutofill();
  }
  // The Robux price rounds up to a clean hundred rather than quoting the
  // raw DevEx figure (e.g. $5 -> 1316 -> 1400) since nobody prices a Robux
  // listing at a number like 1316.
  function devexRobuxPrice(usdPrice) { return Math.ceil((usdPrice / DEVEX_USD_PER_ROBUX) / 100) * 100; }
  // Set once the admin types into a Robux field directly, or once an
  // existing product with its own non-formula Robux price loads - either
  // way, autofill backs off and leaves their number alone from then on.
  var robuxPriceManuallySet = false;
  var resellRobuxPriceManuallySet = false;
  function noRobuxOn() { var b = $('admEditNoRobux'); return !!(b && b.checked); }
  function applyNoRobux() {
    var off = noRobuxOn();
    ['admEditRobuxPrice', 'admEditResellRobuxPrice'].forEach(function (id) { var el = $(id); if (!el) return; el.disabled = off; if (off) el.value = ''; });
    if (!off) { robuxPriceManuallySet = false; resellRobuxPriceManuallySet = false; updateDevexAutofill(); }
  }
  function updateDevexAutofill() {
    if (noRobuxOn()) return;
    var platform = ($('admEditPlatform') || {}).value;
    if (platform !== 'Roblox') return;
    var usdPrice = parseFloat($('admEditPrice').value) || 0;
    if (!robuxPriceManuallySet) $('admEditRobuxPrice').value = usdPrice > 0 ? devexRobuxPrice(usdPrice) : '';
    var resellUsdPrice = parseFloat($('admEditResellPrice').value) || 0;
    if (!resellRobuxPriceManuallySet) $('admEditResellRobuxPrice').value = resellUsdPrice > 0 ? devexRobuxPrice(resellUsdPrice) : '';
  }
  // f.path (real upload, private product-files bucket) opens via a
  // freshly-minted signed URL on click - no permanent URL is ever stored,
  // so there's nothing to go stale. f.url only appears on entries saved
  // before that existed (a blob: URL, dead the moment that tab closed) -
  // shown as plain text since there's nothing left to link to.
  function renderFileList(listId, files, removeClass) {
    var list = $(listId); if (!list) return;
    list.innerHTML = files.map(function (f, i) {
      var name = typeof f === 'string' ? f : (f.name || '');
      var path = typeof f === 'string' ? null : f.path;
      var ext = fileExtOf(name);
      var kind = /^(mp4|webm|mov|m4v)$/.test(ext) ? 'video' : /^(png|jpe?g|gif|webp)$/.test(ext) ? 'image' : /^(mp3|wav|ogg|m4a)$/.test(ext) ? 'audio' : 'file';
      var acts = '';
      if (f && f.uploading) {
        return '<div class="adm-file-item adm-file-card"><span class="adm-filecard-ic">' + esc(ext) + '</span>' +
          '<span class="adm-file-name">' + esc(name) + ' <span class="adm-sub">Uploading…</span></span>' +
          '<button type="button" class="adm-mp-del ' + removeClass + '" data-i="' + i + '">Cancel</button></div>';
      }
      if (path) {
        if (kind !== 'file') acts += '<button type="button" class="adm-mp-done" data-fl="view" data-kind="' + kind + '" data-path="' + esc(path) + '">' + (kind === 'image' ? 'View' : 'Play') + '</button>';
        acts += '<button type="button" class="adm-mp-done" data-fl="download" data-path="' + esc(path) + '">Download</button>';
      }
      return '<div class="adm-file-item adm-file-card"><span class="adm-filecard-ic">' + esc(ext) + '</span>' +
        '<span class="adm-file-name">' + esc(name) + (path ? '' : ' <em>(no stored file to open, upload it again)</em>') + '</span>' + acts +
        '<button type="button" class="adm-icon-btn ' + removeClass + '" data-i="' + i + '" title="Remove" aria-label="Remove">' + ADM_ICON_TRASH + '</button>' +
        '<div class="adm-file-preview" hidden></div></div>';
    }).join('') || '<p class="adm-empty" style="padding:8px 0;">No files uploaded yet.</p>';
  }
  function renderProofList() { renderFileList('admLegalProofList', editProofFiles, 'adm-proof-remove'); }
  function renderDevProofList() { renderFileList('admLegalDevProofList', editDevProofFiles, 'adm-dev-proof-remove'); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fl]');
    if (!b || !(b.closest('#admLegalProofList') || b.closest('#admLegalDevProofList'))) return;
    var act = b.getAttribute('data-fl'), path = b.getAttribute('data-path'), kind = b.getAttribute('data-kind');
    var prev = b.closest('.adm-file-item').querySelector('.adm-file-preview');
    if (act === 'view' && prev && !prev.hidden) { prev.hidden = true; prev.innerHTML = ''; b.textContent = kind === 'image' ? 'View' : 'Play'; return; }
    var label = b.textContent;
    b.disabled = true; b.textContent = 'Opening…';
    invokeAdminFn('admin-get-download-url', { path: path }, 'Could not open file.').then(function (d) {
      b.disabled = false;
      if (act === 'download') { b.textContent = label; window.open(d.url, '_blank', 'noopener'); return; }
      b.textContent = 'Hide';
      var u = esc(d.url);
      prev.innerHTML = kind === 'video' ? '<video controls autoplay playsinline preload="metadata" src="' + u + '"></video>'
        : kind === 'audio' ? '<audio controls autoplay src="' + u + '"></audio>'
        : '<img src="' + u + '" alt="" />';
      prev.hidden = false;
    }).catch(function (err) {
      b.disabled = false; b.textContent = label;
      admToast(err.message || 'Could not open file.', false);
    });
  });
  function renderGalleryList() {
    var list = $('admEditGalleryList'); if (!list) return;
    list.innerHTML = editGallery.map(function (src, i) {
      return '<div class="adm-gallery-item"><a href="' + esc(src) + '" target="_blank" rel="noopener"><img src="' + esc(src) + '" alt="" /></a><button type="button" class="adm-gallery-remove" data-i="' + i + '">' + ADM_ICON_TRASH + '</button></div>';
    }).join('');
  }
  function updateThumbPreview() {
    var img = $('admEditThumbPreview'); if (!img) return;
    var url = $('admEditThumbUrl').value.trim();
    img.src = url;
    $('admEditThumbEmpty').hidden = !!url;
    $('admEditThumbPreviewWrap').hidden = !url;
  }
  function addThumbFile(file) {
    if (!file) return;
    uploadToStorage('thumbnail', file).then(function (r) {
      $('admEditThumbUrl').value = r.publicUrl;
      updateThumbPreview();
      // A GIF thumbnail gets its video previews straight away (see makeGifPreviews).
      if (/\.gif$/i.test(r.publicUrl || '')) makeGifPreviews(r.publicUrl, file, file.name);
    }).catch(function () { /* admToast already reported it */ });
  }
  function addGalleryFiles(files) {
    Array.prototype.forEach.call(files, function (f) {
      uploadToStorage('gallery', f).then(function (r) {
        editGallery.push(r.publicUrl);
        renderGalleryList();
      }).catch(function () { /* admToast already reported it */ });
    });
  }
  function renderContactList() {
    var list = $('admLegalContactList'); if (!list) return;
    list.innerHTML = editContacts.map(function (c, i) {
      return '<div class="adm-contact-row" data-i="' + i + '">' +
        '<input type="text" class="adm-input adm-contact-label" placeholder="Label (e.g. Discord username)" value="' + esc(c.label || '') + '" />' +
        '<input type="text" class="adm-input adm-contact-value" placeholder="Value" value="' + esc(c.value || '') + '" />' +
        '<button type="button" class="adm-icon-btn adm-contact-remove">' + ADM_ICON_TRASH + '</button></div>';
    }).join('');
  }

  // License types (Legal card): pick every one that applies. Revenue Share reveals the percentage owed
  // to the owner and where to pay them. Resell Rights without Resell+ means we may NOT sell resell
  // licences, so that setting is switched off and locked (the database and admin-upsert-product
  // enforce the same rule).
  var LICENSE_TYPES = [
    { value: 'ownership', label: 'Ownership' },
    { value: 'resell_plus', label: 'Resell+' },
    { value: 'resell_rights', label: 'Resell Rights' },
    { value: 'revenue_share', label: 'Revenue Share' }
  ];
  var LICENSE_HELP = {
    ownership: 'Ownership: we own this product outright.',
    resell_plus: 'Resell+: we can sell this as normal and also sell resell licenses to others.',
    resell_rights: 'Resell Rights: we can sell this, but we cannot sell resell licenses to others.',
    revenue_share: 'Revenue Share: we sell this and owe the owner a percentage of every sale.'
  };
  function licenseTypesValue() { return ($('admLegalLicenseType').value || '').split(',').filter(Boolean); }
  function licenseBlocksResell(types) { return types.indexOf('resell_rights') >= 0 && types.indexOf('resell_plus') < 0; }
  function updateLicenseTypeUi(fromUser) {
    var types = licenseTypesValue();
    $('admLegalLicenseTypeHelp').textContent = types.map(function (t) { return LICENSE_HELP[t]; }).filter(Boolean).join(' ');
    $('admLegalRevShare').hidden = types.indexOf('revenue_share') < 0;
    var box = $('admEditResell'), bar = $('admEditResellBar'), blocked = licenseBlocksResell(types);
    if (box) {
      var wasOn = box.checked;
      box.disabled = blocked;
      if (blocked) {
        box.checked = false;
        $('admEditResellPriceWrap').hidden = true; $('admEditResellRobuxPriceWrap').hidden = true;
        if (wasOn && fromUser === true) admToast('Resell licences switched off: this product is Resell Rights only', false);
      }
    }
    if (bar) bar.hidden = !blocked;
  }
  var licenseTypeDropdown = makeDropdown($('admLegalLicenseTypeDD'), { valueInput: $('admLegalLicenseType'), placeholder: 'Select license types', multi: true, onChange: function () { updateLicenseTypeUi(true); } });
  licenseTypeDropdown.setOptions(LICENSE_TYPES, []);
  function setLicenseTypeFields(legal) {
    licenseTypeDropdown.setValue(legal.licenseTypes || [], true);
    $('admLegalRevSharePct').value = legal.revenueSharePct !== '' && legal.revenueSharePct != null ? legal.revenueSharePct : '';
    $('admLegalRevSharePlatform').value = legal.revenueSharePaymentPlatform || '';
    $('admLegalRevShareLink').value = legal.revenueSharePaymentLink || '';
    updateLicenseTypeUi(false);
  }

  function openProductEdit(id, opts) {
    var p = findProduct(id); if (!p) return;
    var refill = !!(opts && opts.refill);
    if (!refill) clearInvalidMarks();
    pendingStoragePath = null;
    ensureGifPreviews(p.image, p.title + ' thumbnail');
    $('admEditId').value = p.id;
    $('admEditTitleInput').value = p.title;
    $('admEditPrice').value = p.price;
    $('admEditRobuxPrice').value = p.robuxPrice != null ? p.robuxPrice : '';
    robuxPriceManuallySet = p.robuxPrice != null;
    $('admEditWasPrice').value = p.wasPrice != null ? p.wasPrice : '';
    $('admEditWasPriceWrap').hidden = false;
    $('admEditPriority').checked = !!p.priority;
    setEditPlatform(p.platform, p.cat, p.subcat);
    $('admEditSubtext').value = p.desc || '';
    $('admEditLongDesc').value = p.longDesc || '';
    $('admEditResell').checked = !!p.resell;
    $('admEditResellPrice').value = p.resellPrice != null ? p.resellPrice : '';
    $('admEditResellRobuxPrice').value = p.resellRobuxPrice != null ? p.resellRobuxPrice : '';
    resellRobuxPriceManuallySet = p.resellRobuxPrice != null;
    $('admEditNoRobux').checked = !!p.robuxDisabled;
    applyNoRobux();
    $('admEditResellPriceWrap').hidden = !p.resell;
    $('admEditResellRobuxPriceWrap').hidden = !p.resell;
    $('admEditPrivate').checked = !p.visible;
    $('admEditDeleteBtn').hidden = false;
    if ($('admLegalDownloadBtn')) $('admLegalDownloadBtn').hidden = false;
    $('admEditHeading').textContent = 'Edit: ' + p.title;
    if (!refill) mpFillUploadChecks(p.dbId);
    $('admEditSaveBtn').textContent = 'Save changes';
    if ($('admEditStickySave')) $('admEditStickySave').querySelector('.btn-label').textContent = 'Save changes';
    $('admEditMsg').textContent = '';
    updateDevexAutofill();

    var tech = p.tech || {};
    $('admEditTechFormat').value = tech.format || '';
    $('admEditTechSize').value = tech.size || '';
    $('admEditTechFileName').value = tech.fileName || '';
    $('admEditFileInput').value = '';
    var fileNote = $('admEditFileNote');
    // This used to read tech.fileName - a free-text field the admin types for
    // display on the product page - so it happily said "Selected: kit.zip"
    // while storage_path was still the column default and buyers were
    // downloading the placeholder. Report the actual attached object.
    FILE_REMOVED.edit = false;
    setFileNote(fileNote, p.storagePath);

    $('admEditThumbUrl').value = p.image || '';
    updateThumbPreview();
    editGallery = (p.gallery || []).slice();
    renderGalleryList();
    $('admEditVideoUrl').value = p.video || '';
    $('admEditTestUrl').value = p.testUrl || '';

    var legal = p.legal || defaultLegal();
    $('admLegalTos').value = legal.tos || '';
    autoGrow($('admLegalTos'));
    editContacts = (legal.contacts || []).map(function (c) { return Object.assign({}, c); });
    editProofFiles = (legal.proofFiles || []).map(function (f) { return typeof f === 'string' ? { name: f, url: null } : f; });
    editDevProofFiles = (legal.devProofFiles || []).map(function (f) { return typeof f === 'string' ? { name: f, url: null } : f; });
    renderContactList(); renderProofList(); renderDevProofList();
    if (!refill) loadEditAddons(p.dbId);
    $('admLegalCostAmount').value = legal.licenseCost || 0;
    setCostCurrency(legal.licenseCostCurrency || 'usd');
    $('admLegalPurchasedAt').value = legal.licensePurchasedAt || '';
    $('admLegalMinRegularUsd').value = legal.minRegularUsd || 0;
    $('admLegalMinRegularRobux').value = legal.minRegularRobux || 0;
    $('admLegalMinUsd').value = legal.minSaleUsd || 0;
    $('admLegalMinRobux').value = legal.minSaleRobux || 0;
    $('admLegalMaxDiscount').value = legal.maxDiscountPct || 0;
    // A product with no legal record yet shows "Cannot be free" unticked, like a brand-new product;
    // the box is only ticked when a legal record exists and says so. (It used to show ticked for
    // every product without a record, which looked like someone had marked it.)
    $('admLegalCannotBeFree').checked = legal.hasRow ? !legal.canBeFree : false;
    $('admLegalDisallowSales').checked = !!legal.disallowSales;
    setLicenseTypeFields(legal);

    if (!refill) showPanel('product-edit', Object.assign({ extra: p.slug || p.id }, opts));
    EDIT_BASE = { id: p.id, fields: editSnapshot(), sig: editSig(p) };
  }

  function wireDropzone(dropEl, inputEl, onFiles) {
    if (!dropEl || !inputEl) return;
    dropEl.addEventListener('click', function () { inputEl.click(); });
    inputEl.addEventListener('change', function () { onFiles(inputEl.files); inputEl.value = ''; });
    dropEl.addEventListener('dragover', function (e) { e.preventDefault(); dropEl.classList.add('dragover'); });
    dropEl.addEventListener('dragleave', function () { dropEl.classList.remove('dragover'); });
    dropEl.addEventListener('drop', function (e) {
      e.preventDefault();
      dropEl.classList.remove('dragover');
      if (e.dataTransfer && e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
    });
  }

  wireDropzone($('admEditFileDrop'), $('admEditFileInput'), function (files) {
    var f = files[0]; if (!f) return;
    var fileNote = $('admEditFileNote');
    var dot = f.name.lastIndexOf('.');
    var wasPending = pendingStoragePath, wasRemoved = FILE_REMOVED.edit;
    fileNoteMsg(fileNote, 'Uploading ' + f.name + '… (× on the upload card cancels it)');
    uploadToStorage('productFile', f).then(function (r) {
      // The file details only change once the file is really stored, so they can
      // never describe a file the product doesn't have.
      $('admEditTechFormat').value = dot >= 0 ? f.name.slice(dot).toLowerCase() : '';
      $('admEditTechSize').value = formatFileSize(f.size);
      $('admEditTechFileName').value = f.name;
      FILE_REMOVED.edit = false;
      pendingStoragePath = r.path;
      setFileNote(fileNote, null, f.name);
    }).catch(function (err) {
      if (err && err.cancelled) {
        // Back to whatever was attached before this upload started.
        pendingStoragePath = wasPending; FILE_REMOVED.edit = wasRemoved;
        var cur = findProduct($('admEditId').value);
        setFileNote(fileNote, cur && cur.storagePath, wasPending && wasPending !== PLACEHOLDER_PATH ? $('admEditTechFileName').value : null);
        return;
      }
      fileNoteMsg(fileNote, 'Upload failed: ' + (err.message || 'try again') + '.', true);
    });
  });

  /* ================================================================
     UNRELEASED FILES - staging area for files that aren't real
     products yet. Not part of the products list/filter at all; each
     row is just a Storage upload + a renamable display name.
     ================================================================ */
  var UNRELEASED_FILES = [];
  function loadUnreleasedFiles() {
    return invokeAdminFn('admin-unreleased-files', { action: 'list' }).then(function (d) {
      UNRELEASED_FILES = d.files || [];
      var badge = $('admUnreleasedCount');
      if (badge) { badge.hidden = !UNRELEASED_FILES.length; badge.textContent = UNRELEASED_FILES.length ? String(UNRELEASED_FILES.length) : ''; }
      renderAll();
    }).catch(function (err) { console.error('[admin] failed to load unreleased files:', err.message); });
  }
  function renderUnreleasedFiles() {
    var list = $('admUnreleasedList'); if (!list) return;
    list.innerHTML = UNRELEASED_FILES.map(function (f) {
      return '<div class="adm-file-item" data-id="' + esc(f.id) + '">' +
        '<input type="text" class="adm-file-rename" value="' + esc(f.display_name) + '" />' +
        (f.size_bytes ? '<span class="adm-file-meta">' + formatFileSize(f.size_bytes) + '</span>' : '') +
        '<button type="button" class="btn btn-ghost adm-btn-sm adm-unreleased-download" title="Download this file">Download</button>' +
        '<button type="button" class="btn btn-ghost adm-btn-sm adm-unreleased-create" ' + (can('admin') ? '' : 'disabled ') + 'title="Create a product from this file">Create product</button>' +
        '<button type="button" class="adm-icon-btn adm-unreleased-remove" title="Delete" aria-label="Delete">' + ADM_ICON_TRASH + '</button>' +
        '</div>';
    }).join('') || '<p class="adm-empty" style="padding:8px 0;">Nothing staged right now - drop a file above to keep track of it.</p>';
  }
  // Acquiring a product -> uploading the file -> uploading it to the store
  // used to be three disconnected steps: drop the file here to hold onto
  // it, then separately open Create Product and upload the SAME file again
  // from scratch. Reuses the file already sitting in Storage (product
  // downloads read products.storage_path directly with no prefix
  // requirement - see get-download-url - so there's nothing to move) and
  // opens Create Product with it already attached, one step instead of two.
  var pendingUnreleasedFileId = null;
  function startProductFromUnreleased(file) {
    openProductCreate();
    pendingStoragePath = file.storage_path;
    pendingUnreleasedFileId = file.id;
    setFileNote($('admEditFileNote'), null, file.display_name);
    // Best-effort starting point, not a real title - strip the extension
    // and turn separators into spaces so there's something to edit instead
    // of a blank field, admin still reviews/renames before saving either way.
    var guess = file.display_name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
    if (guess) $('admEditTitleInput').value = guess;
  }
  wireDropzone($('admUnreleasedDrop'), $('admUnreleasedInput'), function (files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      uploadToStorage('unreleasedFile', f).then(function (r) {
        return invokeAdminFn('admin-unreleased-files', { action: 'create', storagePath: r.path, displayName: f.name, sizeBytes: f.size });
      }).then(function () {
        return loadUnreleasedFiles();
      }).catch(function (err) { if (!(err && err.toasted)) admToast((err && err.message) || 'Upload failed.', false); });
    });
  });
  var unreleasedList = $('admUnreleasedList');
  if (unreleasedList) {
    unreleasedList.addEventListener('click', function (e) {
      var createBtn = e.target.closest('.adm-unreleased-create');
      if (createBtn) {
        if (!can('admin')) return;
        var createRow = e.target.closest('.adm-file-item'); if (!createRow) return;
        var file = UNRELEASED_FILES.filter(function (f) { return f.id === createRow.getAttribute('data-id'); })[0];
        if (file) startProductFromUnreleased(file);
        return;
      }
      var dlBtn = e.target.closest('.adm-unreleased-download');
      if (dlBtn) {
        var dlRow = e.target.closest('.adm-file-item'); if (!dlRow) return;
        var dlId = dlRow.getAttribute('data-id');
        var prevText = dlBtn.textContent;
        dlBtn.disabled = true; dlBtn.textContent = 'Opening…';
        invokeAdminFn('admin-unreleased-files', { action: 'download', id: dlId }, 'Could not open file.').then(function (d) {
          dlBtn.disabled = false; dlBtn.textContent = prevText;
          window.open(d.url, '_blank', 'noopener');
        }).catch(function (err) {
          dlBtn.disabled = false; dlBtn.textContent = prevText;
          alert(err.message || 'Could not open file.');
        });
        return;
      }
      var btn = e.target.closest('.adm-unreleased-remove'); if (!btn) return;
      var row = e.target.closest('.adm-file-item'); if (!row) return;
      var id = row.getAttribute('data-id');
      btn.disabled = true;
      invokeAdminFn('admin-unreleased-files', { action: 'delete', id: id }).then(function () {
        return loadUnreleasedFiles();
      }).catch(function (err) { btn.disabled = false; alert(err.message || 'Could not delete file.'); });
    });
    unreleasedList.addEventListener('blur', function (e) {
      var input = e.target.closest('.adm-file-rename'); if (!input) return;
      var row = e.target.closest('.adm-file-item'); if (!row) return;
      var id = row.getAttribute('data-id');
      var name = input.value.trim();
      var current = (UNRELEASED_FILES.filter(function (f) { return f.id === id; })[0] || {}).display_name || '';
      if (!name || name === current) { input.value = current; return; }
      invokeAdminFn('admin-unreleased-files', { action: 'rename', id: id, displayName: name }).then(function () {
        return loadUnreleasedFiles();
      }).catch(function (err) { input.value = current; alert(err.message || 'Could not rename file.'); });
    }, true);
    unreleasedList.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.closest('.adm-file-rename')) { e.preventDefault(); e.target.blur(); }
    });
  }
  var openUnreleasedBtn = $('admOpenUnreleasedPanel');
  if (openUnreleasedBtn) openUnreleasedBtn.addEventListener('click', function () { showPanel('unreleased', { extra: 'unreleased' }); });

  wireDropzone($('admEditThumbDrop'), $('admEditThumbInput'), function (files) { addThumbFile(files[0]); });
  var thumbRemoveBtn = $('admEditThumbRemove');
  if (thumbRemoveBtn) thumbRemoveBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    $('admEditThumbUrl').value = '';
    updateThumbPreview();
  });
  var thumbPreviewImg = $('admEditThumbPreview');
  if (thumbPreviewImg) thumbPreviewImg.addEventListener('click', function (e) {
    e.stopPropagation();
    var url = $('admEditThumbUrl').value.trim();
    if (url) window.open(url, '_blank');
  });

  wireDropzone($('admEditGalleryDrop'), $('admEditGalleryInput'), addGalleryFiles);
  var galleryList = $('admEditGalleryList');
  if (galleryList) galleryList.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-gallery-remove'); if (!btn) return;
    editGallery.splice(+btn.getAttribute('data-i'), 1);
    renderGalleryList();
  });

  function setCostCurrency(currency) {
    $('admLegalCostCurrency').value = currency;
    document.querySelectorAll('#admLegalCostCurrencyToggle button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-currency') === currency);
    });
  }
  document.querySelectorAll('#admLegalCostCurrencyToggle button').forEach(function (b) {
    b.addEventListener('click', function () { setCostCurrency(b.getAttribute('data-currency')); });
  });

  var editPriceInput = $('admEditPrice');
  if (editPriceInput) editPriceInput.addEventListener('input', updateDevexAutofill);
  if ($('admEditNoRobux')) $('admEditNoRobux').addEventListener('change', applyNoRobux);
  var editRobuxPriceInput = $('admEditRobuxPrice');
  if (editRobuxPriceInput) editRobuxPriceInput.addEventListener('input', function () { robuxPriceManuallySet = true; });
  var editResellPriceInput = $('admEditResellPrice');
  if (editResellPriceInput) editResellPriceInput.addEventListener('input', updateDevexAutofill);
  var editResellRobuxPriceInput = $('admEditResellRobuxPrice');
  if (editResellRobuxPriceInput) editResellRobuxPriceInput.addEventListener('input', function () { resellRobuxPriceManuallySet = true; });
  var editResellBox = $('admEditResell');
  if (editResellBox) editResellBox.addEventListener('change', function () { var h = !editResellBox.checked; $('admEditResellPriceWrap').hidden = h; $('admEditResellRobuxPriceWrap').hidden = h; });

  var contactAddBtn = $('admLegalContactAdd');
  if (contactAddBtn) contactAddBtn.addEventListener('click', function () { editContacts.push({ label: '', value: '' }); renderContactList(); });
  var contactList = $('admLegalContactList');
  if (contactList) {
    contactList.addEventListener('click', function (e) {
      var btn = e.target.closest('.adm-contact-remove'); if (!btn) return;
      var i = +btn.closest('.adm-contact-row').getAttribute('data-i');
      editContacts.splice(i, 1); renderContactList();
    });
    contactList.addEventListener('input', function (e) {
      var row = e.target.closest('.adm-contact-row'); if (!row) return;
      var i = +row.getAttribute('data-i');
      if (!editContacts[i]) return;
      if (e.target.classList.contains('adm-contact-label')) editContacts[i].label = e.target.value;
      else if (e.target.classList.contains('adm-contact-value')) editContacts[i].value = e.target.value;
    });
  }

  /* ================================================================
     PRODUCT ADD-ONS (edit form, under the price fields)
     One row per add-on: Title | Description | USD | Robux | File.
     The title field has a template dropdown - picking one fills the other fields
     (the Robux price from the same DevEx rounding as the product's own), and every
     field stays editable afterwards.
     ================================================================ */
  var ADDON_PRESETS = [
    { title: 'Setup Service', description: 'Setup service, includes gamepasses, config & more (customization not included)', usd: 8.99 },
    { title: 'Thumbnail Access', description: 'Receive our unwatermarked thumbnail & permission to use it for your game', usd: 3.99 }
  ];
  var editAddons = [];
  // False when the saved add-ons could not be read (e.g. the add-ons SQL hasn't been run yet).
  // Saving then leaves add-ons alone instead of sending an empty list that would wipe them.
  var editAddonsLoaded = true;
  var ADDON_CHEV = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  function addonRobuxAllowed() {
    return (($('admEditPlatform') || {}).value === 'Roblox') && !noRobuxOn();
  }
  function newAddon(preset) {
    var a = { id: null, title: '', description: '', priceUsd: '', priceRobux: '', robuxManual: false, storagePath: null, fileName: '', hasFile: false, removeFile: false };
    if (preset) applyAddonPreset(a, preset);
    return a;
  }
  function applyAddonPreset(a, preset) {
    a.title = preset.title; a.description = preset.description; a.priceUsd = preset.usd;
    a.robuxManual = false;
    a.priceRobux = addonRobuxAllowed() && preset.usd > 0 ? devexRobuxPrice(preset.usd) : '';
  }
  function addonRowHtml(a, i) {
    var robuxOff = !addonRobuxAllowed();
    return '<div class="adm-addon-row" data-i="' + i + '">' +
      '<div class="adm-dd adm-addon-title">' +
        '<input type="text" class="adm-input adm-addon-t" maxlength="80" placeholder="Title" aria-label="Add-on title" value="' + esc(a.title) + '" />' +
        '<button type="button" class="adm-addon-ddbtn" aria-haspopup="listbox" aria-expanded="false" aria-label="Choose a template">' + ADDON_CHEV + '</button>' +
        '<div class="adm-dd-menu adm-addon-menu" role="listbox" aria-label="Add-on templates" hidden>' +
          ADDON_PRESETS.map(function (pr, k) {
            return '<button type="button" class="adm-dd-opt" data-preset="' + k + '" role="option"><span>' + esc(pr.title) + '</span><span class="adm-addon-opt-price">' + usd(pr.usd) + '</span></button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<textarea class="adm-input adm-addon-d" rows="2" maxlength="300" placeholder="Description" aria-label="Add-on description">' + esc(a.description) + '</textarea>' +
      '<input type="number" class="adm-input adm-addon-u" min="0" step="0.01" placeholder="USD" aria-label="Add-on USD price" value="' + esc(a.priceUsd) + '" />' +
      '<input type="number" class="adm-input adm-addon-r" min="0" step="1" placeholder="' + (robuxOff ? 'N/A' : 'Robux') + '" aria-label="Add-on Robux price"' + (robuxOff ? ' disabled' : '') + ' value="' + (robuxOff ? '' : esc(a.priceRobux)) + '" />' +
      '<div class="adm-addon-file">' +
        (a.fileName ? '<span class="adm-addon-fname" title="' + esc(a.fileName) + '">' + esc(a.fileName) + '</span><button type="button" class="adm-addon-fx" aria-label="Remove file">×</button>'
                    : '<label class="btn btn-ghost adm-btn-sm adm-addon-up">Upload<input type="file" class="adm-addon-fi" hidden /></label>') +
      '</div>' +
      '<button type="button" class="adm-addon-rm" aria-label="Remove add-on">×</button>' +
    '</div>';
  }
  function renderAddonRows() {
    var list = $('admAddonList'); if (!list) return;
    list.innerHTML = editAddons.map(addonRowHtml).join('');
    var empty = $('admAddonEmpty'); if (empty) empty.hidden = editAddons.length > 0;
  }
  function resetEditAddons(rows, loaded) {
    editAddons = rows || [];
    editAddonsLoaded = loaded !== false;
    renderAddonRows();
  }
  // Reads this product's saved add-ons (admins may read every add-on, including inactive ones).
  function loadEditAddons(dbId) {
    resetEditAddons([], true);
    if (!dbId || !window.coldSupabase) return;
    editAddonsLoaded = false; // stays false until the read below succeeds
    window.coldSupabase.from('product_addons')
      .select('id, title, description, price_usd, price_robux, file_name, has_file, sort_order')
      .eq('product_id', dbId).order('sort_order', { ascending: true })
      .then(function (res) {
        if (res.error) { editAddonsLoaded = false; return; }
        var rows = (res.data || []).map(function (r) {
          var usdN = Number(r.price_usd) || 0;
          return { id: r.id, title: r.title, description: r.description || '', priceUsd: usdN,
            priceRobux: r.price_robux != null ? Number(r.price_robux) : (usdN > 0 ? devexRobuxPrice(usdN) : ''),
            robuxManual: r.price_robux != null, storagePath: null, fileName: r.file_name || '', hasFile: !!r.has_file, removeFile: false };
        });
        resetEditAddons(rows, true);
      }, function () { editAddonsLoaded = false; });
  }
  // What admin-upsert-product receives; null = leave the saved add-ons untouched.
  function collectAddons() {
    if (!editAddonsLoaded) return null;
    return editAddons.map(function (a) {
      var out = {
        id: a.id || undefined, title: String(a.title || '').trim(), description: String(a.description || '').trim(),
        priceUsd: parseFloat(a.priceUsd) || 0, priceRobux: parseFloat(a.priceRobux) > 0 ? Math.round(parseFloat(a.priceRobux)) : null
      };
      if (a.storagePath) { out.storagePath = a.storagePath; out.fileName = a.fileName; }
      else if (a.removeFile) out.removeFile = true;
      return out;
    });
  }
  function addonsSaveError() {
    if (!editAddonsLoaded) return null;
    for (var i = 0; i < editAddons.length; i++) {
      var a = editAddons[i], n = i + 1;
      if (!String(a.title || '').trim()) return 'Add-on ' + n + ': enter a title.';
      if (!(parseFloat(a.priceUsd) > 0)) return 'Add-on ' + n + ' (' + a.title + '): enter a USD price above $0.';
    }
    return null;
  }
  var addAddonBtn = $('admAddonAdd');
  if (addAddonBtn) addAddonBtn.addEventListener('click', function () {
    if (editAddons.length >= 10) { admToast('A product can have at most 10 add-ons.', false); return; }
    editAddons.push(newAddon());
    renderAddonRows();
    var last = $('admAddonList').querySelector('.adm-addon-row:last-child .adm-addon-t'); if (last) last.focus();
  });
  var addonListEl = $('admAddonList');
  if (addonListEl) {
    // Typing updates the state in place (no re-render, so focus is never lost).
    addonListEl.addEventListener('input', function (e) {
      var row = e.target.closest('.adm-addon-row'); if (!row) return;
      var a = editAddons[+row.getAttribute('data-i')]; if (!a) return;
      var t = e.target;
      if (t.classList.contains('adm-addon-t')) a.title = t.value;
      else if (t.classList.contains('adm-addon-d')) a.description = t.value;
      else if (t.classList.contains('adm-addon-u')) {
        a.priceUsd = t.value;
        // The Robux price follows the USD price until it has been typed by hand.
        if (!a.robuxManual && addonRobuxAllowed()) {
          var v = parseFloat(t.value) || 0;
          a.priceRobux = v > 0 ? devexRobuxPrice(v) : '';
          var rb = row.querySelector('.adm-addon-r'); if (rb) rb.value = a.priceRobux;
        }
      } else if (t.classList.contains('adm-addon-r')) { a.priceRobux = t.value; a.robuxManual = true; }
    });
    addonListEl.addEventListener('click', function (e) {
      // Close any open template menu when clicking elsewhere in the list.
      Array.prototype.forEach.call(addonListEl.querySelectorAll('.adm-addon-title.open'), function (d) {
        if (!d.contains(e.target)) { d.classList.remove('open'); d.querySelector('.adm-addon-menu').hidden = true; }
      });
      var row = e.target.closest('.adm-addon-row'); if (!row) return;
      var i = +row.getAttribute('data-i'), a = editAddons[i]; if (!a) return;
      if (e.target.closest('.adm-addon-ddbtn')) {
        var dd = row.querySelector('.adm-addon-title'), menu = dd.querySelector('.adm-addon-menu');
        var willOpen = menu.hidden;
        menu.hidden = !willOpen; dd.classList.toggle('open', willOpen);
        dd.querySelector('.adm-addon-ddbtn').setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        return;
      }
      var opt = e.target.closest('[data-preset]');
      if (opt) { applyAddonPreset(a, ADDON_PRESETS[+opt.getAttribute('data-preset')]); renderAddonRows(); return; }
      if (e.target.closest('.adm-addon-rm')) { editAddons.splice(i, 1); renderAddonRows(); return; }
      if (e.target.closest('.adm-addon-fx')) {
        if (a.id && a.hasFile && !a.storagePath) a.removeFile = true;
        a.storagePath = null; a.fileName = ''; a.hasFile = false;
        renderAddonRows(); return;
      }
    });
    addonListEl.addEventListener('change', function (e) {
      if (!e.target.classList.contains('adm-addon-fi')) return;
      var row = e.target.closest('.adm-addon-row'); if (!row) return;
      var a = editAddons[+row.getAttribute('data-i')]; if (!a) return;
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var up = row.querySelector('.adm-addon-up'); if (up) up.classList.add('busy');
      uploadToStorage('addonFile', f).then(function (r) {
        a.storagePath = r.path; a.fileName = f.name; a.hasFile = true; a.removeFile = false;
        renderAddonRows();
      }).catch(function () { renderAddonRows(); });
    });
    // Clicking anywhere outside an open template menu closes it.
    document.addEventListener('click', function (e) {
      if (addonListEl.contains(e.target)) return;
      Array.prototype.forEach.call(addonListEl.querySelectorAll('.adm-addon-title.open'), function (d) {
        d.classList.remove('open'); d.querySelector('.adm-addon-menu').hidden = true;
      });
    });
  }
  // Switching Robux pricing off changes whether add-ons carry a Robux price.
  if ($('admEditNoRobux')) $('admEditNoRobux').addEventListener('change', function () {
    if (noRobuxOn()) editAddons.forEach(function (a) { a.priceRobux = ''; a.robuxManual = false; });
    else editAddons.forEach(function (a) { if (!a.robuxManual && parseFloat(a.priceUsd) > 0) a.priceRobux = devexRobuxPrice(parseFloat(a.priceUsd)); });
    renderAddonRows();
  });

  // Real Storage upload (private product-files bucket, kind 'legalDoc') -
  // this used to just wrap the file in a blob: URL, which is only valid
  // for the tab that created it and is already gone by the time the saved
  // product is reopened. A placeholder row shows immediately so a slow
  // upload doesn't look like nothing happened; it gets its real path once
  // the upload resolves, or is removed on failure.
  // A row shows as "Uploading…" with a Cancel button until its file has a stored
  // path; the save button refuses to run while any upload is in flight.
  var LEGAL_UPLOADS = new WeakMap();
  function addLegalFiles(list, files, rerender) {
    Array.prototype.forEach.call(files, function (f) {
      var row = { name: f.name, path: null, uploading: true };
      list.push(row);
      rerender();
      var up = uploadToStorage('legalDoc', f);
      LEGAL_UPLOADS.set(row, up);
      up.then(function (r) {
        row.path = r.path;
        delete row.uploading;
        rerender();
      }).catch(function (err) {
        var idx = list.indexOf(row);
        if (idx !== -1) list.splice(idx, 1);
        rerender();
      });
    });
  }
  function removeLegalFile(list, i) {
    var row = list[i]; if (!row) return;
    var up = LEGAL_UPLOADS.get(row);
    if (row.uploading && up) up.cancel();
    list.splice(i, 1);
  }
  // Rows still uploading are never saved (the submit handler waits for them).
  // Older rows with no stored file are kept, still flagged, until removed by hand.
  function savedLegalFiles(list) {
    return list.filter(function (f) { return f && !f.uploading; })
      .map(function (f) { return typeof f === 'string' ? f : { name: f.name, path: f.path || null }; });
  }
  wireDropzone($('admLegalProofDrop'), $('admLegalProofInput'), function (files) {
    addLegalFiles(editProofFiles, files, renderProofList);
  });
  var proofList = $('admLegalProofList');
  if (proofList) proofList.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-proof-remove'); if (!btn) return;
    removeLegalFile(editProofFiles, +btn.getAttribute('data-i'));
    renderProofList();
  });

  wireDropzone($('admLegalDevProofDrop'), $('admLegalDevProofInput'), function (files) {
    addLegalFiles(editDevProofFiles, files, renderDevProofList);
  });
  var devProofList = $('admLegalDevProofList');
  if (devProofList) devProofList.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-dev-proof-remove'); if (!btn) return;
    removeLegalFile(editDevProofFiles, +btn.getAttribute('data-i'));
    renderDevProofList();
  });

  function openProductCreate(opts) {
    clearInvalidMarks();
    pendingStoragePath = null;
    pendingUnreleasedFileId = null;
    $('admEditId').value = '';
    $('admEditTitleInput').value = '';
    $('admEditPrice').value = 0;
    $('admEditRobuxPrice').value = '';
    robuxPriceManuallySet = false;
    if ($('admEditNoRobux')) { $('admEditNoRobux').checked = false; $('admEditRobuxPrice').disabled = false; $('admEditResellRobuxPrice').disabled = false; }
    $('admEditWasPrice').value = '';
    // A brand-new product can't be on sale yet - the field only makes sense
    // once it exists, so it's hidden until the first save.
    $('admEditWasPriceWrap').hidden = true;
    $('admEditPriority').checked = false;
    setEditPlatform('Roblox', null);
    $('admEditSubtext').value = '';
    $('admEditLongDesc').value = '';
    $('admEditResell').checked = false;
    $('admEditResellPrice').value = '';
    $('admEditResellRobuxPrice').value = '';
    resellRobuxPriceManuallySet = false;
    $('admEditResellPriceWrap').hidden = true;
    $('admEditResellRobuxPriceWrap').hidden = true;
    $('admEditPrivate').checked = false; // new products are shown unless marked Private
    $('admEditDeleteBtn').hidden = true;
    if ($('admLegalDownloadBtn')) $('admLegalDownloadBtn').hidden = true;
    $('admEditHeading').textContent = 'Create new product';
    mpResetUploadChecks();
    $('admEditSaveBtn').textContent = 'Create product';
    if ($('admEditStickySave')) $('admEditStickySave').querySelector('.btn-label').textContent = 'Create product';
    $('admEditMsg').textContent = '';
    updateDevexAutofill();

    ['admEditTechFormat', 'admEditTechSize', 'admEditTechFileName'].forEach(function (id) { $(id).value = ''; });
    $('admEditFileInput').value = '';
    FILE_REMOVED.edit = false;
    setFileNote($('admEditFileNote'), null);

    $('admEditThumbUrl').value = '';
    updateThumbPreview();
    editGallery = [];
    renderGalleryList();
    $('admEditVideoUrl').value = '';
    $('admEditTestUrl').value = '';

    $('admLegalTos').value = '';
    autoGrow($('admLegalTos'));
    editContacts = []; editProofFiles = []; editDevProofFiles = [];
    renderContactList(); renderProofList(); renderDevProofList();
    resetEditAddons([], true);
    $('admLegalCostAmount').value = 0;
    setCostCurrency('usd');
    setLicenseTypeFields({});
    $('admLegalPurchasedAt').value = '';
    $('admLegalMinRegularUsd').value = 0;
    $('admLegalMinRegularRobux').value = 0;
    $('admLegalMinUsd').value = 0;
    $('admLegalMinRobux').value = 0;
    $('admLegalMaxDiscount').value = 0;
    $('admLegalCannotBeFree').checked = false;
    $('admLegalDisallowSales').checked = false;

    showPanel('product-edit', Object.assign({ extra: 'new' }, opts));
  }
  var createBtn = $('admOpenCreatePanel');
  if (createBtn) createBtn.addEventListener('click', function () { if (can('admin')) openProductCreate(); });

  function collectEditFields() {
    return {
      price: Math.max(0, parseFloat($('admEditPrice').value) || 0),
      // A 0-or-negative Robux price is never actually intended (nothing
      // should cost real USD and be free in Robux) - saved as null (no
      // override, falls back to the flat estimate) instead of a literal
      // 0 that then quotes the product as free everywhere Robux pricing
      // is shown. The old Math.max(0, ...) clamp let exactly that happen
      // silently on any negative or unparseable entry.
      robuxDisabled: noRobuxOn(),
      robuxPrice: (function () {
        var v = parseFloat($('admEditRobuxPrice').value);
        return !noRobuxOn() && Number.isFinite(v) && v > 0 ? v : null;
      })(),
      wasPrice: (function () {
        var v = parseFloat($('admEditWasPrice').value);
        return Number.isFinite(v) && v > 0 ? v : null;
      })(),
      priority: $('admEditPriority').checked,
      cat: $('admEditCat').value,
      subcat: $('admEditSubcat').value || null,
      desc: $('admEditSubtext').value.trim(),
      longDesc: $('admEditLongDesc').value.trim(),
      resell: $('admEditResell').checked,
      resellPrice: $('admEditResell').checked && $('admEditResellPrice').value !== '' ? Math.max(0, parseFloat($('admEditResellPrice').value) || 0) : null,
      resellRobuxPrice: null, // resell licences are USD only
      visible: !$('admEditPrivate').checked,
      image: $('admEditThumbUrl').value.trim(),
      gallery: editGallery.slice(),
      video: toYouTubeEmbed($('admEditVideoUrl').value.trim()),
      addons: collectAddons(),
      testUrl: $('admEditTestUrl').value.trim(),
      tech: {
        format: $('admEditTechFormat').value.trim(),
        size: $('admEditTechSize').value.trim(),
        fileName: $('admEditTechFileName').value
      },
      legal: {
        tos: $('admLegalTos').value.trim(),
        licenseTypes: licenseTypesValue(),
        revenueSharePct: licenseTypesValue().indexOf('revenue_share') >= 0 ? (parseFloat($('admLegalRevSharePct').value) || 0) : null,
        revenueSharePaymentPlatform: licenseTypesValue().indexOf('revenue_share') >= 0 ? $('admLegalRevSharePlatform').value.trim() : '',
        revenueSharePaymentLink: licenseTypesValue().indexOf('revenue_share') >= 0 ? $('admLegalRevShareLink').value.trim() : '',
        proofFiles: savedLegalFiles(editProofFiles),
        devProofFiles: savedLegalFiles(editDevProofFiles),
        contacts: editContacts.filter(function (c) { return c.label || c.value; }),
        licenseCost: Math.max(0, parseFloat($('admLegalCostAmount').value) || 0),
        licenseCostCurrency: $('admLegalCostCurrency').value,
        licensePurchasedAt: $('admLegalPurchasedAt').value,
        minRegularUsd: Math.max(0, parseFloat($('admLegalMinRegularUsd').value) || 0),
        minRegularRobux: Math.max(0, parseFloat($('admLegalMinRegularRobux').value) || 0),
        minSaleUsd: Math.max(0, parseFloat($('admLegalMinUsd').value) || 0),
        minSaleRobux: Math.max(0, parseFloat($('admLegalMinRobux').value) || 0),
        maxDiscountPct: Math.max(0, Math.min(100, parseFloat($('admLegalMaxDiscount').value) || 0)),
        canBeFree: !$('admLegalCannotBeFree').checked,
        disallowSales: $('admLegalDisallowSales').checked
      }
    };
  }

  var EDIT_BASE = null, editRefreshBusy = false, editRefreshNoted = '';
  function editSnapshot() {
    var f = collectEditFields();
    delete f.addons;
    f.title = $('admEditTitleInput').value.trim();
    f.platform = $('admEditPlatform').value;
    return JSON.parse(JSON.stringify(f));
  }
  function editSig(p) { return JSON.stringify(upsertPayloadFor(p)) + '|' + (p.storagePath || ''); }
  function editSame(a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); }
  function editChanges(fields) {
    var base = EDIT_BASE && EDIT_BASE.id === $('admEditId').value ? EDIT_BASE.fields : null;
    if (!base) return null;
    var legal = fields.legal || {}, baseLegal = base.legal || {};
    return {
      changed: Object.keys(fields).filter(function (k) { return k !== 'legal' && k !== 'addons' && k !== 'storagePath' && !editSame(fields[k], base[k]); }),
      legalChanged: Object.keys(legal).filter(function (k) { return !editSame(legal[k], baseLegal[k]); })
    };
  }
  function editIsDirty() {
    var p = EDIT_BASE && EDIT_BASE.id === $('admEditId').value ? findProduct(EDIT_BASE.id) : null;
    if (!p || pendingStoragePath || FILE_REMOVED.edit) return true;
    if (mpUploadShown && mpUploadShown.dbId === p.dbId && mpUploadChanges().length) return true;
    var c = editChanges(editSnapshot());
    return !c || c.changed.length > 0 || c.legalChanged.length > 0;
  }
  function editRefreshFromServer(withPaths) {
    if (curPanel !== 'product-edit' || document.hidden || editRefreshBusy || !window.coldSupabase || !EDIT_BASE) return;
    var p = findProduct(EDIT_BASE.id);
    if (!p || !p.dbId) return;
    editRefreshBusy = true;
    Promise.all([
      window.coldSupabase.from('products').select(PRODUCT_COLS).eq('id', p.dbId).maybeSingle(),
      withPaths ? window.coldSupabase.rpc('admin_product_storage_paths') : Promise.resolve(null)
    ]).then(function (both) {
      var row = both[0] && !both[0].error ? both[0].data : null;
      if (!row || !EDIT_BASE || EDIT_BASE.id !== p.id || curPanel !== 'product-edit') return;
      var paths = both[1] && !both[1].error && both[1].data ? both[1].data : null;
      var sp = paths ? paths.filter(function (r) { return r.id === row.id; })[0] : null;
      row.storage_path = paths ? (sp ? sp.storage_path : '') : p.storagePath;
      var fresh = mapProductRow(row);
      var sig = editSig(fresh);
      if (sig === EDIT_BASE.sig) return;
      var i = PRODUCTS_CACHE.indexOf(findProduct(p.id));
      if (i >= 0) PRODUCTS_CACHE[i] = fresh;
      if (editIsDirty()) {
        if (editRefreshNoted !== sig) { editRefreshNoted = sig; admToast('This product was changed somewhere else. Fields you have not edited keep those changes when you save.', true); }
        return;
      }
      openProductEdit(fresh.id, { refill: true });
      admToast('Loaded changes made somewhere else', true);
    }).catch(function () {}).then(function () { editRefreshBusy = false; });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) editRefreshFromServer(true); });
  window.addEventListener('focus', function () { editRefreshFromServer(true); });
  setInterval(function () { editRefreshFromServer(false); }, 20000);

  // Floating top-right save button - mirrors the form's own submit so the
  // admin doesn't have to scroll to the bottom of a long edit form.
  var editStickySave = $('admEditStickySave');
  if (editStickySave) editStickySave.addEventListener('click', function () {
    var f = $('admEditForm');
    if (f && f.requestSubmit) f.requestSubmit();
    else if (f) f.dispatchEvent(new Event('submit', { cancelable: true }));
  });

  // Mirror of admin-upsert-product's server-side product_legal check, so a
  // hand-set price that would breach the product's own Legal limits is
  // caught here with a clear message instead of a generic save error.
  function productLegalSaveError() {
    var price = Math.max(0, parseFloat($('admEditPrice').value) || 0);
    var wasV = parseFloat($('admEditWasPrice').value);
    var was = Number.isFinite(wasV) && wasV > price ? wasV : 0;
    var rbxV = parseFloat($('admEditRobuxPrice').value);
    var rbx = Number.isFinite(rbxV) && rbxV > 0 ? rbxV : 0;
    var minRegUsd = Math.max(0, parseFloat($('admLegalMinRegularUsd').value) || 0);
    var minRegRbx = Math.max(0, parseFloat($('admLegalMinRegularRobux').value) || 0);
    var minUsd = Math.max(0, parseFloat($('admLegalMinUsd').value) || 0);
    var maxPct = Math.max(0, Math.min(100, parseFloat($('admLegalMaxDiscount').value) || 0));
    var disallow = $('admLegalDisallowSales').checked;
    var canFree = !$('admLegalCannotBeFree').checked;
    var errs = [];
    if (was && disallow) errs.push('this product is marked "do not discount"');
    var regularPrice = was || price;
    if (minRegUsd > 0 && regularPrice > 0 && regularPrice < minRegUsd) errs.push('the regular USD price is below the $' + minRegUsd.toFixed(2) + ' minimum regular price');
    if (was && minUsd > 0 && price > 0 && price < minUsd) errs.push('the sale price is below the $' + minUsd.toFixed(2) + ' minimum sale price');
    if (was && maxPct > 0 && (1 - price / was) * 100 > maxPct + 0.01) errs.push('that is a ' + Math.round((1 - price / was) * 100) + '% discount, over the ' + maxPct + '% maximum');
    if (!canFree && price <= 0) errs.push("this product isn't allowed to be free");
    if (minRegRbx > 0 && rbx > 0 && rbx < minRegRbx) errs.push('the Robux price is below the ' + minRegRbx + ' minimum regular price');
    return errs.length ? ("Can't save - " + errs.join('; ') + '. Adjust the price or the Legal settings.') : null;
  }

  // Required-field check for saving a product. Every field a customer sees
  // (plus the file to deliver) must be filled in; each missing one is
  // outlined in red and the first is scrolled into view. A Private product
  // is a draft, so it only needs a title and category.
  function clearInvalidMarks() {
    Array.prototype.forEach.call(document.querySelectorAll('#admEditForm .adm-invalid'), function (el) { el.classList.remove('adm-invalid'); });
  }
  function productMissingFieldsError(isCreate) {
    clearInvalidMarks();
    var priv = $('admEditPrivate').checked;
    var missing = [], firstEl = null;
    function need(ok, label, el) {
      if (ok) return;
      missing.push(label);
      var mark = el && (el.closest('.adm-field') || el);
      if (mark) { mark.classList.add('adm-invalid'); if (!firstEl) firstEl = mark; }
    }
    var cat = $('admEditCat').value;
    need(!!$('admEditTitleInput').value.trim(), 'Title', $('admEditTitleInput'));
    need(!!cat, 'Category', $('admEditCatDD'));
    if (licenseTypesValue().indexOf('revenue_share') >= 0) {
      var revPct = parseFloat($('admLegalRevSharePct').value);
      need(revPct > 0 && revPct <= 100, 'Revenue share percentage (1 to 100)', $('admLegalRevSharePct'));
    }
    if (!priv) {
      need(!!$('admEditSubcat').value || !Object.keys(window.__SUBCAT_LABELS[cat] || {}).length, 'Subcategory', $('admEditSubcatDD'));
      need(parseFloat($('admEditPrice').value) > 0 || !$('admLegalCannotBeFree').checked && $('admEditPrice').value !== '', 'USD price', $('admEditPrice'));
      if ($('admEditPlatform').value === 'Roblox' && !noRobuxOn()) need(parseFloat($('admEditRobuxPrice').value) > 0 || (!$('admLegalCannotBeFree').checked && $('admEditRobuxPrice').value !== ''), 'Robux price', $('admEditRobuxPrice'));
      if ($('admEditResell').checked) {
        need(parseFloat($('admEditResellPrice').value) > 0, 'Resell licence price (USD)', $('admEditResellPrice'));
      }
      need(!!$('admEditSubtext').value.trim(), 'Summary', $('admEditSubtext'));
      need($('admEditSubtext').value.length <= 100, 'Summary shortened to 100 characters or fewer', $('admEditSubtext'));
      need(!!$('admEditLongDesc').value.trim(), 'Description', $('admEditLongDesc'));
      need(!!$('admEditThumbUrl').value.trim(), 'Thumbnail image', $('admEditThumbDrop'));
      var fileCard = $('admEditFileNote');
      var hasFile = !!(fileCard && !fileCard.hidden && fileCard.querySelector('.adm-filecard-ic'));
      need(hasFile, 'Product file', $('admEditFileDrop'));
    }
    if (firstEl && firstEl.scrollIntoView) firstEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return missing.length ? ('Missing: ' + missing.join(', ') + '.') : null;
  }
  var editFormForClear = $('admEditForm');
  if (editFormForClear) editFormForClear.addEventListener('input', function (e) {
    var m = e.target && e.target.closest && e.target.closest('.adm-invalid'); if (m) m.classList.remove('adm-invalid');
  });

  var editForm = $('admEditForm');
  if (editForm) editForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var id = $('admEditId').value;
    var isCreate = !id;
    var platform = $('admEditPlatform').value;
    var msg = $('admEditMsg');
    var legalSaveErr = uploadsBusyMsg() || productLegalSaveError() || addonsSaveError();
    if (legalSaveErr) { if (msg) msg.textContent = legalSaveErr; admToast(legalSaveErr, false); return; }
    var realSaveBtn = $('admEditSaveBtn');
    var stickySave = $('admEditStickySave');
    // A stand-in for the real save button that also drives the floating
    // top-right one (disabled state + its spinner), since the rest of this
    // handler only ever toggles saveBtn.disabled.
    var saveBtn = {
      set disabled(v) {
        if (realSaveBtn) realSaveBtn.disabled = v;
        if (stickySave) { stickySave.disabled = v; var sp = stickySave.querySelector('.btn-spinner'); if (sp) sp.hidden = !v; var lb = stickySave.querySelector('.btn-label'); if (lb) lb.hidden = v; }
      }
    };

    if (isCreate) {
      var title = $('admEditTitleInput').value.trim();
      var createMissingErr = productMissingFieldsError(true);
      if (createMissingErr) { if (msg) msg.textContent = createMissingErr; admToast(createMissingErr, false); return; }
      var fields = Object.assign({ title: title, platform: platform }, collectEditFields());
      if (!fields.image) fields.image = '/banner.jpg';
      // Create used to omit this, so a file uploaded while filling in a new
      // product was written to Storage and then thrown away: the row kept the
      // column default, _shared/placeholder.zip, and buyers downloaded the
      // placeholder. openProductEdit() runs straight after this and clears
      // pendingStoragePath, so there was no second chance to save it either.
      if (pendingStoragePath) fields.storagePath = pendingStoragePath;
      var unreleasedIdToRelease = pendingUnreleasedFileId;
      if (saveBtn) saveBtn.disabled = true;
      if (msg) msg.textContent = 'Creating…';
      var mpUploadTicks = mpReadUploadChecks();
      callUpsertProduct(fields).then(function (res) {
        logAudit('Created product "' + title + '"');
        mpSaveListings(res.id, MARKETPLACES.map(function (m) { return { key: m.key, status: mpUploadTicks[m.key] ? 'live' : 'pending' }; }));
        // The staged file now belongs to a real product - clear the
        // staging row (not the file itself, see admin-unreleased-files'
        // "release" action) so it stops showing up as still-unreleased.
        // Best-effort: a failure here just leaves a stale-but-harmless
        // staging entry, never worth blocking the product creation over.
        pendingUnreleasedFileId = null;
        var releaseP = unreleasedIdToRelease
          ? invokeAdminFn('admin-unreleased-files', { action: 'release', id: unreleasedIdToRelease }).then(loadUnreleasedFiles).catch(function () {})
          : Promise.resolve();
        return releaseP.then(function () { return refreshProducts(); }).then(function () {
          if (saveBtn) saveBtn.disabled = false;
          var created = allProducts().filter(function (p) { return p.dbId === res.id; })[0];
          if (created) openProductEdit(created.id);
          if (msg) msg.textContent = 'Created.';
          admToast('Product created', true);
        });
      }).catch(function (err) {
        if (saveBtn) saveBtn.disabled = false;
        if (msg) msg.textContent = err.message || 'Could not create product.';
        admToast(err.message || 'Could not create product', false);
      });
      return;
    }

    var p = findProduct(id); if (!p) return;
    var saveMissingErr = productMissingFieldsError(false);
    if (saveMissingErr) { if (msg) msg.textContent = saveMissingErr; admToast(saveMissingErr, false); return; }
    var fields = Object.assign({ title: $('admEditTitleInput').value.trim() || p.title, platform: platform }, collectEditFields());
    if (pendingStoragePath) fields.storagePath = pendingStoragePath;
    if (saveBtn) saveBtn.disabled = true;
    if (msg) msg.textContent = 'Saving…';
    var mpChanges = mpUploadShown && mpUploadShown.dbId === p.dbId ? mpUploadChanges() : [];
    callUpsertProduct(upsertPayloadFor(p, fields, editChanges(fields))).then(function () {
      logAudit('Updated product "' + fields.title + '"');
      pendingStoragePath = null;
      if (mpChanges.length) {
        mpSaveListings(p.dbId, mpChanges);
        mpChanges.forEach(function (c) { if (mpUploadShown && mpUploadShown.dbId === p.dbId) mpUploadShown.on[c.key] = c.status !== 'pending'; });
      }
      return refreshProducts();
    }).then(function () {
      // The file card still said "Uploaded, saves with the product" (no Download) until a page refresh.
      FILE_REMOVED.edit = false;
      var saved = findProduct(id);
      if (saved) openProductEdit(saved.id, { refill: true });
      setFileNote($('admEditFileNote'), saved && saved.storagePath);
      if (saveBtn) saveBtn.disabled = false;
      if (msg) msg.textContent = 'Saved.';
      admToast('Changes saved', true);
    }).catch(function (err) {
      if (saveBtn) saveBtn.disabled = false;
      if (msg) msg.textContent = err.message || 'Could not save product.';
      admToast(err.message || 'Could not save product', false);
    });
  });
  var editDeleteBtn = $('admEditDeleteBtn');
  if (editDeleteBtn) editDeleteBtn.addEventListener('click', async function () {
    if (!can('admin')) return;
    var id = $('admEditId').value;
    var p = findProduct(id); if (!p) return;
    if (!(await dialogConfirm('Permanently delete “' + p.title + '”? This cannot be undone. Its legal info, reviews and wishlist entries are deleted with it. (A product that has been purchased cannot be erased, because that would break order history, so it is hidden from the storefront instead.)', { title: 'Delete product', acceptLabel: 'Delete permanently' }))) return;
    editDeleteBtn.disabled = true;
    var deleteResult = null;
    callDeleteProduct(p.dbId).then(function (d) {
      deleteResult = d || {};
      logAudit(deleteResult.mode === 'hidden' ? 'Hid product "' + p.title + '" (it has orders, so it was kept)' : 'Permanently deleted product "' + p.title + '"');
      return refreshProducts();
    }).then(function () {
      showPanel('products');
      if (deleteResult && deleteResult.mode === 'hidden') {
        admToast('Hidden, not deleted: ' + p.title + ' has ' + deleteResult.orders + ' order' + (deleteResult.orders === 1 ? '' : 's') + ', so it is kept for order history', false);
      } else {
        admToast('Product permanently deleted', true);
      }
    }).catch(function (err) {
      editDeleteBtn.disabled = false;
      admToast(err.message || 'Could not delete product', false);
    });
  });
  var legalDownloadBtn = $('admLegalDownloadBtn');
  if (legalDownloadBtn) legalDownloadBtn.addEventListener('click', function () {
    var id = $('admEditId').value;
    var p = findProduct(id); if (!p || !window.coldSupabase) return;
    var btnLabel = legalDownloadBtn.querySelector('.btn-label');
    var btnSpinner = legalDownloadBtn.querySelector('.btn-spinner');
    legalDownloadBtn.disabled = true;
    if (btnSpinner) btnSpinner.hidden = false;
    window.coldSupabase.auth.getSession().then(function (res) {
      var token = res && res.data && res.data.session && res.data.session.access_token;
      if (!token) throw new Error('Please sign in.');
      // Returns a real .docx binary, not JSON - can't go through
      // invokeAdminFn (which always parses the response as JSON), so this
      // is a plain authenticated fetch straight to the function.
      // Same publishable anon key every other client-side Supabase call on
      // this site already ships (supabase-init.js, lock/index.html) - it's
      // meant to be public, the is_admin gate server-side is what actually
      // protects this endpoint, not keeping this value secret.
      return fetch('https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/admin-generate-legal-docx', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ productId: p.dbId })
      });
    }).then(function (res) {
      if (!res.ok) return res.json().catch(function () { return {}; }).then(function (data) {
        throw new Error(data.error || 'Could not generate document.');
      });
      return res.blob();
    }).then(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = p.id + '-legal-record.docx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      logAudit('Downloaded legal record for "' + p.title + '"');
    }).catch(function (err) {
      alert(err.message || 'Could not generate document.');
    }).then(function () {
      legalDownloadBtn.disabled = false;
      if (btnSpinner) btnSpinner.hidden = true;
    });
  });

  /* ================================================================
     PRODUCT UPDATE PANEL (version/changelog/file pushes)
     ================================================================ */
  var updSelectedId = null, updPendingPath = null, updPendingTech = null, updDescOriginal = '';

  function openUpdatePanel() {
    updSelectedId = null; updPendingPath = null; updPendingTech = null;
    var search = $('admUpdSearch'); if (search) search.value = '';
    if ($('admUpdSearchField')) $('admUpdSearchField').hidden = false;
    $('admUpdResults').innerHTML = '';
    $('admUpdSelected').hidden = true;
    showPanel('product-update', { extra: 'update' });
  }
  var openUpdateBtn = $('admOpenUpdatePanel');
  if (openUpdateBtn) openUpdateBtn.addEventListener('click', openUpdatePanel);

  function renderUpdResults() {
    var q = ($('admUpdSearch').value || '').trim().toLowerCase();
    var results = $('admUpdResults');
    if (!q) { results.innerHTML = ''; return; }
    var matches = allProducts().filter(function (p) { return p.title.toLowerCase().indexOf(q) >= 0; }).slice(0, 8);
    results.innerHTML = matches.map(function (p) {
      return '<button type="button" class="adm-upd-result" data-id="' + esc(p.id) + '">' +
        '<span class="dr-thumb" style="width:36px;height:26px;border-radius:6px;flex:0 0 auto;background-image:url(\'' + esc(cssUrl(p.image)) + '\')"></span>' +
        '<span>' + esc(p.title) + '</span></button>';
    }).join('') || '<p class="adm-empty" style="padding:8px 0;">No products match.</p>';
  }
  var updSearchInput = $('admUpdSearch');
  if (updSearchInput) updSearchInput.addEventListener('input', renderUpdResults);

  function renderUpdHistory(p) {
    var box = $('admUpdHistory'); if (!box) return;
    var versions = (p.versions || []).slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    box.innerHTML = '<div class="dash-card-head"><h2>Version history</h2></div>' + (versions.map(function (v) {
      return '<div class="adm-ver-item"><span class="adm-ver-num">' + esc(v.version) + '</span>' +
        '<span class="adm-ver-date">' + fmtDate(new Date(v.date)) + '</span>' +
        '<span class="adm-ver-note">' + esc(v.changelog) + '</span></div>';
    }).join('') || '<p class="adm-empty">No versions pushed yet.</p>');
  }

  // "Updated on" tick boxes: one per marketplace the product is already
  // listed on. Ticked = already updated there; unticked becomes a task.
  function renderUpdMpChecks(p) {
    var box = $('admUpdMpChecks'); if (!box) return;
    box.innerHTML = '<span class="adm-mp-lead">Updated on</span>' + MARKETPLACES.map(function (m) {
      return '<label class="adm-mp-check mk-' + m.key + '"><input type="checkbox" data-mp="' + m.key + '" />' + mpLogo(m.key) + '<span>' + esc(m.label) + '</span></label>';
    }).join('');
  }

  function updSilent() { return !!($('admUpdSilent') && $('admUpdSilent').checked); }
  function applyUpdSilentUI() {
    var silent = updSilent();
    $('admUpdVersionGrid').hidden = silent;
    $('admUpdDescField').hidden = silent;
    $('admUpdSubmit').textContent = silent ? 'Replace file' : 'Push update';
  }
  var updSilentBox = $('admUpdSilent');
  if (updSilentBox) updSilentBox.addEventListener('change', applyUpdSilentUI);

  function selectUpdateProduct(id) {
    var p = findProduct(id); if (!p) return;
    updSelectedId = id; updPendingPath = null; updPendingTech = null;
    $('admUpdThumb').style.backgroundImage = "url('" + cssUrl(p.image) + "')";
    $('admUpdSelectedName').textContent = p.title;
    $('admUpdVersion').value = '';
    $('admUpdChangelog').value = '';
    $('admUpdSilent').checked = false;
    applyUpdSilentUI();
    updDescOriginal = p.longDesc || '';
    $('admUpdDescInput').value = updDescOriginal;
    FILE_REMOVED.upd = false;
    setFileNote($('admUpdFileNote'), p.storagePath);
    autoGrow($('admUpdDescInput'));
    $('admUpdMsg').textContent = '';
    $('admUpdResults').innerHTML = '';
    $('admUpdSearch').value = '';
    // The selected card already names the product, so the search box goes away
    // until "Change product" is used.
    if ($('admUpdSearchField')) $('admUpdSearchField').hidden = true;
    $('admUpdSelected').hidden = false;
    renderUpdHistory(p);
    renderUpdMpChecks(p);
  }
  var updResults = $('admUpdResults');
  if (updResults) updResults.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-upd-result'); if (!btn) return;
    selectUpdateProduct(btn.getAttribute('data-id'));
  });
  var updChangeBtn = $('admUpdChange');
  if (updChangeBtn) updChangeBtn.addEventListener('click', openUpdatePanel);

  wireDropzone($('admUpdFileDrop'), $('admUpdFileInput'), function (files) {
    var f = files[0]; if (!f || !updSelectedId) return;
    var note = $('admUpdFileNote');
    var wasPath = updPendingPath, wasTech = updPendingTech, wasRemoved = FILE_REMOVED.upd;
    fileNoteMsg(note, 'Uploading ' + f.name + '… (× on the upload card cancels it)');
    uploadToStorage('productFile', f, updSelectedId).then(function (r) {
      var dot = f.name.lastIndexOf('.');
      FILE_REMOVED.upd = false;
      updPendingPath = r.path;
      updPendingTech = { format: dot >= 0 ? f.name.slice(dot).toLowerCase() : '', size: formatFileSize(f.size), fileName: f.name };
      setFileNote(note, null, f.name);
    }).catch(function (err) {
      if (err && err.cancelled) {
        updPendingPath = wasPath; updPendingTech = wasTech; FILE_REMOVED.upd = wasRemoved;
        var cur = findProduct(updSelectedId);
        setFileNote(note, cur && cur.storagePath, wasPath && wasPath !== PLACEHOLDER_PATH && wasTech ? wasTech.fileName : null);
        return;
      }
      fileNoteMsg(note, 'Upload failed: ' + (err.message || 'try again') + '.', true);
    });
  });

  var updSubmitBtn = $('admUpdSubmit');
  if (updSubmitBtn) updSubmitBtn.addEventListener('click', function () {
    if (!can('admin')) return;
    if (!updSelectedId) return;
    var p = findProduct(updSelectedId); if (!p) return;
    var msg = $('admUpdMsg');
    var busy = uploadsBusyMsg();
    if (busy) { if (msg) msg.textContent = busy; admToast(busy, false); return; }
    var silent = updSilent();
    var overrides = {};
    var label;

    if (silent) {
      if (!updPendingPath) { if (msg) msg.textContent = 'Upload the new file first.'; return; }
      label = 'Silent update';
    } else {
      var version = $('admUpdVersion').value.trim();
      var changelog = $('admUpdChangelog').value.trim();
      if (!version || !changelog) { if (msg) msg.textContent = 'Enter a version number and changelog.'; return; }
      var versions = (p.versions || []).slice();
      versions.push({ version: version, changelog: changelog, date: new Date().toISOString() });
      overrides.versions = versions;
      var newDesc = $('admUpdDescInput').value.trim();
      if (newDesc !== updDescOriginal.trim()) overrides.longDesc = newDesc;
      label = 'Update ' + version;
    }
    if (updPendingPath) {
      overrides.storagePath = updPendingPath;
      overrides.tech = Object.assign({}, p.tech || {}, updPendingTech || {});
    }
    var ticks = {};
    Array.prototype.forEach.call(document.querySelectorAll('#admUpdMpChecks input[data-mp]'), function (el) { ticks[el.getAttribute('data-mp')] = el.checked; });

    updSubmitBtn.disabled = true;
    if (msg) msg.textContent = 'Pushing…';
    var dbId = p.dbId;
    callUpsertProduct(upsertPayloadFor(p, overrides)).then(function () {
      logAudit((silent ? 'Silent file update' : 'Pushed update ' + $('admUpdVersion').value.trim()) + ' for "' + p.title + '"');
      // Every marketplace it is already live on either gets the tick (done) or
      // becomes an "Update on X" task.
      // Ticked = it is up to date there (so it counts as live). Unticked on a
      // marketplace it is already on = it now needs updating. Unticked where it
      // was never uploaded stays "not uploaded".
      var rows = [];
      MARKETPLACES.forEach(function (m) {
        if (ticks[m.key]) rows.push({ key: m.key, status: 'live' });
        else if (mpStatus(dbId, m.key) !== 'pending') rows.push({ key: m.key, status: 'needs_update' });
      });
      mpSaveListings(dbId, rows);
      return refreshProducts();
    }).then(function () {
      updSubmitBtn.disabled = false;
      if (msg) msg.textContent = silent ? 'File replaced.' : 'Update pushed.';
      admToast(label + ' saved', true);
      $('admUpdVersion').value = '';
      $('admUpdChangelog').value = '';
      updPendingPath = null; updPendingTech = null;
      var fresh = findProduct(updSelectedId);
      FILE_REMOVED.upd = false;
      if (fresh) { updDescOriginal = fresh.longDesc || ''; setFileNote($('admUpdFileNote'), fresh.storagePath); autoGrow($('admUpdDescInput')); renderUpdHistory(fresh); renderUpdMpChecks(fresh); }
    }).catch(function (err) {
      updSubmitBtn.disabled = false;
      if (msg) msg.textContent = err.message || 'Could not push update.';
      admToast(err.message || 'Could not push update', false);
    });
  });

  /* ---- description boxes: grow with their text, and a bullets button ---- */
  function autoGrow(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    // Inside a closed section the box has no layout (scrollHeight 0): leave it at its normal
    // height and let the section opening re-run this.
    if (ta.scrollHeight > 0) ta.style.height = (ta.scrollHeight + 2) + 'px';
  }
  function autoGrowAll() { autoGrow($('admEditLongDesc')); autoGrow($('admUpdDescInput')); autoGrow($('admLegalTos')); }
  document.addEventListener('toggle', autoGrowAll, true);
  ['admEditLongDesc', 'admUpdDescInput', 'admLegalTos'].forEach(function (id) {
    var ta = $(id); if (ta) ta.addEventListener('input', function () { autoGrow(ta); });
  });
  // Text copied from elsewhere often carries blank lines at the start or end. Trim them on paste
  // so the text starts on the first line; a box holding only whitespace is replaced outright.
  document.addEventListener('paste', function (e) {
    var ta = e.target;
    if (!ta || ta.tagName !== 'TEXTAREA') return;
    var cd = e.clipboardData || window.clipboardData;
    var text = cd ? (cd.getData('text/plain') || cd.getData('text') || '') : '';
    var trimmed = text.replace(/^(?:[ \t]*\r?\n)+/, '').replace(/(?:\r?\n[ \t]*)+$/, '');
    var blank = !ta.value.trim();
    if (trimmed === text && !blank) return; // nothing to fix, let the browser paste
    e.preventDefault();
    var start = blank ? 0 : ta.selectionStart, end = blank ? ta.value.length : ta.selectionEnd;
    ta.setRangeText(trimmed, start, end, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
  window.addEventListener('resize', autoGrowAll);
  // Bullets use the "- " marker, which is what the product page turns into a
  // bullet list (same as the Aura VFX Asset Pack description).
  function toggleBullets(ta) {
    if (!ta) return;
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var start = v.lastIndexOf('\n', s - 1) + 1;
    var end = v.indexOf('\n', e); if (end < 0) end = v.length;
    if (e > s && v.charAt(e - 1) === '\n') end = e - 1;
    var lines = v.slice(start, end).split('\n');
    var isBullet = /^\s*[-*•]\s+/;
    var filled = lines.filter(function (l) { return l.trim(); });
    var allBullets = filled.length > 0 && filled.every(function (l) { return isBullet.test(l); });
    var out = lines.map(function (l) {
      if (!l.trim()) return l;
      if (allBullets) return l.replace(/^(\s*)[-*•]\s+/, '$1');
      return isBullet.test(l) ? l.replace(/^(\s*)[*•]\s+/, '$1- ') : '- ' + l.trim();
    }).join('\n');
    ta.value = v.slice(0, start) + out + v.slice(end);
    ta.focus();
    ta.setSelectionRange(start, start + out.length);
    autoGrow(ta);
  }
  var bulletsBtn = $('admEditBullets'); if (bulletsBtn) bulletsBtn.addEventListener('click', function () { toggleBullets($('admEditLongDesc')); });
  var updBulletsBtn = $('admUpdBullets'); if (updBulletsBtn) updBulletsBtn.addEventListener('click', function () { toggleBullets($('admUpdDescInput')); });

  /* ---- product file card: download / remove ---- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fc]'); if (!b) return;
    var scope = b.getAttribute('data-scope');
    var p = scope === 'upd' ? findProduct(updSelectedId) : findProduct($('admEditId').value);
    if (b.getAttribute('data-fc') === 'download') {
      if (!p) return;
      var label = b.textContent; b.disabled = true; b.textContent = 'Opening…';
      invokeAdminFn('admin-get-download-url', { productId: p.dbId }, 'Could not open the product file.').then(function (d) {
        b.disabled = false; b.textContent = label; window.open(d.url, '_blank', 'noopener');
      }).catch(function (err) { b.disabled = false; b.textContent = label; admToast(err.message || 'Could not open the file.', false); });
      return;
    }
    // remove
    if (scope === 'upd') {
      if (updPendingPath) { updPendingPath = null; updPendingTech = null; FILE_REMOVED.upd = false; setFileNote($('admUpdFileNote'), p && p.storagePath); return; }
      if (!window.confirm('Remove the product file? Customers cannot download until a new one is uploaded.')) return;
      updPendingPath = PLACEHOLDER_PATH; updPendingTech = {}; FILE_REMOVED.upd = true;
      setFileNote($('admUpdFileNote'), PLACEHOLDER_PATH); admToast('File removed. Saves when you push.', true);
    } else {
      if (pendingStoragePath && pendingStoragePath !== PLACEHOLDER_PATH) { pendingStoragePath = null; FILE_REMOVED.edit = false; setFileNote($('admEditFileNote'), p && p.storagePath); return; }
      if (!window.confirm('Remove the product file? Customers cannot download until a new one is uploaded.')) return;
      pendingStoragePath = PLACEHOLDER_PATH; FILE_REMOVED.edit = true;
      setFileNote($('admEditFileNote'), PLACEHOLDER_PATH); admToast('File removed. Saves with the product.', true);
    }
  });

  /* ================================================================
     MARKETPLACES (BuiltByBit, ClearlyDev, Parcel, Creator Store, Payhip)
     A missing listing row means "not uploaded yet". See supabase/marketplaces.sql.
     ================================================================ */
  var MARKETPLACES = [
    { key: 'builtbybit', label: 'BuiltByBit' },
    { key: 'clearlydev', label: 'ClearlyDev' },
    { key: 'parcel', label: 'Parcel' },
    { key: 'creatorstore', label: 'Creator Store' },
    { key: 'payhip', label: 'Payhip' }
  ];
  // Free products are not sold on Payhip, so they never count as missing there.
  function mpWanted(p, key) { return key !== 'payhip' || p.price > 0 || mpStatus(p.dbId, key) !== 'pending'; }
  // Places a custom to-do can be set for: the marketplaces plus our own site.
  // coldd.dev: tasks for a product on our own site. Site development: work on the site itself
  // (reported issues, bugs), not about one product.
  var MP_TASK_TARGETS = MARKETPLACES.concat([{ key: 'site', label: 'coldd.dev' }, { key: 'sitedev', label: 'Site development' }]);
  var SITEDEV_P = { dbId: '', title: 'Site development', image: '', visible: true };
  // Marketplace listings that have no coldd.dev product (old items to take down).
  var OFFSITE_P = { dbId: 'offsite', title: 'Not on coldd.dev', image: '', visible: true };
  var MP_LISTINGS = {};   // product db id -> { marketplace key -> status }
  var MP_TASKS = [];      // custom per-product tasks (open and done)
  var MP_FILTER = 'all', MP_KIND = 'all', MP_Q = '';
  // Real marketplace logos (web-sized copies in /mp-logos; Creator Store uses
  // the same Roblox mark as the homepage hero).
  function mpLogo(key) {
    if (key === 'site') return '<img class="adm-mp-logo" src="/logo.png" alt="" width="22" height="22" loading="lazy" />';
    if (key === 'sitedev') return '<svg class="adm-mp-logo" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/></svg>';
    if (key === 'globe') return '<svg class="adm-mp-logo" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>'; return '<img class="adm-mp-logo" src="/mp-logos/' + key + '.png" alt="" width="22" height="22" loading="lazy" />'; }
  function mpLabel(key) { var m = MP_TASK_TARGETS.filter(function (x) { return x.key === key; })[0]; return m ? m.label : key; }
  function mpStatus(dbId, key) { var l = MP_LISTINGS[dbId]; return (l && l[key]) || 'pending'; }

  // The API returns at most 1000 rows per request whatever .limit() asks for, so read every
  // page. Past 1000 listing rows the rest were silently dropped and showed as "Upload".
  function fetchAllRows(build) {
    return bbbPaged(build).then(function (rows) { return { data: rows, error: null }; }, function (err) { return { data: null, error: err }; });
  }
  function refreshMarketplaces() {
    if (!window.coldSupabase) return Promise.resolve();
    return Promise.all([
      fetchAllRows(function () { return window.coldSupabase.from('marketplace_listings').select('product_id, marketplace, status').order('product_id').order('marketplace'); }),
      fetchAllRows(function () { return window.coldSupabase.from('marketplace_tasks').select('id, product_id, marketplace, title, done, created_at, done_at, done_by_name').order('created_at', { ascending: false }).order('id'); })
    ]).then(function (r) {
      if (r[0].error || r[1].error) { console.error('[admin] marketplaces:', (r[0].error || r[1].error).message); readAgain('market', refreshMarketplaces); return; }
      READ_TRIES.market = 0;
      MP_LISTINGS = {};
      (r[0].data || []).forEach(function (row) { (MP_LISTINGS[row.product_id] = MP_LISTINGS[row.product_id] || {})[row.marketplace] = row.status; });
      MP_TASKS = r[1].data || [];
      // The editor opened before the listings arrived: show the real ticks, unless the admin already changed them.
      if (mpUploadShown && !mpUploadShown.touched) mpFillUploadChecks(mpUploadShown.dbId);
      if (curPanel === 'marketplaces') renderMarketplaces();
      if (curPanel === 'home') renderHome();
      if (curPanel === 'analytics') renderAnCreator();
      if (curPanel === 'products') renderProducts();
    });
  }

  // Upsert listing rows for one product: rows = [{ key, status }].
  function mpSaveListings(dbId, rows) {
    if (!dbId || !rows || !rows.length || !window.coldSupabase) return Promise.resolve();
    var now = new Date().toISOString();
    var payload = rows.map(function (r) {
      return { product_id: dbId, marketplace: r.key, status: r.status, synced_at: r.status === 'live' ? now : null, updated_at: now };
    });
    return window.coldSupabase.from('marketplace_listings').upsert(payload, { onConflict: 'product_id,marketplace' }).then(function (res) {
      if (res.error) { console.error('[admin] could not save marketplace listings:', res.error.message); admToast('Could not save the marketplace ticks', false); return; }
      rows.forEach(function (r) { (MP_LISTINGS[dbId] = MP_LISTINGS[dbId] || {})[r.key] = r.status; });
      if (mpUploadShown && mpUploadShown.dbId === dbId && !mpUploadShown.touched) mpFillUploadChecks(dbId);
      if (curPanel === 'marketplaces') renderMarketplaces();
      if (curPanel === 'home') renderHome();
    });
  }

  function mpReadUploadChecks() {
    var out = {};
    Array.prototype.forEach.call(document.querySelectorAll('#admMpUploadChecks input[data-mp]'), function (el) { out[el.getAttribute('data-mp')] = el.checked; });
    return out;
  }
  function mpResetUploadChecks() {
    Array.prototype.forEach.call(document.querySelectorAll('#admMpUploadChecks input[data-mp]'), function (el) { el.checked = false; });
    mpUploadShown = null;
    if ($('admMpUploadCard')) $('admMpUploadCard').hidden = false;
  }
  // On an existing product (draft or published) the same boxes show where it is uploaded:
  // ticked = anything but 'pending'. Saving writes only the boxes the admin changed since the
  // editor opened, so a listing that had not loaded yet, or one marked 'needs_update', is
  // never overwritten by accident.
  var mpUploadShown = null; // { dbId, on: { key: bool }, touched }
  function mpFillUploadChecks(dbId) {
    var on = {};
    Array.prototype.forEach.call(document.querySelectorAll('#admMpUploadChecks input[data-mp]'), function (el) {
      var key = el.getAttribute('data-mp');
      on[key] = mpStatus(dbId, key) !== 'pending';
      el.checked = on[key];
    });
    mpUploadShown = { dbId: dbId, on: on, touched: false };
    if ($('admMpUploadCard')) $('admMpUploadCard').hidden = false;
  }
  function mpUploadChanges() {
    if (!mpUploadShown) return [];
    var ticks = mpReadUploadChecks();
    return Object.keys(ticks).filter(function (k) { return ticks[k] !== !!mpUploadShown.on[k]; })
      .map(function (k) { return { key: k, status: ticks[k] ? 'live' : 'pending' }; });
  }
  var mpUploadChecksBox = $('admMpUploadChecks');
  if (mpUploadChecksBox) mpUploadChecksBox.addEventListener('change', function () { if (mpUploadShown) mpUploadShown.touched = true; });

  // Everything still to do: not uploaded, out of date, or a custom task.
  // Private products are not listed anywhere yet, so they raise nothing.
  function mpOpenItems() {
    var items = [];
    var prods = allProducts();
    prods.forEach(function (p) {
      if (!p.visible) return;
      MARKETPLACES.forEach(function (m) {
        if (!mpWanted(p, m.key)) return;
        var st = mpStatus(p.dbId, m.key);
        if (st === 'pending') items.push({ kind: 'upload', product: p, mk: m.key, text: 'Upload to ' + m.label });
        else if (st === 'needs_update') items.push({ kind: 'update', product: p, mk: m.key, text: 'Update on ' + m.label });
      });
    });
    MP_TASKS.forEach(function (t) {
      if (t.done) return;
      var p = prods.filter(function (x) { return x.dbId === t.product_id; })[0];
      if (p) items.push({ kind: 'task', product: p, mk: t.marketplace, text: t.title, taskId: t.id });
      else if (!t.product_id && t.marketplace === 'sitedev') items.push({ kind: 'task', product: SITEDEV_P, mk: 'sitedev', text: t.title, taskId: t.id });
      else if (!t.product_id) items.push({ kind: 'task', product: OFFSITE_P, mk: t.marketplace, text: t.title, taskId: t.id });
    });
    return items;
  }

  /* Trend chart shared by the Analytics revenue chart. */
  // Trend chart: each line is the real daily figure (faint) with a moving average on top
  // (bold, area-filled), so a handful of sales reads as a direction, not a row of spikes.
  // lines: [{ name, color, data: [{ label, v, tip }], avg: days }]
  function svgTrend(lines, opts) {
    opts = opts || {};
    var w = 640, h = opts.height || 150, fmt = opts.fmt || axisNum;
    var n = lines[0].data.length;
    if (n < 2) return svgBars(lines[0].data, opts);
    function avgOf(data, k) {
      return data.map(function (d, i) {
        var from = Math.max(0, i - k + 1), s = 0;
        for (var j = from; j <= i; j++) s += data[j].v;
        return s / (i - from + 1);
      });
    }
    var series = lines.map(function (l) {
      var k = l.avg || Math.max(3, Math.round(n / 12));
      return { l: l, avg: avgOf(l.data, k), k: k };
    });
    var rawMax = 0;
    series.forEach(function (s) { s.avg.forEach(function (v) { if (v > rawMax) rawMax = v; }); s.l.data.forEach(function (d) { if (d.v > rawMax) rawMax = d.v; }); });
    var sc = niceScale(rawMax);
    function X(i) { return (i / (n - 1)) * w; }
    function Y(v) { return h - (v / sc.top) * h; }
    var grid = sc.ticks.map(function (t) {
      return '<line class="adm-chart-grid" x1="0" x2="' + w + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '" vector-effect="non-scaling-stroke"></line>';
    }).join('');
    var paths = series.map(function (s, idx) {
      var color = s.l.color || 'var(--accent)';
      var raw = s.l.data.map(function (d, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(d.v).toFixed(1); }).join('');
      var avg = s.avg.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join('');
      var area = avg + 'L' + w + ' ' + h + 'L0 ' + h + 'Z';
      return (idx === 0 ? '<path d="' + area + '" fill="' + color + '" opacity=".14"></path>' : '') +
        '<path d="' + raw + '" fill="none" stroke="' + color + '" stroke-width="1" opacity=".35" vector-effect="non-scaling-stroke"></path>' +
        '<path d="' + avg + '" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"></path>';
    }).join('');
    var colW = w / n;
    var hover = lines[0].data.map(function (d, i) {
      var tip = esc(d.label) + series.map(function (s) { return ' · ' + (series.length > 1 ? esc(s.l.name) + ' ' : '') + esc(s.l.data[i].tip != null ? s.l.data[i].tip : s.l.data[i].v); }).join('');
      return '<rect x="' + (X(i) - colW / 2).toFixed(1) + '" y="0" width="' + colW.toFixed(1) + '" height="' + h + '" fill="transparent"><title>' + tip + '</title></rect>';
    }).join('');
    var labels = sc.ticks.map(function (t) { return esc(fmt(t)); });
    var axisW = Math.max.apply(null, labels.map(function (l) { return l.length; })) + 1;
    var axis = sc.ticks.map(function (t, i) { return '<span style="bottom:' + (t / sc.top * 100).toFixed(2) + '%">' + labels[i] + '</span>'; }).join('');
    var xl = '<div class="adm-chart-x"><span>' + esc(lines[0].data[0].label) + '</span><span>' + esc(lines[0].data[n - 1].label) + '</span></div>';
    var legend = '<div class="adm-trend-legend">' + series.map(function (s) {
      return '<span><i style="background:' + (s.l.color || 'var(--accent)') + '"></i>' + esc(s.l.name || 'Revenue') + ' <em>' + s.k + '-day average</em></span>';
    }).join('') + '</div>';
    return '<div class="adm-chart-wrap"><div class="adm-chart-axis" style="height:' + h + 'px;min-width:' + axisW + 'ch">' + axis + '</div>' +
      '<div class="adm-chart-main"><svg viewBox="0 0 ' + w + ' ' + h + '" class="adm-chart" style="height:' + h + 'px" preserveAspectRatio="none">' + grid + paths + hover + '</svg>' + xl + '</div></div>' + legend;
  }
  /* ================================================================
     BUILTBYBIT STATS (v2 API)
     Filled by the admin-bbb-v2-sync edge function (pg_cron, every 15 minutes) into
     bbb2_purchases / bbb2_resources / bbb2_funnel (supabase/bbb_v2.sql). Revenue is what
     the buyer actually paid (FinalPrice), which is BuiltByBit's own revenue figure, and the
     Marketplaces card counts UTC days like BuiltByBit does. The website side comes from two
     admin-only RPCs (admin_site_funnel / admin_site_payments).
     ================================================================ */
  var BBB = { configured: null, purchases: [], resources: [], funnel: {}, state: null, dismissed: {}, siteByRange: {}, syncing: false, error: '', syncedAt: null };
  var BBB_RANGE = lsGet('coldd_admin_bbb_range_v1', 30);
  var BBB_COLOR = '#f0883e', SITE_COLOR = '#5b9cf0';

  function bbbIsUsd(p) { return String(p.currency || 'USD').toUpperCase() === 'USD'; }
  function bbbPurchasesIn(start, end) {
    return BBB.purchases.filter(function (p) {
      var t = new Date(p.purchased_at);
      return (!start || t >= start) && (!end || t < end);
    });
  }
  // price = what the buyer paid; net = after BuiltByBit's platform fee
  function bbbSum(list) {
    var usdTotal = 0, net = 0, other = 0;
    list.forEach(function (p) {
      if (bbbIsUsd(p)) { usdTotal += Number(p.price) || 0; net += (Number(p.price) || 0) - (Number(p.fee) || 0); } else other += 1;
    });
    return { usd: usdTotal, net: net, orders: list.length, other: other };
  }
  // UTC calendar helpers (BuiltByBit's days are UTC days)
  function utcMidnight(offsetDays) { var n = new Date(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - (offsetDays || 0))); }
  // BuiltByBit's "30 days" runs from 30 days ago through today (31 UTC days), so the windows here do too.
  function utcStart(range) { return range ? utcMidnight(range) : null; }
  function fmtUtc(d, withYear) { return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: withYear === false ? undefined : 'numeric', timeZone: 'UTC' }); }

  // Totals for the dashboard / analytics range and the window before it (same windows as the
  // other site tiles there).
  function bbbRangeTotals() {
    var now = new Date(Date.now() + 1000);
    var cur = bbbSum(bbbPurchasesIn(RANGE_DAYS ? rangeStart() : null, now));
    var prev = { usd: 0, orders: 0 };
    if (RANGE_DAYS) { var w = prevRangeWindow(); prev = bbbSum(bbbPurchasesIn(w.start, w.end)); }
    return { cur: cur, prev: prev };
  }
  function bbbOffline() { return BBB.configured === null ? 'loading…' : 'not connected'; }
  function bbbRevTile() {
    if (!BBB.configured) return statTile('BuiltByBit revenue', '–', bbbOffline(), '', { panel: 'marketplaces' });
    var t = bbbRangeTotals();
    return statTile('BuiltByBit revenue', aud(t.cur.usd), usd(t.cur.usd) + ' USD', pctDelta(t.cur.usd, t.prev.usd), { panel: 'marketplaces' });
  }
  function bbbOrdersTile() {
    if (!BBB.configured) return statTile('BuiltByBit orders', '–', bbbOffline(), '', { panel: 'marketplaces' });
    var t = bbbRangeTotals();
    return statTile('BuiltByBit orders', num(t.cur.orders), null, pctDelta(t.cur.orders, t.prev.orders), { panel: 'marketplaces' });
  }

  // A tag a listing puts before its name ("[COMPLETE] Catch a Fish", "[NEW] ...") is never
  // part of the product's name.
  function untagName(s) { return String(s || '').replace(/^\s*(?:\[[^\]]*\]\s*)+/, ''); }
  function bbbNorm(s) { return untagName(s).toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  // Names a platform uses that differ from ours (public.product_name_aliases,
  // added by hand as they turn up). Each points to the coldd.dev name, or the
  // BuiltByBit name for a product not on the site yet; once the product is on
  // coldd.dev, matching finds it there under that name with no further change.
  // NAME_ALIAS[normalised alias] = { any: name or null, priced: [{ price, name }] }.
  // A priced alias only applies to a sale within 10% (at least US$0.50) of its price.
  var NAME_ALIAS = {};
  // Categories set on names that only sell on the marketplaces (product_name_aliases.category),
  // by normalised name.
  var NAME_CAT = {}, NAME_CAT_NAMES = [];
  function nameCat(t) {
    if (!t) return '';
    var c = NAME_CAT[bbbNorm(t)];
    if (c) return c;
    // A ClearlyDev order can name a product as "City, Country": try each part.
    var parts = String(t).split(/\s*,\s*/);
    for (var i = 0; i < parts.length && parts.length > 1; i++) { c = NAME_CAT[bbbNorm(parts[i])]; if (c) return c; }
    return '';
  }
  function canonName(t, usd) {
    var e = NAME_ALIAS[bbbNorm(t)]; if (!e) return t ? untagName(t) : t;
    if (usd > 0) for (var i = 0; i < e.priced.length; i++) {
      var p = e.priced[i].price;
      if (Math.abs(usd - p) <= Math.max(0.5, p * 0.1)) return e.priced[i].name;
    }
    return e.any || untagName(t);
  }
  function refreshNameAliases() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('product_name_aliases').select('alias, canonical, price_usd, category').then(function (res) {
      if (res.error) { console.error('[admin] name aliases:', res.error.message); return; }
      var m = {}, cats = {}, named = [];
      (res.data || []).forEach(function (r) {
        if (!r.alias || !r.canonical) return;
        if (r.category) {
          cats[bbbNorm(r.alias)] = r.category; cats[bbbNorm(r.canonical)] = r.category;
          named.push([r.alias, r.category]); if (r.canonical !== r.alias) named.push([r.canonical, r.category]);
        }
        var e = m[bbbNorm(r.alias)] = m[bbbNorm(r.alias)] || { any: null, priced: [] };
        if (r.price_usd != null && Number(r.price_usd) > 0) e.priced.push({ price: Number(r.price_usd), name: r.canonical });
        else e.any = r.canonical;
      });
      NAME_ALIAS = m; NAME_CAT = cats; NAME_CAT_NAMES = named;
      PM = { src: null, list: [], memo: {} }; ORDER_NAMES = null; AN_ITEMS = null;
      if (curPanel === 'orders') renderOrders();
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
      if (curPanel === 'home') renderHome();
    });
  }
  // The name a sale shows: the coldd.dev product's, else the alias's, else the
  // BuiltByBit listing's with that name, else the platform's own.
  function saleDisplayName(id, title) {
    var p = matchProduct(id, title);
    if (p) return p.title;
    var c = canonName(title), r = bbbIdx().byNorm[bbbNorm(c)];
    return r ? r.title : c;
  }
  // Finds the coldd.dev product a sale on any platform is for: by id, then by
  // name (exact, then the longest name one contains, then most words shared).
  var PM = { src: null, list: [], memo: {} };
  var PM_STOP = ['the', 'a', 'an', 'and', 'of', 'for', 'with', 'roblox', 'asset', 'assets'];
  var PM_SAME = { bundle: 'pack', bundles: 'pack', packs: 'pack', kit: 'pack' };
  // Words that never tell two products apart on their own.
  var PM_GENERIC = ['pack', 'vfx', 'template', 'templates', 'system', 'map', 'game', 'full', 'complete', 'mega', 'set', 'collection',
    'model', 'models', 'animation', 'animations', 'effect', 'effects', 'edition', 'version', 'premium', 'ultimate', 'hd', 'free', 'custom', 'scripted'];
  function pmWords(s) {
    var out = [];
    untagName(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').forEach(function (w) {
      w = PM_SAME[w] || w;
      if (w && PM_STOP.indexOf(w) < 0 && out.indexOf(w) < 0) out.push(w);
    });
    return out;
  }
  // The numbers in a name ("500+ Combat VFX Asset Pack" -> "500"): two names
  // with different numbers are different products.
  function pmNums(s) { return (untagName(s).match(/\d+/g) || []).sort().join(','); }
  // When one name holds the other, what is left over must not be just a
  // number (or a number and a short word): "500+ Combat VFX Pack" is not
  // "Combat VFX Pack", "Shophouse Building Pack 2" is not "...Pack", but
  // "Zombie Animation Pack - 242 Animations" is "Zombie Animation Pack".
  function pmExtraOk(longer, shorter) {
    var rest = longer.replace(shorter, '');
    if (!/\d/.test(rest)) return true;
    return rest.replace(/\d+/g, '').length >= 4;
  }
  // BuiltByBit listing titles by normalised name: { p: the shop product the listing was
  // imported as, many: imported as different products, free: a listing of that name is
  // not in the shop }.
  var PM_NONE = [];
  function pmIndex(prods, res) {
    var byDb = {}, imp = {}, listing = Object.create(null);
    prods.forEach(function (p) { if (p.dbId) byDb[p.dbId] = p; });
    Object.keys(BBB_LINK).forEach(function (rid) { if (byDb[BBB_LINK[rid]]) imp[BBB_LINK[rid]] = true; });
    res.forEach(function (r) {
      var n = bbbNorm(r.title); if (!n) return;
      var p = byDb[BBB_LINK[String(r.resource_id)]] || null, e = listing[n] || (listing[n] = { p: null, many: false, free: false });
      if (!p) e.free = true; else if (e.p && e.p !== p) e.many = true; else e.p = p;
    });
    return { src: prods, res: res, link: BBB_LINK, memo: {}, listing: listing,
      list: prods.map(function (p) { return { p: p, n: bbbNorm(p.title), w: pmWords(p.title), d: pmNums(p.title), imp: !!imp[p.dbId] }; }) };
  }
  function matchProduct(id, title) {
    if (id) { var byId = findProduct(id); if (byId) return byId; }
    title = canonName(title);
    var t = bbbNorm(title); if (!t) return null;
    var prods = allProducts(), res = BBB.resources || PM_NONE;
    // A fresh product list (every refreshProducts), listing list or import list resets the
    // cache, so a product added or renamed in the database is matched on the next render.
    if (PM.src !== prods || PM.res !== res || PM.link !== BBB_LINK) PM = pmIndex(prods, res);
    if (Object.prototype.hasOwnProperty.call(PM.memo, t)) return PM.memo[t];
    var hit = null, best = 0, tw = pmWords(title), td = pmNums(title);
    PM.list.forEach(function (x) { if (!hit && x.n === t) hit = x.p; });
    // The title of a BuiltByBit listing imported into the shop names that listing's product,
    // whatever the shop calls it ("CUSTOM Kamino Tipoca City v2" is "Kamino Tipoca City").
    var lst = PM.listing[t];
    if (!hit && lst && lst.p && !lst.many && !lst.free) hit = lst.p;
    // A BuiltByBit listing that is not in the shop is a product of its own: its name never
    // lands on a product imported from another listing by name alone ("Steal an Egg Template"
    // is not "Steal an Egg Map Template"). An alias is the owner saying two names are one.
    var lone = !!(lst && !lst.p);
    // Otherwise: one name's words must all appear in the other, and the extra
    // words must be generic ones. A number among the extras only passes when
    // it is a descriptive tail ("Zombie Animation Pack - 242 Animations"), never
    // an edition ("500+ ...", "... 2").
    if (!hit && tw.length) {
      var bestLen = 0;
      PM.list.forEach(function (x) {
        if (!x.w.length || (lone && x.imp)) return;
        var aInB = tw.every(function (w) { return x.w.indexOf(w) >= 0; }), bInA = x.w.every(function (w) { return tw.indexOf(w) >= 0; });
        if (!aInB && !bInA) return;
        var extra = aInB ? x.w.filter(function (w) { return tw.indexOf(w) < 0; }) : tw.filter(function (w) { return x.w.indexOf(w) < 0; });
        // A tail after the whole shorter name: "Zombie Animation Pack" + " - 242 Animations".
        var tail = x.n.length >= 8 && t.length >= 8 && ((t.indexOf(x.n) === 0 && pmExtraOk(t, x.n)) || (x.n.indexOf(t) === 0 && pmExtraOk(x.n, t)));
        var ok = extra.every(function (w) { return /\d/.test(w) ? tail : PM_GENERIC.indexOf(w) >= 0 || tail; });
        if (!ok) return;
        var inter = Math.min(tw.length, x.w.length), score = inter / (tw.length + x.w.length - inter);
        if (score > best || (score === best && x.n.length > bestLen)) { best = score; bestLen = x.n.length; hit = x.p; }
      });
    }
    PM.memo[t] = hit;
    return hit;
  }
  // A BuiltByBit listing's cover for a product name sold elsewhere.
  var BBB_IDX = { src: null };
  function bbbIdx() {
    var res = BBB.resources || [];
    if (BBB_IDX.src === res && BBB_IDX.alias === NAME_ALIAS) return BBB_IDX;
    var byNorm = {}, covers = [];
    res.forEach(function (r) {
      var n = bbbNorm(r.title); if (!n) return;
      if (!byNorm[n]) byNorm[n] = r;
      if (r.cover_image_url) covers.push({ n: n, url: r.cover_image_url });
    });
    return (BBB_IDX = { src: res, alias: NAME_ALIAS, byNorm: byNorm, covers: covers, cover: {} });
  }
  function bbbCoverFor(title) {
    var ix = bbbIdx(), t = bbbNorm(canonName(title)); if (!t) return '';
    if (Object.prototype.hasOwnProperty.call(ix.cover, t)) return ix.cover[t];
    var hit = '', best = 0;
    ix.covers.forEach(function (r) {
      var n = r.n;
      if (n === t) { hit = r.url; best = Infinity; return; }
      if (n.length >= 8 && best !== Infinity && ((t.indexOf(n) >= 0 && pmExtraOk(t, n)) || (n.indexOf(t) >= 0 && pmExtraOk(n, t))) && n.length > best) { best = n.length; hit = r.url; }
    });
    return (ix.cover[t] = hit);
  }
  function bbbResourceByTitle() {
    var by = {};
    BBB.resources.forEach(function (r) { var k = bbbNorm(r.title); if (k && !by[k]) by[k] = r; });
    return by;
  }
  function bbbResourceTitleById() {
    var by = {};
    BBB.resources.forEach(function (r) { by[String(r.resource_id)] = r.title; });
    return by;
  }
  // BuiltByBit sales per listing, for the dashboard's Best sellers list
  function bbbBestSellers(start, end) {
    var titles = bbbResourceTitleById(), by = {};
    bbbPurchasesIn(start, end).forEach(function (p) {
      if (!bbbIsUsd(p)) return;
      var id = String(p.resource_id);
      var e = by[id] = by[id] || { id: id, title: titles[id] || ('Listing ' + id), units: 0, revenue: 0 };
      e.units += 1; e.revenue += Number(p.price) || 0;
    });
    return Object.keys(by).map(function (k) { return by[k]; });
  }

  // Website side for a date range (cached per range): admin_site_funnel + admin_site_payments.
  function bbbSite(range) { return BBB.siteByRange[String(range)] || null; }
  function bbbSiteLoad(range) {
    var sb = window.coldSupabase, key = String(range);
    if (!sb) return Promise.resolve();
    if (BBB.siteByRange[key]) return Promise.resolve();
    var rpcDays = range ? range + 1 : 0;
    return Promise.all([sb.rpc('admin_site_funnel', { p_days: rpcDays }), sb.rpc('admin_site_payments', { p_days: rpcDays })]).then(function (r) {
      var f = {};
      ((r[0] && r[0].data) || []).forEach(function (x) { f[x.slug] = x; });
      BBB.siteByRange[key] = { funnel: f, payments: (r[1] && r[1].data) || [] };
    }).catch(function (e) { console.error('[admin] site funnel:', e && e.message); });
  }
  // Orders and Analytics draw only once every source is in (site orders, the
  // other platforms, BuiltByBit, products for matching, the day-by-day exchange
  // rates), so nothing shows half-loaded numbers that jump a moment later.
  // After 20 seconds they draw with whatever has arrived.
  var SALES_WAIT_OVER = false;
  setTimeout(function () { SALES_WAIT_OVER = true; if (curPanel === 'orders') renderOrders(); if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite(); }, 20000);
  function salesReady() {
    return SALES_WAIT_OVER || (ORDERS_LOADED && PSALES_LOADED && BBB.loaded && PRODUCTS_LOADED && FX_READY);
  }
  function bbbRenderAll() {
    if (curPanel === 'marketplaces') renderMarketplaces();
    if (curPanel === 'products') renderProducts();
    if (curPanel === 'home') renderHome();
    if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    if (curPanel === 'orders') renderOrders();
  }
  // PostgREST returns at most 1000 rows per request, so read big tables in pages.
  // The database is in Frankfurt, so every request is a long round trip: after
  // the first page the rest load 6 at a time instead of one after another.
  function bbbPaged(build) {
    return build().range(0, 999).then(function (r) {
      if (r.error) throw r.error;
      var all = r.data || [];
      if (all.length < 1000) return all;
      function batch(from) {
        var ps = [];
        for (var k = 0; k < 6; k++) ps.push(build().range(from + k * 1000, from + k * 1000 + 999));
        return Promise.all(ps).then(function (rs) {
          var more = true;
          rs.forEach(function (x) { if (x.error) throw x.error; var d = x.data || []; all = all.concat(d); if (d.length < 1000) more = false; });
          return more ? batch(from + 6000) : all;
        });
      }
      return batch(1000);
    });
  }
  function refreshBbbData() {
    if (!window.coldSupabase) return Promise.resolve();
    var sb = window.coldSupabase;
    return Promise.all([
      bbbPaged(function () { return sb.from('bbb2_purchases').select('purchase_id, resource_id, created_at, price_final, price_list, fee, ad_fee, currency, gateway, bundle_id, sale_event_id, buyer_id, buyer_name, external_tid, addon_title').order('created_at', { ascending: false }).order('purchase_id'); }),
      bbbPaged(function () { return sb.from('bbb2_resources').select('resource_id, title, url, summary, description, list_price, final_price, cover_image_url, carousel_count, category, latest_version').order('resource_id'); }),
      sb.from('bbb2_funnel').select('*').limit(5000),
      sb.from('bbb2_state').select('*').eq('id', true).maybeSingle(),
      sb.from('bbb_issue_dismissals').select('issue_key'),
      Promise.all([bbbSiteLoad(BBB_RANGE), bbbSiteLoad(RANGE_DAYS)])
    ]).then(function (r) {
      // Unchanged since the last read: keep the same lists so nothing rebuilds or redraws.
      var sig = r[0].length + '|' + (r[0][0] ? r[0][0].purchase_id : '') + '|' + JSON.stringify(r[0].slice(0, 50)) + '|' + r[1].length + '|' + JSON.stringify(r[2] && r[2].data ? r[2].data.length : 0) + '|' + JSON.stringify((r[3] && r[3].data) || null);
      READ_TRIES.bbb = 0;
      if (BBB.loaded && sig === BBB.sig) return;
      BBB.sig = sig;
      BBB.purchases = r[0].map(function (p) {
        return { purchase_id: p.purchase_id, resource_id: p.resource_id, purchased_at: p.created_at, price: Number(p.price_final) || 0, list_price: Number(p.price_list) || 0, fee: Number(p.fee) || 0, adFee: Number(p.ad_fee) || 0, currency: p.currency, gateway: p.gateway,
          bundle_id: p.bundle_id, sale_event_id: p.sale_event_id, buyer_id: p.buyer_id, buyer_name: p.buyer_name || '', external_tid: p.external_tid || '', addon: p.addon_title || '' };
      });
      BBB.resources = r[1];
      BBB.funnel = {};
      ((r[2] && r[2].data) || []).forEach(function (f) { (BBB.funnel[f.resource_id] = BBB.funnel[f.resource_id] || {})[f.period] = f; });
      BBB.state = (r[3] && r[3].data) || null;
      BBB.dismissed = {};
      ((r[4] && r[4].data) || []).forEach(function (d) { BBB.dismissed[d.issue_key] = true; });
      if (BBB.state && BBB.state.updated_at) BBB.syncedAt = BBB.state.updated_at;
      if (BBB.configured !== false) BBB.configured = true;
      BBB.loaded = true;
      bbbRenderAll();
    }).catch(function (err) { console.error('[admin] builtbybit tables:', err && err.message); if (!readAgain('bbb', refreshBbbData) && !BBB.loaded) { BBB.loaded = true; bbbRenderAll(); } });
  }
  // Asks the server to sync right now (it also syncs by itself every minute). Admin only.
  function bbbSync() {
    if (BBB.syncing) return Promise.resolve();
    BBB.syncing = true; BBB.error = '';
    if (curPanel === 'analytics') renderBbb();
    return invokeAdminFn('admin-bbb-v2-sync', { action: 'sync', force: true }, 'Could not sync BuiltByBit.').then(function (d) {
      if (d && d.configured === false) BBB.configured = false;
      if (d && d.errors && d.errors.length) BBB.error = 'Some data could not be read: ' + d.errors[0];
    }).catch(function (err) {
      BBB.error = err.message || 'Could not sync BuiltByBit.';
    }).then(function () { BBB.syncing = false; return refreshBbbData(); }).then(function () { if (curPanel === 'analytics') renderBbb(); });
  }
  function refreshBbb() { return refreshBbbData(); }
  // The server keeps the tables fresh; the browser just re-reads them now and then.
  setInterval(function () {
    if (document.hidden || (curPanel !== 'marketplaces' && curPanel !== 'home' && curPanel !== 'analytics')) return;
    BBB.siteByRange = {};
    refreshBbbData();
  }, 5 * 60 * 1000);

  // ---- Sales performance chart: total revenue (left axis, USD) and total purchases (right axis).
  // The 7D / 30D / 90D / All buttons drive it; buckets are daily up to 120 days, weekly up to
  // ~13 months, monthly beyond, so the lines stay readable. Days are UTC, like BuiltByBit's.
  function bbbDayIndex(date) {
    var d = new Date(date), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Math.round((utcMidnight(0).getTime() - t) / 86400000);
  }
  function bbbBuckets(range) {
    var list = bbbPurchasesIn(null, null);
    var oldest = 0;
    list.forEach(function (p) { var i = bbbDayIndex(p.purchased_at); if (i > oldest) oldest = i; });
    var days = Math.min(range ? range + 1 : (oldest + 1), 1500);
    var unit = days <= 120 ? 'day' : days <= 400 ? 'week' : 'month';
    var buckets = [], key;
    if (unit === 'day') {
      for (var i = days - 1; i >= 0; i--) buckets.push({ at: utcMidnight(i), rev: 0, n: 0, idx: i });
      key = function (di) { return di; };
    } else if (unit === 'week') {
      var nw = Math.ceil(days / 7);
      for (var k = nw - 1; k >= 0; k--) buckets.push({ at: utcMidnight(k * 7 + 6), end: utcMidnight(k * 7), rev: 0, n: 0, idx: k });
      key = function (di) { return Math.floor(di / 7); };
    } else {
      var first = utcMidnight(Math.min(oldest, days - 1)), cur = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1)), stop = new Date();
      while (cur <= stop) { buckets.push({ at: new Date(cur), month: cur.getUTCFullYear() * 12 + cur.getUTCMonth(), rev: 0, n: 0 }); cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1)); }
    }
    var byIdx = {};
    buckets.forEach(function (b) { byIdx[unit === 'month' ? b.month : b.idx] = b; });
    list.forEach(function (p) {
      var t = new Date(p.purchased_at), di = bbbDayIndex(t);
      if (range && di >= days) return;
      var b = byIdx[unit === 'month' ? t.getUTCFullYear() * 12 + t.getUTCMonth() : key(di)];
      if (!b) return;
      b.n += 1;
      if (bbbIsUsd(p)) b.rev += Number(p.price) || 0;
    });
    buckets.forEach(function (b) { b.rev = Math.round(b.rev * 100) / 100; });
    return { unit: unit, buckets: buckets };
  }
  function bbbCountScale(max) {
    var m = Math.max(4, Math.ceil(max)), step = Math.ceil(m / 4), top = step * 4, ticks = [];
    for (var t = 0; t <= top; t += step) ticks.push(t);
    return { top: top, ticks: ticks };
  }
  function bbbChart(range) {
    var res = bbbBuckets(range), bk = res.buckets, n = bk.length;
    var unitLabel = res.unit === 'day' ? 'Daily' : res.unit === 'week' ? 'Weekly' : 'Monthly';
    function lbl(b) { return res.unit === 'month' ? b.at.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : fmtUtc(b.at, false); }
    function tipDate(b) {
      if (res.unit === 'week') return fmtUtc(b.at) + ' to ' + fmtUtc(b.end);
      if (res.unit === 'month') return b.at.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      return fmtUtc(b.at);
    }
    var head = '<div class="bbb-chart-head"><span class="adm-mini-head" style="margin:0">Sales performance</span><span class="bbb-chart-unit">' + unitLabel + ' · UTC</span></div>';
    if (n < 1) return head + '<p class="adm-empty">No sales in this timeframe.</p>';
    var W = 760, H = 270, L = 50, R = 40, T = 14, B = 30, iw = W - L - R, ih = H - T - B;
    var maxRev = 0, maxN = 0;
    bk.forEach(function (b) { if (b.rev > maxRev) maxRev = b.rev; if (b.n > maxN) maxN = b.n; });
    var sr = niceScale(maxRev), sn = bbbCountScale(maxN);
    function X(i) { return L + (n === 1 ? iw / 2 : (i / (n - 1)) * iw); }
    function YR(v) { return T + ih - (v / sr.top) * ih; }
    function YN(v) { return T + ih - (v / sn.top) * ih; }
    var grid = sr.ticks.map(function (t) {
      return '<line class="adm-chart-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + YR(t).toFixed(1) + '" y2="' + YR(t).toFixed(1) + '"></line>' +
        '<text class="bbb-ax" x="' + (L - 8) + '" y="' + (YR(t) + 3.5).toFixed(1) + '" text-anchor="end">' + esc(axisUsd(t)) + '</text>';
    }).join('');
    var rightAx = sn.ticks.map(function (t) {
      return '<text class="bbb-ax bbb-ax-n" x="' + (W - R + 8) + '" y="' + (YN(t) + 3.5).toFixed(1) + '" text-anchor="start">' + t + '</text>';
    }).join('');
    var every = Math.max(1, Math.ceil(n / 8)), xl = '';
    for (var i = 0; i < n; i += every) xl += '<text class="bbb-ax" x="' + X(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(lbl(bk[i])) + '</text>';
    function path(f) { return bk.map(function (b, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + f(b).toFixed(1); }).join(''); }
    var dots = n <= 62 ? 3.2 : 0, revPts = '', ordPts = '';
    if (dots) bk.forEach(function (b, i) {
      revPts += '<circle class="bbb-dot bbb-rev" cx="' + X(i).toFixed(1) + '" cy="' + YR(b.rev).toFixed(1) + '" r="' + dots + '"></circle>';
      ordPts += '<circle class="bbb-dot bbb-ord" cx="' + X(i).toFixed(1) + '" cy="' + YN(b.n).toFixed(1) + '" r="' + dots + '"></circle>';
    });
    var colW = n === 1 ? iw : iw / (n - 1);
    var hits = bk.map(function (b, i) {
      return '<g class="bbb-hit"><rect x="' + (X(i) - colW / 2).toFixed(1) + '" y="' + T + '" width="' + colW.toFixed(1) + '" height="' + ih + '" fill="transparent"><title>' + esc(tipDate(b)) + ' · ' + esc(usd(b.rev)) + ' revenue · ' + b.n + (b.n === 1 ? ' purchase' : ' purchases') + '</title></rect>' +
        '<line class="bbb-hover-line" x1="' + X(i).toFixed(1) + '" x2="' + X(i).toFixed(1) + '" y1="' + T + '" y2="' + (T + ih) + '"></line>' +
        '<circle class="bbb-hover-dot bbb-rev" cx="' + X(i).toFixed(1) + '" cy="' + YR(b.rev).toFixed(1) + '" r="4.5"></circle>' +
        '<circle class="bbb-hover-dot bbb-ord" cx="' + X(i).toFixed(1) + '" cy="' + YN(b.n).toFixed(1) + '" r="4.5"></circle></g>';
    }).join('');
    var svg = '<svg class="bbb-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sales performance chart">' + grid + rightAx + xl +
      '<path class="bbb-line bbb-rev" d="' + path(function (b) { return YR(b.rev); }) + '"></path>' +
      '<path class="bbb-line bbb-ord" d="' + path(function (b) { return YN(b.n); }) + '"></path>' + revPts + ordPts + hits + '</svg>';
    var legend = '<div class="bbb-legend"><span><i class="bbb-rev"></i>Total revenue</span><span><i class="bbb-ord"></i>Total purchases</span></div>';
    return head + '<div class="bbb-chart-wrap">' + svg + '</div>' + legend;
  }
  // Daily BuiltByBit revenue for the last n days, for the Analytics revenue chart (local days, like the site series).
  function bbbDailySeries(days) {
    var byDay = {};
    bbbPurchasesIn(null, null).forEach(function (p) {
      if (!bbbIsUsd(p)) return;
      var k = new Date(p.purchased_at).toDateString();
      byDay[k] = (byDay[k] || 0) + (Number(p.price) || 0);
    });
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = daysAgo(i), v = Math.round((byDay[d.toDateString()] || 0) * 100) / 100;
      out.push({ label: fmtDate(d), v: v, tip: usd(v) });
    }
    return out;
  }

  // ---- BuiltByBit vs the website: revenue and orders split, payment methods, funnel per product
  function bbbSiteTotals(site) {
    var o = 0, rev = 0;
    ((site && site.payments) || []).forEach(function (m) { o += Number(m.orders) || 0; rev += Number(m.revenue) || 0; });
    return { orders: o, revenue: rev };
  }
  function bbbSplitHtml(cur, siteData) {
    if (!siteData) return '';
    var site = bbbSiteTotals(siteData);
    var revSeg = [
      { label: 'BuiltByBit', value: cur.usd, color: BBB_COLOR, display: usd(cur.usd), plain: usd(cur.usd) },
      { label: 'Website', value: site.revenue, color: SITE_COLOR, display: usd(site.revenue), plain: usd(site.revenue) }
    ];
    var ordSeg = [
      { label: 'BuiltByBit', value: cur.orders, color: BBB_COLOR, display: num(cur.orders), plain: num(cur.orders) },
      { label: 'Website', value: site.orders, color: SITE_COLOR, display: num(site.orders), plain: num(site.orders) }
    ];
    return '<div class="adm-mini-head">BuiltByBit vs website</div><div class="bbb-split">' +
      '<div><div class="bbb-split-title">Revenue</div>' + donutChart(revSeg, { centerLabel: usd(cur.usd + site.revenue), centerSub: 'total' }) + '</div>' +
      '<div><div class="bbb-split-title">Orders</div>' + donutChart(ordSeg, { centerLabel: num(cur.orders + site.orders), centerSub: 'total' }) + '</div></div>';
  }
  function bbbMethodName(g) {
    var s = String(g || '').toLowerCase();
    if (!s) return 'Other';
    if (s.indexOf('paypal') >= 0) return 'PayPal';
    if (s.indexOf('card') >= 0) return 'Credit/Debit Cards';
    if (s.indexOf('crypto') >= 0) return 'Crypto';
    return String(g);
  }
  var BBB_METHOD_COLORS = ['#f0883e', '#5b9cf0', '#4cc38a', '#e0b13a', '#a78bfa', '#e5605d', '#5fb0a5', '#8a8f98', '#d67c4a', '#7aa2f7'];
  function bbbPaymentsHtml(list, siteData) {
    var by = {};
    list.forEach(function (p) {
      var m = bbbMethodName(p.gateway), e = by[m] = by[m] || { m: m, bbb: 0, bbbRev: 0, site: 0, siteRev: 0 };
      e.bbb += 1; e.bbbRev += Number(p.price) || 0;
    });
    ((siteData && siteData.payments) || []).forEach(function (x) {
      var e = by[x.method] = by[x.method] || { m: x.method, bbb: 0, bbbRev: 0, site: 0, siteRev: 0 };
      e.site += Number(x.orders) || 0; e.siteRev += Number(x.revenue) || 0;
    });
    var rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.bbb + b.site) - (a.bbb + a.site); });
    if (!rows.length) return '';
    var total = rows.reduce(function (s, r) { return s + r.bbb + r.site; }, 0);
    var seg = rows.map(function (r, i) {
      return { label: r.m, value: r.bbb + r.site, color: BBB_METHOD_COLORS[i % BBB_METHOD_COLORS.length], display: num(r.bbb + r.site), plain: num(r.bbb + r.site) + ' orders' };
    });
    var table = '<div class="dash-tablewrap"><table class="dash-table"><thead><tr><th>Payment method</th><th>BuiltByBit</th><th>Website</th><th>Share</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.m) + '</td><td>' + num(r.bbb) + ' <span class="adm-sub">' + usd(r.bbbRev) + '</span></td><td>' + num(r.site) + ' <span class="adm-sub">' + usd(r.siteRev) + '</span></td><td>' + Math.round((r.bbb + r.site) / total * 100) + '%</td></tr>';
      }).join('') + '</tbody></table></div>';
    return '<div class="adm-mini-head">Payment methods</div><div class="bbb-pay">' +
      donutChart(seg, { centerLabel: num(total), centerSub: 'orders' }) + table + '</div>';
  }
  function bbbFunnelPeriod(range) { return range === 1 ? '1' : range === 7 ? '7' : range === 30 ? '30' : range === 90 ? '90' : 'all'; }
  function bbbConv(sales, views) { return views > 0 ? (Math.round(sales / views * 1000) / 10) + '%' : '–'; }
  function bbbFunnelHtml(range, siteData) {
    var period = bbbFunnelPeriod(range), byTitle = bbbResourceByTitle(), siteF = (siteData && siteData.funnel) || {};
    function cells(f, viewsKey, cartKey, wishKey, salesKey) {
      if (!f) return '<td>–</td><td>–</td><td>–</td><td>–</td><td>–</td>';
      var v = Number(f[viewsKey]) || 0, c = Number(f[cartKey]) || 0, w = Number(f[wishKey]) || 0, s = Number(f[salesKey]) || 0;
      return '<td>' + num(v) + '</td><td>' + num(c) + '</td><td>' + num(w) + '</td><td>' + num(s) + '</td><td>' + bbbConv(s, v) + '</td>';
    }
    var rows = allProducts().filter(function (p) { return p.visible; }).map(function (p) {
      var r = byTitle[bbbNorm(p.title)];
      var bf = r && BBB.funnel[r.resource_id] && BBB.funnel[r.resource_id][period];
      var sf = siteF[p.id];
      return { title: p.title, bbb: bf || null, onBbb: !!r, site: sf || null, score: (bf ? Number(bf.page_views) : 0) + (sf ? Number(sf.views) : 0) };
    }).sort(function (a, b) { return b.score - a.score; });
    var all = BBB.funnel[0] && BBB.funnel[0][period];
    var siteTot = { views: 0, cart_adds: 0, wishlist: 0, purchases: 0 };
    Object.keys(siteF).forEach(function (k) { siteTot.views += +siteF[k].views || 0; siteTot.cart_adds += +siteF[k].cart_adds || 0; siteTot.wishlist += +siteF[k].wishlist || 0; siteTot.purchases += +siteF[k].purchases || 0; });
    var body = rows.map(function (r) {
      return '<tr><td>' + esc(r.title) + (r.onBbb ? '' : ' <span class="adm-sub">not on BuiltByBit</span>') + '</td>' +
        cells(r.bbb, 'page_views', 'cart_adds', 'wishlist_adds', 'purchases') + cells(r.site, 'views', 'cart_adds', 'wishlist', 'purchases') + '</tr>';
    }).join('');
    var totalRow = '<tr class="bbb-funnel-total"><td><strong>All</strong> <span class="adm-sub">BuiltByBit: every listing</span></td>' +
      cells(all, 'page_views', 'cart_adds', 'wishlist_adds', 'purchases') + cells(siteTot, 'views', 'cart_adds', 'wishlist', 'purchases') + '</tr>';
    var head = '<thead><tr><th rowspan="2">Product</th><th colspan="5" class="bbb-th-bbb">BuiltByBit</th><th colspan="5" class="bbb-th-site">Website</th></tr><tr>' +
      '<th>Views</th><th>Carts</th><th>Wishlist</th><th>Sales</th><th>Conv.</th><th>Views</th><th>Carts</th><th>Wishlist</th><th>Sales</th><th>Conv.</th></tr></thead>';
    return '<div class="adm-mini-head">Funnel per product</div><div class="dash-tablewrap"><table class="dash-table bbb-funnel">' + head + '<tbody>' + totalRow + body + '</tbody></table></div>';
  }

  // ---- Listing checks: price, description and listing errors, for every on-site product that
  // matches a BuiltByBit listing by title. Each issue has a stable key so it can be dismissed.
  function bbbWords(s) {
    var seen = {}, out = [];
    String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).forEach(function (w) { if (w.length >= 4 && !seen[w]) { seen[w] = 1; out.push(w); } });
    return out;
  }
  function bbbIssues() {
    var out = [], byTitle = bbbResourceByTitle();
    allProducts().forEach(function (p) {
      if (!p.visible) return;
      var r = byTitle[bbbNorm(p.title)];
      if (!r) return;
      function add(kind, id, text) { out.push({ key: kind + ':' + p.dbId + ':' + id, kind: kind, title: p.title, text: text, url: r.url }); }
      // price: compare with the site's regular price (a weekly deal or sale does not count)
      var base = (p.wasPrice && p.wasPrice > p.priceNum) ? p.wasPrice : p.priceNum;
      var bp = r.list_price == null ? null : Number(r.list_price);
      if (bp != null && Math.abs(bp - base) > 0.005) add('price', base + ':' + bp, 'Price differs: site ' + usd(base) + ', BuiltByBit ' + usd(bp));
      // description
      var d = String(r.description || '').trim();
      if (!d) add('description', 'empty', 'Description is empty');
      else if (d.length < 150) add('description', 'short', 'Description is very short (' + d.length + ' characters)');
      else {
        var siteWords = bbbWords(p.longDesc || p.desc);
        if (siteWords.length >= 12) {
          var have = {}; bbbWords(d).forEach(function (w) { have[w] = 1; });
          var hit = siteWords.filter(function (w) { return have[w]; }).length, cov = hit / siteWords.length;
          if (cov < 0.35) add('description', 'differs', 'Description looks different from the site (only ' + Math.round(cov * 100) + '% of the site description\'s key words appear)');
        }
      }
      // listing errors
      if (!r.cover_image_url) add('listing', 'cover', 'No cover image');
      if ((r.carousel_count || 0) < 2) add('listing', 'shots', 'Only ' + (r.carousel_count || 0) + ' screenshot' + (r.carousel_count === 1 ? '' : 's') + ' (at least 2 recommended)');
      if (!String(r.summary || '').trim()) add('listing', 'tagline', 'Tag line is empty');
      var ph = /lorem ipsum|\btodo\b|\btbd\b|coming soon|placeholder|xxxx/i.exec((r.summary || '') + ' ' + (r.description || ''));
      if (ph) add('listing', 'placeholder', 'Contains placeholder text ("' + ph[0] + '")');
    });
    return out;
  }
  var ADM_ICON_X = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>';
  function bbbIssuesHtml() {
    var issues = bbbIssues(), shown = issues.filter(function (i) { return !BBB.dismissed[i.key]; });
    var hidden = issues.length - shown.length;
    var label = { price: 'Price', description: 'Description', listing: 'Listing' };
    var list = shown.map(function (i) {
      return '<li class="adm-bbb-issue"><span class="dt-badge warn">' + esc(label[i.kind] || 'Check') + '</span>' +
        '<span class="adm-bbb-issue-text"><strong>' + esc(i.title) + '</strong> <span class="adm-sub">' + esc(i.text) + '</span></span>' +
        (i.url ? '<a class="adm-mp-done" href="' + esc(safeHref(i.url)) + '" target="_blank" rel="noopener">Open listing</a>' : '') +
        '<button type="button" class="adm-mp-del" data-bbb-dismiss="' + esc(i.key) + '" title="Dismiss" aria-label="Dismiss this issue">' + ADM_ICON_X + '</button></li>';
    }).join('');
    return '<details class="adm-collapse adm-bbb-issues"><summary class="adm-bbb-issues-sum"><span>Listing checks <strong>' + shown.length + '</strong>' + (hidden ? ' <span class="adm-sub">' + hidden + ' dismissed</span>' : '') +
      '</span><svg class="adm-collapse-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></summary>' +
      '<div class="adm-collapse-body">' + (list ? '<ul class="adm-bbb-issue-list">' + list + '</ul>' : '<p class="adm-empty">Nothing to fix. Price, description and listing details look right on every matched listing.</p>') +
      (hidden ? '<button type="button" class="btn btn-ghost adm-btn-sm" data-bbb-restore="1">Show dismissed</button>' : '') + '</div></details>';
  }

  // Analytics tab, BuiltByBit stats card (own date range and Sync now). The chart, BuiltByBit-vs-website split,
  // payment methods, per-product funnel and listing checks follow in renderBbbAnalytics below.
  function renderBbb() {
    var body = $('admBbbBody');
    if (!body) return;
    Array.prototype.forEach.call(document.querySelectorAll('#admBbbRange button'), function (b) { b.classList.toggle('active', +b.getAttribute('data-bbb-range') === BBB_RANGE); });
    var sync = $('admBbbSync'); if (sync) { sync.disabled = BBB.syncing; sync.textContent = BBB.syncing ? 'Syncing…' : 'Sync now'; }
    var sub = $('admBbbSub');
    if (sub) sub.textContent = '';

    if (BBB.configured === false) {
      body.innerHTML = '<p class="adm-empty">BuiltByBit is not connected yet. Create a <strong>Private</strong> token at builtbybit.com/account/api, then run <code>supabase secrets set BUILTBYBIT_API_TOKEN=your-token</code> and press Sync now.</p>' +
        (BBB.error ? '<div class="adm-edit-msg err">' + esc(BBB.error) + '</div>' : '');
      return;
    }
    if (BBB.configured === null) { body.innerHTML = '<p class="adm-empty">Loading…</p>'; return; }

    var start = utcStart(BBB_RANGE), now = new Date(Date.now() + 1000);
    var cur = bbbSum(bbbPurchasesIn(start, now));
    var prev = { usd: 0, orders: 0 };
    if (BBB_RANGE) prev = bbbSum(bbbPurchasesIn(utcStart(BBB_RANGE * 2 + 1), start));
    function delta(c, p) { if (!BBB_RANGE) return ''; var s = RANGE_DAYS; RANGE_DAYS = BBB_RANGE; var h = pctDelta(c, p); RANGE_DAYS = s; return h; }
    var tiles = statGrid([
      statTile('Revenue', aud(cur.usd), usd(cur.usd) + ' USD', delta(cur.usd, prev.usd)),
      statTile('Net after fees', aud(cur.net), usd(cur.net) + ' USD', ''),
      statTile('Orders', num(cur.orders), cur.other ? cur.other + ' in another currency, not counted in revenue' : null, delta(cur.orders, prev.orders)),
      statTile('Avg order value', cur.orders ? usd(cur.usd / cur.orders) : '–', null, '')
    ]);
    body.innerHTML = tiles +
      (BBB.state && BBB.state.last_error ? '<div class="adm-edit-msg err">Last sync: ' + esc(BBB.state.last_error) + '</div>' : '') +
      (BBB.error ? '<div class="adm-edit-msg err">' + esc(BBB.error) + '</div>' : '');
  }
  // Analytics tab: everything else, following that page's date range.
  function renderBbbAnalytics() {
    renderBbb();
    var box = $('admBbbAnalytics');
    if (!box) return;
    if (BBB.configured === null) { box.innerHTML = '<p class="adm-empty">Loading…</p>'; return; }
    if (BBB.configured === false) { box.innerHTML = '<p class="adm-empty">BuiltByBit is not connected yet. Connect it with the steps in the BuiltByBit stats card above.</p>'; return; }
    var range = RANGE_DAYS, site = bbbSite(range);
    if (!site) bbbSiteLoad(range).then(function () { if (curPanel === 'analytics') renderBbbAnalytics(); });
    var now = new Date(Date.now() + 1000), list = bbbPurchasesIn(utcStart(range), now), cur = bbbSum(list);
    var sub = $('admBbbAnalyticsSub');
    if (sub) sub.textContent = '';
    box.innerHTML = bbbChart(range) + bbbSplitHtml(cur, site) + bbbPaymentsHtml(list, site) + bbbFunnelHtml(range, site) + bbbIssuesHtml();
  }

  document.addEventListener('click', function (e) {
    var rb = e.target.closest('#admBbbRange button');
    if (rb) {
      BBB_RANGE = +rb.getAttribute('data-bbb-range'); lsSet('coldd_admin_bbb_range_v1', BBB_RANGE);
      renderBbb();
      return;
    }
    if (e.target.closest('#admBbbSync')) { bbbSync(); return; }
    var ds = e.target.closest('[data-bbb-dismiss]');
    if (ds) {
      var key = ds.getAttribute('data-bbb-dismiss');
      BBB.dismissed[key] = true; renderBbbAnalytics();
      Promise.resolve(window.coldSupabase.from('bbb_issue_dismissals').upsert({ issue_key: key }, { onConflict: 'issue_key' })).then(function (r) {
        if (r && r.error) { delete BBB.dismissed[key]; renderBbbAnalytics(); admToast('Could not dismiss that', false); }
      });
      return;
    }
    if (e.target.closest('[data-bbb-restore]')) {
      Promise.resolve(window.coldSupabase.from('bbb_issue_dismissals').delete().neq('issue_key', '')).then(function (r) {
        if (r && r.error) { admToast('Could not restore', false); return; }
        BBB.dismissed = {}; renderBbbAnalytics();
      });
    }
  });

  /* ================================================================
     GROUP ROBUX REVENUE (Roblox group sale ledger)
     Filled by the admin-robux-revenue edge function (pg_cron) into robux_sales; this panel only ever
     reads aggregates from the admin_robux_stats RPC, never raw rows. Amounts are Robux the group
     receives AFTER Roblox's 30% cut. Days are UTC.
     ================================================================ */
  var ROBUX = { stats: {}, state: null, loading: {} };
  var ROBUX_TYPE_LABELS = { GamePass: 'Game passes', DeveloperProduct: 'Developer products', Asset: 'Assets', Unknown: 'Other' };
  var ROBUX_COLORS = ['#f0883e', '#5b9cf0', '#4cc38a', '#e0b13a', '#a78bfa'];
  var ROBUX_DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function robuxStats(range) { return ROBUX.stats[String(range)] || null; }
  // Loads (or, with force, silently refreshes) the aggregates for a date range.
  function robuxLoad(range, force) {
    var sb = window.coldSupabase, key = String(range);
    if (!sb || ROBUX.loading[key] || (ROBUX.stats[key] && !force)) return Promise.resolve();
    ROBUX.loading[key] = true;
    return Promise.all([sb.rpc('admin_robux_stats', { p_days: range }), sb.from('robux_state').select('*').eq('id', true).maybeSingle()]).then(function (r) {
      if (r[0].error) throw r[0].error;
      ROBUX.stats[key] = r[0].data;
      ROBUX.state = (r[1] && r[1].data) || ROBUX.state;
      delete ROBUX.loading[key];
      if (curPanel === 'analytics') renderAnalytics(); else if (curPanel === 'site') renderSite();
    }).catch(function (e) {
      delete ROBUX.loading[key];
      if (!ROBUX.stats[key]) ROBUX.stats[key] = { error: true };
      console.error('[admin] robux stats:', e && e.message);
    });
  }
  setInterval(function () {
    if (document.hidden || curPanel !== 'analytics') return;
    robuxLoad(RANGE_DAYS, true);
  }, 5 * 60 * 1000);

  /* ================================================================
     ROBUX (Analytics): the coldd group's Robux, following the page's range.
     - Revenue and its sources (coldd.dev checkout passes, Parcel developer
       products, everything else) come from the group sale ledger through
       admin_robux_sources(p_days): per hour for 24h, per Sydney day otherwise.
     - Spent, pending and the balance come from Roblox's revenue summary
       (robux_state.summary, kept by admin-robux-revenue). Roblox only gives
       rolling totals, so the sync records each day's spending just after
       midnight Sydney (robux_daily) for the spending graph.
     - Minimum balance: 3 months of spending (a month = the higher of the past
       month and the past year's average), rounded up to the next 10,000 R$. Free to
       DevEx: the balance above it, once that reaches Roblox's 30,000 R$ minimum.
     ================================================================ */
  var GRX = { state: null, stateLoaded: false, src: {}, loading: {} };
  var GRX_DEVEX_DAY = 12, DEVEX_MIN_ROBUX = 30000, GRX_KEEP_MONTHS = 3;
  var GRX_SOURCES = [
    { key: 'site', label: 'coldd.dev', color: pfVar('site'), mark: pfMark('site') },
    { key: 'parcel', label: 'Parcel', color: pfVar('parcel'), mark: pfMark('parcel') },
    { key: 'misc', label: 'Miscellaneous', color: 'var(--cat-other)', mark: '<img class="adm-pf-logo" src="/mp-logos/robux.png" alt="" width="18" height="18" loading="lazy" />' }
  ];
  var GRX_WIN_TEXT = { Day: 'Past day', Week: 'Past week', Month: 'Past month', Year: 'Past year' };
  // Roblox's summary windows for the page's range (it has no 90-day or all-time total).
  function grxWin() { return RANGE_DAYS === 1 ? 'Day' : RANGE_DAYS === 7 ? 'Week' : RANGE_DAYS === 30 ? 'Month' : 'Year'; }
  function grxGrain() { return RANGE_DAYS === 1 ? 'hour' : RANGE_DAYS && RANGE_DAYS <= 30 ? 'day' : RANGE_DAYS ? 'week' : 'month'; }
  function grxRerender() { if (curPanel === 'analytics') renderGroupRobux(); }
  function grxLoad(force) {
    var sb = window.coldSupabase; if (!sb) return;
    var key = String(RANGE_DAYS);
    if (force) { var keep = GRX.src[key]; GRX.src = {}; if (keep) GRX.src[key] = keep; }
    if (!GRX.loading.state && (force || !GRX.stateLoaded)) {
      GRX.loading.state = true;
      sb.from('robux_state').select('summary').eq('id', true).maybeSingle().then(function (r) {
        GRX.loading.state = false; GRX.stateLoaded = true;
        if (r && !r.error && r.data) GRX.state = r.data;
        grxRerender();
      }, function () { GRX.loading.state = false; GRX.stateLoaded = true; grxRerender(); });
    }
    if (!GRX.loading[key] && (force || !GRX.src[key])) {
      GRX.loading[key] = true;
      sb.rpc('admin_robux_sources', { p_days: RANGE_DAYS }).then(function (r) {
        GRX.loading[key] = false;
        GRX.src[key] = r && !r.error && r.data && Array.isArray(r.data.rows) ? r.data : { error: true };
        grxRerender();
      }, function () { GRX.loading[key] = false; GRX.src[key] = { error: true }; grxRerender(); });
    }
  }
  setInterval(function () { if (!document.hidden && curPanel === 'analytics') grxLoad(true); }, 5 * 60 * 1000);
  // Robux that left the group in one of Roblox's windows (money out is negative).
  function grxOut(win) {
    var w = GRX.state && GRX.state.summary && GRX.state.summary[win];
    if (!w || !w.all) return null;
    var t = 0;
    Object.keys(w.all).forEach(function (k) { var v = Number(w.all[k]) || 0; if (k !== 'pendingRobux' && v < 0) t -= v; });
    return t;
  }
  // What Robux would pay out at the DevEx rate, in AU$.
  function grxAud(robux) { return fmtA((Number(robux) || 0) * DEVEX_USD_PER_ROBUX * audRateOn(Date.now())); }
  // The biggest full calendar month of spending in the last 6, from the recorded
  // spending history (daily records and the audit log backfill).
  function grxHistoryMonthMax(src) {
    var sp = src && !src.error && Array.isArray(src.spend) ? src.spend : [];
    var now = new Date(), thisMonth = now.getFullYear() * 12 + now.getMonth(), by = {};
    sp.forEach(function (r) {
      var d = String(r[0]), k = Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
      if (k < thisMonth && k >= thisMonth - 6) by[k] = (by[k] || 0) + (Number(r[1]) || 0);
    });
    return Object.keys(by).reduce(function (mx, k) { return Math.max(mx, by[k]); }, 0);
  }
  function grxNextDevex() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + (now.getDate() > GRX_DEVEX_DAY ? 1 : 0), GRX_DEVEX_DAY);
  }
  // Weekly buckets from a given start (the spending graph's own span).
  function grxWeeksFrom(startMs) {
    var out = [], s = volFloor(new Date(startMs), 'week'), now = Date.now();
    while (s.getTime() <= now && out.length < 400) {
      var e = volNext(s, 'week');
      out.push({ start: s, end: e, short: s.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }),
        long: 'Week of ' + s.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) });
      s = e;
    }
    return { buckets: out, step: Math.max(1, Math.ceil(out.length / 8)) };
  }
  // [time, key, value] points into the range's buckets (the order-volume chart's grouping),
  // or into weeks from startMs when weeksFrom is set.
  function grxSeries(points, grain, firstMs, keys, weeksFrom) {
    var b = weeksFrom ? grxWeeksFrom(weeksFrom) : volBuckets([{ t: firstMs || Date.now() }], grain), buckets = b.buckets, n = buckets.length;
    var ends = buckets.map(function (x) { return x.end.getTime(); }), first = buckets[0].start.getTime();
    var data = {};
    keys.forEach(function (k) { data[k] = buckets.map(function () { return 0; }); });
    points.forEach(function (p) {
      var t = p[0];
      if (t < first || t >= ends[n - 1] || !data[p[1]]) return;
      var lo = 0, hi = n - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (t < ends[mid]) hi = mid; else lo = mid + 1; }
      data[p[1]][lo] += p[2];
    });
    return { buckets: buckets, step: b.step, data: data };
  }
  wirePlatChart($('admGrxRev'));
  wirePlatChart($('admGrxSpend'));
  function grxPie(tot) {
    var sum = anSum(GRX_SOURCES.map(function (s) { return tot[s.key] || 0; }));
    if (!sum) return anEmpty('No Robux sales in this range.');
    var slices = GRX_SOURCES.map(function (s) {
      var v = tot[s.key] || 0;
      return { v: v, color: s.color, label: s.label, mark: s.mark, tip: sharePct(v / sum * 100) + ', ' + robuxRaw(v) };
    });
    return '<div class="adm-grx-pie">' + donutSvg(slices, { aria: 'Robux revenue by source', center: axisNum(sum), sub: 'Robux', size: 156 }) +
      '<div class="adm-mix-table adm-grx-legend" role="table" aria-label="Robux revenue by source">' + GRX_SOURCES.map(function (s) {
        var v = tot[s.key] || 0;
        return '<div class="adm-mix-row" role="row" style="--pf:' + s.color + '"><span role="cell" class="adm-pf"><b class="adm-dot"></b>' + s.mark + esc(s.label) + '</span>' +
          '<span role="cell">' + robuxRaw(v) + '</span><span role="cell">' + sharePct(v / sum * 100) + '</span></div>';
      }).join('') + '</div></div>';
  }
  function renderGroupRobux() {
    var facts = $('admGrxFacts'), revBox = $('admGrxRev'), pieBox = $('admGrxPie'), spBox = $('admGrxSpend'), keepBox = $('admGrxKeep');
    if (!facts) return;
    grxLoad(false);
    var src = GRX.src[String(RANGE_DAYS)], s = GRX.state && GRX.state.summary, ready = GRX.stateLoaded;
    var skel = '<span class="adm-skel adm-skel-sm"></span>', chartSkel = '<div class="adm-skel adm-skel-chart"></div>';
    var win = grxWin(), out = grxOut(win);
    var bal = s && s.balance && s.balance.ok ? Number(s.balance.robux) || 0 : null;
    var pend = s && s[win] ? Number(s[win].pendingRobux) || 0 : null;
    var rows = src && !src.error ? src.rows : null;
    var tot = { site: 0, parcel: 0, misc: 0 }, rev = 0;
    if (rows) rows.forEach(function (r) { var v = Number(r[2]) || 0; tot[r[1]] = (tot[r[1]] || 0) + v; rev += v; });

    facts.innerHTML = [
      anFig('Robux revenue', rows ? robuxRaw(rev) : src ? '–' : skel, '', '', rows ? grxAud(rev) : '&nbsp;'),
      anFig('Robux spent', !ready ? skel : out == null ? '–' : robuxRaw(out), '', '',
        ready ? GRX_WIN_TEXT[win] : '&nbsp;'),
      anFig('Pending Robux', !ready ? skel : pend == null ? '–' : robuxRaw(pend), '', '', ''),
      anFig('Group balance', !ready ? skel : bal == null ? '–' : robuxRaw(bal), '', '',
        bal != null ? grxAud(bal) : ready ? 'Not visible to the sync account' : '&nbsp;')
    ].join('');

    if (revBox) {
      if (!rows) { revBox.__chart = null; revBox.innerHTML = src ? anEmpty('Robux sales could not be loaded.') : chartSkel; }
      else {
        var g = grxSeries(rows.map(function (r) { return [Number(r[0]) * 1000, r[1], Number(r[2]) || 0]; }), grxGrain(),
          src.first ? Date.parse(src.first) : Date.now(), GRX_SOURCES.map(function (x) { return x.key; }));
        // The same line chart as Sales by platform: one line of all Robux revenue,
        // each source on hover.
        var allRbx = g.buckets.map(function (_, i) { return anSum(GRX_SOURCES.map(function (x) { return g.data[x.key][i]; })); });
        revBox.__chart = { buckets: g.buckets, step: g.step, single: true, intTicks: true, aria: 'Robux revenue over the selected range',
          axis: function (t) { return 'R$' + axisNum(t); },
          series: [{ key: 'robux', label: 'Robux', color: 'var(--rbx-gold)', data: allRbx, total: anSum(allRbx) }],
          tip: function (i) {
            return GRX_SOURCES.map(function (x) { return '<div style="--pf:' + x.color + '"><i></i>' + esc(x.label) + '<b>' + robuxRaw(g.data[x.key][i]) + '</b></div>'; }).join('') +
              '<div class="adm-pc-tip-total">All sources<b>' + robuxRaw(allRbx[i]) + '</b></div>';
          } };
        drawPlatChart(revBox);
      }
    }
    if (pieBox) pieBox.innerHTML = rows ? grxPie(tot) : src ? '' : chartSkel;

    if (spBox) {
      var sp = src && !src.error && Array.isArray(src.spend) ? src.spend : null;
      if (!sp) { spBox.__chart = null; spBox.innerHTML = src ? '' : chartSkel; }
      else if (!sp.length) {
        spBox.__chart = null;
        var known = ['Week', 'Month', 'Year'].map(function (wn) { var o = grxOut(wn); return o == null ? null : GRX_WIN_TEXT[wn].toLowerCase() + ' ' + robuxRaw(o); }).filter(Boolean);
        spBox.innerHTML = '<div class="adm-grx-empty"><p>Weekly spending builds up from tonight</p><small>Roblox only gives totals' + (known.length ? ': ' + esc(known.join(', ')) : '') + '</small></div>';
      } else {
        // One bar per week, over the page's range but never less than the past 8 weeks.
        var spFrom = RANGE_DAYS ? Math.min(Date.now() - (RANGE_DAYS - 1) * DAY_MS, Date.now() - 55 * DAY_MS) : new Date(sp[0][0] + 'T00:00:00').getTime();
        var sg = grxSeries(sp.map(function (r) { return [new Date(r[0] + 'T12:00:00').getTime(), 'out', Number(r[1]) || 0]; }),
          'week', 0, ['out'], spFrom);
        // The same line chart as Revenue by source: one line of Robux spent per week.
        spBox.__chart = { buckets: sg.buckets, step: sg.step, single: true, intTicks: true, aria: 'Robux spent per week',
          axis: function (t) { return 'R$' + axisNum(t); },
          series: [{ key: 'out', label: 'Spent', color: 'var(--accent)', data: sg.data.out, total: anSum(sg.data.out) }],
          tip: function (i) { return '<div class="adm-pc-tip-total">Spent<b>' + robuxRaw(sg.data.out[i]) + '</b></div>'; } };
        drawPlatChart(spBox);
      }
    }

    if (keepBox) {
      if (!ready) { keepBox.innerHTML = anFig('Minimum balance', skel, '', '', '&nbsp;') + anFig('Free to DevEx', skel, '', '', '&nbsp;'); return; }
      // A month of spending: the highest of the past month, the past year's average
      // and the biggest full month in the spending history. It updates as Roblox's
      // totals refresh (every 5 minutes) and as history is recorded.
      var m = grxOut('Month'), y = grxOut('Year');
      var monthly = Math.max(m || 0, y ? y / 12 : 0, grxHistoryMonthMax(src));
      // Rounded up to the next 10,000 R$, so it always errs on the safe side.
      var keep = Math.ceil(monthly * GRX_KEEP_MONTHS / 10000) * 10000;
      var free = bal == null ? null : bal - keep, freeVal, freeSub;
      if (free == null) { freeVal = '–'; freeSub = 'Needs the group balance'; }
      else if (free < DEVEX_MIN_ROBUX) { freeVal = robuxRaw(0); freeSub = grxAud(0); }
      else { freeVal = robuxRaw(free); freeSub = grxAud(free) + ' · next DevEx ' + esc(grxNextDevex().toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })); }
      keepBox.innerHTML = anFig('Minimum balance', robuxRaw(keep), '', '', GRX_KEEP_MONTHS + ' months of estimated spending') +
        anFig('Free to DevEx', freeVal, '', '', freeSub);
    }
  }

  // The Analytics stat tile
  function robuxRevTile() {
    var d = robuxStats(RANGE_DAYS);
    if (!d) { robuxLoad(RANGE_DAYS); return statTile('Group Robux Revenue', '–', 'loading…', ''); }
    if (d.error) return statTile('Group Robux Revenue', '–', 'not available', '');
    return statTile('Group Robux Revenue', robuxRaw(d.total), '≈ ' + usd((Number(d.total) || 0) * DEVEX_USD_PER_ROBUX) + ' USD', pctDelta(Number(d.total) || 0, Number(d.prev_total) || 0));
  }
  // One point per UTC day, zeros included, so quiet days show as dips instead of being skipped.
  function robuxDailySeries(d, range) {
    var by = {};
    (d.daily || []).forEach(function (x) { by[x.d] = x; });
    var end = utcMidnight(0), start;
    if (range) start = utcMidnight(range);
    else {
      var f = d.first_sale ? new Date(d.first_sale) : utcMidnight(30);
      start = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()));
    }
    var out = [], guard = 0;
    for (var t = new Date(start); t <= end && guard < 1500; t = new Date(t.getTime() + 86400000), guard++) {
      var key = t.toISOString().slice(0, 10), x = by[key];
      var v = x ? Number(x.robux) || 0 : 0, n = x ? Number(x.sales) || 0 : 0;
      out.push({ label: fmtUtc(t), v: v, tip: robuxRaw(v) + ' · ' + n + (n === 1 ? ' sale' : ' sales') });
    }
    return out;
  }
  var mpProductDD = makeDropdown($('admMpProductDD'), { valueInput: $('admMpProduct'), placeholder: 'Product', searchable: true });
  var mpMarketDD = makeDropdown($('admMpMarketDD'), { valueInput: $('admMpMarket'), placeholder: 'Marketplace' });
  mpMarketDD.setOptions(MP_TASK_TARGETS.map(function (m) { return { value: m.key, label: m.label }; }), '');

  function renderMarketplaces() {
    if (!$('admMpTasks')) return;
    var prods = allProducts();
    mpProductDD.setOptions(prods.map(function (p) { return { value: p.dbId, label: p.title }; }), $('admMpProduct').value || '');

    var items = mpOpenItems();
    var live = prods.filter(function (p) { return p.visible; });
    function cover(key) {
      var r = { live: 0, upd: 0, none: 0, all: 0 };
      live.forEach(function (p) { if (!mpWanted(p, key)) return; r.all++; var st = mpStatus(p.dbId, key); if (st === 'live') r.live++; else if (st === 'needs_update') r.upd++; else r.none++; });
      return r;
    }
    // The platform tiles are the filter: click one to see only its tasks, click it again for all.
    $('admMpStats').innerHTML = MP_TASK_TARGETS.map(function (m) {
      var n = items.filter(function (i) { return i.mk === m.key; }).length;
      var c = m.key === 'site' || m.key === 'sitedev' ? null : cover(m.key);
      return '<button type="button" class="adm-kpi-cell adm-mp-stat mk-' + m.key + (MP_FILTER === m.key ? ' is-active' : '') + (MP_FILTER !== 'all' && MP_FILTER !== m.key ? ' is-dim' : '') + '" data-mp="' + m.key + '" aria-pressed="' + (MP_FILTER === m.key) + '">' +
        '<span class="adm-mp-stat-top">' + mpLogo(m.key) + esc(m.label) + '</span>' +
        '<span class="adm-mp-stat-num"><b>' + num(n) + '</b><em>' + (n ? (n === 1 ? 'task to do' : 'tasks to do') : 'all done') + '</em></span>' +
        (c ? '<span class="adm-mp-stat-bar" aria-hidden="true"><i style="width:' + (c.all ? c.live / c.all * 100 : 0).toFixed(1) + '%"></i></span>' +
          '<span class="adm-mp-stat-sub">' + num(c.live) + ' of ' + num(c.all) + ' live</span>' : '<span class="adm-mp-stat-sub">' + (m.key === 'sitedev' ? 'Bugs and reported issues' : 'Product tasks on our site') + '</span>') + '</button>';
    }).join('');
    var cov = $('admMpCoverage');
    if (cov) cov.innerHTML = live.length ? '<div class="adm-mp-cov">' + MARKETPLACES.map(function (m) {
      var c = cover(m.key), t = c.all || 1;
      function seg(v, cls, label) { return v ? '<i class="' + cls + '" style="flex:' + v + ' 1 0" title="' + esc(label + ': ' + num(v)) + '"></i>' : ''; }
      return '<div class="adm-mp-cov-row" style="--pf:' + pfVar(m.key) + '"><span class="adm-mp-cov-name">' + mpLogo(m.key) + esc(m.label) + '</span>' +
        '<span class="adm-mp-cov-val">' + sharePct(c.live / t * 100) + '</span>' +
        '<span class="adm-mp-cov-bar" role="img" aria-label="' + esc(m.label + ': ' + c.live + ' live, ' + c.upd + ' need an update, ' + c.none + ' not uploaded') + '">' + seg(c.live, 'is-live', 'Live') + seg(c.upd, 'is-upd', 'Needs update') + seg(c.none, 'is-none', 'Not uploaded') + '</span>' +
        '<span class="adm-mp-cov-sub">' + num(c.live) + ' live' + (c.upd ? ' · ' + num(c.upd) + ' to update' : '') + (c.none ? ' · ' + num(c.none) + ' not uploaded' : '') + '</span></div>';
    }).join('') + '</div><div class="adm-mp-cov-key" aria-hidden="true"><span><i class="is-live"></i>Live</span><span><i class="is-upd"></i>Needs update</span><span><i class="is-none"></i>Not uploaded</span></div>' : anEmpty('No live products yet.');

    // Task types for the filter: Upload, Update the listing, and each task typed by hand (one name).
    function kindKey(i) { return i.kind === 'task' ? 't:' + String(i.text || '').trim().toLowerCase() : i.kind; }
    var kinds = {}, kindOrder = [];
    items.forEach(function (i) { var k = kindKey(i); if (!kinds[k]) { kinds[k] = { label: i.kind === 'upload' ? 'Upload' : i.kind === 'update' ? 'Update the listing' : String(i.text || '').trim(), n: 0 }; kindOrder.push(k); } kinds[k].n++; });
    if (MP_KIND !== 'all' && !kinds[MP_KIND]) MP_KIND = 'all';
    mpKindDD.setOptions([{ value: 'all', label: 'Every task type' }].concat(kindOrder.map(function (k) { return { value: k, label: kinds[k].label + ' (' + kinds[k].n + ')' }; })), MP_KIND);
    mpPfDD.setOptions([{ value: 'all', label: 'Every marketplace' }].concat(MP_TASK_TARGETS.map(function (m) { return { value: m.key, label: m.label }; })), MP_FILTER);

    var q = MP_Q.trim().toLowerCase();
    var shown = items.filter(function (i) {
      return (MP_FILTER === 'all' || i.mk === MP_FILTER) && (MP_KIND === 'all' || kindKey(i) === MP_KIND) &&
        (!q || i.product.title.toLowerCase().indexOf(q) >= 0 || String(i.text || '').toLowerCase().indexOf(q) >= 0);
    });
    var showing = $('admMpShowing'); if (showing) showing.textContent = plural(shown.length, 'task');
    var groups = {}, order = [];
    shown.forEach(function (i) {
      if (!groups[i.product.dbId]) { groups[i.product.dbId] = { product: i.product, rows: [] }; order.push(i.product.dbId); }
      groups[i.product.dbId].rows.push(i);
    });
    order.sort(function (a, b) { return groups[a].product.title.localeCompare(groups[b].product.title); });
    // One row per task (the same task on several marketplaces shares a row), a chip per marketplace.
    var KIND_ORDER = { upload: 0, update: 1, task: 2 };
    $('admMpTasks').innerHTML = '<ul class="adm-mp-flat">' + order.map(function (id) {
      var g = groups[id], p = g.product, rows = {}, rowOrder = [];
      g.rows.forEach(function (r) {
        var k = r.kind + '|' + (r.kind === 'task' ? r.text.trim().toLowerCase() : '');
        if (!rows[k]) { rows[k] = { kind: r.kind, text: r.kind === 'upload' ? 'Upload' : r.kind === 'update' ? 'Update the listing' : r.text, items: [] }; rowOrder.push(k); }
        rows[k].items.push(r);
      });
      rowOrder.sort(function (a, b) { return KIND_ORDER[rows[a].kind] - KIND_ORDER[rows[b].kind]; });
      var mks = {}; g.rows.forEach(function (r) { mks[r.mk] = 1; });
      var thumb = '<span class="adm-mp-thumb"' + (p.image ? ' style="background-image:url(\'' + esc(cssUrl(p.image)) + '\')"' : '') + '></span>';
      return rowOrder.map(function (k) {
          var row = rows[k];
          // The same task more than once on a marketplace is one chip with a count.
          var byMk = {}, mkOrder = [];
          row.items.forEach(function (r) { if (!byMk[r.mk]) { byMk[r.mk] = []; mkOrder.push(r.mk); } byMk[r.mk].push(r); });
          var chips = mkOrder.map(function (mk) {
            var list = byMk[mk], ids = list.map(function (r) { return r.taskId; }).filter(Boolean);
            return '<button type="button" class="adm-mp-chipbtn mk-' + mk + '" data-act="done" data-pid="' + esc(p.dbId) + '" data-mk="' + mk + '" data-kind="' + row.kind + '"' + (ids.length ? ' data-task="' + esc(ids.join(',')) + '"' : '') +
              ' title="' + esc(mpLabel(mk) + (list.length > 1 ? ' (' + list.length + ')' : '') + ': mark done') + '" aria-label="' + esc('Mark done on ' + mpLabel(mk)) + '">' + mpLogo(mk) + (list.length > 1 ? '<b class="adm-mp-x">' + list.length + '</b>' : '') + '<svg class="adm-mp-chk" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' + '</button>';
          }).join('');
          return '<li class="adm-mp-item adm-mp-row" data-kind="' + row.kind + '" data-pid="' + esc(p.dbId) + '">' + thumb +
            '<span class="adm-mp-main"><b title="' + esc(p.title) + '">' + esc(p.title) + '</b><span class="adm-mp-what">' + esc(row.text) + '</span></span>' +
            '<span class="adm-mp-chips">' + chips + '</span>' +
            '<span class="adm-mp-rowact">' + (mkOrder.length > 1 ? '<button type="button" class="adm-mp-done" data-act="done-row" title="Mark done everywhere">All done</button>' : '') +
            (row.kind === 'task' ? '<button type="button" class="adm-mp-del" data-act="delete-row" title="Delete task" aria-label="Delete task">' + ADM_ICON_TRASH + '</button>' : '') + '</span></li>';
        }).join('');
    }).join('') + '</ul>';
    if (!order.length) $('admMpTasks').innerHTML = '<p class="adm-empty adm-mp-empty">' + (q || MP_KIND !== 'all' ? 'No tasks match.' : 'Everything is up to date' + (MP_FILTER === 'all' ? ' on every marketplace.' : ' on ' + esc(mpLabel(MP_FILTER)) + '.')) + '</p>';

    var mxBody = $('admMpMatrix');
    if (mxBody) mxBody.innerHTML = prods.map(function (p) {
      return '<tr><td>' + esc(p.title) + (p.visible ? '' : ' <span class="adm-sub">Private</span>') + '</td>' + MARKETPLACES.map(function (m) {
        var st = mpStatus(p.dbId, m.key);
        var cls = st === 'live' ? 'ok' : st === 'needs_update' ? 'warn' : '';
        var txt = st === 'live' ? 'Live' : st === 'needs_update' ? 'Needs update' : 'Not uploaded';
        return '<td><button type="button" class="dt-badge ' + cls + ' adm-mp-chip" data-pid="' + esc(p.dbId) + '" data-mk="' + m.key + '" data-st="' + st + '">' + txt + '</button></td>';
      }).join('') + '</tr>';
    }).join('') || '<tr><td colspan="5" class="adm-empty">No products yet.</td></tr>';
  }

  var mpAddToggle = $('admMpAddToggle');
  if (mpAddToggle) mpAddToggle.addEventListener('click', function () {
    var box = $('admMpAddBox'), open = box.hidden;
    box.hidden = !open; mpAddToggle.setAttribute('aria-expanded', String(open));
    mpAddToggle.textContent = open ? 'Close' : '+ Add task';
  });
  var mpTasksBox = $('admMpTasks');
  if (mpTasksBox) mpTasksBox.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]'); if (!btn || !can('admin')) return;
    var act = btn.getAttribute('data-act'), row = btn.closest('.adm-mp-row'); if (!row) return;
    // A chip is that one marketplace; All done and Delete take every chip in the row.
    var chips = act === 'done' ? [btn] : Array.prototype.slice.call(row.querySelectorAll('.adm-mp-chipbtn'));
    if (!chips.length) return;
    var pid = row.getAttribute('data-pid'), kind = row.getAttribute('data-kind');
    var p = allProducts().filter(function (x) { return x.dbId === pid; })[0];
    var title = p ? p.title : 'a product';
    var what = (row.querySelector('.adm-mp-what') || {}).textContent || 'task';
    var mks = chips.map(function (c) { return c.getAttribute('data-mk'); });
    var names = mks.map(mpLabel), where = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    var isDelete = act === 'delete-row';
    var question = isDelete ? 'Delete "' + what + '" for ' + title + ' on ' + where + '?'
      : 'Mark "' + what + '" done on ' + where + ' for ' + title + '? It will be logged under your name.';
    var lock = [btn].concat(chips); lock.forEach(function (b) { b.disabled = true; });
    dialogConfirm(question, { title: isDelete ? 'Delete task' : 'Complete task', acceptLabel: isDelete ? 'Delete' : 'Mark done' }).then(function (ok) {
      if (!ok) { lock.forEach(function (b) { b.disabled = false; }); return; }
      var ids = [];
      chips.forEach(function (c) { String(c.getAttribute('data-task') || '').split(',').forEach(function (id) { if (id) ids.push(id); }); });
      var op;
      if (isDelete) op = window.coldSupabase.from('marketplace_tasks').delete().in('id', ids);
      else if (kind === 'task') op = window.coldSupabase.from('marketplace_tasks').update({ done: true, done_at: new Date().toISOString(), done_by: ADMIN.id, done_by_name: currentRole().name }).in('id', ids);
      else op = mpSaveListings(pid, mks.map(function (k) { return { key: k, status: 'live' }; }));
      return Promise.resolve(op).then(function (res) {
        if (res && res.error) { admToast('Could not update the task', false); lock.forEach(function (b) { b.disabled = false; }); return; }
        logAudit('Marketplaces: ' + (isDelete ? 'deleted "' + what + '"' : 'marked "' + what + '" done') + ' on ' + where + ' for "' + title + '"');
        return refreshMarketplaces();
      });
    });
  });

  var mpStatsBox = $('admMpStats');
  if (mpStatsBox) mpStatsBox.addEventListener('click', function (e) {
    var b = e.target.closest('[data-mp]'); if (!b) return;
    var k = b.getAttribute('data-mp');
    MP_FILTER = MP_FILTER === k ? 'all' : k; renderMarketplaces();
  });
  var mpShowAll = $('admMpShowAll');
  var mpPfDD = makeDropdown($('admMpPfDD'), { placeholder: 'Every marketplace', onChange: function (v) { MP_FILTER = v || 'all'; renderMarketplaces(); } });
  var mpKindDD = makeDropdown($('admMpKindDD'), { placeholder: 'Every task type', onChange: function (v) { MP_KIND = v || 'all'; renderMarketplaces(); } });
  var mpSearch = $('admMpSearch');
  if (mpSearch) mpSearch.addEventListener('input', function () { MP_Q = mpSearch.value; renderMarketplaces(); });

  var mpMatrixBox = $('admMpMatrix');
  if (mpMatrixBox) mpMatrixBox.addEventListener('click', function (e) {
    var b = e.target.closest('.adm-mp-chip'); if (!b || !can('admin')) return;
    var next = { pending: 'live', live: 'needs_update', needs_update: 'pending' }[b.getAttribute('data-st')] || 'pending';
    mpSaveListings(b.getAttribute('data-pid'), [{ key: b.getAttribute('data-mk'), status: next }]);
  });

  var mpAddForm = $('admMpAddForm');
  if (mpAddForm) mpAddForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var pid = $('admMpProduct').value, mk = $('admMpMarket').value, title = $('admMpTaskTitle').value.trim();
    var msg = $('admMpMsg');
    // Site development work is not about one product.
    if (mk === 'sitedev') pid = '';
    if ((!pid && mk !== 'sitedev') || !mk || !title) { if (msg) msg.textContent = mk === 'sitedev' || !mk ? 'Pick where it goes and write the task.' : 'Pick a product, a marketplace, and write the task.'; return; }
    var p = allProducts().filter(function (x) { return x.dbId === pid; })[0];
    if (msg) msg.textContent = 'Adding…';
    window.coldSupabase.from('marketplace_tasks').insert({ product_id: pid || null, marketplace: mk, title: title, created_by: ADMIN.id }).then(function (res) {
      if (res.error) { if (msg) msg.textContent = 'Could not add the task.'; return; }
      if (msg) msg.textContent = '';
      $('admMpTaskTitle').value = '';
      admToast('Task added', true);
      logAudit('Marketplaces: added task "' + title + '" on ' + mpLabel(mk) + (mk === 'sitedev' ? '' : ' for "' + (p ? p.title : pid) + '"'));
      return refreshMarketplaces();
    });
  });

  /* ================================================================
     ORDERS PANEL
     ================================================================ */
  // Orders, redesigned 2026-11-23: every sale from every platform in one list.
  // Platform filter (Global by default) with each platform's own logo and
  // count, search, and a summary of what is showing. No status column: a
  // refunded, revoked or gifted order says so under its amount. Website orders
  // keep their row menu (view / complete / refund / revoke) and open the
  // detail page on click; other platforms are read-only rows.
  var ORDER_CHANNEL = 'all', ORDERS_SHOWN = 100, ORDER_ROWS = [];
  // Owner's order: Global, coldd.dev, BuiltByBit, ClearlyDev, Creator Store, Parcel, Payhip.
  var ORDER_TABS = [{ key: 'all', label: 'Global' }].concat(['site', 'builtbybit', 'clearlydev', 'creatorstore', 'parcel', 'payhip'].map(function (k) { return HOME_PLATFORMS.filter(function (p) { return p.key === k; })[0]; }));
  function orderTabMark(key) {
    if (key === 'all') return '<span class="adm-pf-logo adm-pf-globe">' + mpLogo('site') + '</span>';
    return pfMark(key);
  }
  // One normalised row per order: { kind, pf, t, id, title, buyer, search, status, amount, thumb, src }
  // A row with no picture of its own borrows one: the matching coldd.dev
  // product's image, else the matching BuiltByBit listing cover.
  function orderThumb(direct, id, title) {
    if (direct) return direct;
    var p = matchProduct(id, title);
    if (p && p.image) return window.imgUrl(p.image);
    return bbbCoverFor(title) || '';
  }
  // Multi-product orders become one row per product. ClearlyDev and Payhip
  // only give the order total with the product names comma-joined, and some
  // names hold a comma of their own ("Gold Coast Airport, Australia"), so the
  // names are split back into exactly as many products as the order holds,
  // preferring names we know. Each product then takes its own price on that
  // platform (its nearest single-product sale there); whatever is left of the
  // total is shared by the products without one, weighted by their price
  // elsewhere (other platforms, the BuiltByBit listing, our product database's
  // regular price), else evenly. Our database price alone is not used as is:
  // coldd.dev prices are often discounted and differ from the marketplaces.
  var ORDER_NAMES = null;
  function orderNameIndex() {
    var prods = allProducts(), res = BBB.resources || [];
    if (ORDER_NAMES && ORDER_NAMES.a === PSALES && ORDER_NAMES.b === BBB.resources && ORDER_NAMES.c === prods && ORDER_NAMES.d === BBB.purchases) return ORDER_NAMES;
    var known = {}, byPf = {}, anyP = {}, any = {}, bbbList = {};
    Object.keys(NAME_ALIAS).forEach(function (k) { known[k] = true; });
    prods.forEach(function (p) { known[bbbNorm(p.title)] = true; });
    res.forEach(function (r) {
      var k = bbbNorm(r.title); known[k] = true;
      var v = Number(r.final_price) || Number(r.list_price) || 0;
      if (v > 0 && !bbbList[k]) bbbList[k] = v;
    });
    function single(pf, k, t, v) { (byPf[pf + '|' + k] = byPf[pf + '|' + k] || []).push([t, v]); (anyP[k] = anyP[k] || []).push(v); }
    PSALES.forEach(function (s) {
      if ((s.qty || 1) !== 1 || !s.name) return;
      var k = bbbNorm(s.name); known[k] = true;
      if (s.currency !== 'ROBUX' && s.usd > 0 && s.status !== 'refunded') single(s.platform, k, s.t, s.usd);
    });
    if (BBB.purchases && res.length) {
      var titles = {};
      res.forEach(function (r) { titles[String(r.resource_id)] = bbbNorm(r.title); });
      BBB.purchases.forEach(function (p) { var k = titles[String(p.resource_id)]; if (k && bbbIsUsd(p) && p.price > 0) single('builtbybit', k, Date.parse(p.purchased_at), p.price); });
    }
    Object.keys(byPf).forEach(function (k) { byPf[k].sort(function (x, y) { return x[0] - y[0]; }); });
    Object.keys(anyP).forEach(function (k) { var a = anyP[k].sort(function (x, y) { return x - y; }); any[k] = a[a.length >> 1]; });
    return (ORDER_NAMES = { a: PSALES, b: BBB.resources, c: prods, d: BBB.purchases, known: known, byPf: byPf, any: any, bbbList: bbbList });
  }
  // The product's price on that platform at that time: its last single sale
  // there on or before t, else its first one after.
  function pfPriceAt(idx, pf, k, t) {
    var a = idx.byPf[pf + '|' + k]; if (!a || !a.length) return 0;
    var lo = 0, hi = a.length - 1, at = -1;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (a[mid][0] <= t) { at = mid; lo = mid + 1; } else hi = mid - 1; }
    return a[at < 0 ? 0 : at][1];
  }
  // US$ for each product of a multi-product sale; always adds up to the total.
  function splitAmounts(names, pf, t, total) {
    var idx = orderNameIndex();
    function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
    function fill(a) { var k = a.filter(function (x) { return x > 0; }), avg = k.length ? sum(k) / k.length : 1; return a.map(function (x) { return x > 0 ? x : avg; }); }
    var own = names.map(function (nm) { return pfPriceAt(idx, pf, bbbNorm(nm), t); });
    var guess = names.map(function (nm) {
      var k = bbbNorm(nm); if (idx.any[k]) return idx.any[k]; if (idx.bbbList[k]) return idx.bbbList[k];
      var p = matchProduct(null, nm); return p ? (p.wasPrice > p.priceNum ? p.wasPrice : p.priceNum) || 0 : 0;
    });
    var K = sum(own), miss = [];
    own.forEach(function (v, i) { if (!v) miss.push(i); });
    if (!miss.length) {
      if (Math.abs(K - total) < 0.015) return own;
      return own.map(function (v) { return total * v / K; });
    }
    var rem = total - K;
    if (rem > 0.005 * miss.length) {
      var w = fill(miss.map(function (i) { return guess[i]; })), ws = sum(w);
      return names.map(function (_, i) { var m = miss.indexOf(i); return m < 0 ? own[i] : rem * w[m] / ws; });
    }
    // Their own prices already cover the total (bought at a discount): share it by every price we have.
    var all = fill(names.map(function (_, i) { return own[i] || guess[i]; })), as = sum(all);
    return all.map(function (v) { return total * v / as; });
  }
  function splitOrderNames(name, qty) {
    var parts = String(name || '').split(', ').filter(Boolean), k = parts.length;
    if (!(qty > 1) || k <= 1) return [name];
    if (qty >= k) return parts;
    var known = orderNameIndex().known, best = [], from = [], i, g, j;
    function isKnown(a, b) { return known[bbbNorm(parts.slice(a, b).join(', '))] ? 1 : 0; }
    for (i = 0; i <= k; i++) { best.push([]); from.push([]); }
    best[0][0] = 0;
    // best[i][g]: the most known names when the first i parts make g products.
    for (i = 1; i <= k; i++) for (g = 1; g <= Math.min(i, qty); g++) for (j = g - 1; j < i; j++) {
      if (best[j][g - 1] == null) continue;
      var v = best[j][g - 1] + isKnown(j, i);
      if (best[i][g] == null || v > best[i][g]) { best[i][g] = v; from[i][g] = j; }
    }
    var out = [], at = k;
    for (g = qty; g > 0; g--) { var st = from[at][g]; out.unshift(parts.slice(st, at).join(', ')); at = st; }
    return out;
  }
  // Each product's share of an order total, from its usual price (coldd.dev orders).
  function orderShares(prices) {
    var known = prices.filter(function (x) { return x > 0; });
    var avg = known.length ? known.reduce(function (a, b) { return a + b; }, 0) / known.length : 1;
    var w = prices.map(function (x) { return x > 0 ? x : avg; });
    var sum = w.reduce(function (a, b) { return a + b; }, 0) || 1;
    return w.map(function (x) { return x / sum; });
  }
  // A sale's products with the platform's own price for each (raw.items, saved from
  // ClearlyDev order emails), when every one has a price; else null.
  function pricedItems(a) {
    if (!Array.isArray(a) || a.length < 2) return null;
    var out = a.map(function (i) { return { name: untagName(i && i.name), amount: Number(i && i.amount) || 0 }; });
    return out.every(function (i) { return i.name && i.amount > 0; }) ? out : null;
  }
  // The products of a sale: its priced items when it has them, else split from its name.
  function saleNames(s, fallback) {
    if (s.items) return s.items.map(function (i) { return i.name; });
    return splitOrderNames(fallback == null ? s.name : (s.name || fallback), s.qty || 1);
  }
  // Each product's share (adding up to 1) of a multi-product marketplace sale: by the
  // platform's own prices when the sale has them, else estimated (splitAmounts).
  function saleShares(s, names) {
    if (names.length < 2) return [1];
    if (s.items && s.items.length === names.length) {
      var tot = s.items.reduce(function (a, i) { return a + i.amount; }, 0);
      return s.items.map(function (i) { return i.amount / tot; });
    }
    if (!(s.usd > 0)) return names.map(function () { return 1 / names.length; });
    return splitAmounts(names, s.platform, s.t, s.usd).map(function (v) { return v / s.usd; });
  }
  // One order ID per sale, whatever the platform calls it: BuiltByBit's TBX
  // transaction, ClearlyDev's and Payhip's own order number, ours on coldd.dev.
  // Creator Store and Parcel have none we keep, so they get a
  // short one of ours, made from the sale's stored key so it never changes.
  function ownOrderId(prefix, key) {
    key = String(key || '');
    function h(seed) { var x = seed >>> 0; for (var i = 0; i < key.length; i++) { x ^= key.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x; }
    return prefix + ('00000' + h(2166136261).toString(36)).slice(-5).toUpperCase() + ('0000' + h(0x9747b28c).toString(36)).slice(-4).toUpperCase();
  }
  function saleOrderId(kind, src) {
    if (kind === 'site') return src.id;
    if (kind === 'bbb') return src.external_tid || ('BBB-' + src.purchase_id);
    if (src.platform === 'creatorstore') return ownOrderId('CS-', src.ext || src.id);
    if (src.platform === 'parcel') return ownOrderId('PC-', src.ext || src.id);
    if (src.platform === 'clearlydev') return '#' + String(src.ext || src.id).replace(/^#/, '');
    return String(src.ext || src.id);
  }
  var ORDER_ROWS_ALL = null;
  function allOrderRows() {
    var prods = allProducts(), C = ORDER_ROWS_ALL;
    if (C && C.a === ORDERS && C.b === BBB.purchases && C.c === BBB.resources && C.d === PSALES && C.e === prods && C.f === NAME_ALIAS && C.g === FX_KEYS && C.h === BBB_LINK) return C.rows;
    var rows = buildOrderRows();
    ORDER_ROWS_ALL = { a: ORDERS, b: BBB.purchases, c: BBB.resources, d: PSALES, e: prods, f: NAME_ALIAS, g: FX_KEYS, h: BBB_LINK, rows: rows };
    return rows;
  }
  function buildOrderRows() {
    var out = [];
    ORDERS.forEach(function (o) {
      if (o.status === 'failed') return;
      var robux = o.currency === 'robux', pt = Date.parse(o.paidAt || o.date);
      var items = o.items && o.items.length > 1 ? o.items : [{ slug: o.productId, title: o.title, whole: true }];
      var shares = items.length > 1 ? orderShares(items.map(function (it) { var p = findProduct(it.slug); return p && p.priceNum > 0 ? p.priceNum : 0; })) : [1];
      items.forEach(function (it, j) {
        var usd = robux ? null : (Number(o.total) || 0) * shares[j];
        var p = it.whole ? null : findProduct(it.slug);
        out.push({
          key: 'site:' + o.id + ':' + j, kind: 'site', pf: 'site', t: Date.parse(o.date), id: o.id, title: it.title || o.title, buyer: o.userName,
          search: [o.userEmail, robux ? 'Robux' : paymentMethodLabel(o), o.couponCode].join(' '),
          status: o.source === 'granted' ? 'gifted' : o.status, test: o.isTest, gift: !!o.purchasedByUserId,
          amount: robux ? robuxRaw((Number(o.totalRobux) || 0) * shares[j]) : fmtA(usdToAudAt(usd, pt)), usd: usd, rbxNet: robux ? rbxNet(Number(o.totalRobux) || 0) * shares[j] : null,
          thumb: it.whole ? orderThumb(o.image ? window.imgUrl(o.image) : '', o.productId, o.title) : orderThumb(p && p.image ? window.imgUrl(p.image) : '', it.slug, it.title),
          slug: it.slug, src: o
        });
      });
    });
    if (BBB.configured) {
      var titles = bbbResourceTitleById(), covers = {};
      BBB.resources.forEach(function (r) { if (r.cover_image_url) covers[String(r.resource_id)] = r.cover_image_url; });
      BBB.purchases.forEach(function (p) {
        var usdP = bbbIsUsd(p), title = bbbTitle(p, titles);
        out.push({
          key: 'bbb:' + p.purchase_id, kind: 'bbb', pf: 'builtbybit', t: Date.parse(p.purchased_at), id: saleOrderId('bbb', p), title: saleDisplayName(null, title), buyer: p.buyer_name || '',
          search: bbbMethodName(p.gateway) + ' ' + p.purchase_id + ' ' + title,
          status: 'completed', amount: usdP ? fmtA(usdToAudAt(p.price, Date.parse(p.purchased_at))) : (p.price + ' ' + String(p.currency || '').toUpperCase()),
          usd: usdP ? p.price : null,
          thumb: orderThumb(covers[String(p.resource_id)] || '', null, title), src: p
        });
      });
    }
    PSALES.forEach(function (s) {
      var robux = s.currency === 'ROBUX';
      var names = saleNames(s, 'Order');
      var shares = saleShares(s, names);
      names.forEach(function (raw, j) {
        var usd = robux ? null : s.usd * shares[j], nm = canonName(raw, usd);
        out.push({
          key: 'ps:' + s.id + ':' + j, kind: 'ps', pf: s.platform, t: s.t, id: saleOrderId('ps', s), title: saleDisplayName(names.length > 1 ? null : s.productId, nm), buyer: s.buyer || '', search: s.name || '', single: names.length === 1,
          status: s.status === 'refunded' ? 'refunded' : s.status === 'pending' ? 'pending' : 'completed',
          amount: robux ? robuxRaw(s.amount * shares[j]) : fmtA(usdToAudAt(usd, s.t)), usd: usd, rbxNet: robux ? psRbx(s) * shares[j] : null,
          thumb: orderThumb('', names.length > 1 ? null : s.productId, nm), src: s
        });
      });
    });
    out.sort(function (a, b) { return b.t - a.t; });
    return out;
  }
  var ORDER_STATUS_LABEL = { completed: ['Completed', 'ok'], pending: ['Pending', 'warn'], refunded: ['Refunded', 'err'], revoked: ['Revoked', 'err'], gifted: ['Gifted', 'info'] };
  // Under the A$: the US$ the buyer paid, and a refunded/revoked/gifted note.
  function orderAmtSub(r, flag) {
    var bits = [];
    if (r.usd != null && isFinite(r.usd)) bits.push('US$' + r.usd.toFixed(2));
    // A Robux sale: what is left after Roblox's 30% cut.
    if (r.rbxNet != null && isFinite(r.rbxNet)) bits.push(robuxRaw(r.rbxNet) + ' after tax');
    if (flag) bits.push(flag);
    return bits.length ? '<small>' + bits.join(' · ') + '</small>' : '';
  }
  // Where a product name goes: the coldd.dev product editor when the order
  // matches one of our products, else the listing on the platform it sold on.
  function orderProdLink(r, bbbUrls) {
    var src = r.src || {};
    var p = matchProduct(r.slug || (r.kind === 'site' || (r.kind === 'ps' && r.single) ? src.productId : null), r.title);
    if (p && p.id) return { href: '/admin/products/' + encodeURIComponent(p.id) + '/', pid: p.id };
    if (r.kind === 'bbb' && bbbUrls[String(src.resource_id)]) return { href: bbbUrls[String(src.resource_id)] };
    if (r.pf === 'creatorstore' && r.single && /^\d+$/.test(String(src.productId || ''))) return { href: 'https://create.roblox.com/store/asset/' + src.productId };
    return null;
  }
  document.addEventListener('click', function (e) {
    var cb = e.target.closest('#admOrderChannel [data-ch]');
    if (cb) { ORDER_CHANNEL = cb.getAttribute('data-ch'); ORDERS_SHOWN = 100; renderOrders(); return; }
    if (e.target.closest('#admOrdersMore')) { ORDERS_SHOWN += 100; renderOrders(); }
  });
  // Orders that arrived while the page is open: key -> when they arrived. They
  // slide in at the top and glow for a few seconds; a redraw inside that window
  // resumes the animation where it was (negative animation-delay) instead of
  // replaying it. Only recent sales count (an old backfill never animates).
  // ORDER_WAIT: arrived while the tab was hidden; they slide in once it is shown.
  var ORDER_SEEN = null, ORDER_SEEN_SRC = null, ORDER_NEW = {}, ORDER_WAIT = {};
  var ORDER_NEW_MS = 6000;
  function markNewOrders(all) {
    if (all === ORDER_SEEN_SRC) return;
    var now = Date.now();
    if (ORDER_SEEN) {
      var fresh = all.filter(function (r) { return !ORDER_SEEN[r.key] && r.status !== 'pending' && r.t > now - 3 * DAY_MS; });
      if (fresh.length && fresh.length <= 25) fresh.forEach(function (r) { if (document.hidden) ORDER_WAIT[r.key] = 1; else ORDER_NEW[r.key] = now; });
    }
    ORDER_SEEN = {};
    all.forEach(function (r) { ORDER_SEEN[r.key] = 1; });
    ORDER_SEEN_SRC = all;
    Object.keys(ORDER_NEW).forEach(function (k) { if (now - ORDER_NEW[k] > ORDER_NEW_MS) delete ORDER_NEW[k]; });
  }
  function renderOrders() {
    var body = $('admOrdersBody');
    if (!body) return;
    if (!salesReady()) {
      var tb = $('admOrderChannel');
      if (tb && !tb.children.length) tb.innerHTML = ORDER_TABS.map(function (p) {
        return '<button type="button" role="tab" aria-selected="' + (ORDER_CHANNEL === p.key) + '" class="adm-pf-tab' + (ORDER_CHANNEL === p.key ? ' active' : '') + '" data-ch="' + p.key + '" style="--pf:' + (p.key === 'all' ? 'var(--fg-2)' : pfVar(p.key)) + '">' +
          orderTabMark(p.key) + '<span>' + esc(p.label) + '</span></button>';
      }).join('');
      var sm = $('admOrderSum'); if (sm) sm.textContent = '';
      var skel = '<div class="adm-or-row is-skel" aria-hidden="true"><span class="adm-or-prod"><span class="adm-or-thumb adm-skel"></span><span class="adm-skel adm-skel-txt"></span></span>' +
        '<span class="adm-or-pf"><span class="adm-skel adm-skel-sm"></span></span><span class="adm-or-buyer"><span class="adm-skel adm-skel-sm"></span></span>' +
        '<span class="adm-or-date"><span class="adm-skel adm-skel-sm"></span></span><span class="adm-or-amt"><span class="adm-skel adm-skel-amt"></span></span><span></span></div>';
      body.innerHTML = '<span class="sr-only">Loading orders</span>' + new Array(9).join(skel);
      return;
    }
    var q = (($('admOrderSearch') || {}).value || '').trim().toLowerCase();
    var all = allOrderRows();
    markNewOrders(all);
    // Pending website checkouts were opened and never paid: never listed.
    var visible = all.filter(function (r) { return r.status !== 'pending'; });
    var counts = {};
    visible.forEach(function (r) { counts[r.pf] = (counts[r.pf] || 0) + 1; });
    var tabs = $('admOrderChannel');
    if (tabs) tabs.innerHTML = ORDER_TABS.map(function (p) {
      var on = ORDER_CHANNEL === p.key;
      return '<button type="button" role="tab" aria-selected="' + on + '" class="adm-pf-tab' + (on ? ' active' : '') + '" data-ch="' + p.key + '" style="--pf:' + (p.key === 'all' ? 'var(--fg-2)' : pfVar(p.key)) + '">' +
        orderTabMark(p.key) + '<span>' + esc(p.label) + '</span></button>';
    }).join('');
    var rows = visible.filter(function (r) {
      if (ORDER_CHANNEL !== 'all' && r.pf !== ORDER_CHANNEL) return false;
      if (!q) return true;
      if (!r.hay) r.hay = [r.id, r.title, r.buyer, r.search, (HOME_PLATFORMS.filter(function (p) { return p.key === r.pf; })[0] || {}).label || '', r.status].join(' ').toLowerCase();
      return r.hay.indexOf(q) >= 0;
    });
    var sum = $('admOrderSum');
    if (sum) sum.textContent = plural(rows.length, 'order');
    var shown = rows.slice(0, ORDERS_SHOWN);
    if (!shown.length) { body.innerHTML = '<p class="adm-empty">No orders match.</p>'; return; }
    ORDER_ROWS = shown;
    var bbbUrls = {};
    if (BBB.configured) BBB.resources.forEach(function (x) { if (x.url) bbbUrls[String(x.resource_id)] = x.url; });
    body.innerHTML = shown.map(function (r, k) {
      var flag = r.status === 'refunded' ? 'Refunded' : r.status === 'revoked' ? 'Revoked' : r.status === 'gifted' ? 'Gifted' : r.test ? 'Test order' : r.gift ? 'Gift' : '';
      var voided = r.status === 'refunded' || r.status === 'revoked';
      var lk = orderProdLink(r, bbbUrls);
      var label = (HOME_PLATFORMS.filter(function (p) { return p.key === r.pf; })[0] || {}).label || r.pf;
      var thumb = r.thumb
        ? '<span class="adm-or-thumb" style="background-image:url(\'' + esc(cssUrl(r.thumb)) + '\')"></span>'
        : '<span class="adm-or-thumb is-logo">' + pfMark(r.pf) + '</span>';
      var d = new Date(r.t);
      var prod = thumb + '<span class="adm-or-title" title="' + esc(r.title) + '">' + esc(r.title) + '</span>';
      prod = lk
        ? '<a class="adm-or-prod adm-or-plink" href="' + esc(lk.href) + '"' + (lk.pid ? ' data-pid="' + esc(lk.pid) + '"' : ' target="_blank" rel="noopener"') + '>' + prod + '</a>'
        : '<span class="adm-or-prod">' + prod + '</span>';
      var since = ORDER_NEW[r.key] ? Date.now() - ORDER_NEW[r.key] : -1;
      var isNew = since >= 0 && since < ORDER_NEW_MS;
      return '<div class="adm-or-row is-link' + (voided ? ' is-void' : '') + (isNew ? ' is-new' : '') + '"' + (isNew && since > 50 ? ' style="animation-delay:-' + since + 'ms"' : '') + ' data-k="' + k + '" tabindex="0" role="button" aria-label="' + esc((isNew ? 'New order: ' : '') + r.title + ', ' + label) + '">' +
        prod +
        '<span class="adm-or-pf" style="--pf:' + pfVar(r.pf) + '">' + pfMark(r.pf) + '<span>' + esc(label) + '</span></span>' +
        '<span class="adm-or-buyer">' + (r.buyer ? esc(r.buyer) : '<span class="adm-sub">–</span>') + '</span>' +
        '<span class="adm-or-date"><span>' + esc(fmtDate(d)) + '</span><small>' + (r.src && r.src.dateOnly ? 'time unknown' : esc(d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }))) + '</small></span>' +
        '<span class="adm-or-amt">' + r.amount + orderAmtSub(r, flag) + '</span>' +
        '<span class="adm-or-act"><button type="button" class="adm-or-info" aria-label="Order info" title="Order info">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button></span>' +
      '</div>';
    }).join('') + (rows.length > shown.length ? '<div class="adm-or-more"><button type="button" class="btn btn-ghost adm-btn-sm" id="admOrdersMore">Show 100 more (' + num(rows.length - shown.length) + ' left)</button></div>' : '');
  }
  // Website rows open their detail page; every other row, and the ⋮ on any
  // row, opens the order info popup.
  (function () {
    var body = $('admOrdersBody');
    if (!body) return;
    function act(row, info) {
      var r = ORDER_ROWS[+row.getAttribute('data-k')]; if (!r) return;
      if (r.kind === 'site' && !info) { viewOrderId = r.id; showPanel('order-detail', { extra: r.id }); return; }
      openOrderInfo(r);
    }
    body.addEventListener('click', function (e) {
      var pl = e.target.closest('.adm-or-plink');
      if (pl) {
        var pid = pl.getAttribute('data-pid');
        if (pid && !(e.ctrlKey || e.metaKey || e.shiftKey || e.button)) { e.preventDefault(); openProductEdit(pid); }
        return;
      }
      var row = e.target.closest('.adm-or-row[data-k]');
      if (row) act(row, !!e.target.closest('.adm-or-info'));
    });
    body.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.target.closest('.adm-or-plink')) return;
      var row = e.target.closest('.adm-or-row[data-k]');
      if (row) { e.preventDefault(); act(row, !!e.target.closest('.adm-or-info')); }
    });
  })();
  // Live sales: every 5 seconds one tiny call (admin_sales_pulse) says whether
  // website orders, marketplace sales or BuiltByBit purchases changed, and only
  // a changed source is re-read. The servers bring sales in every 1-2 minutes
  // (ClearlyDev email, Creator Store and BuiltByBit each every minute).
  // In a background tab it keeps going every 20 seconds, so the page is current the
  // moment you look; the tab title counts the sales that came in meanwhile.
  var PULSE = null, PULSE_BUSY = false, PULSE_AT = 0, PULSE_UNSEEN = 0, PULSE_TITLE = document.title;
  // Sales in a pulse: rows on each platform plus paid website orders.
  function pulseSales(d) {
    if (!d) return 0;
    var n = 0;
    ['p', 'b', 'r'].forEach(function (k) { n += parseInt(String(d[k] || '0'), 10) || 0; });
    String(d.o || '').split('|')[1] && String(d.o).split('|')[1].split(',').forEach(function (x) {
      var kv = x.split('='); if (kv[0] === 'paid' || kv[0] === 'completed') n += Number(kv[1]) || 0;
    });
    return n;
  }
  function pulseTitle() {
    if (!document.hidden) PULSE_UNSEEN = 0;
    document.title = (PULSE_UNSEEN > 0 ? '(' + PULSE_UNSEEN + ') ' : '') + PULSE_TITLE;
  }
  function salesPulse() {
    if (PULSE_BUSY || !window.coldSupabase) return;
    if (document.hidden && Date.now() - PULSE_AT < 20000) return;
    PULSE_AT = Date.now();
    if (curPanel !== 'orders' && curPanel !== 'analytics' && curPanel !== 'home') return;
    PULSE_BUSY = true;
    window.coldSupabase.rpc('admin_sales_pulse').then(function (r) {
      PULSE_BUSY = false;
      if (r.error || !r.data) return;
      var d = r.data, was = PULSE;
      PULSE = d;
      if (!was) return;
      if (document.hidden) { var more = pulseSales(d) - pulseSales(was); if (more > 0) { PULSE_UNSEEN += more; pulseTitle(); } }
      if (d.o !== was.o) refreshOrders();
      if (d.p !== was.p) refreshPlatformSales();
      if (d.b !== was.b) refreshBbbData();
      if (d.r !== was.r) refreshParcelRobux();
    }, function () { PULSE_BUSY = false; });
  }
  setInterval(salesPulse, 5000);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    pulseTitle();
    // Sales that came in while you were away slide in now.
    var waiting = Object.keys(ORDER_WAIT);
    if (waiting.length) {
      var now = Date.now();
      waiting.forEach(function (k) { ORDER_NEW[k] = now; });
      ORDER_WAIT = {};
      if (curPanel === 'orders') renderOrders();
    }
    salesPulse();
  });
  // Safety net for anything the pulse cannot see: full re-reads every 2 minutes
  // (website orders, marketplace sales) and every 5 minutes (BuiltByBit).
  setInterval(function () { if (!document.hidden && (curPanel === 'orders' || curPanel === 'analytics')) { refreshOrders(); refreshPlatformSales(); } }, 120000);
  setInterval(function () { if (!document.hidden && (curPanel === 'orders' || curPanel === 'analytics')) refreshBbbData(); }, 300000);
  // Products are still being added: every 5 minutes the pages that match sales
  // to products (pictures, links, prices, categories) reload the product list,
  // so a new match shows up without a page refresh.
  setInterval(function () { if (!document.hidden && (curPanel === 'home' || curPanel === 'orders' || curPanel === 'analytics')) { refreshProducts(); refreshNameAliases(); refreshBbbLinks(); } }, 5 * 60 * 1000);

  // ---- Downloads (Terms 1.1(d): one successful download per licence) ----
  // Read for one order when it is opened. received_at = the buyer's page confirmed every byte
  // arrived; sent_all_at = only that our server sent the whole file (Cloudflare may still hold it).
  var DL_SINCE = Date.parse('2026-12-23T04:35:00Z');
  function dlPaid(o) { return o.status === 'completed' || o.status === 'refunded' || o.status === 'revoked'; }
  function dlLoad(o) {
    return window.coldSupabase.from('download_log')
      .select('order_item_id, order_addon_id, title, file_name, storage_path, via, ip, requested_at, file_bytes, sent_bytes, sent_all_at, received_at')
      .eq('order_id', o.dbId).order('requested_at', { ascending: false }).limit(500)
      .then(function (r) { if (r.error) throw r.error; return r.data || []; });
  }
  function dlThings(o) {
    return (o.items || []).map(function (it) { return { key: 'order_item_id', id: it.id, title: it.title }; })
      .concat((o.addons || []).filter(function (a) { return a.fileName; }).map(function (a) { return { key: 'order_addon_id', id: a.id, title: a.title }; }));
  }
  function dlResult(d) {
    if (d.received_at) return 'Downloaded';
    if (d.sent_all_at) return 'Sent in full, not confirmed';
    if (d.sent_bytes > 0 && d.file_bytes > 0) return 'Stopped at ' + Math.floor(d.sent_bytes / d.file_bytes * 100) + '%';
    return 'Clicked, no file sent';
  }
  function dlStatus(rows, thing, o) {
    var mine = rows.filter(function (d) { return d[thing.key] === thing.id; });
    var got = mine.filter(function (d) { return d.received_at; });
    if (got.length) return 'Downloaded ' + esc(fmtDateTime(new Date(got[got.length - 1].received_at))) + (got.length > 1 ? ' <span class="adm-sub">' + got.length + ' times</span>' : '');
    var best = mine.filter(function (d) { return d.sent_all_at; })[0] || mine.filter(function (d) { return d.sent_bytes > 0; })[0] || mine[0];
    if (best) return esc(dlResult(best)) + ' <span class="adm-sub">' + esc(fmtDateTime(new Date(best.requested_at))) + '</span>';
    if (Date.parse(o.paidAt || o.date) < DL_SINCE) return '<span class="adm-sub">From before tracking started</span>';
    return '<span class="dt-badge warn">Never downloaded</span>';
  }

  // The payment's own country (card, billing or PayPal address), else the one picked at checkout.
  var REGION_NAMES = null;
  function countryName(code) {
    try { REGION_NAMES = REGION_NAMES || new Intl.DisplayNames(['en'], { type: 'region' }); return REGION_NAMES.of(code) || code; } catch (e) { return code; }
  }
  function orderCountry(o) {
    var c = o.payCountry || o.saidCountry;
    if (!c) return '';
    return esc(countryName(c)) + (o.saidCountry && o.saidCountry !== c ? ' <span class="adm-sub">chose ' + esc(countryName(o.saidCountry)) + ' at checkout</span>' : '');
  }

  // ---- Order info popup: everything we know about one order ----
  var OI_EL = null, OI_RETURN = null;
  var PS_SOURCE = { email: 'Order email', userscript: 'Creator Store page', api: 'Imported from the platform', webhook: 'Payhip webhook', manual: 'Added by hand', csv: 'Sales export', ingest: 'Sales feed', discord: 'Parcel purchase log (Discord) + group ledger' };
  function oiRow(label, value) { return value == null || value === '' ? '' : '<div class="adm-oi-row"><dt>' + esc(label) + '</dt><dd>' + value + '</dd></div>'; }
  function oiMono(v) { return v ? '<span class="dt-mono">' + esc(v) + '</span>' : ''; }
  function oiUsd(n) { return 'US$' + (Number(n) || 0).toFixed(2); }
  // What it cost in AU$ at that day's rate, with the US$ it was beside it.
  function oiMoney(usdV, t) {
    return '<b>' + fmtA((Number(usdV) || 0) * audRateOn(t)) + '</b> <span class="adm-sub">(' + oiUsd(usdV) + ')</span>';
  }
  function closeOrderInfo() {
    if (!OI_EL || OI_EL.hidden) return;
    OI_EL.hidden = true;
    document.body.classList.remove('adm-oi-open');
    if (OI_RETURN && OI_RETURN.focus && document.contains(OI_RETURN)) OI_RETURN.focus();
  }
  function openOrderInfo(r) {
    if (!OI_EL) {
      OI_EL = document.createElement('div');
      OI_EL.className = 'adm-oi-back';
      OI_EL.hidden = true;
      OI_EL.innerHTML = '<div class="adm-oi" role="dialog" aria-modal="true" aria-labelledby="admOiTitle"></div>';
      document.body.appendChild(OI_EL);
      OI_EL.addEventListener('click', function (e) {
        if (e.target === OI_EL || e.target.closest('.adm-oi-close')) { closeOrderInfo(); return; }
        var a = e.target.closest('[data-oi-action]');
        if (a && OI_EL.__order) { var o = OI_EL.__order; closeOrderInfo(); siteOrderAction(o, a.getAttribute('data-oi-action')); }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeOrderInfo(); });
    }
    var label = (HOME_PLATFORMS.filter(function (p) { return p.key === r.pf; })[0] || {}).label || r.pf;
    var st = ORDER_STATUS_LABEL[r.status] || [r.status, 'mute'];
    var rows = oiRow('Order ID', oiMono(r.id)) + oiRow('Platform', pfMark(r.pf) + esc(label)) +
      oiRow('Status', r.status !== 'completed' ? '<span class="dt-badge ' + st[1] + '">' + esc(st[0]) + '</span>' : '');
    var actions = '', t = r.t;
    if (r.kind === 'site') {
      var o = r.src;
      rows += oiRow('Buyer', esc(o.userName) + (o.userEmail ? ' <span class="adm-sub">' + esc(o.userEmail) + '</span>' : '')) +
        oiRow('Country', orderCountry(o)) +
        oiRow('Gift', o.purchasedByUserId ? 'Bought for a different account' : '') +
        oiRow('Products', (o.items || []).map(function (it) { return esc(it.title) + (it.licence && it.licence !== 'standard' ? ' <span class="adm-sub">' + esc(it.licence) + ' licence</span>' : ''); }).join('<br>')) +
        oiRow('Add-ons', (o.addons || []).map(function (a) { return esc(a.title); }).join('<br>')) +
        oiRow('Placed', esc(fmtDateTime(new Date(o.date)))) +
        oiRow('Paid', o.paidAt ? esc(fmtDateTime(new Date(o.paidAt))) : '') +
        oiRow('Download', dlPaid(o) && dlThings(o).length ? '<span data-oi-dl>Loading…</span>' : '') +
        oiRow('Payment', esc(o.currency === 'robux' ? 'Robux' : paymentMethodLabel(o))) +
        oiRow('Amount', o.currency === 'robux' ? '<b>' + robuxRaw(o.totalRobux) + '</b>' : oiMoney(o.total, Date.parse(o.paidAt || o.date))) +
        oiRow('Discount', o.discount ? fmtA(usdToAudAt(o.discount, t)) + (o.couponCode ? ' <span class="adm-sub">code ' + esc(o.couponCode) + '</span>' : '') : '') +
        oiRow('Store credit', o.storeCreditApplied ? fmtA(usdToAudAt(o.storeCreditApplied, t)) : '') +
        oiRow('Stripe payment', oiMono(o.stripePaymentIntentId)) +
        oiRow('PayPal order', oiMono(o.paypalOrderId)) + oiRow('PayPal capture', oiMono(o.paypalCaptureId)) +
        oiRow('Crypto charge', oiMono(o.cryptoChargeId || o.cryptoPaymentId)) +
        oiRow('Payment transaction', oiMono(o.externalTransactionId)) +
        oiRow('Roblox gamepass', oiMono(o.robloxGamepassId)) + oiRow('Roblox buyer', oiMono(o.robloxBuyerId)) +
        oiRow('Refund reason', o.refundReason ? esc(o.refundReason) : '') +
        oiRow('Test order', o.isTest ? 'Yes, not a real sale' : '');
      actions = '<button type="button" class="btn btn-primary adm-btn-sm" data-oi-action="view">Open full order</button>';
      if (o.status === 'pending' && can('support')) actions += '<button type="button" class="btn btn-ghost adm-btn-sm" data-oi-action="complete">Mark completed</button>';
      if (!o.isTest && o.status === 'completed' && can('support')) actions += '<button type="button" class="btn btn-ghost adm-btn-sm" data-oi-action="refund">Refund</button><button type="button" class="btn btn-ghost adm-btn-sm is-danger" data-oi-action="revoke">Revoke licence</button>';
    } else if (r.kind === 'bbb') {
      var p = r.src, res = (BBB.resources || []).filter(function (x) { return String(x.resource_id) === String(p.resource_id); })[0];
      rows += oiRow('Listing', res && res.url ? '<a href="' + esc(safeHref(res.url)) + '" target="_blank" rel="noopener">' + esc(r.title) + '</a>' : esc(r.title)) +
        oiRow('Buyer', p.buyer_name ? (p.buyer_id ? '<a href="https://builtbybit.com/members/' + encodeURIComponent(p.buyer_id) + '/" target="_blank" rel="noopener">' + esc(p.buyer_name) + '</a>' : esc(p.buyer_name)) : '<span class="adm-sub">Not synced yet</span>') +
        oiRow('Bought', esc(fmtDateTime(new Date(p.purchased_at)))) +
        oiRow('Payment', esc(bbbMethodName(p.gateway))) +
        oiRow('Amount', bbbIsUsd(p) ? oiMoney(p.price, t) : '<b>' + esc(p.price + ' ' + String(p.currency || '').toUpperCase()) + '</b>') +
        oiRow('List price', p.list_price && p.list_price > p.price ? oiUsd(p.list_price) + ' <span class="adm-sub">sold at a discount</span>' : '') +
        oiRow('BuiltByBit fee', p.fee ? oiUsd(p.fee) : '') +
        oiRow('Bundle', p.bundle_id ? oiMono(String(p.bundle_id)) : '') +
        oiRow('Sale event', p.sale_event_id ? oiMono(String(p.sale_event_id)) : '');
    } else {
      var s = r.src, rb = s.currency === 'ROBUX';
      rows += oiRow(s.qty > 1 ? 'Products' : 'Product', esc(s.name || '')) +
        oiRow('Buyer', s.buyer ? esc(s.buyer) : '') +
        oiRow('Quantity', s.qty > 1 ? num(s.qty) : '') +
        oiRow('Sold', s.dateOnly ? esc(fmtDate(new Date(s.t))) + ' <span class="adm-sub">(time unknown)</span>' : esc(fmtDateTime(new Date(s.t)))) +
        oiRow('Amount', rb ? '<b>' + robuxRaw(s.amount) + '</b>' : oiMoney(s.usd, s.t)) +
        oiRow('Group received', rb && s.netRbx != null ? robuxRaw(s.netRbx) : '') +
        oiRow('Paid with', s.method ? esc(s.method) + (s.saleType && !/^normal$/i.test(s.saleType) ? ' <span class="adm-sub">(' + esc(s.saleType.toLowerCase()) + ')</span>' : '') : '') +
        oiRow('Charged in', !rb && s.currency && s.currency !== 'USD' ? esc(Number(s.amount).toFixed(2) + ' ' + s.currency) : '') +
        oiRow('Platform fee', !rb && s.net != null && s.usd - s.net > 0.004 ? oiUsd(s.usd - s.net) : '') +
        oiRow('Recorded from', esc(PS_SOURCE[s.source] || s.source || ''));
    }
    var thumb = r.thumb ? '<span class="adm-or-thumb" style="background-image:url(\'' + esc(cssUrl(r.thumb)) + '\')"></span>' : '<span class="adm-or-thumb is-logo">' + pfMark(r.pf) + '</span>';
    OI_EL.firstChild.innerHTML = '<div class="adm-oi-head">' + thumb +
      '<div class="adm-oi-titles"><h3 id="admOiTitle">' + esc(r.title) + '</h3><p>' + esc(label) + ' · ' + esc(r.amount.replace(/<[^>]+>/g, '')) + '</p></div>' +
      '<button type="button" class="adm-oi-close" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>' +
      '<dl class="adm-oi-list">' + rows + '</dl>' + (actions ? '<div class="adm-oi-actions">' + actions + '</div>' : '');
    OI_EL.__order = r.kind === 'site' ? r.src : null;
    OI_RETURN = document.activeElement;
    OI_EL.hidden = false;
    document.body.classList.add('adm-oi-open');
    OI_EL.querySelector('.adm-oi-close').focus();
    var dlEl = OI_EL.querySelector('[data-oi-dl]');
    if (dlEl) dlLoad(r.src).then(function (rows) {
      var things = dlThings(r.src);
      dlEl.innerHTML = things.map(function (x) { return (things.length > 1 ? esc(x.title) + ': ' : '') + dlStatus(rows, x, r.src); }).join('<br>');
    }).catch(function () { dlEl.textContent = 'Could not load'; });
  }
  // Website order actions (from the info popup).
  async function siteOrderAction(o, action) {
    var id = o.id;
    if (action === 'view') { viewOrderId = id; showPanel('order-detail', { extra: id }); return; }
    if (!can('support')) return;
    if (action === 'complete') {
      callManageOrder(o.dbId, 'complete').then(function () {
        logAudit('Marked order ' + id + ' completed');
        return refreshOrders();
      }).catch(function (err) { alert(err.message || 'Could not update the order.'); });
    } else if (action === 'refund') {
      var reason = await dialogPrompt('This refund is recorded against order ' + id + '.', 'Requested by customer', { title: 'Issue refund', inputLabel: 'Internal reason', acceptLabel: 'Issue refund' }); if (reason === null) return;
      callManageOrder(o.dbId, 'refund', reason || 'Requested by customer').then(function () {
        logAudit('Refunded order ' + id + ' (' + orderAmount(o) + ')');
        return refreshOrders();
      }).catch(function (err) { alert(err.message || 'Could not process the refund.'); });
    } else if (action === 'revoke') {
      if (!(await dialogConfirm('The buyer will immediately lose download access. This does not refund their payment.', { title: 'Revoke licence for order ' + id, acceptLabel: 'Continue' }))) return;
      var revReason = await dialogPrompt('Add the internal reason for this revocation.', 'Policy violation', { title: 'Revoke licence', inputLabel: 'Internal reason', acceptLabel: 'Revoke licence' }); if (revReason === null) return;
      callManageOrder(o.dbId, 'revoke', revReason || 'Policy violation').then(function () {
        logAudit('Revoked license for order ' + id + ' - ' + (revReason || 'Policy violation'));
        return refreshOrders();
      }).catch(function (err) { alert(err.message || 'Could not revoke the license.'); });
    }
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('.adm-row-menu') || e.target.closest('.adm-row-menu-list')) return;
    closeAllRowMenus();
  });
  var orderSearchInput = $('admOrderSearch');
  if (orderSearchInput) orderSearchInput.addEventListener('input', renderOrders);

  /* ================================================================
     ORDER DETAIL (drill-down from the orders table's row menu)
     ================================================================ */
  var viewOrderId = null;
  function paymentInfoRows(o) {
    var rows = [];
    if (o.paymentProvider) rows.push(['Payment provider', esc(o.paymentProvider)]);
    if(o.storeCreditApplied>0){var rb=o.currency==='robux';rows.push(['Store credit used',rb?'R$ '+o.storeCreditApplied.toLocaleString():usd(o.storeCreditApplied)+' USD']);rows.push(['Remaining payment',rb?'R$ '+Math.max(0,o.totalRobux-o.storeCreditApplied).toLocaleString():usd(Math.max(0,o.total-o.storeCreditApplied))+' USD']);}
    if (o.stripePaymentIntentId) rows.push(['Stripe payment intent', '<span class="dt-mono">' + esc(o.stripePaymentIntentId) + '</span>']);
    if (o.stripeCheckoutSessionId) rows.push(['Stripe checkout session', '<span class="dt-mono">' + esc(o.stripeCheckoutSessionId) + '</span>']);
    if (o.paypalOrderId) rows.push(['PayPal order ID', '<span class="dt-mono">' + esc(o.paypalOrderId) + '</span>']);
    if (o.paypalCaptureId) rows.push(['PayPal capture ID', '<span class="dt-mono">' + esc(o.paypalCaptureId) + '</span>']);
    if (o.cryptoProvider) rows.push(['Crypto provider', esc(o.cryptoProvider)]);
    if (o.cryptoChargeId) rows.push(['Crypto charge ID', '<span class="dt-mono">' + esc(o.cryptoChargeId) + '</span>']);
    if (o.cryptoPaymentId) rows.push(['Crypto payment ID', '<span class="dt-mono">' + esc(o.cryptoPaymentId) + '</span>']);
    if (o.externalTransactionId) rows.push(['External transaction ID', '<span class="dt-mono">' + esc(o.externalTransactionId) + '</span>']);
    if (o.robloxGamepassId) rows.push(['Roblox gamepass ID', '<span class="dt-mono">' + esc(o.robloxGamepassId) + '</span>']);
    if (o.robloxBuyerId) rows.push(['Roblox buyer ID', '<span class="dt-mono">' + esc(o.robloxBuyerId) + '</span>']);
    if (o.robloxVerificationMethod) rows.push(['Roblox verification', esc(o.robloxVerificationMethod)]);
    return rows;
  }
  function detailRow(label, valueHtml) {
    return '<div class="adm-detail-row"><span class="adm-detail-label">' + esc(label) + '</span><span class="adm-detail-val">' + valueHtml + '</span></div>';
  }
  function renderOrderDetail() {
    var el = $('admOrderDetailBody'); if (!el) return;
    var o = ORDERS.filter(function (x) { return x.id === viewOrderId; })[0];
    if (!o) { el.innerHTML = '<p class="adm-empty">Order not found.</p>'; return; }

    var itemsRows = (o.items || []).map(function (it) {
      return '<tr><td>' + esc(it.title || '') + '</td><td>' + (it.licence === 'resell' ? 'Resell' : 'Standard') + '</td><td>' + (it.qty || 1) + '</td><td>' + usd(it.unit_price_usd || 0) + '</td><td data-od-dl="' + esc(it.id) + '">' + (dlPaid(o) ? 'Loading…' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="5" class="adm-empty">No line items.</td></tr>';

    var payRows = paymentInfoRows(o);
    var payHtml = payRows.length
      ? payRows.map(function (r) { return detailRow(r[0], r[1]); }).join('')
      : '<p class="adm-note">No payment reference on file for this order.</p>';

    var canAct = can('support');
    var actions = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:18px;">';
    if (o.status === 'pending' && canAct) actions += '<button class="btn btn-ghost adm-btn-sm" type="button" id="admOdComplete">Mark completed</button>';
    if (!o.isTest && o.status === 'completed' && canAct) {
      actions += '<button class="btn btn-ghost adm-btn-sm" type="button" id="admOdRefund">Refund</button>';
      actions += '<button class="btn btn-ghost adm-btn-sm" type="button" id="admOdRevoke" style="color:#ff6b6b;">Revoke license</button>';
    }
    actions += '</div>';

    el.innerHTML =
      '<div class="dash-head"><h1>Order ' + esc(o.id) + '</h1><p>' + statusBadge(o.status) + '</p></div>' +
      '<div class="dash-card glass">' +
        '<div class="dash-card-head"><h2>Overview</h2></div>' +
        detailRow('Placed', fmtDateTime(new Date(o.date))) +
        (o.paidAt ? detailRow('Paid', fmtDateTime(new Date(o.paidAt))) : '') +
        detailRow('Buyer', esc(o.userName) + (o.userEmail ? ' &nbsp;<span class="adm-sub">' + esc(o.userEmail) + '</span>' : '')) +
        (orderCountry(o) ? detailRow('Country', orderCountry(o)) : '') +
        detailRow('Source', esc(o.source)) +
        detailRow('Currency', o.currency.toUpperCase()) +
        detailRow('Subtotal', usd(o.subtotal)) +
        (o.couponCode ? detailRow('Coupon', esc(o.couponCode) + ' (&minus;' + usd(o.discount) + ')') : '') +
        detailRow('Total', o.currency === 'robux' ? robuxRaw(o.totalRobux) : usd(o.total)) +
        (o.refundReason ? detailRow(o.status === 'revoked' ? 'Revoke reason' : 'Refund reason', esc(o.refundReason)) : '') +
        actions +
      '</div>' +
      '<div class="dash-card glass dash-tablewrap">' +
        '<div class="dash-card-head"><h2>Items</h2></div>' +
        '<table class="dash-table"><thead><tr><th>Product</th><th>Licence</th><th>Qty</th><th>Unit price</th><th>Download</th></tr></thead><tbody>' + itemsRows + '</tbody></table>' +
      '</div>' +
      ((o.addons || []).length ?
        '<div class="dash-card glass dash-tablewrap">' +
          '<div class="dash-card-head"><h2>Add-ons</h2>' + (o.addons.some(function (a) { return a.needsTicket; }) ? '<span class="adm-sub">Setup: the buyer opens a Discord ticket to start. Respond within 48 hours.</span>' : '') + '</div>' +
          '<table class="dash-table"><thead><tr><th>Add-on</th><th>Product</th><th>Price</th><th></th></tr></thead><tbody>' +
          o.addons.map(function (a) {
            var pr = findProduct(a.slug);
            return '<tr><td>' + esc(a.title) + '</td><td>' + esc(pr ? pr.title : a.slug) + '</td><td>' + usd(a.price) + '</td><td>' +
              (a.needsTicket ? '<span class="dt-badge warn">Needs ticket</span>' : (a.fileName ? '<span data-od-dl="' + esc(a.id) + '">' + (dlPaid(o) ? 'Loading…' : '') + '</span>' : '')) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '') +
      '<div class="dash-card glass dash-tablewrap" id="admOdDl" hidden>' +
        '<div class="dash-card-head"><h2>Downloads</h2></div>' +
        '<table class="dash-table"><thead><tr><th>Clicked</th><th>File</th><th>Result</th><th>Buyer</th></tr></thead><tbody></tbody></table>' +
      '</div>' +
      '<div class="dash-card glass">' +
        '<div class="dash-card-head"><h2>Payment reference</h2></div>' +
        payHtml +
      '</div>';

    if (dlPaid(o)) dlLoad(o).then(function (rows) {
      if (viewOrderId !== o.id) return;
      dlThings(o).forEach(function (x) {
        var cell = el.querySelector('[data-od-dl="' + x.id + '"]');
        if (cell) cell.innerHTML = dlStatus(rows, x, o);
      });
      var card = $('admOdDl'); if (!card || !rows.length) return;
      card.querySelector('tbody').innerHTML = rows.map(function (d) {
        return '<tr><td>' + esc(fmtDateTime(new Date(d.requested_at))) + '</td><td title="' + esc(d.storage_path) + '">' + esc(d.file_name || d.title || '') + '</td><td>' + esc(dlResult(d)) + '</td><td>' + (d.via === 'guest' ? 'Guest' : 'Account') + (d.ip ? ' <span class="adm-sub">' + esc(d.ip) + '</span>' : '') + '</td></tr>';
      }).join('');
      card.hidden = false;
    }).catch(function () {
      el.querySelectorAll('[data-od-dl]').forEach(function (c) { c.textContent = 'Could not load'; });
    });

    var completeBtn = $('admOdComplete');
    if (completeBtn) completeBtn.addEventListener('click', function () {
      completeBtn.disabled = true;
      callManageOrder(o.dbId, 'complete').then(function () {
        logAudit('Marked order ' + o.id + ' completed');
        return refreshOrders();
      }).then(renderOrderDetail).catch(function (err) {
        completeBtn.disabled = false;
        alert(err.message || 'Could not update the order.');
      });
    });
    var refundBtn = $('admOdRefund');
    if (refundBtn) refundBtn.addEventListener('click', async function () {
      var reason = await dialogPrompt('This refund is recorded against order ' + o.id + '.', 'Requested by customer', { title: 'Issue refund', inputLabel: 'Internal reason', acceptLabel: 'Issue refund' }); if (reason === null) return;
      refundBtn.disabled = true;
      callManageOrder(o.dbId, 'refund', reason || 'Requested by customer').then(function () {
        logAudit('Refunded order ' + o.id + ' (' + orderAmount(o) + ')');
        return refreshOrders();
      }).then(renderOrderDetail).catch(function (err) {
        refundBtn.disabled = false;
        alert(err.message || 'Could not process the refund.');
      });
    });
    var revokeBtn = $('admOdRevoke');
    if (revokeBtn) revokeBtn.addEventListener('click', async function () {
      if (!(await dialogConfirm('The buyer will immediately lose download access. This does not refund their payment.', { title: 'Revoke licence for order ' + o.id, acceptLabel: 'Continue' }))) return;
      var revReason = await dialogPrompt('Add the internal reason for this revocation.', 'Policy violation', { title: 'Revoke licence', inputLabel: 'Internal reason', acceptLabel: 'Revoke licence' }); if (revReason === null) return;
      revokeBtn.disabled = true;
      callManageOrder(o.dbId, 'revoke', revReason || 'Policy violation').then(function () {
        logAudit('Revoked license for order ' + o.id + ' - ' + (revReason || 'Policy violation'));
        return refreshOrders();
      }).then(renderOrderDetail).catch(function (err) {
        revokeBtn.disabled = false;
        alert(err.message || 'Could not revoke the license.');
      });
    });
  }

  /* ================================================================
     GIVEAWAYS PANEL - prize claims from coldd.dev/claim
     (claim-prize writes them, admin-prize-claims lists/reviews them)
     ================================================================ */
  var PRIZE_CLAIMS = [];
  var PRIZE_CLAIMS_AT = 0;
  var PRIZE_CLAIMS_LOADED = false;
  var PRIZE_CLAIMS_ERR = '';
  var viewClaimId = null;
  var gwStatus = 'pending';
  var gwDeclineOpen = false;
  var GW_SOURCE = { discord_giveaway: 'Discord Giveaway', discord_event: 'Discord Event', builtbybit: 'BuiltByBit Promotion', other: 'Other' };
  var GW_PRIZE = { robux: 'Robux', product: 'Product', currency: 'Real currency', other: 'Other' };
  var GW_STATUS = { pending: ['Awaiting confirmation', 'warn'], fulfilled: ['Prize fulfilled', 'ok'], declined: ['Declined', 'err'] };

  function refreshPrizeClaims() {
    return invokeAdminFn('admin-prize-claims', { action: 'list' }).then(function (d) {
      PRIZE_CLAIMS = d.claims || [];
      PRIZE_CLAIMS_ERR = '';
    }).catch(function (err) {
      PRIZE_CLAIMS_ERR = err.message || 'Could not load prize claims.';
      console.error('[admin] failed to load prize claims:', PRIZE_CLAIMS_ERR);
    }).then(function () {
      PRIZE_CLAIMS_LOADED = true;
      PRIZE_CLAIMS_AT = Date.now();
      updateGwNavCount();
      renderWork();
      if (curPanel === 'giveaways') renderGiveaways();
      if (curPanel === 'giveaway-detail') renderGiveawayDetail();
      if (curPanel === 'home') renderHome();
    });
  }
  function updateGwNavCount() {
    var el = $('admGwNavCount'); if (!el) return;
    var n = PRIZE_CLAIMS.filter(function (c) { return c.status === 'pending'; }).length;
    el.hidden = !n;
    el.textContent = n > 99 ? '99+' : String(n);
  }
  function gwPrizeText(c) {
    if (c.prize_type === 'product') return c.product_title || 'Product';
    if (c.prize_type === 'other') return c.prize_other || 'Other prize';
    if (c.prize_type === 'robux' && c.gamepass_info && c.gamepass_info.price != null) return 'R$ ' + Number(c.gamepass_info.price).toLocaleString('en-US') + ' Robux';
    return GW_PRIZE[c.prize_type] || 'Prize';
  }
  function gwSourceText(c) { return c.source === 'other' ? ('Other: ' + (c.source_other || '')) : (GW_SOURCE[c.source] || c.source); }
  function gwWinner(c) { return c.verified_discord_name || c.verified_bbb_name || c.account_name || c.account_email || 'Unknown winner'; }
  function gwBadge(status) { var s = GW_STATUS[status] || GW_STATUS.pending; return '<span class="dt-badge ' + s[1] + '">' + s[0] + '</span>'; }

  // Prizes & Payouts overview: what is waiting on staff, and what has gone out.
  // Robux is shown beside AU$, never converted.
  function renderPpKpis() {
    var grid = $('admPpKpis'); if (!grid) return;
    var now = Date.now();
    function money(list, at) {
      var a = 0, r = 0;
      list.forEach(function (p) {
        if (p.source_currency.indexOf('robux') >= 0) r += Number(p.amount_robux) || 0;
        else a += usdToAudAt(p.amount_usd, at(p));
      });
      return fmtA(a) + (r ? '<span class="adm-rbx"> | ' + robuxRaw(r) + '</span>' : '');
    }
    var pending = PRIZE_CLAIMS.filter(function (c) { return c.status === 'pending'; });
    var oldest = pending.reduce(function (m, c) { return Math.min(m, Date.parse(c.created_at)); }, Infinity);
    var given = PRIZE_CLAIMS.filter(function (c) { return c.status === 'fulfilled'; });
    var given30 = given.filter(function (c) { return Date.parse(c.reviewed_at || c.updated_at || c.created_at) >= now - 30 * 86400000; }).length;
    var open = PAYOUTS.filter(poOpen), paid = PAYOUTS.filter(function (p) { return p.status === 'paid'; });
    var due = open.reduce(function (m, p) { return Math.min(m, Date.parse(p.updated_at || p.requested_at) + 72 * 3600000); }, Infinity);
    grid.innerHTML = [
      kpiCell({ label: 'Claims to check', value: PRIZE_CLAIMS_LOADED ? num(pending.length) : '–', delta: '',
        sub: !PRIZE_CLAIMS_LOADED ? 'Loading…' : pending.length ? 'Oldest sent ' + relTime(new Date(oldest).toISOString()) : 'All caught up' }),
      kpiCell({ label: 'Prizes given', value: num(given.length), delta: '', sub: given30 ? plural(given30, 'prize') + ' in the last 30 days' : 'None in the last 30 days' }),
      kpiCell({ label: 'Payouts to send', value: money(open, function () { return now; }), count: open.length ? plural(open.length, 'request') : '', delta: '',
        sub: open.length ? (due < now ? 'Overdue since ' : 'Next due ') + fmtDateTime(new Date(due)) : 'Nothing waiting' }),
      kpiCell({ label: 'Paid out', value: money(paid, poPaidAt), count: paid.length ? plural(paid.length, 'payout') : '', delta: '', sub: 'Referral payouts completed' })
    ].join('');
  }
  function renderGiveaways() {
    renderPpKpis();
    var body = $('admGwBody'); if (!body) return;
    var counts = { pending: 0, fulfilled: 0, declined: 0 };
    PRIZE_CLAIMS.forEach(function (c) { if (counts[c.status] != null) counts[c.status]++; });
    document.querySelectorAll('#admGwTabs .adm-tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-status') === gwStatus); });
    document.querySelectorAll('#admGwTabs .adm-gw-count').forEach(function (s) { var n = counts[s.getAttribute('data-count')] || 0; s.textContent = n ? String(n) : ''; });
    if (!PRIZE_CLAIMS_LOADED) { body.innerHTML = '<p class="dash-empty-note">Loading…</p>'; return; }
    if (PRIZE_CLAIMS_ERR && !PRIZE_CLAIMS.length) { body.innerHTML = '<p class="dash-empty-note">' + esc(PRIZE_CLAIMS_ERR) + '</p>'; return; }

    var q = (($('admGwSearch') || {}).value || '').trim().toLowerCase();
    var rows = PRIZE_CLAIMS.filter(function (c) {
      if (gwStatus !== 'all' && c.status !== gwStatus) return false;
      if (!q) return true;
      return [c.ref, c.account_name, c.account_email, c.verified_discord_name, c.verified_discord_id, c.verified_bbb_name, c.product_title, c.paypal_email, c.gamepass_url, c.source_other, c.prize_other]
        .some(function (v) { return v && String(v).toLowerCase().indexOf(q) >= 0; });
    });
    // Oldest first while waiting (first come, first served); newest first otherwise.
    rows.sort(function (a, b) { return gwStatus === 'pending' ? String(a.created_at).localeCompare(String(b.created_at)) : String(b.created_at).localeCompare(String(a.created_at)); });

    var empty = { pending: 'No prize claims waiting. Nice.', fulfilled: 'No fulfilled claims yet.', declined: 'No declined claims.', all: 'No prize claims yet.' }[gwStatus];
    body.innerHTML = rows.map(function (c) {
      var meta = [c.ref, gwSourceText(c), relTime(c.created_at)];
      return '<div class="dash-row adm-gw-row" data-id="' + esc(c.id) + '" tabindex="0" role="button" aria-label="Review claim ' + esc(c.ref) + '">' +
        '<span class="adm-gw-ico gw-' + esc(c.prize_type) + '">' + esc((GW_PRIZE[c.prize_type] || '?').charAt(0)) + '</span>' +
        '<div class="dr-main">' +
          '<div class="dr-title">' + esc(gwPrizeText(c)) + ' ' + gwBadge(c.status) + '</div>' +
          '<div class="dr-prod">' + esc(gwWinner(c)) + (c.account_email && c.account_email !== gwWinner(c) ? ' <span class="adm-sub">' + esc(c.account_email) + '</span>' : '') + '</div>' +
          '<div class="dr-sub">' + esc(meta.join(' · ')) + '</div>' +
        '</div>' +
        '<div class="dr-actions"><button class="btn btn-ghost adm-btn-sm adm-gw-open" type="button">' + (c.status === 'pending' ? 'Review' : 'View') + '</button></div>' +
        '</div>';
    }).join('') || '<p class="dash-empty-note">' + empty + '</p>';
  }
  (function () {
    var tabs = $('admGwTabs');
    if (tabs) tabs.addEventListener('click', function (e) {
      var b = e.target.closest('.adm-tab'); if (!b) return;
      gwStatus = b.getAttribute('data-status') || 'pending';
      renderGiveaways();
    });
    var search = $('admGwSearch');
    if (search) search.addEventListener('input', renderGiveaways);
    var refresh = $('admGwRefresh');
    if (refresh) refresh.addEventListener('click', function () {
      refresh.disabled = true;
      refreshPrizeClaims().then(function () { refresh.disabled = false; });
    });
    var body = $('admGwBody');
    function openRow(row) {
      var c = PRIZE_CLAIMS.filter(function (x) { return x.id === row.getAttribute('data-id'); })[0]; if (!c) return;
      viewClaimId = c.id; gwDeclineOpen = false;
      showPanel('giveaway-detail', { extra: c.ref });
    }
    if (body) {
      body.addEventListener('click', function (e) { var row = e.target.closest('.adm-gw-row'); if (row) openRow(row); });
      body.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var row = e.target.closest('.adm-gw-row'); if (row) { e.preventDefault(); openRow(row); }
      });
    }
  })();

  function gwCopyBtn(value) {
    return ' <button type="button" class="adm-gw-copy" data-copy="' + esc(value) + '">Copy</button>';
  }
  function renderGiveawayDetail() {
    var el = $('admGwDetailBody'); if (!el) return;
    var c = PRIZE_CLAIMS.filter(function (x) { return x.id === viewClaimId; })[0];
    if (!c) { el.innerHTML = '<p class="adm-empty">' + (PRIZE_CLAIMS_LOADED ? 'Claim not found.' : 'Loading…') + '</p>'; return; }

    // Prize + payout detail
    var prize = detailRow('Prize', esc(GW_PRIZE[c.prize_type] || c.prize_type));
    if (c.prize_type === 'robux') {
      var gi = c.gamepass_info || {};
      prize += detailRow('Gamepass', c.gamepass_url ? '<a href="' + esc(safeHref(c.gamepass_url)) + '" target="_blank" rel="noopener">' + esc(c.gamepass_url) + ADM_ICON_EXT + '</a>' + gwCopyBtn(c.gamepass_url) : '-');
      if (gi.name) prize += detailRow('Gamepass name', esc(gi.name));
      if (gi.price != null) prize += detailRow('Gamepass price', 'R$ ' + esc(Number(gi.price).toLocaleString('en-US')) + (gi.forSale === false ? ' <span class="dt-badge err">Not on sale</span>' : ''));
      if (gi.creatorName) prize += detailRow('Gamepass owner', esc(gi.creatorName) + (gi.creatorType ? ' <span class="adm-sub">' + esc(gi.creatorType) + '</span>' : ''));
      prize += '<p class="adm-note">The winner was told the game must be public with its maturity questionnaire and age rating done, or we can\'t pay them. The price shown was checked when they submitted; open the link to see it now.</p>';
    } else if (c.prize_type === 'currency') {
      prize += detailRow('PayPal email', c.paypal_email ? esc(c.paypal_email) + gwCopyBtn(c.paypal_email) : '-');
    } else if (c.prize_type === 'product') {
      prize += detailRow('Product', c.product_slug ? '<a href="/product/' + encodeURIComponent(c.product_slug) + '" target="_blank" rel="noopener">' + esc(c.product_title || c.product_slug) + ADM_ICON_EXT + '</a>' : esc(c.product_title || '-'));
      if (c.order_id) prize += detailRow('Granted', 'Added to their Licenses (order ' + esc(String(c.order_id).slice(0, 8)) + ')');
    } else {
      prize += detailRow('What they won', '<span class="adm-gw-pre">' + esc(c.prize_other || '-') + '</span>');
    }

    // Who won
    var who = detailRow('coldd account', esc(c.account_name || '-') + (c.account_email ? ' <span class="adm-sub">' + esc(c.account_email) + '</span>' : ''));
    who += detailRow('Won from', esc(GW_SOURCE[c.source] || c.source));
    if (c.source === 'other') who += detailRow('Where', '<span class="adm-gw-pre">' + esc(c.source_other || '-') + '</span>');
    if (c.verified_discord_id) who += detailRow('Discord', esc(c.verified_discord_name || '') + ' <span class="adm-sub">' + esc(c.verified_discord_id) + '</span>' + gwCopyBtn(c.verified_discord_id) + ' <span class="dt-badge ok">Verified</span>');
    if (c.verified_bbb_id) who += detailRow('BuiltByBit', '<a href="https://builtbybit.com/members/' + encodeURIComponent(c.verified_bbb_id) + '/" target="_blank" rel="noopener">' + esc(c.verified_bbb_name || c.verified_bbb_id) + ADM_ICON_EXT + '</a> <span class="adm-sub">' + esc(c.verified_bbb_id) + '</span> <span class="dt-badge ok">Verified</span>');
    who += detailRow('Submitted', esc(fmtDateTime(new Date(c.created_at))));

    // Proof
    var proof = c.proof_url
      ? '<a class="adm-gw-proof" href="' + esc(safeHref(c.proof_url)) + '" target="_blank" rel="noopener"><img src="' + esc(c.proof_url) + '" alt="Proof screenshot for ' + esc(c.ref) + '" loading="lazy" /></a><p class="adm-note">Click the image to open it full size. The link expires after an hour; reload the panel for a fresh one.</p>'
      : '<p class="adm-note">The screenshot couldn\'t be loaded. Refresh the list to try again.</p>';

    // Review
    var review = '';
    if (c.status === 'pending') {
      var grantHtml = c.prize_type === 'product'
        ? '<label class="adm-field-check adm-gw-grant"><input type="checkbox" id="admGwGrant" checked /> <span>Grant ' + esc(c.product_title || 'the product') + ' to their account (adds it to their Licenses)</span></label>'
        : '';
      var how = { robux: 'Buy their gamepass first, then mark this fulfilled.', currency: 'Send the PayPal payment first, then mark this fulfilled.', product: 'Fulfilling grants the product straight to their account.', other: 'Sort the prize out with them, then mark this fulfilled.' }[c.prize_type] || '';
      review =
        '<p class="adm-note" style="margin-top:0;">' + esc(how) + ' They get a notification either way.</p>' +
        grantHtml +
        '<div class="adm-gw-actions">' +
          '<button class="btn btn-primary adm-btn-sm" type="button" id="admGwFulfil"><span class="btn-label">Mark prize fulfilled</span><span class="btn-spinner" hidden></span></button>' +
          '<button class="btn btn-ghost adm-btn-sm" type="button" id="admGwDeclineOpen"' + (gwDeclineOpen ? ' hidden' : '') + '>Decline</button>' +
        '</div>' +
        '<div class="adm-gw-decline" id="admGwDeclineBox"' + (gwDeclineOpen ? '' : ' hidden') + '>' +
          '<label class="adm-field adm-field-wide"><span>Reason (the winner sees this)</span><textarea maxlength="1000" id="admGwDeclineReason" class="adm-input adm-textarea" rows="3" placeholder="For example: the screenshot doesn\'t show you as the winner."></textarea></label>' +
          '<div class="adm-gw-actions"><button class="btn btn-primary adm-btn-sm" type="button" id="admGwDecline"><span class="btn-label">Decline claim</span><span class="btn-spinner" hidden></span></button><button class="btn btn-ghost adm-btn-sm" type="button" id="admGwDeclineCancel">Cancel</button></div>' +
        '</div>';
    } else {
      review = detailRow('Status', gwBadge(c.status)) +
        (c.reviewed_at ? detailRow(c.status === 'fulfilled' ? 'Fulfilled' : 'Declined', esc(fmtDateTime(new Date(c.reviewed_at))) + (c.reviewed_by_name ? ' by ' + esc(c.reviewed_by_name) : '')) : '') +
        (c.status === 'declined' && c.decline_reason ? detailRow('Reason', '<span class="adm-gw-pre">' + esc(c.decline_reason) + '</span>') : '') +
        '<div class="adm-gw-actions"><button class="btn btn-ghost adm-btn-sm" type="button" id="admGwReopen">Move back to awaiting confirmation</button></div>' +
        '<p class="adm-note">Reopening doesn\'t notify the winner or take back a product that was already granted.</p>';
    }

    el.innerHTML =
      '<div class="dash-head"><h1>Claim ' + esc(c.ref) + '</h1><p>' + gwBadge(c.status) + ' <span class="adm-sub">' + esc(gwPrizeText(c)) + ' for ' + esc(gwWinner(c)) + '</span></p></div>' +
      '<div class="adm-gw-grid">' +
        '<div class="adm-gw-col">' +
          '<div class="dash-card glass"><div class="dash-card-head"><h2>Prize</h2></div>' + prize + '</div>' +
          '<div class="dash-card glass"><div class="dash-card-head"><h2>Winner</h2></div>' + who + '</div>' +
        '</div>' +
        '<div class="adm-gw-col">' +
          '<div class="dash-card glass"><div class="dash-card-head"><h2>Proof</h2></div>' + proof + '</div>' +
          '<div class="dash-card glass"><div class="dash-card-head"><h2>Review</h2></div>' + review + '</div>' +
        '</div>' +
      '</div>';

    el.querySelectorAll('.adm-gw-copy').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-copy') || '';
        (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { admToast('Copied', true); }).catch(function () { admToast('Could not copy', false); });
      });
    });

    function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.classList.toggle('is-loading', on); var s = btn.querySelector('.btn-spinner'); if (s) s.hidden = !on; }
    function applyResult(updated) {
      if (updated) PRIZE_CLAIMS = PRIZE_CLAIMS.map(function (x) { return x.id === updated.id ? Object.assign({}, updated, { proof_url: x.proof_url }) : x; });
      updateGwNavCount();
      renderGiveawayDetail();
    }

    var fulfilBtn = $('admGwFulfil');
    if (fulfilBtn) fulfilBtn.addEventListener('click', async function () {
      var grantEl = $('admGwGrant');
      var grant = grantEl ? grantEl.checked : false;
      var msg = c.prize_type === 'product'
        ? (grant ? (c.product_title || 'The product') + ' will be added to their Licenses and they\'ll be notified.' : 'They\'ll be notified that the prize was sent. The product will NOT be granted automatically.')
        : 'Only do this once the ' + (c.prize_type === 'robux' ? 'gamepass has been bought' : c.prize_type === 'currency' ? 'PayPal payment has been sent' : 'prize has been sorted') + '. They\'ll be notified.';
      if (!(await dialogConfirm(msg, { title: 'Mark ' + c.ref + ' fulfilled', acceptLabel: 'Mark fulfilled' }))) return;
      busy(fulfilBtn, true);
      invokeAdminFn('admin-prize-claims', { action: 'fulfil', id: c.id, grant: grant }).then(function (d) {
        logAudit('Prize claim ' + c.ref + ' fulfilled (' + gwPrizeText(c) + ')' + (d.granted ? ' - product granted' : ''));
        admToast(d.alreadyOwned ? 'Marked fulfilled. They already owned this product, so nothing new was granted.' : 'Marked fulfilled' + (d.granted ? ' and product granted' : ''), true);
        applyResult(d.claim);
      }).catch(function (err) { busy(fulfilBtn, false); alert(err.message || 'Could not mark the claim fulfilled.'); });
    });

    var declineOpen = $('admGwDeclineOpen');
    if (declineOpen) declineOpen.addEventListener('click', function () {
      gwDeclineOpen = true; $('admGwDeclineBox').hidden = false; declineOpen.hidden = true;
      $('admGwDeclineReason').focus();
    });
    var declineCancel = $('admGwDeclineCancel');
    if (declineCancel) declineCancel.addEventListener('click', function () {
      gwDeclineOpen = false; $('admGwDeclineBox').hidden = true; if (declineOpen) declineOpen.hidden = false;
    });
    var declineBtn = $('admGwDecline');
    if (declineBtn) declineBtn.addEventListener('click', function () {
      var reason = ($('admGwDeclineReason').value || '').trim();
      if (reason.length < 3) { admToast('Add a reason - the winner sees it.', false); $('admGwDeclineReason').focus(); return; }
      busy(declineBtn, true);
      invokeAdminFn('admin-prize-claims', { action: 'decline', id: c.id, reason: reason }).then(function (d) {
        gwDeclineOpen = false;
        logAudit('Prize claim ' + c.ref + ' declined - ' + reason.slice(0, 120));
        admToast('Claim declined and the winner notified', true);
        applyResult(d.claim);
      }).catch(function (err) { busy(declineBtn, false); alert(err.message || 'Could not decline the claim.'); });
    });

    var reopenBtn = $('admGwReopen');
    if (reopenBtn) reopenBtn.addEventListener('click', async function () {
      if (!(await dialogConfirm('This moves ' + c.ref + ' back to awaiting confirmation. The winner isn\'t notified.', { title: 'Reopen claim', acceptLabel: 'Reopen' }))) return;
      reopenBtn.disabled = true;
      invokeAdminFn('admin-prize-claims', { action: 'reopen', id: c.id }).then(function (d) {
        logAudit('Prize claim ' + c.ref + ' reopened');
        applyResult(d.claim);
      }).catch(function (err) { reopenBtn.disabled = false; alert(err.message || 'Could not reopen the claim.'); });
    });
  }

  /* ================================================================
     RESELLERS PANEL
     ================================================================ */
  var RESELLERS = [];
  // One entry per account, holding every resell licence it has. Rows with no account stand alone.
  function groupResellers(list) {
    var by = {}, out = [];
    list.forEach(function (l) {
      var k = l.userId ? 'u-' + l.userId : 'r-' + (l.id || l.orderItemId);
      if (!by[k]) { by[k] = { key: k, userId: l.userId, accountName: l.accountName, accountEmail: l.accountEmail, licences: [] }; out.push(by[k]); }
      by[k].licences.push(l);
    });
    out.forEach(function (g) {
      g.licences.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      var info = g.licences.filter(function (l) { return l.contactValue; })[0] || g.licences[0], seen = {};
      g.contactType = info.contactType; g.contactValue = info.contactValue; g.email = info.email; g.discord = info.discord;
      g.displayName = info.displayName; g.sellingNotes = info.sellingNotes; g.sellingWhere = info.sellingWhere;
      g.sellingLocations = [];
      g.licences.forEach(function (l) {
        l.sellingLocations.forEach(function (p) {
          var k = String(p.platform + '|' + p.url).toLowerCase();
          if (!seen[k]) { seen[k] = true; g.sellingLocations.push(p); }
        });
      });
      g.waiting = g.licences.filter(function (l) { return !l.onboarded; }).length;
      g.onboarded = !g.waiting;
      g.approved = g.licences.some(function (l) { return l.approvedAt; });
      g.active = g.licences.some(function (l) { return l.status === 'active'; });
      g.date = g.licences[0].date;
      g.bought = g.licences.some(function (l) { return l.orderItemId; });
      g.holder = !!g.userId && (g.licences.length > 1 || g.bought);
    });
    return out;
  }
  function refreshResellers() {
    return invokeAdminFn('admin-resellers', { action: 'list' }).then(function (d) {
      RESELLERS = groupResellers((d.resellers || []).map(function (r) {
        return {
          id: r.id || null,
          orderItemId: r.orderItemId || null,
          userId: r.userId || null,
          onboarded: !!r.onboarded,
          approvedAt: r.approvedAt || null,
          contactType: r.contactType || 'email',
          contactValue: r.contactValue || '',
          email: r.email || '',
          discord: r.discord || '',
          sellingLocations: Array.isArray(r.sellingLocations) ? r.sellingLocations : [],
          accountName: r.accountName || null,
          accountEmail: r.accountEmail || null,
          displayName: r.displayName || null,
          productTitle: String(r.productTitle || '').replace(/\s*\(Resell licen[cs]e\)\s*$/i, '') || null,
          productId: r.productId || null,
          sellingWhere: r.sellingWhere || null,
          sellingNotes: r.sellingNotes || null,
          status: r.status || 'active',
          source: r.source || 'purchase',
          date: r.licencedAt || r.createdAt
        };
      }));
      if (curPanel === 'resellers') renderResellers();
    }).catch(function (err) { console.error('[admin] failed to load resellers:', err.message); });
  }
  function resellerInitials(r) {
    var s = String(r.accountName || r.contactValue || '?').replace(/^https?:\/\//, '').trim();
    var parts = s.split(/[\s@._/-]+/).filter(Boolean);
    return (((parts[0] || '?')[0] || '?') + (parts[1] ? parts[1][0] : '')).toUpperCase();
  }
  function renderResellers() {
    var body = $('admResellersBody'); if (!body) return;
    var rk = $('admReslKpis');
    if (rk) {
      var need = RESELLERS.filter(function (r) { return !r.onboarded; }).length;
      var selling = RESELLERS.filter(function (r) { return r.onboarded && r.active; }).length;
      var held = RESELLERS.reduce(function (s, r) { return s + r.licences.length; }, 0);
      var places = RESELLERS.reduce(function (s, r) { return s + r.sellingLocations.length; }, 0);
      rk.innerHTML = [
        kpiCell({ label: 'Resellers', value: num(RESELLERS.length), delta: '', sub: num(selling) + ' active' }),
        kpiCell({ label: 'Resell licences', value: num(held), delta: '', sub: '' }),
        kpiCell({ label: 'Need seller info', value: num(need), delta: '', sub: need ? 'Listed first below' : 'All filled in' }),
        kpiCell({ label: 'Places they sell', value: num(places), delta: '', sub: '' })
      ].join('');
    }
    var q = (($('admResellerSearch') || {}).value || '').trim().toLowerCase();
    var rows = RESELLERS.filter(function (r) {
      if (!q) return true;
      return [r.contactValue, r.discord, r.accountEmail, r.accountName, r.displayName].concat(r.licences.map(function (l) { return l.productTitle; })).some(function (v) { return v && v.toLowerCase().indexOf(q) >= 0; });
    }).sort(function (a, b) {
      if (a.onboarded !== b.onboarded) return a.onboarded ? 1 : -1;   // needs-info first
      return String(b.date).localeCompare(String(a.date));
    });

    var needInfo = RESELLERS.filter(function (r) { return !r.onboarded; }).length;
    var countEl = $('admResellerCount');
    if (countEl) countEl.textContent = RESELLERS.length
      ? (RESELLERS.length + ' reseller' + (RESELLERS.length === 1 ? '' : 's') + (needInfo ? ' · ' + needInfo + ' need info' : ''))
      : '';

    body.innerHTML = rows.map(function (r) {
      var name = r.displayName || r.accountName || r.contactValue || 'Unknown seller';
      var statusHtml = !r.onboarded
        ? '<span class="dt-badge warn">Not valid, needs info</span>'
        : !r.active ? '<span class="dt-badge mute">Inactive</span>'
        : r.approved && !r.contactValue ? '<span class="dt-badge info">Approved without info</span>'
        : '<span class="dt-badge ok">Active</span>';

      var meta = [plural(r.licences.length, 'licence'), 'Latest ' + fmtDate(new Date(r.date))];
      if (r.contactValue) meta.push((r.contactType === 'discord' ? 'Discord: ' : '') + r.contactValue);
      if (r.discord && r.contactType !== 'discord') meta.push('Discord: ' + r.discord);

      var locsHtml = '';
      if (r.sellingLocations.length) {
        locsHtml = '<div class="adm-reseller-locs">' + r.sellingLocations.map(function (l) {
          var label = l.platform || String(l.url || '').replace(/^https?:\/\//, '').split('/')[0] || 'Link';
          return '<a class="adm-reseller-loc" href="' + esc(safeHref(l.url)) + '" target="_blank" rel="noopener">' + esc(label) + ADM_ICON_EXT + '</a>';
        }).join('') + '</div>';
      } else if (r.onboarded && r.sellingWhere) {
        locsHtml = '<div class="adm-reseller-locs"><span class="adm-reseller-loc as-text">' + esc(r.sellingWhere) + '</span></div>';
      }

      return '<div class="dash-row adm-reseller-row" data-key="' + esc(r.key) + '">' +
        '<span class="adm-reseller-av' + (r.onboarded ? '' : ' needs-info') + '">' + esc(resellerInitials(r)) + '</span>' +
        '<div class="dr-main">' +
          '<div class="dr-title">' + esc(name) + ' ' + statusHtml + '</div>' +
          '<div class="dr-prod">' + esc(r.licences.map(function (l) { return l.productTitle || 'No product set'; }).join(', ')) + '</div>' +
          '<div class="dr-sub">' + esc(meta.join(' · ')) + '</div>' +
          locsHtml +
        '</div>' +
        '<div class="dr-actions"><button class="adm-icon-btn adm-reseller-edit" type="button" title="' + (r.onboarded ? 'Edit reseller' : 'Add seller info') + '" aria-label="' + (r.onboarded ? 'Edit reseller' : 'Add seller info') + '">' + ADM_ICON_KEBAB + '</button></div>' +
        '</div>';
    }).join('') || '<p class="dash-empty-note">No resell licences sold yet.</p>';
  }
  var resellerSearchEl = $('admResellerSearch');
  if (resellerSearchEl) resellerSearchEl.addEventListener('input', renderResellers);

  var resellerProductDropdown = makeDropdown($('admResellerProductDD'), { valueInput: $('admResellerProductId'), placeholder: 'None', searchable: true });
  var resellerStatusDropdown = makeDropdown($('admResellerStatusDD'), { valueInput: $('admResellerStatus') });
  resellerStatusDropdown.setOptions([{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }], 'active');

  var admResellerContactType = 'email';
  // Each contact method keeps its own text while the editor is open, so flipping
  // Email <-> Discord swaps the field instead of leaving the other method's value in it.
  var admResellerContactValues = { email: '', discord: '' };
  function admResellerApplyContact(t, keepValue) {
    var prevType = admResellerContactType;
    var cur = $('admResellerContact');
    if (cur && !keepValue) admResellerContactValues[prevType] = cur.value;
    admResellerContactType = t === 'discord' ? 'discord' : 'email';
    var sw = $('admResellerContactSwitch'); if (!sw) return;
    sw.querySelectorAll('.bt-opt').forEach(function (o) {
      var on = o.getAttribute('data-ctype') === admResellerContactType;
      o.classList.toggle('active', on); o.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var inp = $('admResellerContact');
    if (inp) {
      inp.type = admResellerContactType === 'email' ? 'email' : 'text';
      inp.placeholder = admResellerContactType === 'email' ? 'you@example.com' : 'Their Discord username or server invite';
      if (!keepValue && prevType !== admResellerContactType) inp.value = admResellerContactValues[admResellerContactType] || '';
    }
  }
  (function () {
    var sw = $('admResellerContactSwitch');
    if (sw) sw.addEventListener('click', function (e) { var b = e.target.closest('.bt-opt'); if (b) admResellerApplyContact(b.getAttribute('data-ctype')); });
    var addBtn = $('admResellerAddLoc');
    if (addBtn) addBtn.addEventListener('click', function () { admAddResellerLocRow(); });
  })();
  function admResellerLocRows() { var w = $('admResellerLocations'); return w ? Array.prototype.slice.call(w.querySelectorAll('.rs-loc-row')) : []; }
  function admSyncResellerLocRemove() { var rows = admResellerLocRows(); rows.forEach(function (r) { var x = r.querySelector('.rs-loc-x'); if (x) x.disabled = rows.length <= 1; }); }
  function admAddResellerLocRow(platform, url) {
    var w = $('admResellerLocations'); if (!w) return;
    var row = document.createElement('div');
    row.className = 'rs-loc-row';
    row.innerHTML =
      '<input type="text" class="rs-input rs-loc-platform" autocomplete="off" placeholder="Platform (eg: BuiltByBit, ClearlyDev, Discord)" />' +
      '<input type="url" class="rs-input rs-loc-url" autocomplete="off" placeholder="Link to their store / profile" />' +
      '<button type="button" class="rs-loc-x" aria-label="Remove location"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>';
    if (platform) row.querySelector('.rs-loc-platform').value = platform;
    if (url) row.querySelector('.rs-loc-url').value = url;
    row.querySelector('.rs-loc-x').addEventListener('click', function () { if (admResellerLocRows().length <= 1) return; row.remove(); admSyncResellerLocRemove(); });
    w.appendChild(row); admSyncResellerLocRemove();
  }

  var admResellerCtx = {};
  function resellerDo(btn, body, audit) {
    btn.disabled = true;
    return invokeAdminFn('admin-resellers', body, 'Could not save.').then(function () {
      logAudit(audit);
      return refreshResellers();
    }).catch(function (err) { btn.disabled = false; $('admResellerMsg').textContent = err.message || 'Something went wrong.'; throw err; });
  }
  // Written approval to sell without contact information (Resell Licence Terms 2.2). It covers
  // every resell licence the person holds now, and they are told in their account.
  function paintResellerApprove(r) {
    var btn = $('admResellerApprove'), save = $('admResellerSaveBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button'; btn.id = 'admResellerApprove'; btn.className = 'btn btn-ghost'; btn.style.marginLeft = '10px';
      save.parentNode.insertBefore(btn, save.nextSibling);
    }
    var undo = !!(r && r.approved && !r.waiting);
    btn.hidden = !(r && r.userId && r.bought && (undo || r.waiting));
    btn.disabled = false;
    btn.textContent = undo ? 'Withdraw approval' : 'Approve without info';
    btn.onclick = async function () {
      var who = r.accountName || 'this reseller';
      if (!(await dialogConfirm(undo ? 'Their licences stop being valid until ' + who + ' gives their contact information.' : 'All their resell licences become valid without contact information. ' + who + ' is told in their account.', { title: undo ? 'Withdraw approval' : 'Approve without info', acceptLabel: undo ? 'Withdraw' : 'Approve' }))) return;
      resellerDo(btn, { action: 'approve', userId: r.userId, approve: !undo }, (undo ? 'Withdrew approval for ' : 'Approved ') + who + ' to resell without contact info')
        .then(function () { showPanel('resellers'); }, function () {});
    };
  }
  // The licences this person holds. Suspending is per licence: a breach normally ends only the one it is about.
  function paintResellerLicences(r) {
    var box = $('admResellerLicences'), grid = document.querySelector('#admResellerForm .adm-edit-grid');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admResellerLicences'; box.className = 'adm-field adm-field-wide';
      grid.insertBefore(box, grid.firstChild);
    }
    var on = !!(r && r.holder);
    box.hidden = !on;
    ['admResellerProductDD', 'admResellerStatusDD'].forEach(function (id) { $(id).closest('.adm-field').hidden = on; });
    if (!on) { box.innerHTML = ''; return; }
    box.innerHTML = '<span>Resell licences</span><div class="dash-rows">' + r.licences.map(function (l, i) {
      var st = l.status !== 'active' ? '<span class="dt-badge mute">Inactive</span>' : !l.onboarded ? '<span class="dt-badge warn">Not valid, needs info</span>' : '<span class="dt-badge ok">' + (l.approvedAt ? 'Approved' : 'Active') + '</span>';
      return '<div class="dash-row"><div class="dr-main"><div class="dr-title">' + esc(l.productTitle || 'No product set') + ' ' + st + '</div><div class="dr-sub">' + (l.source === 'manual' ? 'Added by hand' : 'Bought') + ' · ' + esc(fmtDate(new Date(l.date))) + '</div></div>' +
        (l.id ? '<div class="dr-actions"><button type="button" class="btn btn-ghost adm-btn-sm" data-lic="' + i + '">' + (l.status === 'active' ? 'Set inactive' : 'Set active') + '</button></div>' : '') + '</div>';
    }).join('') + '</div>';
    box.onclick = function (e) {
      var b = e.target.closest('[data-lic]'); if (!b) return;
      var l = r.licences[Number(b.getAttribute('data-lic'))], next = l.status === 'active' ? 'inactive' : 'active';
      resellerDo(b, { action: 'update', id: l.id, patch: { status: next } }, 'Set the resell licence for ' + (l.productTitle || 'a product') + ' (' + (r.accountName || r.contactValue || 'reseller') + ') to ' + next).then(function () {
        var g = RESELLERS.filter(function (x) { return x.key === r.key; })[0];
        if (g) { r = g; paintResellerLicences(g); }
      }, function () {});
    };
  }
  function openResellerEditor(r) {
    // r is one reseller (groupResellers), an account not selling yet (Users page), or null (manual add).
    if (r && r.userId && !r.licences) r = RESELLERS.filter(function (x) { return x.userId === r.userId; })[0] || r;
    var one = r && r.licences && !r.holder ? r.licences[0] : null;
    admResellerCtx = {
      holder: !!(r && r.holder),
      id: (one && one.id) || '',
      orderItemId: (one && one.orderItemId) || '',
      userId: (r && r.userId) || ''
    };
    paintResellerLicences(r);
    resellerProductDropdown.setOptions([{ value: '', label: 'None' }].concat(
      allProducts().filter(function (p) { return p.resell; }).map(function (p) { return { value: p.id, label: p.title }; }).sort(function (a, b) { return a.label.localeCompare(b.label); })
    ), (one && one.productId) || '');
    resellerStatusDropdown.setValue((one && one.status) || 'active', true);
    $('admResellerName').value = (r && r.displayName) || '';
    $('admResellerNotes').value = (r && r.sellingNotes) || '';
    admResellerContactValues = { email: (r && (r.email || (r.contactType !== 'discord' && r.contactValue))) || '', discord: (r && (r.discord || (r.contactType === 'discord' && r.contactValue))) || '' };
    admResellerApplyContact((r && r.contactType) || 'email', true);
    var prefillEmail = (r && !r.contactValue && r.accountEmail && !/\.coldd\.internal$/i.test(r.accountEmail)) ? r.accountEmail : '';
    $('admResellerContact').value = (r && r.contactValue) || prefillEmail || '';
    $('admResellerLocations').innerHTML = '';
    var locs = ((r && r.sellingLocations) || []).filter(function (l) { return l && (l.platform || l.url); });
    if (locs.length) locs.forEach(function (l) { admAddResellerLocRow(l.platform, l.url); });
    else { admAddResellerLocRow(); admAddResellerLocRow(); admAddResellerLocRow(); }
    var heading = !r ? 'Add reseller' : (r.onboarded ? 'Edit reseller' : 'Add seller info');
    $('admResellerEditHeading').textContent = heading + (r && r.accountName ? ' - ' + r.accountName : '');
    $('admResellerMsg').textContent = '';
    paintResellerApprove(r);
    showPanel('reseller-edit', { extra: (r && r.key) || 'new' });
  }
  var openResellerCreateBtn = $('admOpenResellerCreate');
  if (openResellerCreateBtn) openResellerCreateBtn.addEventListener('click', function () { openResellerEditor(null); });

  var resellersBody = $('admResellersBody');
  if (resellersBody) resellersBody.addEventListener('click', function (e) {
    // The storefront-link chips are real links - let them through.
    if (e.target.closest('.adm-reseller-loc')) return;
    var row = e.target.closest('.adm-reseller-row'); if (!row) return;
    var r = RESELLERS.filter(function (x) { return x.key === row.getAttribute('data-key'); })[0];
    if (r) openResellerEditor(r);
  });

  var resellerForm = $('admResellerForm');
  if (resellerForm) resellerForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = admResellerCtx.id;
    var saveBtn = $('admResellerSaveBtn');
    var msgEl = $('admResellerMsg');
    var label = saveBtn.querySelector('.btn-label'), spinner = saveBtn.querySelector('.btn-spinner');
    saveBtn.disabled = true; if (label) label.hidden = true; if (spinner) spinner.hidden = false;

    var locations = [];
    var badLoc = false;
    admResellerLocRows().forEach(function (r) {
      var pl = r.querySelector('.rs-loc-platform').value.trim();
      var u = r.querySelector('.rs-loc-url').value.trim();
      if (!pl && !u) return;
      if (!pl || !u) badLoc = true; else locations.push({ platform: pl, url: u });
    });
    var contactValue = $('admResellerContact').value.trim();
    if (!contactValue || badLoc || !locations.length) {
      saveBtn.disabled = false; if (label) label.hidden = false; if (spinner) spinner.hidden = true;
      if (msgEl) msgEl.textContent = !contactValue ? 'A contact email or Discord is required.'
        : badLoc ? 'Every location needs both a platform and a link.'
        : 'Add at least one place they sell, with a link.';
      return;
    }

    var payload = {
      contactType: admResellerContactType,
      contactValue: contactValue,
      displayName: $('admResellerName').value.trim(),
      productId: $('admResellerProductId').value || null,
      sellingLocations: locations,
      status: $('admResellerStatus').value || 'active',
      sellingNotes: $('admResellerNotes').value.trim()
    };

    admResellerContactValues[admResellerContactType] = contactValue;
    var req = admResellerCtx.holder
      ? invokeAdminFn('admin-resellers', { action: 'save_holder', userId: admResellerCtx.userId, contactType: admResellerContactType, email: admResellerContactValues.email.trim(), discord: admResellerContactValues.discord.trim(),
          displayName: payload.displayName, sellingLocations: locations, sellingNotes: payload.sellingNotes }, 'Could not save this reseller.')
      : id
      ? invokeAdminFn('admin-resellers', { action: 'update', id: id, patch: payload }, 'Could not update reseller.')
      : invokeAdminFn('admin-resellers', Object.assign({ action: 'create' }, payload, {
          orderItemId: admResellerCtx.orderItemId || null,
          userId: admResellerCtx.userId || null
        }), 'Could not save seller info.');

    req.then(function () {
      logAudit((id || admResellerCtx.holder ? 'Updated' : 'Added') + ' reseller ' + contactValue);
      return refreshResellers();
    }).then(function () {
      showPanel('resellers');
    }).catch(function (err) {
      msgEl.textContent = err.message || 'Something went wrong.';
    }).then(function () {
      saveBtn.disabled = false; if (label) label.hidden = false; if (spinner) spinner.hidden = true;
    });
  });

  /* ================================================================
     REVIEWS PANEL
     ================================================================ */
  // Reviews (2026-11-26): overview, star breakdown, most reviewed, and one list, newest first,
  // with a platform dropdown (Global by default). BuiltByBit and Creator Store reviews come in on
  // their own (admin-bbb-v2-sync, creator-store-sync, the Parcel Discord feed); one whose product is
  // not on the site yet shows without a product link (hiddenReason 'unmatched') and the sync links
  // it once that product is added.
  var REVIEW_PLATFORM = 'all';
  var REV_PLATFORM_SIG = '';
  // Reviews that were new when the owner opened the list keep their New badge for this visit.
  var REV_NEW_SEEN = {};
  // Only the owner reading the list clears "new" (finance_allowed() is true for the owner only).
  var REV_OWNER = null;
  function revOwner() {
    if (REV_OWNER !== null || !window.coldSupabase) return Promise.resolve(!!REV_OWNER);
    return window.coldSupabase.rpc('finance_allowed').then(function (r) { REV_OWNER = !r.error && r.data === true; return REV_OWNER; });
  }
  // Where a review was left, as the admin shows it: each platform by its own name (the storefront
  // shows Creator Store and Parcel reviews as Roblox).
  function revPlatform(src) { return !src || src === 'Website' ? 'coldd.dev' : String(src); }
  var reviewPlatformDropdown = makeDropdown($('admReviewPlatformDD'), {
    valueInput: $('admReviewPlatform'),
    onChange: function (v) { REVIEW_PLATFORM = v || 'all'; renderReviews(); }
  });
  document.addEventListener('click', function (e) {
    var imp = e.target.closest && e.target.closest('#admImportReviewToggle');
    if (imp) {
      var box = $('admImportReviewBox'), open = box.hidden;
      box.hidden = !open; imp.setAttribute('aria-expanded', String(open));
      imp.textContent = open ? 'Close import' : '+ Import a review';
      if (open && $('admImportReviewProductSearch')) $('admImportReviewProductSearch').focus();
    }
  });
  function revStars(n) {
    var s = '';
    for (var i = 0; i < 5; i++) s += '<span class="' + (i < n ? 'on' : '') + '">★</span>';
    return '<span class="adm-rv-stars" aria-label="' + n + ' out of 5 stars">' + s + '</span>';
  }
  // Creator Store reviews are a thumbs up or down, never stars.
  function revThumb(r) {
    if (r.recommended == null) return '';
    var up = r.recommended;
    return '<span class="adm-rv-thumb ' + (up ? 'up' : 'down') + '">' + homeIcon(up ? 'thumb_up' : 'thumb_down', 14) + (up ? 'Recommends' : 'Doesn\'t recommend') + '</span>';
  }
  // Avatars come from other platforms: only a plain https address goes into a style attribute.
  function revImg(u) { u = String(u || ''); return /^https:\/\/[^\s'"()<>\\]+$/.test(u) ? u : ''; }
  function revAvg(list) { return list.length ? list.reduce(function (s, r) { return s + r.stars; }, 0) / list.length : null; }
  function renderRevOverview() {
    var vis = REVIEWS.filter(function (r) { return r.status !== 'hidden'; });
    var rated = vis.filter(function (r) { return r.stars > 0; });
    var avg = revAvg(rated);
    var now = Date.now(), m30 = vis.filter(function (r) { return now - Date.parse(r.date) < 30 * DAY_MS; }), p30 = vis.filter(function (r) { var a = now - Date.parse(r.date); return a >= 30 * DAY_MS && a < 60 * DAY_MS; });
    var avg30 = revAvg(m30.filter(function (r) { return r.stars > 0; }));
    var fresh = REVIEWS.filter(function (r) { return !r.adminReviewedAt; }).length, hidden = REVIEWS.length - vis.length;
    var waiting = REVIEWS.filter(function (r) { return r.hiddenReason === 'unmatched'; }).length;
    var d = p30.length ? (m30.length - p30.length) / p30.length * 100 : null;
    var grid = $('admRevKpis');
    if (grid) grid.innerHTML = [
      kpiCell({ label: 'Average rating', value: avg != null ? avg.toFixed(2) + '<span class="adm-star">★</span>' : '–', delta: '', sub: rated.length ? 'From ' + plural(rated.length, 'star rating') : 'No star ratings yet' }),
      kpiCell({ label: 'Reviews, 30 days', value: num(m30.length), delta: d == null || Math.abs(d) < 0.5 ? '' : '<span class="adm-kpi-delta ' + (d > 0 ? 'up' : 'down') + '">' + homeIcon(d > 0 ? 'arrow_upward' : 'arrow_downward', 13) + fmtPctAbs(d) + '</span><span class="adm-kpi-cmp">vs previous 30 days</span>', sub: avg30 != null ? avg30.toFixed(2) + '★ average this month' : '' }),
      kpiCell({ label: 'New to read', value: num(fresh), delta: '', sub: fresh ? 'Reading the list below marks them read' : 'All caught up' }),
      kpiCell({ label: 'Hidden', value: num(hidden), delta: '', sub: REVIEWS.length ? sharePct(hidden / REVIEWS.length * 100) + ' of all reviews' + (waiting ? ', ' + num(waiting) + ' with no product yet' : '') : '' })
    ].join('');
    var st = $('admRevStars');
    if (st) {
      var c = [0, 0, 0, 0, 0, 0];
      rated.forEach(function (r) { c[Math.max(1, Math.min(5, r.stars))]++; });
      var max = Math.max.apply(null, c.slice(1).concat([1]));
      st.innerHTML = rated.length ? '<div class="adm-bars">' + [5, 4, 3, 2, 1].map(function (n) {
        return '<div class="adm-bar-row"><span class="adm-bar-name">' + revStars(n) + '</span>' +
          '<span class="adm-bar-track" aria-hidden="true"><i style="width:' + (c[n] ? Math.max(1.5, c[n] / max * 100) : 0).toFixed(1) + '%;background:var(--warn)"></i></span>' +
          '<span class="adm-bar-val">' + num(c[n]) + '<small>' + sharePct(c[n] / rated.length * 100) + '</small></span></div>';
      }).join('') + '</div>' : anEmpty('No star ratings yet.');
    }
    var top = $('admRevTop');
    if (top) {
      var by = {};
      vis.forEach(function (r) {
        if (!r.productId) return;
        var b = by[r.productId] = by[r.productId] || { id: r.productId, title: r.productTitle, n: 0, sum: 0, rn: 0, up: 0 };
        b.n++;
        if (r.stars > 0) { b.sum += r.stars; b.rn++; } else if (r.recommended) b.up++;
      });
      var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || (b.rn ? b.sum / b.rn : 0) - (a.rn ? a.sum / a.rn : 0); }).slice(0, 6);
      top.innerHTML = list.length ? '<div class="adm-cust-list">' + list.map(function (b, i) {
        var p = findProduct(b.id);
        return '<div class="adm-cust-row adm-rv-top"><span class="adm-an-rank">' + (i + 1) + '</span><span class="adm-or-thumb"' + (p && p.image ? ' style="background-image:url(\'' + esc(cssUrl(p.image)) + '\')"' : '') + '></span>' +
          '<span class="adm-cust-name"><b title="' + esc(b.title) + '">' + esc(b.title) + '</b><small>' + plural(b.n, 'review') + '</small></span>' +
          '<span class="adm-an-pval adm-rv-avg">' + (b.rn ? (b.sum / b.rn).toFixed(1) + '<span class="adm-star">★</span>' : homeIcon('thumb_up', 13) + num(b.up)) + '</span></div>';
      }).join('') + '</div>' : anEmpty('No product reviews yet.');
    }
    var hc = $('admRevHiddenCount');
    if (hc) { hc.hidden = !hidden; hc.textContent = hidden ? num(hidden) + ' hidden' : ''; hc.title = ''; }
  }
  function renderReviews() {
    renderRevOverview();
    var seen = {};
    REVIEWS.forEach(function (r) { seen[revPlatform(r.source)] = true; });
    var order = ['coldd.dev', 'BuiltByBit', 'Creator Store', 'ClearlyDev', 'Parcel'];
    var plats = order.concat(Object.keys(seen).filter(function (p) { return order.indexOf(p) < 0; }).sort());
    if (plats.join('|') !== REV_PLATFORM_SIG) {
      REV_PLATFORM_SIG = plats.join('|');
      reviewPlatformDropdown.setOptions([{ value: 'all', label: 'Global' }].concat(plats.map(function (p) { return { value: p, label: p }; })), REVIEW_PLATFORM);
    }
    var rows = REVIEWS.filter(function (r) { return REVIEW_PLATFORM === 'all' || revPlatform(r.source) === REVIEW_PLATFORM; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    $('admReviewsList').innerHTML = rows.map(function (r) {
      var plat = revPlatform(r.source), img = revImg(r.avatar);
      var where = r.productTitle ? esc(r.productTitle) : r.listingName ? esc(untagName(r.listingName)) : 'General review';
      var actions = (r.status !== 'hidden' ? '<button class="btn btn-ghost adm-btn-sm adm-rev-hide" type="button">Hide</button>' :
          '<button class="btn btn-ghost adm-btn-sm adm-rev-show" type="button">Unhide</button>') +
        '<button class="btn btn-ghost adm-btn-sm adm-rev-reply-toggle" type="button">' + (r.reply ? 'Edit reply' : 'Reply') + '</button>' +
        (r.productId ? '<a class="btn btn-ghost adm-btn-sm" href="/product/' + encodeURIComponent(r.productId) + '/" target="_blank" rel="noopener">Go to product</a>' : '') +
        '<button class="btn btn-ghost adm-btn-sm adm-rev-delete" type="button">Delete</button>';
      return '<div class="adm-review adm-rv' + (r.status === 'hidden' ? ' is-hidden' : '') + '" data-id="' + r.id + '">' +
        '<div class="adm-rv-head">' +
          (img ? '<span class="adm-rv-av has-img" style="background-image:url(\'' + img + '\')" aria-hidden="true"></span>' : '<span class="adm-rv-av" aria-hidden="true">' + esc(String(r.user || '?').charAt(0).toUpperCase()) + '</span>') +
          '<span class="adm-rv-who"><b>' + esc(r.user) + '</b><small>' + where + ' · ' + esc(plat) + ' · ' + esc(fmtDate(new Date(r.date))) + '</small></span>' +
          (r.stars ? revStars(r.stars) : revThumb(r)) +
          (!r.adminReviewedAt || REV_NEW_SEEN[r.id] ? '<span class="dt-badge warn">New</span>' : '') +
          (r.hiddenReason === 'unmatched' ? '<span class="dt-badge warn" title="Shown without a product link; it links itself once a product with this name is on the site">No product yet</span>' : '') +
          (r.status === 'hidden' ? '<span class="dt-badge mute">Hidden</span>' : '') + '</div>' +
        (r.text ? '<p class="adm-review-text">' + esc(r.text) + '</p>' : '') +
        // Replies are shown on coldd.dev only; a reply left on the platform is imported once, when
        // the site has none.
        (r.reply ? '<div class="adm-review-reply"><strong>Your reply</strong><p>' + esc(r.reply.text) + '</p></div>' : '') +
        '<div class="adm-review-reply-form" hidden>' +
          '<textarea class="adm-input adm-textarea adm-rev-reply-input" rows="2" placeholder="Write a public reply to this review…">' + esc(r.reply ? r.reply.text : '') + '</textarea>' +
          '<button type="button" class="btn btn-primary adm-btn-sm adm-rev-reply-save">Save reply</button>' +
        '</div>' +
        (actions ? '<div class="adm-row-actions">' + actions + '</div>' : '') + '</div>';
    }).join('') || anEmpty(REVIEW_PLATFORM === 'all' ? 'No reviews yet.' : 'No reviews from ' + esc(REVIEW_PLATFORM) + ' yet.');

    // Reviews are public the moment they're posted. The owner reading this list is what clears
    // the "New reviews needing a look" task, like reading an inbox marks it read.
    var unseen = rows.filter(function (r) { return !r.adminReviewedAt && !REV_NEW_SEEN[r.id]; });
    if (unseen.length) revOwner().then(function (owner) {
      if (!owner || curPanel !== 'reviews') return;
      unseen.forEach(function (r) { REV_NEW_SEEN[r.id] = true; });
      return Promise.all(unseen.map(function (r) { return callModerateReview(r.dbId, 'seen'); })).then(refreshReviews);
    }).catch(function () {});
  }
  var reviewsList = $('admReviewsList');
  if (reviewsList) reviewsList.addEventListener('click', function (e) {
    var card = e.target.closest('.adm-review'); if (!card) return;
    var id = card.getAttribute('data-id');
    var r = REVIEWS.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    if (e.target.classList.contains('adm-rev-hide')) {
      var hidOn = r.productTitle || (r.listingName ? untagName(r.listingName) : 'the store');
      callModerateReview(r.dbId, 'hide').then(function () {
        logAudit('Hid review by ' + r.user + ' on "' + hidOn + '"');
        refreshReviews();
        // A hidden review can still be disputed on its platform: offer a task for it.
        return dialogConfirm('Would you like to add a task to dispute this?', { title: 'Review hidden', acceptLabel: 'Add task' });
      }).then(function (yes) {
        if (!yes) return;
        var rating = r.stars ? r.stars + '-star ' : r.recommended === false ? 'thumbs-down ' : '';
        var snippet = String(r.text || '').replace(/\s+/g, ' ').trim();
        var title = 'Dispute ' + r.user + '\'s ' + rating + 'review on ' + hidOn + ' (' + revPlatform(r.source) + ')' + (snippet ? ': "' + snippet + '"' : '');
        if (title.length > 300) title = title.slice(0, 296) + '..."';
        return window.coldSupabase.from('admin_todos').insert({ title: title, kind: 'review_dispute', label: 'Review dispute', created_by: ADMIN.id, created_by_name: currentRole().name })
          .select().single().then(function (res) {
            if (res.error) { admToast('Could not add the task: ' + res.error.message, false); return; }
            TODOS.push(res.data); renderWork();
            admToast('Task added to dispute the review.', true);
          });
      }).catch(function (err) { alert(err.message || 'Could not hide review.'); });
    } else if (e.target.classList.contains('adm-rev-show')) {
      callModerateReview(r.dbId, 'show').then(function () {
        logAudit('Unhid review by ' + r.user + ' on "' + (r.productTitle || r.listingName || 'the store') + '"');
        return refreshReviews();
      }).catch(function (err) { alert(err.message || 'Could not unhide review.'); });
    } else if (e.target.classList.contains('adm-rev-delete')) {
      // Gone for good: an imported review is also blocked so its platform's sync never brings it back.
      var on = r.productTitle || (r.listingName ? untagName(r.listingName) : 'the store');
      dialogConfirm('Delete ' + r.user + '\'s review on "' + on + '" for good? It is removed from coldd.dev' +
        (r.auto ? ' and will not be imported again from ' + revPlatform(r.source) : '') + '. This cannot be undone.',
        { title: 'Delete review', acceptLabel: 'Delete for good' }).then(function (ok) {
        if (!ok) return;
        return callModerateReview(r.dbId, 'delete').then(function () {
          logAudit('Deleted review by ' + r.user + ' on "' + on + '"');
          REVIEWS = REVIEWS.filter(function (x) { return x.id !== r.id; });
          renderReviews();
          return refreshReviews();
        });
      }).catch(function (err) { alert(err.message || 'Could not delete review.'); });
    } else if (e.target.classList.contains('adm-rev-reply-toggle')) {
      var form = card.querySelector('.adm-review-reply-form');
      form.hidden = !form.hidden;
      if (!form.hidden) form.querySelector('textarea').focus();
    } else if (e.target.classList.contains('adm-rev-reply-save')) {
      var text = card.querySelector('.adm-rev-reply-input').value.trim();
      callModerateReview(r.dbId, 'reply', text || null).then(function () {
        logAudit((text ? 'Replied to' : 'Removed reply on') + ' review by ' + r.user + ' on "' + r.productTitle + '"');
        return refreshReviews();
      }).catch(function (err) { alert(err.message || 'Could not save reply.'); });
    }
  });

  /* ---- Import a review (from another platform) ---- */
  var importReviewSearch = $('admImportReviewProductSearch');
  var importReviewResults = $('admImportReviewProductResults');
  var importReviewSlugInput = $('admImportReviewProductSlug');
  if (importReviewSearch) importReviewSearch.addEventListener('input', function () {
    importReviewSlugInput.value = '';
    var q = importReviewSearch.value.trim().toLowerCase();
    if (!q) { importReviewResults.hidden = true; return; }
    var matches = PRODUCTS_CACHE.filter(function (p) { return p.title.toLowerCase().indexOf(q) >= 0; }).slice(0, 8);
    importReviewResults.innerHTML = matches.map(function (p) {
      return '<button type="button" class="adm-dd-opt" data-slug="' + esc(p.id) + '" data-title="' + esc(p.title) + '">' + esc(p.title) + '</button>';
    }).join('') || '<div class="adm-dd-opt" style="opacity:.5;">No matches</div>';
    importReviewResults.hidden = false;
  });
  if (importReviewResults) importReviewResults.addEventListener('click', function (e) {
    var opt = e.target.closest('[data-slug]'); if (!opt) return;
    importReviewSlugInput.value = opt.getAttribute('data-slug');
    importReviewSearch.value = opt.getAttribute('data-title');
    importReviewResults.hidden = true;
  });
  document.addEventListener('click', function (e) {
    if (importReviewResults && !e.target.closest('#admImportReviewProductSearch') && !e.target.closest('#admImportReviewProductResults')) {
      importReviewResults.hidden = true;
    }
  });
  var importReviewStarsDropdown = makeDropdown($('admImportReviewStarsDD'), { valueInput: $('admImportReviewStars') });
  importReviewStarsDropdown.setOptions([
    { value: '5', label: '★★★★★ (5)' }, { value: '4', label: '★★★★ (4)' }, { value: '3', label: '★★★ (3)' },
    { value: '2', label: '★★ (2)' }, { value: '1', label: '★ (1)' }
  ], '5');
  var importReviewPlatformDropdown = makeDropdown($('admImportReviewPlatformDD'), { valueInput: $('admImportReviewPlatform') });
  importReviewPlatformDropdown.setOptions(['BuiltByBit', 'ClearlyDev', 'Discord', 'Creator Store', 'Other'], 'BuiltByBit');

  var importReviewForm = $('admImportReviewForm');
  if (importReviewForm) importReviewForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var msgEl = $('admImportReviewMsg');
    var slug = importReviewSlugInput.value;
    // Leaving the product box empty files it as a general review; typing something that was
    // never picked from the results is almost certainly a mistake, so that still errors.
    if (!slug && importReviewSearch.value.trim()) { if (msgEl) { msgEl.className = 'co-msg err show'; msgEl.textContent = 'Pick a product from the search results, or clear the box for a general review.'; } return; }
    var body = {
      slug: slug,
      byline: ($('admImportReviewByline') || { value: '' }).value.trim(),
      stars: $('admImportReviewStars').value,
      reviewerName: $('admImportReviewName').value.trim(),
      platform: $('admImportReviewPlatform').value,
      text: $('admImportReviewText').value.trim()
    };
    invokeAdminFn('admin-import-review', body, 'Could not import review.').then(function () {
      logAudit('Imported a ' + body.platform + ' review ' + (slug ? 'for "' + importReviewSearch.value + '"' : '(general, no product)'));
      importReviewForm.reset(); importReviewSlugInput.value = '';
      importReviewStarsDropdown.setValue('5'); importReviewPlatformDropdown.setValue('BuiltByBit');
      if (msgEl) { msgEl.className = 'co-msg show'; msgEl.textContent = 'Review imported and published.'; }
      return refreshReviews();
    }).catch(function (err) {
      if (msgEl) { msgEl.className = 'co-msg err show'; msgEl.textContent = err.message || 'Could not import review.'; }
    });
  });

  /* ================================================================
     USERS PANEL (+ manual product grants)
     ================================================================ */
  function userSpend(userId) {
    return ORDERS.filter(function (o) { return o.userId === userId && !o.isTest && o.status === 'completed'; }).reduce(function (s, o) { return s + o.total; }, 0);
  }
  // Completed only, matching userSpend above - counting every attempt
  // (including abandoned/pending ones that were never actually paid) made
  // this column contradict Spent right next to it: an account could show
  // "11 orders, $0.00 spent", which reads as broken/fake data even though
  // each number was individually accurate. The full total/pending/completed
  // breakdown is still available in the View more detail modal.
  function userOrderCount(userId) { return ORDERS.filter(function (o) { return o.userId === userId && !o.isTest && o.status === 'completed'; }).length; }
  // Cross-references the grant form's current user+product picks against
  // real paid orders, so an admin granting a duplicate finds out before
  // clicking Grant rather than after - flagged directly ("make a little
  // warning saying they already own it") rather than blocking the submit,
  // since re-granting is occasionally legitimate (account merges, a
  // support fix).
  function renderGrantOwnershipWarning() {
    var warn = $('admGrantOwnedWarn'); if (!warn) return;
    var userId = grantUserDropdown.getValue();
    var productIds = grantProductDropdown.getValue();
    if (!userId || !productIds.length) { warn.hidden = true; return; }
    var owned = productIds.filter(function (slug) {
      return ORDERS.some(function (o) {
        return o.userId === userId && !o.isTest && o.status === 'completed' &&
          (o.items || []).some(function (it) { return it.product_slug === slug; });
      });
    }).map(function (slug) { var p = findProduct(slug); return p ? p.title : slug; });
    warn.hidden = !owned.length;
    if (owned.length) warn.textContent = (owned.length === 1 ? owned[0] + ' is' : owned.join(', ') + ' are') + ' already owned by this user.';
  }
  var grantUserDropdown = makeDropdown($('admGrantUserDD'), { valueInput: $('admGrantUser'), placeholder: 'Select user', searchable: true, onChange: renderGrantOwnershipWarning });
  var grantProductDropdown = makeDropdown($('admGrantProductDD'), { valueInput: $('admGrantProduct'), placeholder: 'Select product(s)', searchable: true, multi: true, onChange: renderGrantOwnershipWarning });
  function userRowMenuHtml(u) {
    if (!can('admin')) return '';
    var items = ['<button type="button" class="adm-row-menu-item" data-action="view">View more</button>'];
    if (!u.isAdmin) {
      items.push('<button type="button" class="adm-row-menu-item" data-action="' + (u.status === 'active' ? 'ban' : 'unban') + '">' + (u.status === 'active' ? 'Ban' : 'Unban') + '</button>');
      items.push('<button type="button" class="adm-row-menu-item danger" data-action="remove">Remove account</button>');
    }
    return '<div class="adm-row-menu" data-id="' + esc(u.id) + '">' +
      '<button type="button" class="adm-row-menu-btn" aria-haspopup="true" aria-expanded="false" aria-label="User actions">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button>' +
      '<div class="adm-row-menu-list" hidden>' + items.join('') + '</div></div>';
  }
  function renderUsers() {
    var q = (($('admUserSearch') || {}).value || '').trim().toLowerCase();
    var rows = USERS.filter(function (u) {
      if (!q) return true;
      return [u.name, u.email, u.discordId, u.robloxId, u.referralCode, u.id].some(function (v) { return v && String(v).toLowerCase().indexOf(q) >= 0; });
    });
    $('admUsersBody').innerHTML = rows.map(function (u) {
      return '<tr data-id="' + u.id + '"><td>' + esc(u.name) + (u.isAdmin ? ' <span class="adm-sub">· admin</span>' : '') + '</td><td>' + esc(u.email) + '</td><td>' + fmtDate(new Date(u.joined)) + '</td><td>' + userOrderCount(u.id) + '</td><td>' + usd(userSpend(u.id)) + '</td>' +
        '<td>' + (u.status === 'active' ? '<span class="dt-badge ok">Active</span>' : '<span class="dt-badge err">Banned' + (u.banReason ? ' - ' + esc(u.banReason) : '') + '</span>') + '</td>' +
        '<td class="adm-row-actions">' + userRowMenuHtml(u) + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="adm-empty">No users match.</td></tr>';

    grantUserDropdown.setOptions(USERS.map(function (u) { return { value: u.id, label: u.name }; }).sort(function (a, b) { return a.label.localeCompare(b.label); }), grantUserDropdown.getValue());
    grantProductDropdown.setOptions(allProducts().map(function (p) { return { value: p.id, label: p.title }; }).sort(function (a, b) { return a.label.localeCompare(b.label); }), grantProductDropdown.getValue());
  }
  var usersBody = $('admUsersBody');
  // See the matching comment on the orders row-menu listener above - same
  // portal-to-<body> reason for listening on document instead of usersBody.
  if (usersBody) document.addEventListener('click', async function (e) {
    var menuBtn = e.target.closest('.adm-row-menu-btn');
    if (menuBtn) {
      var menu = menuBtn.closest('.adm-row-menu');
      if (!usersBody.contains(menu)) return;
      var wasOpen = menu.classList.contains('open');
      closeAllRowMenus();
      if (!wasOpen) openRowMenu(menu);
      return;
    }
    var actionBtn = e.target.closest('.adm-row-menu-item');
    if (!actionBtn) return;
    var listEl = actionBtn.closest('.adm-row-menu-list');
    var menuEl = listEl && listEl.__ownerMenu;
    if (!menuEl || !usersBody.contains(menuEl)) return;
    var id = menuEl.getAttribute('data-id');
    var u = USERS.filter(function (x) { return x.id === id; })[0]; if (!u) return;
    closeAllRowMenus();
    var action = actionBtn.getAttribute('data-action');

    if (!can('admin')) return;
    if (action === 'view') {
      openUserDetailModal(u);
    } else if (action === 'ban' || action === 'unban') {
      var willBan = action === 'ban';
      var reason = null;
      if (willBan) {
        reason = await dialogPrompt('Add the internal reason for banning ' + u.name + '.', 'Violated terms of service', { title: 'Ban user', inputLabel: 'Internal reason', acceptLabel: 'Ban user' });
        if (reason === null) return;
      } else if (!(await dialogConfirm('Restore access for ' + u.name + '?', { title: 'Unban user', acceptLabel: 'Unban user' }))) return;
      invokeAdminFn('admin-set-user-banned', { userId: u.id, banned: willBan, reason: reason }, 'Could not update user.').then(function () {
        logAudit((willBan ? 'Banned' : 'Unbanned') + ' user ' + u.name);
        return refreshUsers();
      }).catch(function (err) { alert(err.message || 'Could not update user.'); });
    } else if (action === 'remove') {
      openRemoveAccountModal(u);
    }
  });
  var userSearch = $('admUserSearch');
  if (userSearch) userSearch.addEventListener('input', renderUsers);

  // Full account record for support/legal requests ("what do we have on
  // this person") - everything mapProfileRow carries, plus the order
  // breakdown by status, all in one place instead of scattered across the
  // row's summary columns (which only ever showed completed orders/spend,
  // with no way to see pending/total from the table itself).
  var userDetailOverlay = $('admUserDetailOverlay');
  function closeUserDetailModal() { if (userDetailOverlay) userDetailOverlay.hidden = true; }
  if ($('admUserDetailClose')) $('admUserDetailClose').addEventListener('click', closeUserDetailModal);
  if (userDetailOverlay) userDetailOverlay.addEventListener('click', function (e) { if (e.target === userDetailOverlay) closeUserDetailModal(); });
  function openUserDetailModal(u) {
    if (!userDetailOverlay) return;
    var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    if ($('admUserDetailSub')) $('admUserDetailSub').textContent = u.name;
    set('admUdId', u.id);
    set('admUdEmail', u.email || '–');
    set('admUdJoined', fmtDate(new Date(u.joined)));
    set('admUdRole', u.isAdmin ? 'Admin' : (u.role || 'customer'));
    set('admUdStatus', u.status === 'banned' ? ('Banned' + (u.banReason ? ' - ' + u.banReason : '')) : 'Active');
    set('admUdVerified', u.emailVerified ? 'Yes' : 'No');
    set('admUdDiscord', u.discordId ? ('Linked (' + u.discordId + ')') : 'Not linked');
    set('admUdRoblox', u.robloxId ? ('Linked (' + u.robloxId + ')') : 'Not linked');
    set('admUdMarketing', u.marketingUnsubscribed ? 'Unsubscribed' : 'Subscribed');
    set('admUdRefCode', u.referralCode || '–');
    var userOrders = ORDERS.filter(function (o) { return o.userId === u.id; })
      .slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    set('admUdOrdersTotal', String(userOrders.length));
    set('admUdOrdersPaid', String(userOrders.filter(function (o) { return !o.isTest && o.status === 'completed'; }).length));
    set('admUdOrdersPending', String(userOrders.filter(function (o) { return o.status === 'pending'; }).length));
    set('admUdSpent', usd(userSpend(u.id)));

    // The pop-out this replaces only ever showed counts - this is the
    // actual per-order record (what, when, how much, whether it went
    // through) behind "11 pending orders", so support/ops can see what's
    // really happening for this customer instead of guessing from a number.
    var ordersListEl = $('admUdOrdersList');
    if (ordersListEl) {
      ordersListEl.innerHTML = userOrders.length ? userOrders.map(function (o) {
        var badgeClass = !o.isTest && o.status === 'completed' ? 'ok' : o.status === 'pending' ? 'warn' : 'err';
        var amount = o.currency === 'robux' ? (o.totalRobux ? o.totalRobux.toLocaleString('en-US') + ' R$' : usd(o.total)) : usd(o.total);
        return '<div class="adm-ud-order-row">' +
          '<span class="adm-ud-order-date">' + fmtDate(new Date(o.date)) + '</span>' +
          '<span class="adm-ud-order-title">' + esc(o.title) + '</span>' +
          '<span class="adm-ud-order-total">' + esc(amount) + '</span>' +
          '<span class="dt-badge ' + badgeClass + '">' + esc(o.status) + '</span>' +
          '</div>';
      }).join('') : '<p class="adm-empty">No orders yet.</p>';
    }

    // Same already-collected data the abandoned-cart recovery emails run
    // on (public.cart_snapshots) - not a new tracking surface, just
    // surfacing it here too instead of only in the separate Marketing
    // panel. Matched by user_id first (reliable for anyone signed in when
    // they left items in cart); email is a fallback for the rare case a
    // snapshot was written before the row picked up a user_id.
    var cartSection = $('admUdCartSection');
    var cart = ABANDONED.filter(function (c) { return c.userId === u.id || (u.email && c.email === u.email); })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); })[0];
    if (cartSection) {
      if (cart) {
        cartSection.hidden = false;
        var cartHtml = '<div class="adm-ud-cart-row">' +
          (cart.image ? '<img src="' + esc(cart.image) + '" alt="" />' : '') +
          '<div class="adm-ud-cart-info"><div class="adm-ud-cart-title">' + esc(cart.title) + '</div>' +
          '<div class="adm-ud-cart-meta">Last active ' + fmtDate(new Date(cart.date)) +
          (cart.abandonedStep != null ? ' · left at checkout step ' + cart.abandonedStep : '') +
          (cart.recoveryEmailSentAt ? ' · recovery email sent ' + fmtDate(new Date(cart.recoveryEmailSentAt)) : ' · no recovery email sent yet') +
          '</div></div><span class="adm-ud-cart-value">' + usd(cart.value) + '</span></div>';
        cartSection.querySelector('#admUdCartActivity').innerHTML = cartHtml;
      } else {
        cartSection.hidden = true;
      }
    }

    renderUserLicences(u, userOrders);
    renderUserTools(u);
    userDetailOverlay.hidden = false;
  }

  // Licences this person holds right now: every item on a paid order, with a Revoke button (admin or owner).
  // Revoking is per order, the same action the Orders panel already has (the order becomes "revoked").
  function renderUserLicences(u, userOrders) {
    var box = $('admUdLicences'); if (!box) return;
    var paid = userOrders.filter(function (o) { return !o.isTest && o.status === 'completed'; });
    if (!paid.length) { box.innerHTML = '<p class="adm-empty">No active licences.</p>'; return; }
    box.innerHTML = paid.map(function (o) {
      var items = (o.items && o.items.length ? o.items : [{ title: o.title, licence: o.licence }]);
      return '<div class="adm-ud-lic-order">' +
        '<div class="adm-ud-lic-items">' + items.map(function (it) {
          return '<div class="adm-ud-lic-item"><span>' + esc(it.title || 'Item') + '</span><span class="adm-sub">' + (it.licence === 'resell' ? 'Resell licence' : 'Standard licence') + '</span></div>';
        }).join('') + '</div>' +
        '<span class="adm-sub">' + fmtDate(new Date(o.date)) + '</span>' +
        (can('admin') ? '<button type="button" class="btn btn-ghost adm-btn-sm adm-ud-revoke" data-order="' + esc(o.id) + '">Revoke</button>' : '') +
        '</div>';
    }).join('');
  }

  // Edit-account tools: admin and owner only (the server re-checks the role and protects staff accounts).
  var userToolsTarget = null;
  function userToolsMsg(text, ok) { var el = $('admUdToolsMsg'); if (el) { el.textContent = text || ''; el.classList.toggle('err', !!text && !ok); } }
  function renderUserTools(u) {
    userToolsTarget = u;
    var sec = $('admUdToolsSection'); if (!sec) return;
    sec.hidden = !can('admin');
    if ($('admUdUsername')) $('admUdUsername').value = u.name || '';
    if ($('admUdPassword')) $('admUdPassword').value = '';
    userToolsMsg('');
  }
  (function () {
    var lic = $('admUdLicences');
    if (lic) lic.addEventListener('click', function (e) {
      var btn = e.target.closest('.adm-ud-revoke'); if (!btn || !can('admin') || !userToolsTarget) return;
      var orderId = btn.getAttribute('data-order');
      dialogConfirm('Revoke this licence? ' + userToolsTarget.name + ' will lose access to the files on this order and be notified.', { title: 'Revoke licence', acceptLabel: 'Revoke' }).then(function (ok) {
        if (!ok) return;
        btn.disabled = true;
        callManageOrder(orderId, 'revoke', 'Licence revoked by staff').then(function () {
          logAudit('Revoked the licence on order ' + String(orderId).slice(0, 8) + ' for ' + userToolsTarget.name);
          admToast('Licence revoked', true);
          return refreshOrders();
        }).then(function () { openUserDetailModal(userToolsTarget); }).catch(function (err) { btn.disabled = false; admToast((err && err.message) || 'Could not revoke the licence', false); });
      });
    });
    function call(body, okText) {
      if (!userToolsTarget || !can('admin')) return Promise.resolve();
      userToolsMsg('Saving…', true);
      body.userId = userToolsTarget.id;
      return invokeAdminFn('admin-manage-user', body, 'Could not update the account.').then(function () {
        userToolsMsg(okText, true); admToast(okText, true); return refreshUsers();
      }).catch(function (err) { userToolsMsg((err && err.message) || 'Could not update the account.', false); });
    }
    var saveName = $('admUdSaveUsername');
    if (saveName) saveName.addEventListener('click', function () {
      var v = ($('admUdUsername').value || '').trim();
      call({ action: 'updateProfile', username: v }, 'Username updated').then(function () { if (userToolsTarget) userToolsTarget.name = v || userToolsTarget.name; });
    });
    var setPw = $('admUdSetPassword');
    if (setPw) setPw.addEventListener('click', function () {
      var pw = $('admUdPassword').value;
      if (!userToolsTarget) return;
      if (pw.length < 8) { userToolsMsg('Use at least 8 characters.', false); return; }
      dialogConfirm('Set a new password for ' + userToolsTarget.name + '? Their old password stops working immediately.', { title: 'Set password', acceptLabel: 'Set password' }).then(function (ok) {
        if (!ok) return;
        call({ action: 'setPassword', password: pw }, 'Password updated').then(function () { $('admUdPassword').value = ''; });
      });
    });
    var clearAv = $('admUdClearAvatar');
    if (clearAv) clearAv.addEventListener('click', function () {
      if (!userToolsTarget) return;
      dialogConfirm('Remove ' + userToolsTarget.name + '\'s profile picture?', { title: 'Remove picture', acceptLabel: 'Remove' }).then(function (ok) {
        if (ok) call({ action: 'updateProfile', clearAvatar: true }, 'Profile picture removed');
      });
    });
    var addRes = $('admUdAddReseller');
    if (addRes) addRes.addEventListener('click', function () {
      if (!userToolsTarget) return;
      var u = userToolsTarget;
      if (userDetailOverlay) userDetailOverlay.hidden = true;
      openResellerEditor({ id: '', orderItemId: '', userId: u.id, onboarded: false, accountEmail: u.email, accountName: u.name });
    });
  })();

  // Replaces the stacked native confirm()+prompt() pair this used to be -
  // a plain browser prompt for a "type REMOVE to confirm" step reads as
  // broken/unstyled next to the rest of the panel, and stacking two
  // native dialogs for one destructive action was clunky regardless.
  var removeAcctOverlay = $('admRemoveAcctOverlay');
  var removeAcctSub = $('admRemoveAcctSub');
  var removeAcctInput = $('admRemoveAcctInput');
  var removeAcctMsg = $('admRemoveAcctMsg');
  var removeAcctConfirm = $('admRemoveAcctConfirm');
  var removeAcctCancel = $('admRemoveAcctCancel');
  var removeAcctClose = $('admRemoveAcctClose');
  var removeAcctTarget = null;
  function closeRemoveAcctModal() {
    if (removeAcctOverlay) removeAcctOverlay.hidden = true;
    removeAcctTarget = null;
    if (removeAcctInput) removeAcctInput.value = '';
    if (removeAcctMsg) removeAcctMsg.textContent = '';
    if (removeAcctConfirm) { removeAcctConfirm.disabled = true; removeAcctConfirm.textContent = 'Remove account'; }
  }
  function openRemoveAccountModal(u) {
    if (!removeAcctOverlay) return;
    removeAcctTarget = u;
    if (removeAcctSub) removeAcctSub.textContent = 'Permanently remove ' + u.name + '\'s account? This deletes their login, profile, and everything tied to it - it cannot be undone. Their past orders stay on record.';
    if (removeAcctInput) removeAcctInput.value = '';
    if (removeAcctMsg) removeAcctMsg.textContent = '';
    if (removeAcctConfirm) removeAcctConfirm.disabled = true;
    removeAcctOverlay.hidden = false;
    if (removeAcctInput) removeAcctInput.focus();
  }
  if (removeAcctInput) removeAcctInput.addEventListener('input', function () {
    if (removeAcctConfirm) removeAcctConfirm.disabled = removeAcctInput.value !== 'REMOVE';
  });
  if (removeAcctCancel) removeAcctCancel.addEventListener('click', closeRemoveAcctModal);
  if (removeAcctClose) removeAcctClose.addEventListener('click', closeRemoveAcctModal);
  if (removeAcctOverlay) removeAcctOverlay.addEventListener('click', function (e) { if (e.target === removeAcctOverlay) closeRemoveAcctModal(); });
  if (removeAcctConfirm) removeAcctConfirm.addEventListener('click', function () {
    if (!removeAcctTarget || removeAcctInput.value !== 'REMOVE') return;
    var u = removeAcctTarget;
    removeAcctConfirm.disabled = true;
    removeAcctConfirm.textContent = 'Removing…';
    invokeAdminFn('admin-delete-user', { userId: u.id }, 'Could not remove the account.').then(function () {
      logAudit('Removed account for ' + u.name + ' (' + u.email + ')');
      closeRemoveAcctModal();
      return refreshUsers();
    }).catch(function (err) {
      removeAcctConfirm.disabled = false;
      removeAcctConfirm.textContent = 'Remove account';
      if (removeAcctMsg) removeAcctMsg.textContent = err.message || 'Could not remove the account.';
    });
  });

  var grantForm = $('admGrantForm');
  if (grantForm) grantForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('support')) return;
    var userId = $('admGrantUser').value;
    var products = grantProductDropdown.getValue().map(findProduct).filter(Boolean);
    var u = USERS.filter(function (x) { return x.id === userId; })[0];
    if (!u || !products.length) return;
    var msg = $('admGrantMsg');
    var submitBtn = grantForm.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    // One grant call per product - admin-grant-product only ever writes a
    // single order+order_item (mirroring one real checkout), and granting
    // several products still needs to show up as several distinct
    // purchase-history rows, not one row claiming multiple items.
    var chain = products.reduce(function (p, product) {
      return p.then(function () {
        return invokeAdminFn('admin-grant-product', { userId: u.id, productId: product.dbId }, 'Could not grant "' + product.title + '".');
      });
    }, Promise.resolve());
    chain.then(function () {
      var names = products.map(function (p) { return p.title; }).join(', ');
      logAudit('Manually granted ' + names + ' to ' + u.name);
      if (msg) { msg.textContent = 'Granted ' + names + ' to ' + u.name + '.'; setTimeout(function () { msg.textContent = ''; }, 3000); }
      if (submitBtn) submitBtn.disabled = false;
      grantProductDropdown.setValue([]);
      renderGrantOwnershipWarning();
      return refreshOrders();
    }).catch(function (err) {
      if (submitBtn) submitBtn.disabled = false;
      if (msg) msg.textContent = err.message || 'Could not grant the product(s).';
    });
  });

  /* ================================================================
     SALES & DISCOUNTS PANEL (Sale Events + Discount Codes)
     ================================================================ */
  function buildScopeOptions() {
    var out = [{ value: 'sitewide', label: 'Sitewide' }];
    Object.keys(CATEGORIES_BY_PLATFORM).forEach(function (platform) {
      out.push({ value: 'platform:' + platform, label: platform + ' - All categories' });
      CATEGORIES_BY_PLATFORM[platform].forEach(function (cat) {
        out.push({ value: 'category:' + platform + ':' + cat, label: platform + ' - ' + cat });
      });
    });
    return out;
  }
  function parseScopeValue(value) {
    var parts = String(value || 'sitewide').split(':');
    if (parts[0] === 'platform') return { scope: 'platform', platform: parts[1], category: null };
    if (parts[0] === 'category') return { scope: 'category', platform: parts[1], category: parts.slice(2).join(':') };
    return { scope: 'sitewide', platform: null, category: null };
  }
  function scopeValueFor(item) {
    if (item.scope === 'platform') return 'platform:' + item.platform;
    if (item.scope === 'category') return 'category:' + item.platform + ':' + item.category;
    return 'sitewide';
  }
  function scopeLabel(item) {
    if (item.scope === 'platform') return item.platform;
    if (item.scope === 'category') return item.platform + ': ' + item.category;
    return 'Sitewide';
  }
  function productsInScope(scopeInfo) {
    return PRODUCTS_CACHE.filter(function (p) {
      if (scopeInfo.scope === 'platform') return p.platform === scopeInfo.platform;
      if (scopeInfo.scope === 'category') return p.platform === scopeInfo.platform && p.cat === scopeInfo.category;
      return true; // sitewide
    });
  }
  // Checked against product_legal (min_sale_usd / max_discount_pct /
  // disallow_sales) before a sale event or coupon can be saved, so a
  // broad-scope discount can never silently undercut a product's
  // contractual minimum price, exceed its allowed discount percentage, or
  // discount one explicitly marked as not-for-sale.
  function legalViolations(scopeInfo, discountedPriceFor) {
    var disallowed = [], belowMin = [], notFreeable = [], overMaxPct = [], excludeSlugs = [];
    productsInScope(scopeInfo).forEach(function (p) {
      // Already free: a discount doesn't change it, so it never blocks or needs leaving out.
      if (!(p.priceNum > 0)) return;
      var legal = p.legal || {};
      var n0 = disallowed.length + notFreeable.length + belowMin.length + overMaxPct.length;
      check(p, legal);
      if (disallowed.length + notFreeable.length + belowMin.length + overMaxPct.length > n0) excludeSlugs.push(p.id);
    });
    function check(p, legal) {
      if (legal.disallowSales) { disallowed.push(p.title); return; }
      var discounted = discountedPriceFor(p.priceNum);
      if (discounted <= 0 && !legal.canBeFree) { notFreeable.push(p.title); return; }
      if (legal.minSaleUsd != null && discounted < Number(legal.minSaleUsd)) belowMin.push(p.title + ' (min $' + Number(legal.minSaleUsd).toFixed(2) + ')');
      var maxPct = Number(legal.maxDiscountPct) || 0;
      if (maxPct > 0 && p.priceNum > 0 && discounted < p.priceNum * (1 - maxPct / 100) - 0.001) {
        overMaxPct.push(p.title + ' (max ' + maxPct + '% off)');
      }
    }
    return { disallowed: disallowed, belowMin: belowMin, notFreeable: notFreeable, overMaxPct: overMaxPct, excludeSlugs: excludeSlugs,
      ok: !disallowed.length && !belowMin.length && !notFreeable.length && !overMaxPct.length };
  }
  // What a sale or code will leave alone, for the confirm before saving it.
  function legalLeaveOutMessage(v, isCode) {
    function list(a) { return a.slice(0, 4).join(', ') + (a.length > 4 ? ' and ' + (a.length - 4) + ' more' : ''); }
    var parts = [];
    if (v.disallowed.length) parts.push(v.disallowed.length + ' marked "do not discount" (' + list(v.disallowed) + ')');
    if (v.notFreeable.length) parts.push(v.notFreeable.length + ' that would become free but aren\'t allowed to be (' + list(v.notFreeable) + ')');
    if (v.belowMin.length) parts.push(v.belowMin.length + ' that would go below their minimum price (' + list(v.belowMin) + ')');
    if (v.overMaxPct && v.overMaxPct.length) parts.push(v.overMaxPct.length + ' over their maximum discount (' + list(v.overMaxPct) + ')');
    var n = v.excludeSlugs.length;
    return (isCode
      ? 'This code will be capped on ' + n + (n === 1 ? ' product' : ' products') + ' so it never breaks their price limits: '
      : n + (n === 1 ? ' product sits' : ' products sit') + ' this sale out and keep their normal price: ') + parts.join('; ') + '. Everything else gets the full discount.';
  }
  function legalViolationMessage(v) {
    var parts = [];
    if (v.disallowed.length) parts.push(v.disallowed.length + ' product(s) marked "do not discount": ' + v.disallowed.slice(0, 5).join(', ') + (v.disallowed.length > 5 ? '…' : ''));
    if (v.notFreeable.length) parts.push(v.notFreeable.length + ' product(s) would be discounted to $0 but aren\'t allowed to be free: ' + v.notFreeable.slice(0, 5).join(', ') + (v.notFreeable.length > 5 ? '…' : ''));
    if (v.belowMin.length) parts.push(v.belowMin.length + ' product(s) would fall below their minimum sale price: ' + v.belowMin.slice(0, 5).join(', ') + (v.belowMin.length > 5 ? '…' : ''));
    if (v.overMaxPct && v.overMaxPct.length) parts.push(v.overMaxPct.length + ' product(s) would exceed their maximum allowed discount: ' + v.overMaxPct.slice(0, 5).join(', ') + (v.overMaxPct.length > 5 ? '…' : ''));
    return 'Can\'t save - ' + parts.join('; ') + '.';
  }

  var salesTypeToggle = $('admSalesTypeToggle');
  if (salesTypeToggle) salesTypeToggle.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-sales-type-btn'); if (!btn) return;
    var type = btn.getAttribute('data-type');
    salesTypeToggle.querySelectorAll('.adm-sales-type-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
    $('admSalesEventsView').hidden = type !== 'events';
    $('admDiscountCodesView').hidden = type !== 'codes';
    $('admBundleDealsView').hidden = type !== 'bundles';
    $('admHomepageView').hidden = type !== 'homepage';
    if (type === 'homepage') { renderHomepageTab(); loadWeeklyDealsSettings(); loadHomeBundles(); }
    if (type === 'bundles') { renderBundleDeals(); if (window.__admLoadBundlesTab) window.__admLoadBundlesTab(); }
  });

  /* Bundles - curated, permanent and public (admin-upsert-bundle). Built by hand, or started from a
     suggestion matched on genre / keywords. Every bundle is checked server-side against each product's
     price limits (minimum sale price, maximum discount, "do not discount") before it can be saved, and the
     form shows the highest discount the chosen products allow as soon as they are picked. */
  var BUNDLE_MAX_PCT_UI = 60;
  function bundleProd(slug) { return allProducts().filter(function (p) { return p.id === slug; })[0] || null; }
  function bundleRound2(n) { return Math.round(n * 100) / 100; }
  // Same rule as the storefront and the server: the most popular product is the cover.
  function bundlePopular(prods) {
    return prods.slice().sort(function (a, b) { return ((b.reviews || 0) * 10 + (b.rating || 0)) - ((a.reviews || 0) * 10 + (a.rating || 0)); })[0] || null;
  }
  function bundlePrices(slugs, pct) {
    var list = 0, sale = 0;
    slugs.forEach(function (sl) { var p = bundleProd(sl); if (!p) return; list += p.price; sale += bundleRound2(p.price * (1 - pct / 100)); });
    return { list: bundleRound2(list), sale: bundleRound2(sale) };
  }
  var curatedBundles = [];
  function renderCuratedBundles() {
    var el = $('admCuratedBundlesBody'); if (!el) return;
    el.innerHTML = '<tr><td colspan="6" class="adm-empty">Loading…</td></tr>';
    invokeAdminFn('admin-upsert-bundle', { action: 'list' }, 'Could not load bundles.').then(function (data) {
      curatedBundles = data.bundles || [];
      el.innerHTML = curatedBundles.map(function (b) {
        var prods = (b.slugs || []).map(bundleProd).filter(Boolean);
        var cover = bundleProd(b.cover_slug) || bundlePopular(prods);
        var pr = bundlePrices(b.slugs || [], Number(b.bundle_pct) || 0);
        return '<tr data-token="' + esc(b.token) + '">' +
          '<td><div class="adm-bundle-cell"><span class="adm-bundle-thumb" style="background-image:url(\'' + esc(cssUrl(cover ? cover.image : '')) + '\')"></span>' +
            '<div><div class="adm-bundle-name">' + esc(b.title || '') + '</div>' + (b.description ? '<div class="adm-bundle-sub">' + esc(b.description) + '</div>' : '') + '</div></div></td>' +
          '<td>' + esc((b.slugs || []).map(function (sl) { var p = bundleProd(sl); return p ? p.title : sl; }).join(', ')) + '</td>' +
          '<td>-' + esc(Math.round(b.bundle_pct)) + '%</td>' +
          '<td><span class="adm-bundle-was">' + usd(pr.list) + '</span> ' + usd(pr.sale) + '</td>' +
          '<td>' + (b.active ? '<span class="dt-badge ok">Active</span>' : '<span class="dt-badge">Off</span>') + '</td>' +
          '<td class="adm-row-actions"><button class="btn btn-ghost adm-btn-sm adm-bundle-edit" type="button">Edit</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-bundle-del" type="button">Delete</button></td></tr>';
      }).join('') || '<tr><td colspan="6" class="adm-empty">No bundles yet. Create one, or start from a suggestion below.</td></tr>';
    }).catch(function (err) { el.innerHTML = '<tr><td colspan="6" class="adm-empty">' + esc(err.message) + '</td></tr>'; });
  }

  var bundleEditorEl = $('admBundleEditor');
  if (bundleEditorEl) {
    var bundleProdDD = makeDropdown($('admBundleProductsDD'), {
      valueInput: $('admBundleProducts'), placeholder: 'Select products', searchable: true, multi: true,
      onChange: function () { onBundleProductsChanged(); }
    });
    var bundleCoverDD = makeDropdown($('admBundleCoverDD'), {
      valueInput: $('admBundleCover'), placeholder: 'Most popular product (automatic)',
      onChange: function () { renderBundlePreview(); }
    });
    var bundleLimit = { maxPct: BUNDLE_MAX_PCT_UI, blockers: [], loaded: false };
    var bundleLimitTimer = null, bundleLimitSeq = 0;

    function bundleSelectedSlugs() { return (bundleProdDD.getValue() || []).slice(); }
    function refreshBundleProductOptions() {
      var opts = allProducts().filter(function (p) { return p.visible && p.price > 0; })
        .sort(function (a, b) { return a.title.localeCompare(b.title); })
        .map(function (p) { return { value: p.id, label: p.title + ' (' + usd(p.price) + ')' }; });
      // Keep any already-selected product visible even if it has since been hidden.
      bundleSelectedSlugs().forEach(function (sl) {
        if (!opts.some(function (o) { return o.value === sl; })) { var p = bundleProd(sl); opts.push({ value: sl, label: (p ? p.title : sl) }); }
      });
      bundleProdDD.setOptions(opts, bundleSelectedSlugs());
    }
    function refreshBundleCoverOptions() {
      var cur = $('admBundleCover').value;
      var sel = bundleSelectedSlugs();
      var opts = [{ value: '', label: 'Most popular product (automatic)' }].concat(sel.map(function (sl) { var p = bundleProd(sl); return { value: sl, label: p ? p.title : sl }; }));
      bundleCoverDD.setOptions(opts, sel.indexOf(cur) >= 0 ? cur : '');
    }
    function onBundleProductsChanged() {
      refreshBundleCoverOptions();
      renderBundlePreview();
      // The limit comes from the server (it reads each product's private price limits).
      clearTimeout(bundleLimitTimer);
      var sel = bundleSelectedSlugs();
      if (sel.length < 1) { bundleLimit = { maxPct: BUNDLE_MAX_PCT_UI, blockers: [], loaded: false }; renderBundleLimit(); return; }
      var seq = ++bundleLimitSeq;
      bundleLimitTimer = setTimeout(function () {
        invokeAdminFn('admin-upsert-bundle', { action: 'limits', productSlugs: sel }, 'Could not check price limits.').then(function (d) {
          if (seq !== bundleLimitSeq) return;
          bundleLimit = { maxPct: d.maxPct, blockers: d.blockers || [], loaded: true };
          renderBundleLimit();
        }).catch(function () { if (seq === bundleLimitSeq) { bundleLimit.loaded = false; renderBundleLimit(); } });
      }, 250);
    }
    function renderBundleLimit() {
      var box = $('admBundleLimit'); if (!box) return;
      var sel = bundleSelectedSlugs();
      var pct = Number($('admBundleDiscount').value) || 0;
      var platforms = {}; sel.forEach(function (sl) { var p = bundleProd(sl); if (p) platforms[p.platform] = true; });
      var msgs = [], bad = false;
      if (Object.keys(platforms).length > 1) { msgs.push("A bundle can't mix Roblox and Minecraft products."); bad = true; }
      if (bundleLimit.loaded && sel.length) {
        if (bundleLimit.maxPct < 1) {
          bad = true;
          var b0 = bundleLimit.blockers[0];
          msgs.push("This set can't be discounted: " + (b0 ? (b0.title + ' ' + b0.reason + '.') : 'a product has a price limit.'));
        } else {
          msgs.push('Highest discount this set allows: <b>' + bundleLimit.maxPct + '%</b>' + (bundleLimit.blockers.length ? ' (' + esc(bundleLimit.blockers[0].title) + ' ' + esc(bundleLimit.blockers[0].reason) + ')' : '') + '.');
          if (pct > bundleLimit.maxPct) { bad = true; msgs.push(pct + '% would take a product below its price limit. Lower the discount to ' + bundleLimit.maxPct + '% or less.'); }
        }
      }
      box.hidden = !msgs.length;
      box.classList.toggle('bad', bad);
      box.innerHTML = msgs.map(function (m) { return '<div>' + (m.indexOf('<b>') >= 0 ? m : esc(m)) + '</div>'; }).join('');
    }
    function renderBundlePreview() {
      var box = $('admBundlePreview'); if (!box) return;
      var sel = bundleSelectedSlugs(), prods = sel.map(bundleProd).filter(Boolean);
      var pct = Number($('admBundleDiscount').value) || 0;
      if (prods.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
      var coverSlug = $('admBundleCover').value;
      var cover = bundleProd(coverSlug) || bundlePopular(prods);
      var pr = bundlePrices(sel, pct);
      var behind = prods.filter(function (p) { return p !== cover; }).slice(0, 2);
      box.hidden = false;
      box.innerHTML = '<div class="adm-bundle-preview-label">Preview</div>' +
        '<div class="pd-bundle-card"><div class="pd-bundle-art">' +
        behind.map(function (x, k) { return '<span class="pd-bundle-back pd-bundle-back-' + (k + 1) + '" style="background-image:url(\'' + esc(cssUrl(x.image)) + '\')"></span>'; }).join('') +
        '<span class="pd-bundle-cover" style="background-image:url(\'' + esc(cssUrl(cover.image)) + '\')">' +
          '<span class="p-off">' + (pct > 0 ? '-' + Math.round(pct) + '%' : 'Bundle') + '</span>' +
          '<span class="pd-bundle-price"><b>' + usd(pr.sale) + '</b><s>' + usd(pr.list) + '</s></span></span></div>' +
        '<h3 class="pd-bundle-name">' + esc($('admBundleTitle').value || 'Bundle title') + '</h3>' +
        ($('admBundleDesc').value ? '<p class="pd-bundle-desc">' + esc($('admBundleDesc').value) + '</p>' : '') + '</div>';
    }
    function renderBundleTemplates(titles, descs) {
      function fill(id, list, targetId) {
        var box = $(id); if (!box) return;
        if (!list || !list.length) { box.hidden = true; box.innerHTML = ''; return; }
        box.hidden = false;
        box.innerHTML = '<span class="adm-tpl-label">Templates</span>' + list.map(function (t, k) {
          return '<button type="button" class="adm-tpl-chip" data-k="' + k + '">' + esc(t) + '</button>';
        }).join('');
        box.onclick = function (e) {
          var b = e.target.closest('.adm-tpl-chip'); if (!b) return;
          $(targetId).value = list[+b.getAttribute('data-k')];
          renderBundlePreview();
        };
      }
      fill('admBundleTitleTpl', titles, 'admBundleTitle');
      fill('admBundleDescTpl', descs, 'admBundleDesc');
    }
    function openBundleEditor(d) {
      d = d || {};
      $('admBundleToken').value = d.token || '';
      $('admBundleTitle').value = d.title || '';
      $('admBundleDesc').value = d.description || '';
      $('admBundleDiscount').value = d.pct != null ? d.pct : '';
      $('admBundleActive').checked = d.active !== false;
      $('admBundleFormTitle').textContent = d.heading || (d.token ? 'Edit bundle' : 'New bundle');
      $('admBundleSubmitBtn').textContent = d.token ? 'Save changes' : 'Create bundle';
      $('admBundleMsg').textContent = '';
      bundleProdDD.setValue(d.slugs || [], true);
      refreshBundleProductOptions();
      $('admBundleCover').value = d.cover || '';
      refreshBundleCoverOptions();
      bundleCoverDD.setValue(d.cover || '', true);
      renderBundleTemplates(d.titleOptions, d.descriptionOptions);
      bundleLimit = { maxPct: BUNDLE_MAX_PCT_UI, blockers: [], loaded: false };
      renderBundleLimit(); renderBundlePreview();
      bundleEditorEl.hidden = false;
      onBundleProductsChanged();
      bundleEditorEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
      $('admBundleTitle').focus({ preventScroll: true });
    }
    function closeBundleEditor() { bundleEditorEl.hidden = true; }
    $('admBundleNew').addEventListener('click', function () { openBundleEditor({}); });
    $('admBundleCancelBtn').addEventListener('click', closeBundleEditor);
    ['admBundleTitle', 'admBundleDesc'].forEach(function (id) { $(id).addEventListener('input', renderBundlePreview); });
    $('admBundleDiscount').addEventListener('input', function () { renderBundleLimit(); renderBundlePreview(); });

    $('admBundleForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('admBundleMsg'), sel = bundleSelectedSlugs();
      var pct = Math.round(Number($('admBundleDiscount').value) || 0);
      var err = !$('admBundleTitle').value.trim() ? 'Enter a title.'
        : sel.length < 2 ? 'Pick at least 2 products.'
        : sel.length > 12 ? 'A bundle can have at most 12 products.'
        : !(pct >= 1 && pct <= BUNDLE_MAX_PCT_UI) ? 'Enter a discount between 1% and ' + BUNDLE_MAX_PCT_UI + '%.' : '';
      if (err) { msg.textContent = err; return; }
      var btn = $('admBundleSubmitBtn'); btn.disabled = true; msg.textContent = 'Saving…';
      invokeAdminFn('admin-upsert-bundle', {
        action: 'upsert',
        token: $('admBundleToken').value || undefined,
        title: $('admBundleTitle').value.trim(),
        description: $('admBundleDesc').value.trim(),
        productSlugs: sel,
        coverSlug: $('admBundleCover').value || undefined,
        discountPct: pct,
        active: $('admBundleActive').checked
      }, 'Could not save.').then(function () {
        btn.disabled = false; msg.textContent = '';
        admToast('Bundle saved', true);
        logAudit('Saved bundle "' + $('admBundleTitle').value.trim() + '"');
        closeBundleEditor(); renderCuratedBundles(); renderBundleSuggestions();
      }).catch(function (e2) { btn.disabled = false; msg.textContent = e2.message; });
    });

    $('admCuratedBundlesBody').addEventListener('click', async function (e) {
      var tr = e.target.closest('tr[data-token]'); if (!tr) return;
      var token = tr.getAttribute('data-token');
      var b = curatedBundles.filter(function (x) { return x.token === token; })[0];
      if (e.target.closest('.adm-bundle-del')) {
        if (!(await dialogConfirm('Delete this bundle? This cannot be undone.', { title: 'Delete bundle', acceptLabel: 'Delete bundle' }))) return;
        invokeAdminFn('admin-upsert-bundle', { action: 'delete', token: token }, 'Delete failed.').then(function () { renderCuratedBundles(); renderBundleSuggestions(); });
        return;
      }
      if (e.target.closest('.adm-bundle-edit') && b) {
        openBundleEditor({ token: b.token, title: b.title, description: b.description || '', slugs: b.slugs || [], cover: b.cover_slug || '', pct: Math.round(b.bundle_pct), active: !!b.active });
      }
    });

    /* Suggested bundles: products that share a genre (title keywords, subcategory, category), most
       relevant first. Computed server-side so each set is checked against its price limits before it
       is ever shown. "Create" opens the editor pre-filled, with template titles and descriptions. */
    var bundleSuggestions = [];
    function renderBundleSuggestions() {
      var box = $('admBundleSuggestions'); if (!box) return;
      box.innerHTML = '<p class="adm-hint">Finding matches…</p>';
      invokeAdminFn('admin-upsert-bundle', { action: 'suggest' }, 'Could not load suggestions.').then(function (d) {
        bundleSuggestions = d.suggestions || [];
        if (!bundleSuggestions.length) {
          box.innerHTML = '<p class="adm-hint">No new suggestions right now.' + (d.blocked ? ' ' + d.blocked + ' matching set' + (d.blocked === 1 ? ' was' : 's were') + ' left out because ' + (d.blocked === 1 ? 'it' : 'they') + " can't be discounted without breaking a product's price limits." : '') + '</p>';
          return;
        }
        box.innerHTML = bundleSuggestions.map(function (sg, k) {
          var prods = sg.slugs.map(bundleProd).filter(Boolean);
          return '<div class="adm-sugg" data-k="' + k + '">' +
            '<div class="adm-sugg-thumbs">' + prods.slice(0, 4).map(function (p) { return '<span class="adm-bundle-thumb" title="' + esc(p.title) + '" style="background-image:url(\'' + esc(cssUrl(p.image)) + '\')"></span>'; }).join('') + '</div>' +
            '<div class="adm-sugg-body"><div class="adm-bundle-name">' + esc(sg.titleOptions[0] || 'Bundle') + '</div>' +
              '<div class="adm-bundle-sub">' + esc(prods.map(function (p) { return p.title; }).join(' + ')) + '</div>' +
              '<div class="adm-sugg-meta"><span>' + esc(sg.reason) + '</span><span><span class="adm-bundle-was">' + usd(sg.listUsd) + '</span> ' + usd(sg.bundleUsd) + ' at ' + sg.suggestedPct + '% (up to ' + sg.maxPct + '%)</span></div></div>' +
            '<button class="btn btn-primary adm-btn-sm adm-sugg-create" type="button">Create</button></div>';
        }).join('') + (d.blocked ? '<p class="adm-hint">' + d.blocked + ' more matching set' + (d.blocked === 1 ? ' was' : 's were') + " left out: it can't be discounted without breaking a product's price limits.</p>" : '');
      }).catch(function (err) { box.innerHTML = '<p class="adm-hint">' + esc(err.message) + '</p>'; });
    }
    $('admBundleSuggestions').addEventListener('click', function (e) {
      var card = e.target.closest('.adm-sugg'); if (!card || !e.target.closest('.adm-sugg-create')) return;
      var sg = bundleSuggestions[+card.getAttribute('data-k')]; if (!sg) return;
      openBundleEditor({
        title: sg.titleOptions[0], description: sg.descriptionOptions[0], slugs: sg.slugs, cover: sg.coverSlug,
        pct: sg.suggestedPct, active: true, heading: 'New bundle from suggestion',
        titleOptions: sg.titleOptions, descriptionOptions: sg.descriptionOptions
      });
    });
    $('admBundleSuggestRefresh').addEventListener('click', renderBundleSuggestions);
    window.__admLoadBundlesTab = function () { renderCuratedBundles(); renderBundleSuggestions(); };
  }

  /* Bundle deals are auto-minted (post-purchase upsell, wishlist
     reminder), never created by hand here - this tab is read-only
     visibility into what's currently active, not a form. Reads
     bundle_deals directly via RLS (bundle_deals_select_admin), same
     as coupons. */
  function renderBundleDeals() {
    var el = $('admBundleDealsBody'); if (!el || !window.coldSupabase) return;
    el.innerHTML = '<tr><td colspan="5" class="adm-empty">Loading…</td></tr>';
    window.coldSupabase.from('bundle_deals').select('*').order('created_at', { ascending: false }).limit(100).then(function (res) {
      if (res.error) { el.innerHTML = '<tr><td colspan="5" class="adm-empty">Could not load bundle deals.</td></tr>'; return; }
      var rows = res.data || [];
      var now = Date.now();
      el.innerHTML = rows.map(function (r) {
        var expired = r.expires_at && new Date(r.expires_at).getTime() < now;
        var expiresText = r.expires_at ? fmtDate(new Date(r.expires_at)) : 'Never';
        return '<tr' + (expired ? ' style="opacity:0.5;"' : '') + '>' +
          '<td>' + esc((r.slugs || []).join(', ')) + '</td>' +
          '<td>' + esc(r.item_pct) + '% / ' + esc(Number(r.item_pct) + Number(r.bundle_pct)) + '%</td>' +
          '<td>' + esc(r.source || '') + '</td>' +
          '<td>' + fmtDate(new Date(r.created_at)) + '</td>' +
          '<td>' + expiresText + (expired ? ' <span class="dt-badge">Expired</span>' : '') + '</td>' +
          '</tr>';
      }).join('') || '<tr><td colspan="5" class="adm-empty">No bundle deals minted yet.</td></tr>';
    });
  }

  function callWeeklyDeals(action, productId) {
    var body = { action: action };
    if (productId) body.productId = productId;
    return invokeAdminFn('admin-weekly-deals', body, 'Request failed.');
  }
  function renderHomepageTab() {
    var products = allProducts();

    var featured = products.filter(function (p) { return p.featured; }).sort(function (a, b) { return a.featuredOrder - b.featuredOrder; });
    $('admFeaturedBody').innerHTML = featured.length ? featured.map(function (p) {
      return '<tr data-id="' + esc(p.id) + '"><td><input type="number" class="adm-input adm-input-sm adm-featured-order" min="0" step="1" value="' + p.featuredOrder + '" style="max-width:70px;" /></td><td>' + esc(p.title) + '</td><td>' + usd(p.price) + '</td>' +
        '<td class="adm-row-actions"><button class="btn btn-ghost adm-btn-sm adm-featured-remove" type="button" data-id="' + esc(p.id) + '">Remove</button></td></tr>';
    }).join('') : '<tr><td colspan="4" class="adm-empty">No featured products yet - add one below.</td></tr>';
    var notFeatured = products.filter(function (p) { return !p.featured; }).sort(function (a, b) { return a.title.localeCompare(b.title); });
    featuredAddDropdown.setOptions(notFeatured.map(function (p) { return { value: p.id, label: p.title }; }), '');

    var deals = products.filter(function (p) { return p.weeklyDeal; });
    $('admWeeklyDealsBody').innerHTML = deals.length ? deals.map(function (p) {
      var pct = p.weeklyDealPct != null ? p.weeklyDealPct : Math.round((1 - p.price / p.wasPrice) * 100);
      var thumb = p.image ? '<span class="adm-wd-thumb" style="background-image:url(&quot;' + esc(cssUrl(p.image)) + '&quot;)"></span>' : '<span class="adm-wd-thumb"></span>';
      return '<tr data-id="' + esc(p.id) + '"><td><div class="adm-wd-prod">' + thumb + '<span class="adm-wd-name">' + esc(p.title) + '</span></div></td>' +
        '<td class="adm-wd-was">' + usd(p.wasPrice) + '</td><td class="adm-wd-now">' + usd(p.price) + '</td>' +
        '<td><span class="adm-wd-off">-' + pct + '%</span></td>' +
        '<td><span class="adm-wd-src' + (p.weeklyDealAuto ? '' : ' manual') + '">' + (p.weeklyDealAuto ? 'Algorithm' : 'Manual') + '</span></td>' +
        '<td class="adm-row-actions">' +
          (p.weeklyDealAuto ? '<button class="btn btn-ghost adm-btn-sm adm-weekly-revert" type="button" data-id="' + esc(p.id) + '">Revert</button>' : '') +
          '<button class="btn btn-ghost adm-btn-sm adm-weekly-exclude" type="button" data-id="' + esc(p.id) + '">Exclude</button>' +
        '</td></tr>';
    }).join('') : '<tr><td colspan="6" class="adm-empty">No active weekly deals right now.</td></tr>';

    var excluded = products.filter(function (p) { return p.weeklyDealExcluded; });
    $('admWeeklyExcludedCard').hidden = !excluded.length;
    $('admWeeklyExcludedBody').innerHTML = excluded.map(function (p) {
      return '<tr><td>' + esc(p.title) + '</td><td>' + usd(p.price) + '</td>' +
        '<td class="adm-row-actions"><button class="btn btn-ghost adm-btn-sm adm-weekly-include" type="button" data-id="' + esc(p.id) + '">Re-include</button></td></tr>';
    }).join('');
  }

  var featuredAddDropdown = makeDropdown($('admFeaturedAddDD'), {
    valueInput: $('admFeaturedAddId'), placeholder: 'Select a product', searchable: true
  });
  var featuredBody = $('admFeaturedBody');
  if (featuredBody) {
    featuredBody.addEventListener('click', function (e) {
      var btn = e.target.closest('.adm-featured-remove'); if (!btn) return;
      if (!can('admin')) return;
      var p = findProduct(btn.getAttribute('data-id')); if (!p) return;
      btn.disabled = true;
      callUpsertProduct(upsertPayloadFor(p, { featured: false, featuredOrder: 0 })).then(function () {
        return refreshProducts();
      }).then(function () {
        renderHomepageTab();
      }).catch(function (err) {
        btn.disabled = false;
        admToast(err.message || 'Could not remove from featured', false);
      });
    });
    featuredBody.addEventListener('change', function (e) {
      var input = e.target.closest('.adm-featured-order'); if (!input) return;
      if (!can('admin')) return;
      var row = input.closest('tr');
      var p = findProduct(row.getAttribute('data-id')); if (!p) return;
      var order = Math.max(0, parseInt(input.value, 10) || 0);
      callUpsertProduct(upsertPayloadFor(p, { featured: true, featuredOrder: order })).then(function () {
        return refreshProducts();
      }).then(function () {
        renderHomepageTab();
      }).catch(function (err) {
        admToast(err.message || 'Could not update order', false);
      });
    });
  }
  var featuredAddForm = $('admFeaturedAddForm');
  if (featuredAddForm) featuredAddForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var msg = $('admFeaturedMsg');
    var p = findProduct($('admFeaturedAddId').value);
    if (!p) { if (msg) msg.textContent = 'Pick a product first.'; return; }
    var maxOrder = allProducts().filter(function (x) { return x.featured; }).reduce(function (m, x) { return Math.max(m, x.featuredOrder || 0); }, -1);
    if (msg) msg.textContent = 'Adding…';
    callUpsertProduct(upsertPayloadFor(p, { featured: true, featuredOrder: maxOrder + 1 })).then(function () {
      return refreshProducts();
    }).then(function () {
      featuredAddDropdown.setValue('');
      if (msg) msg.textContent = '';
      renderHomepageTab();
    }).catch(function (err) {
      if (msg) msg.textContent = err.message || 'Could not add to featured.';
    });
  });

  /* Homepage bundles - which curated bundles the homepage's "Bundle & save" shows, and in what
     order (bundle_deals.home_featured / home_order, set through admin-upsert-bundle's "home" action). */
  var homeBundles = [];
  var homeBundlesAddDropdown = makeDropdown($('admHomeBundlesAddDD'), {
    valueInput: $('admHomeBundlesAddId'), placeholder: 'Select a bundle', searchable: true
  });
  function loadHomeBundles() {
    var body = $('admHomeBundlesBody'); if (!body) return Promise.resolve();
    if (!homeBundles.length) body.innerHTML = '<tr><td colspan="4" class="adm-empty">Loading…</td></tr>';
    return invokeAdminFn('admin-upsert-bundle', { action: 'list' }, 'Could not load bundles.').then(function (data) {
      homeBundles = data.bundles || [];
      renderHomeBundles();
    }).catch(function (err) { body.innerHTML = '<tr><td colspan="4" class="adm-empty">' + esc(err.message) + '</td></tr>'; });
  }
  function renderHomeBundles() {
    var body = $('admHomeBundlesBody'); if (!body) return;
    var picked = homeBundles.filter(function (b) { return b.home_featured; })
      .sort(function (a, b) { return (a.home_order || 0) - (b.home_order || 0); });
    body.innerHTML = picked.length ? picked.map(function (b) {
      var pr = bundlePrices(b.slugs || [], Number(b.bundle_pct) || 0);
      return '<tr data-token="' + esc(b.token) + '"><td><input type="number" class="adm-input adm-input-sm adm-home-bundle-order" min="0" step="1" value="' + (b.home_order || 0) + '" style="max-width:70px;" /></td>' +
        '<td>' + esc(b.title || '') + (b.active ? '' : ' <span class="dt-badge">Off, hidden</span>') + '</td>' +
        '<td><span class="adm-bundle-was">' + usd(pr.list) + '</span> ' + usd(pr.sale) + '</td>' +
        '<td class="adm-row-actions"><button class="btn btn-ghost adm-btn-sm adm-home-bundle-remove" type="button">Remove</button></td></tr>';
    }).join('') : '<tr><td colspan="4" class="adm-empty">No bundles on the homepage yet - add one below.</td></tr>';
    homeBundlesAddDropdown.setOptions(homeBundles.filter(function (b) { return !b.home_featured && b.active; })
      .sort(function (a, b) { return String(a.title).localeCompare(String(b.title)); })
      .map(function (b) { return { value: b.token, label: b.title }; }), '');
  }
  function setHomeBundle(token, featured, order) {
    var b = homeBundles.filter(function (x) { return x.token === token; })[0];
    return invokeAdminFn('admin-upsert-bundle', { action: 'home', token: token, featured: featured, order: order }, 'Could not update the homepage bundles.').then(function () {
      logAudit('Homepage: ' + (featured ? 'showing' : 'removed') + ' bundle "' + (b ? b.title : token) + '"' + (featured ? ' at position ' + order : '') + ' on the homepage');
      return loadHomeBundles();
    });
  }
  var homeBundlesBody = $('admHomeBundlesBody');
  if (homeBundlesBody) {
    homeBundlesBody.addEventListener('click', function (e) {
      var btn = e.target.closest('.adm-home-bundle-remove'); if (!btn || !can('admin')) return;
      btn.disabled = true;
      setHomeBundle(btn.closest('tr').getAttribute('data-token'), false, 0).catch(function (err) {
        btn.disabled = false; admToast(err.message || 'Could not remove the bundle', false);
      });
    });
    homeBundlesBody.addEventListener('change', function (e) {
      var input = e.target.closest('.adm-home-bundle-order'); if (!input || !can('admin')) return;
      setHomeBundle(input.closest('tr').getAttribute('data-token'), true, Math.max(0, parseInt(input.value, 10) || 0)).catch(function (err) {
        admToast(err.message || 'Could not update order', false);
      });
    });
  }
  var homeBundlesAddForm = $('admHomeBundlesAddForm');
  if (homeBundlesAddForm) homeBundlesAddForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var msg = $('admHomeBundlesMsg');
    var token = $('admHomeBundlesAddId').value;
    if (!token) { if (msg) msg.textContent = 'Pick a bundle first.'; return; }
    var maxOrder = homeBundles.filter(function (x) { return x.home_featured; }).reduce(function (m, x) { return Math.max(m, x.home_order || 0); }, -1);
    if (msg) msg.textContent = 'Adding…';
    setHomeBundle(token, true, maxOrder + 1).then(function () {
      homeBundlesAddDropdown.setValue('');
      if (msg) msg.textContent = '';
    }).catch(function (err) { if (msg) msg.textContent = err.message || 'Could not add the bundle.'; });
  });

  function weeklyDealsAction(action, productId, btn) {
    if (!can('admin')) return;
    var msg = $('admWeeklyDealsMsg');
    var label = btn ? btn.querySelector('.btn-label') : null, spinner = btn ? btn.querySelector('.btn-spinner') : null;
    if (btn) { btn.disabled = true; if (label) label.hidden = true; if (spinner) spinner.hidden = false; }
    callWeeklyDeals(action, productId).then(function (res) {
      if (msg) msg.textContent = action === 'run' ? (res.picks && res.picks.length ? 'Picked: ' + res.picks.map(function (p) { return p.title + ' (-' + p.pct + '%)'; }).join(', ') : 'No eligible products found.') : 'Done.';
      return refreshProducts();
    }).then(function () {
      renderHomepageTab();
    }).catch(function (err) {
      if (msg) msg.textContent = err.message || 'Something went wrong.';
    }).then(function () {
      if (btn) { btn.disabled = false; if (label) label.hidden = false; if (spinner) spinner.hidden = true; }
    });
  }
  var weeklyDealsBody = $('admWeeklyDealsBody');
  if (weeklyDealsBody) weeklyDealsBody.addEventListener('click', function (e) {
    var revertBtn = e.target.closest('.adm-weekly-revert');
    var excludeBtn = e.target.closest('.adm-weekly-exclude');
    if (revertBtn) weeklyDealsAction('revert', revertBtn.getAttribute('data-id'), revertBtn);
    else if (excludeBtn) weeklyDealsAction('exclude', excludeBtn.getAttribute('data-id'), excludeBtn);
  });
  var weeklyExcludedBody = $('admWeeklyExcludedBody');
  if (weeklyExcludedBody) weeklyExcludedBody.addEventListener('click', function (e) {
    var includeBtn = e.target.closest('.adm-weekly-include'); if (!includeBtn) return;
    weeklyDealsAction('include', includeBtn.getAttribute('data-id'), includeBtn);
  });
  function loadWeeklyDealsSettings() {
    callWeeklyDeals('getSettings').then(function (res) {
      if ($('admWeeklyMaxPct')) $('admWeeklyMaxPct').value = res.maxDiscountPct;
      if ($('admWeeklyStepPct')) $('admWeeklyStepPct').value = res.discountStepPct;
      if ($('admWeeklyMaxPctLabel')) $('admWeeklyMaxPctLabel').textContent = res.maxDiscountPct;
    }).catch(function () {});
  }
  var weeklySettingsSaveBtn = $('admWeeklySettingsSave');
  if (weeklySettingsSaveBtn) weeklySettingsSaveBtn.addEventListener('click', function () {
    if (!can('admin')) return;
    var msg = $('admWeeklyDealsMsg');
    var label = weeklySettingsSaveBtn.querySelector('.btn-label'), spinner = weeklySettingsSaveBtn.querySelector('.btn-spinner');
    var maxDiscountPct = parseInt($('admWeeklyMaxPct').value, 10);
    var discountStepPct = parseInt($('admWeeklyStepPct').value, 10);
    weeklySettingsSaveBtn.disabled = true; if (label) label.hidden = true; if (spinner) spinner.hidden = false;
    invokeAdminFn('admin-weekly-deals', { action: 'updateSettings', maxDiscountPct: maxDiscountPct, discountStepPct: discountStepPct }, 'Request failed.').then(function () {
      if (msg) msg.textContent = 'Settings saved.';
      if ($('admWeeklyMaxPctLabel')) $('admWeeklyMaxPctLabel').textContent = maxDiscountPct;
    }).catch(function (err) {
      if (msg) msg.textContent = err.message || 'Something went wrong.';
    }).then(function () {
      weeklySettingsSaveBtn.disabled = false; if (label) label.hidden = false; if (spinner) spinner.hidden = true;
    });
  });
  var runNowBtn = $('admWeeklyDealsRunNow');
  if (runNowBtn) runNowBtn.addEventListener('click', function () { weeklyDealsAction('run', null, runNowBtn); });
  var revertAllBtn = $('admWeeklyDealsRevertAll');
  if (revertAllBtn) revertAllBtn.addEventListener('click', async function () {
    if (!(await dialogConfirm('Revert every algorithm-picked weekly deal back to its normal price?', { title: 'Revert weekly deals', acceptLabel: 'Revert deals' }))) return;
    weeklyDealsAction('revertAll', null, revertAllBtn);
  });

  var contentTypeToggle = $('admContentTypeToggle');
  if (contentTypeToggle) contentTypeToggle.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-content-type-btn'); if (!btn) return;
    var type = btn.getAttribute('data-type');
    contentTypeToggle.querySelectorAll('.adm-content-type-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
    $('admContentPostsView').hidden = type !== 'posts';
    $('admContentTutorialsView').hidden = type !== 'tutorials';
    $('admContentReleasesView').hidden = type !== 'releases';
  });

  var siteMgmtToggle = $('admSiteMgmtToggle');
  if (siteMgmtToggle) siteMgmtToggle.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-sitemgmt-btn'); if (!btn) return;
    var view = btn.getAttribute('data-view');
    siteMgmtToggle.querySelectorAll('.adm-sitemgmt-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
    $('admSiteMgmtAccessView').hidden = view !== 'access';
    $('admSiteMgmtRobloxView').hidden = view !== 'roblox';
    $('admSiteMgmtStaffView').hidden = view !== 'staff';
    $('admSiteMgmtUsersView').hidden = view !== 'users';
    $('admSiteMgmtAuditView').hidden = view !== 'audit';
    $('admSiteMgmtAlertsView').hidden = view !== 'alerts';
    var gstView = $('admSiteMgmtGstView'); if (gstView) gstView.hidden = view !== 'gst';
    if (view === 'alerts') loadAlerts();
    if (view === 'gst') loadGst();
  });

  /* ---- GST (Site Management) ----
     gst_settings holds the GST start date and the ABN (owner-only, finance_allowed()). The
     payment functions read them: from the start date an Australian buyer's order carries
     gst_aud and a tax invoice, everyone else's a GST-free export line (_shared/gst.ts). */
  function gstMsg(text, ok) { var m = $('admGstMsg'); if (m) { m.textContent = text || ''; m.className = 'adm-edit-msg' + (text ? (ok ? ' ok' : ' err') : ''); } }
  function gstBadge(row) {
    var b = $('admGstState'); if (!b) return;
    var today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    var on = row && row.gst_start_date && row.gst_start_date <= today;
    b.className = 'dt-badge ' + (on ? 'ok' : row && row.gst_start_date ? 'warn' : '');
    b.textContent = on ? 'Charging GST' : row && row.gst_start_date ? 'Starts ' + row.gst_start_date : 'Off';
  }
  function loadGst() {
    gstMsg('');
    window.coldSupabase.from('gst_settings').select('gst_start_date, abn').eq('id', 1).maybeSingle().then(function (res) {
      if (res.error || !res.data) { gstBadge(null); $('admGstState').textContent = 'Owner only'; gstMsg('Only the owner can see or change the GST settings.'); $('admGstSave').disabled = true; return; }
      $('admGstSave').disabled = false;
      $('admGstStart').value = res.data.gst_start_date || '';
      $('admGstAbn').value = res.data.abn || '';
      gstBadge(res.data);
    });
  }
  var gstSaveBtn = $('admGstSave');
  if (gstSaveBtn) gstSaveBtn.addEventListener('click', function () {
    var start = $('admGstStart').value || null;
    var abn = String($('admGstAbn').value || '').replace(/\D/g, '') || null;
    if (abn && abn.length !== 11) { gstMsg('An ABN has 11 digits.'); return; }
    if (start && !abn) { gstMsg('Add your ABN before turning GST on: tax invoices must show it.'); return; }
    gstSaveBtn.disabled = true; gstMsg('');
    window.coldSupabase.from('gst_settings').update({ gst_start_date: start, abn: abn, updated_at: new Date().toISOString() }).eq('id', 1).select('gst_start_date, abn').maybeSingle().then(function (res) {
      gstSaveBtn.disabled = false;
      if (res.error || !res.data) { gstMsg('Could not save. Only the owner can change the GST settings.'); return; }
      gstBadge(res.data);
      gstMsg('Saved.', true);
      logAudit('Set GST ' + (start ? 'start date to ' + start : 'off') + (abn ? ', ABN on file' : ''));
    });
  });

  /* ---- Phone alerts (Site Management) ----
     A push to your iPhone for every sale, through the free Bark app: the sales triggers
     queue them (public.sale_alerts) and the sale-alerts function sends them. A phone is
     added from the link Bark shows and gets its own encryption key, typed into Bark once,
     so only that phone can read its alerts. */
  var ALERTS = null, ALERTS_FORM_SET = false;
  var ALERT_PFS = [['site', 'coldd.dev'], ['builtbybit', 'BuiltByBit'], ['creatorstore', 'Creator Store'], ['clearlydev', 'ClearlyDev'], ['payhip', 'Payhip'], ['parcel', 'Parcel']];
  var ALERT_SOUNDS = ['paymentsuccess', 'alarm', 'anticipate', 'bell', 'birdsong', 'bloom', 'calypso', 'chime', 'choo', 'descent', 'electronic', 'fanfare', 'glass',
    'gotosleep', 'healthnotification', 'horn', 'ladder', 'mailsent', 'minuet', 'multiwayinvitation', 'newmail', 'newsflash', 'noir', 'shake', 'sherwoodforest',
    'spell', 'suspense', 'telegraph', 'tiptoes', 'typewriters', 'update'];
  // Alerts the sender chose not to send (not failures).
  var ALERT_SKIPS = ['Phone alerts are off', 'Under the minimum amount', 'No phone added'];
  // "Custom sound in Bark": a sound imported in Bark's sound settings, by its name.
  var alertSoundDD = makeDropdown($('admAlertSoundDD'), { onChange: function (v) {
    var inp = $('admAlertSoundName'); if (!inp) return;
    inp.hidden = v !== '__custom';
    if (!inp.hidden) inp.focus();
  } });
  var alertLevelDD = makeDropdown($('admAlertLevelDD'), {});
  alertSoundDD.setOptions([{ value: '__custom', label: 'Custom sound in Bark' }].concat(ALERT_SOUNDS.map(function (s) { return { value: s, label: s === 'paymentsuccess' ? 'Payment success' : s.charAt(0).toUpperCase() + s.slice(1) }; })), 'paymentsuccess');
  alertLevelDD.setOptions([{ value: 'timeSensitive', label: 'Time sensitive (comes through Focus)' }, { value: 'active', label: 'Normal' },
    { value: 'critical', label: 'Critical (rings on silent)' }], 'timeSensitive');
  if ($('admAlertPfs')) $('admAlertPfs').innerHTML = ALERT_PFS.map(function (p) {
    return '<label class="adm-check"><input type="checkbox" value="' + p[0] + '" checked /> ' + esc(p[1]) + '</label>';
  }).join('');

  function alertMoney(a, c) {
    c = String(c || 'USD').toUpperCase();
    if (c === 'ROBUX') return 'R$' + Math.round(Number(a) || 0).toLocaleString('en-US');
    var sym = { USD: '$', AUD: 'A$', EUR: '€', GBP: '£', CAD: 'C$', NZD: 'NZ$' }[c];
    var v = (Number(a) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return sym ? sym + v : v + ' ' + c;
  }
  // The alert's text, as the phone shows it.
  function alertBody(a) {
    // The price is only in the title ("Sale for $24.99!").
    var where = (ALERT_PFS.filter(function (x) { return x[0] === a.source; })[0] || [0, a.source])[1];
    return (a.product ? a.product + (a.more > 0 ? ' + ' + a.more + ' more' : '') : 'A ' + where + ' product') + ' just sold on ' + where + '!';
  }
  function alertMsg(id, text, bad) { var m = $(id); if (!m) return; m.textContent = text || ''; m.className = 'adm-edit-msg' + (text ? (bad ? ' err' : ' ok') : ''); }
  function loadAlerts() {
    if (!window.coldSupabase) return;
    window.coldSupabase.rpc('admin_sale_alerts_state').then(function (r) {
      if (r.error) { alertMsg('admAlertMsg', 'Phone alerts could not be loaded: ' + r.error.message, true); return; }
      ALERTS = r.data || {};
      renderAlerts();
    });
  }
  // Keeps the recent list current while the tab is open.
  setInterval(function () {
    var v = $('admSiteMgmtAlertsView');
    if (v && !v.hidden && curPanel === 'sitemgmt' && !document.hidden) loadAlerts();
  }, 20000);
  function renderAlerts() {
    var st = ALERTS && ALERTS.settings, devs = (ALERTS && ALERTS.devices) || [], rec = (ALERTS && ALERTS.recent) || [];
    var on = !!(st && st.enabled && devs.some(function (d) { return d.enabled; }));
    var badge = $('admAlertState');
    if (badge) { badge.textContent = on ? 'On' : devs.length ? 'Off' : 'No phone yet'; badge.className = 'dt-badge' + (on ? ' ok' : ''); }
    var ph = $('admAlertPhones');
    if (ph) ph.innerHTML = devs.map(function (d) {
      var line = d.last_error ? '<em class="is-err">Bark said: ' + esc(d.last_error) + '</em>' : d.last_sent_at ? 'Last alert ' + esc(relTime(d.last_sent_at)) : 'Not tested yet';
      return '<div class="adm-alert-phone" data-id="' + esc(d.id) + '"><div class="adm-alert-main"><b>' + esc(d.name) + '</b><span>' + line + ' · key ending ' + esc(d.key_tail || '') + '</span></div>' +
        '<div class="adm-row-actions"><button class="btn btn-secondary adm-btn-sm" data-act="test" type="button">Send test</button>' +
        '<button class="btn btn-ghost adm-btn-sm" data-act="key" type="button">Encryption key</button>' +
        '<button class="btn btn-ghost adm-btn-sm" data-act="remove" type="button">Remove</button></div></div>';
    }).join('');
    // The settings form is filled once (and after saving), so a refresh never undoes edits.
    if (st && !ALERTS_FORM_SET) {
      ALERTS_FORM_SET = true;
      $('admAlertEnabled').checked = !!st.enabled;
      ALERT_PFS.forEach(function (p) { var c = document.querySelector('#admAlertPfs input[value="' + p[0] + '"]'); if (c) c.checked = !st.platforms || st.platforms[p[0]] !== false; });
      $('admAlertMin').value = Number(st.min_usd) > 0 ? Number(st.min_usd) : '';
      $('admAlertQuietFrom').value = st.quiet_start ? String(st.quiet_start).slice(0, 5) : '';
      $('admAlertQuietTo').value = st.quiet_end ? String(st.quiet_end).slice(0, 5) : '';
      var snd = st.sound || 'paymentsuccess', builtIn = ALERT_SOUNDS.indexOf(snd) >= 0;
      alertSoundDD.setValue(builtIn ? snd : '__custom', true);
      $('admAlertSoundName').value = builtIn ? '' : snd;
      $('admAlertSoundName').hidden = builtIn;
      alertLevelDD.setValue(st.level || 'timeSensitive');
      $('admAlertSoundUrl').value = st.sound_url || '';
    }
    var box = $('admAlertRecent');
    if (box) box.innerHTML = rec.length ? rec.map(function (a) {
      var label, cls = '';
      if (a.sent_at && (!a.error || ALERT_SKIPS.indexOf(a.error) < 0 && !/alerts are off$/.test(a.error))) { label = 'Sent'; cls = ' ok'; }
      else if (a.sent_at) label = a.error;
      else if (a.attempts >= 5) { label = 'Failed'; cls = ' err'; }
      else label = 'Sending';
      // What the phone showed (amounts in AU$, saved when sent); before sending, the sale itself.
      return '<div class="adm-alert-row"><div class="adm-alert-main"><b>' + esc(a.sent_title || 'Sale for ' + alertMoney(a.amount, a.currency) + '!') + '</b><span>' + esc(a.sent_body || alertBody(a)) + '</span></div>' +
        '<div class="adm-alert-side"><span class="dt-badge' + cls + '"' + (a.error && !a.sent_at ? ' title="' + esc(a.error) + '"' : '') + '>' + esc(label) + '</span><small>' + esc(relTime(a.created_at)) + '</small></div></div>';
    }).join('') : '<p class="adm-hint">Every sale from now on shows here, with whether its alert was sent.</p>';
  }
  function showAlertSetup(key) {
    var box = $('admAlertSetup'); if (!box) return;
    box.innerHTML = '<p><b>One-time setup in Bark.</b> On Bark\'s home screen tap <b>Push Encryption</b>, then <b>Encryption Settings</b>. Choose <b>AES256</b> and <b>CBC</b>, paste this key and tap <b>Done</b>. Then press <b>Send test</b>.</p>' +
      '<div class="adm-alert-key"><code>' + esc(key) + '</code><button class="btn btn-secondary adm-btn-sm" type="button" data-copy="' + esc(key) + '">Copy key</button></div>';
    box.hidden = false;
  }
  document.addEventListener('click', function (e) {
    var cp = e.target.closest('#admAlertSetup [data-copy]');
    if (cp) {
      var done = function () { cp.textContent = 'Copied'; setTimeout(function () { cp.textContent = 'Copy key'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(cp.getAttribute('data-copy')).then(done, done);
      return;
    }
    var act = e.target.closest('#admAlertPhones [data-act]');
    if (!act) return;
    var id = act.closest('[data-id]').getAttribute('data-id'), what = act.getAttribute('data-act');
    if (what === 'test') {
      act.disabled = true; act.textContent = 'Sending…';
      invokeAdminFn('sale-alerts', { action: 'test', device_id: id }, 'The test could not be sent.').then(function (d) {
        var res = (d.results || [])[0];
        alertMsg('admAlertMsg', res && res.ok ? 'Test sent. It should be on your phone now.' : 'Bark did not take it: ' + ((res && res.error) || 'unknown error'), !(res && res.ok));
      }, function (err) { alertMsg('admAlertMsg', err.message, true); }).then(function () { act.disabled = false; act.textContent = 'Send test'; loadAlerts(); });
    } else if (what === 'key') {
      window.coldSupabase.rpc('admin_sale_alert_device_secret', { p_id: id }).then(function (r) {
        if (r.error || !r.data) { alertMsg('admAlertMsg', 'The key could not be loaded.', true); return; }
        showAlertSetup(r.data);
      });
    } else if (what === 'remove') {
      dialogConfirm('This phone stops getting sale alerts. You can add it again any time.', { title: 'Remove phone', acceptLabel: 'Remove' }).then(function (ok) {
        if (!ok) return;
        window.coldSupabase.rpc('admin_sale_alert_device_update', { p_id: id, p_remove: true }).then(function (r) {
          if (r.error) { alertMsg('admAlertMsg', r.error.message, true); return; }
          $('admAlertSetup').hidden = true; alertMsg('admAlertMsg', 'Phone removed.'); loadAlerts();
        });
      });
    }
  });
  if ($('admAlertAddBtn')) $('admAlertAddBtn').addEventListener('click', function () {
    var btn = this, link = $('admAlertLink').value.trim(), name = $('admAlertName').value.trim();
    if (!link) { alertMsg('admAlertMsg', 'Paste the link Bark shows first.', true); return; }
    btn.disabled = true;
    window.coldSupabase.rpc('admin_sale_alert_device_add', { p_name: name, p_link: link }).then(function (r) {
      btn.disabled = false;
      if (r.error) { alertMsg('admAlertMsg', r.error.message, true); return; }
      $('admAlertLink').value = ''; $('admAlertName').value = '';
      alertMsg('admAlertMsg', '');
      showAlertSetup(r.data && r.data.enc_key);
      loadAlerts();
    });
  });
  if ($('admAlertSaveBtn')) $('admAlertSaveBtn').addEventListener('click', function () {
    var btn = this, url = $('admAlertSoundUrl').value.trim(), pfs = {};
    var sound = alertSoundDD.getValue() || 'paymentsuccess';
    if (sound === '__custom') {
      sound = $('admAlertSoundName').value.trim().replace(/\.caf$/i, '');
      if (!/^[A-Za-z0-9 ._-]{1,60}$/.test(sound)) { alertMsg('admAlertSaveMsg', 'Type the sound\'s name as Bark shows it (for example shopify-sales).', true); return; }
    }
    if (url && !/^https:\/\/\S+\.caf(\?\S*)?$/i.test(url)) { alertMsg('admAlertSaveMsg', 'The sound link must be an https link to a .caf file.', true); return; }
    ALERT_PFS.forEach(function (p) { var c = document.querySelector('#admAlertPfs input[value="' + p[0] + '"]'); pfs[p[0]] = !c || c.checked; });
    var p = { enabled: $('admAlertEnabled').checked, platforms: pfs, min_usd: Math.max(0, Number($('admAlertMin').value) || 0),
      quiet_start: $('admAlertQuietFrom').value || '', quiet_end: $('admAlertQuietTo').value || '',
      sound: sound, level: alertLevelDD.getValue() || 'timeSensitive', sound_url: url };
    btn.disabled = true;
    window.coldSupabase.rpc('admin_sale_alert_settings_save', { p: p }).then(function (r) {
      btn.disabled = false;
      if (r.error) { alertMsg('admAlertSaveMsg', r.error.message, true); return; }
      alertMsg('admAlertSaveMsg', 'Saved.');
      ALERTS_FORM_SET = false; loadAlerts();
    });
  });

  /* ---- Sale Events ---- */
  function eventStatus(ev) {
    var today = new Date().toISOString().slice(0, 10);
    if (!ev.active) return 'inactive';
    if (today < ev.startDate) return 'scheduled';
    if (today > ev.endDate) return 'ended';
    return 'live';
  }
  var eventScopeDropdown = makeDropdown($('admEventScopeDD'), { valueInput: $('admEventScope') });
  eventScopeDropdown.setOptions(buildScopeOptions(), 'sitewide');

  function renderEvents() {
    $('admEventsBody').innerHTML = SALE_EVENTS.map(function (ev) {
      var status = eventStatus(ev);
      var badge = status === 'live' ? '<span class="dt-badge ok">Live now</span>' : status === 'scheduled' ? '<span class="dt-badge">Scheduled</span>' : status === 'ended' ? '<span class="dt-badge err">Ended</span>' : '<span class="dt-badge err">Inactive</span>';
      return '<tr data-id="' + ev.id + '"><td>' + esc(ev.title) + '</td><td>' + ev.percentOff + '% off</td><td>' + esc(scopeLabel(ev)) + '</td><td>' + esc(ev.startDate) + ' – ' + esc(ev.endDate) + '</td><td>' + badge + '</td>' +
        '<td class="adm-row-actions">' + (can('admin') ? '<button class="btn btn-ghost adm-btn-sm adm-event-edit" type="button">Edit</button><button class="btn btn-ghost adm-btn-sm adm-event-toggle" type="button">' + (ev.active ? 'Deactivate' : 'Activate') + '</button><button class="btn btn-ghost adm-btn-sm adm-event-del" type="button">Delete</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="6" class="adm-empty">No sale events yet.</td></tr>';
  }
  function resetEventForm() {
    $('admEventEditId').value = '';
    $('admEventTitle').value = ''; $('admEventMessage').value = ''; $('admEventPercent').value = '';
    eventScopeDropdown.setValue('sitewide');
    $('admEventStart').value = ''; $('admEventEnd').value = '';
    $('admEventFormTitle').textContent = 'Create sale event';
    $('admEventSubmitBtn').textContent = 'Create event';
    $('admEventCancelBtn').hidden = true;
  }
  function fillEventForm(ev) {
    $('admEventEditId').value = ev.id;
    $('admEventTitle').value = ev.title; $('admEventMessage').value = ev.message; $('admEventPercent').value = ev.percentOff;
    eventScopeDropdown.setValue(scopeValueFor(ev));
    $('admEventStart').value = ev.startDate; $('admEventEnd').value = ev.endDate;
    $('admEventFormTitle').textContent = 'Edit sale event';
    $('admEventSubmitBtn').textContent = 'Save changes';
    $('admEventCancelBtn').hidden = false;
  }
  var eventsBody = $('admEventsBody');
  if (eventsBody) eventsBody.addEventListener('click', async function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var id = tr.getAttribute('data-id');
    var ev = SALE_EVENTS.filter(function (x) { return x.id === id; })[0]; if (!ev) return;
    if (!can('admin')) return;
    if (e.target.classList.contains('adm-event-edit')) { fillEventForm(ev); }
    else if (e.target.classList.contains('adm-event-toggle')) {
      var newActive = !ev.active;
      var evData = Object.assign({}, ev); delete evData.id; delete evData.slug; delete evData.active;
      callUpsertContent('sale_event', ev.id, ev.slug, newActive, evData)
        .then(function () { logAudit((newActive ? 'Activated' : 'Deactivated') + ' sale event "' + ev.title + '"'); return refreshSaleEvents(); })
        .catch(function (err) { alert(err.message || 'Could not update sale event.'); });
    } else if (e.target.classList.contains('adm-event-del')) {
      if (!(await dialogConfirm('Delete “' + ev.title + '”? This cannot be undone.', { title: 'Delete sale event', acceptLabel: 'Delete event' }))) return;
      callDeleteContent(ev.id)
        .then(function () {
          logAudit('Deleted sale event "' + ev.title + '"');
          if ($('admEventEditId').value === id) resetEventForm();
          return refreshSaleEvents();
        })
        .catch(function (err) { alert(err.message || 'Could not delete sale event.'); });
    }
  });
  var eventCancelBtn = $('admEventCancelBtn');
  if (eventCancelBtn) eventCancelBtn.addEventListener('click', resetEventForm);
  var eventForm = $('admEventForm');
  if (eventForm) eventForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var id = $('admEventEditId').value;
    var scopeInfo = parseScopeValue($('admEventScope').value);
    var fields = {
      title: $('admEventTitle').value.trim(),
      message: $('admEventMessage').value.trim(),
      percentOff: Math.max(1, Math.min(90, parseInt($('admEventPercent').value, 10) || 0)),
      scope: scopeInfo.scope, platform: scopeInfo.platform, category: scopeInfo.category,
      startDate: $('admEventStart').value, endDate: $('admEventEnd').value
    };
    if (!fields.title || !fields.message || !fields.startDate || !fields.endDate) return;
    var pctOff = fields.percentOff;
    var violations = legalViolations(scopeInfo, function (price) { return price * (1 - pctOff / 100); });
    fields.excludeSlugs = violations.excludeSlugs;
    var existing = id ? SALE_EVENTS.filter(function (x) { return x.id === id; })[0] : null;
    var active = existing ? existing.active : true;
    var slug = existing ? existing.slug : (fields.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sale') + '-' + Date.now().toString(36);
    (violations.ok ? Promise.resolve(true) : dialogConfirm(legalLeaveOutMessage(violations, false), { title: 'Some products sit this sale out', acceptLabel: 'Save sale' }))
      .then(function (go) {
        if (!go) return;
        return callUpsertContent('sale_event', id || null, slug, active, fields).then(function () {
        logAudit((existing ? 'Updated' : 'Created') + ' sale event "' + fields.title + '"' + (fields.excludeSlugs.length ? ' (' + fields.excludeSlugs.length + ' products left out)' : ''));
        resetEventForm();
        return refreshSaleEvents();
        });
      })
      .catch(function (err) { alert(err.message || 'Could not save sale event.'); });
  });

  /* ---- Discount Codes ---- */
  var couponTypeDropdown = makeDropdown($('admNewCouponTypeDD'), { valueInput: $('admNewCouponType') });
  couponTypeDropdown.setOptions([{ value: 'pct', label: '% off' }, { value: 'flat', label: '$ off' }], 'pct');
  var couponScopeDropdown = makeDropdown($('admCouponScopeDD'), { valueInput: $('admCouponScope') });
  couponScopeDropdown.setOptions(buildScopeOptions(), 'sitewide');

  function renderCoupons() {
    var cs = couponStats();
    $('admCouponsBody').innerHTML = COUPONS.map(function (c) {
      var stat = cs.filter(function (x) { return x.code === c.code; })[0] || { uses: 0, discountGiven: null, revenue: null };
      return '<tr data-code="' + esc(c.code) + '"><td class="dt-mono">' + esc(c.code) + '</td><td>' + (c.type === 'pct' ? c.val + '%' : 'US$' + Number(c.val).toFixed(2)) + '</td><td>' + esc(scopeLabel(c)) + '</td><td>' + (c.expiresAt ? esc(c.expiresAt) : '–') + '</td><td>' + stat.uses + (c.limit ? ' / ' + c.limit : '') + '</td>' +
        '<td>' + (stat.discountGiven == null ? '–' : fmtA(usdToAud(stat.discountGiven))) + '</td><td>' + (stat.revenue == null ? '–' : fmtA(usdToAud(stat.revenue))) + '</td>' +
        '<td>' + (c.active ? '<span class="dt-badge ok">Active</span>' : '<span class="dt-badge err">Inactive</span>') + '</td>' +
        '<td class="adm-row-actions">' + (can('admin') ? '<button class="btn btn-ghost adm-btn-sm adm-coupon-edit" type="button">Edit</button><button class="btn btn-ghost adm-btn-sm adm-coupon-toggle" type="button">' + (c.active ? 'Deactivate' : 'Activate') + '</button><button class="btn btn-ghost adm-btn-sm adm-coupon-del" type="button">Delete</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="9" class="adm-empty">No discount codes yet.</td></tr>';
    renderSdKpis();
  }
  // Sales & Discounts overview: what is discounting right now, and what the codes gave away in 30 days.
  function renderSdKpis() {
    var grid = $('admSdKpis'); if (!grid) return;
    var live = SALE_EVENTS.filter(function (ev) { return eventStatus(ev) === 'live'; });
    var soon = SALE_EVENTS.filter(function (ev) { return eventStatus(ev) === 'scheduled'; });
    var codes = COUPONS.filter(function (c) { return c.active && !/^WELCOME-/i.test(c.code); });
    var welcome = COUPONS.filter(function (c) { return /^WELCOME-/i.test(c.code); }).length;
    var since = Date.now() - 30 * DAY_MS, disc = 0, n = 0, after = 0;
    ORDERS.forEach(function (o) {
      if (o.isTest || o.status !== 'completed' || !(o.discount > 0)) return;
      var t = Date.parse(o.paidAt || o.date); if (t < since) return;
      disc += usdToAudAt(o.discount, t); after += usdToAudAt(o.total, t); n++;
    });
    var deals = allProducts().filter(function (p) { return p.weeklyDeal; }).length;
    grid.innerHTML = [
      kpiCell({ label: 'Sale events', value: num(live.length), count: 'live', delta: '', sub: live.length ? esc(live[0].title) + ', ' + live[0].percentOff + '% off' : soon.length ? plural(soon.length, 'scheduled') : 'None running' }),
      kpiCell({ label: 'Discount codes', value: num(codes.length), count: 'active', delta: '', sub: welcome ? plural(welcome, 'welcome code') + ' issued' : '' }),
      kpiCell({ label: 'Discount given, 30 days', value: fmtA(disc), delta: '', sub: n ? 'On ' + plural(n, 'order') + ' worth ' + fmtA(after) : 'No discounted orders' }),
      kpiCell({ label: 'Weekly deals', value: num(deals), count: 'live', delta: '', sub: 'Picked every Monday' })
    ].join('');
  }
  function resetCouponForm() {
    $('admCouponEditId').value = '';
    $('admNewCouponCode').value = ''; $('admNewCouponVal').value = ''; $('admNewCouponLimit').value = '';
    $('admNewCouponExpiry').value = '';
    couponTypeDropdown.setValue('pct'); couponScopeDropdown.setValue('sitewide');
    $('admCouponFormTitle').textContent = 'Create discount code';
    $('admCouponSubmitBtn').textContent = 'Create discount code';
    $('admCouponCancelBtn').hidden = true;
  }
  function fillCouponForm(c) {
    $('admCouponEditId').value = c.code;
    $('admNewCouponCode').value = c.code; $('admNewCouponVal').value = c.val; $('admNewCouponLimit').value = c.limit || '';
    $('admNewCouponExpiry').value = c.expiresAt || '';
    couponTypeDropdown.setValue(c.type); couponScopeDropdown.setValue(scopeValueFor(c));
    $('admCouponFormTitle').textContent = 'Edit discount code';
    $('admCouponSubmitBtn').textContent = 'Save changes';
    $('admCouponCancelBtn').hidden = false;
  }
  function callUpsertCoupon(payload) {
    return invokeAdminFn('admin-upsert-coupon', payload, 'Could not save the code.');
  }
  function callDeleteCoupon(code) {
    return invokeAdminFn('admin-delete-coupon', { code: code }, 'Could not delete the code.');
  }
  var couponsBody = $('admCouponsBody');
  if (couponsBody) couponsBody.addEventListener('click', async function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var code = tr.getAttribute('data-code');
    var c = COUPONS.filter(function (x) { return x.code === code; })[0]; if (!c) return;
    if (!can('admin')) return;
    if (e.target.classList.contains('adm-coupon-edit')) { fillCouponForm(c); }
    else if (e.target.classList.contains('adm-coupon-toggle')) {
      var toggleBtn = e.target;
      toggleBtn.disabled = true;
      callUpsertCoupon({
        editingCode: c.code, code: c.code, type: c.type, val: c.val, active: !c.active,
        usageLimit: c.limit, expiresAt: c.expiresAt, scope: c.scope, platform: c.platform, category: c.category
      }).then(function () {
        logAudit((c.active ? 'Deactivated' : 'Activated') + ' coupon ' + code);
        return refreshCoupons();
      }).catch(function (err) {
        toggleBtn.disabled = false;
        alert(err.message || 'Could not update the code.');
      });
    } else if (e.target.classList.contains('adm-coupon-del')) {
      if (!(await dialogConfirm('Delete coupon ' + code + '? This cannot be undone.', { title: 'Delete coupon', acceptLabel: 'Delete coupon' }))) return;
      callDeleteCoupon(code).then(function () {
        logAudit('Deleted coupon ' + code);
        if ($('admCouponEditId').value === code) resetCouponForm();
        return refreshCoupons();
      }).catch(function (err) { alert(err.message || 'Could not delete the code.'); });
    }
  });
  var couponCancelBtn = $('admCouponCancelBtn');
  if (couponCancelBtn) couponCancelBtn.addEventListener('click', resetCouponForm);
  var addCouponForm = $('admAddCouponForm');
  if (addCouponForm) addCouponForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var editId = $('admCouponEditId').value;
    var code = $('admNewCouponCode').value.trim().toUpperCase();
    var type = $('admNewCouponType').value;
    var val = parseFloat($('admNewCouponVal').value) || 0;
    var limit = parseInt($('admNewCouponLimit').value, 10) || null;
    var expiresAt = $('admNewCouponExpiry').value || null;
    var scopeInfo = parseScopeValue($('admCouponScope').value);
    if (!code || !val) return;
    var couponViolations = legalViolations(scopeInfo, function (price) {
      return type === 'flat' ? Math.max(0, price - val) : price * (1 - val / 100);
    });
    (couponViolations.ok ? Promise.resolve(true) : dialogConfirm(legalLeaveOutMessage(couponViolations, true), { title: 'Some products limit this code', acceptLabel: 'Save code' })).then(function (go) {
    if (!go) return;
    var submitBtn = $('admCouponSubmitBtn');
    if (submitBtn) submitBtn.disabled = true;
    callUpsertCoupon({
      editingCode: editId || undefined, code: code, type: type, val: val, active: true,
      usageLimit: limit, expiresAt: expiresAt, scope: scopeInfo.scope, platform: scopeInfo.platform, category: scopeInfo.category
    }).then(function () {
      logAudit((editId ? 'Updated' : 'Created') + ' discount code ' + code);
      resetCouponForm();
      return refreshCoupons();
    }).catch(function (err) {
      alert(err.message || 'Could not save the code.');
    }).then(function () {
      if (submitBtn) submitBtn.disabled = false;
    });
    });
  });

  /* ================================================================
     ROBLOX PANEL (container game pool that gamepasses get created in)
     ================================================================ */
  var ROBLOX_CONTAINERS = [];
  function refreshRobloxContainers() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('roblox_containers').select('*').order('created_at').then(function (res) {
      if (res.error) { console.error('[admin] failed to load roblox containers:', res.error.message); return; }
      ROBLOX_CONTAINERS = res.data || [];
      if (curPanel === 'sitemgmt') renderRobloxContainers();
      if (curPanel === 'home') renderHome();
    });
  }
  // Phase D fallback health - table may not exist yet if
  // roblox_cookie_health.sql hasn't been run, so a failed select here is
  // expected/harmless until then.
  var ROBLOX_COOKIE_BROKEN = false;
  function refreshRobloxCookieHealth() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('roblox_cookie_health').select('*').eq('id', true).maybeSingle().then(function (res) {
      ROBLOX_COOKIE_BROKEN = !!(res.data && !res.error && !res.data.ok);
      var el = $('admRobloxCookieWarning');
      if (el) {
        if (res.error || !res.data || res.data.ok) { el.hidden = true; }
        else { el.hidden = false; el.textContent = 'Robux fallback cookie is broken (' + (res.data.last_error || 'unknown error') + ') - refresh it, then update the ROBLOX_FALLBACK_COOKIE secret.'; }
      }
      if (curPanel === 'home') renderHome();
    });
  }
  /* ================================================================
     ROBUX POOL PANEL (shared leased-gamepass pool checkout draws from)
     ================================================================ */
  function refreshRobloxPool() {
    var body = $('admRobloxPoolBody'); if (!body) return Promise.resolve();
    return invokeAdminFn('admin-robux-pool', { action: 'stats' }, 'Could not load the pool.').then(function (data) {
      renderRobloxPool(data.stats, data.passes || []);
    }).catch(function (err) {
      var msg = $('admRobloxPoolMsg'); if (msg) msg.textContent = err.message;
    });
  }
  function renderRobloxPool(stats, passes) {
    stats = stats || { total: 0, free_now: 0, leased_now: 0 };
    var t = $('admRoboxPoolTotal'), f = $('admRoboxPoolFree'), l = $('admRoboxPoolLeased');
    if (t) t.textContent = stats.total;
    if (f) f.textContent = stats.free_now;
    if (l) l.textContent = stats.leased_now;
    var body = $('admRobloxPoolBody'); if (!body) return;
    if (!passes.length) { body.innerHTML = '<tr><td colspan="6" class="adm-empty">No pool passes yet - seed some to start.</td></tr>'; return; }
    body.innerHTML = passes.map(function (p) {
      var leased = p.leased_order_id && p.lease_expires_at && new Date(p.lease_expires_at).getTime() > Date.now();
      var state = !p.active ? 'Retired' : (leased ? 'Leased' : 'Free');
      var act = p.active
        ? '<button type="button" class="btn btn-ghost adm-btn-sm adm-pool-toggle" data-pool-action="retire" data-gamepass="' + esc(p.gamepass_id) + '">Retire</button>'
        : '<button type="button" class="btn btn-ghost adm-btn-sm adm-pool-toggle" data-pool-action="restore" data-gamepass="' + esc(p.gamepass_id) + '">Restore</button>';
      return '<tr>' +
        '<td><a href="https://www.roblox.com/game-pass/' + esc(p.gamepass_id) + '/" target="_blank" rel="noopener">' + esc(p.gamepass_id) + '</a></td>' +
        '<td>' + esc(p.universe_id) + '</td>' +
        '<td><span class="dt-badge ' + (state === 'Free' ? 'ok' : (state === 'Leased' ? 'warn' : 'err')) + '">' + state + '</span></td>' +
        '<td>' + (leased && p.lease_price_robux != null ? esc(p.lease_price_robux) + ' R$' : '–') + '</td>' +
        '<td>' + (leased ? new Date(p.lease_expires_at).toLocaleString() : '–') + '</td>' +
        '<td>' + act + '</td>' +
        '</tr>';
    }).join('');
  }
  var robloxPoolBodyEl = $('admRobloxPoolBody');
  if (robloxPoolBodyEl) robloxPoolBodyEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.adm-pool-toggle');
    if (!btn) return;
    var action = btn.getAttribute('data-pool-action');
    var gamepassId = btn.getAttribute('data-gamepass');
    var msg = $('admRobloxPoolMsg');
    btn.disabled = true;
    if (msg) msg.textContent = action === 'retire' ? 'Retiring pass…' : 'Restoring pass…';
    invokeAdminFn('admin-robux-pool', { action: action, gamepassId: gamepassId }, 'Could not update the pass.').then(function (data) {
      if (msg) msg.textContent = action === 'retire' ? 'Pass retired - it is out of the pool and off sale on Roblox.' : 'Pass restored to the pool.';
      logAudit((action === 'retire' ? 'Retired' : 'Restored') + ' Robux pool pass ' + gamepassId);
      renderRobloxPool(data.stats, data.passes || []);
    }).catch(function (err) {
      if (msg) msg.textContent = err.message;
      btn.disabled = false;
    });
  });
  var robloxPoolSeedForm = $('admRobloxPoolSeedForm');
  if (robloxPoolSeedForm) robloxPoolSeedForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var count = Math.max(1, Math.min(25, parseInt($('admRobloxPoolSeedCount').value, 10) || 5));
    var btn = $('admRobloxPoolSeedBtn'), msg = $('admRobloxPoolMsg');
    btn.disabled = true;
    if (msg) msg.textContent = 'Creating gamepasses on Roblox…';
    invokeAdminFn('admin-robux-pool', { action: 'seed', count: count }, 'Could not seed the pool.').then(function (data) {
      if (msg) msg.textContent = 'Created ' + data.created + ' of ' + count + ' requested pass' + (count === 1 ? '' : 'es') + (data.errors && data.errors.length ? ' - ' + data.errors[0] : '.');
      logAudit('Seeded ' + data.created + ' Robux pool pass(es)');
      return refreshRobloxPool();
    }).catch(function (err) {
      if (msg) msg.textContent = err.message;
    }).then(function () {
      btn.disabled = false;
    });
  });

  /* ================================================================
     SITE ACCESS PANEL (open / maintenance)
     ================================================================ */
  var siteMode = 'open';
  var SITE_MODE_COPY = {
    open: { status: 'Open', badge: 'ok', hint: 'Open: the storefront, checkout, and dashboard all work normally for every visitor.' },
    maintenance: { status: 'Maintenance', badge: 'warn', hint: 'Maintenance: every visitor except staff sees a maintenance page instead of the site - nothing can be bought or browsed until this is switched back to Open.' }
  };
  function applySiteModeUI(mode) {
    var copy = SITE_MODE_COPY[mode] || SITE_MODE_COPY.open;
    if (typeof renderSiteKpis === 'function') setTimeout(renderSiteKpis, 0);
    var cur = $('admSiteCurrentStatus');
    if (cur) { cur.textContent = copy.status; cur.className = 'dt-badge ' + copy.badge; }
    var modeHint = $('admSiteModeHint');
    if (modeHint) modeHint.textContent = copy.hint;
    document.querySelectorAll('.adm-site-mode-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
    var maintFields = $('admSiteMaintFields');
    if (maintFields) maintFields.hidden = mode !== 'maintenance';
  }
  var testerAccessDropdown = makeDropdown($('admSiteTesterDD'), {
    valueInput: $('admSiteMaintAllowIds'), placeholder: 'Select testers', searchable: true, multi: true
  });
  function populateTesterOptions() {
    testerAccessDropdown.setOptions(
      USERS.map(function (u) { return { value: u.id, label: u.name + (u.email ? ' · ' + u.email : '') }; })
        .sort(function (a, b) { return a.label.localeCompare(b.label); }),
      testerAccessDropdown.getValue()
    );
  }
  function refreshSiteStatus() {
    if (!window.coldSupabase) return Promise.resolve();
    return Promise.all([
      window.coldSupabase.from('site_status').select('id, mode, maintenance_message, maintenance_ends_at, updated_at').eq('id', true).maybeSingle(),
      // The tester allowlist is not publicly readable; admins fetch it by RPC.
      window.coldSupabase.rpc('admin_maintenance_allowlist')
    ]).then(function (both) {
      var res = both[0];
      var data = res && res.data;
      if (data) data.maintenance_allow_user_ids = both[1] && !both[1].error && Array.isArray(both[1].data) ? both[1].data : [];
      siteMode = (data && data.mode) || 'open';
      applySiteModeUI(siteMode);
      if (data) {
        var msgEl = $('admSiteMaintMsg'); if (msgEl) msgEl.value = data.maintenance_message || '';
        var endsEl = $('admSiteMaintEnds');
        if (endsEl) endsEl.value = data.maintenance_ends_at ? toDatetimeLocalValue(new Date(data.maintenance_ends_at)) : '';
        var ids = Array.isArray(data.maintenance_allow_user_ids) ? data.maintenance_allow_user_ids : [];
        if (USERS.length) populateTesterOptions();
        testerAccessDropdown.setValue(ids, true);
      }
    });
  }
  document.querySelectorAll('.adm-site-mode-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      siteMode = b.getAttribute('data-mode');
      applySiteModeUI(siteMode);
    });
  });
  var admSiteSaveBtn = $('admSiteSaveBtn');
  if (admSiteSaveBtn) admSiteSaveBtn.addEventListener('click', function () {
    if (!can('owner')) { alert('Only the owner can change site access.'); return; }
    var msg = $('admSiteMaintMsg'), ends = $('admSiteMaintEnds');
    var testerIds = testerAccessDropdown.getValue();
    var payload = {
      mode: siteMode,
      message: msg ? msg.value.trim() : '',
      endsAt: ends && ends.value ? new Date(ends.value).toISOString() : null,
      allowUserIds: Array.isArray(testerIds) ? testerIds : []
    };
    admSiteSaveBtn.disabled = true;
    invokeAdminFn('admin-set-site-status', payload, 'Could not update site status.').then(function () {
      logAudit('Set site access to ' + siteMode);
      var m = $('admSiteMsg'); if (m) m.textContent = 'Saved.';
      return refreshSiteStatus();
    }).catch(function (err) {
      var m = $('admSiteMsg'); if (m) m.textContent = err.message || 'Could not save.';
    }).then(function () {
      admSiteSaveBtn.disabled = false;
    });
  });

  function callUpsertRobloxContainer(payload) {
    return invokeAdminFn('admin-upsert-roblox-container', payload, 'Save failed.');
  }
  function resetRobloxContainerForm() {
    $('admRobloxContainerEditId').value = '';
    $('admRobloxContainerUniverseId').value = '';
    $('admRobloxContainerLabel').value = '';
    $('admRobloxContainerFormTitle').textContent = 'Add container game';
    $('admRobloxContainerSubmitBtn').textContent = 'Add container';
    $('admRobloxContainerCancelBtn').hidden = true;
  }
  function renderRobloxContainers() {
    var body = $('admRobloxContainersBody'); if (!body) return;
    renderSiteKpis();
    body.innerHTML = ROBLOX_CONTAINERS.map(function (c) {
      var full = c.gamepass_count >= 50;
      var statusBadge = !c.active ? '<span class="dt-badge warn">Disabled</span>' : full ? '<span class="dt-badge err">Full</span>' : '<span class="dt-badge ok">Open</span>';
      return '<tr data-id="' + esc(c.id) + '">' +
        '<td class="dt-mono">' + esc(c.universe_id) + '</td>' +
        '<td>' + esc(c.label || '') + '</td>' +
        '<td>' + c.gamepass_count + ' / 50</td>' +
        '<td>' + statusBadge + '</td>' +
        '<td class="adm-row-actions">' +
          '<button class="btn btn-ghost adm-btn-sm adm-roblox-edit" type="button">Edit</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-roblox-toggle" type="button">' + (c.active ? 'Disable' : 'Enable') + '</button>' +
        '</td></tr>';
    }).join('') || '<tr><td colspan="5" class="adm-empty">No container games registered yet.</td></tr>';
  }
  var robloxContainersBody = $('admRobloxContainersBody');
  if (robloxContainersBody) robloxContainersBody.addEventListener('click', function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var id = tr.getAttribute('data-id');
    var c = ROBLOX_CONTAINERS.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    if (e.target.classList.contains('adm-roblox-edit')) {
      $('admRobloxContainerEditId').value = c.id;
      $('admRobloxContainerUniverseId').value = c.universe_id;
      $('admRobloxContainerLabel').value = c.label || '';
      $('admRobloxContainerFormTitle').textContent = 'Edit container game';
      $('admRobloxContainerSubmitBtn').textContent = 'Save changes';
      $('admRobloxContainerCancelBtn').hidden = false;
    } else if (e.target.classList.contains('adm-roblox-toggle')) {
      callUpsertRobloxContainer({ id: c.id, universeId: c.universe_id, label: c.label, active: !c.active }).then(function () {
        logAudit((c.active ? 'Disabled' : 'Enabled') + ' Roblox container ' + c.universe_id);
        return refreshRobloxContainers();
      }).catch(function (err) { alert(err.message || 'Could not update the container.'); });
    }
  });
  var robloxContainerCancelBtn = $('admRobloxContainerCancelBtn');
  if (robloxContainerCancelBtn) robloxContainerCancelBtn.addEventListener('click', resetRobloxContainerForm);
  var robloxContainerForm = $('admRobloxContainerForm');
  if (robloxContainerForm) robloxContainerForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var editId = $('admRobloxContainerEditId').value;
    var universeId = $('admRobloxContainerUniverseId').value.trim();
    var label = $('admRobloxContainerLabel').value.trim();
    if (!universeId) return;
    var submitBtn = $('admRobloxContainerSubmitBtn');
    if (submitBtn) submitBtn.disabled = true;
    callUpsertRobloxContainer({ id: editId || undefined, universeId: universeId, label: label, active: true }).then(function () {
      logAudit((editId ? 'Updated' : 'Added') + ' Roblox container ' + universeId);
      resetRobloxContainerForm();
      return refreshRobloxContainers();
    }).catch(function (err) {
      var msg = $('admRobloxContainerMsg'); if (msg) msg.textContent = err.message || 'Could not save the container.';
    }).then(function () {
      if (submitBtn) submitBtn.disabled = false;
    });
  });

  // Shared by the Posts and Tutorials forms - read/tutorial time is
  // computed from the body's word count (200 wpm) instead of typed in by
  // hand, so it can't drift out of sync with the actual content.
  function estimateReadMins(text) {
    var words = (text || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 200));
  }
  var postBodyInput = $('admNewPostBody');
  if (postBodyInput) postBodyInput.addEventListener('input', function () { $('admNewPostRead').value = estimateReadMins(postBodyInput.value); });
  var tutBodyInput = $('admNewTutBody');
  if (tutBodyInput) tutBodyInput.addEventListener('input', function () { $('admNewTutMins').value = estimateReadMins(tutBodyInput.value); });

  /* ================================================================
     BLOG POSTS PANEL
     ================================================================ */
  var POSTS = [];
  function mapContentRow(row) { return Object.assign({ id: row.id, slug: row.slug, visible: row.visible }, row.data || {}); }
  function refreshPosts() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('content').select('*').eq('type', 'post').order('created_at', { ascending: false }).then(function (res) {
      if (res.error) { console.error('[admin] failed to load posts:', res.error.message); return; }
      POSTS = (res.data || []).map(mapContentRow);
      if (curPanel === 'content') renderPosts();
    });
  }
  function callUpsertContent(type, id, slug, visible, data) {
    return invokeAdminFn('admin-upsert-content', { id: id || null, type: type, slug: slug, visible: visible, data: data }, 'Could not save.');
  }
  function callDeleteContent(id) {
    return invokeAdminFn('admin-delete-content', { id: id }, 'Could not delete.');
  }
  // Blog & Tutorials overview.
  function renderBlogKpis() {
    var grid = $('admBlogKpis'); if (!grid) return;
    function split(list) { var live = list.filter(function (x) { return x.visible !== false; }).length; return { live: live, draft: list.length - live }; }
    var p = split(POSTS), t = split(TUTORIALS);
    var latest = POSTS.concat(TUTORIALS, RELEASES).map(function (x) { return Date.parse(x.updatedAt || x.createdAt || x.date || x.publishedAt || '') || 0; }).reduce(function (m, v) { return v > m ? v : m; }, 0);
    grid.innerHTML = [
      kpiCell({ label: 'Blog posts', value: num(p.live), count: 'live', delta: '', sub: p.draft ? plural(p.draft, 'draft') : 'No drafts' }),
      kpiCell({ label: 'Tutorials', value: num(t.live), count: 'live', delta: '', sub: t.draft ? plural(t.draft, 'draft') : 'No drafts' }),
      kpiCell({ label: 'Releases', value: num(RELEASES.length), delta: '', sub: 'Release notes' }),
      kpiCell({ label: 'Last update', value: latest ? esc(fmtDate(new Date(latest))) : '–', delta: '', sub: 'Across posts, tutorials and releases' })
    ].join('');
  }
  function renderPosts() {
    renderBlogKpis();
    var q = ($('admPostSearch') || {}).value || '';
    q = q.trim().toLowerCase();
    var rows = POSTS.filter(function (p) { return !q || p.title.toLowerCase().indexOf(q) >= 0; });
    $('admPostBody').innerHTML = rows.map(function (p) {
      return '<tr data-id="' + esc(p.id) + '">' +
        '<td>' + esc(p.title) + '</td>' +
        '<td>' + esc(p.category) + '</td>' +
        '<td>' + esc(p.author) + '</td>' +
        '<td>' + esc(p.date) + '</td>' +
        '<td>' + (p.visible ? '<span class="dt-badge ok">Published</span>' : '<span class="dt-badge err">Draft</span>') + '</td>' +
        '<td class="adm-row-actions">' +
          '<button class="btn btn-ghost adm-btn-sm adm-post-edit" type="button"' + (can('admin') ? '' : ' disabled') + '>Edit</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-post-toggle" type="button"' + (can('admin') ? '' : ' disabled') + '>' + (p.visible ? 'Unpublish' : 'Publish') + '</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-post-del" type="button"' + (can('admin') ? '' : ' disabled') + '>Delete</button>' +
        '</td></tr>';
    }).join('') || '<tr><td colspan="6" class="adm-empty">No posts yet.</td></tr>';
  }
  var postCategoryDropdown = makeDropdown($('admNewPostCategoryDD'), { valueInput: $('admNewPostCategory') });
  postCategoryDropdown.setOptions(['Devlog', 'Studio News', 'Craft'], 'Devlog');
  function fillPostForm(p) {
    $('admPostEditId').value = p.id;
    $('admNewPostTitle').value = p.title;
    postCategoryDropdown.setValue(p.category);
    $('admNewPostAuthor').value = p.author;
    $('admNewPostDate').value = p.date;
    $('admNewPostCover').value = p.cover;
    $('admNewPostDek').value = p.dek;
    $('admNewPostBody').value = p.body;
    $('admNewPostRead').value = estimateReadMins(p.body);
    $('admNewPostPublished').checked = p.visible;
    $('admPostFormTitle').textContent = 'Edit post';
    $('admPostFormSubmit').textContent = 'Save changes';
    $('admPostFormCancel').hidden = false;
  }
  function resetPostForm() {
    $('admAddPostForm').reset();
    postCategoryDropdown.setValue('Devlog');
    $('admPostEditId').value = '';
    $('admPostFormTitle').textContent = 'Add post';
    $('admPostFormSubmit').textContent = 'Add post';
    $('admPostFormCancel').hidden = true;
  }
  var postBody = $('admPostBody');
  if (postBody) postBody.addEventListener('click', async function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var id = tr.getAttribute('data-id');
    var p = POSTS.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    if (e.target.classList.contains('adm-post-edit')) {
      if (!can('admin')) return;
      fillPostForm(p);
    } else if (e.target.classList.contains('adm-post-toggle')) {
      if (!can('admin')) return;
      var newVisible = !p.visible;
      var postData = Object.assign({}, p); delete postData.id; delete postData.slug; delete postData.visible;
      callUpsertContent('post', p.id, p.slug, newVisible, postData)
        .then(function () { logAudit((newVisible ? 'Published' : 'Unpublished') + ' post "' + p.title + '"'); return refreshPosts(); })
        .catch(function (err) { alert(err.message || 'Could not update post.'); });
    } else if (e.target.classList.contains('adm-post-del')) {
      if (!can('admin')) return;
      if (!(await dialogConfirm('Delete “' + p.title + '”? This cannot be undone.', { title: 'Delete post', acceptLabel: 'Delete post' }))) return;
      callDeleteContent(p.id)
        .then(function () { logAudit('Deleted post "' + p.title + '"'); return refreshPosts(); })
        .catch(function (err) { alert(err.message || 'Could not delete post.'); });
    }
  });
  var postSearch = $('admPostSearch');
  if (postSearch) postSearch.addEventListener('input', renderPosts);
  var postCancelBtn = $('admPostFormCancel');
  if (postCancelBtn) postCancelBtn.addEventListener('click', resetPostForm);
  var addPostForm = $('admAddPostForm');
  if (addPostForm) addPostForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var title = $('admNewPostTitle').value.trim();
    if (!title) return;
    var editId = $('admPostEditId').value;
    var existing = editId ? POSTS.filter(function (x) { return x.id === editId; })[0] : null;
    var visible = $('admNewPostPublished').checked;
    var data = {
      title: title,
      category: $('admNewPostCategory').value,
      author: $('admNewPostAuthor').value.trim() || 'coldd',
      date: $('admNewPostDate').value,
      readMins: estimateReadMins($('admNewPostBody').value),
      cover: $('admNewPostCover').value.trim() || '/banner.jpg',
      dek: $('admNewPostDek').value.trim(),
      body: $('admNewPostBody').value,
      tags: existing ? existing.tags : [],
      featured: existing ? existing.featured : false
    };
    var slug = existing ? existing.slug : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    callUpsertContent('post', editId || null, slug, visible, data)
      .then(function () {
        logAudit((existing ? 'Edited' : 'Added') + ' post "' + title + '"');
        resetPostForm();
        return refreshPosts();
      })
      .catch(function (err) { alert(err.message || 'Could not save post.'); });
  });

  /* ================================================================
     TUTORIALS PANEL
     ================================================================ */
  var TUTORIALS = [];
  function refreshTutorials() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('content').select('*').eq('type', 'tutorial').order('created_at', { ascending: false }).then(function (res) {
      if (res.error) { console.error('[admin] failed to load tutorials:', res.error.message); return; }
      TUTORIALS = (res.data || []).map(mapContentRow);
      if (curPanel === 'content') renderTutorials();
    });
  }
  function renderTutorials() {
    renderBlogKpis();
    var q = ($('admTutSearch') || {}).value || '';
    q = q.trim().toLowerCase();
    var rows = TUTORIALS.filter(function (t) { return !q || t.title.toLowerCase().indexOf(q) >= 0; });
    $('admTutBody').innerHTML = rows.map(function (t) {
      return '<tr data-id="' + esc(t.id) + '">' +
        '<td>' + esc(t.title) + '</td>' +
        '<td>' + esc(t.track) + '</td>' +
        '<td>' + esc(t.difficulty) + '</td>' +
        '<td>' + esc(t.platform) + '</td>' +
        '<td>' + t.order + '</td>' +
        '<td>' + (t.visible ? '<span class="dt-badge ok">Published</span>' : '<span class="dt-badge err">Draft</span>') + '</td>' +
        '<td class="adm-row-actions">' +
          '<button class="btn btn-ghost adm-btn-sm adm-tut-edit" type="button"' + (can('admin') ? '' : ' disabled') + '>Edit</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-tut-toggle" type="button"' + (can('admin') ? '' : ' disabled') + '>' + (t.visible ? 'Unpublish' : 'Publish') + '</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-tut-del" type="button"' + (can('admin') ? '' : ' disabled') + '>Delete</button>' +
        '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="adm-empty">No tutorials yet.</td></tr>';
  }
  var tutTrackDropdown = makeDropdown($('admNewTutTrackDD'), { valueInput: $('admNewTutTrack') });
  tutTrackDropdown.setOptions(['Scripting', 'Building', 'Server Setup'], 'Scripting');
  var tutDifficultyDropdown = makeDropdown($('admNewTutDifficultyDD'), { valueInput: $('admNewTutDifficulty') });
  tutDifficultyDropdown.setOptions(['Beginner', 'Intermediate', 'Advanced'], 'Beginner');
  var tutPlatformDropdown = makeDropdown($('admNewTutPlatformDD'), { valueInput: $('admNewTutPlatform') });
  tutPlatformDropdown.setOptions(['Roblox'], 'Roblox');
  function fillTutForm(t) {
    $('admTutEditId').value = t.id;
    $('admNewTutTitle').value = t.title;
    tutTrackDropdown.setValue(t.track);
    tutDifficultyDropdown.setValue(t.difficulty);
    tutPlatformDropdown.setValue(t.platform);
    $('admNewTutOrder').value = t.order;
    $('admNewTutCover').value = t.cover;
    $('admNewTutVideo').value = t.video || '';
    $('admNewTutSummary').value = t.summary;
    $('admNewTutBody').value = t.body;
    $('admNewTutMins').value = estimateReadMins(t.body);
    $('admNewTutPublished').checked = t.visible;
    $('admTutFormTitle').textContent = 'Edit tutorial';
    $('admTutFormSubmit').textContent = 'Save changes';
    $('admTutFormCancel').hidden = false;
  }
  function resetTutForm() {
    $('admAddTutForm').reset();
    tutTrackDropdown.setValue('Scripting'); tutDifficultyDropdown.setValue('Beginner'); tutPlatformDropdown.setValue('Roblox');
    $('admTutEditId').value = '';
    $('admTutFormTitle').textContent = 'Add tutorial';
    $('admTutFormSubmit').textContent = 'Add tutorial';
    $('admTutFormCancel').hidden = true;
  }
  var tutBody = $('admTutBody');
  if (tutBody) tutBody.addEventListener('click', async function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var id = tr.getAttribute('data-id');
    var t = TUTORIALS.filter(function (x) { return x.id === id; })[0]; if (!t) return;
    if (e.target.classList.contains('adm-tut-edit')) {
      if (!can('admin')) return;
      fillTutForm(t);
    } else if (e.target.classList.contains('adm-tut-toggle')) {
      if (!can('admin')) return;
      var newVisible = !t.visible;
      var tutData = Object.assign({}, t); delete tutData.id; delete tutData.slug; delete tutData.visible;
      callUpsertContent('tutorial', t.id, t.slug, newVisible, tutData)
        .then(function () { logAudit((newVisible ? 'Published' : 'Unpublished') + ' tutorial "' + t.title + '"'); return refreshTutorials(); })
        .catch(function (err) { alert(err.message || 'Could not update tutorial.'); });
    } else if (e.target.classList.contains('adm-tut-del')) {
      if (!can('admin')) return;
      if (!(await dialogConfirm('Delete “' + t.title + '”? This cannot be undone.', { title: 'Delete tutorial', acceptLabel: 'Delete tutorial' }))) return;
      callDeleteContent(t.id)
        .then(function () { logAudit('Deleted tutorial "' + t.title + '"'); return refreshTutorials(); })
        .catch(function (err) { alert(err.message || 'Could not delete tutorial.'); });
    }
  });
  var tutSearch = $('admTutSearch');
  if (tutSearch) tutSearch.addEventListener('input', renderTutorials);
  var tutCancelBtn = $('admTutFormCancel');
  if (tutCancelBtn) tutCancelBtn.addEventListener('click', resetTutForm);
  var addTutForm = $('admAddTutForm');
  if (addTutForm) addTutForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var title = $('admNewTutTitle').value.trim();
    if (!title) return;
    var editId = $('admTutEditId').value;
    var existing = editId ? TUTORIALS.filter(function (x) { return x.id === editId; })[0] : null;
    var visible = $('admNewTutPublished').checked;
    var data = {
      title: title,
      track: $('admNewTutTrack').value,
      difficulty: $('admNewTutDifficulty').value,
      platform: $('admNewTutPlatform').value,
      order: parseInt($('admNewTutOrder').value, 10) || 1,
      estMins: estimateReadMins($('admNewTutBody').value),
      cover: $('admNewTutCover').value.trim() || '/scripts.jpg',
      video: $('admNewTutVideo').value.trim(),
      summary: $('admNewTutSummary').value.trim(),
      body: $('admNewTutBody').value
    };
    var slug = existing ? existing.slug : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    callUpsertContent('tutorial', editId || null, slug, visible, data)
      .then(function () {
        logAudit((existing ? 'Edited' : 'Added') + ' tutorial "' + title + '"');
        resetTutForm();
        return refreshTutorials();
      })
      .catch(function (err) { alert(err.message || 'Could not save tutorial.'); });
  });

  /* ================================================================
     RELEASES PANEL
     ================================================================ */
  var RELEASES = [];
  function refreshReleases() {
    if (!window.coldSupabase) return Promise.resolve();
    return window.coldSupabase.from('content').select('*').eq('type', 'release').order('created_at', { ascending: false }).then(function (res) {
      if (res.error) { console.error('[admin] failed to load releases:', res.error.message); return; }
      RELEASES = (res.data || []).map(mapContentRow);
      if (curPanel === 'content') renderReleases();
    });
  }
  function renderReleases() {
    renderBlogKpis();
    var q = ($('admRelSearch') || {}).value || '';
    q = q.trim().toLowerCase();
    var rows = RELEASES.filter(function (r) { return !q || r.title.toLowerCase().indexOf(q) >= 0; });
    $('admRelBody').innerHTML = rows.map(function (r) {
      return '<tr data-id="' + esc(r.id) + '">' +
        '<td class="dt-mono">' + esc(r.version || '–') + '</td>' +
        '<td>' + esc(r.kind) + '</td>' +
        '<td>' + esc(r.title) + '</td>' +
        '<td>' + esc(r.date) + '</td>' +
        '<td>' + (r.visible ? '<span class="dt-badge ok">Published</span>' : '<span class="dt-badge err">Draft</span>') + '</td>' +
        '<td class="adm-row-actions">' +
          '<button class="btn btn-ghost adm-btn-sm adm-rel-edit" type="button"' + (can('admin') ? '' : ' disabled') + '>Edit</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-rel-toggle" type="button"' + (can('admin') ? '' : ' disabled') + '>' + (r.visible ? 'Unpublish' : 'Publish') + '</button>' +
          '<button class="btn btn-ghost adm-btn-sm adm-rel-del" type="button"' + (can('admin') ? '' : ' disabled') + '>Delete</button>' +
        '</td></tr>';
    }).join('') || '<tr><td colspan="6" class="adm-empty">No releases yet.</td></tr>';
  }
  var relKindDropdown = makeDropdown($('admNewRelKindDD'), { valueInput: $('admNewRelKind') });
  relKindDropdown.setOptions(['Feature', 'Fix', 'Announcement'], 'Feature');
  function fillRelForm(r) {
    $('admRelEditId').value = r.id;
    $('admNewRelVersion').value = r.version || '';
    relKindDropdown.setValue(r.kind);
    $('admNewRelTitle').value = r.title;
    $('admNewRelDate').value = r.date;
    $('admNewRelAffects').value = (r.affects || []).join(', ');
    $('admNewRelSummary').value = r.summary;
    $('admNewRelPublished').checked = r.visible;
    $('admRelFormTitle').textContent = 'Edit release';
    $('admRelFormSubmit').textContent = 'Save changes';
    $('admRelFormCancel').hidden = false;
  }
  function resetRelForm() {
    $('admAddRelForm').reset();
    relKindDropdown.setValue('Feature');
    $('admRelEditId').value = '';
    $('admRelFormTitle').textContent = 'Add release';
    $('admRelFormSubmit').textContent = 'Add release';
    $('admRelFormCancel').hidden = true;
  }
  var relBody = $('admRelBody');
  if (relBody) relBody.addEventListener('click', async function (e) {
    var tr = e.target.closest('tr'); if (!tr) return;
    var id = tr.getAttribute('data-id');
    var r = RELEASES.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    if (e.target.classList.contains('adm-rel-edit')) {
      if (!can('admin')) return;
      fillRelForm(r);
    } else if (e.target.classList.contains('adm-rel-toggle')) {
      if (!can('admin')) return;
      var newVisible = !r.visible;
      var relData = Object.assign({}, r); delete relData.id; delete relData.slug; delete relData.visible;
      callUpsertContent('release', r.id, r.slug, newVisible, relData)
        .then(function () { logAudit((newVisible ? 'Published' : 'Unpublished') + ' release "' + r.title + '"'); return refreshReleases(); })
        .catch(function (err) { alert(err.message || 'Could not update release.'); });
    } else if (e.target.classList.contains('adm-rel-del')) {
      if (!can('admin')) return;
      if (!(await dialogConfirm('Delete “' + r.title + '”? This cannot be undone.', { title: 'Delete release', acceptLabel: 'Delete release' }))) return;
      callDeleteContent(r.id)
        .then(function () { logAudit('Deleted release "' + r.title + '"'); return refreshReleases(); })
        .catch(function (err) { alert(err.message || 'Could not delete release.'); });
    }
  });
  var relSearch = $('admRelSearch');
  if (relSearch) relSearch.addEventListener('input', renderReleases);
  var relCancelBtn = $('admRelFormCancel');
  if (relCancelBtn) relCancelBtn.addEventListener('click', resetRelForm);
  var addRelForm = $('admAddRelForm');
  if (addRelForm) addRelForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('admin')) return;
    var title = $('admNewRelTitle').value.trim();
    if (!title) return;
    var editId = $('admRelEditId').value;
    var existing = editId ? RELEASES.filter(function (x) { return x.id === editId; })[0] : null;
    var visible = $('admNewRelPublished').checked;
    var data = {
      version: $('admNewRelVersion').value.trim(),
      kind: $('admNewRelKind').value,
      title: title,
      date: $('admNewRelDate').value,
      affects: $('admNewRelAffects').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
      summary: $('admNewRelSummary').value.trim(),
      details: ''
    };
    var slug = existing ? existing.slug : (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'release') + '-' + Date.now().toString(36);
    callUpsertContent('release', editId || null, slug, visible, data)
      .then(function () {
        logAudit((existing ? 'Edited' : 'Added') + ' release "' + title + '"');
        resetRelForm();
        return refreshReleases();
      })
      .catch(function (err) { alert(err.message || 'Could not save release.'); });
  });

  /* ================================================================
     STAFF PANEL - real, backed by profiles.is_admin/role. All writes go
     through admin-set-staff-role (service role, requires the CALLER to
     be an owner, refuses self-changes).
     ================================================================ */
  var ADM_DD_CHEV = '<svg class="adm-dd-chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  function callSetStaffRole(email, role) {
    return invokeAdminFn('admin-set-staff-role', { email: email, role: role }, 'Could not update staff access.');
  }
  // Site Management overview.
  function renderSiteKpis() {
    var grid = $('admSiteKpis'); if (!grid) return;
    var copy = SITE_MODE_COPY[siteMode] || SITE_MODE_COPY.open;
    var open = ROBLOX_CONTAINERS.filter(function (c) { return c.active && c.gamepass_count < 50; }).length;
    var passes = ROBLOX_CONTAINERS.reduce(function (s, c) { return s + (c.gamepass_count || 0); }, 0);
    grid.innerHTML = [
      kpiCell({ label: 'Site', value: '<span class="dt-badge ' + copy.badge + ' adm-site-kpi">' + esc(copy.status) + '</span>', delta: '', sub: siteMode === 'maintenance' ? 'Only staff can use the site' : 'Everyone can browse and buy' }),
      kpiCell({ label: 'Robux containers', value: num(open), count: 'of ' + num(ROBLOX_CONTAINERS.length) + ' open', delta: '', sub: num(passes) + ' gamepasses made' }),
      kpiCell({ label: 'Staff', value: num(STAFF.length), delta: '', sub: 'With admin access' }),
      kpiCell({ label: 'Accounts', value: num(USERS.length), delta: '', sub: 'Signed up on coldd.dev' })
    ].join('');
  }
  function renderStaff() {
    renderSiteKpis();
    $('admStaffBody').innerHTML = STAFF.map(function (s) {
      var isSelf = s.id === (window.__ADMIN_ID || null);
      var editable = can('owner') && !isSelf;
      var roleMenu = ['owner', 'admin', 'support'].map(function (r) {
        return '<button type="button" class="adm-dd-opt' + (r === s.role ? ' active' : '') + '" data-value="' + r + '" role="option" aria-selected="' + (r === s.role ? 'true' : 'false') + '"><span>' + r + '</span><span class="adm-dd-radio"></span></button>';
      }).join('');
      return '<tr data-id="' + s.id + '" data-email="' + esc(s.email || '') + '"><td>' + esc(s.name) + (isSelf ? ' <span class="adm-sub">(you)</span>' : '') + '</td><td class="dt-mono">' + esc(s.email || '–') + '</td>' +
        '<td><div class="adm-dd adm-dd-inline adm-staff-role-dd"' + (editable ? '' : ' data-disabled="1"') + '>' +
          '<button type="button" class="adm-dd-btn"' + (editable ? '' : ' disabled') + ' aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val">' + esc(s.role) + '</span>' + ADM_DD_CHEV + '</button>' +
          '<div class="adm-dd-menu" role="listbox" aria-label="Role" hidden>' + roleMenu + '</div>' +
        '</div></td>' +
        '<td class="adm-row-actions">' + (editable ? '<button class="btn btn-ghost adm-btn-sm adm-staff-remove" type="button">Revoke access</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="adm-empty">No staff yet.</td></tr>';
  }
  var staffBody = $('admStaffBody');
  if (staffBody) staffBody.addEventListener('click', async function (e) {
    var ddBtn = e.target.closest('.adm-staff-role-dd .adm-dd-btn');
    if (ddBtn) {
      if (ddBtn.disabled) return;
      var dd = ddBtn.closest('.adm-staff-role-dd');
      var menu = dd.querySelector('.adm-dd-menu');
      var wasOpen = !menu.hidden;
      staffBody.querySelectorAll('.adm-staff-role-dd').forEach(function (d) { d.classList.remove('open'); d.querySelector('.adm-dd-menu').hidden = true; });
      if (!wasOpen) { dd.classList.add('open'); menu.hidden = false; }
      return;
    }
    var opt = e.target.closest('.adm-staff-role-dd .adm-dd-opt');
    if (opt) {
      if (!can('owner')) return;
      var tr = opt.closest('tr'); var id = tr.getAttribute('data-id'), email = tr.getAttribute('data-email');
      var s = STAFF.filter(function (x) { return x.id === id; })[0]; if (!s || !email) return;
      var newRole = opt.getAttribute('data-value');
      callSetStaffRole(email, newRole)
        .then(function () { logAudit('Changed ' + s.name + '\'s role to ' + newRole); return refreshStaff(); })
        .catch(function (err) { alert(err.message || 'Could not update role.'); });
      return;
    }
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest('.adm-staff-role-dd')) return;
    document.querySelectorAll('.adm-staff-role-dd.open').forEach(function (d) { d.classList.remove('open'); d.querySelector('.adm-dd-menu').hidden = true; });
  });
  if (staffBody) staffBody.addEventListener('click', async function (e) {
    if (!e.target.classList.contains('adm-staff-remove')) return;
    if (!can('owner')) return;
    var tr = e.target.closest('tr'); var id = tr.getAttribute('data-id'), email = tr.getAttribute('data-email');
    var s = STAFF.filter(function (x) { return x.id === id; })[0]; if (!s || !email) return;
    if (!(await dialogConfirm('Revoke ' + s.name + '\'s staff access?', { title: 'Revoke staff access', acceptLabel: 'Revoke access' }))) return;
    callSetStaffRole(email, null)
      .then(function () { logAudit('Revoked staff access for ' + s.name); return refreshStaff(); })
      .catch(function (err) { alert(err.message || 'Could not revoke access.'); });
  });
  var newStaffRoleDropdown = makeDropdown($('admNewStaffRoleDD'), { valueInput: $('admNewStaffRole') });
  newStaffRoleDropdown.setOptions([
    { value: 'support', label: 'Support agent' },
    { value: 'admin', label: 'Admin' },
    { value: 'owner', label: 'Owner' }
  ], 'support');
  var addStaffForm = $('admAddStaffForm');
  if (addStaffForm) addStaffForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!can('owner')) return;
    var email = $('admNewStaffEmail').value.trim();
    var role = $('admNewStaffRole').value;
    var msgEl = $('admStaffMsg');
    if (!email) return;
    callSetStaffRole(email, role).then(function (data) {
      logAudit('Granted ' + (data.username || email) + ' staff access (' + role + ')');
      addStaffForm.reset(); newStaffRoleDropdown.setValue('support', true);
      if (msgEl) { msgEl.className = 'co-msg show'; msgEl.textContent = 'Access granted.'; }
      return refreshStaff();
    }).catch(function (err) {
      if (msgEl) { msgEl.className = 'co-msg err show'; msgEl.textContent = err.message || 'Could not grant access.'; }
    });
  });

  /* ================================================================
     AUDIT LOG PANEL
     ================================================================ */
  var auditQuery = '', auditActor = '', auditType = '';

  // errKind -> label for the type filter and the row rendering.
  var AUDIT_ERR_KINDS = {
    js_error: 'JS error',
    unhandled_rejection: 'Unhandled rejection',
    edge_function: 'Edge function',
    checkout: 'Checkout',
    robux_checkout: 'Robux checkout'
  };

  // Declared before renderAudit() runs; makeDropdown returns a no-op shim if
  // the element is missing, so this is safe even on a stripped page.
  var auditActorDropdown = makeDropdown($('admAuditActorDD'), {
    valueInput: $('admAuditActor'),
    placeholder: 'All staff',
    onChange: function (v) { auditActor = v || ''; renderAudit(); }
  });
  var auditTypeDropdown = makeDropdown($('admAuditTypeDD'), {
    valueInput: $('admAuditType'),
    placeholder: 'All activity',
    onChange: function (v) { auditType = v || ''; renderAudit(); }
  });
  if (auditTypeDropdown) {
    auditTypeDropdown.setOptions([
      { value: '', label: 'All activity' },
      { value: 'staff', label: 'Staff actions' },
      { value: 'error', label: 'All errors' },
      { value: 'err:js_error', label: '— JS errors' },
      { value: 'err:unhandled_rejection', label: '— Unhandled rejections' },
      { value: 'err:edge_function', label: '— Edge function' },
      { value: 'err:checkout', label: '— Checkout' },
      { value: 'err:robux_checkout', label: '— Robux checkout' }
    ]);
  }
  if ($('admAuditSearch')) {
    $('admAuditSearch').addEventListener('input', function (e) {
      auditQuery = e.target.value.trim();
      renderAudit();
    });
  }

  function renderAudit() {
    var warn = $('admAuditWarn');
    if (warn) {
      warn.hidden = !AUDIT_PERSIST_ERROR;
      if (AUDIT_PERSIST_ERROR) {
        warn.innerHTML = '<strong>This log is not being saved.</strong> Entries below are only in this browser tab and ' +
          'will disappear on reload. The admin_audit_log table is missing or unreadable - run ' +
          '<code>supabase/admin_audit_log.sql</code> in the Supabase SQL editor. ' +
          '<span class="adm-sub">(' + esc(AUDIT_PERSIST_ERROR) + ')</span>';
      }
    }

    var actors = [];
    AUDIT.forEach(function (a) { if (a.actor && actors.indexOf(a.actor) < 0) actors.push(a.actor); });
    actors.sort();
    if (auditActorDropdown) {
      auditActorDropdown.setOptions([{ value: '', label: 'All staff' }].concat(actors.map(function (n) {
        return { value: n, label: n };
      })));
      auditActorDropdown.setValue(auditActor, true);
    }
    if (auditTypeDropdown) auditTypeDropdown.setValue(auditType, true);

    var q = auditQuery.toLowerCase();
    var rows = AUDIT.filter(function (a) {
      if (auditActor && a.actor !== auditActor) return false;
      if (auditType === 'staff' && a.kind !== 'staff') return false;
      if (auditType === 'error' && a.kind !== 'error') return false;
      if (auditType.indexOf('err:') === 0 && (a.kind !== 'error' || a.errKind !== auditType.slice(4))) return false;
      if (q) {
        // Match staff name / action text, and - for error rows - the
        // reference code, function name, kind and page URL, so a code a
        // customer read back ("it said ERR-4K9X2P") actually finds its row.
        var hay = [a.action, a.actor, a.code, a.fnName, a.errKind, a.pageUrl]
          .filter(Boolean).join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    if ($('admAuditCount')) {
      $('admAuditCount').textContent = rows.length === AUDIT.length
        ? (AUDIT.length + ' entr' + (AUDIT.length === 1 ? 'y' : 'ies'))
        : (rows.length + ' of ' + AUDIT.length);
    }

    var body = $('admAuditBody');
    body.innerHTML = rows.map(function (a, i) {
      if (a.kind === 'error') {
        var kindLabel = AUDIT_ERR_KINDS[a.errKind] || a.errKind || 'Error';
        return '<tr class="adm-audit-err-row"><td>' + fmtDateTime(new Date(a.ts)) + '</td>' +
          '<td><span class="adm-err-code">' + esc(a.code || 'ERR-??????') + '</span></td>' +
          '<td><span class="dt-badge">' + esc(kindLabel) + '</span> ' + esc(a.action) +
          (a.fnName ? ' <span class="adm-sub">(' + esc(a.fnName) + ')</span>' : '') +
          ' <button type="button" class="adm-err-details-btn" data-idx="' + i + '">Details</button></td></tr>';
      }
      return '<tr><td>' + fmtDateTime(new Date(a.ts)) + '</td><td>' + esc(a.actor) + '</td><td>' + esc(a.action) + '</td></tr>';
    }).join('') || ('<tr><td colspan="3" class="adm-empty">' +
      (AUDIT.length ? 'No entries match that filter.' : 'No actions logged yet.') + '</td></tr>');

    // The click handler is wired once, but `rows` is rebuilt on every
    // render (filter, refresh); stash the current set on the element so
    // the handler resolves data-idx against what's actually on screen
    // rather than a stale closure from the first render.
    body.__auditRows = rows;
    if (!body.__errDetailsWired) {
      body.__errDetailsWired = true;
      body.addEventListener('click', function (e) {
        var btn = e.target.closest('.adm-err-details-btn');
        if (!btn) return;
        var row = (body.__auditRows || [])[Number(btn.getAttribute('data-idx'))];
        if (row) openErrDetails(row);
      });
    }
  }

  function openErrDetails(row) {
    var overlay = $('admErrOverlay');
    if (!overlay) return;
    $('admErrCode').textContent = row.code || 'ERR-??????';
    $('admErrKind').textContent = row.errKind || '';
    $('admErrWhen').textContent = fmtDateTime(new Date(row.ts));
    $('admErrMsg').textContent = row.action || '';
    $('admErrUrl').textContent = row.pageUrl || '–';
    $('admErrUA').textContent = row.userAgent || '–';
    $('admErrUser').textContent = row.userId || 'Not signed in';
    var ctxEl = $('admErrContext');
    var ctxWrap = $('admErrContextWrap');
    var hasCtx = row.context && Object.keys(row.context).length;
    if (ctxWrap) ctxWrap.hidden = !hasCtx;
    if (ctxEl && hasCtx) ctxEl.textContent = JSON.stringify(row.context, null, 2);
    var stackWrap = $('admErrStackWrap');
    var stackEl = $('admErrStack');
    if (stackWrap) stackWrap.hidden = !row.stack;
    if (stackEl && row.stack) stackEl.textContent = row.stack;
    overlay.hidden = false;
  }
  var admErrCloseBtn = $('admErrClose');
  if (admErrCloseBtn) admErrCloseBtn.addEventListener('click', function () { $('admErrOverlay').hidden = true; });
  var admErrOverlayEl = $('admErrOverlay');
  if (admErrOverlayEl) admErrOverlayEl.addEventListener('click', function (e) { if (e.target === admErrOverlayEl) admErrOverlayEl.hidden = true; });

  /* ================================================================
     FINANCES (2026-11-25)
     The owner's finance system, moved from the Google Sheet "Finance
     Tracker", on one page: cards, net revenue, the weekly log, expenses and
     the expense log; Settings holds the rates, instalments, income tax and
     GST. Locked by the database, not by this page: finance_allowed() guards
     every finance_* table (RLS), so for any other account every read comes
     back empty and every write is refused. The lock screen is only the message.
     Tax transfer per week = the rise in max(tax on this year's total income
     (coldd, TCG and job pay) less tax withheld from the pay, instalment rate x
     this year's revenue), split
     between coldd and TCG by that week's revenue, as the sheet does. The tax
     reserve should hold everything owed so far less the instalments paid.
     All money here is AU$, shown with a plain $.
     ================================================================ */
  var FIN = { access: null, loading: null, loaded: false, settings: null, weeks: [], expenses: [], cats: [], instalments: [],
    view: 'main', range: 'month', sheet: 'weeks', editId: null, filter: { cats: [], from: '', to: '', q: '' }, salesTries: 0 };
  var FIN_CATS = ['Developer payment', 'Licence purchase', 'Giveaway payout', 'Refunds', 'AI tools', 'Software subscriptions', 'Utility subscriptions', 'Marketing', 'Robux purchases', 'Fees'];
  var FIN_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767', '#4fb3c8', '#a8a35a', '#b07cc6', '#7f8c99'];
  var FIN_NUM_FIELDS = ['revenue', 'tcg_revenue', 'tcg_expenses', 'other_income', 'other_withheld'];
  var FIN_DD_CHEV = '<svg class="adm-dd-chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

  function finToday() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date()); }
  function finD(s) { return new Date(s + 'T00:00:00Z'); }
  function finIso(d) { return d.toISOString().slice(0, 10); }
  function finAdd(s, days) { return finIso(new Date(finD(s).getTime() + days * DAY_MS)); }
  function finSunday(s) { var w = finD(s).getUTCDay(); return w === 0 ? s : finAdd(s, 7 - w); }
  function finLastSunday(s) { var w = finD(s).getUTCDay(); return finAdd(s, -w); }
  function finFy(s) { var y = +s.slice(0, 4); return +s.slice(5, 7) >= 7 ? y : y - 1; }
  function finFyLabel(y) { return y + '-' + String((y + 1) % 100).padStart(2, '0'); }
  function finShort(s) { return finD(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function finLong(s) { return finD(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function finMonthName(s) { return finD(s).toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function finM(v) { v = Number(v) || 0; return (v < -0.004 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function finM0(v) { v = Math.round(Number(v) || 0); return (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-AU'); }
  function finK(v) { return Math.abs(Number(v) || 0) >= 1000 ? finM0(v) : finM(v); }
  function finPct(v, d) { return (Number(v) * 100).toFixed(d == null ? 1 : d).replace(/\.0+$/, '') + '%'; }
  function finEntries(n) { return num(n) + (n === 1 ? ' entry' : ' entries'); }
  function finNum(s) {
    if (s == null) return null;
    s = String(s).replace(/[A$,\s]/g, '');
    if (s === '' || s === '-') return null;
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }
  function finInVal(v) { return v == null || v === '' ? '' : Number(v).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function finAllCats() {
    var out = FIN_CATS.slice();
    FIN.cats.forEach(function (c) { if (out.indexOf(c.name) < 0) out.push(c.name); });
    FIN.expenses.forEach(function (e) { if (out.indexOf(e.category) < 0) out.push(e.category); });
    return out;
  }
  function finCatColor(name) { var all = finAllCats(), i = all.indexOf(name); return FIN_COLORS[(i < 0 ? all.length : i) % FIN_COLORS.length]; }
  // "November Week 1 (7th)": named after the month and date the week ends on (ends 1st to 7th = Week 1).
  function finOrd(n) { var s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return n + s; }
  function finWeekLabel(we) { var d = finD(we), n = d.getUTCDate(); return d.toLocaleDateString('en-AU', { month: 'long', timeZone: 'UTC' }) + ' Week ' + Math.ceil(n / 7) + ' (' + finOrd(n) + ')'; }
  function finWeekDates(we) { return finShort(finAdd(we, -6)) + ' to ' + finShort(we); }

  /* ---- Tax maths (the sheet's rules, plus the Medicare phase-in and the low income tax offset) ---- */
  function finTaxOn(p) {
    var s = FIN.settings, out = { income: 0, lito: 0, medicare: 0, total: 0 };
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
  function finBrackets() {
    var br = (FIN.settings.tax_brackets || []).map(function (b) { return [Number(b[0]), Number(b[1])]; }).sort(function (a, b) { return a[0] - b[0]; });
    var cum = 0;
    return br.map(function (b, i) { var row = { start: b[0], rate: b[1], cum: cum }; if (br[i + 1]) cum += (br[i + 1][0] - b[0]) * b[1]; return row; });
  }
  function finExpByWeek() {
    var m = {};
    FIN.expenses.forEach(function (e) { var k = finSunday(e.spent_on); m[k] = (m[k] || 0) + Number(e.amount); });
    return m;
  }
  // Every week of one financial year, oldest first, with its transfer worked out.
  function finRows(fy) {
    var start = fy + '-07-01', end = (fy + 1) + '-06-30', rate = Number(FIN.settings.instalment_rate) || 0;
    var exp = finExpByWeek(), P = 0, R = 0, W = 0, Lprev = 0;
    return FIN.weeks.filter(function (w) { return w.week_ending >= start && w.week_ending <= end; })
      .sort(function (a, b) { return a.week_ending < b.week_ending ? -1 : 1; })
      .map(function (w) {
        var rev = Number(w.revenue) || 0, ex = exp[w.week_ending] || 0, tr = Number(w.tcg_revenue) || 0, te = Number(w.tcg_expenses) || 0;
        var oi = Number(w.other_income) || 0, wh = Number(w.other_withheld) || 0;
        P += rev - ex + tr - te + oi; R += rev + tr; W += wh;
        var tax = finTaxOn(P), L = Math.max(tax.total - W, R * rate, 0);
        var combined = L - Lprev; Lprev = L;
        var share = rev + tr > 0 ? rev / (rev + tr) : 1;
        var tc = combined * share;
        return { w: w, we: w.week_ending, rev: rev, exp: ex, profit: rev - ex, tr: tr, te: te, oi: oi, wh: wh, P: P, R: R, W: W, L: L, tax: tax,
          colddT: tc, tcgT: combined - tc };
      });
  }
  function finQuarters(fy, rows) {
    var rate = Number(FIN.settings.instalment_rate) || 0, y2 = fy + 1, fl = finFyLabel(fy);
    var qs = [[fy + '-07-01', fy + '-09-30', fy + '-10-28', 'Jul to Sep'], [fy + '-10-01', fy + '-12-31', y2 + '-02-28', 'Oct to Dec'],
      [y2 + '-01-01', y2 + '-03-31', y2 + '-04-28', 'Jan to Mar'], [y2 + '-04-01', y2 + '-06-30', y2 + '-07-28', 'Apr to Jun']];
    return qs.map(function (q, i) {
      var income = rows.filter(function (r) { return r.we >= q[0] && r.we <= q[1]; }).reduce(function (s, r) { return s + r.rev + r.tr; }, 0);
      var rec = FIN.instalments.filter(function (x) { return x.fy === fl && x.quarter === i + 1; })[0] || null;
      return { q: i + 1, fy: fl, start: q[0], end: q[1], due: q[2], label: q[3], income: income, calc: income * rate, rec: rec,
        paid: rec && rec.amount_paid != null ? Number(rec.amount_paid) : null };
    });
  }
  // What the tax account should hold right now: everything owed this year so far
  // (coldd and TCG together) less the instalments already paid to the ATO.
  function finReserve() {
    var t = finToday(), fy = finFy(t), rows = finRows(fy), fl = finFyLabel(fy);
    var owed = rows.length ? rows[rows.length - 1].L : 0;
    var paid = FIN.instalments.filter(function (x) { return x.fy === fl; }).reduce(function (s, x) { return s + (Number(x.amount_paid) || 0); }, 0);
    return { owed: owed, paid: paid, need: owed - paid };
  }
  // Where the year stands with the ATO if it ended today (no forecast): tax on this year's profit
  // so far against the PAYG instalments paid and tax withheld. Anything owing is already in the
  // tax transfers: each week's transfer covers the tax on the profit so far once that is more than
  // the instalment rate, so the reserve always holds it.
  function finEofy() {
    var fy = finFy(finToday()), rows = finRows(fy), fl = finFyLabel(fy);
    if (!rows.length) return null;
    var last = rows[rows.length - 1], tax = finTaxOn(last.P);
    var paid = FIN.instalments.filter(function (x) { return x.fy === fl; }).reduce(function (s, x) { return s + (Number(x.amount_paid) || 0); }, 0);
    return { profit: last.P, tax: tax, paid: paid, wh: last.W, weeks: rows.length, refund: paid + last.W - tax.total };
  }
  function finEofyLine(e) { return e.refund >= 0 ? finM0(e.refund) + ' estimated refund' : finM0(-e.refund) + ' owing, already in your transfers'; }
  function finEofyTitle(e) {
    var free = (finBrackets().filter(function (b) { return b.rate > 0; })[0] || { start: 0 }).start;
    var taxTxt = e.tax.total > 0.005
      ? finM(e.tax.total) + ' tax (' + finM(e.tax.income) + ' income tax, less ' + finM(e.tax.lito) + ' low income offset, plus ' + finM(e.tax.medicare) + ' Medicare levy)'
      : '$0 tax' + (e.profit < free ? ' (under the ' + finM0(free) + ' tax-free threshold)' : '');
    return 'End of financial year if it ended today (' + plural(e.weeks, 'week') + ' so far, no forecast): ' + finM(e.profit) + ' taxable profit, ' + taxTxt +
      ', against ' + finM(e.paid) + ' of PAYG instalments paid' + (e.wh > 0.005 ? ' and ' + finM(e.wh) + ' withheld' : '') + '. ' +
      (e.refund >= 0 ? 'The ATO would refund ' + finM(e.refund) + '.' : 'You would owe ' + finM(-e.refund) + ', which your weekly tax transfers have already set aside.');
  }

  /* ---- Loading ---- */
  function finCheckAccess() {
    if (FIN.access !== null || !window.coldSupabase) return Promise.resolve(FIN.access);
    return window.coldSupabase.rpc('finance_allowed').then(function (r) {
      FIN.access = !r.error && r.data === true;
      ['admNavFinLock', 'admNavLegFinLock'].forEach(function (id) { var lock = $(id); if (lock) lock.hidden = FIN.access; });
      return FIN.access;
    });
  }
  function finLoad() {
    if (FIN.loading) return FIN.loading;
    var sb = window.coldSupabase;
    FIN.loading = Promise.all([
      sb.from('finance_settings').select('*').eq('id', true).maybeSingle(),
      sb.from('finance_weeks').select('*').order('week_ending'),
      sb.from('finance_expenses').select('*').order('spent_on', { ascending: false }).order('created_at', { ascending: false }),
      sb.from('finance_expense_categories').select('name').order('name'),
      sb.from('finance_instalments').select('*'),
      sb.from('finance_receipt_inbox').select('id, message_id, account, sent_at, mail_from, subject, vendor, status, expense_id, files, error').in('status', ['waiting', 'unmatched', 'failed']).order('sent_at', { ascending: false }).limit(100),
      sb.from('mailbox_poll_state').select('account, login_ok, last_error, last_run_at, last_ok_at')
    ]).then(function (res) {
      var bad = res.filter(function (r) { return r.error; })[0];
      if (bad) throw bad.error;
      if (!res[0].data) throw new Error('No settings row');
      FIN.settings = res[0].data; FIN.weeks = res[1].data || []; FIN.expenses = res[2].data || [];
      FIN.cats = res[3].data || []; FIN.instalments = res[4].data || []; FIN.inbox = res[5].data || []; FIN.mailState = res[6].data || []; FIN.loaded = true;
    });
    return FIN.loading;
  }
  function renderFinances() {
    var locked = $('admFinLocked'), body = $('admFinBody'), head = $('admFinHeadTools');
    finCheckAccess().then(function (ok) {
      if (!ok) { locked.hidden = false; body.hidden = true; head.hidden = true; return; }
      locked.hidden = true; body.hidden = false; head.hidden = false;
      if (!FIN.loaded) {
        $('admFinKpis').innerHTML = '<p class="adm-empty">Loading…</p>';
        finLoad().then(finRenderView).catch(function (e) {
          FIN.loading = null;
          $('admFinKpis').innerHTML = '<p class="adm-empty">Could not load finances: ' + esc(e && e.message || 'unknown error') + '</p>';
        });
        return;
      }
      finRenderView();
    });
  }
  function finRenderView() {
    if (!FIN.loaded) return;
    var main = FIN.view === 'main';
    $('admFinMain').hidden = !main; $('admFinSettingsView').hidden = main;
    $('admFinRange').hidden = !main;
    finRenderMonthDD();
    $('admFinSettingsBtn').textContent = main ? 'Settings' : 'Back to finances';
    if (main) { finRenderOverview(); finRenderGst(); finRenderSheet(); finRenderExpForm(); finRenderExpList(); }
    else { finRenderSettings(); finRenderInstalments(); finRenderIncomeTax(); finRenderInbox(); }
  }

  /* ---- Periods: last week, this month, this year ---- */
  function finPeriod() {
    var t = finToday();
    if (FIN.range === 'week') { var we = finLastSunday(t); return { from: finAdd(we, -6), to: we, week: function (w) { return w === we; }, chartFrom: finAdd(we, -7 * 11) }; }
    if (FIN.range === 'year') { var fs = finFy(t) + '-07-01'; return { from: fs, to: t, week: function (w) { return w >= fs && w <= finSunday(t); }, chartFrom: fs }; }
    if (/^m:\d{4}-\d{2}$/.test(FIN.range)) {
      var mm = FIN.range.slice(2), end = mm + '-' + String(new Date(+mm.slice(0, 4), +mm.slice(5, 7), 0).getDate()).padStart(2, '0');
      return { from: mm + '-01', to: end < t ? end : t, week: function (w) { return finAdd(w, -3).slice(0, 7) === mm; }, chartFrom: finAdd(mm + '-01', -7 * 8) };
    }
    var m = t.slice(0, 7);
    return { from: m + '-01', to: t, week: function (w) { return finAdd(w, -3).slice(0, 7) === m; }, chartFrom: finAdd(m + '-01', -7 * 8) };
  }
  // Month picker beside the periods: any month with data, newest first.
  var finMonthDD = null;
  function finMonthOptions() {
    var now = finToday().slice(0, 7), first = now;
    FIN.weeks.forEach(function (w) { var m = finAdd(w.week_ending, -3).slice(0, 7); if (m < first) first = m; });
    FIN.expenses.forEach(function (e) { var m = String(e.spent_on).slice(0, 7); if (m < first) first = m; });
    var out = [], y = +now.slice(0, 4), mo = +now.slice(5, 7);
    for (var i = 0; i < 120; i++) {
      var key = y + '-' + String(mo).padStart(2, '0');
      out.push({ value: key, label: new Date(y, mo - 1, 1).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) });
      if (key <= first) break;
      if (--mo < 1) { mo = 12; y--; }
    }
    return out;
  }
  function finRenderMonthDD() {
    var seg = $('admFinRange'); if (!seg) return;
    var root = $('admFinMonthDD');
    if (!root) {
      root = document.createElement('div');
      root.className = 'adm-dd adm-dd-inline adm-fin-monthdd'; root.id = 'admFinMonthDD';
      root.innerHTML = '<button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + FIN_DD_CHEV + '</button><div class="adm-dd-menu" role="listbox" aria-label="Month" hidden></div>';
      seg.parentNode.insertBefore(root, seg.nextSibling);
      finMonthDD = makeDropdown(root, { placeholder: 'Pick a month', onChange: function (v) { if (!v) return; FIN.range = 'm:' + v; finSyncRange(); finRenderOverview(); } });
    }
    root.hidden = seg.hidden;
    finMonthDD.setOptions(finMonthOptions(), /^m:/.test(FIN.range) ? FIN.range.slice(2) : '');
    finSyncRange();
  }
  function finSyncRange() {
    document.querySelectorAll('#admFinRange [data-fin-range]').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-fin-range') === FIN.range); });
    var m = /^m:/.test(FIN.range) ? FIN.range.slice(2) : '', root = $('admFinMonthDD');
    if (finMonthDD) finMonthDD.setValue(m, true);
    if (root) root.classList.toggle('is-active', !!m);
  }
  function finGross(from, to) {
    if (!salesReady()) return null;
    var a = Date.parse(from + 'T00:00:00+10:00'), z = Date.parse(finAdd(to, 1) + 'T00:00:00+10:00');
    return homeSales().reduce(function (s, x) { return x.t >= a && x.t < z ? s + x.aud : s; }, 0);
  }
  function finRenderOverview() {
    var per = finPeriod();
    var weeks = FIN.weeks.filter(function (w) { return per.week(w.week_ending); });
    var net = weeks.reduce(function (s, w) { return s + (Number(w.revenue) || 0); }, 0);
    var exps = FIN.expenses.filter(function (e) { return e.spent_on >= per.from && e.spent_on <= per.to; });
    var spent = exps.reduce(function (s, e) { return s + Number(e.amount); }, 0);
    var profit = net - spent, gross = finGross(per.from, per.to), res = finReserve(), eofy = finEofy();
    if (gross == null && FIN.salesTries++ < 40) setTimeout(function () { if (curPanel === 'legacy-finances' && FIN.view === 'main') finRenderOverview(); }, 1500);
    $('admFinKpis').innerHTML = [
      finKpi({ label: 'Net revenue', value: finK(net), sub: gross == null ? 'Loading gross…' : finK(gross) + ' gross', title: 'Gross: all platforms, before fees and payout delays' }),
      finKpi({ label: 'Expenses', value: finK(spent), sub: net > 0 ? finPct(spent / net) + ' of net revenue' : '' }),
      finKpi({ label: 'Profit margin', value: net > 0 ? finPct(profit / net) : '–', sub: finM(profit) + ' profit' }),
      finKpi({ label: 'Tax reserve', value: finM(res.need), sub: eofy ? finEofyLine(eofy) : 'Should be in the tax account now',
        title: 'Tax reserve: ' + finM(res.owed) + ' owed this year so far, less ' + finM(res.paid) + ' paid to the ATO.' + (eofy ? '\n' + finEofyTitle(eofy) : '') })
    ].join('');
    finRenderNetChart(per);
    finRenderExpChart(per);
    finRenderMix(exps, spent);
  }
  // A card: label, figure, one line under it (no empty change line in between).
  function finKpi(o) {
    return '<div class="adm-kpi-cell adm-fin-kpi"' + (o.title ? ' title="' + esc(o.title) + '"' : '') + '><span class="adm-kpi-label">' + esc(o.label) + '</span>' +
      '<span class="adm-kpi-value"><b>' + o.value + '</b>' + (o.count ? '<em>' + o.count + '</em>' : '') + '</span>' +
      (o.sub ? '<span class="adm-fin-kpi-sub">' + o.sub + '</span>' : '') + '</div>';
  }
  function finBuckets(weeks) {
    return weeks.map(function (we) {
      return { start: new Date(finAdd(we, -6) + 'T00:00:00+10:00'), end: new Date(finAdd(we, 1) + 'T00:00:00+10:00'), short: finShort(we), long: finWeekLabel(we) };
    });
  }
  function finChartWeeks(per) {
    var to = finSunday(per.to), out = [];
    for (var we = finSunday(per.chartFrom); we <= to; we = finAdd(we, 7)) out.push(we);
    return out;
  }
  function finAxis(t) { return '$' + axisNum(t); }
  // The financial year July to June, a month at a time; months still to come stay empty.
  function finFyMonths() {
    var fy = finFy(finToday()), out = [];
    for (var i = 0; i < 12; i++) { var d = new Date(fy, 6 + i, 1); out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); }
    return out;
  }
  function finMonthBuckets(ms) {
    return ms.map(function (m) {
      var d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1);
      return { start: d, end: new Date(d.getFullYear(), d.getMonth() + 1, 1), short: d.toLocaleDateString('en-AU', { month: 'short' }), long: d.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) };
    });
  }
  function finRenderNetMonths(box) {
    var ms = finFyMonths(), idx = {}, now = ms.indexOf(finToday().slice(0, 7));
    ms.forEach(function (m, i) { idx[m] = i; });
    var z = function () { return ms.map(function () { return 0; }); };
    var rev = z(), exp = z(), prof = z(), tax = z(), has = z();
    finRows(finFy(finToday())).forEach(function (r) {
      var i = idx[finAdd(r.we, -3).slice(0, 7)]; if (i == null) return;
      rev[i] += r.rev; exp[i] += r.exp; prof[i] += r.profit; tax[i] += r.colddT || 0; has[i] = 1;
    });
    var upto = now >= 0 ? now : ms.length - 1;
    if (!has.some(Boolean)) { box.__chart = null; box.innerHTML = '<p class="adm-empty">No weeks in this financial year yet.</p>'; return; }
    var add = function (a, b) { return a + b; }, profPlot = prof.map(function (v) { return Math.max(0, v); });
    box.__chart = {
      buckets: finMonthBuckets(ms), step: 1, upto: upto, single: true, axis: finAxis, aria: 'Net revenue and profit by month, this financial year',
      series: [
        { key: 'net', label: 'Net revenue', color: 'var(--accent)', data: rev, total: rev.reduce(add, 0) },
        { key: 'profit', label: 'Profit', color: 'var(--price)', data: profPlot, total: profPlot.reduce(add, 0) }
      ],
      tip: function (i) {
        return '<div style="--pf:var(--accent)"><i></i>Net revenue<b>' + finM(rev[i]) + '</b></div>' +
          '<div style="--pf:var(--fg-3)"><i></i>Expenses<b>' + finM(exp[i]) + '</b></div>' +
          '<div style="--pf:var(--price)"><i></i>Profit<b>' + finM(prof[i]) + '</b></div>' +
          '<div class="adm-pc-tip-total">Tax transfers<b>' + finM(tax[i]) + '</b></div>';
      }
    };
    drawPlatChart(box);
  }
  function finRenderExpMonths(box) {
    var ms = finFyMonths(), idx = {}, now = ms.indexOf(finToday().slice(0, 7));
    ms.forEach(function (m, i) { idx[m] = i; });
    var total = ms.map(function () { return 0; }), byCat = {};
    FIN.expenses.forEach(function (e) {
      var i = idx[String(e.spent_on).slice(0, 7)]; if (i == null) return;
      total[i] += Number(e.amount);
      var c = byCat[e.category] = byCat[e.category] || ms.map(function () { return 0; });
      c[i] += Number(e.amount);
    });
    if (!total.some(function (v) { return v > 0; })) { box.__chart = null; box.innerHTML = '<p class="adm-empty">No expenses this financial year.</p>'; return; }
    var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b].reduce(function (s, v) { return s + v; }, 0) - byCat[a].reduce(function (s, v) { return s + v; }, 0); });
    box.__chart = {
      buckets: finMonthBuckets(ms), step: 1, upto: now >= 0 ? now : ms.length - 1, single: true, axis: finAxis, aria: 'Expenses by month, this financial year',
      series: [{ key: 'exp', label: 'Expenses', color: '#d95926', data: total, total: total.reduce(function (a, b) { return a + b; }, 0) }],
      tip: function (i) {
        var lines = cats.filter(function (c) { return byCat[c][i] > 0; }).map(function (c) {
          return '<div style="--pf:' + finCatColor(c) + '"><i></i>' + esc(c) + '<b>' + finM(byCat[c][i]) + '</b></div>';
        }).join('');
        return (lines || '<div>No expenses</div>') + '<div class="adm-pc-tip-total">Total<b>' + finM(total[i]) + '</b></div>';
      }
    };
    drawPlatChart(box);
  }
  function finRenderNetChart(per) {
    var box = $('admFinChart'); if (!box) return;
    if (FIN.range === 'year') return finRenderNetMonths(box);
    var calc = {}, fy = finFy(finToday());
    [fy - 1, fy].forEach(function (y) { finRows(y).forEach(function (r) { calc[r.we] = r; }); });
    var have = {}; FIN.weeks.forEach(function (w) { have[w.week_ending] = w; });
    var exp = finExpByWeek();
    var weeks = finChartWeeks(per).filter(function (we) { return have[we]; });
    if (!weeks.length) { box.__chart = null; box.innerHTML = '<p class="adm-empty">No weeks in this period yet.</p>'; return; }
    var rows = weeks.map(function (we) { var r = calc[we]; return r || { rev: Number(have[we].revenue) || 0, exp: exp[we] || 0, profit: (Number(have[we].revenue) || 0) - (exp[we] || 0), colddT: 0 }; });
    var add = function (a, b) { return a + b; };
    var netData = rows.map(function (r) { return r.rev; }), profData = rows.map(function (r) { return Math.max(0, r.profit); });
    box.__chart = {
      buckets: finBuckets(weeks), step: Math.max(1, Math.ceil(weeks.length / 8)), complete: true, single: true, axis: finAxis, aria: 'Net revenue and profit by week',
      series: [
        { key: 'net', label: 'Net revenue', color: 'var(--accent)', data: netData, total: netData.reduce(add, 0) },
        { key: 'profit', label: 'Profit', color: 'var(--price)', data: profData, total: profData.reduce(add, 0) }
      ],
      tip: function (i) {
        var r = rows[i];
        return '<div style="--pf:var(--accent)"><i></i>Net revenue<b>' + finM(r.rev) + '</b></div>' +
          '<div style="--pf:var(--fg-3)"><i></i>Expenses<b>' + finM(r.exp) + '</b></div>' +
          '<div style="--pf:var(--price)"><i></i>Profit<b>' + finM(r.profit) + '</b></div>' +
          '<div class="adm-pc-tip-total">Tax transfer<b>' + finM(r.colddT) + '</b></div>';
      }
    };
    drawPlatChart(box);
  }
  function finRenderExpChart(per) {
    var box = $('admFinExpChart'); if (!box) return;
    if (FIN.range === 'year') return finRenderExpMonths(box);
    var weeks = finChartWeeks(per), idx = {};
    weeks.forEach(function (we, i) { idx[we] = i; });
    var total = weeks.map(function () { return 0; }), byCat = {};
    FIN.expenses.forEach(function (e) {
      var i = idx[finSunday(e.spent_on)]; if (i == null) return;
      total[i] += Number(e.amount);
      var c = byCat[e.category] = byCat[e.category] || weeks.map(function () { return 0; });
      c[i] += Number(e.amount);
    });
    if (!total.some(function (v) { return v > 0; })) { box.__chart = null; box.innerHTML = '<p class="adm-empty">No expenses in this period.</p>'; return; }
    var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b].reduce(function (s, v) { return s + v; }, 0) - byCat[a].reduce(function (s, v) { return s + v; }, 0); });
    box.__chart = {
      buckets: finBuckets(weeks), step: Math.max(1, Math.ceil(weeks.length / 8)), complete: weeks[weeks.length - 1] < finToday(), single: true, axis: finAxis, aria: 'Expenses by week',
      series: [{ key: 'exp', label: 'Expenses', color: '#d95926', data: total, total: total.reduce(function (a, b) { return a + b; }, 0) }],
      tip: function (i) {
        var lines = cats.filter(function (c) { return byCat[c][i] > 0; }).map(function (c) {
          return '<div style="--pf:' + finCatColor(c) + '"><i></i>' + esc(c) + '<b>' + finM(byCat[c][i]) + '</b></div>';
        }).join('');
        return (lines || '<div>No expenses</div>') + '<div class="adm-pc-tip-total">Total<b>' + finM(total[i]) + '</b></div>';
      }
    };
    drawPlatChart(box);
  }
  function finRenderMix(exps, spent) {
    var box = $('admFinMix'); if (!box) return;
    if (!exps.length) { box.innerHTML = anEmpty('No expenses in this period.'); return; }
    var by = {};
    exps.forEach(function (e) { var c = by[e.category] = by[e.category] || { v: 0, n: 0 }; c.v += Number(e.amount); c.n++; });
    var cats = Object.keys(by).sort(function (a, b) { return by[b].v - by[a].v; });
    var slices = cats.map(function (c) { return { v: by[c].v, color: finCatColor(c), label: c, tip: sharePct(by[c].v / spent * 100) + ', ' + finM(by[c].v) }; });
    box.innerHTML = '<div class="adm-fin-mix">' +
      '<figure class="adm-pie">' + donutSvg(slices, { aria: 'Expenses by category', center: finK(spent), sub: 'spent' }) + '</figure>' +
      '<div class="adm-mix-table" role="table" aria-label="Expenses by category">' +
        '<div class="adm-mix-row is-head adm-fin-catrow" role="row"><span role="columnheader">Category</span><span role="columnheader">Spent</span><span role="columnheader">Share</span><span role="columnheader">Entries</span></div>' +
        cats.map(function (c) {
          return '<div class="adm-mix-row adm-fin-catrow" role="row" style="--pf:' + finCatColor(c) + '"><span role="cell" class="adm-pf"><b class="adm-dot"></b>' + esc(c) + '</span>' +
            '<span role="cell">' + finM(by[c].v) + '</span><span role="cell">' + sharePct(by[c].v / spent * 100) + '</span><span role="cell">' + num(by[c].n) + '</span></div>';
        }).join('') + '</div></div>';
  }

  /* ---- Weekly log (one scrolling panel: weeks or months) ---- */
  function finRenderSheet() {
    var table = $('admFinWeekTable'); if (!table) return;
    document.querySelectorAll('#admFinSheetSeg [data-fin-sheet]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-fin-sheet') === FIN.sheet); });
    $('admFinAddWeek').hidden = FIN.sheet !== 'weeks';
    if (FIN.sheet === 'months') { finRenderMonths(table); return; }
    var fy = finFy(finToday()), rows = finRows(fy);
    if (!rows.length) { table.innerHTML = '<tbody><tr><td class="adm-empty">No weeks yet. Add this week to start.</td></tr></tbody>'; return; }
    function inp(r, f, label) {
      return '<td><input class="adm-fin-in" type="text" inputmode="decimal" autocomplete="off" data-week="' + r.we + '" data-field="' + f + '" value="' + esc(finInVal(r.w[f])) + '" placeholder="–" aria-label="' + esc(label + ', ' + finWeekLabel(r.we)) + '" /></td>';
    }
    var tot = rows.reduce(function (s, r) { s.rev += r.rev; s.exp += r.exp; s.profit += r.profit; s.t += r.colddT; s.tt += r.tcgT || 0; s.tr += r.tr; s.te += r.te; s.oi += r.oi; s.wh += r.wh; return s; },
      { rev: 0, exp: 0, profit: 0, t: 0, tt: 0, tr: 0, te: 0, oi: 0, wh: 0 });
    var latest = rows[rows.length - 1].we;
    table.innerHTML = '<thead><tr><th scope="col">Week</th><th scope="col">Net revenue</th><th scope="col">Expenses</th><th scope="col">Profit</th><th scope="col" title="Move this from the coldd account to the tax account.">coldd tax transfer</th>' +
      '<th scope="col" class="adm-fin-oth">TCG revenue</th><th scope="col">TCG expenses</th><th scope="col" title="Move this from the TCG account to the tax account.">TCG tax transfer</th>' +
      '<th scope="col" class="adm-fin-oth" title="Your job\'s gross pay (before tax) from the payslip, in the week you were paid. Any other taxable income goes here too.">Job pay</th>' +
      '<th scope="col" title="The tax your employer took out of that pay (PAYG withholding), from the payslip.">Tax withheld</th><th scope="col"><span class="sr-only">Remove</span></th></tr></thead><tbody>' +
      rows.slice().reverse().map(function (r) {
        return '<tr' + (r.we === latest ? ' class="is-latest"' : '') + '><th scope="row" title="' + esc(finWeekDates(r.we)) + '">' + esc(finWeekLabel(r.we)) + '</th>' + inp(r, 'revenue', 'Net revenue') +
          '<td><button type="button" class="adm-fin-exp" data-fin-week-exp="' + r.we + '" title="See or log this week\'s expenses">' + finM(r.exp) + '</button></td>' +
          '<td class="' + (r.profit < 0 ? 'is-neg' : '') + '">' + finM(r.profit) + '</td>' +
          '<td class="adm-fin-transfer">' + finM(r.colddT) + '</td>' +
          '<td class="adm-fin-oth">' + inp(r, 'tcg_revenue', 'TCG revenue').slice(4) + inp(r, 'tcg_expenses', 'TCG expenses') +
          '<td class="adm-fin-transfer">' + finM(r.tcgT || 0) + '</td>' +
          '<td class="adm-fin-oth">' + inp(r, 'other_income', 'Job pay').slice(4) + inp(r, 'other_withheld', 'Tax withheld') +
          '<td><button type="button" class="adm-fin-del" data-fin-del-week="' + r.we + '" aria-label="Remove ' + esc(finWeekLabel(r.we)) + '">×</button></td></tr>';
      }).join('') + '</tbody>' +
      '<tfoot><tr><th scope="row">Financial year</th><td>' + finM(tot.rev) + '</td><td>' + finM(tot.exp) + '</td><td>' + finM(tot.profit) + '</td><td>' + finM(tot.t) + '</td>' +
      '<td class="adm-fin-oth">' + finM(tot.tr) + '</td><td>' + finM(tot.te) + '</td><td>' + finM(tot.tt) + '</td><td class="adm-fin-oth">' + finM(tot.oi) + '</td><td>' + finM(tot.wh) + '</td><td></td></tr></tfoot>';
  }
  function finRenderMonths(table) {
    var fy = finFy(finToday()), rows = finRows(fy), months = [];
    for (var i = 0; i < 12; i++) {
      var y = fy + (i >= 6 ? 1 : 0), m = ((6 + i) % 12) + 1, key = y + '-' + String(m).padStart(2, '0');
      // A week counts in the month most of its days fall in (the sheet's rule).
      var inM = rows.filter(function (r) { return finAdd(r.we, -3).slice(0, 7) === key; });
      var o = inM.reduce(function (s, r) { s.rev += r.rev; s.exp += r.exp; s.profit += r.profit; s.t += r.colddT; s.tt += r.tcgT || 0; return s; }, { rev: 0, exp: 0, profit: 0, t: 0, tt: 0 });
      o.key = key; o.n = inM.length; months.push(o);
    }
    var tot = months.reduce(function (s, o) { s.rev += o.rev; s.exp += o.exp; s.profit += o.profit; s.t += o.t; s.tt += o.tt; s.n += o.n; return s; }, { rev: 0, exp: 0, profit: 0, t: 0, tt: 0, n: 0 });
    table.innerHTML = '<thead><tr><th scope="col">Month</th><th scope="col">Net revenue</th><th scope="col">Expenses</th><th scope="col">Profit</th><th scope="col">Avg weekly profit</th><th scope="col">coldd tax transfers</th><th scope="col">TCG tax transfers</th></tr></thead><tbody>' +
      months.slice().reverse().map(function (o) {
        return '<tr' + (o.n ? '' : ' class="is-empty"') + '><th scope="row">' + esc(finMonthName(o.key + '-01')) + '</th><td>' + finM(o.rev) + '</td><td>' + finM(o.exp) + '</td>' +
          '<td class="' + (o.profit < 0 ? 'is-neg' : '') + '">' + finM(o.profit) + '</td><td>' + (o.n ? finM(o.profit / o.n) : '–') + '</td><td>' + finM(o.t) + '</td><td>' + finM(o.tt) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th scope="row">Financial year</th><td>' + finM(tot.rev) + '</td><td>' + finM(tot.exp) + '</td><td>' + finM(tot.profit) + '</td><td>' + (tot.n ? finM(tot.profit / tot.n) : '–') + '</td><td>' + finM(tot.t) + '</td><td>' + finM(tot.tt) + '</td></tr></tfoot>';
  }
  function finAfterChange() { finRenderOverview(); finRenderSheet(); }
  function finSaveWeekField(we, field, value) {
    var row = FIN.weeks.filter(function (w) { return w.week_ending === we; })[0];
    if (!row || FIN_NUM_FIELDS.indexOf(field) < 0) return;
    var before = row[field];
    row[field] = value;
    finAfterChange();
    var patch = { updated_at: new Date().toISOString() }; patch[field] = value;
    window.coldSupabase.from('finance_weeks').update(patch).eq('week_ending', we).select('week_ending').then(function (r) {
      if (r.error || !r.data || !r.data.length) {
        row[field] = before; finAfterChange();
        admToast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false);
      }
    });
  }
  function finAddWeek() {
    var t = finToday(), have = FIN.weeks.map(function (w) { return w.week_ending; }).sort();
    var next = have.length ? finAdd(have[have.length - 1], 7) : finSunday(t);
    if (next > finAdd(finSunday(t), 7)) { admToast('The next week is already there.', false); return; }
    window.coldSupabase.from('finance_weeks').insert({ week_ending: next }).select('*').then(function (r) {
      if (r.error) { admToast('Could not add the week: ' + r.error.message, false); return; }
      FIN.weeks.push(r.data[0]);
      finAfterChange();
      var first = document.querySelector('#admFinWeekTable input[data-week="' + next + '"][data-field="revenue"]');
      if (first) first.focus();
    });
  }
  function finDeleteWeek(we) {
    dialogConfirm('Remove ' + finWeekLabel(we) + '? Its revenue and other income are deleted. Its expenses stay in the log.', { title: 'Remove week', acceptLabel: 'Remove week' }).then(function (ok) {
      if (!ok) return;
      window.coldSupabase.from('finance_weeks').delete().eq('week_ending', we).select('week_ending').then(function (r) {
        if (r.error || !r.data || !r.data.length) { admToast('Could not remove the week: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
        FIN.weeks = FIN.weeks.filter(function (w) { return w.week_ending !== we; });
        finAfterChange();
      });
    });
  }

  /* ---- Expense log ---- */
  var finCatPick = null, finPayPick = null, finFilterDD = null;
  var FIN_PAY = ['Debit Card', 'PayPal', 'Wise', 'Coinbase', 'Kraken', 'Bank Transfer'];
  var FIN_RCPT_BUCKET = 'finance-receipts';
  var FIN_CLIP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';
  // Past values first (most used), then the presets, for the "Paid to" and "Reason" boxes.
  function finUsed(field, presets) {
    var count = {};
    FIN.expenses.forEach(function (e) { var v = String(e[field] || '').trim(); if (v) count[v] = (count[v] || 0) + 1; });
    var out = Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b); });
    (presets || []).forEach(function (p) { if (!out.some(function (o) { return o.toLowerCase() === p.toLowerCase(); })) out.push(p); });
    return out;
  }
  function finComboHtml(id, value, placeholder, max) {
    return '<div class="adm-fin-combo" id="' + id + '"><input type="text" class="adm-input" maxlength="' + (max || 80) + '" autocomplete="off" spellcheck="false" placeholder="' + esc(placeholder) + '" value="' + esc(value || '') + '" />' +
      '<div class="adm-fin-combo-menu" role="listbox" hidden></div></div>';
  }
  // A text box with suggestions: pick someone paid before, or keep typing to add someone new.
  function finCombo(root, getOptions, emptyText) {
    if (!root) return;
    var input = root.querySelector('input'), menu = root.querySelector('.adm-fin-combo-menu'), hi = -1, items = [];
    function build() {
      var q = input.value.trim(), ql = q.toLowerCase();
      var list = getOptions().filter(function (o) { return !ql || o.toLowerCase().indexOf(ql) >= 0; }).slice(0, 40);
      items = list.map(function (o) { return { v: o, label: o }; });
      if (q && !list.some(function (o) { return o.toLowerCase() === ql; })) items.unshift({ v: q, label: 'Add "' + q + '"', add: true });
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
  function finPickHtml(id, label) {
    return '<div class="adm-dd adm-dd-inline adm-fin-pick" id="' + id + '"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + FIN_DD_CHEV + '</button>' +
      '<div class="adm-dd-menu" role="listbox" aria-label="' + esc(label) + '" hidden><input type="text" class="adm-dd-search adm-input" maxlength="40" autocomplete="off" spellcheck="false" placeholder="Search or type a new one" aria-label="Search ' + esc(label) + '" /><div class="adm-fin-pick-list"></div></div></div>';
  }
  function finPick(root, opts) {
    if (!root) return null;
    var btn = root.querySelector('.adm-dd-btn'), valEl = root.querySelector('.adm-dd-val'), menu = root.querySelector('.adm-dd-menu');
    var search = root.querySelector('.adm-dd-search'), list = root.querySelector('.adm-fin-pick-list'), value = opts.value || '', items = [], hi = -1;
    function label() { valEl.textContent = value || opts.placeholder; valEl.classList.toggle('placeholder', !value); }
    function build() {
      var q = search.value.trim(), ql = q.toLowerCase();
      var all = opts.options();
      var shown = all.filter(function (o) { return !ql || o.toLowerCase().indexOf(ql) >= 0; });
      items = shown.map(function (o) { return { v: o, label: o }; });
      if (q && !all.some(function (o) { return o.toLowerCase() === ql; })) items.unshift({ v: q, label: 'Add "' + q + '"', add: true });
      if (hi >= items.length) hi = items.length - 1;
      list.innerHTML = items.map(function (it, i) {
        var on = !it.add && it.v === value;
        return '<button type="button" class="adm-dd-opt' + (on ? ' active' : '') + (i === hi ? ' is-hi' : '') + (it.add ? ' is-add' : '') + '" role="option" aria-selected="' + on + '" data-i="' + i + '"><span>' + esc(it.label) + '</span><span class="adm-dd-radio"></span></button>';
      }).join('') || '<div class="adm-fin-combo-empty">Type to add one</div>';
    }
    function open() { root.classList.add('open'); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); search.value = ''; hi = -1; build(); setTimeout(function () { search.focus(); }, 20); }
    function close() { root.classList.remove('open'); menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    function set(v, silent) { value = String(v || '').trim(); label(); if (!silent && opts.onChange) opts.onChange(value); }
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
  document.addEventListener('click', function (e) {
    document.querySelectorAll('.adm-fin-pick.open').forEach(function (p) { if (!p.contains(e.target) && p.__finPickClose) p.__finPickClose(); });
  });

  /* Receipts: linked, uploaded and deleted by the shared helpers in admin-finances.js (window.ADM_RCPT):
     new ones on the Storage Box, older ones in the finance-receipts bucket. */
  function finFormState(e) {
    var key = e ? e.id : 'new';
    if (!FIN.form || FIN.form.key !== key) FIN.form = { key: key, receipts: (e && Array.isArray(e.receipts) ? e.receipts : []).slice(), added: [], removed: [], uploading: 0 };
    return FIN.form;
  }
  function finSignedUrl(path) { return window.ADM_RCPT.sign(path); }
  // Signs every path not signed yet in ONE request (each request is a round trip to Frankfurt).
  function finSignAll(paths) { return window.ADM_RCPT.signAll(paths); }
  // Starts downloading an expense's receipts before they are opened (hover, focus or touch on the row).
  function finWarmReceipts(list) { window.ADM_RCPT.warm(list); }
  function finRenderReceipts() {
    var box = $('admFinRcpts'), st = FIN.form; if (!box || !st) return;
    box.innerHTML = st.receipts.map(function (r, i) {
      var img = /^image\//.test(r.type || '');
      return '<div class="adm-fin-rcpt"><button type="button" class="adm-fin-rcpt-open" data-fin-rcpt-view="' + i + '" title="' + esc(r.name || 'Receipt') + '">' +
        (img ? '<img alt="' + esc(r.name || 'Receipt') + '" data-fin-rcpt-img="' + esc(r.path) + '" />' : '<span class="adm-fin-pdf">' + window.ADM_RCPT.chip(r) + '</span>') + '</button>' +
        '<button type="button" class="adm-fin-rcpt-del" data-fin-rcpt-del="' + esc(r.path) + '" aria-label="Remove receipt">×</button></div>';
    }).join('') + (st.uploading ? '<div class="adm-fin-rcpt is-loading" aria-label="Uploading"><span class="adm-fin-spin"></span></div>' : '');
    box.querySelectorAll('[data-fin-rcpt-img]').forEach(function (im) {
      finSignedUrl(im.getAttribute('data-fin-rcpt-img')).then(function (url) { if (url) im.src = url; });
    });
    var hint = $('admFinRcptHint'); if (hint) hint.hidden = st.receipts.length > 0 || st.uploading > 0;
  }
  function finUploadFiles(files) {
    var st = FIN.form, list = Array.prototype.slice.call(files || []).slice(0, 10);
    if (!st || !list.length) return;
    st.uploading += list.length; finRenderReceipts();
    var chain = Promise.resolve();
    list.forEach(function (f) {
      chain = chain.then(function () { return window.ADM_RCPT.upload(f); }).then(function (rec) {
        if (FIN.form === st) { st.receipts.push(rec); st.added.push(rec.path); }
        else window.ADM_RCPT.drop([rec.path]);
      }).catch(function (e) { admToast('Could not add ' + (f.name || 'the receipt') + ': ' + (e && e.message || 'upload failed'), false); })
        .then(function () { st.uploading = Math.max(0, st.uploading - 1); if (FIN.form === st) finRenderReceipts(); });
    });
  }
  function finRemoveReceipt(path) {
    var st = FIN.form; if (!st) return;
    st.receipts = st.receipts.filter(function (r) { return r.path !== path; });
    // A receipt added in this edit is deleted now; one already saved goes when the change is saved.
    if (st.added.indexOf(path) >= 0) { st.added = st.added.filter(function (p) { return p !== path; }); window.ADM_RCPT.drop([path]); }
    else st.removed.push(path);
    finRenderReceipts();
  }
  // The receipt viewer: opens on the page, arrows step through an expense's receipts.
  function finViewReceipts(list, start) {
    if (!list || !list.length) return;
    var box = $('admFinViewer');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admFinViewer'; box.className = 'adm-fin-viewer'; box.hidden = true;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Receipt');
      box.innerHTML = '<div class="adm-fin-viewer-bar"><span class="adm-fin-viewer-name"></span><span class="adm-fin-viewer-count"></span>' +
        '<a class="btn btn-ghost adm-btn-sm adm-fin-viewer-orig" target="_blank" rel="noopener">Open original</a>' +
        '<button type="button" class="adm-fin-viewer-x" aria-label="Close">×</button></div>' +
        '<div class="adm-fin-viewer-body"></div>' +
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
      finSignedUrl(r.path).then(function (url) {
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
        body.innerHTML = window.ADM_RCPT.media(r, url);
      });
    };
    box.__list = list; box.hidden = false; document.body.classList.add('adm-fin-viewing');
    box.__show(start || 0);
  }
  /* ---- Expense panel: one expense with its receipts large on the left and the details (or the edit form) on the right ---- */
  function finPanelExpense() { return FIN.panel ? FIN.expenses.filter(function (x) { return x.id === FIN.panel.id; })[0] : null; }
  function finShowReceipt(el, r) {
    var tok = el.__tok = (el.__tok || 0) + 1;
    el.innerHTML = '<span class="adm-fin-spin"></span>';
    finSignedUrl(r.path).then(function (url) {
      if (el.__tok !== tok) return;
      if (!url) { el.innerHTML = '<p class="adm-empty">Could not open this receipt.</p>'; return; }
      if (r.type === 'text/html') {
        return fetch(url).then(function (x) { return x.text(); }).then(function (html) {
          if (el.__tok !== tok) return;
          el.innerHTML = '<iframe sandbox="" title="' + esc(r.name || 'Email') + '"></iframe>';
          el.querySelector('iframe').srcdoc = RCPT_CSP + html;
        });
      }
      el.innerHTML = window.ADM_RCPT.media(r, url);
    }).catch(function () { if (el.__tok === tok) el.innerHTML = '<p class="adm-empty">Could not open this receipt.</p>'; });
  }
  function finOpenExpense(id) {
    if (!FIN.expenses.some(function (x) { return x.id === id; })) return;
    var box = $('admFinExpPanel');
    if (!box) {
      box = document.createElement('div');
      box.id = 'admFinExpPanel'; box.className = 'adm-fin-exppanel'; box.hidden = true;
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Expense');
      box.innerHTML = '<div class="adm-fin-ep-card"><div class="adm-fin-ep-media"><div class="adm-fin-ep-view"></div><div class="adm-fin-ep-thumbs"></div></div>' +
        '<div class="adm-fin-ep-side"><button type="button" class="adm-fin-viewer-x adm-fin-ep-x" aria-label="Close">×</button><div class="adm-fin-ep-body"></div></div></div>';
      document.body.appendChild(box);
      box.addEventListener('click', finPanelClick);
      box.addEventListener('change', function (ev) { if (ev.target.id === 'admFinExpFiles') { finUploadFiles(ev.target.files); ev.target.value = ''; } });
      document.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape' || !FIN.panel || FIN.panel.mode !== 'view') return;
        var v = $('admFinViewer'); if (v && !v.hidden) return;
        if (document.querySelector('.confirm-overlay:not([hidden])')) return;
        finClosePanel();
      });
    }
    if (FIN.panel && FIN.panel.mode === 'edit') { FIN.panel.mode = 'view'; finCancelExpense(); }
    FIN.panel = { id: id, mode: 'view', i: 0 };
    box.hidden = false; document.body.classList.add('adm-fin-panel-open');
    finRenderPanel();
    box.querySelector('.adm-fin-ep-x').focus();
  }
  function finRenderPanelMedia(e) {
    var box = $('admFinExpPanel'), P = FIN.panel; if (!box || !P) return;
    var list = Array.isArray(e.receipts) ? e.receipts : [];
    if (P.i >= list.length) P.i = 0;
    var view = box.querySelector('.adm-fin-ep-view'), thumbs = box.querySelector('.adm-fin-ep-thumbs');
    thumbs.hidden = list.length < 2;
    thumbs.innerHTML = list.map(function (r, i) {
      return '<button type="button" class="adm-fin-ep-thumb' + (i === P.i ? ' is-on' : '') + '" data-ep-rcpt="' + i + '" title="' + esc(r.name || 'Receipt') + '" aria-label="' + esc('Show ' + (r.name || 'receipt')) + '">' +
        (/^image\//.test(r.type || '') ? '<img alt="" data-fin-rcpt-img="' + esc(r.path) + '" />' : '<span class="adm-fin-pdf">' + window.ADM_RCPT.chip(r) + '</span>') + '</button>';
    }).join('');
    finWarmReceipts(list);
    thumbs.querySelectorAll('[data-fin-rcpt-img]').forEach(function (im) { finSignedUrl(im.getAttribute('data-fin-rcpt-img')).then(function (u) { if (u) im.src = u; }); });
    if (!list.length) { view.__tok = (view.__tok || 0) + 1; view.innerHTML = '<div class="adm-fin-ep-none">' + FIN_CLIP + '<p>No receipt yet</p><small>Edit the expense to add one.</small></div>'; }
    else finShowReceipt(view, list[P.i]);
  }
  function finRenderPanel() {
    var box = $('admFinExpPanel'), P = FIN.panel, e = finPanelExpense();
    if (!box || !P) return;
    if (!e) { finClosePanel(); return; }
    finRenderPanelMedia(e);
    var body = box.querySelector('.adm-fin-ep-body');
    if (P.mode === 'edit') {
      var form = $('admFinExpForm');
      if (form && form.parentNode !== body) {
        if (!FIN.formHome) FIN.formHome = { parent: form.parentNode, next: form.nextSibling };
        body.innerHTML = '<h2 class="adm-fin-ep-title">Edit expense</h2>'; body.appendChild(form);
      }
      return;
    }
    finPanelRestoreForm();
    var list = Array.isArray(e.receipts) ? e.receipts : [], charge = finCharge(e);
    var prod = e.product_id ? allProducts().filter(function (p) { return p.dbId === e.product_id; })[0] : null;
    function row(k, v) { return v ? '<div class="adm-fin-ep-row"><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>' : ''; }
    body.innerHTML = '<p class="adm-fin-ep-date">' + esc(finLong(e.spent_on)) + '</p>' +
      '<h2 class="adm-fin-ep-title">' + esc(e.note || e.vendor || e.category) + '</h2>' +
      '<p class="adm-fin-ep-amt">' + finM(e.amount) + '</p>' +
      '<dl class="adm-fin-ep-list">' +
        row('Category', '<span class="adm-pf' + (e.category === 'Uncategorised' ? ' adm-fin-unc' : '') + '" style="--pf:' + finCatColor(e.category) + '"><b class="adm-dot"></b>' + esc(e.category) + '</span>') +
        row('Paid to', esc(e.vendor || '')) +
        row('Payment processor', esc(e.payment_method || '')) +
        row('Associated product', prod ? esc(prod.title) : '') +
        row('Bank charge', charge ? '<span class="adm-fin-ep-mono">' + esc(charge) + '</span>' : '') +
        row('Notes', e.notes ? '<span class="adm-fin-ep-notes">' + esc(e.notes) + '</span>' : '') +
        row('Receipts', list.length ? esc(plural(list.length, 'file')) : 'None yet') +
        row('Added', esc(e.source === 'bank' ? 'From the bank statement' : e.source === 'sheet' ? 'From the Finance Tracker' : 'By hand') + (e.created_at ? ' · ' + esc(relTime(e.created_at)) : '')) +
      '</dl>' +
      '<div class="adm-fin-ep-actions"><button type="button" class="btn btn-primary adm-btn-sm" data-ep="edit">Edit</button>' +
        (list.length ? '<button type="button" class="btn btn-ghost adm-btn-sm" data-ep="full">Full screen</button>' : '') +
        '<button type="button" class="btn btn-ghost adm-btn-sm adm-fin-ep-del" data-ep="delete">Delete</button></div>';
  }
  function finPanelRestoreForm() {
    var form = $('admFinExpForm'), h = FIN.formHome; if (!form || !h) return;
    h.parent.insertBefore(form, h.next && h.next.parentNode === h.parent ? h.next : null);
    FIN.formHome = null;
  }
  function finClosePanel() {
    var box = $('admFinExpPanel'), P = FIN.panel; if (!P) return;
    if (P.mode === 'edit') { P.mode = 'view'; finCancelExpense(); }
    FIN.panel = null; finPanelRestoreForm();
    if (box) { box.hidden = true; var v = box.querySelector('.adm-fin-ep-view'); v.__tok = (v.__tok || 0) + 1; v.innerHTML = ''; }
    document.body.classList.remove('adm-fin-panel-open');
    finRenderExpList();
  }
  function finPanelClick(ev) {
    var t = ev.target, b, P = FIN.panel; if (!P) return;
    if ((t === ev.currentTarget && P.mode === 'view') || t.closest('.adm-fin-ep-x')) { finClosePanel(); return; }
    if ((b = t.closest('[data-ep-rcpt]'))) { P.i = +b.getAttribute('data-ep-rcpt'); var cur = finPanelExpense(); if (cur) finRenderPanelMedia(cur); return; }
    if ((b = t.closest('[data-ep]'))) {
      var a = b.getAttribute('data-ep');
      if (a === 'edit') {
        if (FIN.form && FIN.form.added.length) window.ADM_RCPT.drop(FIN.form.added);
        FIN.form = null; FIN.editId = P.id; P.mode = 'edit';
        finRenderPanel(); finRenderExpForm(); finRenderExpList();
        return;
      }
      if (a === 'delete') { finDeleteExpense(P.id); return; }
      if (a === 'full') { var ex = finPanelExpense(); if (ex) finViewReceipts(ex.receipts, P.i); return; }
    }
    // The edit form's own controls (the form is moved in here while editing).
    if (t.closest('#admFinExpSave')) { finSaveExpense(); return; }
    if (t.closest('#admFinExpCancel')) { P.mode = 'view'; finCancelExpense(); finRenderPanel(); return; }
    if ((b = t.closest('[data-fin-rcpt-del]'))) { finRemoveReceipt(b.getAttribute('data-fin-rcpt-del')); return; }
    if ((b = t.closest('[data-fin-rcpt-view]'))) { finViewReceipts(FIN.form ? FIN.form.receipts : [], +b.getAttribute('data-fin-rcpt-view')); return; }
  }
  function finBindDrop() {
    var zone = $('admFinRcptZone'); if (!zone) return;
    ['dragenter', 'dragover'].forEach(function (t) { zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.remove('is-over'); }); });
    zone.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) finUploadFiles(e.dataTransfer.files); });
  }

  var finProdDD = null;
  function finRenderExpForm() {
    var box = $('admFinExpForm'); if (!box) return;
    var e = FIN.editId ? FIN.expenses.filter(function (x) { return x.id === FIN.editId; })[0] : null;
    if (FIN.editId && !e) FIN.editId = null;
    var keep = FIN.form && FIN.form.key === (e ? e.id : 'new') && $('admFinExpAmt');
    var prev = keep ? { date: $('admFinExpDate').value, amt: $('admFinExpAmt').value, cat: finCatPick ? finCatPick.get() : '', vendor: $('admFinExpVendor').querySelector('input').value, pay: finPayPick ? finPayPick.get() : '', note: $('admFinExpNote').querySelector('input').value, notes: $('admFinExpNotes').value, prod: finProdDD ? finProdDD.getValue() : '' } : null;
    finFormState(e);
    box.innerHTML = (e ? '<p class="adm-fin-editing">Editing the ' + esc(finM(e.amount)) + ' expense from ' + esc(finLong(e.spent_on)) + '</p>' : '') +
      '<div class="adm-fin-form adm-fin-form4">' +
        '<label class="adm-field"><span>Date</span><input type="date" class="adm-input" id="admFinExpDate" value="' + esc(prev ? prev.date : e ? e.spent_on : finToday()) + '" max="' + esc(finAdd(finToday(), 1)) + '" /></label>' +
        '<label class="adm-field"><span>Amount</span><input type="text" inputmode="decimal" class="adm-input" id="admFinExpAmt" placeholder="$0.00" value="' + esc(prev ? prev.amt : e ? finInVal(e.amount) : '') + '" autocomplete="off" /></label>' +
        '<div class="adm-field"><span>Category</span>' + finPickHtml('admFinExpCat', 'Category') + '</div>' +
        '<div class="adm-field"><span>Paid to</span>' + finComboHtml('admFinExpVendor', prev ? prev.vendor : e && e.vendor, 'Search or add') + '</div>' +
        '<div class="adm-field"><span>Payment processor</span>' + finPickHtml('admFinExpPay', 'Payment processor') + '</div>' +
        '<div class="adm-field"><span>Associated product</span><div class="adm-dd adm-dd-inline adm-fin-pick" id="admFinExpProd"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + FIN_DD_CHEV + '</button><div class="adm-dd-menu" role="listbox" aria-label="Associated product" hidden></div></div></div>' +
        '<div class="adm-field adm-fin-span2"><span>Reason</span>' + finComboHtml('admFinExpNote', prev ? prev.note : e && e.note, 'Search or add', 300) + '</div>' +
        '<label class="adm-field adm-fin-span2"><span>Notes</span><textarea class="adm-input adm-fin-notes" id="admFinExpNotes" maxlength="1000" rows="4" placeholder="Anything else worth keeping">' + esc(prev ? prev.notes : e && e.notes || '') + '</textarea></label>' +
        '<div class="adm-field adm-fin-span2"><span>Receipts</span><div class="adm-fin-rcpt-zone" id="admFinRcptZone"><div class="adm-fin-rcpt-list" id="admFinRcpts"></div>' +
          '<label class="adm-fin-rcpt-add">' + FIN_CLIP + '<span>Add receipt</span><input type="file" id="admFinExpFiles" accept="' + window.ADM_RCPT.accept + '" multiple hidden /></label>' +
          '<span class="adm-fin-rcpt-hint" id="admFinRcptHint">' + window.ADM_RCPT.hint + '</span></div></div>' +
      '</div>' +
      '<div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" id="admFinExpSave">' + (e ? 'Save changes' : 'Add expense') + '</button>' +
        (e ? '<button class="btn btn-ghost adm-btn-sm" type="button" id="admFinExpCancel">Cancel</button>' : '') + '</div>';
    finCatPick = finPick($('admFinExpCat'), { options: finAllCats, value: prev ? prev.cat : e ? e.category : '', placeholder: 'Choose a category' });
    finPayPick = finPick($('admFinExpPay'), { options: function () { return finUsed('payment_method', FIN_PAY).filter(function (p) { return FIN_PAY.indexOf(p) >= 0; }).concat(finUsed('payment_method').filter(function (p) { return FIN_PAY.indexOf(p) < 0; })); }, value: prev ? prev.pay : e ? e.payment_method || '' : 'Debit Card', placeholder: 'Choose' });
    finCombo($('admFinExpVendor'), function () { return finUsed('vendor'); }, 'No one paid yet: type a name');
    finCombo($('admFinExpNote'), function () { return finUsed('note'); }, 'No reasons yet: type one');
    finProdDD = makeDropdown($('admFinExpProd'), { placeholder: 'None', searchable: true });
    finProdDD.setOptions([{ value: '', label: 'None' }].concat(allProducts().filter(function (p) { return p.dbId; }).slice().sort(function (a, b) { return String(a.title).localeCompare(String(b.title)); })
      .map(function (p) { return { value: p.dbId, label: p.title }; })), prev ? prev.prod : (e && e.product_id) || '');
    finRenderReceipts();
    finBindDrop();
  }
  function finCancelExpense() {
    var st = FIN.form;
    if (st && st.added.length) window.ADM_RCPT.drop(st.added);
    FIN.form = null; FIN.editId = null;
    finRenderExpForm(); finRenderExpList();
  }
  function finSaveExpense() {
    var st = FIN.form;
    var date = $('admFinExpDate').value, amt = finNum($('admFinExpAmt').value), cat = finCatPick ? finCatPick.get() : '';
    var vendor = $('admFinExpVendor').querySelector('input').value.trim() || null, pay = (finPayPick ? finPayPick.get() : '') || null;
    var note = $('admFinExpNote').querySelector('input').value.trim() || null, notes = $('admFinExpNotes').value.trim() || null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { admToast('Pick a date.', false); return; }
    if (!(amt > 0)) { admToast('Enter an amount above zero.', false); return; }
    if (st && st.uploading) { admToast('Wait for the receipt to finish uploading.', false); return; }
    if (!cat) { admToast('Choose a category.', false); return; }
    if (cat.length > 40) { admToast('Keep the category under 40 characters.', false); return; }
    var sb = window.coldSupabase, btn = $('admFinExpSave');
    btn.disabled = true;
    var isNew = finAllCats().indexOf(cat) < 0;
    var saveCat = isNew ? sb.from('finance_expense_categories').insert({ name: cat }).then(function (r) { if (!r.error) FIN.cats.push({ name: cat }); }) : Promise.resolve();
    var row = { spent_on: date, amount: amt, category: cat, vendor: vendor, payment_method: pay, note: note, notes: notes, product_id: (finProdDD && finProdDD.getValue()) || null, receipts: st ? st.receipts : [], updated_at: new Date().toISOString() };
    var wasEdit = !!FIN.editId;
    saveCat.then(function () {
      return wasEdit ? sb.from('finance_expenses').update(row).eq('id', FIN.editId).select('*') : sb.from('finance_expenses').insert(row).select('*');
    }).then(function (r) {
      btn.disabled = false;
      if (r.error || !r.data || !r.data.length) { admToast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
      if (st && st.removed.length) window.ADM_RCPT.drop(st.removed);
      var saved = r.data[0];
      FIN.expenses = FIN.expenses.filter(function (x) { return x.id !== saved.id; }).concat([saved])
        .sort(function (a, b) { return a.spent_on < b.spent_on ? 1 : a.spent_on > b.spent_on ? -1 : 0; });
      admToast(wasEdit ? 'Expense saved.' : 'Expense logged.', true);
      FIN.form = null; FIN.editId = null;
      finRenderExpForm(); finRenderExpList(); finAfterChange();
      if (FIN.panel && FIN.panel.id === saved.id) { FIN.panel.mode = 'view'; finRenderPanel(); }
    });
  }
  function finDeleteExpense(id) {
    var e = FIN.expenses.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var n = Array.isArray(e.receipts) ? e.receipts.length : 0;
    dialogConfirm('Delete the ' + finM(e.amount) + ' ' + e.category + ' expense from ' + finLong(e.spent_on) + (n ? ' and its ' + (n === 1 ? 'receipt' : n + ' receipts') : '') + '? This cannot be undone.', { title: 'Delete expense', acceptLabel: 'Delete expense' }).then(function (ok) {
      if (!ok) return;
      window.coldSupabase.from('finance_expenses').delete().eq('id', id).select('id').then(function (r) {
        if (r.error || !r.data || !r.data.length) { admToast('Could not delete: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
        if (n) window.ADM_RCPT.drop(e.receipts.map(function (x) { return x.path; }));
        FIN.expenses = FIN.expenses.filter(function (x) { return x.id !== id; });
        if (FIN.editId === id) { FIN.form = null; FIN.editId = null; finRenderExpForm(); }
        if (FIN.panel && FIN.panel.id === id) finClosePanel();
        finRenderExpList(); finAfterChange();
      });
    });
  }
  function finRenderExpList() {
    var box = $('admFinExpList'); if (!box) return;
    var f = FIN.filter;
    if (!$('admFinFilterDD')) {
      box.innerHTML = '<div class="adm-fin-filters">' +
          '<div class="adm-dd adm-dd-inline" id="admFinFilterDD"><button type="button" class="adm-dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="adm-dd-val"></span>' + FIN_DD_CHEV +
            '</button><div class="adm-dd-menu" role="listbox" aria-label="Categories" hidden></div></div>' +
          '<label class="adm-fin-inline"><span>From</span><input type="date" class="adm-input" id="admFinFrom" /></label>' +
          '<label class="adm-fin-inline"><span>To</span><input type="date" class="adm-input" id="admFinTo" /></label>' +
          '<input type="search" class="adm-input adm-fin-search" id="admFinQ" placeholder="Search reason, notes, who or how" autocomplete="off" />' +
          '<button type="button" class="btn btn-ghost adm-btn-sm" id="admFinClear">Clear</button>' +
          '<span class="adm-fin-count" id="admFinExpTotal"></span>' +
        '</div><div class="adm-fin-scroll adm-fin-scroll-list"><table class="adm-plat-table adm-fin-explist" id="admFinExpTable"></table></div>';
      finFilterDD = makeDropdown($('admFinFilterDD'), { multi: true, searchable: true, placeholder: 'All categories', onChange: function (v) { FIN.filter.cats = v; finRenderExpList(); } });
      ['admFinFrom', 'admFinTo', 'admFinQ'].forEach(function (id) {
        $(id).addEventListener('input', function () { FIN.filter.from = $('admFinFrom').value; FIN.filter.to = $('admFinTo').value; FIN.filter.q = $('admFinQ').value; finRenderExpList(); });
      });
      $('admFinClear').addEventListener('click', function () { FIN.filter = { cats: [], from: '', to: '', q: '' }; finFilterDD.setValue([], true); $('admFinFrom').value = ''; $('admFinTo').value = ''; $('admFinQ').value = ''; finRenderExpList(); });
    }
    finFilterDD.setOptions(finAllCats().map(function (c) { return { value: c, label: c }; }), f.cats);
    if ($('admFinFrom').value !== f.from) $('admFinFrom').value = f.from;
    if ($('admFinTo').value !== f.to) $('admFinTo').value = f.to;
    var q = f.q.trim().toLowerCase();
    var list = FIN.expenses.filter(function (e) {
      if (f.cats.length && f.cats.indexOf(e.category) < 0) return false;
      if (f.from && e.spent_on < f.from) return false;
      if (f.to && e.spent_on > f.to) return false;
      if (q && ((e.vendor || '') + ' ' + (e.note || '') + ' ' + (e.notes || '') + ' ' + (e.payment_method || '') + ' ' + e.category).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var total = list.reduce(function (s, e) { return s + Number(e.amount); }, 0);
    $('admFinExpTotal').textContent = list.length ? finEntries(list.length) + ', ' + finM(total) : '';
    var table = $('admFinExpTable');
    if (!list.length) { table.innerHTML = '<tbody><tr><td class="adm-empty">' + (FIN.expenses.length ? 'Nothing matches these filters.' : 'No expenses logged yet.') + '</td></tr></tbody>'; return; }
    table.innerHTML = '<thead><tr><th scope="col">Date</th><th scope="col">Reason</th><th scope="col">Paid to</th><th scope="col">Paid with</th><th scope="col">Amount</th><th scope="col"><span class="sr-only">Receipts and delete</span></th></tr></thead><tbody>' +
      list.map(function (e) {
        var n = Array.isArray(e.receipts) ? e.receipts.length : 0, charge = finCharge(e);
        return '<tr data-fin-edit="' + esc(e.id) + '" tabindex="0" aria-label="Open ' + esc((e.note || e.vendor || 'expense') + ', ' + finLong(e.spent_on)) + '"' + (FIN.editId === e.id ? ' class="is-editing"' : '') + '>' +
          '<th scope="row">' + esc(finLong(e.spent_on)) + '</th>' +
          '<td class="adm-fin-note">' + esc(e.note || '') + (charge ? '<small class="adm-fin-charge">' + esc(charge) + '</small>' : '') + '</td>' +
          '<td>' + esc(e.vendor || '') + '</td><td>' + esc(e.payment_method || '') + '</td><td class="is-strong">' + finM(e.amount) + '</td>' +
          '<td class="adm-fin-rowact">' + (n ? '<button type="button" class="adm-fin-clip" data-fin-list-rcpt="' + esc(e.id) + '" title="' + (n === 1 ? 'Open the receipt' : 'Open the ' + n + ' receipts') + '">' + FIN_CLIP + (n > 1 ? '<span>' + n + '</span>' : '') + '</button>' : '') +
            '<button type="button" class="adm-fin-del" data-fin-del-exp="' + esc(e.id) + '" aria-label="Delete expense">×</button></td></tr>';
      }).join('') + '</tbody>';
    // Sign the shown receipts' links now, in one request, so opening one only waits for the file.
    var paths = [];
    list.forEach(function (e) { (Array.isArray(e.receipts) ? e.receipts : []).forEach(function (r) { paths.push(r.path); }); });
    if (paths.length) setTimeout(function () { finSignAll(paths); }, 300);
    if (!table.__warm) {
      table.__warm = true;
      var warm = function (ev) {
        var tr = ev.target.closest && ev.target.closest('tr[data-fin-edit]'); if (!tr) return;
        var ex = FIN.expenses.filter(function (x) { return x.id === tr.getAttribute('data-fin-edit'); })[0];
        if (ex) finWarmReceipts(ex.receipts);
      };
      table.addEventListener('mouseover', warm);
      table.addEventListener('focusin', warm);
      table.addEventListener('touchstart', warm, { passive: true });
    }
  }
  // The bank's own name for a charge, from an imported statement line ("CommBank: <name>, USD 9.00, value date ...").
  function finCharge(e) {
    var m = /^CommBank:\s*(.+)$/m.exec(e.notes || '');
    return m ? m[1].split(/,\s*(?:[A-Z]{3}\s[\d.,]+|posted\b|value date\b|charged\b)/)[0].trim() : '';
  }
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    var row = ev.target.closest && ev.target.closest('tr[data-fin-edit]');
    if (!row || ev.target !== row) return;
    ev.preventDefault(); row.click();
  });

  /* ---- Settings: rates, instalments, income tax, GST ---- */
  function finRenderInstalments() {
    var t = finToday(), fy = finFy(t), rows = finRows(fy), qs = finQuarters(fy, rows), rate = Number(FIN.settings.instalment_rate) || 0, res = finReserve();
    $('admFinInst').innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Quarterly instalments</h2><span>' + esc(finFyLabel(fy)) + ', rate ' + esc(finPct(rate, 2)) + '</span></div>' +
        '<span class="adm-fin-reserve">Tax reserve <b>' + finM(res.need) + '</b></span></div>' +
      '<div class="adm-plat-tablewrap"><table class="adm-plat-table adm-fin-inst"><thead><tr><th scope="col">Quarter</th><th scope="col">Instalment income</th><th scope="col">Calculated</th><th scope="col">Due</th><th scope="col">Paid</th><th scope="col">Paid on</th><th scope="col">Difference</th></tr></thead><tbody>' +
      qs.map(function (q) {
        var diff = q.paid == null ? '' : '<span class="' + (Math.abs(q.paid - q.calc) < 0.005 ? '' : q.paid > q.calc ? 'is-up' : 'is-neg') + '">' + (q.paid - q.calc >= 0 ? '+' : '') + finM(q.paid - q.calc) + '</span>';
        return '<tr' + (q.start > t ? ' class="is-empty"' : '') + '><th scope="row">Q' + q.q + ' <small>' + esc(q.label) + '</small></th><td>' + finM(q.income) + '</td><td class="is-strong">' + finM(q.calc) + '</td>' +
          '<td>' + esc(finLong(q.due)) + '</td>' +
          '<td><input class="adm-fin-in" type="text" inputmode="decimal" autocomplete="off" data-fin-inst="' + q.q + '" data-fin-fy="' + esc(q.fy) + '" value="' + esc(q.paid == null ? '' : finInVal(q.paid)) + '" placeholder="–" aria-label="Q' + q.q + ' amount paid" /></td>' +
          '<td><input class="adm-input adm-fin-date" type="date" data-fin-inst="' + q.q + '" data-fin-fy="' + esc(q.fy) + '" value="' + esc(q.rec && q.rec.paid_on || '') + '" aria-label="Q' + q.q + ' paid on" /></td>' +
          '<td>' + diff + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="adm-hint" style="margin-top:10px;">Instalment income is coldd and TCG revenue for the weeks ending in the quarter. The tax reserve is everything owed this year so far (' + finM(res.owed) + ') less what you have paid (' + finM(res.paid) + '), so a quarter the ATO charges more or less for is evened out.</p>';
  }
  function finRenderIncomeTax() {
    var fy = finFy(finToday()), rows = finRows(fy), last = rows[rows.length - 1] || { P: 0, W: 0, tax: finTaxOn(0) };
    var br = finBrackets(), P = last.P, tx = last.tax, owing = Math.max(0, tx.total - last.W);
    var cP = rows.reduce(function (s, r) { return s + r.profit; }, 0), tP = rows.reduce(function (s, r) { return s + r.tr - r.te; }, 0), oI = rows.reduce(function (s, r) { return s + r.oi; }, 0);
    var pace = rows.length ? P / rows.length * 52 : 0, paceTax = finTaxOn(pace);
    var curB = br.filter(function (b) { return P >= b.start; }).pop() || br[0];
    function line(label, v, cls) { return '<div class="adm-fin-line' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + v + '</b></div>'; }
    $('admFinIncomeTax').innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Income tax</h2><span>this year so far</span></div></div>' +
      line('coldd profit', finM(cP)) + line('TCG profit', finM(tP)) + line('Job pay and other income', finM(oI)) + line('Taxable income', finM(P), 'is-total') +
      line('Tax on brackets', finM(tx.income)) + line('Low income tax offset', '-' + finM(tx.lito)) + line('Medicare levy', finM(tx.medicare)) +
      (last.W ? line('Tax withheld from your pay', '-' + finM(last.W)) : '') + line('Tax owing so far', finM(owing), 'is-total') +
      '<p class="adm-hint" style="margin:10px 0 14px;">At this year\'s pace (' + plural(rows.length, 'week') + ' so far): about ' + finM0(pace) + ' taxable income and ' + finM0(paceTax.total) + ' tax for the full year.</p>' +
      '<div class="adm-plat-tablewrap"><table class="adm-plat-table"><thead><tr><th scope="col">Bracket from</th><th scope="col">Rate</th><th scope="col">Tax at start</th><th scope="col">Away</th></tr></thead><tbody>' +
      br.map(function (b) {
        var here = b === curB;
        return '<tr' + (here ? ' class="is-latest"' : '') + '><th scope="row">' + finM0(b.start) + (here ? ' <small>you are here</small>' : '') + '</th><td>' + finPct(b.rate, 0) + '</td><td>' + finM0(b.cum) + '</td><td>' + (b.start > P ? finM0(b.start - P) : '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  /* ---- GST tracker: 12-month turnover against the registration threshold ---- */
  function finRenderGst() {
    var box = $('admFinGst'); if (!box) return;
    var th = Number(FIN.settings.gst_threshold) || 75000, t = finToday();
    var head = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>GST tracker</h2><span>registration at ' + finM0(th) + ' a year</span></div>';
    if (!salesReady()) {
      if (FIN.salesTries++ < 40) setTimeout(function () { if (curPanel === 'legacy-finances' && FIN.view === 'main') finRenderGst(); }, 1500);
      box.innerHTML = head + '</div><p class="adm-empty">Loading sales…</p>';
      $('admFinGstChart').__chart = null; $('admFinGstChart').innerHTML = ''; $('admFinGstNote').textContent = '';
      return;
    }
    var now = Date.now(), sales = homeSales().filter(function (x) { return x.aud > 0 && x.t <= now; });
    // Gross sales per day back from today (index 0 = the last 24 hours).
    var daily = []; for (var k = 0; k < 365; k++) daily.push(0);
    sales.forEach(function (x) { var d = Math.floor((now - x.t) / DAY_MS); if (d >= 0 && d < 365) daily[d] += x.aud; });
    var last12 = daily.reduce(function (a, v) { return a + v; }, 0);
    var rate = daily.slice(0, 91).reduce(function (a, v) { return a + v; }, 0) / 91, projected = rate * 365;
    // Rolling 12-month total j days ahead: the sales still inside the window plus j days at the current pace.
    var keep = [], run = 0;
    for (k = 0; k < 365; k++) { run += daily[k]; keep.push(run); }
    var reach = null;
    if (last12 < th && rate > 0) for (var j = 1; j <= 365; j++) { if ((364 - j >= 0 ? keep[364 - j] : 0) + j * rate >= th) { reach = j; break; } }
    // Bank revenue (coldd + TCG) from the weekly log, for comparison.
    var yearAgo = finAdd(t, -365), d91 = finAdd(t, -91), bank = FIN.weeks.filter(function (w) { return w.week_ending <= t; });
    function bsum(list) { return list.reduce(function (a, w) { return a + (Number(w.revenue) || 0) + (Number(w.tcg_revenue) || 0); }, 0); }
    var bank12 = bsum(bank.filter(function (w) { return w.week_ending > yearAgo; }));
    var over = last12 >= th, projOver = projected >= th;
    var badge = over ? '<span class="dt-badge err">Over: register within 21 days</span>' : projOver ? '<span class="dt-badge err">Projected over</span>' :
      last12 >= th * 0.8 ? '<span class="dt-badge warn">Getting close</span>' : '<span class="dt-badge ok">Under</span>';
    var reachTxt = over ? 'Reached' : reach == null ? 'Not within a year' : new Date(now + reach * DAY_MS).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    var reachSub = over ? 'the last 12 months are over' : reach == null ? 'at the pace of the last 13 weeks' : 'in ' + plural(Math.round(reach / 7), 'week') + ' at the current pace';
    var facts = '<div class="adm-an-facts is-4">' +
      anFig('Last 12 months', finM0(last12), '', '', Math.round(last12 / th * 100) + '% of ' + finM0(th)) +
      anFig('Next 12 months', finM0(projected), '', '', 'at the pace of the last 13 weeks') +
      anFig('Room left', finM0(Math.max(0, th - last12)), '', '', 'before the threshold') +
      anFig('Reaches ' + finM0(th), esc(reachTxt), '', '', reachSub) + '</div>';
    // The rolling 12-month total at the end of each of the last 12 months (this month: today).
    var buckets = [], roll = [], d0 = new Date();
    for (var i = 11; i >= 0; i--) {
      var ms = new Date(d0.getFullYear(), d0.getMonth() - i, 1), end = i === 0 ? now : new Date(d0.getFullYear(), d0.getMonth() - i + 1, 1).getTime();
      var v = 0; sales.forEach(function (x) { if (x.t <= end && x.t > end - 365 * DAY_MS) v += x.aud; });
      buckets.push({ short: ms.toLocaleDateString('en-AU', { month: 'short' }), long: ms.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) });
      roll.push(v);
    }
    box.innerHTML = head + badge + '</div>' + facts;
    $('admFinGstNote').textContent = 'GST turnover is your sales over any 12 months, before platform fees, including sales to overseas buyers. You must register within 21 days once the last 12 months reach ' + finM0(th) + ', or once the next 12 months are expected to. Gross sales here are cash sales on every platform; Robux counts when it is cashed out. Bank revenue for the last 12 months is ' + finM0(bank12) + '. Ask your accountant which figure applies to you.';
    var cb = $('admFinGstChart');
    cb.__chart = {
      buckets: buckets, step: 1, single: true, complete: false, axis: finAxis, aria: 'Gross sales over the previous 12 months, at the end of each month',
      ref: { v: th, label: finM0(th) + ' threshold' },
      series: [{ key: 'gst', label: 'Last 12 months', color: 'var(--accent)', data: roll, total: last12 }],
      tip: function (i) { return '<div style="--pf:var(--accent)"><i></i>12 months to ' + esc(i === 11 ? 'today' : 'end of ' + buckets[i].short) + '<b>' + finM0(roll[i]) + '</b></div><div class="adm-pc-tip-total">Of the threshold<b>' + Math.round(roll[i] / th * 100) + '%</b></div>'; }
    };
    drawPlatChart(cb);
  }
  function finSaveInstalment(fyLabel, q, field, value) {
    var rec = FIN.instalments.filter(function (x) { return x.fy === fyLabel && x.quarter === q; })[0];
    var row = { fy: fyLabel, quarter: q, amount_paid: rec ? rec.amount_paid : null, paid_on: rec ? rec.paid_on : null, updated_at: new Date().toISOString() };
    row[field] = value;
    window.coldSupabase.from('finance_instalments').upsert(row, { onConflict: 'fy,quarter' }).select('*').then(function (r) {
      if (r.error || !r.data || !r.data.length) { admToast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); finRenderInstalments(); return; }
      FIN.instalments = FIN.instalments.filter(function (x) { return !(x.fy === fyLabel && x.quarter === q); }).concat([r.data[0]]);
      finRenderInstalments();
    });
  }
  /* ---- Emailed receipts (mailbox-poll) ---- */
  var FIN_INBOX_STATUS = { waiting: 'Waiting for the bank charge', unmatched: 'No matching expense', failed: 'Could not be saved' };
  function finRenderInbox() {
    var box = $('admFinInbox'); if (!box) return;
    var st = FIN.mailState || [], rows = FIN.inbox || [];
    var on = st.filter(function (m) { return m.login_ok === true; }), bad = st.filter(function (m) { return m.login_ok === false; });
    var last = st.reduce(function (m, s) { return s.last_run_at && (!m || s.last_run_at > m) ? s.last_run_at : m; }, null);
    box.innerHTML = '<div class="adm-hp-head"><div class="adm-hp-title"><h2>Emailed receipts</h2><span>' +
        (st.length ? esc(on.length + ' mailbox' + (on.length === 1 ? '' : 'es') + (last ? ', checked ' + relTime(last) : '')) : 'not set up yet') + '</span></div></div>' +
      (bad.length ? '<p class="adm-fin-warn">Can\'t log in to ' + esc(bad.map(function (m) { return m.account + '@coldd.dev'; }).join(', ')) + '. Run the mailbox command again with the new password.</p>' : '') +
      (!st.length ? '<p class="adm-hint">Copy the message with the mailbox passwords, then run <code>node scripts/set-mailbox-secrets.cjs</code> in the repo folder. Receipts that reach billing@, frchrono@, management@, noreply@ or sales@ are then attached to their bank charge automatically.</p>' : '') +
      (rows.length ? '<div class="adm-plat-tablewrap"><table class="adm-plat-table adm-fin-inbox"><thead><tr><th scope="col">Received</th><th scope="col">Vendor</th><th scope="col">Subject</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Files</span></th></tr></thead><tbody>' +
        rows.map(function (r) {
          var n = Array.isArray(r.files) ? r.files.length : 0;
          return '<tr><th scope="row">' + esc(r.sent_at ? finLong(r.sent_at.slice(0, 10)) : '') + '</th><td>' + esc(r.vendor || '') + '</td><td class="adm-fin-note">' + esc(r.subject || '') + '<small class="adm-fin-charge">' + esc(r.mail_from || '') + '</small></td>' +
            '<td>' + esc(FIN_INBOX_STATUS[r.status] || r.status) + (r.error ? '<small class="adm-fin-charge">' + esc(r.error) + '</small>' : '') + '</td>' +
            '<td class="adm-fin-rowact">' + (n ? '<button type="button" class="adm-fin-clip" data-fin-inbox-rcpt="' + esc(r.id) + '" title="Open">' + FIN_CLIP + (n > 1 ? '<span>' + n + '</span>' : '') + '</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : (st.length ? '<p class="adm-empty">Every emailed receipt is attached to its expense.</p>' : ''));
  }
  function finRenderSettings() {
    var box = $('admFinSettings'); if (!box) return;
    var s = FIN.settings;
    function field(id, label, v, hint) { return '<label class="adm-field"><span>' + label + '</span><input type="text" inputmode="decimal" class="adm-input" id="' + id + '" value="' + esc(String(v)) + '" />' + (hint ? '<small class="adm-hint">' + hint + '</small>' : '') + '</label>'; }
    var br = (s.tax_brackets || []).map(function (b) { return [Number(b[0]), Number(b[1])]; }).sort(function (a, b) { return a[0] - b[0]; });
    box.innerHTML = '<div class="dash-card-head"><h2>Tax settings</h2></div>' +
      '<p class="adm-hint">Rates for the current financial year. Check them each July against the ATO (your instalment rate is on your activity statement).</p>' +
      '<h3 class="adm-fin-h3">PAYG instalments and GST</h3><div class="adm-fin-form">' +
        field('admFinSetRate', 'Instalment rate (%)', +(s.instalment_rate * 100).toFixed(4)) + field('admFinSetGst', 'GST threshold ($)', +s.gst_threshold) + '</div>' +
      '<h3 class="adm-fin-h3">Income tax brackets</h3><div class="adm-fin-form adm-fin-brackets">' +
        br.map(function (b, i) { return field('admFinSetB' + i, 'From ($)', b[0]) + field('admFinSetR' + i, 'Rate (%)', +(b[1] * 100).toFixed(4)); }).join('') + '</div>' +
      '<h3 class="adm-fin-h3">Medicare levy</h3><div class="adm-fin-form">' +
        field('admFinSetMedT', 'Low-income threshold ($)', +s.medicare_threshold) + field('admFinSetMedR', 'Levy rate (%)', +(s.medicare_rate * 100).toFixed(4)) +
        field('admFinSetMedP', 'Phase-in rate (%)', +(s.medicare_phase_in * 100).toFixed(4), 'Levy is the lower of the full rate and this rate on income over the threshold.') + '</div>' +
      '<h3 class="adm-fin-h3">Low income tax offset</h3><div class="adm-fin-form">' +
        field('admFinSetLMax', 'Maximum offset ($)', +s.lito_max) + field('admFinSetLFull', 'Full offset up to ($)', +s.lito_full_to) + field('admFinSetLMid', 'First reduction ends at ($)', +s.lito_mid_to) +
        field('admFinSetLR1', 'First reduction rate (%)', +(s.lito_rate1 * 100).toFixed(4)) + field('admFinSetLR2', 'Second reduction rate (%)', +(s.lito_rate2 * 100).toFixed(4)) + '</div>' +
      '<div class="adm-fin-actions"><button class="btn btn-primary adm-btn-sm" type="button" id="admFinSetSave">Save settings</button></div>';
  }
  function finSaveSettings() {
    function v(id, pct) { var n = finNum($(id).value); return n == null || isNaN(n) ? NaN : pct ? n / 100 : n; }
    var brackets = [];
    for (var i = 0; $('admFinSetB' + i); i++) brackets.push([v('admFinSetB' + i), v('admFinSetR' + i, true)]);
    var row = { instalment_rate: v('admFinSetRate', true), gst_threshold: v('admFinSetGst'), tax_brackets: brackets,
      medicare_threshold: v('admFinSetMedT'), medicare_rate: v('admFinSetMedR', true), medicare_phase_in: v('admFinSetMedP', true),
      lito_max: v('admFinSetLMax'), lito_full_to: v('admFinSetLFull'), lito_mid_to: v('admFinSetLMid'), lito_rate1: v('admFinSetLR1', true), lito_rate2: v('admFinSetLR2', true) };
    var bad = Object.keys(row).filter(function (k) { return k === 'tax_brackets' ? brackets.some(function (b) { return !(b[0] >= 0) || !(b[1] >= 0 && b[1] < 1); }) : !(row[k] >= 0); });
    if (bad.length) { admToast('Check the settings: every value must be a number of zero or more.', false); return; }
    if (brackets[0][0] !== 0) { admToast('The first bracket must start at $0.', false); return; }
    row.updated_at = new Date().toISOString();
    window.coldSupabase.from('finance_settings').update(row).eq('id', true).select('*').then(function (r) {
      if (r.error || !r.data || !r.data.length) { admToast('Could not save: ' + (r.error ? r.error.message : 'not allowed'), false); return; }
      FIN.settings = r.data[0];
      admToast('Tax settings saved.', true);
      finRenderView();
    });
  }

  /* ---- Wiring ---- */
  (function wireFinances() {
    var panel = $('adm-panel-legacy-finances'); if (!panel) return;
    finCheckAccess();
    wirePlatChart($('admFinChart'));
    wirePlatChart($('admFinExpChart'));
    wirePlatChart($('admFinGstChart'));
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('#admFinHeadTools')) return;
      var b;
      if (e.target.closest('#admFinSettingsBtn')) { FIN.view = FIN.view === 'main' ? 'settings' : 'main'; finRenderView(); window.scrollTo(0, 0); return; }
      if ((b = e.target.closest('[data-fin-range]'))) { FIN.range = b.getAttribute('data-fin-range'); finSyncRange(); finRenderOverview(); }
    });
    panel.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-fin-sheet]'))) { FIN.sheet = b.getAttribute('data-fin-sheet'); finRenderSheet(); return; }
      if (e.target.closest('#admFinAddWeek')) { finAddWeek(); return; }
      if ((b = e.target.closest('[data-fin-del-week]'))) { finDeleteWeek(b.getAttribute('data-fin-del-week')); return; }
      if ((b = e.target.closest('[data-fin-week-exp]'))) {
        var we = b.getAttribute('data-fin-week-exp');
        FIN.filter = { cats: [], from: finAdd(we, -6), to: we, q: '' };
        if (finFilterDD) finFilterDD.setValue([], true);
        if ($('admFinQ')) $('admFinQ').value = '';
        finRenderExpList();
        $('admFinExpDate').value = we > finToday() ? finToday() : we;
        $('admFinExpCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (e.target.closest('#admFinExpSave')) { finSaveExpense(); return; }
      if (e.target.closest('#admFinExpCancel')) { finCancelExpense(); return; }
      if ((b = e.target.closest('[data-fin-rcpt-del]'))) { finRemoveReceipt(b.getAttribute('data-fin-rcpt-del')); return; }
      if ((b = e.target.closest('[data-fin-rcpt-view]'))) { finViewReceipts(FIN.form ? FIN.form.receipts : [], +b.getAttribute('data-fin-rcpt-view')); return; }
      if ((b = e.target.closest('[data-fin-inbox-rcpt]'))) { var ib = (FIN.inbox || []).filter(function (x) { return x.id === b.getAttribute('data-fin-inbox-rcpt'); })[0]; if (ib) finViewReceipts(ib.files, 0); return; }
      if ((b = e.target.closest('[data-fin-list-rcpt]'))) { var ex = FIN.expenses.filter(function (x) { return x.id === b.getAttribute('data-fin-list-rcpt'); })[0]; if (ex) finViewReceipts(ex.receipts, 0); return; }
      if ((b = e.target.closest('[data-fin-del-exp]'))) { finDeleteExpense(b.getAttribute('data-fin-del-exp')); return; }
      if ((b = e.target.closest('[data-fin-edit]'))) { finOpenExpense(b.getAttribute('data-fin-edit')); return; }
      if (e.target.closest('#admFinSetSave')) { finSaveSettings(); return; }
    });
    // Weekly cells and instalments save when they lose focus (or on Enter; Escape undoes).
    panel.addEventListener('focusin', function (e) {
      var el = e.target;
      if (el.classList && el.classList.contains('adm-fin-in')) { el.dataset.was = el.value; var n = finNum(el.value); el.value = n == null || isNaN(n) ? '' : String(n); el.select(); }
    });
    panel.addEventListener('keydown', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('adm-fin-in')) return;
      if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
      if (e.key === 'Escape') { el.value = el.dataset.was || ''; el.dataset.cancel = '1'; el.blur(); }
    });
    panel.addEventListener('focusout', function (e) {
      var el = e.target;
      if (!el.classList || !el.classList.contains('adm-fin-in')) return;
      if (el.dataset.cancel) { delete el.dataset.cancel; return; }
      var n = finNum(el.value);
      if (isNaN(n)) { admToast('That is not a number.', false); el.value = el.dataset.was || ''; return; }
      if (el.hasAttribute('data-fin-inst')) {
        var rec = FIN.instalments.filter(function (x) { return x.fy === el.getAttribute('data-fin-fy') && x.quarter === +el.getAttribute('data-fin-inst'); })[0];
        var oldPaid = rec && rec.amount_paid != null ? Number(rec.amount_paid) : null;
        if (oldPaid === n) { el.value = finInVal(n); return; }
        if (n != null && n < 0) { admToast('A payment cannot be negative.', false); el.value = el.dataset.was || ''; return; }
        finSaveInstalment(el.getAttribute('data-fin-fy'), +el.getAttribute('data-fin-inst'), 'amount_paid', n);
        return;
      }
      var we = el.getAttribute('data-week'), f = el.getAttribute('data-field');
      var row = FIN.weeks.filter(function (w) { return w.week_ending === we; })[0];
      var old = row ? (row[f] == null ? null : Number(row[f])) : null;
      if (old === n) { el.value = finInVal(n); return; }
      finSaveWeekField(we, f, n);
    });
    panel.addEventListener('change', function (e) {
      var el = e.target;
      if (el.id === 'admFinExpFiles') { finUploadFiles(el.files); el.value = ''; return; }
      if (el.classList && el.classList.contains('adm-fin-date') && el.hasAttribute('data-fin-inst')) {
        finSaveInstalment(el.getAttribute('data-fin-fy'), +el.getAttribute('data-fin-inst'), 'paid_on', el.value || null);
      }
    });
    // Hover text for the expense donut.
    var tip = document.createElement('div');
    tip.className = 'adm-pc-tip adm-donut-tip'; tip.hidden = true;
    document.body.appendChild(tip);
    panel.addEventListener('mouseover', function (e) {
      var s = e.target.closest && e.target.closest('.adm-donut [data-tip]');
      if (!s) { tip.hidden = true; return; }
      window.__admDonutTip(tip, s);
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
  })();

  // The new Finances page (admin-finances.js) draws with the same charts, donut and dropdowns.
  window.ADM_UI = { drawPlatChart: drawPlatChart, wirePlatChart: wirePlatChart, donutSvg: donutSvg, sharePct: sharePct, anFig: anFig, anEmpty: anEmpty, makeDropdown: makeDropdown, dialogConfirm: dialogConfirm, relTime: relTime, allProducts: allProducts, axisNum: axisNum, toast: admToast };

  /* ================================================================
     INIT
     ================================================================ */
  routeFromLocation();

  // Deep-link from the public product page's admin bar:
  //   /admin?product=<id>&action=edit   -> open that product's edit form
  //   /admin?product=<id>&action=update -> open Push Update for it
  // The catalog loads async, so poll findProduct() briefly before giving up.
  (function productDeepLink() {
    var pid, action;
    try {
      var qp = new URLSearchParams(location.search);
      pid = qp.get('product');
      action = qp.get('action') === 'update' ? 'update' : 'edit';
    } catch (e) { return; }
    if (!pid) return;
    var tries = 0;
    (function wait() {
      if (findProduct(pid)) {
        if (action === 'update') { openUpdatePanel(); selectUpdateProduct(pid); }
        else openProductEdit(pid);
      } else if (tries++ < 40) {
        setTimeout(wait, 150);
      }
    })();
  })();

  // Sync the range buttons (markup hard-codes 30D active) to the persisted
  // RANGE_DAYS so the highlighted period always matches the figures shown.
  setRange(RANGE_DAYS);
  refreshProducts().then(function () {
    return refreshOrders().then(function () { refreshAdminReferrals(); refreshPayouts(); });
  });
  refreshCoupons();
  refreshRobloxContainers();
  refreshUsers();
  refreshReviews();
  refreshPosts();
  refreshTutorials();
  refreshReleases();
  refreshSaleEvents();
  refreshTraffic();
  refreshClientEvents();
  refreshAbandoned();
  refreshMarketplaces();
  refreshBbb();
  refreshStaff();
  refreshRobloxCookieHealth();
  refreshLiveSessions();
  refreshDiscordStats();
  refreshSocialStats();
  refreshSocialPosts();
  refreshCampaigns();
  refreshAdbloxStats();
  refreshEmailStats();
  refreshEmailCampaigns();
  refreshEmailEvents();
  refreshTemplates();
  loadUnreleasedFiles();
  refreshResellers();
  refreshPrizeClaims();
  // Keeps the Giveaways nav count and the home to-do current while the
  // panel sits open in a tab.
  setInterval(function () { if (!document.hidden) refreshPrizeClaims(); }, 120000);
  // Dashboard home: marketplace sales outside BuiltByBit, Today's work tasks
  // (shared between admins, so re-read every minute) and the all-time view count.
  refreshNameAliases();
  refreshBbbLinks();
  refreshPlatformSales();
  refreshTodos();
  refreshLifetimeViews();
  setInterval(function () { if (!document.hidden && (curPanel === 'home' || curPanel === 'tasks')) refreshTodos(); }, 60000);
  setInterval(function () { if (!document.hidden && curPanel === 'home') { refreshPlatformSales(); refreshLifetimeViews(); refreshAbandoned(); } }, 5 * 60 * 1000);
  refreshEmailConfigStatus();
  refreshAutomations();
  var admAdbloxLoadMoreBtn = $('admAdbloxLoadMore');
  if (admAdbloxLoadMoreBtn) admAdbloxLoadMoreBtn.addEventListener('click', function () {
    admAdbloxLoadMoreBtn.disabled = true;
    loadMoreAdbloxLogs().then(function () {
      admAdbloxLoadMoreBtn.disabled = false;
    });
  });
  setInterval(refreshLiveSessions, 30000);
  // Site visits / pageviews / top pages were a once-on-boot pull. Re-pull
  // every 5 min so the Analytics and home numbers stay current for a tab
  // left open, same unconditional-interval pattern as live sessions (each
  // render call already no-ops unless its panel is showing).
  setInterval(refreshTraffic, 5 * 60 * 1000);
  setInterval(refreshClientEvents, 5 * 60 * 1000);
  // AdBlox stats used to only load once on boot, or on the manual Refresh
  // button - same polling pattern as refreshLiveSessions above (an
  // unconditional interval; the function itself already only re-renders
  // when the Marketing panel is the one currently showing), so the numbers
  // stay current without anyone having to remember to hit Refresh. The
  // button stays wired exactly as before for an on-demand pull.
  //
  // 10s, not 30s: AdBlox's documented budget is 60 requests/minute per API
  // key (docs.adblox.xyz/errors-and-rate-limits) shared across every
  // endpoint, and this one call already spends 3 of that per poll
  // (stats+servers+logs). At 10s that's 18 req/min for a single admin
  // tab - comfortable headroom under 60 even with the manual button
  // clicked a few times or a second admin tab open, and refreshAdbloxStats
  // backs the interval off for a minute on an actual 429 rather than
  // assuming the budget is infinite.
  setInterval(function () {
    if (Date.now() < ADBLOX_COOLDOWN_UNTIL) return;
    refreshAdbloxStats();
  }, 10000);
  } // end boot()
})();
