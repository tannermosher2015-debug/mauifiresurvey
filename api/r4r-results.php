<?php
// Public tally for the two R4R surveys: counts per answer only. No rows, no free-text comments, no timestamps,
// so no one can link a person's answers across questions. The member-password copy with comments is results.php.
require __DIR__ . '/_lib.php';
send_headers('GET, OPTIONS');
$m = $_SERVER['REQUEST_METHOD'];
if ($m === 'OPTIONS') out(200, '');
if ($m !== 'GET') out(405, ['error' => 'Method not allowed']);
if (!storage_ready()) out(500, ['error' => 'Storage not configured.']);

const TEXT_FIELDS = ['biggestChange', 'otherComments', 'ff1Change', 'ff1Comments'];
const SKIP_FIELDS = ['surveyType', 'ts', 'priorities'];

function tally($rows) {
    $a = ['n' => count($rows), 'fields' => [], 'answered' => [], 'priorities' => ['n3' => 0, 'items' => []]];
    foreach ($rows as $r) {
        foreach ($r as $k => $v) {
            if (in_array($k, TEXT_FIELDS, true) || in_array($k, SKIP_FIELDS, true)) continue;
            $vals = is_array($v) ? $v : (($v === '' || $v === null) ? [] : [$v]);
            if (!$vals) continue;
            $a['answered'][$k] = ($a['answered'][$k] ?? 0) + 1;
            foreach ($vals as $x) { $x = (string)$x; $a['fields'][$k][$x] = ($a['fields'][$k][$x] ?? 0) + 1; }
        }
        $p = $r['priorities'] ?? null;
        if (is_array($p) && count($p) === 3) {
            $a['priorities']['n3']++;
            foreach (array_values($p) as $i => $item) {
                if (!is_string($item)) continue;
                $a['priorities']['items'][$item] = $a['priorities']['items'][$item] ?? [0, 0, 0];
                $a['priorities']['items'][$item][$i]++;
            }
        }
    }
    return $a;
}

function rows_for($p) {
    $keys = redis('KEYS', "r4r:$p:*");
    $rows = [];
    if ($keys) foreach (redis('MGET', ...$keys) as $v) { $r = $v === null ? null : json_decode($v, true); if (is_array($r)) $rows[] = $r; }
    return $rows;
}

try {
    out(200, ['ranked' => tally(rows_for('ranked')), 'ff1' => tally(rows_for('ff1'))]);
} catch (Throwable $e) {
    error_log('R4R results error: ' . $e->getMessage());
    out(500, ['error' => 'Could not load results. Please try again.']);
}
