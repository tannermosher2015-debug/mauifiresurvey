<?php
// PHP port of netlify/functions/petition.js. GET: Yes/No counts plus Yes signer names.
// POST: sign; the first signature per name wins.
require __DIR__ . '/_lib.php';
send_headers('GET, POST, OPTIONS');
$m = $_SERVER['REQUEST_METHOD'];
if ($m === 'OPTIONS') out(200, '');
if ($m !== 'GET' && $m !== 'POST') out(405, ['error' => 'Method not allowed']);
if (!storage_ready()) out(500, ['error' => 'Storage not configured.']);

const PREFIX = 'petition:step:';
const NAME_RE = "/^[\\p{L}\\p{M}][\\p{L}\\p{M}'\u{2018}\u{2019}\u{02BB} .-]{0,39}$/u";

function nfc($s) { return class_exists('Normalizer') ? Normalizer::normalize($s, Normalizer::FORM_C) : $s; }
function clean($s) { return is_string($s) ? trim(preg_replace('/\s+/u', ' ', nfc($s))) : ''; }
// Dedupe key only: lowercase, no accents, kahako, okina or apostrophes, single spaces.
function key_part($s) {
    $d = class_exists('Normalizer') ? Normalizer::normalize($s, Normalizer::FORM_D) : $s;
    $d = preg_replace("/[\\p{M}'\u{2018}\u{2019}\u{02BB}.]/u", '', $d);
    return preg_replace('/[\s-]+/u', '-', mb_strtolower($d));
}

function tally() {
    $keys = redis('KEYS', PREFIX . '*') ?: [];
    $vals = $keys ? redis('MGET', ...$keys) : [];
    $rows = [];
    foreach ($vals as $v) { $r = is_string($v) ? json_decode($v, true) : null; if (is_array($r)) $rows[] = $r; }
    usort($rows, fn($a, $b) => strcmp((string)($a['ts'] ?? ''), (string)($b['ts'] ?? '')));
    $yes = []; $no = 0;
    foreach ($rows as $r) {
        if (($r['answer'] ?? '') === 'yes') $yes[] = $r['first'] . ' ' . $r['last'];
        elseif (($r['answer'] ?? '') === 'no') $no++;
    }
    return ['yes' => count($yes), 'no' => $no, 'total' => count($yes) + $no, 'supporters' => $yes];
}

if ($m === 'GET') {
    try { out(200, tally()); }
    catch (Throwable $e) { error_log('Petition tally error: ' . $e->getMessage()); out(500, ['error' => 'Could not load the tally.']); }
}

$body = read_body(2000);
$first = clean($body['first'] ?? null);
$last = clean($body['last'] ?? null);
$answer = $body['answer'] ?? null;
if (!preg_match(NAME_RE, $first) || !preg_match(NAME_RE, $last)) out(400, ['error' => 'Please enter your real first and last name.']);
if ($answer !== 'yes' && $answer !== 'no') out(400, ['error' => 'Please pick Yes or No.']);

try {
    if (rate_limited('petition:rl:', 'mfd-petition:', 60, 3600)) out(429, ['error' => 'Too many answers from this network. Please try again later.']);
} catch (Throwable $e) {
    error_log('Petition rate-limit check failed: ' . $e->getMessage());
    out(503, ['error' => 'Service temporarily unavailable. Please try again shortly.']);
}

try {
    $key = PREFIX . key_part($first) . '|' . key_part($last);
    $set = redis('SET', $key, json_encode(['first' => $first, 'last' => $last, 'answer' => $answer, 'ts' => iso_now()], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 'NX');
    out(200, tally() + ['already' => $set !== 'OK']);
} catch (Throwable $e) {
    error_log('Petition submit error: ' . $e->getMessage());
    out(500, ['error' => 'Could not save your answer. Please try again.']);
}
