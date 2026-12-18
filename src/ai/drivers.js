import { MAX_HP } from '../game/config.js';
import { profile, sumOf } from '../game/save.js';
import { PARK, SHORT, SITE, tileX, tileZ } from '../maps/geometry.js';
import { INTERSECTIONS, astar, grid, lineClear, nearestOpen } from '../maps/navigation.js';
import { G } from '../game/state.js';
import { useItem } from '../game/combat.js';
import { learner } from './memory.js';
import { convo, talk, talkLive } from '../audio/talk.js';
import { aiEvent } from './ai-layer.js';

// ---------------- 11. AI DRIVERS ----------------
// Each AI: perception (only what it can see or hear) -> utility scoring ->
// finite state machine (roam, collect, hunt, intercept, ambush, block,
// retreat, contest) -> A* path with personal costs -> same Kart physics.
function perceive(k, dt){
  const L = G.lv, ai = k.ai;
  for (const o of G.karts){ if (o===k || !o.alive) continue;
    const d = Math.hypot(o.x-k.x,o.z-k.z);
    // sees through open road only; hears autos within 16 m (engines and horns are loud)
    if (d < 16 || (d < L.sight && lineClear(k.x,k.z,o.x,o.z,0))) ai.mem.set(o, { x:o.x, z:o.z, vx:o.vx, vz:o.vz, t:G.time });
  }
  for (const [o,m] of ai.mem) if (!o.alive || G.time-m.t > 8) ai.mem.delete(o);
}
function costFor(k){
  const L = G.lv, key = k.persona.key, hz = (key==="manju"?2:1)*L.hazard;
  return (r,c) => { let cost = 1; const t = grid[r][c];
    if (t===SHORT||t===SITE||t===PARK) cost = key==="shankar" ? 0.55 : (L.id===1 ? 1.6 : 1.1);
    const x=tileX(c), z=tileZ(r);
    for (const p of G.potholes) if (Math.abs(p.x-x)<2.4 && Math.abs(p.z-z)<2.4) cost += 0.4*hz;
    for (const p of G.puddles) if (Math.hypot(p.x-x,p.z-z)<p.r) cost += 0.25*hz;
    for (const h of G.hazards) if (h.owner!==k && Math.abs(h.x-x)<2.2 && Math.abs(h.z-z)<2.2) cost += 0.7*hz;
    for (const b of G.traffic) if (Math.abs(b.x-x)<b.hx+2 && Math.abs(b.z-z)<b.hz+2) cost += 0.8*hz;
    if (key==="ravi") for (const o of G.karts) if (o!==k && o.alive && Math.abs(o.x-x)<5 && Math.abs(o.z-z)<5) cost += 0.6; // avoids congestion
    return cost; };
}
// utility-based choice of what to do next
function aiThink(k){
  const L = G.lv, P = k.persona, ai = k.ai, me = k;
  const options = [];
  for (const [o,m] of ai.mem){
    const d = Math.hypot(m.x-k.x,m.z-k.z), age = G.time-m.t;
    let u = (40/(d+10)) * P.agg * (1 - age/10); const why = [`${Math.round(d)} m away`];
    if (o.isPlayer){ u += L.adapt*0.9;
      // fairness: on easier levels only one or two autos gang up on you at a time (Gully King eases off too when you're struggling)
      const onYou = G.karts.filter(x=>x!==k && x.ai && x.alive && x.ai.goal && x.ai.goal.type==="hunt" && x.ai.goal.target===o).length;
      const cap = G.tactic && G.tactic.mode==="ease" ? 1 : [1,2,9][L.id-1];
      if (onYou >= cap){ u *= 0.35; why.push(`${onYou} already on you`); }
      if (G.tactic && G.tactic.mode==="press"){ u += 0.7; why.push("you're leading, so we press you"); } }
    if (o.hp < 50) why.push(`low health (${Math.round(o.hp)})`);
    if (k.item && k.item!=="shield") u *= 1.5;
    if (d < 14) u += 0.8;
    if (P.key==="ravi" || P.key==="chai") u += (1-o.hp/MAX_HP)*2.4;               // pick off weak autos
    if (P.key==="mani") u += 20/(d+5);
    if (P.key==="raju" && k.item && (k.item==="dung"||k.item==="pothole")) u += 0.8; // wants to get in front and lay traps
    if (k.lastKiller===o && G.time-k.lastKillerAt<40){ u += 1.2; why.push("knocked me out last time"); } // grudges
    if (L.id>1){ const leader = G.karts.reduce((a,b)=>b.kills>a.kills?b:a); if (leader===o && o.kills>0){ u += 0.5; why.push("is leading"); } }
    options.push({ type:"hunt", target:o, u, why:`hunt ${o.isPlayer?"you":o.short}: ${why.join(", ")}` });
  }
  if (!k.item && k.itemCd<=0) for (const c of G.crates){ if (c.cd>0) continue; const d=Math.hypot(c.x-k.x,c.z-k.z); let u = 1.6*P.box*30/(d+15); if (P.key==="chai") u *= 1.3; options.push({ type:"collect", crate:c, u, why:`collect: no power-up, box ${Math.round(d)} m away` }); }
  // contest the box you always grab (learned)
  const fav = L.adapt>0.5 ? learner.favCrate() : null;
  if (fav && !k.item && G.player.alive && !G.player.item){ options.push({ type:"contest", crate:fav, u: 1.4*L.adapt, why:"contest: the box you grab most often (learned)" }); }
  // tactical retreat when hurt (Hard, and cautious personalities)
  const low = 35*(P.risk<0.6?1.4:1);
  if (L.retreat && k.hp < low){ options.push({ type:"retreat", u: 2.6 - P.risk*1.2, why:`retreat: health ${Math.round(k.hp)} below ${Math.round(low)}` }); }
  // with nothing seen: roam, on smarter levels toward where you usually hang out (learned heat map)
  options.push({ type:"roam", u: 0.25, why:"roam: nobody in sight" });
  options.sort((a,b)=>b.u-a.u);
  ai.goal = options[0];
  // Rookie drivers make mistakes: now and then they ignore the best option and take a wrong turn
  if (L.id===1 && Math.random() < 0.12){ ai.goal = { type:"roam", u:0, why:"mistake: took a wrong turn (Rookie)" }; ai.roamPt = INTERSECTIONS[Math.floor(Math.random()*INTERSECTIONS.length)]; ai.roamUntil = G.time+2.5; ai.roamWhy = "wrong turn"; }
  ai.why = ai.goal.why; ai.options = options.slice(0,3);
}
// shared tactics between selected AIs
function tacticFor(L, p){
  if (L.id!==3 || G.time < 30) return { mode:"normal", why:"" };
  const best = Math.max(0, ...G.karts.filter(k=>k.ai).map(k=>k.kills));
  if (p.kills - best >= 2) return { mode:"press", why:`you lead by ${p.kills-best} KOs: every rival hunts you and they coordinate` };
  if (p.deaths >= 2 && p.kills === 0) return { mode:"ease", why:`you have ${p.deaths} deaths and no KOs: only one rival hunts you at a time` };
  return { mode:"normal", why:"" };
}
function director(){
  const L = G.lv, p = G.player; G.plans = []; G.tactic = tacticFor(L, p);
  if (!p.alive){ G.predicted = null; for (const k of G.karts) if (k.ai) k.ai.role = null; return; }
  // only AIs that currently know where you are may coordinate (no cheating)
  const informed = G.karts.filter(k=>k.ai && k.alive && k.ai.mem.has(p));
  const seen = informed.length ? informed.map(k=>k.ai.mem.get(p)).sort((a,b)=>b.t-a.t)[0] : null;
  for (const k of G.karts) if (k.ai) k.ai.role = null;
  if (!seen){ G.predicted = null; return; }
  const usePred = Math.random() < L.predict;
  const preds = usePred ? learner.predict(seen.x,seen.z,seen.vx,seen.vz) : [{ x:seen.x+seen.vx, z:seen.z+seen.vz, p:0.3, src:"velocity" }];
  G.predicted = preds[0]; G.predAll = preds;
  // ambush at your favourite shortcut exit (Shivu on Medium, anyone on Hard)
  if (L.adapt>0.5){
    const sg = learner.shortcutGuess(seen.x,seen.z,seen.vx,seen.vz, L.id===3?2:3);
    if (sg){ const pool = G.karts.filter(k=>k.ai && k.alive && (k.persona.key==="shivu" || L.id===3)).sort((a,b)=>Math.hypot(a.x-sg.x,a.z-sg.z)-Math.hypot(b.x-sg.x,b.z-sg.z));
      if (pool[0]){ pool[0].ai.role = { kind:"ambush", x:sg.x, z:sg.z, label:sg.name }; G.plans.push({ x:sg.x, z:sg.z, label:"ambush: "+sg.name, by:pool[0] });
        if (G.time-(G.lastAmbushCall||-99) > 15){ G.lastAmbushCall=G.time; G.stats.ambushes++; aiEvent("ambush", { by:pool[0].name, where:sg.name });
          // the driver really given the ambush role says it (a live AI line when available; it knows why it is there)
          const mate = G.karts.find(k=>k.ai && k.alive && k!==pool[0] && k.ai.goal && k.ai.goal.target===p);
          const why = `director: ambush role at ${sg.name} (you used it ${Math.round(profile.shortcuts[sg.id]||0)} times)`;
          if (!(mate && Math.random()<0.4 && convo("ambush", { a:pool[0], b:mate }, `${why}; ${mate.short} is hunting you at the same time`))) talkLive("route", pool[0], { where:sg.name, strategy:"ambush at your shortcut", why }); } } }
  }
  const hunters = informed.filter(k=>!k.ai.role && k.ai.goal && k.ai.goal.type==="hunt" && k.ai.goal.target===p).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));
  if (hunters.length>=2 && (Math.random() < L.coord+0.01 || G.tactic.mode==="press")){
    hunters[0].ai.role = { kind:"chase" };
    hunters[1].ai.role = { kind:"intercept", x:preds[0].x, z:preds[0].z }; G.plans.push({ x:preds[0].x, z:preds[0].z, label:"intercept", by:hunters[1] });
    if (hunters[2]){ const esc = L.adapt>0.5 ? learner.escapeBias() : null; let bx, bz;
      // screen-left of your heading vs screen-right
      if (esc && esc!=="straight"){ const a = seen.vx||seen.vz ? Math.atan2(seen.vx,seen.vz) : p.h; const side = esc==="right" ? a-1.2 : a+1.2; bx = seen.x+Math.sin(side)*14; bz = seen.z+Math.cos(side)*14; }
      else { const q = preds[1]||preds[0]; bx=q.x; bz=q.z; }
      hunters[2].ai.role = { kind:"block", x:bx, z:bz, label: esc?`your ${esc} escape`:"2nd exit" }; G.plans.push({ x:bx, z:bz, label:"block "+(esc?esc+" escape":"exit"), by:hunters[2] }); }
    if (G.time-(G.lastBoxCall||-99) > 20){ G.lastBoxCall=G.time; G.stats.boxIns++; aiEvent("boxin");
      const why = `director: ${hunters[0].short} chases, ${hunters[1].short} intercepts${hunters[2]?`, ${hunters[2].short} blocks`:""}`;
      if (hunters[2]) convo("boxin", { a:hunters[0], b:hunters[1] }, why); else if (!convo("intercept", { a:hunters[1], b:hunters[0] }, why)) talk("predict", hunters[1], { why }); }
  }
  // defensive player? push them out into the open (pressure)
  if (L.adapt>0.6 && learner.defensive()){ const free = informed.find(k=>!k.ai.role); if (free){ free.ai.role = { kind:"pressure" }; } }
}
function aiDrive(k, dt){
  const L = G.lv, ai = k.ai, p = G.player;
  perceive(k, dt);
  ai.thinkT -= dt; if (ai.thinkT<=0){ ai.thinkT = L.think*(0.8+Math.random()*0.4); aiThink(k); }
  let tx = k.x, tz = k.z, target = null, state = "roam";
  const role = ai.role, goal = ai.goal || { type:"roam" };
  if (role && (role.kind==="ambush"||role.kind==="intercept"||role.kind==="block") && Math.hypot(role.x-k.x,role.z-k.z) > 3){ tx=role.x; tz=role.z; state=role.kind; target = goal.target; }
  else if (role && role.kind==="ambush"){ state="ambush"; tx=role.x; tz=role.z; }
  else if (goal.type==="hunt" && ai.mem.has(goal.target)){
    target = goal.target; const m = ai.mem.get(target), d = Math.hypot(m.x-k.x,m.z-k.z), lead = L.predict*Math.min(1,d/20);
    tx = m.x+m.vx*lead; tz = m.z+m.vz*lead; state = role && role.kind==="pressure" ? "pressure" : "hunt";
    // keep a safe gap behind a player who drops dung a lot (learned)
    if (target.isPlayer && learner.dungUser() && L.adapt>0.5 && P_isBehind(k,target) && d < 14){ const a = Math.atan2(m.vx,m.vz); tx = m.x - Math.sin(a)*9 + Math.cos(a)*4; tz = m.z - Math.cos(a)*9 - Math.sin(a)*4; state = "cautious"; }
    // Gully King: don't waste health on a shielded player, wait it out at a safe distance
    if (target.isPlayer && L.id===3 && target.shield>0 && d < 18){ const a = Math.atan2(k.x-m.x,k.z-m.z); tx = m.x+Math.sin(a)*15; tz = m.z+Math.cos(a)*15; state = "waitshield"; }
    // Gully King vs a coconut player (learned): don't sit in front of you, come at you from the side
    else if (target.isPlayer && L.adapt>=1 && learner.favItem()==="coconut" && inFrontOf(target,k,0.35) && d < 30){ const a = target.h + (((k.idx%2)*2-1)*Math.PI/2); tx = k.x+Math.sin(a)*8; tz = k.z+Math.cos(a)*8; state = "sidestep"; }
    // Chai Chandra: hit and run
    if (k.persona.key==="chandra" && k.ai.justHit > 0){ tx = k.x + (k.x-m.x); tz = k.z + (k.z-m.z); state = "escape"; }
  }
  else if (goal.type==="collect" || goal.type==="contest"){ if (goal.crate.cd>0) ai.thinkT=0; tx=goal.crate.x; tz=goal.crate.z; state = goal.type; }
  else if (goal.type==="retreat"){ // go far from everyone you know about, toward a box if possible
    let fx=0, fz=0; for (const [o,m] of ai.mem){ const dx=k.x-m.x, dz=k.z-m.z, d=Math.hypot(dx,dz)||1; fx+=dx/d; fz+=dz/d; }
    tx = k.x + fx*20; tz = k.z + fz*20; state = "retreat";
  }
  else { // roam: smarter AIs patrol where YOU usually drive (heat map), others wander between intersections
    if (!ai.roamPt || Math.hypot(ai.roamPt[0]-k.x, ai.roamPt[1]-k.z) < 4 || G.time > ai.roamUntil){
      if (L.adapt>0.5 && G.adaptive && sumOf(profile.heat) > 30 && Math.random()<0.7){ const hz = profile.heat.map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]).slice(0,5); ai.roamPt = learner.zoneCenter(hz[Math.floor(Math.random()*hz.length)][1]); ai.roamWhy = "patrol your hot spot"; }
      else if (Math.random() < 0.6){ // follow the horns: drift toward a junction near where another auto is
        const others = G.karts.filter(o=>o!==k && o.alive), o = others[Math.floor(Math.random()*others.length)];
        if (o){ const nx = o.x+(Math.random()-0.5)*16, nz = o.z+(Math.random()-0.5)*16; let best=INTERSECTIONS[0], bd=1e9; for (const q of INTERSECTIONS){ const d=Math.hypot(q[0]-nx,q[1]-nz); if (d<bd){ bd=d; best=q; } } ai.roamPt = best; ai.roamWhy = "follow the horns"; }
        else { ai.roamPt = INTERSECTIONS[Math.floor(Math.random()*INTERSECTIONS.length)]; ai.roamWhy = "wander"; } }
      else { ai.roamPt = INTERSECTIONS[Math.floor(Math.random()*INTERSECTIONS.length)]; ai.roamWhy = "wander"; }
      ai.roamUntil = G.time + 8;
    }
    tx = ai.roamPt[0]; tz = ai.roamPt[1]; state = "roam";
  }
  ai.state = state; ai.tx = tx; ai.tz = tz;
  ai.justHit = Math.max(0, (ai.justHit||0) - dt);
  // weave if the player keeps attacking from behind (learned)
  let weave = 0;
  if (L.adapt>0.5 && learner.rearAttacker() && p.alive && ai.mem.has(p)){ const dx=p.x-k.x, dz=p.z-k.z, d=Math.hypot(dx,dz); if (d<18 && (Math.sin(k.h)*dx+Math.cos(k.h)*dz)/d < -0.5) { weave = Math.sin(G.time*3+k.idx)*0.7; ai.state = "evade"; } }
  // path
  ai.replan -= dt;
  if (ai.replan<=0){ ai.replan = L.replan*(0.8+Math.random()*0.4); const [sr,sc]=nearestOpen(k.x,k.z), [gr,gc]=nearestOpen(tx,tz); ai.path = astar(sr,sc,gr,gc,costFor(k)); ai.pi = 0; }
  let ax=tx, az=tz;
  if (ai.path && ai.path.length){
    while (ai.pi<ai.path.length-1 && Math.hypot(ai.path[ai.pi].x-k.x,ai.path[ai.pi].z-k.z)<3) ai.pi++;
    let j=ai.pi; for (let n=ai.pi+1;n<Math.min(ai.path.length,ai.pi+9);n++){ if (lineClear(k.x,k.z,ai.path[n].x,ai.path[n].z,1.3)) j=n; else break; }
    ax=ai.path[j].x; az=ai.path[j].z; if (j===ai.path.length-1 && lineClear(k.x,k.z,tx,tz,1.3)){ ax=tx; az=tz; }
  }
  if (target && (state==="hunt"||state==="pressure") && ai.mem.has(target)){ const m=ai.mem.get(target); if (Math.hypot(m.x-k.x,m.z-k.z) < 12 && lineClear(k.x,k.z,m.x,m.z,1.1)){ ax=m.x+m.vx*0.25; az=m.z+m.vz*0.25; } }
  let dx=ax-k.x, dz=az-k.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
  for (const c of G.cows){ const ex=k.x-c.x, ez=k.z-c.z, d=Math.hypot(ex,ez); if (d<5 && d>0.01){ dx+=ex/d*0.8; dz+=ez/d*0.8; } }
  if (L.id>1) for (const h of G.hazards){ if (h.owner===k) continue; const ex=k.x-h.x, ez=k.z-h.z, d=Math.hypot(ex,ez); if (d<5 && d>0.01){ dx+=ex/d*0.6*L.hazard/3; dz+=ez/d*0.6*L.hazard/3; } }
  const want = Math.atan2(dx,dz); let diff = want-k.h; while(diff>Math.PI) diff-=2*Math.PI; while(diff<-Math.PI) diff+=2*Math.PI;
  let steer = Math.max(-1,Math.min(1,-diff*2.4)) + weave, throttle = Math.abs(diff)>1.4 ? 0.35 : 1;
  if (state==="ambush" && Math.hypot(tx-k.x,tz-k.z) < 3){ throttle = 0; steer = 0; } // wait in position
  let drift = L.smart && Math.abs(diff)>0.7 && k.fwd>10;
  ai.lag += (steer-ai.lag)*Math.min(1, dt/Math.max(0.02,L.react)); steer = ai.lag;
  ai.stuckT += dt;
  if (ai.stuckT>1.2){ if (Math.hypot(k.x-ai.lx,k.z-ai.lz)<1.5 && k.spin<=0 && state!=="ambush"){ ai.revT=0.9; ai.replan=0; } ai.stuckT=0; ai.lx=k.x; ai.lz=k.z; }
  if (ai.revT>0){ ai.revT-=dt; throttle=-1; steer=-steer||1; drift=false; }
  k.step(dt, throttle, Math.max(-1,Math.min(1,steer)), drift);
  aiItems(k, target, dt);
}
const inFrontOf = (t, k, cone) => { const dx=k.x-t.x, dz=k.z-t.z, d=Math.hypot(dx,dz)||1; return (Math.sin(t.h)*dx+Math.cos(t.h)*dz)/d > Math.cos(cone); };
const P_isBehind = (k, t) => { const dx=k.x-t.x, dz=k.z-t.z, d=Math.hypot(dx,dz)||1, sp=Math.hypot(t.vx,t.vz)||1; return (dx*t.vx+dz*t.vz)/(d*sp) < -0.5; };
function aiItems(k, target, dt){
  const L=G.lv, ai=k.ai; if (!k.item) return; ai.itemT-=dt; if (ai.itemT>0) return; ai.itemT=0.25;
  const it=k.item, fx=Math.sin(k.h), fz=Math.cos(k.h); let near=0, behind=null;
  for (const [o,m] of ai.mem){ const dx=m.x-k.x, dz=m.z-k.z, d=Math.hypot(dx,dz)||1; if (d<8.5) near++; if (d<16 && (fx*dx+fz*dz)/d < -0.6) behind=o; }
  if (!L.smart){ const tm0 = target && ai.mem.get(target); if ((tm0 && Math.hypot(tm0.x-k.x,tm0.z-k.z)<16) || near>0 || Math.random()<0.02) useItem(k); return; }
  let go=false;
  const tm = target && ai.mem.get(target);
  if (tm){ const d=Math.hypot(tm.x-k.x,tm.z-k.z); let ang=Math.atan2(tm.x-k.x,tm.z-k.z)-k.h;
    if (it==="coconut"){ const tt=d/34, px=tm.x+tm.vx*tt*L.aim, pz=tm.z+tm.vz*tt*L.aim; ang=Math.atan2(px-k.x,pz-k.z)-k.h; while(ang>Math.PI) ang-=2*Math.PI; while(ang<-Math.PI) ang+=2*Math.PI;
      go = d<32 && Math.abs(ang) < 0.12+(1-L.aim)*0.15 && lineClear(k.x,k.z,tm.x,tm.z,0); }
    while(ang>Math.PI) ang-=2*Math.PI; while(ang<-Math.PI) ang+=2*Math.PI;
    if (it==="pothole") go = d<36 && Math.abs(ang)<0.9;                       // open it in the path of the rival ahead
  }
  if (it==="dung") go = !!behind || (k.persona.key==="thimma" && Math.random()<0.25);
  if (it==="pothole" && !go) go = !!behind;                                     // nobody ahead: drop it on the one chasing
  if (it==="shield") go = (k.hp<50 && near>0) || (L.adapt>=0.7 && learner.aggressive() && G.player.alive && Math.hypot(G.player.x-k.x,G.player.z-k.z)<10) || G.shots.some(s=>s.owner!==k && Math.hypot(s.x-k.x,s.z-k.z)<12);
  if (go) useItem(k);
}

export { aiDrive, director };
