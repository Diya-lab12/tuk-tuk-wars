// /api/voice: the talking auto drivers' live voices, a Vercel Function.
//
//   GET  /api/voice -> { enabled, provider, model }   whether live voices are switched on (a voice key is set)
//   POST /api/voice -> { audio, mime, voice, provider, model, ms, cached }   body: { "voice": "ravi", "text": "..." }
//
// The Sarvam AI key is read from SARVAM_API_KEY and never leaves the server. The browser can only pick one of the
// game's six voices (api/_lib/voices.js) and send one short line of game dialogue; requests must come from the
// game's own pages and are rate-limited per visitor and per site (scope "voice", VOICE_* limits). Identical lines
// are served from a small in-memory cache. On any failure the game shows the line as a speech bubble without audio.
import { VOICE_IDS, sarvamSpeak, DEFAULT_SARVAM_MODEL } from './_lib/voices.js';
import { checkRateLimit } from './_lib/rate-limit.js';
import { clientIp, fromOwnOrigin, reply } from './_lib/http.js';

const MAX_BODY_BYTES = 2 * 1024, MAX_TEXT = 160;
const cache = new Map(), CACHE_MAX = 120; // per server instance; the browser keeps its own cache too

export function GET(){
  return reply(200, { enabled: Boolean(process.env.SARVAM_API_KEY), provider: 'sarvam', model: process.env.SARVAM_MODEL || DEFAULT_SARVAM_MODEL });
}

// game dialogue only: letters (Latin and Kannada), digits, spaces and everyday punctuation
const cleanText = t => String(t).replace(/[\u0000-\u001f<>{}[\]\\`$]/g, ' ').replace(/\s+/g, ' ').trim();
const ALLOWED = /^[\p{Script=Latin}\p{Script=Kannada}\p{M}0-9 .,!?'’"“”\-:;()…%&+/]+$/u;

export async function POST(request){
  if (!process.env.SARVAM_API_KEY) return reply(503, { error: 'voice_disabled' });
  if (!fromOwnOrigin(request)) return reply(403, { error: 'forbidden' });
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return reply(415, { error: 'json_only' });
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) return reply(413, { error: 'too_large' });

  let voice, text;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return reply(413, { error: 'too_large' });
    const body = JSON.parse(raw);
    voice = body && typeof body.voice === 'string' && VOICE_IDS.includes(body.voice) ? body.voice : null;
    text = body && typeof body.text === 'string' ? cleanText(body.text) : '';
  } catch { return reply(400, { error: 'bad_json' }); }
  if (!voice) return reply(400, { error: 'unknown_voice' });
  if (!text || text.length > MAX_TEXT || !ALLOWED.test(text)) return reply(400, { error: 'bad_text' });

  const key = `${voice}|${text}`;
  if (cache.has(key)) { const hit = cache.get(key); cache.delete(key); cache.set(key, hit); return reply(200, { ...hit, ms: 0, cached: true }); }

  const limit = await checkRateLimit(clientIp(request), Date.now(), 'voice');
  if (!limit.ok) return reply(429, { error: 'rate_limited' }, { 'retry-after': String(limit.retryAfter) });

  const started = Date.now();
  try {
    const timeoutMs = parseInt(process.env.VOICE_TIMEOUT_MS || '', 10) || 9000;
    const r = await sarvamSpeak(voice, text, { timeoutMs });
    const out = { audio: r.audio, mime: 'audio/mpeg', voice, provider: 'sarvam', model: r.model, speaker: r.speaker };
    cache.set(key, out); if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return reply(200, { ...out, ms: Date.now() - started, cached: false });
  } catch (err) {
    const kind = err && err.kind || 'provider_error';
    // log the category only, never the key or the text
    console.error('[api/voice] voice request failed:', kind, err && err.status || '');
    if (kind === 'bad_key') return reply(503, { error: 'voice_unavailable' });
    if (kind === 'no_credit' || kind === 'busy') return reply(429, { error: 'voice_busy' }, { 'retry-after': '60' });
    if (kind === 'timeout') return reply(504, { error: 'timeout' });
    if (kind === 'rejected') return reply(400, { error: 'voice_rejected' });
    return reply(502, { error: 'voice_failed' });
  }
}

export function _clearVoiceCache(){ cache.clear(); } // tests only
