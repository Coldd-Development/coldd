(function () {
  var panel = document.getElementById('panel-import');
  if (!panel) return;
  var DISCORD = 'https://discord.gg/coldd';
  var HERE = '/dashboard?panel=import';
  var MARKET = { creatorstore: 'Creator Store', parcel: 'Parcel', builtbybit: 'BuiltByBit', payhip: 'Payhip', clearlydev: 'ClearlyDev' };
  var ICON = {
    back: 'm313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z',
    check: 'M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z',
    close: 'm256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z'
  };
  var data = null, test = null, busy = false, agreed = false, failed = '', started = false, modal = null, waitingFor = '';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n, size) { return '<svg viewBox="0 -960 960 960" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="currentColor" aria-hidden="true"><path d="' + ICON[n] + '"/></svg>'; }
  function logo(p) { return '<img src="/mp-logos/' + p + '.png" alt="" width="24" height="24" />'; }
  function tiles(list) { return '<div class="im-lgs">' + list.map(function (p) { return '<span class="im-lg">' + logo(p) + '</span>'; }).join('') + '</div>'; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function toast(title, sub, ms) { if (window.__coldToast) window.__coldToast(title, sub || '', ms || 4200); }

  function call(action, body) {
    var send = Object.assign({ action: action }, body || {});
    return window.coldSupabase.functions.invoke('claim-account', { body: send }).then(function (res) {
      if (!res.error) return res.data || {};
      var ctx = res.error.context;
      return (ctx && typeof ctx.json === 'function' ? ctx.json().catch(function () { return null; }) : Promise.resolve(null));
    }).then(function (d) {
      if (d && d.ok) return d;
      var err = new Error((d && d.error) || 'Something went wrong. Please try again.');
      err.code = d && d.code;
      throw err;
    });
  }

  function linked(name, label, account) {
    return '<div class="im-linked"><span class="im-who" title="' + esc(name) + '">' + esc(name) + '</span><span class="im-ok">' + ic('check', 16) + label + '</span>' +
      (account ? '<button type="button" class="im-x" data-remove="' + esc(account) + '" aria-label="Remove ' + esc(name) + '">' + ic('close', 16) + '</button>' : '') + '</div>';
  }
  function group(list, inner) {
    var names = list.map(function (p) { return MARKET[p]; }).join(', ');
    return '<div class="im-grp"><div class="im-gh">' + tiles(list) + '<b>' + names + '</b></div>' + inner + '</div>';
  }
  function accounts() {
    var d = data, roblox = '', bbb = '', mail = '';
    if (d.roblox) roblox += linked(d.roblox, 'Roblox linked');
    if (d.discord) roblox += linked(d.discord, 'Discord linked');
    if (!d.roblox) roblox += '<button type="button" class="tc-btn" data-do="roblox">Link Roblox</button>';
    d.bbb.forEach(function (a) { bbb += linked(a.name, 'Linked', a.account); });
    if (d.bbbReady) bbb += '<button type="button" class="tc-btn" data-do="bbb">' + (d.bbb.length ? 'Add another account' : 'Sign in to BuiltByBit') + '</button>';
    d.emails.forEach(function (e) { mail += linked(e, 'Confirmed', 'email:' + e); });
    mail += '<button type="button" class="tc-btn" data-do="email">' + (d.emails.length ? 'Add another email' : 'Confirm email') + '</button>';
    return group(['creatorstore', 'parcel'], roblox) + (bbb ? group(['builtbybit'], bbb) : '') + group(['payhip', 'clearlydev'], mail);
  }
  function tester() {
    if (!data.owner) return '';
    return '<form class="dash-card glass im-test" id="imTest"><h2>Test as a buyer</h2>' +
      '<div class="auth-field"><label for="imTestAt">Marketplace</label><select id="imTestAt">' + Object.keys(MARKET).map(function (p) { return '<option value="' + p + '"' + (test && test.platform === p ? ' selected' : '') + '>' + MARKET[p] + '</option>'; }).join('') + '</select></div>' +
      '<div class="auth-field"><label for="imTestWho" id="imTestLabel">Roblox username or ID</label><input type="text" id="imTestWho" maxlength="254" autocomplete="off" value="' + esc(test ? test.who : '') + '" /></div>' +
      '<button type="submit" class="tc-btn">Check</button></form>';
  }
  function card(p) {
    var img = p.image && window.imgThumb ? window.imgThumb(p.image, 640) : p.image || '/banner.jpg';
    var state = p.ended ? '<div class="tc-act"><span class="im-no">Licence ended</span></div>' : p.inLibrary ? '<div class="tc-act"><span class="im-ok">' + ic('check', 16) + 'In your Library</span></div>' : '';
    return '<div class="tc-card glass"><span class="tc-cover" style="background-image:url(\'' + esc(img).replace(/[()\\]/g, encodeURIComponent) + '\')"><span class="tc-badge im-from">' + logo(p.platform) + MARKET[p.platform] + '</span></span>' +
      '<div class="tc-body"><div class="tc-title">' + esc(p.title) + '</div>' + state + '</div></div>';
  }
  function empty(title, action) { return '<div class="dash-card glass im-empty">' + tiles(['creatorstore', 'parcel'].concat(data && data.bbbReady ? ['builtbybit'] : [], ['payhip', 'clearlydev'])) + '<h2>' + title + '</h2>' + (action || '') + '</div>'; }
  var HELP = '<a class="btn btn-ghost" href="' + DISCORD + '" target="_blank" rel="noopener">Contact us on Discord</a>';

  function found() {
    var list = test ? test.products : data.products;
    var wait = list.filter(function (p) { return !p.inLibrary && !p.ended; });
    var terms = test ? test.platform !== 'builtbybit' : data.terms;
    var head = test ? '<div class="im-testing"><span>Testing as ' + esc(test.who) + '</span><button type="button" class="im-link" data-do="endtest">Stop testing</button></div>' : '';
    if (!list.length) {
      if (test) return head + empty('No purchases found', HELP);
      return data.roblox || data.discord || data.emails.length || data.bbb.length ? empty('No purchases found', HELP) : empty('Link an account to find your purchases');
    }
    var title = wait.length ? plural(wait.length, 'product found', 'products found') : plural(list.filter(function (p) { return p.inLibrary; }).length, 'product in your Library', 'products in your Library');
    var button = wait.length ? '<button type="button" class="btn btn-primary" data-do="add"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Adding…' : wait.length === 1 ? 'Add to Library' : 'Add all ' + wait.length) + '</button>'
      : '<a class="btn btn-primary" href="?panel=owned" data-panel="owned">Go to Library</a>';
    return head + '<div class="im-found"><h2 aria-live="polite">' + title + '</h2>' + button + '</div>' +
      (wait.length && terms ? '<div class="im-terms"><label class="co-check"><input type="checkbox" id="imAgree"' + (agreed ? ' checked' : '') + ' aria-describedby="imAgreeErr" /> <span>I agree to the <a href="/terms-of-service" target="_blank" rel="noopener">Terms of Service</a> for the products I have bought, or later buy, on the Creator Store, Parcel, Payhip and ClearlyDev.</span></label><p class="im-err" id="imAgreeErr" role="alert" hidden>Agree to the Terms of Service to add your products.</p></div>' : '') +
      '<div class="tc-grid">' + list.map(card).join('') + '</div>';
  }
  function skeleton() {
    var one = '<div class="tc-card glass im-sk"><span class="tc-cover"></span><div class="tc-body"><i></i></div></div>';
    return '<div class="im-found"><h2 aria-live="polite">' + (waitingFor || 'Finding your purchases…') + '</h2></div><div class="tc-grid">' + one + one + one + '</div>';
  }
  function render() {
    var right, left = '';
    if (failed) right = '<div class="dash-card glass im-empty"><h2>' + esc(failed) + '</h2><button type="button" class="btn btn-ghost" data-do="retry">Try again</button></div>';
    else right = data && !waitingFor ? found() : skeleton();
    if (data) left = '<div class="dash-card glass im-acc">' + accounts() + '</div><a class="im-link im-miss" href="' + DISCORD + '" target="_blank" rel="noopener">Order not showing up?</a>' + tester();
    else left = '<div class="dash-card glass im-acc im-sk"><div class="im-grp"><i></i></div><div class="im-grp"><i></i></div></div>';
    var has = data && (test || data).products.length;
    panel.innerHTML = '<div class="im-page' + (has ? ' has-found' : '') + '"><div class="im-left"><a class="im-back" href="?panel=owned" data-panel="owned">' + ic('back', 18) + 'Library</a><h1>Import purchases</h1>' + left + '</div><div class="im-right">' + right + '</div></div>';
    if (window.__coldSelect && document.getElementById('imTestAt')) window.__coldSelect(document.getElementById('imTestAt'));
    testLabel();
  }
  function testLabel() {
    var at = document.getElementById('imTestAt'), label = document.getElementById('imTestLabel');
    if (at && label) label.textContent = at.value === 'builtbybit' ? 'BuiltByBit username or ID' : at.value === 'payhip' || at.value === 'clearlydev' ? 'Email they bought with' : 'Roblox username or ID';
  }

  function take(d) {
    var before = data ? data.products.length : null;
    data = d; failed = ''; waitingFor = ''; busy = false;
    render();
    if (d.added > 0) {
      toast(plural(d.added, 'product added', 'products added'), 'You can download ' + (d.added === 1 ? 'it' : 'them') + ' from your Library.', 5200);
      if (window.__coldReloadLibrary) window.__coldReloadLibrary();
    }
    return before == null ? 0 : d.products.length - before;
  }
  function load() {
    failed = '';
    render();
    return call('licences').then(take).catch(function (err) { data = null; waitingFor = ''; failed = err.message; render(); });
  }
  function addAll() {
    if (busy) return;
    var tick = document.getElementById('imAgree');
    if (tick && !tick.checked) { document.getElementById('imAgreeErr').hidden = false; tick.focus(); return; }
    if (test) {
      test.products.forEach(function (p) { if (!p.ended) p.inLibrary = true; });
      agreed = false; render();
      toast('Test only', 'Nothing was added.');
      return;
    }
    busy = true; render();
    call('licences-add', { termsAccepted: !!(tick && tick.checked) }).then(function (d) { agreed = false; take(d); }).catch(function (err) {
      busy = false; render(); toast(err.message);
    });
  }
  function remove(account) {
    var name = account.replace(/^\w+:/, ''), hit = data.bbb.filter(function (a) { return a.account === account; })[0];
    if (hit) name = hit.name;
    window.coldDialog.confirm('Stop finding purchases with ' + name + '? Products already in your Library stay.', { title: 'Remove account', acceptLabel: 'Remove' }).then(function (yes) {
      if (!yes) return;
      call('licences-remove', { account: account }).then(take).catch(function (err) { toast(err.message); });
    });
  }

  function closeModal() {
    if (!modal) return;
    modal.el.remove();
    var back = modal.from; modal = null;
    document.removeEventListener('keydown', modalKeys);
    var btn = panel.querySelector(back); if (btn) btn.focus();
  }
  function modalKeys(e) {
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key !== 'Tab' || !modal) return;
    var f = modal.el.querySelectorAll('button:not([disabled]),input,a[href]'), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function emailModal() {
    var el = document.createElement('div');
    el.className = 'confirm-overlay rf-overlay';
    modal = { el: el, from: '[data-do="email"]', email: '', step: 1 };
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('.rf-x')) { closeModal(); return; }
      if (e.target.closest('[data-other]')) { modal.step = 1; paintEmail(); }
      if (e.target.closest('[data-again]')) sendCode(e.target.closest('[data-again]'));
    });
    el.addEventListener('submit', function (e) {
      e.preventDefault();
      if (modal.step === 1) sendCode(); else checkCode();
    });
    document.addEventListener('keydown', modalKeys);
    paintEmail();
  }
  function paintEmail() {
    var one = modal.step === 1;
    var suggest = modal.email || (data.ownEmail && data.emails.indexOf(data.ownEmail) < 0 ? data.ownEmail : '');
    modal.el.innerHTML = '<div class="confirm-modal rf-modal im-modal" role="dialog" aria-modal="true" aria-labelledby="imTitle"><div class="rf-mhead"><h3 class="confirm-title" id="imTitle">' + (one ? 'Confirm your purchase email' : 'Enter the code') + '</h3><button type="button" class="rf-x" aria-label="Close">' + ic('close', 20) + '</button></div>' +
      '<form novalidate>' + (one
        ? '<div class="auth-field"><label for="imEmail">Email you used on Payhip or ClearlyDev</label><input id="imEmail" type="email" maxlength="254" autocomplete="email" value="' + esc(suggest) + '" aria-describedby="imFieldErr" /><span class="auth-err" id="imFieldErr" role="alert"></span></div><button type="submit" class="btn btn-primary rf-wide">Send code</button>'
        : '<div class="auth-field"><label for="imCode">Code sent to ' + esc(modal.email) + '</label><input id="imCode" class="im-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" aria-describedby="imFieldErr" /><span class="auth-err" id="imFieldErr" role="alert"></span></div><button type="submit" class="btn btn-primary rf-wide">Confirm</button><div class="im-acts"><button type="button" class="im-link" data-other>Use another email</button><button type="button" class="im-link" data-again>Send again</button></div>') +
      '</form></div>';
    var input = modal.el.querySelector('input');
    input.focus();
    input.addEventListener('input', function () { fieldError(''); });
  }
  function fieldError(text) {
    var f = modal && modal.el.querySelector('.auth-field');
    if (!f) return;
    f.classList.toggle('invalid', !!text);
    f.querySelector('.auth-err').textContent = text;
  }
  function working(on, label) {
    var b = modal && modal.el.querySelector('[type="submit"]');
    if (!b) return;
    if (on) { b.setAttribute('data-label', b.textContent); b.textContent = label; } else if (b.getAttribute('data-label')) b.textContent = b.getAttribute('data-label');
    b.disabled = on;
  }
  function confirmed(d, email) {
    closeModal();
    var more = take(d);
    if (!(d.added > 0)) toast('Email confirmed', more > 0 ? plural(more, 'product found', 'products found') : 'No purchases found with ' + email);
  }
  function sendCode(again) {
    var input = modal.el.querySelector('#imEmail');
    if (input) modal.email = input.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(modal.email)) { fieldError('Enter a valid email address.'); return; }
    var mine = modal;
    if (again) again.disabled = true; else working(true, 'Sending…');
    call('licences-code', { email: modal.email }).then(function (d) {
      if (modal !== mine) return;
      if (d.proven) { confirmed(d, mine.email); return; }
      if (again) { again.textContent = 'Sent'; return; }
      modal.step = 2; paintEmail();
    }).catch(function (err) {
      if (modal !== mine) return;
      if (again) again.disabled = false; else working(false);
      fieldError(err.message);
    });
  }
  function checkCode() {
    var code = modal.el.querySelector('#imCode').value.replace(/\s/g, ''), mine = modal;
    if (!/^\d{6}$/.test(code)) { fieldError('Enter the 6-digit code.'); return; }
    working(true, 'Checking…');
    call('licences-confirm', { email: modal.email, code: code }).then(function (d) { if (modal === mine) confirmed(d, mine.email); else take(d); }).catch(function (err) {
      if (modal !== mine) return;
      working(false); fieldError(err.message);
    });
  }

  function bbbStart(btn) {
    btn.disabled = true;
    call('licences-bbb-start').then(function (d) {
      if (!/^https:\/\/builtbybit\.com\//.test(d.url || '')) throw new Error('BuiltByBit sign-in isn\'t available right now.');
      location.href = d.url;
    }).catch(function (err) { btn.disabled = false; toast(err.message); });
  }
  function bbbReturn() {
    var back = null;
    try { back = JSON.parse(sessionStorage.getItem('coldd_bbb_return') || 'null'); sessionStorage.removeItem('coldd_bbb_return'); } catch (e) {}
    if (!back || Date.now() - (Number(back.ts) || 0) > 900000) return load();
    if (!back.code) return load().then(function () { toast('BuiltByBit sign-in was cancelled'); });
    waitingFor = 'Checking BuiltByBit…';
    render();
    return call('licences-bbb-finish', { code: back.code, state: back.state }).then(function (d) {
      take(d);
      if (!(d.added > 0)) toast('BuiltByBit linked', d.products.some(function (p) { return p.platform === 'builtbybit'; }) ? 'Your products are already in your Library.' : 'No purchases found for ' + d.member);
    }).catch(function (err) { waitingFor = ''; return load().then(function () { toast(err.message, '', 6000); }); });
  }

  function runTest(form) {
    var at = form.querySelector('select').value, who = form.querySelector('input').value.trim(), btn = form.querySelector('[type="submit"]');
    if (!who) { form.querySelector('input').focus(); return; }
    btn.disabled = true; btn.textContent = 'Checking…';
    call('licences-test', { platform: at, who: who }).then(function (d) {
      if (at === 'builtbybit') {
        if (!d.live) throw new Error('BuiltByBit isn\'t answering right now. Try again in a minute.');
        d.products.forEach(function (p) { p.ended = d.live.missing.indexOf(p.slug) >= 0; p.inLibrary = !p.ended; });
      }
      test = { platform: at, who: who, products: d.products }; agreed = false;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }).catch(function (err) { btn.disabled = false; btn.textContent = 'Check'; toast(err.message); });
  }

  panel.addEventListener('click', function (e) {
    var gone = e.target.closest('[data-remove]');
    if (gone) { remove(gone.getAttribute('data-remove')); return; }
    var b = e.target.closest('[data-do]');
    if (!b) return;
    var what = b.getAttribute('data-do');
    if (what === 'roblox') window.coldAuth.signInRoblox(HERE, true);
    else if (what === 'email') emailModal();
    else if (what === 'bbb') bbbStart(b);
    else if (what === 'add') addAll();
    else if (what === 'retry') load();
    else if (what === 'endtest') { test = null; agreed = false; render(); }
  });
  panel.addEventListener('submit', function (e) { if (e.target.id === 'imTest') { e.preventDefault(); runTest(e.target); } });
  panel.addEventListener('change', function (e) {
    if (e.target.id === 'imAgree') { agreed = e.target.checked; document.getElementById('imAgreeErr').hidden = true; }
    if (e.target.id === 'imTestAt') testLabel();
  });

  window.__importPanel = function () {
    if (started) return;
    started = true;
    render();
    if (!window.coldSupabase) { failed = 'Could not reach coldd.'; render(); return; }
    window.coldSupabase.auth.getSession().then(function (res) {
      if (res && res.data && res.data.session) return bbbReturn();
    }).catch(function () { failed = 'Could not load your purchases.'; render(); });
  };
  if (!panel.hidden) window.__importPanel();
})();
