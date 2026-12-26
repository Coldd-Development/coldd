#!/usr/bin/env python3
"""Regenerate the pre-rendered product shells under /product/<slug>/.

Why this exists: the catalog is single-page-app rendered from Supabase, and
/product/<slug> is a "pretty" URL with no file behind it. On GitHub Pages a
request for it 404s, then 404.html bounces the visitor to /product/?id=<slug>.
Humans barely notice, but crawlers that honour the status code (Googlebot,
Bingbot, GPTBot, PerplexityBot) see the 404 and drop the URL before they ever
render the JS - so every product in sitemap.xml was effectively dead for search.

This writes a real file at /product/<slug>/index.html for each active product:
a byte-for-byte copy of the /product shell with the <head> (title, canonical,
description, Open Graph, Twitter, Product + BreadcrumbList JSON-LD) baked in for
that specific product, plus the visible <h1>/description/breadcrumb pre-filled
so a non-JS crawler still gets real content. app.js then hydrates the rest
client-side exactly as it does today (it already reads the slug from the path).

Data comes from the same public REST endpoint and publishable key the site
itself ships (protected by RLS, not secrecy). Falls back to leaving the existing
shells untouched if the network is unavailable.

Usage:  python3 gen-product-pages.py
Run it (and gen-sitemap.py) after adding, renaming, retiring or re-describing a
product, and commit the result.
"""
import json
import re
import shutil
import sys
from pathlib import Path

from catalog_feed import (NETWORK_ERRORS, ORIGIN, active_sale, cat_slug, esc_attr, esc_text,
                          fetch_products, img_thumb, img_url, is_paid, money, own_ratings, price_now)

ROOT = Path(__file__).parent
TEMPLATE = ROOT / 'product' / 'index.html'
OUT_DIR = ROOT / 'product'

COLUMNS = ('slug,title,description,long_description,image,gallery,cat,platform,page,subcat,tech,'
           'price_usd,was_price')
RELATED = 8


def clamp(text, limit=300):
    t = re.sub(r'\s+', ' ', str(text or '')).strip()
    if len(t) <= limit:
        return t
    cut = t[:limit]
    sp = cut.rfind(' ')
    return (cut[:sp] if sp > limit * 0.6 else cut).rstrip(',;:. ') + '…'


def describe(p):
    d = p.get('description') or ''
    if not d:
        d = re.sub(r'<[^>]+>', '', p.get('long_description') or '')
    if not d:
        d = '%s, a %s asset for %s from coldd.' % (
            p['title'], p.get('cat') or 'game', p.get('platform') or 'Roblox')
    return re.sub(r'\s+', ' ', d).strip()


def abs_img(url):
    if not url:
        return ORIGIN + '/banner.jpg'
    if re.match(r'^https?://', url):
        return url
    return ORIGIN + ('' if url.startswith('/') else '/') + url


def meta_block(p, url, title, desc, img):
    return '\n'.join([
        '  <!-- meta:start -->',
        '  <meta name="description" content="%s" />' % esc_attr(desc),
        '  <link rel="canonical" href="%s" />' % esc_attr(url),
        '',
        '  <meta property="og:type" content="product" />',
        '  <meta property="og:site_name" content="coldd Development" />',
        '  <meta property="og:url" content="%s" />' % esc_attr(url),
        '  <meta property="og:title" content="%s" />' % esc_attr(title),
        '  <meta property="og:description" content="%s" />' % esc_attr(desc),
        '  <meta property="og:image" content="%s" />' % esc_attr(img),
        '  <meta property="og:image:alt" content="%s" />' % esc_attr(p['title']),
        '',
        '  <meta name="twitter:card" content="summary_large_image" />',
        '  <meta name="twitter:site" content="@ColddDev" />',
        '  <meta name="twitter:title" content="%s" />' % esc_attr(title),
        '  <meta name="twitter:description" content="%s" />' % esc_attr(desc),
        '  <meta name="twitter:image" content="%s" />' % esc_attr(img),
        '  <meta name="theme-color" content="#15161b" />',
        '  <!-- meta:end -->',
    ])


def page_title(p):
    """"Cava Cafe Model for Roblox Studio - coldd". Must match pageTitle() in app.js."""
    t, cat, sub = p['title'], p.get('cat') or '', p.get('subcat') or ''

    def has(names):
        return re.search(r'\b(%s)\b' % names, t, re.I)
    if cat == 'Maps':
        what = '' if has('maps?') else 'Map'
    elif cat == 'Game Templates':
        what = '' if has('template|game|kit') else 'Game Template'
    elif cat == 'Scripts & UI':
        what = ('' if has('system|ui|gui|hud|menu|kit|pack|script|scripted|console|screen|boards?')
                else 'System' if 'scripted-systems' in sub else 'UI')
    elif cat == 'Animations & VFX':
        what = '' if has('vfx|animations?|emotes?|effects?') else 'Animations' if 'animation' in sub else 'VFX'
    elif cat == 'Uniforms & Gear':
        what = ('' if has('uniforms?|gear|pack|kit|morphs?|helmet|vest|outfit|dress|patch|patches')
                else 'Morph' if 'morphs' in sub else 'Uniform' if '2d-uniforms' in sub else '3D Gear')
    elif cat == 'Graphics':
        what = '' if has('logos?|icons?|thumbnails?') else 'Graphics'
    else:
        what = '' if has('models?|packs?|kit|bundle|set|system') else 'Model'
    return '%s%s for Roblox Studio - coldd' % (t, ' ' + what if what else '')


