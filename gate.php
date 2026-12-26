<?php
// Serves every page (via .htaccess) and holds it back while the site is in maintenance.
declare(strict_types=1);

header("Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.2/ https://static.cloudflareinsights.com");
// X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy and HSTS are added by Cloudflare
// to every response, static files included. Sending them here too doubled them.

const GATE_SB_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co';
const GATE_SB_KEY = 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7';
const GATE_COOKIE = 'coldd_gate';
const GATE_PASS_TTL = 43200;
const GATE_MODE_TTL = 10;
const GATE_OPEN_PATHS = '#^/(signin|signup|forgot|reset|callback|roblox-callback|lock)(/|$)#';

function gate_dir(): string {
    static $dir = null;
    if ($dir !== null) return $dir;
    $root = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? __DIR__), '/');
    foreach ([dirname($root) . '/private', sys_get_temp_dir()] as $d) {
        if (is_dir($d) && is_writable($d)) { $dir = $d; return $dir; }
    }
    $dir = '';
    return $dir;
}

function gate_key(): string {
    $d = gate_dir();
    if ($d === '') return '';
    $f = $d . '/coldd-gate.key';
    $k = @file_get_contents($f);
    if (is_string($k) && strlen($k) >= 32) return $k;
    $k = bin2hex(random_bytes(32));
    $tmp = $f . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $k) === false) return '';
    @chmod($tmp, 0600);
    if (!@rename($tmp, $f)) { @unlink($tmp); }
    $again = @file_get_contents($f);
    return (is_string($again) && strlen($again) >= 32) ? $again : '';
}

function gate_http(string $method, string $path, array $headers, ?string $body = null): ?array {
    if (!function_exists('curl_init')) return null;
    $ch = curl_init(GATE_SB_URL . $path);
    $h = ['apikey: ' . GATE_SB_KEY];
    foreach ($headers as $x) $h[] = $x;
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $h,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 4,
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $out = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if (!is_string($out)) return null;
    return ['code' => $code, 'body' => $out];
}

// Runs $job once the visitor has the page, one request at a time: a slow lookup must
// never hold up a page (2026-12-23, every page took 5 s while the lookup timed out).
function gate_after(string $name, callable $job): void {
    register_shutdown_function(function () use ($name, $job): void {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        $d = gate_dir();
        if ($d === '') return;
        $h = @fopen($d . '/coldd-' . $name . '.lock', 'c');
        if ($h === false || !flock($h, LOCK_EX | LOCK_NB)) return;
        $job();
        flock($h, LOCK_UN);
        fclose($h);
    });
}

// Last known mode, refreshed at most every GATE_MODE_TTL seconds. A copy up to
// GATE_MODE_STALE seconds old answers at once and is refreshed after the response.
const GATE_MODE_STALE = 86400;
function gate_mode(bool $fresh = false): string {
    $d = gate_dir();
    $f = $d !== '' ? $d . '/coldd-gate-mode.json' : '';
    $cached = null;
    if ($f !== '') {
        $raw = @file_get_contents($f);
        $j = is_string($raw) ? json_decode($raw, true) : null;
        if (is_array($j) && isset($j['mode'], $j['at'])) $cached = $j;
    }
    $age = $cached ? time() - (int)$cached['at'] : PHP_INT_MAX;
    if ($age < GATE_MODE_TTL) return (string)$cached['mode'];
    if (!$fresh && $age < GATE_MODE_STALE) {
        gate_after('gate-mode', function (): void { gate_mode(true); });
        return (string)$cached['mode'];
    }
    $r = gate_http('GET', '/rest/v1/site_status?id=eq.true&select=mode', ['Authorization: Bearer ' . GATE_SB_KEY]);
    $mode = null;
    if ($r && $r['code'] === 200) {
        $rows = json_decode($r['body'], true);
        $m = is_array($rows) && isset($rows[0]['mode']) ? $rows[0]['mode'] : null;
        if ($m === 'open' || $m === 'maintenance') $mode = $m;
    }
    // Only an explicit "open" opens the site: a failed or empty lookup keeps the last
    // known mode, or stays closed when there is none.
    if ($mode === null) return $cached ? (string)$cached['mode'] : 'maintenance';
    if ($f !== '') {
        $tmp = $f . '.' . bin2hex(random_bytes(4));
        if (@file_put_contents($tmp, json_encode(['mode' => $mode, 'at' => time()])) !== false) {
            if (!@rename($tmp, $f)) @unlink($tmp);
        }
    }
    return $mode;
}

