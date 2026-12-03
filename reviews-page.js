(function () {
  var grid = document.getElementById('allReviewsGrid');
  if (!grid || !window.__reviewCardHtml) return;

  function good(r) { return r.stars >= 4 || (!(r.stars > 0) && r.recommended === true); }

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
    var reviews = (window.__REVIEWS || []).filter(good).map(function (r) {
      var product = catalogById[r.productId];
      var critical = window.__reviewCritical ? window.__reviewCritical(r) : r.stars !== 5;
      return { r: r, product: product, low: critical ? 1 : 0, key: Math.pow(Math.random(), 1 / looks(r, product)) };
    }).sort(function (a, b) { return a.low - b.low || b.key - a.key; });
    if (!reviews.length) { grid.innerHTML = '<p class="pd-empty">No reviews yet.</p>'; return; }
    grid.innerHTML = reviews.map(function (x) { return window.__reviewCardHtml(x.r, x.product); }).join('');
    cards = Array.prototype.slice.call(grid.children);
    cards.forEach(function (c, i) { c.__low = reviews[i].low; });
    arrange();
    if (window.__scanReveal) window.__scanReveal(grid);
  }

  var cards = [], laidCols = 0, laidWidth = 0;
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
    var rest = cards.map(function (c, i) { return i; }), order = [];
    while (rest.length) {
      var a = rest.shift(), row = [a];
      while (row.length < n && rest.length) {
        var best = 0, bestCost = Infinity;
        for (var j = 0; j < rest.length; j++) {
          var k = rest[j];
          var cost = Math.abs(h[k] - h[a]) + j * 4 + (cards[k].__low !== cards[a].__low ? 600 : 0);
          if (cost < bestCost) { bestCost = cost; best = j; }
        }
        row.push(rest.splice(best, 1)[0]);
      }
      order = order.concat(row);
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
