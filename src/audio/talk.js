// The talking auto drivers in the game: real gameplay events and real AI decisions in, voices and speech bubbles out.
//
// Every line is triggered by something that really happened (a hit, a knockout, a cow) or by a real decision of the
// opponent AI (the director gave this rival an ambush, intercept or block role; the learner knows your habit).
// Conversations about teamwork are only played while the director really has those rivals working together.
//
// Where a line comes from:
//   template:  the dialogue library (src/audio/lines.js), voiced by the recorded clip if there is one
//   live AI:   for the special moments (your shortcut habit, an ambush that worked, what they learned about you)
//              Claude writes a fresh line in that driver's personality from the real facts and retrieved past
//              matches (RAG), and Sarvam AI voices it. At most 5 a match, 15 s apart. Any failure -> the template.
import { settings, matchLog, profile, topOf } from '../game/save.js';
import { ITEMS } from '../game/config.js';
import { G } from '../game/state.js';
import { MAP, SHORTCUTS, scName } from '../maps/maps.js';
import { $, callout } from '../ui/hud.js';
import { learner } from '../ai/memory.js';
import { aiAvailable, aiStatus, countFallback, requestAI } from '../ai/llm-client.js';
import { retrieve } from '../ai/rag.js';
import { CONVO_LINES, DRIVERS, EVENTS, FACT_LINES, LINES, RJ_LINES, clipId, fillLine } from './lines.js';
import { createManager, estDuration } from './dialogue.js';
import { bufferFor, playBuffer, prefetch, probeVoice, resetVoiceBudget, setListener, stopVoice, updateVoice, voiceStatus, waitFor } from './voice.js';

const M = createManager();
export const talkLog = [];      // the last lines, with where they came from (developer view, demo panel)
const T = { live: 0, lastLive: -99, starting: false, banterT: 0, recentLive: [] };
probeVoice();
setListener(() => G.player ? { x: G.player.x, z: G.player.z, h: G.player.h } : null);

const voiceOf = k => k && k.persona && DRIVERS[k.persona.key] ? k.persona.key : null;
const P = () => G.player;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const active = () => G.state === 'playing' || G.state === 'countdown';

function log(entry){ talkLog.push({ t: +(G.time || 0).toFixed(1), ...entry }); if (talkLog.length > 14) talkLog.shift(); }

// ---- asking a driver to speak ----
// talk(event, kart, { why, vals, priority }): a line from the library for this driver and event
export function talk(event, k, o = {}){
  const voice = voiceOf(k); if (!voice || G.tut || !EVENTS[event]) return false;
  const pool = event === 'fact' ? FACT_LINES[o.fact] : LINES[voice][event]; if (!pool) return false;
  const raw = M.pick(voice, pool); if (!raw) return false;
  const line = fillLine(raw, o.vals || {}); line.clip = clipId(voice, line);
  prefetch(voice, line.clip);
  return M.request({ voice, kart: k, event, priority: o.priority || EVENTS[event], line, src: 'template', why: o.why || event });
}

// a line Claude may write live (special moments only); the library line is the fallback
export function talkLive(event, k, o = {}){
  const voice = voiceOf(k); if (!voice || G.tut) return false;
  const now = G.time;
  if (!aiAvailable() || T.live >= 5 || now - T.lastLive < 15 || G.state !== 'playing') return talk(event, k, o);
  T.live++; T.lastLive = now;
  const ctx = lineCtx(voice, event, o);
  requestAI('line', ctx, { timeout: 6500 }).then(async r => {
    const late = G.time - now > 9 || !active() || (!k.alive && !['ko_self', 'player_won', 'player_lost'].includes(event));
    if (!r || !r.text) { countFallback('line'); if (!late) talk(event, k, { ...o, why: `${o.why || event} (live AI failed: ${aiStatus.lastError || 'no answer'})` }); return; }
    if (late) { log({ who: DRIVERS[voice].short, event, text: r.text, src: 'live AI', audio: 'dropped', why: 'arrived too late to fit the moment' }); return; }
    const id = `live.${voice}.${Date.now()}`;
    const got = await waitFor(bufferFor(voice, id, r.tts, { live: true }), 7000);
    T.recentLive.push(r.text); if (T.recentLive.length > 3) T.recentLive.shift();
    M.request({ voice, kart: k, event, priority: Math.max(EVENTS[event], r.priority || 0), line: { id, text: r.text, tts: r.tts, tone: r.tone }, src: 'live AI', ready: got, why: o.why || event,
      model: (aiStatus.last.line || {}).model, ms: (aiStatus.last.line || {}).ms, context: (aiStatus.last.line || {}).context });
  });
  return true;
}

