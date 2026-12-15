import { MAX_HP } from '../game/config.js';
import { HALF, T, tileAt } from '../maps/geometry.js';
import { G } from '../game/state.js';
import { mapCanvas, rr } from './map-art.js';
import { shakeAmt } from './effects.js';
import { ART, DPR, H, THREE, W, cam, camera, ctx, perfTick, renderer, scene } from './renderer.js';
import { W3 } from './city.js';
import { sync3D } from './sync.js';
import { $ } from '../ui/hud.js';

// ---- camera ----
function camBlocked(x,z){ if (!ART.occ) return false; const [r,c]=tileAt(x,z); if (r<0||c<0||r>=T||c>=T) return true; return !!ART.occ[r*T+c]; }
function updateCam(dt){
  const P = G.player; if (!camera || window.__camOverride) return;
  let px,py,pz,lx,ly,lz;
  if (G.state==="menu"||G.state==="garage"||!P){ const a = G.time*0.06; px=Math.sin(a)*46; pz=Math.cos(a)*46; py=24; lx=0; ly=2; lz=0; cam.fov=55; }
  else {
    const vf = P.alive ? P.fwd : 0; let want = P.h; if (vf < -2) want = P.h; // stay behind the auto even when reversing
    let d = want - cam.yaw; while (d>Math.PI) d-=2*Math.PI; while (d<-Math.PI) d+=2*Math.PI; cam.yaw += d*Math.min(1, dt*(P.spin>0?1.2:3.6));
    const fx=Math.sin(cam.yaw), fz=Math.cos(cam.yaw), sp=Math.max(0,vf);
    { let back = 6.4 + sp*0.08, up = 3.3 + sp*0.03;
      // pull the camera in front of any building between it and the auto
      for (let s=1.5; s<=back; s+=0.5){ if (camBlocked(P.x-fx*s, P.z-fz*s)){ back = Math.max(2.6, s-0.6); up += (6.4-back)*0.35; break; } }
      px=P.x-fx*back; pz=P.z-fz*back; py=up; lx=P.x+fx*5; ly=1.1; lz=P.z+fz*5; cam.fov = 62 + Math.min(12, sp*0.45) + (P.boost>0?6:0); }
  }
  const k = G.state==="menu" ? 1 : Math.min(1, dt*7);
  cam.px += (px-cam.px)*k; cam.py += (py-cam.py)*k; cam.pz += (pz-cam.pz)*k; cam.lx += (lx-cam.lx)*Math.min(1,k*1.4); cam.ly += (ly-cam.ly)*k; cam.lz += (lz-cam.lz)*Math.min(1,k*1.4);
  if (G.state!=="playing" && G.state!=="paused" && G.state!=="countdown" && P && G.state!=="menu" && G.state!=="garage"){}
  let sx=0, sy=0; if (shakeAmt>0){ sx=(Math.random()-0.5)*shakeAmt*0.04; sy=(Math.random()-0.5)*shakeAmt*0.04; }
  camera.position.set(cam.px+sx, cam.py+sy, cam.pz); camera.lookAt(cam.lx, cam.ly, cam.lz);
  if (Math.abs(camera.fov-cam.fov)>0.1){ camera.fov += (cam.fov-camera.fov)*Math.min(1,dt*4); camera.updateProjectionMatrix(); }
  cam.x = P ? P.x : 0; cam.z = P ? P.z : 0;
}
function snapCam(){ const P=G.player; if (!P) return; cam.yaw=P.h; const fx=Math.sin(P.h), fz=Math.cos(P.h); cam.px=P.x-fx*6.4; cam.py=3.3; cam.pz=P.z-fz*6.4; cam.lx=P.x+fx*5; cam.ly=1.1; cam.lz=P.z+fz*5; }
const _v = { x:0, y:0, z:0 };
let _tv = null;
function toScreen(x,y,z){ if (!_tv) _tv = new THREE.Vector3(); const d = Math.hypot(x-camera.position.x, y-camera.position.y, z-camera.position.z); const v = _tv.set(x,y,z).project(camera); const behind = v.z > 1; return { x:(v.x+1)/2*W, y:(1-v.y)/2*H, behind, d }; }

