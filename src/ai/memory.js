import { profile, prog, sumOf, topOf } from '../game/save.js';
import { HALF, tileAt } from '../maps/geometry.js';
import { SHORTCUTS, scName } from '../maps/maps.js';
import { routeName, scAt } from '../maps/navigation.js';
import { G } from '../game/state.js';
import { talkLive } from '../audio/talk.js';

// ---------------- 10. AI MEMORY: learning YOU from real telemetry ----------------
const learner = {
  size: 2*HALF/8, prev:-1, cur:-1, sc:null, scEnter:null, pendingEscape:null,
  zone(x,z){ const zx=Math.max(0,Math.min(7,Math.floor((x+HALF)/this.size))), zz=Math.max(0,Math.min(7,Math.floor((z+HALF)/this.size))); return zz*8+zx; },
  zoneCenter(i){ return [-HALF+this.size*(i%8+0.5), -HALF+this.size*(Math.floor(i/8)+0.5)]; },
  reset(){ this.prev=-1; this.cur=-1; this.sc=null; this.pendingEscape=null; },
  bump(t,key,next,x,z){ const row=t[key]||(t[key]={}); for (const n in row) row[n][0]*=0.9; const e=row[next]||(row[next]=[0,x,z]); e[0]+=1; e[1]+=(x-e[1])*0.4; e[2]+=(z-e[2])*0.4; },
  observe(p, dt){
    const z = this.zone(p.x,p.z); profile.heat[z] += dt; G.stats.heat[z] += dt;
    if (z!==this.cur){ if (this.cur!==-1){ this.bump(profile.t1,""+this.cur,z,p.x,p.z); if (this.prev!==-1) this.bump(profile.t2,this.prev+","+this.cur,z,p.x,p.z); } this.prev=this.cur; this.cur=z; }
    const [r,c] = tileAt(p.x,p.z), rn = routeName(r,c); G.stats.routes[rn]=(G.stats.routes[rn]||0)+dt; profile.routes[rn]=(profile.routes[rn]||0)+dt;
    profile.speedSum += p.speed*dt; profile.speedN += dt; G.stats.speedSum += p.speed*dt;
    const sc = scAt[r] && scAt[r][c];
    if (sc && this.sc!==sc){ this.sc=sc; this.scEnter=[p.x,p.z]; }
    if (!sc && this.sc){
      if (Math.hypot(p.x-this.scEnter[0],p.z-this.scEnter[1]) > 10){
        const id=this.sc; profile.shortcuts[id]=(profile.shortcuts[id]||0)+1; G.stats.shortcuts[id]=(G.stats.shortcuts[id]||0)+1; prog.scUsed[id]=1;
        const waiting = G.karts.find(k=>k.ai && k.alive && Math.hypot(k.x-p.x,k.z-p.z)<13);
        if (waiting){ G.stats.interceptLog.push({ id, t:G.time, by:waiting.short, planned: waiting.ai.state==="ambush" }); if (waiting.ai.state==="ambush"){ const where = scName(id); talkLive("caught", waiting, { where, strategy:"ambush at your shortcut", why:`you came out of ${where} and ${waiting.short} was waiting in ambush` }); } }
      }
      this.sc = null;
    }
    profile.total+=dt; G.stats.total+=dt;
    if (G.karts.some(k=>k.ai && k.alive && Math.hypot(k.x-p.x,k.z-p.z)<15)){ profile.near+=dt; G.stats.near+=dt; }
    if (this.pendingEscape && G.time>=this.pendingEscape.t){ let d=p.h-this.pendingEscape.h; while(d>Math.PI) d-=2*Math.PI; while(d<-Math.PI) d+=2*Math.PI;
      // heading increases = turning anticlockwise on screen = the driver's left (screen y points down)
      const k = d>0.45?"right":d<-0.45?"left":"straight"; profile.escape[k]++; G.stats.escape[k]++; this.pendingEscape=null; }
  },
  onHit(p){ if (!this.pendingEscape) this.pendingEscape = { h:p.h, t:G.time+1.2 }; },
  // where will the player be? habit (Markov over zones) first, else velocity
  predict(x,z,vx,vz){
    const out=[]; const read=row=>{ if (!row) return false; let tot=0; for (const n in row) tot+=row[n][0]; if (tot<1.2) return false; Object.entries(row).sort((a,b)=>b[1][0]-a[1][0]).slice(0,2).forEach(([,e])=>out.push({ x:e[1], z:e[2], p:e[0]/tot, src:"habit" })); return true; };
    if (G.adaptive){ if (!read(profile.t2[this.prev+","+this.cur])) read(profile.t1[""+this.cur]); }
    if (!out.length || out[0].p<0.34) out.unshift({ x:x+vx*1.3, z:z+vz*1.3, p:0.3, src:"velocity" });
    return out;
  },
  escapeBias(){ if (!G.adaptive) return null; const e=profile.escape, t=e.left+e.right+e.straight; if (t<2) return null; const m=topOf(e); return m && m[1]/t>0.5 ? m[0] : null; },
  shortcutGuess(px,pz,vx,vz,minUses){
    if (!G.adaptive) return null; const sp=Math.hypot(vx,vz); if (sp<4) return null;
    for (const s of SHORTCUTS){ if (!s.ends.length || (profile.shortcuts[s.id]||0)<minUses) continue;
      const ends=s.ends;
      for (let i=0;i<2;i++){ const [ex,ez]=ends[i], dx=ex-px, dz=ez-pz, d=Math.hypot(dx,dz);
        if (d<26 && (dx*vx+dz*vz)/(d*sp)>0.6){ const [ox,oz]=ends[1-i], L=Math.hypot(ox-ex,oz-ez)||1; return { x:ox+(ox-ex)/L*5, z:oz+(oz-ez)/L*5, id:s.id, name:s.name }; } } }
    return null;
  },
  favCrate(){ if (!G.adaptive) return null; const t=topOf(profile.crates); return t && t[1]>=2 ? G.crates[+t[0]] : null; },
  dungUser(){ if (!G.adaptive) return false; const tot=sumOf(profile.items); return tot>=4 && ((profile.items.dung||0)+(profile.items.pothole||0))/tot > 0.35; },
  defensive(){ if (!G.adaptive || profile.total<40) return false; return profile.near/profile.total < 0.22; },
  favItem(){ if (!G.adaptive) return null; const t=topOf(profile.items); return t && t[1]>=2 ? t[0] : null; },
  aggressive(){ if (!G.adaptive || profile.total<40) return false; return profile.near/profile.total > 0.45; },
  rearAttacker(){ return G.adaptive && profile.rear.behind>4 && profile.rear.behind>profile.rear.front; },
};

export { learner };
