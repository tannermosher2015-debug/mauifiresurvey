<?php
// PHP port of netlify/functions/submit.js: store one anonymous survey response in Upstash.
require __DIR__ . '/_lib.php';
send_headers('POST, OPTIONS');
$m = $_SERVER['REQUEST_METHOD'];
if ($m === 'OPTIONS') out(200, '');
if ($m !== 'POST') out(405, ['error' => 'Method not allowed']);
if (!storage_ready()) out(500, ['error' => 'Storage not configured.']);

// Union of both survey definitions (js/survey.js, js/ff1-survey.js). Add new question ids here.
const ALLOWED_FIELDS = [
  'surveyType',
  'rank', 'workedEngine', 'reached288', 'hoursWorked', 'shortfallReason',
  'awareRestriction', 'restrictionImpact', 'shiftsMissed', 'awareTA', 'taConsistency',
  'supportChange', 'priority', 'biggestChange', 'otherComments',
  'yearsOnDept', 'hasTAd', 'r4rAwareness', 'everRelocated', 'relocationTime',
  'crewSafety', 'back12Burden', 'easierShifts', 'negativeImpact', 'awareTAPolicy',
  'taExperience', 'taDoubleStandard', 'policyFairness', 'voiceWeight', 'comfortSpeakingUp',
  'ff1Change', 'ff1Comments',
  'apparatus', 'priorities',
  'commsPref', 'focusPick', 'focusOther',
];

// comms survey: answers must be one of the literal options on comms-survey.html (no password on that page).
const COMMS_OPTIONS = [
  'commsPref' => ['HFFA email newsletter', 'Mass text from the union rep', 'WhatsApp Maui Division chat', 'Any of these is fine'],
  'focusPick' => ['Wages and step progression', 'Medical and post-retirement benefits', "Cancer coverage and workers' comp",
                  'Staffing, equipment and crew safety', 'Housing and cost of living on Maui', 'Other'],
];

function sanitize($body) {
    $o = [];
    foreach ($body as $k => $v) {
        if (!in_array($k, ALLOWED_FIELDS, true)) continue;
        if (is_string($v)) $o[$k] = mb_substr($v, 0, 2000);
        elseif (is_int($v) || is_float($v) || is_bool($v)) $o[$k] = $v;
        elseif (is_array($v) && array_is_list($v)) $o[$k] = array_map(fn($x) => mb_substr($x, 0, 200), array_slice(array_values(array_filter($v, 'is_string')), 0, 20));
    }
    return $o;
}

$body = read_body(20000);
$type = $body['surveyType'] ?? null;
if (!in_array($type, ['ranked', 'ff1', 'comms'], true)) out(400, ['error' => 'Invalid surveyType']);
if ($type === 'comms') {
    foreach (COMMS_OPTIONS as $f => $ok) if (!in_array($body[$f] ?? null, $ok, true)) out(400, ['error' => 'Invalid answer']);
}

try {
    // comms: own bucket and a higher cap, because several members can share one station network.
    if (rate_limited('r4r:rl:', $type === 'comms' ? 'mfd:comms:' : 'mfd:', $type === 'comms' ? 40 : 8, 3600)) out(429, ['error' => 'Too many submissions from this network. Please try again later.']);
} catch (Throwable $e) {
    error_log('Rate-limit check failed (rejecting submission): ' . $e->getMessage());
    out(503, ['error' => 'Service temporarily unavailable. Please try again shortly.']);
}

try {
    $rand = substr(base_convert(bin2hex(random_bytes(6)), 16, 36), 0, 8);
    $key = 'r4r:' . $type . ':' . (int)round(microtime(true) * 1000) . '_' . $rand;
    $rec = sanitize($body); $rec['surveyType'] = $type; $rec['ts'] = iso_now();
    if ($type === 'comms') { if (($rec['focusPick'] ?? '') === 'Other') $rec['focusOther'] = mb_substr($rec['focusOther'] ?? '', 0, 500); else unset($rec['focusOther']); }
    redis('SET', $key, json_encode($rec, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    out(200, ['success' => true]);
} catch (Throwable $e) {
    error_log('Submit error: ' . $e->getMessage());
    out(500, ['error' => 'Could not save your response. Please try again.']);
}
