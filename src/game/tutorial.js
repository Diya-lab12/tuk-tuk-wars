// Playable tutorial, about 10 seconds: drive and steer, grab a ? box, fire it at a practice auto, done.
// It runs before a player's first match (with a Skip button), and How to play can start it again.
// Nothing here teaches the AI rivals: their memory and the achievement counters are put back when it ends.
import { LEVELS, LIVES } from './config.js';
import { isTouch, playerName, profile, prog, saveProfile, saveProg } from './save.js';
import { SFX, audio } from '../audio/audio.js';
import { G } from './state.js';
import { HALF, offsetLine } from '../maps/geometry.js';
import { LEVEL_MAP, MAP, ROADS } from '../maps/maps.js';
import { rng, solidAt } from '../maps/navigation.js';
import { pathAt, pathLen, spawnStreets } from './streets.js';
import { Kart } from '../physics/vehicle.js';
import { autoSprite } from '../rendering/sprites.js';
import { snapCam } from '../rendering/camera.js';
import { freshStats, loadMap, newMatch } from './match.js';
import { $, setPlaying, showScreen, updateHUD, updateItemUI } from '../ui/hud.js';

const STEPS = [
  { title: "Drive!", sub: () => isTouch ? "Hold the left side to drive. Slide to steer." : "Hold W to drive. A and D steer." },
  { title: "Grab the ? box", sub: () => "Steer into the glowing box." },
  { title: "Fire at the red auto!", sub: () => isTouch ? "Tap the big button." : "Press SPACE." },
  { title: "Knockout! +1", sub: () => "Grab boxes, hit rivals. Most knockouts in 3:00 wins." },
];
const ang = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// a straight, open stretch of lane about 40 m long, so the box and the practice auto sit right ahead of you
function findStraight(){
  let best = null;
  for (const rd of ROADS){
    if (!rd.pts || rd.pts.length < 2 || rd.kind === "gully") continue;
    const med = rd.med || 0, off = med / 2 + (rd.w / 2 - med / 2) * 0.55;
    for (const pts of [rd.pts, rd.pts.slice().reverse()]){
      const lane = offsetLine(pts, off), L = pathLen(lane);
      for (let s = 8; s + 42 < L; s += 3){
        const a = pathAt(lane, s), b = pathAt(lane, s + 20), c = pathAt(lane, s + 40), h = Math.atan2(a[2], a[3]);
        const bend = Math.abs(ang(Math.atan2(b[2], b[3]), h)) + Math.abs(ang(Math.atan2(c[2], c[3]), h));
        if (bend > 0.15 || (best && bend >= best.bend)) continue;
        let ok = true;
        for (let q = -4; q <= 40 && ok; q += 2){ const p = pathAt(lane, s + q);
          if (solidAt(p[0], p[1]) || Math.abs(p[0]) > HALF - 6 || Math.abs(p[1]) > HALF - 6) ok = false; }
        if (!ok) continue;
        const at = (q, side = 0) => { const p = pathAt(lane, s + q), l = Math.hypot(p[2], p[3]) || 1; return [p[0] + p[3] / l * side, p[1] - p[2] / l * side]; };
        const side = [2.2, -2.2, 1.2, -1.2, 0].find(o => { const b = at(13, o); return !solidAt(b[0], b[1]) && !solidAt(...at(13, o * 1.5)); });
        best = { bend, h, p: at(0), box: at(13, side), dummy: at(32) };
      }
    }
  }
  return best;
}

function setStep(i){
  const T = G.tut; T.step = i; T.stepT = 0;
  $('tutN').textContent = i < 3 ? `Step ${i + 1} of 3` : "Tutorial done";
  $('tutTitle').textContent = STEPS[i].title; $('tutSub').textContent = STEPS[i].sub();
  const b = $('tutBox'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  if (i > 0) SFX.tick(i === 3 ? 880 : 660);
}

function startTutorial(){
  audio();
  G.demo = false; G.lv = LEVELS[prog.level - 1]; if (MAP.id !== LEVEL_MAP[G.lv.id - 1]) loadMap(LEVEL_MAP[G.lv.id - 1]);
  const spot = findStraight();
  if (!spot){ prog.tutorialDone = true; saveProg(); newMatch(false); return; } // no clear road on this map: just play
  spawnStreets(rng(5)); G.traffic = []; G.cows = []; G.police = []; G.props = []; // quiet streets for practice
  G.crates = [{ x: spot.box[0], z: spot.box[1], cd: 0, idx: 0 }];
  G.hazards = []; G.shots = []; G.fx = []; G.texts = []; G.marks = []; G.feed = []; G.plans = []; G.slowT = 0; G.tutI = 0; G.pickHint = 99; $('feed').innerHTML = '';
  G.stats = freshStats();
  G.tut = { step: 0, stepT: 0, usedT: -1, x0: spot.p[0], z0: spot.p[1], snap: JSON.stringify(profile), counters: JSON.stringify(prog.counters || {}) };
  G.karts = [];
  const P = new Kart({ isPlayer: true, name: playerName(), short: playerName(), color: "#F5C542" }); P.sprite = autoSprite(prog.skin, prog.garland); G.player = P;
  const D = new Kart({ name: "Practice auto", short: "Practice", color: "#ff5252" }); D.sprite = autoSprite("vintage", "none", "#ff5252");
  Object.assign(P, { x: spot.p[0], z: spot.p[1], h: spot.h });
  Object.assign(D, { x: spot.dummy[0], z: spot.dummy[1], h: spot.h + Math.PI });
  D.hp = 10; // one coconut knocks it out
  G.karts.push(P, D); G.tut.dummy = D;
  G.time = 0; G.lives = LIVES; G.signal = 0; G.signalT = 10; G.predicted = null; G.dirT = 0; G.lastBoxCall = -99; G.lastAmbushCall = -99; G.lastHonk = 0;
  snapCam(); updateHUD(); updateItemUI();
  $('hud').classList.add('tut'); $('demoPanel').style.display = 'none';
  showScreen(null); G.state = "playing"; setPlaying(true);
  setStep(0);
}

// called every frame of the tutorial from the main loop; each step moves on only when you do the thing
function tutorialTick(dt){
  const T = G.tut, P = G.player, D = T.dummy; T.stepT += dt;
  if (T.step < 3 && !D.alive){ setStep(3); return; }
  if (T.step === 0 && Math.hypot(P.x - T.x0, P.z - T.z0) > 5) setStep(1);
  else if (T.step === 1 && P.item) setStep(2);
  else if (T.step === 2){
    if (!P.item && T.usedT < 0) T.usedT = G.time;
    if (T.usedT >= 0 && G.time - T.usedT > 1.6){ // all three coconuts missed: another go
      P.item = "coconut"; P.itemCd = 0; T.usedT = -1; updateItemUI(); $('tutSub').textContent = "Missed! Face the red auto and fire again."; }
  }
  else if (T.step === 3 && T.stepT > 2.6) finishTutorial();
}

// put back what the practice run changed in the AI's memory of you and in the achievement counters
function endTutorial(){
  const T = G.tut; if (!T) return;
  for (const k of Object.keys(profile)) delete profile[k];
  Object.assign(profile, JSON.parse(T.snap)); prog.counters = JSON.parse(T.counters);
  saveProfile(); saveProg();
  G.tut = null; $('hud').classList.remove('tut');
}
function finishTutorial(){ endTutorial(); prog.tutorialDone = true; prog.quickSeen = true; saveProg(); newMatch(false); }

export { endTutorial, finishTutorial, startTutorial, tutorialTick };
