import { ACH, LEVELS, LIVES, NEED_RANK, PERSONAS } from './config.js';
import { fadeProfile, loadProfile, playerName, profile, prog, saveProfile, saveProg } from './save.js';
import { SFX, audio } from '../audio/audio.js';
import { BARR, FOOT, HALF, T, tileAt, tileX, tileZ } from '../maps/geometry.js';
import { JUNCTION, LEVEL_MAP, MAP, ROADS, SHORTCUTS, useMap } from '../maps/maps.js';
import { buildGrid, computeIntersections, computeNearWall, grid, nearestOnRoad, nearestOpen, rng } from '../maps/navigation.js';
import { G } from './state.js';
import { FP, buildMapArt, insideOther, nrm, pick } from '../rendering/map-art.js';
import { autoSprite } from '../rendering/sprites.js';
import { Kart } from '../physics/vehicle.js';
import { spawnStreets } from './streets.js';
import { STARTS, placeSpots, spawnCrates } from './combat.js';
import { learner } from '../ai/memory.js';
import { describeMemory, renderResults } from './analysis.js';
import { onMapBuilt } from '../rendering/city.js';
import { snapCam } from '../rendering/camera.js';
import { $, setPlaying, showScreen, updateBoard, updateHUD, updateItemUI } from '../ui/hud.js';
import { aiCoach, aiMatchStart } from '../ai/ai-layer.js';
import { talkMatchEnd } from '../audio/talk.js';

// ---------------- 12. MATCH FLOW ----------------
let PARKED = { scooters:[], autos:[] };
function footObstacles(){ const block = (x,z) => { const [r,c]=tileAt(x,z); if (r>0&&c>0&&r<T-1&&c<T-1 && grid[r][c]===FOOT) grid[r][c]=BARR; };
  // trees and poles stand at the back edge of the footpath and never block you
  PARKED = { scooters:[], autos:[] }; if (!MAP.parked) return; const RP = rng(77), cols = ["#b23a3a","#2f5d8a","#d9d4c7","#3b3b3b","#7a8a5a","#e0e0e0","#1d1d1d"], sides = ROADS.filter(r=>r.kind!=="gully"); let n=0, tries=0;
  while ((n < MAP.parked[0] || PARKED.autos.length < MAP.parked[1]) && tries++ < 800){ const rd = sides[Math.floor(RP()*sides.length)], k = 3+Math.floor(RP()*(rd.pts.length-6)), sg = RP()<0.5?1:-1, nn = nrm(rd.pts,k), off = rd.w/2+FP[rd.kind]-0.7, x0 = rd.pts[k][0]+nn[0]*off*sg, z0 = rd.pts[k][1]+nn[1]*off*sg, ang = Math.atan2(rd.pts[k+1][1]-rd.pts[k-1][1], rd.pts[k+1][0]-rd.pts[k-1][0]);
    if (Math.abs(x0)>HALF-3 || Math.abs(z0)>HALF-3 || Math.hypot(x0,z0)<JUNCTION.r+3 || insideOther([x0,z0],rd) || ROADS.some(o=>o!==rd && nearestOnRoad(o,x0,z0).d < o.w/2+FP[o.kind]+0.5)) continue;
    if (PARKED.autos.length < MAP.parked[1] && RP()<0.3){ PARKED.autos.push([x0, z0, Math.PI/2 - ang + (RP()-0.5)*0.2, RP()<0.8?"classic":"vintage"]); block(x0,z0); continue; }
    const cnt = 3+Math.floor(RP()*4); for (let q=0;q<cnt && n<MAP.parked[0];q++,n++){ const t=(q-cnt/2)*0.85, x=x0+Math.cos(ang)*t, z=z0+Math.sin(ang)*t; PARKED.scooters.push([x, z, ang+Math.PI/2+(RP()-0.5)*0.35, pick(RP,cols)]); block(x,z); } } }
function loadMap(id){ useMap(id); loadProfile(id); const R = rng(42); buildGrid(R); buildMapArt(R); footObstacles(); computeNearWall(); computeIntersections(); placeSpots(); spawnStreets(R); spawnCrates(); if (typeof onMapBuilt === "function") onMapBuilt(); }
const freshStats = () => ({ damage:0, taken:0, rear:0, itemsUsed:{}, coconutsFired:0, coconutHits:0, trapHits:0, pickups:0, shortcuts:{}, interceptLog:[], ambushes:0, boxIns:0, routes:{}, escape:{left:0,right:0,straight:0}, near:0, total:0, speedSum:0, deathCauses:[], deathRoutes:[], lifeTimes:[], lifeStart:0, heat:new Array(64).fill(0),
  adaptiveAtStart: describeMemory() });