// what Claude is told: the real game state, the driver's real plan, the learned facts and retrieved past matches
function lineCtx(voice, event, o){
  const p = P(), ranked = G.karts.slice().sort((a, b) => b.kills - a.kills || b.damage - a.damage);
  const q = [event, o.where, o.strategy, ...(o.facts || [])].filter(Boolean).join(' ').replace(/[^a-z0-9 ]/gi, ' ');
  const hits = retrieve({ text: `${q} shortcut ambush intercept caught knocked out`, why: [] }, matchLog, { map: MAP.id, kbK: 0, histK: 2 }).hits.filter(h => h.kind === 'history');
  const byN = Object.fromEntries(matchLog.map(m => [`m${m.n}`, m]));
  return { voice, event, strategy: o.strategy || 'none', area: MAP.name, level: G.lv.id, rank: ranked.indexOf(p) + 1, kills: p.kills, hp: Math.max(0, Math.round(p.hp)), lives: G.lives,
    where: o.where || '', target: 'the player', facts: (o.facts || learnedFacts()).slice(0, 3), recent: T.recentLive.slice(-3), history: hits.map(h => byN[h.id]).filter(Boolean) };
}

// what the rivals have learned about you (the same profile the opponent AI uses)
export function learnedFacts(){
  const f = [], e = profile.escape, et = e.left + e.right + e.straight;
  if (et >= 2) { const m = topOf(e); f.push(`after being hit the player usually escapes ${m[0]} (${Math.round(100 * m[1] / et)}%)`); }
  const it = topOf(profile.items); if (it && it[1] >= 2) f.push(`favourite power-up: ${ITEMS[it[0]].name}`);
  const sc = topOf(Object.fromEntries(Object.entries(profile.shortcuts).filter(([id]) => SHORTCUTS.some(x => x.id === id)))); if (sc && sc[1] >= 1) f.push(`uses the ${scName(sc[0])} shortcut often (${Math.round(sc[1])} times)`);
  if (learner.rearAttacker()) f.push('attacks from behind');
  if (learner.dungUser()) f.push('drops a lot of dung traps');
  return f;
}

// a conversation; roles a/b are filled with the drivers really doing it
export function convo(kind, roles, why){
  if (G.tut) return false;
  const options = CONVO_LINES[kind].filter(c => c.every(l => roles[l.role] || G.karts.some(k => k.alive && voiceOf(k) === l.role)));
  if (!options.length) return false;
  const c = options[Math.floor(Math.random() * options.length)];
  const parts = c.map(l => { const k = roles[l.role] || G.karts.find(x => voiceOf(x) === l.role); const voice = voiceOf(k);
    const line = { id: l.id, text: l.text, tts: l.tts, clip: `${voice}.${l.id}` }; prefetch(voice, line.clip);
    return { voice, kart: k, line, src: 'template', why }; });
  return M.requestConvo(parts, kind === 'banter' ? 1 : 3);
}

// RJ Anna's voice: her library line has a clip; a live line gets a live voice. She doesn't talk over a driver.
export async function rjSpeak(event, text, live){
  if (!settings.rj || !active()) return;
  let id = null, tts = text;
  for (const l of RJ_LINES[event] || []) if (l.text === text) { id = l.id; tts = l.tts; }
  if (!id && !live) return;
  if (M.speaking()) return; // a driver has the floor; RJ's line stays on the radio panel as text
  const got = await waitFor(bufferFor('rj', id || `live.rj.${Date.now()}`, tts, { live: !!live }), live ? 7000 : 900);
  if (!got || M.speaking() || !active()) return;
  const dur = playBuffer(got.buf, { bus: 'rj' }); M.setRj(performance.now() / 1000 + dur);
}

