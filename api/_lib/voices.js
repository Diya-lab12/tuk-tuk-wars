// The voice of each talking auto driver, for Sarvam AI's Bulbul text-to-speech (https://docs.sarvam.ai).
// Used by api/voice.js (live lines) and scripts/generate-voices.mjs (the recorded clip library), so a live
// line and a recorded line from the same driver sound like the same person.
//
// All voices are Sarvam's stock synthetic speakers: no real person's voice is cloned.
// Every driver speaks kn-IN (Kannada), so the Kannada words are pronounced natively; the English words in the
// same sentence are read by the same Kannada voice, which gives the Bengaluru-English accent.
// Speaker, pace and pitch per driver are a starting point: LISTEN to the samples (npm run voices:samples)
// and change them here or with SARVAM_SPEAKERS, e.g. SARVAM_SPEAKERS="ravi=rohan,shivu=gokul".

export const SARVAM_URL = 'https://api.sarvam.ai/text-to-speech';
export const DEFAULT_SARVAM_MODEL = 'bulbul:v3';

export const VOICES = {
  ravi:    { speaker: 'rohan',  pace: 1.15, pitch: 0.08,  loudness: 1.5, temperature: 0.8 },  // young, loud, fast
  manju:   { speaker: 'ratan',  pace: 1.0,  pitch: -0.08, loudness: 1.3, temperature: 0.7 },  // older, dry, sarcastic
  shivu:   { speaker: 'gokul',  pace: 0.85, pitch: -0.25, loudness: 1.2, temperature: 0.45 }, // deep, slow, calm
  thimma:  { speaker: 'vijay',  pace: 1.3,  pitch: 0.05,  loudness: 1.5, temperature: 0.85 }, // fast-talking, dramatic
  chandra: { speaker: 'anand',  pace: 1.0,  pitch: 0.12,  loudness: 1.3, temperature: 0.75 }, // cheerful, relaxed
  rj:      { speaker: 'shubh',  pace: 1.1,  pitch: 0.0,   loudness: 1.4, temperature: 0.7 },  // RJ Anna, radio energy
};
export const VOICE_IDS = Object.keys(VOICES);

function overrides(){
  const out = {};
  for (const part of (process.env.SARVAM_SPEAKERS || '').split(',')) {
    const [id, sp] = part.split('=').map(s => (s || '').trim().toLowerCase());
    if (VOICES[id] && /^[a-z0-9_]{2,40}$/.test(sp || '')) out[id] = sp;
  }
  return out;
}

// the request body Sarvam expects (field names from the Sarvam API reference)
export function sarvamBody(voice, text){
  const v = VOICES[voice]; if (!v) throw new Error('unknown voice');
  const speaker = overrides()[voice] || v.speaker;
  return {
    text, language_code: 'kn-IN', model: process.env.SARVAM_MODEL || DEFAULT_SARVAM_MODEL, speaker,
    pace: v.pace, pitch: v.pitch, loudness: v.loudness, temperature: v.temperature,
    speech_sample_rate: 24000, output_audio_codec: 'mp3',
  };
}

// one call to Sarvam; resolves { audio: base64 mp3 } or throws an Error whose .kind is a short category
export async function sarvamSpeak(voice, text, { key = process.env.SARVAM_API_KEY, timeoutMs = 9000, url = process.env.SARVAM_BASE_URL || SARVAM_URL } = {}){
  const body = sarvamBody(voice, text);
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'api-subscription-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    const e = new Error('voice request failed'); e.kind = err && (err.name === 'TimeoutError' || err.name === 'AbortError') ? 'timeout' : 'network'; throw e;
  }
  if (!r.ok) {
    const e = new Error(`voice provider ${r.status}`); e.status = r.status;
    e.kind = r.status === 401 || r.status === 403 ? 'bad_key' : r.status === 402 ? 'no_credit' : r.status === 429 ? 'busy' : r.status === 400 || r.status === 422 ? 'rejected' : 'provider_error';
    throw e;
  }
  const j = await r.json().catch(() => null);
  const audio = j && Array.isArray(j.audios) && typeof j.audios[0] === 'string' ? j.audios[0] : null;
  if (!audio || audio.length < 100) { const e = new Error('no audio'); e.kind = 'invalid_response'; throw e; }
  return { audio, speaker: body.speaker, model: body.model };
}
