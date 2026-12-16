import { ITEMS, LEVELS, MATCH_TIME, NEED_RANK } from './config.js';
import { profile, topOf } from './save.js';
import { MAP, SHORTCUTS, scName } from '../maps/maps.js';
import { G } from './state.js';
import { learner } from '../ai/memory.js';
import { $, esc } from '../ui/hud.js';

// ---------------- 13. POST-MATCH ANALYSIS (only real recorded events) ----------------
function renderResults(ranked, place, won, reason, coins, newAch, stars=0){
  const P=G.player, S=G.stats;
  G.lastWon = won;
  // stars fill in one after another: 1 for a knockout, 2 for clearing the level, 3 for first place
  $('resStars').innerHTML = [0,1,2].map(i=>`<span class="${i<stars?'on':''}" style="animation-delay:${0.25+i*0.28}s">★</span>`).join('');
  $('resStars').setAttribute('aria-label', `${stars} of 3 stars`);
  $('resTitle').textContent = won ? `${MAP.name} cleared!` : reason==="lives" ? "Out of lives!" : `Finished #${place}`;
  $('resSub').textContent = won ? (G.lv.id<3 ? `${LEVELS[G.lv.id].name} unlocked.` : "You beat the hardest AI!")
    : P.kills===0 ? "No knockouts: hit rivals with power-ups or ram them to score." : `Finish in the top ${NEED_RANK[G.lv.id-1]} to clear this level.`;
  const next = won && G.lv.id<3; $('resNext').style.display = next ? '' : 'none'; $('resRetry').classList.toggle('big', !next);
  $('resRanks').innerHTML = ranked.map((k,i)=>`<tr class="${k.isPlayer?'me':''}"><td>#${i+1}</td><td>${esc(k.name)}</td><td>${k.kills} KO</td><td>${Math.round(k.damage)} dmg</td></tr>`).join('');
  const fav = topOf(S.itemsUsed), surv = S.lifeTimes.length ? Math.round(Math.max(...S.lifeTimes)) : Math.round(G.time);
  const st = [["🏁",`#${place}`,"place"],["💥",P.kills,"knockouts"],["🎯",Math.round(S.damage),"damage dealt"],["📦",S.pickups,"boxes grabbed"],["⏱",`${surv}s`,"longest life"],["⭐",fav?ITEMS[fav[0]].short:"none","favourite"],["🩹",Math.round(S.taken),"damage taken"],["💰",`+${coins}`,"coins"]];
  $('resStats').innerHTML = st.map(([i,b,s])=>`<div class="stat"><i aria-hidden="true">${i}</i><b>${esc(String(b))}</b><small>${s}</small></div>`).join('');
  const a = analysis();
  $('resAnalysis').innerHTML = `<h4>What you did well</h4><p>${a.good}</p><h4>Patterns the AI spotted</h4><p>${a.patterns}</p><h4>How the opponents adapted</h4><p>${a.adapted}</p><div class="tip"><b>Next match:</b> ${a.tip}</div>`;
  $('resAch').textContent = newAch.length ? `Achievement unlocked: ${newAch.join(", ")}` : "";
}
function analysis(){
  const S=G.stats, P=G.player, good=[], pat=[], ad=[];
  // did well
  if (P.kills) good.push(`${P.kills} elimination${P.kills>1?"s":""} and ${Math.round(S.damage)} damage dealt.`);
  if (S.coconutsFired) good.push(`Coconut accuracy ${Math.round(100*S.coconutHits/S.coconutsFired)}% (${S.coconutHits}/${S.coconutsFired}).`);
  if (S.trapHits) good.push(`Your traps caught ${S.trapHits} auto${S.trapHits>1?"s":""}.`);
  const surv = S.lifeTimes.length ? Math.max(...S.lifeTimes) : G.time; if (surv > 60) good.push(`You survived ${Math.round(surv)} seconds in one life.`);
  if (!good.length) good.push(S.pickups ? `You collected ${S.pickups} power-up${S.pickups>1?"s":""}.` : "You finished the match. Every match teaches the AI and you.");
  // patterns (from this match's telemetry)
  const sc = topOf(S.shortcuts); if (sc) pat.push(`You used ${scName(sc[0])} ${Math.round(sc[1])} time${sc[1]>1?"s":""}.`);
  const route = topOf(S.routes); if (route) pat.push(`Most time on ${route[0]} (${Math.round(route[1])}s).`);
  const fav = topOf(S.itemsUsed); if (fav) pat.push(`Favourite power-up: ${ITEMS[fav[0]].name} (${fav[1]}x).`);
  const et = S.escape.left+S.escape.right+S.escape.straight, e0 = topOf(S.escape); if (et>=3 && e0[1]/et>0.55) pat.push(`After a hit you escaped ${e0[0]} ${Math.round(100*e0[1]/et)}% of the time.`);
  if (S.rear>=3) pat.push(`${S.rear} of your hits came from behind.`);
  const aggr = S.total ? S.near/S.total : 0; pat.push(aggr>0.5 ? "You drove aggressively, close to rivals most of the time." : aggr<0.22 ? "You drove defensively, keeping your distance." : "You mixed attacking and keeping distance.");
  pat.push(`Average speed ${Math.round(S.speedSum/Math.max(1,S.total)*3.6)} km/h.`);
  // adaptations that actually happened
  const planned = S.interceptLog.filter(e=>e.planned);
  if (planned.length){ const last = planned[planned.length-1]; ad.push(`${last.by} waited at the ${scName(last.id)} exit and caught you there ${planned.length} time${planned.length>1?"s":""} (last at ${fmtLeft(last.t)}).`); }
  else if (S.ambushes) ad.push(`Rivals set up ${S.ambushes} shortcut ambush${S.ambushes>1?"es":""} based on your saved routes.`);
  if (S.boxIns) ad.push(`They coordinated to box you in ${S.boxIns} time${S.boxIns>1?"s":""}.`);
  if (G.stats.adaptiveAtStart && G.adaptive) ad.push(`Going in, they remembered: ${G.stats.adaptiveAtStart}.`);
  if (learner.dungUser()) ad.push("Because you drop a lot of traps, they now keep a bigger gap behind you.");
  if (learner.rearAttacker()) ad.push("Because you attack from behind, they weave when you tail them.");
  if (!G.adaptive) ad.push("Adaptive AI was switched off for this demo match, so they ignored your habits.");
  if (!ad.length) ad.push(G.lv.adapt<0.5 ? "On Meter Driver they barely use what they learn. They saved your habits for harder levels." : "They're still learning. Play a few more matches and watch them adapt.");
  // one tip from the weakest area
  let tip = "Drive through ? boxes without slowing down and always hold a power-up.";
  if (planned.length>=2 && sc){ const alt = SHORTCUTS.filter(s=>s.id!==sc[0] && s.ends.length)[0]; tip = `${scName(sc[0])} is being watched now. Try ${alt.name} instead.`; }
  else if (S.coconutsFired>=6 && S.coconutHits/S.coconutsFired<0.3) tip = "Your coconuts mostly missed. Fire on straight roads from closer than 20 m, or bounce them in gullies.";
  else if (S.deathCauses.filter(c=>/Dung|Banana/.test(c)).length>=2) tip = "Traps got you. Watch the road behind rivals and drift around brown and yellow piles.";
  else if (S.deathCauses.some(c=>/bus|tanker|pothole/.test(c))) tip = "Traffic hurt you. Buses stop at red lights and bus stops, so pass on the median side.";
  else if (et>=3 && e0[1]/et>0.6) tip = `You always escape ${e0[0]} after a hit. Brake or go the other way to beat the blocker.`;
  else if (!fav) tip = "Use your power-ups. Each box is a free attack or a shield.";
  else if (P.kills===0) tip = "Use a Pothole when a rival is driving at you: it opens right in their path.";
  return { good:good.join(" "), patterns:pat.join(" "), adapted:ad.join(" "), tip };
}
const fmtLeft = t => { const s=Math.max(0,Math.round(MATCH_TIME-t)); return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")} left`; };
function describeMemory(){
  const bits = [], sc = topOf(profile.shortcuts), e = learner.escapeBias(), fc = topOf(profile.crates), it = topOf(profile.items);
  if (sc && sc[1]>=1.5) bits.push(`your favourite shortcut (${scName(sc[0])})`);
  if (e && e!=="straight") bits.push(`that you escape ${e}`);
  if (fc && fc[1]>=2) bits.push("the box you always grab");
  if (it && it[1]>=2) bits.push(`that you love ${ITEMS[it[0]].name}`);
  return bits.join(", ");
}

export { analysis, describeMemory, renderResults };
