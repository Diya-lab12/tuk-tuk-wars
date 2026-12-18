// Rate limits for /api/ai, so one visitor (or a script) cannot run up the Anthropic bill.
//
// Three fixed-window counters:
//   per visitor per minute   AI_RATE_LIMIT_PER_MIN   (default 12)
//   per visitor per day      AI_RATE_LIMIT_PER_DAY   (default 200)
//   whole site per day       AI_DAILY_LIMIT          (default 2000, 0 = no site-wide cap)
//
// Without Redis the counters live in the function instance's memory: good enough to stop bursts, but each
// Vercel instance counts separately and a cold start resets them. Set UPSTASH_REDIS_REST_URL and
// UPSTASH_REDIS_REST_TOKEN (free Upstash Redis from the Vercel Marketplace) to share them across instances.
// Visitor IPs are hashed before they are used as keys and are never stored in clear text.
import { createHash } from 'node:crypto';

const mem = new Map(); // key -> { n, exp }
let lastSweep = 0;

function envInt(name, def){
  const v = parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) && v >= 0 ? v : def;
}

function memIncr(key, ttlSec, now){
  if (now - lastSweep > 60000 || mem.size > 20000) {
    for (const [k, v] of mem) if (v.exp <= now) mem.delete(k);
    lastSweep = now;
  }
  let e = mem.get(key);
  if (!e || e.exp <= now) { e = { n: 0, exp: now + ttlSec * 1000 }; mem.set(key, e); }
  e.n += 1;
  return e.n;
}

async function redisIncr(keys){
  const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const cmds = keys.flatMap(([k, ttl]) => [['INCR', k], ['EXPIRE', k, String(ttl), 'NX']]);
  const r = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(cmds),
    signal: AbortSignal.timeout(1500),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const out = await r.json();
  return keys.map((_, i) => Number(out[i * 2] && out[i * 2].result) || 0);
}

export function hashIp(ip){
  return createHash('sha256').update(`arw:${ip || 'unknown'}`).digest('hex').slice(0, 24);
}

// Resolves to { ok: true } or { ok: false, retryAfter: seconds }.
// scope 'voice' counts /api/voice separately, with its own VOICE_* limits (a match makes more voice calls than AI calls).
const SCOPES = { ai: { env: 'AI', key: 'arw', perMin: 12, perDay: 200, siteDay: 2000 }, voice: { env: 'VOICE', key: 'arw:v', perMin: 20, perDay: 300, siteDay: 3000 } };
export async function checkRateLimit(ip, now = Date.now(), scope = 'ai'){
  const S = SCOPES[scope] || SCOPES.ai;
  const perMin = envInt(`${S.env}_RATE_LIMIT_PER_MIN`, S.perMin);
  const perDay = envInt(`${S.env}_RATE_LIMIT_PER_DAY`, S.perDay);
  const siteDay = envInt(`${S.env}_DAILY_LIMIT`, S.siteDay);
  const id = hashIp(ip);
  const minute = Math.floor(now / 60000), day = Math.floor(now / 86400000);
  const keys = [
    [`${S.key}:m:${id}:${minute}`, 120, perMin, 60 - Math.floor((now % 60000) / 1000)],
    [`${S.key}:d:${id}:${day}`, 172800, perDay, 86400 - Math.floor((now % 86400000) / 1000)],
  ];
  if (siteDay > 0) keys.push([`${S.key}:site:${day}`, 172800, siteDay, 86400 - Math.floor((now % 86400000) / 1000)]);

  let counts;
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try { counts = await redisIncr(keys.map(([k, ttl]) => [k, ttl])); }
    catch { counts = null; } // Redis down: fall back to memory rather than fail open or block everyone
  }
  if (!counts) counts = keys.map(([k, ttl]) => memIncr(k, ttl, now));

  for (let i = 0; i < keys.length; i++) {
    const [, , limit, retryAfter] = keys[i];
    if (limit > 0 && counts[i] > limit) return { ok: false, retryAfter: Math.max(1, retryAfter) };
  }
  return { ok: true };
}

export function _resetMemoryLimits(){ mem.clear(); } // tests only
