import { ITEMS, MATCH_TIME, MAX_HP } from '../game/config.js';
import { isTouch, profile, topOf } from '../game/save.js';
import { SFX } from '../audio/audio.js';
import { tileAt } from '../maps/geometry.js';
import { MAP, SHORTCUTS, scName } from '../maps/maps.js';
import { routeName } from '../maps/navigation.js';
import { G, input } from '../game/state.js';
import { pick } from '../rendering/map-art.js';
import { addHazard, damage } from '../game/combat.js';
import { learner } from './memory.js';
import { rankKarts } from '../game/match.js';
import { analysis } from '../game/analysis.js';
import { burst, popText, ring } from '../rendering/effects.js';
import { $, banner, callout, esc, updateItemUI } from '../ui/hud.js';
import { resume } from '../game/loop.js';
import { aiAvailable, probeAI, requestAI } from './llm-client.js';
import { WISH_FX } from './wish-effects.js';

// ---------------- 18b. THE AI LAYER: what the AI is doing, on screen ----------------
// 1. Rivals learn you (routes, turns after a hit, favourite power-ups, shortcuts) and plan ambushes: shown live in the AI BRAIN panel,
//    as thought labels over every rival, and as a red "AI predicts" marker on the minimap.
// 2. RJ Anna on 91.1 Gully FM: live commentary written by Claude from what is happening and what the AI has learned.
// 3. AI WISH: type any wish; Claude turns it into a real in-game power and narrates it.
// 4. AI COACH: after every match Claude reads your stats and the AI's notes and writes a scouting report.
// Claude is reached through this game's own server endpoint, /api/ai (a Vercel Function that holds the API key).
// The browser never sees a key or a prompt: it sends a task name plus match facts, and the server writes the prompt
// (api/_lib/tasks.js). With no server key, offline, rate-limited or on any error, the built-in lines are used.
const AI = { off:false, busy:false, next:0, wish:0, recent:[], facts:[], seenFacts:new Set(), lastLead:null, live:false };
probeAI(); // one request at startup, never during a match
async function askAI(task, ctx, { timeout=8000 } = {}){
  // AI.next is RJ Anna's 7 s cooldown, already checked by aiEvent before it calls here. (The artifact also checked it
  // here, right after aiEvent had moved it forward, so live commentary never ran.) Rate-limit back-off is in llm-client.js.
  if (AI.off) return null;
  const r = await requestAI(task, ctx, { timeout }); // never throws, resolves null on any failure
  if (r) AI.live = true;
  return r;
}
const clean = (t, n=140) => String(t||"").replace(/[\n\r"“”*#]/g," ").replace(/\s+/g," ").trim().slice(0,n);

// ---- what the AI has learned about you (from the real learner data) ----
function aiFacts(){ const f = [], e = profile.escape, et = e.left+e.right+e.straight;
  if (et >= 2){ const m = topOf(e); f.push(`After a hit you escape ${m[0].toUpperCase()} (${Math.round(100*m[1]/et)}%)`); }
  const it = topOf(profile.items); if (it && it[1] >= 2) f.push(`Your favourite power-up: ${ITEMS[it[0]].name}`);
  const scs = Object.fromEntries(Object.entries(profile.shortcuts).filter(([id])=>SHORTCUTS.some(x=>x.id===id))), sc = topOf(scs); if (sc && sc[1] >= 1) f.push(`You like the ${scName(sc[0])} shortcut`);
  if (profile.total > 80){ const a = profile.near/profile.total; f.push(a>0.45 ? "You drive aggressive, close to rivals" : a<0.22 ? "You keep your distance" : "You mix attacking and waiting"); }
  if (learner.rearAttacker()) f.push("You attack from behind");
  if (learner.dungUser()) f.push("You drop a lot of traps");
  return f; }
// what the rivals have learned about you, said by them as taunts (the same facts the AI coach and the AI demo use)
function aiTaunts(){ const t = [], e = profile.escape, et = e.left+e.right+e.straight;
  if (et >= 2){ const m = topOf(e); t.push(["esc", m[0]==="straight" ? "You always run straight after a hit. I'll be there!" : `After a hit you always turn ${m[0]}. I know!`]); }
  const it = topOf(profile.items); if (it && it[1] >= 2) t.push(["item", `${ITEMS[it[0]].name} again? So predictable!`]);
  const scs = Object.fromEntries(Object.entries(profile.shortcuts).filter(([id])=>SHORTCUTS.some(x=>x.id===id))), sc = topOf(scs); if (sc && sc[1] >= 1) t.push(["sc", `I know you love the ${scName(sc[0])} shortcut!`]);
  if (profile.total > 80){ const a = profile.near/profile.total; t.push(["style", a>0.45 ? "Always charging in, eh? Come then!" : a<0.22 ? "Scared to come close, maga?" : "I've studied how you fight. Not today!"]); }
  if (learner.rearAttacker()) t.push(["rear", "Sneaking up from behind again? I'm watching my mirrors!"]);
  if (learner.dungUser()) t.push(["dung", "Not driving behind you. I know your dung tricks!"]);
  return t; }
function planTaunt(){ const pl = (G.plans||[])[0]; if (!pl || !pl.by || !pl.by.alive) return null; const l = pl.label||"";
  return [pl.by, /^ambush: /.test(l) ? `See you at ${l.slice(8)}. I'll be waiting!` : l==="intercept" ? "Cutting you off, maga!" : /^block/.test(l) ? "No escape this time!" : null, l]; }
// a rival says it: the nearest one on the road; it shows as a speech bubble over that auto (or in a callout when it's far away)
function sayTaunt(k, text){ k.say = { text, until: G.time + 3.8 }; AI.lastTaunt = G.time;
  if (Math.hypot(k.x-G.player.x, k.z-G.player.z) > 45) callout(k.name, text, 3200); }
function taunts(){
  if (G.demo || G.time < 10 || !G.player || !G.player.alive || G.time - (AI.lastTaunt||-99) < 9) return;
  const pt = planTaunt(); if (pt && pt[1] && pt[2] !== AI.lastPlan){ AI.lastPlan = pt[2]; sayTaunt(pt[0], pt[1]); return; }
  const list = aiTaunts(), fresh = list.filter(([id]) => !AI.seenFacts.has(id)), due = G.time - (AI.lastTaunt||-99) > 26;
  if (!fresh.length && !due) return; const [id, text] = fresh[0] || list[Math.floor(Math.random()*list.length)] || [];
  if (!text) return; AI.seenFacts.add(id);
  const P = G.player, rivals = G.karts.filter(k=>k.ai && k.alive).sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z));
  if (rivals[0]) sayTaunt(rivals[0], text); }