function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s): string { return (string)base64_decode(strtr($s, '-_', '+/')); }

function gate_pass(): ?array {
    $c = (string)($_COOKIE[GATE_COOKIE] ?? '');
    if ($c === '' || substr_count($c, '.') !== 1) return null;
    $key = gate_key();
    if ($key === '') return null;
    [$p, $s] = explode('.', $c, 2);
    if (!hash_equals(b64u(hash_hmac('sha256', $p, $key, true)), $s)) return null;
    $j = json_decode(b64u_dec($p), true);
    return (is_array($j) && isset($j['e']) && (int)$j['e'] > time()) ? $j : null;
}
function gate_pass_ok(): bool { return gate_pass() !== null; }
function gate_admin_ok(): bool { $j = gate_pass(); return $j !== null && (int)($j['a'] ?? 0) === 1; }

function gate_set_cookie(string $value, int $maxAge): void {
    setcookie(GATE_COOKIE, $value, [
        'expires' => $maxAge > 0 ? time() + $maxAge : time() - 3600,
        'path' => '/',
        'secure' => true,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function gate_json(int $code, array $body): void {
    http_response_code($code);
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

const GATE_ADMIN_ASSETS = ['admin.js', 'admin-agency.js', 'admin-finances.js', 'admin-crypto-payouts.js', 'admin-agency.css', 'admin-finances.css', 'cloudflare-worker-og.js'];

// ErrorDocument: missing URLs got the hosting panel's default page instead of 404.html.
// /<code> (when no such file or folder exists) and /go/<code>: short campaign links,
// answered by the ?link= branch below. /parcel/<slug>: the download page for Parcel buyers.
const GATE_HTACCESS = "ErrorDocument 404 /404.html\n<IfModule mod_rewrite.c>\nRewriteEngine On\nRewriteRule ^gate-probe-check$ /gate.php?probe=2 [L]\nRewriteRule ^go/([A-Za-z0-9-]{1,60})/?$ /gate.php?link=\$1 [L]\nRewriteRule ^parcel/[A-Za-z0-9-]{1,120}/?$ /gate.php [L]\nRewriteCond %{REQUEST_FILENAME} !-f\nRewriteCond %{REQUEST_FILENAME} !-d\nRewriteRule ^([A-Za-z0-9-]{1,60})/?$ /gate.php?link=\$1 [L]\nRewriteCond %{REQUEST_URI} /$\nRewriteCond %{DOCUMENT_ROOT}%{REQUEST_URI}index.html -f\nRewriteRule ^ /gate.php [L]\n</IfModule>\n";

// Page files are owner-only while closed, so the web server cannot hand them out by
// their .html name; gate.php runs as the owner and still reads them.
// A fresh copy renamed over the page: new inode, so nginx drops any handle it kept open.
// A file the deploy is still writing is left for the next pass (its mode is unchanged, so
// it is retried): copying it mid-write would rename an old or cut-off page over the new one.
function gate_set_mode(string $p, int $want): bool {
    $tmp = dirname($p) . '/.gate-' . bin2hex(random_bytes(4)) . '.tmp';
    clearstatcache(true, $p);
    $mt = (int)@filemtime($p);
    $sz = (int)@filesize($p);
    if ($mt === 0 || time() - $mt < 5) return false;
    if (!@copy($p, $tmp)) return false;
    clearstatcache(true, $p);
    if ((int)@filemtime($p) !== $mt || (int)@filesize($p) !== $sz || (int)@filesize($tmp) !== $sz) { @unlink($tmp); return false; }
    @chmod($tmp, $want);
    @touch($tmp, $mt);
    if (!@rename($tmp, $p)) { @unlink($tmp); return false; }
    clearstatcache(true, $p);
    return true;
}

function gate_lock_pages(string $root, bool $lock, bool $renew = false): array {
    $want = $lock ? 0600 : 0644;
    $changed = 0; $seen = 0; $skip = '#^/(signin|signup|forgot|reset|callback|roblox-callback|lock|\.git|node_modules)(/|$)#';
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
    $first = true;
    foreach ($it as $f) {
        if ($f->getFilename() !== 'index.html') continue;
        $rel = substr($f->getPathname(), strlen($root));
        if (preg_match($skip, $rel)) continue;
        $seen++;
        $p = $f->getPathname();
        $w = preg_match('#^/admin(/|$)#', $rel) ? 0600 : $want;
        if (!$renew && (fileperms($p) & 0777) === $w) continue;
        if (!gate_set_mode($p, $w)) continue;
        if ($first && $w === 0600) {
            $first = false;
            $h = @fopen($p, 'rb');
            if ($h === false) { @chmod($p, 0644); return ['seen' => $seen, 'changed' => 0, 'error' => 'unreadable']; }
            fclose($h);
        }
        $changed++;
    }
    foreach (GATE_ADMIN_ASSETS as $a) {
        $p = $root . '/' . $a;
        if (!is_file($p)) continue;
        $seen++;
        if (!$renew && (fileperms($p) & 0777) === 0600) continue;
        if (gate_set_mode($p, 0600)) $changed++;
    }
    return ['seen' => $seen, 'changed' => $changed];
}

// The rewrite check through Apache: straight to this server's own Apache listener, then
// through Cloudflare. Either answering {"rewrite":true} means .htaccess parses and routes.
function gate_rewrite_ok(): bool {
    if (!function_exists('curl_init')) return false;
    $urls = [];
    $ip = (string)($_SERVER['SERVER_ADDR'] ?? '');
    $port = (int)($_SERVER['SERVER_PORT'] ?? 0);
    if ($ip !== '' && $port > 0) {
        $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        $urls[] = [($https ? 'https' : 'http') . '://' . (strpos($ip, ':') !== false ? '[' . $ip . ']' : $ip) . ':' . $port . '/gate-probe-check', false];
    }
    $urls[] = ['https://coldd.dev/gate-probe-check?t=' . bin2hex(random_bytes(4)), true];
    foreach ($urls as [$u, $verify]) {
        $ch = curl_init($u);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 5,
            CURLOPT_HTTPHEADER => ['Host: coldd.dev', 'Cache-Control: no-cache'],
            CURLOPT_SSL_VERIFYPEER => $verify,
            CURLOPT_SSL_VERIFYHOST => $verify ? 2 : 0,
        ]);
        $out = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        $j = ($code === 200 && is_string($out)) ? json_decode($out, true) : null;
        if (is_array($j) && ($j['rewrite'] ?? false) === true) return true;
    }
    return false;
}

// Keeps the server .htaccess equal to GATE_HTACCESS, so a pushed rule change goes live on
// its own within a minute (the deploy never copies dotfiles). After writing, the rewrite
// check must pass; if it does not, the previous file goes straight back and this version
// is not tried again for an hour.
function gate_sync_htaccess(string $root): void {
    $ht = $root . '/.htaccess';
    $before = is_file($ht) ? (string)@file_get_contents($ht) : null;
    if ($before === GATE_HTACCESS) return;
    $d = gate_dir();
    $bad = $d !== '' ? $d . '/coldd-htaccess-bad.json' : '';
    $sum = md5(GATE_HTACCESS);
    if ($bad !== '') {
        $j = json_decode((string)@file_get_contents($bad), true);
        if (is_array($j) && ($j['sum'] ?? '') === $sum && time() - (int)($j['at'] ?? 0) < 3600) return;
    }
    $put = function (string $text) use ($ht): bool {
        $tmp = $ht . '.' . bin2hex(random_bytes(4));
        if (@file_put_contents($tmp, $text) === false) return false;
        @chmod($tmp, 0644);
        if (@rename($tmp, $ht)) return true;
        @unlink($tmp);
        return false;
    };
    if (!$put(GATE_HTACCESS)) return;
    if (gate_rewrite_ok()) return;
    if ($before === null) @unlink($ht); else $put($before);
    if ($bad !== '') @file_put_contents($bad, json_encode(['sum' => $sum, 'at' => time()]));
}

if (isset($_GET['probe'])) {
    if ($_GET['probe'] === '2') gate_json(200, ['rewrite' => true]);
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') gate_json(405, ['ok' => false]);
    if (!gate_admin_ok()) gate_json(403, ['ok' => false]);
    $d = gate_dir();
    $lk = $d !== '' ? @fopen($d . '/coldd-gate-lock.lock', 'c') : false;
    if ($lk === false || !flock($lk, LOCK_EX | LOCK_NB)) gate_json(409, ['ok' => false, 'busy' => true]);
    $root = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? __DIR__), '/');
    $ht = $root . '/.htaccess';
    $before = is_file($ht) ? (string)file_get_contents($ht) : null;
    $wrote = false;
    if ($before !== GATE_HTACCESS) {
        $wrote = @file_put_contents($ht, GATE_HTACCESS) !== false;
    }
    $mode = gate_mode(true);
    $pages = gate_lock_pages($root, $mode === 'maintenance', isset($_GET['renew']));
    gate_json(200, ['ok' => true, 'wrote' => $wrote, 'mode' => $mode, 'pages' => $pages]);
}

