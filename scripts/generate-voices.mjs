// Records the talking drivers' clip library with Sarvam AI (run on your own computer, never in the browser).
//
//   npm run voices:samples   one sample line per driver + RJ Anna -> public/voices/samples/*.mp3 (listen to these first)
//   npm run voices           every line in src/audio/lines.js -> public/voices/<voice>/<id>.mp3 + public/voices/manifest.json
//
// Needs SARVAM_API_KEY in your shell or in .env.local (never commit it). Clips that already exist are skipped,
// so you can stop and re-run it. Voices and speakers are set in api/_lib/voices.js.
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { allLines, DRIVERS, LINES, RJ_LINES } from '../src/audio/lines.js';
import { sarvamSpeak, VOICES } from '../api/_lib/voices.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}public/voices/`;

// read SARVAM_* from .env.local / .env when they aren't in the environment (same files Vite reads)
for (const f of ['.env.local', '.env']) {
  try { for (const line of (await readFile(root + f, 'utf8')).split('\n')) { const m = line.match(/^\s*(SARVAM_[A-Z_]+)\s*=\s*(.*)\s*$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } } catch {}
}
if (!process.env.SARVAM_API_KEY) { console.error('Set SARVAM_API_KEY (in your shell or .env.local) first. Get one at https://dashboard.sarvam.ai'); process.exit(1); }

const samples = process.argv.includes('--samples');
const exists = p => access(p).then(() => true, () => false);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function speak(voice, text, tries = 4){
  for (let i = 0; ; i++) {
    try { return await sarvamSpeak(voice, text, { timeoutMs: 20000 }); }
    catch (err) { if (i >= tries || !['busy', 'timeout', 'network', 'provider_error'].includes(err.kind)) throw err; await sleep(1500 * (i + 1)); }
  }
}

if (samples) {
  await mkdir(`${out}samples`, { recursive: true });
  const pick = { ravi: LINES.ravi.chase[0], manju: LINES.manju.start[0], shivu: LINES.shivu.predict[0], thimma: LINES.thimma.hurt[0], chandra: LINES.chandra.item[0], rj: RJ_LINES.start[0] };
  for (const [voice, line] of Object.entries(pick)) {
    const r = await speak(voice, line.tts);
    await writeFile(`${out}samples/${voice}.mp3`, Buffer.from(r.audio, 'base64'));
    console.log(`${(DRIVERS[voice] || { name: 'RJ Anna' }).name.padEnd(15)} ${r.speaker.padEnd(8)} "${line.text}" -> public/voices/samples/${voice}.mp3`);
  }
  console.log('\nListen to all six before recording the full library. Change speakers in api/_lib/voices.js if needed.');
  process.exit(0);
}

const lines = allLines();
const manifest = { provider: 'sarvam', model: process.env.SARVAM_MODEL || 'bulbul:v3', generated: new Date().toISOString(), speakers: Object.fromEntries(Object.entries(VOICES).map(([k, v]) => [k, v.speaker])), clips: {} };
let made = 0, skipped = 0, failed = 0;
const queue = lines.slice();
async function worker(){
  for (let l; (l = queue.shift());) {
    const dir = `${out}${l.voice}/`, file = `${dir}${l.id}.mp3`, rel = `voices/${l.voice}/${l.id}.mp3`;
    await mkdir(dir, { recursive: true });
    if (await exists(file)) { manifest.clips[l.id] = rel; skipped++; continue; }
    try { const r = await speak(l.voice, l.tts); await writeFile(file, Buffer.from(r.audio, 'base64')); manifest.clips[l.id] = rel; made++; process.stdout.write('.'); }
    catch (err) { failed++; console.error(`\n${l.id}: ${err.kind || err.message}`); }
  }
}
await Promise.all([worker(), worker(), worker()]);
manifest.clips = Object.fromEntries(Object.entries(manifest.clips).sort());
await writeFile(`${out}manifest.json`, JSON.stringify(manifest, null, 1));
console.log(`\n${made} recorded, ${skipped} already there, ${failed} failed. ${Object.keys(manifest.clips).length} of ${lines.length} lines have a clip.`);
