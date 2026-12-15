// Browser side of the live AI features (RJ Anna, AI Wish, AI Coach).
// It only talks to this game's own endpoint, /api/ai. No API key, model name or prompt lives in the browser:
// the request carries a task name and a few match facts, and the server decides everything else.
// Nothing here throws. Every failure (no server key, offline, timeout, rate limit, server error) resolves to null,
// and the game then uses its built-in lines and rules, so gameplay never waits on the network.

const ENDPOINT = '/api/ai';
let enabled = false;   // set by probeAI(): true only when the server says it has an API key
let probing = null;
let pauseUntil = 0;    // back-off after a 429 or a server error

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
    } catch { enabled = false; }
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
  if (!aiAvailable()) return null;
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
      return null;
    }
    if (r.status === 404 || r.status === 503) { enabled = false; return null; } // no endpoint or no key: stay offline-mode
    if (!r.ok) { pauseUntil = Date.now() + 20000; return null; }
    const d = await r.json();
    return d && d.result && typeof d.result === 'object' ? d.result : null;
  } catch {
    return null; // timeout, offline, bad JSON
  }
}