// POST /gate.php?pass=1 (t=<access token>): staff and testers get a signed pass cookie.
if (isset($_GET['pass']) || isset($_GET['clear'])) {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') gate_json(405, ['ok' => false]);
    if (isset($_GET['clear'])) { gate_set_cookie('', 0); gate_json(200, ['ok' => true]); }
    $t = (string)($_POST['t'] ?? '');
    if ($t === '' || strlen($t) > 8192 || !preg_match('/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/D', $t)) gate_json(400, ['ok' => false]);
    $pre = json_decode(b64u_dec(explode('.', $t)[1]), true);
    if (!is_array($pre) || (int)($pre['exp'] ?? 0) <= time() || (string)($pre['sub'] ?? '') === '') gate_json(400, ['ok' => false]);
    $ra = gate_http('POST', '/rest/v1/rpc/is_admin', ['Authorization: Bearer ' . $t, 'Content-Type: application/json'], '{}');
    $isAdmin = $ra && $ra['code'] === 200 && trim($ra['body']) === 'true';
    if (!$isAdmin) {
        $r = gate_http('POST', '/rest/v1/rpc/site_gate_allowed', ['Authorization: Bearer ' . $t, 'Content-Type: application/json'], '{}');
        if (!$r || $r['code'] !== 200 || trim($r['body']) !== 'true') { gate_set_cookie('', 0); gate_json(403, ['ok' => false]); }
    }
    $claims = json_decode(b64u_dec(explode('.', $t)[1]), true);
    $key = gate_key();
    if ($key === '') gate_json(500, ['ok' => false]);
    $exp = time() + GATE_PASS_TTL;
    $p = b64u((string)json_encode(['u' => (string)($claims['sub'] ?? ''), 'e' => $exp, 'a' => $isAdmin ? 1 : 0]));
    gate_set_cookie($p . '.' . b64u(hash_hmac('sha256', $p, $key, true)), GATE_PASS_TTL);
    gate_json(200, ['ok' => true, 'exp' => $exp, 'admin' => $isAdmin]);
}

