// Tests for /api/voice (the drivers' live voices). A local mock of Sarvam's text-to-speech API stands in for the
// real one (via SARVAM_BASE_URL), so no key is needed and nothing leaves this machine.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

let mock, mockReply, calls = [];
const ORIGIN = 'https://rickshaw.example.com';
const AUDIO = Buffer.alloc(600, 7).toString('base64'); // stands in for an mp3

before(async () => {
  mock = http.createServer((req, res) => {
    let body = ''; req.on('data', c => { body += c; });
    req.on('end', async () => {
      calls.push({ headers: req.headers, body: JSON.parse(body || '{}') });
      const { status = 200, json, delay = 0 } = mockReply();
      if (delay) await new Promise(r => setTimeout(r, delay));
      res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(json));
    });
  });
  await new Promise(r => mock.listen(0, '127.0.0.1', r));
  process.env.SARVAM_BASE_URL = `http://127.0.0.1:${mock.address().port}/text-to-speech`;
});
after(() => mock.close());

const { GET, POST, _clearVoiceCache } = await import('../api/voice.js');
const { _resetMemoryLimits } = await import('../api/_lib/rate-limit.js');

function post(body, { origin = ORIGIN, ip = '203.0.113.9' } = {}){
  const headers = { host: new URL(ORIGIN).host, 'x-real-ip': ip, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  return POST(new Request(`${ORIGIN}/api/voice`, { method: 'POST', headers, body: JSON.stringify(body) }));
}
const line = { voice: 'shivu', text: 'Same shortcut again, ಮಗಾ? ನಂಗೆ ಗೊತ್ತಿತ್ತು!' };

beforeEach(() => {
  process.env.SARVAM_API_KEY = 'test-voice-key-not-real';
  for (const k of ['SARVAM_MODEL', 'SARVAM_SPEAKERS', 'VOICE_TIMEOUT_MS', 'VOICE_RATE_LIMIT_PER_MIN', 'VOICE_RATE_LIMIT_PER_DAY', 'VOICE_DAILY_LIMIT']) delete process.env[k];
  _resetMemoryLimits(); _clearVoiceCache(); calls = [];
  mockReply = () => ({ json: { request_id: 'r1', audios: [AUDIO] } });
});

test('GET reports whether live voices are on, and never the key', async () => {
  const on = await (await GET()).json();
  assert.deepEqual(on, { enabled: true, provider: 'sarvam', model: 'bulbul:v3' });
  assert.ok(!JSON.stringify(on).includes('test-voice-key'));
  delete process.env.SARVAM_API_KEY; assert.equal((await (await GET()).json()).enabled, false);
});

test('without a key: 503 and no call to the provider', async () => {
  delete process.env.SARVAM_API_KEY;
  assert.equal((await post(line)).status, 503); assert.equal(calls.length, 0);
});

test('a line is voiced in Kannada with the driver\'s own voice; the key goes only in the provider header', async () => {
  const r = await post(line); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.audio, AUDIO); assert.equal(j.mime, 'audio/mpeg'); assert.equal(j.cached, false);
  const c = calls[0];
  assert.equal(c.headers['api-subscription-key'], 'test-voice-key-not-real');
  assert.equal(c.body.language_code, 'kn-IN'); assert.equal(c.body.model, 'bulbul:v3'); assert.equal(c.body.speaker, 'gokul');
  assert.equal(c.body.output_audio_codec, 'mp3'); assert.equal(c.body.text, line.text); assert.equal(c.body.pace, 0.85);
  assert.ok(!JSON.stringify(j).includes('test-voice-key'));
});

test('SARVAM_SPEAKERS changes a driver\'s speaker; SARVAM_MODEL the model', async () => {
  process.env.SARVAM_SPEAKERS = 'shivu=aditya, bogus=x'; process.env.SARVAM_MODEL = 'bulbul:v4-flash';
  await post(line); assert.equal(calls[0].body.speaker, 'aditya'); assert.equal(calls[0].body.model, 'bulbul:v4-flash');
});

test('the same line again comes from the cache (no second provider call)', async () => {
  await post(line); const j = await (await post(line)).json();
  assert.equal(j.cached, true); assert.equal(calls.length, 1);
});

test('only the game\'s voices, short game dialogue, from the game\'s own pages', async () => {
  assert.equal((await post({ voice: 'obama', text: 'hello' })).status, 400);
  assert.equal((await post({ voice: 'ravi', text: '' })).status, 400);
  assert.equal((await post({ voice: 'ravi', text: 'x'.repeat(161) })).status, 400);
  assert.equal((await post({ voice: 'ravi', text: 'नमस्ते दुनिया' })).status, 400); // not Kannada or English
  assert.equal((await post(line, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(line, { origin: null })).status, 403);
  assert.equal(calls.length, 0);
});

test('provider errors map to statuses the game understands', async () => {
  const cases = [[401, 503], [403, 503], [402, 429], [429, 429], [400, 400], [500, 502]];
  for (const [provider, ours] of cases) {
    _clearVoiceCache(); mockReply = () => ({ status: provider, json: { error: { code: 'x', message: 'y' } } });
    assert.equal((await post(line)).status, ours, `provider ${provider}`);
  }
  _clearVoiceCache(); mockReply = () => ({ json: { audios: [] } });
  assert.equal((await post(line)).status, 502);
});

test('a slow provider times out (504)', async () => {
  process.env.VOICE_TIMEOUT_MS = '100'; mockReply = () => ({ delay: 400, json: { audios: [AUDIO] } });
  assert.equal((await post(line)).status, 504);
});

test('voice calls have their own rate limit', async () => {
  process.env.VOICE_RATE_LIMIT_PER_MIN = '2';
  assert.equal((await post({ voice: 'ravi', text: 'one' })).status, 200);
  assert.equal((await post({ voice: 'ravi', text: 'two' })).status, 200);
  const r = await post({ voice: 'ravi', text: 'three' });
  assert.equal(r.status, 429); assert.ok(Number(r.headers.get('retry-after')) > 0);
});
