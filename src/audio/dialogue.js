// The dialogue manager: decides WHO speaks WHEN, so the city sounds lively but never noisy.
// Pure logic with an injectable clock (no audio, no DOM), so it is unit-tested in tests/dialogue.test.js.
//
//  - one voice at a time (conversations are played line by line)
//  - priorities: 1 chatter, 2 reaction, 3 big moment, 4 must play (can cut off a playing priority 1-2 line)
//  - a global gap after every line, a longer silence after a conversation
//  - a cooldown per driver and per event type, so nobody repeats themselves or hogs the radio
//  - a short queue; reactions that waited too long are dropped (a late reaction is worse than none)
//  - while RJ Anna is talking only priority 3+ lines start
//  - variety: the least recently used line is picked for each driver and event

export const PRIORITY = { chatter: 1, reaction: 2, big: 3, must: 4 };

// how long a line takes to say, when there's no recording to measure (about 15 characters a second)
export function estDuration(text){ return Math.max(1.2, Math.min(4.5, 0.7 + String(text || '').length / 15)); }

export function createManager(opts = {}){
  const o = { gap: 1.6, driverCd: 7, eventCd: 5, queueMax: 4, stale: 2.5, staleMust: 8, convoGap: 0.35, convoQuiet: 6, ...opts };
  const now = opts.now || (() => performance.now() / 1000);
  let queue = [], current = null, quietUntil = 0, rjUntil = 0, seq = 0, convoSeq = 0, activeConvo = 0;
  const lastByVoice = new Map(), lastByEvent = new Map(), used = new Map();

  function blockedFor(item, t){
    if (item.convo && item.part > 0) return false; // the rest of a started conversation only waits for convoGap
    if (item.priority < 4 && t - (lastByVoice.get(item.voice) ?? -99) < o.driverCd) return true;
    return false;
  }

  const api = {
    // a driver wants to say something; returns false when it is dropped straight away
    request(item){
      const t = now(), p = item.priority = Math.max(1, Math.min(4, item.priority | 0 || 2));
      if (p === 1 && (current || queue.length)) return false;                      // chatter only into silence
      if (p <= 2 && t - (lastByEvent.get(item.event) ?? -99) < o.eventCd) return false; // the same kind of reaction just played
      if (queue.some(q => q.voice === item.voice && q.event === item.event)) return false;
      if (p < 4 && t - (lastByVoice.get(item.voice) ?? -99) < o.driverCd && !item.convo) return false;
      if (queue.length >= o.queueMax){
        const low = queue.reduce((a, b) => (b.priority < a.priority ? b : a));
        if (low.priority >= p || low.convo) return false;
        queue = queue.filter(q => q !== low);
      }
      queue.push({ ...item, at: t, seq: seq++ });
      return true;
    },
    // a conversation: every part is queued together and played in order; only starts into a calm moment
    requestConvo(parts, priority = 2){
      const t = now();
      if (current || queue.some(q => q.convo || q.priority >= priority) || t < quietUntil) return false;
      const id = ++convoSeq;
      parts.forEach((p, i) => queue.push({ ...p, event: p.event || 'convo', priority, convo: id, part: i, parts: parts.length, at: t, seq: seq++ }));
      return true;
    },
    // what should start now (or null). { item, interrupt } when a must-play line cuts off a minor one.
    next(){
      const t = now();
      queue = queue.filter(q => q.convo ? t - q.at < 10 : t - q.at < (q.priority >= 4 ? o.staleMust : o.stale));
      if (current && t >= current.until) current = null;
      // a conversation's later parts only once its first part has played, and always in order
      const ready = queue.filter(q => !blockedFor(q, t) && !(q.convo && q.part > 0 && q.convo !== activeConvo)).sort((a, b) => (a.convo && b.convo ? a.part - b.part : 0) || b.priority - a.priority || a.seq - b.seq);
      // a conversation in progress goes on before anything else of its priority or lower
      const cont = ready.find(q => q.convo === activeConvo && q.part > 0);
      const top = cont && (!ready[0] || ready[0].priority <= cont.priority) ? cont : ready[0];
      if (!top) return null;
      if (current){
        if (top.priority >= 4 && current.priority <= 2) { queue = queue.filter(q => q !== top); return { item: top, interrupt: true }; }
        return null;
      }
      const wait = top.convo && top.part > 0 ? o.convoGap : 0;
      if (top.convo && top.part > 0) { if (t < (api._lastEnd || 0) + wait) return null; }
      else if (t < quietUntil) return null;
      if (t < rjUntil && top.priority < 3) return null;
      queue = queue.filter(q => q !== top);
      return { item: top, interrupt: false };
    },
    // the line really started and lasts dur seconds
    started(item, dur){
      const t = now(); current = { ...item, until: t + dur }; if (item.convo) activeConvo = item.convo;
      lastByVoice.set(item.voice, t); lastByEvent.set(item.event, t);
      const end = t + dur; api._lastEnd = end;
      const lastPart = !item.convo || item.part === item.parts - 1;
      quietUntil = end + (item.convo && lastPart ? o.convoQuiet : lastPart ? o.gap : 0);
      if (item.convo && !lastPart) quietUntil = end; // the next part follows after convoGap
    },
    // a queued conversation whose speaker is gone ends early
    dropConvo(id){ queue = queue.filter(q => q.convo !== id); quietUntil = Math.max(quietUntil, now() + o.gap); },
    stopCurrent(){ current = null; },
    speaking(){ const t = now(); return current && t < current.until ? current : null; },
    setRj(until){ rjUntil = until; },
    rjBusy(){ return now() < rjUntil; },
    stop(){ queue = []; current = null; quietUntil = now() + 0.5; rjUntil = 0; },
    reset(){ api.stop(); lastByVoice.clear(); lastByEvent.clear(); used.clear(); quietUntil = 0; },
    pending(){ return queue.slice(); },
    // the least recently used of the candidate lines, so the same line doesn't come back too soon
    pick(voice, candidates){
      if (!candidates || !candidates.length) return null;
      let best = null, bt = Infinity;
      // never used: a random order among them
      for (const c of candidates) { const u = used.get(`${voice}|${c.id}`) ?? -1e9 - Math.random(); if (u < bt) { bt = u; best = c; } }
      used.set(`${voice}|${best.id}`, now() + Math.random() * 1e-3);
      return best;
    },
  };
  return api;
}
