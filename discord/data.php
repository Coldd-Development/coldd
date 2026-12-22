<?php
declare(strict_types=1);

const RV_URL = 'https://ekinmytmudjwfaqaqswp.supabase.co/rest/v1/reviews?select=stars,text,created_at,reply,reply_at,user_name,byline,avatar_url,recommended,listing_name,products(slug,title,is_active)&status=eq.approved&order=created_at.desc&limit=2000';
const RV_KEY = 'sb_publishable_q5JwjFnMT_0Uhu5rAlAkQA_DEGnhwV7';
const RV_TTL = 300;

header('Content-Type: application/json; charset=utf-8');
header('X-Robots-Tag: noindex');
header('Cache-Control: no-cache');

$file = sys_get_temp_dir() . '/coldd-discord-reviews-' . md5(__DIR__) . '.json';
$have = is_file($file) ? (string)@file_get_contents($file) : '';
if ($have !== '' && time() - (int)@filemtime($file) < RV_TTL) { echo $have; exit; }
if ($have !== '') @touch($file);

$c = curl_init(RV_URL);
curl_setopt_array($c, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 4,
    CURLOPT_TIMEOUT => 8,
    CURLOPT_HTTPHEADER => ['apikey: ' . RV_KEY, 'Accept: application/json'],
]);
$body = curl_exec($c);
$code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
curl_close($c);
$rows = $code === 200 && is_string($body) ? json_decode($body, true) : null;
if (is_array($rows) && $rows) {
    $tmp = $file . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $body) === false || !@rename($tmp, $file)) @unlink($tmp);
    echo $body;
    exit;
}
if ($have !== '') { echo $have; exit; }
http_response_code(502);
echo '[]';
