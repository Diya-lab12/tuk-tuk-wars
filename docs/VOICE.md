# Tuk Tuk Wars: Talking Auto Drivers and Voice AI

The five rival autos now talk in a Bengaluru mix of Kannada and English. Every line is triggered by something that really happened in the match: a hit, an ambush the AI director planned, a fact the learner worked out about you. Voices are optional. Without them the drivers still talk in speech bubbles.

## The drivers

| Driver | Personality | Plays like | Voice (Sarvam Bulbul v3 speaker, pace, pitch) |
|---|---|---|---|
| Rowdy Ravi | Loud, aggressive, short-tempered | Rams hard, hunts the leader | `rohan`, fast, slightly high |
| Meter Manju | Sarcastic, money-minded, smug | Careful, shields up, picks fights he can win | `ratan`, normal, slightly low |
| Silent Shivu | Calm, mysterious, few words | Learns your shortcuts and waits there | `gokul`, slow, low |
| Traffic Thimma | Panicky, dramatic, complains | Drops dung and potholes, blocks roads | `vijay`, fast, normal |
| Chai Chandra | Cheerful, friendly, playful | Hit and run, loves power-ups | `anand`, normal, slightly high |
| RJ Anna | Radio jockey (not a driver) | Commentary | `shubh` |

The speaker genders and accents were chosen from Sarvam's documentation, which lists names but not voice descriptions. **Nobody has listened to them yet.** Generate the samples and listen before you approve them (see "Recording the voices"). Any driver's speaker can be changed without code through `SARVAM_SPEAKERS`.

## Provider evaluation

| | Sarvam AI, Bulbul v3 (chosen) | ElevenLabs, Eleven v3 |
|---|---|---|
| Kannada | Yes (`kn-IN`), built for Indian languages | Yes on Eleven v3 and v4. **Not** on Multilingual v2 or Flash v2.5 |
| Kannada + English in one line | Supported; the same voice reads both with an Indian accent | Supported, but the accent of English depends on the voice |
| Indian stock voices | 37 speakers on v3, plus 4 Kannada personas on v4-flash | Large library; Indian voices exist but must be searched for |
| Price | About ₹3 per 1,000 characters on v3 (₹2 on v4-flash), plus ₹100 free credit on sign-up | Credit plans; v3 costs more per character |
| Voice cloning needed? | No, stock voices only | No (we would not clone anyway) |

**Why Sarvam:** the brief asks for Bengaluru auto drivers, not American or British voices. Sarvam's voices are Indian, it reads Kannada script natively, and the whole game's dialogue library (289 short clips, about 10,000 characters) costs about ₹30 to record once. ElevenLabs v3 is the documented fallback: swapping it in means changing `api/_lib/voices.js` and the generator script only.

**What is not decided by me:** whether the voices sound right. That needs a person who speaks Kannada to listen.

Sources: Sarvam text-to-speech API reference (docs.sarvam.ai/api-reference-docs/text-to-speech/convert), Bulbul models page (docs.sarvam.ai/api/models/bulbul), Sarvam pricing (docs.sarvam.ai/api/getting-started/pricing), ElevenLabs language support (elevenlabs.io/docs/help-center/other/what-languages-do-you-support).

## How a line gets said

```mermaid
flowchart LR
  Ev[Game event<br>hit, KO, ambush, pickup, cow…] --> Talk[audio/talk.js<br>who saw it? near you?]
  Dir[AI director role<br>ambush / intercept / block] --> Talk
  Learn[Learner fact<br>your escape side, item, shortcut] --> Talk
  Talk -->|most lines| Lib[Dialogue library<br>audio/lines.js, 20 events × 5 drivers]
  Talk -->|special moments, max 5 a match| LLM[/api/ai task "line"<br>persona + real match state + 2 past matches/]
  LLM -->|invalid / slow / off| Lib
  Lib --> Mgr[Dialogue manager<br>audio/dialogue.js<br>priority, cooldowns, queue, one voice]
  LLM --> Mgr
  Mgr --> Voice[audio/voice.js]
  Voice -->|recorded clip exists| Clip[/voices/driver/id.mp3/]
  Voice -->|live line| TTS[/api/voice → Sarvam/]
  Voice -->|nothing available| Text[Speech bubble only]
  Clip --> Out[Spatial playback<br>distance volume, stereo pan, music ducking]
  TTS --> Out
```

**Hybrid audio.**

- Frequent lines are pre-recorded clips (`public/voices/`), made once by `npm run voices`. They load lazily and are cached by the service worker. Nothing is downloaded until a line is needed.
- Live AI lines are rare: at most 5 a match, 15 s apart, only for big moments (ambush, caught at a shortcut, learned facts, the end of a match).
- A live line is voiced through `/api/voice`. The game waits at most about 9 s in total. If it is late, the line is dropped rather than played out of context.
- If there is no voice, the bubble still shows. Nothing ever blocks the game loop, and nothing is called per frame.

**Dialogue manager rules** (tested in `tests/dialogue.test.js`):

- Priority 1 (chatter) only starts into silence. Priority 2 is reactions, 3 is plans, ambushes and knockouts, 4 is the match result.
- One voice at a time, with a 1.6 s gap between lines.
- Cooldowns:
  - each driver: 7 s;
  - the same event: 5 s;
  - after a conversation: 6 s of quiet.
