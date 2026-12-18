# Loom Walkthrough Script: The AI Agents in Tuk Tuk Wars (about 5 minutes)

**Before recording:**
- Play 3–4 matches on Level 1 so the AI has history to show.
- Turn on Settings → Developer view.
- Close other tabs and turn your volume up.

## 0:00 Intro (20 s)
*Show the title screen.*
"This is Tuk Tuk Wars, an auto-rickshaw battle game on Bengaluru streets. You fight five AI autos, and the most knockouts in 3 minutes wins. I'll show the AI agents inside it: the rival drivers, the director that coordinates them, the memory that learns you, the AI coach, AI Wish, RJ Anna, and the talking drivers."

## 0:20 The five rival drivers (40 s)
*Open How to play, or the rivals list.*
"Each rival is its own agent with a personality: Rowdy Ravi rams, Silent Shivu ambushes your shortcuts, Chai Chandra hits and runs, Traffic Thimma drops traps, and Meter Manju plays safe. Each one sees only what's on open road or what it can hear nearby, uses the same physics as me, and picks a goal by scoring options: hunt, grab a box, or retreat."

## 1:00 Watch them think: demo mode (60 s)
*The AI → Watch the AI demo → Start. Point at things on screen.*
"Demo mode shows their decisions live. The label over each auto is its current state. This panel gives the reason, for example 'hunting you, 12 m away, knocked me out last time'. The red ring is where they predict I'm going, and these labels are team roles from the director: one chases, one intercepts, one blocks my usual escape side."

## 2:00 It learns me (40 s)
*Settings → Your data, then back to a match.*
"Every match it records where I drive, my shortcuts, my favourite power-up and which way I escape after a hit, per map, with old habits fading. On Street Smart, Shivu learns my favourite shortcut and waits at the exit. That's not scripted; it comes from my own data."

## 2:40 Levels are smarter, not faster (20 s)
*Show the level cards.*
"Rookie never predicts or teams up. Gully King always predicts, coordinates, retreats when hurt, and presses harder when I'm winning."

## 3:00 The talking drivers (30 s)
*Play until a bubble appears.*
"The drivers talk in Kannada and English, but only about real events. If Shivu says 'Same shortcut again?', the director really sent him there. The developer view shows why each line was said."

## 3:30 The AI coach with RAG (50 s)
*Finish a match, read the coach, open AI workings.*
"After the match, the coach searches my past matches and the game rules for this match's problems, then writes advice that cites its sources. Here's the query, the records it found with their scores, and what was sent. With no internet or API key, an offline coach uses the same records, and it's labelled honestly."

## 4:20 AI Wish and safety (25 s)
*Open AI Wish in a match and type a wish.*
"AI Wish turns a typed wish into one of 11 approved power-ups, with limits checked twice. 'Give me infinite lives' is refused. API keys stay on the server, and every AI feature has an offline fallback."

## 4:45 Close (15 s)
"So: algorithms for the split-second driving, a learning profile for memory, and a language model only where language matters. Thanks for watching."

**Be honest on camera:** if the coach shows OFFLINE COACH or the drivers have no voices, say that live AI or voices are off in this build. Don't call them live.
