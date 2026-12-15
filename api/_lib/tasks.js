// The three live AI tasks. The browser sends a task name and plain match facts; this file validates
// every field, writes the prompt (the same prompts the game used inside Claude), and checks the answer.
// Nothing from the browser is ever sent to the model except through these templates.
import { WISH_FX } from '../../src/ai/wish-effects.js';

export class BadInput extends Error {}

// ---- field validators ----
function str(v, max, { required = false, fallback } = {}){
  if (v === undefined || v === null || v === '') {
    if (required) throw new BadInput('missing text field');
    return fallback;
  }
  if (typeof v !== 'string') throw new BadInput('text field has the wrong type');
  // strip control characters and markup, fold whitespace, cap the length
  const s = v.replace(/[\u0000-\u001f\u007f<>`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  if (required && !s) throw new BadInput('empty text field');
  return s || fallback;
}
function num(v, min, max, { required = true, int = true } = {}){
  if (v === undefined || v === null) { if (required) throw new BadInput('missing number'); return undefined; }
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new BadInput('number has the wrong type');
  const n = Math.min(max, Math.max(min, v));
  return int ? Math.round(n) : n;
}
function list(v, maxItems, maxLen){
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new BadInput('list has the wrong type');
  return v.slice(0, maxItems).map(x => str(x, maxLen)).filter(Boolean);
}
function bool(v){
  if (typeof v !== 'boolean') throw new BadInput('flag has the wrong type');
  return v;
}
function object(v){
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new BadInput('ctx must be an object');
  return v;
}

// ---- output schemas (structured outputs) ----
const WISH_SCHEMA = {
  type: 'object',
  properties: {
    effect: { type: 'string', enum: Object.keys(WISH_FX) },
    target: { type: 'string', enum: ['all', 'leader', 'nearest'] },
    title: { type: 'string' },
    line: { type: 'string' },
  },
  required: ['effect', 'target', 'title', 'line'],
  additionalProperties: false,
};
const COACH_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    read: { type: 'string' },
    next: { type: 'string' },
    tip: { type: 'string' },
  },
  required: ['headline', 'read', 'next', 'tip'],
  additionalProperties: false,
};

const RJ_EVENTS = ['start', 'player_kill', 'player_ko', 'ambush', 'boxin', 'lead', 'min1', 'sec30', 'wish'];

const clip = (t, n) => String(t || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

export const TASKS = {
  // RJ Anna's one-line radio commentary
  rj: {
    tier: 'fast', effort: 'low', maxTokens: 2000, timeoutMs: 7500,
    validate(raw){
      const c = object(raw);
      const event = str(c.event, 20, { required: true });
      if (!RJ_EVENTS.includes(event)) throw new BadInput('unknown event');
      return {
        event,
        area: str(c.area, 40, { required: true }),
        rank: num(c.rank, 1, 6), kills: num(c.kills, 0, 999), hp: num(c.hp, 0, 999), lives: num(c.lives, 0, 9),
        facts: list(c.facts, 3, 120), recent: list(c.recent, 3, 140),
        target: str(c.target, 40), killer: str(c.killer, 40), cause: str(c.cause, 60), by: str(c.by, 40),
        where: str(c.where, 60), leader: str(c.leader, 40), wish: str(c.wish, 120), title: str(c.title, 40),
      };
    },
    prompt(c){
      const what = {
        start: `match start in ${c.area}`,
        player_kill: `the player just knocked out ${c.target || 'a rival'}${c.cause ? ` with ${c.cause}` : ''}`,
        player_ko: `the player just got knocked out by ${c.killer || c.cause || 'traffic'}`,
        ambush: `AI rival ${c.by || 'Shankar'} is waiting in ambush at ${c.where || 'a shortcut'} because the AI learned the player uses it`,
        boxin: 'three AI rivals are coordinating to box the player in',
        lead: `${c.leader || 'someone'} just took the lead`,
        min1: 'one minute left', sec30: 'thirty seconds left',
        wish: `the player's AI wish "${c.wish || ''}" became: ${c.title || ''}`,
      }[c.event];
      const facts = c.facts.join('; ') || 'nothing yet';
      return `You are RJ Anna, a hyper, funny Bengaluru radio jockey on "91.1 Gully FM", live-commentating an auto rickshaw battle game.
Write ONE line, max 16 words, in Bengaluru English with a little Kannada slang in Latin script (maga, guru, swalpa, sakkath, ayyo, banni). Family friendly. No emojis, no hashtags, no quotes.
Do not repeat these recent lines: ${c.recent.join(' | ') || 'none'}.
Event: ${what}. Area: ${c.area}. Player rank ${c.rank} of 6, ${c.kills} knockouts, ${c.hp} health, ${c.lives} lives left. What the AI rivals have learned about the player: ${facts}.`;
    },
    schema: null,
    parse(text){
      const t = clip(text.replace(/["“”*#]/g, ' '), 140);
      return t ? { text: t } : null;
    },
  },

  // AI Wish: free text from the player, mapped to one of the game's ten powers
  wish: {
    tier: 'fast', effort: 'low', maxTokens: 2000, timeoutMs: 8500,
    validate(raw){
      const c = object(raw);
      return { wish: str(c.wish, 120, { required: true }) };
    },
    prompt(c){
      const text = c.wish.replace(/"/g, "'");
      return `You are the AI Game Master of "Auto Rickshaw Wars", a Bengaluru auto rickshaw battle game. The player typed a wish: "${text}".
Pick the ONE effect that best grants it (match creatively): ${Object.entries(WISH_FX).map(([k, v]) => `${k} = ${v}`).join('; ')}.
Pick a target: all, leader or nearest. If the wish is mean, unsafe or makes no sense, pick "boxes" and joke gently.
Reply with JSON only: {"effect":"one of the keys","target":"all|leader|nearest","title":"2-4 word name for this power","line":"one funny line about it, max 16 words, Bengaluru slang welcome, no emojis"}`;
    },
    schema: WISH_SCHEMA,
    parse(text){
      const w = JSON.parse(text);
      if (!w || !Object.hasOwn(WISH_FX, w.effect)) return null;
      return {
        effect: w.effect,
        target: ['all', 'leader', 'nearest'].includes(w.target) ? w.target : 'all',
        title: clip(w.title, 30) || 'AI Wish',
        line: clip(w.line, 110),
      };
    },
  },

  // AI Coach: the scouting report on the results screen
  coach: {
    tier: 'main', effort: 'medium', maxTokens: 4000, timeoutMs: 24000,
    validate(raw){
      const c = object(raw);
      return {
        area: str(c.area, 40, { required: true }), difficulty: str(c.difficulty, 30, { required: true }),
        place: num(c.place, 1, 6), won: bool(c.won),
        kills: num(c.kills, 0, 999), deaths: num(c.deaths, 0, 999),
        damage: num(c.damage, 0, 1e6), taken: num(c.taken, 0, 1e6), pickups: num(c.pickups, 0, 999),
        patterns: str(c.patterns, 1500, { fallback: '' }), adapted: str(c.adapted, 1500, { fallback: '' }),
        facts: list(c.facts, 8, 120), wishes: list(c.wishes, 10, 40),
      };
    },
    prompt(c){
      return `You are a sharp, friendly esports coach for "Auto Rickshaw Wars", a Bengaluru auto battle game where AI rivals learn the player's habits.
Match in ${c.area}, ${c.difficulty} difficulty. Player finished #${c.place} of 6 (${c.won ? 'won the level' : 'did not win'}). Knockouts ${c.kills}, deaths ${c.deaths}, damage dealt ${c.damage}, taken ${c.taken}, power-ups ${c.pickups}.
Patterns from telemetry: ${c.patterns}
How the AI rivals adapted: ${c.adapted}
What the AI has learned overall: ${c.facts.join('; ') || 'little so far'}. Wishes used: ${c.wishes.join(', ') || 'none'}.
Reply with JSON only: {"headline":"max 8 words","read":"2 sentences on how the AI rivals read this player","next":"1 sentence on what the rivals will try next match","tip":"1 concrete tip to beat them"}. Plain words, a little Bengaluru flavour is fine, no emojis.`;
    },
    schema: COACH_SCHEMA,
    parse(text){
      const r = JSON.parse(text);
      if (!r || typeof r.read !== 'string' || !r.read.trim()) return null;
      return { headline: clip(r.headline, 60), read: clip(r.read, 300), next: clip(r.next, 200), tip: clip(r.tip, 200) };
    },
  },
};
