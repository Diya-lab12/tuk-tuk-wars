import { settings } from '../game/save.js';
import { G } from '../game/state.js';

// ---------------- 14. EFFECTS ----------------
const parts = []; for (let i=0;i<220;i++) parts.push({ life:0 }); let pi = 0;
function burst(x,z,cols,n,spd){ const lim = settings.gfx==="high" ? n : Math.ceil(n/2); for (let i=0;i<lim;i++){ const p=parts[pi++%parts.length]; Object.assign(p,{ x, z, y:0.5, vx:(Math.random()-0.5)*spd*2, vz:(Math.random()-0.5)*spd*2, vy:Math.random()*spd, life:0.6+Math.random()*0.3, max:0.9, col:cols[i%cols.length], size:0.35+Math.random()*0.25 }); } }
function smoke(x,z,col,size=0.6){ const p=parts[pi++%parts.length]; Object.assign(p,{ x:x+(Math.random()-0.5)*0.5, z:z+(Math.random()-0.5)*0.5, y:0.6, vx:(Math.random()-0.5), vz:-1.5, vy:0, life:0.8, max:0.8, col, size, soft:true }); }
function ring(x,z,col,r,delay=0){ G.fx.push({ kind:"ring", x, z, col, r, t:-delay, life:0.55 }); }
function popText(x,z,text,col,scale=1){ const P=G.player; if (P && scale<1.2 && Math.hypot(x-P.x,z-P.z)>18) return; G.texts.push({ x, z, text, col, t:0, scale }); if (G.texts.length>14) G.texts.shift(); }
let shakeAmt = 0, flashT = 0; const shake = a => shakeAmt = Math.max(shakeAmt, a); const flash = t => flashT = t;
function addMark(x,z,h){ G.marks.push({ x, z, h, a:0.4 }); if (G.marks.length>260) G.marks.shift(); }

function updateFx(dt){
  for (const p of parts){ if (p.life<=0) continue; p.life-=dt; p.x+=p.vx*dt; p.z+=p.vz*dt; if (p.soft){ p.y+=dt*1.2; } else { p.vy-=16*dt; p.y=Math.max(0,p.y+p.vy*dt); } }
  for (const t of G.texts) t.t += dt; G.texts = G.texts.filter(t=>t.t<1);
  for (const m of G.marks) m.a = Math.max(0, m.a - dt*0.03);
  shakeAmt = Math.max(0, shakeAmt - dt*20); flashT = Math.max(0, flashT-dt);
}

export { addMark, burst, flash, flashT, parts, popText, ring, shake, shakeAmt, smoke, updateFx };