function newMatch(demo){
  audio(); G.tut = null; $('hud').classList.remove('tut');
  G.demo = !!demo; G.lv = LEVELS[prog.level-1]; if (MAP.id !== LEVEL_MAP[G.lv.id-1]) loadMap(LEVEL_MAP[G.lv.id-1]);
  const R = rng((Date.now()&0xffffff)+7);
  spawnStreets(R); spawnCrates();
  G.hazards=[]; G.shots=[]; G.fx=[]; G.texts=[]; G.marks=[]; G.feed=[]; G.plans=[]; G.slowT=0; G.tutI=0; G.pickHint=0; G.noItemT=0; G.holdT=0; G.hintT=-99; G.hitStop=0; $('feed').innerHTML='';
  fadeProfile(); profile.matches++; learner.reset();
  G.stats = freshStats();
  aiMatchStart();
  G.karts = [];
  const P = new Kart({ isPlayer:true, name:playerName(), short:playerName(), color:"#F5C542" }); P.sprite = autoSprite(prog.skin, prog.garland); G.karts.push(P); G.player = P;
  PERSONAS.forEach((ps,i)=>{ const k = new Kart({ name:ps.name, short:ps.name.split(" ")[1], persona:ps, idx:i, color:ps.color });
    k.sprite = autoSprite(i%2 ? "classic" : "vintage", "none", ps.color);
    k.ai = { thinkT:Math.random(), replan:Math.random()*0.5, path:null, pi:0, goal:null, role:null, mem:new Map(), stuckT:0, lx:0, lz:0, revT:0, itemT:0, lag:0, state:"roam" };
    G.karts.push(k); });
  const starts = STARTS.slice().sort(()=>R()-0.5);
  G.karts.forEach((k,i)=>{ const [r,c]=nearestOpen(starts[i][0],starts[i][1]); k.x=tileX(c); k.z=tileZ(r); k.h=Math.atan2(-k.x,-k.z); k.invuln=2; });
  G.time=0; G.lives=LIVES; G.signal=0; G.signalT=10; G.predicted=null; G.dirT=0; G.lastBoxCall=-99; G.lastAmbushCall=-99; G.lastHonk=0;
  snapCam();
  updateHUD(); updateItemUI(); updateBoard();
  $('demoPanel').style.display = G.demo ? 'block' : 'none';
  showScreen(null); setPlaying(false); G.state="countdown"; G.countT=3.2;
}
const rankKarts = () => G.karts.slice().sort((a,b)=>b.kills-a.kills || b.damage-a.damage); // ties: damage dealt
function endMatch(reason){
  if (G.state!=="playing" && G.state!=="paused") return;
  G.state="results"; setPlaying(false);
  const P = G.player; if (P.alive) G.stats.lifeTimes.push(G.time-G.stats.lifeStart);
  // racing around alone can't clear a level: you need at least one knockout, and coins come from fighting, not driving
  const ranked = rankKarts(), place = ranked.indexOf(P)+1, need = NEED_RANK[G.lv.id-1], won = reason==="time" && place<=need && P.kills>0;
  const coins = 10 + P.kills*15 + G.stats.pickups*3 + Math.floor(G.stats.damage/10) + (P.kills>0 ? [0,60,40,25,10,5,0][place] : 0);
  const stars = P.kills>0 ? (won ? (place===1 ? 3 : 2) : 1) : 0; // 1 star: a knockout, 2: level cleared, 3: first place
  if (!G.demo){ prog.stars = prog.stars || {}; prog.stars[G.lv.id] = Math.max(prog.stars[G.lv.id]||0, stars); }
  prog.coins += coins;
  const newAch = [];
  const give = key => { if (!prog.ach[key]){ prog.ach[key]=1; newAch.push(ACH.find(a=>a.key===key).name); } };
  if (won){ prog.wins[G.lv.id]=(prog.wins[G.lv.id]||0)+1; prog.counters.winsTotal=(prog.counters.winsTotal||0)+1; prog.streak++; if (G.lv.id===prog.unlocked && prog.unlocked<3) prog.unlocked++; give("survivor"); if (prog.streak>=3) give("oneandhalf"); } else prog.streak = 0;
  if (P.kills>=10) give("terror");
  if (SHORTCUTS.every(s=>prog.scUsed[s.id] || !s.ends.length)) give("shortcut");
  for (const a of ACH) if (a.goal && (prog.counters[a.stat]||0) >= a.goal) give(a.key);
  prog.records.push({ kills:P.kills, deaths:P.deaths, dmg:Math.round(G.stats.damage), place, level:G.lv.id, date:new Date().toLocaleDateString() });
  prog.records.sort((a,b)=>b.kills-a.kills||b.dmg-a.dmg); prog.records = prog.records.slice(0,10);
  profile.history.push({ m:Math.round(profile.matches), kills:P.kills, intercepts:G.stats.interceptLog.length, boxIns:G.stats.boxIns, adaptive:G.adaptive }); profile.history = profile.history.slice(-8);
  if (!G.demo && G.time > 20) prog.tutDone = true;
  saveProg(); saveProfile();
  won ? SFX.win() : SFX.lose();
  renderResults(ranked, place, won, reason, coins, newAch, stars); aiCoach(place, won); talkMatchEnd(won, ranked);
  showScreen('sResult');
}

export { PARKED, endMatch, freshStats, loadMap, newMatch, rankKarts };
