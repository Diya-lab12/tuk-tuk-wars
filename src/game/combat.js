import { ITEMS, ITEM_KEYS, MAX_HP, RESPAWN } from './config.js';
import { isTouch, profile, prog } from './save.js';
import { SFX, buzz } from '../audio/audio.js';
import { HALF, T, tileAt, tileX, tileZ } from '../maps/geometry.js';
import { MAP } from '../maps/maps.js';
import { INTERSECTIONS, lineClear, nearestOpen, pillars, routeName, solidAt, solidTile, wallDist } from '../maps/navigation.js';
import { G } from './state.js';
import { PHYS } from '../physics/vehicle.js';
import { learner } from '../ai/memory.js';
import { endMatch } from './match.js';
import { burst, flash, popText, ring, shake, smoke } from '../rendering/effects.js';
import { addFeed, banner, callout, pickFlash, updateBoard, updateHUD, updateItemUI, voice } from '../ui/hud.js';
import { AI, aiEvent } from '../ai/ai-layer.js';
import { convo, talk } from '../audio/talk.js';

// ---------------- 9. POWER-UPS + COMBAT ----------------
let CRATE_SPOTS = [], STARTS = [];
// spread points over open road (farthest-point sampling), used for power-up boxes and start positions
function spreadPoints(n, minWall, seedPts){ const open=[]; for (let r=2;r<T-2;r++) for (let c=2;c<T-2;c++) if (!solidTile(r,c) && wallDist[r*T+c]>=minWall && Math.abs(tileX(c))<HALF-7 && Math.abs(tileZ(r))<HALF-7) open.push([tileX(c),tileZ(r)]);
  const out = seedPts.slice(); if (!out.length) out.push(open[Math.floor(open.length/2)]);
  while (out.length < n+seedPts.length){ let best=null, bd=-1; for (const p of open){ let d=1e9; for (const q of out) d=Math.min(d,Math.hypot(p[0]-q[0],p[1]-q[1])); if (d>bd){ bd=d; best=p; } } out.push(best); }
  return out.slice(seedPts.length ? seedPts.length : 0); }
