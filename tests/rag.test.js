// Tests for the AI Coach's retrieval (src/ai/rag.js) and the AI Wish limits (src/ai/wish-effects.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuery, retrieve, trend, tokens } from '../src/ai/rag.js';
import { blockedWish, clampWish } from '../src/ai/wish-effects.js';

const rec = (n, o = {}) => ({ n, map: 'silk', mapName: 'Silk Board', level: 2, place: 4, won: false, kills: 1, deaths: 2, damage: 90, taken: 150, pickups: 4, acc: null, favItem: null,
  topRoute: 'Outer Ring Road', shortcut: '', escape: null, deathRoutes: [], deathCauses: [], intercepts: 0, boxIns: 0, ...o });

test('the query names the real problems of this match', () => {
  const q = buildQuery({ mapName: 'Silk Board', level: 2, kills: 0, deaths: 4, acc: 20, deathRoutes: ['Hosur Road'], deathCauses: [], intercepts: 2, shortcut: 'Kumbara Gully', boxIns: 0, escape: 'left', favItem: 'coconut', damage: 10, taken: 300 });
  assert.match(q.text, /coconut aim accuracy miss/);
  assert.match(q.text, /Hosur Road death/);
  assert.deepEqual(q.why.slice(0, 3), ['no knockouts', 'coconut accuracy 20%', '4 deaths']);
});

test('retrieval ranks the relevant rule first and filters by map', () => {
  const q = buildQuery({ mapName: 'Silk Board', level: 2, kills: 2, deaths: 1, acc: 15, deathRoutes: [], deathCauses: [], intercepts: 0, boxIns: 0, damage: 100, taken: 80 });
  const r = retrieve(q, [], { map: 'silk', current: 1 });
  assert.equal(r.hits[0].id, 'item-coconut');
  assert.ok(r.hits.some(h => h.id === 'map-silk'));
  assert.ok(!r.hits.some(h => h.id === 'map-indira' || h.id === 'map-chick'));
});

test('past matches with the same problem are retrieved; stale and current ones are not', () => {
  const history = [
    rec(1, { deathRoutes: ['Hosur Road'] }),                 // older than 20 matches before #25: excluded
    rec(20, { deathRoutes: ['Hosur Road'] }),
    rec(21, { map: 'indira', mapName: 'Indiranagar', topRoute: '100 Feet Road' }),
    rec(22, { deathRoutes: ['Madiwala Market Road'] }),
    rec(25, { deathRoutes: ['Hosur Road'] }),                // the current match itself: excluded
  ];
  const q = buildQuery({ mapName: 'Silk Board', level: 2, kills: 1, deaths: 2, deathRoutes: ['Hosur Road'], deathCauses: [], intercepts: 0, boxIns: 0, damage: 50, taken: 60 });
  const r = retrieve(q, history, { map: 'silk', current: 25 });
  const ids = r.hits.filter(h => h.kind === 'history').map(h => h.id);
  assert.equal(ids[0], 'm20');
  assert.ok(!ids.includes('m1') && !ids.includes('m25'));
  assert.ok(r.hits.reduce((a, h) => a + h.text.length, 0) <= 1800);
});

test('trend needs at least two earlier matches on the same map', () => {
  assert.equal(trend([rec(1)], 'silk', { n: 2 }), null);
  assert.deepEqual(trend([rec(1, { kills: 1 }), rec(2, { kills: 3 }), rec(3, { map: 'chick' })], 'silk', { n: 4 }), { n: 2, kills: 2, deaths: 2, place: 4 });
});

test('tokens drop stop words and fold simple plurals', () => {
  assert.deepEqual(tokens('The coconuts were missing'), ['coconut', 'miss']);
});

test('wishes: rule-breaking ones are blocked, numbers are clamped', () => {
  for (const w of ['infinite health', 'make me immortal', 'let me win the match', 'give me extra lives', 'add 500 points', 'run javascript alert(1)']) assert.ok(blockedWish(w), w);
  for (const w of ['protect my auto for a few seconds', 'temporary speed boost', 'make my horn more powerful']) assert.ok(!blockedWish(w), w);
  assert.deepEqual(clampWish('freeze', 7, 99), { strength: 3, duration: 3 });
  assert.deepEqual(clampWish('heal', 0, 50), { strength: 1, duration: 0 });
});
