(function () {
  function releaseGateHold() {
    try { if (window.__coldGateHold) { clearTimeout(window.__coldGateHold); window.__coldGateHold = null; } } catch (e) {}
    try { document.documentElement.style.visibility = ''; } catch (e) {}
  }
  function rememberMode(mode) {
    try { localStorage.setItem('coldd_site_mode', mode === 'maintenance' ? 'maintenance' : 'open'); } catch (e) {}
  }

  if (!window.coldSupabase) { releaseGateHold(); return; }

  var path = location.pathname.replace(/\/+$/, '') || '/';
  var AUTH_PATHS = ['/signin', '/signup', '/forgot', '/reset', '/callback', '/roblox-callback'];
  if (AUTH_PATHS.indexOf(path) !== -1 || AUTH_PATHS.indexOf(path.replace(/\.html$/, '')) !== -1 || path.indexOf('/admin') === 0) {
    releaseGateHold();
    return;
  }

  function fmtCountdown(ms) {
    if (ms <= 0) return 'Back shortly';
    var s = Math.floor(ms / 1000);
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    var parts = [];
    if (h) parts.push(h + 'h');
    if (h || m) parts.push(m + 'm');
    parts.push(s + 's');
    return parts.join(' ');
  }

  var PREVIEW_KEY = 'coldd_maint_preview';
  var WHITELIST_DISMISS_KEY = 'coldd_whitelist_banner_dismissed';

  var previewOn = false;
  try { previewOn = sessionStorage.getItem(PREVIEW_KEY) === '1'; } catch (e) {}
  if (!previewOn) releaseGateHold();

  function lockBody() { document.body.style.setProperty('display', 'none', 'important'); }
  function unlockBody() { document.body.style.removeProperty('display'); }

  function showMaintenanceOverlay(status, adminPreview) {
    if (document.getElementById('siteMaintenanceOverlay')) return;
    var endsAt = status.maintenance_ends_at ? new Date(status.maintenance_ends_at).getTime() : null;
    var msg = status.maintenance_message
      ? String(status.maintenance_message).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; })
      : "We're pushing an update. Back shortly.";

    var overlay = document.createElement('div');
    overlay.id = 'siteMaintenanceOverlay';
    overlay.className = 'gate-overlay';
    overlay.innerHTML =
      '<div class="gate-card glass">' +
        '<img class="gate-logo" src="/logo.png" alt="coldd" />' +
        (adminPreview ? '<p class="gate-eyebrow">Staff preview - visitors see this screen</p>' : '') +
        '<h2>Site under maintenance</h2>' +
        '<p class="gate-msg">' + msg + '</p>' +
        (endsAt ? '<p id="siteMaintCountdown" class="gate-countdown"></p>' : '') +
      '</div>' +
      (adminPreview
        ? '<button id="siteMaintExit" class="btn btn-tinted gate-lock" type="button">Exit preview</button>'
        : '<button id="siteMaintLock" class="gate-lock pm-x" aria-label="Staff sign in">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' +
          '</button>');
    document.documentElement.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    lockBody();

    if (endsAt) {
      var cdEl = document.getElementById('siteMaintCountdown');
      var tick = function () {
        if (!cdEl) return;
        cdEl.textContent = fmtCountdown(endsAt - Date.now());
      };
      tick();
      setInterval(tick, 1000);
    }

    if (adminPreview) {
      document.getElementById('siteMaintExit').addEventListener('click', function () {
        try { sessionStorage.removeItem(PREVIEW_KEY); } catch (e) {}
        overlay.remove();
        document.body.style.overflow = '';
        unlockBody();
        showWhitelistBanner(status);
      });
      return;
    }

    var lockBtn = document.getElementById('siteMaintLock');
    lockBtn.addEventListener('click', function () {
      if (document.getElementById('siteMaintSignin')) return;
      var box = document.createElement('div');
      box.id = 'siteMaintSignin';
      box.className = 'gate-signin glass';
      box.innerHTML = '<p>Staff sign-in only. Signing in does not grant public access during maintenance.</p>' +
        '<button id="siteMaintDiscord" class="auth-oauth" type="button" data-provider="Discord">' +
          '<svg viewBox="0 0 24 24" fill="#5865F2"><path d="M20.317 4.3698a19.7913 19.7913 0 0 0-4.8851-1.5152.0741.0741 0 0 0-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 0 0-.0785-.037 19.7363 19.7363 0 0 0-4.8852 1.515.0699.0699 0 0 0-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 0 0 .0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 0 0 .0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 0 0-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 0 1-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 0 1 .0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 0 1 .0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 0 1-.0066.1276 12.2986 12.2986 0 0 1-1.873.8914.0766.0766 0 0 0-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 0 0 .0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 0 0 .0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 0 0-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>' +
          ' Sign in with Discord' +
        '</button>' +
        '<button id="siteMaintRoblox" class="auth-oauth" type="button" data-provider="Roblox">' +
          '<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M18.926 23.998 0 18.892 5.075.002 24 5.108ZM15.348 10.09l-5.282-1.453-1.414 5.273 5.282 1.453z"/></svg>' +
          ' Sign in with Roblox' +
        '</button>';
      overlay.appendChild(box);
      document.getElementById('siteMaintDiscord').addEventListener('click', function () {
        if (window.coldAuth) window.coldAuth.signInDiscord();
      });
      document.getElementById('siteMaintRoblox').addEventListener('click', function () {
        if (window.coldAuth) window.coldAuth.signInRoblox(location.pathname + location.search);
      });
    });
  }

  function showWhitelistBanner(status, isTester) {
    var existing = document.getElementById('siteWhitelistBanner');
    if (existing) return;
    var banner = document.createElement('div');
    banner.id = 'siteWhitelistBanner';
    banner.className = 'gate-banner';
    banner.innerHTML =
      '<span>' + (isTester
        ? 'Tester access - the site is in maintenance for everyone else. Report anything broken.'
        : 'You\'re viewing as a whitelisted staff member - the site is still under maintenance for everyone else.') + '</span>' +
      '<button id="siteMaintPreviewBtn" type="button">Preview maintenance screen</button>' +
      '<button id="siteMaintBannerX" type="button" aria-label="Dismiss">&times;</button>';
    document.documentElement.appendChild(banner);
    document.getElementById('siteMaintPreviewBtn').addEventListener('click', function () {
      try { sessionStorage.setItem(PREVIEW_KEY, '1'); } catch (e) {}
      banner.remove();
      showMaintenanceOverlay(status, true);
    });
    document.getElementById('siteMaintBannerX').addEventListener('click', function () {
      try { sessionStorage.setItem(WHITELIST_DISMISS_KEY, '1'); } catch (e) {}
      banner.remove();
    });
  }

  function dropBanner() {
    var b = document.getElementById('siteWhitelistBanner');
    if (b) b.remove();
  }

  function runMaintenanceCheck() {
   window.coldSupabase.from('site_status').select('id, mode, maintenance_message, maintenance_ends_at, updated_at').eq('id', true).maybeSingle().then(function (res) {
    if (res && res.error) { releaseGateHold(); return; }
    var status = res && res.data;
    if (!status || status.mode === 'open') { rememberMode('open'); releaseGateHold(); return; }

    if (status.mode === 'maintenance') {
      rememberMode('maintenance');
      var openForStaff = function (isTester) {
        var previewing = false;
        try { previewing = sessionStorage.getItem(PREVIEW_KEY) === '1'; } catch (e) {}
        var dismissed = false;
        try { dismissed = sessionStorage.getItem(WHITELIST_DISMISS_KEY) === '1'; } catch (e) {}
        if (previewing) showMaintenanceOverlay(status, true);
        else if (!dismissed) showWhitelistBanner(status, isTester);
        releaseGateHold();
      };
      window.coldSupabase.auth.getSession().then(function (sres) {
        var session = sres && sres.data ? sres.data.session : null;
        if (!session) { dropBanner(); showMaintenanceOverlay(status); releaseGateHold(); return; }
        Promise.resolve(window.coldSupabase.rpc('is_maintenance_tester')).then(function (r) {
          return !!(r && !r.error && r.data === true);
        }, function () { return false; }).then(function (isTester) {
          if (isTester) { openForStaff(true); return; }
          window.coldAuth.checkIsAdmin().then(function (info) {
            if (!info.isAdmin) { dropBanner(); showMaintenanceOverlay(status); releaseGateHold(); return; }
            openForStaff(false);
          });
        });
      }).catch(function () {
        showMaintenanceOverlay(status);
        releaseGateHold();
      });
    }
   }).catch(function () {
    releaseGateHold();
   });
  }

  function runBanCheck() {
    if (document.getElementById('siteBannedOverlay')) return;
    window.coldSupabase.auth.getSession().then(function (sres) {
      var session = sres && sres.data ? sres.data.session : null;
      if (!session) return;
      window.coldSupabase.from('profiles').select('banned, ban_reason').eq('id', session.user.id).maybeSingle().then(function (pres) {
        var prof = pres && pres.data;
        if (!prof || !prof.banned) return;
        if (document.getElementById('siteBannedOverlay')) return;
        window.coldSupabase.auth.signOut().catch(function () {}).then(function () {
          try { localStorage.setItem('coldd_auth', 'out'); } catch (e) {}
          try { localStorage.removeItem('coldd_profile'); } catch (e) {}
          var overlay = document.createElement('div');
          overlay.id = 'siteBannedOverlay';
          overlay.className = 'gate-overlay';
          overlay.innerHTML = '<div class="gate-card glass">' +
            '<img class="gate-logo" src="/logo.png" alt="coldd" />' +
            '<h2>Account suspended</h2>' +
            '<p class="gate-msg">' + (prof.ban_reason ? String(prof.ban_reason).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) : 'Contact support if you believe this is a mistake.') + '</p>' +
            '<p class="gate-msg" style="margin-top:14px;"><a href="mailto:support@coldd.dev" style="color:var(--accent);font-weight:600;">support@coldd.dev</a></p>' +
          '</div>';
          document.documentElement.appendChild(overlay);
          document.body.style.overflow = 'hidden';
          lockBody();
        });
      }).catch(function () {});
    }).catch(function () {});
  }

  runMaintenanceCheck();
  runBanCheck();

  var REVOKE_POLL_MS = 45000;
  var pollId = setInterval(function () {
    if (document.hidden) return;
    runMaintenanceCheck();
    runBanCheck();
  }, REVOKE_POLL_MS);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    runMaintenanceCheck();
    runBanCheck();
  });
  window.addEventListener('beforeunload', function () { clearInterval(pollId); });
})();
