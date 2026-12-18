# Tuk Tuk Wars: Technical Architecture

The game is a Vite PWA (three.js) deployed on Vercel, with one serverless function, `api/ai.js`. The design is hybrid:

- **Local algorithms** make every real-time decision.
- **Claude** handles language and strategy tasks, and only ever outside the game loop.

```mermaid
flowchart LR
  subgraph Browser["Browser (src/)"]
    Input[Touch / keyboard input<br>game/loop.js] --> Engine[Game engine<br>physics, combat, match flow]
    Engine --> Tracker[Behaviour tracker<br>ai/memory.js learner.observe]
    Tracker --> Memory[(Persistent memory<br>localStorage: profile per map<br>+ match history, max 30)]
    Memory --> Brain[Real-time AI decision engine<br>ai/drivers.js: perceive → utility → FSM<br>director roles → A* → same physics]
    Brain --> Engine
    Engine --> Out[Rendering + HUD<br>rendering/, ui/]
    Memory --> RAG[Retrieval engine<br>ai/rag.js BM25 + metadata]
    KB[(Knowledge base<br>ai/knowledge.js, 29 records)] --> RAG
    RAG --> Client[LLM client<br>ai/llm-client.js<br>timeouts, back-off, status]
    Client -->|no key / error / offline| Fallback[Built-in fallback<br>offline coach, keyword wish, template RJ]
    Fallback --> Out
    Engine --> Talk[Talking drivers<br>audio/talk.js + dialogue.js<br>events, director roles, learned facts]
    Talk --> Voice[audio/voice.js<br>recorded clip, live voice or text only<br>spatial playback]
    Voice --> Out
  end
  Client -->|task name + validated facts + record ids| API
  subgraph Vercel["Vercel Function"]
    API[api/ai.js<br>origin check, size cap, rate limit] --> Tasks[api/_lib/tasks.js<br>validate input, server copy of KB,<br>fixed prompt templates]
    Tasks --> LLM[Anthropic Messages API<br>claude-opus-5-5, structured JSON]
    LLM --> Valid[Response validation<br>schema, whitelist, clamps, source-id filter]
    VAPI[api/voice.js<br>voice whitelist, text check, cache, rate limit] --> Sarvam[Sarvam AI Bulbul v3<br>kn-IN text-to-speech]
  end
  Valid --> Client
  Voice -->|live line only| VAPI
  Sarvam --> Voice
  Client --> Out
```

## Components and where to find them

| Component | Files | Key functions |
|---|---|---|
| Frontend shell, screens, HUD | `index.html`, `src/ui/menus.js`, `src/ui/hud.js`, `src/styles/*.css` | `toMenu`, `renderLevelCards`, `renderSettings`, `updateHUD`, `demoPanel` |
| Game engine | `src/game/loop.js`, `match.js`, `combat.js`, `physics/vehicle.js` | `update`, `newMatch`, `endMatch`, `damage`, `eliminate`, `useItem` |
| Tutorial | `src/game/tutorial.js` | `startTutorial`, `tutorialTick` |
| Real-time opponent AI | `src/ai/drivers.js`, `src/maps/navigation.js` | `perceive`, `aiThink` (utility), `aiDrive` (FSM + steering), `director` (roles), `tacticFor` (Gully King), `aiItems`, `astar` |
| Difficulty settings | `src/game/config.js` | `LEVELS` (think, predict, coord, aim, adapt, retreat, sight…) |
| Behaviour tracker and memory | `src/ai/memory.js`, `src/game/save.js` | `learner.observe`, `predict` (zone Markov), `escapeBias`, `shortcutGuess`, `fadeProfile`, `resetAllMemory`, `logMatch` |
| Knowledge base | `src/ai/knowledge.js` | `KNOWLEDGE`, `KNOWLEDGE_BY_ID` |
| Retrieval engine (RAG) | `src/ai/rag.js` | `buildQuery`, `retrieve` (BM25), `recordText`, `trend` |
| AI layer (coach, wish, RJ, taunts) | `src/ai/ai-layer.js` | `aiCoach`, `matchRecord`, `offlineCoach`, `renderWork`, `submitWish`, `applyWish`, `aiEvent`, `taunts` |
| Wish whitelist and limits | `src/ai/wish-effects.js` | `WISH_FX`, `WISH_LIMITS`, `blockedWish`, `clampWish` |
| LLM client and status | `src/ai/llm-client.js` | `probeAI`, `requestAI`, `aiStatus` |
| Backend API | `api/ai.js` | `GET` (enabled + model id), `POST` |
| Prompts and validation | `api/_lib/tasks.js` | `TASKS.rj / wish / coach / line` (`validate`, `prompt`, `parse`), `coachContext` |
| Talking drivers | `src/audio/lines.js`, `dialogue.js`, `talk.js` | `LINES`, `createManager` (priority, cooldowns, queue), `talk`, `talkLive`, `convo`, `tickTalk` |
| Voices | `src/audio/voice.js`, `api/voice.js`, `api/_lib/voices.js`, `scripts/generate-voices.mjs` | `bufferFor`, `playBuffer`, `spatial`, `sarvamSpeak`, `VOICES`. See VOICE.md |
| Rate limiting | `api/_lib/rate-limit.js` | `checkRateLimit` (per visitor per minute and per day, site per day; Upstash Redis optional) |

## Why hybrid

| | Local algorithms (opponents) | LLM (coach, wish, commentary) |
|---|---|---|
| Speed | runs every frame (~16 ms budget); decisions every 0.55–1.4 s, re-plans every 0.35–1.0 s | 1–25 s, so it never runs inside the game loop |
| Reliability | works offline | can fail, so every task has a built-in fallback |
| Cost | free | metered, so it's rate-limited and called only on big moments |
| Fit | numeric, spatial decisions | language, explanation, free-text interpretation |

## Data flow for one coach report

1. `endMatch` calls `aiCoach`, which runs `matchRecord`. The record is stored with `logMatch`.
2. `buildQuery` runs, then `retrieve` over the knowledge base and earlier matches, then `trend`.
3. If live AI is available, `requestAI("coach")` sends the stats, the knowledge ids and the numeric records.
4. The server validates them, swaps in its own knowledge text and renders the records. It builds the prompt, gets the JSON answer, validates it and filters `sources`.
5. The browser escapes each field and renders it. The developer view shows every step.
6. If live AI isn't available, `offlineCoach` builds the report from the same retrieved records.

## Security notes

- The key exists only in Vercel environment variables (`ANTHROPIC_API_KEY`). Git history was scanned for `sk-ant` and nothing was found.
- The browser never sends a prompt. Fields are type-checked, length-capped and stripped of markup.
- Requests from other origins are refused, and bodies are limited to 8 KB.
- Model output is parsed against a schema. Effects come from a whitelist with clamped numbers. Text is escaped before it's rendered, and no model output is ever executed.
- The browser stores no personal data: only anonymous aggregated gameplay numbers, at most 30 match records.
