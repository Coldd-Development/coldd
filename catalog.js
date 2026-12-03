(function () {
  // Captured synchronously - document.currentScript is only valid during
  // this script's initial synchronous execution, not inside the async
  // fetch callbacks below.
  var thisScript = document.currentScript;

  window.imgUrl = function (p) {
    if (!p) return '/banner.jpg';
    if (p.charAt(0) === '/' || /^https?:\/\//.test(p) || p.indexOf('data:') === 0 || p.indexOf('blob:') === 0) return p;
    return '/' + p;
  };

  // ---- GIF thumbnails play as video ------------------------------------------
  // VFX thumbnails are full-HD 50fps GIFs (10-100 MB each). A catalogue page used to
  // download and decode every one at once, even off screen, which stalled the page.
  // Each CDN GIF has three companions next to it (made from the original recording):
  //   <base>.jpg (poster), <base>.sm.mp4 (640px, cards), <base>.mp4 (full size, product page).
  // Any element whose inline background is such a GIF shows the poster at once and plays
  // the small video only while it is on screen; the product page's main image plays the
  // full-size one. A GIF with no companions (poster 404) is left exactly as it was.
  (function () {
    var GIF = /^(https:\/\/cdn\.coldd\.dev\/media\/.+)\.gif$/i;
    // Versioned so a poster requested before it existed (a 404 the CDN cached) never sticks.
    var POSTER = '.jpg?p=1';
    var still = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      !!(navigator.connection && navigator.connection.saveData);
    var missing = {};
    var st = document.createElement('style');
    st.textContent = '.gifv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1;pointer-events:none;border-radius:inherit}' +
      '.pd-main .gifv{z-index:0}';
    (document.head || document.documentElement).appendChild(st);

    function bgOf(el) { var m = /url\(["']?([^"')]+)["']?\)/.exec(el.style.backgroundImage || ''); return m ? m[1] : ''; }
    function baseOf(url) { var m = GIF.exec(url || ''); return m ? m[1] : null; }
    // The video itself is never put on the page: browsers such as Opera GX add their own
    // pop-out button and media controls to any visible playing <video>. It plays detached and
    // each new frame is drawn onto a <canvas>, which is what the visitor sees.
    var playing = [];
    var drawing = false;
    function drawLoop() {
      for (var i = 0; i < playing.length; i++) {
        var s = playing[i], v = s.v;
        if (v.readyState < 2 || v.currentTime === s.drawnAt) continue;
        if (s.c.width !== v.videoWidth) { s.c.width = v.videoWidth; s.c.height = v.videoHeight; }
        s.ctx.drawImage(v, 0, 0, s.c.width, s.c.height);
        s.drawnAt = v.currentTime;
      }
      if (playing.length) requestAnimationFrame(drawLoop); else drawing = false;
    }
    function dropVideo(el) {
      var s = el.__gv; if (!s || !s.v) return;
      s.v.pause(); s.v.removeAttribute('src'); s.v.load();
      s.c.remove();
      var i = playing.indexOf(s); if (i !== -1) playing.splice(i, 1);
      s.v = s.c = s.ctx = null; s.drawnAt = -1;
    }
    function backToGif(el) {
      var s = el.__gv; if (!s) return;
      if (io) io.unobserve(el);
      dropVideo(el);
      el.__gv = null;
      if (el.tagName === 'IMG') el.src = s.gif; else el.style.backgroundImage = "url('" + s.gif + "')";
    }
    function addVideo(el) {
      var s = el.__gv; if (!s || s.v || still) return;
      var v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.disablePictureInPicture = true; v.disableRemotePlayback = true;
      v.preload = 'auto';
      v.addEventListener('error', function () { missing[s.base] = true; backToGif(el); });
      v.src = s.base + (el.tagName === 'IMG' ? '.mp4' : '.sm.mp4');
      // Transparent until its first frame, so the poster underneath shows meanwhile.
      var c = document.createElement('canvas');
      c.className = 'gifv'; c.width = 2; c.height = 2;
      c.setAttribute('aria-hidden', 'true');
      s.v = v; s.c = c; s.ctx = c.getContext('2d'); s.drawnAt = -1;
      if (el.tagName === 'IMG') {
        el.parentNode && el.parentNode.insertBefore(c, el.nextSibling);
      } else {
        // The canvas sits behind the element's own content (badges, labels) but over its background.
        if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
        el.style.isolation = 'isolate';
        el.insertBefore(c, el.firstChild);
      }
      playing.push(s);
      if (!drawing) { drawing = true; requestAnimationFrame(drawLoop); }
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    }
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) addVideo(e.target); else dropVideo(e.target); });
    }, { rootMargin: '150px 0px' }) : null;

    function upgrade(el, given) {
      if (el.tagName === 'IMG' && el.id !== 'pdImg') return; // only the product page's main image is an <img>
      var url = given || (el.tagName === 'IMG' ? el.getAttribute('src') : bgOf(el));
      var s = el.__gv;
      if (s && url === s.base + POSTER) return;
      if (s && url === s.gif) {
        // The page set the same GIF again (a re-render): keep the video, put the poster back.
        if (el.tagName === 'IMG') el.src = s.base + POSTER; else el.style.backgroundImage = "url('" + s.base + POSTER + "')";
        return;
      }
      if (s) { if (io) io.unobserve(el); dropVideo(el); el.__gv = null; }
      var base = baseOf(url);
      if (!base || missing[base]) return;
      el.__gv = s = { base: base, gif: url, v: null };
      if (el.tagName === 'IMG') el.src = base + POSTER; else el.style.backgroundImage = "url('" + base + POSTER + "')";
      var probe = new Image();
      probe.onerror = function () { missing[base] = true; if (el.__gv === s) backToGif(el); };
      probe.src = base + POSTER;
      if (el.tagName === 'IMG' || !io) addVideo(el); else io.observe(el);
    }
    // Setting an <img> src starts its download at once, so the product page hands its main
    // image here instead: a GIF with companions never gets assigned at all.
    window.__gifvSetImg = function (img, src) {
      var base = baseOf(src);
      if (base && !missing[base]) { upgrade(img, src); return; }
      if (img.__gv) { dropVideo(img); img.__gv = null; }
      img.src = src || '';
    };
    function scan(root) {
      if (root.nodeType !== 1) return;
      if ((root.getAttribute('style') || '').indexOf('.gif') >= 0 || (root.id === 'pdImg' && /\.gif$/i.test(root.getAttribute('src') || ''))) upgrade(root);
      var list = root.querySelectorAll('[style*=".gif"]');
      for (var i = 0; i < list.length; i++) upgrade(list[i]);
      var pd = root.querySelector && root.querySelector('#pdImg');
      if (pd) upgrade(pd);
    }
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'attributes') { if (m.target.__gv || (m.target.getAttribute(m.attributeName) || '').indexOf('.gif') >= 0) upgrade(m.target); }
        else m.addedNodes.forEach(scan);
      });
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'src'] });
    if (document.body) scan(document.body);
    else document.addEventListener('DOMContentLoaded', function () { scan(document.body); });
  })();

  // ---- SEO for the query-driven detail pages -------------------------------
  // /product, /post and /tutorial are single shells that render whichever
  // record the query string names. The static <head> therefore describes the
  // shell, not the record, so whoever renders the record has to correct the
  // title, canonical, Open Graph tags and structured data afterwards. Without
  // this every product would share one canonical and one link preview.
  (function () {
    var ORIGIN = 'https://coldd.dev';

    function meta(sel, attr, value) {
      var el = document.head.querySelector(sel);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, sel.replace(/^meta\[[^=]+="|"\]$/g, ''));
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    }

    function absolute(url) {
      if (!url) return ORIGIN + '/banner.jpg';
      if (/^https?:\/\//.test(url)) return url;
      return ORIGIN + (url.charAt(0) === '/' ? '' : '/') + url;
    }

    /* Truncate at a word boundary so descriptions don't end mid-word. */
    function clamp(text, max) {
      var t = String(text || '').replace(/\s+/g, ' ').trim();
      if (t.length <= max) return t;
      var cut = t.slice(0, max);
      var sp = cut.lastIndexOf(' ');
      return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:.\s]+$/, '') + '…';
    }

    window.coldSeo = {
      clamp: clamp,
      abs: absolute,

      /* opts: title, description, path (with query), image, type */
      apply: function (opts) {
        var url = ORIGIN + opts.path;
        var img = absolute(opts.image);
        var desc = clamp(opts.description, 300);

        document.title = opts.title;

        var canon = document.head.querySelector('link[rel="canonical"]');
        if (!canon) {
          canon = document.createElement('link');
          canon.setAttribute('rel', 'canonical');
          document.head.appendChild(canon);
        }
        canon.setAttribute('href', url);

        meta('meta[name="description"]', 'name', desc);
        meta('meta[property="og:type"]', 'property', opts.type || 'website');
        meta('meta[property="og:url"]', 'property', url);
        meta('meta[property="og:title"]', 'property', opts.title);
        meta('meta[property="og:description"]', 'property', desc);
        meta('meta[property="og:image"]', 'property', img);
        meta('meta[property="og:image:alt"]', 'property', opts.title);
        meta('meta[name="twitter:title"]', 'name', opts.title);
        meta('meta[name="twitter:description"]', 'name', desc);
        meta('meta[name="twitter:image"]', 'name', img);

        // The static tags describe banner.jpg. A product shot is a different
        // shape, so stale dimensions would letterbox the preview card.
        ['og:image:width', 'og:image:height'].forEach(function (p) {
          var el = document.head.querySelector('meta[property="' + p + '"]');
          if (el && img !== ORIGIN + '/banner.jpg') el.remove();
        });
      },

      /* Replaces any block this helper wrote earlier, so re-rendering the
         same shell (client-side nav) never stacks duplicates. */
      jsonLd: function (id, data) {
        var prev = document.getElementById(id);
        if (prev) prev.remove();
        if (!data) return;
        var s = document.createElement('script');
        s.type = 'application/ld+json';
        s.id = id;
        s.textContent = JSON.stringify(data);
        document.head.appendChild(s);
      },

      breadcrumbs: function (items) {
        return {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: items.map(function (it, i) {
            return {
              '@type': 'ListItem',
              position: i + 1,
              name: it.name,
              item: ORIGIN + it.path
            };
          })
        };
      }
    };
  })();

  // Fire-and-forget pageview beacon for the admin Analytics panel - no PII,
  // just a random id that resets every browser session. Doesn't block
  // rendering or the catalog fetch below.
  //
  // Gated on analytics consent, which defaults to NO. Note the session id is
  // only minted inside the consented path: an undecided or declining visitor
  // gets no beacon AND no identifier written to sessionStorage.
  (function trackPageview() {
    var sent = false;
    function send() {
      if (sent) return;
      if (!window.coldConsent || !window.coldConsent.allows('analytics')) return;
      sent = true;
      try {
        var sid = sessionStorage.getItem('coldd_session_id');
        if (!sid) { sid = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('coldd_session_id', sid); }
        // Persistent (localStorage) counterpart to the per-session id, so
        // the admin traffic panel can tell a returning visitor from a new
        // one. Still a random opaque id, no PII, only written with the
        // same analytics consent that gates the beacon itself.
        var vid = null;
        try {
          vid = localStorage.getItem('coldd_visitor_id');
          if (!vid) { vid = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('coldd_visitor_id', vid); }
        } catch (e) {}
        if (window.coldSupabase) {
          window.coldSupabase.functions.invoke('track-pageview', { body: { sessionId: sid, path: location.pathname, visitorId: vid } }).catch(function () {});
        }
      } catch (e) {}
    }
    send();
    // Accepting from the banner counts the page it was accepted on, rather
    // than silently starting from the next navigation.
    window.addEventListener('coldd:consent', send);
  })();

  // Site-wide funnel/interaction beacon. window.coldTrack('add_to_cart',
  // { id, price }) / ('checkout_started') / ('search', { q, results }).
  // Same consent gate and same session/visitor ids as the pageview beacon;
  // fire-and-forget, never throws into the caller.
  // Session interest: which categories and words this visitor has looked at, searched or added
  // to their cart in THIS tab session (sessionStorage, nothing leaves the browser). The ranking
  // and checkout suggestions read it to put what they care about first.
  var INTEREST_KEY = 'coldd_interest';
  var INTEREST_STOP = { the: 1, and: 1, pack: 1, kit: 1, set: 1, bundle: 1, asset: 1, assets: 1, system: 1, template: 1, roblox: 1, for: 1, with: 1, map: 1, combat: 1, vfx: 0 };
  function interestRead() {
    try { var o = JSON.parse(sessionStorage.getItem(INTEREST_KEY) || 'null'); if (o && o.cats && o.terms) return o; } catch (e) {}
    return { cats: {}, terms: {} };
  }
  function interestTokens(text) {
    return String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 3 && !INTEREST_STOP[w]; });
  }
  window.__interest = {
    // weight: view 1, search 1, wishlist 2, add to cart 3. id: the product opened or added
    // (kept in seen, so the shop's interest places show them something new).
    record: function (cat, title, weight, id) {
      try {
        var o = interestRead(), w = weight || 1;
        if (cat) o.cats[cat] = (o.cats[cat] || 0) + w;
        interestTokens(title).forEach(function (t) { o.terms[t] = (o.terms[t] || 0) + w; });
        if (id) { o.seen = o.seen || {}; o.seen[id] = 1; }
        sessionStorage.setItem(INTEREST_KEY, JSON.stringify(o));
      } catch (e) {}
    },
    get: function () { return interestRead(); },
    forProduct: function (id) {
      var p = (window.__CATALOG || []).filter(function (c) { return c.id === id; })[0];
      return p ? { cat: p.cat, title: p.title } : null;
    }
  };

  // A product card click usually navigates away before a request could finish, so it is
  // kept in sessionStorage and sent by the next page (see the flush after coldTrack).
  window.__queueClick = function (meta) {
    try { sessionStorage.setItem('coldd_pending_click', JSON.stringify(meta)); } catch (e) {}
  };
  window.coldTrack = function (type, meta) {
    try {
      // Feed the session-interest store (independent of analytics consent: it never leaves the tab).
      try {
        if (type === 'add_to_cart' && meta && meta.id) { var aid = String(meta.id).replace(/--resell$/, ''), ip = window.__interest.forProduct(aid); if (ip) window.__interest.record(ip.cat, ip.title, 3, aid); }
        else if (type === 'search' && meta && meta.q) window.__interest.record(null, meta.q, 1);
        else if (type === 'product_view' && meta && meta.id) { var iv = window.__interest.forProduct(meta.id); if (iv) window.__interest.record(iv.cat, iv.title, 1, meta.id); }
      } catch (e) {}
    } catch (e) {}
    try {
      if (!window.coldConsent || !window.coldConsent.allows('analytics')) return;
      var sid = null, vid = null;
      try { sid = sessionStorage.getItem('coldd_session_id'); } catch (e) {}
      try { vid = localStorage.getItem('coldd_visitor_id'); } catch (e) {}
      if (window.coldSupabase) {
        window.coldSupabase.functions.invoke('track-event', {
          body: { type: type, sessionId: sid, visitorId: vid, meta: meta || {} }
        }).catch(function () {});
      }
    } catch (e) {}
  };
  // Send a card click the previous page queued (see __queueClick), once this page has settled.
  try {
    var pendingClick = sessionStorage.getItem('coldd_pending_click');
    if (pendingClick) {
      sessionStorage.removeItem('coldd_pending_click');
      var pendingMeta = JSON.parse(pendingClick);
      if (pendingMeta && pendingMeta.id) setTimeout(function () { window.coldTrack('product_click', pendingMeta); }, 1500);
    }
  } catch (e) {}

  window.__CATEGORIES = [{"label": "Finished Games & Templates", "slug": "game-templates", "platform": "Roblox", "page": "/shop"}, {"label": "Maps", "slug": "maps", "platform": "Roblox", "page": "/shop"}, {"label": "Scripts & UI", "slug": "scripts-ui", "platform": "Roblox", "page": "/shop"}, {"label": "Graphics", "slug": "graphics", "platform": "Roblox", "page": "/shop"}, {"label": "Buildings", "slug": "buildings", "platform": "Roblox", "page": "/shop"}, {"label": "Assets", "slug": "assets", "platform": "Roblox", "page": "/shop"}, {"label": "Uniforms & Gear", "slug": "uniforms-gear", "platform": "Roblox", "page": "/shop"}, {"label": "Boats", "slug": "boats", "platform": "Roblox", "page": "/shop"}, {"label": "Weapons", "slug": "weapons", "platform": "Roblox", "page": "/shop"}, {"label": "Vehicles", "slug": "vehicles", "platform": "Roblox", "page": "/shop"}, {"label": "Animations & VFX", "slug": "animations-vfx", "platform": "Roblox", "page": "/shop"}];

  // Sub-category display names, keyed by category label (the same slug can
  // mean different things in different categories, e.g. "combat"). Used for the
  // product page breadcrumb so "vfx-packs" reads "VFX Packs", not "Vfx Packs".
  window.__SUBCAT_LABELS = {"Finished Games & Templates":{"finished-games":"Finished Games","game-templates":"Game Templates"},"Maps":{"cities-towns":"Cities & Towns","houses-estates":"Houses & Estates","military-combat":"Military & Combat","government-politics":"Government & Politics","nature-terrain":"Nature & Terrain","scpf":"SCPF","sci-fi":"Sci-Fi","airports-aviation":"Airports & Aviation","medieval":"Medieval","lobby-spawns":"Lobby & Spawns","cafes-retail":"Cafes & Retail","ugc-showcase-homestores":"UGC Showcase & Homestores","low-poly":"Low Poly","simulator":"Simulator","stud-style":"Stud-Style","anime-fantasy":"Anime & Fantasy"},"Scripts & UI":{"scripted-systems":"Scripted Systems","admin-management":"Admin & Management","non-scripted-ui":"Non-Scripted UI","ui-packs":"UI Packs","roleplay":"Roleplay","military":"Military","combat":"Combat","economy":"Economy","anime-fantasy":"Anime & Fantasy"},"Graphics":{"military":"Military","scpf":"SCPF","logos":"Logos"},"Buildings":{"filler":"Filler Buildings","anime-fantasy":"Anime & Fantasy","interior-only":"Interior Only","roleplay":"Roleplay","building-packs":"Building Packs","military":"Military","houses-residential":"Houses & Residential","government":"Government & Politics","medieval":"Medieval","scpf":"SCPF","sci-fi":"Sci-Fi","stores-commercial":"Stores & Commercial"},"Assets":{"asset-packs":"Asset Packs","realistic":"Realistic","roleplay":"Roleplay","military":"Military","medieval":"Medieval","sci-fi":"Sci-Fi","low-poly":"Low Poly","aviation":"Aviation","scpf":"SCPF","furniture":"Furniture","nature":"Nature","stud-style":"Stud-Style","anime-fantasy":"Anime & Fantasy"},"Uniforms & Gear":{"2d-uniforms":"2D Uniforms","3d-gear":"3D Gear","military-government":"Military & Government","roleplay":"Roleplay","aviation":"Aviation","morphs":"Morphs","sci-fi":"Sci Fi","medieval":"Medieval"},"Boats":{"military":"Military","civilian":"Civilian","commercial":"Commercial"},"Weapons":{"military":"Military","medieval":"Medieval","scripted":"Scripted","firearms":"Firearms","melees":"Melees"},"Vehicles":{"scripted":"Scripted Vehicles","military":"Military","civilian":"Civilian","trains-locomotives":"Trains & Locomotives","emergency-services":"Emergency Services","sci-fi":"Sci-Fi"},"Animations & VFX":{"vfx":"VFX","animations":"Animations","vfx-packs":"VFX Packs","combat":"Combat VFX","auras":"Aura VFX","rng-vfx":"RNG VFX","anime-vfx":"Anime VFX","animation-packs":"Animation Packs","combat-animations":"Combat Animations"}};
  window.__subcatLabel = function (catLabel, slug) {
    var byCat = window.__SUBCAT_LABELS[catLabel] || {};
    if (byCat[slug]) return byCat[slug];
    return String(slug || '').replace(/-/g, ' ').replace(/\b\w+/g, function (w) { return /^(vfx|ui|scpf|npc|gui|fps|rpg|ugc|2d|3d)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1); });
  };

  // Currency conversion (window.__money/__usd/__robux/__fiat/__currencyMode,
  // and the #curSwitch dropdown). Moved here from app.js: app.js only loads
  // once the Supabase fetch below resolves (see loadDependents/data-then),
  // which is a couple seconds on a cold load. Every .p-price/.p-was on the
  // page is static markup that hardcodes USD, so it painted in USD and then
  // visibly snapped to the visitor's real stored currency once app.js
  // finally showed up. This file runs synchronously as soon as its <script>
  // tag is reached - before that fetch resolves - so doing the conversion
  // here means the first paint is already correct.
  (function () {
    const KEY = 'coldd_currency';
    const ROBUX_PER_USD = 80;

    const FIATS = [
      { code: 'USD', name: 'US Dollar', sym: '$', rate: 1, dec: 2 },
      { code: 'EUR', name: 'Euro', sym: '€', rate: 0.92, dec: 2 },
      { code: 'GBP', name: 'British Pound', sym: '£', rate: 0.79, dec: 2 },
      { code: 'JPY', name: 'Japanese Yen', sym: '¥', rate: 150, dec: 0 },
      { code: 'CNY', name: 'Chinese Yuan', sym: 'CN¥', rate: 7.2, dec: 2 },
      { code: 'CAD', name: 'Canadian Dollar', sym: 'C$', rate: 1.36, dec: 2 },
      { code: 'AUD', name: 'Australian Dollar', sym: 'A$', rate: 1.52, dec: 2 },
      { code: 'CHF', name: 'Swiss Franc', sym: 'Fr', rate: 0.88, dec: 2 },
      { code: 'INR', name: 'Indian Rupee', sym: '₹', rate: 83, dec: 2 },
      { code: 'KRW', name: 'South Korean Won', sym: '₩', rate: 1340, dec: 0 },
      { code: 'BRL', name: 'Brazilian Real', sym: 'R$', rate: 5.0, dec: 2 },
      { code: 'MXN', name: 'Mexican Peso', sym: 'Mex$', rate: 17, dec: 2 },
      { code: 'RUB', name: 'Russian Ruble', sym: '₽', rate: 92, dec: 2 },
      { code: 'ZAR', name: 'South African Rand', sym: 'R', rate: 18.5, dec: 2 },
      { code: 'TRY', name: 'Turkish Lira', sym: '₺', rate: 32, dec: 2 },
      { code: 'SEK', name: 'Swedish Krona', sym: 'kr', rate: 10.5, dec: 2 },
      { code: 'NOK', name: 'Norwegian Krone', sym: 'kr', rate: 10.7, dec: 2 },
      { code: 'DKK', name: 'Danish Krone', sym: 'kr', rate: 6.9, dec: 2 },
      { code: 'PLN', name: 'Polish Złoty', sym: 'zł', rate: 4.0, dec: 2 },
      { code: 'SGD', name: 'Singapore Dollar', sym: 'S$', rate: 1.35, dec: 2 },
      { code: 'HKD', name: 'Hong Kong Dollar', sym: 'HK$', rate: 7.8, dec: 2 },
      { code: 'NZD', name: 'New Zealand Dollar', sym: 'NZ$', rate: 1.64, dec: 2 },
      { code: 'THB', name: 'Thai Baht', sym: '฿', rate: 36, dec: 2 },
      { code: 'PHP', name: 'Philippine Peso', sym: '₱', rate: 56, dec: 2 },
      { code: 'IDR', name: 'Indonesian Rupiah', sym: 'Rp', rate: 15800, dec: 0 },
      { code: 'MYR', name: 'Malaysian Ringgit', sym: 'RM', rate: 4.7, dec: 2 },
      { code: 'AED', name: 'UAE Dirham', sym: 'AED', rate: 3.67, dec: 2 },
      { code: 'SAR', name: 'Saudi Riyal', sym: 'SAR', rate: 3.75, dec: 2 },
      { code: 'ILS', name: 'Israeli Shekel', sym: '₪', rate: 3.7, dec: 2 },
      { code: 'CZK', name: 'Czech Koruna', sym: 'Kč', rate: 23, dec: 2 },
      { code: 'HUF', name: 'Hungarian Forint', sym: 'Ft', rate: 360, dec: 0 },
      { code: 'CLP', name: 'Chilean Peso', sym: 'CLP$', rate: 950, dec: 0 },
      { code: 'COP', name: 'Colombian Peso', sym: 'COL$', rate: 3900, dec: 0 },
      { code: 'ARS', name: 'Argentine Peso', sym: 'ARS$', rate: 900, dec: 0 },
      { code: 'NGN', name: 'Nigerian Naira', sym: '₦', rate: 1500, dec: 0 },
      { code: 'EGP', name: 'Egyptian Pound', sym: 'E£', rate: 48, dec: 2 },
      { code: 'VND', name: 'Vietnamese Dong', sym: '₫', rate: 25000, dec: 0 },
      { code: 'UAH', name: 'Ukrainian Hryvnia', sym: '₴', rate: 40, dec: 2 },
      { code: 'PKR', name: 'Pakistani Rupee', sym: '₨', rate: 278, dec: 0 },
      { code: 'NTD', name: 'New Taiwan Dollar', sym: 'NT$', rate: 32, dec: 2 }
    ];
    const byCode = {}; FIATS.forEach(function (f) { byCode[f.code] = f; });

    let mode = 'fiat';
    let fiatCode = 'USD';
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'robux') mode = 'robux';
      else if (saved && byCode[saved]) fiatCode = saved;
    } catch (_) {}

    function fmtFiat(usd, f) {
      const v = (Number(usd) || 0) * f.rate;
      let s;
      if (f.dec === 0 || Math.abs(v - Math.round(v)) < 1e-9) s = Math.round(v).toLocaleString('en-US');
      else s = v.toLocaleString('en-US', { minimumFractionDigits: f.dec, maximumFractionDigits: f.dec });
      const sym = f.sym.trim();
      return sym.length > 1 ? (sym + ' ' + s) : (sym + s);
    }
    window.__usd = function (usd) { return '$' + (Math.round((Number(usd) || 0) * 100) / 100).toLocaleString('en-US'); };
    window.__robux = function (usd) { return 'R$ ' + Math.round((Number(usd) || 0) * ROBUX_PER_USD).toLocaleString('en-US'); };
    window.__fiat = function (usd) { return fmtFiat(usd, byCode[fiatCode] || byCode.USD); };
    window.__money = function (usd) { return mode === 'robux' ? window.__robux(usd) : fmtFiat(usd, byCode[fiatCode] || byCode.USD); };
    // True when the admin turned Robux pricing off for this product (id may carry --resell/--bundle/--crosssell).
    window.__robuxOff = function (id) {
      if (/--resell$/.test(String(id || ''))) return true; // resell licences are USD only
      var base = String(id || '').replace(/--(resell|bundle|crosssell|addons)$/, '');
      var p = (window.__CATALOG || []).filter(function (c) { return c.id === base; })[0];
      return !!(p && p.robuxDisabled);
    };
    // A genuinely free product reads "Free", never "$0" / "R$ 0". Product
    // list, detail and cart-line prices use this; order subtotals, savings
    // amounts and settled receipts keep showing the actual number.
    window.__price = function (usd) { return (Number(usd) || 0) <= 0 ? 'Free' : window.__money(usd); };
    window.__currencyMode = function () { return mode; };
    // Checkout needs to know WHICH fiat is selected, not just how to format
    // it - a conversion note is noise when the buyer is already on USD.
    window.__fiatCode = function () { return fiatCode; };
    // Units of a currency per 1 USD at the site's display rates (checkout's GST estimate uses AUD).
    window.__fxRate = function (code) { var f = byCode[String(code || '').toUpperCase()]; return f ? f.rate : null; };
    // A whole-number amount in the shown currency (spend-tier steps: $30 shows as €28 in EUR).
    window.__fiatRound = function (usd) {
      var f = byCode[fiatCode] || byCode.USD;
      var v = Math.round((Number(usd) || 0) * f.rate).toLocaleString('en-US');
      var sym = f.sym.trim();
      return sym.length > 1 ? sym + ' ' + v : sym + v;
    };

    const switchEl = document.getElementById('curSwitch');
    const fiatBtn = document.getElementById('curFiat');
    const robuxBtn = document.getElementById('curRobux');
    const menu = document.getElementById('curMenu');
    const search = document.getElementById('curSearch');
    const listEl = document.getElementById('curList');

    let thumb = null;
    if (switchEl) { thumb = document.createElement('span'); thumb.className = 'cur-thumb'; switchEl.insertBefore(thumb, switchEl.firstChild); }
    function moveThumb() {
      if (!thumb) return;
      const t = mode === 'robux' ? robuxBtn : fiatBtn;
      if (!t) return;
      thumb.style.left = t.offsetLeft + 'px';
      thumb.style.width = t.offsetWidth + 'px';
    }

    function applyStatic() {
      document.querySelectorAll('.p-price, .p-was').forEach(function (el) {
        // A settled amount is a historical fact, not a live price. Without
        // this, flipping the currency toggle rewrote what a completed order
        // said the customer paid - a $89 receipt became R$ 7,120, and a
        // USD receipt restated itself in EUR. Opting out here rather than
        // dropping the class keeps the price styling.
        if (el.hasAttribute('data-fixed')) return;
        if (el.getAttribute('data-usd') == null) {
          el.setAttribute('data-usd', parseFloat(el.textContent.replace(/[^0-9.]/g, '')) || 0);
        }
        // .p-price shows "Free" at $0; .p-was is only ever a struck-through
        // real price, so it keeps the number.
        el.textContent = el.classList.contains('p-price')
          ? window.__price(el.getAttribute('data-usd'))
          : window.__money(el.getAttribute('data-usd'));
      });
    }
    function syncUI() {
      if (fiatBtn) {
        fiatBtn.classList.toggle('active', mode === 'fiat');
        fiatBtn.childNodes[0].nodeValue = fiatCode + ' ';
      }
      if (robuxBtn) robuxBtn.classList.toggle('active', mode === 'robux');
      if (listEl) listEl.querySelectorAll('.cur-row').forEach(function (r) {
        r.classList.toggle('active', mode === 'fiat' && r.getAttribute('data-code') === fiatCode);
      });
      moveThumb();
    }
    function apply() {
      try { localStorage.setItem(KEY, mode === 'robux' ? 'robux' : fiatCode); } catch (_) {}
      applyStatic(); syncUI();
      window.dispatchEvent(new Event('currencychange'));
    }

    function buildList() {
      if (!listEl) return;
      listEl.innerHTML = '';
      FIATS.forEach(function (f) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'cur-row'; b.setAttribute('data-code', f.code);
        b.setAttribute('data-search', (f.code + ' ' + f.name).toLowerCase());
        b.innerHTML = '<span class="cr-sym">' + f.sym + '</span><span class="cr-code">' + f.code +
                      '</span><span class="cr-name">' + f.name + '</span>';
        b.addEventListener('click', function () {
          fiatCode = f.code; mode = 'fiat'; apply(); closeMenu();
        });
        listEl.appendChild(b);
      });
    }
    function filterList(q) {
      q = (q || '').trim().toLowerCase();
      let shown = 0;
      listEl.querySelectorAll('.cur-row').forEach(function (r) {
        const ok = !q || r.getAttribute('data-search').indexOf(q) >= 0;
        r.style.display = ok ? '' : 'none'; if (ok) shown++;
      });
      let empty = listEl.querySelector('.cur-empty');
      if (!shown && !empty) { empty = document.createElement('div'); empty.className = 'cur-empty'; empty.textContent = 'No currency found'; listEl.appendChild(empty); }
      else if (shown && empty) empty.remove();
    }
    function openMenu() {
      if (!menu) return;
      menu.hidden = false; if (fiatBtn) fiatBtn.setAttribute('aria-expanded', 'true');
      if (search) { search.value = ''; filterList(''); setTimeout(function () { search.focus(); }, 30); }
      syncUI();
      if (window.__coldMenuFit) window.__coldMenuFit(menu, switchEl || fiatBtn);
    }
    function closeMenu() { if (menu) menu.hidden = true; if (fiatBtn) fiatBtn.setAttribute('aria-expanded', 'false'); }

    if (fiatBtn) fiatBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      // Coming from Robux, a tap on the currency only switches back to it. The list opens
      // on a tap while the currency is already selected, or on the arrow at any time.
      var onArrow = !!(e.target && e.target.closest && e.target.closest('svg'));
      if (mode !== 'fiat') { mode = 'fiat'; apply(); if (!onArrow) return; }
      menu && menu.hidden ? openMenu() : closeMenu();
    });
    if (robuxBtn) robuxBtn.addEventListener('click', function () { mode = 'robux'; apply(); closeMenu(); });
    if (search) search.addEventListener('input', function () { filterList(search.value); });
    document.addEventListener('click', function (e) {
      if (menu && !menu.hidden && !e.target.closest('#curSwitch')) closeMenu();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu && !menu.hidden) closeMenu(); });

    buildList(); applyStatic(); syncUI();

    requestAnimationFrame(function () { requestAnimationFrame(function () { if (thumb) thumb.classList.add('anim'); }); });
    window.addEventListener('resize', moveThumb);
  })();

  // Each page declares which scripts it needs loaded after the catalog is
  // ready via data-then="a.js,b.js" on this <script> tag, since different
  // pages chain different scripts here (app.js alone; blog.js+app.js;
  // reviews.js+app.js; blog.js+reviews.js+admin.js with no app.js at all).
  function dependentScripts() {
    var attr = thisScript && thisScript.getAttribute('data-then');
    var scripts = attr ? attr.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : ['/app.js'];
    return scripts.map(function (src) {
      // app.js/admin.js are injected after the catalog query. Give the shared
      // runtime an explicit revision here so every page gets behavioural fixes
      // immediately, even where an older HTML shell is still cached.
      if (/\/(?:app|admin)\.js(?:\?|$)/.test(src)) {
        // The revision is this script's own ?v=, so bumping catalog.js's version
        // in the HTML also re-versions app.js/admin.js (a hardcoded string here
        // once pinned every page to an old, long-cached app.js).
        var selfV = ((thisScript && thisScript.src || '').match(/[?&]v=([^&]+)/) || [])[1] || '20261007d';
        var hadV = /[?&]v=[^&]*/.test(src);
        src = hadV ? src.replace(/([?&])v=[^&]*/, '$1v=' + selfV) : src + (src.indexOf('?') >= 0 ? '&' : '?') + 'v=' + selfV;
      }
      return src;
    });
  }
  // Start downloading them now, so they are ready the moment the data is (the
  // database is in Frankfurt: waiting for the data first added a whole extra
  // download on top of it).
  (function preloadDependents() {
    try {
      dependentScripts().forEach(function (src) {
        var l = document.createElement('link');
        l.rel = 'preload'; l.as = 'script'; l.href = src;
        document.head.appendChild(l);
      });
    } catch (e) {}
  })();
  // The site dropdown (csel.js) turns every <select> on storefront pages into the site's
  // own list. Loaded at once, not after the catalog data, so a select never shows the
  // browser's list first. Versioned with this file, like app.js. Admin has its own dropdowns.
  (function loadSiteDropdown() {
    try {
      if (window.__coldSelect || /^\/admin(\/|$)/.test(location.pathname)) return;
      var v = ((thisScript && thisScript.src || '').match(/[?&]v=([^&]+)/) || [])[1] || '1';
      var s = document.createElement('script');
      s.src = '/csel.js?v=' + v;
      document.head.appendChild(s);
    } catch (e) {}
  })();
  function loadDependents() {
    var target = thisScript && thisScript.parentNode ? thisScript.parentNode : document.body;
    var scripts = dependentScripts();
    function loadNext(i) {
      if (i >= scripts.length) return;
      var s = document.createElement('script');
      s.src = scripts[i];
      s.onload = function () { loadNext(i + 1); };
      target.appendChild(s);
    }
    loadNext(0);
  }

  function fmtPrice(n) {
    if ((Number(n) || 0) <= 0) return 'Free';
    return '$' + (n % 1 === 0 ? n : n.toFixed(2));
  }

  function toCard(row) {
    var priceNum = Number(row.price_usd) || 0;
    return {
      id: row.slug,
      dbId: row.id,
      title: row.title,
      price: fmtPrice(priceNum),
      priceNum: priceNum,
      image: window.imgUrl(row.image),
      cat: row.cat,
      desc: row.description,
      resell: !!row.resell_available,
      priority: !!row.priority,
      featured: !!row.featured,
      featuredOrder: Number(row.featured_order) || 0,
      weeklyDeal: !!row.weekly_deal,
      was: Number(row.was_price) || 0,
      subcat: row.subcat || '',
      reviews: row.reviews_count || 0,
      rating: Number(row.rating) || 0,
      platform: row.platform,
      // The Roblox catalog URL moved from /assets to /shop; some stored
      // rows (and the old 'assets.html' build path) still carry the old
      // value. Normalise here so breadcrumbs and back-links are clean even
      // before the products table is migrated.
      page: (row.page === '/assets' || row.page === 'assets.html') ? '/shop' : row.page,
      createdAt: row.created_at || null,
      robuxPrice: row.robux_price != null ? Number(row.robux_price) : null,
      robuxDisabled: !!row.robux_disabled,
      resellPrice: row.resell_price_usd != null ? Number(row.resell_price_usd) : null,
      resellRobuxPrice: row.resell_robux_price != null ? Number(row.resell_robux_price) : null,
      tech: row.tech || {},
      versions: row.versions || [],
      longDesc: row.long_description || '',
      gallery: row.gallery || [],
      video: row.video || '',
      testUrl: row.test_url || ''
    };
  }

  function toReview(row) {
    return {
      id: row.id,
      productId: row.products ? row.products.slug : null, // null = a general review, not tied to any product
      user: row.user_name || 'user',
      byline: row.byline || null,
      avatar: row.avatar_url || null,
      stars: row.stars,
      // A Creator Store review is a thumbs up or down (no stars); source is where it was left
      // ('Website' = coldd.dev).
      recommended: row.recommended == null ? null : !!row.recommended,
      source: row.source || 'Website',
      // Pinned to the homepage (1 first), see app.js.
      homePin: row.home_pin == null ? null : Number(row.home_pin),
      // The product's name on the platform it came from, shown while it has no product here.
      listingName: row.listing_name ? String(row.listing_name).replace(/^\s*(\[[^\]]*\]\s*)+/, '') : null,
      text: row.text,
      date: row.created_at,
      reply: row.reply ? { text: row.reply, date: row.reply_at } : null
    };
  }

  function toContentEntry(row) {
    return Object.assign({ id: row.id, slug: row.slug, visible: row.visible, __type: row.type }, row.data || {});
  }

  function pickActiveSale(rows) {
    var today = new Date().toISOString().slice(0, 10);
    var live = rows.filter(function (r) { return today >= r.startDate && today <= r.endDate; });
    return live.length ? live[0] : null;
  }

  // ---- Sale events, for the storefront ----------------------------------
  // The live sale event normalised for pricing use, or null. Mirrors
  // _shared/coupon.ts's activeSaleEvent() so the badge/price shown and the
  // discount charged agree on scope and percentage.
  window.__saleEvent = function () {
    var s = window.__ACTIVE_SALE;
    if (!s) return null;
    var pct = Math.max(0, Math.min(90, Math.round(Number(s.percentOff) || 0)));
    if (!pct) return null;
    return {
      pct: pct,
      scope: (s.scope === 'platform' || s.scope === 'category') ? s.scope : 'sitewide',
      platform: s.platform || null,
      category: s.category || null,
      label: s.title || 'Sale',
      // Products this sale leaves out (marked "do not discount", or whose price
      // limits it would break); checkout skips the same list.
      exclude: Array.isArray(s.excludeSlugs) ? s.excludeSlugs : []
    };
  };
  // Whether the active sale covers a given catalog product (a __CATALOG
  // entry, or anything with .platform / .cat).
  window.__saleCovers = function (p, s) {
    s = s || window.__saleEvent();
    if (!s || !p) return false;
    if (s.exclude && s.exclude.indexOf(p.id) >= 0) return false;
    if (s.scope === 'platform') return p.platform === s.platform;
    if (s.scope === 'category') return p.platform === s.platform && p.cat === s.category;
    return true;
  };
  // Display sale price for a list price. NOTE: floor-blind - the server
  // re-applies the sale against product_legal floors, so a product with a
  // floor set could be charged a touch more than shown. Acceptable while
  // floors are rare; swap for a floor-aware source if that changes.
  window.__salePrice = function (listUsd, s) {
    s = s || window.__saleEvent();
    if (!s || !(listUsd > 0)) return listUsd;
    return Math.round(listUsd * (1 - s.pct / 100) * 100) / 100;
  };

  // Tag already-rendered product cards under `root` (default document)
  // that the active sale event covers with a "SALE -N%" ribbon and a
  // data-sale-event attribute (the shop "On sale" filter reads it). The
  // sale is an order-level discount applied at checkout - like an
  // automatic coupon - so the card keeps its list price and the reduction
  // shows on the checkout summary, the same way a coupon does. Idempotent;
  // no-op when no sale is live. Cards already on a weekly deal / manual
  // sale (data-was) keep their own badge and are left alone.
  window.__stampSaleBadges = function (root) {
    var s = window.__saleEvent();
    root = root || document;
    var cards = root.querySelectorAll ? root.querySelectorAll('.product[data-id]') : [];
    Array.prototype.forEach.call(cards, function (card) {
      var id = card.getAttribute('data-id');
      var p = (window.__CATALOG || []).filter(function (c) { return c.id === id; })[0];
      var covered = !!(s && p && p.priceNum > 0 && !card.hasAttribute('data-was') && window.__saleCovers(p, s));
      card.classList.toggle('on-sale-event', covered);
      var ribbon = card.querySelector('.p-sale-ribbon');
      if (!covered) { if (ribbon) ribbon.remove(); card.removeAttribute('data-sale-event'); return; }
      card.setAttribute('data-sale-event', 'yes');
      var thumb = card.querySelector('.p-thumb');
      if (thumb && !ribbon) {
        var r = document.createElement('span');
        r.className = 'p-sale-ribbon';
        r.textContent = 'Sale −' + s.pct + '%';
        thumb.appendChild(r);
      } else if (ribbon) {
        ribbon.textContent = 'Sale −' + s.pct + '%';
      }
    });
  };

  // ---- Add-ons -------------------------------------------------------------
  // Optional extras sold per product (Setup Service, Thumbnail Access, ...).
  // window.__ADDONS maps product slug -> [add-on], __ADDON_BY_ID maps add-on id ->
  // add-on. Robux price: the admin-set one, else the USD price converted with the
  // same DevEx rounding the admin form and the server use (_shared/addons.ts); null
  // for products that aren't sold for Robux.
  function buildAddons(rows, ok) {
    var byDb = {};
    (window.__CATALOG || []).forEach(function (p) { byDb[p.dbId] = p; });
    var by = {}, byId = {};
    rows.forEach(function (a) {
      var p = byDb[a.product_id]; if (!p) return;
      var usd = Number(a.price_usd) || 0; if (!(usd > 0)) return;
      var robux = Number(a.price_robux) > 0 ? Math.round(Number(a.price_robux)) : Math.ceil(usd / 0.0038 / 100) * 100;
      var o = {
        id: a.id, slug: p.id, title: a.title, desc: a.description || '', usd: usd,
        robux: (p.platform === 'Roblox' && !p.robuxDisabled) ? robux : null,
        hasFile: !!a.has_file, fileName: a.file_name || '',
        ticket: /setup/i.test(a.title || ''), order: Number(a.sort_order) || 0
      };
      (by[p.id] = by[p.id] || []).push(o);
      byId[a.id] = o;
    });
    Object.keys(by).forEach(function (k) { by[k].sort(function (x, y) { return x.order - y.order; }); });
    window.__ADDONS = by; window.__ADDON_BY_ID = byId; window.__ADDONS_OK = ok;
  }
  window.__addonsFor = function (slug) { return (window.__ADDONS || {})[slug] || []; };

  // ---- Bundles ---------------------------------------------------------------
  // A bundle takes its percentage off every product in it, once the WHOLE set is in
  // the cart (the server applies it automatically - see priceItems). These helpers
  // only describe that to the shopper; the discount that is charged is always the
  // server's. Prices round per product, exactly as the server does.
  function round2(n) { return Math.round(n * 100) / 100; }
  // Same signal as the shop's "Popular" sort (sales on every platform, then views), then
  // BuiltByBit demand, then reviews.
  // window.__DEMAND arrives after the catalog (see loadBundleDemand) and bundle views re-render.
  // The shared product score (catalog_demand_signals().score, worked out on the server every
  // 10 minutes) when it has loaded, else the older sales-then-views order.
  function popularity(p) {
    var d = (window.__DEMAND || {})[p.id] || {};
    if (d.score != null) return d.score * 1e3 + (Number(p.reviews) || 0) * 0.01;
    return (Number(d.sales) || 0) * 1e9 + (Number(d.views) || 0) * 1e6 + (Number(d.bbb) || 0) * 1e3 + (Number(p.reviews) || 0) * 10 + (Number(p.rating) || 0);
  }
  // A pack / bundle / kit / "250+ ..." collection, as opposed to a single item. Used to put the
  // pack a visitor's single belongs to in front of them (shop interest places, product page).
  window.__isPack = function (title) { return /\b(pack|packs|bundle|bundles|kit|collection)\b|\d+\s*\+/i.test(String(title || '')); };
  // window.__DEMAND: slug -> { score, sales, bbb, views, imp, clk, ... } for every page that loads
  // app.js (bundle covers, product page suggestions, home deals). Cached for the tab session.
  function demandRow(row) {
    return { bbb: Number(row.bbb_rank) || 0, views: Number(row.views_rank) || 0, sales: Number(row.sales_rank) || 0,
      score: row.score == null ? null : Number(row.score), imp: Number(row.imp30) || 0, clk: Number(row.clk30) || 0,
      released: Date.parse(row.released_at) || 0, season: row.season_name || null };
  }
  function loadBundleDemand() {
    if (!window.coldSupabase || (!window.__demandP && !(window.__BUNDLES || []).length)) return;
    try { var cached = JSON.parse(sessionStorage.getItem('coldd_demand2') || 'null'); if (cached && cached.at > Date.now() - 10 * 60 * 1000) { window.__DEMAND = cached.map; return; } } catch (e) {}
    (window.__demandP || window.coldSupabase.rpc('catalog_demand_signals', {})).then(function (r) {
      var map = {};
      (r.data || []).forEach(function (row) { map[row.product_slug] = demandRow(row); });
      window.__DEMAND = map;
      try { sessionStorage.setItem('coldd_demand2', JSON.stringify({ at: Date.now(), map: map })); } catch (e) {}
      document.dispatchEvent(new CustomEvent('coldd:bundles-changed'));
      document.dispatchEvent(new CustomEvent('coldd:demand-ready'));
    }, function () {});
  }
  window.__bundleView = function (b) {
    var by = {};
    (window.__CATALOG || []).forEach(function (p) { by[p.id] = p; });
    var prods = (b.slugs || []).map(function (s) { return by[s]; }).filter(Boolean);
    if (prods.length < 2 || prods.length !== (b.slugs || []).length) return null; // a member is hidden or gone
    var pct = Number(b.bundle_pct) || 0;
    // The most popular product is the cover; the admin-picked cover only breaks a tie (or
    // stands in while there is no popularity data).
    var cover = prods.slice().sort(function (x, y) {
      return (popularity(y) - popularity(x)) || ((y.id === b.cover_slug) - (x.id === b.cover_slug));
    })[0];
    var listUsd = 0, priceUsd = 0, listRbx = 0, priceRbx = 0;
    prods.forEach(function (p) {
      listUsd += p.priceNum; priceUsd += round2(p.priceNum * (1 - pct / 100));
      listRbx += bundleItemRobux(p, 0) || 0; priceRbx += bundleItemRobux(p, pct) || 0;
    });
    // Robux totals only when every product has a Robux price (same rule as the cart).
    var rbxOk = prods.every(function (p) { return bundleItemRobux(p, 0) != null; });
    return { b: b, token: b.token, title: b.title, desc: b.description || '', pct: pct, prods: prods, cover: cover,
             image: b.image || cover.image, listUsd: round2(listUsd), priceUsd: round2(priceUsd),
             listRbx: rbxOk ? listRbx : null, priceRbx: rbxOk ? priceRbx : null };
  };
  function bundleItemRobux(p, pct) {
    if (p.robuxDisabled || !(p.robuxPrice > 0)) return null;
    return pct > 0 ? Math.round(p.robuxPrice * (1 - pct / 100)) : p.robuxPrice;
  }
  function inRobuxView() { return window.__currencyMode && window.__currencyMode() === 'robux'; }
  // Bundle and per-product bundle prices in the currency the shopper is viewing.
  window.__bundleMoney = function (v, which) {
    var rbx = which === 'list' ? v.listRbx : v.priceRbx;
    if (inRobuxView() && rbx != null) return 'R$ ' + Math.round(rbx).toLocaleString('en-US');
    var usd = which === 'list' ? v.listUsd : v.priceUsd;
    return window.__fiat ? window.__fiat(usd) : '$' + usd;
  };
  window.__bundleItemMoney = function (p, pct) {
    var rbx = bundleItemRobux(p, pct);
    if (inRobuxView() && rbx != null) return 'R$ ' + rbx.toLocaleString('en-US');
    var usd = pct > 0 ? round2(p.priceNum * (1 - pct / 100)) : p.priceNum;
    return window.__fiat ? window.__fiat(usd) : '$' + usd;
  };
  window.__bundleViews = function () {
    return (window.__BUNDLES || []).map(window.__bundleView).filter(Boolean);
  };
  window.__bundlesForProduct = function (slug) {
    return window.__bundleViews().filter(function (v) { return v.b.slugs.indexOf(slug) >= 0; });
  };
  // The bundles an admin picked for the homepage's "Bundle & save", in their set order.
  window.__homeBundleViews = function () {
    return window.__bundleViews().filter(function (v) { return v.b.home_featured; })
      .sort(function (a, b) { return (Number(a.b.home_order) || 0) - (Number(b.b.home_order) || 0); });
  };

  // ---- Bundle card, add-to-cart and popup, shared by the shop's Bundles category and the
  // homepage's "Bundle & save" so both always look and behave the same. ----
  function bEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // The standard product card (pill, price row, Buy now / Add to cart) with the stacked covers in
  // the thumbnail, most popular product in front. Clicking anywhere else opens the bundle popup.
  window.__bundleTileHtml = function (v) {
    var behind = v.prods.filter(function (x) { return x !== v.cover; }).slice(0, 2);
    var stack = behind.map(function (x, k) {
      return '<span class="pd-bundle-back pd-bundle-back-' + (k + 1) + '" style="background-image:url(\'' + x.image + '\')"></span>';
    }).join('');
    return '<article class="product bundle-tile" data-token="' + bEsc(v.token) + '">' +
      '<div class="p-thumb bundle-thumb"><span class="p-off">-' + Math.round(v.pct) + '%</span>' +
        '<div class="pd-bundle-art">' + stack + '<span class="pd-bundle-cover" style="background-image:url(\'' + v.image + '\')"></span></div></div>' +
      '<div class="p-body">' +
        '<h3 class="p-name">' + bEsc(v.title) + '</h3>' +
        '<div class="p-price-row"><span class="p-was">' + window.__bundleMoney(v, 'list') + '</span><span class="p-price">' + window.__bundleMoney(v, 'price') + '</span></div>' +
        '<p class="p-sum">' + bEsc(v.desc) + '</p>' +
        '<div class="p-actions"><button class="p-buy" type="button">Buy now</button>' +
        '<button class="p-add" type="button">Add to cart</button></div>' +
      '</div></article>';
  };
  window.__addBundleToCart = function (v) {
    v.prods.forEach(function (x) {
      if (window.__coldOwned && window.__coldOwned.has(x.id)) return; // never re-sell something they already own
      if (window.__cartAdd) window.__cartAdd({ id: x.id, title: x.title, price: x.priceNum, image: x.image, tag: x.cat || '' });
    });
  };
  // Bundle popup: what's inside, each product at its bundle price with the full price crossed
  // out, linking to its page in this tab.
  var bundleModal = null;
  function closeBundleModal() { if (bundleModal) bundleModal.hidden = true; document.removeEventListener('keydown', bundleModalKey); }
  function bundleModalKey(e) { if (e.key === 'Escape') closeBundleModal(); }
  window.__openBundleModal = function (v) {
    if (!bundleModal) {
      bundleModal = document.createElement('div');
      bundleModal.className = 'pay-overlay bundle-overlay';
      bundleModal.hidden = true;
      document.body.appendChild(bundleModal);
      bundleModal.addEventListener('click', function (e) {
        if (e.target === bundleModal || e.target.closest('.bm-x')) return closeBundleModal();
        var cur = bundleModal._v; if (!cur) return;
        if (e.target.closest('.p-buy')) { window.__addBundleToCart(cur); location.href = '/checkout'; }
        else if (e.target.closest('.p-add')) { window.__addBundleToCart(cur); closeBundleModal(); if (window.__openCart) window.__openCart(); }
      });
    }
    bundleModal._v = v;
    bundleModal.innerHTML =
      '<div class="pay-modal bundle-modal" role="dialog" aria-modal="true" aria-labelledby="bmTitle">' +
        '<button class="bm-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
        '<div class="bm-head"><span class="p-off">-' + Math.round(v.pct) + '%</span><h2 class="pay-title" id="bmTitle">' + bEsc(v.title) + '</h2></div>' +
        (v.desc ? '<p class="pay-sub">' + bEsc(v.desc) + '</p>' : '') +
        '<div class="bm-list">' + v.prods.map(function (x) {
          return '<a class="bm-item" href="/product/' + encodeURIComponent(x.id) + '/">' +
            '<span class="bm-thumb" style="background-image:url(\'' + x.image + '\')"></span>' +
            '<span class="bm-name">' + bEsc(x.title) + '</span>' +
            '<span class="p-price-row"><span class="p-was">' + window.__bundleItemMoney(x, 0) + '</span><span class="p-price">' + window.__bundleItemMoney(x, v.pct) + '</span></span></a>';
        }).join('') + '</div>' +
        '<div class="bm-foot"><div class="p-price-row"><span class="p-was">' + window.__bundleMoney(v, 'list') + '</span><span class="p-price">' + window.__bundleMoney(v, 'price') + '</span></div>' +
          '<div class="p-actions"><button class="p-buy" type="button">Buy now</button><button class="p-add" type="button">Add to cart</button></div></div>' +
      '</div>';
    bundleModal.hidden = false;
    document.addEventListener('keydown', bundleModalKey);
    var x = bundleModal.querySelector('.bm-x'); if (x) x.focus();
  };
  // One click handler for a grid of bundle tiles: Buy now, Add to cart, or open the popup.
  window.__wireBundleGrid = function (el) {
    if (!el || el.dataset.bundleWired) return;
    el.dataset.bundleWired = '1';
    el.addEventListener('click', function (e) {
      var card = e.target.closest('.bundle-tile'); if (!card) return;
      var v = window.__bundleViews().filter(function (x) { return x.token === card.getAttribute('data-token'); })[0];
      if (!v) return;
      if (e.target.closest('.p-buy')) { window.__addBundleToCart(v); location.href = '/checkout'; }
      else if (e.target.closest('.p-add')) { window.__addBundleToCart(v); if (window.__openCart) window.__openCart(); }
      else window.__openBundleModal(v);
    });
  };
  // slug -> best bundle % earned by a cart holding these slugs (any licence counts toward
  // completing a bundle; only standard-licence lines are discounted, matching the server).
  window.__bundlePctMap = function (slugs) {
    var have = {}, out = {};
    (slugs || []).forEach(function (s) { have[s] = true; });
    (window.__BUNDLES || []).forEach(function (b) {
      if (!b.slugs || b.slugs.length < 2) return;
      if (!b.slugs.every(function (s) { return have[s]; })) return;
      var pct = Number(b.bundle_pct) || 0;
      b.slugs.forEach(function (s) { if (pct > (out[s] || 0)) out[s] = pct; });
    });
    return out;
  };

  function fail(err) {
    if (err) console.error('[coldd] Failed to load live product catalog, falling back to empty:', err);
    window.__CATALOG = [];
    window.__REVIEWS = [];
    window.__POSTS = []; window.__TUTORIALS = []; window.__RELEASES = [];
    window.__ACTIVE_SALE = null;
    window.__BUNDLES = [];
    window.__ADDONS = {}; window.__ADDON_BY_ID = {}; window.__ADDONS_OK = false;
    loadDependents();
  }

  if (!window.coldSupabase) { fail(); return; }

  // blog.js (Blog/Tutorials/Releases pages) is the only consumer of
  // post/tutorial/release content - skip that part of the query on pages
  // that don't load it. The sale-event announcement bar is sitewide, so
  // it's always fetched.
  var dataThenAttr = (thisScript && thisScript.getAttribute('data-then')) || '';
  var needsContent = dataThenAttr.indexOf('blog.js') >= 0;
  var contentTypes = needsContent ? ['post', 'tutorial', 'release', 'sale_event'] : ['sale_event'];
  var PRODUCT_PUBLIC_COLS = 'id, slug, title, description, long_description, image, gallery, video, cat, subcat, platform, page, tech, price_usd, was_price, robux_price, robux_disabled, test_url, resell_available, resell_price_usd, resell_robux_price, roblox_gamepass_id, roblox_universe_id, version, versions, changelog, last_released_version, featured, featured_order, priority, rating, reviews_count, is_active, weekly_deal, weekly_deal_auto, weekly_deal_excluded, weekly_deal_pct, created_at, updated_at';
  var contentQuery = window.coldSupabase.from('content').select('*').in('type', contentTypes).eq('visible', true).order('created_at', { ascending: false }).limit(20000);

  // Popularity ranking: started together with everything else on pages that use it.
  if (dataThenAttr.indexOf('app.js') >= 0) {
    // .then() sends it now: a Supabase query only runs once something reads it.
    try { window.__demandP = window.coldSupabase.rpc('catalog_demand_signals', {}).then(function (r) { return r; }); } catch (e) {}
  }

  // The store data from this visitor's previous page (up to 15 minutes old)
  // draws this page at once; the fresh copy still loads behind it and is kept
  // for the next page. The database is in Frankfurt, so a fresh read takes 1-2 s
  // from Australia; without this every page waited for it.
  var CACHE_KEY = 'coldd_catalog_cache_v1:' + contentTypes.join(',');
  var CACHE_MAX_AGE = 15 * 60 * 1000;
  var cached = null;
  try {
    var raw = localStorage.getItem(CACHE_KEY);
    if (raw) { cached = JSON.parse(raw); if (!cached || !cached.r || Date.now() - cached.at > CACHE_MAX_AGE) cached = null; }
  } catch (e) { cached = null; }
  function saveCache(results) {
    if (!results || results.some(function (x) { return !x || x.error; })) return;
    var save = function () {
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), r: results.map(function (x) { return { data: x.data }; }) })); } catch (e) {}
    };
    if (window.requestIdleCallback) window.requestIdleCallback(save, { timeout: 3000 }); else setTimeout(save, 500);
  }

  var fresh = Promise.all([
    // Explicit columns, not '*': products.storage_path (the internal download
    // path) is not readable by the public API, so a '*' select would be refused.
    window.coldSupabase.from('products').select(PRODUCT_PUBLIC_COLS).eq('is_active', true).limit(20000),
    window.coldSupabase
      .from('reviews')
      .select('id, stars, text, created_at, reply, reply_at, user_name, byline, avatar_url, source, recommended, home_pin, listing_name, products(slug)')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(20000),
    contentQuery,
    window.coldSupabase.from('bundle_deals')
      .select('token, slug, title, description, cover_slug, image, slugs, bundle_pct, home_featured, home_order')
      .eq('source', 'curated').eq('active', true).order('created_at', { ascending: false }).limit(200),
    // Per-product add-ons. A failure here (or the table not existing yet) must never
    // break the catalog, so it resolves to an empty list instead of rejecting.
    window.coldSupabase.from('product_addons')
      .select('id, product_id, title, description, price_usd, price_robux, file_name, has_file, sort_order')
      .eq('active', true).order('sort_order', { ascending: true }).limit(2000)
      .then(function (r) { return r; }, function () { return { data: [], error: true }; })
  ]);
  fresh.then(saveCache, function () {});
  (cached ? Promise.resolve(cached.r.map(function (x) { return { data: x.data, error: null }; })) : fresh)
    .then(function (results) {
      var prodRes = results[0], revRes = results[1], contentRes = results[2], bundleRes = results[3], addonRes = results[4];
      window.__BUNDLES = (bundleRes && !bundleRes.error && bundleRes.data) ? bundleRes.data : [];
      loadBundleDemand();
      if (prodRes.error) { fail(prodRes.error); return; }
      window.__CATALOG = (prodRes.data || []).map(toCard);
      window.__CATALOG_OK = true; // distinguishes a real (possibly empty) catalog from a failed fetch
      buildAddons((addonRes && !addonRes.error && addonRes.data) ? addonRes.data : [], !!(addonRes && !addonRes.error));
      if (revRes.error) { console.error('[coldd] Failed to load reviews:', revRes.error); window.__REVIEWS = []; }
      else window.__REVIEWS = (revRes.data || []).map(toReview);
      if (contentRes.error) {
        console.error('[coldd] Failed to load content:', contentRes.error);
        window.__POSTS = []; window.__TUTORIALS = []; window.__RELEASES = []; window.__ACTIVE_SALE = null;
      } else {
        var rows = (contentRes.data || []).map(toContentEntry);
        function byType(t) { return rows.filter(function (r) { return r.__type === t; }); }
        window.__POSTS = byType('post');
        window.__TUTORIALS = byType('tutorial');
        window.__RELEASES = byType('release');
        window.__ACTIVE_SALE = pickActiveSale(byType('sale_event'));
      }
      loadDependents();
    })
    .catch(fail);
})();

