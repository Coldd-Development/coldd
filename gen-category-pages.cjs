#!/usr/bin/env node
// Writes /shop/<category>/index.html for every shop category: a copy of shop/index.html with the
// <head> (title, description, canonical, Open Graph, Twitter, breadcrumbs) baked in for that
// category, so a shared link like coldd.dev/shop/animations-vfx/ unfurls with its own title and
// picture. app.js reads the category from the path. A category's embed picture is
// og/shop-<slug>.jpg when that file exists, otherwise the site banner.
// Usage: node gen-category-pages.cjs  (the regen-catalog-pages workflow runs it every 6 hours)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const ORIGIN = 'https://coldd.dev';

const CATS = [
  ['game-templates', 'Game Templates', 'Roblox Game Templates for Sale, Ready to Publish', 'Launch-ready Roblox games and starter templates - fully scripted, monetised and documented. Instant download after checkout.'],
  ['maps', 'Maps', 'Roblox Maps for Sale: Military, City & Sci-Fi', 'Standalone, optimised Roblox map builds for lobbies, PvP, survival and adventure games. Instant download, resell licences available.'],
  ['scripts-ui', 'Scripts & UI', 'Roblox Studio Scripts & UI Kits for Sale', 'Drop-in Roblox gameplay systems, HUDs, inventory and menu UI. Clean, commented code you can integrate the same day.'],
  ['graphics', 'Graphics', 'Roblox Military & Group Logo Packs', 'Thumbnail bundles, logo systems and icon kits for Roblox games and studios. Editable source files included.'],
  ['buildings', 'Buildings', 'Roblox Building Packs: Houses, Shops & Stations', 'Individual structures and set pieces for Roblox maps - part-optimised and ready to drop into your place.'],
  ['assets', 'Assets', 'Roblox Asset Packs for Sale: Props & Low Poly', 'Reusable Roblox asset packs and building blocks for faster game development. Instant download after checkout.'],
  ['uniforms-gear', 'Uniforms & Gear', 'Roblox Military Uniforms, Morphs & 3D Gear', 'Character clothing, uniforms and equipment sets for Roblox games. Instant download, resell licences available.'],
  ['boats', 'Boats', 'Roblox Boat & Ship Models, Military & Civilian', 'Boat and watercraft model packs for Roblox naval, survival and roleplay games.'],
  ['weapons', 'Weapons', 'Roblox Weapon Models: Melee & Firearm Packs', 'Weapon model and mechanic packs for Roblox combat games - rigged, animated and ready to script.'],
  ['vehicles', 'Vehicles', 'Roblox Vehicle Models: Trains & Armored Vehicles', 'Car and vehicle packs for Roblox racing, city and roleplay games, with drift-ready handling.'],
  ['animations-vfx', 'Animations & VFX', 'Roblox VFX Packs for Sale: Combat, Aura & Anime', 'Emote animation sets and particle VFX for Roblox games. Instant download after checkout.'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

function jpegSize(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  throw new Error('no JPEG size');
}

function embedImage(slug) {
  const rel = 'og/shop-' + slug + '.jpg';
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) return null;
  const buf = fs.readFileSync(file);
  const [w, h] = jpegSize(buf);
  const v = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
  return { url: ORIGIN + '/' + rel + '?v=' + v, w, h };
}

function replaceOnce(src, re, fn, what) {
  let n = 0;
  const out = src.replace(re, (...m) => { n++; return fn(...m); });
  if (n !== 1) throw new Error(what + ': expected 1 match, got ' + n);
  return out;
}

function build(template, cat) {
  const [slug, label, seoTitle, desc] = cat;
  const url = ORIGIN + '/shop/' + slug + '/';
  const title = seoTitle + ' - coldd';
  const img = embedImage(slug);
  const imgUrl = img ? img.url : ORIGIN + '/banner.jpg';
  const imgW = img ? img.w : 1920;
  const imgH = img ? img.h : 1080;

  const baseTitle = unesc((template.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  const baseDesc = unesc((template.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
  const baseH1 = unesc((template.match(/<h1 class="sr-only">([^<]*)<\/h1>/) || [])[1] || '');

  const meta = [
    '  <!-- meta:start -->',
    '  <meta name="description" content="' + esc(desc) + '" />',
    '  <link rel="canonical" href="' + esc(url) + '" />',
    '',
    '  <meta property="og:type" content="website" />',
    '  <meta property="og:site_name" content="coldd Development" />',
    '  <meta property="og:url" content="' + esc(url) + '" />',
    '  <meta property="og:title" content="' + esc(title) + '" />',
    '  <meta property="og:description" content="' + esc(desc) + '" />',
    '  <meta property="og:image" content="' + esc(imgUrl) + '" />',
    '  <meta property="og:image:width" content="' + imgW + '" />',
    '  <meta property="og:image:height" content="' + imgH + '" />',
    '  <meta property="og:image:alt" content="' + esc(label + ' on coldd.dev') + '" />',
    '',
    '  <meta name="twitter:card" content="summary_large_image" />',
    '  <meta name="twitter:site" content="@ColddDev" />',
    '  <meta name="twitter:title" content="' + esc(title) + '" />',
    '  <meta name="twitter:description" content="' + esc(desc) + '" />',
    '  <meta name="twitter:image" content="' + esc(imgUrl) + '" />',
    '  <meta name="theme-color" content="#15161b" />',
    '  <!-- meta:end -->',
  ].join('\n');

  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: ORIGIN + '/' },
      { '@type': 'ListItem', position: 2, name: 'Roblox', item: ORIGIN + '/shop' },
      { '@type': 'ListItem', position: 3, name: label, item: url },
    ],
  };
  const ld = '  <!-- ld:start -->\n  <script type="application/ld+json">' + JSON.stringify(crumbs).replace(/</g, '\\u003c') + '</script>';

  let out = template;
  out = replaceOnce(out, /<title>[^<]*<\/title>/, () => '<title>' + escText(title) + '</title>', 'title');
  out = replaceOnce(out, /  <!-- meta:start -->[\s\S]*?  <!-- meta:end -->/, () => meta, 'meta block');
  out = replaceOnce(out, /  <!-- ld:start -->\n  <script type="application\/ld\+json">[^\n]*<\/script>/, () => ld, 'ld block');
  out = replaceOnce(out, /<h1 class="sr-only">[^<]*<\/h1>/, () => '<h1 class="sr-only">' + escText(seoTitle) + '</h1>', 'h1');
  out = replaceOnce(out, /<section class="shop shop-notitle" data-page="\/shop">/, () =>
    '<section class="shop shop-notitle" data-page="/shop" data-base-title="' + esc(baseTitle) + '" data-base-desc="' + esc(baseDesc) + '" data-base-h1="' + esc(baseH1) + '">', 'shop section');
  return out;
}

function main() {
  const template = fs.readFileSync(path.join(ROOT, 'shop', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
  let wrote = 0;
  for (const cat of CATS) {
    const dest = path.join(ROOT, 'shop', cat[0], 'index.html');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const html = build(template, cat);
    const prev = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8').replace(/\r\n/g, '\n') : null;
    if (prev !== html) { fs.writeFileSync(dest, html); wrote++; }
  }
  console.log('Category pages: ' + CATS.length + ' total, ' + wrote + ' written');
}

main();