// ---- RJ Anna, live commentary ----
const RJ_LINES = {
  start:["Namaskara Bengaluru! Six autos, one ring road, zero rules!","Welcome to 91.1 Gully FM, the only station louder than Silk Board traffic!"],
  player_kill:["Sakkath hit, guru! That auto is going straight to the garage!","Ayyo! Somebody call a mechanic, maga!","Full meter, full damage!"],
  player_ko:["Ayyo! Our hero is down! Swalpa adjust maadi and come back!","That one hurt, maga. Five seconds of thinking time!"],
  rival_ko:["Rivals fighting rivals! I love this city!","Khatam! One less auto on the road!"],
  ambush:["They read your route, maga! The AI was waiting for you!","Trap at the shortcut! These AI drivers did their homework!"],
  boxin:["They're boxing you in! Two from the front, one from the side!","Teamwork from the AI autos! Escape, maga, escape!"],
  item:["What a power-up! Bengaluru has never seen this!","Chaos delivered, piping hot!"],
  lead:["New leader on the board! Everyone, eyes on that auto!"],
  min1:["One minute left! Meter is running, guru!"], sec30:["Thirty seconds! Last chance for glory!"],
  wish:["The AI granted a wish! Only in Bengaluru!"] };
function rjShow(text, live, tag){ const r = $('radio'); if (!r) return; r.textContent = ""; const b = document.createElement('b'); b.textContent = "RJ Anna · 91.1 Gully FM"; r.append(b);
  if (live || tag){ const s = document.createElement('i'); s.textContent = tag || "LIVE AI"; r.append(s); } r.append(document.createElement('br'), document.createTextNode(text)); r.classList.add('show');
  clearTimeout(rjShow.t); rjShow.t = setTimeout(()=>r.classList.remove('show'), live ? 5200 : 3600); }