// ---- every frame ----
export function tickTalk(dt){
  updateVoice();
  const s = M.speaking();
  if (!s && !T.starting && G.state !== 'paused') startNext();
  else if (s && !T.starting) { const n = M.next(); if (n && n.interrupt) { stopVoice(); start(n.item); } }
  if (G.state !== 'playing' || G.tut) return;
  detect(dt);
}
function startNext(){ const n = M.next(); if (n) start(n.item); }
async function start(item){
  T.starting = true;
  try {
    let got = item.ready;
    if (!got && item.line.clip) got = await waitFor(bufferFor(item.voice, item.line.clip, item.line.tts), 700);
    const endLine = ['player_won', 'player_lost'].includes(item.event);
    if (G.state === 'paused' || (!active() && !endLine) || (endLine && G.state !== 'results')) return;
    const dur = got ? playBuffer(got.buf, { kart: G.state === 'results' ? null : item.kart }) : estDuration(item.line.text);
    M.started(item, dur + 0.15);
    const audio = got ? (got.src === 'clip' ? 'recorded clip' : 'live voice') : 'text only';
    voiceStatus.played[got ? got.src : 'text']++;
    show(item, dur);
    log({ who: DRIVERS[item.voice].short, color: item.kart && item.kart.color, event: item.event, text: item.line.text, src: item.src, audio, why: item.why,
      ...(item.model ? { model: item.model, ms: item.ms, context: item.context } : {}) });
  } finally { T.starting = false; }
}
// subtitles: a speech bubble over the auto, or a callout when it's off screen / knocked out; the results screen has its own line
function show(item, dur){
  if (!settings.subs) return;
  const k = item.kart, name = DRIVERS[item.voice].name;
  if (G.state === 'results') { const el = $('resTalk'); if (el) { el.textContent = ''; const b = document.createElement('b'); b.textContent = `${name}: `; el.append(b, document.createTextNode(item.line.text)); el.style.display = 'block'; } return; }
  const far = !k || !k.alive || dist(k, P()) > 45;
  if (k) k.say = { text: item.line.text, until: G.time + dur + 0.5 };
  if (far && item.priority >= 3) callout(name, item.line.text, Math.round((dur + 0.8) * 1000));
}

// ---- gameplay detectors (things that are only visible over time) ----
function detect(dt){
  const p = P(); if (!p || !p.alive) return;
  for (const k of G.karts) {
    if (!k.ai || !k.alive) { if (k.ai) k.talk = null; continue; }
    const t = k.talk || (k.talk = { chase: 0, said: false, near: false });
    const hunting = k.ai.goal && k.ai.goal.target === p, d = dist(k, p);
    if (hunting && d < 24) { t.chase += dt; if (d < 14) t.near = true; if (t.chase > 1.6 && !t.said) t.said = talk('chase', k, { why: k.ai.why || `hunting you, ${Math.round(d)} m away` }); }
    else if (!hunting) { t.chase = 0; t.said = false; }
    if (t.near && d > 38) { t.near = false; t.chase = 0; t.said = false; talk('escape', k, { why: 'you got more than 38 m away from a rival that was hunting you' }); }
  }
  // a quiet moment: two rivals near each other, neither after you, close enough for you to hear them
  T.banterT -= dt;
  if (T.banterT <= 0) { T.banterT = 9;
    const calm = G.karts.filter(k => k.ai && k.alive && !(k.ai.goal && k.ai.goal.target === p) && dist(k, p) < 50);
    for (let i = 0; i < calm.length; i++) for (let j = i + 1; j < calm.length; j++) if (dist(calm[i], calm[j]) < 28) {
      const pair = { [voiceOf(calm[i])]: calm[i], [voiceOf(calm[j])]: calm[j] };
      const fit = CONVO_LINES.banter.some(c => c.every(l => pair[l.role]));
      if (fit && convo('banter', pair, `${calm[i].short} and ${calm[j].short} are near each other and neither is chasing you`)) { T.banterT = 30; return; }
    }
  }
}

// ---- match flow ----
export function talkMatchStart(){
  M.reset(); stopVoice(); T.live = 0; T.lastLive = -99; T.banterT = 12; T.recentLive = []; resetVoiceBudget();
  for (const k of G.karts) k.talk = null;
  const el = $('resTalk'); if (el) el.style.display = 'none';
  setTimeout(() => { if (!active() || G.tut) return; const rivals = G.karts.filter(k => k.ai && k.alive); const k = rivals[Math.floor(Math.random() * rivals.length)]; if (!k) return;
    const facts = learnedFacts();
    if (facts.length && G.adaptive !== false) talkLive('fact', k, { fact: facts[0].startsWith('after being hit') ? 'escape' : facts[0].startsWith('favourite power-up') ? 'item' : facts[0].startsWith('uses the') ? 'shortcut' : facts[0].startsWith('attacks') ? 'rear' : 'dung',
      vals: { dir: (d => d === 'straight' ? d : `${d} turn`)(topOf(profile.escape)?.[0]), item: (() => { const it = topOf(profile.items); return it ? ITEMS[it[0]].name : ''; })() }, facts, why: `match start: the rivals remember you (${facts[0]})` });
    else talk('start', k, { why: 'match start' }); }, 2600);
}
export function talkMatchEnd(won, ranked){
  M.stop(); stopVoice();
  const k = ranked.find(x => x.ai); // the best-placed rival has the last word
  if (k) talk(won ? 'player_won' : 'player_lost', k, { why: won ? 'you won the match' : `you lost; ${k.short} finished highest of the rivals` });
}
export function talkStop(){ M.stop(); stopVoice(); }
export const talkBusy = () => !!M.speaking();
export { M as _manager };
