<?php
// Shared helpers for the Hostinger PHP port of netlify/functions/*.js (moved off Netlify 2026-12-08).
// Secrets live in api/_config.php, which is generated at deploy time and never committed.
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === '_lib.php') { http_response_code(404); exit; }

function cfg($k) {
    static $c = null;
    if ($c === null) { $f = __DIR__ . '/_config.php'; $c = is_file($f) ? (require $f) : []; }
    return $c[$k] ?? null;
}

const ALLOWED_ORIGINS = ['https://mauifirepulse.com', 'https://www.mauifirepulse.com'];

function send_headers($methods, $extraAllow = 'Content-Type') {
    $o = $_SERVER['HTTP_ORIGIN'] ?? '';
    header('Access-Control-Allow-Origin: ' . (in_array($o, ALLOWED_ORIGINS, true) ? $o : ALLOWED_ORIGINS[0]));
    header('Access-Control-Allow-Headers: ' . $extraAllow);
    if ($methods) header('Access-Control-Allow-Methods: ' . $methods);
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
}

function out($code, $obj) {
    http_response_code($code);
    echo $obj === '' ? '' : json_encode($obj, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// One Upstash REST command. Throws on transport failure or an Upstash error.
function redis(...$args) {
    $ch = curl_init(cfg('upstash_url'));
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . cfg('upstash_token'), 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($args, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $raw = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $d = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($d) || isset($d['error']) || $code >= 400) throw new RuntimeException('redis: ' . ($d['error'] ?? "http $code"));
    return $d['result'] ?? null;
}

function storage_ready() { return cfg('upstash_url') && cfg('upstash_token'); }

function client_ip() {
    $xff = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
    $first = trim(explode(',', $xff)[0]);
    return $first !== '' ? $first : ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

// Fail closed: if the counter cannot be checked, the caller refuses the write.
function rate_limited($prefix, $salt, $limit, $window) {
    $key = $prefix . substr(hash('sha256', $salt . client_ip()), 0, 16);
    $count = redis('INCR', $key);
    if ($count === 1) redis('EXPIRE', $key, $window);
    return is_int($count) && $count > $limit;
}

function iso_now() {
    $t = microtime(true);
    return gmdate('Y-m-d\TH:i:s', (int)$t) . sprintf('.%03dZ', (int)(($t - floor($t)) * 1000));
}

function read_body($max) {
    $raw = file_get_contents('php://input');
    if (strlen($raw) > $max) out(413, ['error' => 'Payload too large']);
    $b = json_decode($raw === '' ? '{}' : $raw, true);
    if (!is_array($b)) out(400, ['error' => 'Invalid JSON']);
    return $b;
}

// comms survey: answers must be one of the literal options on comms-survey.html (no password on that page).
const COMMS_OPTIONS = [
  'commsPref' => ['HFFA email newsletter', 'Mass text from the union rep', 'WhatsApp Maui Division chat', 'Any of these is fine'],
  'focusPick' => ['Wages and step progression', 'Medical and post-retirement benefits', "Cancer coverage and workers' comp",
                  'Staffing, equipment and crew safety', 'Housing and cost of living on Maui', 'Other'],
];
