// Retrieval for the AI Coach (RAG). Pure functions: no DOM, no storage, so the same code runs in the game,
// on the server (to render match records into the prompt) and in the tests.
//
//   1. buildQuery(ctx)        what this match was about: map, level, and the problems and habits seen in it
//   2. retrieve(query, ...)   scores every knowledge record and past match record against the query (BM25 keyword
//                             scoring + metadata: same map, recency), drops stale or off-map records, keeps the top few
//   3. the server puts the retrieved records, the match stats and the rules into the coach prompt (api/_lib/tasks.js)
//
// A small, fixed knowledge base and a short match history do not need embeddings or a vector database:
// keyword scoring over ~30 records is instant, runs offline and is easy to inspect in the developer view.
import { KNOWLEDGE } from './knowledge.js';

const STOP = new Set('a an and are as at be by for from has have in is it its of on or that the this to was were with you your they them their than then when after before more most less not no do does did one all any'.split(' '));
export function tokens(text){
  return String(text || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
    .filter(w => w.length > 1 && !STOP.has(w))
    .map(w => w.length > 4 ? w.replace(/(ings|ing|ed|es|s)$/, '') : w);
}

export const MAP_IDS = ['indira', 'silk', 'chick'];
export const ITEM_IDS = ['dung', 'coconut', 'shield', 'pothole'];

// A past match, as the game stores it (aggregated numbers only, no frame-by-frame data).
// Rendered to one line of text: what the retriever searches and what the model reads.
export function recordText(r){
  const parts = [`Match ${r.n} on ${r.mapName || r.map}, Level ${r.level}: finished #${r.place}${r.won ? ' and cleared the level' : ''}, ${r.kills} KOs, ${r.deaths} deaths, ${r.damage} damage dealt, ${r.taken} taken, ${r.pickups} boxes.`];
  if (r.acc !== null && r.acc !== undefined) parts.push(`Coconut accuracy ${r.acc}%.`);
  if (r.favItem) parts.push(`Most used power-up: ${r.favItem}.`);
  if (r.topRoute) parts.push(`Most time on ${r.topRoute}.`);
  if (r.shortcut) parts.push(`Used the ${r.shortcut} shortcut.`);
  if (r.escape) parts.push(`Escaped ${r.escape} after hits.`);
  if (r.deathRoutes && r.deathRoutes.length) parts.push(`Knocked out on ${r.deathRoutes.join(', ')}.`);
  if (r.deathCauses && r.deathCauses.length) parts.push(`Knocked out by ${r.deathCauses.join(', ')}.`);
  if (r.intercepts) parts.push(`Caught ${r.intercepts} time${r.intercepts === 1 ? "" : "s"} by rivals waiting at a shortcut.`);
  if (r.boxIns) parts.push(`Boxed in by coordinated rivals ${r.boxIns} times.`);
  return parts.join(' ');
}

// What to search for: the map, the level, and every problem or habit this match showed.
export function buildQuery(m){
  const terms = [m.mapName, `level ${m.level}`], why = [];
  const add = (t, reason) => { terms.push(t); why.push(reason); };
  if (m.kills === 0) add('knockout zero attack racing ram', 'no knockouts');
  if (m.acc !== null && m.acc !== undefined && m.acc < 35) add('coconut aim accuracy miss', `coconut accuracy ${m.acc}%`);
  if (m.deaths >= 3) add('death health low survive retreat', `${m.deaths} deaths`);
  for (const r of (m.deathRoutes || [])) add(`${r} death`, `knocked out on ${r}`);
  for (const c of (m.deathCauses || [])) add(c, `knocked out by ${c}`);
  if (m.intercepts) add('shortcut ambush intercept', 'caught at a shortcut');
  if (m.shortcut) add(`${m.shortcut} shortcut`, `used ${m.shortcut}`);
  if (m.boxIns) add('coordinate surround box in roles', 'boxed in');
  if (m.escape) add(`escape ${m.escape} turn hit`, `escapes ${m.escape}`);
  if (m.favItem) add(m.favItem, `favourite ${m.favItem}`);
  if (m.taken > m.damage * 1.5) add('defence shield protect health', 'took far more damage than dealt');
  return { text: terms.filter(Boolean).join(' '), why };
}

function bm25(qTerms, docs){
  const N = docs.length, avg = docs.reduce((a, d) => a + d.toks.length, 0) / Math.max(1, N), df = {};
  for (const d of docs) for (const t of new Set(d.toks)) df[t] = (df[t] || 0) + 1;
  const k1 = 1.2, b = 0.75;
  return docs.map(d => {
    const tf = {}; for (const t of d.toks) tf[t] = (tf[t] || 0) + 1;
    let s = 0;
    for (const q of new Set(qTerms)) { if (!tf[q]) continue;
      const idf = Math.log(1 + (N - df[q] + 0.5) / (df[q] + 0.5));
      s += idf * (tf[q] * (k1 + 1)) / (tf[q] + k1 * (1 - b + b * d.toks.length / avg)); }
    return s;
  });
}

// knowledge: the knowledge base; history: past match records (newest last), current: this match's number
// Returns { query, why, hits:[{ id, kind, score, text }] } with at most kbK knowledge and histK history hits,
// and no more than maxChars of text in total.
export function retrieve(query, history, { map, current, kbK = 4, histK = 3, maxChars = 1800, knowledge = KNOWLEDGE } = {}){
  const qTerms = tokens(query.text);
  // metadata filters: map-specific knowledge only for this map; history only from the last 20 matches
  const kb = knowledge.filter(r => !r.map || r.map === map);
  const hist = (history || []).filter(r => current - r.n <= 20 && r.n !== current);
  const docs = [
    ...kb.map(r => ({ id: r.id, kind: 'knowledge', text: r.text, toks: tokens(`${r.topic} ${r.tags.join(' ')} ${r.text}`), boost: 1 })),
    ...hist.map(r => ({ id: `m${r.n}`, kind: 'history', text: recordText(r), toks: tokens(recordText(r)),
      boost: (r.map === map ? 1.3 : 0.6) * Math.pow(0.93, Math.max(0, current - r.n)) })), // same map and recent matches matter more
  ];
  const raw = bm25(qTerms, docs);
  const scored = docs.map((d, i) => ({ id: d.id, kind: d.kind, text: d.text, score: +(raw[i] * d.boost).toFixed(3) })).filter(d => d.score > 0.5);
  const pick = (kind, k) => scored.filter(d => d.kind === kind).sort((a, b) => b.score - a.score).slice(0, k);
  const hits = [...pick('knowledge', kbK), ...pick('history', histK)];
  let used = 0; const out = [];
  for (const h of hits.sort((a, b) => b.score - a.score)) { if (used + h.text.length > maxChars) continue; used += h.text.length; out.push(h); }
  return { query: query.text, why: query.why, hits: out };
}

// Improvement or decline, from real numbers only. null when there are fewer than 2 earlier matches on this map.
export function trend(history, map, m){
  const prev = (history || []).filter(r => r.map === map && r.n !== m.n).slice(-3);
  if (prev.length < 2) return null;
  const avg = k => +(prev.reduce((a, r) => a + r[k], 0) / prev.length).toFixed(1);
  return { n: prev.length, kills: avg('kills'), deaths: avg('deaths'), place: avg('place') };
}
