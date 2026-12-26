// coldd.dev - serves product pages and their link previews.
//
// Every paid product has a ready-made page at /product/<slug>/index.html (gen-product-pages.py
// rebuilds them from the catalogue every 6 hours) holding its name, price, description, picture
// and Product data. This Worker hands that page out, so Google, AI crawlers and link-preview
// bots, which often run no scripts, get the real product and not an empty shell. app.js then
// fills in live values for visitors exactly as before.
//
// When there is no ready-made page (a product added in the last few hours, or a free one) it
// serves the /product/ shell with the title, description and picture written into the <head>.
// A product that does not exist, or was retired, gets the 404 page with a real 404 status.
//
// Deploy: Cloudflare dashboard -> Workers & Pages -> this worker -> Edit code -> replace
// everything with this file -> Deploy. The route stays as it is (*.coldd.dev/product*).
//
// No secrets required: SUPABASE_ANON_KEY below is the same public anon key
// already embedded in supabase-init.js on every page (protected by RLS, not
// secrecy), so hardcoding it here carries no additional exposure.

const SUPABASE_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7';
const ORIGIN = 'https://coldd.dev';

function escAttr(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

function clamp(text, max) {
  var t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  var cut = t.slice(0, max);
  var sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:.\s]+$/, '') + '…';
}

function absoluteImage(url) {
  if (!url) return ORIGIN + '/banner.jpg';
  if (/^https?:\/\//.test(url)) return url;
  return ORIGIN + (url.charAt(0) === '/' ? '' : '/') + url;
}

async function fetchProduct(id) {
  var url = SUPABASE_URL + '/rest/v1/products?slug=eq.' + encodeURIComponent(id) +
    '&is_active=eq.true&select=title,description,image,cat,platform&limit=1';
  var res = await fetch(url, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY } });
  if (!res.ok) return null;
  var rows = await res.json();
  var p = rows[0];
  if (!p) return false; // confirmed: no active product with this slug
  return {
    title: p.title + ' - coldd Development',
    description: clamp(p.description || (p.title + ', a ' + (p.cat || 'game') + ' asset for ' + (p.platform || 'Roblox') + ' from coldd.'), 300),
    image: absoluteImage(p.image),
    type: 'product',
    path: '/product/' + encodeURIComponent(id)
  };
}

function rewriteHead(html, meta) {
  var url = ORIGIN + meta.path;
  var replacements = [
    [/<title>[^<]*<\/title>/, '<title>' + escAttr(meta.title) + '</title>'],
    [/<link rel="canonical" href="[^"]*" \/>/, '<link rel="canonical" href="' + escAttr(url) + '" />'],
    [/<meta name="description" content="[^"]*" \/>/, '<meta name="description" content="' + escAttr(meta.description) + '" />'],
    [/<meta property="og:type" content="[^"]*" \/>/, '<meta property="og:type" content="' + escAttr(meta.type) + '" />'],
    [/<meta property="og:url" content="[^"]*" \/>/, '<meta property="og:url" content="' + escAttr(url) + '" />'],
    [/<meta property="og:title" content="[^"]*" \/>/, '<meta property="og:title" content="' + escAttr(meta.title) + '" />'],
    [/<meta property="og:description" content="[^"]*" \/>/, '<meta property="og:description" content="' + escAttr(meta.description) + '" />'],
    [/<meta property="og:image" content="[^"]*" \/>/, '<meta property="og:image" content="' + escAttr(meta.image) + '" />'],
    [/<meta property="og:image:alt" content="[^"]*" \/>/, '<meta property="og:image:alt" content="' + escAttr(meta.title) + '" />'],
    [/<meta name="twitter:title" content="[^"]*" \/>/, '<meta name="twitter:title" content="' + escAttr(meta.title) + '" />'],
    [/<meta name="twitter:description" content="[^"]*" \/>/, '<meta name="twitter:description" content="' + escAttr(meta.description) + '" />'],
    [/<meta name="twitter:image" content="[^"]*" \/>/, '<meta name="twitter:image" content="' + escAttr(meta.image) + '" />']
  ];
  replacements.forEach(function (pair) { html = html.replace(pair[0], pair[1]); });
  // The static tags describe banner.jpg's fixed 1920x1080. A product/post
  // image is a different shape, so stale dimensions would letterbox the card.
  html = html.replace(/<meta property="og:image:width" content="[^"]*" \/>\s*/, '');
  html = html.replace(/<meta property="og:image:height" content="[^"]*" \/>\s*/, '');
  return html;
}

export default {
  async fetch(request, env, ctx) {
    var url = new URL(request.url);

    // The canonical product URL is path-based (/product/<slug>); the old
    // query form (/product?id=<slug>) still resolves for any link that
    // predates the change.
    var prodPath = url.pathname.match(/^\/product\/([^\/]+)\/?$/);
    var isProduct = !!prodPath || url.pathname === '/product' || url.pathname === '/product/';
    if (!isProduct) return fetch(request);

    // cdn.coldd.dev is an alias of the site: its pages belong to coldd.dev.
    if (url.hostname === 'cdn.coldd.dev') return Response.redirect(ORIGIN + url.pathname + url.search, 301);

    var id;
    try { id = prodPath ? decodeURIComponent(prodPath[1]) : url.searchParams.get('id'); } catch (e) { id = null; }
    if (!id) return fetch(request);

    // These are new requests, so they carry the visitor's cookies: while the site is in
    // maintenance the origin only serves pages to holders of the coldd_gate pass, and without
    // the cookie staff and testers got the maintenance screen on every product page.
    var shellHeaders = new Headers();
    var cookie = request.headers.get('cookie');
    if (cookie) shellHeaders.set('cookie', cookie);
    var getPage = function (path) { return fetch(new Request(ORIGIN + path, { headers: shellHeaders })); };

    var lookup = fetchProduct(id).catch(function () { return null; });
    if (prodPath && /^[a-z0-9][a-z0-9-]*$/.test(id)) {
      var both = await Promise.all([getPage('/product/' + id + '/').catch(function () { return null; }), lookup]);
      var page = both[0];
      // both[1] === false: the database says there is no such active product, so skip a page
      // that has not been cleaned up yet and answer 404 below.
      if (page && page.ok && both[1] !== false) {
        var built = await page.text();
        if (built.indexOf('id="ld-product"') > 0) return new Response(built, { status: 200, headers: page.headers });
      } else if (page && page.status === 503) return page; // maintenance screen
    }

    var originResponse = await (prodPath ? getPage('/product/') : fetch(request));
    var contentType = originResponse.headers.get('content-type') || '';
    if (!contentType.includes('text/html') || !originResponse.ok) return originResponse;

    try {
      var meta = await lookup;
      // Confirmed unknown slug: serve the site's own 404 page with a real 404
      // status. (A lookup error, meta === null, still falls back below.)
      if (meta === false && prodPath) {
        var nf = await fetch(ORIGIN + '/404.html');
        if (nf.ok) {
          var nfHeaders = new Headers(nf.headers);
          nfHeaders.set('x-robots-tag', 'noindex');
          return new Response(await nf.text(), { status: 404, headers: nfHeaders });
        }
        return originResponse;
      }
      if (!meta) return originResponse;

      var html = await originResponse.text();
      html = rewriteHead(html, meta);
      var headers = new Headers(originResponse.headers);
      return new Response(html, { status: 200, headers: headers });
    } catch (e) {
      // Any failure (Supabase down, bad data) falls back to the untouched
      // origin response rather than breaking the page.
      return originResponse;
    }
  }
};
