import { MAX_HP } from '../game/config.js';
import { SFX, buzz } from '../audio/audio.js';
import { HALF, TS, tileAt } from '../maps/geometry.js';
import { pillars, solidTile } from '../maps/navigation.js';
import { shake } from '../rendering/effects.js';

// ---------------- 7. VEHICLE PHYSICS (same rules for everyone) ----------------
// Arcade model: forward speed + sideways slip. Drift lowers grip, puddles too.
const PHYS = { accel:21, brake:26, top:17.5, turn:3.2, grip:9, driftGrip:1.8, drag:0.55, r:1.0 };
class Kart {
  constructor(o){ Object.assign(this, { x:0, z:0, h:0, vx:0, vz:0, hp:MAX_HP, alive:true, item:null, itemCd:0, boost:0, shield:0, spin:0, skid:0, stun:0, invuln:0,
    kills:0, deaths:0, damage:0, taken:0, lastHitBy:null, lastHitAt:-99, respawnT:0, bounce:0, wob:0, isPlayer:false, drifting:false, slip:0, markT:0, smokeT:0, hurtT:0 }, o); }
  get fwd(){ return Math.sin(this.h)*this.vx + Math.cos(this.h)*this.vz; }
  get speed(){ return Math.hypot(this.vx,this.vz); }
  // throttle -1..1, steer -1..1 (positive = turn clockwise on screen), drift
  step(dt, throttle, steer, drift){
    for (const k of ["itemCd","boost","shield","stun","invuln","bounce","skid","giant"]) this[k] = Math.max(0, (this[k]||0)-dt);
    const fx=Math.sin(this.h), fz=Math.cos(this.h), rx=Math.cos(this.h), rz=-Math.sin(this.h);
    let fwd = this.vx*fx + this.vz*fz, lat = this.vx*rx + this.vz*rz;
    let grip = drift ? PHYS.driftGrip : PHYS.grip;
    if (this.onPuddle) grip = Math.min(grip, 1.5);
    if (this.spin > 0){ this.spin -= dt; this.h += 10*dt; throttle *= 0.1; steer = 0; grip = 0.8; }
    if (this.skid > 0){ steer *= 0.25; grip = Math.min(grip, 1.2); }   // banana: steering mostly gone
    if (this.stun > 0){ steer = (Math.random()-0.5)*2; }                // horn: steering scrambled
    const top = PHYS.top*(this.boost>0?1.5:1), acc = PHYS.accel*(this.boost>0?1.5:1);
    if (throttle > 0) fwd += throttle*acc*dt*(1 - Math.max(0,fwd)/top*0.55);
    else if (throttle < 0){ fwd += throttle*(fwd>0.5?PHYS.brake:9)*dt; }
    fwd -= fwd*PHYS.drag*dt*(throttle===0?2:1);
    fwd = Math.max(-6, Math.min(top, fwd));
    lat *= Math.exp(-grip*dt);
    const sp = Math.max(Math.min(1, Math.abs(fwd)/3), throttle!==0 ? 0.55 : 0)*Math.sign(fwd||throttle||1);
    this.h -= steer*PHYS.turn*(drift?1.5:1)*sp*dt;
    this.drifting = drift && Math.abs(fwd) > 7;
    if (this.drifting) lat += steer*Math.abs(fwd)*0.8*dt;
    const nfx=Math.sin(this.h), nfz=Math.cos(this.h), nrx=Math.cos(this.h), nrz=-Math.sin(this.h);
    this.vx = nfx*fwd + nrx*lat; this.vz = nfz*fwd + nrz*lat;
    this.x += this.vx*dt; this.z += this.vz*dt;
    this.slip = Math.abs(lat); this.wob += (steer*Math.min(1,Math.abs(fwd)/10)*0.12 - this.wob)*Math.min(1,dt*8);
    this.collide();
  }
  collide(){
    const r = PHYS.r, [tr,tc] = tileAt(this.x,this.z);
    for (let dr=-2;dr<=2;dr++) for (let dc=-2;dc<=2;dc++){
      const a=tr+dr, b=tc+dc; if (!solidTile(a,b)) continue;
      const minx=-HALF+b*TS, minz=-HALF+a*TS, px=Math.max(minx,Math.min(this.x,minx+TS)), pz=Math.max(minz,Math.min(this.z,minz+TS));
      let dx=this.x-px, dz=this.z-pz, d=Math.hypot(dx,dz);
      if (d < r){ if (d < 1e-4){ dx=this.x-(minx+TS/2); dz=this.z-(minz+TS/2); d=Math.hypot(dx,dz)||1; this.x=minx+TS/2+dx/d*(TS*0.72+r); this.z=minz+TS/2+dz/d*(TS*0.72+r); } else { this.x+=dx/d*(r-d); this.z+=dz/d*(r-d); } this.hitWall(dx/d,dz/d); }
    }
    for (const p of pillars){ const dx=this.x-p.x, dz=this.z-p.z, d=Math.hypot(dx,dz), m=p.r+r; if (d<m && d>0){ this.x+=dx/d*(m-d); this.z+=dz/d*(m-d); this.hitWall(dx/d,dz/d); } }
  }
  hitWall(nx,nz){ const vn = this.vx*nx+this.vz*nz; if (vn<0){ const head = -vn/(Math.hypot(this.vx,this.vz)||1); this.vx -= vn*nx*(head>0.8?1.25:1.02); this.vz -= vn*nz*(head>0.8?1.25:1.02); const keep = head>0.8 ? 0.7 : 0.985; this.vx*=keep; this.vz*=keep; if (vn<-9 && this.isPlayer){ shake(3); SFX.bonk(); buzz(12); } } }
}

export { Kart, PHYS };
