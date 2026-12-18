# Hackathon Compliance Report

Test-result codes used in the table below:

- **A**: automated test (`npm test`)
- **B**: browser emulation with scripted input, run by Claude Code in the desktop app's browser on 18 Dec 2026 (1280×720 desktop, 740×360 touch-emulated phone)
- **H**: human or physical-device testing. None is recorded here.

## Initial audit (before this upgrade, 18 Dec 2026)

**Already working:**
- Gameplay loop, 5 lives, KO scoring, timer, three levels with unlock, power-ups, garage and skins, achievements, records
- Tutorial and title screen
- Opponent AI: perception, utility, state machine, A\*, director roles, Markov prediction
- Persistent per-map profile
- AI Wish with a whitelist of 10 effects
- RJ Anna with templates and live lines
- Serverless API with validation and rate limits
- 11 automated tests

**Gaps found:**
- No RAG: the coach used only the current match's stats.
- The coach report was a short 4-field note.
- Wish results had no strength, duration, valid flag or hard caps.
- "Make the AI forget me" **only reset the current map** (bug).
- No live-AI status, error categories or latency.
- Demo mode didn't explain *why* a rival made a decision and had no heat map.
- The levels lacked explicit Rookie mistakes, performance-based adaptation and power-up counters.
- Production `GET /api/ai` returned `{"enabled":false}`: **no API key is configured on Vercel**, so all LLM features run on fallbacks in production.

## Requirement mapping