// GET /gate.php?asset=admin.js&v=<label>: admin scripts and styles, for admins only.
if (isset($_GET['asset'])) {
    $name = (string)$_GET['asset'];
    if (!in_array($name, GATE_ADMIN_ASSETS, true)) { http_response_code(404); exit; }
    if (!gate_admin_ok()) { http_response_code(403); header('Cache-Control: private, no-store'); exit; }
    $ar = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? __DIR__));
    $af = $ar ? $ar . '/' . $name : '';
    if ($af === '' || !is_file($af)) { http_response_code(404); exit; }
    header('Content-Type: ' . (substr($name, -4) === '.css' ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8'));
    header(isset($_GET['v']) ? 'Cache-Control: private, max-age=31536000, immutable' : 'Cache-Control: private, no-cache');
    $etag = '"' . md5($name . filemtime($af) . filesize($af)) . '"';
    header('ETag: ' . $etag);
    if (trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) { http_response_code(304); exit; }
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;
    readfile($af);
    exit;
}

// GET /<code> and /go/<code> (.htaccess sends them here as ?link=<code>): short campaign
// links, sent on to the link's page with ?cmp=<code>. The code -> page map comes from
// campaign_link_targets() and is kept for a minute; an unknown code gets the 404 page.
function gate_campaign_links(string $code = '', bool $fresh = false): array {
    $d = gate_dir();
    $f = $d !== '' ? $d . '/coldd-campaign-links.json' : '';
    $old = null;
    if ($f !== '' && is_file($f)) {
        $old = json_decode((string)@file_get_contents($f), true);
        if (is_array($old) && time() - (int)@filemtime($f) < 60) return $old;
        if (!$fresh && is_array($old) && isset($old[$code])) {
            gate_after('campaign-links', function (): void { gate_campaign_links('', true); });
            return $old;
        }
    }
    $r = gate_http('POST', '/rest/v1/rpc/campaign_link_targets', ['Content-Type: application/json'], '{}');
    $map = ($r && $r['code'] === 200) ? json_decode($r['body'], true) : null;
    if (!is_array($map)) {
        if (is_array($old)) { @touch($f); return $old; }
        return [];
    }
    if ($f !== '') {
        $tmp = $f . '.' . bin2hex(random_bytes(4));
        if (@file_put_contents($tmp, json_encode($map)) !== false) {
            @chmod($tmp, 0600);
            if (!@rename($tmp, $f)) @unlink($tmp);
        }
    }
    return $map;
}

if (isset($_GET['link'])) {
    $code = strtolower((string)$_GET['link']);
    $map = preg_match('/^[a-z0-9-]{1,60}$/', $code) ? gate_campaign_links($code) : [];
    $dest = (isset($map[$code]) && is_string($map[$code])) ? $map[$code] : '';
    if ($dest !== '' && preg_match('#^/(?![/\\\\])[^\s<>"]*$#', $dest)) {
        $hash = '';
        $p = strpos($dest, '#');
        if ($p !== false) { $hash = substr($dest, $p); $dest = substr($dest, 0, $p); }
        header('Cache-Control: no-store');
        header('Location: https://coldd.dev' . $dest . (strpos($dest, '?') === false ? '?' : '&') . 'cmp=' . rawurlencode($code) . $hash, true, 302);
        exit;
    }
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    $nf = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? __DIR__), '/') . '/404.html';
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD' && is_file($nf)) readfile($nf);
    exit;
}

$uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
// cdn.coldd.dev is an alias of this site, so it answered with a second copy of every page.
// Pages belong to coldd.dev; the images, uploads and downloads there never reach this file.
if (strtolower((string)($_SERVER['HTTP_HOST'] ?? '')) === 'cdn.coldd.dev' && substr($uri, 0, 1) === '/'
    && in_array((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'), ['GET', 'HEAD'], true)) {
    header('Location: https://coldd.dev' . $uri, true, 301);
    exit;
}
$path = rawurldecode((string)parse_url($uri, PHP_URL_PATH));
$root = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? __DIR__));
// /parcel/<slug> is one page for every product: it is served as /parcel/, with the
// product's name and picture filled in by gate_serve_parcel().
$parcel = '';
if (preg_match('#^/parcel/([a-z0-9][a-z0-9-]{0,119})/?$#iD', $path, $pm)) { $parcel = strtolower($pm[1]); $path = '/parcel/'; }
$file = ($root && substr($path, -1) === '/') ? realpath($root . $path . 'index.html') : false;
// The rules below match on $path, so it must name the very folder of the file served:
// "/signin/../shop/" would otherwise pass as a sign-in page and serve the shop.
$dir = $file ? str_replace(DIRECTORY_SEPARATOR, '/', substr($file, strlen((string)$root), -strlen('index.html'))) : '';
if (!$root || !$file || strpos($file, $root . DIRECTORY_SEPARATOR) !== 0 || !is_file($file) || $dir !== $path) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    $nf = $root ? $root . '/404.html' : '';
    if ($nf !== '' && is_file($nf)) readfile($nf);
    exit;
}

function gate_serve(string $file, bool $private): void {
    header('Content-Type: text/html; charset=utf-8');
    header($private ? 'Cache-Control: private, no-store' : 'Cache-Control: no-cache');
    header('Last-Modified: ' . gmdate('D, d M Y H:i:s', (int)filemtime($file)) . ' GMT');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;
    readfile($file);
    exit;
}