function aiEvent(ev, ctx={}){
  if (G.demo && ev!=="start") return;
  const big = ["start","player_kill","player_ko","ambush","boxin","lead","min1","sec30","wish"].includes(ev);
  if (!big && Math.random() < 0.6) return;
  rjShow(pick(Math.random, RJ_LINES[ev] || RJ_LINES.item), false);
  if (!big || AI.busy || AI.off || performance.now() < AI.next) return;
  AI.busy = true; AI.next = performance.now() + 7000;
  const P = G.player, rank = rankKarts().indexOf(P)+1, facts = aiFacts().slice(0,3);
  // the server turns these facts into RJ Anna's prompt (api/_lib/tasks.js)
  const c = { event:ev, area:MAP.name, rank, kills:P.kills, hp:Math.round(P.hp), lives:G.lives, facts, recent:AI.recent.slice(-3),
    target:ctx.t ? ctx.t.name : undefined, killer:ctx.killer ? ctx.killer.name : undefined, cause:ctx.cause, by:ctx.by, where:ctx.where,
    leader:ctx.k ? ctx.k.name : undefined, wish:ctx.wish, title:ctx.title };
  askAI("rj", c).then(r=>{ AI.busy = false; const t = clean(r && r.text, 120); if (t && (G.state==="playing" || G.state==="countdown")){ AI.recent.push(t); rjShow(t, true); } }); }

// ---- AI BRAIN panel, wish meter, time calls (runs on the HUD tick) ----
function aiHud(dt){
  if (G.demo){ $('wishBtn').style.display='none'; return; }
  taunts();
  // wish meter: fills in 35 s, faster when you knock autos out
  const w = $('wishBtn'); w.style.display='flex'; w.style.setProperty('--p', Math.round(Math.min(1,AI.wish)*100)+"%"); w.classList.toggle('ready', AI.wish>=1);
  w.querySelector('span').textContent = AI.wish>=1 ? (isTouch ? "AI WISH!" : "AI WISH (E)") : `AI WISH ${Math.round(Math.min(1,AI.wish)*100)}%`;
  const rem = MATCH_TIME-G.time; if (rem < 60 && !AI.min1){ AI.min1 = 1; aiEvent("min1"); } if (rem < 30 && !AI.sec30){ AI.sec30 = 1; aiEvent("sec30"); }
  const lead = rankKarts()[0]; if (lead && lead.kills>0 && AI.lastLead && lead!==AI.lastLead && G.time>20) aiEvent("lead", { k:lead }); AI.lastLead = lead; }
function aiTick(dt){ if (G.state==="playing" && !G.demo) AI.wish = Math.min(1, AI.wish + dt/35); }
function aiMatchStart(){ AI.wish = 0.35; AI.min1 = 0; AI.sec30 = 0; AI.lastLead = null; AI.recent = []; setTimeout(()=>aiEvent("start"), 600);
  const mem = G.stats && G.stats.adaptiveAtStart; if (mem && !G.demo) setTimeout(()=>rjShow(`The rivals remember you: ${mem}.`, false, "AI MEMORY"), 4200); }

