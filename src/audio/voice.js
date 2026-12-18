// Voice playback for the talking drivers and RJ Anna: where the audio comes from, and how it sounds in space.
//
// For each line, in order:
//   1. a recorded clip from the library (public/voices/manifest.json, made by `npm run voices`)
//   2. a live voice from /api/voice (Sarvam AI, only for AI-written lines, only when the server has a key)
//   3. nothing: the line is still shown as a speech bubble (subtitle), and the diagnostics say "text only"
// Audio is decoded once and kept in a small cache. Nothing here ever blocks the game: every fetch is async with a
// timeout, and a line that isn't ready in time is shown as text.
// Spatial audio: each driver's voice is panned left/right and gets quieter with distance from your auto,
// updated every frame while it plays, with smooth gain changes.
import { A, audio, duckFor } from './audio.js';

export const voiceStatus = {
  enabled: false, provider: null, model: null, library: 0, libraryModel: null,
  played: { clip: 0, live: 0, text: 0 }, liveCalls: 0, lastError: null, lastErrorAt: null, lastMs: null,
};
let manifest = { clips: {} };
const buffers = new Map(), CACHE_MAX = 60;  // id -> AudioBuffer (most recent last)
const pending = new Map();                  // id -> Promise<AudioBuffer|null>, so one line is fetched once
let liveBudget = 0, liveInFlight = 0;

// once at startup: is there a voice key on the server, and a recorded library?
export async function probeVoice(){
  try { const r = await fetch('/api/voice', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); Object.assign(voiceStatus, { enabled: !!j.enabled, provider: j.provider || null, model: j.model || null }); } } catch { /* offline */ }
  try { const r = await fetch('/voices/manifest.json'); if (r.ok) { const j = await r.json(); if (j && j.clips && typeof j.clips === 'object') { manifest = j; voiceStatus.library = Object.keys(j.clips).length; voiceStatus.libraryModel = j.model || null; } } } catch { /* no library yet */ }
}
export const hasClip = id => Object.hasOwn(manifest.clips, id);
export function resetVoiceBudget(){ liveBudget = 14; } // live voice calls per match (each costs money)

function remember(id, buf){ buffers.delete(id); buffers.set(id, buf); if (buffers.size > CACHE_MAX) buffers.delete(buffers.keys().next().value); }
function fail(kind){ voiceStatus.lastError = kind; voiceStatus.lastErrorAt = Date.now(); }
async function decode(bytes){ const a = audio(); if (!a) return null; return await a.ctx.decodeAudioData(bytes); }
function withTimeout(p, ms){ return Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]); }

// the audio for a line, or null. live: true lets it call /api/voice (AI-written lines only).
export function bufferFor(voice, id, tts, { live = false } = {}){
  if (buffers.has(id)) { const b = buffers.get(id); remember(id, b); return Promise.resolve({ buf: b, src: hasClip(id) ? 'clip' : 'live' }); }
  if (pending.has(id)) return pending.get(id);
  let job = null;
  if (hasClip(id)) {
    job = fetch('/' + manifest.clips[id]).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('clip ' + r.status))).then(decode)
      .then(buf => { if (!buf) return null; remember(id, buf); return { buf, src: 'clip' }; }, () => { fail('clip_missing'); return null; });
  } else if (live && voiceStatus.enabled && liveBudget > 0 && liveInFlight < 2 && tts) {
    liveBudget--; liveInFlight++; voiceStatus.liveCalls++; const t0 = performance.now();
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 9000);
    job = fetch('/api/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ voice, text: tts }), signal: ctl.signal })
      .then(async r => {
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || !j.audio) { fail(r.status === 429 ? 'rate_limited' : r.status === 503 ? 'no_or_invalid_voice_key' : r.status === 504 ? 'timeout' : (j && j.error) || 'voice_error'); return null; }
        const bytes = Uint8Array.from(atob(j.audio), c => c.charCodeAt(0)).buffer;
        const buf = await decode(bytes); if (!buf) return null;
        voiceStatus.lastMs = Math.round(performance.now() - t0); remember(id, buf); return { buf, src: 'live' };
      }, err => { fail(err && err.name === 'AbortError' ? 'timeout' : 'network'); return null; })
      .finally(() => { clearTimeout(timer); liveInFlight--; });
  }
  if (!job) return Promise.resolve(null);
  pending.set(id, job); job.finally(() => pending.delete(id));
  return job;
}
// ask for it now so it's ready when needed (the first clip of an event is otherwise fetched on demand)
export function prefetch(voice, id){ if (hasClip(id) && !buffers.has(id)) bufferFor(voice, id, null); }
export const waitFor = (p, ms) => withTimeout(p, ms);

