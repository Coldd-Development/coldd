<?php
// dl.php - sends a paid file to a buyer and records what was sent. Deployed by git push with
// upload.php, so it is served at cdn.coldd.dev/dl.php.
//
// Same signed-link rules as cdn/download.php (which staff links still use), plus "log": the
// download_log row get-download-url made for this click. The byte range that went out is reported
// back to get-download-url (action "sent"). Cloudflare takes the file faster than the buyer does,
// so "sent" does not prove the buyer has it: the buyer's page compares what arrived with
// X-File-Size and confirms that itself (action "received", app.js __coldDownload).
//
//   GET /dl.php?path=..&name=..&log=<uuid>&exp=..&sig=..
//   sig = HMAC-SHA256("v2|dl|<path>|<exp>|<log>|<name>", secret)

declare(strict_types=1);

require dirname(__DIR__) . '/private/cdn-lib.php';

const DL_REPORT_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co/functions/v1/get-download-url?forceFunctionRegion=eu-central-1';
const DL_REPORT_KEY = 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7';

$cfg = cdn_cfg();
$origins = (array)($cfg['allowed_origins'] ?? ['https://coldd.dev']);
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '' && in_array($origin, $origins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Expose-Headers: Content-Length, Content-Disposition, X-File-Size');
    header('Vary: Origin');
}

function fail(int $code, string $msg): never {
    http_response_code($code);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo $msg;
    exit;
}

function report_sent(string $secret, string $log, int $from, int $to, int $size): void {
    $exp = time() + 300;
    $body = json_encode([
        'action' => 'sent', 'log' => $log, 'from' => $from, 'to' => $to, 'size' => $size, 'exp' => $exp,
        'sig' => hash_hmac('sha256', implode('|', ['v2', 'sent', $log, $from, $to, $size, $exp]), $secret),
    ]);
    for ($try = 0; $try < 3; $try++) {
        if ($try > 0) sleep($try);
        $ch = curl_init(DL_REPORT_URL);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'apikey: ' . DL_REPORT_KEY, 'Authorization: Bearer ' . DL_REPORT_KEY],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 15,
        ]);
        curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if ($code >= 200 && $code < 500) return;
    }
    error_log('[dl] could not record download ' . $log);
}

$secret = (string)($cfg['secret'] ?? '');
$privRoot = rtrim((string)($cfg['private_root'] ?? dirname(__DIR__) . '/private/files'), '/');
if ($secret === '' || strlen($secret) < 32) fail(503, 'Downloads are not configured.');

$method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method !== 'GET' && $method !== 'HEAD') fail(405, 'GET required.');
$path = (string)($_GET['path'] ?? '');
$name = (string)($_GET['name'] ?? '');
$log  = (string)($_GET['log'] ?? '');
$exp  = (int)($_GET['exp'] ?? 0);
$sig  = (string)($_GET['sig'] ?? '');

if ($exp < time()) fail(403, 'This download link has expired. Please request a new one from your account.');
$expected = hash_hmac('sha256', implode('|', ['v2', 'dl', $path, $exp, $log, $name]), $secret);
if (!hash_equals($expected, $sig)) fail(403, 'Invalid download link.');
if (!preg_match('#^[a-z0-9][a-z0-9._\-/]{0,240}$#D', $path) || str_contains($path, '..') || str_contains($path, '//') || str_contains($path, '/.')) fail(400, 'Bad path.');
if (!preg_match('#^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$#D', $log)) fail(400, 'Bad link.');

$local = $privRoot . '/' . $path;
$source = null; $size = 0;
if (box_enabled()) {
    [$st, $sz] = box_size('private/' . $path);
    if ($st === 'ok') { $source = 'box'; $size = $sz; }
    elseif ($st === 'error' && !is_file($local)) fail(503, 'Storage is temporarily unavailable. Please try again in a minute.');
}
if ($source === null && is_file($local)) { $source = 'local'; $size = (int)filesize($local); }
if ($source === null || $size <= 0) fail(404, 'File not found.');

$start = 0;
$end = $size - 1;
$status = 200;
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'], $m) && ($m[1] !== '' || $m[2] !== '')) {
    if ($m[1] === '') { $start = max(0, $size - (int)$m[2]); }
    else { $start = (int)$m[1]; if ($m[2] !== '') $end = min($end, (int)$m[2]); }
    if ($start > $end || $start >= $size) { header("Content-Range: bytes */$size"); fail(416, 'Bad range.'); }
    $status = 206;
}

$safeName = preg_replace('/[^A-Za-z0-9._ \-]+/', '_', $name !== '' ? $name : basename($path));
http_response_code($status);
header('Content-Type: application/octet-stream');
header('Content-Disposition: attachment; filename="' . $safeName . '"; filename*=UTF-8\'\'' . rawurlencode($safeName));
header('Accept-Ranges: bytes');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header('X-File-Size: ' . $size);
header('Content-Length: ' . ($end - $start + 1));
if ($status === 206) header("Content-Range: bytes $start-$end/$size");
if ($method === 'HEAD') exit;

@set_time_limit(0);
ignore_user_abort(true);
while (ob_get_level() > 0) ob_end_clean();

$sent = 0;
$send = function (string $chunk) use (&$sent): int {
    if (connection_aborted()) return 0;
    echo $chunk;
    flush();
    if (connection_aborted()) return 0;
    $sent += strlen($chunk);
    return strlen($chunk);
};

if ($source === 'box') {
    box_stream('private/' . $path, $start, $end, $send);
} else {
    $fh = fopen($local, 'rb');
    fseek($fh, $start);
    $left = $end - $start + 1;
    while ($left > 0 && !feof($fh)) {
        $chunk = fread($fh, (int)min(1048576, $left));
        if ($chunk === false || $chunk === '' || $send($chunk) === 0) break;
        $left -= strlen($chunk);
    }
    fclose($fh);
}

if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
if ($sent > 0) report_sent($secret, $log, $start, $start + $sent - 1, $size);
