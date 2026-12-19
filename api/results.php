<?php
// PHP port of netlify/functions/results.js: members-only survey results behind MEMBER_PASSWORD.
require __DIR__ . '/_lib.php';
send_headers(null, 'Content-Type, x-member-pass');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') out(200, '');
if (!storage_ready()) out(500, ['error' => 'Storage not configured.']);

// Unset password: refuse rather than expose results (same as the Netlify function).
$required = cfg('member_password');
if (!$required) out(500, ['error' => 'Results are not configured yet.']);
$provided = $_SERVER['HTTP_X_MEMBER_PASS'] ?? '';
if (!hash_equals((string)$required, (string)$provided)) out(401, ['error' => 'Members only. Enter the member password.']);
if (!empty($_GET['check'])) out(200, ['ok' => true]);

function fetch_by_prefix($p) {
    $keys = redis('KEYS', "r4r:$p:*");
    if (!$keys) return [];
    $vals = redis('MGET', ...$keys);
    $rows = [];
    foreach ($vals as $v) { if ($v === null) continue; $r = json_decode($v, true); if (is_array($r)) $rows[] = $r; }
    return $rows;
}

try {
    $ranked = fetch_by_prefix('ranked'); $ff1 = fetch_by_prefix('ff1'); $comms = fetch_by_prefix('comms');
    out(200, ['ranked' => $ranked, 'ff1' => $ff1, 'comms' => $comms, 'totalRanked' => count($ranked), 'totalFF1' => count($ff1), 'total' => count($ranked) + count($ff1)]);
} catch (Throwable $e) {
    error_log('Results error: ' . $e->getMessage());
    out(500, ['error' => 'Could not load results. Please try again.']);
}
