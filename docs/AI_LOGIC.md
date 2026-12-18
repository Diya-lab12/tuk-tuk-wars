# Tuk Tuk Wars: AI Logic and the Reasons Behind It

Tuk Tuk Wars is a mobile auto-rickshaw battle game on Bengaluru streets. You fight five AI rival autos, and the most knockouts in 3 minutes wins. Every AI decision below follows one rule: **use the cheapest AI that does the job well, and never let the game wait for it.**

## 1. Two kinds of AI, split by the job

| Job | AI used | Why this one |
|---|---|---|
| Driving, fighting and teamwork, 60 times a second | Algorithms in the browser: utility scoring, a state machine, A\* paths, a director | Needs millisecond answers, must work offline and costs nothing. A language model is far too slow for steering |
| Learning the player | A behaviour profile: counts, a heat map and a zone-to-zone (Markov) model, per map | Learns from a single match and can be explained. A trained neural network would need thousands of games we don't have |
| Coaching, wishes, commentary, driver lines | Claude (`claude-opus-5-5`) through our own server | These are language problems: summarising, interpreting free text, writing in character |
| Driver voices | Sarvam AI Bulbul v3, Kannada (`kn-IN`) | Native Kannada plus Indian-accented English from one voice, at about ₹3 per 1,000 characters. ElevenLabs was the alternative, but its voices are mostly Western |

## 2. Opponent AI decisions (`src/ai/drivers.js`)

- **Rivals only know what they could see or hear:** open-road sight lines and engines within 16 m. *Why:* rivals that always know where you are feel like cheaters, so ambushes have to be earned.
- **Same physics as the player.** No speed boosts and no teleporting. *Why:* a fair loss teaches you something; an unfair one makes you quit.
- **Utility scores pick the goal** (hunt, grab a box, contest your favourite box, retreat), and a **state machine** carries it out. *Why:* utility scores weigh many things at once, and states make each rival's behaviour readable in the demo panel.
- **A director hands out team roles** every 0.6 s: chaser, interceptor at your predicted spot, blocker of your usual escape side, ambusher at your favourite shortcut. *Why:* five lone hunters just pile up behind you; roles make them feel like a gang.
- **Five personalities with different weights:** Rowdy Ravi rams, Silent Shivu ambushes shortcuts, Chai Chandra hits and runs, Traffic Thimma drops traps, Meter Manju plays safe. *Why:* players should recognise rivals by how they drive, not only by colour.
- **Levels change the logic, not just the speed:**

| | Rookie | Street Smart | Gully King |
|---|---|---|---|
| Predicts you | no | 65% of the time | always |
| Uses your history | barely | routes, escapes, rear attacks | everything, plus counters |
| Team play | never | sometimes, at most 2 hunters | always possible |
| Shortcut ambush | no | Shivu, after 3 uses | anyone, after 2 |
| Retreats when hurt / adapts to your score | no | no | yes |

*Why:* "harder" should mean "smarter". Faster enemies just feel unfair.

## 3. Learning the player (`src/ai/memory.js`)

The game records an 8×8 heat map, zone transitions, routes, shortcuts, power-ups, which way you escape after a hit, rear attacks, how close you fight, and where you die. It stores these per map and fades them ×0.8 each match.

- *Why per map:* habits on Silk Board don't predict Chickpet.
- *Why fade:* if you change your style, the AI should notice within a couple of matches.
- *Why the honest label:* this is a behaviour profile with decision weights, not machine learning, and the demo says so.

## 4. Language AI decisions (`api/ai.js`, `api/_lib/tasks.js`)

- **The key lives only on the server.** The browser sends a task name and checked numbers, never a prompt. *Why:* a prompt sent from the browser could be rewritten by anyone, and a key in the browser could be stolen.
- **Structured JSON output, checked again by our code.** *Why:* a model can still return something odd. For example, a wish is mapped to one of 11 approved effects, and its strength and duration are clamped twice.
- **Effort and cost.** Commentary and driver lines use low effort, the coach medium. A rate limit applies per visitor and per site per day. *Why:* short lines need speed; the coach reasons over history; a public game must not run up a bill.
- **Everything has an offline version.** A rule-based coach, keyword wishes, written commentary, and a 289-line dialogue library. *Why:* the game must be fully playable with no key, no network or a failing API, and it is labelled honestly as **OFFLINE COACH** or **LIVE AI**.
- **No invented facts.** Prompts allow only facts the game sent. Driver lines containing a number the game never sent are thrown away. The coach can only cite record ids it was actually given.

## 5. RAG for the coach (`src/ai/rag.js`)

1. The **sources** are 29 knowledge records written from the real game code, plus the player's last 30 matches.
2. This match's problems become a search query, e.g. "no knockouts", "knocked out on Hosur Road".
3. **BM25 keyword retrieval** ranks the records, boosting same-map and recent matches. It keeps 4 rules and 3 past matches.
4. The server swaps record ids for its own copy of the text and asks for a report that cites its sources.

*Why BM25 and not embeddings:* for about 60 short records it's instant, free, works offline, and every score can be shown in the developer view. A vector database would add cost and hide its reasoning.

## 6. Talking drivers (`src/audio/`)

- **Lines are triggered by real events and real AI decisions.** When Shivu says "Same shortcut again?", the director has really sent him there. *Why:* random taunts are noise; true ones show the AI thinking.
- **Recorded clips for common events; the LLM only for big moments** (at most 5 a match), and lines arriving late are dropped. *Why:* live speech is slow and costs money; a late line is worse than none.
- **A dialogue manager** handles priority, cooldowns, one voice at a time and ducking under RJ Anna. *Why:* five chatty rivals quickly become a wall of sound.
- **The engine sound was chosen by ear.** The first synthesised version "sounded like farting". We built a test page with three options, and the player picked the raspy two-stroke one. *Why:* a sound can't be judged from numbers.

## 7. Player data

Login is just a name, asked when the game is first opened, with no password or email. The name, progress, match history and AI memory stay in the player's own browser, and the AI is never sent the name. **Settings → Your data** lists every stored item, downloads it all as a file with an anonymous tester code, and "Make the AI forget me" erases it. *Why:* the game works without collecting names or emails, so it doesn't collect them.

## 8. Testing and honest limits

- **Automated:** 43 tests pass. They use mock AI and voice providers and cover key safety, input checks, rate limits, retrieval, wish limits, driver-line validation and dialogue rules.
- **Scripted browser runs:** Level 3 rivals hunted the player 7× more often than Level 1 rivals and made 99 interception plans versus none. Bubbles, settings and data reset worked.
- **Not yet verified:** live Claude and Sarvam calls in production (no keys set), physical phones, and human playtesting. That is documented separately and will not be invented.