// keep the sun's shadow box on what the camera sees: wide over the menu city, tighter (sharper) in a match
function followSun(){ const S = W3.sun; if (!S || !renderer.shadowMap.enabled) return; const L = S.light, wide = !G.player || G.state==="menu" || G.state==="garage";
  const ext = wide ? 64 : 34; if (S.ext !== ext){ const c = L.shadow.camera; c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix(); S.ext = ext; }
  let tx = 0, tz = 0; if (!wide){ const fx = cam.lx-cam.px, fz = cam.lz-cam.pz, f = Math.hypot(fx,fz)||1; tx = cam.lx+fx/f*13; tz = cam.lz+fz/f*13; }
  const q = 2*ext/L.shadow.mapSize.x; tx = Math.round(tx/q)*q; tz = Math.round(tz/q)*q; // move in whole shadow texels so shadow edges don't crawl
  L.target.position.set(tx, 0, tz); L.position.set(tx+S.dir.x*90, S.dir.y*90, tz+S.dir.z*90); L.target.updateMatrixWorld(); }
let _lastR = 0;
function render(){
  if (!renderer) return;
  { const now = performance.now(); if (_lastR && G.state==="playing") perfTick(Math.min(0.1,(now-_lastR)/1000)); _lastR = now; }
  sync3D(); if (W3.sky){ W3.sky.position.copy(camera.position); W3.sky.material.uniforms.time.value = performance.now()/1000; } followSun(); renderer.render(scene, camera);
  // overlay: rival names + health, floating texts, arrows to rivals you can't see
  ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,W,H);
  const P = G.player, playing = G.state==="playing" || G.state==="countdown";
  if (!playing && !G.demo) return;
  for (const k of G.karts){ if (k.isPlayer || !k.alive) continue; const s = toScreen(k.x, 2.6, k.z); if (s.behind || s.x<-40||s.x>W+40||s.y<-40||s.y>H+40 || s.d>70) continue;
    const sc = Math.max(0.55, Math.min(1.15, 14/s.d)); ctx.save(); ctx.translate(s.x, s.y); ctx.scale(sc,sc);
    ctx.font = "800 15px 'Baloo 2',sans-serif"; ctx.textAlign="center"; const w = ctx.measureText(k.short).width+14; ctx.fillStyle="rgba(0,0,0,.6)"; rr(ctx,-w/2,-30,w,20,8); ctx.fill(); ctx.fillStyle=k.color; ctx.fillText(k.short,0,-15);
    ctx.fillStyle="#222"; ctx.fillRect(-24,-6,48,6); ctx.fillStyle = k.hp>35?"#3ddc84":"#ff4d5e"; ctx.fillRect(-24,-6,48*Math.max(0,k.hp)/MAX_HP,6);
    if (k.ai){ const th = aiThought(k); if (th){ ctx.font="800 12px 'Baloo 2',sans-serif"; const tw = ctx.measureText(th[0]).width+12; ctx.fillStyle="rgba(0,0,0,.65)"; rr(ctx,-tw/2,3,tw,16,7); ctx.fill(); ctx.fillStyle=th[1]; ctx.fillText(th[0], 0, 15); } }
    ctx.restore(); }
  if (G.demo){ ctx.font="700 12px 'Baloo 2',sans-serif"; ctx.textAlign="center";
    for (const p of (G.predAll||[])){ const s=toScreen(p.x,0.5,p.z); if (s.behind) continue; ctx.fillStyle="#ff1744"; ctx.fillText(`${p.src} ${Math.round(p.p*100)}%`, s.x, s.y+18); }
    for (const pl of (G.plans||[])){ const s=toScreen(pl.x,2.4,pl.z); if (s.behind) continue; ctx.fillStyle=pl.by.color; ctx.fillText(pl.label, s.x, s.y-6); } }
  for (const tx of G.texts){ const k=tx.t/1.0, s=toScreen(tx.x, 2.2+k*1.5, tx.z); if (s.behind || s.d>45) continue; const sc=Math.max(0.6,Math.min(1.4,16/s.d));
    ctx.globalAlpha = Math.max(0,1-k); ctx.font = `800 ${Math.round(22*tx.scale*sc*(1+Math.min(0.3,tx.t*2)))}px 'Baloo 2',sans-serif`; ctx.textAlign="center"; ctx.lineWidth=4; ctx.strokeStyle="#000"; ctx.strokeText(tx.text,s.x,s.y); ctx.fillStyle=tx.col; ctx.fillText(tx.text,s.x,s.y); }
  ctx.globalAlpha = 1;
  if (G.state==="playing" && P){ for (const k of G.karts){ if (k.isPlayer || !k.alive) continue; const s = toScreen(k.x,1,k.z); const on = !s.behind && s.x>0&&s.x<W&&s.y>0&&s.y<H; if (on) continue;
      let dx = s.x-W/2, dy = s.y-H/2; if (s.behind){ dx=-dx; dy=Math.abs(dy)+H; } const a = Math.atan2(dy,dx), ex = Math.max(24,Math.min(W-24, W/2+Math.cos(a)*W)), ey = Math.max(60,Math.min(H-24, H/2+Math.sin(a)*H));
      ctx.save(); ctx.translate(ex,ey); ctx.rotate(a); ctx.fillStyle=k.color; ctx.strokeStyle="#000"; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(13,0); ctx.lineTo(-7,-9); ctx.lineTo(-7,9); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); } }
}
let miniBase = null, miniFor = null;
// what each rival is thinking, shown under its name (from its real AI state)
function aiThought(k){ const s = k.ai.state, tgt = k.ai.goal && k.ai.goal.target, you = tgt && tgt.isPlayer;
  return { hunt:[you?"🎯 HUNTING YOU":"🎯 HUNTING "+(tgt?tgt.short.toUpperCase():""),"#ff8a80"], ambush:["🪤 AMBUSH","#ffd54f"], intercept:["✂ CUTTING YOU OFF","#ffab40"], block:["🚧 BLOCKING YOUR ESCAPE","#ffab40"],
    pressure:["💢 PUSHING YOU","#ff8a80"], cautious:["👀 KEEPING A GAP","#80d8ff"], collect:["📦 GOING FOR A BOX","#b9f6ca"], contest:["📦 STEALING A BOX","#b9f6ca"], retreat:["💨 RUNNING AWAY","#cfd8dc"], escape:["💨 HIT AND RUN","#cfd8dc"],
    roam:[k.ai.roamWhy==="patrol your hot spot"?"🔎 PATROLLING YOUR SPOT":k.ai.roamWhy==="follow the horns"?"👂 FOLLOWING THE HORNS":"🔎 SEARCHING","#e0e0e0"] }[s] || null; }
