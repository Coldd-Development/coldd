#!/usr/bin/env python3
"""Write the real products into the raw HTML of /shop/ and every /shop/<category>/ page.

The shop grid is drawn by app.js, so a crawler that runs no scripts used to find only the
sample cards left in the template. This puts the live products, each with a link to its own
page, between the cards:start and cards:end comments. The grid stays hidden until app.js has
replaced them (it drops every [data-pre] card), so visitors see what they always did. If the
catalogue cannot be read in the browser, these cards are what is shown instead.

Usage:  python3 gen-shop-cards.py   (after gen-category-pages.cjs, which copies the template)
"""
import re
import sys
from pathlib import Path

from catalog_feed import (CAT_SLUG, NETWORK_ERRORS, active_sale, cat_slug, esc_attr, esc_text,
                          fetch_products, img_thumb, is_paid, money, price_now)

SHOP = Path(__file__).parent / 'shop'
COLUMNS = 'slug,title,description,image,cat,platform,price_usd,was_price,reviews_count,featured,priority'
SHOP_TOP = 60
BLOCK = re.compile(r'(<!-- cards:start -->).*?(<!-- cards:end -->)', re.S)


def rank(p):
    return (not p.get('featured'), not p.get('priority'), -(p.get('reviews_count') or 0), p['slug'])


def card(p, sale):
    price = float(p['price_usd'])
    return ('<article class="product" data-pre data-id="%s" data-cat="%s" data-catlabel="%s" data-price="%s">'
            '<div class="p-thumb" style="background-image:url(\'%s\')"></div><div class="p-body">'
            '<h3 class="p-name"><a href="/product/%s" style="color:inherit;text-decoration:none">%s</a></h3>'
            '<div class="p-price-row"><span class="p-price">%s</span></div><p class="p-sum">%s</p></div></article>'
            % (esc_attr(p['slug']), cat_slug(p.get('cat')), esc_attr(p.get('cat')), ('%.2f' % price).rstrip('0').rstrip('.'),
               esc_attr(img_thumb(p.get('image'), 640)), esc_attr(p['slug']), esc_text(p['title']),
               money(price_now(p, sale)[0]), esc_text(p.get('description'))))


def write(path, products, sale):
    html = path.read_text(encoding='utf-8')
    body = '\n'.join('          ' + card(p, sale) for p in sorted(products, key=rank))
    out, n = BLOCK.subn(lambda m: m.group(1) + '\n' + body + '\n          ' + m.group(2), html)
    if n != 1:
        raise SystemExit('%s: expected one cards:start/cards:end block, found %d' % (path, n))
    if out != html:
        path.write_text(out, encoding='utf-8')


def main():
    try:
        products = [p for p in fetch_products(COLUMNS) if is_paid(p) and p.get('platform') == 'Roblox']
        sale = active_sale()
    except NETWORK_ERRORS as e:
        print('  ! catalogue unavailable (%s) - leaving the shop pages untouched' % e, file=sys.stderr)
        return 1
    if not products:
        print('  ! no products came back - leaving the shop pages untouched', file=sys.stderr)
        return 1
    write(SHOP / 'index.html', sorted(products, key=rank)[:SHOP_TOP], sale)
    for label, slug in CAT_SLUG.items():
        write(SHOP / slug / 'index.html', [p for p in products if p.get('cat') == label], sale)
    print('Shop cards: %d products across %d pages' % (len(products), len(CAT_SLUG) + 1))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