// The name and picture come from the product's own pre-built page (already escaped there);
// without one the page keeps its plain wording.
function gate_serve_parcel(string $root, string $file, string $slug, bool $private): void {
    header('Content-Type: text/html; charset=utf-8');
    header($private ? 'Cache-Control: private, no-store' : 'Cache-Control: no-cache');
    header('X-Robots-Tag: noindex');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;
    $html = (string)@file_get_contents($file);
    $shell = $root . '/product/' . $slug . '/index.html';
    $src = is_file($shell) ? (string)@file_get_contents($shell, false, null, 0, 60000) : '';
    if (preg_match('#<meta property="og:title" content="([^"<>]{1,200})"#', $src, $m)) {
        $html = str_replace('Your coldd purchase', (string)preg_replace('/ - coldd( Development)?$/', '', $m[1]), $html);
    }
    if (preg_match('#<meta property="og:image" content="https://cdn\.coldd\.dev/media/([^"<>?\s]{1,400})"#', $src, $m)) {
        $html = str_replace(['content="https://coldd.dev/banner.jpg"', 'src="/banner.jpg"'],
            ['content="https://cdn.coldd.dev/media/' . $m[1] . '"', 'src="/thumb.php/640/media/' . $m[1] . '.webp"'], $html);
    }
    echo $html;
    exit;
}

if (preg_match(GATE_OPEN_PATHS, $path)) gate_serve($file, false);

// Admin pages: only for accounts the database says are admins, whatever the site mode.
if (preg_match('#^/admin(/|$)#', $path)) {
    if (gate_admin_ok()) gate_serve($file, true);
    $html = (string)@file_get_contents($file);
    $pk = function (string $re, string $fallback) use ($html): string { return preg_match($re, $html, $m) ? $m[0] : $fallback; };
    $css = $pk('#<link rel="stylesheet" href="/styles\.css[^"]*"\s*/?>#', '<link rel="stylesheet" href="/styles.css?v=20261215dev" />');
    $sdk = $pk('#<script src="https://cdn\.jsdelivr\.net/npm/@supabase/supabase-js@[^>]*></script>#', '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.2/dist/umd/supabase.min.js" integrity="sha384-B2duOBIryCXbX4eDE4BdJwtNkQMRQde3o6IsjfPW28E6aH1CYE96hHeZRG3zY56O" crossorigin="anonymous" referrerpolicy="no-referrer"></script>');
    $init = $pk('#<script src="/supabase-init\.js[^"]*"></script>#', '<script src="/supabase-init.js?v=20261224pp"></script>');
    http_response_code(403);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: private, no-store');
    header('X-Robots-Tag: noindex');
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex" />'
        . '<title>coldd Development</title><link rel="icon" type="image/png" href="/logo.png" />' . $css . '</head><body>'
        . '<div class="gate-overlay"><div class="gate-card glass"><img class="gate-logo" src="/logo.png" alt="coldd" /><h2>Staff only</h2>'
        . '<p class="gate-msg" id="admGateMsg">Checking your account...</p>'
        . '<div id="admGateBtns" style="display:none;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px">'
        . '<button class="auth-oauth" type="button" id="admGateDiscord">Sign in with Discord</button>'
        . '<button class="auth-oauth" type="button" id="admGateRoblox">Sign in with Roblox</button></div></div></div>'
        . $sdk . $init
        . '<script>(function(){var m=document.getElementById("admGateMsg"),b=document.getElementById("admGateBtns");'
        . 'function out(t){m.textContent=t;b.style.display="flex";}'
        . 'document.getElementById("admGateDiscord").onclick=function(){if(window.coldAuth)window.coldAuth.signInDiscord();};'
        . 'document.getElementById("admGateRoblox").onclick=function(){if(window.coldAuth)window.coldAuth.signInRoblox(location.pathname+location.search);};'
        . 'var c=window.coldSupabase;if(!c){out("Sign in with a staff account.");return;}var k="coldd_admgate_try",n=Date.now();'
        . 'c.auth.getSession().then(function(r){var s=r&&r.data&&r.data.session;if(!s){out("Sign in with a staff account.");return;}'
        . 'return fetch("/gate.php?pass=1",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"t="+encodeURIComponent(s.access_token)}).then(function(x){return x.json().catch(function(){return {};});}).then(function(j){'
        . 'var last=0;try{last=Number(sessionStorage.getItem(k)||0);}catch(e){}'
        . 'if(j&&j.admin&&n-last>30000){try{sessionStorage.setItem(k,String(n));}catch(e){}location.reload();return;}'
        . 'out("This account is not staff.");});'
        . '}).catch(function(){out("Sign in with a staff account.");});})();</script>'
        . '</body></html>';
    exit;
}

