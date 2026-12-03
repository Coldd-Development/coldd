/* coldd site dropdown (window.__coldSelect).
 *
 * The browser's own <select> list can't be styled to match the site, so every
 * <select> on a page gets the site dropdown: the real element stays in the DOM
 * (form submit, no-JS fallback, existing listeners) but visually hidden, and a
 * styled button + menu drives it, dispatching a real bubbling 'change'.
 *
 * - Enhances every select on the page, including ones added later, except
 *   <select multiple> and <select data-native> (opt-out).
 * - Follows the native select: options added or removed (the sign-up day list),
 *   hidden / disabled, and form.reset().
 * - The open menu floats above the page (moved to <body>, position fixed), so
 *   no section, card or animated row after the dropdown can draw over it.
 *   It opens upward when there is more room above, and right-aligns at the edge.
 * - Long lists (over SEARCH_FROM options, e.g. countries) get a search box at the top.
 * - Loaded on its own (sign-up) and by catalog.js on every storefront page.
 *   Styles are .csel* in styles.css.
 */
(function () {
  if (window.__coldSelect) return;
  var openMenu = null;
  var CHEV = '<svg class="csel-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var TICK = '<svg class="csel-tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';
  // The real <select> (and the date picker's real <input>) stays in the page but takes no
  // room. Form rules such as width: 100% beat .csel-native's own 1px box, which left 700px-wide
  // invisible fields that widened pages; a sideways shift then left an open menu behind until
  // the next scroll (2026-12-04). These win over any page rule.
  (function () {
    if (document.getElementById('csel-base-css')) return;
    var st = document.createElement('style');
    st.id = 'csel-base-css';
    st.textContent = '.csel-native{position:absolute!important;width:1px!important;height:1px!important;min-width:0!important;max-width:1px!important;' +
      'padding:0!important;margin:-1px!important;border:0!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;clip-path:inset(50%)!important;' +
      'white-space:nowrap!important;opacity:0!important;pointer-events:none!important}';
    (document.head || document.documentElement).appendChild(st);
  })();
  var SEARCH_FROM = 30;
  document.addEventListener('click', function () { if (openMenu) openMenu(); });
  function addCss() {
    if (document.getElementById('csel-search-css')) return;
    var st = document.createElement('style');
    st.id = 'csel-search-css';
    st.textContent = '.csel-search{position:sticky;top:-6px;z-index:1;display:block;width:100%;margin:-6px 0 6px;padding:11px 12px;border:0;border-bottom:1px solid var(--hairline,rgba(255,255,255,.09));' +
      'background:var(--bg-2,#191b21);color:var(--fg,#f4f6f9);font:inherit;font-size:13.5px;outline:none;border-radius:12px 12px 0 0}' +
      '.csel-search::placeholder{color:var(--fg-3,#8b93a1)}.csel-opt[hidden]{display:none}.csel-none{padding:10px 12px;font-size:13px;color:var(--fg-3,#8b93a1)}';
    document.head.appendChild(st);
  }

  function enhance(sel) {
    if (!sel || sel.__csel || sel.multiple || sel.hasAttribute('data-native')) return;
    sel.__csel = true;
    var wrap = document.createElement('div');
    wrap.className = 'csel';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'csel-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    var label = sel.getAttribute('aria-label') || (sel.labels && sel.labels[0] && sel.labels[0].textContent.trim()) || sel.id;
    if (label) btn.setAttribute('aria-label', label);
    btn.innerHTML = '<span class="csel-val"></span>' + CHEV;
    var valEl = btn.querySelector('.csel-val');
    var menu = document.createElement('div');
    menu.className = 'csel-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    var listMax = 0;

    // Fixed to the viewport while open, next to the button.
    function place() {
      if (menu.hidden) return;
      if (!wrap.isConnected) { close(); return; }
      var r = btn.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, gap = 6, pad = 8;
      menu.style.maxHeight = '';
      menu.style.minWidth = Math.round(r.width) + 'px';
      var natural = menu.scrollHeight + 2;
      var below = vh - r.bottom - gap - pad, above = r.top - gap - pad;
      var up = natural > below && above > below;
      var room = Math.max(120, up ? above : below);
      var h = Math.min(natural, room, listMax || natural);
      menu.style.maxHeight = h + 'px';
      menu.style.top = Math.round(up ? r.top - gap - h : r.bottom + gap) + 'px';
      var w = menu.offsetWidth, left = r.left;
      if (left + w > vw - pad) left = Math.max(pad, r.right - w);
      menu.style.left = Math.round(left) + 'px';
    }
    function onMove(e) { if (e && e.target === menu) return; place(); }

    var search = null, noneEl = null;
    function filter() {
      var q = search ? search.value.trim().toLowerCase() : '';
      var shown = 0;
      Array.prototype.forEach.call(menu.querySelectorAll('.csel-opt'), function (b) {
        var hit = !q || b.textContent.toLowerCase().indexOf(q) !== -1;
        b.hidden = !hit; if (hit) shown++;
      });
      if (noneEl) noneEl.hidden = shown > 0;
    }
    function build() {
      var q = search ? search.value : '';
      menu.innerHTML = '';
      search = null; noneEl = null;
      var n = 0;
      Array.prototype.forEach.call(sel.options, function (o) {
        if (o.disabled || o.hidden) return; // e.g. a "Choose..." placeholder option
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'csel-opt';
        b.setAttribute('role', 'option');
        b.setAttribute('data-value', o.value);
        var t = document.createElement('span');
        t.textContent = o.textContent;
        b.appendChild(t);
        b.insertAdjacentHTML('beforeend', TICK);
        menu.appendChild(b);
        n++;
      });
      if (n > SEARCH_FROM) {
        addCss();
        search = document.createElement('input');
        search.type = 'text'; search.className = 'csel-search'; search.placeholder = 'Search';
        search.setAttribute('aria-label', 'Search ' + (label || 'options'));
        search.autocomplete = 'off'; search.value = q;
        search.addEventListener('input', filter);
        search.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
          else if (e.key === 'Enter') { e.preventDefault(); var first = menu.querySelector('.csel-opt:not([hidden])'); if (first) { pick(first.getAttribute('data-value')); close(); btn.focus(); } }
          else if (e.key === 'Escape') { close(); btn.focus(); }
        });
        menu.insertBefore(search, menu.firstChild);
        noneEl = document.createElement('div');
        noneEl.className = 'csel-none'; noneEl.textContent = 'No match'; noneEl.hidden = true;
        menu.appendChild(noneEl);
        filter();
      }
      // Long lists (years, days) scroll inside the menu instead of running off the page.
      listMax = n > 8 ? 296 : 0;
      menu.style.overflowY = 'auto';
      menu.style.overscrollBehavior = 'contain';
      sync();
      if (!menu.hidden) place();
    }
    function sync() {
      Array.prototype.forEach.call(menu.querySelectorAll('.csel-opt'), function (b) {
        var on = b.getAttribute('data-value') === sel.value;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      var o = sel.options[sel.selectedIndex] || sel.options[0];
      valEl.textContent = o ? o.textContent : '';
      btn.classList.toggle('csel-placeholder', !sel.value);
      btn.disabled = sel.disabled;
      wrap.hidden = sel.hidden;
    }
    function pick(v) {
      if (sel.value === v) return;
      sel.value = v; sync();
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function open() {
      if (openMenu && openMenu !== close) openMenu();
      document.body.appendChild(menu);
      menu.style.position = 'fixed'; menu.style.right = 'auto'; menu.style.zIndex = '10000';
      menu.hidden = false; wrap.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); openMenu = close;
      place();
      // Measure again once the page has laid the menu out (the referral dropdown first opened at
      // the far left until a scroll re-measured it; 2026-12-04).
      requestAnimationFrame(function () { place(); requestAnimationFrame(place); });
      setTimeout(place, 160);
      window.addEventListener('scroll', onMove, true);
      window.addEventListener('resize', onMove);
      if (search) { search.value = ''; filter(); setTimeout(function () { search.focus(); }, 0); }
      var on = menu.querySelector('.csel-opt.active');
      if (on && menu.scrollHeight > menu.clientHeight) menu.scrollTop = on.offsetTop - menu.clientHeight / 2 + on.offsetHeight / 2;
    }
    function close() {
      menu.hidden = true; wrap.classList.remove('open'); btn.setAttribute('aria-expanded', 'false');
      if (openMenu === close) openMenu = null;
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      ['position', 'top', 'left', 'right', 'zIndex', 'minWidth', 'maxHeight'].forEach(function (k) { menu.style[k] = ''; });
      if (menu.parentNode !== wrap) wrap.appendChild(menu);
    }
    function step(dir) {
      var opts = Array.prototype.slice.call(menu.querySelectorAll('.csel-opt:not([hidden])'));
      if (!opts.length) return;
      var i = opts.indexOf(document.activeElement);
      if (i < 0) i = opts.indexOf(menu.querySelector('.csel-opt.active'));
      var next = opts[Math.max(0, Math.min(opts.length - 1, i + dir))] || opts[0];
      next.focus();
    }

    btn.addEventListener('click', function (e) { e.stopPropagation(); if (menu.hidden) open(); else close(); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (menu.hidden) open(); step(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (menu.hidden) open(); step(-1); }
      else if (e.key === 'Escape') close();
    });
    menu.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('.csel-opt'); if (!b) return;
      pick(b.getAttribute('data-value')); close(); btn.focus();
    });
    menu.addEventListener('keydown', function (e) {
      if (e.target === search) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
      else if (e.key === 'Escape' || e.key === 'Tab') { close(); if (e.key === 'Escape') btn.focus(); }
    });
    sel.addEventListener('change', sync);
    // form.reset() sets the value back without firing 'change'.
    if (sel.form) sel.form.addEventListener('reset', function () { setTimeout(sync, 0); });
    // Options added or removed later, and hidden/disabled toggles.
    if (window.MutationObserver) {
      new MutationObserver(function () { build(); }).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'disabled', 'label', 'value'] });
    }
    sel.insertAdjacentElement('afterend', wrap);
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    sel.classList.add('csel-native');
    sel.tabIndex = -1;
    build();
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === 'SELECT') { enhance(root); return; }
    Array.prototype.forEach.call(root.querySelectorAll('select'), enhance);
  }
  function start() {
    scan(document);
    if (window.MutationObserver) {
      new MutationObserver(function (records) {
        records.forEach(function (r) { Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.nodeType === 1) scan(n); }); });
      }).observe(document.documentElement, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.__coldSelect = enhance;
})();
