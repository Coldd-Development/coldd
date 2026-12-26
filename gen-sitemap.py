#!/usr/bin/env python3
"""Regenerate the sitemaps.

sitemap.xml is an index. It points to sitemap-pages.xml and to one sitemap per shop category
(sitemap-maps.xml, ...), so Search Console reports how many products Google has indexed in
each category. The catalogue lives in Supabase, not in the repo, so the product URLs are read
from the public REST endpoint. If that fails, the existing files are left as they are.

Free products are left out on purpose: their pages send visitors to Discord and carry noindex.

Usage:  python3 gen-sitemap.py
"""
import sys
from datetime import datetime
from pathlib import Path

from catalog_feed import (CAT_SLUG, NETWORK_ERRORS, ORIGIN, cat_slug, esc_attr, fetch_products,
                          img_url, is_paid)

ROOT = Path(__file__).parent
COLUMNS = 'slug,cat,image,price_usd,updated_at,created_at'

# Auth, checkout, dashboard and success are deliberately absent: they carry noindex and are
# disallowed in robots.txt. No lastmod here: a date that is not the real last change makes
# Google ignore the dates that are.
PAGES = ['/', '/shop/', '/faq/', '/about/', '/resell-license/', '/terms-of-service/',
         '/privacy-policy/', '/refund-policy/']


def iso_day(value):
    """Normalise a Postgres timestamp to YYYY-MM-DD, or None."""
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace('Z', '+00:00')).date().isoformat()
    except ValueError:
        return str(value)[:10] or None


def entry(path, lastmod=None, image=None):
    out = ['  <url>', '    <loc>%s%s</loc>' % (ORIGIN, esc_attr(path))]
    if lastmod:
        out.append('    <lastmod>%s</lastmod>' % lastmod)
    if image:
        out.append('    <image:image><image:loc>%s</image:loc></image:image>' % esc_attr(image))
    out.append('  </url>')
    return '\n'.join(out)


def write_urlset(name, entries):
    (ROOT / name).write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
        + '\n'.join(entries) + '\n</urlset>\n', encoding='utf-8')


def main():
    try:
        products = [p for p in fetch_products(COLUMNS) if is_paid(p)]
    except NETWORK_ERRORS as e:
        print('  ! catalogue unavailable (%s) - leaving the sitemaps untouched' % e, file=sys.stderr)
        return 1
    if not products:
        print('  ! no products came back - leaving the sitemaps untouched', file=sys.stderr)
        return 1

    known = set(CAT_SLUG.values())
    groups = {}
    for p in products:
        slug = cat_slug(p.get('cat'))
        groups.setdefault(slug if slug in known else 'other', []).append(p)

    index = [('sitemap-pages.xml', None)]
    write_urlset('sitemap-pages.xml', [entry(p) for p in PAGES])
    for slug in sorted(groups):
        rows = sorted(groups[slug], key=lambda p: p['slug'])
        day = {p['slug']: iso_day(p.get('updated_at') or p.get('created_at')) for p in rows}
        newest = max(filter(None, day.values()), default=None)
        urls = [entry('/shop/%s/' % slug, newest)] if slug in known else []
        for p in rows:
            src = img_url(p.get('image'))
            urls.append(entry('/product/' + p['slug'], day[p['slug']],
                              src if src.startswith('http') else ORIGIN + src))
        name = 'sitemap-%s.xml' % slug
        write_urlset(name, urls)
        index.append((name, newest))

    keep = {name for name, _ in index}
    for old in ROOT.glob('sitemap-*.xml'):
        if old.name not in keep:
            old.unlink()

    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for name, newest in index:
        lines.append('  <sitemap><loc>%s/%s</loc>%s</sitemap>'
                     % (ORIGIN, name, '<lastmod>%s</lastmod>' % newest if newest else ''))
    lines.append('</sitemapindex>')
    (ROOT / 'sitemap.xml').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('Wrote sitemap.xml: %d sitemaps, %d products, %d pages'
          % (len(index), len(products), len(PAGES) + len(groups)))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