$mode = gate_mode();

// After the response is sent: keep .htaccess and the page locks in step with the code and
// the mode (deploys add fresh readable copies; reopening the site unlocks them). At most
// once a minute.
register_shutdown_function(function () use ($root, $mode): void {
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    $d = gate_dir();
    if ($d === '') return;
    $stamp = $d . '/coldd-gate-lock.json';
    $raw = @file_get_contents($stamp);
    $j = is_string($raw) ? json_decode($raw, true) : null;
    if (is_array($j) && ($j['mode'] ?? '') === $mode && (time() - (int)($j['at'] ?? 0)) < 60) return;
    $h = @fopen($d . '/coldd-gate-lock.lock', 'c');
    if ($h === false || !flock($h, LOCK_EX | LOCK_NB)) return;
    @file_put_contents($stamp, json_encode(['mode' => $mode, 'at' => time()]));
    gate_sync_htaccess((string)$root);
    gate_lock_pages($root, $mode === 'maintenance');
    flock($h, LOCK_UN);
    fclose($h);
});
if ($parcel !== '' && ($mode !== 'maintenance' || gate_pass_ok())) gate_serve_parcel((string)$root, $file, $parcel, $mode === 'maintenance');
if ($mode !== 'maintenance') gate_serve($file, false);
if (gate_pass_ok()) gate_serve($file, true);

// Maintenance screen: only the sign-in pieces of the page, none of its content.
$html = (string)@file_get_contents($file);
$pick = function (string $re, string $fallback) use ($html): string {
    return preg_match($re, $html, $m) ? $m[0] : $fallback;
};
$css = $pick('#<link rel="stylesheet" href="/styles\.css[^"]*"\s*/?>#', '<link rel="stylesheet" href="/styles.css?v=20261215dev" />');
$sdk = $pick('#<script src="https://cdn\.jsdelivr\.net/npm/@supabase/supabase-js@[^>]*></script>#', '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.2/dist/umd/supabase.min.js" integrity="sha384-B2duOBIryCXbX4eDE4BdJwtNkQMRQde3o6IsjfPW28E6aH1CYE96hHeZRG3zY56O" crossorigin="anonymous" referrerpolicy="no-referrer"></script>');
$init = $pick('#<script src="/supabase-init\.js[^"]*"></script>#', '<script src="/supabase-init.js?v=20261224pp"></script>');
$sg = $pick('#<script src="/site-gate\.js[^"]*"></script>#', '<script src="/site-gate.js?v=20261215dev"></script>');

http_response_code(503);
header('Retry-After: 600');
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;
echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" />'
    . '<meta name="viewport" content="width=device-width, initial-scale=1" />'
    . '<meta name="robots" content="noindex" />'
    . '<title>coldd Development</title><link rel="icon" type="image/png" href="/logo.png" />'
    . '<script>try{var t=localStorage.getItem("coldd_theme");if(t==="light"||(t==="system"&&matchMedia("(prefers-color-scheme: light)").matches))document.documentElement.setAttribute("data-theme","light");localStorage.setItem("coldd_site_mode","maintenance");}catch(e){}</script>'
    . $css . '</head><body>' . $sdk . $init
    . '<script>(function(){var c=window.coldSupabase;if(!c)return;var k="coldd_gate_try",n=Date.now();var pm=location.pathname.match(/^\/product\/([^\/]+)\/?$/);'
    . 'if(!pm){try{if(n-Number(sessionStorage.getItem(k)||0)<30000)return;}catch(e){}}'
    . 'c.auth.getSession().then(function(r){var s=r&&r.data&&r.data.session;if(!s)return;'
    . 'return fetch("/gate.php?pass=1",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"t="+encodeURIComponent(s.access_token)}).then(function(x){if(!x.ok)return;'
    . 'if(pm){var id;try{id=encodeURIComponent(decodeURIComponent(pm[1]));}catch(e){id=encodeURIComponent(pm[1]);}var q=location.search.replace(/^\?/,"");location.replace("/product/?id="+id+(q?"&"+q:"")+location.hash);return;}'
    . 'try{sessionStorage.setItem(k,String(n));}catch(e){}location.reload();});'
    . '}).catch(function(){});})();</script>'
    . $sg . '</body></html>';
