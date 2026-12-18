# Tuk Tuk Wars

A 3D auto rickshaw battle game set on the streets of Bengaluru. Six autos, three minutes, one arena: ram your rivals, grab power-ups and knock them out. The AI rivals learn how you drive, remember it between matches, and plan ambushes around your habits. Live AI features (RJ Anna's radio commentary, the AI Wish and the AI Coach) run through a small server function that calls the Claude API; without it the game uses built-in lines and plays exactly the same.

It runs in any modern browser and installs as an app on Android, iPhone, iPad and desktop.

## Features

- **Three Bengaluru maps**: Indiranagar Drift (easy), Silk Board Showdown (medium) and Chickpet Chaos (hard), each with its own roads, gullies, shortcuts, traffic, cows, police and festival decorations.
- **Five AI rivals** (Rowdy Ravi, Silent Shivu, Chai Chandra, Traffic Thimma, Meter Manju) with their own personalities, route planning, prediction, coordination ("boxing you in") and ambushes at the shortcuts you use.
- **Adaptive AI memory**: the rivals record how you escape after a hit, your favourite power-ups and shortcuts, how aggressive you are, and whether you attack from behind. It is saved per map in the browser and shown live in the "AI is learning you" panel.
- **Four power-ups**: Cow Dung Bomb (dropped behind you), Coconut Cannon (three shots forward), Traffic Police Shield (5 s of no damage) and Pothole (cracks open in the path of the nearest rival ahead, or behind you; autos that hit it jolt to a stop and lose 20 health).
- **AI Wish**: fill the meter, type any wish, and it becomes one of ten real in-game powers.
- **RJ Anna on 91.1 Gully FM**: radio commentary on knockouts, ambushes, lead changes and the clock.
- **AI Coach**: a scouting report after every match.
- **Garage and progression**: coins, skins, garlands, horns, achievements, three levels (Rookie, Street Smart, Gully King), leaderboard.
- **AI demo mode**: watch a match with the AI's decisions and memory on screen, and compare adaptive with non-adaptive rivals.
- **Controls**: keyboard on desktop; on-screen joystick, fire, drift and horn on touch screens, with a left-handed layout.
- Procedural art and synthesized audio: no image or sound files to download.

### Controls

| Action | Keyboard | Touch |
|---|---|---|
| Drive / steer | W A S D or arrow keys | Hold the joystick (left side) and slide |
| Drift | Shift | DRIFT button |
| Use power-up | Space | Big round button |
| Horn | H | Horn button |
| AI Wish | E (when the meter is full) | AI WISH button |
| Pause | P or Esc | Pause button |

## Tech stack

- Plain JavaScript (ES modules), HTML and CSS: no UI framework
- [three.js](https://threejs.org/) 0.170.0 for 3D rendering, loaded on demand
- [Vite](https://vite.dev/) 8 for the dev server and production build
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) (Workbox) for the service worker and offline cache
- Self-hosted fonts from [Fontsource](https://fontsource.org/): Baloo 2 and Noto Sans Kannada
- One [Vercel Function](https://vercel.com/docs/functions) (`api/ai.js`) using the [Anthropic TypeScript/JavaScript SDK](https://github.com/anthropics/anthropic-sdk-typescript)
- Node's built-in test runner and ESLint

## Project structure

```
tuk-tuk-wars/
├── api/
│   ├── ai.js                 Vercel Function: GET/POST /api/ai (the only server code)
│   └── _lib/
│       ├── tasks.js          the three AI tasks: input checks, prompts, output schemas
│       └── rate-limit.js     per-visitor and site-wide limits (memory or Upstash Redis)
├── public/
│   ├── manifest.webmanifest  PWA manifest (name, icons, full screen, landscape)
│   ├── favicon.ico
│   └── icons/                app icons, maskable icon, iOS splash screens, icon.svg source
├── src/
│   ├── main.js               entry: fonts, styles, then every module in the original order
│   ├── game/                 config, save data, state, streets, combat, match flow, analysis, main loop, boot
│   ├── ai/                   rival drivers, adaptive memory, the AI layer (RJ, Wish, Coach), API client
│   ├── physics/vehicle.js    auto rickshaw physics
│   ├── maps/                 map data, road geometry, navigation and path finding
│   ├── rendering/            three.js renderer, city builder, models, textures, camera, effects, map art
│   ├── audio/audio.js        synthesized engine, music, ambience and sound effects
│   ├── controls/input.js     keyboard, joystick and touch buttons
│   ├── ui/                   HUD and menus
│   ├── platform/pwa.js       service worker, install prompt, full screen, wake lock, background audio
│   └── styles/               game.css (original styles), mobile.css (safe areas, notices)
├── tests/api.test.js         server tests against a local mock of the Claude API
├── index.html
├── vite.config.js
├── vercel.json
├── eslint.config.js
├── .env.example
└── package.json
```

## Run it locally

You need [Node.js](https://nodejs.org/) 20.19 or newer (22 LTS or 24 recommended).

```bash
npm install
npm run dev
```

Open http://localhost:5173. To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the Network address it prints.

Other scripts:

| Command | What it does |
|---|---|
| `npm run build` | Production build into `dist/` (includes the service worker) |
| `npm run preview` | Serves `dist/` at http://localhost:4173 with the same security headers as Vercel |
| `npm test` | Runs the API tests (no key or network needed) |
| `npm run lint` | Checks the code with ESLint |

`npm run dev` and `npm run preview` also run `api/ai.js` locally, so live AI works on your machine once you add a key.

## Environment variables (live AI)

Live AI is optional. With no key the game is fully playable: RJ Anna, the AI Wish and the AI Coach use their built-in offline versions, and the rivals learn exactly the same way.

1. Get an API key at https://console.anthropic.com/settings/keys (a Claude Console account, separate from claude.ai).
2. For local use, copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. The `.gitignore` keeps `.env*` files out of Git (except the example).
3. On Vercel, add the same variables under **Project → Settings → Environment Variables**, then redeploy.

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | (empty = live AI off) | Claude API key, server only |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Model for the AI Coach |
| `ANTHROPIC_MODEL_FAST` | same as `ANTHROPIC_MODEL` | Model for RJ Anna and the AI Wish. `claude-haiku-5-5` is a much cheaper, faster option if you prefer it |
| `AI_RATE_LIMIT_PER_MIN` | `12` | AI requests per visitor per minute |
| `AI_RATE_LIMIT_PER_DAY` | `200` | AI requests per visitor per day |
| `AI_DAILY_LIMIT` | `2000` | AI requests for the whole site per day (protects your bill; `0` = no cap) |
| `AI_ALLOWED_ORIGINS` | (none) | Extra origins allowed to call `/api/ai`; the site's own domain is always allowed |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | (none) | Optional Redis so rate limits are shared across all function instances |

It's also a good idea to set a monthly spend limit for your key in the Claude Console.

### Driver voices (optional)

The rival drivers talk in Kannada and English. Without a voice key they talk in speech bubbles. See [docs/VOICE.md](docs/VOICE.md) for how it works.

| Variable | Default | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | (empty = no live voice) | Sarvam AI key (dashboard.sarvam.ai), server only. Also used by `npm run voices` |
| `SARVAM_MODEL` | `bulbul:v3` | Text-to-speech model |
| `SARVAM_SPEAKERS` | (built-in) | Change a driver's voice, e.g. `ravi=aditya,shivu=gokul` |
| `VOICE_RATE_LIMIT_PER_MIN` / `_PER_DAY` | `20` / `300` | Live voice calls per visitor |
| `VOICE_DAILY_LIMIT` | `3000` | Live voice calls for the whole site per day |

Record the voices once: `npm run voices:samples` (one sample per voice: listen first), then `npm run voices` (289 clips, about ₹30 of credit). Commit `public/voices/`.

## Upload to GitHub

From the project folder (replace `YOUR-USERNAME`):

```bash
git init -b main
```

```bash
git add .
```

```bash
git commit -m "Tuk Tuk Wars: Vite project with PWA and Vercel AI function"
```

Then either create the repository with the GitHub CLI (it creates `tuk-tuk-wars` and pushes in one step; use `--public` instead of `--private` if you want it public):

```bash
gh repo create tuk-tuk-wars --private --source=. --remote=origin --push
```

or create an empty repository named `tuk-tuk-wars` on https://github.com/new (no README, no .gitignore), then:

```bash
git remote add origin https://github.com/YOUR-USERNAME/tuk-tuk-wars.git
```

```bash
git push -u origin main
```

Check before pushing that `git status` does not list `.env.local` or any other file with a key in it.

## Deploy to Vercel

**From the dashboard (recommended)**

1. Go to https://vercel.com/new and import the `tuk-tuk-wars` repository.
2. Vercel reads `vercel.json`: framework **Vite**, install `npm ci`, build `npm run build`, output `dist`. Leave these as they are.
3. Optional: open **Environment Variables** and add `ANTHROPIC_API_KEY` (and any other variables from the table above).
4. Click **Deploy**. Your game is live at `https://<project>.vercel.app` over HTTPS.
5. Every push to `main` redeploys automatically; pull requests get preview URLs. After changing environment variables, redeploy (Deployments → ⋯ → Redeploy).

**From the command line**

```bash
npm install -g vercel
```

```bash
vercel
```

```bash
vercel env add ANTHROPIC_API_KEY production
```

```bash
vercel --prod
```

What `vercel.json` sets up:

- Static hosting of `dist/` plus the `api/ai.js` function (30 s maximum run time). Files in `api/_lib/` are helpers, not endpoints.
- Long-lived, immutable caching for hashed files in `/assets/`; `sw.js` and the manifest are always revalidated so updates reach players.
- Security headers on every response: a strict Content-Security-Policy (only the site's own scripts, fonts and API), `nosniff`, referrer policy, `SAMEORIGIN` framing and a Permissions-Policy.
- No rewrites are needed: the game is a single page, and the service worker serves it offline.

## Install on a phone or computer

- **Android (Chrome)**: open the site, tap **Install** on the notice (or ⋮ → **Install app**). It opens full screen in landscape.
- **iPhone / iPad (Safari)**: tap **Share** → **Add to Home Screen**. The game shows a one-time hint about this. Opened from the Home Screen it runs full screen with its own splash screen.
- **Desktop (Chrome, Edge)**: click the install icon in the address bar.

Once installed (or after one visit), the game works offline. When a new version is deployed, it downloads in the background and the game switches to it from the main menu, never during a match.

## How the AI works

**Rival AI (runs in the browser, no network).** Each rival drives with its own planner: path finding over the road grid, power-up runs, attacks, retreats and team plays such as boxing you in. A learner records your habits during every match (escape direction after a hit, favourite power-ups and shortcuts, aggression, rear attacks, trap use) and stores them per map in `localStorage`. On the next match the rivals use that memory: predicting your route, waiting in ambush at your favourite shortcut, blocking your usual escape. The higher the difficulty, the more they predict, coordinate and adapt. None of this needs an API key or a connection.

**Live AI (optional, through `/api/ai`).**

```
Browser (src/ai/llm-client.js)  --POST {task, ctx}-->  Vercel Function (api/ai.js)  -->  Claude API
       ^                                                    |
       +------------- {result} or error  <------------------+
```

- The browser never holds a key, a model name or a prompt. It sends a task name (`rj`, `wish` or `coach`) and a few match facts.
- The server checks every field (types, ranges, lengths, allowed event names), builds the prompt from a fixed template, and asks for structured JSON for the Wish (the effect must be one of the game's ten powers) and the Coach.
- Requests must come from the game's own origin, be JSON, and be under 8 KB. Each visitor and the whole site are rate-limited.
- Refusal fallbacks are on: if the model declines for policy reasons, the API retries on a fallback model in the same call (`fallbacks: "default"`). A remaining refusal or a cut-off answer returns no result.
- The game only checks once, at startup, whether live AI is available. During a match, AI requests run in the background with timeouts (8 s for RJ, 9 s for the Wish, 25 s for the Coach); the game never waits for them. Any failure (no key, offline, rate limited, timeout, server error) falls back to the built-in lines and rules, and repeated errors back off automatically.

## Changes from the Claude artifact

The game code was moved over unchanged, section by section, into ES modules. The only changes:

- **Updates**: a new version now downloads in the background and takes over by itself, also for players whose browsers held an older copy (they get it the next time they open the game). An open page switches to it only from the main menu, never in a match. Fixed the first-match tip that still mentioned the removed camera key, and the control descriptions now match the real controls.
- **Quick start card**: the first time a player presses Play, one short card explains the goal, the ? boxes, the four power-ups and the controls for their device (touch or keyboard), then "Let's go!" starts the match. It shows once per player; How to play opens it again, with "More details" for the full guide.
- **Power-ups**: cut from nine to four (Cow Dung Bomb, Coconut Cannon, Traffic Police Shield and the new Pothole). The Chai Addict and Horn Please achievements became Road Works (catch 10 autos in your potholes) and Untouchable (block 15 hits with the shield). AI Wishes are unchanged.
- **Realistic look**: a shader sky with sun glow and drifting clouds that blends into the haze, reflections of that sky on paint, glass and chrome, filmic colour grading (ACES), physically based materials (clear-coated paint, rubber, chrome, vinyl), grainy asphalt, window recesses, concrete sunshades and cornices on buildings, smooth leafy trees, and rebuilt autos with rounded bodies, real tyres and hubs, an arched canopy, mirrors, tail lights and a driver. On **High** graphics the sun casts real shadows; **Low** (the default on phones) skips shadows to stay smooth.
- **Fix**: AI demo mode no longer freezes when a rival's planned path gets shorter (a three.js buffer was being reused).
- **Camera**: only the behind view is left (like an endless runner). The inside (driver's seat) and high views were removed, along with the CAM button and the C key.
- **Name**: the game is now called Tuk Tuk Wars (it was Auto Rickshaw Wars in the artifact). Save data keeps its old internal keys, so progress and AI memory carry over.
- **AI transport**: `window.claude` and the in-artifact prompts were replaced by `/api/ai`; the prompts now live on the server (`api/_lib/tasks.js`) with the same wording.
- **Bug fix in live commentary**: in the artifact, RJ Anna's 7-second cooldown was set just before the request and then checked again inside it, so live commentary never ran. The second check was removed.
- **Module order**: one line that creates the 3D object pools (`W3.trafficMap` and the others) moved from the sync section to right after `W3` is defined, so it runs before it is needed under ES module loading.
- **Self-hosted dependencies**: three.js and the fonts come from npm instead of CDNs, so the game works offline and under a strict CSP.
- **Copy**: the AI panel text no longer says "Live AI needs permission"; it explains the server key instead.
- **Additions**: `mobile.css` (safe areas, no page bounce) and `platform/pwa.js` (service worker, install prompt, full screen, wake lock, background audio).

## Testing

- `npm test` runs 11 tests of the server function against a local mock of the Claude API: key handling, origin checks, content type, body size, input validation, prompt building, model and effort selection, structured outputs, refusals, error mapping and rate limits.
- `npm run lint` checks every module for undefined names and other errors.

## Regenerating icons

The icons and iOS splash screens were generated from `public/icons/icon.svg` with [@vite-pwa/assets-generator](https://vite-pwa-org.netlify.app/assets-generator/) (minimal-2023 preset, background `#25282B`). If you change the icon, regenerate them with that tool and replace the files in `public/icons/`.

## Known limitations

- **iPhone Safari** has no full-screen or orientation-lock API in a normal tab, and no vibration. Add the game to the Home Screen for full-screen play.
- **Saved data lives in the browser** (`localStorage`): progress and AI memory are per device and per browser, and are lost if site data is cleared. Safari may clear data for sites not opened for 7 days unless the game is added to the Home Screen. The game asks the browser for persistent storage where supported.
- **Rate limits without Redis** are kept in each function instance's memory: they stop bursts, but separate instances count separately and a cold start resets them. Add Upstash Redis for strict limits.
- **Live AI costs money** per request on your Anthropic account. The defaults use Claude Opus 5.5; the AI Coach can take 10–20 seconds on it.
- **Framing**: the CSP only allows the site to be embedded by itself. To embed it elsewhere (for example on itch.io), change `frame-ancestors` and `X-Frame-Options` in `vercel.json`.
- **Debug hooks** from the original game (`window.__G`, `__step`, `__setLevel` and others) are still present, so a player can change their own game state from the browser console. They do not affect other players or the server.
- **`npm audit`** reports 4 moderate issues in `glob`/`minimatch`, pulled in by `workbox-build` at build time only. They are not shipped to players; the suggested fix would downgrade the PWA plugin.
- three.js is about 173 kB gzipped and is downloaded on the first visit (then cached).