| Requirement | Status | Source file | Function / component | Evidence | Test | Limitations |
|---|---|---|---|---|---|---|
| Clear concept and storyline | Implemented and tested | `index.html`, `src/ui/menus.js` | Title screen pitch, The AI screen | Title: "Ram rivals. Grab ? boxes. Most knockouts wins." | B | Storyline is light: a Bengaluru street battle |
| Clear player objective | Implemented and tested | `src/game/tutorial.js`, `src/ui/hud.js` | `startTutorial`, `showGoal` | Interactive tutorial; objective banner at GO | B | Human comprehension not measured |
| Human vs AI gameplay | Implemented and tested | `src/ai/drivers.js` | `aiDrive`, `director` | 5 AI rivals vs the player | B | — |
| 3 progressively harder levels | Implemented and tested | `src/game/config.js`, `drivers.js` | `LEVELS`, `tacticFor`, `aiThink` | L1 vs L3 sampling: hunting the player 32 vs 222 samples, intercept plans 0 vs 99, mistakes only on L1 | B | Each level uses a different map, so learned history is per map |
| Lives system | Implemented and tested | `src/game/combat.js` | `eliminate` (`G.lives--`), `endMatch('lives')` | HUD lives bar; "Out of lives!" result | B (earlier sessions) | — |
| Scoring system | Implemented and tested | `combat.js`, `match.js` | KO count, `rankKarts`, stars, coins | KO pill in HUD; results table | B | — |
| Win and lose conditions | Implemented and tested | `src/game/match.js` | `endMatch` | Win = top N + at least 1 KO; lose = out of lives or rank | B | — |
| Restart and replay | Implemented and tested | `menus.js` | `pRestart`, `resRetry`, `resNext` | Played 4 matches in a row without reloading | B | Listener and loop duplication not profiled with tools |
| Mobile and touch controls | Implemented, not fully tested | `src/styles/*.css`, input code | Joystick, fire and drift pads, safe areas | 740×360 emulated touch tutorial | B | **H needed**: real phones, multitouch |
| Welcome screen with rules and controls | Implemented and tested | `index.html`, `tutorial.js` | Title, How to play, Guide | Tutorial steps adapt to touch or keyboard | B | — |
| Meaningful AI integration | Implemented and tested | `drivers.js`, `memory.js`, `ai-layer.js` | Opponent AI, learning, coach, wish | See AI_LOGIC.md | A + B | Live LLM is off in production until the key is set |
| Opponents observe player behaviour | Implemented and tested | `src/ai/memory.js` | `learner.observe`, `onHit` | Heat, routes, escapes, items, shortcuts, closeness, deaths | B | Health and lives are used only for targeting weak autos, not stored long-term |
| Predict, intercept, ambush, retreat, coordinate | Implemented and tested | `drivers.js`, `memory.js` | `predict`, `director`, `shortcutGuess`, retreat option | Intercept plans observed on L3 | B | Ambush needs repeated shortcut use first |
| Persistent behaviour memory and reset | Implemented and tested | `src/game/save.js` | `fadeProfile`, `logMatch`, `resetAllMemory` | Reset removed every map's profile and history (bug fixed) | B | Per device; no accounts |
| Genuine RAG | Implemented and tested | `src/ai/rag.js`, `knowledge.js`, `api/_lib/tasks.js` | `buildQuery`, `retrieve`, `coachContext` | Developer view shows query, ids, scores and context | A + B | **Live generation not yet run in production** (no key); offline path tested |
| RAG transparency view | Implemented and tested | `ai-layer.js` | `renderWork` | Results → "AI workings (developer view)" | B | Visible only with Settings → Developer view on |
| Personalised AI Coach | Implemented and tested (offline); live requires manual verification | `ai-layer.js`, `tasks.js` | `aiCoach`, `offlineCoach`, `TASKS.coach` | Summary, strength, weakness, repeated mistakes, rivals, tips, trend, sources | A (mock) + B (offline) | Live tone and quality not checked with a real key |
| AI Wish validated | Implemented, not fully tested | `wish-effects.js`, `ai-layer.js`, `tasks.js` | `blockedWish`, `clampWish`, `applyWish` | 11 whitelisted effects, strength 1–3, duration caps, refusal | A | Not exercised in the browser this session |
| RJ Anna commentary | Implemented and tested | `ai-layer.js`, `tasks.js` | `aiEvent`, `rjShow` | Template line on every event; live lines on big events with a 7 s cooldown | A + B | Live lines need the key; there is no text-to-speech |
| API key security, validation, timeouts, rate limit | Implemented and tested | `api/ai.js`, `rate-limit.js`, `llm-client.js` | `POST`, `checkRateLimit`, `requestAI` | Tests for missing key, bad key → 503, timeout → 504, 429, origin, size | A | Without Redis, limits are counted per instance |
| AI status indicator | Implemented and tested | `llm-client.js`, `menus.js` | `aiStatus`, Settings → Developer view | Showed "off, fallback mode active", model, last error | B | — |
| AI demo mode | Implemented and tested | `hud.js`, `camera.js`, `menus.js` | `demoPanel`, minimap heat map, prediction ring | Decision reasons from real utility variables | B | — |
| Talking auto drivers (5 personalities, Kannada + English) | Implemented and tested (text); voices not generated | `src/audio/lines.js`, `talk.js`, `dialogue.js` | `talk`, `talkLive`, `convo`, `createManager` | Lines tied to real events and director roles, logged with their trigger in the developer view | A (12 tests) + B | Kannada written by AI: needs native-speaker review |
| Voice AI (Sarvam TTS, hybrid clips + live) | Implemented, not fully tested | `api/voice.js`, `src/audio/voice.js`, `scripts/generate-voices.mjs` | `POST`, `bufferFor`, `spatial` | Endpoint tested against a mock provider; no real voice generated yet (no key) | A (9 tests) | Voice quality, pronunciation and phone audio unverified |
| Production build | Implemented and tested | `vite.config.js`, `vercel.json` | `npm run build` | Build OK; `api/ai.js` deployed as a function (GET answers in production) | A | — |
| Optional: timer, coins, power-ups, skins, achievements, leaderboard (records), garage | Implemented | various | — | Preserved | B | The leaderboard is local only |

## Submission checklist (needs your action)

- [ ] **Set `ANTHROPIC_API_KEY` on Vercel** and redeploy. Check that `https://tuk-tuk-wars.vercel.app/api/ai` shows `"enabled":true`.
- [ ] Merge branch `ai-hackathon-upgrade` into `main` (this triggers the production deploy).
- [ ] Play all 3 levels on a real phone. Note any issues.
- [ ] Peer testing: [names, dates, what they found]. Nothing is recorded yet.
- [ ] Mesa faculty testing: [ ]
- [ ] Loom walkthrough (follow VIVA_PREPARATION.md): [link]
- [ ] Screenshots: title, tutorial, demo mode, coach with developer view, settings AI status
- [ ] Final documents: AI_LOGIC.md (max 2 pages), REFLECTION (your own words, 1 page)
- [ ] GitHub repo link and Nexus submission before 18 Dec 2026, 11:59 PM IST