function placeSpots(){ STARTS = spreadPoints(6, 3, []); CRATE_SPOTS = spreadPoints(MAP.id==="indira"?12:14, 2, STARTS.concat([[0,0]])); }
function spawnCrates(){ G.crates = CRATE_SPOTS.map(([x,z],i)=>{ const [r,c]=nearestOpen(x,z); return { x:tileX(c), z:tileZ(r), cd:0, idx:i }; }); }
function useItem(k){
  if (!k.item || !k.alive) return;
  const it = k.item; k.item = null; k.itemCd = ITEMS[it].cd;
  const fx=Math.sin(k.h), fz=Math.cos(k.h), near = Math.hypot(k.x-G.player.x,k.z-G.player.z) < 32;
  if (k.isPlayer){ G.stats.itemsUsed[it]=(G.stats.itemsUsed[it]||0)+1; profile.items[it]=(profile.items[it]||0)+1; }
  if (it==="shield"){ k.shield = 5; k.spin = 0; k.skid = 0; if (near) SFX.shield(); if (k.isPlayer) popText(k.x,k.z-2,"POLICE!","#90caf9"); }
  else if (it==="dung"){ addHazard("dung", k.x-fx*2.6, k.z-fz*2.6, k, 12); if (near) SFX.splat(); }
  else if (it==="coconut"){ for (let i=0;i<3;i++) setTimeout(()=>{ if (k.alive && G.state==="playing") fireCoconut(k,(i-1)*0.07); }, i*140); if (k.isPlayer) G.stats.coconutsFired += 3; }
  else if (it==="pothole"){ // open it where the nearest rival ahead will be in half a second; with nobody ahead, drop it behind you
    let best=null, bd=1e9; for (const o of G.karts){ if (o===k || !o.alive) continue; const d=Math.hypot(o.x-k.x,o.z-k.z); let a=Math.atan2(o.x-k.x,o.z-k.z)-k.h; while(a>Math.PI) a-=2*Math.PI; while(a<-Math.PI) a+=2*Math.PI; if (Math.abs(a)<1.0 && d<40 && d<bd){ bd=d; best=o; } }
    const px = best ? best.x+best.vx*0.5 : k.x-fx*3.2, pz = best ? best.z+best.vz*0.5 : k.z-fz*3.2;
    addHazard("pothole", px, pz, k, 15); burst(px,pz,["#5f5f5f","#8d8d8d","#a1887f"],14,6); ring(px,pz,"#bdbdbd",3); if (near) SFX.crack(); if (k.isPlayer) popText(k.x,k.z-2,best?"POTHOLE!":"POTHOLE BEHIND!","#eeeeee",1.1); }
  if (k.isPlayer){ updateItemUI(); buzz(25); }
  if (k.ai){ k.ai.lastItem = it; if (near) talk("item", k, { why:`used a ${ITEMS[it].name} ${Math.round(Math.hypot(k.x-G.player.x,k.z-G.player.z))} m from you` }); }
}
function fireCoconut(k, spread){ let base=k.h;
  if (k.isPlayer){ // aim assist: snap toward the nearest rival you can see in front of you
    let best=null, bd=1e9; for (const o of G.karts){ if (o===k || !o.alive) continue; const d=Math.hypot(o.x-k.x,o.z-k.z); if (d>34) continue; let a=Math.atan2(o.x-k.x,o.z-k.z)-k.h; while(a>Math.PI) a-=2*Math.PI; while(a<-Math.PI) a+=2*Math.PI; if (Math.abs(a)<0.5 && d<bd && lineClear(k.x,k.z,o.x,o.z,0)){ bd=d; best=o; } }
    if (best){ const tt=bd/34; base=Math.atan2(best.x+best.vx*tt-k.x, best.z+best.vz*tt-k.z); } }
  const h=base+spread, sp=32+Math.max(0,k.fwd); G.shots.push({ x:k.x+Math.sin(h)*1.8, z:k.z+Math.cos(h)*1.8, vx:Math.sin(h)*sp, vz:Math.cos(h)*sp, life:2.2, owner:k, bounced:0, t:0 }); if (Math.hypot(k.x-G.player.x,k.z-G.player.z)<32) SFX.coconut(); }
