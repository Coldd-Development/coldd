(function () {
  var grid = document.getElementById('allReviewsGrid');
  if (!grid || !window.__reviewCardHtml) return;

  function tier(r) {
    var critical = window.__reviewCritical ? window.__reviewCritical(r) : r.stars !== 5;
    if (!critical) return 0;
    if (r.stars >= 4 || (!(r.stars > 0) && r.recommended !== false)) return 1;
    if (r.stars === 3) return 2;
    if (r.stars === 2) return 3;
    return 4;
  }

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function withReply(html, r) {
    var t = r.reply && String(r.reply.text || '').trim();
    if (!t) return html;
    var d = r.reply.date ? new Date(r.reply.date) : null;
    var when = d && !isNaN(d) ? '<time datetime="' + esc(d.toISOString()) + '">' + esc(d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })) + '</time>' : '';
    var box = '<div class="rv-reply"><div class="rv-reply-head"><img src="/logo.png" alt="" width="16" height="16" loading="lazy" /><span>Reply from coldd</span>' + when + '</div><p>' + esc(t) + '</p></div>';
    var at = html.lastIndexOf('</article>');
    return at < 0 ? html : html.slice(0, at) + box + html.slice(at);
  }

  function looks(r, product) {
    var text = String(r.text || '').trim();
    var words = text ? text.split(/\s+/).length : 0;
    var w = Math.min(words, 40) / 40;
    if (words > 90) w *= 0.7;
    if (r.stars === 5 || r.recommended === true) w += 0.3; else if (r.stars === 4) w += 0.1;
    if (r.avatar) w += 0.3;
    if (product) w += 0.2;
    if (/^[A-Z"']/.test(text) && /[.!?)]/.test(text)) w += 0.15;
    return Math.max(0.05, w);
  }

  function topRows(n) { return Math.max(8, Math.ceil(15 / n)); }

  function shuffle(list) {
    for (var s = list.length - 1; s > 0; s--) { var q = Math.floor(Math.random() * (s + 1)), tmp = list[s]; list[s] = list[q]; list[q] = tmp; }
    return list;
  }

  function render() {
    var catalogById = {};
    (window.__CATALOG || []).forEach(function (p) { catalogById[p.id] = p; });
    var all = (window.__REVIEWS || []).map(function (r) {
      var product = catalogById[r.productId];
      var t = tier(r);
      return { r: r, product: product, t: t, low: t >= 2 ? 1 : 0, key: Math.pow(Math.random(), 1 / looks(r, product)) };
    });
    if (!all.length) { grid.innerHTML = '<p class="pd-empty">No reviews yet.</p>'; return; }
    function byKey(a, b) { return b.key - a.key; }
    var n = colCount(), headCount = topRows(n) * n;
    var clean = all.filter(function (x) { return x.t === 0; }).sort(byKey);
    var head = clean.slice(0, headCount);
    var rest = clean.slice(headCount).concat(all.filter(function (x) { return x.t === 1; })).sort(byKey);
    var bad = shuffle(all.filter(function (x) { return x.low; }));
    var at = bad.map(function (x, i) { return Math.floor((i + 0.4 + Math.random() * 0.2) * rest.length / bad.length); });
    var reviews = head.slice(), bi = 0;
    for (var i = 0; i <= rest.length; i++) {
      while (bi < bad.length && at[bi] <= i) reviews.push(bad[bi++]);
      if (i < rest.length) reviews.push(rest[i]);
    }
    grid.innerHTML = reviews.map(function (x) {
      var html = window.__reviewCardHtml(x.r, x.product);
      return x.low ? withReply(html, x.r) : html;
    }).join('');
    cards = Array.prototype.slice.call(grid.children);
    cards.forEach(function (c, i) { c.__low = reviews[i].low; });
    arrange();
    if (window.__scanReveal) window.__scanReveal(grid);
  }

  var cards = [], laidCols = 0, laidWidth = 0;
  function colCount() {
    var t = getComputedStyle(grid).gridTemplateColumns || '';
    if (t === 'none') return 1;
    var m = /repeat\(\s*(\d+)/.exec(t);
    return m ? +m[1] : t.split(' ').filter(Boolean).length;
  }
  function arrange() {
    if (!cards.length) return;
    var n = colCount();
    laidCols = n; laidWidth = grid.clientWidth;
    cards.forEach(function (c) { grid.appendChild(c); });
    Array.prototype.slice.call(grid.children).forEach(function (w) { if (w.className === 'rv-col') grid.removeChild(w); });
    if (n < 2) return;
    grid.style.alignItems = 'start';
    var h = cards.map(function (c) { return c.offsetHeight; });
    grid.style.alignItems = '';
    var known = h.some(function (x) { return x > 0; });
    var gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
    var avg = h.reduce(function (a, b) { return a + b; }, 0) / h.length;
    var cols = [], fill = [];
    for (var c = 0; c < n; c++) {
      var w = document.createElement('div');
      w.className = 'rv-col';
      w.style.cssText = 'display:flex;flex-direction:column;gap:' + gap + 'px;min-width:0';
      cols.push(w); fill.push(0);
    }
    var lastBad = -1;
    cards.forEach(function (card, i) {
      var pick = i % n;
      if (known) {
        var by = fill.map(function (f, k) { return k; }).sort(function (a, b) { return fill[a] - fill[b] || a - b; });
        pick = by[0];
        if (card.__low && pick === lastBad && fill[by[1]] - fill[pick] < avg * 0.75) pick = by[1];
      }
      if (card.__low) lastBad = pick;
      cols[pick].appendChild(card);
      fill[pick] += h[i] + gap;
    });
    cols.forEach(function (w) { grid.appendChild(w); });
  }
  var rt = null;
  function relayout() {
    clearTimeout(rt);
    rt = setTimeout(function () { if (colCount() !== laidCols || Math.abs(grid.clientWidth - laidWidth) > 40) arrange(); }, 150);
  }
  window.addEventListener('resize', relayout);
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(grid);
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(arrange);
})();