- The queue holds at most 4 lines. The least important line is evicted first. Reactions older than 2.5 s are dropped.
- A priority-4 line interrupts a minor one. While RJ Anna talks, only priority 3+ lines start, and music ducks under voices.
- Lines are picked least-recently-used, so the same line does not come back soon.
- Pause, restart and exit stop everything.

**Conversations** happen only when the director really coordinates:

- a box-in (chaser + interceptor + blocker);
- an ambush with a second hunter;
- an intercept;
- one rival knocking out another near you;
- occasional banter between two calm rivals driving near each other.

## The live line prompt (task `line` in `api/_lib/tasks.js`)

The browser sends only:

- the driver id and the event;
- the strategy (one of 10 fixed strings);
- the map, level, rank, kills, HP and lives;
- the place name;
- up to 3 learned facts, the last 3 lines and 2 retrieved past-match records (RAG, from `ai/rag.js`).

The server builds the prompt from the driver's persona brief and example lines, and asks for:

> One line, 1–4 seconds, about 40% Kannada and 60% Bengaluru English… `text` in Latin letters for the subtitle, `tts` the same line with the Kannada words in Kannada script… Never invent facts: only mention what is in MATCH STATE, FACTS or PAST MATCHES.

Structured output: `driver, text, tts, language, tone, event, priority, cooldown`.

**Validation** (`parse`) throws the answer away when:

- the driver or event differs from the request;
- a line is too long;
- it uses a script other than Latin or Kannada;
- it contains a number the game never sent.

Priority and cooldown are clamped. On any failure the library line plays instead, and the developer view counts it as a fallback.

## Diagnostics

Settings → Developer view shows:

- whether live voice is on, the provider and the model;
- the number of recorded clips;
- lines played as recorded clip, live voice or text only;
- the last voice error;
- the last 14 lines with their source (template or live AI), their audio (clip, live or text only) and what triggered them, e.g. "director: ambush role at Park Back Gate (you used it 4 times)".

The AI demo panel shows the last three lines with the same detail.

## Recording the voices (needs your Sarvam key)

1. Create an account at dashboard.sarvam.ai and make an API key. New accounts get ₹100 free credit.
2. Put it in `.env.local` (never commit it): `SARVAM_API_KEY=...`
3. Run `npm run voices:samples`. This writes one sample per voice to `public/voices/samples/`. **Listen to all six.** If a voice is wrong, set e.g. `SARVAM_SPEAKERS=ravi=aditya` and run it again.
4. When they sound right, run `npm run voices`. This writes 289 clips and `public/voices/manifest.json`, at about ₹30 of credit (10,000 characters at ₹3 per 1,000, before GST). Commit the mp3s and the manifest; they are not secret.
5. For live voices in production, add `SARVAM_API_KEY` to Vercel's environment variables. Optional settings: `SARVAM_MODEL`, `SARVAM_SPEAKERS`, `VOICE_RATE_LIMIT_PER_MIN` (20), `VOICE_RATE_LIMIT_PER_DAY` (300), `VOICE_DAILY_LIMIT` (3000 a day for the whole site).

## Security

- The Sarvam key is only read by `api/voice.js` and the generator script, both server-side. GET `/api/voice` reports only enabled, provider and model.
- `/api/voice` accepts:
  - only the 6 voice ids;
  - text of 160 characters or less, in Latin or Kannada script only;
  - requests from the game's own origin.
- It has its own rate limit and a 120-entry cache, and it logs only error categories (never the text or the key).

## Test results (what was actually run on 18 Dec 2026)

**Automated tests: 43 of 43 pass (`npm test`).**

- 12 dialogue tests: manager rules, library completeness, Kannada script in voice text, unique clip ids.
- 9 `/api/voice` tests against a local mock of Sarvam:
  - the key is sent only in the `api-subscription-key` header;
  - `kn-IN` and the right speaker are used;
  - cache, validation, origin check;
  - error mapping for 401, 402, 429, 400 and 500, plus timeout;
  - rate limit.
- 3 live-line tests against a mock of the Anthropic API: prompt contents, clamping, and rejection of wrong driver, wrong event, invented numbers, Hindi script and over-long lines.
- Lint and production build pass.

**Browser (scripted, desktop preview, no voice key, live AI off):**

- In a 30 s match, rivals spoke lines tied to real events: a power-up used near the player, a ? box grab, a learned favourite item, a hunting state, a hit. Each was logged with its trigger.
- Bubbles appeared over the right auto.
- The voice lab reported "no voice available, text only".
- Volume and subtitle settings persisted across a reload.
- Pause and restart cleared all bubbles and the queue.
- No console errors.
- The 844×390 phone-landscape emulation kept the bubbles readable.

**Not tested:**

- No voice has been generated or heard, so voice quality, Kannada pronunciation, the speaker choices and the 40/60 language mix in speech are **unverified**.
- The live LLM line has not run against the real API (no `ANTHROPIC_API_KEY` here).
- Stereo panning direction has not been checked by ear.
- Nothing has been tried on a physical phone, including iOS autoplay and silent-switch behaviour.

## Known limitations

- The Kannada in the library was written by an AI, not a native speaker. Have a Kannada speaker read `src/audio/lines.js` before the viva.
- Romanised Kannada in subtitles (e.g. "Nange gothu") is how Bengaluru people text, but spelling varies.
- There is no chai-boost power-up in the game, so Chai Chandra's chai lines play on his power-up events.
- Live voice adds latency (Sarvam typically answers in about 1 s, but this is not measured here). Lines that arrive late are dropped on purpose.