function addHazard(kind,x,z,owner,life){ if (solidAt(x,z)){ const [r,c]=nearestOpen(x,z); x=tileX(c); z=tileZ(r); } G.hazards.push({ kind, x, z, owner, age:0, life, r: kind==="dung"?1.3:kind==="pothole"?1.5:0.8, seed:Math.random() }); if (G.hazards.length>16) G.hazards.shift(); }
// damage() returns true when it really hurt. src = attacking kart, or null for the environment
function damage(t, src, amt, cause){
  if (!t.alive || t.invuln>0) return false;
  if (t.shield>0){ ring(t.x,t.z,"#4fc3ff",3); popText(t.x,t.z-2,"BLOCKED","#90caf9"); if (t.isPlayer) prog.counters.shieldBlocks=(prog.counters.shieldBlocks||0)+1; return false; }
  t.hp -= amt; t.taken += amt; t.hurtT = 0.2;
  if (src && src!==t){ t.lastHitBy = src; t.lastHitAt = G.time; src.damage += amt;
    if (src.isPlayer){ G.stats.damage += amt; const dx=src.x-t.x, dz=src.z-t.z, d=Math.hypot(dx,dz)||1; if ((Math.sin(t.h)*dx+Math.cos(t.h)*dz)/d < -0.3){ G.stats.rear++; profile.rear.behind++; } else profile.rear.front++; }
    if (t.ai) t.ai.mem.set(src, { x:src.x, z:src.z, vx:src.vx, vz:src.vz, t:G.time }); // you feel who hit you
  }
  if (t.isPlayer || (src && src.isPlayer)) G.hitStop = Math.max(G.hitStop||0, amt>=15 ? 0.085 : 0.05); // a freeze-frame sells the hit
  if (t.isPlayer){ G.stats.taken += amt; shake(7); flash(0.3); buzz(40); learner.onHit(t); }
  if (t.isPlayer || (src && src.isPlayer) || Math.hypot(t.x-G.player.x,t.z-G.player.z)<28) SFX.hit();
  burst(t.x,t.z,["#fff","#ffd400"],6,5); if (t.isPlayer || (src && src.isPlayer)) popText(t.x+(Math.random()-0.5),t.z-1.5,"-"+amt, t.isPlayer?"#ff5252":"#ffeb3b",1.25);
  if (src && src.isPlayer && !t.isPlayer){ shake(4); buzz(15); }
  if (t.hp>0 && src && src!==t){ // the drivers react to real hits
    if (t.isPlayer && src.ai) talk("hit", src, { why:`hit you with ${cause||"a ram"} for ${amt}` });
    else if (src.isPlayer && t.ai) talk("hurt", t, { why:`you hit it with ${cause||"a ram"} for ${amt}` }); }
  if (t.hp<=0) eliminate(t, src, cause);
  if (t.isPlayer) updateHUD();
  return true;
}
function eliminate(t, src, cause){
  t.alive=false; t.hp=0; t.deaths++; t.respawnT=RESPAWN; t.item=null;
  const killer = (src && src!==t) ? src : (t.lastHitBy && G.time-t.lastHitAt<6 ? t.lastHitBy : null);
  if (killer) killer.kills++;
  burst(t.x,t.z,["#ff7043","#ffd400","#555","#fff"],24,10); ring(t.x,t.z,"#ff7043",5); popText(t.x,t.z-2,"KHATAM!","#ff7043",1.6); SFX.ko();
  t.lastKiller = killer; t.lastKillerAt = G.time;
  if (t.isPlayer || (killer && killer.isPlayer)) G.slowT = 0.7; // short slow-mo on knockouts you're part of
  addFeed(killer ? `${killer.short} knocked out ${t.short}` : `${t.short} got wrecked by ${cause||"traffic"}`);
  if (killer && killer.isPlayer){ banner("KNOCKOUT!", "+1 KO"); popText(t.x,t.z-3.2,"+1 KO","#ffd400",2); shake(9); G.hitStop = 0.14; buzz([30,40,60]); AI.wish = Math.min(1, AI.wish+0.25); }
  if (!G.tut) aiEvent(t.isPlayer ? "player_ko" : (killer && killer.isPlayer) ? "player_kill" : "rival_ko", { t, killer, cause });
  if (!G.tut){ if (t.isPlayer && killer && killer.ai) talk("ko_player", killer, { why:`knocked you out with ${cause||"a ram"}` });
    else if (t.ai && killer && killer.isPlayer) talk("ko_self", t, { why:`you knocked it out with ${cause||"a ram"}` });
    else if (t.ai && killer && killer.ai && Math.hypot(t.x-G.player.x,t.z-G.player.z) < 45) convo("rival_ko", { a:killer, b:t }, `${killer.short} knocked out ${t.short} near you`); }
  if (t.isPlayer){ G.lives--; G.stats.deathCauses.push(cause || (killer?killer.short:"traffic")); { const [r,c] = tileAt(t.x,t.z); G.stats.deathRoutes.push(routeName(r,c)); } G.stats.lifeTimes.push(G.time-G.stats.lifeStart);
    const key = Math.round(t.x/12)+","+Math.round(t.z/12); profile.deathSpots[key]=(profile.deathSpots[key]||0)+1;
    if (G.lives<=0) setTimeout(()=>endMatch("lives"), 1400); }
  updateHUD(); updateBoard();
}
function respawn(k){
  let best=INTERSECTIONS[0], bd=-1;
  for (const [x,z] of INTERSECTIONS){ if (solidAt(x,z)) continue; let d=1e9; for (const o of G.karts) if (o!==k && o.alive) d=Math.min(d,Math.hypot(o.x-x,o.z-z)); d+=Math.random()*8; if (d>bd){ bd=d; best=[x,z]; } }
  Object.assign(k,{ x:best[0], z:best[1], vx:0, vz:0, hp:MAX_HP, alive:true, invuln:2.5, spin:0, skid:0, stun:0, boost:0, shield:0, lastHitBy:null });
  k.h = Math.atan2(-k.x,-k.z);
  if (k.isPlayer){ G.stats.lifeStart = G.time; updateHUD(); }
  if (k.ai){ k.ai.path=null; k.ai.replan=0; k.ai.state="roam"; if (G.state==="playing" && Math.random()<0.5) talk("respawn", k, { why:"back on the road after a knockout" }); }
}
function updateCombat(dt){
  for (const c of G.crates){ if (c.cd>0){ c.cd-=dt; continue; }
    for (const k of G.karts){ if (!k.alive || k.item || k.itemCd>0) continue;
      if (Math.hypot(k.x-c.x,k.z-c.z) < PHYS.r+1.4){ k.item = G.tut ? "coconut" : ITEM_KEYS[Math.floor(Math.random()*ITEM_KEYS.length)]; c.cd=4; burst(c.x,c.z,["#ff3d7f","#ffb300","#fff"],k.isPlayer?26:8,k.isPlayer?9:5); if (k.isPlayer) ring(c.x,c.z,"#ff3d7f",4);
        if (k.isPlayer){ SFX.pickup(); buzz(20); pickFlash(); G.noItemT = 0; updateItemUI(); G.pickHint=(G.pickHint||0)+1; if (G.pickHint<=2) callout("Power-up", `You got ${ITEMS[k.item].name}! ${isTouch?"Tap the glowing button":"Press Space"} to use it.`, 3500); profile.crates[c.idx]=(profile.crates[c.idx]||0)+1; G.stats.pickups++; popText(k.x,k.z-2,ITEMS[k.item].short+"!","#ffeb3b"); }
        else if (k.ai && Math.hypot(k.x-G.player.x,k.z-G.player.z) < 35) talk("pickup", k, { why:"grabbed a ? box near you" });
        break; } } }
  for (const hz of G.hazards){ hz.age+=dt; if (hz.age>hz.life){ hz.dead=true; continue; }
    if (hz.kind==="dung" && Math.random()<dt*3) G.fx.push({ kind:"stink", x:hz.x+(Math.random()-0.5), z:hz.z, t:0, life:1.2 });
    if (hz.kind==="rain"){ for (const k of G.karts){ if (!k.alive || k===hz.owner || k.shield>0) continue; if (Math.hypot(k.x-hz.x,k.z-hz.z) < hz.r){ const f=Math.exp(-0.9*dt); k.vx*=f; k.vz*=f; if (hz.owner){ k.lastHitBy=hz.owner; k.lastHitAt=G.time; } } } if (Math.random()<dt*25) smoke(hz.x+(Math.random()-0.5)*hz.r*1.6, hz.z+(Math.random()-0.5)*hz.r*1.6, "#9ecbff", 0.25); continue; }
    for (const k of G.karts){ if (!k.alive || (k===hz.owner && hz.age<1)) continue;
      if (Math.hypot(k.x-hz.x,k.z-hz.z) < PHYS.r+hz.r){ if (hz.kind==="pothole"){ hz.hits = hz.hits || new Set(); if (hz.hits.has(k)) continue; hz.hits.add(k); } else hz.dead=true; // a pothole stays; each auto falls in once
        if (k.shield>0){ ring(k.x,k.z,"#4fc3ff",3); if (k.isPlayer) prog.counters.shieldBlocks=(prog.counters.shieldBlocks||0)+1; break; }
        if (hz.kind==="dung"){ k.spin=1.5; damage(k, hz.owner===k?null:hz.owner, 15, "a Cow Dung Bomb"); SFX.splat(); burst(hz.x,hz.z,["#6b4423","#8d6e63"],12,6); popText(hz.x,hz.z-1.5,"SPLAT!","#a1887f",1.2);
          if (hz.owner && hz.owner.isPlayer && k!==hz.owner){ prog.counters.dungTraps=(prog.counters.dungTraps||0)+1; G.stats.trapHits++; } }
        else if (hz.kind==="pothole"){ k.vx*=0.15; k.vz*=0.15; k.bounce=0.5; k.wob=0.3; damage(k, hz.owner===k?null:hz.owner, 20, "a Pothole"); SFX.bonk(); burst(hz.x,hz.z,["#5f5f5f","#8d8d8d","#a1887f"],12,5); popText(hz.x,hz.z-1.5,"THUD!","#eeeeee",1.2);
          if (hz.owner && hz.owner.isPlayer && k!==hz.owner){ prog.counters.potholeTraps=(prog.counters.potholeTraps||0)+1; G.stats.trapHits++; } }
        else { k.skid=2; k.vx += Math.cos(k.h)*6*(Math.random()<0.5?1:-1); k.vz -= Math.sin(k.h)*6; SFX.slip(); popText(hz.x,hz.z-1.5,"SKIIID!","#ffe135",1.1); if (hz.owner && hz.owner.isPlayer && k!==hz.owner) G.stats.trapHits++; if (hz.owner && hz.owner!==k){ k.lastHitBy = hz.owner; k.lastHitAt = G.time; } }
        if (k.ai && Math.hypot(k.x-G.player.x,k.z-G.player.z) < 40) talk("slip", k, { why:`drove into ${hz.kind==="dung"?"a dung bomb":hz.kind==="pothole"?"a pothole":"a banana peel"}` });
        if (k.isPlayer) voice(null,null, hz.kind==="dung"?"Ayyo! Gobar on the wheels!":hz.kind==="pothole"?"Ayyo, pothole! Classic Bengaluru road.":"Banana! Full skid!");
        break; } } }
  G.hazards = G.hazards.filter(h=>!h.dead);
  for (const s of G.shots){
    s.life-=dt; s.t+=dt;
    if (s.kind==="mango" && s.target && s.target.alive){ const sp=Math.hypot(s.vx,s.vz), want=Math.atan2(s.target.x-s.x, s.target.z-s.z); let cur=Math.atan2(s.vx,s.vz), d=want-cur; while(d>Math.PI) d-=2*Math.PI; while(d<-Math.PI) d+=2*Math.PI; cur += Math.max(-4.2*dt, Math.min(4.2*dt, d)); s.vx=Math.sin(cur)*sp; s.vz=Math.cos(cur)*sp; if (Math.random()<0.5) smoke(s.x,s.z,"#ffcc80",0.25); }
    let nx=s.x+s.vx*dt, nz=s.z+s.vz*dt, hitWall=false;
    if (solidAt(nx,s.z)){ s.vx=-s.vx*0.85; nx=s.x; hitWall=true; } if (solidAt(s.x,nz)){ s.vz=-s.vz*0.85; nz=s.z; hitWall=true; }
    for (const p of pillars){ const dx=nx-p.x, dz=nz-p.z, d=Math.hypot(dx,dz); if (d<p.r+0.4){ const vn=(s.vx*dx+s.vz*dz)/d; s.vx-=2*vn*dx/d; s.vz-=2*vn*dz/d; nx=s.x; nz=s.z; hitWall=true; } }
    for (const t of G.traffic){ if (Math.abs(nx-t.x)<t.hx && Math.abs(nz-t.z)<t.hz){ s.life=0; burst(nx,nz,["#fff","#8bc34a"],6,4); SFX.crack(); } } // buses are cover
    if (hitWall){ s.bounced++; SFX.bonk(); if (s.bounced>1) s.life=0; }
    s.x=nx; s.z=nz;
    for (const k of G.karts){ if (!k.alive || k===s.owner) continue; if (Math.hypot(k.x-s.x,k.z-s.z) < PHYS.r+0.45){ s.life=0; if (damage(k,s.owner,s.kind==="mango"?22:15,s.kind==="mango"?"a Mango Missile":"a Coconut")){ k.vx+=s.vx*0.2; k.vz+=s.vz*0.2; if (s.owner.isPlayer) G.stats.coconutHits++; } SFX.crack(); burst(s.x,s.z,["#fff","#8bc34a","#6d4c41"],8,6); popText(s.x,s.z-1,"CRACK!","#c5e1a5"); break; } }
    if (s.life<=0) s.dead=true;
  }
  G.shots = G.shots.filter(s=>!s.dead);
}

export { CRATE_SPOTS, STARTS, addHazard, damage, placeSpots, respawn, spawnCrates, updateCombat, useItem };
