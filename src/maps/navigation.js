import { profile } from '../game/save.js';
import { BARR, BUILD, DRAIN, FOOT, HALF, MEDIAN, PARK, ROAD, SHORT, SITE, T, TS, tileAt, tileX, tileZ } from './geometry.js';
import { JUNCTION, MAP, PARK_POLY, ROADS, SITE_POLY, scName } from './maps.js';
import { G } from '../game/state.js';
import { FP } from '../rendering/map-art.js';
import { PHYS } from '../physics/vehicle.js';
import { CRATE_SPOTS, STARTS } from '../game/combat.js';
import { learner } from '../ai/memory.js';
import { setPlaying } from '../ui/hud.js';
import { AI } from '../ai/ai-layer.js';

const BARRICADE_POOL = [];
let grid = [], scAt = [], rdAt = [], angAt = [], edgeAt = [], pillars = [], siteBits = [], breakers = [], scooters = [], parkTrees = [];
const solidTile = (r,c) => r<0||c<0||r>=T||c>=T || grid[r][c]===BUILD || grid[r][c]===BARR || grid[r][c]===DRAIN || grid[r][c]===MEDIAN;
const solidAt = (x,z) => { const [r,c] = tileAt(x,z); return solidTile(r,c); };
function rng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function inPoly(x,z,poly){ if (!poly) return false; let ins=false; for (let i=0,j=poly.length-1;i<poly.length;j=i++){ const [xi,zi]=poly[i],[xj,zj]=poly[j]; if (((zi>z)!==(zj>z)) && (x < (xj-xi)*(z-zi)/(zj-zi)+xi)) ins=!ins; } return ins; }
// nearest point on a road: distance, tangent angle, signed side
function nearestOnRoad(rd, x, z){ let best=1e9, ang=0, side=1, pi=0; const p=rd.pts;
  for (let i=0;i<p.length-1;i++){ const [ax,az]=p[i],[bx,bz]=p[i+1], dx=bx-ax, dz=bz-az, L2=dx*dx+dz*dz||1; let t=((x-ax)*dx+(z-az)*dz)/L2; t=Math.max(0,Math.min(1,t)); const qx=ax+dx*t, qz=az+dz*t, d=Math.hypot(x-qx,z-qz);
    if (d<best){ best=d; ang=Math.atan2(dz,dx); side = (dx*(z-az)-dz*(x-ax))>0 ? 1 : -1; pi=i; } }
  return { d:best, ang, side, i:pi };
}
function tracePath(g, pts){ g.beginPath(); g.moveTo(pts[0][0],pts[0][1]); for (let i=1;i<pts.length;i++) g.lineTo(pts[i][0],pts[i][1]); }
function polyPath(g, poly){ g.beginPath(); poly.forEach(([x,z],i)=> i?g.lineTo(x,z):g.moveTo(x,z)); g.closePath(); }
// where medians are broken: the main junction and wherever a side road meets a main road
function medianGaps(){ const gaps=[[0,0,JUNCTION.r+2]]; for (const rd of ROADS) if (rd.kind==="side") for (const e of [rd.ctrl[0], rd.ctrl[rd.ctrl.length-1]]) gaps.push([e[0],e[1],rd.w*0.5+0.5]); return gaps; }
function medianRuns(rd){ const gaps=medianGaps(), runs=[]; let cur=[];
  for (const p of rd.pts){ const blocked = gaps.some(([gx,gz,gr])=>Math.hypot(p[0]-gx,p[1]-gz)<gr) || Math.abs(p[0])>HALF+2 || Math.abs(p[1])>HALF+2; if (blocked){ if (cur.length>1) runs.push(cur); cur=[]; } else cur.push(p); }
  if (cur.length>1) runs.push(cur); return runs; }
