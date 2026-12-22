<?php
declare(strict_types=1);
// /thumb.php/<width>/media/<path>.<png|jpg|webp>.webp
//
// Small WebP copies of the product pictures in public_html/media. The originals are 1-3 MB
// each and were loaded into 330 px cards. The address ends in .webp so Cloudflare caches it.
// Anything that cannot be resized redirects to the original, so a picture is never lost.

const THUMB_WIDTHS = [320 => 78, 640 => 80, 1600 => 84];
const THUMB_MAX_PIXELS = 45000000;
const THUMB_MAX_BYTES = 40000000;
const THUMB_WORKERS = 3;

function thumb_original(string $rel, int $maxAge): void {
    header('Cache-Control: ' . ($maxAge > 0 ? 'public, max-age=' . $maxAge : 'no-store'));
    header('Location: https://cdn.coldd.dev/' . $rel, true, 302);
    exit;
}

function thumb_send(string $file, string $etag): void {
    header('Cache-Control: public, max-age=31536000, immutable');
    header('ETag: ' . $etag);
    if (trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) { http_response_code(304); exit; }
    header('Content-Type: image/webp');
    header('Content-Length: ' . (string)filesize($file));
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') readfile($file);
    exit;
}

function thumb_make(string $src, string $out, int $width, int $quality): bool {
    $info = @getimagesize($src);
    if (!is_array($info) || $info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > THUMB_MAX_PIXELS) return false;
    [$w, $h] = $info;
    switch ($info[2]) {
        case IMAGETYPE_PNG: $im = @imagecreatefrompng($src); break;
        case IMAGETYPE_JPEG: $im = @imagecreatefromjpeg($src); break;
        case IMAGETYPE_WEBP: $im = @imagecreatefromwebp($src); break;
        default: return false;
    }
    if (!$im) return false;
    $tw = min($width, $w);
    $th = max(1, (int)round($h * $tw / $w));
    $to = imagecreatetruecolor($tw, $th);
    if (!$to) return false;
    imagealphablending($to, false);
    imagesavealpha($to, true);
    if (!imagecopyresampled($to, $im, 0, 0, 0, 0, $tw, $th, $w, $h)) return false;
    unset($im);
    $tmp = $out . '.' . bin2hex(random_bytes(4));
    if (!@imagewebp($to, $tmp, $quality) || (int)@filesize($tmp) < 60) { @unlink($tmp); return false; }
    if (!@rename($tmp, $out)) { @unlink($tmp); return false; }
    return true;
}

$path = rawurldecode((string)parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH));
if (!preg_match('#^/thumb\.php/(\d{3,4})/(media/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*/)+[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:png|jpe?g|webp))\.webp$#i', $path, $m)
    || !isset(THUMB_WIDTHS[(int)$m[1]]) || strpos($m[2], '..') !== false) {
    http_response_code(404);
    header('Cache-Control: no-store');
    exit;
}
$width = (int)$m[1];
$rel = $m[2];
$root = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? __DIR__), '/');
$src = $root . '/' . $rel;
if (!is_file($src)) thumb_original($rel, 300);
$bytes = (int)filesize($src);
if ($bytes > THUMB_MAX_BYTES || !function_exists('imagewebp')) thumb_original($rel, 3600);

$etag = '"' . substr(sha1($rel . '|' . $bytes . '|' . (string)filemtime($src) . '|' . $width . '|' . THUMB_WIDTHS[$width]), 0, 20) . '"';
$dir = '';
foreach ([dirname($root) . '/private', sys_get_temp_dir()] as $d) {
    if (is_dir($d) && is_writable($d)) { $dir = $d . '/coldd-thumbs'; break; }
}
if ($dir === '') thumb_original($rel, 300);
$file = $dir . '/' . trim($etag, '"') . '.webp';
if (is_file($file)) thumb_send($file, $etag);
if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) thumb_original($rel, 300);
$free = @disk_free_space($dir);
if ($free !== false && $free < 1500000000) thumb_original($rel, 300);

// A few pictures at a time, so a burst of new ones cannot use up the server.
$slot = null;
for ($try = 0; $try < 60 && $slot === null; $try++) {
    for ($i = 0; $i < THUMB_WORKERS; $i++) {
        $h = @fopen($dir . '/slot' . $i . '.lock', 'c');
        if ($h !== false && flock($h, LOCK_EX | LOCK_NB)) { $slot = $h; break; }
        if ($h !== false) fclose($h);
    }
    if ($slot === null) usleep(50000);
}
if ($slot === null) thumb_original($rel, 0);
if (is_file($file)) thumb_send($file, $etag);
@ini_set('memory_limit', '512M');
@set_time_limit(25);
$ok = thumb_make($src, $file, $width, THUMB_WIDTHS[$width]);
flock($slot, LOCK_UN);
fclose($slot);
if (!$ok) thumb_original($rel, 3600);
thumb_send($file, $etag);
