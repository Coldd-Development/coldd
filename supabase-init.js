(function () {
  var SUPABASE_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7';
  var TARGET_GUILD_ID = '1247414059909779578';
  var PROFILE_KEY = 'coldd_profile';
  var AUTH_KEY = 'coldd_auth';

  var ROBLOX_OAUTH_CLIENT_ID = '6729807859304248011';

  if (!window.supabase || !window.supabase.createClient) {
    console.error('[coldd] Supabase SDK failed to load.');
    return;
  }
  var OAUTH_KEY = 'coldd_oauth_at';
  var urlHasSession = /(^#|&)(access_token|refresh_token)=/.test(location.hash || '');
  var oauthAt = 0;
  try { oauthAt = Number(localStorage.getItem(OAUTH_KEY)) || 0; } catch (e) {}
  var takeUrlSession = urlHasSession && Date.now() - oauthAt < 900000 && oauthAt - Date.now() < 60000;
  if (urlHasSession) {
    try { localStorage.removeItem(OAUTH_KEY); } catch (e) {}
    if (!takeUrlSession) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
  }
  function markOAuth() { try { localStorage.setItem(OAUTH_KEY, String(Date.now())); } catch (e) {} }
  var client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { storage: window.localStorage, detectSessionInUrl: takeUrlSession }
  });
  if (client.auth && typeof client.auth.linkIdentity === 'function') {
    var linkIdentity = client.auth.linkIdentity.bind(client.auth);
    client.auth.linkIdentity = function (p) { markOAuth(); return linkIdentity(p); };
  }
  var fnDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(client), 'functions');
  if (fnDesc && typeof fnDesc.get === 'function') {
    Object.defineProperty(client, 'functions', {
      configurable: true,
      get: function () {
        var fns = fnDesc.get.call(client);
        var invoke = fns.invoke.bind(fns);
        fns.invoke = function (name, opts) {
          var n = String(name);
          return invoke(n.indexOf('?') < 0 ? n + '?forceFunctionRegion=eu-central-1' : n, opts);
        };
        return fns;
      }
    });
  }
  window.coldSupabase = client;

  function startOAuth(params) {
    params.options = Object.assign({}, params.options, { skipBrowserRedirect: true });
    return client.auth.signInWithOAuth(params).then(function (res) {
      if (res.error || !res.data || !res.data.url) {
        var err = res.error || new Error('No sign-in URL was returned.');
        console.error('[coldd] OAuth start failed:', err);
        return { error: err };
      }
      markOAuth();
      location.assign(res.data.url);
      return {};
    }).catch(function (e) {
      console.error('[coldd] OAuth start threw:', e);
      return { error: e };
    });
  }


  var ACCOUNT_KEY = 'coldd_account_uid';
  function resetLocalCartAndWishlist() {
    try { localStorage.setItem('coldd_cart_v1', '[]'); } catch (e) {}
    try { localStorage.setItem('coldd_wish_v1', '[]'); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'account-switch' } })); } catch (e) {}
  }
  function restoreWishlistFor(uid) {
    client.from('wishlist_items').select('products(slug)').eq('user_id', uid).then(function (res) {
      var rows = (res && res.data) || [];
      var slugs = rows.map(function (r) { return r.products && r.products.slug; }).filter(Boolean);
      if (!slugs.length) return;
      try { localStorage.setItem('coldd_wish_v1', JSON.stringify(slugs)); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'account-switch' } })); } catch (e) {}
    }).catch(function () {});
  }
  var lastReconciledUid;
  function reconcileAccountLocalState(uid) {
    var current = uid || '';
    if (current === lastReconciledUid) return;
    lastReconciledUid = current;
    var stored = null;
    try { stored = localStorage.getItem(ACCOUNT_KEY); } catch (e) {}
    if (stored !== null && stored !== current) {
      resetLocalCartAndWishlist();
      if (uid) restoreWishlistFor(uid);
    }
    try { localStorage.setItem(ACCOUNT_KEY, current); } catch (e) {}
  }
  client.auth.getSession().then(function (res) {
    var session = res && res.data && res.data.session;
    reconcileAccountLocalState(session && session.user && session.user.id);
    reportCampaignSignup(session && session.user);
  }).catch(function () {});
  client.auth.onAuthStateChange(function (_event, session) {
    reconcileAccountLocalState(session && session.user && session.user.id);
    reportCampaignSignup(session && session.user);
  });

  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function genErrorCode() {
    var s = '';
    for (var i = 0; i < 6; i++) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
    return 'ERR-' + s;
  }
  function logClientError(kind, message, stack, extra) {
    try {
      var code = genErrorCode();
      client.auth.getSession().then(function (res) {
        var uid = (res && res.data && res.data.session && res.data.session.user && res.data.session.user.id) || null;
        var row = {
          code: code, kind: kind, message: String(message || '').slice(0, 2000),
          stack: stack ? String(stack).slice(0, 8000) : null,
          fn_name: (extra && extra.fnName) || null,
          page_url: location.href, user_agent: navigator.userAgent, user_id: uid,
          context: (extra && extra.context) || null
        };
        client.from('client_errors').insert(row).then(null, function () {});
      }, function () {});
      return code;
    } catch (e) { return null; }
  }
  window.addEventListener('error', function (e) {
    if (!e || e.message === 'Script error.') return;
    logClientError('js_error', e.message, e.error && e.error.stack, { context: { line: e.lineno, col: e.colno, src: e.filename } });
  });
  window.addEventListener('unhandledrejection', function (e) {
    var reason = e && e.reason;
    var message = (reason && (reason.message || String(reason))) || 'Unhandled rejection';
    logClientError('unhandled_rejection', message, reason && reason.stack);
  });

  function invokeFn(name, body) {
    return client.functions.invoke(name, { body: body || {} }).then(function (res) {
      if (res.error) {
        var ctx = res.error.context;
        var parsed = (ctx && typeof ctx.json === 'function') ? ctx.json().catch(function () { return null; }) : Promise.resolve(null);
        return parsed.then(function (data) {
          var msg = (data && data.error) || res.error.message || 'Request failed.';
          var ecode = logClientError('edge_function', msg, null, { fnName: name, context: { status: ctx && ctx.status } });
          var err = new Error(msg);
          if (data && data.code) err.code = data.code;
          if (ecode) err.errCode = ecode;
          throw err;
        });
      }
      if (!res.data || !res.data.ok) {
        var failMsg = (res.data && res.data.error) || 'Request failed.';
        var fcode = logClientError('edge_function', failMsg, null, { fnName: name });
        var failErr = new Error(failMsg);
        if (res.data && res.data.code) failErr.code = res.data.code;
        if (fcode) failErr.errCode = fcode;
        throw failErr;
      }
      return res.data;
    });
  }

  var ADMIN_KEY = 'coldd_is_admin';
  function cacheAdmin(info) {
    try {
      if (info && info.isAdmin) localStorage.setItem(ADMIN_KEY, JSON.stringify({ isAdmin: true, role: info.role || 'admin' }));
      else localStorage.removeItem(ADMIN_KEY);
    } catch (e) {}
  }
  function isAdminCached() {
    try {
      var v = JSON.parse(localStorage.getItem(ADMIN_KEY) || 'null');
      return (v && v.isAdmin) ? { isAdmin: true, role: v.role || 'admin' } : null;
    } catch (e) { return null; }
  }

  function checkIsAdmin() {
    return client.auth.getUser().then(function (res) {
      var user = res && res.data && res.data.user;
      if (!user) { cacheAdmin(null); return { isAdmin: false, role: null, username: null, id: null }; }
      return client.from('profiles').select('is_admin, role, username, email').eq('id', user.id).single().then(function (pRes) {
        if (pRes.error || !pRes.data) return { isAdmin: false, role: null, username: null, id: user.id };
        var isAdmin = !!pRes.data.is_admin;
        var info = {
          isAdmin: isAdmin,
          role: pRes.data.role || (isAdmin ? 'admin' : null),
          username: pRes.data.username || pRes.data.email || null,
          id: user.id
        };
        cacheAdmin(info);
        return info;
      });
    }).catch(function () { return { isAdmin: false, role: null, username: null, id: null }; });
  }
  checkIsAdmin.cached = isAdminCached;

  var CONSENT_KEY = 'coldd_cookie_consent';
  var CONSENT_VERSION = 4;
  function readConsent() {
    try {
      var raw = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null');
      if (!raw || raw.version !== CONSENT_VERSION) return null;
      if (!(Date.now() - Date.parse(raw.ts) < 365 * 864e5)) return null;
      return raw;
    } catch (e) { return null; }
  }

  var linkMem = {};
  function linkAllowed() { var c = readConsent(); return !!(c && c.analytics); }
  function linkGet(k) {
    if (linkMem[k] != null) return linkMem[k];
    try { return linkAllowed() ? localStorage.getItem(k) : null; } catch (e) { return null; }
  }
  function linkSet(k, v) {
    linkMem[k] = String(v);
    if (linkAllowed()) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  }

  var REF_KEY = 'coldd_ref_code';
  var REF_SLUG_KEY = 'coldd_ref_slug';
  (function captureReferralClick() {
    try {
      var m = /[?&]ref=([^&]+)/.exec(location.search);
      if (!m) return;
      var code = decodeURIComponent(m[1]).trim().toLowerCase();
      if (!code) return;
      var slugMatch = /^\/product\/([^/?#]+)/.exec(location.pathname);
      if (!slugMatch) return;
      linkSet(REF_KEY, code);
      linkSet(REF_SLUG_KEY, decodeURIComponent(slugMatch[1]));
    } catch (e) {}
  })();
  function getReferralAttribution() {
    try {
      var code = linkGet(REF_KEY);
      var slug = linkGet(REF_SLUG_KEY);
      if (!code || !slug) return null;
      return { code: code, slug: slug };
    } catch (e) { return null; }
  }

  var CAMPAIGN_KEY = 'coldd_campaign_code';
  var CAMPAIGN_AT_KEY = 'coldd_campaign_at';
  var CAMPAIGN_SIGNUP_KEY = 'coldd_campaign_signup';
  var CAMPAIGN_MS = 30 * 864e5;
  (function captureCampaignClick() {
    try {
      var m = /[?&]cmp=([^&#]+)/.exec(location.search);
      if (!m) return;
      var code = decodeURIComponent(m[1]).trim().toLowerCase().slice(0, 60);
      if (!code) return;
      linkSet(CAMPAIGN_KEY, code);
      linkSet(CAMPAIGN_AT_KEY, Date.now());
      invokeFn('track-campaign-click', { code: code, path: location.pathname }).catch(function () {});
    } catch (e) {}
  })();
  function getCampaignCode() {
    try {
      var code = linkGet(CAMPAIGN_KEY);
      var at = Number(linkGet(CAMPAIGN_AT_KEY)) || 0;
      if (!code || !at || Date.now() - at > CAMPAIGN_MS) return null;
      return code;
    } catch (e) { return null; }
  }
  function reportCampaignSignup(user) {
    try {
      if (!user || !user.id || !user.created_at) return;
      if (Date.now() - new Date(user.created_at).getTime() > 864e5) return;
      var code = getCampaignCode();
      if (!code || linkGet(CAMPAIGN_SIGNUP_KEY) === user.id) return;
      linkSet(CAMPAIGN_SIGNUP_KEY, user.id);
      setTimeout(function () { invokeFn('track-campaign-click', { action: 'signup', code: code }).catch(function () {}); }, 0);
    } catch (e) {}
  }

  function syncLinkStorage() {
    if (!readConsent()) return;
    var keys = [REF_KEY, REF_SLUG_KEY, CAMPAIGN_KEY, CAMPAIGN_AT_KEY, CAMPAIGN_SIGNUP_KEY];
    var ok = linkAllowed();
    keys.forEach(function (k) {
      try {
        if (!ok) localStorage.removeItem(k);
        else if (linkMem[k] != null) localStorage.setItem(k, linkMem[k]);
      } catch (e) {}
    });
  }
  syncLinkStorage();
  window.addEventListener('coldd:consent', syncLinkStorage);

  (function captureBundleToken() {
    try {
      var m = /[?&]bundle=([^&]+)/.exec(location.search);
      if (!m) return;
      var token = decodeURIComponent(m[1]).trim();
      if (!token) return;
      localStorage.setItem('coldd_bundle_token', token);
    } catch (e) {}
  })();

  function saveProfile(p) { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch (e) {} }
  function getProfile() {
    try {
      var p = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (p && ('guilds' in p || 'memberInfo' in p)) { delete p.guilds; delete p.memberInfo; saveProfile(p); }
      return p;
    } catch (e) { return null; }
  }
  function clearProfile() { try { localStorage.removeItem(PROFILE_KEY); localStorage.removeItem(ADMIN_KEY); } catch (e) {} }
  function initials(name) {
    if (!name) return '?';
    var parts = name.trim().split(/\s+/);
    return (parts[0][0] || '').toUpperCase();
  }
  function safeImgUrl(u) {
    u = String(u || '');
    return /^https:\/\/[^\s'"()<>\\]+$/.test(u) ? u : '';
  }
  function avatarUrlFor(p) {
    if (!p) return '';
    var own = safeImgUrl(p.avatar);
    if (own) return own;
    function enc(s) { return encodeURIComponent(String(s)).replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }); }
    if (p.robloxId || p.provider === 'discord' || p.provider === 'roblox') return '';
    var seed = p.id || p.email || p.name || 'coldd';
    return 'https://api.dicebear.com/9.x/identicon/svg?seed=' + enc(seed) + '&backgroundType=solid&backgroundColor=1f2127';
  }
  function capitalizeEmailPrefix(email) {
    if (!email) return '';
    var prefix = email.split('@')[0];
    return prefix.charAt(0).toUpperCase() + prefix.slice(1);
  }

  function applyProfile() {
    var p = getProfile();
    if (!p) return;
    var displayName = p.name || (p.provider === 'email' ? capitalizeEmailPrefix(p.email) : '') || 'Member';

    var shownEmail = (p.email && !/@roblox\.coldd\.internal$/i.test(p.email)) ? p.email : '';
    document.querySelectorAll('#dashName, #coUserName').forEach(function (el) { el.textContent = displayName || '​'; });
    document.querySelectorAll('#dashEmail, #coUserEmail').forEach(function (el) {
      el.hidden = !shownEmail;
      el.textContent = shownEmail || '​';
    });

    function paintAvatar(url) {
      url = safeImgUrl(url);
      if (url) {
        var probe = new Image();
        probe.onerror = function () {
          var cur = getProfile();
          if (cur && cur.avatar === url) { cur.avatar = ''; saveProfile(cur); }
          if (p.avatar === url) p.avatar = '';
          var next = safeImgUrl(avatarUrlFor(p));
          paintAvatar(next === url ? '' : next);
        };
        probe.src = url;
      }
      document.querySelectorAll('#dashAvatar, #coAvatar, #acAvatarPreview, .account-menu-av').forEach(function (el) {
        if (url) {
          el.style.backgroundImage = 'url("' + url + '")';
          el.style.backgroundSize = 'cover';
          el.style.backgroundPosition = 'center';
          el.textContent = '​';
        } else {
          el.style.backgroundImage = '';
          el.textContent = initials(displayName);
        }
      });
    }
    paintAvatar(avatarUrlFor(p));

    if (client && p.id) {
      client.from('profiles').select('avatar_url').eq('id', p.id).maybeSingle()
        .then(function (res) {
          var row = res && res.data;
          if (row && row.avatar_url && row.avatar_url !== p.avatar && safeImgUrl(row.avatar_url)) {
            p.avatar = row.avatar_url;
            saveProfile(p);
            paintAvatar(avatarUrlFor(p));
          }
        })
        .catch(function () {});
    }

    var welcome = document.getElementById('dashWelcomeName');
    if (welcome) {
      var first = (displayName || '').split(' ')[0] || displayName;
      welcome.textContent = first ? ', ' + first : '';
    }

    var acName = document.getElementById('ac-name');
    if (acName) acName.value = displayName || '';
    var acEmail = document.getElementById('ac-email');
    if (acEmail) acEmail.value = p.email || '';

  }

  function upsertBasicProfile(user) {
    var email = user.email || '';
    var derivedName = (user.user_metadata && (user.user_metadata.username || user.user_metadata.full_name || user.user_metadata.name)) || (email ? email.split('@')[0] : 'Member');
    derivedName = String(derivedName).trim().slice(0, 32) || 'Member';
    return client.from('profiles').select('username, avatar_url, roblox_id, discord_id').eq('id', user.id).maybeSingle().then(function (existingRes) {
      var row = (existingRes && existingRes.data) || {};
      var existingName = row.username || null;
      var name = existingName || derivedName;
      var now = new Date().toISOString();
      var write = null;
      if (existingRes && !existingRes.error) {
        if (!existingRes.data) write = client.from('profiles').insert({ id: user.id, email: email, username: derivedName, updated_at: now });
        else if (!existingName) write = client.from('profiles').update({ username: derivedName, updated_at: now }).eq('id', user.id);
      }
      var meta = user.user_metadata || {};
      var provider = row.roblox_id || meta.roblox_id ? 'roblox'
        : row.discord_id || meta.provider === 'discord' ? 'discord'
        : (meta.provider || 'email');
      var stored = String(row.avatar_url || ''), fresh = String(meta.avatar_url || '');
      var discordPic = /^https:\/\/cdn\.discordapp\.com\//;
      var avatar = stored || fresh;
      if (fresh.length <= 500 && discordPic.test(fresh) && fresh !== stored && (!stored || discordPic.test(stored))) {
        avatar = fresh;
        if (existingRes && !existingRes.error && existingRes.data) {
          client.from('profiles').update({ avatar_url: fresh, updated_at: now }).eq('id', user.id).then(function () {}, function () {});
        }
      }
      var profile = {
        id: user.id, provider: provider, name: name, email: email,
        avatar: avatar,
        robloxId: row.roblox_id || meta.roblox_id || null,
        discordId: row.discord_id || null
      };
      saveProfile(profile);
      try { localStorage.setItem(AUTH_KEY, 'in'); } catch (e) {}
      if (!write) return;
      return Promise.resolve(write).then(function (res) {
        if (res && res.error && res.error.code !== '23505') console.warn('[coldd] profile save failed:', res.error.message);
      }, function () {});
    });
  }

  function passwordAuth(body) {
    return client.functions.invoke('password-reset-code', { body: body }).then(function (res) {
      if (!res.error && res.data && res.data.ok) return { data: res.data, error: null };
      var ctx = res.error && res.error.context;
      var status = (ctx && ctx.status) || 0;
      var fail = function (j) {
        return { data: null, error: { status: status, message: (j && j.error) || 'Something went wrong. Please try again.' } };
      };
      if (!ctx || typeof ctx.json !== 'function') return fail(res.data);
      return ctx.json().then(fail, function () { return fail(null); });
    });
  }
  function takeSession(res) {
    if (res.error) return res;
    if (!res.data.access_token) return { data: { user: null, session: null }, error: null };
    return client.auth.setSession({ access_token: res.data.access_token, refresh_token: res.data.refresh_token });
  }

  window.coldAuth = {
    invokeFn: invokeFn,
    logClientError: logClientError,
    avatarUrlFor: avatarUrlFor,
    saveProfile: saveProfile,
    getProfile: getProfile,
    clearProfile: clearProfile,
    applyProfile: applyProfile,
    targetGuildId: TARGET_GUILD_ID,
    checkIsAdmin: checkIsAdmin,
    getReferralAttribution: getReferralAttribution,
    getCampaignCode: getCampaignCode,
    signInDiscord: function (pick) {
      var options = { redirectTo: location.origin + '/callback.html', scopes: 'identify email' };
      if (pick === true) options.queryParams = { prompt: 'consent' };
      return startOAuth({ provider: 'discord', options: options });
    },
    signInGoogle: function () {
      return startOAuth({
        provider: 'google',
        options: {
          redirectTo: location.origin + '/callback.html',
          queryParams: { prompt: 'select_account' }
        }
      });
    },
    signInRoblox: function (returnTo, pick) {
      if (!ROBLOX_OAUTH_CLIENT_ID) { console.error('[coldd] Roblox sign-in is unavailable.'); return; }
      var redirectUri = location.origin + '/roblox-callback.html';
      var state = '';
      try {
        var stateBytes = new Uint8Array(24);
        crypto.getRandomValues(stateBytes);
        for (var sb = 0; sb < stateBytes.length; sb++) state += ('0' + stateBytes[sb].toString(16)).slice(-2);
      } catch (e) {
        state = Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2);
      }
      try { sessionStorage.setItem('coldd_roblox_oauth_state', state); } catch (e) {}
      try {
        if (returnTo && /^\/(?![\/\\])/.test(returnTo)) {
          sessionStorage.setItem('coldd_roblox_return', returnTo);
        } else {
          sessionStorage.removeItem('coldd_roblox_return');
        }
      } catch (e) {}
      var params = new URLSearchParams({
        client_id: ROBLOX_OAUTH_CLIENT_ID,
        redirect_uri: redirectUri,
        scope: 'openid profile user.inventory-item:read',
        response_type: 'code',
        state: state
      });
      if (pick === true) params.set('prompt', 'select_account');
      location.href = 'https://apis.roblox.com/oauth/v1/authorize?' + params.toString();
    },
    unlinkRoblox: function () {
      return invokeFn('roblox-oauth-callback', { unlink: true });
    },
    robloxLinkStatus: function () {
      return invokeFn('roblox-link-status', {}).catch(function () {
        return { ok: false, linked: false };
      });
    },
    signUpEmail: function (email, password, username) {
      return passwordAuth({ action: 'sign_up', email: email, password: password, username: username }).then(takeSession);
    },
    requestEmailOtp: function () {
      return client.functions.invoke('email-otp', { body: { action: 'send' } });
    },
    verifyEmailOtp: function (code) {
      return client.functions.invoke('email-otp', { body: { action: 'verify', code: code } }).then(function (res) {
        if (!res.error && res.data && res.data.ok) {
          return client.auth.getUser().then(function (r) {
            if (!r.data || !r.data.user) return res;
            return upsertBasicProfile(r.data.user).then(function () { return res; });
          });
        }
        return res;
      });
    },
    signInEmail: function (email, password) {
      return passwordAuth({ action: 'sign_in', email: email, password: password }).then(takeSession).then(function (res) {
        if (res.error || !res.data || !res.data.user) return res;
        return upsertBasicProfile(res.data.user).then(function () { return res; });
      });
    },
    emailCheckNeeded: function () {
      return client.auth.getSession().then(function (r) {
        var u = r.data && r.data.session && r.data.session.user;
        if (!u || !u.email || /@roblox\.coldd\.internal$/i.test(u.email)) return false;
        return client.rpc('my_email_check_needed').then(function (res) { return !!res && res.data === true; });
      }).catch(function () { return false; });
    },
    isEmailVerified: function () {
      return client.auth.getUser().then(function (r) {
        if (!r.data || !r.data.user) return false;
        return client.from('profiles').select('email_verified').eq('id', r.data.user.id).single().then(function (res) {
          return !!(res.data && res.data.email_verified);
        });
      });
    },
    sendPasswordReset: function (email) {
      return client.functions.invoke('password-reset-code', { body: { action: 'send', email: email } }).then(function (res) {
        if (res.error) {
          var status = res.error.context && res.error.context.status;
          if (status === 429) return { error: res.error };
          throw res.error;
        }
        return res;
      });
    },
    verifyRecoveryOtp: function (email, code, newPassword) {
      return passwordAuth({ action: 'verify', email: email, code: code, newPassword: newPassword }).then(function (res) {
        if (res.error) return { error: res.error };
        return passwordAuth({ action: 'sign_in', email: email, password: newPassword }).then(takeSession).then(function (inRes) {
          if (inRes.error || !inRes.data || !inRes.data.user) return inRes;
          return upsertBasicProfile(inRes.data.user).then(function () { return inRes; });
        });
      });
    },
    updatePassword: function (password) {
      return client.auth.updateUser({ password: password });
    },
    isPlaceholderEmail: function (email) {
      return !email || /@roblox\.coldd\.internal$/i.test(email);
    },
    needsClaim: function () {
      return client.auth.getUser().then(function (r) {
        var u = r && r.data && r.data.user;
        if (!u) return false;
        if (u.email && !/@roblox\.coldd\.internal$/i.test(u.email)) return false;
        var ids = u.identities || [];
        for (var i = 0; i < ids.length; i++) {
          if (ids[i] && ids[i].provider && ids[i].provider !== 'roblox') return false;
        }
        return true;
      }).catch(function () { return false; });
    },
    claimSend: function (email) {
      return client.functions.invoke('claim-account', { body: { action: 'send', email: email } });
    },
    claimVerify: function (email, code, password) {
      return client.functions.invoke('claim-account', { body: { action: 'verify', email: email, code: code, password: password } }).then(function (res) {
        if (!res.error && res.data && res.data.ok) {
          return client.auth.getUser().then(function (r) {
            if (r.data && r.data.user) return upsertBasicProfile(r.data.user).then(function () { return res; });
            return res;
          });
        }
        return res;
      });
    },
    upsertBasicProfile: upsertBasicProfile,
    signOut: function () {
      clearProfile();
      try { localStorage.setItem(AUTH_KEY, 'out'); } catch (e) {}
      return client.auth.signOut().catch(function () {});
    }
  };

  (function () {
    var OK_KEY = 'coldd_email_ok';
    if (!/^\/($|shop|product|checkout|dashboard|claim|bundle|resell)/.test(location.pathname)) return;
    client.auth.getSession().then(function (r) {
      var u = r.data && r.data.session && r.data.session.user;
      if (!u || !u.email) return;
      var mark = u.id + '|' + u.email;
      try { if (sessionStorage.getItem(OK_KEY) === mark) return; } catch (e) {}
      client.rpc('my_email_check_needed').then(function (res) {
        if (!res || res.error) return;
        if (res.data !== true) { try { sessionStorage.setItem(OK_KEY, mark); } catch (e) {} return; }
        try { sessionStorage.setItem('coldd_auth_return', JSON.stringify({ path: location.pathname + location.search, ts: Date.now() })); } catch (e) {}
        location.replace('/signin/?verify=1');
      }, function () {});
    }).catch(function () {});
  })();

  function logConsent(rec) {
    try {
      var vid = localStorage.getItem('coldd_consent_vid');
      if (!vid) {
        vid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
        localStorage.setItem('coldd_consent_vid', vid);
      }
      client.auth.getSession().then(function (res) {
        var uid = res && res.data && res.data.session && res.data.session.user ? res.data.session.user.id : null;
        return client.from('consent_log').insert({
          visitor_id: vid, user_id: uid, analytics: !!rec.analytics,
          banner_version: rec.version, page: location.pathname.slice(0, 200)
        });
      }).catch(function () {});
    } catch (e) {}
  }

  function writeConsent(analytics) {
    var rec = { version: CONSENT_VERSION, analytics: !!analytics, ts: new Date().toISOString() };
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(rec)); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('coldd:consent', { detail: rec })); } catch (e) {}
    logConsent(rec);
    return rec;
  }

  window.coldConsent = {
    get: readConsent,
    decided: function () { return !!readConsent(); },
    allows: function (category) {
      if (category === 'essential') return true;
      var c = readConsent();
      return !!(c && c[category]);
    },
    accept: function () { return writeConsent(true); },
    reject: function () { return writeConsent(false); },
    reopen: function () { showConsentBanner({ openConfig: true }); }
  };

  function showConsentBanner(opts) {
    if (document.getElementById('cookieBanner')) return;
    opts = opts || {};
    var current = readConsent();
    var analyticsChecked = !!(current && current.analytics);

    var bar = document.createElement('div');
    bar.className = 'cookie-bar';
    bar.id = 'cookieBanner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Cookie choices');
    bar.innerHTML =
      '<div class="cookie-bar-inner">' +
        '<div class="cookie-bar-tx">' +
          '<h2 class="cookie-bar-h">Cookies</h2>' +
          '<p>We use essential cookies to keep you signed in and your cart intact. ' +
          'With your OK, we also use optional ones to see how the site is used, suggest products, remember which link brought you here, and save your cart for reminder emails. ' +
          '<a href="/privacy-policy">Read our privacy policy</a>.</p>' +
        '</div>' +
        '<div class="cookie-bar-actions">' +
          '<button type="button" class="btn btn-ghost cookie-config" aria-expanded="' + (opts.openConfig ? 'true' : 'false') + '">Configure</button>' +
          '<button type="button" class="btn btn-primary cookie-reject">Essential only</button>' +
          '<button type="button" class="btn btn-primary cookie-accept">Accept all</button>' +
        '</div>' +
        '<div class="cookie-cats"' + (opts.openConfig ? '' : ' hidden') + '>' +
          '<label class="cookie-cat is-locked">' +
            '<input type="checkbox" checked disabled />' +
            '<span class="cookie-cat-tx">' +
              '<span class="cookie-cat-n">Essential <span class="cookie-cat-tag">Always on</span></span>' +
              '<span class="cookie-cat-d">Keeps you signed in, remembers your cart and currency, and stores this cookie choice. The site cannot work without it, so it is not optional.</span>' +
            '</span>' +
          '</label>' +
          '<label class="cookie-cat">' +
            '<input type="checkbox" class="cookie-cat-analytics"' + (analyticsChecked ? ' checked' : '') + ' />' +
            '<span class="cookie-cat-tx">' +
              '<span class="cookie-cat-n">Analytics and suggestions</span>' +
              '<span class="cookie-cat-d">Shows us which pages people use, what they search for and add to their cart, using a random ID that is not linked to your account. Suggests products based on what you view in this tab. Remembers the referral or promo link you opened, so the right person gets credit. Saves your cart, and if you are signed in and opted in to emails, may send up to three reminders. Off unless you turn it on.</span>' +
            '</span>' +
          '</label>' +
          '<button type="button" class="btn btn-primary cookie-save">Save preferences</button>' +
        '</div>' +
      '</div>';

    function close() { bar.classList.remove('in'); setTimeout(function () { bar.remove(); }, 220); }
    bar.querySelector('.cookie-accept').addEventListener('click', function () { window.coldConsent.accept(); close(); });
    bar.querySelector('.cookie-reject').addEventListener('click', function () { window.coldConsent.reject(); close(); });

    var cats = bar.querySelector('.cookie-cats');
    var configBtn = bar.querySelector('.cookie-config');
    configBtn.addEventListener('click', function () {
      var open = cats.hidden;
      cats.hidden = !open;
      configBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    bar.querySelector('.cookie-save').addEventListener('click', function () {
      var on = bar.querySelector('.cookie-cat-analytics').checked;
      if (on) window.coldConsent.accept(); else window.coldConsent.reject();
      close();
    });

    document.body.appendChild(bar);
    requestAnimationFrame(function () { bar.classList.add('in'); });
  }

  var POLICY_KEY = 'coldd_policy_seen';
  var POLICY_VERSION = '2026-12-24b';
  var POLICY_FROM = Date.parse('2026-12-24T10:18:00Z');
  function maybeShowPolicyNotice() {
    try {
      if (!readConsent() || document.getElementById('cookieBanner') || document.getElementById('policyNotice')) return;
      if (localStorage.getItem(POLICY_KEY) === POLICY_VERSION) return;
      if (/^\/(admin|signin|checkout|success|callback|lock|privacy-policy|terms-of-service)/.test(location.pathname)) return;
      client.auth.getSession().then(function (res) {
        var user = res && res.data && res.data.session && res.data.session.user;
        if (!user || document.getElementById('policyNotice') || document.getElementById('cookieBanner')) return;
        if (!(new Date(user.created_at).getTime() < POLICY_FROM)) return;
        var bar = document.createElement('div');
        bar.className = 'cookie-bar';
        bar.id = 'policyNotice';
        bar.setAttribute('role', 'region');
        bar.setAttribute('aria-label', 'Policy update');
        bar.innerHTML =
          '<div class="cookie-bar-inner">' +
            '<div class="cookie-bar-tx">' +
              '<h2 class="cookie-bar-h">We updated our terms and privacy policy</h2>' +
              '<p>Please read our <a href="/terms-of-service">Terms of Service</a> and <a href="/privacy-policy">Privacy Policy</a>.</p>' +
            '</div>' +
            '<div class="cookie-bar-actions"><button type="button" class="btn btn-primary">OK</button></div>' +
          '</div>';
        bar.querySelector('button').addEventListener('click', function () {
          try { localStorage.setItem(POLICY_KEY, POLICY_VERSION); } catch (e) {}
          bar.classList.remove('in');
          setTimeout(function () { bar.remove(); }, 220);
        });
        document.body.appendChild(bar);
        requestAnimationFrame(function () { bar.classList.add('in'); });
      }).catch(function () {});
    } catch (e) {}
  }

  function maybeShowConsentBanner() {
    if (readConsent()) return;
    var p = location.pathname;
    if (/lock\.html|callback\.html/.test(p)) return;
    showConsentBanner();
  }

  document.addEventListener('DOMContentLoaded', applyProfile);
  document.addEventListener('DOMContentLoaded', maybeShowConsentBanner);
  document.addEventListener('DOMContentLoaded', maybeShowPolicyNotice);
  window.addEventListener('coldd:consent', function () { setTimeout(maybeShowPolicyNotice, 400); });
})();
