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
    var box = '<div class="pd-rev-reply" style="margin-top:0"><div class="pd-rev-reply-head">coldd team replied</div><p>' + esc(t) + '</p></div>';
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
    topCount = Math.max(15, colCount() * 8);
    var clean = all.filter(function (x) { return x.t === 0; }).sort(byKey);
    var head = clean.slice(0, topCount);
    var rest = clean.slice(topCount).concat(all.filter(function (x) { return x.t === 1; })).sort(byKey);
    var bad = all.filter(function (x) { return x.low; });
    for (var s = bad.length - 1; s > 0; s--) { var q = Math.floor(Math.random() * (s + 1)), tmp = bad[s]; bad[s] = bad[q]; bad[q] = tmp; }
    var at = bad.map(function (x, i) { return Math.floor((i + 0.15 + Math.random() * 0.7) * rest.length / bad.length); });
    var reviews = head.slice(), bi = 0;
    for (var i = 0; i <= rest.length; i++) {
      while (bi < bad.length && at[bi] <= i) reviews.push(bad[bi++]);
      if (i < rest.length) reviews.push(rest[i]);
    }
    grid.innerHTML = reviews.map(function (x) { return withReply(window.__reviewCardHtml(x.r, x.product), x.r); }).join('');
    cards = Array.prototype.slice.call(grid.children);
    cards.forEach(function (c, i) { c.__low = reviews[i].low; });
    arrange();
    if (window.__scanReveal) window.__scanReveal(grid);
  }

  var cards = [], laidCols = 0, laidWidth = 0, topCount = 0;
  function colCount() {
    var t = getComputedStyle(grid).gridTemplateColumns || '';
    return t === 'none' ? 1 : t.split(' ').filter(Boolean).length;
  }
  function arrange() {
    if (!cards.length) return;
    var n = colCount();
    laidCols = n; laidWidth = grid.clientWidth;
    if (n < 2) { cards.forEach(function (c) { grid.appendChild(c); }); return; }
    grid.style.alignItems = 'start';
    var h = cards.map(function (c) { return c.offsetHeight; });
    grid.style.alignItems = '';
    var rest = cards.map(function (c, i) { return i; }), order = [], prevLow = false;
    function lowIn(list) { return list.some(function (x) { return cards[x].__low; }); }
    while (rest.length) {
      var ai = 0;
      if (prevLow) { while (ai < rest.length && cards[rest[ai]].__low) ai++; if (ai >= rest.length) ai = 0; }
      var a = rest.splice(ai, 1)[0], row = [a];
      while (row.length < n && rest.length) {
        var best = 0, bestCost = Infinity;
        for (var j = 0; j < rest.length; j++) {
          var k = rest[j];
          var cost = Math.abs(h[k] - h[a]) + j * 4;
          if (cards[k].__low && (prevLow || order.length + row.length < topCount || lowIn(row))) cost += 1e6;
          if (cost < bestCost) { bestCost = cost; best = j; }
        }
        row.push(rest.splice(best, 1)[0]);
      }
      order = order.concat(row);
      prevLow = lowIn(row);
    }
    order.forEach(function (i) { grid.appendChild(cards[i]); });
  }
  var rt = null;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { if (colCount() !== laidCols || Math.abs(grid.clientWidth - laidWidth) > 40) arrange(); }, 150);
  });
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(arrange);
})();
