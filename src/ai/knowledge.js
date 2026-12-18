// The game's knowledge base for retrieval-augmented generation (RAG).
// Short, factual records about the rules, maps, power-ups, combat and the rival AI, written from the game's
// real code and config. Shared by the browser (retrieval, src/ai/rag.js) and the server (api/_lib/tasks.js),
// so the server only ever puts its own copy of a record into a prompt: the browser sends record ids, not text.
//
// Each record: id (stable), topic, map (only for map-specific records), tags (extra search words), text.
export const KNOWLEDGE = [
  // ---- rules ----
  { id:'rule-goal', topic:'rules', tags:['objective','win','knockout','score'], text:'A match lasts 3 minutes. Six autos fight; the one with the most knockouts (KOs) wins. Knockouts are the score.' },
  { id:'rule-clear', topic:'rules', tags:['win','level','clear','unlock','rank'], text:'To clear a level you must finish in the top 3 (Level 1), top 2 (Level 2) or first (Level 3) AND have at least one knockout. Clearing unlocks the next level.' },
  { id:'rule-lives', topic:'rules', tags:['lives','respawn','death','lose'], text:'You have 5 lives and 100 health. At 0 health you lose a life and respawn after 5 seconds. Losing all 5 lives ends the match as a loss.' },
  { id:'rule-stars', topic:'rules', tags:['stars','coins','reward'], text:'Stars: 1 for any knockout, 2 for clearing the level, 3 for first place. Coins come mostly from knockouts, damage and boxes, so driving around without fighting earns little.' },
  // ---- combat ----
  { id:'combat-ram', topic:'combat', tags:['ram','hit','damage','speed','collision'], text:'Ramming only hurts when the autos meet faster than about 4.5 m/s relative speed. Hit rivals head-on or from the side at full speed; slow bumps do nothing.' },
  { id:'combat-rear', topic:'combat', tags:['rear','behind','attack','weave'], text:'Attacking from behind is safe at first, but rivals that learn you do it start weaving when you sit behind them.' },
  { id:'combat-boxes', topic:'combat', tags:['box','crate','powerup','pickup','respawn'], text:'Pink ? boxes give a random power-up. A box comes back a few seconds after it is taken. You can hold one power-up at a time.' },
  // ---- power-ups ----
  { id:'item-coconut', topic:'power-ups', tags:['coconut','shoot','aim','accuracy','miss','forward'], text:'Coconut Cannon fires 3 coconuts forward, 15 damage each, bouncing once off walls. It is most accurate on straight roads within about 20 m; long shots at turning autos usually miss.' },
  { id:'item-dung', topic:'power-ups', tags:['dung','trap','behind','chaser'], text:'Cow Dung Bomb is dropped behind you and lasts 12 s. A victim spins for 1.5 s and loses 15 health. Best used when a rival is chasing you.' },
  { id:'item-shield', topic:'power-ups', tags:['shield','defence','protect','block'], text:'Traffic Police Shield blocks all damage and traps for 5 seconds. Use it when rivals close in or coconuts are coming, then attack while protected.' },
  { id:'item-pothole', topic:'power-ups', tags:['pothole','trap','ahead','stop'], text:'Pothole opens in the path of the nearest rival ahead (or behind you if nobody is ahead). Autos that hit it stop dead and lose 20 health.' },
  // ---- rival AI ----
  { id:'ai-sight', topic:'rival AI', tags:['see','hide','buildings','hear','perception'], text:'Rivals cannot see through buildings. They know where you are only when they can see you along open road or hear you within about 16 m. Breaking line of sight makes them lose you after a few seconds.' },
  { id:'ai-memory', topic:'rival AI', tags:['learn','memory','habit','profile','fade'], text:'Rivals remember your habits between matches: routes, hot spots, shortcut use, turns after a hit, favourite power-ups and how close you fight. Older matches count less (x0.8 per match), so changing style works.' },
  { id:'ai-ambush', topic:'rival AI', tags:['shortcut','ambush','gully','wait','intercept'], text:'If you use the same shortcut often, a rival waits at its exit (Shortcut Shankar on Level 2 after 3 uses, any rival on Level 3 after 2). Vary your shortcuts to avoid the ambush.' },
  { id:'ai-escape', topic:'rival AI', tags:['escape','turn','left','right','straight','block','hit'], text:'The AI records which way you turn after being hit. On Levels 2 and 3, once one direction is above half your escapes, a rival blocks that side. Mix up your escape direction.' },
  { id:'ai-predict', topic:'rival AI', tags:['predict','route','zone','intercept','path'], text:'Rivals predict your next position from your habitual routes between zones (Level 2 sometimes, Level 3 always) or, without enough history, from your speed and heading.' },
  { id:'ai-coord', topic:'rival AI', tags:['coordinate','team','box in','surround','roles'], text:'On harder levels rivals share roles: one chases, one cuts you off at your predicted position and one blocks your usual escape. Level 1 rivals never coordinate.' },
  { id:'ai-defensive', topic:'rival AI', tags:['defensive','distance','pressure','passive'], text:'If you keep your distance most of the time, smarter rivals send one auto to pressure you into the open.' },
  { id:'ai-dung', topic:'rival AI', tags:['dung','trap','gap','follow'], text:'If you drop lots of dung and potholes, rivals stop driving straight behind you and keep a gap to the side.' },
  { id:'ai-gully', topic:'rival AI', tags:['level 3','shield','coconut','counter','sidestep'], text:'Gully King rivals (Level 3) wait out your shield at a distance, avoid sitting in front of a coconut user, ease off when you are struggling and press harder when you lead.' },
  { id:'ai-levels', topic:'rival AI', tags:['difficulty','rookie','level','mistakes','smart'], text:'Level 1 rivals react to where you are now, use no prediction, ignore your history and sometimes take wrong turns. Level 2 adds prediction, learned routes and smart power-up use. Level 3 adds full prediction, coordination, ambushes, retreats when hurt and counters to your habits.' },
  // ---- hazards and tips ----
  { id:'tip-traffic', topic:'hazards', tags:['bus','tanker','traffic','death','road'], text:'BMTC buses stop at red lights and bus stops. Pass them on the median side; getting pinned against a bus costs a lot of health.' },
  { id:'tip-cows', topic:'hazards', tags:['cow','obstacle','slow'], text:'Cows wander onto the road and always have right of way. Hitting one stops you dead; steer around them early.' },
  { id:'tip-drift', topic:'tips', tags:['drift','corner','turn','escape'], text:'Drifting keeps your speed through tight corners, which makes you harder to catch and sets up side rams.' },
  { id:'tip-health', topic:'tips', tags:['health','low','survive','retreat','death'], text:'When health is low, stop chasing: break line of sight behind buildings, grab a shield, and come back once rivals lose track of you.' },
  { id:'tip-no-ko', topic:'tips', tags:['knockout','zero','racing','passive','attack'], text:'Driving fast without fighting cannot clear a level. Grab a box, then hit the nearest rival: the red target ring shows who is in front of you.' },
  // ---- maps ----
  { id:'map-indira', topic:'maps', map:'indira', tags:['indiranagar','100 feet road','cmh road','wide'], text:'Indiranagar (Level 1): wide tree-lined 100 Feet Road and CMH Road with lots of room. Shortcuts: Defence Colony Park and 6th Cross.' },
  { id:'map-silk', topic:'maps', map:'silk', tags:['silk board','hosur road','outer ring road','junction','metro'], text:'Silk Board (Level 2): the busy junction of Hosur Road and Outer Ring Road under metro pillars, with BMTC buses and cows. Shortcuts: Kumbara Gully, Market Lane, Park Cut and the Metro Site.' },
  { id:'map-chick', topic:'maps', map:'chick', tags:['chickpet','avenue road','narrow','market','lanes'], text:'Chickpet (Level 3): narrow old-market streets around Avenue Road and Chickpet Main Road, with carts and cows everywhere. Narrow lanes make coconuts and rams easier to land and harder to dodge.' },
];

export const KNOWLEDGE_BY_ID = Object.fromEntries(KNOWLEDGE.map(r => [r.id, r]));
