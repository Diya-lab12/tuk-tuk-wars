# Tuk Tuk Wars: Player Data

**Login is just a name.** The first time someone opens the game, it asks "What's your name?" There is no password or email. The name and everything else is saved in their own browser (`localStorage`). Players can see all of it, download it and delete it themselves under **Settings → Your data**.

## What is stored, and why

| Data | Browser key | What it contains | Why the game needs it |
|---|---|---|---|
| Player name | `arw-player` | The name typed on first open (letters in any script, numbers, spaces; max 14 characters) and when it was first entered | Shown on the scoreboard, the kill feed and the menu ("Hi, Diya"). It can be changed in Settings → Your data |
| Tester code | `arw-tester` | A random code like `TT-7K3QX`, made the first time the data screen opens | Links a tester's data file to their feedback form without a name |
| Settings | `arw3-settings` | Volume levels, subtitles on or off, joystick size, left-handed mode, graphics quality, developer view | Remembers the player's choices |
| Progress | `arw3-progress` | Levels unlocked, coins, garage items owned and equipped, achievements, top 10 records, win streak | Saves the player's progress |
| Match history | `arw-matchlog` | Last 30 matches: map, level, place, win, knockouts, deaths, damage dealt and taken, pickups, coconut accuracy, favourite power-up, most-used route and shortcut, escape direction, where and by what they were knocked out, ambushes, box-ins | The AI coach looks up past matches to find repeated mistakes (RAG) |
| AI memory, per map | `arw7-profile-<map>` | Where they drive (an 8×8 heat map and zone-to-zone moves), shortcut use, power-up use, favourite ? box, escape side after a hit, rear attacks, how close they fight, average speed, where they get knocked out. Older habits fade ×0.8 each match | The rival autos use this to predict, ambush and block the player |

## What is NOT collected

Email, password, phone number, location, contacts, photos, microphone, or anything outside the game. There are no analytics, ads or tracking scripts.

## What leaves the device

- **With live AI off** (the default right now): nothing.
- **With live AI on:** this match's numbers, a few learned habits and up to 3 summaries of past matches (numbers and place names only) go to the game's own server, `/api/ai`. That server sends them to Anthropic's Claude API to write the coach report, RJ Anna's lines and the drivers' lines.
- **With live voices on:** the text of a driver's line goes to `/api/voice`, then to Sarvam AI to be spoken.
- **The player's name is never sent:** in AI requests the player is called "the player".
- **Never stored on our server:** nothing is saved there. Its logs record only error types (e.g. "timeout"), never what the player sent.

## Player controls

- **See it:** Settings → Your data shows a plain-language summary.
- **Download it:** "Download my data" saves everything above as `tuk-tuk-wars-data-<code>.json`.
- **Delete the AI's memory:** "Make the AI forget me" wipes the match history and the AI memory on every map.
- **Delete everything:** clear the site's data in the browser settings.

## Example download (shape only)

```json
{
  "player": { "name": "Diya", "since": "2026-12-18T15:20:00.000Z" },
  "tester": "TT-7K3QX",
  "exported": "2026-12-18T15:30:00.000Z",
  "game": "Tuk Tuk Wars",
  "device": { "touch": true, "screen": "390x844" },
  "settings": { "master": 90, "music": 45, "subs": true, "joy": "M" },
  "progress": { "unlocked": 2, "coins": 120, "records": [] },
  "matchHistory": [{ "n": 1, "mapName": "Indiranagar", "level": 1, "place": 2, "won": true, "kills": 2 }],
  "aiMemoryByMap": { "indira": { "matches": 1, "escape": { "left": 2, "right": 0, "straight": 1 } } }
}
```

## Limits

Data stays on one device and one browser. Clearing site data, or Safari's 7-day cleanup for sites not added to the Home Screen, removes it. To get the data from user tests, testers must download their file and send it to us.