def ld_block(p, url, desc, img, sale, own):
    cat = p.get('cat') or ''
    shop_page = p.get('page') or '/shop'
    price, until = price_now(p, sale)
    offer = {
        '@type': 'Offer',
        'url': url,
        'price': '%.2f' % price,
        'priceCurrency': 'USD',
        'availability': 'https://schema.org/InStock',
        'itemCondition': 'https://schema.org/NewCondition',
        'seller': {'@type': 'Organization', 'name': 'coldd Development'},
    }
    if until:
        offer['priceValidUntil'] = until
    product = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        'name': p['title'],
        'description': clamp(desc, 300),
        'image': [img],
        'sku': p['slug'],
        'category': cat,
        'brand': {'@type': 'Brand', 'name': 'coldd Development'},
        'offers': offer,
    }
    stars = own.get(p['slug'])
    if stars:
        product['aggregateRating'] = {
            '@type': 'AggregateRating',
            'ratingValue': '%.1f' % (sum(stars) / len(stars)),
            'reviewCount': str(len(stars)),
            'bestRating': '5', 'worstRating': '1',
        }
    trail = [{'name': 'Home', 'path': '/'},
             {'name': p.get('platform') or 'Shop', 'path': shop_page}]
    if cat:
        trail.append({'name': cat, 'path': shop_page + '/' + cat_slug(cat) + '/'})
    trail.append({'name': p['title'], 'path': '/product/' + p['slug']})
    crumbs = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1, 'name': it['name'],
             'item': ORIGIN + it['path']}
            for i, it in enumerate(trail)
        ],
    }
    dump = lambda d: json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    # ids match coldSeo.jsonLd() in app.js so hydration REPLACES these rather
    # than appending a second copy.
    return ('  <!-- ld:start -->\n'
            '  <script type="application/ld+json" id="ld-product">%s</script>\n'
            '  <script type="application/ld+json" id="ld-crumbs">%s</script>\n'
            '  <!-- ld:end -->' % (dump(product), dump(crumbs)))


def visible_crumb(p):
    cat = p.get('cat') or ''
    shop_page = p.get('page') or '/shop'
    parts = ['<a href="/">Home</a><span>›</span>',
             '<a href="%s">%s</a><span>›</span>' % (esc_attr(shop_page), esc_text(p.get('platform') or 'Shop'))]
    if cat:
        parts.append('<a href="%s/%s/">%s</a><span>›</span>' % (esc_attr(shop_page), esc_attr(cat_slug(cat)), esc_text(cat)))
    parts.append('<span class="pd-crumb-cur">%s</span>' % esc_text(p['title']))
    return ''.join(parts)


def long_desc_html(text):
    """Mirrors formatLongDesc() in app.js, with the sections open."""
    html, items = [], []

    def flush():
        if items:
            html.append('<ul class="pd-feat-list">%s</ul>' % ''.join('<li>%s</li>' % esc_text(i) for i in items))
            items.clear()

    for line in (l.strip() for l in re.split(r'\r?\n', str(text or ''))):
        if not line:
            continue
        head = re.match(r'^#{2,3}\s+(.+)$', line)
        if head:
            flush()
            html.append('<h3>%s</h3>' % esc_text(head.group(1).strip()))
        elif re.match(r'^[-*]\s+', line):
            items.append(re.sub(r'^[-*]\s+', '', line))
        else:
            flush()
            html.append('<p>%s</p>' % esc_text(line))
    flush()
    return ''.join(html)


def tech_html(p):
    tech = p.get('tech') if isinstance(p.get('tech'), dict) else {}
    rows = [('Category', p.get('cat')), ('File Format', tech.get('format')), ('File Size', tech.get('size'))]
    return ''.join('<div class="pd-tech-row"><dt>%s</dt><dd>%s</dd></div>' % (esc_text(k), esc_text(v))
                   for k, v in rows if v)


def words(p):
    return {w for w in re.split(r'[^a-z0-9]+', p['title'].lower()) if len(w) > 3}


def related(p, paid):
    """Close matches in a fixed order, so a rebuild only changes a page when its content did."""
    subs, mine = set(filter(None, (p.get('subcat') or '').split(','))), words(p)

    def score(x):
        return ((4 if subs & set((x.get('subcat') or '').split(',')) else 0)
                + (3 if x.get('cat') == p.get('cat') else 0) + len(mine & words(x)))
    ranked = sorted((x for x in paid if x['slug'] != p['slug']), key=lambda x: (-score(x), x['slug']))
    return ranked[:RELATED]