// ---- AI WISH ----
const WISH_IDEAS = ["Make it rain on everyone","Turn me into a monster truck","Slip up the leader","Mango attack!","Fix my auto","Swap me with the leader"];
function openWish(){ if (G.state!=="playing" || G.demo || AI.wish < 1) return; G.state = "paused"; input.keys = {}; input.joyOn = false;
  const box = $('wishBox'); box.style.display = 'flex'; $('wishStatus').textContent = aiAvailable() ? "Claude will turn your wish into a real power." : "Type a wish. The game's built-in AI will grant it.";
  $('wishIdeas').innerHTML = WISH_IDEAS.map(t=>`<button class="chip">${esc(t)}</button>`).join(""); for (const b of $('wishIdeas').querySelectorAll('.chip')) b.onclick = () => { $('wishIn').value = b.textContent; submitWish(); };
  $('wishIn').value = ""; setTimeout(()=>$('wishIn').focus(), 50); }
function closeWish(){ $('wishBox').style.display = 'none'; if (G.state==="paused") resume(); }
function wishFallback(text){ const t = text.toLowerCase(), m = [[/rain|storm|cloud|monsoon|flood|water/,"storm"],[/fast|speed|zoom|turbo|nitro|rocket|fly/,"turbo"],[/big|giant|huge|monster|truck|tank|hulk/,"giant"],[/banana|slip|slide|oil/,"bananas"],
  [/mango|missile|shoot|bomb|fire|attack|laser/,"mangoes"],[/heal|fix|repair|health|life|doctor/,"heal"],[/box|item|power|gift|loot/,"boxes"],[/freeze|stop|confuse|dizzy|crazy|drunk/,"freeze"],[/horn|loud|blast|push|scream|honk/,"horn"],[/swap|teleport|switch|first|leader/,"swap"]];
  const hit = m.find(([re])=>re.test(t)); const eff = hit ? hit[1] : pick(Math.random, Object.keys(WISH_FX));
  return { effect:eff, target:/leader|first|top/.test(t) ? "leader" : /near|closest/.test(t) ? "nearest" : "all", title:{ storm:"Monsoon Mayhem", turbo:"Turbo Auto", giant:"Monster Auto", bananas:"Banana Road", mangoes:"Mango Strike", heal:"Garage Fix", boxes:"Box Bonanza", freeze:"Dizzy Drivers", horn:"Mega Horn", swap:"Seat Swap" }[eff], line:"Wish granted, maga! Hold on to your meter!" }; }
async function submitWish(){ const text = clean($('wishIn').value, 120); if (!text) return; $('wishStatus').textContent = "The AI is thinking about your wish..."; $('wishGo').disabled = true;
  let w = await askAI("wish", { wish:text }, { timeout:9000 }); const live = !!(w && Object.hasOwn(WISH_FX, w.effect));
  if (live && !["all","leader","nearest"].includes(w.target)) w.target = "all";
  if (!live) w = wishFallback(text); w.title = clean(w.title, 30) || "AI Wish"; w.line = clean(w.line, 110);
  $('wishGo').disabled = false; $('wishBox').style.display = 'none'; AI.wish = 0; resume(); applyWish(w, text, live); }
