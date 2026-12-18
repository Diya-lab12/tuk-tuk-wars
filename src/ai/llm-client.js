// Browser side of the live AI features (RJ Anna, AI Wish, AI Coach).
// It only talks to this game's own endpoint, /api/ai. No API key, model name or prompt lives in the browser:
// the request carries a task name and a few match facts, and the server decides everything else.
// Nothing here throws. Every failure (no server key, offline, timeout, rate limit, server error) resolves to null,
// and the game then uses its built-in lines and rules, so gameplay never waits on the network.

const ENDPOINT = '/api/ai';
let enabled = false;   // set by probeAI(): true only when the server says it has an API key
let probing = null;
let pauseUntil = 0;    // back-off after a 429 or a server error

// For the developer view: is live AI on, which model, the last success and failure, and how many answers per task
// came from the live model versus the game's built-in fallback. Never holds a key or a prompt.
export const aiStatus = { enabled: false, model: null, modelFast: null, lastOk: null, lastError: null, lastErrorAt: null, lastMs: null,
  live: { rj: 0, wish: 0, coach: 0, line: 0 }, fallback: { rj: 0, wish: 0, coach: 0, line: 0 }, last: {} };
function fail(task, category){ aiStatus.lastError = category; aiStatus.lastErrorAt = Date.now(); aiStatus.last[task] = { error: category, at: Date.now() }; return null; }
export function countFallback(task){ if (aiStatus.fallback[task] !== undefined) aiStatus.fallback[task]++; }

async function fetchWithTimeout(url, init, ms){
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...init, signal: ac.signal }); }
  finally { clearTimeout(t); }
}

// One small GET when the game loads (and again if the device comes back online). Never during a match.
export function probeAI(){
  if (probing) return probing;
  probing = (async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { enabled = false; return false; }
    try {
      const r = await fetchWithTimeout(ENDPOINT, { method: 'GET', headers: { accept: 'application/json' }, cache: 'no-store' }, 5000);
      const d = r.ok && /json/.test(r.headers.get('content-type') || '') ? await r.json() : null;
      enabled = !!(d && d.enabled === true);
      if (d){ aiStatus.model = typeof d.model === 'string' ? d.model : null; aiStatus.modelFast = typeof d.modelFast === 'string' ? d.modelFast : null; }
      if (!enabled) fail('probe', r.ok ? 'no_api_key' : `http_${r.status}`);
    } catch { enabled = false; fail('probe', 'network'); }
    aiStatus.enabled = enabled;
    return enabled;
  })();
  return probing;
}
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (!enabled) { probing = null; probeAI(); } });

export function aiAvailable(){
  return enabled && navigator.onLine !== false && Date.now() >= pauseUntil;
}

// task: "rj" | "wish" | "coach". Resolves to the task's result object, or null.
export async function requestAI(task, ctx, { timeout = 8000 } = {}){
  if (!aiAvailable()) return fail(task, !enabled ? 'live_ai_off' : navigator.onLine === false ? 'offline' : 'backing_off');
  const t0 = performance.now();
  try {
    const r = await fetchWithTimeout(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ task, ctx }),
      cache: 'no-store',
    }, timeout);
    if (r.status === 429) {
      const s = parseInt(r.headers.get('retry-after') || '', 10);
      pauseUntil = Date.now() + Math.min(Number.isFinite(s) && s > 0 ? s : 60, 900) * 1000;
      return fail(task, 'rate_limited');
    }
    if (r.status === 404 || r.status === 503) { enabled = false; aiStatus.enabled = false; return fail(task, r.status === 404 ? 'no_endpoint' : 'no_or_invalid_api_key'); } // stay offline-mode
    if (!r.ok) { pauseUntil = Date.now() + 20000; return fail(task, r.status === 504 ? 'timeout' : r.status === 400 ? 'bad_request' : 'server_error'); }
    const d = await r.json();
    const result = d && d.result && typeof d.result === 'object' ? d.result : null;
    aiStatus.lastMs = Math.round(performance.now() - t0);
    aiStatus.last[task] = { at: Date.now(), ms: aiStatus.lastMs, model: d && d.meta && d.meta.model, context: d && d.meta && d.meta.context, error: result ? null : (d && d.error) || 'invalid_response' };
    if (!result) return fail(task, (d && d.error) || 'invalid_response');
    aiStatus.lastOk = Date.now(); aiStatus.live[task]++;
    return result;
  } catch (e) {
    return fail(task, e && e.name === 'AbortError' ? 'timeout' : 'network'); // timeout, offline, bad JSON
  }
}
