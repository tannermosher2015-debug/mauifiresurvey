<?php
// Public tally for the comms survey: counts per fixed option only. Never returns the free-text write-ins.
require __DIR__ . '/_lib.php';
send_headers('GET, OPTIONS');
$m = $_SERVER['REQUEST_METHOD'];
if ($m === 'OPTIONS') out(200, '');
if ($m !== 'GET') out(405, ['error' => 'Method not allowed']);
if (!storage_ready()) out(500, ['error' => 'Storage not configured.']);

try {
    $keys = redis('KEYS', 'r4r:comms:*');
    $rows = [];
    if ($keys) foreach (redis('MGET', ...$keys) as $v) { $r = $v === null ? null : json_decode($v, true); if (is_array($r)) $rows[] = $r; }
    $res = ['total' => count($rows)];
    foreach (COMMS_OPTIONS as $field => $opts) {
        $res[$field] = array_map(fn($o) => ['label' => $o, 'count' => count(array_filter($rows, fn($r) => ($r[$field] ?? null) === $o))], $opts);
    }
    out(200, $res);
} catch (Throwable $e) {
    error_log('Comms results error: ' . $e->getMessage());
    out(500, ['error' => 'Could not load results. Please try again.']);
}