function buildGrid(R){
  // rasterise: red = drivable, green = gully, black = solid median
  const m = document.createElement('canvas'); m.width = m.height = T; const g = m.getContext('2d');
  g.fillStyle="#000"; g.fillRect(0,0,T,T); g.setTransform(1/TS,0,0,1/TS,HALF/TS,HALF/TS); g.lineCap="round"; g.lineJoin="round";
  for (const rd of ROADS){ if (rd.kind==="gully") continue; g.strokeStyle="#0000ff"; g.lineWidth = rd.w + 2*FP[rd.kind] - 0.4; tracePath(g, rd.pts); g.stroke(); }
  for (const rd of ROADS){ g.strokeStyle = rd.kind==="gully" ? "#ffff00" : "#ff0000"; g.lineWidth = rd.w; tracePath(g, rd.pts); g.stroke(); }
  g.fillStyle="#ff0000"; if (PARK_POLY){ polyPath(g, PARK_POLY); g.fill(); } if (SITE_POLY){ polyPath(g, SITE_POLY); g.fill(); } g.beginPath(); g.arc(JUNCTION.x,JUNCTION.z,JUNCTION.r,0,7); g.fill();
  for (const rd of ROADS) if (rd.med){ g.strokeStyle="#000"; g.lineWidth=rd.med; g.lineCap="butt"; for (const run of medianRuns(rd)){ tracePath(g, run); g.stroke(); } g.lineCap="round"; }
  const px = g.getImageData(0,0,T,T).data;
  grid = []; scAt = []; rdAt = []; angAt = []; edgeAt = [];
  const medRuns = []; for (const rd of ROADS) if (rd.med) for (const run of medianRuns(rd)) medRuns.push({ pts:run, half:rd.med/2+0.45 });
  for (let r=0;r<T;r++){ grid.push([]); scAt.push([]); rdAt.push([]); angAt.push([]); edgeAt.push([]);
    for (let c=0;c<T;c++){ const i=(r*T+c)*4, x=tileX(c), z=tileZ(r), red=px[i]>127, green=px[i+1]>127;
      let t = red ? ROAD : (px[i+2]>127 ? FOOT : BUILD); if (r===0||c===0||r===T-1||c===T-1) t = BUILD;
      // nearest road for names, building orientation and footpath distance
      let best=null, bd=1e9; for (const rd of ROADS){ const n=nearestOnRoad(rd,x,z), e=n.d-rd.w/2; if (e<bd){ bd=e; best={rd,n}; } }
      rdAt[r].push(best.rd.id); angAt[r].push(best.n.ang); edgeAt[r].push(bd);
      let sc = null;
      if (t===ROAD && inPoly(x,z,PARK_POLY)) { t = PARK; sc = "park"; }
      else if (t===ROAD && inPoly(x,z,SITE_POLY)) { t = SITE; sc = "site"; }
      else if (t===ROAD && green && best.rd.kind==="gully"){ t = SHORT; sc = best.rd.sc; }
      if (r>0 && c>0 && r<T-1 && c<T-1 && medRuns.some(m=>nearestOnRoad(m,x,z).d < m.half)) t = MEDIAN; // medians computed geometrically: no leaky gaps
      grid[r].push(t); scAt[r].push(sc); } }
  G.barricades = [];
  pillars = [];
  // metro pillars every ~13 m along the Hosur Road median
  const hz = ROADS.find(r=>r.metro); if (hz) for (const run of medianRuns(hz)){ let acc=6; for (let i=1;i<run.length;i++){ acc += Math.hypot(run[i][0]-run[i-1][0], run[i][1]-run[i-1][1]); if (acc>=13){ acc=0; pillars.push({ x:run[i][0], z:run[i][1], r:1.0, kind:"metro", ang:Math.atan2(run[i][1]-run[i-1][1], run[i][0]-run[i-1][0]) }); } } }
  if (MAP.junction.island) pillars.push({ x:0, z:0, r:MAP.junction.island, kind:"island" });
  siteBits = []; for (const [x,z] of (MAP.site?MAP.site.bits:[])){ const b = { x:x+(R()-0.5)*2, z:z+(R()-0.5)*2, r:1.1+R()*0.4, kind:"sand" }; siteBits.push(b); pillars.push(b); }
  parkTrees = []; for (const [x,z] of (MAP.park?MAP.park.trees:[])){ const t = { x, z, r:0.9, kind:"tree" }; parkTrees.push(t); pillars.push(t); }
  // roadside clutter that really blocks: parked scooters, push carts, transformer boxes, a tea stall
  scooters = [];
  const sides = ROADS.filter(r=>r.kind==="side");
  const kinds = ["scooter","scooter","scooter","bike","transformer","teastall","scooter","bike","scooter","transformer","hatch","scooter","bike","scooter"].slice(0, MAP.clutter);
  kinds.forEach((kind,i)=>{ const rd = sides[i%sides.length], p = rd.pts, k = 3+Math.floor(R()*(p.length-6)), a=p[k-1], b=p[k+1], tx=b[0]-a[0], tz=b[1]-a[1], L=Math.hypot(tx,tz)||1, s = R()<0.5?1:-1, off = rd.w/2-(kind==="hatch"?1.1:0.8);
    const x = p[k][0]+tz/L*off*s, z = p[k][1]-tx/L*off*s; if (Math.hypot(x,z)<JUNCTION.r+3) return;
    const o = { x, z, r: kind==="transformer"?0.75:kind==="teastall"?1.0:kind==="hatch"?1.2:0.65, kind, h:Math.atan2(tz,tx)+(kind==="scooter"||kind==="bike"?Math.PI/2+(R()-0.5)*0.5:0), col:["#b23a3a","#2f5d8a","#d9d4c7","#3b3b3b","#7a8a5a"][Math.floor(R()*5)] };
    scooters.push(o); pillars.push(o); });
  // speed breakers on side roads, at random spots
  // solid props become blocked cells too, so AI paths go around them
  for (const p of pillars){ const rad=p.r+0.4; for (let z=p.z-rad; z<=p.z+rad; z+=0.5) for (let x=p.x-rad; x<=p.x+rad; x+=0.5){ if (Math.hypot(x-p.x,z-p.z)>rad) continue; const [r,c]=tileAt(x,z); if (r>0&&c>0&&r<T-1&&c<T-1 && grid[r][c]!==BUILD && grid[r][c]!==MEDIAN) grid[r][c]=BARR; } }
  computeNearWall(); computeIntersections();
  breakers = []; if (!MAP.ring) for (const rd of sides){ const p=rd.pts, k=Math.floor(p.length*(0.3+R()*0.4)), a=p[k-1], b=p[k+1]; breakers.push({ x:p[k][0], z:p[k][1], ang:Math.atan2(b[1]-a[1], b[0]-a[0]), w:rd.w }); }
}
function astar(sr,sc,gr,gc,costFn){
  const N=T*T, start=sr*T+sc, goal=gr*T+gc; if (solidTile(gr,gc)) return null;
  const g = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N), heap = [];
  const push=(f,c)=>{ heap.push([f,c]); let i=heap.length-1; while(i>0){ const p=(i-1)>>1; if (heap[p][0]<=heap[i][0]) break; [heap[p],heap[i]]=[heap[i],heap[p]]; i=p; } };
  const pop=()=>{ const t=heap[0], l=heap.pop(); if (heap.length){ heap[0]=l; let i=0; for(;;){ const a=2*i+1,b=a+1; let m=i; if (a<heap.length&&heap[a][0]<heap[m][0]) m=a; if (b<heap.length&&heap[b][0]<heap[m][0]) m=b; if (m===i) break; [heap[m],heap[i]]=[heap[i],heap[m]]; i=m; } } return t; };
  const h = c => Math.hypot((c%T)-gc, Math.floor(c/T)-gr)*1.25;
  g[start]=0; push(h(start),start); let n=0;
  while (heap.length){ const [,c] = pop(); if (closed[c]) continue; closed[c]=1; if (c===goal || ++n>16000) break;
    const cr=Math.floor(c/T), cc=c%T;
    for (let dr=-1;dr<=1;dr++) for (let dc=-1;dc<=1;dc++){ if (!dr&&!dc) continue; const nr=cr+dr, nc=cc+dc; if (solidTile(nr,nc) || nearWall[nr*T+nc]) continue; if (dr&&dc&&(solidTile(cr,nc)||solidTile(nr,cc))) continue;
      const nn=nr*T+nc; if (closed[nn]) continue; const cost = g[c] + (dr&&dc?1.414:1)*((costFn?costFn(nr,nc):1) + (grid[nr][nc]===FOOT?1.2:0) + (wallDist[nn]===2?1.6:wallDist[nn]===3?0.3:0)); if (cost<g[nn]){ g[nn]=cost; came[nn]=c; push(cost+h(nn),nn); } } }
  if (came[goal]===-1 && goal!==start) return null;
  const path=[]; let c=goal; let i=0; while (c!==-1 && c!==start){ if (i++%2===0) path.push({ x:tileX(c%T), z:tileZ(Math.floor(c/T)) }); c=came[c]; } return path.reverse();
}
// cells right next to a wall are avoided by AI paths (autos are 2.2 m wide); computed after buildGrid
let nearWall = new Uint8Array(T*T);
// wallDist: cells to the nearest wall (1 = touching). AI paths never use touching cells and avoid 2-cell ones.
let wallDist = new Uint8Array(T*T);
function computeNearWall(){ nearWall = new Uint8Array(T*T); wallDist = new Uint8Array(T*T).fill(9);
  for (let r=0;r<T;r++) for (let c=0;c<T;c++){ if (solidTile(r,c)){ wallDist[r*T+c]=0; continue; } let best=9; for (let dr=-3;dr<=3;dr++) for (let dc=-3;dc<=3;dc++){ if (solidTile(r+dr,c+dc)) best=Math.min(best, Math.max(Math.abs(dr),Math.abs(dc))); } wallDist[r*T+c]=best; nearWall[r*T+c]=best<=1?1:0; } }
