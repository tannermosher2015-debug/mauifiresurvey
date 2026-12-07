// One step a year petition. Public page, so this function is public too.
// POST signs (first signature per name wins, so nobody can flip a coworker's answer).
// GET returns the Yes and No counts plus the names of Yes signers only, never timestamps.
const crypto = require("crypto");

const PREFIX = "petition:step:";
const RL_LIMIT = 60;     // per network per hour: a whole station can sign from one Wi-Fi
const RL_WINDOW = 3600;
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}'‘’ʻ .-]{0,39}$/u;

const redis = async (...args) => {
  const res = await fetch(process.env.UPSTASH_REDIS_REST_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
};

const ALLOWED_ORIGINS = ["https://mauifirepulse.com", "https://www.mauifirepulse.com"];
const corsOrigin = (event) => {
  const o = event.headers && (event.headers.origin || event.headers.Origin);
  return ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0];
};
const clientIp = (event) => {
  const h = event.headers || {};
  return h["x-nf-client-connection-ip"] || (h["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
};
const ipHash = (ip) => crypto.createHash("sha256").update("mfd-petition:" + ip).digest("hex").slice(0, 16);

const clean = (s) => (typeof s === "string" ? s.normalize("NFC").replace(/\s+/g, " ").trim() : "");
// Dedupe key only: lowercase, no accents, kahako, okina or apostrophes, single spaces.
const keyPart = (s) => s.normalize("NFD").replace(/[\p{M}'‘’ʻ.]/gu, "").toLowerCase().replace(/[\s-]+/g, "-");

const json = (statusCode, headers, obj) => ({ statusCode, headers, body: JSON.stringify(obj) });

async function tally() {
  const keys = (await redis("KEYS", PREFIX + "*")) || [];
  const values = keys.length ? await redis("MGET", ...keys) : [];
  const yes = [];
  let no = 0;
  const rows = values
    .map((v) => { try { return JSON.parse(v); } catch { return null; } })
    .filter(Boolean)
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  for (const r of rows) {
    if (r.answer === "yes") yes.push(`${r.first} ${r.last}`);
    else if (r.answer === "no") no += 1;
  }
  return { yes: yes.length, no, total: yes.length + no, supporters: yes };
}

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": corsOrigin(event),
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };

  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "GET" && event.httpMethod !== "POST") return json(405, headers, { error: "Method not allowed" });
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return json(500, headers, { error: "Storage not configured." });
  }

  if (event.httpMethod === "GET") {
    try { return json(200, headers, await tally()); }
    catch (e) { console.error("Petition tally error:", e); return json(500, headers, { error: "Could not load the tally." }); }
  }

  if (event.body && event.body.length > 2000) return json(413, headers, { error: "Payload too large" });
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch { return json(400, headers, { error: "Invalid JSON" }); }

  const first = clean(body.first);
  const last = clean(body.last);
  const answer = body.answer;
  if (!NAME_RE.test(first) || !NAME_RE.test(last)) return json(400, headers, { error: "Please enter your real first and last name." });
  if (answer !== "yes" && answer !== "no") return json(400, headers, { error: "Please pick Yes or No." });

  // Flood limit. Fail closed: if the counter cannot be checked, do not write.
  try {
    const rlKey = `petition:rl:${ipHash(clientIp(event))}`;
    const count = await redis("INCR", rlKey);
    if (count === 1) await redis("EXPIRE", rlKey, RL_WINDOW);
    if (typeof count === "number" && count > RL_LIMIT) {
      return json(429, headers, { error: "Too many signatures from this network. Please try again later." });
    }
  } catch (e) {
    console.error("Petition rate-limit check failed:", e);
    return json(503, headers, { error: "Service temporarily unavailable. Please try again shortly." });
  }

  try {
    const key = PREFIX + keyPart(first) + "|" + keyPart(last);
    const set = await redis("SET", key, JSON.stringify({ first, last, answer, ts: new Date().toISOString() }), "NX");
    const result = await tally();
    return json(200, headers, { ...result, already: set !== "OK" });
  } catch (err) {
    console.error("Petition submit error:", err);
    return json(500, headers, { error: "Could not save your signature. Please try again." });
  }
};

exports._test = { NAME_RE, clean, keyPart };
