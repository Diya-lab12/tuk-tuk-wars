// Tests for the talking drivers: the dialogue manager's pacing rules and the dialogue library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createManager, estDuration } from '../src/audio/dialogue.js';
import { allLines, CONVO_LINES, DRIVER_IDS, EVENTS, FACT_LINES, LINES, RJ_LINES, clipId, fillLine } from '../src/audio/lines.js';

function clock(){ let t = 100; const c = () => t; c.add = s => { t += s; }; return c; }
const line = (id, text = 'Yen maga, ishtena ninna speed?') => ({ id, text, tts: text });
const say = (m, voice, event, priority, id = `${voice}.${event}`) => m.request({ voice, event, priority, line: line(id) });
function play(m, c, dur = 2){ const n = m.next(); if (!n) return null; m.started(n.item, dur); return n; }

test('one voice at a time, highest priority first, then a gap of silence', () => {
  const c = clock(), m = createManager({ now: c });
  assert.equal(say(m, 'ravi', 'chase', 2), true);
  assert.equal(say(m, 'shivu', 'route', 3), true);
  assert.equal(play(m, c, 0.5).item.voice, 'shivu');      // the big moment goes first
  assert.equal(m.next(), null);                            // nobody talks over Shivu
  c.add(0.6); assert.equal(m.next(), null);               // global gap after the line
  c.add(1.6); assert.equal(m.next()?.item.voice, 'ravi');
  // a reaction that waited longer than 2.5 s is dropped: a late reaction is worse than none
  say(m, 'manju', 'hurt', 2); c.add(2.6); assert.equal(m.next(), null);
});

test('chatter only starts into silence, and stale reactions are dropped', () => {
  const c = clock(), m = createManager({ now: c });
  say(m, 'ravi', 'hit', 2); assert.equal(say(m, 'manju', 'pickup', 1), false); // something is already waiting
  c.add(3); assert.equal(m.next(), null);                                       // the hit reaction is 3 s old: too late
  assert.equal(say(m, 'manju', 'pickup', 1), true);
});

test('per-driver and per-event cooldowns stop repeats; priority 4 always gets through', () => {
  const c = clock(), m = createManager({ now: c });
  say(m, 'ravi', 'hit', 2); play(m, c, 1.5); c.add(4);
  assert.equal(say(m, 'ravi', 'chase', 2), false);   // Ravi spoke 4 s ago (driver cooldown 7 s)
  assert.equal(say(m, 'manju', 'hit', 2), false);    // a "hit" reaction played 4 s ago (event cooldown 5 s)
  assert.equal(say(m, 'manju', 'hurt', 2), true);
  assert.equal(say(m, 'ravi', 'player_won', 4), true); // must-play lines ignore the cooldown
});

test('a must-play line interrupts a minor one', () => {
  const c = clock(), m = createManager({ now: c });
  say(m, 'chandra', 'pickup', 1); play(m, c, 3); c.add(0.5);
  say(m, 'ravi', 'player_won', 4);
  const n = m.next(); assert.equal(n.interrupt, true); assert.equal(n.item.voice, 'ravi');
});

test('while RJ Anna talks only priority 3+ lines start', () => {
  const c = clock(), m = createManager({ now: c });
  m.setRj(c() + 3); say(m, 'ravi', 'chase', 2); say(m, 'shivu', 'caught', 3);
  assert.equal(m.next().item.voice, 'shivu');
  assert.equal(m.next(), null);
});

test('the queue is short and keeps the most important lines', () => {
  const c = clock(), m = createManager({ now: c, queueMax: 2 });
  say(m, 'ravi', 'hit', 2); say(m, 'manju', 'hurt', 2);
  assert.equal(say(m, 'thimma', 'slip', 2), false);
  assert.equal(say(m, 'shivu', 'route', 3), true);
  assert.equal(m.pending().length, 2); assert.ok(m.pending().some(q => q.voice === 'shivu'));
});

test('conversations play in order, then leave a longer silence', () => {
  const c = clock(), m = createManager({ now: c });
  const parts = CONVO_LINES.boxin[0].map(l => ({ voice: l.role === 'a' ? 'ravi' : 'manju', line: l }));
  assert.equal(m.requestConvo(parts, 3), true);
  const order = [];
  for (let i = 0; i < 20 && order.length < parts.length; i++) { const n = m.next(); if (n) { order.push(n.item.line.id); m.started(n.item, 1); } c.add(0.7); }
  assert.deepEqual(order, parts.map(p => p.line.id));
  assert.equal(say(m, 'thimma', 'chase', 2), true); c.add(1); assert.equal(m.next(), null); // the conversation's silence
  assert.equal(m.requestConvo(parts, 3), false); // and no new conversation straight after
});

test('stop() clears everything (pause, restart, exit)', () => {
  const c = clock(), m = createManager({ now: c });
  say(m, 'ravi', 'hit', 2); say(m, 'shivu', 'route', 3); play(m, c);
  m.stop(); assert.equal(m.speaking(), null); assert.equal(m.pending().length, 0);
});

test('lines are picked least-recently-used, so the same line does not repeat back to back', () => {
  const c = clock(), m = createManager({ now: c }); const pool = LINES.ravi.chase, seen = [];
  for (let i = 0; i < 4; i++) { c.add(1); seen.push(m.pick('ravi', pool).id); }
  assert.notEqual(seen[0], seen[1]); assert.equal(seen[0], seen[2]);
});

test('estimated speaking time stays within 1-4.5 s', () => {
  assert.equal(estDuration('Ok'), 1.2); assert.equal(estDuration('x'.repeat(300)), 4.5);
});

test('the dialogue library: every driver has every event, short lines, Kannada in Kannada script for the voice', () => {
  for (const d of DRIVER_IDS) for (const ev of Object.keys(EVENTS)) if (ev !== 'fact') assert.ok(LINES[d][ev]?.length, `${d} ${ev}`);
  const all = allLines(); const ids = new Set(all.map(l => l.id));
  assert.equal(ids.size, all.length, 'clip ids are unique');
  for (const l of all) { assert.ok(l.text.length <= (l.voice === 'rj' ? 80 : 70), l.id); assert.ok(!/[{}]/.test(l.text + l.tts), `unfilled placeholder in ${l.id}`); }
  const drivers = all.filter(l => l.voice !== 'rj'), withKannada = drivers.filter(l => /\p{Script=Kannada}/u.test(l.tts));
  assert.ok(withKannada.length / drivers.length > 0.8, `${withKannada.length}/${drivers.length} driver lines have Kannada script`);
  // every RJ line and every driver line has the subtitle in Latin letters only
  for (const l of all) assert.ok(!/\p{Script=Kannada}/u.test(l.text), l.id);
  assert.ok(RJ_LINES.start.length && FACT_LINES.escape.length);
});

test('fact lines are filled from the learned value and each value has its own clip', () => {
  const f = fillLine(FACT_LINES.item[0], { item: 'Cow Dung Bomb' });
  assert.equal(f.text, 'Cow Dung Bomb again aa? So predictable, guru!'); assert.equal(f.id, 'fact.item.0.cow-dung-bomb');
  assert.equal(clipId('shivu', f), 'shivu.fact.item.0.cow-dung-bomb');
  assert.ok(allLines().some(l => l.id === 'shivu.fact.item.0.cow-dung-bomb'));
  assert.equal(clipId('ravi', LINES.ravi.hit[0]), 'ravi.hit.0');
});
