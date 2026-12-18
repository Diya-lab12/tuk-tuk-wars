// /api/ai: the game's only server code, a Vercel Function (Node.js runtime, Web-standard Request/Response).
//
//   GET  /api/ai  ->  { "enabled": true|false }   whether live AI is switched on (an API key is set)
//   POST /api/ai  ->  { "result": {...} | null }  body: { "task": "rj"|"wish"|"coach", "ctx": {...} }
//
// The Anthropic API key is read from the ANTHROPIC_API_KEY environment variable and never leaves the server.
// The browser cannot send a prompt: it names a task and sends match facts, which are validated and put into
// fixed prompt templates (api/_lib/tasks.js). Requests must come from the game's own origin, are size-capped,
// and are rate-limited per visitor and per site (api/_lib/rate-limit.js). Any failure gives the game a
// result of null or an error status, and the game falls back to its built-in lines.
import Anthropic from '@anthropic-ai/sdk';
import { TASKS, BadInput } from './_lib/tasks.js';
import { checkRateLimit } from './_lib/rate-limit.js';

const DEFAULT_MODEL = 'claude-opus-5-5';
const MAX_BODY_BYTES = 8 * 1024;

const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});

let client = null, clientKey = null;
function anthropic(){
  const key = process.env.ANTHROPIC_API_KEY;
  if (!client || clientKey !== key) { client = new Anthropic({ apiKey: key, maxRetries: 0 }); clientKey = key; }
  return client;
}

function hostOf(u){ try { return new URL(u).host; } catch { return null; } }

// Only the game's own pages may call this endpoint (blocks other websites from using visitors' browsers).
function fromOwnOrigin(request){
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

function clientIp(request){
  return request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
}

function modelFor(task){
  const main = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  return task.tier === 'fast' ? (process.env.ANTHROPIC_MODEL_FAST || main) : main;
}

// The model ids are not secret; they are shown in the game's developer view. The key never is.
export function GET(){
  return reply(200, { enabled: Boolean(process.env.ANTHROPIC_API_KEY), model: modelFor({ tier: 'main' }), modelFast: modelFor({ tier: 'fast' }) });
}

export async function POST(request){
  if (!process.env.ANTHROPIC_API_KEY) return reply(503, { error: 'ai_disabled' });
  if (!fromOwnOrigin(request)) return reply(403, { error: 'forbidden' });
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return reply(415, { error: 'json_only' });
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) return reply(413, { error: 'too_large' });

  let task, ctx;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return reply(413, { error: 'too_large' });
    const body = JSON.parse(raw);
    task = body && typeof body.task === 'string' && Object.hasOwn(TASKS, body.task) ? TASKS[body.task] : null;
    if (!task) return reply(400, { error: 'unknown_task' });
    ctx = task.validate(body.ctx);
  } catch (err) {
    return reply(400, { error: err instanceof BadInput ? 'bad_input' : 'bad_json' });
  }

  const limit = await checkRateLimit(clientIp(request));
  if (!limit.ok) return reply(429, { error: 'rate_limited' }, { 'retry-after': String(limit.retryAfter) });

  const started = Date.now(), model = modelFor(task);
  const meta = () => ({ model, ms: Date.now() - started, ...(task.context ? { context: task.context(ctx) } : {}) });
  try {
    const msg = await anthropic().beta.messages.create({
      model,
      max_tokens: task.maxTokens,
      messages: [{ role: 'user', content: task.prompt(ctx) }],
      output_config: { effort: task.effort, ...(task.schema ? { format: { type: 'json_schema', schema: task.schema } } : {}) },
      // if the model declines for policy reasons, the API retries on its default fallback model in the same call
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    }, { timeout: task.timeoutMs, maxRetries: 0 });

    if (msg.stop_reason === 'refusal' || msg.stop_reason === 'max_tokens') return reply(200, { result: null, error: msg.stop_reason, meta: meta() });
    const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
    if (!text) return reply(200, { result: null, error: 'empty', meta: meta() });
    let result = null;
    try { result = task.parse(text, ctx); } catch { result = null; }
    return reply(200, { result, ...(result ? {} : { error: 'invalid_response' }), meta: { ...meta(), model: msg.model || model } });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      const ra = parseInt(err.headers?.get?.('retry-after') || '', 10);
      return reply(429, { error: 'busy' }, { 'retry-after': String(Number.isFinite(ra) && ra > 0 ? ra : 30) });
    }
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.error('[api/ai] Anthropic rejected the API key: check ANTHROPIC_API_KEY');
      return reply(503, { error: 'ai_unavailable' });
    }
    if (err instanceof Anthropic.APIConnectionTimeoutError) return reply(504, { error: 'timeout' });
    // log the kind of failure only, never the prompt or the player's text
    console.error('[api/ai] request failed:', err?.status ?? '', err?.name ?? 'Error');
    return reply(502, { error: 'ai_failed' });
  }
}
