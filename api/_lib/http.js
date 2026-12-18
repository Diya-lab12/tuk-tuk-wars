// Shared request checks for the game's server functions (api/ai.js, api/voice.js).

export const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});

function hostOf(u){ try { return new URL(u).host; } catch { return null; } }

// Only the game's own pages may call these endpoints (blocks other websites from using visitors' browsers).
export function fromOwnOrigin(request){
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  const origin = hostOf(request.headers.get('origin') || '');
  if (!origin) return false;
  const allowed = new Set([
    request.headers.get('x-forwarded-host'), request.headers.get('host'), hostOf(request.url),
    ...(process.env.AI_ALLOWED_ORIGINS || '').split(',').map(s => hostOf(s.trim())),
  ].filter(Boolean));
  return allowed.has(origin);
}

export function clientIp(request){
  return request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
}