/* Character limits on every text field. Fields in the HTML carry a maxlength already; this covers
   fields created by script later (modals, admin tables, editors) so no input or textarea is ever
   unbounded. The server enforces limits again, so this is the first line, not the only one. */
(function () {
  var LIMITS = { text: 200, email: 254, password: 128, url: 2048, tel: 32, search: 200 };
  var SKIP = { hidden: 1, checkbox: 1, radio: 1, file: 1, submit: 1, button: 1, range: 1, color: 1, date: 1, 'datetime-local': 1, number: 1, image: 1, reset: 1 };
  function limit(el) {
    if (el.hasAttribute('maxlength')) return;
    if (el.tagName === 'TEXTAREA') { el.maxLength = /^\/admin(\/|$)/.test(location.pathname) ? 20000 : 5000; return; }
    var t = (el.getAttribute('type') || 'text').toLowerCase();
    if (SKIP[t]) return;
    if (LIMITS[t]) el.maxLength = LIMITS[t];
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches('input,textarea')) limit(root);
    var list = root.querySelectorAll('input:not([maxlength]),textarea:not([maxlength])');
    for (var i = 0; i < list.length; i++) limit(list[i]);
  }
  function start() {
    scan(document);
    if (!window.MutationObserver) return;
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) if (added[j].nodeType === 1) scan(added[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* Page-change veil: the page fades into a blur with a spinner while the next page loads.
   - Every page change (link, script redirect, reload) shows it straight away, with no added delay; the
     old page stays on screen until the new one is ready, so the blur covers exactly that wait.
   - Big transitions (into the admin panel or the dashboard from elsewhere) also hold for a beat first.
   - Callers can show it with a message, e.g. checkout's "Taking you to secure checkout".
   It can never get stuck: it hides when a "leave this page?" prompt is about to appear, when the page is
   restored from the back/forward cache, and after a safety timeout if no navigation happened. */
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var veil = null, msgEl = null, safety = null;
  function build() {
    if (veil) return veil;
    veil = document.createElement('div');
    veil.className = 'cold-veil';
    veil.setAttribute('aria-hidden', 'true');
    veil.innerHTML = '<span class="cold-veil-spin"></span><span class="cold-veil-msg"></span>';
    msgEl = veil.querySelector('.cold-veil-msg');
    document.body.appendChild(veil);
    return veil;
  }
  function hide() { clearTimeout(safety); if (veil) veil.classList.remove('on'); }
  function on(msg, quick, safetyMs) {
    var v = build();
    msgEl.textContent = msg || '';
    v.classList.toggle('has-msg', !!msg);
    v.classList.toggle('quick', !!quick);
    void v.offsetWidth;
    v.classList.add('on');
    clearTimeout(safety);
    safety = setTimeout(hide, safetyMs || 12000);
    // A page that asks "leave this page?" (uploads running, payment pending) must not sit blurred
    // behind the prompt. Added now, this runs after every other beforeunload handler.
    window.addEventListener('beforeunload', function (e) { if (e.defaultPrevented || e.returnValue) hide(); }, { once: true });
  }
  function isOn() { return !!(veil && veil.classList.contains('on')); }
  window.__coldVeil = {
    // Fade in over 0.5s, hold, then run go(). hold defaults to about a second.
    run: function (go, holdMs) {
      if (reduce) { go(); return; }
      on('', false);
      setTimeout(go, 500 + (holdMs == null ? 900 : holdMs));
    },
    // Show now (quick fade), optionally with a line of text. Call hide() if the navigation is called off.
    show: function (msg, safetyMs) { on(msg, true, safetyMs); },
    hide: hide
  };

  var BIG = /^\/(admin|dashboard)(\/|$)/;
  var FILE = /\.(zip|rar|7z|rbxm|rbxl|rbxmx|pdf|png|jpe?g|gif|webp|mp4|txt|csv|json|docx?)$/i;
  function leavesPage(u) {
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (FILE.test(u.pathname)) return false;
    return !(u.origin === location.origin && u.pathname === location.pathname && u.search === location.search);
  }
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin) return;
    var there = BIG.exec(u.pathname), here = BIG.exec(location.pathname);
    if (!there || (here && here[1] === there[1])) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    window.__coldVeil.run(function () { location.href = u.href; });
  }, true);

  if (window.navigation && typeof window.navigation.addEventListener === 'function') {
    // Navigation API: one hook for links, location.href redirects and form posts alike.
    window.navigation.addEventListener('navigate', function (e) {
      if (isOn() || e.hashChange || e.downloadRequest || !e.destination || e.destination.sameDocument) return;
      var u;
      try { u = new URL(e.destination.url); } catch (x) { return; }
      if (e.navigationType !== 'reload' && !leavesPage(u)) return;
      on('', true);
    });
  } else {
    // Older browsers: same-tab link clicks that nothing else handled (this runs last, on window).
    window.addEventListener('click', function (e) {
      if (isOn() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      var u;
      try { u = new URL(a.href, location.href); } catch (x) { return; }
      if (leavesPage(u)) on('', true);
    });
  }
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) hide(); });
})();