def related_html(rel):
    return ''.join('<article class="product"><h3 class="p-name"><a href="/product/%s">%s</a></h3>'
                   '<p class="p-sum">%s</p></article>'
                   % (esc_attr(x['slug']), esc_text(x['title']), esc_text(clamp(x.get('description'), 160)))
                   for x in rel)


def build_one(template, p, paid, sale, own):
    slug = p['slug']
    url = ORIGIN + '/product/' + slug
    title = p['title'] + ' - coldd Development'
    desc = clamp(describe(p))
    img = abs_img(p.get('image'))

    out = template

    def fill(old, new):
        nonlocal out
        if out.count(old) != 1:
            raise SystemExit('product/index.html changed: expected this once: ' + old)
        out = out.replace(old, new)

    out = re.sub(r'<title>[^<]*</title>', lambda _m: '<title>%s</title>' % esc_text(page_title(p)), out, count=1)
    out = re.sub(r'  <!-- meta:start -->.*?  <!-- meta:end -->',
                 lambda _m: meta_block(p, url, title, desc, img), out, count=1, flags=re.S)
    # The shell has no <!-- ld:* --> block of its own; add one before </head>.
    out = out.replace('</head>', ld_block(p, url, desc, img, sale, own) + '\n</head>', 1)

    # Fill the shell so a crawler that runs no scripts gets the real product. <main> stays
    # hidden until app.js has written the live values over these, so visitors never see them.
    fill('<nav class="pd-crumb" id="pdCrumb" aria-label="Breadcrumb"></nav>',
         '<nav class="pd-crumb" id="pdCrumb" aria-label="Breadcrumb">%s</nav>' % visible_crumb(p))
    fill('<h1 class="pd-title" id="pdTitle"></h1>',
         '<h1 class="pd-title" id="pdTitle">%s</h1>' % esc_text(p['title']))
    fill('<p class="pd-sub" id="pdSub"></p>',
         '<p class="pd-sub" id="pdSub">%s</p>' % esc_text(p.get('description') or desc))
    fill('<span class="pd-price" id="pdPrice"></span>',
         '<span class="pd-price" id="pdPrice">%s</span>' % money(price_now(p, sale)[0]))
    fill('<div class="pd-about" id="pdAbout"></div>',
         '<div class="pd-about" id="pdAbout">%s</div>' % long_desc_html(p.get('long_description') or p.get('description')))
    fill('<dl class="pd-tech-list" id="pdTechList"></dl>',
         '<dl class="pd-tech-list" id="pdTechList">%s</dl>' % tech_html(p))
    fill('<div class="product-grid featured-grid" id="pdRelated"></div>',
         '<div class="product-grid featured-grid" id="pdRelated">%s</div>' % related_html(related(p, paid)))
    # The same address app.js loads first, so the picture starts early instead of twice.
    if p.get('image') and not re.search(r'\.gif(\?|#|$)', p['image'], re.I):
        out, n = re.subn(r'<img id="pdImg" src="data:[^"]*" alt=""',
                         lambda _m: '<img id="pdImg" src="%s" alt="%s"' % (
                             esc_attr(img_thumb(img_url(p['image']), 1600)), esc_attr(p['title'])), out)
        if n != 1:
            raise SystemExit('product/index.html changed: pdImg not found')
    return out


FREE_STUB = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow">'
             '<meta http-equiv="refresh" content="0;url=/shop?free=1"><title>Free products - coldd</title></head><body>'
             '<a href="/shop?free=1">Join Discord to unlock free products</a></body></html>')


def main():
    try:
        products = fetch_products(COLUMNS)
        sale = active_sale()
        own = own_ratings()
    except NETWORK_ERRORS as e:
        print('  ! catalogue unavailable (%s) - leaving existing pages untouched' % e, file=sys.stderr)
        return 1

    # A short answer from the database must not wipe the shop out of search.
    have = sum(1 for c in OUT_DIR.iterdir() if c.is_dir() and (c / 'index.html').exists())
    if len(products) < have * 0.8:
        print('  ! only %d products came back but %d pages exist - leaving them untouched'
              % (len(products), have), file=sys.stderr)
        return 1

    template = TEMPLATE.read_text(encoding='utf-8')
    paid = [p for p in products if is_paid(p)]
    for p in products:
        dest = OUT_DIR / p['slug'] / 'index.html'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(build_one(template, p, paid, sale, own) if is_paid(p) else FREE_STUB, encoding='utf-8')

    # Prune pages for products that are no longer active.
    active, pruned = {p['slug'] for p in products}, 0
    for child in OUT_DIR.iterdir():
        if child.is_dir() and child.name not in active and (child / 'index.html').exists():
            shutil.rmtree(child)
            pruned += 1

    print('Wrote %d product pages%s' % (len(active), (', pruned %d' % pruned) if pruned else ''))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