function nearestOpen(x,z){ const [r0,c0] = tileAt(x,z); for (let rad=0;rad<30;rad++) for (let dr=-rad;dr<=rad;dr++) for (let dc=-rad;dc<=rad;dc++){ if (Math.max(Math.abs(dr),Math.abs(dc))!==rad) continue; const r=r0+dr, c=c0+dc; if (!solidTile(r,c) && !nearWall[r*T+c]) return [r,c]; } return [r0,c0]; }
function lineClear(ax,az,bx,bz,w=1){ const d=Math.hypot(bx-ax,bz-az), n=Math.ceil(d/0.6), px=-(bz-az)/(d||1)*w, pz=(bx-ax)/(d||1)*w;
  for (let i=1;i<=n;i++){ const t=i/n, x=ax+(bx-ax)*t, z=az+(bz-az)*t; if (solidAt(x,z)||(w&&(solidAt(x+px,z+pz)||solidAt(x-px,z-pz)))) return false; } return true; }
function routeName(r,c){
  const sc = scAt[r] && scAt[r][c]; if (sc) return scName(sc);
  if (Math.hypot(tileX(c)-JUNCTION.x, tileZ(r)-JUNCTION.z) < JUNCTION.r) return "Silk Board Junction";
  const rd = ROADS.find(x=>x.id===(rdAt[r]&&rdAt[r][c])); return rd ? rd.name : "Side Streets";
}
// junctions and road midpoints: used for roaming, cows and respawns
let INTERSECTIONS = [];
window.__dbg = () => ({ grid, ROADS, MAP, INTERSECTIONS, STARTS, CRATE_SPOTS, PHYS, profile, learner, AI });
window.__setPlaying = on => setPlaying(on);
function computeIntersections(){ if (MAP.ring){ const out=[], o=ROADS.find(r=>r.id==="outer"), i=ROADS.find(r=>r.id==="inner"), Ro=Math.hypot(o.ctrl[0][0],o.ctrl[0][1]), Ri=Math.hypot(i.ctrl[0][0],i.ctrl[0][1]);
    for (let k=0;k<8;k++){ const a=k/8*Math.PI*2; out.push([Math.cos(a)*Ro, Math.sin(a)*Ro], [Math.cos(a)*Ri, Math.sin(a)*Ri]); } out.push([0,0]);
    for (const rd of ROADS) if (rd.kind==="gully") out.push(rd.ctrl[1]);
    INTERSECTIONS = out.map(([x,z])=>{ const [r,c]=nearestOpen(x,z); return [tileX(c),tileZ(r)]; }); return; } const pts=[[9,9],[-9,-9]]; for (const rd of ROADS){ if (rd.kind==="gully") continue; for (const e of [rd.ctrl[0], rd.ctrl[rd.ctrl.length-1]]) if (Math.abs(e[0])<56 && Math.abs(e[1])<56) pts.push([e[0],e[1]]); const mid = rd.pts[Math.floor(rd.pts.length/2)]; if (rd.kind==="side") pts.push(mid); }
  pts.push([-40,7],[40,-10],[-10,-40],[14,44]); INTERSECTIONS = pts.map(([x,z])=>{ const [r,c]=nearestOpen(x,z); return [tileX(c),tileZ(r)]; }); }

export { INTERSECTIONS, angAt, astar, breakers, buildGrid, computeIntersections, computeNearWall, edgeAt, grid, inPoly, lineClear, medianRuns, nearWall, nearestOnRoad, nearestOpen, parkTrees, pillars, polyPath, rng, routeName, scAt, scooters, siteBits, solidAt, solidTile, tracePath, wallDist };
