<?php
// view.php - shows a PRIVATE file from the Storage Box inside coldd.dev's own admin pages
// (finance receipts: photos, PDFs, screen recordings, saved emails). Deployed by git push with
// upload.php, so it is served at cdn.coldd.dev/view.php.
//
// Like download.php it only answers a short-lived HMAC link minted by an edge function
// (admin-get-upload-url, kind receiptView) after it checked the owner. Unlike download.php it
// sends the file's real type inline, so a PDF opens in a frame and a video plays and seeks
// (Range), and coldd.dev may read it by script (CORS). It only serves finance/ paths and a fixed
// list of types that cannot run script on this origin (no HTML, no SVG).
//
//   GET /view.php?path=finance/receipts/..&type=video/mp4&exp=..&sig=..
//   sig = HMAC-SHA256("v2|view|<path>|<exp>|<type>", secret)

declare(strict_types=1);

require dirname(__DIR__) . '/private/cdn-lib.php';

const VIEW_TYPES = [
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
    'application/pdf', 'video/mp4', 'video/webm', 'video/quicktime', 'text/plain',
];

$cfg = cdn_cfg();
$origins = (array)($cfg['allowed_origins'] ?? ['https://coldd.dev']);
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '' && in_array($origin, $origins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges');
    header('Vary: Origin');
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: range');
    http_response_code(204);
    exit;
}

function fail(int $code, string $msg): never {
    http_response_code($code);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo $msg;
    exit;
}

$secret = (string)($cfg['secret'] ?? '');
$privRoot = rtrim((string)($cfg['private_root'] ?? dirname(__DIR__) . '/private/files'), '/');
if ($secret === '' || strlen($secret) < 32) fail(503, 'Files are not configured.');

$path = (string)($_GET['path'] ?? '');
$type = (string)($_GET['type'] ?? '');
$exp  = (int)($_GET['exp'] ?? 0);
$sig  = (string)($_GET['sig'] ?? '');

if ($exp < time()) fail(403, 'This link has expired. Reload the page.');
$expected = hash_hmac('sha256', implode('|', ['v2', 'view', $path, $exp, $type]), $secret);
if (!hash_equals($expected, $sig)) fail(403, 'Invalid link.');
if (!preg_match('#^finance/[a-z0-9][a-z0-9._\-/]{0,240}$#', $path) || str_contains($path, '..') || str_contains($path, '//') || str_contains($path, '/.')) fail(400, 'Bad path.');
if (!in_array($type, VIEW_TYPES, true)) fail(400, 'Bad type.');

// Storage Box first, then (legacy) the hosting disk, the same as download.php.
$local = $privRoot . '/' . $path;
$source = null; $size = 0;
if (box_enabled()) {
    [$st, $sz] = box_size('private/' . $path);
    if ($st === 'ok') { $source = 'box'; $size = $sz; }
    elseif ($st === 'error' && !is_file($local)) fail(503, 'Storage is temporarily unavailable. Please try again in a minute.');
}
if ($source === null && is_file($local)) { $source = 'local'; $size = (int)filesize($local); }
if ($source === null) fail(404, 'File not found.');
if ($size <= 0) fail(404, 'File is empty.');

$start = 0;
$end = $size - 1;
$status = 200;
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'], $m) && ($m[1] !== '' || $m[2] !== '')) {
    if ($m[1] === '') { $start = max(0, $size - (int)$m[2]); }
    else { $start = (int)$m[1]; if ($m[2] !== '') $end = min($end, (int)$m[2]); }
    if ($start > $end || $start >= $size) { header("Content-Range: bytes */$size"); fail(416, 'Bad range.'); }
    $status = 206;
}

http_response_code($status);
header('Content-Type: ' . ($type === 'text/plain' ? 'text/plain; charset=utf-8' : $type));
header('Content-Disposition: inline; filename="' . basename($path) . '"');
header('Accept-Ranges: bytes');
// The link itself expires within the hour, so the browser may keep the file that long (a receipt
// opened again loads at once); "private" keeps it out of Cloudflare.
header('Cache-Control: private, max-age=3600');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Content-Length: ' . ($end - $start + 1));
if ($status === 206) header("Content-Range: bytes $start-$end/$size");

@set_time_limit(0);
while (ob_get_level() > 0) ob_end_clean();

if ($source === 'box') {
    box_stream('private/' . $path, $start, $end, function (string $chunk): int {
        if (connection_aborted()) return 0;
        echo $chunk;
        flush();
        return strlen($chunk);
    });
    exit;
}

$fh = fopen($local, 'rb');
fseek($fh, $start);
$left = $end - $start + 1;
while ($left > 0 && !feof($fh) && !connection_aborted()) {
    $chunk = fread($fh, (int)min(1048576, $left));
    if ($chunk === false || $chunk === '') break;
    echo $chunk;
    $left -= strlen($chunk);
    flush();
}
fclose($fh);