function drawMini(){
  const m = $('mini'), g = m.getContext('2d'), S = m.width, sc = S/(2*HALF);
  if (!miniBase || miniFor !== mapCanvas || miniBase.width !== S){ miniBase = document.createElement('canvas'); miniBase.width = miniBase.height = S; const b = miniBase.getContext('2d'); b.imageSmoothingQuality = "high"; b.drawImage(mapCanvas, 0, 0, S, S); b.fillStyle="rgba(0,0,0,.25)"; b.fillRect(0,0,S,S); miniFor = mapCanvas; }
  g.drawImage(miniBase, 0, 0);
  const X = v => (v+HALF)*sc;
  for (const c of G.crates) if (c.cd<=0){ g.fillStyle="#ff3d7f"; g.fillRect(X(c.x)-2,X(c.z)-2,4,4); }
  if (G.predicted && G.predicted.p > 0.25 && !G.demo){ const px=X(G.predicted.x), pz=X(G.predicted.z), a=0.5+0.5*Math.sin(G.time*8); g.strokeStyle=`rgba(255,40,40,${0.6+0.4*a})`; g.lineWidth=2; g.beginPath(); g.arc(px,pz,5+a*2,0,7); g.stroke(); g.beginPath(); g.moveTo(px-3,pz-3); g.lineTo(px+3,pz+3); g.moveTo(px+3,pz-3); g.lineTo(px-3,pz+3); g.stroke(); }
  for (const pl of (G.plans||[])){ if (!pl.by) continue; g.fillStyle=pl.by.color; g.beginPath(); g.moveTo(X(pl.x),X(pl.z)-4); g.lineTo(X(pl.x)+3.5,X(pl.z)+3); g.lineTo(X(pl.x)-3.5,X(pl.z)+3); g.fill(); }
  for (const t of G.traffic){ g.fillStyle="#42a5f5"; g.fillRect(X(t.x-t.hx),X(t.z-t.hz),t.hx*2*sc+1,t.hz*2*sc+1); }
  for (const k of G.karts){ if (!k.alive) continue; if (k.isPlayer){ g.save(); g.translate(X(k.x),X(k.z)); g.rotate(-k.h); g.fillStyle="#F5C542"; g.strokeStyle="#fff"; g.lineWidth=1.3; g.beginPath(); g.moveTo(0,5.5); g.lineTo(-4,-3.5); g.lineTo(4,-3.5); g.closePath(); g.fill(); g.stroke(); g.restore(); continue; }
    g.fillStyle=k.color; g.beginPath(); g.arc(X(k.x),X(k.z),2.6,0,7); g.fill(); }
}

export { camBlocked, drawMini, render, snapCam, updateCam };
