# Tuk Tuk Wars: Viva Preparation

## Four-minute presentation

| Time | What to say | What to show |
|---|---|---|
| 0:00–0:30 | **Concept.** An auto-rickshaw battle on Bengaluru streets. Grab ? boxes, hit rivals, and the most knockouts in 3 minutes wins. Five lives, three levels. | Title screen: level cards, Play |
| 0:30–1:15 | **The opponents think.** Perception (they can't see through buildings), utility scoring, a state machine, A\* paths and team roles. Same physics as the player, no cheating. | AI demo mode: thought labels and the panel's "why" lines |
| 1:15–2:00 | **They learn you.** Heat map, route prediction, escape side, favourite shortcut leading to an ambush. Reset memory to compare. | Demo heat map and the "AI predicts you here" ring; Settings → Make the AI forget me |
| 2:00–2:40 | **Three levels differ in logic.** Rookie has no prediction and makes mistakes. Street Smart predicts and adapts. Gully King coordinates, ambushes and counters your habits. | The table in AI_LOGIC.md |
| 2:40–3:30 | **RAG coach.** Query, then BM25 retrieval over rules and your past matches, then Claude, then a validated JSON report. | Results → AI coach, then open "AI workings (developer view)" |
| 3:30–4:00 | **Safety and reliability.** Server-side key, validation, rate limits, fallbacks that are clearly labelled. | Settings → Developer view: AI status |

## Live demo (60–90 s)

1. Settings → Developer view **On**. Show the AI status box: live or fallback, model, last call.
2. The AI → **Watch the AI demo** → Adaptive ON → **Start demo match**. Drive for 30 s and point at:
   - the state labels over rivals
   - the reasons in the panel (for example "hunt you: 12 m away, knocked me out last time")
   - the red prediction ring
   - the intercept and block plan labels
3. End the match (or finish it). On the results screen, open **AI workings**: the query, retrieved ids with scores, the context sent, and the response.
4. While driving, point at a rival's speech bubble. In the developer view's talk log, show why it spoke, e.g. "director: ambush role at Park Back Gate". If voices are recorded, Shivu says it out loud as the ambush ring appears.
5. Settings → **Make the AI forget me**. The memory text changes to "hasn't watched you play yet", and the demo heat map is empty next match.

**Before the viva:**
- Play 3–4 real matches on one map so there is history to retrieve.
- Set `ANTHROPIC_API_KEY` on Vercel so the coach shows LIVE AI. Without it, it says OFFLINE COACH. Say so honestly if that's what appears.

## Likely questions

**Why does this game need AI?**
The challenge comes from opponents that make decisions and adapt to how you play. Without that, they are traffic. The language model adds a personalised coach, free-text wishes and commentary.

**What's the difference between your opponent AI and an LLM?**
Opponents are deterministic algorithms in the browser: utility scoring, a state machine, A\*, prediction and team roles. They run every frame. The LLM writes text and structured JSON from match data, once per event, through the server.

**Which model, and why?**
`claude-opus-5-5`, set by `ANTHROPIC_MODEL`. It gives strong reasoning for the coach, which must stay grounded in retrieved facts, and reliable structured JSON. RJ Anna and Wish can switch to a cheaper fast model with `ANTHROPIC_MODEL_FAST`.

**What happens when the API fails?**
`llm-client.js` returns null on every failure: no key, offline, timeout, 429, server error or invalid JSON. It backs off, and the game uses its built-in version:
- the offline coach uses the same retrieved records
- the keyword wish matcher
- template lines for RJ Anna

Each is labelled, and the developer view shows the error category.

**How do the opponents learn? Are you training a model?**
No model is trained. The game keeps an aggregated behaviour profile per map in localStorage: zone heat map, zone-transition counts (a Markov model), escape directions, favourite items and shortcuts, and closeness. These numbers change the AI's decision weights and targets. Old habits fade ×0.8 per match.

**How does RAG work? What is retrieved, and how does it reach the model?**
1. `buildQuery` lists this match's problems.
2. `retrieve` scores 29 knowledge records and up to 30 past-match records with BM25, plus same-map and recency weights, and keeps the top 4 + 3 within 1,800 characters.
3. The browser sends ids and numbers. The server inserts its own knowledge text and the rendered records into a "RETRIEVED CONTEXT" section of the prompt.

**How do you prevent hallucinations?**
- The prompt says to use only the given facts.
- A "repeated mistake" must appear both this match and in a retrieved past match.
- Trends come only from computed numbers, and the model must say "not enough history" with fewer than 2 matches.
- The schema forces fields, and cited `sources` are filtered to ids that were actually retrieved.

**Why not use an LLM for every movement?**
1–25 s latency against a 16 ms frame. It would cost money per frame, and the game would stop working offline. Steering is a numeric problem that algorithms solve exactly.

**How do the three levels differ?**
See the table in AI_LOGIC.md:
- **Rookie:** no prediction, ignores history, at most one hunter, 12% wrong turns.
- **Street Smart:** 65% prediction, learned routes, escapes and dung habits, two hunters, Shivu ambushes.
- **Gully King:** full prediction, coordination, ambush by anyone, retreats, waits out your shield, sidesteps coconut users, presses when you lead and eases off when you struggle.

**How do you store player behaviour?**
In localStorage: `arw7-profile-<map>` for the learned profile and `arw-matchlog` for up to 30 match records. Both are anonymous aggregated numbers, and "Make the AI forget me" deletes both for every map.

**How do you protect API keys?**
The key is only in a Vercel environment variable, read by `api/ai.js`. GET returns only `enabled` and the model id. There is an origin check, an 8 KB body cap, and rate limits of 12 per minute and 200 per day per visitor and 2,000 per day site-wide. Git history was checked for keys.

**How do you test the AI?**
- 19 automated tests with a mock Anthropic server, covering the API, validation, wish limits and RAG retrieval.
- Scripted browser runs comparing Level 1 and Level 3 decisions and checking the coach and the memory reset.
- Real-device and human testing is still to do.

**Current limitations?**
- Memory is per device (no accounts).
- Retrieval is keyword-based.
- "Habit" prediction needs history on that map; otherwise it uses velocity.
- Rate limits are per server instance unless Upstash Redis is set.
- Live AI was off in production until the key is added.

**How would you scale it?**
- Accounts with server-side profiles.
- Upstash Redis for shared rate limits.
- Embeddings if the knowledge base grew to hundreds of records.
- Caching coach prompts.
- Moving opponent AI into a Web Worker for low-end phones.
