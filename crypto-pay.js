(function () {
  'use strict';

  var root = document.getElementById('cpRoot');
  if (!root) return;

  var params = new URLSearchParams(location.search);
  var orderId = params.get('order') || '';
  var token = params.get('t') || '';
  var FN = 'create-crypto-charge';

  var S = { order: null, coins: null, pay: null, live: null, timer: 0, tick: 0, done: false, busy: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) { return '$' + (Number(n) || 0).toFixed(2); }

  var IC = {
    copy: '<svg viewBox="0 -960 960 960" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z"/></svg>',
    check: '<svg viewBox="0 -960 960 960" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z"/></svg>',
    back: '<svg viewBox="0 -960 960 960" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z"/></svg>',
    clock: '<svg viewBox="0 -960 960 960" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="m612-292 56-56-148-148v-184h-80v216l172 172ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-400Zm0 320q133 0 226.5-93.5T800-480q0-133-93.5-226.5T480-800q-133 0-226.5 93.5T160-480q0 133 93.5 226.5T480-160Z"/></svg>'
  };

  var QR = (function () {
    var EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
    var BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
    var TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
    var ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

    function mul(x, y) {
      var z = 0;
      for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
      return z & 0xff;
    }
    function divisor(degree) {
      var r = []; for (var i = 0; i < degree - 1; i++) r.push(0); r.push(1);
      var root = 1;
      for (var k = 0; k < degree; k++) {
        for (var j = 0; j < r.length; j++) { r[j] = mul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
        root = mul(root, 2);
      }
      return r;
    }
    function remainder(data, div) {
      var r = div.map(function () { return 0; });
      data.forEach(function (b) {
        var f = b ^ r.shift(); r.push(0);
        div.forEach(function (c, i) { r[i] ^= mul(c, f); });
      });
      return r;
    }
    function bit(x, i) { return ((x >>> i) & 1) !== 0; }

    function encode(text) {
      var bytes = Array.prototype.slice.call(new TextEncoder().encode(text));
      var ver = 0, dataCw = 0;
      for (var v = 1; v <= 10; v++) {
        var cw = TOTAL[v] - EC[v] * BLOCKS[v];
        if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cw * 8) { ver = v; dataCw = cw; break; }
      }
      if (!ver) return null;

      var bits = [];
      function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
      put(4, 4); put(bytes.length, ver < 10 ? 8 : 16);
      bytes.forEach(function (b) { put(b, 8); });
      put(0, Math.min(4, dataCw * 8 - bits.length));
      put(0, (8 - bits.length % 8) % 8);
      for (var pad = 0xec; bits.length < dataCw * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
      var data = [];
      for (var b = 0; b < bits.length; b += 8) { var x = 0; for (var k = 0; k < 8; k++) x = (x << 1) | bits[b + k]; data.push(x); }

      var nb = BLOCKS[ver], ecLen = EC[ver], raw = TOTAL[ver];
      var shortCount = nb - raw % nb, shortLen = Math.floor(raw / nb);
      var div = divisor(ecLen), blocks = [], at = 0;
      for (var i = 0; i < nb; i++) {
        var d = data.slice(at, at + shortLen - ecLen + (i < shortCount ? 0 : 1));
        at += d.length;
        var ec = remainder(d, div);
        if (i < shortCount) d.push(0);
        blocks.push(d.concat(ec));
      }
      var cws = [];
      for (var c = 0; c < blocks[0].length; c++) {
        for (var j = 0; j < nb; j++) {
          if (c !== shortLen - ecLen || j >= shortCount) cws.push(blocks[j][c]);
        }
      }

      var size = ver * 4 + 17;
      var mod = [], fn = [];
      for (var y = 0; y < size; y++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
      function setF(x, y, dark) { mod[y][x] = dark; fn[y][x] = true; }

      for (var t = 0; t < size; t++) { setF(6, t, t % 2 === 0); setF(t, 6, t % 2 === 0); }
      [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (p) {
        for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy)), xx = p[0] + dx, yy = p[1] + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, dist !== 2 && dist !== 4);
        }
      });
      var al = ALIGN[ver], na = al.length;
      for (var ai = 0; ai < na; ai++) for (var aj = 0; aj < na; aj++) {
        if ((ai === 0 && aj === 0) || (ai === 0 && aj === na - 1) || (ai === na - 1 && aj === 0)) continue;
        for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) setF(al[ai] + ax, al[aj] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1);
      }
      function format(mask) {
        var dat = (0 << 3) | mask, rem = dat;
        for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        var f = ((dat << 10) | rem) ^ 0x5412;
        for (var a = 0; a <= 5; a++) setF(8, a, bit(f, a));
        setF(8, 7, bit(f, 6)); setF(8, 8, bit(f, 7)); setF(7, 8, bit(f, 8));
        for (var a2 = 9; a2 < 15; a2++) setF(14 - a2, 8, bit(f, a2));
        for (var a3 = 0; a3 < 8; a3++) setF(size - 1 - a3, 8, bit(f, a3));
        for (var a4 = 8; a4 < 15; a4++) setF(8, size - 15 + a4, bit(f, a4));
        setF(8, size - 8, true);
      }
      format(0);
      if (ver >= 7) {
        var rem = ver;
        for (var r = 0; r < 12; r++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
        var vb = (ver << 12) | rem;
        for (var q = 0; q < 18; q++) {
          var bt = bit(vb, q), aa = size - 11 + q % 3, bb = Math.floor(q / 3);
          setF(aa, bb, bt); setF(bb, aa, bt);
        }
      }

      var n = 0;
      for (var right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < size; vert++) {
          for (var s = 0; s < 2; s++) {
            var cx = right - s, up = ((right + 1) & 2) === 0, cy = up ? size - 1 - vert : vert;
            if (!fn[cy][cx] && n < cws.length * 8) { mod[cy][cx] = bit(cws[n >>> 3], 7 - (n & 7)); n++; }
          }
        }
      }

      function maskOn(m, x, y) {
        switch (m) {
          case 0: return (x + y) % 2 === 0;
          case 1: return y % 2 === 0;
          case 2: return x % 3 === 0;
          case 3: return (x + y) % 3 === 0;
          case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
          case 5: return (x * y) % 2 + (x * y) % 3 === 0;
          case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
          default: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
        }
      }
      function applyMask(m) {
        for (var yy = 0; yy < size; yy++) for (var xx = 0; xx < size; xx++) if (!fn[yy][xx] && maskOn(m, xx, yy)) mod[yy][xx] = !mod[yy][xx];
      }
      function penalty() {
        var p = 0, dark = 0;
        function lines(get) {
          for (var a = 0; a < size; a++) {
            var run = 1, str = '';
            for (var b = 0; b < size; b++) {
              var v = get(a, b);
              str += v ? '1' : '0';
              if (b > 0) { if (v === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
            }
            var w = '0000' + str + '0000', idx = -1;
            while ((idx = w.indexOf('1011101', idx + 1)) !== -1) {
              if (w.substr(idx - 4, 4) === '0000' || w.substr(idx + 7, 4) === '0000') p += 40;
            }
          }
        }
        lines(function (y, x) { return mod[y][x]; });
        lines(function (x, y) { return mod[y][x]; });
        for (var y2 = 0; y2 < size; y2++) for (var x2 = 0; x2 < size; x2++) {
          if (mod[y2][x2]) dark++;
          if (y2 < size - 1 && x2 < size - 1) {
            var c0 = mod[y2][x2];
            if (c0 === mod[y2][x2 + 1] && c0 === mod[y2 + 1][x2] && c0 === mod[y2 + 1][x2 + 1]) p += 3;
          }
        }
        p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
        return p;
      }
      var best = 0, bestP = Infinity;
      for (var m = 0; m < 8; m++) {
        applyMask(m); format(m);
        var pp = penalty();
        if (pp < bestP) { bestP = pp; best = m; }
        applyMask(m);
      }
      applyMask(best); format(best);
      return { size: size, dark: function (x, y) { return mod[y][x]; } };
    }

    function svg(text) {
      var q = encode(text);
      if (!q) return '';
      var quiet = 4, dim = q.size + quiet * 2, d = '';
      for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.dark(x, y)) d += 'M' + (x + quiet) + ' ' + (y + quiet) + 'h1v1h-1z';
      return '<svg viewBox="0 0 ' + dim + ' ' + dim + '" shape-rendering="crispEdges" role="img" aria-label="QR code of the payment address"><rect width="' + dim + '" height="' + dim + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
    }
    return { encode: encode, svg: svg };
  })();
  window.__coldQr = QR;

  var NETWORKS = {
    sol: 'Solana', matic: 'Polygon', polygon: 'Polygon', base: 'Base', trx: 'TRON', eth: 'Ethereum',
    bsc: 'BNB Smart Chain', btc: 'Bitcoin', ltc: 'Litecoin', ton: 'TON', arbitrum: 'Arbitrum', arb: 'Arbitrum',
    op: 'Optimism', optimism: 'Optimism', avaxc: 'Avalanche C-Chain', avax: 'Avalanche', xrp: 'XRP Ledger',
    doge: 'Dogecoin', bch: 'Bitcoin Cash', xlm: 'Stellar', ada: 'Cardano', dot: 'Polkadot', algo: 'Algorand',
    near: 'NEAR', xmr: 'Monero', celo: 'Celo', zksync: 'zkSync Era', linea: 'Linea'
  };
  var NET_SUFFIX = { arbitrum: ['arb'], arb: ['arbitrum'], optimism: ['op'], op: ['optimism'], matic: ['polygon'], polygon: ['matic'], avaxc: ['avax'], eth: ['erc20'], trx: ['trc20'] };
  function netName(code) { var n = String(code || '').toLowerCase(); return NETWORKS[n] || (n ? n.toUpperCase() : ''); }
  function ticker(coin) {
    var c = String(coin.coin || coin.code || '').toLowerCase();
    var m = c.match(/^(usdt|usdc|dai|pyusd|busd|fdusd|tusd)/);
    if (m) return m[1].toUpperCase();
    var net = String(coin.network || '').toLowerCase();
    var ends = net ? [net].concat(NET_SUFFIX[net] || []) : [];
    for (var i = 0; i < ends.length; i++) if (c.length > ends[i].length + 1 && c.slice(-ends[i].length) === ends[i]) return c.slice(0, -ends[i].length).toUpperCase();
    return c.toUpperCase();
  }
  function amountText(n) {
    var v = Number(n);
    if (!isFinite(v)) return '';
    return v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 10 });
  }

  function client() {
    return new Promise(function (resolve, reject) {
      var tries = 0;
      (function wait() {
        if (window.coldSupabase && window.coldSupabase.functions) return resolve(window.coldSupabase);
        if (++tries > 200) return reject(new Error('Could not connect. Refresh the page.'));
        setTimeout(wait, 50);
      })();
    });
  }
  function call(action, extra) {
    var body = { action: action, orderId: orderId, t: token };
    if (extra) Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    return client().then(function (sb) { return sb.functions.invoke(FN, { body: body }); }).then(function (res) {
      var data = res && res.data, error = res && res.error;
      if (!error && data && data.ok) return data;
      function fail(p) {
        var e = new Error((p && p.error) || (error && error.message) || 'Something went wrong. Please try again.');
        e.code = p && p.code; e.minUsd = p && p.minUsd;
        throw e;
      }
      if (error && error.context && typeof error.context.json === 'function') {
        return error.context.json().catch(function () { return null; }).then(fail);
      }
      return fail(data);
    });
  }

  function say(text, kind) {
    var el = $('cpMsg');
    if (!el) return;
    if (!text) { el.className = 'co-msg'; el.innerHTML = ''; return; }
    el.className = 'co-msg show' + (kind === 'err' ? ' err' : '');
    el.innerHTML = text;
  }
  function supportLine() {
    return 'Need help? Message us in <a href="https://discord.gg/coldd" target="_blank" rel="noopener">Discord</a> or email <a href="mailto:support@coldd.dev">support@coldd.dev</a>' +
      (S.order ? ' with order <strong>' + esc(S.order.short) + '</strong>' : '') + '.';
  }

  function renderSummary() {
    var o = S.order;
    if (!o) return;
    $('cpOrderNo').textContent = 'Order ' + o.short;
    $('cpItems').innerHTML = o.items.map(function (i) {
      return '<div class="cp-item"><span class="cp-item-title">' + esc(i.title) + (i.qty > 1 ? ' <span class="cp-item-qty">x' + i.qty + '</span>' : '') +
        (i.addon ? ' <span class="cp-item-qty">Add-on</span>' : '') + '</span><span class="cp-item-amt">' + usd(i.usd * (i.qty || 1)) + '</span></div>';
    }).join('');
    var off = Math.round((o.items.reduce(function (s, i) { return s + i.usd * (i.qty || 1); }, 0) - o.totalUsd) * 100) / 100;
    if ($('cpDiscLine')) {
      $('cpDiscLine').hidden = !(off > 0);
      $('cpDisc').textContent = '-' + usd(off);
    }
    $('cpTotal').textContent = usd(o.totalUsd);
    var creditRow = $('cpCreditLine');
    creditRow.hidden = !(o.creditUsd > 0);
    $('cpTotalLine').hidden = !(o.creditUsd > 0);
    $('cpCredit').textContent = '-' + usd(o.creditUsd);
    $('cpDue').textContent = usd(o.dueUsd) + ' USD';
    $('cpBack').href = o.cancelUrl;
  }

  function showPicker() {
    $('cpPay').hidden = true;
    $('cpPick').hidden = false;
    say('');
    if (S.pay) (S.coins || []).forEach(function (c) { if (c.code === S.pay.coin) S.openCoin = ticker(c); });
    if (S.coins) { renderCoins(); return; }
    $('cpCoins').innerHTML = '<p class="co-hint">Loading coins…</p>';
    call('coins').then(function (d) {
      S.coins = d.coins || [];
      if (S.pay) S.coins.forEach(function (c) { if (c.code === S.pay.coin) S.openCoin = ticker(c); });
      renderCoins();
      var search = $('cpSearch');
      if (search && S.coins.length > 8) search.hidden = false;
    }).catch(function (e) {
      $('cpCoins').innerHTML = '';
      say(esc(e.message) + ' ' + supportLine(), 'err');
    });
  }

  function baseName(c) {
    var m = String(c.name || '').match(/^(.+?)\s*\(([^()]*)\)\s*$/);
    if (!m) return String(c.name || '');
    var inside = m[2].toLowerCase(), net = String(c.network || '').toLowerCase();
    return inside === net || inside === netName(net).toLowerCase() ? m[1] : String(c.name);
  }
  function coinGroups() {
    var by = {}, list = [];
    (S.coins || []).forEach(function (c) {
      var t = ticker(c);
      if (!by['$' + t]) { by['$' + t] = { ticker: t, coins: [] }; list.push(by['$' + t]); }
      by['$' + t].coins.push(c);
    });
    list.forEach(function (g) {
      var main = g.coins.filter(function (c) { return String(c.code).toLowerCase() === g.ticker.toLowerCase(); })[0] ||
        g.coins.filter(function (c) { return String(c.network).toLowerCase() === 'eth'; })[0] || g.coins[0];
      g.logo = main.logo;
      g.name = g.coins.length > 1 ? String(main.name || '').replace(/\s*\([^()]*\)\s*$/, '') : baseName(main);
    });
    return list;
  }
  function isLow(c) { return c.minUsd != null && c.minUsd > (S.order ? S.order.dueUsd : 0); }
  function coinLogo(src) {
    return '<span class="co-pay-ic">' + (src ? '<img src="' + esc(src) + '" alt="" width="26" height="26" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '</span>';
  }
  function coinRow(c, logo, name, sub, cls) {
    var low = isLow(c), cur = S.pay && S.pay.coin === c.code;
    return '<button type="button" class="co-pay-btn cp-coin' + (cls || '') + (low ? ' co-pay-disabled' : '') + (cur ? ' active' : '') + '" data-coin="' + esc(c.code) + '"' +
      (low ? ' aria-disabled="true"' : '') + '>' + coinLogo(logo) +
      '<span class="co-pay-tx"><span class="co-pay-name">' + esc(name) + '</span>' + (sub ? '<span class="co-pay-sub">' + esc(sub) + '</span>' : '') + '</span>' +
      '<span class="co-pay-amt' + (!low && /^(usdc|usdt)?(sol|matic|polygon|pol)$/i.test(c.code) ? ' cp-low-fee">Lowest fees' : '">' + (low ? 'Min ' + usd(c.minUsd) : '')) + '</span></button>';
  }

  function renderCoins() {
    var list = $('cpCoins');
    var q = (($('cpSearch') || {}).value || '').trim().toLowerCase();
    if (!(S.coins || []).length) { list.innerHTML = '<p class="co-hint">No coins are available right now. ' + supportLine() + '</p>'; return; }
    var groups = coinGroups().map(function (g) {
      var whole = !q || (g.ticker + ' ' + g.name).toLowerCase().indexOf(q) !== -1;
      g.shown = whole ? g.coins : g.coins.filter(function (c) {
        return (c.name + ' ' + c.code + ' ' + netName(c.network)).toLowerCase().indexOf(q) !== -1;
      });
      g.byNet = !whole;
      return g;
    }).filter(function (g) { return g.shown.length; });
    if (!groups.length) { list.innerHTML = '<p class="co-hint">No coins match your search.</p>'; return; }
    list.innerHTML = groups.map(function (g, n) {
      if (g.coins.length === 1) {
        var c = g.coins[0], net = netName(c.network);
        return coinRow(c, c.logo, g.ticker, g.name + (net && g.name.toLowerCase().indexOf(net.toLowerCase()) === -1 ? ' · ' + net : ''));
      }
      var open = q ? g.byNet || groups.length === 1 : S.openCoin === g.ticker;
      var allLow = g.coins.every(isLow);
      var cur = S.pay && g.coins.some(function (c) { return c.code === S.pay.coin; });
      return '<div class="cp-group' + (open ? ' open' : '') + '">' +
        '<button type="button" class="co-pay-btn cp-coin cp-coin-head' + (cur ? ' active' : '') + '" data-group="' + esc(g.ticker) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="cpNets' + n + '">' +
        coinLogo(g.logo) + '<span class="co-pay-tx"><span class="co-pay-name">' + esc(g.ticker) + '</span><span class="co-pay-sub">' + esc(g.name) + '</span></span>' +
        '<span class="co-pay-amt">' + (allLow ? 'Min ' + usd(Math.min.apply(null, g.coins.map(function (c) { return c.minUsd; }))) : g.coins.length + ' networks') + '</span></button>' +
        '<div class="cp-nets" id="cpNets' + n + '" role="group" aria-label="Choose the network for ' + esc(g.ticker) + '"' + (open ? '' : ' hidden') + '>' +
        '<p class="cp-nets-label">Choose the network</p>' +
        g.shown.map(function (c) {
          var label = netName(c.network) || c.name;
          var twin = g.coins.some(function (o) { return o !== c && (netName(o.network) || o.name) === label; });
          return coinRow(c, c.logo, label, twin ? c.name : '', ' cp-net-opt');
        }).join('') + '</div></div>';
    }).join('');
  }
  function toggleGroup(head) {
    var box = head.closest('.cp-group'), open = !box.classList.contains('open');
    Array.prototype.forEach.call($('cpCoins').querySelectorAll('.cp-group'), function (g) {
      var on = open && g === box;
      g.classList.toggle('open', on);
      g.querySelector('.cp-coin-head').setAttribute('aria-expanded', on ? 'true' : 'false');
      g.querySelector('.cp-nets').hidden = !on;
    });
    S.openCoin = open ? head.getAttribute('data-group') : '';
    if (!open) return;
    var list = $('cpCoins'), lr = list.getBoundingClientRect(), br = box.getBoundingClientRect();
    if (br.top < lr.top || br.height > lr.height) list.scrollTop += br.top - lr.top;
    else if (br.bottom > lr.bottom) list.scrollTop += br.bottom - lr.bottom;
  }

  function pickCoin(code, btn, renew) {
    if (S.busy) return;
    S.busy = true;
    say('');
    var amt = btn && btn.querySelector('.co-pay-amt');
    var prev = amt ? amt.textContent : '';
    if (btn) btn.classList.add('cp-busy');
    if (amt) amt.textContent = 'Getting address…';
    call('pay', renew ? { coin: code, renew: true } : { coin: code }).then(function (d) {
      S.busy = false;
      showPay(d.pay, d.live);
    }).catch(function (e) {
      S.busy = false;
      if (btn) btn.classList.remove('cp-busy');
      if (amt) amt.textContent = prev;
      if (e.code === 'TOO_SMALL') {
        (S.coins || []).forEach(function (c) { if (c.code === code && e.minUsd) c.minUsd = e.minUsd; });
        renderCoins();
      }
      if (e.code === 'PAID') { finish(); return; }
      say(esc(e.message) + (e.code === 'TOO_SMALL' ? '' : ' ' + supportLine()), 'err');
    });
  }

  function copyBtn(value, label) {
    return '<button type="button" class="cp-copy" data-copy="' + esc(value) + '" aria-label="Copy ' + esc(label) + '">' + IC.copy + '<span>Copy</span></button>';
  }

  function showPay(pay, live) {
    if (!pay) { showPicker(); return; }
    S.pay = pay;
    S.live = live || { status: 'waiting', actuallyPaid: 0 };
    $('cpPick').hidden = true;
    $('cpPay').hidden = false;
    var tk = ticker(pay), net = netName(pay.network), amount = amountText(pay.amount);
    $('cpPayCoin').innerHTML = (pay.logo ? '<img src="' + esc(pay.logo) + '" alt="" width="30" height="30" referrerpolicy="no-referrer" onerror="this.remove()">' : '') +
      '<span><strong>' + esc(tk) + '</strong>' + (net ? '<span class="cp-net">on ' + esc(net) + '</span>' : '') + '</span>';
    $('cpAmount').innerHTML = '<span class="cp-val cp-amt">' + esc(amount) + ' <span class="cp-tk">' + esc(tk) + '</span></span>' + copyBtn(amount, 'amount');
    $('cpAddress').innerHTML = '<span class="cp-val cp-mono">' + esc(pay.address) + '</span>' + copyBtn(pay.address, 'address');
    var extraRow = $('cpExtraRow');
    extraRow.hidden = !pay.extraId;
    if (pay.extraId) $('cpExtra').innerHTML = '<span class="cp-val cp-mono">' + esc(pay.extraId) + '</span>' + copyBtn(pay.extraId, 'memo');
    $('cpQr').innerHTML = QR.svg(pay.address);
    $('cpWarn').innerHTML = 'Send exactly <strong>' + esc(amount) + ' ' + esc(tk) + '</strong>' + (net ? ' on <strong>' + esc(net) + '</strong>' : '') +
      ', in one transfer. Any other coin or network can be lost.' + (pay.extraId ? ' Include the memo.' : '');
    renderStatus();
    startPolling();
  }

  var STATUS = {
    waiting: ['wait', 'Waiting for your payment'],
    confirming: ['seen', 'Payment received. Waiting for network confirmations'],
    confirmed: ['ok', 'Payment confirmed. Finishing your order'],
    sending: ['ok', 'Payment confirmed. Finishing your order'],
    finished: ['ok', 'Payment confirmed. Finishing your order'],
    partially_paid: ['bad', 'Payment short'],
    expired: ['bad', 'This payment window closed before a payment arrived'],
    failed: ['bad', 'This payment failed'],
    refunded: ['bad', 'This payment was refunded']
  };

  function renderStatus() {
    var st = (S.live && S.live.status) || 'waiting';
    var m = STATUS[st] || STATUS.waiting;
    var el = $('cpStatus');
    el.className = 'cp-status cp-status--' + m[0];
    var extra = '';
    if (st === 'partially_paid' && S.pay) {
      extra = '<p class="cp-status-note"><strong>' + esc(amountText(S.live.actuallyPaid)) + '</strong> of ' + esc(amountText(S.pay.amount)) + ' ' + esc(ticker(S.pay)) + ' arrived. ' + supportLine() + '</p>';
    } else if (st === 'expired' || st === 'failed') {
      extra = '<p class="cp-status-note">Nothing was taken. <button type="button" class="lnk-btn" id="cpRenew">Get a new address</button></p>';
    } else if (st === 'refunded') {
      extra = '<p class="cp-status-note">' + supportLine() + '</p>';
    }
    el.innerHTML = '<span class="cp-dot" aria-hidden="true"></span><span class="cp-status-text">' + esc(m[1]) + '</span><span class="cp-timer" id="cpTimer"></span>' + extra;
    tickTimer();
    $('cpChange').hidden = !(st === 'waiting' || st === 'expired' || st === 'failed');
  }

  function tickTimer() {
    var el = $('cpTimer');
    if (!el || !S.pay) return;
    var st = (S.live && S.live.status) || 'waiting';
    var exp = Date.parse(S.pay.expiresAt || '');
    if (st !== 'waiting' || !isFinite(exp)) { el.innerHTML = ''; return; }
    var left = Math.max(0, Math.floor((exp - Date.now()) / 1000));
    if (left <= 0) {
      el.innerHTML = '<button type="button" class="lnk-btn" id="cpRenew">Get a new address</button>';
      return;
    }
    var h = Math.floor(left / 3600), mm = Math.floor(left % 3600 / 60), ss = left % 60;
    el.innerHTML = IC.clock + '<span>' + (h ? h + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0') + '</span>';
    el.title = 'Time left to send the payment';
  }

  function startPolling() {
    stopPolling();
    S.tick = setInterval(tickTimer, 1000);
    schedule();
  }
  function stopPolling() {
    clearTimeout(S.timer); S.timer = 0;
    clearInterval(S.tick); S.tick = 0;
  }
  function schedule() {
    clearTimeout(S.timer);
    S.timer = setTimeout(poll, document.hidden ? 15000 : 5000);
  }
  function poll() {
    if (S.done) return;
    call('status').then(function (d) {
      if (d.order) { S.order = d.order; renderSummary(); }
      if (d.paid) { finish(); return; }
      if (d.closed) { closed(d.closed); return; }
      if (d.live) {
        var was = S.live && S.live.status;
        S.live = d.live;
        if (d.live.status !== was) renderStatus();
      }
      schedule();
    }).catch(function () { schedule(); });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.timer) { clearTimeout(S.timer); poll(); } });

  function successUrl() {
    return '/success/?provider=crypto&orderId=' + encodeURIComponent(orderId) + (token ? '&t=' + encodeURIComponent(token) : '');
  }
  function finish() {
    if (S.done) return;
    S.done = true;
    stopPolling();
    $('cpPick').hidden = true;
    $('cpPay').hidden = true;
    $('cpDone').hidden = false;
    setTimeout(function () { location.replace(successUrl()); }, 1200);
  }
  function closed(status) {
    S.done = true;
    stopPolling();
    $('cpPick').hidden = true;
    $('cpPay').hidden = true;
    say('This order is no longer open (' + esc(status) + '). <a href="/checkout/">Start again from checkout</a>. ' + supportLine(), 'err');
  }

  root.addEventListener('click', function (e) {
    var coin = e.target.closest('.cp-coin');
    if (coin) {
      if (coin.hasAttribute('data-group')) { toggleGroup(coin); return; }
      if (coin.classList.contains('co-pay-disabled')) {
        var c = (S.coins || []).filter(function (x) { return x.code === coin.getAttribute('data-coin'); })[0];
        var multi = coin.classList.contains('cp-net-opt');
        if (c) say(esc(ticker(c)) + (multi ? ' on ' + esc(netName(c.network) || c.name) : '') + ' needs an order of at least ' + usd(c.minUsd) + '. Pick another ' + (multi ? 'network or coin.' : 'coin.'), 'err');
        return;
      }
      pickCoin(coin.getAttribute('data-coin'), coin, false);
      return;
    }
    var cp = e.target.closest('.cp-copy');
    if (cp) {
      var val = cp.getAttribute('data-copy');
      var done = function () {
        cp.classList.add('is-done');
        cp.innerHTML = IC.check + '<span>Copied</span>';
        setTimeout(function () { cp.classList.remove('is-done'); cp.innerHTML = IC.copy + '<span>Copy</span>'; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(val).then(done, function () { legacyCopy(val); done(); });
      else { legacyCopy(val); done(); }
      return;
    }
    if (e.target.closest('#cpChange')) { showPicker(); return; }
    if (e.target.closest('#cpRenew') && S.pay) { pickCoin(S.pay.coin, null, true); }
  });
  function legacyCopy(v) {
    var ta = document.createElement('textarea');
    ta.value = v; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
  }
  var search = $('cpSearch');
  if (search) search.addEventListener('input', renderCoins);

  function start() {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
      $('cpLoading').hidden = true;
      say('This payment link is incomplete. <a href="/checkout/">Go back to checkout</a>.', 'err');
      return;
    }
    call('status').then(function (d) {
      $('cpLoading').hidden = true;
      S.order = d.order;
      renderSummary();
      $('cpSide').hidden = false;
      if (d.paid) { finish(); return; }
      if (d.closed) { closed(d.closed); return; }
      if (d.pay) showPay(d.pay, d.live);
      else showPicker();
    }).catch(function (e) {
      $('cpLoading').hidden = true;
      if (e.code === 'SIGN_IN_REQUIRED') {
        say('Sign in with the account you used at checkout to see this payment. <button type="button" class="lnk-btn" id="cpSignIn">Sign in</button>', 'err');
        var b = $('cpSignIn');
        if (b) b.addEventListener('click', function () { var a = $('accountBtn'); if (a) a.click(); });
        client().then(function (sb) {
          sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_IN') location.reload(); });
        });
        return;
      }
      say(esc(e.message) + ' ' + supportLine(), 'err');
    });
  }
  start();
})();
