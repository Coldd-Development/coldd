    window.__cssUrl = function (u) {
      var v = String(u == null ? '' : u).trim();
      if (!/^(https:\/\/|\/(?![\/\\]))/i.test(v)) return '';
      return v.replace(/["'()\\<>\s]/g, function (c) { var h = c.charCodeAt(0); return h < 128 ? '%' + (h < 16 ? '0' : '') + h.toString(16).toUpperCase() : encodeURIComponent(c); }).replace(/&/g, '&amp;');
    };
    window.__safeHref = function (u) {
      var v = String(u == null ? '' : u).trim();
      return /^\/(?![\/\\])\S*$/.test(v) || /^https:\/\/coldd\.dev(\/\S*)?$/i.test(v) ? v : '';
    };
    window.MSYM = {
      thumb_up: 'M720-120H280v-520l280-280 50 50q7 7 11.5 19t4.5 23v14l-44 174h258q32 0 56 24t24 56v80q0 7-2 15t-4 15L794-168q-9 20-30 34t-44 14Zm-360-80h360l120-280v-80H480l54-220-174 174v406Zm0-406v406-406Zm-80-34v80H160v360h120v80H80v-520h200Z',
      thumb_down: 'M240-840h440v520L400-40l-50-50q-7-7-11.5-19t-4.5-23v-14l44-174H120q-32 0-56-24t-24-56v-80q0-7 2-15t4-15l120-282q9-20 30-34t44-14Zm360 80H240L120-480v80h360l-54 220 174-174v-406Zm0 406v-406 406Zm80 34v-80h120v-360H680v-80h200v520H680Z',
      visibility: 'M607.5-372.5Q660-425 660-500t-52.5-127.5Q555-680 480-680t-127.5 52.5Q300-575 300-500t52.5 127.5Q405-320 480-320t127.5-52.5Zm-204-51Q372-455 372-500t31.5-76.5Q435-608 480-608t76.5 31.5Q588-545 588-500t-31.5 76.5Q525-392 480-392t-76.5-31.5ZM214-281.5Q94-363 40-500q54-137 174-218.5T480-800q146 0 266 81.5T920-500q-54 137-174 218.5T480-200q-146 0-266-81.5ZM480-500Zm207.5 160.5Q782-399 832-500q-50-101-144.5-160.5T480-720q-113 0-207.5 59.5T128-500q50 101 144.5 160.5T480-280q113 0 207.5-59.5Z',
      download: 'M480-320 280-520l56-58 104 104v-326h80v326l104-104 56 58-200 200ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z',
      reviews: 'm363-390 117-71 117 71-31-133 104-90-137-11-53-126-53 126-137 11 104 90-31 133ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Zm126-240h594v-480H160v525l46-45Zm-46 0v-480 480Z',
      more_horiz: 'M207.86-432Q188-432 174-446.14t-14-34Q160-500 174.14-514t34-14Q228-528 242-513.86t14 34Q256-460 241.86-446t-34 14Zm272 0Q460-432 446-446.14t-14-34Q432-500 446.14-514t34-14Q500-528 514-513.86t14 34Q528-460 513.86-446t-34 14Zm272 0Q732-432 718-446.14t-14-34Q704-500 718.14-514t34-14Q772-528 786-513.86t14 34Q800-460 785.86-446t-34 14Z',
      expand_more: 'M480-345 240-585l56-56 184 184 184-184 56 56-240 240Z',
      extension: 'M356-120H180q-24 0-42-18t-18-42v-176q44-5 75.5-34.5T227-463q0-43-31.5-72.5T120-570v-176q0-24 18-42t42-18h177q11-40 39.5-67t68.5-27q40 0 68.5 27t39.5 67h173q24 0 42 18t18 42v173q40 11 65.5 41.5T897-461q0 40-25.5 67T806-356v176q0 24-18 42t-42 18H570q-5-48-35.5-77.5T463-227q-41 0-71.5 29.5T356-120Zm-176-60h130q25-61 69.89-84t83-23Q501-287 546-264t70 84h130v-235h45q20 0 33-13t13-33q0-20-13-33t-33-13h-45v-239H511v-48q0-20-13-33t-33-13q-20 0-33 13t-13 33v48H180v130q48.15 17.82 77.58 59.69Q287-514.45 287-462.78 287-412 257.5-370T180-310v130Zm285-281Z',
      receipt_long: 'M222-80q-43.75 0-74.37-30.63Q117-141.25 117-185v-125h127v-570l59.8 60 59.8-60 59.8 60 59.8-60 59.8 60 60-60 60 60 60-60 60 60 60-60v695q0 43.75-30.62 74.37Q781.75-80 738-80H222Zm516-60q20 0 32.5-12.5T783-185v-595H304v470h389v125q0 20 12.5 32.5T738-140ZM357-622v-60h240v60H357Zm0 134v-60h240v60H357Zm333-134q-12 0-21-9t-9-21q0-12 9-21t21-9q12 0 21 9t9 21q0 12-9 21t-21 9Zm0 129q-12 0-21-9t-9-21q0-12 9-21t21-9q12 0 21 9t9 21q0 12-9 21t-21 9ZM221-140h412v-110H177v65q0 20 12.65 32.5T221-140Zm-44 0v-110 110Z',
      close: 'm256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z'
    };
    window.msym = function (name, size) {
      var d = window.MSYM[name];
      if (!d) return '';
      var s = size || 16;
      return '<svg class="msym" viewBox="0 -960 960 960" width="' + s + '" height="' + s +
        '" fill="currentColor" aria-hidden="true"><path d="' + d + '"/></svg>';
    };

    window.__reviewPlatform = function (src) {
      if (!src || src === 'Website' || src === 'Other' || /^coldd(\.dev)?$/i.test(src)) return '';
      return src === 'Creator Store' || src === 'Parcel' ? 'Roblox' : String(src);
    };
    var REVIEW_CRITICAL = /\b(however|but|although|though|unfortunately|sadly|wish|would be (nice|better|good)|could (be|use|have)|should (be|have)|needs? (to|more|a|some)|lacking|missing|excessive|overpriced|too (much|many|expensive|pricey|big|small|heavy|laggy)|hard to (use|edit|set ?up|install|understand|move)|(does|did|is|was)n'?t work|not work(ing)?|broken|bugg?y|bugs|glitch(y|es)?|crash(es|ed)?|disappoint\w*|refund|pls add|please add|plz add)\b/i;
    window.__reviewCritical = function (r) {
      if (r.stars > 0 && r.stars < 5) return true;
      if (r.recommended === false) return true;
      var t = String(r.text || '');
      return REVIEW_CRITICAL.test(t) || /жаль|но\s/i.test(t);
    };
    var STAR_WORDS = ['One', 'Two', 'Three', 'Four', 'Five'];
    window.__reviewText = function (r) {
      var t = String(r.text || '').trim();
      if (t) return t;
      var s = Math.round(Number(r.stars) || 0);
      return s >= 1 && s <= 5 ? STAR_WORDS[s - 1] + (s === 1 ? ' star' : ' stars') : '';
    };
    window.__reviewRatingHtml = function (r, starSvg) {
      if (r.stars > 0) {
        var h = '';
        for (var i = 0; i < 5; i++) h += i < r.stars ? starSvg : '<span class="off">' + starSvg + '</span>';
        return '<div class="stars" aria-label="' + r.stars + ' out of 5">' + h + '</div>';
      }
      if (r.recommended == null) return '';
      return '<div class="rv-thumb ' + (r.recommended ? 'up' : 'down') + '">' + window.msym(r.recommended ? 'thumb_up' : 'thumb_down', 15) +
        (r.recommended ? 'Recommends this' : 'Doesn\'t recommend this') + '</div>';
    };
    window.__reviewCardHtml = function (r, product) {
      function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      var star = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.1l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.16l-5.9 3.11 1.13-6.57L2.45 9.04l6.6-.96z"/></svg>';
      var initial = String(r.user || '?').trim().charAt(0).toUpperCase() || '?';
      var img = /^(https:\/\/|\/(?!\/))[^\s"'<>]+$/.test(String(r.avatar || '')) ? r.avatar : '';
      var av = img ? '<img class="ra" src="' + e(img) + '" alt="" width="38" height="38" loading="lazy" referrerpolicy="no-referrer" />' : '<span class="ra">' + e(initial) + '</span>';
      var sub = product ? '<a class="rv-prod" href="/product/' + encodeURIComponent(product.id) + '">' + e(product.title) + '</a>' : r.byline ? e(r.byline) : r.listingName ? e(r.listingName) : '';
      return '<article class="glass review reveal">' + window.__reviewRatingHtml(r, star) +
        '<p>' + e(window.__reviewText(r)) + '</p>' +
        '<div class="review-by">' + av + '<span class="rn">' + e(r.user) + (sub ? '<small>' + sub + '</small>' : '') + '</span></div></article>';
    };

    (function () {
      var overlay, titleEl, messageEl, inputWrap, inputEl, acceptBtn, cancelBtn;
      var resolveCurrent, previousFocus;
      function close(value) {
        if (!overlay || overlay.hidden) return;
        overlay.hidden = true;
        var done = resolveCurrent;
        resolveCurrent = null;
        if (previousFocus && previousFocus.focus) previousFocus.focus();
        previousFocus = null;
        if (done) done(value);
      }
      function mount() {
        if (overlay) return;
        overlay = document.createElement('div');
        overlay.className = 'confirm-overlay cold-dialog-overlay';
        overlay.hidden = true;
        overlay.innerHTML =
          '<section class="confirm-modal cold-dialog" role="dialog" aria-modal="true" aria-labelledby="coldDialogTitle">' +
            '<h3 id="coldDialogTitle" class="pay-title"></h3>' +
            '<p id="coldDialogMessage" class="pay-sub"></p>' +
            '<label id="coldDialogInputWrap" class="adm-field" hidden><span id="coldDialogInputLabel"></span><input id="coldDialogInput" class="adm-input" type="text" autocomplete="off" /></label>' +
            '<div class="confirm-actions"><button class="btn btn-tinted" type="button" id="coldDialogCancel">Cancel</button><button class="btn btn-primary" type="button" id="coldDialogAccept"></button></div>' +
          '</section>';
        document.body.appendChild(overlay);
        titleEl = overlay.querySelector('#coldDialogTitle');
        messageEl = overlay.querySelector('#coldDialogMessage');
        inputWrap = overlay.querySelector('#coldDialogInputWrap');
        inputEl = overlay.querySelector('#coldDialogInput');
        acceptBtn = overlay.querySelector('#coldDialogAccept');
        cancelBtn = overlay.querySelector('#coldDialogCancel');
        overlay.addEventListener('click', function (e) { if (e.target === overlay) close(null); });
        cancelBtn.addEventListener('click', function () { close(null); });
        acceptBtn.addEventListener('click', function () { close(inputWrap.hidden ? true : inputEl.value); });
        inputEl.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); close(inputEl.value); }
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && overlay && !overlay.hidden) close(null); });
      }
      function open(options) {
        mount();
        if (!overlay.hidden) close(null);
        previousFocus = document.activeElement;
        titleEl.textContent = options.title || 'Confirm action';
        messageEl.textContent = options.message || '';
        acceptBtn.textContent = options.acceptLabel || 'Continue';
        cancelBtn.hidden = options.type === 'alert';
        inputWrap.hidden = options.type !== 'prompt';
        inputEl.value = options.value == null ? '' : options.value;
        inputEl.placeholder = options.placeholder || '';
        var label = overlay.querySelector('#coldDialogInputLabel');
        if (label) label.textContent = options.inputLabel || '';
        overlay.hidden = false;
        setTimeout(function () { (options.type === 'prompt' ? inputEl : acceptBtn).focus(); }, 0);
        return new Promise(function (resolve) { resolveCurrent = resolve; });
      }
      window.coldDialog = {
        alert: function (message, options) {
          options = options || {}; options.type = 'alert'; options.message = message; options.acceptLabel = options.acceptLabel || 'Close';
          return open(options);
        },
        confirm: function (message, options) {
          options = options || {}; options.type = 'confirm'; options.message = message; options.acceptLabel = options.acceptLabel || 'Confirm';
          return open(options).then(function (value) { return value === true; });
        },
        prompt: function (message, value, options) {
          options = options || {}; options.type = 'prompt'; options.message = message; options.value = value; options.acceptLabel = options.acceptLabel || 'Save';
          return open(options);
        }
      };
    })();

    (function () {
      var gifts = null;
      window.__coldGiftOrders = function () {
        if (gifts) return gifts;
        if (!window.coldSupabase) return Promise.resolve([]);
        gifts = window.coldSupabase.auth.getSession().then(function (res) {
          if (!(res && res.data && res.data.session)) { gifts = null; return []; }
          return window.coldSupabase.rpc('my_gift_orders').then(function (r) {
            if (r.error || !Array.isArray(r.data)) { gifts = null; return []; }
            return r.data.map(function (o) { return Object.assign({}, o, { purchased_by_user_id: 'gift' }); });
          });
        }).catch(function () { gifts = null; return []; });
        return gifts;
      };
    })();

    (function () {
      var cache = null, pending = null;
      function load() {
        if (cache) return Promise.resolve(cache);
        if (pending) return pending;
        if (!window.coldSupabase) return Promise.resolve({});
        pending = window.coldSupabase.auth.getSession().then(function (res) {
          var session = res && res.data && res.data.session;
          if (!session) { cache = {}; return cache; }
          return Promise.all([
            window.coldSupabase
              .from('orders')
              .select('status, order_items(product_slug, licence)')
              .eq('user_id', session.user.id)
              .eq('status', 'paid'),
            window.__coldGiftOrders()
          ]).then(function (rs) {
              var owned = {};
              ((rs[0] && rs[0].data) || []).concat(rs[1].filter(function (o) { return o.status === 'paid'; })).forEach(function (o) {
                (o.order_items || []).forEach(function (i) {
                  owned[i.product_slug + (i.licence === 'resell' ? '--resell' : '')] = true;
                });
              });
              cache = owned;
              return cache;
            });
        });
        return pending;
      }
      window.__coldOwned = {
        load: load,
        has: function (slug, licence) { return !!(cache && cache[slug + (licence === 'resell' ? '--resell' : '')]); },
        ready: function () { return !!cache; }
      };
    })();

    window.__cardTitle = function (p) {
      var t = String(p.title == null ? '' : p.title).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
      return p.priceNum > 0 ? '<a href="/product/' + encodeURIComponent(p.id) + '" style="color:inherit;text-decoration:none">' + t + '</a>' : t;
    };
    window.__saleRate = function (p, s) {
      if (!(p.was > p.priceNum) || !(p.priceNum > 0)) return s.pct / 100;
      return Math.max(0, 1 - (1 - s.pct / 100) * p.was / p.priceNum);
    };
    window.__saleCartOff = function (lines, find) {
      var s = window.__saleEvent && window.__saleEvent();
      if (!s || !window.__saleCovers) return 0;
      var raw = lines.reduce(function (t, i) {
        var p = find(i.id);
        if (!window.__saleCovers(p, s)) return t;
        var resell = i.licence === 'resell' || /--resell$/.test(String(i.id));
        return t + i.price * i.qty * (resell ? s.pct / 100 : window.__saleRate(p, s));
      }, 0);
      return Math.round((raw + 1e-9) * 100) / 100;
    };
    window.__saleLineKeep = function (i) {
      var price = Number(i && i.price) || 0;
      if (!(price > 0) || i.addonOnly) return 1;
      var off = window.__saleCartOff([{ id: i.id, licence: i.licence, price: price, qty: 1 }], function (id) {
        var base = String(id).replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, '');
        return (window.__CATALOG || []).filter(function (c) { return c.id === base; })[0] || null;
      });
      return off > 0 ? Math.max(0, 1 - off / price) : 1;
    };
    window.__saleView = function (p) {
      var s = window.__saleEvent && window.__saleEvent();
      if (!s || !p || !(p.priceNum > 0) || !window.__saleCovers || !window.__saleCovers(p, s)) return null;
      var off = Math.round((p.priceNum * window.__saleRate(p, s) + 1e-9) * 100) / 100;
      var usd = Math.round((p.priceNum - off) * 100) / 100;
      if (!(off > 0) || !(usd > 0)) return null;
      var cut = p.was > p.priceNum;
      var rbx = !p.robuxDisabled && p.robuxPrice > 0 ? Math.round(p.robuxPrice * (1 - off / p.priceNum)) : null;
      return {
        usd: usd, was: cut ? p.was : p.priceNum, pct: s.pct,
        rbx: rbx, rbxWas: rbx == null ? null : (p.robuxWas > p.robuxPrice ? p.robuxWas : p.robuxPrice)
      };
    };

    (function () {
      function setText(el, txt) { if (el.textContent !== txt) el.textContent = txt; }
      function syncSale(card, p, v, robux) {
        var price = card.querySelector('.p-price-row .p-price');
        if (!price) return;
        var was = price.parentNode.querySelector('.p-was');
        if (!was) {
          was = document.createElement('span');
          was.className = 'p-was';
          price.parentNode.insertBefore(was, price);
        }
        var rbx = robux && v.rbx != null;
        [[price, v.usd, v.rbx], [was, v.was, v.rbxWas]].forEach(function (x) {
          if (x[0].getAttribute('data-usd') !== String(x[1])) x[0].setAttribute('data-usd', x[1]);
          if (x[0].style.display) x[0].style.display = '';
          setText(x[0], rbx ? 'R$ ' + Math.round(x[2]).toLocaleString('en-US')
            : (p.robuxDisabled && window.__fiat) ? window.__fiat(x[1]) : (window.__money ? window.__money(x[1]) : '$' + x[1].toFixed(2)));
        });
        var off = card.querySelector('.p-off');
        if (off) { if (off.style.display) off.style.display = ''; setText(off, '-' + v.pct + '%'); }
      }
      function sync(card, byId, robux) {
        if (card.classList.contains('bundle-tile') || card.getAttribute('data-lic-mode') === 'resell') return;
        var p = byId[card.getAttribute('data-id')];
        var sale = window.__saleView(p);
        if (sale) { syncSale(card, p, sale, robux); return; }
        var rbx = robux && p && !p.robuxDisabled && p.robuxPrice > 0 && p.priceNum > 0 ? p.robuxPrice : null;
        var price = card.querySelector('.p-price-row .p-price, .p-price');
        if (rbx != null && price) {
          var txt = 'R$ ' + Math.round(rbx).toLocaleString('en-US');
          if (price.textContent !== txt) price.textContent = txt;
        }
        var rwas = rbx != null && p.robuxWas > rbx ? p.robuxWas : null;
        var rpct = rwas != null ? Math.round((1 - rbx / rwas) * 100) : 0;
        var upct = p && p.was > p.priceNum ? Math.round((1 - p.priceNum / p.was) * 100) : 0;
        card.querySelectorAll('.p-was, .p-off').forEach(function (el) {
          var isWas = el.classList.contains('p-was');
          var hide = rbx == null || (rwas != null && (isWas || rpct === upct)) ? '' : 'none';
          if (el.style.display !== hide) el.style.display = hide;
          if (!isWas || rwas == null) return;
          if (el.getAttribute('data-usd') == null && p.was > 0) el.setAttribute('data-usd', p.was);
          var t = 'R$ ' + Math.round(rwas).toLocaleString('en-US');
          if (el.textContent !== t) el.textContent = t;
        });
      }
      window.__rbxPct = function (i) {
        if (!i) return 0;
        if (i.bundlePct > 0) return i.bundlePct;
        var id = String(i.id || '');
        if (i.licence === 'resell' || /--resell$/.test(id) || i.addonOnly) return 0;
        var slug = String(i.crossSellSlug || id).replace(/--(bundle|crosssell|addons)$/, '');
        var p = (window.__CATALOG || []).filter(function (c) { return c.id === slug; })[0];
        var price = Number(i.price) || 0;
        if (!p || !(p.priceNum > 0) || !(price > 0) || !(price < p.priceNum - 0.005)) return 0;
        return Math.round((1 - price / p.priceNum) * 100);
      };
      window.__rbxWas = function (id, licence) {
        var raw = String(id || '');
        if (licence === 'resell' || /--resell$/.test(raw)) return null;
        var p = (window.__CATALOG || []).filter(function (c) { return c.id === raw.replace(/--(bundle|crosssell)$/, ''); })[0];
        return p && !p.robuxDisabled && p.robuxWas > 0 ? p.robuxWas : null;
      };
      window.__syncRobuxCards = function (root) {
        var robux = !!(window.__currencyMode && window.__currencyMode() === 'robux');
        var byId = {};
        (window.__CATALOG || []).forEach(function (p) { byId[p.id] = p; });
        root = root || document;
        var cards = root.matches && root.matches('.product[data-id]') ? [root] : root.querySelectorAll('.product[data-id]');
        Array.prototype.forEach.call(cards, function (card) { sync(card, byId, robux); });
      };
      window.addEventListener('currencychange', function () { window.__syncRobuxCards(document); });
      var queued = [], pending = false;
      function flush() {
        pending = false;
        var list = queued; queued = [];
        list.forEach(function (card) { if (card.isConnected) window.__syncRobuxCards(card); });
      }
      if (window.MutationObserver) new MutationObserver(function (muts) {
        if (!(window.__currencyMode && window.__currencyMode() === 'robux') && !(window.__saleEvent && window.__saleEvent())) return;
        muts.forEach(function (m) {
          var t = m.target && m.target.nodeType === 1 ? m.target : null;
          var card = t && t.closest ? t.closest('.product[data-id]') : null;
          if (card) { if (queued.indexOf(card) < 0) queued.push(card); }
          else Array.prototype.forEach.call(m.addedNodes, function (n) {
            if (n.nodeType !== 1) return;
            if (n.matches && n.matches('.product[data-id]')) { if (queued.indexOf(n) < 0) queued.push(n); }
            else if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll('.product[data-id]'), function (c) { if (queued.indexOf(c) < 0) queued.push(c); });
          });
        });
        if (queued.length && !pending) { pending = true; (window.requestAnimationFrame || setTimeout)(flush); }
      }).observe(document.documentElement, { childList: true, subtree: true });
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { window.__syncRobuxCards(document); });
      else window.__syncRobuxCards(document);
    })();

    window.__resellInfo = (function () {
      var X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
      var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function css() {
        if (document.getElementById('rs-info-css')) return;
        var s = document.createElement('style');
        s.id = 'rs-info-css';
        s.textContent =
          '.rs-rules{margin:0 0 20px;padding:14px 16px;border-radius:12px;border:1px solid rgba(246,196,84,.34);background:var(--warn-tint);display:grid;gap:10px;font-size:14px;line-height:1.5;color:var(--fg-1)}' +
          '.rs-rules p{margin:0}.rs-rules b{color:var(--fg);font-weight:700}' +
          '.rs-rules a,.rs-foot a{color:var(--accent);font-weight:600;text-decoration:none}.rs-rules a:hover,.rs-foot a:hover{text-decoration:underline}' +
          '.rs-foot{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;margin:14px 0 0;font-size:12.5px;color:var(--fg-3)}' +
          '.reseller-modal .pay-sub b{color:var(--fg)}' +
          '.rs-done-acts{display:grid;gap:10px}.rs-done-acts .btn{width:100%;justify-content:center}' +
          '#acSellerLicenses .dr-main{flex:1 1 0;min-width:0}#acSellerLicenses .dr-title{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;white-space:normal}';
        document.head.appendChild(s);
      }
      function rules(where) {
        css();
        return '<div class="rs-rules"><p><b>Keep this up to date.</b> If you start selling on another platform, add it ' + where + '.</p>' +
          '<p><b>Read the full <a href="/resell-license" target="_blank" rel="noopener">Resell Licence Terms</a>.</b> If you break them, your licence can be revoked with no refund.</p></div>';
      }
      function names(titles) {
        var t = titles.map(function (x) { return '<b>' + esc(String(x).replace(/\s*\(Resell licen[cs]e\)\s*$/i, '')) + '</b>'; });
        if (t.length > 4) t = t.slice(0, 3).concat(['<b>' + (t.length - 3) + ' other products</b>']);
        return t.length > 1 ? t.slice(0, -1).join(', ') + ' or ' + t[t.length - 1] : t[0] || 'the product';
      }
      function places(wrap) {
        function rows() { return Array.prototype.slice.call(wrap.querySelectorAll('.rs-loc-row')); }
        function sync() { var r = rows(); r.forEach(function (x) { x.querySelector('.rs-loc-x').disabled = r.length <= 1; }); }
        function add(platform, url) {
          var row = document.createElement('div');
          row.className = 'rs-loc-row';
          row.innerHTML =
            '<input type="text" class="rs-input rs-loc-platform" autocomplete="off" aria-label="Platform or Discord server" placeholder="Platform or Discord server" />' +
            '<input type="url" class="rs-input rs-loc-url" autocomplete="off" aria-label="Store link or Discord invite" placeholder="Store link or Discord invite" />' +
            '<button type="button" class="rs-loc-x" aria-label="Remove location">' + X + '</button>';
          row.querySelector('.rs-loc-platform').value = platform || '';
          row.querySelector('.rs-loc-url').value = url || '';
          row.querySelector('.rs-loc-x').addEventListener('click', function () { if (rows().length <= 1) return; row.remove(); sync(); });
          wrap.appendChild(row);
          sync();
        }
        function read() {
          var out = { list: [], bad: false };
          rows().forEach(function (r) {
            var p = r.querySelector('.rs-loc-platform').value.trim(), u = r.querySelector('.rs-loc-url').value.trim();
            if (!p && !u) return;
            if (!p || !u) out.bad = true; else out.list.push({ platform: p, url: u });
          });
          return out;
        }
        function fill(list) {
          list = (list || []).filter(function (l) { return l && (l.platform || l.url); });
          wrap.innerHTML = '';
          if (list.length) list.forEach(function (l) { add(l.platform, l.url); });
          else { add(); add(); add(); }
        }
        return { add: add, read: read, fill: fill, rows: rows };
      }
      function check(f) {
        var email = f.email.value.trim(), p = f.places.read();
        if (!EMAIL.test(email)) { f.email.focus(); return { error: 'Enter your email.' }; }
        if (p.bad) return { error: 'Every selling location needs both a platform and a link.' };
        if (!p.list.length) return { error: 'Add at least one place you sell, with a link.' };
        return { payload: { email: email, discord: f.discord.value.trim() || null, contactType: 'email', contactValue: email, sellingLocations: p.list, notes: f.notes.value.trim() || null } };
      }
      function prefill(f, account, profile) {
        var a = account || {}, p = profile;
        if (!f.email.value) f.email.value = (p && p.email) || a.email || '';
        if (!f.discord.value) f.discord.value = (p && p.discord) || a.discord || '';
        if (p && !f.notes.value) f.notes.value = p.notes || '';
        var r = f.places.read();
        if (p && !r.list.length && !r.bad && (p.sellingLocations || []).length) f.places.fill(p.sellingLocations);
      }
      function done(many) {
        css();
        var ov = document.createElement('div');
        ov.className = 'pay-overlay';
        ov.id = 'rsDone';
        ov.innerHTML = '<div class="pay-modal glass reseller-modal" role="dialog" aria-modal="true" aria-labelledby="rsDoneTitle">' +
          '<h3 class="pay-title" id="rsDoneTitle" style="margin-bottom:18px;">' + (many ? 'Your resell licences are valid' : 'Your resell licence is valid') + '</h3>' +
          rules('to your <a href="/dashboard?panel=account&amp;tab=seller">seller profile</a>') +
          '<div class="rs-done-links">' +
            '<a class="rs-done-link" href="https://discord.gg/coldd" target="_blank" rel="noopener"><span>Support &amp; licence questions</span><span class="rs-done-sub">Ask in our Discord</span></a>' +
            '<a class="rs-done-link" href="mailto:support@coldd.dev"><span>Email us</span><span class="rs-done-sub">support@coldd.dev</span></a>' +
          '</div>' +
          '<div class="rs-done-acts"><a class="btn btn-primary" href="/resell-license" target="_blank" rel="noopener">Read the Resell Licence Terms</a>' +
          '<button class="btn btn-ghost" type="button" id="rsDoneClose">Done</button></div></div>';
        document.body.appendChild(ov);
        ov.querySelector('#rsDoneClose').addEventListener('click', function () { ov.remove(); });
      }
      function open(o) {
        css();
        var many = o.titles.length > 1, visible = false;
        var ov = document.createElement('div');
        ov.className = 'pay-overlay';
        ov.id = 'rsRequired';
        ov.hidden = true;
        ov.innerHTML = '<div class="pay-modal glass reseller-modal" role="dialog" aria-modal="true" aria-labelledby="rsReqTitle">' +
          '<h3 class="pay-title" id="rsReqTitle">' + (many ? 'Your resell licences aren’t valid yet' : 'Your resell licence isn’t valid yet') + '</h3>' +
          '<p class="pay-sub">' + (many ? 'They are' : 'It is') + ' not valid until you give us your contact information. Until then you may not sell ' + names(o.titles) + '.</p>' +
          rules('to your seller profile in your dashboard') +
          '<form id="rsReqForm">' +
            '<div class="rs-field"><label for="rsReqEmail">Email <span class="rs-req-tag">Required</span></label>' +
              '<input maxlength="200" id="rsReqEmail" type="email" class="rs-input" required autocomplete="email" placeholder="you@example.com" /></div>' +
            '<div class="rs-field"><label for="rsReqDiscord">Discord username <span class="rs-opt">(optional)</span></label>' +
              '<input maxlength="100" id="rsReqDiscord" type="text" class="rs-input" autocomplete="off" placeholder="Your Discord username" /></div>' +
            '<div class="rs-field"><label>Where will you be selling? <span class="rs-req-tag">Required</span></label><div id="rsReqPlaces"></div>' +
              '<button type="button" class="btn btn-tinted rs-add-loc" id="rsReqAdd">+ Add another location</button></div>' +
            '<div class="rs-field"><label for="rsReqNotes">Anything else we should know? <span class="rs-opt">(optional)</span></label>' +
              '<textarea maxlength="2000" id="rsReqNotes" placeholder="Your store name, other names you or your store go by or anything else you think we should know"></textarea></div>' +
            '<p class="rs-msg" id="rsReqMsg" role="alert"></p>' +
            '<button class="btn btn-primary rs-submit" type="submit" id="rsReqSubmit">' + (many ? 'Activate my licences' : 'Activate my licence') + '</button>' +
            '<div class="rs-foot"><a href="/contact" target="_blank" rel="noopener">Can’t give us this?</a>' + (o.onSettings ? '<a href="/dashboard?panel=account" id="rsReqSettings">Account settings</a>' : '') + '</div>' +
          '</form></div>';
        document.body.appendChild(ov);
        var $ = function (id) { return ov.querySelector('#' + id); };
        var f = { email: $('rsReqEmail'), discord: $('rsReqDiscord'), notes: $('rsReqNotes'), places: places($('rsReqPlaces')) };
        var btn = $('rsReqSubmit'), msg = $('rsReqMsg'), label = btn.textContent;
        f.places.fill();
        $('rsReqAdd').addEventListener('click', function () { f.places.add(); });
        function onKey(e) {
          if (!visible) return;
          if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopImmediatePropagation(); return; }
          if (e.key !== 'Tab') return;
          var els = Array.prototype.filter.call(ov.querySelectorAll('a[href],button,input,textarea'), function (x) { return !x.disabled && x.offsetParent !== null; });
          var first = els[0], last = els[els.length - 1], at = document.activeElement;
          if (!ov.contains(at) || (e.shiftKey ? at === first : at === last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
        }
        function onLeave(e) { if (visible && o.guard) { e.preventDefault(); e.returnValue = ''; } }
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('beforeunload', onLeave);
        function show(on) {
          if (on === visible) return;
          visible = on;
          ov.hidden = !on;
          document.body.style.overflow = on ? 'hidden' : '';
          if (on) setTimeout(function () { if (visible) (f.email.value ? ov.querySelector('.rs-loc-platform') : f.email).focus({ preventScroll: true }); }, 60);
        }
        function close() {
          show(false);
          document.removeEventListener('keydown', onKey, true);
          window.removeEventListener('beforeunload', onLeave);
          ov.remove();
        }
        if (o.onSettings) $('rsReqSettings').addEventListener('click', function (e) { e.preventDefault(); o.onSettings(); });
        $('rsReqForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var c = check(f);
          msg.textContent = c.error || '';
          if (c.error || btn.disabled) return;
          btn.disabled = true;
          btn.textContent = 'Saving…';
          o.send(c.payload).then(function () { close(); done(many); if (o.onDone) o.onDone(); }, function (err) {
            btn.disabled = false;
            btn.textContent = label;
            msg.textContent = (err && err.message) || 'Could not save, please try again.';
          });
        });
        return { show: show, close: close, prefill: function (a, p) { prefill(f, a, p); } };
      }
      return { open: open, places: places, check: check, prefill: prefill, rules: rules };
    })();

    window.__coldToast = (function () {
      var box = null;
      var TICK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';
      var DOWN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
      function ensure() {
        if (box && box.isConnected) return box;
        if (!document.getElementById('cold-toast-css')) {
          var css = document.createElement('style');
          css.id = 'cold-toast-css';
          css.textContent =
            '.cold-toasts{position:fixed;top:calc(env(safe-area-inset-top,0px) + 84px);right:16px;z-index:10001;display:flex;flex-direction:column;align-items:flex-end;gap:10px;pointer-events:none}' +
            '.cold-toast{position:relative;overflow:hidden;display:flex;align-items:center;gap:12px;width:max-content;max-width:min(360px,calc(100vw - 32px));padding:12px 18px 12px 12px;border-radius:14px;' +
            'background:var(--bg-2,#191b21);border:1px solid var(--hairline,rgba(255,255,255,.09));box-shadow:0 18px 40px -16px rgba(0,0,0,.65);color:var(--fg,#f4f6f9);' +
            'transform:translateX(24px);opacity:0;transition:transform .34s cubic-bezier(.2,.8,.2,1),opacity .26s ease}' +
            '.cold-toast.in{transform:none;opacity:1}' +
            '.cold-toast.out{transform:translateX(24px);opacity:0}' +
            '.cold-toast-ic{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:rgba(34,197,94,.14);color:#22c55e}' +
            '.cold-toast.is-info .cold-toast-ic{background:rgba(255,255,255,.08);color:var(--fg,#f4f6f9)}' +
            '.cold-toast-txt{min-width:0}' +
            '.cold-toast-t{font-size:14px;font-weight:700;line-height:1.3}' +
            '.cold-toast-d{font-size:12.5px;color:var(--fg-3,#8b93a1);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:290px}' +
            '.cold-toast-bar{position:absolute;left:0;bottom:0;height:2px;width:100%;background:#22c55e;opacity:.55;transform-origin:left;animation:coldToastBar linear forwards}' +
            '.cold-toast.is-info .cold-toast-bar{background:var(--fg-3,#8b93a1)}' +
            '@keyframes coldToastBar{from{transform:scaleX(1)}to{transform:scaleX(0)}}' +
            '@media (max-width:600px){.cold-toasts{top:calc(env(safe-area-inset-top,0px) + 72px);right:12px;left:12px;align-items:stretch}.cold-toast{width:auto;max-width:none}}' +
            '@media (prefers-reduced-motion:reduce){.cold-toast,.cold-toast.out{transform:none;transition:opacity .2s}.cold-toast-bar{display:none}}';
          document.head.appendChild(css);
        }
        box = document.createElement('div');
        box.className = 'cold-toasts';
        box.setAttribute('role', 'status');
        box.setAttribute('aria-live', 'polite');
        document.body.appendChild(box);
        return box;
      }
      return function (title, detail, ms, kind) {
        ms = ms || 4500;
        var t = document.createElement('div');
        t.className = 'cold-toast' + (kind === 'info' ? ' is-info' : '');
        t.innerHTML = '<span class="cold-toast-ic">' + (kind === 'info' ? DOWN : TICK) + '</span><div class="cold-toast-txt"><div class="cold-toast-t"></div><div class="cold-toast-d"></div></div><span class="cold-toast-bar"></span>';
        t.querySelector('.cold-toast-t').textContent = title;
        var d = t.querySelector('.cold-toast-d');
        if (detail) { d.textContent = detail; d.title = detail; } else d.remove();
        t.querySelector('.cold-toast-bar').style.animationDuration = ms + 'ms';
        ensure().appendChild(t);
        requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('in'); }); });
        setTimeout(function () {
          t.classList.add('out');
          setTimeout(function () { t.remove(); if (box && !box.children.length) { box.remove(); box = null; } }, 360);
        }, ms);
      };
    })();

    (function () {
      var STREAM_MAX_BYTES = 150 * 1024 * 1024;
      var UA = navigator.userAgent || '';
      var IOS = /iPad|iPhone|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
      function holdPage(e) { e.preventDefault(); e.returnValue = ''; }
      function confirmReceived(log, bytes) {
        try { window.coldSupabase.functions.invoke('get-download-url', { body: { action: 'received', log: log, bytes: bytes } }).then(null, function () {}); } catch (e) {}
      }
      function readFile(res, size, onProgress) {
        if (!res.body || !res.body.getReader) return res.blob();
        var reader = res.body.getReader(), parts = [], got = 0, began = Date.now(), last = -1;
        function next() {
          return reader.read().then(function (r) {
            if (r.done) return new Blob(parts, { type: 'application/octet-stream' });
            parts.push(r.value); got += r.value.length;
            var pct = size ? Math.min(99, Math.floor(got / size * 100)) : -1;
            if (onProgress && pct > last && Date.now() - began > 600) { last = pct; onProgress(pct); }
            return next();
          });
        }
        return next();
      }
      var browserQueue = Promise.resolve(), startedAt = 0, GAP = IOS ? 8000 : 2500;
      function clearToStart(name) {
        var opened = startedAt, left = opened + GAP - Date.now();
        if (left <= 0) return null;
        window.__coldToast('Waiting for the last download', name || '', Math.min(left, 4500), 'info');
        return new Promise(function (go) {
          var timer;
          function done() { clearTimeout(timer); document.removeEventListener('touchstart', early, true); go(); }
          function early() { if (Date.now() - opened > 2500) done(); }
          document.addEventListener('touchstart', early, true);
          timer = setTimeout(done, left);
        });
      }
      function startInBrowser(url, name) {
        startedAt = Date.now();
        window.removeEventListener('beforeunload', holdPage);
        var a = document.createElement('a');
        a.href = url; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); a.remove();
        if (window.__coldVeil) { window.__coldVeil.hide(); setTimeout(window.__coldVeil.hide, 0); }
        window.__coldToast('Download started', name ? name + ' is saving in your browser.' : 'Your browser is saving the file.', 4500, 'info');
      }
      function viaBrowser(url, name) {
        browserQueue = browserQueue.then(function () { return clearToStart(name); }).then(function () { startInBrowser(url, name); });
        return browserQueue;
      }
      window.__coldDownload = function (url, filename, onProgress) {
        var host = '', log = '', size = 0;
        try {
          var u = new URL(url, location.href);
          host = u.hostname;
          if (host === 'cdn.coldd.dev' && u.pathname === '/dl.php') log = u.searchParams.get('log') || '';
        } catch (e) {}
        var name = filename || '';
        var scriptable = !IOS && (/\.supabase\.co$/.test(host) || !!log);
        if (!scriptable) return viaBrowser(url, name);
        var ctrl = window.AbortController ? new AbortController() : null;
        window.addEventListener('beforeunload', holdPage);
        return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (res) {
          if (!res.ok) throw new Error('Download failed.');
          size = Number(res.headers.get('x-file-size') || res.headers.get('content-length')) || 0;
          if (size > STREAM_MAX_BYTES) { if (ctrl) ctrl.abort(); throw new Error('Too big to fetch.'); }
          return readFile(res, size, onProgress);
        }).then(function (blob) {
          window.removeEventListener('beforeunload', holdPage);
          if (!blob.size || (size && blob.size !== size)) throw new Error('Incomplete.');
          return blob;
        }, function (err) {
          window.removeEventListener('beforeunload', holdPage);
          throw err;
        }).then(function (blob) {
          var objectUrl = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = objectUrl; a.download = name;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 4000);
          window.__coldToast('Download complete', name || 'Your file is saved.');
          if (log) confirmReceived(log, blob.size);
        }, function (err) {
          if (err && err.message === 'Download failed.') throw err;
          return viaBrowser(url, name);
        });
      };
    })();

    (function () {
      if (document.getElementById('cart-fab-hover-css')) return;
      var css = document.createElement('style');
      css.id = 'cart-fab-hover-css';
      css.textContent = '@media (min-width:1101px){' +
        '.cart-fab:hover{background:transparent}' +
        '.cart-fab::before{content:"";position:absolute;top:0;bottom:0;left:14px;right:4px;border-radius:10px;background:rgba(255,255,255,.06);opacity:0;transition:opacity .2s cubic-bezier(.2,.8,.2,1);pointer-events:none}' +
        '.cart-fab:hover::before,.cart-fab:focus-visible::before{opacity:1}' +
        '.cart-fab-total{position:relative}}';
      document.head.appendChild(css);
    })();

    (function () {
      var KEY = 'coldd_wish_v1';
      var HEART = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>';
      function read() { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { return []; } }
      function write(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }
      var css = document.createElement('style');
      css.id = 'p-wish-css';
      css.textContent =
        '.p-sale-ribbon,.product.owned .p-sale-ribbon{top:10px;right:auto;left:10px}' +
        '.p-wish{position:absolute;top:10px;right:10px;z-index:2;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;' +
        'border:1px solid rgba(255,255,255,.14);background:rgba(14,15,19,.62);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
        'color:#f4f6f9;cursor:pointer;padding:0;transition:transform .16s cubic-bezier(.2,.8,.2,1),background-color .16s,border-color .16s}' +
        '.p-wish svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:fill .16s,stroke .16s}' +
        '.p-wish:hover{background:rgba(14,15,19,.8);border-color:rgba(255,255,255,.26)}' +
        '.p-wish:active{transform:scale(.9)}' +
        '.p-wish:focus-visible{outline:2px solid var(--accent,#ff4d44);outline-offset:2px}' +
        '.p-wish.on svg{fill:var(--accent,#ff4d44);stroke:var(--accent,#ff4d44)}' +
        '.p-wish.pop{animation:pWishPop .32s cubic-bezier(.2,.8,.2,1)}' +
        '@keyframes pWishPop{0%{transform:scale(1)}40%{transform:scale(1.22)}100%{transform:scale(1)}}' +
        '.product.owned .p-wish,.product[data-free="yes"] .p-wish{display:none}' +
        '@media (prefers-reduced-motion:reduce){.p-wish,.p-wish svg{transition:none}.p-wish.pop{animation:none}}';
      document.head.appendChild(css);

      function paint(btn, on) {
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.setAttribute('aria-label', on ? 'Remove from wishlist' : 'Add to wishlist');
        btn.title = on ? 'In your wishlist' : 'Add to wishlist';
      }
      function add(card, list) {
        if (card.classList.contains('bundle-tile')) return;
        var thumb = card.querySelector('.p-thumb');
        if (!thumb) return;
        var btn = thumb.querySelector('.p-wish');
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'p-wish'; btn.innerHTML = HEART;
          thumb.appendChild(btn);
        }
        var on = list.indexOf(card.getAttribute('data-id')) >= 0;
        if (btn.classList.contains('on') !== on || !btn.hasAttribute('aria-pressed')) paint(btn, on);
      }
      function scan(root) {
        var list = read();
        var cards = root.matches && root.matches('.product[data-id]') ? [root] : (root.querySelectorAll ? root.querySelectorAll('.product[data-id]') : []);
        Array.prototype.forEach.call(cards, function (c) { add(c, list); });
      }
      window.__wishPaint = function () { scan(document); };
      document.addEventListener('click', function (e) {
        var btn = e.target.closest && e.target.closest('.p-wish');
        if (!btn) return;
        e.preventDefault(); e.stopPropagation();
        var card = btn.closest('.product[data-id]');
        var id = card && card.getAttribute('data-id');
        if (!id) return;
        var list = read(), i = list.indexOf(id), adding = i < 0;
        if (adding) list.push(id); else list.splice(i, 1);
        write(list);
        btn.classList.remove('pop'); void btn.offsetWidth; if (adding) btn.classList.add('pop');
        scan(document);
        if (window.__wishSync) window.__wishSync(id, adding);
        if (adding && window.__interest && window.__interest.forProduct) {
          var ip = window.__interest.forProduct(id); if (ip) window.__interest.record(ip.cat, ip.title, 2, id);
        }
        try { window.dispatchEvent(new CustomEvent('coldd:wish-changed', { detail: { id: id, on: adding } })); } catch (err) {}
      }, true);
      window.addEventListener('storage', function (e) { if (e.key === KEY) scan(document); });
      window.addEventListener('coldd:wish-changed', function () { scan(document); });
      var queued = false;
      if (window.MutationObserver) new MutationObserver(function (muts) {
        if (queued) return;
        for (var m = 0; m < muts.length; m++) {
          for (var n = 0; n < muts[m].addedNodes.length; n++) {
            var node = muts[m].addedNodes[n];
            if (node.nodeType === 1 && (node.matches('.product[data-id], .p-thumb') || node.querySelector('.product[data-id]'))) {
              queued = true;
              (window.requestAnimationFrame || setTimeout)(function () { queued = false; scan(document); });
              return;
            }
          }
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { scan(document); });
      else scan(document);
    })();

    (function () {
      window.__wishSync = function (slug, added) {
        if (!window.coldSupabase) return;
        window.coldSupabase.auth.getSession().then(function (res) {
          var session = res && res.data && res.data.session;
          if (!session) return;
          return window.coldSupabase.from('products').select('id').eq('slug', slug).maybeSingle().then(function (r) {
            var productId = r && r.data && r.data.id;
            if (!productId) return;
            if (added) {
              return window.coldSupabase.from('wishlist_items').upsert({ user_id: session.user.id, product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
            }
            return window.coldSupabase.from('wishlist_items').delete().eq('user_id', session.user.id).eq('product_id', productId);
          });
        }).catch(function () {});
      };
    })();

    (function () {
      var form = document.getElementById('contactForm');
      if (!form) return;
      var submitBtn = document.getElementById('ctSubmit');
      var msgEl = document.getElementById('ctMsg');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var label = submitBtn.querySelector('.btn-label'), spinner = submitBtn.querySelector('.btn-spinner');
        var payload = {
          name: document.getElementById('ctName').value.trim(),
          email: document.getElementById('ctEmail').value.trim(),
          reason: document.getElementById('ctReason').value,
          message: document.getElementById('ctMessage').value.trim()
        };
        if (msgEl) { msgEl.textContent = ''; msgEl.className = 'auth-msg'; }
        submitBtn.disabled = true; if (label) label.hidden = true; if (spinner) spinner.hidden = false;
        window.coldSupabase.functions.invoke('send-contact-message', { body: payload })
          .then(function (res) {
            var data = res && res.data;
            if (!data || !data.ok) {
              if (msgEl) { msgEl.textContent = (data && data.error) || 'Could not send your message. Please try again.'; msgEl.className = 'auth-msg show'; }
              return;
            }
            form.reset();
            if (msgEl) { msgEl.textContent = "Thanks - we've got your message and will get back to you soon."; msgEl.className = 'auth-msg ok show'; }
          })
          .catch(function () {
            if (msgEl) { msgEl.textContent = 'Could not send your message. Please try again.'; msgEl.className = 'auth-msg show'; }
          })
          .then(function () {
            submitBtn.disabled = false; if (label) label.hidden = false; if (spinner) spinner.hidden = true;
          });
      });
    })();

    (function () {
      var SEEN_KEY = 'coldd_mkt_popup_seen';
      var CODE_KEY = 'coldd_mkt_popup_code';
      var MIN_KEY = 'coldd_mkt_popup_min';
      var SNOOZE_DAYS = 30;
      var SHOW_DELAY_MS = 20000;

      if (/^\/(checkout|dashboard|admin|signin|signup|forgot|reset|lock|claim|parcel)(\/|$)/.test(location.pathname)) return;

      var minimized = false;
      try {
        if (localStorage.getItem(CODE_KEY)) return;
        minimized = localStorage.getItem(MIN_KEY) === '1';
        var seenAt = parseInt(localStorage.getItem(SEEN_KEY) || '0', 10);
        if (seenAt && (Date.now() - seenAt) / 86400000 < SNOOZE_DAYS) return;
      } catch (e) {}

      function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
      function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
      function markSeen() { lsSet(SEEN_KEY, String(Date.now())); lsDel(MIN_KEY); }

      var tabEl = null;
      function showTab() {
        lsSet(MIN_KEY, '1');
        if (tabEl) return;
        tabEl = document.createElement('button');
        tabEl.type = 'button';
        tabEl.className = 'mkt-claim-tab';
        tabEl.textContent = 'Claim discount now';
        tabEl.addEventListener('click', function () { hideTab(false); buildPopup(); });
        document.body.appendChild(tabEl);
      }
      function hideTab(clearFlag) {
        if (tabEl) { tabEl.remove(); tabEl = null; }
        if (clearFlag) lsDel(MIN_KEY);
      }

      function buildPopup() {
        if (!document.getElementById('mkt-verify-css')) {
          var vcss = document.createElement('style');
          vcss.id = 'mkt-verify-css';
          vcss.textContent =
            '.mkt-popup-form[hidden]{display:none}' +
            '.mkt-popup-modal .mkt-popup-sent{font-size:14px;color:var(--fg-2);line-height:1.55;margin:0 0 4px}' +
            '.mkt-popup-modal .mkt-popup-sent strong{color:var(--fg);font-weight:700;word-break:break-all}' +
            '#mktPopupCode{letter-spacing:.3em;font-variant-numeric:tabular-nums;font-weight:700}' +
            '#mktPopupCode::placeholder{letter-spacing:normal;font-weight:400}' +
            '.mkt-popup-modal .mkt-popup-links{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:4px 0 0;font-size:13px;color:var(--fg-3)}' +
            '.mkt-popup-link{background:none;border:0;padding:0;font:inherit;font-weight:600;color:var(--fg-2);cursor:pointer;text-decoration:underline;text-underline-offset:3px}' +
            '.mkt-popup-link:hover{color:var(--fg)}' +
            '.mkt-popup-modal .mkt-popup-msg.note{color:var(--fg-2)}';
          document.head.appendChild(vcss);
        }
        var overlay = document.createElement('div');
        overlay.className = 'confirm-overlay';
        overlay.innerHTML =
          '<div class="confirm-modal mkt-popup-modal">' +
          '<h3 class="mkt-popup-title">First order? Take <span class="mkt-popup-pct">10% off</span>.</h3>' +
          '<p class="mkt-popup-sub">Get new products and sale events first, plus a one-time code waiting in your inbox the second you sign up.</p>' +
          '<form class="mkt-popup-form" id="mktPopupForm">' +
          '<div class="mkt-popup-field">' +
          '<input type="email" id="mktPopupEmail" placeholder="you@example.com" aria-label="Email address" required />' +
          '<button class="btn btn-primary" type="submit"><span class="btn-label">Get my discount</span><span class="btn-spinner" hidden></span></button>' +
          '</div>' +
          '</form>' +
          '<form class="mkt-popup-form" id="mktPopupVerify" hidden>' +
          '<p class="mkt-popup-sent">We sent a 6-digit code to <strong id="mktPopupSentTo"></strong>. Enter it to get your 10% code.</p>' +
          '<div class="mkt-popup-field">' +
          '<input type="text" id="mktPopupCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" aria-label="Verification code" required />' +
          '<button class="btn btn-primary" type="submit"><span class="btn-label">Verify</span><span class="btn-spinner" hidden></span></button>' +
          '</div>' +
          '<p class="mkt-popup-links"><button type="button" class="mkt-popup-link" id="mktPopupResend">Send a new code</button><span aria-hidden="true">·</span><button type="button" class="mkt-popup-link" id="mktPopupChange">Use a different email</button></p>' +
          '</form>' +
          '<p class="mkt-popup-msg" id="mktPopupMsg"></p>' +
          '<p class="mkt-popup-fine">By continuing you agree to receive marketing emails from coldd. No spam, unsubscribe any time.</p>' +
          '<button class="mkt-popup-no" type="button" id="mktPopupNo">I don\'t want a discount</button>' +
          '</div>';
        document.body.appendChild(overlay);

        try {
          var knownProfile = window.coldAuth && window.coldAuth.getProfile && window.coldAuth.getProfile();
          var knownEmail = knownProfile && knownProfile.email;
          if (knownEmail && !/@roblox\.coldd\.internal$/i.test(knownEmail)) {
            overlay.querySelector('#mktPopupEmail').value = knownEmail;
          }
        } catch (e) {}

        function minimize() { overlay.remove(); showTab(); }
        function decline() { overlay.remove(); hideTab(false); markSeen(); }
        overlay.addEventListener('click', function (e) { if (e.target === overlay) minimize(); });
        overlay.querySelector('#mktPopupNo').addEventListener('click', decline);

        var form = overlay.querySelector('#mktPopupForm');
        var verifyForm = overlay.querySelector('#mktPopupVerify');
        var codeInput = overlay.querySelector('#mktPopupCode');
        var msgEl = overlay.querySelector('#mktPopupMsg');
        var pendingEmail = '';
        function say(text, ok) { msgEl.className = 'mkt-popup-msg' + (ok ? ' note' : ' err'); msgEl.textContent = text || ''; }
        function busy(b, on) { var sp = b && b.querySelector('.btn-spinner'); if (b) b.disabled = on; if (sp) sp.hidden = !on; }
        function ask(body) {
          return window.coldSupabase.functions.invoke('marketing-signup', { body: body }).then(function (res) {
            if (res && res.data) return res.data;
            var ctx = res && res.error && res.error.context;
            if (ctx && typeof ctx.json === 'function') return ctx.json().catch(function () { return {}; });
            return {};
          });
        }
        function showCode(code) {
          lsSet(CODE_KEY, code);
          hideTab(true);
          form.hidden = true; verifyForm.hidden = true;
          var no = overlay.querySelector('#mktPopupNo'); if (no) no.hidden = true;
          msgEl.className = 'mkt-popup-msg ok';
          msgEl.innerHTML = '<span class="mkt-popup-code"></span>Use this at checkout - we\'ve emailed it to you and saved it to this browser.';
          msgEl.querySelector('.mkt-popup-code').textContent = code;
        }
        function showVerify(email) {
          pendingEmail = email;
          form.hidden = true; verifyForm.hidden = false;
          overlay.querySelector('#mktPopupSentTo').textContent = email;
          codeInput.value = ''; say('');
          setTimeout(function () { codeInput.focus(); }, 30);
        }
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var email = overlay.querySelector('#mktPopupEmail').value.trim();
          if (!email || !window.coldSupabase) return;
          var btn = form.querySelector('button[type="submit"]');
          busy(btn, true); say('');
          ask({ email: email, source: 'popup' }).then(function (data) {
            busy(btn, false);
            if (data && data.ok && data.code) { showCode(data.code); return; }
            if (data && data.needsCode && (data.ok || /wait/i.test(data.error || ''))) { showVerify(email); if (!data.ok) say(data.error); return; }
            say((data && data.error) || 'Could not send a code. Please try again.');
          }).catch(function () { busy(btn, false); say('Could not send a code. Please try again.'); });
        });
        codeInput.addEventListener('input', function () { codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 6); });
        verifyForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var typed = codeInput.value.replace(/\D/g, '');
          if (typed.length !== 6) { say('Enter the 6-digit code from the email.'); return; }
          var btn = verifyForm.querySelector('button[type="submit"]');
          busy(btn, true); say('');
          ask({ email: pendingEmail, source: 'popup', verifyCode: typed }).then(function (data) {
            busy(btn, false);
            if (data && data.ok && data.code) { showCode(data.code); return; }
            say((data && data.error) || 'Could not check that code. Please try again.');
          }).catch(function () { busy(btn, false); say('Could not check that code. Please try again.'); });
        });
        overlay.querySelector('#mktPopupResend').addEventListener('click', function () {
          say('');
          ask({ email: pendingEmail, source: 'popup' }).then(function (data) {
            if (data && data.ok && data.code) { showCode(data.code); return; }
            if (data && data.ok) { codeInput.value = ''; say('A new code is on its way.', true); return; }
            say((data && data.error) || 'Could not send a new code. Please try again.');
          }).catch(function () { say('Could not send a new code. Please try again.'); });
        });
        overlay.querySelector('#mktPopupChange').addEventListener('click', function () {
          verifyForm.hidden = true; form.hidden = false; say('');
          overlay.querySelector('#mktPopupEmail').focus();
        });
      }

      if (minimized) { showTab(); return; }

      var popupTriggered = false;
      function maybeShowPopup() {
        if (popupTriggered) return;
        popupTriggered = true;
        if (window.coldSupabase) {
          window.coldSupabase.auth.getSession().then(function (res) {
            var session = res && res.data && res.data.session;
            if (!session) { buildPopup(); return; }
            window.coldSupabase.from('profiles').select('notification_prefs').eq('id', session.user.id).maybeSingle().then(function (r) {
              var already = r && r.data && r.data.notification_prefs && r.data.notification_prefs.promotions;
              if (already) { markSeen(); return; }
              buildPopup();
            }).catch(function () { buildPopup(); });
          }).catch(function () { buildPopup(); });
        } else {
          buildPopup();
        }
      }

      setTimeout(maybeShowPopup, SHOW_DELAY_MS);

      document.addEventListener('mouseout', function (e) {
        if (popupTriggered) return;
        if (e.relatedTarget || e.toElement) return;
        if ((e.clientY || 0) > 8) return;
        maybeShowPopup();
      });
    })();

    (function () {
      var KEY = 'coldd_theme';
      var wrap = document.getElementById('themeSwitch');
      if (!wrap) return;
      var opts = wrap.querySelectorAll('.theme-opt');
      var mq = window.matchMedia('(prefers-color-scheme: light)');

      function apply(mode) {
        var light = mode === 'light' || (mode === 'system' && mq.matches);
        if (light) document.documentElement.setAttribute('data-theme', 'light');
        else document.documentElement.removeAttribute('data-theme');
      }
      function setActive(mode) {
        opts.forEach(function (btn) {
          var on = btn.getAttribute('data-theme-choice') === mode;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-checked', on ? 'true' : 'false');
        });
      }

      var stored = null;
      try { stored = localStorage.getItem(KEY); } catch (e) {}
      var mode = stored === 'light' || stored === 'system' ? stored : 'dark';
      setActive(mode);

      opts.forEach(function (btn) {
        btn.addEventListener('click', function () {
          mode = btn.getAttribute('data-theme-choice');
          setActive(mode);
          apply(mode);
          try {
            if (mode === 'dark') localStorage.removeItem(KEY);
            else localStorage.setItem(KEY, mode);
          } catch (e) {}
        });
      });

      mq.addEventListener('change', function () {
        if (mode === 'system') apply('system');
      });
    })();

    (function () {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'back-to-top';
      btn.setAttribute('aria-label', 'Back to top');
      btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
      document.body.appendChild(btn);

      var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var visible = false;
      function onScroll() {
        var show = window.scrollY > 600;
        if (show === visible) return;
        visible = show;
        btn.classList.toggle('show', show);
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      btn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    })();


    (function () {
      const bar = document.getElementById('announce');
      if (!bar) return;
      var DISMISS_KEY = 'coldd_ann_dismissed';
      function hide() { document.documentElement.setAttribute('data-ann', 'off'); window.dispatchEvent(new Event('resize')); }
      const x = document.getElementById('announceX');
      if (x) x.addEventListener('click', function () {
        var sale = window.__ACTIVE_SALE;
        if (sale && sale.id) { try { sessionStorage.setItem(DISMISS_KEY, sale.id); } catch (e) {} }
        hide();
      });

      const sale = window.__ACTIVE_SALE;
      if (!sale) { hide(); return; }
      var dismissed = null;
      try { dismissed = sessionStorage.getItem(DISMISS_KEY); } catch (e) {}
      if (sale.id && dismissed === sale.id) { hide(); return; }
      const msg = bar.querySelector('.announce-msg');
      if (msg) {
        const link = msg.querySelector('.announce-link');
        const linkHtml = link ? link.outerHTML : '';
        const escText = String(sale.message || sale.title || '').replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
        var endsIn = '';
        if (sale.endDate) {
          var end = new Date(sale.endDate + 'T23:59:59');
          var days = Math.ceil((end - Date.now()) / 86400000);
          if (days === 1) endsIn = ' <span class="announce-ends">Ends today</span>';
          else if (days === 2) endsIn = ' <span class="announce-ends">Ends tomorrow</span>';
          else if (days > 2) endsIn = ' <span class="announce-ends">' + days + ' days left</span>';
        }
        msg.innerHTML = escText + endsIn + ' ' + linkHtml;
      }
      document.documentElement.setAttribute('data-ann', 'on');
      window.dispatchEvent(new Event('resize'));
    })();

    const nav = document.getElementById('nav');
    const backdrop = document.querySelector('.backdrop');
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let winH = window.innerHeight;
    function measure() { winH = window.innerHeight; render(); }
    let ticking = false;
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(render); } }
    function render() {
      ticking = false;
      nav.classList.toggle('scrolled', window.scrollY > 12);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    measure();

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const els = document.querySelectorAll('.reveal');
    window.__scanReveal = function (root) {
      var scope = root || document;
      var found = scope.querySelectorAll('.reveal');
      if (reduce || !('IntersectionObserver' in window)) {
        found.forEach(e => e.classList.add('in'));
      } else if (window.__revealIo) {
        found.forEach(e => window.__revealIo.observe(e));
      }
    };
    if (reduce || !('IntersectionObserver' in window)) {
      els.forEach(e => e.classList.add('in'));
    } else {
      const io = new IntersectionObserver((en) => en.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      }), { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
      window.__revealIo = io;
      els.forEach(e => io.observe(e));
    }

    (function () {
      var nums = document.querySelectorAll('.as-num[data-count]');
      if (!nums.length) return;
      function paint(el, val) {
        var n = Math.round(val);
        var text = el.hasAttribute('data-plain') ? String(n) : n.toLocaleString('en-US');
        el.textContent = text + (el.getAttribute('data-suffix') || '');
      }
      function run(el) {
        var target = parseFloat(el.getAttribute('data-count')) || 0;
        if (reduce) { paint(el, target); return; }
        var start = null, dur = 1300;
        function tick(ts) {
          if (start === null) start = ts;
          var p = Math.min((ts - start) / dur, 1);
          paint(el, target * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      }
      if (!('IntersectionObserver' in window)) {
        nums.forEach(function (el) { paint(el, parseFloat(el.getAttribute('data-count')) || 0); });
      } else {
        var io2 = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) {
            if (e.isIntersecting) { run(e.target); e.target.__coldAnimated = true; io2.unobserve(e.target); }
          });
        }, { threshold: 0.5 });
        nums.forEach(function (el) { io2.observe(el); });
      }

      var aboutDiscordEl = document.getElementById('aboutStatDiscord');
      if (aboutDiscordEl && window.coldSupabase) {
        window.coldSupabase.functions.invoke('public-site-stats', { body: {} }).then(function (res) {
          var count = res && res.data && res.data.discordMemberCount;
          if (typeof count === 'number') {
            aboutDiscordEl.setAttribute('data-count', count);
            aboutDiscordEl.setAttribute('data-suffix', '');
            if (aboutDiscordEl.__coldAnimated) paint(aboutDiscordEl, count);
          }
        }).catch(function () {});
      }
    })();

    (function () {
      var wrap = document.getElementById('heroStats');
      if (!wrap) return;
      var hs = window.__heroStats;
      if (!hs) { wrap.classList.remove('hs-loading'); return; }
      var count = (window.__CATALOG || []).length;
      if (count > 0) hs.set({ p: count });
      if (!window.coldSupabase) return;
      function pull() {
        return window.coldSupabase.functions.invoke('public-site-stats', { body: {} }).then(function (res) {
          var d = (res && res.data) || {};
          hs.set({ u: d.purchaseCount, d: d.discordMemberCount });
        }).catch(function () {});
      }
      pull();
      setInterval(function () { if (!document.hidden) pull(); }, 60000);
    })();

    (function () {
      const track = document.getElementById('nrTrack');
      if (!track) return;
      const dotsWrap = document.getElementById('nrDots');

      const REL_KEY = 'coldd_release_dates_v1';
      let started = false;
      function run(rel) {
      if (started) return;
      started = true;
      const dateOf = function (p) { return (rel && rel[p.id]) || Date.parse(p.createdAt) || 0; };
      const newest = (window.__CATALOG || []).slice().sort(function (a, b) {
        return dateOf(b) - dateOf(a);
      }).slice(0, 6);
      if (newest.length) {
        function escNr(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
        track.innerHTML = newest.map(function (p) {
          return '<div class="nr-slide"><span class="nr-bg" style="background-image:url(\'' + window.imgThumb(p.imageFull || p.image, 1600) + '\')"></span><div class="nr-cap"><span class="nr-chip">New</span><span class="nr-title">' + escNr(p.title) + '</span><a class="btn nr-view" href="/product/' + encodeURIComponent(p.id) + '">View product</a></div></div>';
        }).join('');
        if (dotsWrap) dotsWrap.innerHTML = newest.map(function () { return '<span class="nr-dot"></span>'; }).join('');
      }

      const slides = track.children.length;
      if (slides <= 1) { var sec = track.closest('section'); if (sec) sec.hidden = true; return; }
      const dots = Array.prototype.slice.call(document.querySelectorAll('#nrDots .nr-dot'));
      const DELAY = 3500;
      let i = 0, timer = null;
      const slideEls = Array.prototype.slice.call(track.children);
      function go(n) {
        i = (n % slides + slides) % slides;
        track.style.transform = 'translateX(' + (-i * 100) + '%)';
        dots.forEach(function (d, idx) { d.classList.toggle('active', idx === i); });
        slideEls.forEach(function (s, idx) {
          if (idx === i) {
            s.classList.remove('is-active');
            void s.offsetWidth;
            s.classList.add('is-active');
          } else {
            s.classList.remove('is-active');
          }
        });
      }
      function start() { if (!timer) timer = setInterval(function () { go(i + 1); }, DELAY); }
      function stop() { clearInterval(timer); timer = null; }
      go(0);

      dots.forEach(function (d, idx) {
        d.style.cursor = 'pointer';
        d.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        d.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          go(idx); stop(); start();
        });
      });

      start();
      document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });

      var frame = track.closest('.nr-frame') || track;
      frame.addEventListener('mouseenter', stop);
      frame.addEventListener('mouseleave', start);
      frame.addEventListener('focusin', stop);
      frame.addEventListener('focusout', start);
      }
      let known = null;
      try { known = JSON.parse(localStorage.getItem(REL_KEY) || 'null'); } catch (e) {}
      if (known) run(known);
      if (!window.__demandP) { run(null); return; }
      window.__demandP.then(function (r) {
        const map = {};
        ((r && r.data) || []).forEach(function (row) { const t = Date.parse(row.released_at); if (t) map[row.product_slug] = t; });
        if (Object.keys(map).length) { try { localStorage.setItem(REL_KEY, JSON.stringify(map)); } catch (e) {} run(map); }
        else run(null);
      }, function () { run(null); });
      setTimeout(function () { run(null); }, 4000);
    })();

    const tpanels = document.querySelectorAll('.tpanel');
    const teamGrid = document.querySelector('.team');
    tpanels.forEach(pn => pn.addEventListener('mouseenter', () => {
      tpanels.forEach(x => x.classList.remove('active'));
      pn.classList.add('active');
    }));
    if (teamGrid) teamGrid.addEventListener('mouseleave', () => {
      tpanels.forEach(x => x.classList.remove('active'));
    });

    (function () {
      const links = document.querySelector('.nav-links');
      const navSet = document.querySelector('.nav-set');
      const btn = document.getElementById('searchBtn');
      const input = document.getElementById('searchInput');
      const nav = document.getElementById('nav');
      const panel = document.getElementById('searchPanel');
      const list = document.getElementById('searchList');
      if (!links || !navSet || !btn || !input) return;
      function isOpen() { return links.classList.contains('searching'); }
      function open() {
        if (isOpen()) return;
        navSet.style.maxWidth = navSet.scrollWidth + 'px';
        navSet.getBoundingClientRect();
        links.classList.add('searching');
        navSet.style.maxWidth = '0px';
        setTimeout(function () { input.focus(); }, 60);
      }
      function close() {
        if (!isOpen()) return;
        links.classList.remove('searching');
        navSet.style.maxWidth = navSet.scrollWidth + 'px';
        setTimeout(function () { navSet.style.maxWidth = 'none'; }, 600);
        input.value = ''; input.blur();
        hidePanel();
      }

      function esc(s) { return String(s).replace(/[&<>"']/g, function (c) {
        return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }
      function assetPrice(p) {
        var sale = window.__saleView && window.__saleView(p);
        var usd = sale ? sale.usd : p.priceNum;
        if (p.robuxDisabled && window.__fiat) return window.__fiat(usd);
        var rbx = sale ? sale.rbx : p.robuxPrice;
        if (rbx > 0 && window.__currencyMode && window.__currencyMode() === 'robux') return 'R$ ' + Math.round(rbx).toLocaleString('en-US');
        return window.__money ? window.__money(usd) : '$' + usd.toFixed(2);
      }
      function highlight(text, q) {
        const i = text.toLowerCase().indexOf(q);
        if (i < 0) return esc(text);
        return esc(text.slice(0, i)) + '<b>' + esc(text.slice(i, i + q.length)) + '</b>' + esc(text.slice(i + q.length));
      }
      function positionPanel() {
        if (!panel || !nav) return;
        const r = nav.getBoundingClientRect();
        panel.style.top = (r.bottom + 12) + 'px';
      }
      function hidePanel() { if (panel) panel.classList.remove('open'); }
      function showPanel() { if (panel) { positionPanel(); panel.classList.add('open'); } }

      const PAGES = [
        { label: 'Home', href: '/' },
        { label: 'Shop', href: '/shop' },
        { label: 'About Us', href: '/about' }
      ];
      function groupHeader(label) {
        const h = document.createElement('div'); h.className = 'search-group'; h.textContent = label;
        return h;
      }
      function pageRow(href, label, q) {
        const a = document.createElement('a');
        a.className = 'sresult sresult-cat';
        a.href = href;
        a.innerHTML =
          '<span class="sresult-cicon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4z"/><path d="M4 9h16"/><path d="M9 9v11"/></svg></span>' +
          '<span class="sresult-info"><span class="sresult-title">' + highlight(label, q) + '</span></span>' +
          '<span class="sresult-go">→</span>';
        a.addEventListener('mousedown', function (e) { e.preventDefault(); });
        a.addEventListener('click', function () { close(); });
        return a;
      }
      function runSearch() {
        if (!panel || !list) return;
        const q = input.value.trim().toLowerCase();
        if (!q) { hidePanel(); return; }

        const pages = PAGES.filter(function (pg) { return pg.label.toLowerCase().indexOf(q) >= 0; });
        const cats = (window.__CATEGORIES || []).filter(function (c) {
          return c.label.toLowerCase().indexOf(q) >= 0;
        }).slice(0, 5);
        const assets = (window.__CATALOG || []).filter(function (p) {
          return p.priceNum > 0 && p.title.toLowerCase().indexOf(q) >= 0;
        }).slice(0, 8);

        list.innerHTML = '';
        if (!pages.length && !cats.length && !assets.length) {
          list.innerHTML = '<div class="search-empty">No matches for <b>' + esc(input.value.trim()) + '</b></div>';
          showPanel(); return;
        }

        if (pages.length) {
          list.appendChild(groupHeader('Pages'));
          pages.forEach(function (pg) { list.appendChild(pageRow(pg.href, pg.label, q)); });
        }

        if (cats.length) {
          list.appendChild(groupHeader('Categories'));
          cats.forEach(function (c) {
            const a = document.createElement('a');
            a.className = 'sresult sresult-cat';
            a.href = c.page + '/' + c.slug + '/';
            a.innerHTML =
              '<span class="sresult-cicon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg></span>' +
              '<span class="sresult-info"><span class="sresult-title">' + highlight(c.label, q) + '</span></span>' +
              '<span class="sresult-go">→</span>';
            a.addEventListener('mousedown', function (e) { e.preventDefault(); });
            a.addEventListener('click', function () { close(); });
            list.appendChild(a);
          });
        }

        if (assets.length) {
          list.appendChild(groupHeader('Assets'));
          assets.forEach(function (p) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'sresult';
            b.innerHTML =
              '<span class="sresult-thumb" style="background-image:url(\'' + p.image + '\')"></span>' +
              '<span class="sresult-info"><span class="sresult-title">' + highlight(p.title, q) + '</span></span>' +
              '<span class="sresult-price">' + esc(assetPrice(p)) + '</span>';
            b.addEventListener('mousedown', function (e) { e.preventDefault(); });
            b.addEventListener('click', function () {
              var a = document.createElement('a');
              a.href = '/product/' + encodeURIComponent(p.id);
              a.target = '_blank'; a.rel = 'noopener';
              a.click();
              close();
            });
            list.appendChild(b);
          });
        }
        showPanel();
      }

      var lastLoggedQuery = '', searchLogTimer = null;
      function logSearch() {
        var q = input.value.trim();
        if (!q || q.length < 2 || q.toLowerCase() === lastLoggedQuery) return;
        lastLoggedQuery = q.toLowerCase();
        var n = list ? list.querySelectorAll('.sresult').length : 0;
        if (window.coldTrack) window.coldTrack('search', { q: q, results: n });
      }

      btn.addEventListener('mousedown', function (e) { if (isOpen()) e.preventDefault(); });
      btn.addEventListener('click', function (e) { e.preventDefault(); isOpen() ? close() : open(); });
      input.addEventListener('input', function () {
        runSearch();
        clearTimeout(searchLogTimer);
        searchLogTimer = setTimeout(logSearch, 1400);
      });
      input.addEventListener('focus', function () { if (input.value.trim()) runSearch(); });
      input.addEventListener('blur', function () { setTimeout(function () { if (isOpen()) close(); }, 120); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(searchLogTimer); logSearch();
          const first = list && list.querySelector('.sresult');
          if (first) first.click();
        }
      });
      window.addEventListener('resize', function () { if (panel && panel.classList.contains('open')) positionPanel(); });
      window.addEventListener('scroll', function () { if (panel && panel.classList.contains('open')) positionPanel(); }, { passive: true });
      window.addEventListener('currencychange', function () { if (panel && panel.classList.contains('open')) runSearch(); });
    })();

    (function () {
      const menuBtn = document.querySelector('.menu-btn');
      const links = document.querySelector('.nav-links');
      if (!menuBtn || !links) return;
      const OPEN_ICON = menuBtn.innerHTML;
      const CLOSE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
      function isMenuOpen() { return links.classList.contains('mobile-open'); }

      const curSwitch = document.getElementById('curSwitch');
      const curHome = curSwitch && curSwitch.parentElement;
      function stowCurrency() {
        if (curSwitch && curHome && curSwitch.parentElement !== curHome) curHome.appendChild(curSwitch);
      }
      function lendCurrency() {
        if (curSwitch && curSwitch.parentElement !== links) links.appendChild(curSwitch);
      }

      function closeMenu() {
        if (!isMenuOpen()) return;
        links.classList.remove('mobile-open');
        menuBtn.innerHTML = OPEN_ICON;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.setAttribute('aria-label', 'Menu');
        document.body.classList.remove('nav-menu-open');
        stowCurrency();
      }
      function openMenu() {
        if (isMenuOpen()) return;
        links.classList.add('mobile-open');
        menuBtn.innerHTML = CLOSE_ICON;
        menuBtn.setAttribute('aria-expanded', 'true');
        menuBtn.setAttribute('aria-label', 'Close menu');
        document.body.classList.add('nav-menu-open');
        lendCurrency();
      }
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.addEventListener('click', function () { isMenuOpen() ? closeMenu() : openMenu(); });
      links.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
      window.addEventListener('resize', function () { if (window.innerWidth > 1100) closeMenu(); });
    })();

    (function () {
      const trigger = document.getElementById('shopLink');
      const mega = document.getElementById('navMega');
      if (!trigger || !mega) return;
      let hideT;
      function position() {
        const r = trigger.getBoundingClientRect();
        const w = mega.offsetWidth;
        let left = r.left + r.width / 2 - w / 2;
        left = Math.max(12, Math.min(left, window.innerWidth - w - 12));
        mega.style.left = left + 'px';
        mega.style.top = (r.bottom + 12) + 'px';
      }
      function canHover() {
        return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      }
      function open() {
        if (!canHover()) return;
        const links = document.querySelector('.nav-links');
        if (links && links.classList.contains('searching')) return;
        clearTimeout(hideT); position(); mega.classList.add('open');
      }
      function close() { hideT = setTimeout(function () { mega.classList.remove('open'); }, 130); }
      trigger.addEventListener('mouseenter', open);
      trigger.addEventListener('mouseleave', close);
      mega.addEventListener('mouseenter', function () { clearTimeout(hideT); });
      mega.addEventListener('mouseleave', close);
      window.addEventListener('resize', function () { if (mega.classList.contains('open')) position(); });

      const tabs = mega.querySelectorAll('.nmt-tab');
      const panels = mega.querySelectorAll('.nav-mega-cats[data-platform-panel]');
      const feature = document.getElementById('navMegaFeature');
      function setPlatform(platform) {
        tabs.forEach(function (t) {
          const active = t.getAttribute('data-platform') === platform;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        panels.forEach(function (p) { p.hidden = p.getAttribute('data-platform-panel') !== platform; });
        if (feature) {
          feature.setAttribute('href', feature.getAttribute('data-href-' + platform) || feature.getAttribute('href'));
          const img = feature.querySelector('.nmf-img');
          const url = feature.getAttribute('data-img-' + platform);
          if (img && url) img.style.backgroundImage = "url('" + url + "')";
        }
        if (mega.classList.contains('open')) position();
      }
      tabs.forEach(function (t) {
        t.addEventListener('click', function () { setPlatform(t.getAttribute('data-platform')); });
      });
    })();

    (function () {
      const wrap = document.getElementById('platSelect');
      const btn = document.getElementById('platBtn');
      const menu = document.getElementById('platMenu');
      if (!wrap || !btn || !menu) return;
      function close() { wrap.classList.remove('open'); menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
      function open() { wrap.classList.add('open'); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); window.__coldMenuFit && window.__coldMenuFit(menu, wrap); }
      btn.addEventListener('click', function (e) { e.stopPropagation(); menu.hidden ? open() : close(); });
      document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) close(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    })();

    var STAR_SVG = "<svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M12 2.1l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.16l-5.9 3.11 1.13-6.57L2.45 9.04l6.6-.96z\"/></svg>";
    window.__coldRating = (function () {
      function slugOf(card) {
        var nameEl = card.querySelector('.p-name');
        var t = nameEl ? nameEl.textContent.trim() : '';
        return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      }
      function starsHtmlFor(p) {
        if (!(p.reviews > 0) || !(p.rating > 0)) return '';
        var full = Math.round(p.rating), st = '';
        for (var i = 0; i < 5; i++) st += '<span class="st' + (i < full ? ' on' : '') + '">' + STAR_SVG + '</span>';
        return '<div class="p-stars">' + st + '<span class="p-rc">(' + p.reviews + ')</span></div>';
      }
      function applyRating(card, p) {
        card.setAttribute('data-reviews', p.reviews || 0);
        card.setAttribute('data-rating', p.rating || 0);
        var current = card.querySelector('.p-stars');
        var html = starsHtmlFor(p);
        if (!html) { if (current) current.remove(); return; }
        if (current) { current.outerHTML = html; return; }
        var priceRow = card.querySelector('.p-price-row');
        if (priceRow) priceRow.insertAdjacentHTML('afterend', html);
      }
      return { slugOf: slugOf, starsHtmlFor: starsHtmlFor, applyRating: applyRating };
    })();

    window.__coldTierLadder = (function () {
      function build(sub, opts) {
        opts = opts || {};
        var fmt = opts.fmt || function (n) { return '$' + n; };
        var rawThr = opts.thresholdFor || function (t) { return t.minSubtotal != null ? t.minSubtotal : t.min; };
        var tiers = (opts.tiers || []).map(function (t) {
          return { pct: t.pct, at: rawThr(t) };
        }).sort(function (a, b) { return a.at - b.at; });
        var resellOnly = opts.lines > 0 && opts.resellLines >= opts.lines;
        if (!(sub > 0) || !tiers.length || resellOnly) return { hidden: true, html: '', tier: null, next: null, gap: 0 };

        var reached = 0, tier = null, next = null;
        for (var i = 0; i < tiers.length; i++) { if (sub >= tiers[i].at) { reached = i + 1; tier = tiers[i]; } }
        for (var j = 0; j < tiers.length; j++) { if (sub < tiers[j].at) { next = tiers[j]; break; } }

        var seg = 100 / tiers.length;
        var fillPct;
        if (!next) fillPct = 100;
        else {
          var lo = reached === 0 ? 0 : tiers[reached - 1].at;
          var hi = next.at;
          var frac = hi > lo ? Math.max(0, Math.min(1, (sub - lo) / (hi - lo))) : 0;
          fillPct = Math.min(100, (reached + frac) * seg);
        }
        var gap = next ? Math.max(0, next.at - sub) : 0;
        var msg = next
          ? (tier
              ? '<b>' + tier.pct + '% off</b> applied. Add ' + fmt(gap) + ' for ' + next.pct + '%'
              : 'Add ' + fmt(gap) + ' to unlock ' + next.pct + '% off')
          : '<b>' + tier.pct + '% off</b> applied. You’re at the top tier';
        var tick = tier
          ? '<svg class="co-tier-tick" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>'
          : '';
        var amt = opts.fmtThreshold || fmt;
        var steps = tiers.map(function (t) {
          var d = sub >= t.at, n = next && t.at === next.at;
          return '<span class="co-tier-step' + (d ? ' done' : '') + (n ? ' next' : '') + '">' +
            '<b>' + amt(t.at) + '</b><i>' + t.pct + '% off</i></span>';
        }).join('');
        var html =
          '<div class="co-tier-status' + (tier ? ' unlocked' : '') + '">' + tick + '<span>' + msg + '</span></div>' +
          '<div class="co-tier-meter" style="--n:' + tiers.length + '"><div class="co-tier-fill" style="width:' + fillPct.toFixed(1) + '%"></div></div>' +
          '<div class="co-tier-scale">' + steps + '</div>' +
          (opts.resellLines > 0 ? '<p class="co-tier-note" style="margin:8px 0 0;font-size:12px;line-height:1.45;color:var(--fg-3)">Resell licences count toward these tiers but are never discounted.</p>' : '');
        return { hidden: false, html: html, tier: tier, next: next, gap: gap };
      }
      function apply(box, res) {
        if (!box) return;
        if (res.hidden) { box.hidden = true; box.innerHTML = ''; box.removeAttribute('data-fill'); return; }
        box.hidden = false;
        var prev = box.getAttribute('data-fill');
        box.innerHTML = res.html;
        var fill = box.querySelector('.co-tier-fill');
        if (fill) {
          var target = fill.style.width;
          if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            fill.style.width = (prev != null ? prev : '0%');
            void fill.offsetWidth;
            fill.style.width = target;
          }
          box.setAttribute('data-fill', target);
        }
      }
      return { build: build, apply: apply };
    })();

    window.__coldMenuFit = function (menu, anchor, opts) {
      if (!menu || menu.hidden) return;
      opts = opts || {};
      var pad = opts.pad == null ? 8 : opts.pad;
      var gap = opts.gap == null ? 8 : opts.gap;
      menu.style.top = ''; menu.style.bottom = ''; menu.style.left = ''; menu.style.right = '';
      menu.style.maxHeight = ''; menu.style.overflowY = '';
      menu.classList.remove('menu-flipped');
      anchor = anchor || menu.parentElement;
      if (!anchor) return;
      if (getComputedStyle(menu).position !== 'absolute') return;
      var a = anchor.getBoundingClientRect();
      var m = menu.getBoundingClientRect();
      var vw = window.innerWidth, vh = window.innerHeight;
      if (vw < 1 || vh < 1) return;
      var below = vh - a.bottom - gap - pad;
      var above = a.top - gap - pad;
      if (m.height > below && above > below) {
        menu.style.top = 'auto';
        menu.style.bottom = 'calc(100% + ' + gap + 'px)';
        menu.classList.add('menu-flipped');
        if (m.height > above) { menu.style.maxHeight = Math.max(120, above) + 'px'; menu.style.overflowY = 'auto'; }
      } else if (m.height > below) {
        menu.style.maxHeight = Math.max(120, below) + 'px';
        menu.style.overflowY = 'auto';
      }
      m = menu.getBoundingClientRect();
      if (m.right > vw - pad) { menu.style.left = 'auto'; menu.style.right = '0px'; }
      else if (m.left < pad) { menu.style.right = 'auto'; menu.style.left = '0px'; }
    };


    window.__coldDate = (function () {
      var openMenu = null;
      document.addEventListener('click', function () { if (openMenu) openMenu(); });
      var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      var DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
      function pad2(n) { return n < 10 ? '0' + n : '' + n; }
      function toISO(y, m, d) { return y + '-' + pad2(m + 1) + '-' + pad2(d); }
      function parseISO(v) {
        if (!v) return null;
        var parts = String(v).split('-');
        if (parts.length !== 3) return null;
        var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10) - 1, d = parseInt(parts[2], 10);
        if (!y || m < 0 || m > 11 || !d) return null;
        return { y: y, m: m, d: d };
      }
      function enhance(inp) {
        if (!inp || inp.__cdate) return;
        inp.__cdate = true;
        var placeholder = inp.getAttribute('data-placeholder') || 'Select date';
        var today = new Date();
        var viewY = today.getFullYear(), viewM = today.getMonth();

        var wrap = document.createElement('div');
        wrap.className = 'cdate';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cdate-btn';
        btn.setAttribute('aria-haspopup', 'dialog');
        btn.setAttribute('aria-expanded', 'false');
        if (inp.id) btn.setAttribute('aria-label', inp.getAttribute('aria-label') || inp.id);
        btn.innerHTML = '<span class="cdate-val"></span>' +
          '<svg class="cdate-ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
        var valEl = btn.querySelector('.cdate-val');

        var menu = document.createElement('div');
        menu.className = 'cdate-menu';
        menu.setAttribute('role', 'dialog');
        menu.hidden = true;
        menu.innerHTML =
          '<div class="cdate-head"><button type="button" class="cdate-nav" data-nav="-1" aria-label="Previous month"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
          '<b></b>' +
          '<button type="button" class="cdate-nav" data-nav="1" aria-label="Next month"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button></div>' +
          '<div class="cdate-dow">' + DOW.map(function (s) { return '<span>' + s + '</span>'; }).join('') + '</div>' +
          '<div class="cdate-grid"></div>' +
          '<div class="cdate-foot"><button type="button" class="cdate-clear">Clear</button></div>';
        var headEl = menu.querySelector('.cdate-head b');
        var gridEl = menu.querySelector('.cdate-grid');

        function labelFor(v) {
          var p = parseISO(v);
          if (!p) return placeholder;
          return MONTHS[p.m].slice(0, 3) + ' ' + p.d + ', ' + p.y;
        }
        function sync() {
          valEl.textContent = labelFor(inp.value);
          btn.classList.toggle('cdate-placeholder', !inp.value);
        }
        function renderGrid() {
          var sel = parseISO(inp.value);
          var first = new Date(viewY, viewM, 1);
          var startDow = first.getDay();
          var daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
          var daysInPrev = new Date(viewY, viewM, 0).getDate();
          var cells = [];
          for (var i = startDow - 1; i >= 0; i--) {
            cells.push({ d: daysInPrev - i, out: true, y: viewM === 0 ? viewY - 1 : viewY, m: viewM === 0 ? 11 : viewM - 1 });
          }
          for (var d = 1; d <= daysInMonth; d++) cells.push({ d: d, out: false, y: viewY, m: viewM });
          var rem = (7 - (cells.length % 7)) % 7;
          for (var j = 1; j <= rem; j++) {
            cells.push({ d: j, out: true, y: viewM === 11 ? viewY + 1 : viewY, m: viewM === 11 ? 0 : viewM + 1 });
          }
          headEl.textContent = MONTHS[viewM] + ' ' + viewY;
          gridEl.innerHTML = cells.map(function (c) {
            var isToday = c.y === today.getFullYear() && c.m === today.getMonth() && c.d === today.getDate();
            var isActive = !!sel && c.y === sel.y && c.m === sel.m && c.d === sel.d;
            return '<button type="button" class="cdate-day' + (c.out ? ' out' : '') + (isToday ? ' today' : '') + (isActive ? ' active' : '') +
              '" data-y="' + c.y + '" data-m="' + c.m + '" data-d="' + c.d + '">' + c.d + '</button>';
          }).join('');
        }
        Array.prototype.forEach.call(menu.querySelectorAll('[data-nav]'), function (b) {
          b.addEventListener('click', function (e) {
            e.stopPropagation();
            var dir = parseInt(b.getAttribute('data-nav'), 10);
            viewM += dir;
            if (viewM < 0) { viewM = 11; viewY--; } else if (viewM > 11) { viewM = 0; viewY++; }
            renderGrid();
          });
        });
        gridEl.addEventListener('click', function (e) {
          var b = e.target.closest ? e.target.closest('.cdate-day') : null;
          if (!b) return;
          inp.value = toISO(parseInt(b.getAttribute('data-y'), 10), parseInt(b.getAttribute('data-m'), 10), parseInt(b.getAttribute('data-d'), 10));
          sync();
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          close();
          btn.focus();
        });
        menu.querySelector('.cdate-clear').addEventListener('click', function (e) {
          e.stopPropagation();
          inp.value = '';
          sync();
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          close();
          btn.focus();
        });
        function open() {
          if (openMenu && openMenu !== close) openMenu();
          var p = parseISO(inp.value);
          viewY = p ? p.y : today.getFullYear();
          viewM = p ? p.m : today.getMonth();
          renderGrid();
          menu.hidden = false; wrap.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); openMenu = close;
          window.__coldMenuFit && window.__coldMenuFit(menu, wrap);
        }
        function close() { menu.hidden = true; wrap.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); if (openMenu === close) openMenu = null; }
        btn.addEventListener('click', function (e) { e.stopPropagation(); menu.hidden ? open() : close(); });
        btn.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (menu.hidden) open(); }
          else if (e.key === 'Escape') close();
        });
        menu.addEventListener('click', function (e) { e.stopPropagation(); });
        inp.addEventListener('change', sync);
        if (inp.form) inp.form.addEventListener('reset', function () { setTimeout(sync, 0); });
        inp.insertAdjacentElement('afterend', wrap);
        wrap.appendChild(btn);
        wrap.appendChild(menu);
        inp.classList.add('csel-native');
        sync();
      }
      function run() { Array.prototype.forEach.call(document.querySelectorAll('input[type="date"][data-cdate]'), enhance); }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
      else run();
      return enhance;
    })();

    (function () {
      function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function money(n) { return window.__money ? window.__money(n) : ('$' + (n % 1 === 0 ? n : n.toFixed(2))); }
      function priceLabel(n) { return window.__price ? window.__price(n) : ((Number(n) || 0) > 0 ? money(n) : 'Free'); }
      function homeCardHtml(p) {
        var onSale = p.was > p.priceNum;
        var offPct = onSale ? Math.round((1 - p.priceNum / p.was) * 100) : 0;
        var resell = p.resell ? ' data-resell="yes" data-resell-price="' + (p.resellPrice != null ? p.resellPrice : Math.round(p.priceNum * 3)) + '"' : '';
        return '<article class="product" data-id="' + escHtml(p.id) + '" data-cat="' + escHtml(p.cat || '') + '" data-price="' + p.priceNum + '" data-catlabel="' + escHtml(p.cat || '') + '"' + resell + (onSale ? ' data-was="' + p.was + '"' : '') + '>' +
          '<div class="p-thumb" style="background-image:url(\'' + p.image + '\')">' + (onSale ? '<span class="p-off">-' + offPct + '%</span>' : '') + '</div>' +
          '<div class="p-body">' +
            '<h3 class="p-name">' + window.__cardTitle(p) + '</h3>' +
            '<div class="p-price-row">' + (onSale ? '<span class="p-was" data-usd="' + p.was + '">' + money(p.was) + '</span>' : '') + '<span class="p-price" data-usd="' + p.priceNum + '">' + priceLabel(p.priceNum) + '</span></div>' +
            '<p class="p-sum">' + escHtml(p.desc || '') + '</p>' +
            '<div class="p-actions"><button class="p-buy" type="button">Buy now</button><button class="p-add" type="button">Add to cart</button></div>' +
          '</div>' +
        '</article>';
      }
      function applyOwnedState(container) {
        if (!container || !window.__coldOwned) return;
        window.__coldOwned.load().then(function () {
          Array.prototype.forEach.call(container.querySelectorAll('.product'), function (card) {
            var owned = window.__coldOwned.has(card.getAttribute('data-id'));
            card.classList.toggle('owned', owned);
            var addBtn = card.querySelector('.p-add');
            if (addBtn) { addBtn.disabled = owned; addBtn.textContent = owned ? 'Owned' : 'Add to cart'; }
            var buyBtn = card.querySelector('.p-buy');
            if (buyBtn) buyBtn.disabled = owned;
            var thumb = card.querySelector('.p-thumb');
            var badge = thumb ? thumb.querySelector('.p-owned-badge') : null;
            if (owned && thumb && !badge) thumb.insertAdjacentHTML('beforeend', '<span class="p-owned-badge">Owned</span>');
          });
        });
      }
      var catalog = (window.__CATALOG || []).filter(function (p) { return p.priceNum > 0; });
      var dealsGrid = document.getElementById('homeDealsGrid');
      var dealsSection = document.getElementById('homeDealsSection');
      if (dealsGrid) {
        var dealScore = function (p) { var d = (window.__DEMAND || {})[p.id]; return d && d.score != null ? d.score : 0; };
        var dealPicks = catalog.filter(function (p) { return p.weeklyDeal; }).sort(function (a, b) { return dealScore(b) - dealScore(a); }).slice(0, 4);
        if (dealPicks.length) dealsGrid.innerHTML = dealPicks.map(homeCardHtml).join('');
        dealsGrid.hidden = !dealPicks.length;
        if (dealsSection) dealsSection.hidden = !dealPicks.length;
        if (dealPicks.length && window.coldTrack) {
          var dealIds = dealPicks.map(function (p) { return p.id; });
          setTimeout(function () { window.coldTrack('list_view', { list: 'home_deals', ids: dealIds }); }, 1500);
          dealsGrid.addEventListener('click', function (e) {
            var card = e.target.closest ? e.target.closest('.product') : null;
            if (!card || e.target.closest('button') || !window.__queueClick) return;
            var id = card.getAttribute('data-id');
            window.__queueClick({ id: id, pos: dealIds.indexOf(id), list: 'home_deals' });
          }, true);
        }
        applyOwnedState(dealsGrid);
        if (window.__stampSaleBadges) window.__stampSaleBadges(dealsGrid);

        var cd = document.getElementById('homeDealsCountdown');
        if (cd && dealPicks.length) {
          var now = new Date();
          var nextMon = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
          nextMon.setUTCDate(nextMon.getUTCDate() + ((8 - nextMon.getUTCDay()) % 7 || 7));
          var hrs = Math.round((nextMon - now) / 3600000);
          cd.textContent = hrs <= 24
            ? 'New picks in ' + hrs + 'h'
            : 'New picks in ' + Math.round(hrs / 24) + ' days';
          cd.hidden = false;
        }
      }

      var HOME_REVIEW_MAX_CHARS = 240;
      function reviewCarousel(root, track) {
        if (!root || !track || root.__rv) return;
        root.__rv = true;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { root.classList.add('is-reduced'); return; }
        var n = track.children.length;
        track.insertAdjacentHTML('beforeend', track.innerHTML);
        for (var c = n; c < track.children.length; c++) {
          track.children[c].setAttribute('aria-hidden', 'true');
          track.children[c].querySelectorAll('a, button').forEach(function (el) { el.setAttribute('tabindex', '-1'); });
        }
        var SPEED = 58;
        var setW = 0, x = 0, pace = 1, want = 1, fling = 0, seen = true, last = 0;
        var drag = null, moved = false;
        function measure() { setW = track.children[n] ? track.children[n].offsetLeft - track.children[0].offsetLeft : 0; }
        function wrap() { if (setW > 0) x = ((x % setW) + setW) % setW; }
        function frame(t) {
          var dt = last ? Math.min(0.064, (t - last) / 1000) : 0;
          last = t;
          pace += (want - pace) * Math.min(1, dt * 3.5);
          if (!drag && seen && !document.hidden) {
            x += SPEED * pace * dt + fling * dt;
            fling *= Math.pow(0.04, dt);
            if (Math.abs(fling) < 4) fling = 0;
          }
          wrap();
          track.style.transform = 'translate3d(' + (-x).toFixed(2) + 'px,0,0)';
          requestAnimationFrame(frame);
        }
        root.addEventListener('focusin', function () { want = 0; });
        root.addEventListener('focusout', function () { want = 1; });
        track.addEventListener('pointerdown', function (e) {
          if (e.button !== 0) return;
          drag = { id: e.pointerId, x0: e.clientX, from: x, lx: e.clientX, lt: performance.now(), v: 0 };
          moved = false; fling = 0;
        });
        track.addEventListener('pointermove', function (e) {
          if (!drag || e.pointerId !== drag.id) return;
          var dx = e.clientX - drag.x0;
          if (!moved && Math.abs(dx) > 5) {
            moved = true;
            root.classList.add('is-dragging');
            try { track.setPointerCapture(e.pointerId); } catch (_) {}
          }
          if (!moved) return;
          var now = performance.now(), step = now - drag.lt;
          if (step > 0) drag.v = drag.v * 0.6 + ((drag.lx - e.clientX) / step * 1000) * 0.4;
          drag.lx = e.clientX; drag.lt = now;
          x = drag.from - dx;
          wrap();
        });
        function release(e) {
          if (!drag || (e && e.pointerId !== drag.id)) return;
          if (moved) fling = Math.max(-2400, Math.min(2400, drag.v));
          drag = null;
          root.classList.remove('is-dragging');
        }
        track.addEventListener('pointerup', release);
        track.addEventListener('pointercancel', release);
        track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
        track.addEventListener('dragstart', function (e) { e.preventDefault(); });
        root.addEventListener('wheel', function (e) {
          if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
          e.preventDefault();
          x += e.deltaX; wrap();
        }, { passive: false });
        if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }).observe(root);
        var rt = null;
        window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(measure, 120); });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
        measure();
        requestAnimationFrame(frame);
      }
      var homeRevGrid = document.getElementById('homeReviewsGrid');
      var homeRevSection = document.getElementById('homeReviewsSection');
      if (homeRevGrid && window.__reviewCardHtml) {
        var homeRevById = {};
        (window.__CATALOG || []).forEach(function (p) { homeRevById[p.id] = p; });
        var allRev = (window.__REVIEWS || []).slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
        var crit = function (r) { return !!(window.__reviewCritical && window.__reviewCritical(r)); };
        var revPicks = allRev.filter(function (r) { var len = String(r.text || '').trim().length; return !(r.source === 'ClearlyDev' && !r.productId && !r.listingName) &&(r.stars === 5 || (!(r.stars > 0) && r.recommended === true)) && len > 0 && len <= HOME_REVIEW_MAX_CHARS; })
          .sort(function (a, b) { return ((a.homePin > 0 ? a.homePin : 1e6) - (b.homePin > 0 ? b.homePin : 1e6)) || (crit(a) - crit(b)) || (new Date(b.date) - new Date(a.date)); });
        homeRevGrid.innerHTML = revPicks.map(function (r) { return window.__reviewCardHtml(r, homeRevById[r.productId]).replace('glass review reveal', 'glass review'); }).join('');
        if (homeRevSection) homeRevSection.hidden = !revPicks.length;
        if (revPicks.length) reviewCarousel(document.getElementById('homeReviewsCarousel'), homeRevGrid);
        if (window.__scanReveal) window.__scanReveal(homeRevSection);
      }

      var bundlesGrid = document.getElementById('homeBundlesGrid');
      var bundlesSection = document.getElementById('homeBundlesSection');
      if (bundlesGrid && window.__homeBundleViews) {
        var paintHomeBundles = function () {
          var picks = window.__homeBundleViews().slice(0, 4);
          bundlesGrid.innerHTML = picks.map(window.__bundleTileHtml).join('');
          if (bundlesSection) bundlesSection.hidden = !picks.length;
        };
        paintHomeBundles();
        window.__wireBundleGrid(bundlesGrid);
        window.addEventListener('currencychange', paintHomeBundles);
        document.addEventListener('coldd:bundles-changed', paintHomeBundles);
      }
    })();

    (function () {
      var cards = document.querySelectorAll('.featured-grid .product');
      if (!cards.length) return;
      var byId = {};
      (window.__CATALOG || []).forEach(function (p) { byId[p.id] = p; });
      Array.prototype.forEach.call(cards, function (card) {
        var p = byId[window.__coldRating.slugOf(card)];
        if (!p) return;
        card.setAttribute('data-id', p.id);
        window.__coldRating.applyRating(card, p);
      });
    })();

    (function () {
      var side = document.querySelector('.shop-side');
      if (!side) return;
      function place() {
        if (window.matchMedia('(max-width: 1040px)').matches) { side.style.top = ''; return; }
        side.style.top = Math.min(96, window.innerHeight - side.offsetHeight - 24) + 'px';
      }
      place();
      window.addEventListener('resize', place);
      window.addEventListener('load', place);
      if (window.ResizeObserver) new ResizeObserver(place).observe(side);
    })();

    (function () {
      const shops = document.querySelectorAll('.shop');
      if (!shops.length) return;
      shops.forEach(function (shop) {
        const grid = shop.querySelector('.product-grid');
        if (!grid) return;
        const chips = shop.querySelector('.filters');
        const sideCats = shop.querySelector('.fc-cats');
        const categoryTemplate = shop.querySelector('#shopCategoryTemplate');
        if (sideCats && categoryTemplate) {
          window.__CATEGORIES.filter(category => category.platform === 'Roblox').forEach(function (category) {
            const group = categoryTemplate.content.firstElementChild.cloneNode(true);
            const heading = group.querySelector('.fc-cat');
            heading.dataset.cat = category.slug;
            heading.querySelector('span').textContent = category.label;
            const subs = group.querySelector('.fc-subs');
            Object.entries(window.__SUBCAT_LABELS[category.label] || {}).forEach(function ([slug, label]) {
              const button = document.createElement('button');
              button.className = 'fc-sub';
              button.dataset.cat = category.slug;
              button.dataset.subcat = slug;
              button.textContent = label;
              subs.appendChild(button);
            });
            sideCats.appendChild(group);
          });
        }
        const searchEl = shop.querySelector('.shop-search');
        const prMin = shop.querySelector('.pr-min');
        const prMax = shop.querySelector('.pr-max');
        const prFill = shop.querySelector('.pr-fill');
        const prMinVal = shop.querySelector('.pr-minval');
        const prMaxVal = shop.querySelector('.pr-maxval');
        const empty = shop.querySelector('.shop-empty');
        const pager = shop.querySelector('.shop-pager');
        const saleBox = shop.querySelector('.fc-sale');
        const freeBox = shop.querySelector('.fc-free');
        const resellBox = shop.querySelector('.fc-resell');
        const sortField = shop.querySelector('.sort-field');
        const sortBtn = shop.querySelector('.sort-btn');
        const sortMenu = shop.querySelector('.sort-menu');
        const sortBtnVal = shop.querySelector('.sort-btn-val');
        const sortOpts = sortMenu ? Array.prototype.slice.call(sortMenu.querySelectorAll('.sort-opt')) : [];
        const clearBtn = shop.querySelector('.fc-clear');
        const countEl = shop.querySelector('.shop-count');
        const base = shop.getAttribute('data-page') || (location.pathname.split('/').pop() || '/shop');
        const pathCat = location.pathname.indexOf(base + '/') === 0 ? ((location.pathname.slice(base.length).match(/^\/([a-z0-9-]+)\/?$/) || [])[1] || null) : null;
        const RESELL_MULT = 3;

        var CAT_SEO = {
          'game-templates': ['Roblox Game Templates for Sale, Ready to Publish', 'Launch-ready Roblox games and starter templates - fully scripted, monetised and documented. Instant download after checkout.'],
          'maps': ['Roblox Maps for Sale: Military, City & Sci-Fi', 'Standalone, optimised Roblox map builds for lobbies, PvP, survival and adventure games. Instant download, resell licences available.'],
          'scripts-ui': ['Roblox Studio Scripts & UI Kits for Sale', 'Drop-in Roblox gameplay systems, HUDs, inventory and menu UI. Clean, commented code you can integrate the same day.'],
          'graphics': ['Roblox Military & Group Logo Packs', 'Thumbnail bundles, logo systems and icon kits for Roblox games and studios. Editable source files included.'],
          'buildings': ['Roblox Building Packs: Houses, Shops & Stations', 'Individual structures and set pieces for Roblox maps - part-optimised and ready to drop into your place.'],
          'assets': ['Roblox Asset Packs for Sale: Props & Low Poly', 'Reusable Roblox asset packs and building blocks for faster game development. Instant download after checkout.'],
          'uniforms-gear': ['Roblox Military Uniforms, Morphs & 3D Gear', 'Character clothing, uniforms and equipment sets for Roblox games. Instant download, resell licences available.'],
          'boats': ['Roblox Boat & Ship Models, Military & Civilian', 'Boat and watercraft model packs for Roblox naval, survival and roleplay games.'],
          'weapons': ['Roblox Weapon Models: Melee & Firearm Packs', 'Weapon model and mechanic packs for Roblox combat games - rigged, animated and ready to script.'],
          'vehicles': ['Roblox Vehicle Models: Trains & Armored Vehicles', 'Car and vehicle packs for Roblox racing, city and roleplay games, with drift-ready handling.'],
          'animations-vfx': ['Roblox VFX Packs for Sale: Combat, Aura & Anime', 'Emote animation sets and particle VFX for Roblox games. Instant download after checkout.']
        };
        var srH1 = document.querySelector('main h1.sr-only');
        var seoBase = {
          title: shop.getAttribute('data-base-title') || document.title,
          desc: shop.getAttribute('data-base-desc') || (document.querySelector('meta[name="description"]') || {}).content || '',
          canonical: 'https://coldd.dev' + (base && base.charAt(0) === '/' ? base : '/shop') + '/',
          h1: shop.getAttribute('data-base-h1') || (srH1 ? srH1.textContent : '')
        };
        var shellImg = pathCat ? ((document.querySelector('meta[property="og:image"]') || {}).content || '') : '';
        function applyCatSeo(cat) {
          if (!window.coldSeo) return;
          var entry = cat && cat !== 'all' && CAT_SEO[cat];
          if (entry) {
            window.coldSeo.apply({
              title: entry[0] + ' - coldd',
              description: entry[1],
              path: (base && base.charAt(0) === '/' ? base : '/shop') + '/' + cat + '/',
              image: (cat === pathCat && shellImg) || 'https://coldd.dev/banner.jpg',
              type: 'website'
            });
            if (srH1) srH1.textContent = entry[0];
          } else {
            document.title = seoBase.title;
            var m = document.querySelector('meta[name="description"]');
            if (m) m.content = seoBase.desc;
            var c = document.querySelector('link[rel="canonical"]');
            if (c) c.href = seoBase.canonical;
            if (srH1) srH1.textContent = seoBase.h1;
          }
        }

        (function reconcileGrid() {
          function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
          function fmtPriceStr(n) { return '$' + (n % 1 === 0 ? n : n.toFixed(2)); }
          var shopPlatform = 'Roblox';
          var catSlugByLabel = {};
          (window.__CATEGORIES || []).forEach(function (c) { if (c.platform === shopPlatform) catSlugByLabel[c.label] = c.slug; });
          var starsHtmlFor = window.__coldRating.starsHtmlFor;
          var applyRating = window.__coldRating.applyRating;

          if (window.__CATALOG_OK) grid.querySelectorAll('.product[data-pre]').forEach(function (el) { el.remove(); });
          var existingByCardId = {};
          Array.prototype.slice.call(grid.querySelectorAll('.product')).forEach(function (el) {
            existingByCardId[window.__coldRating.slugOf(el)] = el;
          });
          if (window.__CATALOG_OK) {
            var liveIds = {};
            (window.__CATALOG || []).forEach(function (p) { liveIds[p.id] = true; });
            Object.keys(existingByCardId).forEach(function (id) {
              if (!liveIds[id]) { existingByCardId[id].remove(); delete existingByCardId[id]; }
            });
          }
          (window.__CATALOG || []).filter(function (p) { return p.platform === shopPlatform; }).forEach(function (p) {
            var existing = existingByCardId[p.id];
            if (existing) {
              existing.setAttribute('data-id', p.id);
              existing.setAttribute('data-priority', p.priority ? 'yes' : 'no');
              if (p.createdAt) existing.setAttribute('data-created', p.createdAt);
              var exOnSale = p.was > p.priceNum;
              existing.setAttribute('data-price', p.priceNum);
              if (exOnSale) existing.setAttribute('data-was', p.was);
              else existing.removeAttribute('data-was');
              var exThumb = existing.querySelector('.p-thumb');
              if (exThumb) {
                var exOff = exThumb.querySelector('.p-off');
                if (exOnSale) {
                  var exPct = '-' + Math.round((1 - p.priceNum / p.was) * 100) + '%';
                  if (exOff) exOff.textContent = exPct;
                  else exThumb.insertAdjacentHTML('afterbegin', '<span class="p-off">' + exPct + '</span>');
                } else if (exOff) {
                  exOff.remove();
                }
              }
              if (p.resell) {
                existing.setAttribute('data-resell', 'yes');
                existing.setAttribute('data-resell-price', p.resellPrice != null ? p.resellPrice : Math.round(p.priceNum * RESELL_MULT));
              } else {
                existing.removeAttribute('data-resell');
                existing.removeAttribute('data-resell-price');
              }
              applyRating(existing, p);
              return;
            }
            var onSale = p.was > p.priceNum;
            var offPct = onSale ? Math.round((1 - p.priceNum / p.was) * 100) : 0;
            var starsHtml = starsHtmlFor(p);
            var art = document.createElement('article');
            art.className = 'product';
            art.setAttribute('data-id', p.id);
            art.setAttribute('data-cat', catSlugByLabel[p.cat] || '');
            art.setAttribute('data-price', p.priceNum);
            art.setAttribute('data-reviews', p.reviews || 0);
            art.setAttribute('data-rating', p.rating || 0);
            art.setAttribute('data-catlabel', p.cat || '');
            art.setAttribute('data-priority', p.priority ? 'yes' : 'no');
            if (p.createdAt) art.setAttribute('data-created', p.createdAt);
            if (p.resell) {
              art.setAttribute('data-resell', 'yes');
              var resellUsd = p.resellPrice != null ? p.resellPrice : Math.round(p.priceNum * RESELL_MULT);
              art.setAttribute('data-resell-price', resellUsd);
            }
            if (p.subcat) art.setAttribute('data-subcat', p.subcat);
            if (onSale) art.setAttribute('data-was', p.was);
            art.innerHTML =
              '<div class="p-thumb" style="background-image:url(\'' + p.image + '\')">' + (onSale ? '<span class="p-off">-' + offPct + '%</span>' : '') + '</div>' +
              '<div class="p-body">' +
                '<h3 class="p-name">' + window.__cardTitle(p) + '</h3>' +
                '<div class="p-price-row">' + (onSale ? '<span class="p-was">' + fmtPriceStr(p.was) + '</span>' : '') + '<span class="p-price">' + p.price + '</span></div>' +
                starsHtml +
                '<p class="p-sum">' + escHtml(p.desc || '') + '</p>' +
                '<div class="p-actions"><button class="p-buy" type="button">Buy now</button>' +
                '<button class="p-add" type="button">Add to cart</button></div>' +
              '</div>';
            grid.appendChild(art);
          });

          grid.querySelectorAll('.product[data-resell="yes"]:not([data-resell-price])').forEach(function (el) {
            var base = parseFloat(el.getAttribute('data-price')) || 0;
            el.setAttribute('data-resell-price', Math.round(base * RESELL_MULT));
          });
        })();

        const products = Array.prototype.slice.call(grid.querySelectorAll('.product'));
        products.forEach(function (card) {
          var free = Number(card.getAttribute('data-price')) <= 0;
          if (!free) { card.removeAttribute('data-free'); return; }
          card.setAttribute('data-free', 'yes');
          card.removeAttribute('data-resell');
          card.removeAttribute('data-resell-price');
          card.removeAttribute('data-was');
          card.querySelectorAll('.p-off, .p-sale-ribbon').forEach(function (badge) { badge.remove(); });
          var actions = card.querySelector('.p-actions');
          if (actions) actions.innerHTML = '<a class="btn btn-ghost free-btn" href="https://discord.gg/coldd" target="_blank" rel="noopener">Join Discord to unlock</a>';
          else {
            var button = card.querySelector('.free-btn');
            if (button) button.textContent = 'Join Discord to unlock';
          }
        });
        const PER_PAGE = 12;
        let page = 1;

        if (window.__stampSaleBadges) window.__stampSaleBadges(grid);

        function markOwned() {
          products.forEach(function (card) {
            var showingResell = onResell && card.getAttribute('data-resell') === 'yes';
            var owned = window.__coldOwned.has(card.getAttribute('data-id'), showingResell ? 'resell' : 'standard');
            card.classList.toggle('owned', owned);
            var addBtn = card.querySelector('.p-add');
            if (addBtn) {
              addBtn.disabled = owned;
              addBtn.textContent = owned ? 'Owned' : 'Add to cart';
            }
            var buyBtn = card.querySelector('.p-buy');
            if (buyBtn) buyBtn.disabled = owned;
            var thumb = card.querySelector('.p-thumb');
            var badge = thumb ? thumb.querySelector('.p-owned-badge') : null;
            if (owned && thumb && !badge) thumb.insertAdjacentHTML('beforeend', '<span class="p-owned-badge">Owned</span>');
            else if (!owned && badge) badge.remove();
          });
        }
        window.__coldOwned.load().then(markOwned);

        let maxPrice = 0;
        products.forEach(function (p) { maxPrice = Math.max(maxPrice, parseFloat(p.getAttribute('data-price')) || 0, parseFloat(p.getAttribute('data-resell-price')) || 0); });
        maxPrice = Math.max(10, Math.ceil(maxPrice / 10) * 10);
        if (prMin && prMax) { prMin.max = prMax.max = maxPrice; prMin.value = 0; prMax.value = maxPrice; }
        if (prMinVal && prMaxVal) { prMinVal.max = prMaxVal.max = maxPrice; prMinVal.value = 0; prMaxVal.value = maxPrice; }
        let curCat = 'all', curSub = null, query = '', lo = 0, hi = maxPrice, onSale = false, onFree = false, onResell = false, sortMode = 'recommended';

        function paintRange() {
          if (prFill) { prFill.style.left = (lo / maxPrice * 100) + '%'; prFill.style.width = ((hi - lo) / maxPrice * 100) + '%'; }
          if (prMinVal && document.activeElement !== prMinVal) prMinVal.value = Math.round(lo);
          if (prMaxVal && document.activeElement !== prMaxVal) prMaxVal.value = Math.round(hi);
        }
        function syncCats() {
          if (chips) chips.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('active', c.getAttribute('data-cat') === curCat); });
          if (sideCats) {
            sideCats.querySelectorAll('.fc-cat').forEach(function (c) { c.classList.toggle('active', !curSub && c.getAttribute('data-cat') === curCat); });
            sideCats.querySelectorAll('.fc-sub').forEach(function (c) { c.classList.toggle('active', curSub && c.getAttribute('data-cat') === curCat && c.getAttribute('data-subcat') === curSub); });
          }
        }
        function filterPrice(p) {
          var basePrice = parseFloat(p.getAttribute('data-price')) || 0;
          if (!onResell) return basePrice;
          var price = p.getAttribute('data-resell-price');
          return price != null ? Number(price) : Math.round(basePrice * RESELL_MULT);
        }
        function matches(p) {
          if (curCat === 'bundles') return false;
          const price = filterPrice(p);
          const nameEl = p.querySelector('.p-name') || p.querySelector('h3');
          const title = (nameEl ? nameEl.textContent : '').toLowerCase();
          const okCat = curCat === 'all' || p.getAttribute('data-cat') === curCat;
          const okSub = !curSub || (p.getAttribute('data-subcat') || '').split(',').indexOf(curSub) >= 0;
          const okResell = !onResell || p.getAttribute('data-resell') === 'yes';
          const okSale = !onSale || (!onResell && (p.hasAttribute('data-was') || p.getAttribute('data-sale-event') === 'yes'));
          const okFree = !onFree || (onResell ? price === 0 : p.getAttribute('data-free') === 'yes');
          return okCat && okSub && okResell && okSale && okFree && (!query || title.indexOf(query) >= 0) && price >= lo && price <= hi;
        }
        function isFiltered() {
          return curCat !== 'all' || !!curSub || !!query || lo > 0 || hi < maxPrice || onSale || onFree || onResell;
        }

        const side = shop.querySelector('.shop-side');
        const resultsBar = shop.querySelector('.shop-resultsbar');
        let filtersBtn = null, filtersN = null, doneBtn = null, scrim = null;

        function sheetActive() { return !!filtersBtn && getComputedStyle(filtersBtn).display !== 'none'; }
        function countActiveFilters() {
          let n = 0;
          if (curCat !== 'all') n++;
          if (curSub) n++;
          if (lo > 0 || hi < maxPrice) n++;
          if (onSale) n++;
          if (onFree) n++;
          if (onResell) n++;
          return n;
        }
        let sideHome = null, sideNext = null;
        function closeSheet() {
          if (!side || !side.classList.contains('open')) return;
          side.classList.remove('open');
          document.body.classList.remove('shop-filters-open');
          if (scrim) { scrim.remove(); scrim = null; }
          if (sideHome) { sideHome.insertBefore(side, sideNext); sideHome = null; sideNext = null; }
          if (filtersBtn) { filtersBtn.setAttribute('aria-expanded', 'false'); filtersBtn.focus(); }
        }
        function openSheet() {
          if (!side || side.classList.contains('open')) return;
          scrim = document.createElement('div');
          scrim.className = 'shop-filters-scrim';
          scrim.addEventListener('click', closeSheet);
          sideHome = side.parentNode;
          sideNext = side.nextSibling;
          document.body.appendChild(scrim);
          document.body.appendChild(side);
          void side.offsetWidth;
          side.classList.add('open');
          document.body.classList.add('shop-filters-open');
          if (filtersBtn) filtersBtn.setAttribute('aria-expanded', 'true');
          const firstCtl = side.querySelector('button, input, select, a[href]');
          if (firstCtl) firstCtl.focus();
        }
        function syncFilterSheet(matchedCount) {
          if (!filtersBtn) return;
          const n = countActiveFilters();
          filtersN.textContent = n ? String(n) : '';
          filtersBtn.setAttribute('aria-label', n ? 'Filters, ' + n + ' active' : 'Filters');
          if (doneBtn) {
            doneBtn.textContent = matchedCount === 1
              ? 'Show 1 result'
              : 'Show ' + matchedCount + ' results';
          }
          if (!sheetActive()) closeSheet();
        }

        if (side && resultsBar) {
          filtersBtn = document.createElement('button');
          filtersBtn.type = 'button';
          filtersBtn.className = 'shop-filters-btn';
          filtersBtn.setAttribute('aria-expanded', 'false');
          filtersBtn.innerHTML =
            '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" y1="4" x2="14" y2="4"/><line x1="10" y1="4" x2="3" y2="4"/><circle cx="12" cy="4" r="2"/><line x1="21" y1="12" x2="12" y2="12"/><line x1="8" y1="12" x2="3" y2="12"/><circle cx="10" cy="12" r="2"/><line x1="21" y1="20" x2="16" y2="20"/><line x1="12" y1="20" x2="3" y2="20"/><circle cx="14" cy="20" r="2"/></svg>' +
            '<span>Filters</span><span class="shop-filters-n"></span>';
          filtersN = filtersBtn.querySelector('.shop-filters-n');
          filtersBtn.addEventListener('click', function () {
            side.classList.contains('open') ? closeSheet() : openSheet();
          });
          if (sortField && sortField.parentNode) sortField.parentNode.insertBefore(filtersBtn, sortField.nextSibling);
          else resultsBar.appendChild(filtersBtn);

          doneBtn = document.createElement('button');
          doneBtn.type = 'button';
          doneBtn.className = 'shop-filters-done';
          doneBtn.textContent = 'Show results';
          doneBtn.addEventListener('click', closeSheet);
          side.appendChild(doneBtn);

          document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
          window.addEventListener('resize', function () { if (!sheetActive()) closeSheet(); });
        }
        var userCategories = null;
        var catalogRevenue = null;

        var catalogTerms = null;
        var userTerms = null;

        var NAME_DF = { src: null, v: null };
        function nameWordCounts() {
          var cat = window.__CATALOG || [];
          if (NAME_DF.src === cat && NAME_DF.v) return NAME_DF.v;
          var c = Object.create(null);
          cat.forEach(function (p) {
            var seen = Object.create(null);
            String(p.title || '').toLowerCase().split(/[^a-z0-9]+/).forEach(function (w) {
              if (w && !seen[w]) { seen[w] = 1; c[w] = (c[w] || 0) + 1; }
            });
          });
          NAME_DF = { src: cat, v: { n: cat.length, c: c } };
          return NAME_DF.v;
        }

        var exploreId = null;
        function rankGamma(k) {
          if (k < 1) return rankGamma(k + 1) * Math.pow(Math.random(), 1 / k);
          var d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
          for (;;) {
            var x, v;
            do { var u1 = Math.random() || 1e-12, u2 = Math.random(); x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0);
            v = v * v * v;
            var u = Math.random();
            if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
          }
        }
        function rankBetaSample(a, b) { var x = rankGamma(Math.max(a, 1e-3)), y = rankGamma(Math.max(b, 1e-3)); return x / (x + y); }
        function conversionScore(el) {
          var shared = catalogDemand && catalogDemand[el.getAttribute('data-id')];
          if (shared && shared.score != null) return shared.score;
          var priorityBoost = el.getAttribute('data-priority') === 'yes' ? 200 : 0;
          var rating = parseFloat(el.getAttribute('data-rating')) || 0;
          var reviews = parseFloat(el.getAttribute('data-reviews')) || 0;
          var price = parseFloat(el.getAttribute('data-price')) || 0;
          var was = parseFloat(el.getAttribute('data-was')) || 0;
          var created = Date.parse(el.getAttribute('data-created')) || 0;

          var social = 0;
          if (reviews > 0) {
            var bayes = (rating * reviews + 4.5 * 3) / (reviews + 3);
            social = (bayes - 4.5) * 40 + Math.log(1 + reviews) * 8;
          }

          var saleBoost = 0;
          if (was > price && was > 0) {
            var pct = (1 - price / was) * 100;
            saleBoost = 6 + pct * 0.15;
          }

          var rel = catalogDemand && catalogDemand[el.getAttribute('data-id')];
          if (rel && rel.released && (!created || rel.released < created)) created = rel.released;
          var recencyBoost = 0;
          if (created) {
            var daysOld = (Date.now() - created) / 86400000;
            recencyBoost = Math.max(0, 20 - daysOld / 3);
          }

          var priceWeight = Math.log(1 + price) * 4;


          var revenueBoost = 0;
          if (catalogRevenue) {
            var rank = catalogRevenue[el.getAttribute('data-id')] || 0;
            if (rank > 0) revenueBoost = rank * 10;
          }

          var resellBoost = el.getAttribute('data-resell') === 'yes' ? 8 : 0;

          var demandBoost = 0;
          if (catalogDemand) {
            var dm = catalogDemand[el.getAttribute('data-id')];
            if (dm) demandBoost = (dm.sales || 0) * 120 + dm.bbb * 12 + dm.views * 10;
          }

          return priorityBoost + social + saleBoost + recencyBoost + priceWeight + revenueBoost + resellBoost + demandBoost;
        }

        function own(o, k) { return o && Object.prototype.hasOwnProperty.call(o, k) ? Number(o[k]) || 0 : 0; }
        function interestScore(el, si) {
          var w = 0, catKey = el.getAttribute('data-catlabel') || '';
          if (si) {
            var catMax = 0; for (var ck in si.cats) { if (own(si.cats, ck) > catMax) catMax = own(si.cats, ck); }
            if (catMax > 0 && own(si.cats, catKey)) w += 0.3 * (own(si.cats, catKey) / catMax);
            var df = nameWordCounts(), words = 0, once = Object.create(null);
            var nameEl = el.querySelector('.p-name');
            (nameEl ? nameEl.textContent : '').toLowerCase().split(/[^a-z0-9]+/).forEach(function (t) {
              if (!t || once[t]) return;
              once[t] = 1;
              var n = own(si.terms, t), c = df.c[t] || 0;
              if (n > 0 && c > 0) words += Math.min(n, 3) * Math.log(df.n / c);
            });
            w += Math.min(1, words / 12);
          }
          if (userCategories && userCategories.size && userCategories.has('Roblox|' + catKey)) w += 0.3;
          if (userTerms && userTerms.size && catalogTerms) {
            var terms = catalogTerms[el.getAttribute('data-id')];
            if (terms && terms.some(function (t) { return userTerms.has(t); })) w += 0.4;
          }
          return w;
        }
        var pendingRankingSignals = { cats: true, catTerms: true, userTerms: true, revenue: true, demand: true };
        var catalogDemand = null;
        var gridRevealed = false;
        function signalSettled(key) {
          delete pendingRankingSignals[key];
          if (Object.keys(pendingRankingSignals).length === 0) revealGrid();
        }
        var revealSafetyTimer = setTimeout(revealGrid, 2500);
        function loadUserCategories() {
          if (!window.coldSupabase) { signalSettled('cats'); return; }
          window.coldSupabase.auth.getSession().then(function (res) {
            var session = res && res.data && res.data.session;
            if (!session) return;
            return window.coldSupabase.rpc('get_user_categories', { p_user_id: session.user.id }).then(function (r) {
              var rows = r.data || [];
              if (!rows.length) return;
              userCategories = new Set(rows.map(function (row) { return row.platform + '|' + row.cat; }));
            });
          }).catch(function () {}).then(function () { signalSettled('cats'); });
        }
        loadUserCategories();
        function loadCatalogTerms() {
          if (!window.coldSupabase) { signalSettled('catTerms'); return; }
          window.coldSupabase.rpc('catalog_signal_terms', {}).then(function (r) {
            var rows = r.data || [];
            if (!rows.length) return;
            var map = {};
            rows.forEach(function (row) { map[row.product_slug] = row.terms || []; });
            catalogTerms = map;
          }).catch(function () {}).then(function () { signalSettled('catTerms'); });
        }
        loadCatalogTerms();
        function loadUserTerms() {
          if (!window.coldSupabase) { signalSettled('userTerms'); return; }
          window.coldSupabase.auth.getSession().then(function (res) {
            var session = res && res.data && res.data.session;
            if (!session) return;
            return window.coldSupabase.rpc('get_user_signal_terms', { p_user_id: session.user.id }).then(function (r) {
              var terms = r.data || [];
              if (!terms.length) return;
              userTerms = new Set(terms);
            });
          }).catch(function () {}).then(function () { signalSettled('userTerms'); });
        }
        loadUserTerms();
        function loadCatalogRevenue() {
          if (!window.coldSupabase) { signalSettled('revenue'); return; }
          window.coldSupabase.rpc('catalog_revenue_rank', {}).then(function (r) {
            var rows = r.data || [];
            if (!rows.length) return;
            var map = {};
            rows.forEach(function (row) { map[row.product_slug] = Number(row.rank) || 0; });
            catalogRevenue = map;
          }).catch(function () {}).then(function () { signalSettled('revenue'); });
        }
        loadCatalogRevenue();
        function loadCatalogDemand() {
          if (!window.coldSupabase) { signalSettled('demand'); return; }
          (window.__demandP || window.coldSupabase.rpc('catalog_demand_signals', {})).then(function (r) {
            var rows = r.data || [];
            if (!rows.length) return;
            var map = {};
            rows.forEach(function (row) {
              map[row.product_slug] = { bbb: Number(row.bbb_rank) || 0, views: Number(row.views_rank) || 0, sales: Number(row.sales_rank) || 0, released: Date.parse(row.released_at) || 0,
                score: row.score == null ? null : Number(row.score), imp: Number(row.imp30) || 0, clk: Number(row.clk30) || 0 };
            });
            catalogDemand = map;
            if (gridRevealed && (sortMode === 'popular' || sortMode === 'newest' || sortMode === 'oldest')) refilter(true);
          }).catch(function () {}).then(function () { signalSettled('demand'); });
        }
        loadCatalogDemand();
        function sortMatches(arr) {
          const mode = sortMode || 'recommended';
          if (mode === 'recommended') {
            var si = window.__interest ? window.__interest.get() : null;
            var seen = (si && si.seen) || {};
            var ownedReady = window.__coldOwned && window.__coldOwned.ready();
            const withScore = arr.map(function (p, i) {
              var id = p.getAttribute('data-id'), s = conversionScore(p);
              var owned = ownedReady && window.__coldOwned.has(id);
              if (owned) s -= (p.getAttribute('data-resell') === 'yes' && !window.__coldOwned.has(id, 'resell')) ? 60 : 1000;
              var nameEl = p.querySelector('.p-name'), pack = window.__isPack ? window.__isPack(nameEl ? nameEl.textContent : '') : false;
              return { p: p, i: i, s: s, w: interestScore(p, si), owned: owned, pack: pack,
                fam: (p.getAttribute('data-catlabel') || '') + '|' + (pack ? 'pack' : 'single') };
            });
            withScore.sort(function (a, b) { return (b.s - a.s) || (a.i - b.i); });
            withScore.forEach(function (m, g) { m.g = g; });
            var picks = withScore.filter(function (m) { return m.w >= 0.25 && !m.owned && !own(seen, m.p.getAttribute('data-id')); })
              .sort(function (a, b) { var wa = a.w * (a.pack ? 1.4 : 1), wb = b.w * (b.pack ? 1.4 : 1); return ((b.s + 150 * wb) - (a.s + 150 * wa)) || (a.i - b.i); });
            var ordered = [], used = new Set(), pi = 0, famCount = {}, catCount = {};
            function varietyCost(m) {
              var cat = m.fam.split('|')[0];
              return Math.min(45, 8 * (famCount[m.fam] || 0) + 3 * ((catCount[cat] || 0) - (famCount[m.fam] || 0)));
            }
            while (ordered.length < withScore.length) {
              var m = null, pos = ordered.length;
              if (pos % PER_PAGE === 0) { famCount = {}; catCount = {}; }
              if (pi < picks.length && pos % 4 === 2) {
                var pageEnd = (Math.floor(pos / PER_PAGE) + 1) * PER_PAGE;
                while (pi < picks.length && (used.has(picks[pi].p) || picks[pi].g < pageEnd)) pi++;
                if (pi < picks.length) m = picks[pi++];
              }
              if (!m) {
                var best = null, bestV = -Infinity, looked = 0;
                for (var k = 0; k < withScore.length && looked < 10; k++) {
                  var c = withScore[k];
                  if (used.has(c.p)) continue;
                  looked++;
                  var v = c.s - varietyCost(c);
                  if (v > bestV) { bestV = v; best = c; }
                }
                m = best;
              }
              used.add(m.p);
              ordered.push(m.p);
              famCount[m.fam] = (famCount[m.fam] || 0) + 1;
              var mc = m.fam.split('|')[0]; catCount[mc] = (catCount[mc] || 0) + 1;
            }
            if (ordered.length > PER_PAGE + 2 && catalogDemand) {
              var pool = ordered.slice(PER_PAGE).filter(function (el) { return !(ownedReady && window.__coldOwned.has(el.getAttribute('data-id'))); });
              var lo = Infinity, hi = -Infinity;
              pool.forEach(function (el) { var d = catalogDemand[el.getAttribute('data-id')]; var sc = d && d.score != null ? d.score : 0; if (sc < lo) lo = sc; if (sc > hi) hi = sc; });
              var pickEl = exploreId ? pool.filter(function (el) { return el.getAttribute('data-id') === exploreId; })[0] || null : null, pickV = pickEl ? 2 : -1;
              if (!pickEl) pool.forEach(function (el) {
                var d = catalogDemand[el.getAttribute('data-id')] || {};
                var q = hi > lo ? ((d.score != null ? d.score : lo) - lo) / (hi - lo) : 0.5;
                var prior = 0.02 + 0.04 * q, imp = d.imp || 0, clk = Math.min(d.clk || 0, imp);
                var v = rankBetaSample(prior * 50 + clk, (1 - prior) * 50 + (imp - clk));
                if (v > pickV) { pickV = v; pickEl = el; }
              });
              if (pickEl) {
                ordered.splice(ordered.indexOf(pickEl), 1);
                ordered.splice(3, 0, pickEl);
                exploreId = pickEl.getAttribute('data-id');
              }
            }
            return ordered;
          }
          if (mode === 'newest' || mode === 'oldest') {
            const withDate = arr.map(function (p, i) { return { p: p, i: i, t: ((catalogDemand && catalogDemand[p.getAttribute('data-id')]) || {}).released || Date.parse(p.getAttribute('data-created')) || 0 }; });
            withDate.sort(function (a, b) { return mode === 'newest' ? (b.t - a.t) || (a.i - b.i) : (a.t - b.t) || (a.i - b.i); });
            return withDate.map(function (m) { return m.p; });
          }
          const withMeta = arr.map(function (p, i) {
            return {
              p: p, i: i,
              price: filterPrice(p),
              popularity: (function (d) { return d ? (d.sales || 0) * 1000 + (d.views || 0) : 0; })(catalogDemand && catalogDemand[p.getAttribute('data-id')]),
              rating: parseFloat(p.getAttribute('data-rating')) || 0,
              reviews: parseFloat(p.getAttribute('data-reviews')) || 0
            };
          });
          withMeta.sort(function (a, b) {
            if (mode === 'price-asc') return (a.price - b.price) || (a.i - b.i);
            if (mode === 'price-desc') return (b.price - a.price) || (a.i - b.i);
            if (mode === 'popular') return (b.popularity - a.popularity) || (b.reviews - a.reviews) || (b.rating - a.rating) || (a.i - b.i);
            return a.i - b.i;
          });
          return withMeta.map(function (m) { return m.p; });
        }
        function renderPager(pages) {
          if (!pager) return;
          pager.innerHTML = '';
          if (pages <= 1) return;
          function btn(label, target, opts) {
            const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
            if (opts && opts.disabled) b.disabled = true;
            if (opts && opts.active) b.classList.add('active');
            else b.addEventListener('click', function () {
              page = target; refilter(false);
              try { window.scrollTo({ top: Math.max(0, shop.getBoundingClientRect().top + window.scrollY - 90), behavior: 'smooth' }); } catch (_) {}
            });
            return b;
          }
          pager.appendChild(btn('‹', page - 1, { disabled: page === 1 }));
          const span = Math.min(4, pages);
          const first = Math.max(1, Math.min(page - 1, pages - span + 1));
          for (let i = first; i < first + span; i++) pager.appendChild(btn(String(i), i, { active: i === page }));
          pager.appendChild(btn('›', page + 1, { disabled: page === pages }));
        }
        function cardRobuxOff(id) { var p = (window.__CATALOG || []).filter(function (c) { return c.id === id; })[0]; return !!(p && p.robuxDisabled); }
        function cardRobuxPrice(id) {
          var p = (window.__CATALOG || []).filter(function (c) { return c.id === id; })[0];
          return p && p.robuxPrice > 0 ? p.robuxPrice : null;
        }
        function cardResellRobuxPrice(id) {
          var p = (window.__CATALOG || []).filter(function (c) { return c.id === id; })[0];
          return p && p.resellRobuxPrice > 0 ? p.resellRobuxPrice : null;
        }
        function syncCardPricing(card) {
          var priceRow = card.querySelector('.p-price-row');
          if (!priceRow) return;
          var resell = card.getAttribute('data-resell') === 'yes';
          var robuxMode = window.__currencyMode ? window.__currencyMode() === 'robux' : false;
          var showResell = onResell && resell;
          card.setAttribute('data-lic-mode', showResell ? 'resell' : 'standard');
          if (showResell) {
            var resellUsd = Number(card.getAttribute('data-resell-price'));
            var robuxOff = true;
            var rbxResell = robuxMode && !robuxOff ? cardResellRobuxPrice(card.getAttribute('data-id')) : null;
            var text = robuxMode && !robuxOff
              ? (rbxResell != null ? ('R$ ' + Math.round(rbxResell).toLocaleString('en-US')) : (window.__robux ? window.__robux(resellUsd) : ('$' + resellUsd)))
              : ((robuxOff && window.__fiat) ? window.__fiat(resellUsd) : (window.__money ? window.__money(resellUsd) : ('$' + resellUsd)));
            priceRow.innerHTML = '<span class="p-price" data-usd="' + resellUsd + '">' + text + '</span>';
          } else {
            var was = card.getAttribute('data-was');
            var baseUsd = Number(card.getAttribute('data-price'));
            var robuxOff2 = cardRobuxOff(card.getAttribute('data-id'));
            var rbx = robuxMode && !robuxOff2 ? cardRobuxPrice(card.getAttribute('data-id')) : null;
            var baseText = baseUsd <= 0
              ? 'Free'
              : (rbx != null ? ('R$ ' + Math.round(rbx).toLocaleString('en-US')) : ((robuxOff2 && window.__fiat) ? window.__fiat(baseUsd) : (window.__money ? window.__money(baseUsd) : ('$' + baseUsd))));
            priceRow.innerHTML = (was ? '<span class="p-was">' + ((robuxOff2 && window.__fiat) ? window.__fiat(Number(was)) : (window.__money ? window.__money(Number(was)) : ('$' + was))) + '</span>' : '') + '<span class="p-price" data-usd="' + baseUsd + '">' + baseText + '</span>';
          }
        }
        const bundlesEl = document.getElementById('shopBundles');
        function bundleCardHtml(v) { return window.__bundleTileHtml(v); }
        function bundlesForShop() {
          return (window.__bundleViews ? window.__bundleViews() : []).filter(function (v) {
            if (onResell || v.cover.platform !== 'Roblox') return false;
            if (!query) return true;
            return v.title.toLowerCase().indexOf(query) >= 0 ||
              v.prods.some(function (x) { return x.title.toLowerCase().indexOf(query) >= 0; });
          });
        }
        function paintBundles() {
          const on = curCat === 'bundles' && !!bundlesEl;
          if (grid) grid.style.display = on ? 'none' : '';
          if (pager) pager.style.display = on ? 'none' : '';
          if (!bundlesEl) return 0;
          bundlesEl.hidden = !on;
          if (!on) return 0;
          const list = bundlesForShop();
          bundlesEl.innerHTML = list.map(bundleCardHtml).join('');
          if (empty) { empty.textContent = 'No bundles match your search.'; empty.hidden = list.length > 0; }
          if (countEl) countEl.textContent = list.length + (list.length === 1 ? ' bundle' : ' bundles');
          return list.length;
        }
        ['currencychange', 'coldd:bundles-changed'].forEach(function (ev) {
          (ev === 'currencychange' ? window : document).addEventListener(ev, function () { if (curCat === 'bundles') paintBundles(); });
        });
        if (bundlesEl && window.__wireBundleGrid) window.__wireBundleGrid(bundlesEl);

        var lastListKey = '', listTimer = null, shownIds = [], shownStart = 0;
        function logListView(visible, start) {
          shownIds = visible.map(function (el) { return el.getAttribute('data-id'); });
          shownStart = start;
          if (!window.coldTrack || !gridRevealed || !shownIds.length) return;
          var key = shownIds.join(',') + '#' + start;
          if (key === lastListKey) return;
          clearTimeout(listTimer);
          listTimer = setTimeout(function () {
            lastListKey = key;
            window.coldTrack('list_view', { list: 'shop', ids: shownIds, page: Math.floor(start / PER_PAGE) + 1, explore: (sortMode || 'recommended') === 'recommended' ? exploreId : null });
          }, 1500);
        }
        if (grid) grid.addEventListener('click', function (e) {
          var card = e.target.closest ? e.target.closest('.product') : null;
          if (!card || !grid.contains(card) || e.target.closest('button')) return;
          var id = card.getAttribute('data-id'), at = shownIds.indexOf(id);
          if (window.__queueClick) window.__queueClick({ id: id, pos: at >= 0 ? shownStart + at : null, list: 'shop' });
        }, true);
        var orderCache = { key: '', list: null };
        function stableOrder(arr) {
          var key = (sortMode || 'recommended') + '|' + (catalogDemand ? 1 : 0) + '|' +
            (window.__coldOwned && window.__coldOwned.ready() ? 1 : 0) + '|' +
            arr.map(function (p) { return p.getAttribute('data-id'); }).join(',');
          if (orderCache.key !== key || !orderCache.list) orderCache = { key: key, list: sortMatches(arr) };
          return orderCache.list;
        }
        function refilter(resetPage) {
          if (resetPage) page = 1;
          if (curCat === 'bundles') {
            const n = paintBundles();
            if (clearBtn) clearBtn.hidden = !isFiltered();
            syncFilterSheet(n);
            return;
          }
          if (bundlesEl && !bundlesEl.hidden) {
            grid.style.display = ''; if (pager) pager.style.display = '';
            bundlesEl.hidden = true; if (empty) empty.textContent = 'No products match your filters.';
          }
          const matched = stableOrder(products.filter(matches));
          const pages = Math.max(1, Math.ceil(matched.length / PER_PAGE));
          if (page > pages) page = pages;
          const start = (page - 1) * PER_PAGE;
          const visible = matched.slice(start, start + PER_PAGE);
          products.forEach(function (p) { p.style.display = 'none'; });
          visible.forEach(function (p) { p.style.display = ''; grid.appendChild(p); syncCardPricing(p); });
          if (window.__stampSaleBadges) window.__stampSaleBadges(grid);
          if (window.__coldOwned.ready()) markOwned();
          if (empty) empty.hidden = matched.length > 0;
          logListView(visible, start);
          renderPager(pages);
          if (countEl) {
            countEl.textContent = matched.length === products.length
              ? matched.length + (matched.length === 1 ? ' result' : ' results')
              : 'Showing ' + matched.length + ' of ' + products.length + ' results';
          }
          if (clearBtn) clearBtn.hidden = !isFiltered();
          syncFilterSheet(matched.length);
        }
        function setCat(cat) { if (cat === 'resell') { onResell = true; if (resellBox) resellBox.checked = true; cat = 'all'; } curCat = cat; curSub = null; syncCats(); refilter(true); applyCatSeo(cat); syncFilterUrl(); }
        function setSub(cat, sub) { curCat = cat; curSub = sub; syncCats(); refilter(true); applyCatSeo(cat); syncFilterUrl(); }
        function syncFilterUrl() {
          try {
            var params = new URLSearchParams(location.search);
            params.delete('cat');
            if (onResell) params.set('resell', '1'); else params.delete('resell');
            if (onFree) params.set('free', '1'); else params.delete('free');
            history.replaceState(null, '', base + (curCat === 'all' ? '' : '/' + curCat + '/') + (params.toString() ? '?' + params.toString() : ''));
          } catch (_) {}
        }
        shop.__applyCat = setCat;

        if (chips) chips.addEventListener('click', function (e) {
          const c = e.target.closest('.chip'); if (!c) return;
          setCat(c.getAttribute('data-cat'));
          syncFilterUrl();
        });
        if (sideCats) sideCats.querySelectorAll('.fc-subs').forEach(function (subs) {
          if (subs.querySelector(':scope > .fc-subs-inner')) return;
          const inner = document.createElement('div');
          inner.className = 'fc-subs-inner';
          while (subs.firstChild) inner.appendChild(subs.firstChild);
          subs.appendChild(inner);
        });
        if (sideCats) sideCats.addEventListener('click', function (e) {
          const sub = e.target.closest('.fc-sub');
          if (sub) { setSub(sub.getAttribute('data-cat'), sub.getAttribute('data-subcat')); return; }
          const c = e.target.closest('.fc-cat'); if (!c) return;
          const group = c.closest('.fc-cat-group');
          sideCats.querySelectorAll('.fc-cat-group.open').forEach(function (g) {
            if (g !== group) { g.classList.remove('open'); var s = g.querySelector('.fc-subs'); if (s) s.hidden = true; }
          });
          if (group) {
            const willOpen = !group.classList.contains('open');
            group.classList.toggle('open', willOpen);
            const subs = group.querySelector('.fc-subs'); if (subs) subs.hidden = !willOpen;
          }
          setCat(c.getAttribute('data-cat'));
        });
        if (searchEl) searchEl.addEventListener('input', function () { query = searchEl.value.trim().toLowerCase(); refilter(true); });
        function onRange() {
          lo = Math.min(+prMin.value, +prMax.value);
          hi = Math.max(+prMin.value, +prMax.value);
          paintRange(); refilter(true);
        }
        if (prMin && prMax) { prMin.addEventListener('input', onRange); prMax.addEventListener('input', onRange); }
        function onPriceBox() {
          let a = parseFloat(prMinVal.value); let b = parseFloat(prMaxVal.value);
          if (isNaN(a)) a = 0;
          if (isNaN(b)) b = maxPrice;
          a = Math.max(0, Math.min(a, maxPrice));
          b = Math.max(0, Math.min(b, maxPrice));
          lo = Math.min(a, b); hi = Math.max(a, b);
          if (prMin && prMax) { prMin.value = lo; prMax.value = hi; }
          paintRange(); refilter(true);
        }
        if (prMinVal && prMaxVal) {
          prMinVal.addEventListener('change', onPriceBox);
          prMaxVal.addEventListener('change', onPriceBox);
          [prMinVal, prMaxVal].forEach(function (el) {
            el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
          });
        }
        window.addEventListener('currencychange', function () { products.forEach(syncCardPricing); if (window.__stampSaleBadges) window.__stampSaleBadges(grid); });

        if (saleBox) saleBox.addEventListener('change', function () { onSale = saleBox.checked; refilter(true); });
        if (freeBox) freeBox.addEventListener('change', function () { onFree = freeBox.checked; syncFilterUrl(); refilter(true); });
        if (resellBox) resellBox.addEventListener('change', function () { onResell = resellBox.checked; syncFilterUrl(); refilter(true); });

        function closeSort() { if (sortField) sortField.classList.remove('open'); if (sortMenu) sortMenu.hidden = true; if (sortBtn) sortBtn.setAttribute('aria-expanded', 'false'); }
        function openSort() { if (sortField) sortField.classList.add('open'); if (sortMenu) sortMenu.hidden = false; if (sortBtn) sortBtn.setAttribute('aria-expanded', 'true'); if (sortMenu) window.__coldMenuFit && window.__coldMenuFit(sortMenu, sortField || sortBtn); }
        function setSort(mode, label) {
          sortMode = mode;
          if (sortBtnVal) sortBtnVal.textContent = label;
          sortOpts.forEach(function (o) {
            var active = o.getAttribute('data-sort') === mode;
            o.classList.toggle('active', active);
            o.setAttribute('aria-selected', active ? 'true' : 'false');
          });
          refilter(true);
        }
        if (sortBtn) sortBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (sortMenu && sortMenu.hidden) openSort(); else closeSort();
        });
        sortOpts.forEach(function (o) {
          o.addEventListener('click', function () {
            var label = o.querySelector('span') ? o.querySelector('span').textContent : o.textContent;
            setSort(o.getAttribute('data-sort'), label);
            closeSort();
          });
        });
        document.addEventListener('click', function (e) { if (sortField && !sortField.contains(e.target)) closeSort(); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSort(); });

        if (clearBtn) clearBtn.addEventListener('click', function () {
          curCat = 'all'; curSub = null; query = ''; lo = 0; hi = maxPrice; onSale = false; onFree = false; onResell = false;
          if (searchEl) searchEl.value = '';
          if (saleBox) saleBox.checked = false;
          if (freeBox) freeBox.checked = false;
          if (resellBox) resellBox.checked = false;
          syncCats(); paintRange(); refilter(true);
          try { history.replaceState(null, '', base); } catch (_) {}
        });

        paintRange();
        function revealGrid() {
          if (gridRevealed) return;
          gridRevealed = true;
          clearTimeout(revealSafetyTimer);
          const initial = new URLSearchParams(location.search).get('cat') || pathCat;
          onFree = new URLSearchParams(location.search).get('free') === '1';
          if (freeBox) freeBox.checked = onFree;
          onResell = initial === 'resell' || new URLSearchParams(location.search).get('resell') === '1';
          if (resellBox) resellBox.checked = onResell;
          const initSel = initial && window.CSS && CSS.escape ? CSS.escape(initial) : '';
          const hasInit = initSel && ((chips && chips.querySelector('.chip[data-cat="' + initSel + '"]')) || (sideCats && sideCats.querySelector('.fc-cat[data-cat="' + initSel + '"]')));
          setCat(hasInit ? initial : 'all');

          const requestedSort = new URLSearchParams(location.search).get('sort');
          const initialSort = requestedSort === 'featured' ? 'popular' : requestedSort;
          const initialSortOpt = initialSort && sortOpts.filter(function (o) { return o.getAttribute('data-sort') === initialSort; })[0];
          if (initialSortOpt) {
            var initialSortLabel = initialSortOpt.querySelector('span') ? initialSortOpt.querySelector('span').textContent : initialSortOpt.textContent;
            setSort(initialSort, initialSortLabel);
          }

          grid.hidden = false;
          var gridLoading = document.getElementById('gridLoading');
          if (gridLoading) gridLoading.hidden = true;
        }
      });
    })();

    if (!window.__singleFile) {
      const mainEl = document.querySelector('main');
      document.addEventListener('click', function (e) {
        const a = e.target.closest('a'); if (!a || a.target === '_blank') return;
        const href = a.getAttribute('href') || '';
        if (!/^\/(assets|about)?(\?|#|$)/.test(href)) return;

        const here = location.pathname.split('/').pop() || '/';
        const target = href.split(/[?#]/)[0] || '/';
        if (href.charAt(0) === '#' || (target === here && href.indexOf('#') !== -1 && href.indexOf('?') === -1)) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        e.preventDefault();
        if (mainEl) mainEl.classList.add('page-leaving');
        setTimeout(function () { location.href = href; }, 165);
      });

      window.addEventListener('pageshow', function (ev) {
        if (ev.persisted && mainEl) mainEl.classList.remove('page-leaving');
      });
    }

    (function () {
      const cards = document.querySelectorAll('a.tile, a.asset-visual');
      if (!cards.length) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      cards.forEach(function (card) {
        card.addEventListener('pointerdown', function (e) {
          card.classList.add('is-pressing');
          if (reduce) return;
          const r = card.getBoundingClientRect();
          const rip = document.createElement('span');
          rip.className = 'card-ripple';
          rip.style.setProperty('--rx', (e.clientX - r.left) + 'px');
          rip.style.setProperty('--ry', (e.clientY - r.top) + 'px');
          card.appendChild(rip);
          setTimeout(function () { rip.remove(); }, 640);
        });
        const release = function () { card.classList.remove('is-pressing'); };
        card.addEventListener('pointerup', release);
        card.addEventListener('pointerleave', release);
        card.addEventListener('pointercancel', release);
      });
    })();

    (function () {
      var KEY = 'coldd_cart_v1';
      function normalizeCart(arr) { return (arr || []).map(function (i) { i.qty = 1; return i; }); }
      var ownedAddonsP = null;
      window.__loadOwnedAddons = function (force) {
        if (ownedAddonsP && !force) return ownedAddonsP;
        if (!window.coldSupabase) return Promise.resolve({});
        ownedAddonsP = Promise.all([
          window.coldSupabase.from('order_addons').select('id, addon_id, orders!inner(status)').eq('orders.status', 'paid'),
          window.__coldGiftOrders()
        ]).then(function (rs) {
            var r = rs[0], m = {};
            rs[1].forEach(function (o) { if (o.status === 'paid') (o.order_addons || []).forEach(function (a) { if (a.addon_id) m[a.addon_id] = a.id; }); });
            ((r && !r.error && r.data) || []).forEach(function (row) { if (row.addon_id) m[row.addon_id] = row.id; });
            return m;
          }, function () { return {}; });
        return ownedAddonsP;
      };
      window.__coldRepriceCart = function (arr) {
        if (!window.__CATALOG_OK) return arr;
        var byId = {};
        (window.__CATALOG || []).forEach(function (p) { byId[p.id] = p; });
        var list = (arr || []).filter(function (i) {
          var id = String(i.id);
          var base = id.replace(/--(resell|bundle|crosssell|addons)$/, '');
          if (byId[base] && byId[base].priceNum <= 0) return false;
          if (base !== id && !/--resell$/.test(id)) return true;
          var p = byId[base];
          if (!p) return false;
          i.price = /--resell$/.test(id) ? (p.resellPrice != null ? p.resellPrice : Math.round(p.priceNum * 3)) : p.priceNum;
          return true;
        });
        var slugOf = function (i) { return String(i.crossSellSlug || i.id).replace(/--addons$/, '').replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, ''); };
        var pcts = window.__bundlePctMap ? window.__bundlePctMap(list.map(slugOf)) : {};
        var dealNow = Date.now(), present = {};
        list.forEach(function (i) { present[slugOf(i)] = true; });
        list.forEach(function (i) {
          var id = String(i.id), slug = slugOf(i), p = byId[slug];
          if (p && p.image) i.image = p.image;
          delete i.bundlePct;
          if (p && id.indexOf('--') === -1 && pcts[slug] > 0) {
            var bp = Math.round(p.priceNum * (1 - pcts[slug] / 100) * 100) / 100;
            if (bp < i.price) { i.price = bp; i.bundlePct = pcts[slug]; }
          }
          if (i.deal) {
            if (!(i.deal.until > dealNow) || id.indexOf('--') !== -1) delete i.deal;
            else {
              var allIn = i.deal.all != null && Array.isArray(i.deal.slugs) && i.deal.slugs.every(function (sl) { return present[sl]; });
              var dp = allIn ? i.deal.all : i.deal.each;
              if (dp != null && dp < i.price) i.price = dp;
            }
          }
          var was = p && id.indexOf('--') === -1 ? Math.max(Number(p.was) || 0, p.priceNum) : 0;
          if (was > i.price) i.was = was; else delete i.was;
          if (Array.isArray(i.addons) && i.addons.length && window.__ADDONS_OK) {
            i.addons = i.addons.map(function (a) {
              var cur = (window.__ADDON_BY_ID || {})[a.id];
              if (!cur || cur.slug !== slug) return null;
              return { id: cur.id, title: cur.title, usd: cur.usd, robux: cur.robux, ticket: cur.ticket };
            }).filter(Boolean);
            if (!i.addons.length) delete i.addons;
          }
        });
        var byPct = {};
        list.forEach(function (i) { if (i.bundlePct > 0 && byId[slugOf(i)]) (byPct[i.bundlePct] = byPct[i.bundlePct] || []).push(i); });
        Object.keys(byPct).forEach(function (k) {
          var g = byPct[k]; if (g.length < 2) return;
          var exact = g.map(function (i) { return byId[slugOf(i)].priceNum * (1 - Number(k) / 100); });
          var cents = exact.map(function (v) { return Math.floor(v * 100 + 1e-7); });
          var left = Math.round(exact.reduce(function (t, v) { return t + v; }, 0) * 100) - cents.reduce(function (t, c) { return t + c; }, 0);
          exact.map(function (v, n) { return { n: n, r: v * 100 - cents[n] }; }).sort(function (x, y) { return y.r - x.r; })
            .forEach(function (o) { if (left > 0) { cents[o.n]++; left--; } });
          g.forEach(function (i, n) { i.price = cents[n] / 100; });
        });
        return list;
      };
      var cart = [];
      try {
        var rawCart = localStorage.getItem(KEY) || '[]';
        cart = normalizeCart(window.__coldRepriceCart(JSON.parse(rawCart)));
        if (JSON.stringify(cart) !== rawCart) { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (_) {} }
      } catch (_) { cart = []; }

      var countEl = document.getElementById('cartCount');
      var headCount = document.getElementById('cartHeadCount');
      var fab = document.getElementById('cartFab');
      var fabTotal = document.getElementById('cartFabTotal');
      var drawer = document.getElementById('cartDrawer');
      var overlay = document.getElementById('cartOverlay');
      var itemsEl = document.getElementById('cartItems');
      var emptyEl = document.getElementById('cartEmpty');
      var subEl = document.getElementById('cartSubtotal');

      function save() {
        if (window.__coldRepriceCart) window.__coldRepriceCart(cart);
        stampRobux();
        try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (_) {}
        try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'drawer' } })); } catch (_) {}
        if (window.__coldAccountSync) window.__coldAccountSync.localChange();
      }
      function reloadCart() {
        try { cart = normalizeCart(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (_) { cart = []; }
        updateBadge(); renderCart();
      }
      window.addEventListener('coldd:cart-sync', function (e) {
        if (e.detail && e.detail.source === 'drawer') return;
        reloadCart();
        if (!(e.detail && e.detail.source === 'account') && window.__coldAccountSync) window.__coldAccountSync.localChange();
      });
      window.addEventListener('storage', function (e) {
        if (e.key === KEY || e.key === null) reloadCart();
      });

      window.__coldAccountSync = (function () {
        var SYNC_KEY = 'coldd_cart_sync', CUR_KEY = 'coldd_currency';
        var uid = null, pushTimer = null, lastPull = 0;
        function st() { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || 'null') || {}; } catch (e) { return {}; } }
        function setSt(o) { try { localStorage.setItem(SYNC_KEY, JSON.stringify(o)); } catch (e) {} }
        function curVal() { try { return localStorage.getItem(CUR_KEY) || ''; } catch (e) { return ''; } }
        function curAt() { try { return Number(localStorage.getItem(CUR_KEY + '_at')) || 0; } catch (e) { return 0; } }
        function push() {
          if (!uid || !window.coldSupabase) return;
          clearTimeout(pushTimer);
          pushTimer = setTimeout(function () {
            var s = st(); if (s.uid !== uid) return;
            var row = { user_id: uid, items: cart, items_at: new Date(s.at || Date.now()).toISOString(), updated_at: new Date().toISOString() };
            if (curVal() && curAt()) { row.currency = curVal(); row.currency_at = new Date(curAt()).toISOString(); }
            window.coldSupabase.from('user_carts').upsert(row, { onConflict: 'user_id' }).then(function () {}, function () {});
          }, 700);
        }
        function localChange() {
          if (!uid) return;
          if (st().uid !== uid) return;
          setSt({ uid: uid, at: Date.now() });
          push();
        }
        function pull(force) {
          if (!window.coldSupabase || (!force && Date.now() - lastPull < 5000)) return;
          lastPull = Date.now();
          window.coldSupabase.auth.getSession().then(function (r) {
            var sess = r && r.data && r.data.session;
            if (!sess) { uid = null; return; }
            uid = sess.user.id;
            return window.coldSupabase.from('user_carts').select('items, items_at, currency, currency_at').eq('user_id', uid).maybeSingle().then(function (res) {
              if (!res || res.error) return;
              var row = res.data || null, s = st();
              var items = row && Array.isArray(row.items) ? row.items.filter(function (i) { return i && i.id; }) : [];
              var serverAt = row && row.items_at ? Date.parse(row.items_at) : 0;
              var next = null, needPush = false;
              if (s.uid !== uid) {
                var have = {};
                cart.forEach(function (i) { have[i.id] = true; });
                next = cart.concat(items.filter(function (i) { return !have[i.id]; }));
                setSt({ uid: uid, at: Date.now() });
                needPush = true;
              } else if (serverAt > (s.at || 0)) {
                next = items;
                setSt({ uid: uid, at: serverAt });
              } else if ((s.at || 0) > serverAt) {
                needPush = true;
              }
              if (next && JSON.stringify(next.map(function (i) { return i.id; })) !== JSON.stringify(cart.map(function (i) { return i.id; }))) {
                cart = normalizeCart(window.__coldRepriceCart ? window.__coldRepriceCart(next) : next);
                stampRobux();
                try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {}
                updateBadge(); renderCart();
                try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'account' } })); } catch (e) {}
              }
              var rAt = row && row.currency_at ? Date.parse(row.currency_at) : 0;
              if (row && row.currency && rAt > curAt() && row.currency !== curVal() && window.__setCurrency) window.__setCurrency(row.currency, rAt);
              else if (curAt() > rAt && curVal()) needPush = true;
              if (needPush) push();
            });
          }).catch(function () {});
        }
        window.addEventListener('currencychange', function () { if (uid && st().uid === uid) push(); });
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') pull(); });
        try {
          if (window.coldSupabase && window.coldSupabase.auth.onAuthStateChange) {
            window.coldSupabase.auth.onAuthStateChange(function (ev) {
              if (ev === 'SIGNED_IN') pull(true);
              if (ev === 'SIGNED_OUT') uid = null;
            });
          }
        } catch (e) {}
        setTimeout(function () { pull(true); }, 0);
        return { pull: pull, localChange: localChange };
      })();
      function money(n) { return window.__money ? window.__money(n) : ('$' + n); }
      function count() { return cart.reduce(function (s, i) { return s + i.qty; }, 0); }
      function subtotal() { return cart.reduce(function (s, i) { return s + i.price * i.qty; }, 0); }
      function addonsUsd() { return cart.reduce(function (s, i) { return s + (i.addons || []).reduce(function (t, a) { return t + (Number(a.usd) || 0); }, 0); }, 0); }
      function addonsRobux() { return cart.reduce(function (s, i) { return s + (i.addons || []).reduce(function (t, a) { return t + (a.robux != null ? Number(a.robux) : Math.round((Number(a.usd) || 0) * 80)); }, 0); }, 0); }
      function addonMoney(a) {
        var robuxMode = window.__currencyMode && window.__currencyMode() === 'robux';
        if (robuxMode && a.robux != null) return 'R$ ' + Math.round(a.robux).toLocaleString('en-US');
        return money(a.usd);
      }

      var ROBUX_PER_USD_FALLBACK = 80;
      function catalogRobuxPrice(id, licence, bundlePct) {
        var raw = String(id);
        var baseId = raw.replace(/--(resell|bundle|crosssell)$/, '');
        var isResell = licence === 'resell' || /--resell$/.test(raw);
        var p = (window.__CATALOG || []).filter(function (c) { return c.id === baseId; })[0];
        if (!p) return null;
        if (isResell) {
          if (p.resellRobuxPrice > 0) return p.resellRobuxPrice;
          var usd = p.resellPrice != null ? p.resellPrice : p.priceNum * 3;
          return Math.round(usd * ROBUX_PER_USD_FALLBACK);
        }
        if (p.robuxPrice > 0) return bundlePct > 0 ? Math.round(p.robuxPrice * (1 - bundlePct / 100)) : p.robuxPrice;
        return null;
      }
      function itemUnitMoney(item) {
        if ((Number(item.price) || 0) <= 0) return 'Free';
        var robuxMode = window.__currencyMode && window.__currencyMode() === 'robux';
        var keep = window.__saleLineKeep(item);
        if (robuxMode) {
          var rbx = catalogRobuxPrice(item.id, item.licence, window.__rbxPct(item));
          if (rbx != null) return 'R$ ' + Math.round(rbx * keep).toLocaleString('en-US');
        }
        var usd = Math.round(item.price * keep * 100) / 100;
        if (window.__robuxOff && window.__robuxOff(item.id) && window.__fiat) return window.__fiat(usd);
        return money(usd);
      }
      function itemWasMoney(item) {
        var keep = window.__saleLineKeep(item);
        if ((!item.was && !(keep < 1)) || (Number(item.price) || 0) <= 0) return '';
        var robuxMode = window.__currencyMode && window.__currencyMode() === 'robux';
        var rbxNow = robuxMode ? catalogRobuxPrice(item.id, item.licence, window.__rbxPct(item)) : null;
        var txt;
        if (robuxMode && (rbxNow != null || !(keep < 1))) {
          var rbxWas = item.was ? window.__rbxWas(item.id, item.licence) || catalogRobuxPrice(item.id, item.licence) : rbxNow;
          if (rbxNow == null || rbxWas == null || rbxWas <= Math.round(rbxNow * keep)) return '';
          txt = 'R$ ' + Math.round(rbxWas).toLocaleString('en-US');
        } else {
          var was = item.was || item.price;
          txt = window.__robuxOff && window.__robuxOff(item.id) && window.__fiat ? window.__fiat(was) : money(was);
        }
        return ' <s class="ci-was">' + txt + '</s>';
      }
      function lineRobux(i) {
        if (i.addonOnly) return 0;
        var rbx = catalogRobuxPrice(i.id, i.licence, window.__rbxPct(i));
        return rbx != null ? rbx : Math.round((Number(i.price) || 0) * ROBUX_PER_USD_FALLBACK);
      }
      function stampRobux(list) {
        if (!window.__CATALOG_OK) return;
        (list || cart).forEach(function (i) { i.rbx = Math.round(lineRobux(i)); });
      }
      window.__coldStampCart = stampRobux;
      function subtotalMoney() {
        if (window.__currencyMode && window.__currencyMode() === 'robux') {
          var total = 0;
          cart.forEach(function (i) { total += lineRobux(i) * i.qty; });
          return 'R$ ' + Math.round(total + addonsRobux()).toLocaleString('en-US');
        }
        return money(subtotal() + addonsUsd());
      }
      function saleOffUsd() {
        return cart.reduce(function (t, i) { return t + Math.round(i.price * (1 - window.__saleLineKeep(i)) * 100) / 100 * i.qty; }, 0);
      }
      function orderOffUsd() {
        var sub = subtotal(), sale = saleOffUsd(), d = sale, tier = null;
        var afterSale = Math.round((sub - sale) * 100) / 100;
        for (var k = 0; k < SPEND_TIERS.length; k++) { if (afterSale >= SPEND_TIERS[k].minSubtotal) { tier = SPEND_TIERS[k]; break; } }
        if (tier) {
          var tierBase = cart.reduce(function (t, i) { return i.licence === 'resell' || /--resell$/.test(i.id) ? t : t + i.price * i.qty; }, 0);
          var tierOff = Math.round(tierBase * (tier.pct / 100) * 100) / 100;
          d = Math.round(sub * (1 - (1 - Math.min(1, sale / sub)) * (1 - Math.min(1, tierOff / sub))) * 100) / 100;
        }
        return Math.min(d, sub);
      }
      function orderRobuxTotal() {
        var after = 0;
        cart.forEach(function (i) {
          var rbx = catalogRobuxPrice(i.id, i.licence, window.__rbxPct(i));
          if (rbx == null) rbx = Math.round(i.price * ROBUX_PER_USD_FALLBACK);
          after += Math.round(rbx * i.qty * window.__saleLineKeep(i));
        });
        var pct = 0, desc = SPEND_TIERS.slice().sort(function (a, b) { return b.minRobux - a.minRobux; });
        for (var k = 0; k < desc.length; k++) { if (after >= desc[k].minRobux) { pct = desc[k].pct; break; } }
        return Math.max(0, after - Math.round(after * (pct / 100))) + addonsRobux();
      }
      function savedMoney() {
        if (window.__currencyMode && window.__currencyMode() === 'robux') {
          var full = 0;
          cart.forEach(function (i) { full += lineRobux(i) * i.qty; });
          var rsave = Math.round(full + addonsRobux()) - Math.round(orderRobuxTotal());
          return rsave > 0 ? 'R$ ' + rsave.toLocaleString('en-US') : '';
        }
        var usave = Math.round(Math.min(orderOffUsd(), subtotal()) * 100) / 100;
        return usave > 0.004 ? money(usave) : '';
      }
      function orderTotalMoney() {
        if (window.__currencyMode && window.__currencyMode() === 'robux') return 'R$ ' + Math.round(orderRobuxTotal()).toLocaleString('en-US');
        return money(Math.max(0, subtotal() - orderOffUsd()) + addonsUsd());
      }

      var SPEND_TIERS = [
        { minSubtotal: 200, minRobux: 50000, pct: 25 },
        { minSubtotal: 100, minRobux: 26000, pct: 20 },
        { minSubtotal: 75, minRobux: 20000, pct: 15 },
        { minSubtotal: 50, minRobux: 13000, pct: 10 },
        { minSubtotal: 30, minRobux: 8000, pct: 5 }
      ];
      var TIER_REL_KEY = 'coldd_tier_rel_v1';
      var tierRel = { mem: {}, inflight: {}, waitUntil: {} };
      var tierPickStick = { key: '', id: '' };
      var tierNudgeHeld = false;
      function tierSlugs() {
        return cart.map(function (i) { return i.id.replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, ''); }).sort();
      }
      function tierRelStored(sig) {
        try {
          var all = JSON.parse(localStorage.getItem(TIER_REL_KEY) || '{}') || {};
          var e = all[sig];
          return e && Array.isArray(e.l) && Date.now() - e.t < 21600000 ? e.l : null;
        } catch (_) { return null; }
      }
      function tierRelStore(sig, list, rows) {
        try {
          var all = JSON.parse(localStorage.getItem(TIER_REL_KEY) || '{}') || {};
          all[sig] = { t: Date.now(), l: list, r: rows };
          Object.keys(all).sort(function (a, b) { return all[b].t - all[a].t; }).slice(12).forEach(function (k) { delete all[k]; });
          localStorage.setItem(TIER_REL_KEY, JSON.stringify(all));
        } catch (_) {}
      }
      function tierRelevance() {
        var slugs = tierSlugs();
        var sig = slugs.join(',');
        if (!sig) return null;
        if (tierRel.mem[sig]) return tierRel.mem[sig];
        var stored = tierRelStored(sig);
        if (stored) { tierRel.mem[sig] = stored; return stored; }
        if (!tierRel.inflight[sig] && window.coldSupabase) {
          tierRel.inflight[sig] = true;
          tierRel.waitUntil[sig] = Date.now() + 3000;
          setTimeout(function () { if (tierSlugs().join(',') === sig) renderTierProgress(); }, 3050);
          window.coldSupabase.rpc('get_checkout_cross_sell', { p_slugs: slugs, p_limit: 25, p_interest: (window.__interest ? window.__interest.get() : {}) })
            .then(function (r) {
              var data = (r && r.data) || [];
              var list = data.map(function (x) { return x.product_slug; });
              tierRel.mem[sig] = list;
              if (r && !r.error) tierRelStore(sig, list, data.map(function (x) { return [x.product_slug, x.list_price_usd, x.deal_price_usd]; }));
            }).catch(function () { tierRel.mem[sig] = []; }).then(function () {
              delete tierRel.inflight[sig];
              if (tierSlugs().join(',') === sig) renderTierProgress();
            });
        }
        return null;
      }
      function tierRelWaiting() {
        var sig = tierSlugs().join(',');
        return !!sig && !tierRel.mem[sig] && !!tierRel.inflight[sig] && Date.now() < (tierRel.waitUntil[sig] || 0);
      }
      function cheapestGapCloser(remaining, useRobux, rel, preferId) {
        var cat = window.__CATALOG || [];
        var cartIds = {};
        cart.forEach(function (i) { cartIds[i.id.replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, '')] = true; });
        function priceOf(p) {
          var v = window.__saleView(p), usd = v ? v.usd : p.priceNum;
          if (!useRobux) return usd;
          var rbx = catalogRobuxPrice(p.id);
          if (rbx == null) rbx = Math.round(p.priceNum * ROBUX_PER_USD_FALLBACK);
          return v ? Math.round(rbx * usd / p.priceNum) : rbx;
        }
        var candidates = cat.filter(function (p) { return !cartIds[p.id] && priceOf(p) >= remaining && !(p.robuxDisabled && useRobux); });
        candidates.sort(function (a, b) { return priceOf(a) - priceOf(b); });
        var pick = preferId ? (candidates.filter(function (p) { return p.id === preferId; })[0] || null) : null;
        if (!pick) {
          pick = candidates[0] || null;
          if (rel && candidates.length) {
            var cap = Math.max(remaining * 2.5, remaining + 15);
            var best = null, bestIdx = 1e9;
            candidates.forEach(function (p) {
              var idx = rel.indexOf(p.id);
              if (idx >= 0 && idx < bestIdx && priceOf(p) <= cap) { best = p; bestIdx = idx; }
            });
            if (best) pick = best;
          }
        }
        if (pick) pick = Object.assign({}, pick, { gapPrice: priceOf(pick) });
        return pick;
      }
      function robuxSubtotalWithFallback() {
        var total = 0;
        cart.forEach(function (i) {
          var rbx = catalogRobuxPrice(i.id, i.licence, window.__rbxPct(i));
          if (rbx == null) rbx = Math.round(i.price * ROBUX_PER_USD_FALLBACK);
          total += rbx * i.qty;
        });
        return total;
      }
      function renderTierProgress() {
        var box = document.getElementById('cdTierBanner');
        if (!box) return;
        var useRobux = (window.__currencyMode && window.__currencyMode() === 'robux') && cart.length > 0;
        var usdSub = subtotal(), saleKeep = usdSub > 0 ? Math.max(0, 1 - saleOffUsd() / usdSub) : 1;
        var sub = useRobux ? Math.round(robuxSubtotalWithFallback() * saleKeep) : Math.round(usdSub * saleKeep * 100) / 100;
        var res = window.__coldTierLadder.build(sub, {
          lines: cart.length, resellLines: cart.filter(function (i) { return i.licence === 'resell' || /--resell$/.test(String(i.id)); }).length,
          tiers: SPEND_TIERS,
          thresholdFor: function (t) { return useRobux ? t.minRobux : t.minSubtotal; },
          fmt: function (n) { return useRobux ? ('R$ ' + Math.round(n).toLocaleString('en-US')) : money(n); },
          fmtThreshold: function (n) { return useRobux ? ('R$ ' + (n >= 1000 ? (Math.round(n / 100) / 10) + 'k' : Math.round(n))) : (window.__fiatRound ? window.__fiatRound(n) : '$' + Math.round(n)); }
        });
        box.className = 'cd-tier co-tier' + (res.tier ? ' co-tier-unlocked' : '');
        window.__coldTierLadder.apply(box, res);
        if (res.hidden) return;
        if (res.next) {
          var stickKey = (useRobux ? 'r' : 'u') + '|' + Math.round(res.gap * 100) + '|' + tierSlugs().join(',');
          var prefer = tierPickStick.key === stickKey ? tierPickStick.id : '';
          var rel = tierRelevance();
          var pick = (prefer || rel || !tierRelWaiting()) ? cheapestGapCloser(res.gap, useRobux, rel, prefer) : null;
          if (pick) {
            tierPickStick = { key: stickKey, id: pick.id };
            var pickPriceStr = useRobux ? ('R$ ' + Math.round(pick.gapPrice).toLocaleString('en-US')) : money(pick.gapPrice);
            box.insertAdjacentHTML('beforeend', '<div class="co-tier-nudge" data-id="' + esc(pick.id) + '">' +
              '<span class="co-tier-nudge-thumb" style="background-image:url(\'' + pick.image + '\')"></span>' +
              '<div class="co-tier-nudge-body"><div class="co-tier-nudge-title">' + esc(pick.title) + '</div>' +
              '<div class="co-tier-nudge-sub">' + pickPriceStr + '. Unlocks ' + res.next.pct + '% off your order</div></div>' +
              '<button class="btn btn-tinted co-tier-nudge-add" type="button">Add</button></div>');
            var nudgeEl = box.lastElementChild;
            if (tierNudgeHeld && nudgeEl && nudgeEl.animate) nudgeEl.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
            tierNudgeHeld = false;
          } else if (tierRelWaiting()) {
            tierNudgeHeld = true;
          }
        }
      }
      var cdTierBannerEl = document.getElementById('cdTierBanner');
      if (cdTierBannerEl) cdTierBannerEl.addEventListener('click', function (e) {
        var btn = e.target.closest('.co-tier-nudge-add'); if (!btn) return;
        var row = e.target.closest('.co-tier-nudge'); if (!row) return;
        var cat = window.__CATALOG || [];
        var p = cat.filter(function (x) { return x.id === row.getAttribute('data-id'); })[0];
        if (!p) return;
        add({ id: p.id, title: p.title, price: p.priceNum, image: p.image, tag: p.cat || '' });
      });

      function updateBadge() {
        var c = count();
        if (countEl) {
          var countTxt = String(c > 99 ? '99+' : c);
          if (countEl.textContent !== countTxt) {
            countEl.textContent = countTxt;
            countEl.classList.remove('bump'); void countEl.offsetWidth; countEl.classList.add('bump');
          }
        }
        if (headCount) headCount.textContent = c + (c === 1 ? ' item' : ' items');
        if (fabTotal) {
          fabTotal.textContent = orderTotalMoney();
          try { localStorage.setItem('coldd_cart_pill_v1', JSON.stringify({ k: localStorage.getItem(KEY) || '[]', m: localStorage.getItem('coldd_currency') || '', t: fabTotal.textContent })); } catch (_) {}
        }
        if (fab) fab.classList.toggle('has-items', c > 0);
      }
      window.addEventListener('currencychange', function () { updateBadge(); renderCart(); });
      stampRobux();
      try { if (cart.length) localStorage.setItem(KEY, JSON.stringify(cart)); } catch (_) {}
      updateBadge();
      function clearCart() { cart = []; save(); updateBadge(); renderCart(); }
      function add(item) {
        var productSlug = String(item.id || '').replace(/--(resell|bundle|crosssell|addons)$/, '');
        var catalogItem = (window.__CATALOG || []).filter(function (p) { return p.id === productSlug; })[0];
        if (catalogItem && catalogItem.priceNum <= 0) return;

        if (item.addonOnly) {
          var onlyId = item.id + '--addons';
          var onlyPicked = (item.addons || []).map(function (a) { return { id: a.id, title: a.title, usd: a.usd, robux: a.robux != null ? a.robux : null, ticket: !!a.ticket }; });
          var onlyFound = cart.filter(function (i) { return i.id === onlyId; })[0];
          if (onlyFound) {
            var have = {}; (onlyFound.addons || []).forEach(function (a) { have[a.id] = true; });
            onlyFound.addons = (onlyFound.addons || []).concat(onlyPicked.filter(function (a) { return !have[a.id]; }));
          } else {
            cart.push({ id: onlyId, title: 'Add-ons: ' + item.title, price: 0, image: item.image, tag: item.tag || '', licence: 'standard', qty: 1, addonOnly: true, addons: onlyPicked });
          }
          save(); updateBadge(); renderCart();
          return;
        }
        var lic = item.licence || 'standard';
        var id = item.id + (lic === 'resell' ? '--resell' : '');
        var found = cart.filter(function (i) { return i.id === id; })[0];
        var picked = Array.isArray(item.addons) ? item.addons.map(function (a) {
          return { id: a.id, title: a.title, usd: a.usd, robux: a.robux != null ? a.robux : null, ticket: !!a.ticket };
        }) : null;
        if (!found) {
          var line = { id: id, title: item.title, price: item.price, image: item.image, tag: item.tag || '', licence: lic, qty: 1 };
          if (picked && picked.length) line.addons = picked;
          cart.push(line);
          if (window.coldTrack) window.coldTrack('add_to_cart', { id: item.id, price: item.price });
        } else if (picked) {
          if (picked.length) found.addons = picked; else delete found.addons;
        }
        save(); updateBadge(); renderCart();
      }
      window.__cartAdd = add;
      function removeItem(id) {
        cart = cart.filter(function (i) { return i.id !== id; });
        save(); updateBadge(); renderCart();
      }
      function esc(s) { return String(s).replace(/[&<>"']/g, function (c) {
        return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]; }); }
      function renderCart() {
        if (!itemsEl) return;
        itemsEl.innerHTML = '';
        if (emptyEl) emptyEl.hidden = cart.length > 0;
        cart.forEach(function (i) {
          var row = document.createElement('div');
          row.className = 'cart-item';
          row.innerHTML =
            '<span class="ci-thumb" style="background-image:url(\'' + window.__cssUrl(i.image) + '\')"></span>' +
            '<div class="ci-info"><div class="ci-title">' + esc(i.title) + (i.licence === 'resell' ? ' <span style="color:var(--accent);font-size:11px;font-weight:700;">· RESELL</span>' : '') + (i.bundlePct ? ' <span class="ci-bundle">Bundle −' + Math.round(i.bundlePct) + '%</span>' : '') + '</div>' +
            (i.addonOnly ? '' : '<div class="ci-price">' + itemUnitMoney(i) + itemWasMoney(i) + '</div>') +
            (i.addons || []).map(function (a) {
              return '<div class="ci-addon"><span class="ci-addon-t">+ ' + esc(a.title) + '</span><span class="ci-addon-p">' + addonMoney(a) + '</span>' +
                '<button class="ci-addon-x" type="button" data-act="rm-addon" data-addon="' + esc(a.id) + '" aria-label="Remove ' + esc(a.title) + '">×</button></div>';
            }).join('') + '</div>' +
            '<button class="ci-remove" type="button" data-act="rm" aria-label="Remove">×</button>';
          row.querySelector('[data-act="rm"]').addEventListener('click', function () { removeItem(i.id); });
          row.querySelectorAll('[data-act="rm-addon"]').forEach(function (b) {
            b.addEventListener('click', function () {
              var aid = b.getAttribute('data-addon');
              i.addons = (i.addons || []).filter(function (a) { return a.id !== aid; });
              if (!i.addons.length) delete i.addons;
              save(); updateBadge(); renderCart();
            });
          });

          var openProductPage = function () {
            closeCart();
            var a = document.createElement('a');
            a.href = '/product/' + encodeURIComponent(i.id);
            a.target = '_blank'; a.rel = 'noopener';
            a.click();
          };
          row.querySelector('.ci-thumb').addEventListener('click', openProductPage);
          row.querySelector('.ci-info').addEventListener('click', openProductPage);
          itemsEl.appendChild(row);
        });
        if (subEl) {
          var subTxt = subtotalMoney(), totTxt = orderTotalMoney(), subLab = subEl.previousElementSibling;
          if (totTxt !== subTxt) { subEl.innerHTML = '<s class="ci-was">' + esc(subTxt) + '</s> ' + esc(totTxt); if (subLab) subLab.textContent = 'Total'; }
          else { subEl.textContent = subTxt; if (subLab) subLab.textContent = 'Subtotal'; }
          var footEl = drawer && drawer.querySelector('.cart-foot'), saveEl = footEl && footEl.querySelector('.cart-save');
          if (footEl && !saveEl) {
            saveEl = document.createElement('p');
            saveEl.className = 'cart-save';
            footEl.insertBefore(saveEl, footEl.querySelector('.cart-checkout'));
          }
          if (saveEl) {
            var savedTxt = totTxt !== subTxt ? savedMoney() : '';
            saveEl.hidden = !savedTxt;
            if (savedTxt && saveEl.textContent !== 'You save ' + savedTxt) saveEl.textContent = 'You save ' + savedTxt;
          }
        }
        renderTierProgress();
      }
      function openCart() { renderCart(); if (overlay) overlay.hidden = false;
        if (drawer) { drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); }
        document.body.classList.add('no-scroll'); }
      window.__openCart = openCart;
      window.__cartHas = function (id) {
        var base = String(id).replace(/--(resell|bundle|crosssell)$/, '');
        return cart.some(function (i) { return i.id === base || i.id.indexOf(base + '--') === 0; });
      };
      function closeCart() { if (drawer) { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }
        if (overlay) overlay.hidden = true; document.body.classList.remove('no-scroll'); }

      if (fab) fab.addEventListener('click', function (e) { e.preventDefault(); openCart(); });
      var cartCloseBtn = document.getElementById('cartClose');
      if (cartCloseBtn) cartCloseBtn.addEventListener('click', closeCart);
      if (overlay) overlay.addEventListener('click', closeCart);
      var checkout = document.getElementById('cartCheckout');
      if (checkout) checkout.addEventListener('click', function () {
        if (!cart.length) return;
        closeCart();
        if (window.__goCheckout) window.__goCheckout(); else location.href = '/checkout';
      });

      function readCard(card) {
        var titleEl = card.querySelector('.p-name') || card.querySelector('.p-body h3');
        var priceEl = card.querySelector('.p-price');
        var thumb = card.querySelector('.p-thumb');
        var descEl = card.querySelector('.p-sum') || card.querySelector('.p-desc');
        var tag = card.getAttribute('data-catlabel') || (card.querySelector('.p-cat') ? card.querySelector('.p-cat').textContent.trim() : '');
        var bg = thumb ? (thumb.style.backgroundImage || getComputedStyle(thumb).backgroundImage) : '';
        var m = bg && bg.match(/url\(["']?([^"')]+)["']?\)/);
        var title = titleEl ? titleEl.textContent.trim() : 'Product';
        var price = 0;
        var dp = card.getAttribute('data-price');
        if (dp != null && dp !== '') {
          price = parseFloat(dp) || 0;
        } else if (priceEl) {
          var du = priceEl.getAttribute('data-usd');
          price = du != null ? (parseFloat(du) || 0) : (parseFloat(priceEl.textContent.replace(/[^0-9.]/g, '')) || 0);
        }
        var cardId = card.getAttribute('data-id') || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        var catalogProd = (window.__CATALOG || []).filter(function (c) { return c.id === cardId; })[0];
        var resellPrice = catalogProd && catalogProd.resellPrice != null ? catalogProd.resellPrice
          : (parseFloat(card.getAttribute('data-resell-price')) || Math.round(price * 3) || null);
        var wantResell = card.getAttribute('data-lic-mode') === 'resell' && card.getAttribute('data-resell') === 'yes' && resellPrice != null;
        return { id: cardId, title: title,
                 price: wantResell ? resellPrice : price,
                 licence: wantResell ? 'resell' : 'standard',
                 image: m ? m[1] : '', tag: tag,
                 desc: descEl ? descEl.textContent.trim() : '',
                 platform: 'Roblox',
                 resell: card.getAttribute('data-resell') === 'yes',
                 resellPrice: resellPrice };
      }
      document.addEventListener('click', function (e) {
        if (e.target.closest('.cart-drawer') || e.target.closest('.search-panel')) return;
        var card = e.target.closest('.product');
        if (!card || card.classList.contains('bundle-tile')) return;
        e.preventDefault();
        if (card.getAttribute('data-free') === 'yes' || Number(card.getAttribute('data-price')) <= 0) { window.open('https://discord.gg/coldd', '_blank', 'noopener'); return; }
        if (e.target.closest('.p-buy')) { add(readCard(card)); location.href = '/checkout'; }
        else if (e.target.closest('.p-add')) { add(readCard(card)); openCart(); }
        else {
          var a = document.createElement('a');
          a.href = '/product/' + encodeURIComponent(readCard(card).id);
          a.target = '_blank'; a.rel = 'noopener';
          a.click();
        }
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeCart();
      });


      (function () {
        var pv = document.getElementById('view-product');
        if (!pv) return;
        var RESELL_MULT = 3;
        var $ = function (id) { return document.getElementById(id); };
        var pdImg = $('pdImg'), pdThumbs = $('pdThumbs'), pdSale = $('pdSale');
        var pdImgPrev = $('pdImgPrev'), pdImgNext = $('pdImgNext');
        var pdVideo = $('pdVideo'), pdVideoFrame = $('pdVideoFrame');
        var pdCrumb = $('pdCrumb'), pdTitle = $('pdTitle'), pdSub = $('pdSub');
        var pdPrice = $('pdPrice'), pdPriceWas = $('pdPriceWas'), pdPriceRbx = $('pdPriceRbx'), pdPriceNote = $('pdPriceNote'), pdSaleEvent = $('pdSaleEvent');
        var pdLicence = $('pdLicence'), pdLicLabel = $('pdLicLabel'), pdLicResell = $('pdLicResell');
        var pdTechList = $('pdTechList'), pdAbout = $('pdAbout');
        var pdTechWrap = pdTechList ? pdTechList.closest('.pd-tech') : null;
        var pdRelated = $('pdRelated'), pdRelatedWrap = $('pdRelatedWrap'), pdFaqList = $('pdFaqList');
        var pdReferEarn = $('pdReferEarn'), pdReferCopy = $('pdReferCopy'), pdReferLearn = $('pdReferLearn');
        var pdWish = $('pdWish'), pdWishTx = $('pdWishTx');
        var pdBuy = $('pdBuy'), pdOwned = $('pdOwned'), pdUpgrade = $('pdUpgrade');
        var pdTabUpdates = $('pdTabUpdates'), pdUpdCount = $('pdUpdCount'), pdRevCount = $('pdRevCount');
        var pdPaneUpdates = $('pdPaneUpdates'), pdPaneReviews = $('pdPaneReviews');
        var pdMain = $('pdMain'), pdCount = $('pdCount'), pdOff = $('pdOff'), pdRate = $('pdRate');
        var pdLicNote = $('pdLicNote'), pdLicNoteTx = $('pdLicNoteTx'), pdLicResellTx = $('pdLicResellTx');
        var pdDemo = $('pdDemo');
        var pdRevSum = $('pdRevSum'), pdRevWrap = $('pdRevWrap'), pdAboutTitle = $('pdAboutTitle'), pdRelatedAll = $('pdRelatedAll');
        var RBX_ICON = '<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor" aria-hidden="true"><g transform="translate(0,-20)"><path d="M15.6,25.1c0.9,0.5,1.4,1.5,1.4,2.5v4.8c0,1-0.5,2-1.4,2.5l-4.1,2.4c-0.9,0.5-2,0.5-2.9,0l-4.1-2.4c-1-0.5-1.5-1.5-1.5-2.5v-4.8c0-1,0.6-2,1.4-2.5l4.1-2.4c0.9-0.5,2-0.5,2.9,0L15.6,25.1z M9,23.6L5,26c-0.6,0.3-1,1-1,1.6v4.7C4,33,4.4,33.7,5,34l4,2.4c0.6,0.3,1.3,0.3,1.9,0L15,34c0.6-0.3,1-1,1-1.7v-4.7c0-0.6-0.4-1.3-1-1.6l-4-2.4C10.4,23.3,9.6,23.3,9,23.6L9,23.6z M11,24.8l3,1.7c0.6,0.4,1,1.1,1,1.8v3.3c0,0.8-0.4,1.4-1,1.8l-3,1.8c-0.6,0.4-1.4,0.4-2.1,0L6,33.5c-0.6-0.4-1-1.1-1-1.8v-3.4c0-0.7,0.4-1.4,1-1.8l3-1.7C9.6,24.5,10.4,24.5,11,24.8L11,24.8z M8,32h4v-4H8V32z"/></g></svg>';
        var USER_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>';
        var PLAY_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
        var REV_SHOW = 6, FAQ_SHOW = 6, FEAT_SHOW = 12, THUMB_SHOW = 8;
        var curVideo = '', curVideoPlay = '';
        var licBtns = pv.querySelectorAll('#pdLicence [data-lic]');
        var licPriceEls = pv.querySelectorAll('#pdLicence [data-licprice]');
        var cur = null;
        var curGallery = [];
        var curIdx = 0;

        function hsh(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; }
        function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
        function fiat(n) { return window.__fiat ? window.__fiat(n) : ('$' + n); }
        function robux(n) { return window.__robux ? window.__robux(n) : ('R$ ' + Math.round(n * 80)); }
        function humanize(slug) { return (slug || '').replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }

        function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (_) { return []; } }
        function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
        var WISH = 'coldd_wish_v1';

        function isOwned(slug) { return window.__coldOwned.has(slug); }
        window.__coldOwned.load().then(function () { if (cur) render(cur.id); });

        var FEATURES = ['Fully optimized and production ready', 'Clean, well organized and easy to edit files', 'Simple drag and drop setup', 'Free updates and lifetime support included', 'Works in unlimited games and projects'];

        function fmtRevDate(iso) {
          try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
          catch (e) { return iso; }
        }
        function revRank(r) {
          if (r.stars > 0) return r.stars;
          if (r.recommended === true) return 5;
          if (r.recommended === false) return 1;
          return 0;
        }
        function sortReviews(list) {
          return list.slice().sort(function (a, b) {
            return (revRank(b) - revRank(a)) || ((new Date(b.date).getTime() || 0) - (new Date(a.date).getTime() || 0));
          });
        }
        function reviewsFor(p) {
          return sortReviews(window.__reviews ? window.__reviews.productReviews(p.id) : []);
        }
        function replyCss() {
          if (document.getElementById('rvReplyCss') || document.getElementById('rvReplyCssJs')) return;
          var st = document.createElement('style');
          st.id = 'rvReplyCssJs';
          st.textContent = '.rv-reply { border-top: 1px solid var(--hairline); padding-top: 12px; margin-top: 12px; } .review .rv-reply { margin-top: 0; padding-top: 13px; } .rv-reply-head { display: flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 600; color: var(--fg-2); } .rv-reply-head img { width: 16px; height: 16px; object-fit: contain; flex: none; } .rv-reply-head time { font-weight: 500; color: var(--fg-3); } .rv-reply-head time::before { content: "·"; margin-right: 7px; } .rv-reply p, .review .rv-reply p, .pd-rev .rv-reply p { font-size: 13.5px; line-height: 1.55; color: var(--fg-2); margin: 6px 0 0; flex: none; }';
          document.head.appendChild(st);
        }
        function revAvatar(r) {
          var u = r.avatar && /^https:\/\/[^\s"'<>()]+$/.test(r.avatar) ? r.avatar : '';
          return '<span class="pd-rev-av">' + (u ? '<img src="' + esc(u) + '" alt="" width="36" height="36" loading="lazy" referrerpolicy="no-referrer" />' : USER_ICON) + '</span>';
        }
        function renderReviewListHtml(list) {
          if (list.some(function (r) { return r.reply; })) replyCss();
          var cut = list.length > REV_SHOW + 2 ? REV_SHOW : list.length;
          return list.length ? list.map(function (r, i) {
            var reply = r.reply ? '<div class="rv-reply"><div class="rv-reply-head"><img src="/logo.png" alt="" width="16" height="16" loading="lazy" /><span>Reply from coldd</span>' +
              (r.reply.date ? '<time>' + esc(fmtRevDate(r.reply.date)) + '</time>' : '') + '</div><p>' + esc(r.reply.text) + '</p></div>' : '';
            var rating = r.stars > 0 ? '<span class="pd-rev-stars">' + starRow(r.stars) + '</span>'
              : r.recommended != null ? '<span class="rv-thumb ' + (r.recommended ? 'up' : 'down') + '">' + window.msym(r.recommended ? 'thumb_up' : 'thumb_down', 14) + (r.recommended ? 'Recommends this' : 'Doesn\'t recommend this') + '</span>' : '';
            var plat = window.__reviewPlatform ? window.__reviewPlatform(r.source) : '';
            return '<div class="pd-rev"' + (i >= cut ? ' hidden' : '') + '><div class="pd-rev-head">' + revAvatar(r) +
              '<div class="pd-rev-who"><span class="pd-rev-name">' + esc(r.user) + '</span>' +
              '<span class="pd-rev-meta">' + esc(fmtRevDate(r.date)) + (plat ? ' · on ' + esc(plat) : '') + '</span></div>' +
              (rating ? '<span class="pd-rev-rate">' + rating + '</span>' : '') + '</div>' +
              (window.__reviewText(r) ? '<p class="pd-rev-body">' + esc(window.__reviewText(r)) + '</p>' : '') + reply + '</div>';
          }).join('') + (list.length > cut ? '<button type="button" class="pd-more-btn" data-pd-more="rev">Show all ' + list.length + ' reviews</button>' : '')
            : '<p class="pd-empty">No reviews yet. Be the first to review this product.</p>';
        }
        function renderRevSummary(list) {
          if (!pdRevSum) return;
          var rated = list.filter(function (r) { return r.stars > 0; });
          var thumbsUp = list.filter(function (r) { return !(r.stars > 0) && r.recommended === true; }).length;
          var on = rated.length > 0 || thumbsUp > 0;
          pdRevSum.hidden = !on;
          if (pdRevWrap) pdRevWrap.classList.toggle('no-sum', !on);
          if (!on) { pdRevSum.innerHTML = ''; return; }
          var html = '';
          if (rated.length) {
            var avg = rated.reduce(function (s, r) { return s + r.stars; }, 0) / rated.length;
            html += '<div class="pd-sum-score">' + avg.toFixed(1) + '</div><div class="pd-sum-stars">' + starRow(Math.round(avg)) + '</div>' +
              '<p class="pd-sum-n">' + rated.length + ' rating' + (rated.length === 1 ? '' : 's') + '</p><div class="pd-dist">' +
              [5, 4, 3, 2, 1].map(function (n) {
                var c = rated.filter(function (r) { return Math.round(r.stars) === n; }).length;
                return '<div class="pd-dist-row"><span>' + n + '</span><span class="pd-dist-bar"><i style="width:' + Math.round(c / rated.length * 100) + '%"></i></span><span>' + c + '</span></div>';
              }).join('') + '</div>';
          }
          if (thumbsUp) html += '<p class="pd-sum-note">' + window.msym('thumb_up', 14) + thumbsUp + (thumbsUp === 1 ? ' buyer recommends' : ' buyers recommend') + ' this</p>';
          pdRevSum.innerHTML = html;
        }
        function renderRate(list) {
          var revSec = $('pdReviews');
          if (revSec) revSec.classList.toggle('is-empty', !list.length);
          if (!pdRate) return;
          var rated = list.filter(function (r) { return r.stars > 0; });
          pdRate.hidden = !list.length;
          if (!list.length) { pdRate.innerHTML = ''; return; }
          var avg = rated.length ? rated.reduce(function (s, r) { return s + r.stars; }, 0) / rated.length : 0;
          pdRate.innerHTML = (rated.length ? '<span class="pd-rev-stars">' + starRow(Math.round(avg)) + '</span><b>' + avg.toFixed(1) + '</b>' : '') +
            '<span class="pd-rate-n">' + list.length + ' review' + (list.length === 1 ? '' : 's') + '</span>';
        }
        function renderReviewFormHtml(existing) {
          var stars = existing ? existing.stars : 0;
          return '<form class="pd-rev-form" id="pdRevForm">' +
            '<h4>' + (existing ? 'Your review' : 'Leave a review') + '</h4>' +
            '<div class="pd-rev-stars-input" id="pdRevStarsInput">' +
              [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" class="pd-rev-star-btn' + (n <= stars ? ' active' : '') + '" data-star="' + n + '" aria-label="' + n + ' star">' + STAR_SVG + '</button>'; }).join('') +
            '</div>' +
            '<textarea id="pdRevText" maxlength="2000" rows="3" placeholder="Share what you thought of this product...">' + esc(existing ? existing.text : '') + '</textarea>' +
            '<button type="submit" class="btn btn-primary" id="pdRevSubmit">' + (existing ? 'Update review' : 'Submit review') + '</button>' +
            '<p class="pd-rev-form-msg" id="pdRevFormMsg" hidden></p>' +
          '</form>';
        }
        var myReviewLoadToken = 0;
        function loadMyReview(slug) {
          var token = ++myReviewLoadToken;
          if (!window.coldSupabase) return;
          window.coldSupabase.auth.getSession().then(function (res) {
            var session = res && res.data && res.data.session;
            if (!session) return null;
            return window.coldSupabase.from('reviews').select('stars, text, products!inner(slug)')
              .eq('user_id', session.user.id).eq('products.slug', slug).maybeSingle();
          }).then(function (r) {
            if (token !== myReviewLoadToken) return;
            var data = r && r.data;
            if (!data || !pdPaneReviews) return;
            var form = pdPaneReviews.querySelector('#pdRevForm');
            if (!form) return;
            revSelectedStars = data.stars;
            form.outerHTML = renderReviewFormHtml({ stars: data.stars, text: data.text });
          }).catch(function () {});
        }
        function refetchReviewsAndRender(slug) {
          if (!window.coldSupabase || !pdPaneReviews) return Promise.resolve();
          return window.coldSupabase.from('reviews')
            .select('id, stars, text, created_at, reply, reply_at, user_name, avatar_url, source, recommended, products!inner(slug)')
            .eq('status', 'approved').eq('products.slug', slug)
            .order('created_at', { ascending: false }).limit(500)
            .then(function (res) {
              var rows = res && res.data || [];
              var list = sortReviews(rows.map(function (row) {
                return { user: row.user_name || 'user', avatar: row.avatar_url || null, stars: row.stars, text: row.text, date: row.created_at,
                  source: row.source || 'Website', recommended: row.recommended == null ? null : !!row.recommended,
                  reply: row.reply ? { text: row.reply, date: row.reply_at } : null };
              }));
              if (pdRevCount) pdRevCount.textContent = '(' + list.length + ')';
              renderRevSummary(list); renderRate(list);
              var listWrap = pdPaneReviews.querySelector('#pdRevForm');
              var html = renderReviewListHtml(list);
              if (listWrap) {
                var node = listWrap.nextSibling;
                while (node) { var next = node.nextSibling; node.remove(); node = next; }
                listWrap.insertAdjacentHTML('afterend', html);
              } else {
                pdPaneReviews.innerHTML = html;
              }
            }).catch(function () {});
        }
        function updatesFor(p) {
          var list = Array.isArray(p.versions) ? p.versions.slice() : [];
          list.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
          return list.map(function (v) { return { version: v.version, date: fmtRevDate(v.date), note: v.changelog || '' }; });
        }
        function techFor(p) {
          var t = p.tech || {};
          var rows = [];
          if (t.format) rows.push(['File Format', t.format]);
          if (t.size) rows.push(['File Size', t.size]);
          return rows;
        }
        function formatLongDesc(text) {
          var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
          var html = '', items = [], sec = null, body = '', n = 0;
          function put(h) { if (sec === null) html += h; else body += h; }
          function flush() {
            if (items.length) { put('<ul class="pd-feat-list">' + items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>'); if (sec !== null) n += items.length; items = []; }
          }
          function close() {
            flush();
            if (sec !== null) html += '<details class="pd-feat-more"><summary>' + esc(sec) + (n ? ' <span>' + n + '</span>' : '') + '</summary>' + body + '</details>';
            sec = null; body = ''; n = 0;
          }
          lines.forEach(function (line) {
            var hm = line.match(/^#{2,3}\s+(.+)$/);
            if (hm) { close(); sec = hm[1].trim(); }
            else if (/^[-*]\s+/.test(line)) items.push(line.replace(/^[-*]\s+/, ''));
            else { flush(); put('<p>' + esc(line) + '</p>'); }
          });
          close();
          return html;
        }
        function testLinkHtml(p) {
          var u = p && p.testUrl;
          if (!u || !/^https:\/\/([a-z0-9-]+\.)*roblox\.com(\/|$)/i.test(u)) return '';
          return '<p class="pd-test-link">Test the game here: <a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u) + '</a></p>';
        }
        function robuxRaw(n) { return 'R$ ' + Math.round(Number(n) || 0).toLocaleString('en-US'); }
        function faqHtml(text) {
          return esc(text).replace(/\[([^\]]+)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)/g, function (m, label, url) {
            var ext = url.charAt(0) !== '/';
            return '<a href="' + url + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>';
          });
        }
        function faqFor(p) {
          var tech = p.tech || {};
          var fmt = String(tech.format || '').toLowerCase();
          var file = String(tech.fileName || '').toLowerCase();
          var cat = String(p.cat || '');
          var title = String(p.title || '');
          var body = (p.desc || '') + '\n' + (p.longDesc || '');
          var all = title + '\n' + body;
          var isScript = /scripts/i.test(cat);
          var isAnimPack = /animations/i.test(cat) && /animation|emote/i.test(title);
          var isVfx = /animations/i.test(cat) && !isAnimPack && /vfx|effect|aura|particle/i.test(all);
          var isModel = /buildings|assets|boats|vehicles|weapons|uniforms|maps/i.test(cat);
          var hasConfig = /\bconfig/i.test(body);
          var hasGuide = /\breadme\b|\bguide\b|\btutorial\b/i.test(body);
          var addAnswer = fmt === '.rbxl'
            ? 'Open it in Roblox Studio with File, Open from File. It opens as a full place you can publish or copy from.'
            : fmt === '.zip'
              ? (/\.rbxl\.zip$/.test(file)
                ? 'Unzip it first, then open the .rbxl inside in Roblox Studio with File, Open from File.'
                : 'Unzip it first, then drag the .rbxm inside into Roblox Studio, or right-click Workspace and choose Insert from File.')
              : 'Open your game in Roblox Studio and drag the .rbxm file in, or right-click Workspace and choose Insert from File.';
          var list = [];
          if (p.testUrl && /^https:\/\/([a-z0-9-]+\.)*roblox\.com(\/|$)/i.test(p.testUrl)) {
            list.push(['Can I test it before buying?', 'Yes, try it in Roblox here: [' + p.testUrl + '](' + p.testUrl + ')']);
          }
          list.push(['How do I add this to my game?', addAnswer]);
          if (isScript && hasConfig) {
            list.push(['Do I need to know how to script?', hasGuide
              ? 'No. Settings are changed in a config module, and the included guide walks you through setup.'
              : 'Not for the basics. Settings are changed in a config module, so most changes need no code.']);
          }
          list.push(['Can I change it to fit my game?', isScript
            ? 'Yes, you can edit any part of it, scripts included.' + (hasConfig ? ' Most settings are in a config module.' : '')
            : isAnimPack && /keyframe/i.test(body) ? 'Yes, every animation can be opened and edited in the Roblox Animation Editor.'
            : isVfx ? 'Yes, you can change the colours, sizes and timing of every effect in Roblox Studio.'
            : isModel ? 'Yes. You can recolour, resize or take apart any part of it in Roblox Studio.'
            : 'Yes, you can edit or modify any part of it in Roblox Studio.']);
          list.push(['Can I monetize this?', 'Yes. You can use it in your own games and projects and earn from them, including game passes, developer products and ads. You can\'t resell, share or give the file itself to anyone else' +
            (p.resell ? ' unless you buy the [Resell Licence](/resell-license)' : '') + '. For the full rules, read our [Terms of Service](/terms-of-service).']);
          var r6 =/\bR6\b(?!\s*rigs?\b)/.test(all), r15 = /\bR15\b(?!\s*rigs?\b)/.test(all);
          if (r6 || r15) {
            list.push(['Does it work with R6 and R15?', r6 && r15 ? 'Yes, it works with both R6 and R15.' : r6 ? 'It\'s made for R6 characters.' : 'It\'s made for R15 characters.']);
          }
          var mob = /\bmobile\b/i.test(body);
          var con = /\b(pc|desktop|mobile)\b[^.\n]{0,24}\bconsole\b|\bconsole\b[^.\n]{0,24}\b(pc|desktop|mobile|support|ready|platforms?)\b|\bcontroller\b|\bgamepad\b/i.test(body);
          if (mob || con) {
            list.push([mob && con ? 'Does it work on mobile and console?' : mob ? 'Does it work on mobile?' : 'Does it work on console?',
              'Yes, it works on ' + (mob && con ? 'PC, mobile and console.' : mob ? 'PC and mobile.' : 'PC and console.')]);
          }
          if (/datastore|data sav|saves between sessions|persistent|profilestore|profileservice/i.test(body)) {
            list.push(['Does it save player data?', 'Yes, it saves its data with DataStores, so it stays between sessions.']);
          }
          if (isAnimPack || /\b(R6|R15)\b[^.\n]{0,30}animations?|animations?[^.\n]{0,30}\b(R6|R15)\b|keyframe|animation files|player animations|custom animations|\bemotes?\b/i.test(body)) {
            list.push(['Do I need to upload the animations myself?', 'Yes. Roblox only plays animations owned by whoever owns the game, so upload the included animations to your account or group and use the new ids.']);
          }
          var ao = window.__addonsFor ? window.__addonsFor(p.id) : [];
          if (ao.length) {
            list.push(['What are the add-ons?', ao.map(function (a) { return a.title; }).join(', ') + '. They\'re optional extras, priced on their own and picked on this page or at checkout. Discount codes, sales and bundles don\'t apply to them.']);
            if (ao.some(function (a) { return a.ticket; })) {
              list.push(['How do I start the Setup Service?', 'After you buy, open a ticket in our [Discord](https://discord.gg/coldd) and we\'ll get started, usually within 48 hours. Setup covers what the add-on describes and doesn\'t include custom changes.']);
            }
          }
          list.push(['It\'s not working. What do I do?', 'Open a ticket in our [Discord](https://discord.gg/coldd) or email support@coldd.dev with your order number and a screenshot. Fixes are always free, and we aim to reply within 2 business days.']);
          return list;
        }

        function hideVideo() {
          if (pdMain) pdMain.classList.remove('is-video');
          if (pdVideo) pdVideo.hidden = true;
          if (pdVideoFrame && pdVideoFrame.getAttribute('src') && pdVideoFrame.getAttribute('src') !== 'about:blank') pdVideoFrame.src = 'about:blank';
        }
        function showVideo() {
          if (!curVideoPlay || !pdVideo) return;
          if (pdMain) pdMain.classList.add('is-video');
          pdVideo.hidden = false;
          if (pdVideoFrame && pdVideoFrame.getAttribute('src') !== curVideoPlay) pdVideoFrame.src = curVideoPlay;
          pdThumbs && pdThumbs.querySelectorAll('.pd-thumb').forEach(function (t) { t.classList.toggle('active', t.hasAttribute('data-video')); });
          if (pdImgPrev) pdImgPrev.hidden = curGallery.length < 2;
          if (pdImgNext) pdImgNext.hidden = curGallery.length < 2;
        }
        var pdWarm = {}, pdWarmQ = [], pdWarmBusy = 0;
        function isGifSrc(src) { return /\.gif(\?|#|$)/i.test(src || ''); }
        function warmPump() {
          while (pdWarmBusy < 2 && pdWarmQ.length) {
            var src = pdWarmQ.shift();
            if (pdWarm[src]) continue;
            pdWarm[src] = true; pdWarmBusy++;
            var im = new Image(); im.decoding = 'async';
            im.onload = im.onerror = function () { pdWarmBusy--; warmPump(); };
            im.src = window.imgThumb(src, 1600);
          }
        }
        function warmAround() {
          if (curGallery.length < 2) return;
          var q = [];
          for (var k = 1; k <= 3; k++) q.push(curGallery[(curIdx + k) % curGallery.length]);
          if (curIdx > 0) q.push(curGallery[curIdx - 1]);
          pdWarmQ = q.filter(function (s) { return s && !pdWarm[s] && !isGifSrc(s); });
          warmPump();
        }
        if (pdImg) {
          pdImg.style.transition = 'opacity .18s ease';
          pdImg.addEventListener('load', function () { pdImg.style.opacity = ''; warmAround(); });
          pdImg.addEventListener('error', function () {
            pdImg.style.opacity = '';
            var full = curGallery[curIdx];
            if (full && pdImg.src.indexOf('/thumb.php/') > 0) pdImg.src = full;
          });
        }
        if (pdMain) pdMain.addEventListener('pointerenter', warmAround);
        function setMain(src) {
          hideVideo();
          if (pdImg) {
            var hadSrc = pdImg.getAttribute('src') || '';
            var shown = src ? window.imgThumb(src, 1600) : '';
            if (window.__gifvSetImg) window.__gifvSetImg(pdImg, shown); else pdImg.src = shown;
            pdImg.alt = cur && cur.title ? cur.title : '';
            if (src && !isGifSrc(src)) pdWarm[src] = true;
            pdImg.style.opacity = hadSrc && src && hadSrc !== shown && !isGifSrc(src) && !pdImg.complete ? '.5' : '';
          }
          pdThumbs && pdThumbs.querySelectorAll('.pd-thumb').forEach(function (t) {
            t.classList.toggle('active', t.getAttribute('data-src') === src);
          });
          var idx = curGallery.indexOf(src);
          if (idx >= 0) curIdx = idx;
          if (pdImg && pdImg.complete) warmAround();
          var multi = curGallery.length > 1;
          if (pdImgPrev) pdImgPrev.hidden = !multi;
          if (pdImgNext) pdImgNext.hidden = !multi;
          if (pdCount) { pdCount.hidden = !multi; pdCount.textContent = multi ? (curIdx + 1) + ' / ' + curGallery.length : ''; }
        }
        function stepMain(dir) {
          if (curGallery.length < 2) return;
          curIdx = (curIdx + dir + curGallery.length) % curGallery.length;
          setMain(curGallery[curIdx]);
        }
        if (pdImgPrev) pdImgPrev.addEventListener('click', function () { stepMain(-1); });
        if (pdImgNext) pdImgNext.addEventListener('click', function () { stepMain(1); });
        function gallery(p) {
          var imgs = p.image ? [p.imageFull || p.image] : [];
          if (Array.isArray(p.gallery) && p.gallery.length) {
            p.gallery.forEach(function (src) { if (src && imgs.indexOf(src) < 0) imgs.push(src); });
          }
          return imgs;
        }
        function refreshPrice() {
          if (!cur) return;
          var isResell = cur.licence === 'resell';
          var resellUsd = cur.resellPrice != null ? cur.resellPrice : Math.round(cur.priceNum * RESELL_MULT);
          var base = isResell ? resellUsd : cur.priceNum;
          cur.price = base; cur.licence = cur.licence;
          var isFree = base <= 0;
          var saleNow = isFree || isResell ? null : window.__saleView((window.__CATALOG || []).filter(function (c) { return c.id === cur.id; })[0]);
          if (pdPrice) pdPrice.textContent = isFree ? 'Free' : fiat(saleNow ? saleNow.usd : base);
          if (pdPriceWas) {
            if (saleNow) { pdPriceWas.textContent = fiat(saleNow.was); pdPriceWas.hidden = false; }
            else if (!isFree && !isResell && cur.was > cur.priceNum) { pdPriceWas.textContent = fiat(cur.was); pdPriceWas.hidden = false; }
            else pdPriceWas.hidden = true;
          }
          if (pdOff) {
            var offOn = !isFree && !isResell && cur.was > cur.priceNum;
            pdOff.hidden = !offOn && !saleNow;
            pdOff.textContent = saleNow ? saleNow.pct + '% off' : offOn ? Math.round((1 - cur.priceNum / cur.was) * 100) + '% off' : '';
          }
          var rbxOverride = isResell ? (cur.resellRobuxPrice > 0 ? cur.resellRobuxPrice : 0) : (cur.robuxPrice > 0 ? cur.robuxPrice : 0);
          var rbxWasNow = cur.robuxWas;
          if (saleNow && saleNow.rbx != null) { rbxOverride = saleNow.rbx; rbxWasNow = saleNow.rbxWas; }
          if (pdPriceRbx) {
            var rbxTx = String(rbxOverride > 0 ? robuxRaw(rbxOverride) : robux(base)).replace(/^R\$\s*/, '');
            var rbxWasTx = !isResell && rbxOverride > 0 && rbxWasNow > rbxOverride ? String(robuxRaw(rbxWasNow)).replace(/^R\$\s*/, '') : '';
            pdPriceRbx.innerHTML = 'or ' + RBX_ICON + ' ' + (rbxWasTx ? '<s style="color:var(--fg-3);font-weight:500;">' + esc(rbxWasTx) + '</s> ' : '') + esc(rbxTx) + ' with Robux';
            pdPriceRbx.hidden = isFree || isResell || !!cur.robuxDisabled;
          }
          if (pdPriceNote) pdPriceNote.hidden = isFree || isResell || !!cur.robuxDisabled;
          if (pdSale) pdSale.hidden = !(cur.was > cur.priceNum);
          if (pdSaleEvent) pdSaleEvent.hidden = true;
          var robuxMode = window.__currencyMode ? window.__currencyMode() === 'robux' : false;
          licPriceEls.forEach(function (el) {
            var isResellOpt = el.getAttribute('data-licprice') === 'resell';
            if (robuxMode && !cur.robuxDisabled && !isResellOpt) {
              var licSale = window.__saleView((window.__CATALOG || []).filter(function (c) { return c.id === cur.id; })[0]);
              var ov = licSale && licSale.rbx != null ? licSale.rbx : cur.robuxPrice > 0 ? cur.robuxPrice : 0;
              if (ov > 0) { el.textContent = robuxRaw(ov); return; }
            }
            var licUsd = isResellOpt ? null : window.__saleView((window.__CATALOG || []).filter(function (c) { return c.id === cur.id; })[0]);
            var pp = isResellOpt ? resellUsd : licUsd ? licUsd.usd : cur.priceNum;
            el.textContent = (cur.robuxDisabled || isResellOpt) ? fiat(pp) : (window.__money ? window.__money(pp) : fiat(pp));
          });
          if (pdReferEarn) pdReferEarn.textContent = '$' + (Math.round(cur.priceNum * 0.3 * 100) / 100).toFixed(2);
          renderAddonsBlock();
        }
        var pdAddons = $('pdAddons'), pdAddonList = $('pdAddonList');
        function addonPrice(a) {
          var robuxMode = window.__currencyMode ? window.__currencyMode() === 'robux' : false;
          if (robuxMode && a.robux != null) return 'R$ ' + Math.round(a.robux).toLocaleString('en-US');
          return fiat(a.usd);
        }
        var ownedAddonMap = null;
        function renderAddonsBlock() {
          if (!pdAddons || !pdAddonList) return;
          var list = cur && window.__addonsFor ? window.__addonsFor(cur.id) : [];
          if (!cur || !list.length) { pdAddons.hidden = true; return; }
          var owner = isOwned(cur.id);
          if (owner && ownedAddonMap == null) {
            ownedAddonMap = {};
            window.__loadOwnedAddons().then(function (m) { ownedAddonMap = m; renderAddonsBlock(); });
          }
          var chosen = {}; (cur.addons || []).forEach(function (a) { chosen[a.id] = true; });
          pdAddonList.innerHTML = list.map(function (a) {
            var had = owner && ownedAddonMap && ownedAddonMap[a.id];
            return '<button class="pm-lic pd-addon' + (chosen[a.id] && !had ? ' active' : '') + '" type="button" data-addon="' + esc(a.id) + '"' + (had ? ' disabled' : '') + ' aria-pressed="' + (chosen[a.id] && !had ? 'true' : 'false') + '">' +
              '<span class="pm-lic-radio"></span>' +
              '<span class="pm-lic-text"><span class="pm-lic-name">' + esc(a.title) + '</span>' + (a.desc ? '<span class="pm-lic-note">' + esc(a.desc) + '</span>' : '') + '</span>' +
              '<span class="pm-lic-price">' + (had ? 'Purchased' : addonPrice(a)) + '</span></button>';
          }).join('') + (owner ? '<button class="btn btn-primary pd-addon-buy" type="button"' + ((cur.addons || []).length ? '' : ' disabled') + '>Add selected add-ons to cart</button>' : '');
          pdAddons.hidden = false;
        }
        if (pdAddonList) pdAddonList.addEventListener('click', function (e) {
          var buy = e.target.closest('.pd-addon-buy');
          if (buy && cur) {
            if (!(cur.addons || []).length) return;
            if (window.__cartAdd) window.__cartAdd({ id: cur.id, title: cur.title, image: cur.image, tag: cur.tag, addonOnly: true, addons: cur.addons });
            cur.addons = []; renderAddonsBlock(); openCart();
            return;
          }
          var btn = e.target.closest('.pd-addon'); if (!btn || !cur) return;
          var id = btn.getAttribute('data-addon');
          var src = (window.__ADDON_BY_ID || {})[id]; if (!src) return;
          var have = (cur.addons || []).some(function (a) { return a.id === id; });
          if (btn.disabled) return;
          cur.addons = have
            ? (cur.addons || []).filter(function (a) { return a.id !== id; })
            : (cur.addons || []).concat([{ id: src.id, title: src.title, usd: src.usd, robux: src.robux, ticket: src.ticket }]);
          renderAddonsBlock();
        });

        var pdBundleWrap = $('pdBundleWrap'), pdBundleList = $('pdBundleList');
        function renderBundleCards(p) {
          if (!pdBundleWrap || !pdBundleList) return;
          var views = window.__bundlesForProduct ? window.__bundlesForProduct(p.id) : [];
          if (!views.length) { pdBundleWrap.hidden = true; pdBundleList.innerHTML = ''; fitStickySidebar(); return; }
          pdBundleList.innerHTML = views.map(function (v) {
            var behind = v.prods.filter(function (x) { return x !== v.cover; }).slice(0, 2);
            var stack = behind.map(function (x, k) {
              return '<span class="pd-bundle-back pd-bundle-back-' + (k + 1) + '" style="background-image:url(\'' + x.image + '\')"></span>';
            }).join('');
            return '<article class="pd-bundle-card" data-token="' + esc(v.token) + '">' +
              '<div class="pd-bundle-art">' + stack +
                '<span class="pd-bundle-cover" style="background-image:url(\'' + v.image + '\')">' +
                  '<span class="p-off">-' + Math.round(v.pct) + '%</span>' +
                  '<span class="pd-bundle-price"><b>' + window.__bundleMoney(v, 'price') + '</b><s>' + window.__bundleMoney(v, 'list') + '</s></span>' +
                '</span></div>' +
              '<h3 class="pd-bundle-name">' + esc(v.title) + '</h3>' +
              (v.desc ? '<p class="pd-bundle-desc">' + esc(v.desc) + '</p>' : '') +
              '<p class="pd-bundle-incl" title="' + esc(v.prods.map(function (x) { return x.title; }).join(', ')) + '">Includes ' + v.prods.length + ' products</p>' +
              '<button class="btn btn-primary pd-bundle-add" type="button">Add bundle to cart</button>' +
              '</article>';
          }).join('');
          pdBundleWrap.hidden = false;
          fitStickySidebar();
        }
        var pdRight = document.querySelector('#view-product .pd-right');
        function fitStickySidebar() {
          if (!pdRight) return;
          pdRight.style.top = Math.min(92, window.innerHeight - pdRight.offsetHeight - 16) + 'px';
        }
        window.addEventListener('resize', fitStickySidebar, { passive: true });
        if (pdBundleList) pdBundleList.addEventListener('click', function (e) {
          var card = e.target.closest('.pd-bundle-card'); if (!card) return;
          var v = (window.__bundleViews ? window.__bundleViews() : []).filter(function (x) { return x.token === card.getAttribute('data-token'); })[0];
          if (!v) return;
          v.prods.forEach(function (x) {
            if (isOwned(x.id)) return;
            if (window.__cartAdd) window.__cartAdd({ id: x.id, title: x.title, price: x.priceNum, image: x.image, tag: x.cat || '' });
          });
          openCart();
        });

        function setLic(lic) {
          if (!cur) return;
          cur.licence = lic;
          licBtns.forEach(function (b) {
            var on = b.getAttribute('data-lic') === lic;
            b.classList.toggle('active', on);
            b.setAttribute('aria-checked', on ? 'true' : 'false');
          });
          if (pdLicNoteTx) pdLicNoteTx.textContent = lic === 'resell' ? 'Resell it in your own store.' : 'Use and monetize in your own games and projects.';
          refreshPrice();
        }
        licBtns.forEach(function (b) { b.addEventListener('click', function () { setLic(b.getAttribute('data-lic')); }); });
        if (pdDemo) pdDemo.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); showVideo(); });

        function starRow(n) {
          var h = '';
          for (var i = 0; i < 5; i++) h += '<span class="pd-star ' + (i < n ? 'on' : '') + '">' + STAR_SVG + '</span>';
          return h;
        }
        function relatedCard(p) {
          var robuxMode = window.__currencyMode ? window.__currencyMode() === 'robux' : false;
          var rbx = robuxMode ? catalogRobuxPrice(p.id) : null;
          var priceText = rbx != null ? ('R$ ' + Math.round(rbx).toLocaleString('en-US')) : ((p.robuxDisabled && window.__fiat) ? window.__fiat(p.priceNum) : (window.__money ? window.__money(p.priceNum) : ('$' + p.priceNum)));
          return '<article class="product" data-id="' + esc(p.id) + '" data-resell="' + (p.resell ? 'yes' : 'no') + '" data-catlabel="' + esc(p.cat) + '" data-price="' + p.priceNum + '">' +
            '<div class="p-thumb" style="background-image:url(\'' + p.image + '\')"></div>' +
            '<div class="p-body"><h3 class="p-name">' + window.__cardTitle(p) + '</h3>' +
            '<div class="p-price-row"><span class="p-price" data-usd="' + p.priceNum + '">' + priceText + '</span></div>' +
            (window.__coldRating ? window.__coldRating.starsHtmlFor(p) : '') +
            '<p class="p-sum">' + esc(p.desc) + '</p>' +
            '<div class="p-actions"><button class="p-buy" type="button">Buy now</button>' +
            '<button class="p-add" type="button">Add to cart</button></div></div></article>';
        }
        function related(p) {
          var cat = (window.__CATALOG || []).filter(function (x) { return x.priceNum > 0 && x.id !== p.id && x.platform === p.platform && !isOwned(x.id); });
          var D = window.__DEMAND || {}, isPk = window.__isPack || function () { return false; }, pPack = isPk(p.title);
          function score(x) {
            var s = 0, shared = 0;
            if (x.subcat && p.subcat && x.subcat.split(',').some(function (v) { return p.subcat.split(',').indexOf(v) >= 0; })) s += 4;
            if (x.cat === p.cat) s += 3;
            if (x.resell === p.resell) s += 1;
            var a = p.title.toLowerCase().split(/\s+/), b = x.title.toLowerCase();
            a.forEach(function (w) { if (w.length > 3 && b.indexOf(w) >= 0) { s += 1; shared++; } });
            if (!pPack && isPk(x.title) && x.cat === p.cat && shared > 0) s += 6;
            var d = D[x.id];
            if (d && d.score != null) s += Math.max(0, d.score) / 60;
            return s;
          }
          cat.sort(function (a, b) { return score(b) - score(a); });
          return cat.slice(0, 4);
        }

        function fetchAlsoBought(p) {
          if (!window.coldSupabase || !pdRelated) return;
          window.coldSupabase.rpc('get_also_bought', { p_slug: p.id, p_limit: 8 }).then(function (res) {
            if (!cur || cur.id !== p.id) return;
            var slugs = (res.data || []).map(function (row) { return row.product_slug; });
            if (!slugs.length) return;
            var bySlug = {};
            (window.__CATALOG || []).forEach(function (x) { bySlug[x.id] = x; });
            var alsoBought = slugs.map(function (s) { return bySlug[s]; }).filter(Boolean).filter(function (x) { return x.priceNum > 0 && !isOwned(x.id); });
            if (!alsoBought.length) return;
            var already = {}; alsoBought.forEach(function (x) { already[x.id] = true; });
            var blended = alsoBought.concat(related(p).filter(function (x) { return !already[x.id]; })).slice(0, 4);
            pdRelated.innerHTML = blended.map(relatedCard).join('');
            if (pdRelatedWrap) pdRelatedWrap.hidden = blended.length === 0;
          }).catch(function () {});
        }

        pv.addEventListener('click', function (e) {
          var more = e.target.closest && e.target.closest('[data-pd-more]');
          if (more) {
            var kind = more.getAttribute('data-pd-more');
            var box = kind === 'rev' ? pdPaneReviews : kind === 'faq' ? pdFaqList : pdAbout;
            if (box) box.querySelectorAll(kind === 'rev' ? '.pd-rev[hidden]' : kind === 'faq' ? '.pd-faq-item[hidden]' : 'li[hidden], [data-pd-hid]').forEach(function (x) { x.hidden = false; });
            more.remove();
            return;
          }
          var what = e.target.closest && e.target.closest('#pdLicWhat');
          if (what) {
            e.preventDefault();
            var row = $('pdRowLicence');
            if (row) { row.open = true; row.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
          }
        });
        pv.querySelectorAll('.pd-row').forEach(function (r) { r.addEventListener('toggle', function () { fitStickySidebar(); }); });
        pv.addEventListener('error', function (e) {
          var t = e.target;
          if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('pd-rev-av')) t.parentNode.innerHTML = USER_ICON;
        }, true);

        function goToReviews(compose) {
          var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

          var stop = false;
          function release() { stop = true; }
          window.addEventListener('wheel', release, { passive: true, once: true });
          window.addEventListener('touchmove', release, { passive: true, once: true });
          window.addEventListener('keydown', function (e) {
            if (/^(Page|Arrow|Home|End| )/.test(e.key)) release();
          }, { once: true });

          var deadline = Date.now() + 2000, first = true;
          (function settle() {
            if (stop) return;
            var box = $('pdReviews') || $('pdPaneReviews');
            if (box) {
              box.scrollIntoView({ block: 'start', behavior: (first && !reduce) ? 'smooth' : 'auto' });
              first = false;
            }
            if (Date.now() < deadline) setTimeout(settle, 150);
          })();

          if (!compose) return;
          var tries = 0;
          (function awaitForm() {
            var ta = document.getElementById('pdRevText');
            if (ta) {
              ta.focus({ preventScroll: true });
              return;
            }
            if (tries++ < 40) setTimeout(awaitForm, 50);
          })();
        }

        window.addEventListener('coldd:wish-changed', function () { syncWish(); });
        function syncWish() {
          if (!cur || !pdWish) return;
          var on = lsGet(WISH).indexOf(cur.id) >= 0;
          pdWish.classList.toggle('on', on);
          pdWish.setAttribute('aria-pressed', on ? 'true' : 'false');
          pdWish.setAttribute('aria-label', on ? 'In your wishlist' : 'Add to wishlist');
          pdWish.title = on ? 'In your wishlist' : 'Add to wishlist';
          if (pdWishTx) pdWishTx.textContent = on ? 'In your wishlist' : 'Add to wishlist';
        }
        function syncOwned() {
          if (!cur) return;
          if (!window.__coldOwned.ready()) {
            if (pdBuy) pdBuy.hidden = true;
            if (pdOwned) pdOwned.hidden = true;
            return;
          }
          var owned = isOwned(cur.id);
          if (pdBuy) pdBuy.hidden = owned;
          if (pdOwned) pdOwned.hidden = !owned;
          if (pdUpgrade) pdUpgrade.hidden = !(owned && cur.resell);
        }

        function catSlugFor(p) {
          var cats = window.__CATEGORIES || [];
          for (var i = 0; i < cats.length; i++) {
            if (cats[i].label === p.cat && cats[i].platform === p.platform) return cats[i].slug;
          }
          return (p.cat || '').toLowerCase().replace(/&/g, 'and')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        }

        function setNotFound(on) {
          var pd = pv.querySelector('.pd');
          if (!pd) return;
          var notice = pd.querySelector('.pd-notfound');
          Array.prototype.forEach.call(pd.children, function (c) {
            if (!c.classList.contains('pd-notfound')) c.hidden = on;
          });
          if (on && !notice) {
            pd.insertAdjacentHTML('beforeend', '<div class="pd-notfound">' +
              '<h1>Product not found</h1>' +
              '<p>We couldn’t find a product for this link - it may have been removed, renamed, or isn’t released yet.</p>' +
              '<a class="btn btn-primary" href="/shop">Browse the shop</a></div>');
          } else if (!on && notice) {
            notice.remove();
          }
        }
        function renderNotFound() {
          cur = null;
          setNotFound(true);
          document.title = 'Product not found - coldd Development';
          var robots = document.head.querySelector('meta[name="robots"]');
          if (!robots) { robots = document.createElement('meta'); robots.setAttribute('name', 'robots'); document.head.appendChild(robots); }
          robots.setAttribute('content', 'noindex, follow');
        }
        function render(id) {
          var cat = window.__CATALOG || [], p = null, i;
          for (i = 0; i < cat.length; i++) if (cat[i].id === id) { p = cat[i]; break; }
          if (!p && id) { renderNotFound(); return; }
          if (!p) p = cat[0];
          if (!p) return;
          if (p.priceNum <= 0) { location.replace('/shop?free=1'); return; }
          setNotFound(false);

          try {
            var _pretty = '/product/' + encodeURIComponent(p.id);
            var _sp = new URLSearchParams(location.search);
            _sp.delete('id');
            var _rest = _sp.toString();
            var _target = _pretty + (_rest ? '?' + _rest : '') + location.hash;
            if (location.pathname + location.search + location.hash !== _target) {
              history.replaceState(null, '', _target);
            }
          } catch (_e) {}
          var ups = updatesFor(p);
          var version = ups.length ? ups[0].version : 'v1.0';
          if (window.__interest) window.__interest.record(p.cat, p.title, 1, p.id);
          cur = { id: p.id, title: p.title, image: p.image, tag: p.cat, priceNum: p.priceNum, was: p.was || 0,
                  price: p.priceNum, licence: 'standard', resell: p.resell, platform: p.platform,
                  robuxPrice: p.robuxPrice != null ? p.robuxPrice : null,
                  robuxWas: p.robuxWas || null,
                  robuxDisabled: !!p.robuxDisabled,
                  resellPrice: p.resellPrice != null ? p.resellPrice : null,
                  resellRobuxPrice: p.resellRobuxPrice != null ? p.resellRobuxPrice : null };

          var catSlug = catSlugFor(p);
          var crumb = '<a href="/">Home</a><span>›</span>' +
            '<a href="' + (p.page || '/shop') + '">' + esc(p.platform) + '</a><span>›</span>' +
            '<a href="' + (p.page || '/shop') + '/' + catSlug + '/' + '">' + esc(p.cat) + '</a>';
          if (p.subcat) { var firstSub = p.subcat.split(',')[0]; crumb += '<span>›</span><span class="pd-crumb-cur">' + esc(window.__subcatLabel ? window.__subcatLabel(p.cat, firstSub) : humanize(firstSub)) + '</span>'; }
          else crumb = crumb.replace('<a href="' + (p.page || '/shop') + '/' + catSlug + '/' + '">' + esc(p.cat) + '</a>', '<span class="pd-crumb-cur">' + esc(p.cat) + '</span>');
          if (!document.getElementById('pd-back-css')) {
            var backCss = document.createElement('style'); backCss.id = 'pd-back-css';
            backCss.textContent = '.pd-back{display:inline-flex;align-items:center;gap:6px;margin-right:6px;padding:5px 12px 5px 9px;border-radius:999px;border:1px solid var(--hairline);background:rgba(255,255,255,.04);color:var(--fg-2);font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:color .15s,border-color .15s,background .15s}' +
              '.pd-back:hover{color:var(--fg);border-color:var(--hairline-strong,rgba(255,255,255,.2));background:rgba(255,255,255,.07)}.pd-back svg{flex:none}';
            document.head.appendChild(backCss);
          }
          var backHref = (p.page || '/shop') + '/' + catSlug + '/';
          if (pdCrumb) pdCrumb.innerHTML = '<button type="button" class="pd-back" id="pdBack"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>Back</span></button>' + crumb;
          var pdBackBtn = document.getElementById('pdBack');
          if (pdBackBtn) pdBackBtn.addEventListener('click', function () {
            var fromHere = false;
            try { fromHere = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (e) {}
            if (fromHere && history.length > 1) history.back(); else location.href = backHref;
          });

          if (pdTitle) pdTitle.textContent = p.title;
          if (pdSub) pdSub.textContent = p.desc || '';

          var g = gallery(p);
          curGallery = g;
          curIdx = 0;
          var pdVideoUrl = /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|player\.vimeo\.com)\//.test(p.video || '') ? p.video : '';
          var ytId = (pdVideoUrl.match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{11})/) || [])[1] || '';
          curVideo = pdVideoUrl;
          curVideoPlay = pdVideoUrl ? pdVideoUrl + (pdVideoUrl.indexOf('?') >= 0 ? '&' : '?') + 'autoplay=1' : '';
          if (pdDemo) pdDemo.hidden = !curVideoPlay;
          if (pdMain) pdMain.classList.toggle('has-demo', !!curVideoPlay);
          var media = g.map(function (src) { return { src: src }; });
          if (pdVideoUrl) media.splice(g.length ? 1 : 0, 0, { video: true, src: ytId ? 'https://i.ytimg.com/vi/' + ytId + '/mqdefault.jpg' : '' });
          if (pdThumbs) {
            pdThumbs.innerHTML = '';
            if (media.length > 1) media.forEach(function (m, i) {
              var t = document.createElement('button'); t.type = 'button';
              t.className = 'pd-thumb' + (m.video ? ' is-video' : '') + (i >= THUMB_SHOW ? ' is-extra' : '');
              if (m.video) {
                t.setAttribute('data-video', '1'); t.setAttribute('aria-label', 'Play video');
                t.innerHTML = '<span class="pd-thumb-play">' + PLAY_ICON + '</span><span class="pd-thumb-tag">Video</span>';
              } else {
                t.setAttribute('data-src', m.src); t.setAttribute('aria-label', 'View image');
              }
              if (m.src) t.style.backgroundImage = "url('" + (m.video ? m.src : window.imgThumb(m.src, 320)) + "')";
              var more = i === THUMB_SHOW - 1 && media.length > THUMB_SHOW;
              if (more) t.insertAdjacentHTML('beforeend', '<span class="pd-thumb-more">+' + (media.length - THUMB_SHOW + 1) + '</span>');
              t.addEventListener('click', function () {
                if (m.video) { showVideo(); return; }
                setMain(m.src);
                if (more && pdMain && matchMedia('(min-width: 641px)').matches) pdMain.click();
              });
              pdThumbs.appendChild(t);
            });
          }
          setMain(g[0] || '');

          if (pdLicence) pdLicence.hidden = !p.resell;
          if (pdLicNote) pdLicNote.hidden = !p.resell;
          if (pdLicResell) pdLicResell.hidden = !p.resell;
          if (pdLicResellTx) pdLicResellTx.hidden = !p.resell;
          setLic('standard');

          if (pdAboutTitle) {
            var kindWord = /\bsystem\b/i.test(p.title) ? 'system' : /\b(pack|packs|bundle|kit|collection)\b|\d+\s*\+/i.test(p.title) ? 'pack'
              : /game templates/i.test(p.cat || '') ? 'game' : /^maps$/i.test(p.cat || '') ? 'map' : '';
            pdAboutTitle.textContent = kindWord ? 'What’s in the ' + kindWord : 'What’s included';
          }
          if (pdAbout) {
            pdAbout.innerHTML = (p.longDesc && p.longDesc.trim()
              ? formatLongDesc(p.longDesc)
              : ('<p>' + esc(p.desc || '') + ' Every coldd release ships with clean, well documented files and free lifetime updates. If you get stuck, our team is one message away.</p>' +
                 '<ul class="pd-feat-list">' + FEATURES.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>')) + testLinkHtml(p);
            var feats = pdAbout.querySelectorAll(':scope > .pd-feat-list li');
            if (feats.length > FEAT_SHOW + 2) {
              for (var fi = FEAT_SHOW; fi < feats.length; fi++) feats[fi].hidden = true;
              var lastList = feats[FEAT_SHOW - 1].parentNode;
              var sib = lastList.nextElementSibling, pend = [];
              while (sib) {
                if (sib.tagName === 'UL') { pend.forEach(function (x) { x.hidden = true; x.setAttribute('data-pd-hid', ''); }); pend = []; }
                else if (!sib.classList.contains('pd-test-link')) pend.push(sib);
                sib = sib.nextElementSibling;
              }
              lastList.insertAdjacentHTML('afterend', '<button type="button" class="pd-more-btn" data-pd-more="feat">Show all ' + feats.length + ' features</button>');
            }
          }
          var tech = p.tech || {};
          if (pdTechList) {
            var techRows = [];
            if (p.cat) techRows.push(['Category', p.cat]);
            if (p.subcat) techRows.push(['Type', p.subcat.split(',').filter(Boolean).map(function (s) { return window.__subcatLabel ? window.__subcatLabel(p.cat, s) : humanize(s); }).filter(function (s, k, a) { return s && a.indexOf(s) === k; }).join(', ')]);
            techFor(p).forEach(function (r) { techRows.push(r); });
            if (ups.length) techRows.push(['Version', ups[0].version], ['Last updated', ups[0].date]);
            var dem = (window.__DEMAND || {})[p.id];
            var relAt = dem && dem.released ? dem.released : 0;
            if (relAt) techRows.push(['Released', fmtRevDate(new Date(relAt).toISOString())]);
            pdTechList.innerHTML = techRows.filter(function (r) { return r[1]; }).map(function (r) { return '<div class="pd-tech-row"><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('');
          }

          var owned = isOwned(p.id);

          var revs = reviewsFor(p);
          if (pdRevCount) pdRevCount.textContent = '(' + revs.length + ')';
          renderRevSummary(revs); renderRate(revs);
          if (pdPaneReviews) {
            pdPaneReviews.innerHTML = (owned ? renderReviewFormHtml(null) : '') + renderReviewListHtml(revs);
            revSelectedStars = 0;
            if (owned) loadMyReview(p.id);
          }

          if (pdPaneUpdates) {
            pdPaneUpdates.innerHTML = ups.length ? '<h3 class="pd-upd-h">Version history</h3>' + ups.map(function (u) {
              return '<div class="pd-upd"><div class="pd-upd-head"><span class="pd-upd-v">' + esc(u.version) + '</span><span class="pd-upd-date">' + esc(u.date) + '</span></div>' +
                '<p class="pd-upd-note">' + esc(u.note) + '</p></div>';
            }).join('') : '';
          }

          if (pdRelatedAll) pdRelatedAll.href = backHref;
          if (pdRelated) {
            var rel = related(p);
            pdRelated.innerHTML = rel.map(relatedCard).join('');
            if (pdRelatedWrap) pdRelatedWrap.hidden = rel.length === 0;
            fetchAlsoBought(p);
          }
          if (pdFaqList) {
            var faqs = faqFor(p);
            var faqCut = faqs.length > FAQ_SHOW + 2 ? FAQ_SHOW : faqs.length;
            pdFaqList.innerHTML = faqs.map(function (q, idx) {
              return '<details class="pd-faq-item"' + (idx >= faqCut ? ' hidden' : '') + '><summary>' + esc(q[0]) + '</summary><p>' + faqHtml(q[1]) + '</p></details>';
            }).join('');
            var faqMore = pv.querySelector('[data-pd-more="faq"]');
            if (faqMore) faqMore.remove();
            if (faqs.length > faqCut) pdFaqList.insertAdjacentHTML('afterend', '<button type="button" class="pd-more-btn" data-pd-more="faq">Show all ' + faqs.length + ' questions</button>');
          }

          syncWish(); syncOwned();
          renderAddonsBlock(); renderBundleCards(p);
          fitStickySidebar();
          applySeo(p, ups);
        }

        // "Cava Cafe Model for Roblox Studio - coldd". Must match page_title() in gen-product-pages.py.
        function pageTitle(p) {
          var t = p.title, cat = p.cat || '', sub = p.subcat || '', what = '';
          if (cat === 'Maps') what = /\bmaps?\b/i.test(t) ? '' : 'Map';
          else if (cat === 'Game Templates') what = /\b(template|game|kit)\b/i.test(t) ? '' : 'Game Template';
          else if (cat === 'Scripts & UI') what = /\b(system|ui|gui|hud|menu|kit|pack|script|scripted|console|screen|boards?)\b/i.test(t) ? '' : /scripted-systems/.test(sub) ? 'System' : 'UI';
          else if (cat === 'Animations & VFX') what = /\b(vfx|animations?|emotes?|effects?)\b/i.test(t) ? '' : /animation/.test(sub) ? 'Animations' : 'VFX';
          else if (cat === 'Uniforms & Gear') what = /\b(uniforms?|gear|pack|kit|morphs?|helmet|vest|outfit|dress|patch|patches)\b/i.test(t) ? '' : /morphs/.test(sub) ? 'Morph' : /2d-uniforms/.test(sub) ? 'Uniform' : '3D Gear';
          else if (cat === 'Graphics') what = /\b(logos?|icons?|thumbnails?)\b/i.test(t) ? '' : 'Graphics';
          else what = /\b(models?|packs?|kit|bundle|set|system)\b/i.test(t) ? '' : 'Model';
          return t + (what ? ' ' + what : '') + ' for Roblox Studio - coldd';
        }
        function applySeo(p, ups) {
          var seo = window.coldSeo;
          if (!seo) { document.title = p.title + ' - coldd'; return; }

          var title = pageTitle(p);
          var path = '/product/' + encodeURIComponent(p.id);
          var desc = p.desc || (p.longDesc || '').replace(/<[^>]+>/g, '') ||
            (p.title + ', a ' + (p.cat || 'game') + ' asset for ' + (p.platform || 'Roblox') + ' from coldd.');

          seo.apply({ title: title, description: desc, path: path, image: p.imageFull || p.image, type: 'product' });

          var sale = window.__saleView(p);
          var offer = {
            '@type': 'Offer',
            url: 'https://coldd.dev' + path,
            price: (sale ? sale.usd : p.priceNum || 0).toFixed(2),
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@type': 'Organization', name: 'coldd Development' }
          };
          if (sale && window.__ACTIVE_SALE && window.__ACTIVE_SALE.endDate) offer.priceValidUntil = window.__ACTIVE_SALE.endDate;
          var product = {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: p.title,
            description: seo.clamp(desc, 300),
            image: [seo.abs(p.imageFull || p.image)],
            sku: p.id,
            category: p.cat || '',
            brand: { '@type': 'Brand', name: 'coldd Development' },
            offers: offer
          };
          if (ups && ups.length && ups[0].version) product.releaseNotes = ups[0].version;
          // Google allows a rating made only of reviews collected here, not on other marketplaces.
          var own = (window.__REVIEWS || []).filter(function (r) { return r.productId === p.id && (r.source === 'coldd' || r.source === 'Website'); });
          if (own.length) {
            product.aggregateRating = {
              '@type': 'AggregateRating',
              ratingValue: (own.reduce(function (t, r) { return t + r.stars; }, 0) / own.length).toFixed(1),
              reviewCount: String(own.length),
              bestRating: '5', worstRating: '1'
            };
          }
          seo.jsonLd('ld-product', product);

          var catSlug = catSlugFor(p);
          var trail = [{ name: 'Home', path: '/' },
                       { name: p.platform || 'Shop', path: p.page || '/shop' }];
          if (p.cat) trail.push({ name: p.cat, path: (p.page || '/shop') + '/' + catSlug + '/' });
          trail.push({ name: p.title, path: path });
          seo.jsonLd('ld-crumbs', seo.breadcrumbs(trail));
        }

        if ($('pdAddBtn')) $('pdAddBtn').addEventListener('click', function () { if (cur) { add(cur); openCart(); } });
        if ($('pdBuyBtn')) $('pdBuyBtn').addEventListener('click', function () {
          if (!cur) return; add(cur);
          if (window.__goCheckout) window.__goCheckout(); else if (!window.__go) location.href = '/checkout'; else window.__go('checkout');
        });
        if (pdWish) pdWish.addEventListener('click', function () {
          if (!cur) return; var w = lsGet(WISH), i = w.indexOf(cur.id);
          var adding = i < 0;
          if (i >= 0) w.splice(i, 1); else w.push(cur.id);
          lsSet(WISH, w); syncWish();
          if (window.__wishSync) window.__wishSync(cur.id, adding);
          try { window.dispatchEvent(new CustomEvent('coldd:wish-changed', { detail: { id: cur.id, on: adding } })); } catch (_) {}
        });
        if (pdUpgrade) pdUpgrade.addEventListener('click', function () { if (cur) { setLic('resell'); add(cur); openCart(); } });
        if ($('pdDownload')) $('pdDownload').addEventListener('click', function () { location.href = '/dashboard?panel=owned'; });
        if ($('pdReview')) $('pdReview').addEventListener('click', function () { goToReviews(true); });
        var pdReferCode = null;
        if (pdReferCopy) pdReferCopy.addEventListener('click', function () {
          if (!cur) return;
          if (!window.coldAuth) return;
          window.coldSupabase.auth.getSession().then(function (res) {
            var session = res && res.data ? res.data.session : null;
            if (!session) { location.href = '/signin'; return; }
            var ready = pdReferCode ? Promise.resolve(pdReferCode) : window.coldAuth.invokeFn('get-referral-code', {}).then(function (r) {
              pdReferCode = r && r.code; return pdReferCode;
            });
            ready.then(function (code) {
              if (!code) return;
              var link = location.origin + '/product/' + encodeURIComponent(cur.id) + '?ref=' + encodeURIComponent(code);
              if (navigator.clipboard) navigator.clipboard.writeText(link).catch(function () {});
              if (window.__coldToast) window.__coldToast('Referral link copied', 'Buyers must accept optional cookies and sign in', 7000);
              var t = pdReferCopy.textContent; pdReferCopy.textContent = 'Copied!';
              setTimeout(function () { pdReferCopy.textContent = t; }, 1400);
            }).catch(function () {});
          });
        });
        if (pdReferLearn) pdReferLearn.addEventListener('click', function () { location.href = '/dashboard?panel=referrals'; });

        var revSelectedStars = 0;
        document.addEventListener('click', function (e) {
          if (e.target.closest && e.target.closest('[data-goto-reviews]')) goToReviews(false);
        });
        if (pdPaneReviews) {
          pdPaneReviews.addEventListener('click', function (e) {
            var starBtn = e.target.closest('.pd-rev-star-btn');
            if (!starBtn) return;
            revSelectedStars = Number(starBtn.getAttribute('data-star'));
            var btns = pdPaneReviews.querySelectorAll('.pd-rev-star-btn');
            for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', Number(btns[i].getAttribute('data-star')) <= revSelectedStars);
          });
          pdPaneReviews.addEventListener('submit', function (e) {
            var form = e.target.closest('#pdRevForm');
            if (!form || !cur) return;
            e.preventDefault();
            var msg = pdPaneReviews.querySelector('#pdRevFormMsg');
            var textEl = pdPaneReviews.querySelector('#pdRevText');
            var text = textEl ? textEl.value.trim() : '';
            var btn = form.querySelector('#pdRevSubmit');
            function showMsg(t) { if (msg) { msg.hidden = false; msg.textContent = t; } }
            if (!revSelectedStars) { showMsg('Please select a star rating.'); return; }
            if (!text) { showMsg('Please write a short review.'); return; }
            if (!window.coldAuth) return;
            var wasUpdate = !!btn && btn.textContent === 'Update review';
            if (btn) { btn.disabled = true; btn.textContent = 'Submitting…'; }
            window.coldAuth.invokeFn('submit-review', { slug: cur.id, stars: revSelectedStars, text: text })
              .then(function () {
                return refetchReviewsAndRender(cur.id).then(function () {
                  showMsg(wasUpdate ? 'Your review has been updated.' : 'Thanks! Your review is live.');
                  if (btn) { btn.disabled = false; btn.textContent = 'Update review'; }
                  var heading = form.querySelector('h4');
                  if (heading) heading.textContent = 'Your review';
                });
              })
              .catch(function (err) {
                showMsg((err && err.message) || 'Could not submit review.');
                if (btn) { btn.disabled = false; btn.textContent = wasUpdate ? 'Update review' : 'Submit review'; }
              });
          });
        }

        function syncRelatedPricing() {
          if (!pdRelated) return;
          pdRelated.querySelectorAll('.product').forEach(function (card) {
            var id = card.getAttribute('data-id');
            var p = (window.__CATALOG || []).filter(function (x) { return x.id === id; })[0];
            if (!p) return;
            var priceEl = card.querySelector('.p-price');
            if (!priceEl) return;
            var robuxMode = window.__currencyMode ? window.__currencyMode() === 'robux' : false;
            var rbx = robuxMode ? catalogRobuxPrice(p.id) : null;
            priceEl.textContent = rbx != null ? ('R$ ' + Math.round(rbx).toLocaleString('en-US')) : ((p.robuxDisabled && window.__fiat) ? window.__fiat(p.priceNum) : (window.__money ? window.__money(p.priceNum) : ('$' + p.priceNum)));
          });
        }
        window.addEventListener('currencychange', function () { if (cur) { refreshPrice(); renderBundleCards(cur); } syncRelatedPricing(); });
        document.addEventListener('coldd:bundles-changed', function () { if (cur) renderBundleCards(cur); });
        window.__renderProduct = render;
        if (!window.__singleFile) {
          pv.hidden = false;
          var q = (location.pathname.match(/^\/product\/([^\/?#]+)/) || [])[1]
                || (location.search.match(/[?&]id=([^&]+)/) || [])[1];
          if (q) { try { q = decodeURIComponent(q); } catch (e) { q = ''; } }
          render(q || '');
          if (/[?&]tab=reviews\b/.test(location.search)) goToReviews(true);
        }
      })();

      window.addEventListener('currencychange', function () {
        updateBadge(); renderCart();
      });

      updateBadge();
    })();

    (function () {
      var btn = document.getElementById('accountBtn');
      if (!btn) return;

      function isLoggedIn() { try { return localStorage.getItem('coldd_auth') === 'in'; } catch (e) { return false; } }

      if (window.coldSupabase) {
        window.coldSupabase.auth.getSession().then(function (res) {
          var hasSession = !!(res && res.data && res.data.session);
          var flaggedIn = isLoggedIn();
          if (hasSession === flaggedIn) return;
          try { localStorage.setItem('coldd_auth', hasSession ? 'in' : 'out'); } catch (e) {}
          if (!hasSession) { try { localStorage.removeItem('coldd_profile'); localStorage.removeItem('coldd_is_admin'); } catch (e) {} }
        }).catch(function () {});
      }

      var menu = null, overlay = null;

      function buildMenu() {
        menu = document.createElement('div');
        menu.className = 'account-menu';
        menu.hidden = true;
        var p = window.coldAuth && window.coldAuth.getProfile ? window.coldAuth.getProfile() : null;
        var initial = (p && p.name) ? p.name.trim().charAt(0).toUpperCase() : '?';
        var avatarUrl = window.coldAuth && window.coldAuth.avatarUrlFor ? window.coldAuth.avatarUrlFor(p) : (p && p.avatar);
        var avatarHtml = avatarUrl
          ? '<span class="account-menu-av account-menu-av-lg" style="background-image:url(' + avatarUrl + ')"></span>'
          : '<span class="account-menu-av account-menu-av-lg">' + initial + '</span>';
        var displayName = (p && p.name) ? p.name : 'Member';
        var subtitle = (p && p.email) ? p.email
          : (p && p.provider ? (p.provider.charAt(0).toUpperCase() + p.provider.slice(1) + ' account') : '');
        function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
        var links = [
          ['/dashboard', 'Dashboard', '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'],
          ['/dashboard?panel=purchases', 'Purchase History', '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>'],
          ['/dashboard?panel=owned', 'Licenses', '<path d="m12 2 7 4v6c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/>'],
          ['/dashboard?panel=wishlist', 'Wishlist', '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>'],
          ['/dashboard?panel=referrals', 'Referrals', '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>'],
          ['/dashboard?panel=account', 'Settings', '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.14.5.6.86 1.11.86H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>']
        ];
        var itemsHtml = links.map(function (l) {
          return '<a href="' + l[0] + '" class="account-menu-item">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + l[2] + '</svg>' +
            '<span>' + l[1] + '</span></a>';
        }).join('');
        menu.innerHTML =
          '<div class="account-menu-head">' + avatarHtml +
          '<span class="account-menu-id"><strong>' + esc(displayName) + '</strong>' +
          (subtitle ? '<em>' + esc(subtitle) + '</em>' : '') + '</span></div>' +
          '<div class="account-menu-list">' + itemsHtml + '</div>' +
          '<button type="button" class="account-menu-item account-menu-signout" id="menuSignout">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>' +
          '<span>Sign out</span></button>';
        btn.parentNode.style.position = 'relative';
        btn.parentNode.appendChild(menu);
        menu.querySelector('#menuSignout').addEventListener('click', function () {
          closeMenu();
          openConfirm();
        });

        if (window.coldAuth && window.coldAuth.checkIsAdmin) {
          var addAdminRow = function () {
            if (menu.querySelector('.account-menu-admin')) return;
            var box = document.createElement('a');
            box.href = '/admin';
            box.className = 'account-menu-admin';
            box.innerHTML =
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 7 4v6c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>' +
              '<span>Admin panel</span>';
            menu.insertBefore(box, menu.querySelector('#menuSignout'));
          };
          if (window.coldAuth.checkIsAdmin.cached && window.coldAuth.checkIsAdmin.cached()) addAdminRow();
          window.coldAuth.checkIsAdmin().then(function (info) {
            var row = menu.querySelector('.account-menu-admin');
            if (info && info.isAdmin) addAdminRow();
            else if (row) row.remove();
          }).catch(function () {});
        }
      }

      function toggleMenu() {
        if (!menu) buildMenu();
        var opening = menu.hidden;
        if (opening) window.__coldCloseNotifPanel && window.__coldCloseNotifPanel();
        menu.hidden = !menu.hidden;
        if (!menu.hidden) window.__coldMenuFit && window.__coldMenuFit(menu, btn);
      }
      function closeMenu() { if (menu) menu.hidden = true; }
      window.__coldCloseAccountMenu = closeMenu;

      function buildConfirm() {
        overlay = document.createElement('div');
        overlay.className = 'confirm-overlay';
        overlay.hidden = true;
        overlay.innerHTML =
          '<div class="confirm-modal" role="dialog" aria-modal="true"><h3 class="confirm-title">Sign out of coldd?</h3><p>You will need to sign in again to download or manage your products.</p><div class="confirm-actions">' +
          '<button class="btn btn-tinted" type="button" id="navSignoutCancel">Cancel</button>' +
          '<button class="btn btn-primary" type="button" id="navSignoutConfirm">Sign out</button>' +
          '</div></div>';
        document.body.appendChild(overlay);
        overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.hidden = true; });
        overlay.querySelector('#navSignoutCancel').addEventListener('click', function () { overlay.hidden = true; });
        overlay.querySelector('#navSignoutConfirm').addEventListener('click', function () {
          overlay.hidden = true;
          try { localStorage.setItem('coldd_auth', 'out'); } catch (e) {}
          (window.coldAuth ? window.coldAuth.signOut() : Promise.resolve()).then(function () { location.href = '/'; });
        });
      }
      function openConfirm() { if (!overlay) buildConfirm(); overlay.hidden = false; }

      btn.addEventListener('click', function (e) {
        e.preventDefault();
        if (isLoggedIn()) toggleMenu();
        else location.href = '/signin';
      });
      document.addEventListener('click', function (e) {
        if (menu && !menu.hidden && !e.target.closest('.account-menu') && e.target !== btn && !e.target.closest('#accountBtn')) closeMenu();
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
    })();

    (function () {
      var wrap = document.getElementById('notifWrap');
      var btn = document.getElementById('notifBtn');
      var panel = document.getElementById('notifPanel');
      var list = document.getElementById('notifList');
      var badge = document.getElementById('notifBadge');
      var markAllBtn = document.getElementById('notifMarkAll');
      if (!wrap || !btn || !panel || !list || !badge) return;

      function isLoggedIn() { try { return localStorage.getItem('coldd_auth') === 'in'; } catch (e) { return false; } }
      function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function fmtWhen(iso) {
        var d = new Date(iso), diff = Date.now() - d.getTime();
        var mins = Math.floor(diff / 60000);
        if (mins < 1) return 'just now';
        if (mins < 60) return mins + 'm ago';
        var hrs = Math.floor(mins / 60);
        if (hrs < 24) return hrs + 'h ago';
        var days = Math.floor(hrs / 24);
        if (days < 7) return days + 'd ago';
        return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      }

      var NOTIFS = [];

      function renderBadge() {
        var unread = NOTIFS.filter(function (n) { return !n.read_at; }).length;
        if (unread > 0) { badge.hidden = false; badge.textContent = unread > 99 ? '99+' : String(unread); }
        else badge.hidden = true;
      }

      var NOTIF_SVG = {
        bell: '<path d="M6 8a6 6 0 0 1 12 0c0 4.5 1.2 6.6 2.1 7.7.5.6.1 1.3-.6 1.3H4.5c-.7 0-1.1-.7-.6-1.3C4.8 14.6 6 12.5 6 8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
        receipt: '<path d="M4 3v18l2-1.5L8 21l2-1.5L12 21l2-1.5L16 21l2-1.5L20 21V3l-2 1.5L16 3l-2 1.5L12 3l-2 1.5L8 3 6 4.5 4 3Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
        tag: '<path d="M20.6 13.4 12 22l-8-8V4h10l6.6 6.6a2 2 0 0 1 0 2.8Z"/><circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/>',
        star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 18l-5.9 3 1.2-6.5L2.5 9.4l6.6-.9z"/>',
        download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
        spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
        gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C9.5 3 12 8 12 8s2.5-5 4.5-5a2.5 2.5 0 0 1 0 5"/>'
      };
      function notifMediaHtml(n) {
        var m = (n.url || '').match(/[?&]id=([^&#]+)/);
        if (m) {
          var slug = decodeURIComponent(m[1]);
          var p = (window.__CATALOG || []).filter(function (c) { return c.id === slug; })[0];
          if (p && p.image) {
            var src = window.imgUrl ? window.imgUrl(p.image) : p.image;
            return '<span class="notif-item-thumb" style="background-image:url(\'' + src + '\')"></span>';
          }
        }
        var t = (n.title + ' ' + (n.body || '')).toLowerCase();
        var key = /^prize claim/.test(t) ? 'gift'
          : /order|receipt|purchase|payment|invoice/.test(t) ? 'receipt'
          : /sale|deal|discount|% off|drop|price/.test(t) ? 'tag'
          : /review/.test(t) ? 'star'
          : /update|new version|patch|changelog/.test(t) ? 'download'
          : /welcome|thanks for joining|get started/.test(t) ? 'spark'
          : 'bell';
        return '<span class="notif-item-icon" data-kind="' + key + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + NOTIF_SVG[key] + '</svg></span>';
      }
      function renderList() {
        if (!NOTIFS.length) { list.innerHTML = '<p class="notif-empty">No notifications yet.</p>'; return; }
        list.innerHTML = NOTIFS.map(function (n) {
          var safeUrl = window.__safeHref(n.url);
          var tag = safeUrl ? 'a' : 'div';
          var href = safeUrl ? ' href="' + esc(safeUrl) + '"' : '';
          return '<' + tag + ' class="notif-item' + (n.read_at ? '' : ' unread') + '" data-id="' + esc(n.id) + '"' + href + '>' +
            notifMediaHtml(n) +
            '<div class="notif-item-main">' +
              '<div class="notif-item-title">' + esc(n.title) + '</div>' +
              (n.body ? '<div class="notif-item-body">' + esc(n.body) + '</div>' : '') +
              '<div class="notif-item-date">' + fmtWhen(n.created_at) + '</div>' +
            '</div>' +
            '</' + tag + '>';
        }).join('');
      }

      function loadNotifs() {
        if (!window.coldSupabase) return;
        window.coldSupabase.auth.getSession().then(function (res) {
          var session = res && res.data && res.data.session;
          if (!session) { wrap.hidden = true; document.documentElement.classList.remove('auth-in'); return; }
          wrap.hidden = false;
          return window.coldSupabase.from('notifications').select('*').eq('user_id', session.user.id)
            .order('created_at', { ascending: false }).limit(50).then(function (r) {
              if (r.error) { console.error('[coldd] failed to load notifications:', r.error.message); return; }
              NOTIFS = r.data || [];
              renderBadge();
              if (!panel.hidden) renderList();
            });
        }).catch(function () {});
      }

      function markRead(ids) {
        if (!ids.length || !window.coldSupabase) return Promise.resolve();
        var now = new Date().toISOString();
        ids.forEach(function (id) {
          var n = NOTIFS.filter(function (x) { return x.id === id; })[0];
          if (n) n.read_at = now;
        });
        renderBadge(); renderList();
        return window.coldSupabase.from('notifications').update({ read_at: now }).in('id', ids).then(function () {});
      }

      function togglePanel() {
        var opening = panel.hidden;
        if (opening) window.__coldCloseAccountMenu && window.__coldCloseAccountMenu();
        panel.hidden = !panel.hidden;
        if (!panel.hidden) {
          renderList();
          var unreadIds = NOTIFS.filter(function (n) { return !n.read_at; }).map(function (n) { return n.id; });
          if (unreadIds.length) markRead(unreadIds);
        }
      }
      window.__coldCloseNotifPanel = function () { panel.hidden = true; };

      btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); togglePanel(); });
      if (markAllBtn) markAllBtn.addEventListener('click', function (e) {
        e.preventDefault();
        markRead(NOTIFS.filter(function (n) { return !n.read_at; }).map(function (n) { return n.id; }));
      });
      document.addEventListener('click', function (e) {
        if (!panel.hidden && !e.target.closest('.nav-notif')) panel.hidden = true;
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') panel.hidden = true; });

      loadNotifs();

      var pollId = setInterval(function () { if (!document.hidden) loadNotifs(); }, 60000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) loadNotifs(); });
      window.addEventListener('beforeunload', function () { clearInterval(pollId); });
    })();

    (function () {
      var KEY = 'coldd_auth';

      window.__isLoggedIn = function () { try { return localStorage.getItem(KEY) !== 'out'; } catch (e) { return true; } };
      function setState(v) { try { localStorage.setItem(KEY, v ? 'in' : 'out'); } catch (e) {} }

      window.__goDashboard = function () {
        if (window.__go) window.__go('dashboard');
        else location.href = '/dashboard';
      };
      window.__demoLogin = function () { setState(true); window.__goDashboard(); };

      var dash = document.querySelector('.dash-page');
      if (!dash) return;

      var adminLink = document.getElementById('dashAdminLink');
      if (adminLink && window.coldAuth && window.coldAuth.checkIsAdmin) {
        if (window.coldAuth.checkIsAdmin.cached && window.coldAuth.checkIsAdmin.cached()) adminLink.hidden = false;
        window.coldAuth.checkIsAdmin().then(function (info) { adminLink.hidden = !info.isAdmin; });
      }

      var panels = dash.querySelectorAll('.dash-panel');
      var IMPORT_OPEN = false, importOn = false;
      function allowImport() {
        var box = document.getElementById('panel-import');
        if (importOn || !box) return;
        importOn = true;
        dash.querySelectorAll('.im-open').forEach(function (b) { b.hidden = false; });
        var s = document.createElement('script');
        s.src = box.getAttribute('data-src');
        document.body.appendChild(s);
        if (dash.querySelector('.im-ctas')) renderOwnedGrid();
      }
      function showPanel(name, keepUrl) {
        if (!dash.querySelector('#panel-' + name) || (name === 'import' && !importOn)) name = 'owned';
        panels.forEach(function (p) { p.hidden = (p.id !== 'panel-' + name); });
        dash.querySelectorAll('.tc-tabs a').forEach(function (a) {
          var on = a.getAttribute('data-panel') === (name === 'import' ? 'owned' : name);
          a.classList.toggle('on', on);
          if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        });
        if (!keepUrl && window.history && history.replaceState) {
          try {
            var qs = new URLSearchParams(location.search);
            if (name === 'owned') qs.delete('panel'); else qs.set('panel', name);
            var s = qs.toString();
            history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash);
          } catch (e) {}
        }
        if (name === 'wishlist' && typeof renderWishlist === 'function') renderWishlist();
        if (name === 'account' && typeof loadSecurity === 'function') loadSecurity();
        if (name === 'account' && typeof window.__initSellerProfile === 'function') window.__initSellerProfile();
        if (window.__resellRequired) window.__resellRequired(name);
        if (name === 'referrals' && typeof refreshReferrals === 'function') refreshReferrals();
        if (name === 'import' && window.__importPanel) window.__importPanel();
      }
      dash.addEventListener('click', function (e) {
        var a = e.target.closest('[data-panel]');
        if (!a) return;
        if (a.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return;
        e.preventDefault();
        showPanel(a.getAttribute('data-panel'));
      });

      var initialPanel = new URLSearchParams(location.search).get('panel');
      if (IMPORT_OPEN) allowImport();
      else if (window.coldAuth && window.coldAuth.checkIsAdmin) {
        window.coldAuth.checkIsAdmin().then(function (info) {
          if (info && info.isAdmin) allowImport();
          if (initialPanel === 'import' && new URLSearchParams(location.search).get('panel') === 'import') showPanel('import');
        }).catch(function () {});
      }
      if (initialPanel && /^[a-z][a-z0-9_-]*$/i.test(initialPanel)) showPanel(initialPanel, !!dash.querySelector('#panel-' + initialPanel));

      var WISH_KEY = 'coldd_wish_v1';
      function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function wishIds() { try { return JSON.parse(localStorage.getItem(WISH_KEY) || '[]') || []; } catch (e) { return []; } }
      function saveWishIds(ids) { try { localStorage.setItem(WISH_KEY, JSON.stringify(ids)); } catch (e) {} }
      function wishIsOwned(id) {
        return !!(window.__coldOwned && (window.__coldOwned.has(id) || window.__coldOwned.has(id, 'resell')));
      }
      function pruneOwnedWishes() {
        if (!window.__coldOwned || !window.__coldOwned.ready()) return wishIds();
        var before = wishIds();
        var kept = before.filter(function (id) { return !wishIsOwned(id); });
        if (kept.length !== before.length) {
          saveWishIds(kept);
          if (window.__wishSync) before.filter(function (id) { return wishIsOwned(id); }).forEach(function (id) { window.__wishSync(id, false); });
        }
        return kept;
      }
      function withWishOwnership(cb) {
        if (!window.__coldOwned) { cb(); return; }
        window.__coldOwned.load().then(cb, cb);
      }
      if (window.__wishSync) wishIds().forEach(function (id) { window.__wishSync(id, true); });
      function wishSaleHtml(p) {
        var v = window.__saleView(p);
        if (!v) return wishPriceText(p);
        var rbx = window.__currencyMode && window.__currencyMode() === 'robux' && v.rbx != null;
        function txt(usd, r) { return rbx ? 'R$ ' + Math.round(r).toLocaleString('en-US') : (p.robuxDisabled && window.__fiat) ? window.__fiat(usd) : (window.__money ? window.__money(usd) : '$' + usd); }
        return '<span class="dp-was">' + txt(v.was, v.rbxWas) + '</span>' + txt(v.usd, v.rbx);
      }
      function wishPriceText(p) {
        var robuxMode = window.__currencyMode ? window.__currencyMode() === 'robux' : false;
        var rbx = robuxMode && p.robuxPrice > 0 ? p.robuxPrice : null;
        return rbx != null ? ('R$ ' + Math.round(rbx).toLocaleString('en-US')) : ((p.robuxDisabled && window.__fiat) ? window.__fiat(p.priceNum) : (window.__money ? window.__money(p.priceNum) : ('$' + p.priceNum)));
      }
      var wishBundleCache = null;
      var wishBundleFetched = false;
      function loadWishBundle(cb) {
        if (wishBundleFetched) { cb(); return; }
        if (!window.coldSupabase) { wishBundleFetched = true; wishBundleCache = false; cb(); return; }
        function fromToken() {
          var token = null;
          try { token = localStorage.getItem('coldd_bundle_token'); } catch (e) {}
          if (!token) { wishBundleFetched = true; wishBundleCache = false; cb(); return; }
          window.coldSupabase.functions.invoke('get-bundle-deal', { body: { token: token } }).then(function (res) {
            var data = res && res.data;
            wishBundleFetched = true;
            wishBundleCache = (data && data.ok) ? { slugs: data.slugs, itemPct: data.itemPct, bundlePct: data.bundlePct, anchorSlug: data.anchorSlug || null, anchorPct: Number(data.anchorPct) || 0 } : false;
            cb();
          }).catch(function () { wishBundleFetched = true; wishBundleCache = false; cb(); });
        }
        window.coldSupabase.functions.invoke('get-my-bundle-deal', { body: {} }).then(function (res) {
          var data = res && res.data;
          if (data && data.ok) {
            wishBundleFetched = true;
            wishBundleCache = { slugs: data.slugs, itemPct: data.itemPct, bundlePct: data.bundlePct, anchorSlug: data.anchorSlug || null, anchorPct: Number(data.anchorPct) || 0 };
            cb();
            return;
          }
          fromToken();
        }).catch(fromToken);
      }
      function renderWishlist() {
        var el = document.getElementById('dashWishlistRows');
        if (!el) return;
        withWishOwnership(function () { pruneOwnedWishes(); loadWishBundle(function () { paintWishlist(el); }); });
      }
      function paintWishlist(el) {
        var ids = pruneOwnedWishes();
        var cat = window.__CATALOG || [];
        var items = ids.map(function (id) { return cat.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean);
        if (!items.length) { el.innerHTML = '<p class="dash-empty-note">Nothing saved yet - tap the heart on any product to add it here.</p>'; return; }
        var bundle = wishBundleCache || null;
        var wishedSlugs = items.map(function (p) { return p.id; });
        var dealItems = bundle ? items.filter(function (p) { return bundle.slugs.indexOf(p.id) !== -1; }) : [];
        var allDealItemsWished = bundle ? bundle.slugs.every(function (s) { return wishedSlugs.indexOf(s) !== -1; }) : false;
        var banner = '';
        var anchorShown = dealItems.length && bundle.anchorPct > 0 && dealItems.some(function (p) { return p.id === bundle.anchorSlug; });
        var anchorTop = anchorShown ? Math.max(bundle.anchorPct, allDealItemsWished ? bundle.itemPct + bundle.bundlePct : 0) : 0;
        if (anchorShown && anchorTop > (allDealItemsWished ? bundle.itemPct + bundle.bundlePct : bundle.itemPct)) {
          banner = '<div class="wish-deal-banner"><strong>Up to ' + anchorTop + '% off</strong> ' + dealItems.length + ' item' + (dealItems.length > 1 ? 's' : '') + ' below.</div>';
        } else if (dealItems.length) {
          banner = '<div class="wish-deal-banner">' +
            (allDealItemsWished
              ? ('<strong>' + (bundle.itemPct + bundle.bundlePct) + '% off</strong> all ' + dealItems.length + ' discounted items below if you get them together.')
              : ('<strong>' + bundle.itemPct + '% off</strong> ' + dealItems.length + ' item' + (dealItems.length > 1 ? 's' : '') + ' below - add every discounted one for ' + (bundle.itemPct + bundle.bundlePct) + '% off instead.')) +
            '</div>';
        }
        el.innerHTML = banner + items.map(function (p) {
          var href = '/product/' + encodeURIComponent(p.id);
          var inDeal = bundle && bundle.slugs.indexOf(p.id) !== -1;
          var priceHtml = inDeal ? wishPriceText(p) : wishSaleHtml(p);
          if (inDeal) {
            var basePct = bundle.anchorSlug === p.id && bundle.anchorPct > 0 ? bundle.anchorPct : bundle.itemPct;
            var pct = allDealItemsWished ? Math.max(basePct, bundle.itemPct + bundle.bundlePct) : basePct;
            var discounted = Math.round(p.priceNum * (1 - pct / 100) * 100) / 100;
            var wishRbx = window.__currencyMode && window.__currencyMode() === 'robux' && !p.robuxDisabled && p.robuxPrice > 0;
            priceHtml = '<span class="dp-was">' + wishPriceText(p) + '</span>' + (wishRbx ? 'R$ ' + Math.round(p.robuxPrice * (1 - pct / 100)).toLocaleString('en-US') : (p.robuxDisabled && window.__fiat) ? window.__fiat(discounted) : (window.__money ? window.__money(discounted) : ('$' + discounted)));
          }
          return '<div class="tc-card glass" data-id="' + esc(p.id) + '">' +
            '<a class="tc-cover" href="' + href + '" tabindex="-1" aria-hidden="true" style="background-image:url(\'' + p.image + '\')">' +
            (inDeal ? '<span class="tc-badge deal">Deal</span>' : '') + '</a>' +
            '<button class="tc-x wl-remove" type="button" aria-label="Remove from wishlist">' + window.msym('close', 18) + '</button>' +
            '<div class="tc-body"><a class="tc-title" href="' + href + '">' + esc(p.title) + '</a>' +
            '<span class="tc-price" data-usd="' + p.priceNum + '">' + priceHtml + '</span>' +
            '<div class="tc-act tc-act-wl"><button class="tc-btn wl-add" type="button">Add to cart</button><button class="tc-btn primary wl-buy" type="button">Buy now</button></div></div></div>';
        }).join('');
      }
      function renderWishlistPreview(skipOwnershipLoad) {
        var el = document.getElementById('dashWishlistPreview');
        if (!el) return;
        if (!skipOwnershipLoad && window.__coldOwned && !window.__coldOwned.ready()) { withWishOwnership(function () { renderWishlistPreview(true); }); return; }
        var ids = pruneOwnedWishes().slice(0, 3);
        var cat = window.__CATALOG || [];
        var items = ids.map(function (id) { return cat.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean);
        el.innerHTML = items.length ? items.map(function (p) {
          return '<div class="dash-row" data-id="' + esc(p.id) + '"><span class="dr-thumb" style="background-image:url(\'' + p.image + '\')"></span>' +
            '<div class="dr-main"><a class="dr-title-link" href="/product/' + encodeURIComponent(p.id) + '">' + esc(p.title) + '</a><div class="dr-sub"><span class="p-price" data-fixed="1">' + wishSaleHtml(p) + '</span></div></div>' +
            '<div class="dr-actions"><button class="p-add wl-add" type="button">Add to cart</button><button class="p-buy wl-buy" type="button">Buy now</button></div></div>';
        }).join('') : '<p class="dash-empty-note">Nothing saved yet - tap the heart on any product to add it here.</p>';
      }
      function dashRecCard(p) {
        return '<article class="product" data-id="' + esc(p.id) + '" data-resell="' + (p.resell ? 'yes' : 'no') + '" data-catlabel="' + esc(p.cat) + '" data-price="' + p.priceNum + '">' +
          '<div class="p-thumb" style="background-image:url(\'' + p.image + '\')"></div>' +
          '<div class="p-body"><h3 class="p-name">' + esc(p.title) + '</h3>' +
          '<div class="p-price-row"><span class="p-price" data-usd="' + p.priceNum + '">' + wishPriceText(p) + '</span></div>' +
          '<p class="p-sum">' + esc(p.desc || '') + '</p>' +
          '<div class="p-actions"><button class="p-buy" type="button">Buy now</button>' +
          '<button class="p-add" type="button">Add to cart</button></div></div></article>';
      }
      function renderRecommended() {
        var card = document.getElementById('dashRecommendedCard');
        var el = document.getElementById('dashRecommended');
        if (!card || !el || !window.coldSupabase) return;
        window.coldSupabase.auth.getSession().then(function (res) {
          var session = res && res.data && res.data.session;
          if (!session) return;
          return window.coldSupabase.rpc('get_recommended_for_user', { p_user_id: session.user.id, p_limit: 3 }).then(function (r) {
            var slugs = (r.data || []).map(function (row) { return row.product_slug; });
            if (!slugs.length) return;
            var cat = window.__CATALOG || [];
            var items = slugs.map(function (s) { return cat.filter(function (p) { return p.id === s; })[0]; }).filter(Boolean);
            if (!items.length) return;
            el.innerHTML = items.map(dashRecCard).join('');
            card.hidden = false;
          });
        }).catch(function () {});
      }
      renderRecommended();

      function renderSetDeal() {
        var card = document.getElementById('dashSetDealCard');
        var grid = document.getElementById('dashSetDealGrid');
        if (!card || !grid || !window.coldSupabase || !window.coldAuth) return;
        window.coldAuth.invokeFn('get-set-deal', {}).then(function (data) {
          var d = data && data.deal;
          if (!d || !d.items || !d.items.length) return;
          document.getElementById('dashSetDealSub').textContent =
            'You own ' + d.ownedCount + ' of ' + d.totalCount + ' in the ' + d.label + ' collection. Get the rest at ' +
            d.itemPct + '% off each (' + d.bundlePct + '% off if you take them all).';
          var cat = window.__CATALOG || [];
          grid.innerHTML = d.items.map(function (it) {
            var p = cat.filter(function (x) { return x.id === it.slug; })[0];
            return p ? dashRecCard(p) : '';
          }).join('');
          document.getElementById('dashSetDealAdd').onclick = function () {
            d.items.forEach(function (it) {
              var p = cat.filter(function (x) { return x.id === it.slug; })[0];
              if (p && window.__cartAdd) window.__cartAdd({ id: p.id, title: p.title, price: p.priceNum, image: p.image, tag: p.cat || '' });
            });
            try { localStorage.setItem('coldd_bundle_token', d.token); } catch (e) {}
            location.href = '/checkout';
          };
          card.hidden = false;
        }).catch(function () {});
      }
      renderSetDeal();

      window.addEventListener('currencychange', function () {
        if (document.getElementById('dashWishlistRows')) renderWishlist();
        if (document.getElementById('dashWishlistPreview')) renderWishlistPreview();
      });
      function wishCardClick(e) {
        var row = e.target.closest('.tc-card, .dash-prod, .dash-row'); if (!row) return;
        var id = row.getAttribute('data-id');
        var p = (window.__CATALOG || []).filter(function (x) { return x.id === id; })[0];
        if (e.target.closest('.wl-remove')) {
          saveWishIds(wishIds().filter(function (x) { return x !== id; }));
          renderWishlist();
          renderWishlistPreview();
          if (window.__wishSync) window.__wishSync(id, false);
        } else if ((e.target.closest('.wl-buy') || e.target.closest('.wl-add')) && wishIsOwned(id)) {
          pruneOwnedWishes(); renderWishlist(); renderWishlistPreview();
        } else if (e.target.closest('.wl-buy') && p) {
          if (window.__cartAdd) window.__cartAdd({ id: p.id, title: p.title, price: p.priceNum, image: p.image, tag: p.cat || '' });
          location.href = '/checkout';
        } else if (e.target.closest('.wl-add') && p) {
          if (window.__cartAdd) window.__cartAdd({ id: p.id, title: p.title, price: p.priceNum, image: p.image, tag: p.cat || '' });
          var btn = e.target.closest('.wl-add');
          var t = btn.textContent; btn.textContent = 'Added ✓'; btn.disabled = true;
          setTimeout(function () { btn.textContent = t; btn.disabled = false; }, 1400);
        }
      }
      var wishlistRows = document.getElementById('dashWishlistRows');
      if (wishlistRows) wishlistRows.addEventListener('click', wishCardClick);
      var wishlistPreview = document.getElementById('dashWishlistPreview');
      if (wishlistPreview) wishlistPreview.addEventListener('click', wishCardClick);

      function fmtDate(iso) {
        try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
        catch (e) { return iso; }
      }
      function shortOrderId(id) { return '#' + String(id).slice(0, 8).toUpperCase(); }
      function setBtnLoading(btn, loading) {
        if (!btn) return;
        btn.disabled = loading;
        btn.classList.toggle('is-loading', loading);
        var spinner = btn.querySelector('.btn-spinner');
        if (spinner) spinner.hidden = !loading;
      }

      function orderMoney(o) {
        if (o.currency === 'robux') {
          return 'R$ ' + Math.round(Number(o.total_robux) || 0).toLocaleString('en-US');
        }
        var usd = Number(o.total_usd) || 0;
        return '$' + usd.toFixed(2);
      }

      var PURCHASE_ROWS = [];
      function renderPurchases(orders, sentGiftOrders) {
        PURCHASE_ROWS = orders.map(function (o) { return { order: o, sentAsGift: false }; })
          .concat((sentGiftOrders || []).map(function (o) { return { order: o, sentAsGift: true }; }))
          .sort(function (a, b) { return new Date(b.order.created_at) - new Date(a.order.created_at); });
        renderPurchasesTable();
      }
      var PURCH_FILTER = 'all';
      var PURCH_OPEN = {};
      function orderKind(r) {
        var o = r.order;
        if (r.sentAsGift) return 'sent';
        if (o.source === 'granted' || o.purchased_by_user_id) return 'gift';
        return 'paid';
      }
      function usdText(n) { return '$' + (Number(n) || 0).toFixed(2); }
      function orderPayLabel(o) {
        if (o.currency === 'robux') return 'Robux';
        var m = String(o.payment_method || o.payment_provider || '').toLowerCase();
        if (m === 'card' || m === 'stripe') return 'Card';
        if (m === 'paypal') return 'PayPal';
        if (m === 'crypto') return 'Crypto';
        if (m === 'robux') return 'Robux';
        if (Number(o.store_credit_applied) > 0 && !(Number(o.total_usd) > 0)) return 'Store credit';
        if (!(Number(o.total_usd) > 0)) return 'Free';
        return m ? m.charAt(0).toUpperCase() + m.slice(1) : '';
      }
      function orderItemTitle(i) { return String(i.title || '').replace(/\s*\(Resell licen[cs]e\)\s*$/i, ''); }
      function orderIdText(r) { return orderKind(r) === 'gift' ? shortOrderId(r.order.id).replace('#', 'GIFT-') : shortOrderId(r.order.id); }
      function orderBtns(o, i) {
        var slug = i && i.product_slug;
        if (!slug) return '';
        var href = '/product/' + encodeURIComponent(slug);
        var b = '';
        if (o.status === 'paid') {
          b += '<button class="tc-btn dr-download" type="button" data-slug="' + esc(slug) + '">' + window.msym('download', 17) + '<span>Download</span></button>' +
            '<a class="tc-btn" href="' + href + '?tab=reviews">' + window.msym('reviews', 17) + '<span>Review</span></a>';
        }
        b += '<a class="tc-btn" href="' + href + '">' + window.msym('visibility', 17) + '<span>View</span></a>';
        return '<div class="tc-o-btns">' + b + '</div>';
      }
      function orderDetail(r) {
        var o = r.order;
        var kind = orderKind(r);
        var items = o.order_items || [];
        var figs = [['Order', orderIdText(r)]];
        if (kind !== 'gift') {
          if (o.currency !== 'robux') {
            var sub = Number(o.subtotal_usd) || 0;
            var disc = Number(o.discount_usd) || 0;
            var credit = (!o.credit_currency || o.credit_currency === 'usd') ? (Number(o.store_credit_applied) || 0) : 0;
            if (sub > 0 && (disc > 0 || credit > 0)) {
              figs.push(['Subtotal', usdText(sub)]);
              if (disc > 0) figs.push(['Discount', '-' + usdText(disc)]);
              if (credit > 0) figs.push(['Store credit', '-' + usdText(credit)]);
            }
          }
          figs.push(['Total', orderMoney(o)]);
          var pay = orderPayLabel(o);
          if (pay) figs.push(['Paid with', pay]);
        }
        var dl = '<dl class="tc-o-figs">' + figs.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>';
        var html = items.length > 1
          ? '<div class="tc-o-row">' + dl + '</div><div class="tc-o-items">' + items.map(function (i) {
              return '<div class="tc-o-item"><span class="tc-o-item-t">' + esc(orderItemTitle(i)) + (i.licence === 'resell' ? '<span class="tc-dot"></span>Resell licence' : '') + '</span>' + orderBtns(o, i) + '</div>';
            }).join('') + '</div>'
          : '<div class="tc-o-row">' + dl + orderBtns(o, items[0]) + '</div>';
        var addons = o.addons || [];
        if (addons.length) {
          html += '<p class="tc-o-note">Add-ons: ' + esc(addons.map(function (a) { return a.title; }).join(', ')) +
            (addons.some(function (a) { return a.needs_ticket; }) ? '. <a class="tc-o-link" href="https://discord.gg/coldd" target="_blank" rel="noopener">Open a Discord ticket to start your setup</a>' : '') + '</p>';
        }
        return html;
      }
      function renderPurchasesTable() {
        var body = document.getElementById('dashPurchasesBody');
        if (!body) return;
        if (!PURCHASE_ROWS.length) { body.innerHTML = '<p class="dash-empty-note">No orders yet.</p>'; return; }
        var q = ((document.getElementById('dashPurchSearch') || {}).value || '').trim().toLowerCase();
        var qId = q.replace(/^#|^gift-/, '');
        var rows = PURCHASE_ROWS.filter(function (r) {
          var kind = orderKind(r);
          if (PURCH_FILTER === 'paid' && kind !== 'paid') return false;
          if (PURCH_FILTER === 'gift' && kind === 'paid') return false;
          if (!q) return true;
          var titles = (r.order.order_items || []).map(function (i) { return i.title; }).join(', ').toLowerCase();
          return titles.indexOf(q) >= 0 || (qId && r.order.id.toLowerCase().indexOf(qId) === 0);
        });
        if (!rows.length) { body.innerHTML = '<p class="dash-empty-note">No orders match.</p>'; return; }
        body.innerHTML = rows.map(function (r) {
          var o = r.order;
          var kind = orderKind(r);
          var items = o.order_items || [];
          var first = items[0];
          var img = (first && first.products && first.products.image) ? window.imgThumb(first.products.image, 640) : '/banner.jpg';
          var titles = esc(items.map(orderItemTitle).join(', ') || ' - ');
          var resell = items.some(function (i) { return i.licence === 'resell'; });
          var note = kind === 'sent' ? 'Sent as gift' : (o.status !== 'paid' ? o.status.charAt(0).toUpperCase() + o.status.slice(1) : (resell ? 'Resell licence' : ''));
          var open = !!PURCH_OPEN[o.id];
          return '<div class="tc-order' + (open ? ' open' : '') + '" data-oid="' + esc(o.id) + '">' +
            '<button class="tc-o-main" type="button" aria-expanded="' + (open ? 'true' : 'false') + '">' +
            '<span class="tc-o-thumb" style="background-image:url(\'' + img + '\')">' + (items.length > 1 ? '<span class="tc-o-more">+' + (items.length - 1) + '</span>' : '') + '</span>' +
            '<span class="tc-o-text"><span class="tc-o-title">' + titles + '</span>' +
            '<span class="tc-o-sub">' + fmtDate(o.created_at) + '<span class="tc-o-id"><span class="tc-dot"></span>' + orderIdText(r) + '</span>' + (note ? '<span class="tc-dot"></span>' + note : '') + '</span></span>' +
            '<span class="tc-o-pay">' + (kind === 'gift' ? '' : esc(orderPayLabel(o))) + '</span>' +
            '<span class="tc-o-total">' + (kind === 'gift' ? 'Gift' : orderMoney(o)) + '</span>' +
            '<span class="tc-o-chev">' + window.msym('expand_more', 20) + '</span></button>' +
            '<div class="tc-o-detail"' + (open ? '' : ' hidden') + '>' + orderDetail(r) + '</div></div>';
        }).join('');
      }
      var dashPurchSearchEl = document.getElementById('dashPurchSearch');
      if (dashPurchSearchEl) dashPurchSearchEl.addEventListener('input', renderPurchasesTable);
      var dashPurchSeg = document.getElementById('dashPurchSeg');
      if (dashPurchSeg) dashPurchSeg.addEventListener('click', function (e) {
        var b = e.target.closest('[data-f]'); if (!b) return;
        PURCH_FILTER = b.getAttribute('data-f');
        dashPurchSeg.querySelectorAll('[data-f]').forEach(function (x) { x.classList.toggle('on', x === b); });
        renderPurchasesTable();
      });
      var dashPurchBody = document.getElementById('dashPurchasesBody');
      if (dashPurchBody) dashPurchBody.addEventListener('click', function (e) {
        var m = e.target.closest('.tc-o-main'); if (!m) return;
        var row = m.closest('.tc-order');
        var id = row.getAttribute('data-oid');
        var open = !row.classList.contains('open');
        if (open) PURCH_OPEN[id] = true; else delete PURCH_OPEN[id];
        row.classList.toggle('open', open);
        m.setAttribute('aria-expanded', open ? 'true' : 'false');
        var d = row.querySelector('.tc-o-detail'); if (d) d.hidden = !open;
      });
      function openOrder(id) {
        if (!id) return;
        PURCH_FILTER = 'all';
        if (dashPurchSeg) dashPurchSeg.querySelectorAll('[data-f]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-f') === 'all'); });
        if (dashPurchSearchEl) dashPurchSearchEl.value = '';
        PURCH_OPEN[id] = true;
        showPanel('purchases');
        renderPurchasesTable();
        var row = null;
        if (dashPurchBody) dashPurchBody.querySelectorAll('.tc-order').forEach(function (x) { if (x.getAttribute('data-oid') === id) row = x; });
        if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }

      function renderOverview(orders) {
        var recentEl = document.getElementById('dashRecentPurchases');
        if (recentEl) {
          var recent = orders.slice(0, 3);
          recentEl.innerHTML = recent.length ? recent.map(function (o) {
            var items = o.order_items || [];
            var first = items[0];
            var slug = first ? first.product_slug : '';
            var img = (first && first.products && first.products.image) ? window.imgThumb(first.products.image, 640) : '/banner.jpg';
            var titles = esc(items.map(function (i) { return i.title; }).join(', ') || ' - ');
            var actions = slug ? '<a class="btn btn-ghost dr-btn" href="/product/' + encodeURIComponent(slug) + '">' + window.msym('visibility') + 'View</a>' : '';
            if (slug && o.status === 'paid') {
              actions += '<button class="btn btn-ghost dr-btn dr-download" type="button" data-slug="' + slug + '">' + window.msym('download') + 'Download</button>' +
                '<a class="btn btn-ghost dr-btn" href="/product/' + encodeURIComponent(slug) + '?tab=reviews">' + window.msym('reviews') + 'Review</a>';
            }
            return '<div class="dash-row"><span class="dr-thumb" style="background-image:url(\'' + img + '\')"></span>' +
              '<div class="dr-main"><div class="dr-title">' + titles + '</div><div class="dr-sub">' + fmtDate(o.created_at) + ' · ' + shortOrderId(o.id) + '</div></div>' +
              '<span class="p-price" data-fixed>' + orderMoney(o) + '</span>' +
              '<div class="dr-actions">' + actions + '</div></div>';
          }).join('') : '<p class="dash-empty-note">No purchases yet.</p>';
        }

        var wishEl = document.getElementById('dashWishlistPreview');
        if (wishEl && typeof renderWishlistPreview === 'function') renderWishlistPreview();
      }

      function ownedFromOrders(orders) {
        var bySlug = {};
        var seen = [];
        orders.forEach(function (o) {
          if (o.status !== 'paid') return;
          var gift = (o.source === 'granted' && !o.imported_from) || !!o.purchased_by_user_id;
          (o.order_items || []).forEach(function (i) {
            var existing = bySlug[i.product_slug];
            if (!existing) seen.push(i.product_slug);
            if (!existing || (i.licence === 'resell' && existing.licence !== 'resell')) {
              bySlug[i.product_slug] = { product_slug: i.product_slug, title: i.title, licence: i.licence, products: i.products, orderId: o.imported_from ? null : o.id, gift: gift, from: o.imported_from };
            }
          });
        });
        return seen.map(function (slug) { return bySlug[slug]; });
      }

      function triggerFileDownload(url, filename, onProgress) { return window.__coldDownload(url, filename, onProgress); }
      function requestDownload(slug, btn) {
        var labelEl = btn.querySelector('span') || btn;
        var prev = labelEl.textContent;
        btn.disabled = true; labelEl.textContent = 'Preparing…';
        (window.coldAuth ? window.coldAuth.invokeFn('get-download-url', { slug: slug }) :
          window.coldSupabase.functions.invoke('get-download-url', { body: { slug: slug } }).then(function (res) {
            if (res.error || !res.data || !res.data.ok) throw new Error((res.data && res.data.error) || 'Unavailable');
            return res.data;
          }))
          .then(function (data) { return triggerFileDownload(data.url, data.filename, function (p) { labelEl.textContent = 'Downloading ' + p + '%'; }); })
          .then(function () { btn.disabled = false; labelEl.textContent = prev; })
          .catch(function (err) { labelEl.textContent = (err && err.message) || 'Unavailable'; btn.disabled = false; });
      }
      function downloadBtn(item, cls) {
        var btn = document.createElement('button');
        btn.type = 'button'; btn.className = cls;
        btn.innerHTML = window.msym('download', 17) + '<span>Download</span>';
        btn.addEventListener('click', function () { requestDownload(item.product_slug, btn); });
        return btn;
      }

      var MARKETS = { creatorstore: 'Creator Store', parcel: 'Parcel', builtbybit: 'BuiltByBit', payhip: 'Payhip', clearlydev: 'ClearlyDev' };
      var OWNED_ITEMS = [];
      var DASH_ADDONS = [];
      var OWNED_SORT = 'recent';
      function renderOwnedAndDownloads(orders) {
        OWNED_ITEMS = ownedFromOrders(orders);
        renderOwnedGrid();
      }
      function ownedTitle(item) {
        var t = String(item.title || '');
        return item.licence === 'resell' ? t.replace(/\s*\(Resell licen[cs]e\)\s*$/i, '') : t;
      }
      function ownedItem(slug) { return OWNED_ITEMS.filter(function (i) { return i.product_slug === slug; })[0]; }
      function ownedFileText(slug) {
        var p = (window.__CATALOG || []).filter(function (x) { return x.id === slug; })[0];
        var t = (p && p.tech) || {};
        var parts = [];
        if (t.format) parts.push(esc(t.format));
        if (t.size) parts.push(esc(t.size));
        return parts.join('<span class="tc-dot"></span>');
      }
      function ownedAddons(slug) {
        var offers = window.__addonsFor ? window.__addonsFor(slug) : [];
        var bought = DASH_ADDONS.filter(function (a) { return a.product_slug === slug; });
        var boughtIds = {};
        bought.forEach(function (a) { boughtIds[a.addon_id] = true; });
        return { offers: offers, bought: bought, available: offers.filter(function (a) { return !boughtIds[a.id]; }) };
      }
      function closeOwnedMenus(except) {
        document.querySelectorAll('.tc-card.is-menu').forEach(function (c) {
          if (c === except) return;
          c.classList.remove('is-menu');
          var m = c.querySelector('.tc-menu'); if (m) m.hidden = true;
          var b = c.querySelector('.tc-more'); if (b) b.setAttribute('aria-expanded', 'false');
        });
      }
      function renderOwnedGrid() {
        var grid = document.getElementById('dashOwnedGrid');
        if (!grid) return;
        var q = ((document.getElementById('dashOwnedSearch') || {}).value || '').trim().toLowerCase();
        var owned = q ? OWNED_ITEMS.filter(function (i) { return ownedTitle(i).toLowerCase().indexOf(q) >= 0; }) : OWNED_ITEMS.slice();
        if (OWNED_SORT === 'az') owned.sort(function (a, b) { return ownedTitle(a).localeCompare(ownedTitle(b)); });
        grid.innerHTML = '';
        if (!OWNED_ITEMS.length) {
          grid.innerHTML = '<div class="dash-empty-cta"><p>You don\'t own any products yet.</p>' +
            '<div class="im-ctas"><a class="btn btn-primary" href="/shop">Browse products</a>' + (importOn ? '<a class="btn btn-ghost" href="?panel=import" data-panel="import">Import purchases</a>' : '') + '</div></div>';
          return;
        }
        if (!owned.length) { grid.innerHTML = '<p class="dash-empty-note">No products match "' + esc(q) + '".</p>'; return; }
        owned.forEach(function (item) {
          var slug = item.product_slug;
          var href = '/product/' + encodeURIComponent(slug);
          var img = item.products && item.products.image ? window.imgThumb(item.products.image, 640) : '/banner.jpg';
          var file = ownedFileText(slug);
          var ad = ownedAddons(slug);
          var card = document.createElement('div');
          card.className = 'tc-card glass';
          card.setAttribute('data-slug', slug);
          card.innerHTML = '<span class="tc-cover" style="background-image:url(\'' + img + '\')">' +
            (item.licence === 'resell' ? '<span class="tc-badge info">Resell licence</span>' : item.gift ? '<span class="tc-badge">Gift</span>' : MARKETS[item.from] ? '<span class="im-chip" role="img" aria-label="From ' + MARKETS[item.from] + '" title="' + MARKETS[item.from] + '"><img src="/mp-logos/' + item.from + '.png" alt="" width="18" height="18" /></span>' : '') + '</span>' +
            '<div class="tc-body"><div class="tc-title"></div>' + (file ? '<div class="tc-sub">' + file + '</div>' : '') +
            '<div class="tc-act"><button class="tc-btn icon tc-more" type="button" aria-label="More" aria-haspopup="menu" aria-expanded="false">' + window.msym('more_horiz', 20) + '</button>' +
            '<div class="tc-menu" role="menu" hidden>' +
              '<a class="tc-mi" role="menuitem" href="' + href + '">' + window.msym('visibility', 18) + 'Product page</a>' +
              '<a class="tc-mi" role="menuitem" href="' + href + '?tab=reviews">' + window.msym('reviews', 18) + 'Write a review</a>' +
              ((ad.offers.length || ad.bought.length) ? '<button role="menuitem" type="button" class="tc-m-addons">' + window.msym('extension', 18) + 'Add-ons' + (ad.available.length ? '<small>' + ad.available.length + '</small>' : '') + '</button>' : '') +
              (item.orderId ? '<button role="menuitem" type="button" class="tc-m-order">' + window.msym('receipt_long', 18) + 'Order details</button>' : '') +
            '</div></div></div>';
          card.querySelector('.tc-title').textContent = ownedTitle(item);
          var act = card.querySelector('.tc-act');
          act.insertBefore(downloadBtn(item, 'tc-btn tc-dl'), act.firstChild);
          grid.appendChild(card);
        });
      }
      var dashOwnedSearchEl = document.getElementById('dashOwnedSearch');
      if (dashOwnedSearchEl) dashOwnedSearchEl.addEventListener('input', renderOwnedGrid);
      var dashOwnedSortEl = document.getElementById('dashOwnedSort');
      if (dashOwnedSortEl) dashOwnedSortEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-sort]'); if (!b) return;
        OWNED_SORT = b.getAttribute('data-sort');
        dashOwnedSortEl.querySelectorAll('[data-sort]').forEach(function (x) { x.classList.toggle('on', x === b); });
        renderOwnedGrid();
      });
      var dashOwnedGridEl = document.getElementById('dashOwnedGrid');
      if (dashOwnedGridEl) dashOwnedGridEl.addEventListener('click', function (e) {
        var card = e.target.closest('.tc-card'); if (!card) return;
        var slug = card.getAttribute('data-slug');
        var more = e.target.closest('.tc-more');
        if (more) {
          var menu = card.querySelector('.tc-menu');
          var open = menu.hidden;
          closeOwnedMenus(card);
          menu.hidden = !open;
          card.classList.toggle('is-menu', open);
          more.setAttribute('aria-expanded', open ? 'true' : 'false');
          return;
        }
        if (e.target.closest('.tc-m-addons')) { closeOwnedMenus(); openAddons(slug); return; }
        if (e.target.closest('.tc-m-order')) {
          closeOwnedMenus();
          var item = ownedItem(slug);
          if (item) openOrder(item.orderId);
          return;
        }
        if (e.target.closest('.tc-menu a')) closeOwnedMenus();
      });
      document.addEventListener('click', function (e) { if (!e.target.closest('.tc-act')) closeOwnedMenus(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeOwnedMenus(); });

      var addonModal = document.getElementById('addonModal');
      var addonSlug = null;
      var addonPicked = {};
      function paintAddons() {
        var body = document.getElementById('addonModalBody');
        if (!body || !addonSlug) return;
        var ad = ownedAddons(addonSlug);
        var fiat = window.__fiat || function (n) { return '$' + n; };
        body.innerHTML = '<div class="dp-addons tc-addon-body">' +
          ad.bought.map(function (a) {
            return '<div class="dp-addon dp-addon-had"><span class="dp-addon-t">' + esc(a.title) + '</span><span class="dp-addon-state">Purchased</span>' +
              (a.file_name ? '<button class="btn btn-ghost dr-btn dp-addon-dl" type="button" data-oa="' + esc(a.id) + '">Download</button>' : '') + '</div>';
          }).join('') +
          ad.available.map(function (a) {
            return '<button class="dp-addon dp-addon-pick' + (addonPicked[a.id] ? ' active' : '') + '" type="button" data-addon="' + esc(a.id) + '" aria-pressed="' + (addonPicked[a.id] ? 'true' : 'false') + '">' +
              '<span class="dp-addon-box"></span><span class="dp-addon-main"><span class="dp-addon-t">' + esc(a.title) + '</span>' + (a.desc ? '<span class="dp-addon-d">' + esc(a.desc) + '</span>' : '') + '</span>' +
              '<span class="dp-addon-p">' + fiat(a.usd) + '</span></button>';
          }).join('') +
          (ad.available.length ? '<button class="btn btn-primary dp-addons-add" type="button"' + (Object.keys(addonPicked).length ? '' : ' disabled') + '>Add to cart</button>' : '') +
          '</div>';
      }
      function openAddons(slug) {
        if (!addonModal) return;
        addonSlug = slug;
        addonPicked = {};
        var item = ownedItem(slug);
        var t = document.getElementById('addonModalTitle');
        if (t) t.textContent = item ? ownedTitle(item) + ' add-ons' : 'Add-ons';
        paintAddons();
        addonModal.hidden = false;
      }
      function closeAddons() {
        if (addonModal) addonModal.hidden = true;
        addonSlug = null;
      }
      if (addonModal) {
        addonModal.addEventListener('click', function (e) {
          if (e.target === addonModal || e.target.closest('#addonModalClose')) { closeAddons(); return; }
          var dl = e.target.closest('.dp-addon-dl');
          if (dl) {
            var prev = dl.textContent; dl.disabled = true; dl.textContent = 'Preparing…';
            (window.coldAuth ? window.coldAuth.invokeFn('get-download-url', { orderAddonId: dl.getAttribute('data-oa') }) : Promise.reject(new Error('x')))
              .then(function (data) { return triggerFileDownload(data.url, data.filename, function (p) { dl.textContent = 'Downloading ' + p + '%'; }); })
              .then(function () { dl.disabled = false; dl.textContent = prev; })
              .catch(function () { dl.disabled = false; dl.textContent = 'Unavailable'; });
            return;
          }
          var pick = e.target.closest('.dp-addon-pick');
          if (pick) {
            var id = pick.getAttribute('data-addon');
            if (addonPicked[id]) delete addonPicked[id]; else addonPicked[id] = true;
            paintAddons();
            return;
          }
          if (e.target.closest('.dp-addons-add')) {
            var item = ownedItem(addonSlug);
            var chosen = ownedAddons(addonSlug).available.filter(function (a) { return addonPicked[a.id]; });
            if (!item || !chosen.length || !window.__cartAdd) return;
            window.__cartAdd({ id: item.product_slug, title: item.title, image: item.products && item.products.image ? window.imgThumb(item.products.image, 640) : '/banner.jpg', tag: '', addonOnly: true,
              addons: chosen.map(function (a) { return { id: a.id, title: a.title, usd: a.usd, robux: a.robux, ticket: a.ticket }; }) });
            closeAddons();
            if (window.__openCart) window.__openCart();
          }
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !addonModal.hidden) closeAddons(); });
      }

      ['dashRecentPurchases', 'dashPurchasesBody'].forEach(function (elId) {
        var el = document.getElementById(elId);
        if (!el) return;
        el.addEventListener('click', function (e) {
          var btn = e.target.closest('.dr-download');
          if (!btn) return;
          requestDownload(btn.getAttribute('data-slug'), btn);
        });
      });

      var realDataRun = 0;
      function joinGuestOrders(userId) {
        window.coldSupabase.rpc('claim_my_guest_orders').then(function (r) {
          var n = Number(r && r.data) || 0;
          if (n < 1) return;
          loadRealData(userId);
          window.__coldToast(n === 1 ? 'Guest order added' : n + ' guest orders added', n === 1 ? 'You can download it here any time.' : 'You can download them here any time.', 5200);
        }, function () {});
      }
      function loadRealData(userId) {
        var run = ++realDataRun;
        var ORDER_COLS = 'id, created_at, status, source, imported_from, purchased_by_user_id, currency, subtotal_usd, discount_usd, store_credit_applied, credit_currency, total_usd, total_robux, payment_method, payment_provider, order_items(product_slug, title, qty, licence, products(image))';
        Promise.all([
          window.coldSupabase.from('orders').select(ORDER_COLS).eq('user_id', userId).order('created_at', { ascending: false }),
          window.coldSupabase.from('orders').select(ORDER_COLS).eq('purchased_by_user_id', userId).order('created_at', { ascending: false }),
          window.__coldGiftOrders(),
        ]).then(function (results) {
          if (run !== realDataRun) return;
          var orders = ((results[0] && results[0].data) || []).concat(results[2] || []).filter(function (o) { return o.status === 'paid'; })
            .sort(function (a, b) { return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0; });
          var sentGiftOrders = ((results[1] && results[1].data) || []).filter(function (o) { return o.status === 'paid'; });
          var addonOrderIds = orders.concat(sentGiftOrders).map(function (o) { return o.id; });
          var addonsLoad = addonOrderIds.length
            ? window.coldSupabase.from('order_addons').select('id, order_id, addon_id, product_slug, title, needs_ticket, file_name').in('order_id', addonOrderIds)
                .then(function (r) { return (r && !r.error && r.data) || []; }, function () { return []; })
            : Promise.resolve([]);
          addonsLoad.then(function (addonRows) {
            if (run !== realDataRun) return;
            var addonsByOrder = {};
            addonRows.forEach(function (a) { (addonsByOrder[a.order_id] = addonsByOrder[a.order_id] || []).push(a); });
            orders.concat(sentGiftOrders).forEach(function (o) { o.addons = addonsByOrder[o.id] || []; });
            var ownOrderIds = {}; orders.forEach(function (o) { ownOrderIds[o.id] = true; });
            DASH_ADDONS = addonRows.filter(function (a) { return ownOrderIds[a.order_id]; });
            var placed = orders.filter(function (o) { return !o.imported_from; });
            renderOverview(placed);
            renderPurchases(placed, sentGiftOrders);
            renderOwnedAndDownloads(orders);
          });
          var hasResell = orders.some(function (o) {
            return (o.order_items || []).some(function (i) { return i.licence === 'resell'; });
          });
          if (hasResell && typeof window.__revealSellerTab === 'function') window.__revealSellerTab();
        });
      }

      if (window.coldSupabase) {
        window.coldSupabase.auth.getSession().then(function (res) {
          var session = res && res.data ? res.data.session : null;
          if (!session) {
            (window.coldAuth ? window.coldAuth.signOut() : Promise.resolve()).then(function () {
              try {
                sessionStorage.setItem('coldd_bounce', String(Date.now()));
                if (new URLSearchParams(location.search).get('panel') === 'import') sessionStorage.setItem('coldd_auth_return', JSON.stringify({ path: '/dashboard?panel=import', ts: Date.now() }));
              } catch (e) {}
              location.href = '/signin';
            });
            return;
          }
          loadRealData(session.user.id);
          window.__coldReloadLibrary = function () { loadRealData(session.user.id); };
          joinGuestOrders(session.user.id);
          loadNotificationPrefs(session.user.id);
          var acEmailEl = document.getElementById('ac-email');
          if (acEmailEl && session.user.email) acEmailEl.value = session.user.email;
        });
      }

      var NTF_DEFAULTS = { orderReceipts: true, productUpdates: true, promotions: false, saleDms: true, roleSync: true, supportReplies: true, inAppSales: true, inAppProductUpdates: true };
      var NTF_IDS = { orderReceipts: 'ntfOrderReceipts', productUpdates: 'ntfProductUpdates', promotions: 'ntfPromotions', saleDms: 'ntfSaleDms', roleSync: 'ntfRoleSync', supportReplies: 'ntfSupportReplies', inAppSales: 'ntfInAppSales', inAppProductUpdates: 'ntfInAppProductUpdates' };
      function loadNotificationPrefs(userId) {
        window.coldSupabase.from('profiles').select('notification_prefs').eq('id', userId).maybeSingle().then(function (res) {
          var prefs = Object.assign({}, NTF_DEFAULTS, (res && res.data && res.data.notification_prefs) || {});
          Object.keys(NTF_IDS).forEach(function (key) {
            var el = document.getElementById(NTF_IDS[key]);
            if (el) { el.checked = key === "orderReceipts" ? true : !!prefs[key]; if (key === "orderReceipts") el.disabled = true; }
          });
        });
      }
      var ntfSaveBtn = document.getElementById('ntfSaveBtn');
      if (ntfSaveBtn) ntfSaveBtn.addEventListener('click', function () {
        var msgEl = document.getElementById('ntfMsg');
        window.coldSupabase.auth.getSession().then(function (res) {
          var session = res && res.data ? res.data.session : null;
          if (!session) return;
          var prefs = {};
          Object.keys(NTF_IDS).forEach(function (key) {
            var el = document.getElementById(NTF_IDS[key]);
            prefs[key] = key === "orderReceipts" ? true : el ? el.checked : NTF_DEFAULTS[key];
          });
          setBtnLoading(ntfSaveBtn, true);
          window.coldSupabase.from('profiles').update({ notification_prefs: prefs }).eq('id', session.user.id).then(function (upRes) {
            setBtnLoading(ntfSaveBtn, false);
            if (msgEl) { msgEl.className = upRes.error ? 'co-msg err show' : 'co-msg show'; msgEl.textContent = upRes.error ? (upRes.error.message || 'Could not save.') : 'Saved.'; }
          });
        });
      });

      var robloxStatusEl = document.getElementById('robloxLinkStatus');
      var robloxLinkBtn = document.getElementById('robloxLinkBtn');
      var robloxUnlinkBtn = document.getElementById('robloxUnlinkBtn');
      if (robloxStatusEl && window.coldAuth && window.coldSupabase) {
        window.coldAuth.robloxLinkStatus().then(function (res) {
          if (res && res.ok && res.linked) {
            robloxStatusEl.textContent = 'Linked as ' + res.robloxUsername + '.';
            if (robloxUnlinkBtn) robloxUnlinkBtn.hidden = false;
          } else {
            robloxStatusEl.textContent = 'Not linked yet. Link your Roblox account to pay with Robux.';
            if (robloxLinkBtn) robloxLinkBtn.hidden = false;
          }
        }).catch(function () {
          robloxStatusEl.textContent = 'Could not check Roblox link status.';
        });
      }
      if (robloxLinkBtn) robloxLinkBtn.addEventListener('click', function () { window.coldAuth.signInRoblox(); });
      if (robloxUnlinkBtn) robloxUnlinkBtn.addEventListener('click', function () {
        robloxUnlinkBtn.disabled = true;
        window.coldAuth.unlinkRoblox().then(function () {
          robloxUnlinkBtn.hidden = true;
          if (robloxLinkBtn) robloxLinkBtn.hidden = false;
          if (robloxStatusEl) robloxStatusEl.textContent = 'Not linked yet. Link your Roblox account to pay with Robux.';
        }).finally(function () { robloxUnlinkBtn.disabled = false; });
      });

      var refInit, refStats = null, refLoaded = false, refCode = null, refCodeP = null, refCur = 'usd', refProdLimit = 5, refActLimit = 8, refModalState = null, refRequestKey = null, refDemand = null, refLastFocus = null;
      var REF_PATH = {
        copy: 'M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z',
        check: 'M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z',
        pay: 'M560-440q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35ZM280-320q-33 0-56.5-23.5T200-400v-320q0-33 23.5-56.5T280-800h560q33 0 56.5 23.5T920-720v320q0 33-23.5 56.5T840-320H280Zm80-80h400q0-33 23.5-56.5T840-480v-160q-33 0-56.5-23.5T760-720H360q0 33-23.5 56.5T280-640v160q33 0 56.5 23.5T360-400Zm440 240H120q-33 0-56.5-23.5T40-240v-440h80v440h680v80ZM280-400v-320 320Z'
      };
      var REF_SOURCE = { usd: 'USD earnings', robux: 'Robux earnings', store_usd: 'Store credit earnings (USD)', store_robux: 'Store credit earnings (Robux)' };
      var REF_METHOD = { usd: 'PayPal', robux: 'Roblox gamepass', store_credit: 'Store credit' };
      function refIcon(d, n) { return '<svg viewBox="0 -960 960 960" width="' + n + '" height="' + n + '" fill="currentColor" aria-hidden="true"><path d="' + d + '"/></svg>'; }
      function refRobux(source) { return source === 'robux' || source === 'store_robux'; }
      function refUsd(n) { return '$' + (Number(n) || 0).toFixed(2); }
      function refRbx(n) { return 'R$ ' + Math.floor(Number(n) || 0).toLocaleString('en-US'); }
      function refAmt(source, n) { return refRobux(source) ? refRbx(n) : refUsd(n); }
      function refDate(iso, short) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }); }
      function refMethods(source) { return source === 'usd' ? ['usd', 'store_credit'] : source === 'robux' ? ['robux', 'store_credit'] : ['store_credit']; }
      function refBal(source) { var b = refStats && refStats.balances && refStats.balances[source] || {}; return { earned: Number(b.earned) || 0, held: Number(b.held) || 0, reserved: Number(b.reserved) || 0, paid: Number(b.paid) || 0, available: Number(b.available) || 0, debt: Number(b.debt) || 0 }; }
      function refSources() { return ['usd', 'robux', 'store_usd', 'store_robux'].filter(function (k) { return refBal(k).available > 0; }); }
      function refUuid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        var a = new Uint8Array(16); crypto.getRandomValues(a); a[6] = (a[6] & 15) | 64; a[8] = (a[8] & 63) | 128;
        var h = Array.prototype.map.call(a, function (x) { return (x + 256).toString(16).slice(1); }).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
      }
      function refGamepassOk(v) {
        try { var u = new URL(String(v || '').trim()); return u.protocol === 'https:' && /^(www\.)?roblox\.com$/i.test(u.hostname) && /^\/game-pass\/[1-9][0-9]*(\/.*)?$/.test(u.pathname); } catch (e) { return false; }
      }
      function refGetCode() {
        if (refCode) return Promise.resolve(refCode);
        if (!refCodeP) refCodeP = window.coldAuth.invokeFn('get-referral-code', {}).then(function (r) {
          refCode = r && r.code || null; if (!refCode) refCodeP = null; return refCode;
        }, function (e) { refCodeP = null; throw e; });
        return refCodeP;
      }
      function refCopyText(text) {
        if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
        return new Promise(function (ok, no) {
          var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
          document.body.appendChild(t); t.select(); var done = false; try { done = document.execCommand('copy'); } catch (e) {}
          t.remove(); if (done) ok(); else no(new Error('copy'));
        });
      }

      var refProdBody = document.getElementById('refProdBody');
      var refProdSearch = document.getElementById('refProdSearch');
      var refProdClear = document.getElementById('refProdClear');
      var refProdMore = document.getElementById('refProdMore');
      function refProducts() {
        var dem = refDemand || window.__DEMAND || {};
        function pop(p) { var d = dem[p.id]; if (!d) return -1e9; return d.score != null ? d.score : (d.sales || 0) * 1000 + (d.views || 0); }
        function pctOf(vals) {
          var s = vals.slice().sort(function (a, b) { return a - b; }), first = {}, n = s.length;
          s.forEach(function (v, i) { if (!(v in first)) first[v] = i; });
          return function (v) { return n > 1 ? first[v] / (n - 1) : 1; };
        }
        var rows = (window.__CATALOG || []).filter(function (p) { return p && p.id && p.priceNum > 0; }).map(function (p, i) { return { p: p, pop: pop(p), i: i }; });
        var popPct = pctOf(rows.map(function (x) { return x.pop; })), pricePct = pctOf(rows.map(function (x) { return x.p.priceNum; }));
        rows.forEach(function (x) { x.v = popPct(x.pop) * pricePct(x.p.priceNum); });
        return rows.sort(function (a, b) { return (b.v - a.v) || (b.pop - a.pop) || ((b.p.reviews || 0) - (a.p.reviews || 0)) || (a.i - b.i); })
          .map(function (x) { return x.p; });
      }
      function refRenderProds() {
        if (!refProdBody) return;
        var q = (refProdSearch && refProdSearch.value || '').trim().toLowerCase();
        var words = q ? q.split(/\s+/) : [];
        var all = refProducts();
        var rows = words.length ? all.filter(function (p) {
          var hay = (p.title + ' ' + (p.cat || '')).toLowerCase();
          return words.every(function (w) { return hay.indexOf(w) >= 0; });
        }) : all;
        if (refProdClear) refProdClear.hidden = !q;
        var label = document.getElementById('refListLabel');
        if (label) label.textContent = words.length ? rows.length + (rows.length === 1 ? ' result' : ' results') : 'Best to share';
        if (refProdMore) refProdMore.hidden = rows.length <= refProdLimit;
        if (!rows.length) { refProdBody.innerHTML = '<p class="rf-empty">' + (all.length ? 'No products match.' : 'Loading…') + '</p>'; return; }
        refProdBody.innerHTML = rows.slice(0, refProdLimit).map(function (p) {
          var href = '/product/' + encodeURIComponent(p.id);
          var earn = Math.round(p.priceNum * 30) / 100;
          var rbx = !p.robuxDisabled && p.robuxPrice > 0 ? Math.floor(p.robuxPrice * 0.3) : 0;
          return '<div class="rf-prow"><a class="dr-thumb" href="' + href + '" style="background-image:url(\'' + esc(p.image) + '\')" tabindex="-1" aria-hidden="true"></a>' +
            '<div class="rf-pmain"><a class="rf-ptitle" href="' + href + '">' + esc(p.title) + '</a>' +
            '<div class="rf-psub">' + refUsd(p.priceNum) + (p.was > p.priceNum ? '<s>' + refUsd(p.was) + '</s>' : '') + (p.cat ? '<span class="rf-pcat"> · ' + esc(p.cat) + '</span>' : '') + '</div></div>' +
            '<div class="rf-pearn"><b class="money">' + refUsd(earn) + '</b>' + (rbx > 0 ? '<span>or ' + refRbx(rbx) + '</span>' : '') + '</div>' +
            '<button class="btn btn-ghost rf-copy" type="button" data-slug="' + esc(p.id) + '">' + refIcon(REF_PATH.copy, 15) + '<span>Copy link</span></button></div>';
        }).join('');
      }
      function refCopyState(b, state) {
        var label = b.querySelector('span'); clearTimeout(b._refT);
        b.classList.toggle('is-done', state === 'done');
        b.querySelector('svg').outerHTML = refIcon(state === 'done' ? REF_PATH.check : REF_PATH.copy, state === 'done' ? 16 : 15);
        label.textContent = state === 'done' ? 'Copied' : state === 'fail' ? 'Try again' : 'Copy link';
        if (state) b._refT = setTimeout(function () { refCopyState(b, ''); }, 1800);
      }
      if (refProdBody) refProdBody.addEventListener('click', function (e) {
        var b = e.target.closest('.rf-copy'); if (!b) return;
        var slug = b.getAttribute('data-slug');
        refGetCode().then(function (code) {
          if (!code) throw new Error('code');
          return refCopyText(location.origin + '/product/' + encodeURIComponent(slug) + '?ref=' + encodeURIComponent(code));
        }).then(function () { refCopyState(b, 'done'); }, function () { refCopyState(b, 'fail'); });
      });
      if (refProdSearch) refProdSearch.addEventListener('input', function () { refProdLimit = 5; refRenderProds(); });
      if (refProdClear) refProdClear.addEventListener('click', function () { refProdSearch.value = ''; refProdLimit = 5; refRenderProds(); refProdSearch.focus(); });
      if (refProdMore) refProdMore.addEventListener('click', function () { refProdLimit += 10; refRenderProds(); });

      function refRenderEarn() {
        var figs = document.getElementById('refFigs'), note = document.getElementById('refNote'), btn = document.getElementById('refCashOut');
        if (!figs) return;
        document.querySelectorAll('#refCurSeg [data-cur]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-cur') === refCur); });
        if (btn) btn.disabled = !refStats || !refSources().length;
        if (!refStats) { figs.innerHTML = '<div class="rf-fig"><span>Loading…</span></div>'; if (note) note.hidden = true; return; }
        var b = refBal(refCur), s = refBal('store_' + refCur), review = Math.max(0, b.reserved - b.paid);
        var parts = ['<div class="rf-fig"><b>' + refAmt(refCur, b.available) + '</b><span>ready to cash out</span></div>'];
        if (b.held > 0) parts.push('<div class="rf-fig" title="Sales are held for 72 hours before you can cash them out."><b>' + refAmt(refCur, b.held) + '</b><span>on hold</span></div>');
        if (review > 0) parts.push('<div class="rf-fig"><b>' + refAmt(refCur, review) + '</b><span>in review</span></div>');
        parts.push('<div class="rf-fig"><b>' + refAmt(refCur, b.earned + b.held) + '</b><span>earned</span></div>');
        parts.push('<div class="rf-fig"><b>' + refAmt(refCur, b.paid) + '</b><span>paid out</span></div>');
        if (s.available > 0) parts.push('<div class="rf-fig rf-fig-wide"><b>' + refAmt(refCur, s.available) + '</b><span>store credit earnings</span></div>');
        figs.innerHTML = parts.join('');
        var notes = [];
        if (b.debt > 0) notes.push('Refunds took ' + refAmt(refCur, b.debt) + ' more than you had earned. New sales cover it first.');
        var credit = refStats.credit ? Number(refStats.credit[refCur]) || 0 : 0;
        if (credit > 0) notes.push('You have ' + refAmt(refCur, credit) + ' store credit to spend at checkout.');
        if (note) { note.innerHTML = notes.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join(''); note.hidden = !notes.length; }
      }
      var refCurSeg = document.getElementById('refCurSeg');
      if (refCurSeg) refCurSeg.addEventListener('click', function (e) {
        var x = e.target.closest('[data-cur]'); if (!x) return;
        refCur = x.getAttribute('data-cur'); refRenderEarn();
      });

      function refProductFor(r) {
        var cat = window.__CATALOG || [];
        for (var i = 0; i < cat.length; i++) if ((r.slug && cat[i].id === r.slug) || (!r.slug && cat[i].title === r.product)) return cat[i];
        return null;
      }
      function refRenderActivity() {
        var box = document.getElementById('refActivity'), more = document.getElementById('refActMore');
        if (!box || !refStats) return;
        var items = (refStats.recentSales || []).map(function (r) { return { sale: r, at: Date.parse(r.date) || 0 }; })
          .concat((refStats.payouts || []).map(function (p) { return { pay: p, at: Date.parse(p.requested_at) || 0 }; }))
          .sort(function (a, b) { return b.at - a.at; });
        if (more) more.hidden = items.length <= refActLimit;
        if (!items.length) { box.innerHTML = '<p class="rf-empty">No sales yet.</p>'; return; }
        var now = Date.now();
        box.innerHTML = '<div class="dash-rows">' + items.slice(0, refActLimit).map(function (it) {
          if (it.sale) {
            var r = it.sale, p = refProductFor(r);
            var ready = Date.parse(r.readyAt) || (it.at + 3 * 864e5);
            var store = String(r.currency || '').indexOf('store_') === 0;
            return '<div class="dash-row">' + (p ? '<span class="dr-thumb" style="background-image:url(\'' + esc(p.image) + '\')"></span>' : '<span class="rf-ico">' + refIcon(REF_PATH.pay, 18) + '</span>') +
              '<div class="dr-main"><div class="dr-title">' + esc(p ? p.title : r.product) + '</div><div class="dr-sub">' + refDate(r.date) + (ready > now ? ' · on hold until ' + refDate(new Date(ready).toISOString(), true) : '') + '</div></div>' +
              '<div class="rf-amt money">+' + refAmt(r.currency, r.earned) + (store ? '<small>store credit</small>' : '') + '</div></div>';
          }
          var q = it.pay, src = q.source_currency, amount = refRobux(src) ? q.amount_robux : q.amount_usd, sub = '', extra = '';
          var done = q.resolved_at || q.updated_at || q.requested_at;
          if (q.status === 'paid') sub = 'Paid ' + refDate(done) + (q.transfer_reference ? ' · Ref ' + esc(q.transfer_reference) : '');
          else if (q.status === 'denied') { sub = 'Denied ' + refDate(done); if (q.note) extra = '<div class="rf-reason">' + esc(q.note) + '</div>'; }
          else if (q.status === 'changes_requested') {
            sub = 'Needs new details';
            extra = '<div class="rf-reason is-warn">' + esc(q.change_reason || 'Check your payment details and send them again.') + '</div><button class="btn btn-ghost rf-fix" type="button" data-id="' + esc(q.id) + '">Update details</button>';
          } else sub = 'In review · requested ' + refDate(q.requested_at);
          return '<div class="dash-row"><span class="rf-ico">' + refIcon(REF_PATH.pay, 18) + '</span>' +
            '<div class="dr-main"><div class="dr-title">Cash-out to ' + (q.method === 'usd' ? 'PayPal' : q.method === 'robux' ? 'a gamepass' : 'store credit') + '</div><div class="dr-sub">' + sub + '</div>' + extra + '</div>' +
            '<div class="rf-amt' + (q.status === 'denied' ? ' is-void' : '') + '">-' + refAmt(src, amount) + '</div></div>';
        }).join('') + '</div>';
      }
      var refActBox = document.getElementById('refActivity');
      if (refActBox) refActBox.addEventListener('click', function (e) {
        var b = e.target.closest('.rf-fix'); if (!b || !refStats) return;
        var q = (refStats.payouts || []).filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (!q) return;
        var saved = refStats.paymentDetails || {};
        refRequestKey = null;
        refOpenModal({ step: 'edit', payout: q, source: q.source_currency, method: q.method, value: refRobux(q.source_currency) ? q.amount_robux : q.amount_usd,
          paypal: q.paypal_email || saved.paypal_email || '', gamepass: q.gamepass_url || saved.gamepass_url || '' });
      });
      var refActMore = document.getElementById('refActMore');
      if (refActMore) refActMore.addEventListener('click', function () { refActLimit += 10; refRenderActivity(); });

      var refModal = document.getElementById('refModal'), refModalBody = document.getElementById('refModalBody'), refModalTitle = document.getElementById('refModalTitle');
      function refAmountText(source, n) { return refRobux(source) ? String(Math.floor(n)) : (Math.floor(n * 100 + 1e-6) / 100).toFixed(2); }
      function refOpenModal(st) {
        if (!refModal) return;
        refModalState = st; refLastFocus = document.activeElement;
        refRenderModal(); refModal.hidden = false;
        var box = refModal.querySelector('.rf-modal'); if (box) { box.setAttribute('tabindex', '-1'); box.focus({ preventScroll: true }); }
      }
      function refCloseModal() {
        if (!refModal || refModal.hidden || (refModalState && refModalState.busy)) return;
        refModal.hidden = true; refModalState = null;
        if (refLastFocus && refLastFocus.focus) refLastFocus.focus();
      }
      function refAmountNum(st) { var v = String(st.amount || '').replace(/[\s,$]/g, ''); return /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN; }
      function refDetailFields(st) {
        if (st.method === 'usd') return '<div class="auth-field"><label for="refPaypal">PayPal email</label><input id="refPaypal" type="email" maxlength="254" autocomplete="email" value="' + esc(st.paypal) + '" /></div>';
        if (st.method === 'robux') return '<div class="auth-field"><label for="refGamepass">Gamepass link</label><input id="refGamepass" type="text" inputmode="url" autocomplete="off" spellcheck="false" maxlength="300" placeholder="https://www.roblox.com/game-pass/123456789" value="' + esc(st.gamepass) + '" /></div>' +
          '<p class="rf-help">Price it at exactly <b id="refGpPrice">' + refRbx(st.step === 'edit' ? st.value : refAmountNum(st) || 0) + '</b> and keep it on sale. Roblox keeps 30%.</p>';
        return '';
      }
      function refMsg(st) { return '<div class="auth-msg' + (st.err ? ' show' : '') + '" role="alert">' + esc(st.err || '') + '</div>'; }
      function refSendBtn(label) { return '<button type="button" class="btn btn-primary" data-act="send"><span class="btn-label">' + label + '</span><span class="btn-spinner" hidden></span></button>'; }
      function refTo(st) { return st.method === 'usd' ? 'PayPal, ' + esc(String(st.paypal || '').trim()) : st.method === 'robux' ? esc(String(st.gamepass || '').trim()) : 'Store credit'; }
      function refRenderModal() {
        var st = refModalState; if (!st || !refModalBody) return;
        var title = { form: 'Cash out', check: 'Check your cash-out', edit: 'Update details' }[st.step] || '';
        refModalTitle.textContent = title; refModalTitle.hidden = !title;
        var h = '';
        if (st.step === 'form') {
          h += '<div class="rf-label">From</div><div class="rf-opts" role="radiogroup" aria-label="From">' + refSources().map(function (k) {
            return '<button type="button" class="rf-opt' + (k === st.source ? ' on' : '') + '" role="radio" aria-checked="' + (k === st.source) + '" data-src="' + k + '"><span class="rf-radio"></span><span class="rf-opt-name">' + REF_SOURCE[k] + '</span><b class="rf-opt-amt">' + refAmt(k, refBal(k).available) + '</b></button>';
          }).join('') + '</div>';
          h += '<div class="rf-label">To</div><div class="rf-seg" role="radiogroup" aria-label="To">' + refMethods(st.source).map(function (m) {
            return '<button type="button" role="radio" aria-checked="' + (m === st.method) + '"' + (m === st.method ? ' class="on"' : '') + ' data-method="' + m + '">' + REF_METHOD[m] + '</button>';
          }).join('') + '</div>';
          h += '<div class="rf-fields"><div class="auth-field"><label for="refAmt">Amount</label><div class="rf-amt-in"><span>' + (refRobux(st.source) ? 'R$' : '$') + '</span><input id="refAmt" type="text" inputmode="' + (refRobux(st.source) ? 'numeric' : 'decimal') + '" autocomplete="off" value="' + esc(st.amount) + '" /><button type="button" class="rf-all" data-act="all">All</button></div></div>' + refDetailFields(st) + '</div>';
          h += refMsg(st) + '<div class="confirm-actions"><button type="button" class="btn btn-ghost" data-act="close">Cancel</button><button type="button" class="btn btn-primary" data-act="next">Continue</button></div>';
        } else if (st.step === 'check') {
          h += '<dl class="rf-sum"><div><dt>Amount</dt><dd>' + refAmt(st.source, st.value) + '</dd></div><div><dt>From</dt><dd>' + REF_SOURCE[st.source] + '</dd></div><div><dt>To</dt><dd>' + refTo(st) + '</dd></div><div><dt>Arrives</dt><dd>Within about 72 hours</dd></div></dl>';
          h += refMsg(st) + '<div class="confirm-actions"><button type="button" class="btn btn-ghost" data-act="back">Back</button>' + refSendBtn('Request cash-out') + '</div>';
        } else if (st.step === 'edit') {
          h += '<p class="rf-warn">' + esc(st.payout.change_reason || 'Check your payment details and send them again.') + '</p>';
          h += '<dl class="rf-sum"><div><dt>Amount</dt><dd>' + refAmt(st.source, st.value) + '</dd></div><div><dt>From</dt><dd>' + REF_SOURCE[st.source] + '</dd></div><div><dt>To</dt><dd>' + REF_METHOD[st.method] + '</dd></div></dl>';
          h += '<div class="rf-fields">' + refDetailFields(st) + '</div>' + refMsg(st) + '<div class="confirm-actions"><button type="button" class="btn btn-ghost" data-act="close">Cancel</button>' + refSendBtn('Send again') + '</div>';
        } else {
          h += '<div class="rf-done">' + refIcon(REF_PATH.check, 28) + '</div><h3 class="confirm-title rf-center">' + (st.edited ? 'Details sent' : 'Cash-out requested') + '</h3>' +
            '<p class="rf-center">' + (st.method === 'store_credit' ? 'We\'ll email you when it\'s added to your store credit.' : 'We\'ll email you when it\'s paid.') + '</p><button type="button" class="btn btn-ghost rf-wide" data-act="close">Done</button>';
        }
        refModalBody.innerHTML = h;
      }
      function refCheckForm(st) {
        if (st.step === 'form') {
          var rb = refRobux(st.source), v = String(st.amount || '').replace(/[\s,$]/g, ''), max = refBal(st.source).available;
          if (rb ? !/^\d+$/.test(v) : !/^\d+(\.\d{1,2})?$/.test(v)) return rb ? 'Enter a whole number of Robux.' : 'Enter an amount like 12.50.';
          var n = Number(v);
          if (!(n > 0)) return 'Enter an amount above zero.';
          if (n > max + 1e-9) return 'You have ' + refAmt(st.source, max) + ' to cash out.';
          st.value = n;
        }
        if (st.method === 'usd' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(st.paypal || '').trim())) return 'Enter the email on your PayPal account.';
        if (st.method === 'robux' && !refGamepassOk(st.gamepass)) return 'Paste a gamepass link like https://www.roblox.com/game-pass/123456789';
        return '';
      }
      function refSend() {
        var st = refModalState; if (!st || st.busy) return;
        var edit = st.step === 'edit';
        if (edit) { st.err = refCheckForm(st); if (st.err) { refRenderModal(); return; } }
        if (!refRequestKey) refRequestKey = refUuid();
        var payload = { method: st.method, sourceCurrency: st.source, amount: st.value, paypalEmail: String(st.paypal || '').trim(), gamepassUrl: String(st.gamepass || '').trim(), idempotencyKey: refRequestKey };
        if (edit) payload.id = st.payout.id;
        st.busy = true; st.err = '';
        var btn = refModalBody.querySelector('[data-act="send"]'); if (btn) setBtnLoading(btn, true);
        window.coldAuth.invokeFn(edit ? 'update-referral-payout' : 'request-referral-payout', payload).then(function () {
          st.busy = false; refRequestKey = null; st.edited = edit; st.step = 'done';
          if (refModalState === st) refRenderModal();
          refLoaded = false; refreshReferrals();
        }, function (err) {
          st.busy = false; st.err = err && err.message || 'Could not send it. Try again.';
          if (refModalState === st) refRenderModal();
        });
      }
      if (refModal) {
        refModal.addEventListener('click', function (e) {
          var st = refModalState; if (!st) return;
          if (e.target === refModal || e.target.closest('#refModalClose')) { refCloseModal(); return; }
          var src = e.target.closest('[data-src]'), mt = e.target.closest('[data-method]'), act = e.target.closest('[data-act]');
          if (src && st.step === 'form') {
            var k = src.getAttribute('data-src'); if (k === st.source) return;
            st.source = k; st.method = refMethods(k)[0]; st.amount = refAmountText(k, refBal(k).available); st.err = ''; refRenderModal(); return;
          }
          if (mt && st.step === 'form') { st.method = mt.getAttribute('data-method'); st.err = ''; refRenderModal(); return; }
          if (!act) return;
          var a = act.getAttribute('data-act');
          if (a === 'close') refCloseModal();
          else if (a === 'all') { st.amount = refAmountText(st.source, refBal(st.source).available); var inp = document.getElementById('refAmt'); if (inp) inp.value = st.amount; var gp = document.getElementById('refGpPrice'); if (gp) gp.textContent = refRbx(refAmountNum(st) || 0); }
          else if (a === 'next') { st.err = refCheckForm(st); if (!st.err) { st.step = 'check'; refRequestKey = null; } refRenderModal(); }
          else if (a === 'back') { st.step = 'form'; st.err = ''; refRenderModal(); }
          else if (a === 'send') refSend();
        });
        refModal.addEventListener('input', function (e) {
          var st = refModalState; if (!st) return;
          if (e.target.id === 'refAmt') { st.amount = e.target.value; var gp = document.getElementById('refGpPrice'); if (gp) gp.textContent = refRbx(refAmountNum(st) || 0); }
          else if (e.target.id === 'refPaypal') st.paypal = e.target.value;
          else if (e.target.id === 'refGamepass') st.gamepass = e.target.value;
        });
        refModal.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('input')) return;
          var go = refModalBody.querySelector('[data-act="next"], [data-act="send"]'); if (go) { e.preventDefault(); go.click(); }
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && refModalState) refCloseModal(); });
      }
      var refCashOut = document.getElementById('refCashOut');
      if (refCashOut) refCashOut.addEventListener('click', function () {
        var srcs = refSources(); if (!srcs.length) return;
        var source = srcs.indexOf(refCur) >= 0 ? refCur : srcs[0], saved = refStats.paymentDetails || {};
        refRequestKey = null;
        refOpenModal({ step: 'form', source: source, method: refMethods(source)[0], amount: refAmountText(source, refBal(source).available), paypal: saved.paypal_email || '', gamepass: saved.gamepass_url || '' });
      });

      function refreshReferrals() {
        if (!refInit || refLoaded || !window.coldAuth) return;
        refLoaded = true;
        refGetCode().catch(function () {});
        if (!refDemand && !window.__DEMAND && window.coldSupabase) {
          refDemand = {};
          (window.__demandP || window.coldSupabase.rpc('catalog_demand_signals', {})).then(function (r) {
            (r && r.data || []).forEach(function (row) { refDemand[row.product_slug] = { sales: Number(row.sales_rank) || 0, views: Number(row.views_rank) || 0, score: row.score == null ? null : Number(row.score) }; });
            if (!(refProdSearch && refProdSearch.value.trim())) refRenderProds();
          }, function () {});
        }
        window.coldAuth.invokeFn('get-referral-stats', {}).then(function (res) {
          refStats = res || {};
          var m = document.getElementById('refLoadMsg'); if (m) { m.className = 'auth-msg'; m.textContent = ''; }
          refRenderEarn(); refRenderActivity();
        }, function (err) {
          refLoaded = false;
          var m = document.getElementById('refLoadMsg'); if (m) { m.className = 'auth-msg show'; m.textContent = err && err.message || 'Could not load your referrals. Reload to try again.'; }
          var box = document.getElementById('refActivity'); if (box && !refStats) box.innerHTML = '';
        });
      }
      refInit = true;
      refRenderProds(); refRenderEarn();
      var refPanel = document.getElementById('panel-referrals');
      if (refPanel && !refPanel.hidden) refreshReferrals();

      dash.querySelectorAll('.wl-remove').forEach(function (x) {
        x.addEventListener('click', function () { var row = x.closest('.dash-row'); if (row) row.remove(); });
      });
      dash.querySelectorAll('.dr-cart').forEach(function (b) {
        b.addEventListener('click', function () { var t = b.textContent; b.textContent = 'Added ✓'; b.disabled = true; setTimeout(function () { b.textContent = t; b.disabled = false; }, 1400); });
      });

      var acct = document.getElementById('acctForm');
      if (acct) {
        function acctFieldErr(name, msg) {
          var f = acct.querySelector('.auth-field[data-for="' + name + '"]'); if (!f) return;
          f.classList.toggle('invalid', !!msg);
          var e = f.querySelector('.auth-err'); if (e) e.textContent = msg || '';
        }
        function acctFlash(text, ok) {
          var m = acct.querySelector('.auth-msg'); if (!m) return;
          m.textContent = text; m.className = 'auth-msg show' + (ok ? ' ok' : '');
        }

        acct.addEventListener('submit', function (e) {
          e.preventDefault();
          if (!window.coldSupabase || !window.coldAuth) { acctFlash('Not available right now.'); return; }
          var profile = window.coldAuth.getProfile();
          var newName = acct.querySelector('[name="name"]').value.trim();
          if (!profile || !newName || newName === profile.name) { acctFlash('Nothing to update.'); return; }

          var btn = acct.querySelector('.auth-submit');
          setBtnLoading(btn, true);
          window.coldSupabase.from('profiles').update({ username: newName }).eq('id', profile.id).then(function (res) {
            setBtnLoading(btn, false);
            if (res.error) { acctFlash(res.error.message || 'Something went wrong.'); return; }
            profile.name = newName;
            window.coldAuth.saveProfile(profile);
            window.coldAuth.applyProfile();
            acctFlash('Saved.', true);
          });
        });
      }
      var acAvatarBtn = document.getElementById('acAvatarBtn'), acAvatarInput = document.getElementById('acAvatarInput'),
          acAvatarRemove = document.getElementById('acAvatarRemove'), acAvatarMsg = document.getElementById('acAvatarMsg');
      function acAvatarFlash(text, ok) {
        if (!acAvatarMsg) return;
        acAvatarMsg.className = 'auth-msg show' + (ok ? ' ok' : '');
        acAvatarMsg.textContent = text;
      }
      if (acAvatarBtn && acAvatarInput) {
        acAvatarBtn.addEventListener('click', function () { acAvatarInput.click(); });
        acAvatarInput.addEventListener('change', function () {
          var file = acAvatarInput.files && acAvatarInput.files[0];
          acAvatarInput.value = '';
          if (!file || !window.coldSupabase || !window.coldAuth) return;
          if (file.size > 5 * 1024 * 1024) { acAvatarFlash('Image must be under 5MB.'); return; }
          setBtnLoading(acAvatarBtn, true);
          window.coldAuth.invokeFn('get-avatar-upload-url', { contentType: file.type }).then(function (d) {
            var put;
            if (d.driver === 'cdn') {
              var fd = new FormData();
              fd.append('file', file);
              put = fetch(d.uploadUrl, { method: 'POST', body: fd }).then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (j) {
                  if (!r.ok || !j.ok) throw new Error(j.error || 'Upload failed (' + r.status + ').');
                });
              }, function () { throw new Error('Image storage is temporarily unavailable. Please try again shortly.'); });
            } else {
              put = window.coldSupabase.storage.from(d.bucket).uploadToSignedUrl(d.path, d.token, file).then(function (upRes) {
                if (upRes.error) throw new Error(upRes.error.message || 'Upload failed.');
              });
            }
            return put.then(function () {
              var url = d.publicUrl + '?t=' + Date.now();
              return window.coldSupabase.from('profiles').update({ avatar_url: url }).eq('id', window.coldAuth.getProfile().id);
            });
          }).then(function (res) {
            setBtnLoading(acAvatarBtn, false);
            if (res && res.error) { acAvatarFlash(res.error.message || 'Could not save.'); return; }
            window.coldAuth.applyProfile();
            acAvatarFlash('Saved.', true);
          }).catch(function (err) {
            setBtnLoading(acAvatarBtn, false);
            acAvatarFlash(err.message || 'Could not upload that image.');
          });
        });
      }
      if (acAvatarRemove) acAvatarRemove.addEventListener('click', function () {
        if (!window.coldSupabase || !window.coldAuth) return;
        var profile = window.coldAuth.getProfile();
        if (!profile) return;
        setBtnLoading(acAvatarRemove, true);
        window.coldSupabase.from('profiles').update({ avatar_url: null }).eq('id', profile.id).then(function (res) {
          setBtnLoading(acAvatarRemove, false);
          if (res.error) { acAvatarFlash(res.error.message || 'Could not save.'); return; }
          window.coldAuth.applyProfile();
          acAvatarFlash('Removed.', true);
        });
      });

      acct && acct.querySelectorAll('.auth-pw-toggle').forEach(function (b) {
        b.addEventListener('click', function () {
          var input = b.parentNode.querySelector('input'); if (!input) return;
          var show = input.type === 'password';
          input.type = show ? 'text' : 'password';
          var off = b.querySelector('.eye-off'), on = b.querySelector('.eye-on');
          if (off && on) { off.style.display = show ? 'none' : ''; on.style.display = show ? '' : 'none'; }
        });
      });

      var del = document.getElementById('delAcct'), conf = document.getElementById('delConfirm');
      if (del && conf) {
        var delCodeEl = document.getElementById('delCode');
        var delCode = '';
        function genDeleteCode() {
          var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
          var groups = [];
          for (var g = 0; g < 4; g++) {
            var s = '';
            for (var i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
            groups.push(s);
          }
          return groups.join('-');
        }
        function showDeleteCode() {
          delCode = genDeleteCode();
          if (delCodeEl) delCodeEl.textContent = delCode;
        }
        del.addEventListener('click', function () {
          showDeleteCode();
          conf.hidden = false; del.style.display = 'none';
        });
        var exportBtn = document.getElementById('exportData'), exportErr = document.getElementById('exportErr');
        if (exportBtn) exportBtn.addEventListener('click', function () {
          if (!window.coldSupabase) return;
          if (exportErr) exportErr.textContent = '';
          setBtnLoading(exportBtn, true);
          window.coldSupabase.auth.getUser().then(function (ur) {
            var user = ur && ur.data ? ur.data.user : null;
            if (!user) throw new Error('Please sign in again to download your data.');
            var uid = user.id;
            var sources = [
              ['profile', 'profiles', '*', 'id'],
              ['orders', 'orders', '*, order_items(*)', 'user_id'],
              ['orders_you_paid_for', 'orders', '*, order_items(*)', 'purchased_by_user_id'],
              ['reviews', 'reviews', '*', 'user_id'],
              ['wishlist', 'wishlist_items', '*', 'user_id'],
              ['notifications', 'notifications', '*', 'user_id']
            ];
            var gifts = window.__coldGiftOrders().then(function (rows) { return { key: 'gifts_received', data: rows.map(function (o) { var c = Object.assign({}, o); delete c.purchased_by_user_id; return c; }), failed: false }; });
            return Promise.all(sources.map(function (src) {
              return window.coldSupabase.from(src[1]).select(src[2]).eq(src[3], uid).then(function (r) {
                return { key: src[0], data: r.error ? null : (r.data || []), failed: !!r.error };
              }, function () { return { key: src[0], data: null, failed: true }; });
            }).concat(gifts)).then(function (parts) {
              var out = {
                exported_at: new Date().toISOString(),
                account: {
                  id: uid, email: user.email || null, created_at: user.created_at || null,
                  last_sign_in_at: user.last_sign_in_at || null,
                  sign_in_providers: (user.identities || []).map(function (i) { return i.provider; })
                },
                not_included: []
              };
              parts.forEach(function (p) {
                if (p.failed) out.not_included.push(p.key); else out[p.key] = p.data;
              });
              var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url; a.download = 'coldd-my-data-' + new Date().toISOString().slice(0, 10) + '.json';
              document.body.appendChild(a); a.click(); a.remove();
              setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
              setBtnLoading(exportBtn, false);
              if (exportErr) exportErr.textContent = out.not_included.length ? 'Downloaded. Some sections could not be read: ' + out.not_included.join(', ') + '. Email support@coldd.dev for a full copy.' : 'Downloaded.';
            });
          }).catch(function (err) {
            setBtnLoading(exportBtn, false);
            if (exportErr) exportErr.textContent = (err && err.message) || 'Could not prepare your data.';
          });
        });
        var cancel = document.getElementById('delCancel');
        if (cancel) cancel.addEventListener('click', function () { conf.hidden = true; del.style.display = ''; });
        var fin = document.getElementById('delFinal'), inp = document.getElementById('delInput'), delErr = document.getElementById('delErr');
        if (inp) inp.addEventListener('paste', function (e) { e.preventDefault(); });
        if (fin) fin.addEventListener('click', function () {
          var typed = inp ? inp.value.trim() : '';
          if (typed !== delCode) {
            if (delErr) delErr.textContent = 'That doesn’t match the code above.';
            if (inp) { inp.style.borderColor = 'var(--accent)'; inp.focus(); }
            return;
          }
          if (delErr) delErr.textContent = '';
          if (!window.coldAuth) return;
          setBtnLoading(fin, true);
          window.coldAuth.invokeFn('delete-account', {}).then(function () {
            return (window.coldAuth ? window.coldAuth.signOut() : Promise.resolve()).then(function () { location.href = '/'; });
          }).catch(function (err) {
            setBtnLoading(fin, false);
            if (delErr) delErr.textContent = err.message || 'Could not delete your account.';
          });
        });
      }

      function currentUser(cb) {
        window.coldSupabase.auth.getUser().then(function (res) { cb(res && res.data ? res.data.user : null); });
      }
      function evalPwStrength(v, fillEl, listEl) {
        var rules = { upper: /[A-Z]/.test(v), lower: /[a-z]/.test(v), number: /[0-9]/.test(v), special: /[^A-Za-z0-9]/.test(v), length: v.length >= 8 };
        var met = 0;
        Object.keys(rules).forEach(function (k) {
          var li = listEl.querySelector('[data-rule="' + k + '"]');
          if (li) li.classList.toggle('met', rules[k]);
          if (rules[k]) met++;
        });
        fillEl.style.width = (met / 5 * 100) + '%';
        fillEl.style.background = met <= 2 ? '#ff4d44' : met <= 4 ? '#ffb020' : '#7ee08a';
        return met === 5;
      }

      function loadSecurity() {
        currentUser(function (user) {
          var curEl = document.getElementById('secEmailCurrent');
          if (!curEl) return;
          var placeholder = user && window.coldAuth && window.coldAuth.isPlaceholderEmail(user.email);
          curEl.textContent = !user ? '' : placeholder
            ? 'No email on this account yet - set one up under Account Settings.'
            : ('Current email: ' + (user.email || ' - '));
          var s1 = document.getElementById('secEmailStep1');
          if (s1) s1.hidden = !!placeholder;
        });
        if (typeof renderLinkedAccounts === 'function') renderLinkedAccounts();
      }

      var acTabs = document.getElementById('acTabs');
      if (acTabs) acTabs.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-actab]'); if (!btn) return;
        var name = btn.getAttribute('data-actab');
        acTabs.querySelectorAll('[data-actab]').forEach(function (b) { b.classList.toggle('on', b === btn); });
        document.querySelectorAll('.ac-tabpanel').forEach(function (p) {
          p.hidden = p.getAttribute('data-actabpanel') !== name;
        });
      });

      (function () {
        var tab = document.getElementById('acSellerTab');
        var form = document.getElementById('acSellerForm');
        var licBox = document.getElementById('acSellerLicenses');
        if (!tab || !form) return;
        var emailInput = document.getElementById('acSellerEmail');
        var discordInput = document.getElementById('acSellerDiscord');
        var notesEl = document.getElementById('acSellerNotes');
        var msgEl = document.getElementById('acSellerMsg');
        var saveBtn = document.getElementById('acSellerSave');
        var rulesBox = document.getElementById('acSellerRules');
        var RI = window.__resellInfo;
        var fields = { email: emailInput, discord: discordInput, notes: notesEl, places: RI.places(document.getElementById('acSellerLocations')) };
        var loaded = false, holds = false, required = null, linked = new URLSearchParams(location.search).get('tab') === 'seller';

        function curPanel() { var p = document.querySelector('.dash-panel:not([hidden])'); return p ? p.id.replace(/^panel-/, '') : ''; }
        window.__resellRequired = function (name) { if (required) required.show(name !== 'account'); };
        window.__revealSellerTab = function () {
          if (holds) return;
          holds = true;
          tab.hidden = false;
          if (rulesBox) rulesBox.innerHTML = RI.rules('here');
          fields.places.fill();
          if (linked) tab.click();
          initSellerProfile();
        };

        function setMsg(t, ok) { if (!msgEl) return; msgEl.textContent = t || ''; msgEl.classList.toggle('ok', !!ok); }
        var addLocBtn = document.getElementById('acSellerAddLoc');
        if (addLocBtn) addLocBtn.addEventListener('click', function () { fields.places.add(); });

        function stateBadge(state) {
          if (state === 'needs_info') return '<span class="dt-badge warn">Not valid yet</span>';
          if (state === 'inactive') return '<span class="dt-badge mute">Inactive</span>';
          return state ? '<span class="dt-badge ok">Valid</span>' : '';
        }
        function renderLicenses(list) {
          if (!licBox) return;
          if (!list || !list.length) { licBox.innerHTML = '<p class="dash-empty-note">No resell licences found.</p>'; return; }
          licBox.innerHTML = list.map(function (l) {
            var cat = (window.__CATALOG || []).filter(function (c) { return c.id === l.slug; })[0];
            var img = (cat && cat.image) ? cat.image : '/banner.jpg';
            var since = l.createdAt ? (typeof fmtDate === 'function' ? fmtDate(l.createdAt) : new Date(l.createdAt).toLocaleDateString()) : '';
            return '<div class="dash-row">' +
              '<span class="dr-thumb" style="background-image:url(\'' + img + '\')"></span>' +
              '<div class="dr-main"><div class="dr-title">' + esc(l.title) + stateBadge(l.state) + '</div>' +
              '<div class="dr-sub">Resell licence' + (since ? ' · Since ' + since : '') + '</div></div>' +
              '<div class="dr-actions"><a class="btn btn-ghost dr-btn" href="/product/' + encodeURIComponent(l.slug) + '">' + (window.msym ? window.msym('visibility') : '') + 'View</a></div></div>';
          }).join('');
        }

        function askFor(d) {
          var waiting = (d.licenses || []).filter(function (l) { return l.state === 'needs_info'; });
          if (!waiting.length) { if (required) required.close(); required = null; return; }
          if (required) return;
          required = RI.open({
            titles: waiting.map(function (l) { return l.title; }),
            onSettings: function () { showPanel('account'); tab.click(); },
            send: function (payload) { return window.coldAuth.invokeFn('reseller-profile', Object.assign({ action: 'update', onlyMissing: true }, payload)); },
            onDone: function () { required = null; loaded = false; initSellerProfile(); }
          });
          required.prefill(d.account, d.profile);
          required.show(curPanel() !== 'account');
        }

        function initSellerProfile() {
          if (!holds || !window.coldSupabase) return;
          window.coldSupabase.functions.invoke('reseller-profile', { body: { action: 'get' } }).then(function (res) {
            var d = res && res.data;
            if (!d || !d.ok) {
              if (res && res.error && res.error.context && res.error.context.status === 403) tab.hidden = true;
              return;
            }
            renderLicenses(d.licenses);
            askFor(d);
            if (loaded) return;
            loaded = true;
            RI.prefill(fields, d.account, d.profile);
            if (linked && (d.licenses || []).some(function (l) { return l.state === 'needs_info'; })) {
              linked = false;
              var card = form.closest('.dash-card');
              card.style.scrollMarginTop = '110px';
              card.scrollIntoView({ block: 'start' });
            }
          }).catch(function () {});
        }
        window.__initSellerProfile = initSellerProfile;

        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var c = RI.check(fields);
          setMsg(c.error || '');
          if (c.error) return;
          saveBtn.disabled = true;
          window.coldAuth.invokeFn('reseller-profile', Object.assign({ action: 'update' }, c.payload)).then(function () {
            saveBtn.disabled = false;
            setMsg('Saved.', true);
            initSellerProfile();
          }, function (err) { saveBtn.disabled = false; setMsg((err && err.message) || 'Could not save.'); });
        });
      })();

      var secEmailStep1 = document.getElementById('secEmailStep1');
      var secEmailStep2 = document.getElementById('secEmailStep2');
      var pendingNewEmail = null;
      if (secEmailStep1) secEmailStep1.addEventListener('submit', function (e) {
        e.preventDefault();
        var newEmail = document.getElementById('sec-email').value.trim();
        var msgEl = secEmailStep1.querySelector('.auth-msg');
        var btn = secEmailStep1.querySelector('button[type="submit"]');
        if (!newEmail || !window.coldAuth) return;
        setBtnLoading(btn, true);
        window.coldAuth.requestEmailOtp().then(function (res) {
          setBtnLoading(btn, false);
          if (res.error) {
            if (msgEl) { msgEl.classList.add('show'); msgEl.textContent = (res.data && res.data.error) || res.error.message || 'Could not send a code.'; }
            return;
          }
          pendingNewEmail = newEmail;
          secEmailStep1.hidden = true;
          if (secEmailStep2) { secEmailStep2.hidden = false; secEmailStep2.querySelector('.auth-msg').classList.remove('show'); }
        }).catch(function () {
          setBtnLoading(btn, false);
          if (msgEl) { msgEl.classList.add('show'); msgEl.textContent = 'Could not send a code.'; }
        });
      });
      if (secEmailStep2) secEmailStep2.addEventListener('submit', function (e) {
        e.preventDefault();
        var code = document.getElementById('sec-email-code').value.trim();
        var msgEl = secEmailStep2.querySelector('.auth-msg');
        var btn = secEmailStep2.querySelector('button[type="submit"]');
        if (!code || !pendingNewEmail || !window.coldAuth) return;
        setBtnLoading(btn, true);
        window.coldAuth.verifyEmailOtp(code).then(function (res) {
          if (res.error || !res.data || !res.data.ok) {
            setBtnLoading(btn, false);
            if (msgEl) { msgEl.classList.add('show'); msgEl.textContent = (res.data && res.data.error) || 'Incorrect or expired code.'; }
            return;
          }
          window.coldSupabase.auth.updateUser({ email: pendingNewEmail }).then(function (ures) {
            setBtnLoading(btn, false);
            if (!msgEl) return;
            msgEl.classList.add('show');
            if (ures.error) { msgEl.textContent = ures.error.message || 'Could not update email.'; return; }
            msgEl.textContent = 'Verified - check your new email to confirm the change. It will not take effect until then.';
            pendingNewEmail = null;
            secEmailStep2.reset();
            secEmailStep2.hidden = true;
            secEmailStep1.hidden = false;
            secEmailStep1.reset();
          });
        }).catch(function () {
          setBtnLoading(btn, false);
          if (msgEl) { msgEl.classList.add('show'); msgEl.textContent = 'Something went wrong. Please try again.'; }
        });
      });
      var secEmailCancel = document.getElementById('secEmailCancel');
      if (secEmailCancel) secEmailCancel.addEventListener('click', function () {
        pendingNewEmail = null;
        if (secEmailStep2) secEmailStep2.hidden = true;
        if (secEmailStep1) secEmailStep1.hidden = false;
      });

      var pwModalOverlay = document.getElementById('pwModalOverlay');
      var openPwModalBtn = document.getElementById('openPwModalBtn');
      if (openPwModalBtn && pwModalOverlay) openPwModalBtn.addEventListener('click', function () { pwModalOverlay.hidden = false; });
      var pwModalCancel = document.getElementById('pwModalCancel');
      if (pwModalCancel && pwModalOverlay) pwModalCancel.addEventListener('click', function () { pwModalOverlay.hidden = true; });
      if (pwModalOverlay) pwModalOverlay.addEventListener('click', function (e) { if (e.target === pwModalOverlay) pwModalOverlay.hidden = true; });

      var pwNewInput = document.getElementById('pw-new');
      var pwModalFill = document.getElementById('pwModalFill');
      var pwModalList = document.getElementById('pwModalChecklist');
      var pwModalBox = document.getElementById('pwModalStrength');
      if (pwNewInput && pwModalFill && pwModalList && pwModalBox) {
        pwNewInput.addEventListener('input', function () { pwModalBox.classList.add('open'); evalPwStrength(pwNewInput.value, pwModalFill, pwModalList); });
        pwNewInput.addEventListener('focus', function () { if (pwNewInput.value) pwModalBox.classList.add('open'); });
      }

      var pwChangeForm = document.getElementById('pwChangeForm');
      if (pwChangeForm) pwChangeForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var current = document.getElementById('pw-current').value;
        var next = document.getElementById('pw-new').value;
        var confirmVal = document.getElementById('pw-confirm').value;
        var msgEl = pwChangeForm.querySelector('.auth-msg');
        function fieldErr(name, msg) {
          var f = pwChangeForm.querySelector('.auth-field[data-for="' + name + '"]'); if (!f) return;
          f.classList.toggle('invalid', !!msg);
          var e2 = f.querySelector('.auth-err'); if (e2) e2.textContent = msg || '';
        }
        fieldErr('current', ''); fieldErr('new', ''); fieldErr('confirm', '');
        if (!current) { fieldErr('current', 'Enter your current password.'); return; }
        if (!evalPwStrength(next, pwModalFill, pwModalList)) { fieldErr('new', 'Password does not meet all requirements.'); return; }
        if (next !== confirmVal) { fieldErr('confirm', 'Passwords do not match.'); return; }

        var btn = pwChangeForm.querySelector('button[type="submit"]');
        setBtnLoading(btn, true);
        currentUser(function (user) {
          if (!user || !user.email) { setBtnLoading(btn, false); fieldErr('current', 'Could not verify.'); return; }
          window.coldAuth.signInEmail(user.email, current).then(function (res) {
            if (res.error) { setBtnLoading(btn, false); fieldErr('current', res.error.status === 400 ? 'Incorrect current password.' : res.error.message); return; }
            window.coldSupabase.auth.updateUser({ password: next, current_password: current }).then(function (res2) {
              setBtnLoading(btn, false);
              if (res2.error) { if (msgEl) { msgEl.classList.add('show'); msgEl.textContent = res2.error.message || 'Could not update password.'; } return; }
              pwChangeForm.reset();
              pwModalBox.classList.remove('open');
              if (msgEl) { msgEl.classList.add('show'); msgEl.textContent = 'Password updated.'; }
              setTimeout(function () { pwModalOverlay.hidden = true; if (msgEl) msgEl.classList.remove('show'); }, 1200);
            });
          });
        });
      });

      function renderLinkedAccounts() {
        currentUser(function (user) {
          if (!user) return;
          var identities = user.identities || [];
          var placeholder = window.coldAuth && window.coldAuth.isPlaceholderEmail(user.email);
          var hasRealEmail = identities.some(function (i) { return i.provider === 'email'; }) && !placeholder;
          var discordIdentity = identities.filter(function (i) { return i.provider === 'discord'; })[0];
          document.getElementById('linkedEmailStatus').textContent = hasRealEmail ? 'Set - used to sign in' : 'Not set';
          var emailBtn = document.getElementById('linkedEmailBtn');
          if (emailBtn) {
            emailBtn.hidden = hasRealEmail;
            emailBtn.textContent = 'Set up';
          }

          var googleIdentity = identities.filter(function (i) { return i.provider === 'google'; })[0];
          var baseCount = (hasRealEmail ? 1 : 0) + (discordIdentity ? 1 : 0) + (googleIdentity ? 1 : 0);
          window.coldAuth.robloxLinkStatus().then(function (rres) {
            var robloxLinked = !!(rres && rres.linked);
            var totalMethods = baseCount + (robloxLinked ? 1 : 0);
            var errEl = document.getElementById('linkedErr');

            function linkErr(err, provider) {
              var raw = (err && (err.message || err.msg)) || '';
              if (/manual linking is disabled/i.test(raw)) {
                return 'Linking accounts is currently turned off. Please contact support.';
              }
              return raw || ('Could not link ' + provider + '.');
            }

            function identityName(identity) {
              var d = (identity && identity.identity_data) || {};
              return (d.custom_claims && d.custom_claims.global_name) || d.full_name || d.name || d.user_name || d.email || '';
            }

            var dBtn = document.getElementById('linkedDiscordBtn');
            var discordName = identityName(discordIdentity);
            document.getElementById('linkedDiscordStatus').textContent = discordIdentity ? ('Linked as ' + (discordName || '…')) : 'Not linked';
            dBtn.textContent = discordIdentity ? 'Unlink' : 'Link';
            dBtn.disabled = !!(discordIdentity && totalMethods <= 1);
            dBtn.title = (discordIdentity && totalMethods <= 1) ? 'This is your only sign-in method' : '';
            dBtn.onclick = async function () {
              if (errEl) errEl.textContent = '';
              if (discordIdentity) {
                if (totalMethods <= 1) return;
                if (!(await window.coldDialog.confirm('Remove your Discord sign-in method from this account?', { title: 'Unlink Discord', acceptLabel: 'Unlink Discord' }))) return;
                dBtn.disabled = true;
                window.coldSupabase.auth.unlinkIdentity(discordIdentity).then(function (ures) {
                  if (errEl) errEl.textContent = ures.error ? (ures.error.message || 'Could not unlink.') : '';
                  renderLinkedAccounts();
                }).catch(function (err) {
                  dBtn.disabled = false;
                  if (errEl) errEl.textContent = (err && err.message) || 'Could not unlink Discord.';
                });
              } else {
                dBtn.disabled = true;
                window.coldSupabase.auth.linkIdentity({ provider: 'discord', options: { redirectTo: location.origin + '/dashboard?panel=account' } }).then(function (lres) {
                  dBtn.disabled = false;
                  if (lres && lres.error && errEl) errEl.textContent = linkErr(lres.error, 'Discord');
                }).catch(function (err) {
                  dBtn.disabled = false;
                  if (errEl) errEl.textContent = linkErr(err, 'Discord');
                });
              }
            };

            var gBtn = document.getElementById('linkedGoogleBtn');
            if (gBtn) {
              var googleName = identityName(googleIdentity);
              document.getElementById('linkedGoogleStatus').textContent = googleIdentity ? ('Linked as ' + (googleName || '…')) : 'Not linked';
              gBtn.textContent = googleIdentity ? 'Unlink' : 'Link';
              gBtn.disabled = !!(googleIdentity && totalMethods <= 1);
              gBtn.title = (googleIdentity && totalMethods <= 1) ? 'This is your only sign-in method' : '';
              gBtn.onclick = async function () {
                if (errEl) errEl.textContent = '';
                if (googleIdentity) {
                  if (totalMethods <= 1) return;
                  if (!(await window.coldDialog.confirm('Remove your Google sign-in method from this account?', { title: 'Unlink Google', acceptLabel: 'Unlink Google' }))) return;
                  gBtn.disabled = true;
                  window.coldSupabase.auth.unlinkIdentity(googleIdentity).then(function (ures) {
                    if (errEl) errEl.textContent = ures.error ? (ures.error.message || 'Could not unlink.') : '';
                    renderLinkedAccounts();
                  }).catch(function (err) {
                    gBtn.disabled = false;
                    if (errEl) errEl.textContent = (err && err.message) || 'Could not unlink Google.';
                  });
                } else {
                  gBtn.disabled = true;
                  window.coldSupabase.auth.linkIdentity({ provider: 'google', options: { redirectTo: location.origin + '/dashboard?panel=account' } }).then(function (lres) {
                    gBtn.disabled = false;
                    if (lres && lres.error && errEl) errEl.textContent = linkErr(lres.error, 'Google');
                  }).catch(function (err) {
                    gBtn.disabled = false;
                    if (errEl) errEl.textContent = linkErr(err, 'Google');
                  });
                }
              };
            }

            var rBtn = document.getElementById('linkedRobloxBtn');
            document.getElementById('linkedRobloxStatus').textContent = robloxLinked ? ('Linked as ' + (rres.robloxUsername || '')) : 'Not linked';
            rBtn.textContent = robloxLinked ? 'Unlink' : 'Link';
            rBtn.disabled = !!(robloxLinked && totalMethods <= 1);
            rBtn.title = (robloxLinked && totalMethods <= 1) ? 'This is your only sign-in method' : '';
            rBtn.onclick = async function () {
              if (errEl) errEl.textContent = '';
              if (robloxLinked) {
                if (totalMethods <= 1) return;
                if (!(await window.coldDialog.confirm('Remove your Roblox sign-in method from this account?', { title: 'Unlink Roblox', acceptLabel: 'Unlink Roblox' }))) return;
                rBtn.disabled = true;
                window.coldAuth.unlinkRoblox().then(function (ures) {
                  rBtn.disabled = false;
                  if (ures && ures.ok === false && errEl) { errEl.textContent = ures.error || 'Could not unlink Roblox.'; return; }
                  renderLinkedAccounts();
                }).catch(function (err) {
                  rBtn.disabled = false;
                  if (errEl) errEl.textContent = (err && err.message) || 'Could not unlink Roblox.';
                });
              } else {
                window.coldAuth.signInRoblox('/dashboard?panel=account');
              }
            };
          });
        });
      }

      (function () {
        var CLAIM_DISMISS_KEY = 'coldd_claim_banner_dismissed';
        var banner = document.getElementById('dashClaimBanner');
        var form = document.getElementById('claimForm');
        var btn = document.getElementById('linkedEmailBtn');
        if (!form) return;
        var step1 = document.getElementById('claimStep1');
        var step2 = document.getElementById('claimStep2');
        var emailIn = document.getElementById('claim-email');
        var codeIn = document.getElementById('claim-code');
        var pwIn = document.getElementById('claim-password');
        var msg = document.getElementById('claimMsg');
        var sendBtn = document.getElementById('claimSendBtn');
        var verifyBtn = document.getElementById('claimVerifyBtn');
        var backBtn = document.getElementById('claimBackBtn');
        var pendingEmail = null;

        function say(t, ok) { if (msg) { msg.textContent = t || ''; msg.classList.toggle('show', !!t); msg.classList.toggle('ok', !!ok); } }
        function reset() {
          step1.hidden = false; step2.hidden = true; pendingEmail = null;
          if (codeIn) codeIn.value = ''; if (pwIn) pwIn.value = '';
          say('');
        }
        function openForm() {
          form.hidden = false; reset();
          form.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (emailIn) emailIn.focus();
        }

        if (btn) btn.addEventListener('click', function () { form.hidden ? openForm() : (form.hidden = true); });
        if (backBtn) backBtn.addEventListener('click', reset);

        if (sendBtn) sendBtn.addEventListener('click', function () {
          var email = (emailIn.value || '').trim();
          if (!email || !window.coldAuth) { say('Enter an email address.'); return; }
          setBtnLoading(sendBtn, true); say('');
          window.coldAuth.claimSend(email).then(function (res) {
            setBtnLoading(sendBtn, false);
            if (res.error || !res.data || !res.data.ok) { say((res.data && res.data.error) || 'Could not send a code.'); return; }
            pendingEmail = email;
            var echo = document.getElementById('claimEmailEcho'); if (echo) echo.textContent = email;
            step1.hidden = true; step2.hidden = false;
            if (codeIn) codeIn.focus();
          }).catch(function () { setBtnLoading(sendBtn, false); say('Could not send a code.'); });
        });

        if (verifyBtn) verifyBtn.addEventListener('click', function () {
          var code = (codeIn.value || '').trim();
          var pw = pwIn.value || '';
          if (!code) { say('Enter the code from your email.'); return; }
          if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) { say('Password needs at least 8 characters, a letter and a number.'); return; }
          setBtnLoading(verifyBtn, true); say('');
          window.coldAuth.claimVerify(pendingEmail, code, pw).then(function (res) {
            setBtnLoading(verifyBtn, false);
            if (res.error || !res.data || !res.data.ok) { say((res.data && res.data.error) || 'Could not finish setup.'); return; }
            var mkt = document.getElementById('claim-marketing');
            if (mkt && mkt.checked && pendingEmail && window.coldSupabase) {
              try { window.coldSupabase.functions.invoke('marketing-signup', { body: { email: pendingEmail, source: 'signup' } }).catch(function () {}); } catch (e) {}
            }
            say('Done - your email and password are set. You can now sign in with them.', true);
            try { localStorage.setItem(CLAIM_DISMISS_KEY, '1'); } catch (e) {}
            if (banner) banner.hidden = true;
            setTimeout(function () { form.hidden = true; if (typeof renderLinkedAccounts === 'function') renderLinkedAccounts(); if (typeof loadSecurity === 'function') loadSecurity(); }, 1600);
          }).catch(function () { setBtnLoading(verifyBtn, false); say('Could not finish setup.'); });
        });

        if (banner && window.coldAuth && window.coldAuth.needsClaim) {
          var dismissed = false;
          try { dismissed = localStorage.getItem(CLAIM_DISMISS_KEY) === '1'; } catch (e) {}
          if (!dismissed) window.coldAuth.needsClaim().then(function (needs) { if (needs) banner.hidden = false; });
          var goBtn = document.getElementById('dashClaimBannerGo');
          var xBtn = document.getElementById('dashClaimBannerX');
          if (goBtn) goBtn.addEventListener('click', function () {
            var navLink = document.querySelector('.tc-tabs [data-panel="account"]');
            if (navLink) navLink.click();
            var acTab = document.querySelector('#acTabs [data-actab="account"]'); if (acTab) acTab.click();
            setTimeout(openForm, 150);
          });
          if (xBtn) xBtn.addEventListener('click', function () {
            try { localStorage.setItem(CLAIM_DISMISS_KEY, '1'); } catch (e) {}
            banner.hidden = true;
          });
        }
      })();

      var so = document.getElementById('dashSignout');
      var soOverlay = document.getElementById('signoutOverlay');
      var soCancel = document.getElementById('signoutCancel');
      var soConfirm = document.getElementById('signoutConfirm');
      if (so && soOverlay) so.addEventListener('click', function () { soOverlay.hidden = false; });
      if (soCancel) soCancel.addEventListener('click', function () { soOverlay.hidden = true; });
      if (soOverlay) soOverlay.addEventListener('click', function (e) { if (e.target === soOverlay) soOverlay.hidden = true; });
      if (soConfirm) soConfirm.addEventListener('click', function () {
        soOverlay.hidden = true;
        setState(false);
        (window.coldAuth ? window.coldAuth.signOut() : Promise.resolve()).then(function () {
          if (window.__go) window.__go('home'); else location.href = '/';
        });
      });
    })();

    (function () {
      var root = document.querySelector('.checkout');
      window.__goCheckout = function () {
        if (root) { cart = load(); render(); }
        if (window.__go) window.__go('checkout'); else location.href = '/checkout';
      };
      if (!root) return;

      var CART_KEY = 'coldd_cart_v1';
      var money = function (n) { return window.__money ? window.__money(n) : ('$' + n); };
      var fiatMoney = function (n) { return window.__fiat ? window.__fiat(n) : (window.__money ? window.__money(n) : ('$' + n)); };
      var fiatCents = function (n) { var t = fiatMoney(n); return /\.\d\d$/.test(fiatMoney(0.01)) && !/\.\d\d$/.test(t) ? t + '.00' : t; };
      function robuxCheckout() {
        if (payMethod) return payMethod === 'robux';
        return !!(window.__currencyMode && window.__currencyMode() === 'robux');
      }
      var robuxView = robuxCheckout;
      var robuxPricing = robuxCheckout;
      function load() {
        try {
          var raw = localStorage.getItem(CART_KEY) || '[]';
          var c = (window.__coldRepriceCart ? window.__coldRepriceCart(JSON.parse(raw) || []) : (JSON.parse(raw) || [])).map(function (i) { i.qty = 1; return i; });
          if (JSON.stringify(c) !== raw) { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) {} }
          return c;
        } catch (e) { return []; }
      }
      function save(c) {
        if (window.__coldRepriceCart) window.__coldRepriceCart(c);
        if (window.__coldStampCart) window.__coldStampCart(c);
        try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) {}
        scheduleCartSnapshot();
        try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'checkout' } })); } catch (e) {}
      }
      var cart = load();
      if (cart.length && window.coldTrack) window.coldTrack('checkout_started', { value: subtotal() });
      window.addEventListener('coldd:cart-sync', function (e) {
        if (e.detail && e.detail.source === 'checkout') return;
        cart = load();
        render();
      });
      window.addEventListener('storage', function (e) {
        if (e.key !== CART_KEY && e.key !== null) return;
        try {
          var c = JSON.parse(localStorage.getItem(CART_KEY) || '[]') || [];
          cart = (window.__coldRepriceCart ? window.__coldRepriceCart(c) : c).map(function (i) { i.qty = 1; return i; });
        } catch (err) { cart = []; }
        render();
      });

      var cartSnapshotTimer = null;
      function cartSessionId() {
        try {
          var sid = sessionStorage.getItem('coldd_cart_id');
          if (!sid) { sid = 'c' + Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('coldd_cart_id', sid); }
          return sid;
        } catch (e) { return null; }
      }
      function scheduleCartSnapshot() {
        if (!window.coldAuth) return;
        if (!window.coldConsent || !window.coldConsent.allows('analytics')) return;
        clearTimeout(cartSnapshotTimer);
        cartSnapshotTimer = setTimeout(function () {
          if (!window.coldConsent.allows('analytics')) return;
          var sid = cartSessionId(); if (!sid) return;
          var items = cart.map(function (i) { return { id: i.id, tag: i.tag, licence: i.licence, qty: i.qty }; });
          window.coldAuth.invokeFn('save-cart-snapshot', { sessionId: sid, items: items, valueUsd: subtotal() }).catch(function () {});
        }, 1500);
      }
      function deleteCartSnapshot() {
        var sid = null; try { sid = sessionStorage.getItem('coldd_cart_id'); } catch (e) {}
        if (!sid || !window.coldAuth) return;
        window.coldAuth.invokeFn('delete-cart-snapshot', { sessionId: sid }).catch(function () {});
      }

      var itemsEl = document.getElementById('coItems'), emptyEl = document.getElementById('coEmpty');

      function subtotal() { return cart.reduce(function (s, i) { return s + i.price * i.qty; }, 0); }
      function addonsUsd() { return cart.reduce(function (s, i) { return s + (i.addons || []).reduce(function (t, a) { return t + (Number(a.usd) || 0); }, 0); }, 0); }
      function addonsRobux() { return cart.reduce(function (s, i) { return s + (i.addons || []).reduce(function (t, a) { return t + (a.robux != null ? Number(a.robux) : Math.round((Number(a.usd) || 0) * 80)); }, 0); }, 0); }
      function addonMoney(a) {
        if (robuxView() && a.robux != null) return 'R$ ' + Math.round(a.robux).toLocaleString('en-US');
        return fiatMoney(a.usd);
      }
      function hasSetupAddon() { return cart.some(function (i) { return (i.addons || []).some(function (a) { return a.ticket; }); }); }

      var ROBUX_PER_USD_FALLBACK = 80;
      function catalogRobuxPrice(id, licence, bundlePct) {
        var raw = String(id);
        var baseId = raw.replace(/--(resell|bundle|crosssell)$/, '');
        var isResell = licence === 'resell' || /--resell$/.test(raw);
        var p = (window.__CATALOG || []).filter(function (c) { return c.id === baseId; })[0];
        if (!p) return null;
        if (isResell) {
          if (p.resellRobuxPrice > 0) return p.resellRobuxPrice;
          var usd = p.resellPrice != null ? p.resellPrice : p.priceNum * 3;
          return Math.round(usd * ROBUX_PER_USD_FALLBACK);
        }
        if (p.robuxPrice > 0) return bundlePct > 0 ? Math.round(p.robuxPrice * (1 - bundlePct / 100)) : p.robuxPrice;
        return null;
      }
      function lineMoney(item) {
        var keep = window.__saleLineKeep(item);
        if (robuxView() && !(window.__robuxOff && window.__robuxOff(item.id))) {
          var rbx = catalogRobuxPrice(item.id, item.licence, window.__rbxPct(item));
          if (rbx != null) return 'R$ ' + Math.round(rbx * item.qty * keep).toLocaleString('en-US');
        }
        return fiatMoney(Math.round(item.price * item.qty * keep * 100) / 100);
      }
      function lineSaving(item) {
        if (!item.was || item.addonOnly) return 0;
        if (robuxView() && !(window.__robuxOff && window.__robuxOff(item.id))) {
          var now = catalogRobuxPrice(item.id, item.licence, window.__rbxPct(item)), was = window.__rbxWas(item.id, item.licence) || catalogRobuxPrice(item.id, item.licence);
          return now != null && was != null ? Math.max(0, Math.round((was - now) * item.qty)) : 0;
        }
        return Math.max(0, Math.round((item.was - item.price) * item.qty * 100) / 100);
      }
      function lineWasMoney(item) {
        var s = lineSaving(item);
        if (!(s > 0) && !(window.__saleLineKeep(item) < 1)) return '';
        var rbx = null;
        if (robuxView() && !(window.__robuxOff && window.__robuxOff(item.id))) {
          rbx = s > 0 ? window.__rbxWas(item.id, item.licence) || catalogRobuxPrice(item.id, item.licence)
            : catalogRobuxPrice(item.id, item.licence, window.__rbxPct(item));
        }
        var txt = rbx != null
          ? 'R$ ' + Math.round(rbx * item.qty).toLocaleString('en-US')
          : fiatMoney((s > 0 ? item.was : item.price) * item.qty);
        return '<s class="co-item-was">' + txt + '</s>';
      }
      function robuxSubtotalRaw() {
        var total = 0;
        cart.forEach(function (i) {
          var rbx = catalogRobuxPrice(i.id, i.licence, window.__rbxPct(i));
          if (rbx == null) rbx = Math.round(i.price * ROBUX_PER_USD_FALLBACK);
          total += rbx * i.qty;
        });
        return total;
      }
      function subtotalMoney() {
        if (robuxView()) {
          var rbxTotal = robuxSubtotalRaw();
          if (rbxTotal != null) return 'R$ ' + Math.round(rbxTotal).toLocaleString('en-US');
        }
        return fiatMoney(subtotal());
      }

      function cartToItems() {
        return cart.map(function (i) {
          var licence = i.id.indexOf('--resell') !== -1 ? 'resell' : 'standard';
          var slug = i.crossSellSlug || i.id.replace(/--addons$/, '').replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, '');
          var out = { slug: slug, qty: i.qty, licence: licence };
          if (i.addonOnly) out.addonOnly = true;
          if (i.crossSellSlug) out.crossSell = true;
          if (i.addons && i.addons.length) out.addons = i.addons.map(function (a) { return a.id; });
          return out;
        });
      }

      var appliedCoupon = null;
      var orderQuotes = {}, quoteAsked = '', quoteOff = false, quoteTimer = null;
      function dealToken() { try { return localStorage.getItem('coldd_bundle_token') || ''; } catch (e) { return ''; } }
      function couponBody(extra) {
        var body = { items: cartToItems() }, token = dealToken();
        if (token) body.bundleToken = token;
        for (var k in extra) body[k] = extra[k];
        return body;
      }
      function quoteSig(code) { return couponSig() + '|' + dealToken() + '|' + (code || ''); }
      function quoteNow() { return orderQuotes[quoteSig(appliedCoupon && appliedCoupon.code)] || null; }
      function couponReply(res) {
        if (res && res.data) return res.data;
        var ctx = res && res.error && res.error.context;
        return ctx && typeof ctx.json === 'function' ? ctx.json().catch(function () { return {}; }) : {};
      }
      function takeQuote(data, sig) { if (data && data.quote && data.quote.usd) orderQuotes[sig] = data.quote; }
      function askQuote() {
        if (quoteOff || appliedCoupon || !cart.length || !window.coldSupabase) return;
        var sig = quoteSig();
        if (sig === quoteAsked || orderQuotes[sig]) return;
        quoteAsked = sig;
        clearTimeout(quoteTimer);
        quoteTimer = setTimeout(function () {
          window.coldSupabase.functions.invoke('validate-coupon', { body: couponBody({ quote: true }) }).then(function (res) {
            var data = res && res.data;
            if (!data || !data.quote) { quoteOff = true; return; }
            takeQuote(data, sig);
            if (quoteNow()) { renderTotals(); renderTierBanner(); }
          }, function () {});
        }, 300);
      }
      var SPEND_TIERS = [
        { minSubtotal: 200, minRobux: 50000, pct: 25 },
        { minSubtotal: 100, minRobux: 26000, pct: 20 },
        { minSubtotal: 75, minRobux: 20000, pct: 15 },
        { minSubtotal: 50, minRobux: 13000, pct: 10 },
        { minSubtotal: 30, minRobux: 8000, pct: 5 }
      ];
      function currentSpendTier(sub) {
        for (var i = 0; i < SPEND_TIERS.length; i++) { if (sub >= SPEND_TIERS[i].minSubtotal) return SPEND_TIERS[i]; }
        return null;
      }
      function nextSpendTier(sub) {
        var next = null;
        for (var i = 0; i < SPEND_TIERS.length; i++) {
          var t = SPEND_TIERS[i];
          if (sub < t.minSubtotal && (!next || t.minSubtotal < next.minSubtotal)) next = t;
        }
        return next;
      }
      function catForCartItem(id) {
        var base = String(id).replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, '');
        return (window.__CATALOG || []).filter(function (c) { return c.id === base; })[0] || null;
      }
      function saleEventDiscountUsd() {
        return window.__saleCartOff(cart, catForCartItem);
      }
      function stackDiscounts(sub, parts) {
        if (!(sub > 0)) return 0;
        var keep = 1;
        parts.forEach(function (d) { keep *= 1 - Math.min(1, Math.max(0, Number(d) || 0) / sub); });
        return Math.round(sub * (1 - keep) * 100) / 100;
      }
      function computeDiscount() {
        var sub = subtotal(), quote = quoteNow();
        if (quote) return Math.max(0, Math.round((sub - quote.usd.total) * 100) / 100);
        var sale = saleEventDiscountUsd();
        var parts = [sale, appliedCoupon ? appliedCoupon.discountUsd : 0];
        var tier = currentSpendTier(Math.round((sub - sale) * 100) / 100);
        var tierBase = cart.reduce(function (s, i) { return i.licence === 'resell' || /--resell$/.test(i.id) ? s : s + i.price * i.qty; }, 0);
        if (tier) parts.push(Math.round(tierBase * (tier.pct / 100) * 100) / 100);
        return Math.min(stackDiscounts(sub, parts), sub);
      }
      function computeRobuxDiscount(rbxSub) {
        var sub = subtotal(), quote = quoteNow();
        if (quote && quote.robux) return { finalTotal: quote.robux.total, discount: rbxSub - quote.robux.total, tierPct: quote.robux.tierPct };
        var usdReduction = stackDiscounts(sub, [saleEventDiscountUsd(), appliedCoupon ? appliedCoupon.discountUsd : 0]);
        var afterUsd = rbxSub;
        if (usdReduction > 0 && sub > 0) {
          afterUsd = Math.round(rbxSub * (1 - usdReduction / sub));
        }
        var descending = SPEND_TIERS.slice().sort(function (a, b) { return b.minRobux - a.minRobux; });
        var tierPct = 0;
        for (var i = 0; i < descending.length; i++) {
          if (afterUsd >= descending[i].minRobux) { tierPct = descending[i].pct; break; }
        }
        var finalTotal = Math.max(0, afterUsd - Math.round(afterUsd * (tierPct / 100)));
        return { finalTotal: finalTotal, discount: rbxSub - finalTotal, tierPct: tierPct };
      }
      function cheapestGapCloser(remaining, useRobux) {
        var cat = window.__CATALOG || [];
        var cartIds = {};
        cart.forEach(function (i) { cartIds[i.id.replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, '')] = true; });
        function priceOf(p) {
          if (!useRobux) return p.priceNum;
          var rbx = catalogRobuxPrice(p.id);
          return rbx != null ? rbx : Math.round(p.priceNum * ROBUX_PER_USD_FALLBACK);
        }
        var candidates = cat.filter(function (p) { return !cartIds[p.id] && priceOf(p) >= remaining; });
        candidates.sort(function (a, b) { return priceOf(a) - priceOf(b); });
        var pick = candidates[0] || null;
        if (pick) pick = Object.assign({}, pick, { gapPrice: priceOf(pick) });
        return pick;
      }
      function tierBase(useRobux) {
        var quote = quoteNow();
        if (quote && !useRobux) return quote.usd.afterSale;
        if (quote && quote.robux) return quote.robux.afterUsd;
        var sub = subtotal(), sale = saleEventDiscountUsd();
        if (!useRobux) return Math.max(0, Math.round((sub - sale) * 100) / 100);
        var off = stackDiscounts(sub, [sale, appliedCoupon ? appliedCoupon.discountUsd : 0]);
        return Math.round(robuxSubtotalRaw() * (sub > 0 ? 1 - off / sub : 1));
      }
      function renderTierBanner() {
        var box = document.getElementById('coTierBanner');
        if (!box) return;
        var useRobux = robuxPricing() && cart.length > 0;
        var sub = tierBase(useRobux);
        var res = window.__coldTierLadder.build(sub, {
          lines: cart.length, resellLines: cart.filter(function (i) { return i.licence === 'resell' || /--resell$/.test(String(i.id)); }).length,
          tiers: SPEND_TIERS,
          thresholdFor: function (t) { return useRobux ? t.minRobux : t.minSubtotal; },
          fmt: function (n) { return useRobux ? ('R$ ' + Math.round(n).toLocaleString('en-US')) : fiatMoney(n); },
          fmtThreshold: function (n) { return useRobux ? ('R$ ' + (n >= 1000 ? (Math.round(n / 100) / 10) + 'k' : Math.round(n))) : (window.__fiatRound ? window.__fiatRound(n) : '$' + Math.round(n)); }
        });
        box.classList.toggle('co-tier-unlocked', !!res.tier);
        window.__coldTierLadder.apply(box, res);
      }

      function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function withSupportLine(msgText) {
        return esc(msgText) + ' <a href="https://discord.gg/coldd" target="_blank" rel="noopener">Contact us on Discord</a> if this doesn\'t sort itself out.';
      }
      function logRobuxFail(reason, ctx) {
        try {
          if (window.coldAuth && window.coldAuth.logClientError) {
            return window.coldAuth.logClientError('robux_checkout', reason, null, { fnName: 'verify-robux-order', context: ctx || null });
          }
        } catch (e) {}
        return null;
      }
      function refSuffix(err) {
        var c = err && err.errCode;
        return c ? '<span class="co-msg-ref">Reference <strong>' + esc(c) + '</strong>: quote this if you contact us.</span>' : '';
      }
      var coCountrySel = document.getElementById('coCountry');
      var coGstActive = false;
      var COUNTRY_MSG = 'Choose your country to continue. It is required.';
      var coCountryErr = document.getElementById('coCountryErr');
      function askForCountry() {
        var field = coCountrySel.closest('.co-country') || coCountrySel.parentNode;
        if (field) field.classList.add('is-missing');
        if (coCountryErr) coCountryErr.textContent = COUNTRY_MSG;
        var cb = coCountrySel.nextElementSibling && coCountrySel.nextElementSibling.querySelector('.csel-btn');
        try { field.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        setTimeout(function () { if (cb) { cb.focus(); cb.click(); } else coCountrySel.focus(); }, 380);
      }
      function coCountryValue() { return coCountrySel && coCountrySel.value ? coCountrySel.value : ''; }
      if (coCountrySel && coCountrySel.options.length < 2) {
        var regionNames = null;
        try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {}
        'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ').map(function (c) {
          var n = c; try { n = (regionNames && regionNames.of(c)) || c; } catch (e) {}
          return { c: c, n: n };
        }).sort(function (a, b) { return a.n.localeCompare(b.n); }).forEach(function (o) {
          var opt = document.createElement('option'); opt.value = o.c; opt.textContent = o.n; coCountrySel.appendChild(opt);
        });
        try {
          var pickedCountry = sessionStorage.getItem('coldd_co_country') || '';
          if (/^[A-Z]{2}$/.test(pickedCountry) && coCountrySel.querySelector('option[value="' + pickedCountry + '"]')) coCountrySel.value = pickedCountry;
        } catch (e) {}
        coCountrySel.addEventListener('change', function () {
          try { sessionStorage.setItem('coldd_co_country', coCountrySel.value); } catch (e) {}
          var field = coCountrySel.closest('.co-country');
          if (field) field.classList.remove('is-missing');
          if (coCountryErr) coCountryErr.textContent = '';
          renderTotals();
        });
      }
      if (coCountrySel && window.coldSupabase) {
        window.coldSupabase.rpc('gst_active').then(function (r) {
          coGstActive = !!(r && r.data === true);
          renderTotals();
        }, function () {});
      }

      function syncPlaceButtonToCart() {
        var btn = document.getElementById('coPlace');
        if (!btn || btn.hidden) return;
        if (btn.getAttribute('data-busy') === '1') return;
        if (btn.textContent === 'Crypto checkout coming soon') return;
        if (!cart.length) {
          btn.disabled = true;
          btn.textContent = 'Your cart is empty';
        } else if (btn.textContent === 'Your cart is empty' || btn.textContent === 'Choose your country') {
          btn.disabled = false;
          btn.textContent = 'Place order';
        }
      }

      function renderItems() {
        if (!itemsEl) return;
        itemsEl.innerHTML = '';
        if (emptyEl) emptyEl.hidden = cart.length > 0;
        syncPlaceButtonToCart();
        cart.forEach(function (i) {
          var row = document.createElement('div'); row.className = 'co-item';
          var lic = i.licence === 'resell' ? '<div class="co-item-sub">Resell licence</div>' : '';
          if (i.bundlePct) lic += '<div class="co-item-sub co-item-bundle">Bundle −' + Math.round(i.bundlePct) + '%</div>';
          var picked = {}; (i.addons || []).forEach(function (a) { picked[a.id] = true; });
          var slugForAddons = String(i.id).replace(/--addons$/, '').replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, '');
          var addonHtml = (i.addons || []).map(function (a) {
            return '<div class="co-addon"><span class="co-addon-t">+ ' + esc(a.title) + '</span><span class="co-addon-p">' + addonMoney(a) + '</span>' +
              '<button class="co-addon-x" type="button" data-act="rm-addon" data-addon="' + esc(a.id) + '" aria-label="Remove ' + esc(a.title) + '">×</button></div>';
          }).join('');
          var offerHtml = i.addonOnly ? '' : (window.__addonsFor ? window.__addonsFor(slugForAddons) : []).filter(function (a) { return !picked[a.id]; }).map(function (a) {
            return '<button class="co-addon-offer" type="button" data-act="add-addon" data-addon="' + esc(a.id) + '" title="' + esc(a.desc) + '">' +
              '<span class="co-addon-plus">+</span><span class="co-addon-offer-t">' + esc(a.title) + '</span><span class="co-addon-p">' + addonMoney(a) + '</span></button>';
          }).join('');
          row.innerHTML = '<span class="co-item-thumb" style="background-image:url(\'' + window.__cssUrl(i.image) + '\')"></span>' +
            '<div class="co-item-info"><div class="co-item-title">' + esc(i.title) + '</div>' + lic + '</div>' +
            '<span class="co-item-price">' + (i.addonOnly ? '' : lineWasMoney(i) + lineMoney(i)) + '</span>' +
            '<button class="co-item-x" type="button" aria-label="Remove ' + esc(i.title) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>';
          row.querySelector('.co-item-x').addEventListener('click', function () {
            cart = cart.filter(function (x) { return x.id !== i.id; });
            save(cart); render();
          });
          if (addonHtml || offerHtml) {
            var ab = document.createElement('div'); ab.className = 'co-addons';
            ab.innerHTML = addonHtml + (offerHtml ? '<div class="co-addon-offers">' + offerHtml + '</div>' : '');
            ab.addEventListener('click', function (e) {
              var btn = e.target.closest('[data-act]'); if (!btn) return;
              var aid = btn.getAttribute('data-addon');
              if (btn.getAttribute('data-act') === 'rm-addon') {
                i.addons = (i.addons || []).filter(function (a) { return a.id !== aid; });
                if (!i.addons.length) delete i.addons;
              } else {
                var src = (window.__ADDON_BY_ID || {})[aid]; if (!src) return;
                i.addons = (i.addons || []).concat([{ id: src.id, title: src.title, usd: src.usd, robux: src.robux, ticket: src.ticket }]);
              }
              save(cart); render();
            });
            row.appendChild(ab);
          }
          itemsEl.appendChild(row);
        });
      }
      var coCreditWallet=null,creditCancelStarted=false,coCreditPlan={usd:{applied:0,due:0},robux:{applied:0,due:0}};
      function creditApplies(cur){var on=document.getElementById('coUseCredit');return !!(on&&on.checked&&coCreditPlan[cur]&&coCreditPlan[cur].applied>0);}
      function robuxCreditPaysAll(){return creditApplies('robux')&&coCreditPlan.robux.due<=0;}
      function renderTotals() {
        askQuote();
        var sub = subtotal();
        var disc = computeDiscount(sub);
        var total = Math.max(0, sub - disc);
        var set = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
        var robuxMode = robuxView();
        var useRobux = robuxMode && cart.length > 0;
        var rbxSub = useRobux ? robuxSubtotalRaw() : null;
        var rr = rbxSub != null ? computeRobuxDiscount(rbxSub) : null;
        var lineSaved = cart.reduce(function (n, i) { return n + lineSaving(i); }, 0);
        var orderDisc = rr ? rr.discount : disc;
        var saved = lineSaved + orderDisc;
        set('coSubtotal', rr ? 'R$ ' + Math.round(rbxSub + lineSaved).toLocaleString('en-US') : fiatCents(Math.round((sub + lineSaved) * 100) / 100));
        var saveLine = document.getElementById('coSaveLine');
        if (saveLine) {
          saveLine.hidden = !(saved > 0);
          var saveDetail = document.getElementById('coSaveDetail');
          if (saveDetail) { saveDetail.textContent = ''; saveDetail.hidden = true; }
          set('coSaveAmt', '-' + (rr ? 'R$ ' + Math.round(saved).toLocaleString('en-US') : fiatCents(Math.round(saved * 100) / 100)));
        }
        var discLine = document.getElementById('coDiscLine');
        if (discLine) discLine.hidden = true;
        var taxLine = document.getElementById('coTaxLine');
        if (taxLine) taxLine.hidden = true;
        set('coTax', fiatMoney(0));
        var addonsU = addonsUsd(), addonsR = addonsRobux();
        var addonsLine = document.getElementById('coAddonsLine');
        if (addonsLine) {
          addonsLine.hidden = !(addonsU > 0);
          set('coAddonsAmt', rr ? ('R$ ' + addonsR.toLocaleString('en-US')) : fiatCents(addonsU));
        }
        if (rr) {
          set('coTotal', 'R$ ' + (rr.finalTotal + addonsR).toLocaleString('en-US'));
        } else {
          set('coTotal', fiatCents(total + addonsU));
        }
        var coTotEl = document.getElementById('coTotal'), offerSubEl = document.getElementById('coOfferSubtotal');
        if (coTotEl && offerSubEl) offerSubEl.innerHTML = 'Order total <b>' + esc(coTotEl.textContent) + '</b>';
        var setupNote = document.getElementById('coSetupNote');
        if (setupNote) setupNote.hidden = !hasSetupAddon();
        var creditOn=document.getElementById('coUseCredit'),creditInput=document.getElementById('coCreditAmount');
        var creditCurrency=rr?'robux':'usd',wallet=coCreditWallet||{},useCredit=!!(creditOn&&creditOn.checked);
        var usdOrderTotal=Math.round((total+addonsU)*100)/100;
        var rbxOrderTotal=(rr||computeRobuxDiscount(robuxSubtotalRaw())).finalTotal+addonsR;
        var creditFor=function(cur,orderTotal){
          var avail=Number(wallet[cur]||0);
          var req=cur===creditCurrency&&creditInput&&creditInput.value!==''?Number(creditInput.value):avail;
          var appl=useCredit?Math.max(0,Math.min(avail,orderTotal,Number.isFinite(req)?req:0)):0;
          var adj=cur==='usd'&&orderTotal-appl>0&&orderTotal-appl<0.50;if(adj)appl=Math.max(0,orderTotal-0.50);
          return {available:avail,applied:appl,adjusted:adj,due:cur==='robux'?orderTotal-appl:Math.round((orderTotal-appl)*100)/100};
        };
        coCreditPlan={usd:creditFor('usd',usdOrderTotal),robux:creditFor('robux',rbxOrderTotal)};
        var plan=coCreditPlan[creditCurrency],orderTotal=creditCurrency==='robux'?rbxOrderTotal:usdOrderTotal;
        var available=plan.available,applied=plan.applied,remainderAdjusted=plan.adjusted,due=plan.due;
        renderPayAmounts(coCreditPlan.usd.due,coCreditPlan.robux.due);
        var minimumNote=document.getElementById('coCreditMinimumNotice');if(minimumNote)minimumNote.hidden=!(useCredit&&remainderAdjusted);
        var nativeAmount=function(n){return creditCurrency==='robux'?'R$ '+Math.round(n).toLocaleString('en-US'):fiatCents(n);};
        var availableEl=document.getElementById('coCreditAvailable');if(availableEl)availableEl.textContent=loggedIn?(coCreditWallet?'Available: '+(creditCurrency==='robux'?'R$ '+available.toLocaleString('en-US'):'$'+available.toFixed(2)+' USD')+'. Credit is reserved during checkout; failed or expired checkouts return it.':'Checking your store credit...'):'Sign in to use store credit.';
        var amountWrap=document.getElementById('coCreditAmountWrap');if(amountWrap)amountWrap.hidden=true;
        if(creditInput){creditInput.step=creditCurrency==='robux'?'1':'0.01';creditInput.min=creditCurrency==='robux'?'1':'0.01';creditInput.max=String(Math.min(available,orderTotal));creditInput.disabled=!useCredit;}
        var creditLine=document.getElementById('coCreditLine'),dueLine=document.getElementById('coDueLine');if(creditLine)creditLine.hidden=!(useCredit&&applied>0);if(dueLine)dueLine.hidden=!(useCredit&&applied>0);
        set('coCreditApplied','-'+nativeAmount(applied));set('coAmountDue',nativeAmount(due));

        var gstLine = document.getElementById('coGstLine');
        if (gstLine) {
          var audPerUsd = window.__fxRate ? window.__fxRate('AUD') : null;
          var usdDue = coCreditPlan.usd.due;
          var showGst = !!(coGstActive && coCountryValue() === 'AU' && !rr && payMethod !== 'robux' && audPerUsd && usdDue > 0);
          gstLine.hidden = !showGst;
          if (showGst) set('coGstAmt', 'A$' + (Math.round(usdDue * audPerUsd / 11 * 100) / 100).toFixed(2));
        }

        return total;
      }

      function renderPayAmounts(usdDue, rbxDue) {
        var usd = window.__usd ? window.__usd(usdDue) : ('$' + usdDue);
        var fiat = fiatCents(usdDue);

        function set(key, v) {
          var el = document.querySelector('[data-pay-amt="' + key + '"]');
          if (el) el.textContent = v;
        }
        set('stripe', fiat);
        set('paypal', fiat);
        set('crypto', fiat);
        set('robux', 'R$ ' + Math.round(rbxDue).toLocaleString('en-US'));
        var robuxTile = document.querySelector('.co-pay-btn[data-key="robux"]');
        var robuxAllOff = cart.length > 0 && robuxOffItems().length === cart.length;
        if (robuxAllOff) set('robux', 'N/A');
        if (robuxTile) {
          robuxTile.classList.toggle('co-pay-disabled', robuxAllOff);
          robuxTile.setAttribute('aria-disabled', robuxAllOff ? 'true' : 'false');
          var robuxSub = robuxTile.querySelector('.co-pay-sub');
          if (robuxSub) robuxSub.textContent = robuxAllOff ? 'Not available for the items in your cart' : 'Buy a gamepass on Roblox, no card needed';
        }
        if (robuxAllOff && payMethod === 'robux') setPayMethod('stripe');

        var settle = document.getElementById('coPaySettle');
        if (!settle) return;
        var showSettle = (payMethod === 'stripe' || payMethod === 'paypal' || payMethod === 'crypto') &&
                         window.__fiatCode && window.__fiatCode() !== 'USD';
        settle.hidden = !showSettle;
        if (showSettle) settle.textContent = 'Every payment method settles in USD price (' + usd + ').';
      }
      function renderBundleNudge() {
        var box = document.getElementById('coBundleNudge'); if (!box) return;
        var views = window.__bundleViews ? window.__bundleViews() : [];
        var have = {};
        cart.forEach(function (i) { have[String(i.crossSellSlug || i.id).replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, '')] = true; });
        var owned = window.__coldOwned && window.__coldOwned.has ? window.__coldOwned : null;
        var best = null;
        views.forEach(function (v) {
          var missing = v.prods.filter(function (p) { return !have[p.id]; });
          if (missing.length === v.prods.length || !missing.length || missing.length > 3) return;
          if (owned && missing.some(function (p) { return owned.has(p.id); })) return;
          var saving = v.prods.reduce(function (sum, p) { return sum + p.priceNum * v.pct / 100; }, 0);
          if (!best || saving > best.saving) best = { v: v, missing: missing, saving: saving };
        });
        if (!best) { box.hidden = true; box.innerHTML = ''; return; }
        var cost = best.missing.reduce(function (sum, p) {
          var bp = Math.round(p.priceNum * (1 - best.v.pct / 100) * 100) / 100;
          return sum + Math.round(bp * window.__saleLineKeep({ id: p.id, licence: 'standard', price: bp }) * 100) / 100;
        }, 0);
        box.innerHTML = '<span class="co-bundle-thumb" style="background-image:url(\'' + best.v.image + '\')"></span>' +
          '<div class="co-bundle-body"><div class="co-bundle-title">Complete the ' + esc(best.v.title) + '</div>' +
          '<div class="co-bundle-sub">Add ' + best.missing.map(function (p) { return esc(p.title); }).join(' + ') + ' and save ' + Math.round(best.v.pct) + '% on every product in the bundle</div></div>' +
          '<button class="btn btn-tinted co-bundle-add" type="button">Add · ' + fiatMoney(cost) + '</button>';
        box.hidden = false;
        box.querySelector('.co-bundle-add').addEventListener('click', function () {
          best.missing.forEach(function (p) {
            if (window.__cartAdd) window.__cartAdd({ id: p.id, title: p.title, price: p.priceNum, image: p.image, tag: p.cat || '' });
          });
        });
      }
      var couponCartSig = '', couponRecheckTimer = null;
      function couponSig() { try { return JSON.stringify(cartToItems()); } catch (e) { return ''; } }
      function recheckCoupon() {
        if (!appliedCoupon || !window.coldSupabase || !cart.length) return;
        if (couponSig() === couponCartSig) return;
        clearTimeout(couponRecheckTimer);
        couponRecheckTimer = setTimeout(function () {
          if (!appliedCoupon) return;
          var code = appliedCoupon.code, asked = couponSig(), sig = quoteSig(code);
          window.coldSupabase.functions.invoke('validate-coupon', { body: couponBody({ code: code }) }).then(couponReply).then(function (data) {
            if (!appliedCoupon || appliedCoupon.code !== code || asked !== couponSig()) return;
            couponCartSig = asked;
            if (data && data.ok) {
              appliedCoupon.discountUsd = data.discountUsd;
              takeQuote(data, sig);
            } else {
              appliedCoupon = null;
              var cm = document.getElementById('coCouponMsg');
              if (cm) { cm.className = 'co-coupon-msg no'; cm.textContent = (data && data.error) || ('Code "' + code + '" no longer applies to this cart.'); }
            }
            renderTotals(); renderTierBanner();
          }, function () {});
        }, 300);
      }
      function render() {
        recheckCoupon();
        renderItems(); renderTotals(); updateResell();
        renderTierBanner(); renderBundleNudge(); renderCrossSell();
        if (typeof payMethod !== 'undefined' && payMethod === 'robux') renderRobuxPanel();
      }

      function updateResell() {
        var wrap = document.getElementById('coResellWrap');
        if (wrap) wrap.hidden = !cart.some(function (i) { return i.licence === 'resell'; });
      }

      var crossSellRaw = null;
      var crossSellCartKey = null;
      var coUid = '';
      var OFFERS_KEY = 'coldd_offers_v1';
      function stripCartId(i) { return i.crossSellSlug || i.id.replace(/--addons$/, '').replace(/--resell$/, '').replace(/--bundle$/, '').replace(/--crosssell$/, ''); }
      function cartIsAllResell() { return cart.length > 0 && cart.every(function (i) { return i.licence === 'resell'; }); }
      function resellUsdOf(p) { return p.resellPrice != null ? p.resellPrice : Math.round((p.priceNum || 0) * 3); }
      function crossSellPicks() {
        if (!crossSellRaw || !crossSellRaw.length) return [];
        var allResell = cartIsAllResell();
        var cartIds = {}; cart.forEach(function (i) { cartIds[stripCartId(i)] = true; });
        var cat = window.__CATALOG || [];
        return crossSellRaw.map(function (r) {
          var p = cat.filter(function (x) { return x.id === r.product_slug; })[0];
          if (!p || cartIds[p.id]) return null;
          if (allResell) {
            if (!p.resell) return null;
            var rp = resellUsdOf(p);
            return { id: p.id, title: p.title, image: p.image, cat: p.cat || '', list: rp, deal: rp, resell: true };
          }
          var list = Number(r.list_price_usd);
          var deal = Number(r.deal_price_usd);
          return { id: p.id, title: p.title, image: p.image, cat: p.cat || '',
                   list: isFinite(list) ? list : p.priceNum,
                   deal: isFinite(deal) && deal > 0 ? deal : p.priceNum,
                   anchor: !!r.is_anchor };
        }).filter(Boolean);
      }
      function dealPctOf(x) { return x.list > 0 ? Math.max(1, Math.round((1 - x.deal / x.list) * 100)) : 0; }
      function renderCrossSell() {
        if (!window.coldSupabase) return;
        var slugs = Array.from(new Set(cart.filter(function (i) { return !i.crossSellSlug && !i.addonOnly; }).map(stripCartId))).sort();
        if (!slugs.length) { crossSellRaw = []; crossSellCartKey = null; paintCrossSell(); return; }
        var key = slugs.join(',') + '|' + coUid;
        if (key === crossSellCartKey) { paintCrossSell(); return; }
        crossSellCartKey = key;
        var stored = null;
        try {
          var se = (JSON.parse(localStorage.getItem(OFFERS_KEY) || '{}') || {})[key];
          if (se && Array.isArray(se.r) && Date.now() - se.t < 600000) stored = se.r.map(function (a) { return { product_slug: a[0], list_price_usd: a[1], deal_price_usd: a[2], is_anchor: !!a[3] }; });
        } catch (_) {}
        if (stored) { crossSellRaw = stored; paintCrossSell(); return; }
        window.coldSupabase.rpc('get_checkout_offers', { p_slugs: slugs, p_limit: 8, p_interest: (window.__interest ? window.__interest.get() : {}) }).then(function (res) {
          if (key !== crossSellCartKey) return;
          var rows = (res && res.data) || [];
          crossSellRaw = rows;
          if (res && !res.error) {
            try {
              var all = JSON.parse(localStorage.getItem(OFFERS_KEY) || '{}') || {};
              all[key] = { t: Date.now(), r: rows.map(function (x) { return [x.product_slug, x.list_price_usd, x.deal_price_usd, x.is_anchor ? 1 : 0]; }) };
              Object.keys(all).sort(function (a, b) { return all[b].t - all[a].t; }).slice(8).forEach(function (k) { delete all[k]; });
              localStorage.setItem(OFFERS_KEY, JSON.stringify(all));
            } catch (_) {}
          }
          paintCrossSell();
        }).catch(function () { if (key === crossSellCartKey) { crossSellRaw = []; paintCrossSell(); } });
      }
      function offerPriceHtml(x, cls) {
        var rbx = robuxPricing(), pct = dealPctOf(x), was, now;
        var keep = window.__saleLineKeep({ id: x.id + (x.resell ? '--resell' : '--crosssell'), licence: x.resell ? 'resell' : 'standard', price: x.deal });
        if (rbx) {
          was = catalogRobuxPrice(x.id, x.resell ? 'resell' : 'standard');
          if (was == null) was = Math.round(x.list * ROBUX_PER_USD_FALLBACK);
          now = Math.round((!x.resell && x.deal < x.list - 0.005 ? Math.round(was * (1 - pct / 100)) : was) * keep);
        } else {
          was = x.list;
          now = Math.round(x.deal * keep * 100) / 100;
        }
        if (keep < 1) {
          var p = catForCartItem(x.id);
          var full = x.resell || !p ? 0 : Number(rbx ? window.__rbxWas(x.id) : p.was) || 0;
          if (full > was) was = full;
          pct = Math.round((1 - now / was) * 100);
        }
        var fmt = function (n) { return rbx ? 'R$ ' + Math.round(n).toLocaleString('en-US') : fiatMoney(n); };
        var cut = now < was - 0.005;
        return (cut ? '<span class="' + cls + '-was">' + fmt(was) + '</span>' : '') + fmt(now) +
          (x.resell ? '<span class="' + cls + '-off">Resell licence</span>' : cut ? '<span class="' + cls + '-off">' + pct + '% off</span>' : '');
      }
      function crossSellRowHtml(x) {
        var priceHtml = offerPriceHtml(x, 'co-cross');
        return '<div class="co-cross-row' + (x.anchor && !x.resell && x.deal < x.list - 0.005 ? ' is-anchor' : '') + '" data-slug="' + esc(x.id) + '">' +
          '<span class="co-cross-thumb" style="background-image:url(\'' + x.image + '\')"></span>' +
          '<div class="co-cross-info"><div class="co-cross-title">' + esc(x.title) + '</div>' +
          '<div class="co-cross-price">' + priceHtml + '</div></div>' +
          '<button class="btn btn-tinted co-cross-add" type="button">Add</button>' +
          '</div>';
      }
      function paintCrossSell() {
        var box = document.getElementById('coCrossSell');
        if (!box) return;
        var picks = crossSellPicks();
        if (!picks.length) { box.hidden = true; box.innerHTML = ''; return; }
        box.hidden = false;
        box.innerHTML = '<div class="co-cross-head">' + (picks[0] && picks[0].resell ? 'Add another resell licence' : 'Add to your order') + '</div>' +
          picks.slice(0, 3).map(function (x) { return crossSellRowHtml(x); }).join('');
      }
      function addCrossSell(slug) {
        var x = crossSellPicks().filter(function (p) { return p.id === slug; })[0];
        if (!x) return;
        if (x.resell) {
          cart.push({ id: x.id + '--resell', crossSellSlug: x.id, title: x.title, price: x.deal, image: x.image, tag: x.cat, licence: 'resell', qty: 1 });
        } else {
          cart.push({ id: x.id + '--crosssell', crossSellSlug: x.id, title: x.title, price: x.deal, image: x.image, tag: x.cat, licence: 'standard', qty: 1 });
        }
        save(cart);
        render();
      }
      if (document.getElementById('coCrossSell')) {
        document.getElementById('coCrossSell').addEventListener('click', function (e) {
          var row = e.target.closest('.co-cross-row'); if (!row) return;
          addCrossSell(row.getAttribute('data-slug'));
        });
      }

      var loggedIn = false;
      var g = document.getElementById('coGuest'), u = document.getElementById('coUser');
      function applySessionUI() {
        if (g) g.hidden = loggedIn;
        if (u) u.hidden = !loggedIn;
        updateGiftSignInGate();
        var cryptoGuestBlockEl = document.getElementById('coCryptoGuestBlock');
        if (cryptoGuestBlockEl) cryptoGuestBlockEl.hidden = payMethod !== 'crypto' || loggedIn;
      }
      function refreshSession() {
        if (!window.coldSupabase) { loggedIn = false; applySessionUI(); return; }
        window.coldSupabase.auth.getSession().then(function (res) {
          var session = res && res.data ? res.data.session : null;
          loggedIn = !!session;
          applySessionUI();
          var nuid = session && session.user ? session.user.id : '';
          if (nuid !== coUid) { coUid = nuid; renderCrossSell(); }
          var canceledCreditId=new URLSearchParams(location.search).get('credit_cancel_order');
          if(loggedIn&&canceledCreditId&&!creditCancelStarted){creditCancelStarted=true;window.coldAuth.invokeFn('cancel-credit-checkout',{orderId:canceledCreditId}).then(function(){var url=new URL(location.href);url.searchParams.delete('credit_cancel_order');history.replaceState(null,'',url.pathname+url.search);return window.coldAuth.invokeFn('get-store-credit',{});}).then(function(data){coCreditWallet=data.credit;renderTotals();if(msg){msg.className='co-msg show';msg.textContent='Checkout canceled. Your reserved store credit has been returned.';}}).catch(function(err){if(msg){msg.className='co-msg err show';msg.textContent=err.message;}});}
          if(loggedIn&&window.coldAuth)window.coldAuth.invokeFn('get-store-credit',{}).then(function(data){coCreditWallet=data.credit;var autoCredit=document.getElementById('coUseCredit');if(autoCredit)autoCredit.checked=(Number(coCreditWallet.usd||0)>0||Number(coCreditWallet.robux||0)>0);renderTotals();}).catch(function(){coCreditWallet=null;var el=document.getElementById('coCreditAvailable');if(el)el.textContent='Could not load store credit. Reload to try again.';});
          else{coCreditWallet={usd:0,robux:0};renderTotals();}
        }).catch(function () { loggedIn = false; applySessionUI(); });
      }
      refreshSession();
      if (window.coldSupabase) window.coldSupabase.auth.onAuthStateChange(function () { refreshSession(); });

      var coSigninBtn = document.getElementById('coSigninBtn');
      if (coSigninBtn) coSigninBtn.addEventListener('click', function () { location.href = '/signin'; });

      var giftToggle = document.getElementById('coGiftToggle'), giftBlock = document.getElementById('coGiftBlock');
      var giftInput = document.getElementById('coGiftInput'), giftVerifyBtn = document.getElementById('coGiftVerify');
      var giftMsg = document.getElementById('coGiftMsg'), giftSignedOutHint = document.getElementById('coGiftSignedOutHint');
      var giftLookupRow = document.getElementById('coGiftLookupRow');
      var giftRecipientUserId = null, giftRecipientName = null;
      function updateGiftSignInGate() {
        if (giftSignedOutHint) giftSignedOutHint.hidden = loggedIn;
        if (giftLookupRow) giftLookupRow.hidden = !loggedIn;
      }
      function clearGiftRecipient() {
        giftRecipientUserId = null; giftRecipientName = null;
        if (giftMsg) { giftMsg.className = 'co-coupon-msg'; giftMsg.textContent = ''; }
      }
      if (giftToggle) giftToggle.addEventListener('change', function () {
        if (giftBlock) giftBlock.hidden = !giftToggle.checked;
        if (!giftToggle.checked) { clearGiftRecipient(); if (giftInput) giftInput.value = ''; }
        updateGiftSignInGate();
      });
      if (giftVerifyBtn) giftVerifyBtn.addEventListener('click', function () {
        var q = (giftInput && giftInput.value || '').trim();
        clearGiftRecipient();
        if (!q) { if (giftMsg) { giftMsg.className = 'co-coupon-msg no'; giftMsg.textContent = 'Enter their email.'; } return; }
        if (!window.coldAuth) return;
        giftVerifyBtn.disabled = true;
        window.coldAuth.invokeFn('lookup-gift-recipient', { query: q }).then(function (data) {
          giftVerifyBtn.disabled = false;
          if (data && data.found) {
            giftRecipientUserId = data.userId;
            giftRecipientName = data.displayName;
            if (giftMsg) { giftMsg.className = 'co-coupon-msg ok'; giftMsg.textContent = 'Gifting to ' + data.displayName + '.'; }
          } else if (giftMsg) {
            giftMsg.className = 'co-coupon-msg no'; giftMsg.textContent = 'No coldd account found with that email.';
          }
        }).catch(function (err) {
          giftVerifyBtn.disabled = false;
          if (giftMsg) { giftMsg.className = 'co-coupon-msg no'; giftMsg.textContent = (err && err.message) || 'Could not look that up. Please try again.'; }
        });
      });
      if (giftInput) giftInput.addEventListener('input', function () { if (giftRecipientUserId) clearGiftRecipient(); });

      var couponInput = document.getElementById('coCouponInput'), couponApplyBtn = document.getElementById('coCouponApply'), couponMsg = document.getElementById('coCouponMsg');
      if (couponApplyBtn) couponApplyBtn.addEventListener('click', function () {
        var code = (couponInput && couponInput.value || '').trim().toUpperCase();
        if (!code || !cart.length || !window.coldSupabase) return;
        couponApplyBtn.disabled = true;
        var askedCart = couponSig(), askedDeal = quoteSig();
        window.coldSupabase.functions.invoke('validate-coupon', { body: couponBody({ code: code }) })
          .then(couponReply)
          .then(function (data) {
            couponApplyBtn.disabled = false;
            if (!data || !data.ok) {
              appliedCoupon = null;
              if (couponMsg) { couponMsg.className = 'co-coupon-msg no'; couponMsg.textContent = (data && data.error) || 'That code is invalid or no longer active.'; }
            } else {
              appliedCoupon = { code: data.code, discountUsd: data.discountUsd };
              couponCartSig = askedCart;
              takeQuote(data, askedDeal + data.code);
              if (couponMsg) { couponMsg.className = 'co-coupon-msg ok'; couponMsg.textContent = data.note ? ('Code "' + data.code + '" applied. ' + data.note) : ('Code "' + data.code + '" applied!'); }
            }
            renderTotals();
          })
          .catch(function () {
            couponApplyBtn.disabled = false;
            appliedCoupon = null;
            if (couponMsg) { couponMsg.className = 'co-coupon-msg no'; couponMsg.textContent = 'Could not check that code. Please try again.'; }
            renderTotals();
          });
      });

      var coMktToggle = document.getElementById('coMkt');
      if (coMktToggle) coMktToggle.addEventListener('change', renderTotals);

      var robuxOrderId = null;
      var robuxOrderItems = null;
      var robuxOrderSignature = null;
      var robuxOrderGamePassId = null;
      var robuxOrderPriceRobux = null;
      var robuxLinkedName = '';
      function robuxItemsSignature(items) {
        return JSON.stringify(items.map(function (i) { return [i.slug, i.qty, i.licence]; }).sort());
      }
      function renderRobuxPanel() {
        var resellBlock = document.getElementById('coRobuxResellBlock');
        var linkBlock = document.getElementById('coRobuxLinkBlock');
        var buyBlock = document.getElementById('coRobuxBuyBlock');
        if (!resellBlock || !linkBlock || !buyBlock) return;

        var robuxCartItems = cart;
        var robuxItems = cartToItems();
        resellBlock.hidden = true;
        linkBlock.hidden = true;
        buyBlock.hidden = true;
        if (!robuxItems.length || !window.coldAuth) return;

        var signature = robuxItemsSignature(robuxItems);
        if (robuxOrderSignature && robuxOrderSignature !== signature) {
          robuxOrderId = null;
          robuxOrderItems = null;
          robuxOrderSignature = null;
          robuxOrderGamePassId = null;
          robuxOrderPriceRobux = null;
        }

        window.coldAuth.robloxLinkStatus().then(function (res) {
          robuxLinkedAt = res && res.linked ? Date.now() : 0;
          if (res && res.robloxUsername) robuxLinkedName = String(res.robloxUsername);
          if ((!res || !res.linked) && !robuxCreditPaysAll()) {
            linkBlock.hidden = false;
            updateRobuxLinkCopy(false);
            return;
          }
          buyBlock.hidden = false;
        }).catch(function () { linkBlock.hidden = false; updateRobuxLinkCopy(false); });
      }
      function updateRobuxLinkCopy(needsRelink) {
        var hint = document.getElementById('coRobuxLinkHint');
        var btn = document.getElementById('coRobuxLinkBtn');
        if (hint) {
          hint.textContent = needsRelink
            ? "Robux checkout needs permission to check your Roblox inventory, which your current link doesn't have. Re-link your account to grant it. You'll sign in on roblox.com and come straight back here."
            : "Link your Roblox account to pay with Robux; we verify your purchase against the Roblox account you link. You'll sign in on roblox.com and come straight back here; if you're signed out of Roblox it will ask you to log in first.";
        }
        if (btn) btn.textContent = needsRelink ? 'Re-link Roblox account' : 'Continue to Roblox';
      }
      var robuxLinkBtn = document.getElementById('coRobuxLinkBtn');
      if (robuxLinkBtn) robuxLinkBtn.addEventListener('click', function () {
        if (window.coldAuth) window.coldAuth.signInRoblox('/checkout?method=robux');
      });

      var robuxModalOverlay = document.getElementById('robuxModalOverlay');
      var robuxModalClose = document.getElementById('robuxModalClose');
      var robuxModalSteps = document.getElementById('robuxModalSteps');
      var robuxModalTotal = document.getElementById('robuxModalTotal');
      var robuxModalBuyBtn = document.getElementById('robuxModalBuyBtn');
      var robuxModalConfirmBtn = document.getElementById('robuxModalConfirmBtn');
      var robuxModalWaiting = document.getElementById('robuxModalWaiting');
      var robuxModalStatusText = document.getElementById('robuxModalStatusText');
      var robuxModalHint = document.getElementById('robuxModalHint');
      var robuxModalCancelWait = document.getElementById('robuxModalCancelWait');
      var robuxModalDone = document.getElementById('robuxModalDone');
      var robuxModalDoneMsg = document.getElementById('robuxModalDoneMsg');
      var robuxModalRetryBtn = document.getElementById('robuxModalRetryBtn');

      var robuxPollTimer = null;
      var robuxPollDeadline = 0;
      var ROBUX_POLL_INTERVAL_MS = 5000;
      var ROBUX_POLL_TIMEOUT_MS = 6 * 60 * 1000;

      function updateRobuxModalBuyLink() {
        if (robuxModalTotal) robuxModalTotal.textContent = robuxOrderPriceRobux != null ? 'R$ ' + robuxOrderPriceRobux.toLocaleString('en-US') : ' - ';
        if (robuxModalBuyBtn) {
          if (robuxOrderGamePassId) {
            robuxModalBuyBtn.href = 'https://www.roblox.com/game-pass/' + robuxOrderGamePassId + '/';
            robuxModalBuyBtn.setAttribute('aria-disabled', 'false');
          } else {
            robuxModalBuyBtn.href = '#';
            robuxModalBuyBtn.setAttribute('aria-disabled', 'true');
          }
        }
      }
      function showRobuxModalPane(pane) {
        if (robuxModalSteps) robuxModalSteps.hidden = pane !== 'steps';
        if (robuxModalWaiting) robuxModalWaiting.hidden = pane !== 'waiting';
        if (robuxModalDone) robuxModalDone.hidden = pane !== 'done';
        if (robuxShirtPane) robuxShirtPane.hidden = pane !== 'shirt';
      }
      function stopRobuxPolling() {
        if (robuxPollTimer) { clearTimeout(robuxPollTimer); robuxPollTimer = null; }
      }
      function openRobuxModal() {
        if (!robuxModalOverlay) return;
        updateRobuxModalBuyLink();
        if (shirtLeft() > 0) shirtPaint('held'); else showRobuxModalPane('steps');
        robuxModalOverlay.hidden = false;
      }
      function closeRobuxModal() {
        if (!robuxModalOverlay) return;
        stopRobuxPolling();
        shirtStopTimers();
        robuxModalOverlay.hidden = true;
      }
      if (robuxModalClose) robuxModalClose.addEventListener('click', closeRobuxModal);
      if (robuxModalOverlay) robuxModalOverlay.addEventListener('click', function (e) {
        if (e.target === robuxModalOverlay) closeRobuxModal();
      });
      if (robuxModalCancelWait) robuxModalCancelWait.addEventListener('click', function () {
        stopRobuxPolling();
        showRobuxModalPane('steps');
      });
      if (robuxModalRetryBtn) robuxModalRetryBtn.addEventListener('click', function () {
        showRobuxModalPane('steps');
      });

      function finishRobuxWait(success, message, code, mistake) {
        showRobuxModalPane('done');
        if (robuxModalDoneMsg) {
          robuxModalDoneMsg.className = 'robux-modal-msg' + (success ? '' : ' err');
          var dc = '<a href="https://discord.gg/coldd" target="_blank" rel="noopener">Contact us on Discord</a>';
          if (success) robuxModalDoneMsg.textContent = message;
          else if (mistake === 'mismatch') robuxModalDoneMsg.innerHTML = esc(message) + ' ' + dc + ' with the reference below and we\'ll sort it out.';
          else if (mistake === 'expired') robuxModalDoneMsg.textContent = message;
          else robuxModalDoneMsg.innerHTML = withSupportLine(message);
        }
        var helpNote = document.querySelector('#robuxModalOverlay .robux-modal-help-contact');
        if (helpNote) helpNote.hidden = mistake === 'mismatch';
        var refEl = document.getElementById('robuxModalRef');
        if (refEl) {
          if (!success && code) {
            refEl.hidden = false;
            refEl.innerHTML = 'Reference <strong>' + esc(code) + '</strong>: quote this if you contact support.';
          } else {
            refEl.hidden = true;
            refEl.innerHTML = '';
          }
        }
      }
      function scheduleRobuxPoll() {
        if (Date.now() >= robuxPollDeadline) {
          var tcode = logRobuxFail('Robux verify timed out client-side after ' + Math.round(ROBUX_POLL_TIMEOUT_MS / 1000) + 's', { orderId: robuxOrderId, phase: 'poll_timeout' });
          finishRobuxWait(false, "We haven't been able to confirm your purchase yet. If you did complete the Roblox purchase, your payment is safe. Send us the reference below and we'll finish your order by hand. If you didn't get that far, you can try again.", tcode);
          return;
        }
        robuxPollTimer = setTimeout(pollRobuxOrder, ROBUX_POLL_INTERVAL_MS);
      }
      function pollRobuxOrder() {
        if (!robuxOrderId || !window.coldAuth) return;
        window.coldAuth.invokeFn('verify-robux-order', { orderId: robuxOrderId }).then(function (data) {
          if (data.verified) {
            stopRobuxPolling();
            var paidOrderId = robuxOrderId;
            robuxOrderId = null; robuxOrderItems = null; robuxOrderSignature = null; robuxOrderGamePassId = null; robuxOrderPriceRobux = null;
            location.href = '/success?order_id=' + encodeURIComponent(paidOrderId);
            return;
          }
          if (data.code === 'PASS_SWITCHED') {
            robuxOrderGamePassId = data.gamePassId;
            robuxOrderPriceRobux = data.priceRobux;
            updateRobuxModalBuyLink();
            if (robuxModalStatusText) robuxModalStatusText.textContent = 'You already owned that gamepass, so we switched you to a new one.';
            if (robuxModalHint) robuxModalHint.textContent = "Buy the updated gamepass linked above, then we'll keep checking automatically.";
            scheduleRobuxPoll();
            return;
          }
          if (data.code === 'LEASE_EXPIRED') {
            stopRobuxPolling();
            var lcode = logRobuxFail('Robux order lease expired before verify', { orderId: robuxOrderId, phase: 'lease_expired' });
            robuxOrderId = null; robuxOrderItems = null; robuxOrderSignature = null; robuxOrderGamePassId = null; robuxOrderPriceRobux = null;
            finishRobuxWait(false, data.message || "This order's payment window ended. If you haven't paid yet, start the order again.", lcode, 'expired');
            return;
          }
          if (data.code === 'PAYMENT_MISMATCH') {
            stopRobuxPolling();
            var mcode = logRobuxFail('Robux purchase did not match the order', { orderId: robuxOrderId, phase: 'payment_mismatch' });
            finishRobuxWait(false, data.message || "Your Roblox purchase didn't match this order's price, so we couldn't complete it.", mcode, 'mismatch');
            return;
          }
          if (robuxModalStatusText) robuxModalStatusText.textContent = 'Still checking…';
          scheduleRobuxPoll();
        }).catch(function (err) {
          stopRobuxPolling();
          finishRobuxWait(false, (err && err.message) || 'Could not check your purchase. Please try again.', err && err.errCode);
        });
      }
      if (robuxModalConfirmBtn) robuxModalConfirmBtn.addEventListener('click', function () {
        showRobuxModalPane('waiting');
        if (robuxModalStatusText) robuxModalStatusText.textContent = 'Checking for your purchase…';
        if (robuxModalHint) robuxModalHint.textContent = "This can take a minute or two. We're checking automatically, you don't need to do anything else.";
        robuxPollDeadline = Date.now() + ROBUX_POLL_TIMEOUT_MS;
        pollRobuxOrder();
      });

      var robuxShirtPane = document.getElementById('robuxModalShirt');
      var robuxShirtSwitch = document.getElementById('robuxShirtSwitch');
      var shirtHold = null, shirtTimer = null, shirtPollTimer = null, shirtPollDeadline = 0, shirtTaking = false, shirtChecking = false;
      var SHIRT_HOLD_S = 300;
      var SHIRT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M8.6 3.2 4.3 5.1 2.4 9.4l3.2 1.5 1-1.2V20.8h10.8V9.7l1 1.2 3.2-1.5-1.9-4.3-4.3-1.9c-.5 1.6-1.9 2.6-3.4 2.6s-2.9-1-3.4-2.6Z"/></svg>';
      function shirtClock(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
      function shirtLeftOf(iso) { return iso ? Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 1000)) : 0; }
      function shirtLeft() { return shirtHold && shirtHold.orderId === robuxOrderId ? shirtLeftOf(shirtHold.until) : 0; }
      function shirtStopTimers() {
        if (shirtTimer) { clearInterval(shirtTimer); shirtTimer = null; }
        if (shirtPollTimer) { clearTimeout(shirtPollTimer); shirtPollTimer = null; }
        shirtChecking = false;
      }
      function shirtPaint(state, extra) {
        if (!robuxShirtPane) return;
        extra = extra || {};
        shirtStopTimers();
        var at = robuxLinkedName ? '<strong>@' + esc(robuxLinkedName) + '</strong>' : '<strong>your linked Roblox account</strong>';
        var priceNum = Number((shirtHold && shirtHold.orderId === robuxOrderId && shirtHold.price) || robuxOrderPriceRobux || 0);
        var price = 'R$ ' + priceNum.toLocaleString('en-US');
        var url = (shirtHold && shirtHold.url) || extra.url || '#';
        var back = '<button class="cdx-switch" type="button" data-shirt="pass">Use the gamepass instead</button>';
        function hold(kind, label, left) {
          return '<div class="cdx-hold' + (kind ? ' is-' + kind : '') + '"><div class="cdx-hold-row"><span class="cdx-hold-l">' + label + '</span>' +
            '<span class="cdx-hold-t" id="cdxClock">' + shirtClock(left) + '</span></div>' +
            '<div class="cdx-hold-bar"><i id="cdxBar" style="width:' + (Math.min(left, SHIRT_HOLD_S) / SHIRT_HOLD_S * 100).toFixed(1) + '%"></i></div></div>';
        }
        var h = '<h2>Pay with a shirt</h2>', left = 0, until = null;
        if (state === 'prep') {
          h += '<div class="cdx-prep"><span class="cb-spin"></span><h3>Getting your shirt ready</h3><p>We\'re setting its price to <strong>' + price + '</strong> on Roblox. This takes a few seconds.</p></div>' + back;
        } else if (state === 'busy') {
          until = extra.until; left = shirtLeftOf(until);
          h += hold('busy', 'Another buyer is using the shirt', left) +
            '<p class="cdx-note">One buyer at a time. When it frees up, we hold it for you straight away.</p>' +
            '<div class="robux-modal-actions"><button class="btn btn-ghost" type="button" data-shirt="pass">Use the gamepass</button>' +
            '<button class="btn btn-primary" type="button" disabled id="cdxWaitBtn">Free in ' + shirtClock(left) + '</button></div>';
        } else if (state === 'ended') {
          h += hold('ended', 'Your hold ended', 0) +
            '<p class="cdx-note">The shirt is free for other buyers again. Already bought it on ' + at + '? Click <strong>I\'ve bought it</strong> and we\'ll still find it.</p>' +
            '<div class="robux-modal-actions"><button class="btn btn-ghost" type="button" data-shirt="hold">Hold it again</button><button class="btn btn-primary" type="button" data-shirt="bought">I\'ve bought it</button></div>' + back;
        } else if (state === 'checking') {
          h = '<div class="cdx-prep"><span class="cb-spin"></span><h3>Checking for your shirt purchase</h3><p>Looking for a purchase from ' + at + '. This can take a minute or two.</p>' +
            '<p class="robux-modal-warn">Keep this page open or your order could fail.</p><button class="btn btn-ghost" type="button" data-shirt="cancel">Cancel and go back</button></div>';
        } else if (state === 'wrong') {
          var ref = '#' + String(robuxOrderId || '').slice(0, 8).toUpperCase();
          h += '<div class="cdx-err"><b>No purchase from ' + (robuxLinkedName ? '@' + esc(robuxLinkedName) : 'your linked account') + '</b><span>The shirt was bought by ' + (extra.other ? '<strong>@' + esc(extra.other) + '</strong>' : 'another account') + ' during your hold, not by your linked account.</span></div>' +
            '<p class="cdx-note">If that was you on another account, contact us on Discord with your order reference <strong>' + esc(ref) + '</strong> and we\'ll sort it out.</p>' +
            '<div class="robux-modal-actions"><a class="btn btn-ghost" href="https://discord.gg/coldd" target="_blank" rel="noopener">Contact us on Discord</a><button class="btn btn-primary" type="button" data-shirt="hold">Hold it again</button></div>';
        } else if (state === 'owned') {
          h += '<div class="cdx-err"><b>' + (robuxLinkedName ? '@' + esc(robuxLinkedName) : 'Your account') + ' already owns the shirt</b><span>Roblox sells it once per account. Delete it from your Roblox inventory, then try again.</span></div>' +
            '<div class="robux-modal-actions"><button class="btn btn-ghost" type="button" data-shirt="pass">Use the gamepass</button><button class="btn btn-primary" type="button" data-shirt="hold">Try again</button></div>';
        } else if (state === 'error') {
          h += '<div class="cdx-err"><b>We couldn\'t set up the shirt</b><span>' + esc(extra.message || 'Roblox didn\'t take the new price just now. Nothing was charged.') + ' Try again in a minute, or use the gamepass.</span></div>' +
            '<div class="robux-modal-actions"><button class="btn btn-ghost" type="button" data-shirt="pass">Use the gamepass</button><button class="btn btn-primary" type="button" data-shirt="hold">Try again</button></div>';
        } else {
          until = shirtHold && shirtHold.until; left = shirtLeft();
          h += '<div class="cdx-shirt"><span class="cdx-shirt-img">' + SHIRT_ICON + '</span><div class="cdx-shirt-txt"><div class="cdx-shirt-name">coldd payments</div><div class="cdx-shirt-sub">Shirt in the coldd group</div></div><div class="cdx-shirt-price">' + price + '</div></div>' +
            '<div class="cdx-acct"><span class="cdx-acct-av">' + esc((robuxLinkedName || '?').charAt(0).toUpperCase()) + '</span><div class="cdx-acct-txt"><span>Buy it on your linked account</span><strong>' + (robuxLinkedName ? '@' + esc(robuxLinkedName) : 'Your linked account') + '</strong></div><span class="cdx-acct-ok">Linked</span></div>' +
            hold('', 'Held for you', left) +
            '<ol class="robux-steps">' +
              '<li><strong>Buy on Roblox</strong> opens the shirt. Buy it on ' + at + ' before the timer ends.</li>' +
              '<li>Come back and click <strong>I\'ve bought it</strong>. We confirm automatically.</li>' +
            '</ol>' +
            '<p class="robux-modal-owned-note">Already own the shirt? Delete it from your Roblox inventory first.</p>' +
            '<div class="robux-modal-actions"><a class="btn btn-ghost" href="' + esc(url) + '" target="_blank" rel="noopener">Buy on Roblox</a>' +
            '<button class="btn btn-primary" type="button" data-shirt="bought">I\'ve bought it</button></div>' + back;
        }
        robuxShirtPane.innerHTML = h;
        showRobuxModalPane('shirt');
        if (state === 'checking') shirtChecking = true;
        if (!(left > 0)) return;
        shirtTimer = setInterval(function () {
          var l = shirtLeftOf(until);
          var c = document.getElementById('cdxClock'), b = document.getElementById('cdxBar'), w = document.getElementById('cdxWaitBtn');
          if (c) c.textContent = shirtClock(l);
          if (b) b.style.width = (Math.min(l, SHIRT_HOLD_S) / SHIRT_HOLD_S * 100).toFixed(1) + '%';
          if (w) w.textContent = 'Free in ' + shirtClock(l);
          if (l <= 0) {
            clearInterval(shirtTimer); shirtTimer = null;
            if (state === 'busy') shirtTakeHold(); else shirtPaint('ended');
          }
        }, 1000);
      }
      function shirtPaidRedirect() {
        shirtStopTimers();
        stopRobuxPolling();
        var paidOrderId = robuxOrderId;
        robuxOrderId = null; robuxOrderItems = null; robuxOrderSignature = null; robuxOrderGamePassId = null; robuxOrderPriceRobux = null; shirtHold = null;
        location.href = '/success?order_id=' + encodeURIComponent(paidOrderId);
      }
      function shirtTakeHold() {
        if (!robuxOrderId || !window.coldAuth || shirtTaking) return;
        shirtTaking = true;
        var forOrder = robuxOrderId;
        shirtPaint('prep');
        window.coldAuth.invokeFn('verify-robux-order', { action: 'shirt_hold', orderId: forOrder }).then(function (d) {
          shirtTaking = false;
          if (forOrder !== robuxOrderId) return;
          if (d.paid) { shirtPaidRedirect(); return; }
          if (d.owned) { shirtPaint('owned', { url: d.url }); return; }
          if (d.busy) { shirtPaint('busy', { until: d.until }); return; }
          if (d.held) {
            shirtHold = { orderId: forOrder, until: d.until, price: d.priceRobux, url: d.url };
            shirtPaint('held');
            return;
          }
          shirtPaint('error', { message: d.error });
        }).catch(function (err) {
          shirtTaking = false;
          if (forOrder !== robuxOrderId) return;
          shirtPaint('error', { message: err && err.message });
        });
      }
      function shirtPoll() {
        if (!robuxOrderId || !window.coldAuth || !shirtChecking) return;
        window.coldAuth.invokeFn('verify-robux-order', { orderId: robuxOrderId }).then(function (d) {
          if (!shirtChecking) return;
          if (d.verified) { shirtPaidRedirect(); return; }
          if (d.code === 'SHIRT_WRONG_ACCOUNT') { shirtPaint('wrong', { other: d.otherName }); return; }
          if (d.code === 'PAYMENT_MISMATCH') {
            shirtStopTimers();
            var mcode = logRobuxFail('Robux shirt purchase did not match the order', { orderId: robuxOrderId, phase: 'payment_mismatch' });
            finishRobuxWait(false, d.message || "Your Roblox purchase didn't match this order's price, so we couldn't complete it.", mcode, 'mismatch');
            return;
          }
          if (d.code === 'LEASE_EXPIRED') {
            shirtStopTimers();
            var lcode = logRobuxFail('Robux order lease expired before verify', { orderId: robuxOrderId, phase: 'lease_expired' });
            robuxOrderId = null; robuxOrderItems = null; robuxOrderSignature = null; robuxOrderGamePassId = null; robuxOrderPriceRobux = null; shirtHold = null;
            finishRobuxWait(false, d.message || "This order's payment window ended. If you haven't paid yet, start the order again.", lcode, 'expired');
            return;
          }
          if (Date.now() >= shirtPollDeadline) {
            shirtStopTimers();
            var tcode = logRobuxFail('Robux shirt verify timed out client-side', { orderId: robuxOrderId, phase: 'shirt_poll_timeout' });
            finishRobuxWait(false, "We haven't been able to confirm your shirt purchase yet. If you did buy it, your payment is safe. Send us the reference below and we'll finish your order by hand.", tcode);
            return;
          }
          shirtPollTimer = setTimeout(shirtPoll, ROBUX_POLL_INTERVAL_MS);
        }).catch(function (err) {
          if (!shirtChecking) return;
          shirtStopTimers();
          finishRobuxWait(false, (err && err.message) || 'Could not check your purchase. Please try again.', err && err.errCode);
        });
      }
      function shirtBack() {
        shirtStopTimers();
        if (shirtHold && shirtHold.orderId === robuxOrderId && shirtLeft() > 0 && window.coldAuth) {
          window.coldAuth.invokeFn('verify-robux-order', { action: 'shirt_release', orderId: robuxOrderId }).catch(function () {});
        }
        shirtHold = null;
        showRobuxModalPane('steps');
      }
      if (robuxShirtSwitch) robuxShirtSwitch.addEventListener('click', function () {
        if (shirtLeft() > 0) shirtPaint('held'); else shirtTakeHold();
      });
      if (robuxShirtPane) robuxShirtPane.addEventListener('click', function (e) {
        var b = e.target.closest('[data-shirt]');
        if (!b || b.disabled) return;
        var act = b.getAttribute('data-shirt');
        if (act === 'pass') shirtBack();
        else if (act === 'hold') shirtTakeHold();
        else if (act === 'bought') { shirtPaint('checking'); shirtPollDeadline = Date.now() + ROBUX_POLL_TIMEOUT_MS; shirtPoll(); }
        else if (act === 'cancel') { if (shirtLeft() > 0) shirtPaint('held'); else shirtPaint('ended'); }
      });

      var creditToggle=document.getElementById('coUseCredit'),creditAmount=document.getElementById('coCreditAmount');
      if(creditToggle)creditToggle.addEventListener('change',function(){renderTotals();if(payMethod==='robux')renderRobuxPanel();});if(creditAmount)creditAmount.addEventListener('input',renderTotals);
      var payMethod = 'stripe';
      var selectedPaymentMethodType = '';
      var payMethodsWrap = document.getElementById('coPayMethods');
      function setPayMethod(key) {
        selectedPaymentMethodType = '';
        var btns = payMethodsWrap ? payMethodsWrap.querySelectorAll('.co-pay-btn') : [];
        var picked = null;
        btns.forEach(function (b) {
          var isMatch = b.getAttribute('data-key') === key;
          b.classList.toggle('active', isMatch);
          if (isMatch) picked = b;
        });
        var method = picked ? picked.getAttribute('data-method') : 'stripe';
        if((method==='robux')!==(payMethod==='robux')){var creditInput=document.getElementById('coCreditAmount');if(creditInput)creditInput.value='';}
        var creditWrap=document.getElementById('coCreditWrap');if(creditWrap){creditWrap.hidden=false;document.getElementById('coUseCredit').checked=!creditWrap.hidden&&!!coCreditWallet&&(Number(coCreditWallet.usd||0)>0||Number(coCreditWallet.robux||0)>0);}
        payMethod = method;
        document.querySelectorAll('.co-pay-panel').forEach(function (p) {
          p.hidden = p.getAttribute('data-method-panel') !== method;
        });
        var cryptoGuestBlockEl = document.getElementById('coCryptoGuestBlock');
        if (cryptoGuestBlockEl) cryptoGuestBlockEl.hidden = method !== 'crypto' || loggedIn;
        var placeBtnEl = document.getElementById('coPlace');
        if (placeBtnEl) {
          if (method === 'stripe' || method === 'paypal' || method === 'robux') {
            placeBtnEl.hidden = false; placeBtnEl.disabled = false;
            placeBtnEl.textContent = 'Place order';
            syncPlaceButtonToCart();
          } else if (method === 'crypto') {
            placeBtnEl.hidden = false; placeBtnEl.disabled = false;
            placeBtnEl.textContent = 'Place order';
            syncPlaceButtonToCart();
          } else {
            placeBtnEl.hidden = false; placeBtnEl.disabled = true;
            placeBtnEl.textContent = 'Unavailable';
          }
        }
        if (method === 'robux') renderRobuxPanel();
        renderItems();
        renderTotals();
        renderTierBanner();
        renderCrossSell();
        document.querySelectorAll('.co-pay-btn').forEach(function (b) {
          b.setAttribute('aria-checked', b.classList.contains('active') ? 'true' : 'false');
        });
      }
      if (payMethodsWrap) payMethodsWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('.co-pay-btn'); if (!btn) return;
        if (btn.classList.contains('co-pay-disabled')) return;
        setPayMethod(btn.getAttribute('data-key'));
      });
      var requestedMethod = new URLSearchParams(location.search).get('method');
      var methodExists = requestedMethod && payMethodsWrap &&
        payMethodsWrap.querySelector('.co-pay-btn[data-key="' + CSS.escape(requestedMethod) + '"]:not(.co-pay-disabled)');
      setPayMethod(methodExists ? requestedMethod : 'stripe');

      (function () {
        var openBtn = document.getElementById('coMoreMethodsBtn');
        var modal = document.getElementById('coMoreMethodsModal');
        var closeBtn = document.getElementById('coMethodsClose');
        var searchInput = document.getElementById('coMethodsSearch');
        var grid = document.getElementById('coMethodsGrid');
        var emptyEl = document.getElementById('coMethodsEmpty');
        if (!openBtn || !modal || !grid) return;
        var tiles = Array.prototype.slice.call(grid.querySelectorAll('.co-method-tile'));

        function openModal() { modal.hidden = false; if (searchInput) { searchInput.value = ''; filterTiles(''); searchInput.focus(); } }
        function closeModal() { modal.hidden = true; }
        function filterTiles(q) {
          q = q.trim().toLowerCase();
          var shown = 0;
          tiles.forEach(function (t) {
            var name = t.getAttribute('aria-label') || t.textContent;
            var hay = (name + ' ' + (t.getAttribute('data-method-country') || '')).toLowerCase();
            var match = !q || hay.indexOf(q) !== -1;
            t.hidden = !match;
            if (match) shown++;
          });
          if (emptyEl) emptyEl.hidden = shown > 0;
        }

        function requiredAgreementsOk() {
          var tos = document.getElementById('coTos');
          var resellWrap = document.getElementById('coResellWrap');
          var resell = document.getElementById('coResell');
          var errEl = document.getElementById('coAgreeErr');
          var missing = [], scrollEl = null;
          if (tos && !tos.checked) { missing.push('accept the Terms of Service'); scrollEl = tos.closest('.co-check'); }
          if (resellWrap && !resellWrap.hidden && resell && !resell.checked) { missing.push('accept the Resell Licence Terms'); scrollEl = scrollEl || resellWrap; }
          if (errEl) errEl.textContent = missing.length ? 'Please ' + missing.join(' and ') + ' before choosing a payment method.' : '';
          if (missing.length && scrollEl && scrollEl.scrollIntoView) scrollEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return !missing.length;
        }
        ['coTos', 'coResell'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.addEventListener('change', function () {
            var errEl = document.getElementById('coAgreeErr');
            if (errEl && errEl.textContent.indexOf('before choosing a payment method') !== -1) requiredAgreementsOk();
          });
        });
        openBtn.addEventListener('click', function () {
          if (coCountrySel && !coCountryValue()) { askForCountry(); return; }
          if (requiredAgreementsOk()) openModal();
        });
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
        if (searchInput) searchInput.addEventListener('input', function () { filterTiles(searchInput.value); });
        grid.addEventListener('click', function (e) {
          var tile = e.target.closest('.co-method-tile'); if (!tile) return;
          setPayMethod('stripe');
          selectedPaymentMethodType = tile.getAttribute('data-method-type') || '';
          closeModal();
          tryPlaceOrder();
        });
      })();

      var placeBtn = document.getElementById('coPlace'), msg = document.getElementById('coMsg'), agreeErr = document.getElementById('coAgreeErr');
      function robuxOffItems() {
        return cart.filter(function (i) { return i.licence === 'resell' || i.id.indexOf('--resell') !== -1 || (window.__robuxOff && window.__robuxOff(i.crossSellSlug || i.id)); });
      }
      function showResellSignupModal(lines) {
        var multi = lines.length > 1;
        var overlay = document.createElement('div');
        overlay.className = 'confirm-overlay';
        var rows = lines.map(function (o, idx) {
          return '<div class="co-rb-item"><span class="co-rb-thumb" data-i="' + idx + '"></span>' +
            '<div class="co-rb-name">' + esc(o.title) + '<small>Resell licence</small></div></div>';
        }).join('');
        overlay.innerHTML =
          '<div class="confirm-modal mkt-popup-modal co-robux-block" role="dialog" aria-modal="true">' +
          '<div class="co-rb-items">' + rows + '</div>' +
          '<h3 class="mkt-popup-title">Create an account to buy ' + (multi ? 'resell licences' : 'a resell licence') + '</h3>' +
          '<p class="mkt-popup-sub">Resell licences are linked to your account, so you need one to check out. It is free and takes a minute, and you will come straight back to this checkout.</p>' +
          '<div class="co-rb-actions">' +
          '<a class="btn btn-primary" href="/signup" id="coRsSignup">Create a free account</a>' +
          '<a class="btn btn-tinted" href="/signin" id="coRsSignin">I already have an account</a>' +
          '</div></div>';
        document.body.appendChild(overlay);
        lines.forEach(function (o, idx) {
          var t = overlay.querySelector('.co-rb-thumb[data-i="' + idx + '"]');
          if (t) t.style.backgroundImage = 'url("' + String(o.image || '') + '")';
        });
        function setReturn() { try { sessionStorage.setItem('coldd_auth_return', JSON.stringify({ path: '/checkout', ts: Date.now() })); } catch (e) {} }
        overlay.querySelector('#coRsSignup').addEventListener('click', setReturn);
        overlay.querySelector('#coRsSignin').addEventListener('click', setReturn);
        function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
        function onKey(e) { if (e.key === 'Escape') close(); }
        document.addEventListener('keydown', onKey);
        overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
      }

      function showRobuxBlockedModal(offs) {
        var multi = offs.length > 1;
        var canDrop = offs.length < cart.length;
        var overlay = document.createElement('div');
        overlay.className = 'confirm-overlay';
        var rows = offs.map(function (o, idx) {
          var isRes = o.licence === 'resell' || o.id.indexOf('--resell') !== -1;
          return '<div class="co-rb-item"><span class="co-rb-thumb" data-i="' + idx + '"></span>' +
            '<div class="co-rb-name">' + esc(o.title) + (isRes ? '<small>Resell licence</small>' : '') + '</div></div>';
        }).join('');
        overlay.innerHTML =
          '<div class="confirm-modal mkt-popup-modal co-robux-block" role="dialog" aria-modal="true">' +
          '<div class="co-rb-items">' + rows + '</div>' +
          '<h3 class="mkt-popup-title">' + (multi ? 'These products cannot be purchased with Robux' : esc(offs[0].title) + ' cannot be purchased with Robux') + '</h3>' +
          '<p class="mkt-popup-sub">Please pay with a different payment method' + (canDrop ? ', or continue with Robux without ' + (multi ? 'these items' : 'this item') + '.' : '.') + '</p>' +
          '<div class="co-rb-actions">' +
          '<button type="button" class="btn btn-primary" id="coRbOther">Use a different payment method</button>' +
          (canDrop ? '<button type="button" class="btn btn-tinted" id="coRbDrop">Continue without ' + (multi ? 'these products' : esc(offs[0].title)) + '</button>' : '') +
          '</div></div>';
        document.body.appendChild(overlay);
        offs.forEach(function (o, idx) {
          var t = overlay.querySelector('.co-rb-thumb[data-i="' + idx + '"]');
          if (t) t.style.backgroundImage = 'url("' + String(o.image || '') + '")';
        });
        function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
        function onKey(e) { if (e.key === 'Escape') close(); }
        document.addEventListener('keydown', onKey);
        overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
        overlay.querySelector('#coRbOther').addEventListener('click', function () {
          close();
          setPayMethod('stripe');
          if (payMethodsWrap && payMethodsWrap.scrollIntoView) payMethodsWrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        var dropBtn = overlay.querySelector('#coRbDrop');
        if (dropBtn) dropBtn.addEventListener('click', function () {
          close();
          var offIds = offs.map(function (o) { return o.id; });
          cart = cart.filter(function (x) { return offIds.indexOf(x.id) < 0; });
          save(cart); render();
          startRobuxOrder();
        });
      }
      var robuxLinkedAt = 0;
      function startRobuxOrder() {
        if (!window.coldAuth) return;
        var veil = window.__coldVeil;
        if (veil) veil.show('Preparing your order…', 45000);
        var linkCheck = robuxLinkedAt && Date.now() - robuxLinkedAt < 600000 ? Promise.resolve({ linked: true }) : window.coldAuth.robloxLinkStatus();
        linkCheck.then(function (res) {
          if (res && res.linked) robuxLinkedAt = Date.now();
          if ((!res || !res.linked) && !robuxCreditPaysAll()) {
            if (veil) veil.hide();
            renderRobuxPanel();
            if (msg) { msg.className = 'co-msg err show'; msg.textContent = 'Link your Roblox account first.'; }
            return;
          }
          var robuxItems = cartToItems();
          var offs = robuxOffItems();
          if (offs.length) { if (veil) veil.hide(); showRobuxBlockedModal(offs); return; }
          if (!robuxItems.length) {
            if (veil) veil.hide();
            var nicode = logRobuxFail('Robux checkout started with no Robux-eligible items in cart', { phase: 'start_no_items' });
            if (msg) { msg.className = 'co-msg err show'; msg.innerHTML = withSupportLine('Your cart has nothing that can be bought with Robux.') + refSuffix({ errCode: nicode }); }
            return;
          }
          var signature = robuxItemsSignature(robuxItems);
          var prevText = placeBtn.textContent;
          placeBtn.setAttribute('data-busy', '1');
          placeBtn.disabled = true; placeBtn.textContent = 'Preparing your order…';
          if (msg) { msg.className = 'co-msg'; msg.textContent = ''; }
          var robuxOrderBody = { items: robuxItems,useStoreCredit:creditApplies('robux') };
          robuxOrderBody.termsAccepted = !!(document.getElementById('coTos') || {}).checked;
          robuxOrderBody.resellTermsAccepted = !((document.getElementById('coResellWrap') || {}).hidden) && !!(document.getElementById('coResell') || {}).checked;
          var creditValue=(document.getElementById('coCreditAmount')||{}).value;if(robuxOrderBody.useStoreCredit&&creditValue)robuxOrderBody.storeCreditAmount=Number(creditValue);
          if (window.coldAuth.getCampaignCode()) robuxOrderBody.campaignCode = window.coldAuth.getCampaignCode();
          var robuxRefAttr = window.coldAuth.getReferralAttribution();
          if (robuxRefAttr) { robuxOrderBody.refCode = robuxRefAttr.code; robuxOrderBody.refSlug = robuxRefAttr.slug; }
          if (appliedCoupon) robuxOrderBody.couponCode = appliedCoupon.code;
          try { var robuxDealToken = localStorage.getItem('coldd_bundle_token'); if (robuxDealToken) robuxOrderBody.bundleToken = robuxDealToken; } catch (e) {}
          if (giftToggle && giftToggle.checked && giftRecipientUserId) robuxOrderBody.giftRecipientUserId = giftRecipientUserId;
          if (coMktToggle && coMktToggle.checked) robuxOrderBody.marketingOptIn = true;
          window.coldAuth.invokeFn('create-robux-order', robuxOrderBody).then(function (data) {
            if(data.url){deleteCartSnapshot();location.href=data.url;return;}
            robuxOrderId = data.orderId;
            robuxOrderItems = data.items;
            robuxOrderSignature = signature;
            robuxOrderGamePassId = data.gamePassId;
            robuxOrderPriceRobux = data.priceRobux;
            deleteCartSnapshot();
            placeBtn.removeAttribute('data-busy');
            placeBtn.disabled = false; placeBtn.textContent = prevText;
            if (veil) veil.hide();
            openRobuxModal();
          }).catch(function (err) {
            if (veil) veil.hide();
            if (err && err.code === 'NOT_LINKED') robuxLinkedAt = 0;
            placeBtn.removeAttribute('data-busy');
            placeBtn.disabled = false; placeBtn.textContent = prevText;
            if (msg) { msg.className = 'co-msg err show'; msg.innerHTML = withSupportLine((err && err.message) || 'Could not start Robux checkout.') + refSuffix(err); }
            if (err && (err.code === 'INVENTORY_SCOPE_REQUIRED' || err.code === 'NOT_LINKED')) {
              var linkBlockEl = document.getElementById('coRobuxLinkBlock');
              var buyBlockEl = document.getElementById('coRobuxBuyBlock');
              if (linkBlockEl) linkBlockEl.hidden = false;
              if (buyBlockEl) buyBlockEl.hidden = true;
              updateRobuxLinkCopy(err.code === 'INVENTORY_SCOPE_REQUIRED');
            }
          });
        }).catch(function (err) {
          if (veil) veil.hide();
          var lscode = logRobuxFail('robloxLinkStatus check failed before Robux order: ' + ((err && err.message) || 'unknown'), { phase: 'start_link_check', errCode: err && err.errCode });
          if (msg) { msg.className = 'co-msg err show'; msg.innerHTML = withSupportLine('Could not check your Roblox account link.') + refSuffix({ errCode: (err && err.errCode) || lscode }); }
        });
      }
      var offerShown = false;

      function resellCandidates() {
        var cat = window.__CATALOG || [];
        return cart.filter(function (i) {
          if (i.licence === 'resell') return false;
          var p = cat.filter(function (x) { return x.id === i.id; })[0];
          return p && p.resell;
        });
      }
      function tierLadderNow() {
        var useRobux = robuxPricing();
        var sub = tierBase(useRobux);
        return {
          useRobux: useRobux,
          sub: sub,
          res: window.__coldTierLadder.build(sub, {
          lines: cart.length, resellLines: cart.filter(function (i) { return i.licence === 'resell' || /--resell$/.test(String(i.id)); }).length,
            tiers: SPEND_TIERS,
            thresholdFor: function (t) { return useRobux ? t.minRobux : t.minSubtotal; },
            fmt: function (n) { return useRobux ? ('R$ ' + Math.round(n).toLocaleString('en-US')) : fiatMoney(n); },
            fmtThreshold: function (n) { return useRobux ? ('R$ ' + (n >= 1000 ? (Math.round(n / 100) / 10) + 'k' : Math.round(n))) : (window.__fiatRound ? window.__fiatRound(n) : '$' + Math.round(n)); }
          })
        };
      }
      function offerHasContent() {
        if (!robuxPricing() && resellCandidates().length) return true;
        var picks = crossSellPicks();
        if (!picks.length) return false;
        var allResell = cart.length > 0 && cart.every(function (i) { return i.licence === 'resell'; });
        if (!allResell) return true;
        var c = window.__CATALOG || [];
        return picks.some(function (x) { var p = c.filter(function (q) { return q.id === x.id; })[0]; return p && p.resell; });
      }
      function openOfferModal(onProceed) {
        var overlay = document.getElementById('coOfferModal');
        var listEl = document.getElementById('coOfferList');
        var tierEl = document.getElementById('coOfferTier');
        var termsWrap = document.getElementById('coOfferTermsWrap');
        var termsBox = document.getElementById('coOfferTerms');
        var msgEl = document.getElementById('coOfferMsg');
        var subEl = document.getElementById('coOfferSubtotal');
        if (!overlay || !listEl) { onProceed(); return; }
        var cat = window.__CATALOG || [];
        var rate = ROBUX_PER_USD_FALLBACK;

        var resellSlugs = robuxPricing() ? [] : resellCandidates().map(function (i) { return i.id; });
        var resellEl = document.getElementById('coOfferResell');
        var allResell = cart.length > 0 && cart.every(function (i) { return i.licence === 'resell'; });
        var cartHadResell = cart.some(function (i) { return i.licence === 'resell'; });
        var modalAddedResell = false;
        var addPicks = crossSellPicks().filter(function (x) {
          if (!allResell) return true;
          var p = (window.__CATALOG || []).filter(function (c) { return c.id === x.id; })[0];
          return p && p.resell;
        }).slice(0, 3);

        function resellPriceOf(p) { return p.resellPrice != null ? p.resellPrice : Math.round(p.priceNum * 3); }
        function resellRobuxOf(p, basePrice) {
          if (p.resellRobuxPrice > 0) return p.resellRobuxPrice;
          return Math.round((resellPriceOf(p) - (basePrice || 0)) * rate);
        }
        function offerRow(slug, img, name, priceHtml, added, anchor) {
          return '<div class="co-offer-row' + (added ? ' added' : '') + (anchor ? ' is-anchor' : '') + '" data-slug="' + esc(slug) + '">' +
            '<span class="co-offer-thumb" style="background-image:url(\'' + img + '\')"></span>' +
            '<div class="co-offer-info"><div class="co-offer-name">' + esc(name) + '</div>' +
            '<div class="co-offer-price">' + priceHtml + '</div></div>' +
            '<button class="btn btn-tinted co-offer-add' + (added ? ' is-added' : '') + '" type="button">' +
            (added
              ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>Added'
              : 'Add') +
            '</button></div>';
        }
        function build() {
          var t = tierLadderNow();
          var useRobux = t.useRobux;
          var fmtMoney = function (n) { return useRobux ? ('R$ ' + Math.round(n).toLocaleString('en-US')) : fiatMoney(n); };
          window.__coldTierLadder.apply(tierEl, t.res);

          if (resellEl) {
            if (!resellSlugs.length) { resellEl.hidden = true; resellEl.innerHTML = ''; }
            else {
              resellEl.hidden = false;
              var addedCount = 0, deltaTotal = 0;
              resellSlugs.forEach(function (slug) {
                var p = cat.filter(function (x) { return x.id === slug; })[0];
                if (!p) return;
                var isAdded = cart.some(function (x) { return x.id === slug + '--resell'; });
                if (isAdded) addedCount++;
                var stdLine = cart.filter(function (x) { return x.id === slug; })[0];
                var basePrice = stdLine ? stdLine.price : p.priceNum;
                deltaTotal += useRobux ? resellRobuxOf(p, basePrice)
                  : Math.round(resellPriceOf(p) * window.__saleLineKeep({ id: slug + '--resell', licence: 'resell', price: resellPriceOf(p) }) * 100) / 100 -
                    Math.round(basePrice * window.__saleLineKeep({ id: slug, licence: 'standard', price: basePrice }) * 100) / 100;
              });
              var allAdded = addedCount === resellSlugs.length;
              var n = resellSlugs.length;
              var ineligible = cart.filter(function (x) { return !(x.licence === 'resell' || resellSlugs.indexOf(x.id) >= 0); }).length;
              var names = resellSlugs.map(function (slug) {
                var p = cat.filter(function (x) { return x.id === slug; })[0];
                var t = p ? p.title : slug;
                return t.length > 30 ? t.slice(0, 28) + '…' : t;
              });
              var heading;
              if (!ineligible) heading = n === 1 ? 'Want to sell this product?' : 'Want to sell these products?';
              else heading = 'Want to sell ' + (n <= 2 ? names.join(' or ') : (names[0] + ' and ' + (n - 1) + ' more')) + '?';
              resellEl.className = 'co-offer-resell' + (allAdded ? ' added' : '');
              var stack = resellSlugs.slice(0, 3).map(function (slug) {
                var sp = cat.filter(function (x) { return x.id === slug; })[0];
                return sp ? '<i style="background-image:url(\'' + window.imgThumb(sp.image, 320) + '\')"></i>' : '';
              }).join('');
              resellEl.setAttribute('aria-label', heading);
              resellEl.innerHTML =
                '<div class="cor-copy"><span class="cor-stack">' + stack + '</span>' +
                '<span class="cor-tx"><b>Resell licence for ' + (n > 1 ? 'all ' + n : 'this product') + '</b><span class="cor-amt">+' + fmtMoney(deltaTotal) + '</span></span></div>' +
                '<button class="btn btn-tinted co-offer-resell-btn' + (allAdded ? ' is-added' : '') + '" type="button">' +
                (allAdded
                  ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>Added'
                  : 'Upgrade') + '</button>';
            }
          }

          var rows = addPicks.map(function (x) {
            if (allResell) {
              if (!catForCartItem(x.id)) return '';
              var added = cart.some(function (c) { return c.id === x.id + '--resell'; });
              return offerRow(x.id, x.image, x.title, offerPriceHtml(x, 'co-offer'), added);
            }
            var added2 = cart.some(function (c) { return c.id === x.id || c.id === x.id + '--crosssell'; });
            return offerRow(x.id, x.image, x.title, offerPriceHtml(x, 'co-offer'), added2, x.anchor && x.deal < x.list - 0.005);
          }).join('');
          listEl.innerHTML = rows || (resellEl && !resellEl.hidden ? '' : '<p class="co-offer-empty">You’re all set. Nothing to add here.</p>');

          if (termsWrap) termsWrap.hidden = !modalAddedResell;
          var coTotNow = document.getElementById('coTotal');
          if (subEl) subEl.innerHTML = 'Order total <b>' + esc(coTotNow ? coTotNow.textContent : fmtMoney(t.sub)) + '</b>';
        }
        if (resellEl) resellEl.onclick = function (e) {
          if (!e.target.closest('.co-offer-resell-btn')) return;
          var allAdded = resellSlugs.every(function (slug) { return cart.some(function (x) { return x.id === slug + '--resell'; }); });
          resellSlugs.forEach(function (slug) {
            var p = cat.filter(function (x) { return x.id === slug; })[0];
            if (!p) return;
            var has = cart.some(function (x) { return x.id === slug + '--resell'; });
            if (allAdded && has) {
              cart = cart.filter(function (x) { return x.id !== slug + '--resell'; });
              cart.push({ id: slug, title: p.title, price: p.priceNum, image: p.image, tag: p.cat || '', licence: 'standard', qty: 1 });
            } else if (!allAdded && !has) {
              cart = cart.filter(function (x) { return x.id !== slug; });
              cart.push({ id: slug + '--resell', title: p.title, price: resellPriceOf(p), image: p.image, tag: p.cat || '', licence: 'resell', qty: 1 });
              modalAddedResell = true;
            }
          });
          save(cart); render(); build();
        };
        listEl.onclick = function (e) {
          var btn = e.target.closest('.co-offer-add'); if (!btn) return;
          var row = e.target.closest('.co-offer-row'); if (!row) return;
          var slug = row.getAttribute('data-slug');
          var p = cat.filter(function (x) { return x.id === slug; })[0];
          if (!p) return;
          if (allResell) {
            if (cart.some(function (x) { return x.id === slug + '--resell'; })) {
              cart = cart.filter(function (x) { return x.id !== slug + '--resell'; });
            } else {
              cart.push({ id: slug + '--resell', title: p.title, price: resellPriceOf(p), image: p.image, tag: p.cat || '', licence: 'resell', qty: 1 });
              modalAddedResell = true;
            }
          } else if (cart.some(function (x) { return x.id === slug || x.id === slug + '--crosssell'; })) {
            cart = cart.filter(function (x) { return x.id !== slug && x.id !== slug + '--crosssell'; });
          } else {
            var pick = addPicks.filter(function (a) { return a.id === slug; })[0];
            cart.push({ id: slug + '--crosssell', crossSellSlug: slug, title: p.title,
              price: pick ? pick.deal : p.priceNum, image: p.image, tag: p.cat || '', licence: 'standard', qty: 1 });
          }
          save(cart); render(); build();
        };
        function onKey(e) { if (e.key === 'Escape') close(); }
        function close() { overlay.hidden = true; document.removeEventListener('keydown', onKey); }
        document.addEventListener('keydown', onKey);
        var closeBtn = document.getElementById('coOfferClose');
        var cancelBtn = document.getElementById('coOfferCancel');
        if (closeBtn) closeBtn.onclick = function () { close(); };
        if (cancelBtn) cancelBtn.onclick = function () { close(); };
        document.getElementById('coOfferPlace').onclick = function () {
          if (modalAddedResell && termsBox && !termsBox.checked) {
            if (msgEl) msgEl.textContent = 'Please accept the Resell Licence Terms to include resell rights.';
            if (termsWrap) { termsWrap.classList.remove('shake'); void termsWrap.offsetWidth; termsWrap.classList.add('shake'); }
            return;
          }
          if (modalAddedResell) { var real = document.getElementById('coResell'); if (real) real.checked = true; }
          if (msgEl) msgEl.textContent = '';
          close();
          onProceed();
        };
        if (msgEl) msgEl.textContent = '';
        build();
        overlay.hidden = false;
      }

      function validateBeforeOrder() {
        var resellLines = loggedIn ? [] : cart.filter(function (x) { return x.licence === 'resell' || /--resell$/.test(String(x.id || '')); });
        if (resellLines.length) { showResellSignupModal(resellLines); return false; }
        var tos = document.getElementById('coTos'), resellWrap = document.getElementById('coResellWrap'), resell = document.getElementById('coResell');
        var creditAmount=document.getElementById('coCreditAmount');if(creditAmount&&!creditAmount.disabled&&!creditAmount.reportValidity())return false;
        var ok = true, agreeMsgs = [], scrollEl = null;
        if (tos && !tos.checked) { ok = false; agreeMsgs.push('accept the Terms of Service'); scrollEl = scrollEl || tos.closest('.co-check'); }
        if (resellWrap && !resellWrap.hidden && resell && !resell.checked) { ok = false; agreeMsgs.push('accept the Resell Licence Terms'); scrollEl = scrollEl || resellWrap; }
        if (agreeErr) agreeErr.textContent = agreeMsgs.length ? 'Please ' + agreeMsgs.join(' and ') + '.' : '';
        if (!ok) {
          if (msg) { msg.className = 'co-msg err show'; msg.textContent = 'Please fix the highlighted fields above.'; }
          if (scrollEl && scrollEl.scrollIntoView) scrollEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return false;
        }
        if (giftToggle && giftToggle.checked && !giftRecipientUserId) {
          if (msg) { msg.className = 'co-msg err show'; msg.textContent = 'Please verify a gift recipient above, or turn off "This is a gift".'; }
          var giftBlock = document.getElementById('coGiftBlock') || giftToggle.closest('.co-check');
          if (giftBlock && giftBlock.scrollIntoView) giftBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return false;
        }
        if (payMethod === 'crypto' && !loggedIn) {
          var cgName = (document.getElementById('coCryptoGuestName') || {}).value || '';
          var cgEmail = (document.getElementById('coCryptoGuestEmail') || {}).value || '';
          var cgMsg = document.getElementById('coCryptoGuestMsg');
          if (!cgName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cgEmail.trim())) {
            if (cgMsg) { cgMsg.className = 'co-coupon-msg no'; cgMsg.textContent = 'Enter your name and a valid email to pay with crypto as a guest.'; }
            var cgBlock = document.getElementById('coCryptoGuestBlock');
            if (cgBlock && cgBlock.scrollIntoView) cgBlock.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return false;
          }
        }
        return true;
      }

      function tryPlaceOrder() {
        if (coCountrySel && !coCountryValue()) { askForCountry(); return; }
        if (!validateBeforeOrder()) return;
        if (!offerShown && offerHasContent()) {
          offerShown = true;
          openOfferModal(function () {
            if (!validateBeforeOrder()) return;
            proceedToOrder();
          });
          return;
        }
        proceedToOrder();
      }

      if (placeBtn) placeBtn.addEventListener('click', function () {
        if (!cart.length) return;
        if (coCountrySel && !coCountryValue()) { askForCountry(); return; }
        if (payMethod !== 'stripe' && payMethod !== 'paypal' && payMethod !== 'crypto' && payMethod !== 'robux') return;

        tryPlaceOrder();
      });

      function proceedToOrder() {
        if (payMethod === 'robux') { startRobuxOrder(); return; }

        var prevText = placeBtn.textContent;
        placeBtn.setAttribute('data-busy', '1');
        placeBtn.disabled = true; placeBtn.textContent = 'Redirecting to secure checkout…';
        if (msg) { msg.className = 'co-msg'; msg.textContent = ''; }

        var checkoutBody = { items: cartToItems(), country: coCountryValue() };
        checkoutBody.termsAccepted = !!(document.getElementById('coTos') || {}).checked;
        checkoutBody.resellTermsAccepted = !((document.getElementById('coResellWrap') || {}).hidden) && !!(document.getElementById('coResell') || {}).checked;
        checkoutBody.useStoreCredit=creditApplies('usd');
        var creditValue=(document.getElementById('coCreditAmount')||{}).value;if(checkoutBody.useStoreCredit&&creditValue)checkoutBody.storeCreditAmount=Number(creditValue);
        if (appliedCoupon) checkoutBody.couponCode = appliedCoupon.code;
        if (window.coldAuth && window.coldAuth.getCampaignCode()) checkoutBody.campaignCode = window.coldAuth.getCampaignCode();
        var checkoutRefAttr = window.coldAuth && window.coldAuth.getReferralAttribution();
        if (checkoutRefAttr) { checkoutBody.refCode = checkoutRefAttr.code; checkoutBody.refSlug = checkoutRefAttr.slug; }
        if (giftToggle && giftToggle.checked && giftRecipientUserId) checkoutBody.giftRecipientUserId = giftRecipientUserId;
        if (coMktToggle && coMktToggle.checked) checkoutBody.marketingOptIn = true;
        if (payMethod === 'crypto' && !loggedIn) {
          checkoutBody.guestName = ((document.getElementById('coCryptoGuestName') || {}).value || '').trim();
          checkoutBody.guestEmail = ((document.getElementById('coCryptoGuestEmail') || {}).value || '').trim();
        }
        if (payMethod === 'stripe' && selectedPaymentMethodType) checkoutBody.paymentMethodType = selectedPaymentMethodType;
        try { var savedBundleToken = localStorage.getItem('coldd_bundle_token'); if (savedBundleToken) checkoutBody.bundleToken = savedBundleToken; } catch (e) {}

        var checkoutFn = checkoutBody.useStoreCredit && payMethod === 'robux' ? 'create-robux-order' : payMethod === 'paypal' ? 'create-paypal-order'
          : payMethod === 'crypto' ? 'create-crypto-charge'
          : 'create-checkout-session';

        if (window.__coldVeil && checkoutFn !== 'create-robux-order') {
          window.__coldVeil.show(payMethod === 'paypal' ? 'Taking you to PayPal…' : 'Taking you to secure checkout…', 45000);
        }
        window.coldSupabase.functions.invoke(checkoutFn, { body: checkoutBody })
          .then(function (res) {
            var data = res && res.data, error = res && res.error;
            if (error || !data || !data.ok) {
              if (error && error.context && typeof error.context.json === 'function') {
                return error.context.json()
                  .catch(function () { return null; })
                  .then(function (parsed) {
                    throw new Error((parsed && parsed.error) || error.message || 'Could not start checkout.');
                  });
              }
              throw new Error((data && data.error) || (error && error.message) || 'Could not start checkout.');
            }
            deleteCartSnapshot();
            location.href = data.url;
          })
          .catch(function (err) {
            if (window.__coldVeil) window.__coldVeil.hide();
            placeBtn.removeAttribute('data-busy');
            placeBtn.disabled = false; placeBtn.textContent = prevText;
            var ecode = null;
            try {
              if (window.coldAuth && window.coldAuth.logClientError) {
                ecode = window.coldAuth.logClientError('checkout', (err && err.message) || 'Checkout could not start', err && err.stack, {
                  fnName: checkoutFn,
                  context: { payMethod: payMethod, paymentMethodType: checkoutBody.paymentMethodType || null, itemCount: (checkoutBody.items || []).length, coupon: checkoutBody.couponCode || null, gift: !!checkoutBody.giftRecipientUserId }
                });
              }
            } catch (e) {}
            if (ecode && err) err.errCode = ecode;
            if (msg) { msg.className = 'co-msg err show'; msg.innerHTML = withSupportLine((err && err.message) || 'Something went wrong. Please try again.') + refSuffix(err); }
          });
      }

      var placeBtnSide = document.getElementById('coPlaceSide');
      if (placeBtnSide && placeBtn) {
        var syncSideBtn = function () {
          placeBtnSide.disabled = placeBtn.disabled;
          placeBtnSide.textContent = placeBtn.textContent;
          placeBtnSide.hidden = placeBtn.hidden;
        };
        syncSideBtn();
        new MutationObserver(syncSideBtn).observe(placeBtn, {
          attributes: true, attributeFilter: ['disabled', 'hidden'],
          childList: true, characterData: true, subtree: true
        });
        placeBtnSide.addEventListener('click', function () { placeBtn.click(); });
      }

      window.addEventListener('currencychange', function () { renderTotals(); renderItems(); renderTierBanner(); renderBundleNudge(); renderCrossSell(); });
      if (cart.length) scheduleCartSnapshot();
      render();
    })();



    (function () {
      var root = document.querySelector('.success-page');
      if (!root) return;

      function withSupportLine(msgHtml) {
        return msgHtml + ' <a href="https://discord.gg/coldd" target="_blank" rel="noopener">Contact us on Discord</a> if this doesn\'t sort itself out.';
      }
      function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

      function triggerFileDownload(url, filename, onProgress) { return window.__coldDownload(url, filename, onProgress); }

      var itemsEl = document.getElementById('successItems');
      var titleEl = document.getElementById('successTitle');
      var subEl = document.getElementById('successSub');
      var markEl = document.getElementById('successMark');
      var tyRoot = document.getElementById('tyRoot');
      function mark(state) {
        if (markEl) markEl.setAttribute('data-state', state);
        if (tyRoot) tyRoot.setAttribute('data-state', state);
      }

      var confettiPlayed = false;
      function confettiBurst() {
        if (confettiPlayed) return;
        confettiPlayed = true;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        var colors = ['#ff4d44', '#e2382f', '#ff8079', '#34e08a', '#f4f6f9'];
        var canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;';
        var dpr = window.devicePixelRatio || 1;
        canvas.width = window.innerWidth * dpr;
        canvas.height = window.innerHeight * dpr;
        document.body.appendChild(canvas);
        var ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        var w = window.innerWidth, h = window.innerHeight;
        var pieces = [];
        for (var i = 0; i < 140; i++) {
          pieces.push({
            x: w / 2 + (Math.random() - 0.5) * 260,
            y: h * 0.28 + (Math.random() - 0.5) * 40,
            vx: (Math.random() - 0.5) * 11,
            vy: Math.random() * -11 - 3,
            size: Math.random() * 6 + 4,
            color: colors[Math.floor(Math.random() * colors.length)],
            rot: Math.random() * 360,
            vrot: (Math.random() - 0.5) * 22,
            gravity: 0.22 + Math.random() * 0.14
          });
        }
        var start = null;
        function frame(ts) {
          if (!start) start = ts;
          ctx.clearRect(0, 0, w, h);
          var alive = false;
          pieces.forEach(function (p) {
            p.vy += p.gravity; p.x += p.vx; p.y += p.vy; p.rot += p.vrot;
            if (p.y < h + 20) alive = true;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot * Math.PI / 180);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
            ctx.restore();
          });
          if (alive && ts - start < 4000) requestAnimationFrame(frame);
          else canvas.remove();
        }
        requestAnimationFrame(frame);
      }
      var sessionId = new URLSearchParams(location.search).get('session_id');
      var robuxOrderIdParam = new URLSearchParams(location.search).get('order_id');
      var claimToken = new URLSearchParams(location.search).get('t') || '';
      var paypalOrderIdParam = new URLSearchParams(location.search).get('provider') === 'paypal'
        ? new URLSearchParams(location.search).get('orderId')
        : null;
      var cryptoOrderIdParam = new URLSearchParams(location.search).get('provider') === 'crypto'
        ? new URLSearchParams(location.search).get('orderId')
        : null;
      if (!robuxOrderIdParam) robuxOrderIdParam = paypalOrderIdParam || cryptoOrderIdParam;

      var cartClearedForOrder = false;
      function clearCartAfterPaid() {
        if (cartClearedForOrder) return;
        cartClearedForOrder = true;
        try { localStorage.setItem('coldd_cart_v1', '[]'); } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'success' } })); } catch (e) {}
        window.dispatchEvent(new Event('currencychange'));
      }
      window.dispatchEvent(new Event('currencychange'));

      function renderItems(items) {
        if (!itemsEl) return;
        itemsEl.innerHTML = '';
        items.forEach(function (it) {
          var catEntry = (window.__CATALOG || []).filter(function (c) { return c.id === it.product_slug; })[0];
          var thumb = catEntry && catEntry.image ? catEntry.image : '';
          var card = document.createElement('div');
          card.className = 'dash-card glass dl-item';
          card.innerHTML =
            '<div class="dl-top"><span class="dl-thumb" style="background-image:url(\'' + thumb + '\')"></span>' +
            '<div class="dl-info"><div class="dl-name"></div><div class="dl-meta"></div></div>' +
            '<div class="dl-actions"><a class="btn btn-ghost dl-review" href="/product/' + encodeURIComponent(it.product_slug) + '?tab=reviews">Leave a review</a>' +
            '<button class="btn btn-primary dl-get" type="button">Download</button></div></div>';
          card.querySelector('.dl-name').textContent = it.title;
          card.querySelector('.dl-meta').textContent = it.licence === 'resell' ? 'Resell licence' : 'Standard licence';
          var btn = card.querySelector('.dl-get');
          btn.addEventListener('click', function () {
            var prev = btn.textContent;
            btn.disabled = true; btn.textContent = 'Preparing…';
            window.coldSupabase.functions.invoke('get-download-url', { body: sessionId ? { slug: it.product_slug, sessionId: sessionId, token: claimToken } : { slug: it.product_slug, orderId: robuxOrderIdParam, token: claimToken } })
              .then(function (res) {
                var data = res && res.data;
                if (!data || !data.ok) {
                  var code = data && data.code;
                  if (code === 'LINK_EXPIRED' || code === 'LINK_INVALID' || code === 'SIGN_IN_REQUIRED') {
                    btn.disabled = false; btn.textContent = prev;
                    var note = card.querySelector('.dl-expired');
                    if (!note) {
                      note = document.createElement('p');
                      note.className = 'dl-expired';
                      note.innerHTML = code === 'SIGN_IN_REQUIRED'
                        ? 'This order is tied to an account. <a href="/signin">Sign in</a> as the buyer to download.'
                        : 'This confirmation link can\'t be used to download. <a href="/signup">Create a free account</a> with your checkout email to download any time.';
                      card.appendChild(note);
                    }
                    return;
                  }
                  btn.disabled = false;
                  btn.textContent = (data && data.error) || 'Could not get download.';
                  return;
                }
                return triggerFileDownload(data.url, data.filename, function (p) { btn.textContent = 'Downloading ' + p + '%'; }).then(function () { btn.disabled = false; btn.textContent = prev; });
              })
              .catch(function () { btn.disabled = false; btn.textContent = prev; });
          });
          itemsEl.appendChild(card);
        });
      }

      function renderTax(tax) {
        var host = document.getElementById('successItems');
        if (!host || !tax || (tax.kind !== 'tax_invoice' && tax.kind !== 'export')) return;
        var box = document.getElementById('tyTax') || document.createElement('div');
        box.id = 'tyTax'; box.className = 'ty-tax glass';
        if (tax.kind === 'tax_invoice') {
          box.innerHTML = '<p class="ty-tax-title">Tax invoice</p><p class="ty-tax-line"></p><p class="ty-tax-gst"></p>';
          box.querySelector('.ty-tax-line').textContent = 'coldd Development' + (tax.abn ? ' · ABN ' + tax.abn : '');
          box.querySelector('.ty-tax-gst').textContent = 'Total includes GST of A$' + Number(tax.gstAud || 0).toFixed(2);
        } else {
          box.innerHTML = '<p class="ty-tax-line">GST-free export</p>';
        }
        if (!box.parentNode) host.insertAdjacentElement('afterend', box);
      }
      function renderAddons(addons) {
        if (!itemsEl || !addons || !addons.length) return;
        var catBy = {};
        (window.__CATALOG || []).forEach(function (c) { catBy[c.id] = c; });
        if (addons.some(function (a) { return a.needs_ticket; })) {
          var note = document.createElement('div');
          note.className = 'dash-card glass dl-item dl-setup-note';
          note.innerHTML = '<div class="dl-info"><div class="dl-name">Next step: open a support ticket</div>' +
            '<div class="dl-meta">To start your setup service, create a ticket in our Discord. We aim to respond within 48 hours.</div></div>' +
            '<div class="dl-actions"><a class="btn btn-primary" href="https://discord.gg/coldd" target="_blank" rel="noopener">Open Discord</a></div>';
          itemsEl.appendChild(note);
        }
        addons.forEach(function (a) {
          var prod = catBy[a.product_slug];
          var card = document.createElement('div');
          card.className = 'dash-card glass dl-item';
          card.innerHTML = '<div class="dl-top"><span class="dl-thumb" style="background-image:url(\'' + (prod && prod.image ? prod.image : '') + '\')"></span>' +
            '<div class="dl-info"><div class="dl-name"></div><div class="dl-meta"></div></div><div class="dl-actions"></div></div>';
          card.querySelector('.dl-name').textContent = a.title;
          card.querySelector('.dl-meta').textContent = 'Add-on' + (prod ? ' for ' + prod.title : '');
          if (a.has_file) {
            var btn = document.createElement('button');
            btn.type = 'button'; btn.className = 'btn btn-primary dl-get'; btn.textContent = 'Download';
            btn.addEventListener('click', function () {
              var prev = btn.textContent;
              btn.disabled = true; btn.textContent = 'Preparing…';
              window.coldSupabase.functions.invoke('get-download-url', { body: sessionId ? { orderAddonId: a.id, sessionId: sessionId, token: claimToken } : { orderAddonId: a.id, orderId: robuxOrderIdParam, token: claimToken } })
                .then(function (res) {
                  var data = res && res.data;
                  if (!data || !data.ok) { btn.disabled = false; btn.textContent = (data && data.error) || 'Could not get download.'; return; }
                  return triggerFileDownload(data.url, data.filename, function (p) { btn.textContent = 'Downloading ' + p + '%'; }).then(function () { btn.disabled = false; btn.textContent = prev; });
                })
                .catch(function () { btn.disabled = false; btn.textContent = prev; });
            });
            card.querySelector('.dl-actions').appendChild(btn);
          }
          itemsEl.appendChild(card);
        });
      }

      function maybeShowHowHeard() {
        var el = document.getElementById('tySurvey');
        if (!el) return;
        try { if (localStorage.getItem('coldd_how_heard')) return; } catch (e) {}
        el.hidden = false;
        var opts = document.getElementById('tySurveyOpts');
        opts.querySelectorAll('button').forEach(function (b) {
          b.addEventListener('click', function () {
            var src = b.getAttribute('data-src');
            try { localStorage.setItem('coldd_how_heard', src); } catch (e) {}
            if (window.coldTrack) window.coldTrack('how_heard', { id: src });
            opts.hidden = true;
            var d = document.getElementById('tySurveyDone');
            if (d) d.hidden = false;
          });
        });
      }

      function showGuestClaimNote() {
        if (!itemsEl || document.getElementById('tyGuestNote')) return;
        var note = document.createElement('p');
        note.id = 'tyGuestNote';
        note.className = 'ty-guest-note';
        note.innerHTML = 'You checked out as a guest. This download link works for 24 hours after payment. <a href="/signup">Create a free account</a> with your checkout email to keep access to these files for good.';
        itemsEl.parentNode.insertBefore(note, itemsEl.nextSibling);
      }

      window.addEventListener('beforeunload', function (e) {
        if (cryptoOrderIdParam) return;
        if (!tyRoot || tyRoot.getAttribute('data-state') !== 'pending') return;
        e.preventDefault();
        e.returnValue = '';
      });

      var tyRetryBtn = document.getElementById('tyRetryBtn');
      function logOrderFail(reason, ctx) {
        try {
          if (window.coldAuth && window.coldAuth.logClientError) {
            return window.coldAuth.logClientError('checkout', reason, null, { fnName: 'get-order-by-session', context: Object.assign({
              method: cryptoOrderIdParam ? 'crypto' : paypalOrderIdParam ? 'paypal' : robuxOrderIdParam ? 'robux' : 'stripe',
              sessionId: sessionId || null, orderId: robuxOrderIdParam || cryptoOrderIdParam || null
            }, ctx || {}) });
          }
        } catch (e) {}
        return null;
      }
      function refLine(code) {
        return code ? ' <span class="co-msg-ref">Reference <strong>' + esc(code) + '</strong>: quote this if you contact us.</span>' : '';
      }
      function poll(triesLeft) {
        if (!sessionId && !robuxOrderIdParam && !cryptoOrderIdParam && !paypalOrderIdParam) {
          var nfcode = logOrderFail('Success page opened with no order/session identifier in the URL', { phase: 'no_identifier' });
          if (subEl) subEl.innerHTML = withSupportLine('We couldn\'t find an order to confirm.') + refLine(nfcode);
          if (titleEl) titleEl.textContent = 'Order not found';
          mark('fail');
          return;
        }
        if (!window.coldSupabase) {
          var nccode = logOrderFail('Success page could not init Supabase client', { phase: 'no_client' });
          if (subEl) subEl.innerHTML = withSupportLine('Could not connect. Please refresh the page.') + refLine(nccode);
          mark('fail');
          return;
        }
        window.coldSupabase.functions.invoke('get-order-by-session', { body: sessionId ? { sessionId: sessionId, token: claimToken } : { orderId: robuxOrderIdParam, token: claimToken } })
          .then(async function (res) {
            var data = res && res.data;
            var lookupStatus = res && res.error && res.error.context && res.error.context.status;
            if ([401,403,404].indexOf(lookupStatus)>=0) {
              mark('fail');
              if(titleEl)titleEl.textContent=lookupStatus===404?'Order not found':'Order access unavailable';
              if(subEl)subEl.innerHTML=withSupportLine(lookupStatus===404?'This order link could not be found. Check your dashboard or contact support with your payment reference.':'This link cannot open the order. Sign in with the buyer account or use the original secure link from checkout.');
              if(tyRetryBtn)tyRetryBtn.hidden=true;
              return;
            }
            if(data && ['refunded','revoked','canceled','failed'].indexOf(data.status)>=0){
              mark('fail');
              if(titleEl)titleEl.textContent={refunded:'Order refunded',revoked:'Order access revoked',canceled:'Checkout canceled',failed:'Payment unsuccessful'}[data.status];
              if(subEl)subEl.innerHTML=withSupportLine('This order is '+data.status+'. Check your dashboard for current order details.');
              if(tyRetryBtn)tyRetryBtn.hidden=true;
              return;
            }
            if (!data || !data.ok) {
              if (triesLeft > 0) { setTimeout(function () { poll(triesLeft - 1); }, 1500); return; }
              mark('fail');
              var nrcode = logOrderFail('Order row not found after ' + INITIAL_POLL_TRIES + ' tries on the success page', { phase: 'order_not_found', lastError: (data && data.error) || null });
              if (titleEl) titleEl.textContent = "Still confirming…";
              if (subEl) subEl.innerHTML = withSupportLine("We haven't been able to find this order yet. If you completed payment, it may just be taking a moment to show up. Try again in a minute, or check your dashboard.") + refLine(nrcode);
              if (tyRetryBtn) tyRetryBtn.hidden = false;
              return;
            }
            if (data.status === 'paid') {
              clearCartAfterPaid();
              mark('ok');
              if (tyRetryBtn) tyRetryBtn.hidden = true;
              if (titleEl) titleEl.textContent = 'Thank you for your order!';
              if (subEl) subEl.textContent = 'Payment confirmed. Your files are ready below.';
              confettiBurst();
              renderItems(data.items || []);
              renderAddons(data.addons || []);
              renderTax(data.tax);
              if (data.guest) showGuestClaimNote();
              maybeShowResellerPopup(data);
              maybeShowHowHeard();
              var orderAllResell = (data.items || []).length > 0 &&
                (data.items || []).every(function (it) { return it.licence === 'resell'; });
              renderPostPurchaseUpsell(orderAllResell);
            } else if (triesLeft > 0) {
              if (cryptoOrderIdParam && subEl) {
                subEl.textContent = 'Waiting for the network to confirm your payment. This usually takes a few minutes; you can close this page and your order will still complete.';
              }
              setTimeout(function () { poll(triesLeft - 1); }, 1500);
            } else if (subEl) {
              if (cryptoOrderIdParam) {
                subEl.textContent = 'Still confirming on the network. Your order will complete automatically once it lands; check your dashboard shortly.';
              } else {
                mark('fail');
                var stcode = logOrderFail('Order still pending after ' + INITIAL_POLL_TRIES + ' tries on the success page', { phase: 'still_pending' });
                subEl.innerHTML = withSupportLine('Your payment is still finalizing. Check the Download Centre in your dashboard shortly.') + refLine(stcode);
                if (tyRetryBtn) tyRetryBtn.hidden = false;
              }
            }
          })
          .catch(function () {
            if (triesLeft > 0) { setTimeout(function () { poll(triesLeft - 1); }, 1500); return; }
            mark('fail');
            var pecode = logOrderFail('Success page order lookup kept erroring through all retries', { phase: 'poll_error' });
            if (subEl) subEl.innerHTML = withSupportLine("We couldn't check your order status right now. If you completed payment it's safe. Quote the reference below and we'll finish it by hand.") + refLine(pecode);
            if (tyRetryBtn) tyRetryBtn.hidden = false;
          });
      }

      function renderPostPurchaseUpsell(allResell) {
        var section = document.getElementById('upsellSection');
        var grid = document.getElementById('upsellGrid');
        if (!section || !grid || !window.coldSupabase) return;
        var ref = sessionId ? { sessionId: sessionId, token: claimToken } : { orderId: robuxOrderIdParam, token: claimToken };
        function call(action) {
          return window.coldSupabase.functions.invoke('get-post-purchase-upsell', { body: Object.assign({ action: action }, ref) })
            .then(function (res) { return (res && res.data) || {}; });
        }
        function resellUsd(p) { return p.resellPrice != null ? p.resellPrice : Math.round((p.priceNum || 0) * 3); }
        function money2(n) { return window.__fiat ? window.__fiat(n) : ('$' + Number(n).toFixed(2)); }
        var CLOCK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
        var TICK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';

        call('offer').then(function (data) {
          if (!data.ok || !data.items || !data.items.length) return;

          var items = data.items;
          if (allResell) {
            var cat = window.__CATALOG || [];
            items = items.map(function (it) {
              var p = cat.filter(function (c) { return c.id === it.slug; })[0];
              if (!p || !p.resell) return null;
              var rp = resellUsd(p);
              return { slug: it.slug, title: it.title, image: it.image, priceUsd: rp, itemPriceUsd: rp, bundlePriceUsd: rp, resell: true };
            }).filter(Boolean);
            if (!items.length) return;
          }
          var all = (!allResell && data.all) || { state: 'none' };
          var claimedFor = 0;

          section.hidden = false;
          var subEl2 = document.getElementById('upsellSub');
          if (subEl2) subEl2.textContent = allResell
            ? 'Resell licences for other products like the ones you just picked up.'
            : (data.anchorPct > 0 ? 'More like what you just picked up, up to ' + data.anchorPct + '% off.' : 'More like what you just picked up, for less.');
          var selected = {};
          try {
            var inCart = JSON.parse(localStorage.getItem('coldd_cart_v1') || '[]') || [];
            items.forEach(function (it) {
              var cid = it.resell ? (it.slug + '--resell') : it.slug;
              if (inCart.some(function (c) { return c.id === cid; })) selected[it.slug] = true;
            });
          } catch (e) {}
          var dealEl = document.getElementById('upsellDeal');
          var addSelBtn = document.getElementById('upsellAddAll');
          var noteEl = document.getElementById('upsellNote');

          function paintRows() {
            grid.innerHTML = items.map(function (it) {
              var on = !!selected[it.slug];
              var metaHtml = it.resell
                ? '<strong class="tu-now">' + money2(it.itemPriceUsd) + '</strong> <span class="tu-off">Resell licence</span>'
                : '<span class="tu-was">' + money2(it.priceUsd) + '</span> <strong class="tu-now">' + money2(it.itemPriceUsd) + '</strong> <span class="tu-off">' +
                  Math.round((1 - it.itemPriceUsd / it.priceUsd) * 100) + '% off</span>';
              return '<div class="dash-card glass dl-item tu-item' + (on ? ' is-in' : '') + (it.anchor && !it.resell && it.itemPriceUsd < it.priceUsd - 0.005 ? ' is-anchor' : '') + '" data-slug="' + esc(it.slug) + '">' +
                '<div class="dl-top">' +
                  '<span class="dl-thumb" style="background-image:url(\'' + window.imgThumb(it.image, 640) + '\')"></span>' +
                  '<div class="dl-info"><div class="dl-name">' + esc(it.title) + '</div><div class="dl-meta">' + metaHtml + '</div></div>' +
                  '<div class="dl-actions"><button class="btn ' + (on ? 'btn-tinted tu-added' : 'btn-ghost') + ' tu-toggle" type="button" data-slug="' + esc(it.slug) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
                    (on ? TICK + '<span>Added</span>' : '<span>Add</span>') + '</button></div>' +
                '</div></div>';
            }).join('');
            var n = items.filter(function (it) { return selected[it.slug]; }).length;
            if (addSelBtn) {
              addSelBtn.disabled = !n;
              addSelBtn.textContent = n ? ('Add ' + n + ' to cart') : 'Add selected to cart';
            }
            if (noteEl) noteEl.textContent = allResell ? (n + ' of ' + items.length + ' selected.')
              : data.anchorPct > 0 ? (n ? (n + ' selected.') : 'Pick any of them.')
              : (n ? (n + ' selected, ' + data.itemPct + '% off each.') : 'Pick any of them at ' + data.itemPct + '% off each.');
          }

          function paintDeal() {
            if (!dealEl) return;
            if (all.state === 'none') { dealEl.hidden = true; return; }
            dealEl.hidden = false;
            var list = items.reduce(function (s, it) { return s + it.priceUsd; }, 0);
            var deal = items.reduce(function (s, it) { return s + it.bundlePriceUsd; }, 0);
            var pct = list > 0 ? Math.round((1 - deal / list) * 100) : all.pct;
            if (pct >= all.pct - 0.5) pct = all.pct;
            if (all.state === 'ended') {
              dealEl.className = 'tu-deal is-ended';
              dealEl.innerHTML = '<div class="tu-deal-main"><div class="tu-deal-head"><span class="tu-deal-title">The ' + all.pct + '% offer on all ' + items.length + ' has ended</span></div>' +
                '<p class="tu-deal-note">' + CLOCK + '<span>It was only available while this page was open. ' + (data.anchorPct > 0 ? 'The prices above still stand.' : 'Each product above is still ' + data.itemPct + '% off.') + '</span></p></div>';
              return;
            }
            var claimed = all.state === 'claimed';
            dealEl.className = 'tu-deal' + (claimed ? ' is-claimed' : '');
            dealEl.innerHTML =
              '<div class="tu-deal-main">' +
                '<div class="tu-deal-head"><span class="tu-deal-badge">' + pct + '% off</span><span class="tu-deal-title">All ' + items.length + ' together</span></div>' +
                '<div class="tu-deal-price"><s>' + money2(list) + '</s><strong>' + money2(deal) + '</strong><span>you save ' + money2(list - deal) + '</span></div>' +
                '<p class="tu-deal-note">' + CLOCK + '<span>' + (claimed
                  ? 'Saved for you until ' + new Date(all.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '. Finish checkout before then.'
                  : '<strong>Only on this page.</strong> Leave or refresh it and this offer is gone for good.') + '</span></p>' +
              '</div>' +
              '<button class="btn btn-primary tu-deal-btn" type="button" id="upsellBuyAll">' + (claimed ? 'Go to checkout' : 'Purchase all') + '</button>';
          }

          function putInCart(list, token, dealFor) {
            var cart = [];
            try { cart = JSON.parse(localStorage.getItem('coldd_cart_v1') || '[]') || []; } catch (e) {}
            list.forEach(function (it) {
              var cid = it.resell ? (it.slug + '--resell') : it.slug;
              var line = cart.filter(function (c) { return c.id === cid; })[0];
              if (!line) {
                line = { id: cid, title: it.title, price: it.priceUsd, image: window.imgThumb(it.image, 640), tag: '', licence: it.resell ? 'resell' : 'standard', qty: 1 };
                cart.push(line);
              }
              if (dealFor) line.deal = dealFor(it);
            });
            if (window.__coldRepriceCart) cart = window.__coldRepriceCart(cart);
            try {
              localStorage.setItem('coldd_cart_v1', JSON.stringify(cart));
              if (token) localStorage.setItem('coldd_bundle_token', token);
            } catch (e) {}
            try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'upsell' } })); } catch (e) {}
          }

          paintRows(); paintDeal();
          function takeOutOfCart(it) {
            var cid = it.resell ? (it.slug + '--resell') : it.slug;
            var cart = [];
            try { cart = JSON.parse(localStorage.getItem('coldd_cart_v1') || '[]') || []; } catch (e) {}
            cart = cart.filter(function (c) { return c.id !== cid; });
            if (window.__coldRepriceCart) cart = window.__coldRepriceCart(cart);
            try { localStorage.setItem('coldd_cart_v1', JSON.stringify(cart)); } catch (e) {}
            try { window.dispatchEvent(new CustomEvent('coldd:cart-sync', { detail: { source: 'upsell' } })); } catch (e) {}
          }
          grid.addEventListener('click', function (e) {
            var btn = e.target.closest('.tu-toggle'); if (!btn) return;
            var slug = btn.getAttribute('data-slug');
            var it = items.filter(function (x) { return x.slug === slug; })[0];
            if (!it) return;
            selected[slug] = !selected[slug];
            if (selected[slug]) {
              var until = Date.parse(data.tokenExpiresAt) || (Date.now() + 3 * 86400000);
              putInCart([it], allResell ? null : data.token, allResell ? null : function (x) { return { each: x.itemPriceUsd, until: until }; });
            } else takeOutOfCart(it);
            paintRows();
          });
          if (addSelBtn) addSelBtn.addEventListener('click', function () {
            var chosen = items.filter(function (it) { return selected[it.slug]; });
            if (!chosen.length) return;
            var until = Date.parse(data.tokenExpiresAt) || (Date.now() + 3 * 86400000);
            putInCart(chosen, allResell ? null : data.token, allResell ? null : function (it) { return { each: it.itemPriceUsd, until: until }; });
            if (all.state === 'claimed') claimedFor = Date.now();
            location.href = '/checkout';
          });
          if (dealEl) dealEl.addEventListener('click', function (e) {
            var btn = e.target.closest('#upsellBuyAll'); if (!btn) return;
            btn.disabled = true; btn.textContent = 'Saving your deal…';
            call('claim').then(function (res) {
              if (!res.ok || !res.token) { all.state = 'ended'; paintDeal(); return; }
              all.state = 'claimed'; all.expiresAt = res.expiresAt; claimedFor = Date.now();
              var until = Date.parse(res.expiresAt) || (Date.now() + 30 * 60000);
              var slugs = res.slugs || items.map(function (it) { return it.slug; });
              putInCart(items, res.token, function (it) { return { each: it.itemPriceUsd, all: it.bundlePriceUsd, slugs: slugs, until: until }; });
              location.href = '/checkout';
            }).catch(function () { btn.disabled = false; btn.textContent = 'Try again'; });
          });

          if (all.state !== 'active') return;
          var timer = setInterval(function () {
            call('ping').then(function (res) {
              if (res.state && res.state !== 'active' && all.state === 'active') { all.state = res.state; clearInterval(timer); paintDeal(); }
            }).catch(function () {});
          }, (all.pingSeconds || 60) * 1000);
          function leave() {
            if (claimedFor || all.state !== 'active') return;
            all.state = 'ended'; clearInterval(timer);
            try {
              var c = window.coldSupabase, key = c.supabaseKey;
              var base = (c.functions && c.functions.url) || (c.supabaseUrl + '/functions/v1');
              fetch(base + '/get-post-purchase-upsell', {
                method: 'POST', keepalive: true,
                headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
                body: JSON.stringify(Object.assign({ action: 'leave' }, ref))
              }).catch(function () {});
            } catch (e) {}
          }
          window.addEventListener('pagehide', leave);
          window.addEventListener('pageshow', function (e) { if (e.persisted && !claimedFor) paintDeal(); });
        }).catch(function () {});
      }

      var resellerAsked = false;
      function maybeShowResellerPopup(data) {
        if (!data.resell_info_needed || resellerAsked) return;
        resellerAsked = true;
        var pop = window.__resellInfo.open({
          titles: (data.items || []).filter(function (it) { return it.licence === 'resell'; }).map(function (it) { return it.title; }),
          guard: true,
          send: function (payload) {
            if (sessionId) payload.sessionId = sessionId; else payload.orderId = robuxOrderIdParam;
            payload.token = claimToken;
            return window.coldAuth.invokeFn('submit-reseller-info', payload);
          }
        });
        pop.show(true);
        if (!data.guest) window.coldSupabase.functions.invoke('reseller-profile', { body: { action: 'get' } }).then(function (res) {
          var d = res && res.data;
          if (d && d.ok) pop.prefill(d.account, d.profile);
        }).catch(function () {});
      }

      var INITIAL_POLL_TRIES = 30;
      if (tyRetryBtn) tyRetryBtn.addEventListener('click', function () {
        tyRetryBtn.hidden = true;
        tyRetryBtn.disabled = true;
        if (titleEl) titleEl.textContent = 'Confirming your payment…';
        if (subEl) subEl.textContent = 'Hang tight, this only takes a moment.';
        if (markEl) markEl.setAttribute('data-state', 'pending');
        if (tyRoot) tyRoot.setAttribute('data-state', 'pending');
        poll(INITIAL_POLL_TRIES);
        tyRetryBtn.disabled = false;
      });

      if (paypalOrderIdParam && window.coldSupabase) {
        if (titleEl) titleEl.textContent = 'Completing your payment…';
        if (subEl) subEl.textContent = 'Confirming with PayPal. Please do not close this page.';
        window.coldSupabase.functions
          .invoke('capture-paypal-order', { body: { orderId: paypalOrderIdParam, token: claimToken } })
          .then(function (res) {
            var data = res && res.data, error = res && res.error;
            if (error || (data && data.ok === false)) {
              var pmsg = (data && data.error) || (error && error.message) || 'PayPal could not complete this payment.';
              var pcode = null;
              try {
                if (window.coldAuth && window.coldAuth.logClientError) {
                  pcode = window.coldAuth.logClientError('checkout', pmsg, null, { fnName: 'capture-paypal-order', context: { paypalOrderId: paypalOrderIdParam } });
                }
              } catch (e) {}
              if (subEl) {
                mark('fail');
                subEl.innerHTML = withSupportLine(esc(pmsg)) + (pcode ? ' <span class="co-msg-ref">Reference <strong>' + esc(pcode) + '</strong>: quote this if you contact us.</span>' : '');
              }
            }
          })
          .catch(function () {})
          .then(function () { poll(INITIAL_POLL_TRIES); });
      } else {
        poll(INITIAL_POLL_TRIES);
      }
    })();
