<?php
declare(strict_types=1);
// /catalog-data.php/v2.js - everything catalog.js needs to draw the shop, as one JSON file.
//
// Every page view used to run six database reads in Frankfurt (1.7 MB, 1-4 s). They are read
// here at most once a minute, with the public key (so only what any visitor may read), and
// the address ends in .js so Cloudflare keeps a copy next to the visitor. When the
// database is slow or down the last good copy is served. catalog.js reads the database
// itself if this fails. The product columns must match PRODUCT_PUBLIC_COLS in catalog.js.

const CD_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co';
const CD_KEY = 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7';
const CD_FRESH = 60;
const CD_STALE = 600;
const CD_READS = [
    'products' => '/rest/v1/products?select=id,slug,title,description,long_description,image,gallery,video,cat,subcat,platform,page,tech,price_usd,was_price,robux_price,robux_disabled,robux_sale_price,test_url,resell_available,resell_price_usd,resell_robux_price,roblox_gamepass_id,roblox_universe_id,version,versions,changelog,last_released_version,featured,featured_order,priority,rating,reviews_count,is_active,weekly_deal,weekly_deal_auto,weekly_deal_excluded,weekly_deal_pct,created_at,updated_at&is_active=eq.true&limit=20000',
    'reviews' => '/rest/v1/reviews?select=id,stars,text,created_at,reply,reply_at,user_name,byline,avatar_url,source,recommended,home_pin,listing_name,products(slug)&status=eq.approved&order=created_at.desc&limit=20000',
    'content' => '/rest/v1/content?select=*&type=in.(sale_event)&visible=eq.true&order=created_at.desc&limit=20000',
    'bundles' => '/rest/v1/bundle_deals?select=token,slug,title,description,cover_slug,image,slugs,bundle_pct,home_featured,home_order&source=eq.curated&active=eq.true&order=created_at.desc&limit=200',
    'addons' => '/rest/v1/product_addons?select=id,product_id,title,description,price_usd,price_robux,file_name,has_file,sort_order&active=eq.true&order=sort_order.asc&limit=2000',
    'demand' => '/rest/v1/rpc/catalog_demand_signals',
];

function cd_dir(): string {
    $root = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? __DIR__), '/');
    foreach ([dirname($root) . '/private', sys_get_temp_dir()] as $d) {
        if (is_dir($d) && is_writable($d)) return $d;
    }
    return '';
}

// All six reads at once; null unless every one answers with a JSON list and there are products.
function cd_read(int $timeout): ?string {
    if (!function_exists('curl_multi_init')) return null;
    $mh = curl_multi_init();
    $hs = [];
    foreach (CD_READS as $name => $path) {
        $ch = curl_init(CD_URL . $path);
        curl_setopt_array($ch, [
            CURLOPT_HTTPHEADER => ['apikey: ' . CD_KEY, 'Authorization: Bearer ' . CD_KEY, 'Accept: application/json'],
            CURLOPT_ENCODING => '',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => $timeout,
        ]);
        curl_multi_add_handle($mh, $ch);
        $hs[$name] = $ch;
    }
    do {
        $st = curl_multi_exec($mh, $running);
        if ($running) curl_multi_select($mh, 0.5);
    } while ($running && $st === CURLM_OK);
    $parts = [];
    $ok = true;
    foreach ($hs as $name => $ch) {
        $body = (string)curl_multi_getcontent($ch);
        if ((int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE) !== 200 || !is_array($j = json_decode($body, true)) || ($j !== [] && !isset($j[0]))) $ok = false;
        elseif ($name === 'products' && count($j) < 1) $ok = false;
        else $parts[] = '"' . $name . '":' . trim($body);
        curl_multi_remove_handle($mh, $ch);
    }
    curl_multi_close($mh);
    return $ok ? '{' . implode(',', $parts) . '}' : null;
}

function cd_refresh(string $file, int $timeout): ?string {
    $json = cd_read($timeout);
    if ($json === null) return null;
    $tmp = $file . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $json) === strlen($json)) {
        @chmod($tmp, 0600);
        if (!@rename($tmp, $file)) @unlink($tmp);
    } else @unlink($tmp);
    return $json;
}

if (parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH) !== '/catalog-data.php/v2.js') {
    http_response_code(404);
    header('Cache-Control: no-store');
    exit;
}
$dir = cd_dir();
$file = $dir . '/coldd-catalog-data.json';
$age = ($dir !== '' && is_file($file)) ? time() - (int)filemtime($file) : PHP_INT_MAX;
$json = $age < CD_STALE ? (string)@file_get_contents($file) : '';
if ($json === '') {
    $json = $dir !== '' ? (string)cd_refresh($file, 8) : (string)cd_read(8);
    if ($json === '' && $age < 7 * 86400) $json = (string)@file_get_contents($file);
    $age = 0;
}
if ($json === '') {
    http_response_code(503);
    header('Cache-Control: no-store');
    exit;
}
$etag = '"' . substr(sha1($json), 0, 20) . '"';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600');
header('ETag: ' . $etag);
header('X-Robots-Tag: noindex');
$inm = str_replace('W/', '', trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')));
if ($inm === $etag) http_response_code(304);
elseif (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') echo $json;
if ($age >= CD_FRESH) {
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    $h = @fopen($file . '.lock', 'c');
    if ($h !== false && flock($h, LOCK_EX | LOCK_NB)) {
        if (cd_refresh($file, 20) === null) @touch($file, time() - CD_FRESH + 15);
        flock($h, LOCK_UN);
    }
}
