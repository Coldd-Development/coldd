"""Shared by gen-product-pages.py, gen-shop-cards.py and gen-sitemap.py: reads the public
catalogue and works out the price a visitor pays today.

Data comes from the public REST endpoint with the publishable key the site itself ships
(protected by RLS, not secrecy).
"""
import json
import math
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone

ORIGIN = 'https://coldd.dev'
SUPABASE_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co'
SUPABASE_KEY = 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7'
TIMEOUT = 20
PAGE = 1000

# is_active products that must never be pre-rendered or listed in the sitemap: test rows,
# staging dupes. Deactivate them in the admin panel when you can.
SKIP_SLUGS = {'guess-the-number-test'}

# Mirrors catSlugFor() in app.js: the shop filter matches the catalogue's own slug.
CAT_SLUG = {
    'Game Templates': 'game-templates',
    'Maps': 'maps',
    'Scripts & UI': 'scripts-ui',
    'Graphics': 'graphics',
    'Buildings': 'buildings',
    'Assets': 'assets',
    'Uniforms & Gear': 'uniforms-gear',
    'Boats': 'boats',
    'Weapons': 'weapons',
    'Vehicles': 'vehicles',
    'Animations & VFX': 'animations-vfx',
}

NETWORK_ERRORS = (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError)


def cat_slug(label):
    label = label or ''
    return CAT_SLUG.get(label, re.sub(r'[^a-z0-9]+', '-', label.lower()).strip('-'))


def fetch(path):
    req = urllib.request.Request(
        SUPABASE_URL + '/rest/v1/' + path,
        headers={'apikey': SUPABASE_KEY, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return json.load(r)


def fetch_products(columns):
    """Every active product. Read in pages: the endpoint returns at most 1,000 rows at a
    time, and the rest would otherwise go missing without an error."""
    rows, offset = [], 0
    while True:
        part = fetch('products?select=%s&is_active=eq.true&order=slug.asc&limit=%d&offset=%d'
                     % (columns, PAGE, offset))
        rows += part
        if len(part) < PAGE:
            break
        offset += PAGE
    return [p for p in rows if p.get('slug') and p['slug'] not in SKIP_SLUGS]


def own_ratings():
    """{slug: [stars, ...]} from reviews left on coldd.dev. Google does not allow a rating
    that counts reviews collected on other marketplaces."""
    out = {}
    for r in fetch('reviews?select=stars,products(slug)&status=eq.approved&source=in.(coldd,Website)&limit=1000'):
        if r.get('products') and r.get('stars'):
            out.setdefault(r['products']['slug'], []).append(r['stars'])
    return out


def is_paid(p):
    return float(p.get('price_usd') or 0) > 0


def active_sale():
    """The running sale event or None. Same rule as pickActiveSale() + __saleEvent() in
    catalog.js: newest visible event whose UTC dates include today, 1 to 90 percent."""
    rows = fetch('content?select=data&type=eq.sale_event&visible=eq.true&order=created_at.desc')
    today = datetime.now(timezone.utc).date().isoformat()
    for row in rows:
        d = row.get('data') or {}
        if not (str(d.get('startDate') or '~') <= today <= str(d.get('endDate') or '')):
            continue
        pct = max(0, min(90, js_round(float(d.get('percentOff') or 0))))
        if not pct:
            return None
        scope = d.get('scope')
        return {
            'pct': pct,
            'scope': scope if scope in ('platform', 'category') else 'sitewide',
            'platform': d.get('platform'),
            'category': d.get('category'),
            'exclude': set(d.get('excludeSlugs') or []),
            'ends': str(d.get('endDate')),
        }
    return None


def js_round(n):
    return math.floor(n + 0.5)


def covered(p, sale):
    if not sale or p['slug'] in sale['exclude']:
        return False
    if sale['scope'] == 'platform':
        return p.get('platform') == sale['platform']
    if sale['scope'] == 'category':
        return p.get('platform') == sale['platform'] and p.get('cat') == sale['category']
    return True


def price_now(p, sale):
    """(price, sale end date or None): what __saleView() in app.js shows for a standard
    licence. A sale is taken off the "was" price when that leaves the lower total."""
    price = float(p.get('price_usd') or 0)
    if not (price > 0) or not covered(p, sale):
        return price, None
    was = float(p.get('was_price') or 0)
    rate = sale['pct'] / 100
    if was > price:
        rate = max(0, 1 - (1 - rate) * was / price)
    off = js_round((price * rate + 1e-9) * 100) / 100
    usd = js_round((price - off) * 100) / 100
    if not (off > 0) or not (usd > 0):
        return price, None
    return usd, sale['ends']


def money(n):
    return '$%d' % n if n == int(n) else '$%.2f' % n


def esc_attr(s):
    return (str(s if s is not None else '')
            .replace('&', '&amp;').replace('<', '&lt;')
            .replace('>', '&gt;').replace('"', '&quot;'))


def esc_text(s):
    return (str(s if s is not None else '')
            .replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'))


def img_url(path):
    """Mirrors window.imgUrl() in catalog.js."""
    if not path or not isinstance(path, str) or re.search(r'''["'()<>\\\s]''', path):
        return '/banner.jpg'
    if path.startswith('/') or re.match(r'^https?://', path):
        return path
    return '/' + path


def img_thumb(path, width):
    """Mirrors window.imgThumb() in catalog.js."""
    src = img_url(path)
    m = re.match(r'^https://cdn\.coldd\.dev/(media/[A-Za-z0-9._/-]+\.(?:png|jpe?g|webp))$', src, re.I)
    if m and '..' not in src:
        return 'https://coldd.dev/thumb.php/%d/%s.webp' % (width, m.group(1))
    return src
