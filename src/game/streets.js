import { SFX, buzz } from '../audio/audio.js';
import { HALF, ROAD, T, offsetLine, tileX, tileZ } from '../maps/geometry.js';
import { JUNCTION, MAP, ROADS } from '../maps/maps.js';
import { INTERSECTIONS, breakers, grid, nearWall, nearestOpen, solidAt } from '../maps/navigation.js';
import { G } from './state.js';
import { FP } from '../rendering/map-art.js';
import { PHYS } from '../physics/vehicle.js';
import { damage } from './combat.js';
import { burst, popText, shake } from '../rendering/effects.js';
import { callout } from '../ui/hud.js';
import { talk } from '../audio/talk.js';

// ---------------- 8. STREET LIFE: buses, tanker, cows, police, props ----------------
// vehicles follow a path (list of points) by distance travelled
function pathLen(p){ let L=0; for (let i=1;i<p.length;i++) L+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]); return L; }
function pathAt(p, s){ for (let i=1;i<p.length;i++){ const L=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]); if (s<=L){ const t=s/(L||1); return [p[i-1][0]+(p[i][0]-p[i-1][0])*t, p[i-1][1]+(p[i][1]-p[i-1][1])*t, p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]]; } s-=L; } const n=p.length; return [p[n-1][0],p[n-1][1],p[n-1][0]-p[n-2][0],p[n-1][1]-p[n-2][1]]; }
function cowWalk(c, dt){
  c.modeT -= dt; c.crossT -= dt;
  if (c.mode==="graze"){ c.sit = 0; if (c.modeT<=0){ c.mode="walk"; c.modeT=6+Math.random()*10; if (Math.random()<0.3) c.dir*=-1; } return; }
  if (c.mode==="cross"){ const dx=c.tx-c.x, dz=c.tz-c.z, d=Math.hypot(dx,dz); if (d<0.4){ c.mode="walk"; c.modeT=6+Math.random()*8; c.crossT=20+Math.random()*25; return; } c.x+=dx/d*1.0*dt; c.z+=dz/d*1.0*dt; c.h=Math.atan2(dx,dz); c.walk+=dt; return; }
  if (c.modeT<=0){ c.mode="graze"; c.modeT=3+Math.random()*5; return; }
  if (c.crossT<=0 && G.cowPaths){ // cross the road to the footpath on the other side
    const other = G.cowPaths.find(p=>p.ring===c.path.ring && p.side!==c.path.side); if (other){ let best=0, bd=1e9; for (let s=0;s<other.L;s+=1.5){ const [x,z]=pathAt(other.pts,s), d=Math.hypot(x-c.x,z-c.z); if (d<bd){ bd=d; best=s; } }
      const [tx,tz] = pathAt(other.pts,best); c.path=other; c.s=best; c.tx=tx; c.tz=tz; c.mode="cross"; if (Math.hypot(c.x-G.player.x,c.z-G.player.z)<30 && c.moo<=0){ c.moo=4; SFX.moo(); } return; } }
  const L = c.path.L; c.s = ((c.s + c.dir*1.1*dt) % L + L) % L; const [x,z,dx,dz] = pathAt(c.path.pts, c.s); c.x=x; c.z=z; c.h=Math.atan2(dx*c.dir,dz*c.dir); c.walk+=dt; c.sit=0;
  c.dungT -= dt; if (c.dungT<=0){ c.dungT = 14+Math.random()*16; G.cowDung.push({ x:c.x-Math.sin(c.h)*1.2, z:c.z-Math.cos(c.h)*1.2, r:0.35+Math.random()*0.2, a:Math.random()*6 }); if (G.cowDung.length>30) G.cowDung.shift(); }
}
function spawnStreets(R){
  const laneOff = rd => rd.med/2 + (rd.w/2-rd.med/2)*0.55;
  const routes = MAP.traffic.map(t=>{ const rd = ROADS.find(r=>r.id===t.road), pts = t.rev ? rd.pts.slice().reverse() : rd.pts;
    return { kind:t.kind, path: offsetLine(pts, laneOff(rd)), num:t.num||"", speed:t.speed, len:t.kind==="bus"?11:7.5, wid:t.kind==="bus"?2.6:2.4 }; });
  G.traffic = routes.map(rt => ({ ...rt, L:pathLen(rt.path), s:R()*pathLen(rt.path), v:0, stopT:0, nextStop:6+R()*10, x:0, z:0, vx:0, vz:0, hx:2, hz:2, ang:0 }));
  G.cows = []; G.cowDung = [];
  if (MAP.ring){ const paths = []; for (const id of ["outer","inner"]){ const rd = ROADS.find(r=>r.id===id); if (!rd) continue; const off = rd.w/2 + FP[rd.kind]*0.5; paths.push({ ring:id, side:1, pts:offsetLine(rd.pts, off) }, { ring:id, side:-1, pts:offsetLine(rd.pts, -off) }); }
    paths.forEach(pp=>pp.L = pathLen(pp.pts)); G.cowPaths = paths;
    for (let i=0;i<MAP.cows;i++){ const pp = paths[i % paths.length], s0 = R()*pp.L, [x,z] = pathAt(pp.pts, s0); G.cows.push({ x, z, h:0, sit:0, tx:x, tz:z, moo:0, walk:0, path:pp, s:s0, dir:R()<0.5?1:-1, mode:"walk", modeT:4+R()*8, crossT:12+R()*20, dungT:6+R()*12 }); } }
  else for (let i=0;i<MAP.cows;i++){ const [x0,z0] = INTERSECTIONS[Math.floor(R()*INTERSECTIONS.length)], [r,c]=nearestOpen(x0+3,z0+3), x=tileX(c), z=tileZ(r); G.cows.push({ x, z, h:R()*6.28, sit: R()<0.6 ? 8+R()*12 : 0, tx:x, tz:z, moo:0, walk:0 }); }
  G.potholes = []; G.puddles = [];
  const roadSpots = []; for (let r=1;r<T-1;r++) for (let c=1;c<T-1;c++){ const x=tileX(c), z=tileZ(r); if (grid[r][c]===ROAD && !nearWall[r*T+c] && Math.hypot(x,z)>JUNCTION.r+2 && Math.abs(x)<HALF-6 && Math.abs(z)<HALF-6) roadSpots.push([x,z]); }
  for (let i=0;i<MAP.potholes;i++){ const [x,z] = roadSpots[Math.floor(R()*roadSpots.length)]; G.potholes.push({ x:x+(R()-0.5), z:z+(R()-0.5), r: R()<0.3 ? 1.5 : 0.9+R()*0.3, seed:R(), water: R()<0.5 }); }
  for (let i=0;i<2;i++){ const [x,z] = roadSpots[Math.floor(R()*roadSpots.length)]; G.puddles.push({ x, z, r:3.2 }); }
  G.props = [];
  for (let i=0;i<MAP.props;i++){ const [x,z] = roadSpots[Math.floor(R()*roadSpots.length)]; G.props.push({ x, z, r:0.9, cart:i%2===0, down:0 }); }
  G.police = MAP.police.map(([x,z])=>({ x, z }));
}
function updateStreets(dt, live){
  G.signalT -= dt; if (G.signalT <= 0){ G.signalT = 10; G.signal = 1-G.signal; }
  for (const t of G.traffic){
    {
      t.nextStop -= dt; if (t.kind==="bus" && t.nextStop<=0 && t.stopT<=0){ t.stopT = 3+Math.random()*2; t.nextStop = 14+Math.random()*10; }
      // red light: stop before the junction when the signal is against this road
      const [cx,cz] = pathAt(t.path, t.s), dj = Math.hypot(cx,cz), ahead = pathAt(t.path, Math.min(t.L, t.s+3)), closing = Math.hypot(ahead[0],ahead[1]) < dj;
      const red = closing && dj > JUNCTION.r+2 && dj < JUNCTION.r+8 && (t.path===G.traffic[0].path ? G.signal!==0 : G.signal!==1);
      let want = (red || t.stopT>0) ? 0 : t.speed; t.stopT -= dt;
      const hd = pathAt(t.path, t.s); const hl = Math.hypot(hd[2],hd[3])||1, fx = hd[2]/hl, fz = hd[3]/hl;
      for (const k of G.karts){ if (!k.alive) continue; const dx=k.x-t.x, dz=k.z-t.z, along=dx*fx+dz*fz, lat=Math.abs(-dx*fz+dz*fx); if (lat<2.2 && along>t.len/2 && along<t.len/2+3.5) want = 0; }
      t.v += (want-t.v)*Math.min(1,dt*1.5); t.s += t.v*dt; if (t.s > t.L) t.s = 0;
      const [x,z,dx,dz] = pathAt(t.path, t.s), L = Math.hypot(dx,dz)||1; t.x=x; t.z=z; t.vx=dx/L*t.v; t.vz=dz/L*t.v; t.ang = Math.atan2(-dx/L, dz/L);
      const ca=Math.abs(dx/L), sa=Math.abs(dz/L); t.hx = ca*t.len/2 + sa*t.wid/2; t.hz = sa*t.len/2 + ca*t.wid/2; // bounding box of the rotated vehicle
      t.fx = dx/L; t.fz = dz/L;
    }
    if (!live) continue;
    for (const k of G.karts){ if (!k.alive) continue;
      // oriented box: kart position in the vehicle's frame (u along, w across)
      const rx=k.x-t.x, rz=k.z-t.z, u=rx*t.fx+rz*t.fz, w=-rx*t.fz+rz*t.fx, cu=Math.max(-t.len/2,Math.min(u,t.len/2)), cw=Math.max(-t.wid/2,Math.min(w,t.wid/2));
      let du=u-cu, dw=w-cw, d=Math.hypot(du,dw);
      if (d < PHYS.r){ if (d<1e-3){ const eu=t.len/2-Math.abs(u), ew=t.wid/2-Math.abs(w); if (eu<ew){ du=Math.sign(u)||1; dw=0; } else { du=0; dw=Math.sign(w)||1; } d=0; } else { du/=d; dw/=d; }
        const nx = du*t.fx - dw*t.fz, nz = du*t.fz + dw*t.fx, push = PHYS.r - d;
        k.x += nx*push; k.z += nz*push; const rel=(k.vx-t.vx)*nx+(k.vz-t.vz)*nz; if (rel<0){ k.vx-=rel*nx*1.4; k.vz-=rel*nz*1.4; }
        if (Math.hypot(t.vx,t.vz)>2 && k.invuln<=0 && (k.busCd||0)<=0){ k.busCd=1.5; damage(k,null,G.lv.id>1?10:5,t.kind==="bus"?"a BMTC bus":"the water tanker"); k.vx+=nx*8; k.vz+=nz*8; if (k.isPlayer) SFX.bus(); }
        k.collide(); } }
  }
  for (const c of G.cows){
    c.moo -= dt;
    if (c.path){ cowWalk(c, dt); }
    else if (c.sit > 0){ c.sit -= dt; if (c.sit<=0){ const [x,z]=INTERSECTIONS[Math.floor(Math.random()*INTERSECTIONS.length)]; c.tx=x; c.tz=z; } }
    else { const dx=c.tx-c.x, dz=c.tz-c.z, d=Math.hypot(dx,dz);
      if (d<1) c.sit = 6+Math.random()*12;
      else { let nx=c.x+dx/d*1.3*dt, nz=c.z+dz/d*1.3*dt; if (solidAt(nx,c.z)) nx=c.x; if (solidAt(c.x,nz)) nz=c.z; if (nx===c.x&&nz===c.z){ const [x,z]=INTERSECTIONS[Math.floor(Math.random()*INTERSECTIONS.length)]; c.tx=x; c.tz=z; } c.x=nx; c.z=nz; c.h=Math.atan2(dx,dz); c.walk+=dt; } }
    if (!live) continue;
    for (const k of G.karts){ if (!k.alive) continue; const dx=k.x-c.x, dz=k.z-c.z, d=Math.hypot(dx,dz), m=PHYS.r+1.1;
      if (d<m && d>0){ k.x+=dx/d*(m-d); k.z+=dz/d*(m-d); const vn=k.vx*dx/d+k.vz*dz/d; if (vn<0){ k.vx-=vn*dx/d*1.2; k.vz-=vn*dz/d*1.2; } k.vx*=c.path?0.85:0.6; k.vz*=c.path?0.85:0.6;
        if (c.moo<=0){ c.moo=3; SFX.moo(); popText(c.x,c.z-1.5,"MOO!","#fff"); if (k.isPlayer) callout("Gomata","Cows always have right of way!"); else if (k.ai && Math.hypot(k.x-G.player.x,k.z-G.player.z) < 40) talk("cow", k, { why:"a cow is in its way" }); } } }
  }
  if (!live) return;
  for (const p of G.props){ if (p.down>0){ p.down-=dt; continue; }
    for (const k of G.karts){ if (!k.alive) continue; if (Math.hypot(k.x-p.x,k.z-p.z) < PHYS.r+p.r){
      if (k.speed>4){ p.down=20; burst(p.x,p.z,p.cart?["#ff7043","#8bc34a","#ffeb3b","#9c27b0"]:["#c19a6b"],14,7); popText(p.x,p.z,p.cart?"VEGGIES!":"CRASH!","#ffeb3b"); k.vx*=0.95; k.vz*=0.95; if (k.isPlayer){ SFX.bonk(); buzz(15); } else if (k.ai && Math.hypot(k.x-G.player.x,k.z-G.player.z) < 40) talk("crash", k, { why:"crashed into a street stall" }); }
      else { const dx=k.x-p.x, dz=k.z-p.z, d=Math.hypot(dx,dz)||1, m=PHYS.r+p.r; k.x+=dx/d*(m-d); k.z+=dz/d*(m-d); } } } }
}
function surface(k){
  k.onPuddle = G.puddles.some(p=>Math.hypot(k.x-p.x,k.z-p.z)<p.r) || G.hazards.some(h=>h.kind==="rain" && h.owner!==k && Math.hypot(k.x-h.x,k.z-h.z)<h.r);
  let inHole = false;
  for (const p of G.potholes){ if (Math.hypot(k.x-p.x,k.z-p.z) < p.r+0.2){ inHole = true; if (!k.inHole){ const big = p.r > 1.3; k.bounce = big?0.5:0.35; const f = big?0.8:0.88; k.vx*=f; k.vz*=f; if (k.isPlayer){ SFX.bounce(); shake(big?6:3); buzz(20); } } } }
  // player-made pothole traps
  for (const hz of G.hazards) if (hz.kind==="pit" && Math.hypot(k.x-hz.x,k.z-hz.z) < 1.3) inHole = true;
  k.inHole = inHole;
  let onB = false; for (const b of breakers){ const rx=k.x-b.x, rz=k.z-b.z, u=rx*Math.cos(b.ang)+rz*Math.sin(b.ang), w=-rx*Math.sin(b.ang)+rz*Math.cos(b.ang); if (Math.abs(u) < 0.6 && Math.abs(w) < b.w/2){ onB = true; if (!k.onBreaker && k.speed > 9){ k.bounce = 0.3; k.vx*=0.75; k.vz*=0.75; if (k.isPlayer){ SFX.bounce(); shake(3); } } } }
  k.onBreaker = onB;
}

export { pathAt, pathLen, spawnStreets, surface, updateStreets };
