import { ITEMS, MATCH_TIME, NEED_RANK } from './config.js';
import { isTouch, prog } from './save.js';
import { A, SFX, buzz, musicTick, tone } from '../audio/audio.js';
import { G, input } from './state.js';
import { PHYS } from '../physics/vehicle.js';
import { surface, updateStreets } from './streets.js';
import { damage, respawn, updateCombat, useItem } from './combat.js';
import { learner } from '../ai/memory.js';
import { aiDrive, director } from '../ai/drivers.js';
import { endMatch } from './match.js';
import { addMark, flashT, popText, shake, smoke, updateFx } from '../rendering/effects.js';
import { drawMini, render, updateCam } from '../rendering/camera.js';
import { $, callout, checkRotate, demoPanel, hint, pop, setPlaying, showGoal, showScreen, updateBoard, updateHUD, updateItemUI } from '../ui/hud.js';
import { tutorialTick } from './tutorial.js';
import { playerControl } from '../controls/input.js';
import { aiHud, aiTick } from '../ai/ai-layer.js';
import { talkStop, tickTalk } from '../audio/talk.js';

// ---------------- 18. MAIN LOOP ----------------
// first-match tips; the first three are skipped once you have played the tutorial
const TUTORIAL = [
  [0.6, () => isTouch ? "Hold the left side to drive. Slide left or right to steer, pull down to reverse." : "W or Up to drive, A/D or Left/Right to steer, S to brake. Shift drifts."],
  [6, () => "Drive into the pink ? boxes to grab a power-up, then " + (isTouch ? "tap the big button." : "press Space.")],
  [12, () => "Ram rival autos at speed to hurt them. Knock them out to score!"],
  [18, () => "Watch the leaderboard. Finish top " + NEED_RANK[G.lv.id-1] + " to clear this level."],
];
function tutorial(){
  if (prog.tutDone || G.demo) return; G.tutI = G.tutI||0; if (prog.tutorialDone && G.tutI < 3) G.tutI = 3;
  const step = TUTORIAL[G.tutI]; if (step && G.time >= step[0]){ callout("How to play", step[1](), 5200); G.tutI++; }
}
// nudges: no power-up for 8 s, or one held for 10 s without using it
function hints(dt){
  const P = G.player; if (G.demo || !P.alive) return;
  if (P.item){ G.noItemT = 0; G.holdT += dt; } else { G.holdT = 0; if (P.itemCd <= 0) G.noItemT += dt; }
  if (G.time - G.hintT < 14) return;
  if (G.noItemT > 8){ G.hintT = G.time; hint("Grab a ? box! Follow the pink arrow."); }
  else if (G.holdT > 10){ G.hintT = G.time; hint(`Use your ${ITEMS[P.item].name}! ${isTouch ? "Tap the big button." : "Press SPACE."}`); }
}
function update(dt){
  G.time += dt; if (G.tut) tutorialTick(dt); else { tutorial(); hints(dt); }
  const P = G.player;
  if (P.alive){ const c = playerControl(P); surface(P); P.step(dt,c.throttle,c.steer,c.drift); if (!G.tut) learner.observe(P,dt);
    if (input.fire){ input.fire=false; if (P.item) useItem(P); }
    if (input.horn){ input.horn=false; if (G.time-G.lastHonk>0.4){ G.lastHonk=G.time; SFX.horn(prog.horn); popText(P.x,P.z-2,"POM POM!","#fff",0.8); } } }
  else { input.fire=false; input.horn=false; }
  if (!G.tut){ G.dirT -= dt; if (G.dirT<=0){ G.dirT=0.6; director(); } }
  for (const k of G.karts){
    if (!k.alive){ k.respawnT-=dt; if (k.respawnT<=0 && (!k.isPlayer || G.lives>0)) respawn(k); continue; }
    if (k.ai){ surface(k); aiDrive(k,dt); }
    if (k.boost>0 && Math.random()<0.5) smoke(k.x-Math.sin(k.h)*1.3, k.z-Math.cos(k.h)*1.3, "#f5f5f5", 0.4);
    if (k.hp<35 && Math.random()<dt*8) smoke(k.x, k.z, "#555", 0.5); // damage smoke
    if (k.ramCd>0) k.ramCd-=dt;
    if ((k.drifting||k.slip>4.5) && k.speed>6){ k.markT-=dt; if (k.markT<=0){ k.markT=0.05; const rx=Math.cos(k.h)*0.8, rz=-Math.sin(k.h)*0.8, bx=k.x-Math.sin(k.h)*0.8, bz=k.z-Math.cos(k.h)*0.8; addMark(bx+rx,bz+rz,k.h); addMark(bx-rx,bz-rz,k.h); if (Math.random()<0.5) smoke(bx,bz,"#d8cdb8",0.35); } if (k.isPlayer && Math.random()<0.03) SFX.skid(); }
  }
  // rams: whoever drives into the other deals the damage (turbo = 20)
  const ks=G.karts;
  for (let i=0;i<ks.length;i++) for (let j=i+1;j<ks.length;j++){
    const a=ks[i], b=ks[j]; if (!a.alive||!b.alive) continue; const dx=b.x-a.x, dz=b.z-a.z, d=Math.hypot(dx,dz), m=PHYS.r*2;
    if (d<m && d>0){ const nx=dx/d, nz=dz/d, push=(m-d)/2; a.x-=nx*push; a.z-=nz*push; b.x+=nx*push; b.z+=nz*push;
      const rel=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
      if (rel>0){ const imp=rel*0.9; a.vx-=nx*imp; a.vz-=nz*imp; b.vx+=nx*imp; b.vz+=nz*imp;
        const aInto=(a.vx*nx+a.vz*nz) > -(b.vx*nx+b.vz*nz), att=aInto?a:b, vic=aInto?b:a;
        if (rel>4.5 && (vic.ramCd||0)<=0){ vic.ramCd = 0.6; const dmg = att.giant>0 ? 28 : att.boost>0 ? 20 : Math.max(5,Math.min(14,Math.round(rel*1.1)));
          damage(vic, att, dmg, att.boost>0?"a turbo ram":"a ram"); if (att.ai) att.ai.justHit = 2; if (a.isPlayer||b.isPlayer){ shake(5); buzz(30); } } }
      a.collide(); b.collide(); }
  }
  updateCombat(dt); updateStreets(dt,true);
  for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f=>f.t<f.life);
  if (!G.tut && G.time >= MATCH_TIME) endMatch("time");
  if (A){ const sp=P.alive?Math.abs(P.fwd):0, f=55+sp*6+(P.boost>0?30:0); A.engine.o1.frequency.setTargetAtTime(f,A.ctx.currentTime,0.05); A.engine.o2.frequency.setTargetAtTime(f*0.5,A.ctx.currentTime,0.05); A.engine.eg.gain.setTargetAtTime(P.alive?0.05+sp*0.004:0,A.ctx.currentTime,0.1); }
  if (Math.random()<dt*0.35){ const f=300+Math.random()*250; tone([f,f*1.02],0.18,"square",0.05,1,"amb"); }
}
let last=performance.now(), hudT=0;
function frame(now){
  requestAnimationFrame(frame);
  const dt = Math.min(0.05,(now-last)/1000); last=now;
  if (G.state==="countdown"){ const b=Math.ceil(G.countT); G.countT-=dt; const a=Math.ceil(G.countT); const c=$('count'), txt = G.countT>0.2 ? String(a) : "GO!";
    c.style.display='flex'; if (c.textContent!==txt){ c.textContent=txt; c.classList.toggle('go', txt==="GO!"); pop(c); if (txt==="GO!") SFX.tick(880); else SFX.tick(440); }
    if (G.countT<=0){ c.style.display='none'; c.textContent=""; G.state="playing"; setPlaying(true); G.stats.lifeStart=0; if (!G.demo) showGoal(); } checkRotate(); }
  if (G.state==="playing"){
    if (G.hitStop>0) G.hitStop -= dt; // freeze-frame on big hits: the world holds still for a few frames
    else { update(G.slowT>0 ? dt*0.35 : dt); G.slowT = Math.max(0,(G.slowT||0)-dt); }
    if (!G.tut) aiTick(dt); hudT-=dt; if (hudT<=0){ hudT=0.12; drawMini(); updateBoard(); updateHUD(); demoPanel(); if (!G.tut) aiHud();
      const rem=Math.max(0,MATCH_TIME-G.time); $('timer').textContent=`${Math.floor(rem/60)}:${String(Math.floor(rem%60)).padStart(2,"0")}`; $('timer').classList.toggle('hurry',rem<30);
      const P=G.player; $('fireCd').style.setProperty('--p',(P.itemCd>0?P.itemCd/2*100:0)+"%"); if (!P.item) updateItemUI();
      const rs=$('respawn'); if (!P.alive && G.lives>0){ rs.style.display='flex'; rs.textContent=`Back on the road in ${Math.ceil(P.respawnT)}...`; } else rs.style.display='none';
      $('hitflash').style.boxShadow = `inset 0 0 80px 30px rgba(255,40,40,${flashT>0?0.5:0})`; }
    musicTick();
  } else if (G.state!=="paused"){ G.time += dt; if (G.traffic.length) updateStreets(dt,false); musicTick(); }
  tickTalk(dt); updateFx(dt); updateCam(dt); render();
}
function pause(){ if (G.state!=="playing") return; G.state="paused"; talkStop(); showScreen('sPause'); }
function resume(){ showScreen(null); G.state="playing"; last=performance.now(); }

export { frame, pause, resume, update };