function applyWish(w, text, live){ const P = G.player; if (!P.alive) return; const rivals = G.karts.filter(k=>k!==P && k.alive), dist = k => Math.hypot(k.x-P.x,k.z-P.z);
  const leader = rankKarts().find(k=>k!==P && k.alive), nearest = rivals.slice().sort((a,b)=>dist(a)-dist(b))[0];
  const tg = (w.target==="leader" ? [leader] : w.target==="nearest" ? [nearest] : rivals).filter(Boolean);
  switch (w.effect){
    case "storm": tg.forEach(k=>G.hazards.push({ kind:"rain", x:k.x, z:k.z, owner:P, age:0, life:8, r:6, seed:Math.random() })); break;
    case "turbo": P.boost = 7; P.shield = Math.max(P.shield, 5); break;
    case "giant": P.giant = 10; P.shield = Math.max(P.shield, 2); break;
    case "bananas": tg.forEach(k=>{ for (const o of [-1.5,1.5]) addHazard("banana", k.x+Math.sin(k.h)*7+Math.cos(k.h)*o, k.z+Math.cos(k.h)*7-Math.sin(k.h)*o, P, 14); }); break;
    case "mangoes": tg.slice(0,5).forEach(k=>{ const a = Math.atan2(k.x-P.x, k.z-P.z); G.shots.push({ kind:"mango", x:P.x+Math.sin(a)*1.8, z:P.z+Math.cos(a)*1.8, vx:Math.sin(a)*24, vz:Math.cos(a)*24, life:4, owner:P, bounced:0, t:0, target:k }); }); break;
    case "heal": P.hp = MAX_HP; burst(P.x,P.z,["#69f0ae","#fff"],16,5); break;
    case "boxes": G.crates.forEach(c=>c.cd=0); P.item = pick(Math.random, Object.keys(ITEMS)); P.itemCd = 0; updateItemUI(); break;
    case "freeze": tg.forEach(k=>{ k.stun = 3; k.vx *= 0.3; k.vz *= 0.3; popText(k.x,k.z-2,"DIZZY!","#b388ff"); }); break;
    case "horn": SFX.doom(); ring(P.x,P.z,"#ffd400",18); rivals.forEach(o=>{ const d = dist(o); if (d < 20){ const dx=o.x-P.x, dz=o.z-P.z, p=(1-d/20)*22+8; o.vx += dx/(d||1)*p; o.vz += dz/(d||1)*p; damage(o,P,15,"an AI Wish"); o.stun = 0.8; } }); break;
    case "swap": if (leader){ const x=P.x, z=P.z; P.x=leader.x; P.z=leader.z; leader.x=x; leader.z=z; ring(P.x,P.z,"#b388ff",4); ring(leader.x,leader.z,"#b388ff",4); } break; }
  ring(P.x,P.z,"#e040fb",7); SFX.pickup(); banner(w.title.toUpperCase()); popText(P.x,P.z-2.5,"WISH GRANTED!","#ea80fc",1.4);
  rjShow(w.line || "Wish granted!", live, live ? "AI WISH · LIVE" : "AI WISH");
  G.stats.wishes = (G.stats.wishes||[]).concat([{ text, effect:w.effect, title:w.title }]); }

// ---- AI COACH after the match ----
function aiCoach(place, won){ const box = $('resCoach'); if (!box) return; const S = G.stats, P = G.player, a = analysis();
  if (G.demo){ box.style.display='none'; return; } box.style.display='block';
  const facts = aiFacts();
  box.innerHTML = `<h4>🤖 AI coach</h4><p class="dim">${aiAvailable() ? "Claude is reviewing your match..." : ""}</p>`;
  const fallback = () => { box.innerHTML = `<h4>🤖 AI coach</h4><p><b>The AI's notes on you:</b> ${esc(facts.join(". ") || "Still learning, play another match.")}.</p><p><b>Next match:</b> ${a.tip}</p>`; };
  if (!aiAvailable() || AI.off){ fallback(); return; }
  const c = { area:MAP.name, difficulty:G.lv.name, place, won:!!won, kills:P.kills, deaths:P.deaths, damage:Math.round(S.damage), taken:Math.round(S.taken), pickups:S.pickups,
    patterns:a.patterns.replace(/<[^>]+>/g,""), adapted:a.adapted.replace(/<[^>]+>/g,""), facts, wishes:(S.wishes||[]).map(w=>w.title) };
  askAI("coach", c, { timeout:25000 }).then(r=>{ if (!r || !r.read){ fallback(); return; }
    box.innerHTML = `<h4>🤖 AI coach <i>LIVE AI</i></h4><p><b>${esc(clean(r.headline,60))}</b></p><p>${esc(clean(r.read,300))}</p><p><b>Next match:</b> ${esc(clean(r.next,200))}</p><div class="tip"><b>Tip:</b> ${esc(clean(r.tip,200))}</div>`; }); }

export { AI, aiCoach, aiEvent, aiHud, aiMatchStart, aiTick, closeWish, openWish, submitWish };