// ---- playback ----
let current = null; // { src, gain, pan, kart, bus, end }
let listener = null; // () => { x, z, h } of your auto

export function setListener(fn){ listener = fn; }
function spatial(kart){
  if (!kart || !listener) return { g: 1, p: 0 };
  const L = listener(); if (!L) return { g: 1, p: 0 };
  const dx = kart.x - L.x, dz = kart.z - L.z, d = Math.hypot(dx, dz);
  let a = Math.atan2(dx, dz) - L.h; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
  // in front/behind: centre; to the side: that ear. Near: full volume; 60 m away: a distant murmur.
  return { g: Math.max(0.15, Math.min(1, 1.25 - d / 48)), p: Math.max(-0.85, Math.min(0.85, -Math.sin(a) * Math.min(1, d / 6))) };
}
export function playBuffer(buf, { kart = null, bus = 'voice', rate = 1 } = {}){
  const a = audio(); if (!a || !buf) return 0;
  stopVoice();
  const src = a.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
  const gain = a.ctx.createGain(), pan = a.ctx.createStereoPanner ? a.ctx.createStereoPanner() : null;
  const s = spatial(kart); gain.gain.value = s.g; if (pan) pan.pan.value = s.p;
  src.connect(gain); if (pan) { gain.connect(pan); pan.connect(A[bus]); } else gain.connect(A[bus]);
  const dur = buf.duration / rate, me = { src, gain, pan, kart, bus, end: a.ctx.currentTime + dur };
  current = me; duckFor(true);
  src.onended = () => { if (current === me) { current = null; duckFor(false); } try { src.disconnect(); gain.disconnect(); pan && pan.disconnect(); } catch { /* already gone */ } };
  src.start();
  return dur;
}
// every frame: follow the speaking auto around you
export function updateVoice(){
  if (!current || !A || !current.kart) return;
  const s = spatial(current.kart), t = A.ctx.currentTime;
  current.gain.gain.setTargetAtTime(s.g, t, 0.12); if (current.pan) current.pan.pan.setTargetAtTime(s.p, t, 0.12);
}
export function stopVoice(){
  if (!current) return; const c = current; current = null;
  try { const t = A.ctx.currentTime; c.gain.gain.setTargetAtTime(0, t, 0.03); c.src.stop(t + 0.12); } catch { /* not started */ }
  duckFor(false);
}
export const voicePlaying = () => !!current;

// Settings -> "Hear the drivers": one sample per voice, from the clip library, the samples folder
// (npm run voices:samples) or a live voice, whichever exists. Returns how it was voiced, or null.
export async function playSample(voice, line){
  const a = audio(); if (!a) return null;
  let got = await waitFor(bufferFor(voice, line.id, line.tts, { live: false }), 4000);
  if (!got) {
    try { const r = await fetch(`/voices/samples/${voice}.mp3`); if (r.ok) { const buf = await decode(await r.arrayBuffer()); if (buf) got = { buf, src: 'sample' }; } } catch { /* none */ }
  }
  if (!got && voiceStatus.enabled) { liveBudget = Math.max(liveBudget, 1); got = await waitFor(bufferFor(voice, `sample.${line.id}`, line.tts, { live: true }), 9000); }
  if (!got) return null;
  playBuffer(got.buf, { bus: voice === 'rj' ? 'rj' : 'voice' });
  return got.src;
}
