import { BUILD, HALF, T, offsetLine, tileAt } from '../maps/geometry.js';
import { JUNCTION, MAP, PARK_POLY, ROADS, SITE_POLY } from '../maps/maps.js';
import { angAt, breakers, grid, inPoly, medianRuns, nearestOnRoad, parkTrees, pillars, polyPath, scooters, siteBits, solidAt, tracePath } from '../maps/navigation.js';
import { ART } from './renderer.js';

// ---------------- 6. ART: everything drawn with canvas paths ----------------
// Muted daylight palette for the city; saturated colours are kept for autos, power-ups and effects.
const PX = 20; // pixels per metre in the pre-rendered map
let mapCanvas = null, roofCanvas = null;
// Fictional shops. Every Kannada name is written out by hand: [Kannada, English, board, text, kind]
const SHOPS = [
  ["ಶ್ರೀ ಗಣೇಶ ದರ್ಶಿನಿ","SRI GANESHA DARSHINI","#7a1f1f","#f3e2b3","darshini"],
  ["ಮಲ್ಲಿಗೆ ಕಾಫಿ","MALLIGE COFFEE","#4a2c17","#f0d9a8","coffee"],
  ["ಅಯ್ಯಂಗಾರ್ ಬೇಕರಿ","IYENGAR BAKERY","#b8941f","#2e1d00","bakery"],
  ["ಎಳನೀರು","TENDER COCONUT","#2f5d34","#f2f2f2","coconut"],
  ["ಶ್ರೀ ರಾಘವೇಂದ್ರ ಮೆಡಿಕಲ್ಸ್","SRI RAGHAVENDRA MEDICALS","#1f6f4a","#ffffff","medical"],
  ["ಮೊಬೈಲ್ ರಿಪೇರಿ","MOBILE REPAIR","#1d3f73","#ffe066","mobile"],
  ["ಹೂವಿನ ಅಂಗಡಿ","FLOWER STALL","#8a3b12","#fff1d6","flowers"],
  ["ತರಕಾರಿ ಅಂಗಡಿ","VEGETABLES","#3e5f22","#f5f0c8","veg"],
  ["ಪಂಕ್ಚರ್ ಶಾಪ್","PUNCTURE SHOP","#262626","#f2c94c","puncture"],
  ["ದಿನಸಿ ಅಂಗಡಿ","GROCERIES","#8c2f39","#ffffff","grocery"],
  ["ಆಟೋ ಗ್ಯಾರೇಜ್","AUTO GARAGE","#2b2b2b","#e8e8e8","garage"],
  ["ಟೀ ಸ್ಟಾಲ್","TEA STALL","#5b3a1e","#f5deb3","tea"],
  ["ಶ್ರೀ ಲಕ್ಷ್ಮಿ ರೇಷ್ಮೆ ಸೀರೆಗಳು","SRI LAKSHMI SILK SAREES","#b3121b","#ffe9a8","saree"],
  ["ಮಂಜುನಾಥ ಟೆಕ್ಸ್ಟೈಲ್ಸ್","MANJUNATHA TEXTILES","#6a1b5a","#fff3d0","saree"],
  ["ಪಾತ್ರೆ ಅಂಗಡಿ","STEEL VESSELS","#24456b","#f2f2f2","vessels"],
  ["ಬಳೆ ಅಂಗಡಿ","BANGLE STORE","#c2185b","#fff8e1","bangles"],
];
// upper-floor boards: paying guest, to-let, clinic, tuition and so on
const BOARDS = [
  ["ಪೇಯಿಂಗ್ ಗೆಸ್ಟ್","PG FOR LADIES · WIFI","#f2efe6","#b0201c"],
  ["ಬಾಡಿಗೆಗೆ ಇದೆ","TO-LET · 2BHK","#ffffff","#1a1a1a"],
  ["ದಂತ ಚಿಕಿತ್ಸಾಲಯ","DENTAL CLINIC","#1d5f8a","#ffffff"],
  ["ಟ್ಯೂಷನ್ ಕ್ಲಾಸಸ್","TUITION CLASSES 1-10","#f2c94c","#1a1a1a"],
  ["ಜೆರಾಕ್ಸ್ · ಪ್ರಿಂಟ್","XEROX · PRINTOUTS","#c0392b","#ffffff"],
  ["ಮಿಲಿಟರಿ ಹೋಟೆಲ್","MILITARY HOTEL","#3c2a1e","#f5c542"],
  ["ಯೋಗ ಕೇಂದ್ರ","YOGA CENTRE","#5a7d3a","#ffffff"],
  ["ಕನ್ನಡಕ ಅಂಗಡಿ","OPTICALS","#203050","#ffffff"],
];
const SIGNS = SHOPS; // older code paths
const BCOL = ["#cfc6b4","#c9b79c","#b9b2a5","#d6cbb5","#bfae96","#c2b8a6"];
function rr(g,x,y,w,h,r){ g.beginPath(); g.roundRect(x,y,w,h,r); }
function shadowCircle(g,x,y,r){ g.fillStyle="rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(x,y,r,r*0.8,0,0,7); g.fill(); }
function stripeBar(g,x,y,w,h){ g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip(); g.fillStyle="#fff"; g.fillRect(x,y,w,h); g.fillStyle="#ff3b30"; const L = Math.max(w,h); for (let k=-h;k<L+h;k+=14){ g.beginPath(); if (w>h){ g.moveTo(x+k,y); g.lineTo(x+k+7,y); g.lineTo(x+k+7-h,y+h); g.lineTo(x+k-h,y+h); } else { g.moveTo(x,y+k); g.lineTo(x,y+k+7); g.lineTo(x+w,y+k+7-w); g.lineTo(x+w,y+k-w); } g.fill(); } g.restore(); g.strokeStyle="#333"; g.lineWidth=2; g.strokeRect(x,y,w,h); }
function shade(hex, amt){ const n = parseInt(hex.slice(1),16); let r=n>>16, g=(n>>8)&255, b=n&255; const f = v => Math.max(0,Math.min(255, Math.round(amt<0 ? v*(1+amt) : v+(255-v)*amt))); return `rgb(${f(r)},${f(g)},${f(b)})`; }
const pick = (R, a) => a[Math.floor(R()*a.length)];
const FP = { main:2.8, side:2.0, gully:0.25 }; // footpath widths
function roadOrder(kind){ return kind==="gully"?0:kind==="side"?1:2; }

function buildMapArt(R){
  const S = 2*HALF*PX; mapCanvas = document.createElement('canvas'); mapCanvas.width = mapCanvas.height = S; roofCanvas = document.createElement('canvas'); roofCanvas.width = roofCanvas.height = S;
  const g = mapCanvas.getContext('2d'), rg = roofCanvas.getContext('2d'); ART.trees = [];
  for (const c of [g, rg]){ c.setTransform(PX,0,0,PX,HALF*PX,HALF*PX); c.lineCap="round"; c.lineJoin="round"; }
  const roads = ROADS.slice().sort((a,b)=>roadOrder(a.kind)-roadOrder(b.kind));
  // 1. narrow gaps between houses: dusty shadowed ground
  g.fillStyle = MAP.lot; g.fillRect(-HALF,-HALF,2*HALF,2*HALF);
  for (let i=0;i<600;i++){ g.fillStyle = `rgba(${R()<0.5?"60,50,40":"150,120,80"},${0.05+R()*0.08})`; g.beginPath(); g.arc(-HALF+R()*2*HALF, -HALF+R()*2*HALF, 0.5+R()*2, 0, 7); g.fill(); }
  // 2. park and metro construction site
  drawPark(g, rg, R); drawSite(g, rg, R);
  // 3. buildings: frontage along every road, then back rows filling the blocks
  const occ = new Uint8Array(T*T), lots = [];
  const fits = (cx,cz,ang,w,d) => { const ca=Math.cos(ang), sa=Math.sin(ang); let bad=0, n=0;
    for (let u=-0.45;u<=0.45;u+=0.15) for (let v=0.05;v<=0.95;v+=0.15){ const lx=u*w, ly=v*d, x=cx+lx*ca-ly*sa, z=cz+lx*sa+ly*ca, [r,c]=tileAt(x,z); n++; if (r<0||c<0||r>=T||c>=T){ bad+=0; continue; } if (grid[r][c]!==BUILD) return false; if (occ[r*T+c]) bad++; }
    return bad/n < 0.2; };
  const mark = (cx,cz,ang,w,d) => { const ca=Math.cos(ang), sa=Math.sin(ang); for (let u=-0.5;u<=0.5;u+=0.1) for (let v=0;v<=1;v+=0.1){ const lx=u*w, ly=v*d, x=cx+lx*ca-ly*sa, z=cz+lx*sa+ly*ca, [r,c]=tileAt(x,z); if (r>=0&&c>=0&&r<T&&c<T) occ[r*T+c]=1; } };
  for (const rd of roads){ const fp = FP[rd.kind];
    for (const side of [1,-1]){ let acc = R()*3; const p = rd.pts;
      for (let i=1;i<p.length;i++){ acc += Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); const w = rd.kind==="gully" ? 3+R()*2.5 : 4+R()*4.5; if (acc < w*MAP.frontGap) continue; acc = 0;
        const a=p[Math.max(0,i-2)], b=p[Math.min(p.length-1,i+1)], tx=b[0]-a[0], tz=b[1]-a[1], L=Math.hypot(tx,tz)||1, nx=tz/L*side, nz=-tx/L*side;
        const off = rd.w/2 + fp + 0.1 + R()*0.6, cx = p[i][0]+nx*off, cz = p[i][1]+nz*off;
        // local frame: +x along the road, +y away from it (front edge faces the road)
        const ang = Math.atan2(nz, nx) - Math.PI/2;
        for (const d of [8+R()*5, 6, 4.2]) if (fits(cx,cz,ang,w,d)){ mark(cx,cz,ang,w,d); lots.push({ cx,cz,ang,w,d, front:true, kind:rd.kind }); break; }
      } } }
  for (let z=-HALF+2; z<HALF-2; z+=3.2) for (let x=-HALF+2; x<HALF-2; x+=3.2){ const jx=x+R()*1.5, jz=z+R()*1.5, [r,c]=tileAt(jx,jz); if (r<1||c<1||r>=T-1||c>=T-1 || grid[r][c]!==BUILD || occ[r*T+c]) continue;
    const ang = angAt[r][c] + (R()-0.5)*0.12, w = 4+R()*4, d = 4+R()*5; if (R() > MAP.keepBack) continue; if (fits(jx,jz,ang,w,d)){ mark(jx,jz,ang,w,d); lots.push({ cx:jx, cz:jz, ang, w, d, front:false }); } }
  lots.sort((a,b)=>(a.front?1:0)-(b.front?1:0)); ART.lots = lots; ART.occ = occ;
  let shopI = Math.floor(R()*SHOPS.length);
  for (const L of lots){ g.save(); g.translate(L.cx, L.cz); g.rotate(L.ang); rg.save(); rg.translate(L.cx, L.cz); rg.rotate(L.ang);
    const SL = MAP.shopList ? MAP.shopList.map(i=>SHOPS[i]) : SHOPS.slice(0,12); const shop = L.front && R()<MAP.shopRate ? SL[(shopI++)%SL.length] : null;
    if (!shop && (!L.front || MAP.compound>0.5) && R()<MAP.compound && L.w>5 && L.d>5) drawCompoundHouse(g, L, R); else drawBuildingLocal(g, L, R, shop);
    g.restore(); rg.restore(); }
  // 4. footpaths: broken granite slabs, then open drains and red soil at the edges
  for (const rd of roads){ if (rd.kind==="gully") continue; const fw = rd.w + 2*FP[rd.kind];
    g.strokeStyle="#b8674a"; g.lineWidth=fw; tracePath(g, rd.pts); g.stroke();
    g.strokeStyle="#e08a62"; g.lineWidth=fw-0.15; g.setLineDash([0.42,0.05]); tracePath(g, rd.pts); g.stroke(); g.setLineDash([]); // interlocking pavers
    g.strokeStyle="rgba(70,66,60,.35)"; g.lineWidth=0.04; for (const sg of [1,-1]) for (let o=rd.w/2+0.45; o<fw/2; o+=0.45){ tracePath(g, offsetLine(rd.pts, sg*o)); g.stroke(); } }
  for (const rd of roads){ if (rd.kind==="gully") continue; const fw = rd.w + 2*FP[rd.kind];
    for (let k=0;k<rd.pts.length;k+=3){ if (R()<0.75) continue; const p=rd.pts[k], s=R()<0.5?1:-1, n=nrm(rd.pts,k), off=rd.w/2+FP[rd.kind]*R(); g.fillStyle=R()<0.5?"#7d7466":"#9c8a6c"; g.beginPath(); g.ellipse(p[0]+n[0]*off*s, p[1]+n[1]*off*s, 0.4+R()*0.6, 0.3+R()*0.4, R()*3, 0, 7); g.fill(); } }
  for (const rd of roads){ if (rd.kind!=="side") continue; for (const s of [1,-1]){ const line = offsetLine(rd.pts, s*(rd.w/2+0.35));
    const dl = line.filter(q=>!ROADS.some(o=>o!==rd && o.kind!=="gully" && nearestOnRoad(o,q[0],q[1]).d < o.w/2+1.5));
    g.strokeStyle="#3f4237"; g.lineWidth=0.75; segStroke(g,dl); g.strokeStyle="#9a958a"; g.lineWidth=0.75; g.setLineDash([1.0,0.1, 1.0,0.1, 1.0,0.9]); segStroke(g,dl); g.setLineDash([]); } }
  // 5. road surfaces: gullies (rough concrete), side roads (tar), main roads (white-topped concrete)
  for (const rd of roads){ g.lineWidth = rd.w;
    if (rd.kind==="main"){ g.strokeStyle="#545b67"; tracePath(g, rd.pts); g.stroke(); g.strokeStyle="#5b6270"; g.lineWidth=rd.w-0.1; g.setLineDash([4.5,0.06]); tracePath(g, rd.pts); g.stroke(); g.setLineDash([]); }
    else if (rd.kind==="side"){ g.strokeStyle="#4f5560"; tracePath(g, rd.pts); g.stroke(); }
    else { g.strokeStyle="#a99272"; tracePath(g, rd.pts); g.stroke(); } }
  g.fillStyle="#5b6270"; g.beginPath(); g.arc(JUNCTION.x,JUNCTION.z,JUNCTION.r,0,7); g.fill(); g.strokeStyle="rgba(60,58,52,.25)"; g.lineWidth=0.06; const JR=JUNCTION.r, JR2=JR*JR; for (let q=-JR+1;q<=JR-1;q+=4.5){ g.beginPath(); g.moveTo(q,-Math.sqrt(JR2-q*q)); g.lineTo(q,Math.sqrt(JR2-q*q)); g.stroke(); g.beginPath(); g.moveTo(-Math.sqrt(JR2-q*q),q); g.lineTo(Math.sqrt(JR2-q*q),q); g.stroke(); }
  // wear: faded tar, square re-tar patches, cracks, oil stains, red dust at the edges
  for (const rd of roads){ const p = rd.pts;
    for (let k=1;k<p.length-1;k++){ const n=nrm(p,k), ang=Math.atan2(p[k+1][1]-p[k-1][1], p[k+1][0]-p[k-1][0]);
      if (R()<(rd.kind==="side"?0.16:0.015)){ const sz=0.8+R()*1.6, off=(R()-0.5)*(rd.w-2*sz-0.4); g.save(); g.translate(p[k][0]+n[0]*off, p[k][1]+n[1]*off); g.rotate(ang+(R()-0.5)*0.2); g.fillStyle = rd.kind==="side" ? (R()<0.5?"#4f5255":"#686b6d") : "rgba(80,78,72,.25)"; g.fillRect(-sz, -sz*0.6, sz*2*(0.8+R()*0.6), sz*1.2*(0.8+R()*0.5)); g.restore(); }
      if (R()<0.1){ const off=(R()-0.5)*(rd.w-2); let x=p[k][0]+n[0]*off, z=p[k][1]+n[1]*off; g.strokeStyle="rgba(35,35,35,.35)"; g.lineWidth=0.06; g.beginPath(); g.moveTo(x,z); for (let q=0;q<4;q++){ x+=(R()-0.5)*1.6; z+=(R()-0.5)*1.6; g.lineTo(x,z); } g.stroke(); }
      if (R()<0.06){ const off=(R()-0.5)*(rd.w-2); g.fillStyle="rgba(25,25,25,.16)"; g.beginPath(); g.ellipse(p[k][0]+n[0]*off, p[k][1]+n[1]*off, 0.4+R()*0.7, 0.3+R()*0.4, R()*3, 0, 7); g.fill(); } }
    if (rd.kind!=="gully") for (const s of [1,-1]){ g.strokeStyle="rgba(150,98,58,.28)"; g.lineWidth=0.9; segStroke(g, offsetLine(rd.pts, s*(rd.w/2-0.45)).filter(q=>!insideOther(q,rd))); } }
  // 6. markings: faded lane lines; painted yellow-and-black kerbs on the main roads
  g.strokeStyle="#f2f2ee"; g.lineCap="butt";
  for (const rd of roads){ if (rd.kind==="gully") continue; g.globalAlpha = rd.kind==="main" ? 0.9 : 0.6; const clipJ = pts => pts.filter(p=>Math.hypot(p[0],p[1])>JUNCTION.r+3 && !insideOther(p,rd));
    if (rd.kind==="main"){ const lane = rd.med/2 + (rd.w/2-rd.med/2)/2; for (const s of [1,-1]){ g.lineWidth=0.16; g.setLineDash([2.6,3.4]); segStroke(g, clipJ(offsetLine(rd.pts, s*lane))); g.setLineDash([]); g.lineWidth=0.12; segStroke(g, clipJ(offsetLine(rd.pts, s*(rd.w/2-0.6)))); } }
    else { g.lineWidth=0.12; g.setLineDash([1.8,4.5]); segStroke(g, clipJ(rd.pts)); g.setLineDash([]); } }
  g.globalAlpha = 1;
  for (const rd of roads){ if (rd.kind!=="main") continue; for (const s of [1,-1]){ const line = offsetLine(rd.pts, s*(rd.w/2)).filter(p=>Math.hypot(p[0],p[1])>JUNCTION.r+1 && !ROADS.some(o=>o!==rd && o.kind!=="gully" && nearestOnRoad(o,p[0],p[1]).d < o.w/2+0.5)); g.lineWidth=0.3; g.strokeStyle="#d9b53a"; segStroke(g,line); g.strokeStyle="#1f1f1f"; g.setLineDash([0.7,0.7]); segStroke(g,line); g.setLineDash([]); } }
  g.lineCap="round";
  // yellow hatched gore markings in front of each median nose at the junction
  for (const rd of roads){ if (!rd.med) continue; for (const run of medianRuns(rd)) for (const end of [0,1]){ const a = end ? run[run.length-1] : run[0], b = end ? run[run.length-3] : run[2]; if (!b || Math.hypot(a[0],a[1]) > JUNCTION.r+5) continue;
      const dx=a[0]-b[0], dz=a[1]-b[1], L=Math.hypot(dx,dz)||1, fx=dx/L, fz=dz/L, hw=rd.med/2+0.5, tip=[a[0]+fx*6, a[1]+fz*6];
      g.save(); g.beginPath(); g.moveTo(a[0]-fz*hw, a[1]+fx*hw); g.lineTo(tip[0],tip[1]); g.lineTo(a[0]+fz*hw, a[1]-fx*hw); g.closePath(); g.strokeStyle="#e0b830"; g.lineWidth=0.18; g.stroke(); g.clip();
      g.lineWidth=0.3; for (let q=-8;q<8;q+=0.9){ g.beginPath(); g.moveTo(a[0]+fx*q-fz*8, a[1]+fz*q+fx*8); g.lineTo(a[0]+fx*(q+3)+fz*8, a[1]+fz*(q+3)-fx*8); g.stroke(); } g.restore(); } }
  // 7. medians (yellow-and-black painted kerb, soil, shrubs)
  for (const rd of roads){ if (!rd.med) continue; g.lineCap="butt";
    for (const run of medianRuns(rd)){ g.strokeStyle="#d9b53a"; g.lineWidth=rd.med; tracePath(g,run); g.stroke(); g.strokeStyle="#1d1d1d"; g.setLineDash([0.9,0.9]); tracePath(g,run); g.stroke(); g.setLineDash([]);
      g.strokeStyle="#6b5a40"; g.lineWidth=rd.med-0.6; tracePath(g,run); g.stroke();
      for (let k=0;k<run.length;k+=2){ if (R()<0.35) continue; g.fillStyle=pick(R,["#4d6b33","#5b7a3a","#3f5c2a","#6f7d3f"]); g.beginPath(); g.arc(run[k][0]+(R()-0.5)*(rd.med-1.2), run[k][1]+(R()-0.5)*(rd.med-1.2), 0.3+R()*0.45, 0, 7); g.fill(); } }
    g.lineCap="round"; }
  // 8. speed breakers (painted stripes across the road)
  for (const b of breakers){ g.save(); g.translate(b.x,b.z); g.rotate(b.ang); for (let k=0;k<Math.ceil(b.w/0.9);k++){ g.fillStyle = k%2 ? "#232323" : "#d9c24a"; g.fillRect(-0.45, -b.w/2+k*0.9, 0.9, 0.9); } g.fillStyle="rgba(0,0,0,.2)"; g.fillRect(0.45,-b.w/2,0.15,b.w); g.restore(); }
  // 9. Silk Board junction: zebra crossings, island with a traffic police booth
  for (const rd of roads){ if (rd.kind!=="main") continue; for (const sgn of [1,-1]){ const k = idxAtDist(rd.pts, JUNCTION.r+1.6, sgn); if (k<1) continue; const p=rd.pts[k], ang=Math.atan2(rd.pts[k+1][1]-rd.pts[k-1][1], rd.pts[k+1][0]-rd.pts[k-1][0]);
      g.save(); g.translate(p[0],p[1]); g.rotate(ang); g.globalAlpha=0.6; g.fillStyle="#f2f2ee"; for (let q=-rd.w/2+0.8; q<rd.w/2-0.8; q+=1.1){ if (Math.abs(q)<rd.med/2+0.3) continue; g.fillRect(-1.2, q, 2.4, 0.6); } g.globalAlpha=1; g.restore(); } }
  if (MAP.junction.island){ const IR=MAP.junction.island; g.fillStyle="#d9b53a"; g.beginPath(); g.arc(0,0,IR+0.1,0,7); g.fill(); g.strokeStyle="#1d1d1d"; g.lineWidth=0.35; g.setLineDash([0.8,0.8]); g.beginPath(); g.arc(0,0,IR,0,7); g.stroke(); g.setLineDash([]);
  g.fillStyle="#5e7a3c"; g.beginPath(); g.arc(0,0,IR-0.4,0,7); g.fill(); g.fillStyle="#efefe8"; rr(g,-1.1,-1.1,2.2,2.2,0.2); g.fill(); g.fillStyle="#b23030"; g.fillRect(-1.1,-1.1,2.2,0.45);
  g.fillStyle="#1d1d1d"; g.textAlign="center"; g.textBaseline="middle"; g.font=`700 0.38px "Noto Sans Kannada",sans-serif`; g.fillText("ಸಂಚಾರ ಪೊಲೀಸ್",0,0.15); g.font=`800 0.3px "Baloo 2",sans-serif`; g.fillText("TRAFFIC POLICE",0,0.65); }
  // 10. footpath life: poles, junction boxes, bins, sand, posters, plants (placed irregularly)
  const poles = [];
  for (const rd of roads){ if (rd.kind==="gully") continue; for (const s of [1,-1]){ let acc=R()*10; const p=rd.pts; const line=[];
      for (let k=1;k<p.length-1;k++){ acc += Math.hypot(p[k][0]-p[k-1][0], p[k][1]-p[k-1][1]); if (acc < 15+R()*9) continue; acc=0; if (Math.hypot(p[k][0],p[k][1])<JUNCTION.r+3) continue; const n=nrm(p,k), off=rd.w/2+FP[rd.kind]-0.45; line.push([p[k][0]+n[0]*off*s, p[k][1]+n[1]*off*s]); }
      poles.push(line); } }
  ART.poles = poles;
  for (const line of poles) for (const [x,z] of line){ g.fillStyle="rgba(0,0,0,.3)"; g.fillRect(x+0.1,z+0.1,0.38,0.38); g.fillStyle="#b6b2a8"; g.fillRect(x-0.19,z-0.19,0.38,0.38); g.strokeStyle="#7d7a73"; g.lineWidth=0.05; g.strokeRect(x-0.19,z-0.19,0.38,0.38); }
  for (const rd of roads){ if (rd.kind==="gully") continue; for (let k=2;k<rd.pts.length-2;k++){ if (R()>0.09 || Math.hypot(rd.pts[k][0],rd.pts[k][1])<JUNCTION.r+3) continue; const n=nrm(rd.pts,k), s=R()<0.5?1:-1, off=rd.w/2+FP[rd.kind]*0.55, x=rd.pts[k][0]+n[0]*off*s, z=rd.pts[k][1]+n[1]*off*s, kind=pick(R,["box","bin","bin","plant","sand","milk","box"]);
      drawStreetBit(g, kind, x, z, Math.atan2(n[1],n[0]), R); } }
  // metro pillars and roadside clutter that blocks autos
  for (const p of pillars){ if (p.kind!=="metro") continue; g.save(); g.translate(p.x,p.z); g.rotate(p.ang||0); g.fillStyle="rgba(0,0,0,.3)"; g.fillRect(-0.9+0.4,-0.65+0.5,1.8,1.3); g.fillStyle="#bdb8ad"; rr(g,-0.9,-0.65,1.8,1.3,0.25); g.fill(); g.strokeStyle="#8f8a80"; g.lineWidth=0.08; g.stroke(); g.fillStyle="rgba(255,255,255,.18)"; g.fillRect(-0.8,-0.55,0.6,1.1); g.restore(); }
  for (const o of scooters) drawClutter(g, o);
  // ---- roof layer (drawn over the autos) ----
  // metro viaduct over Hosur Road
  const hz = ROADS.find(r=>r.metro) || ROADS[0]; rg.lineCap="butt"; rg.strokeStyle="rgba(0,0,0,.12)"; rg.lineWidth=8.5; tracePath(rg, offsetLine(hz.pts,-1.2)); rg.stroke(); rg.strokeStyle="rgba(176,172,163,.62)"; rg.lineWidth=7.5; tracePath(rg, hz.pts); rg.stroke(); rg.strokeStyle="rgba(140,136,128,.5)"; rg.lineWidth=2.2; tracePath(rg, hz.pts); rg.stroke();
  rg.strokeStyle="rgba(120,116,108,.55)"; rg.lineWidth=0.25; for (const s of [1,-1]){ tracePath(rg, offsetLine(hz.pts, s*3.7)); rg.stroke(); }
  rg.strokeStyle="rgba(120,116,108,.35)"; rg.lineWidth=7.4; rg.setLineDash([0.2,12]); tracePath(rg, hz.pts); rg.stroke(); rg.setLineDash([]); rg.lineCap="round";
  // rain trees with irregular canopies along the footpaths
  for (const rd of roads){ if (rd.kind==="gully") continue; for (const s of [1,-1]){ let acc=R()*12; const p=rd.pts;
      for (let k=1;k<p.length-1;k++){ acc += Math.hypot(p[k][0]-p[k-1][0], p[k][1]-p[k-1][1]); if (acc < 14+R()*16) continue; acc=0; if (Math.hypot(p[k][0],p[k][1])<JUNCTION.r+4 || R()<0.3) continue;
        const n=nrm(p,k), off=rd.w/2+FP[rd.kind]*0.5; drawRainTree(g, rg, p[k][0]+n[0]*off*s, p[k][1]+n[1]*off*s, 2.6+R()*1.8, R); } } }
  // tangled overhead cables between poles (and some across the road)
  rg.lineWidth=0.05; rg.strokeStyle="rgba(25,25,25,.42)";
  for (const line of poles) for (let i=1;i<line.length;i++){ const [ax,az]=line[i-1],[bx,bz]=line[i]; if (Math.hypot(bx-ax,bz-az)>28) continue; for (let w=0;w<1+Math.floor(R()*3);w++){ const sag=0.4+R()*0.9; rg.beginPath(); rg.moveTo(ax,az); rg.quadraticCurveTo((ax+bx)/2+sag*0.6,(az+bz)/2+sag,bx,bz); rg.stroke(); } }
  for (let i=0;i<poles.length-1;i+=2){ const A=poles[i], B=poles[i+1]; for (let k=0;k<Math.min(A.length,B.length);k++){ if (R()<0.6 || Math.hypot(A[k][0]-B[k][0],A[k][1]-B[k][1])>22) continue; rg.beginPath(); rg.moveTo(A[k][0],A[k][1]); rg.quadraticCurveTo((A[k][0]+B[k][0])/2+0.5,(A[k][1]+B[k][1])/2+0.8,B[k][0],B[k][1]); rg.stroke(); } }
  // traffic signals at the junction corners
  for (const a of [0.6,2.2,3.8,5.4]){ const x=Math.cos(a)*(JUNCTION.r+1.5), z=Math.sin(a)*(JUNCTION.r+1.5); if (!solidAt(x,z)) continue; g.fillStyle="#333"; g.beginPath(); g.arc(x,z,0.18,0,7); g.fill(); rg.save(); rg.translate(x,z); rg.rotate(a+Math.PI/2); rg.fillStyle="#1b1b1b"; rr(rg,-0.25,-0.75,0.5,1.5,0.1); rg.fill(); ["#c0392b","#b7950b","#1e8449"].forEach((c,i)=>{ rg.fillStyle=c; rg.beginPath(); rg.arc(0,-0.45+i*0.45,0.15,0,7); rg.fill(); }); rg.restore(); }
  // junction name board
  rg.save(); rg.translate(-17.5,-13); rg.rotate(-0.08); rg.fillStyle="#0e5a32"; rr(rg,-3.6,-0.9,7.2,1.8,0.15); rg.fill(); rg.strokeStyle="#e8e8e0"; rg.lineWidth=0.1; rg.stroke(); rg.fillStyle="#f2f2ea"; rg.textAlign="center"; rg.textBaseline="middle"; rg.font=`700 0.6px "Noto Sans Kannada",sans-serif`; rg.fillText(MAP.board[0],0,-0.3); rg.font=`800 0.5px "Baloo 2",sans-serif`; rg.fillText(MAP.board[1],0,0.42); rg.restore();
  // bus stop on Hosur Road
  { const hz = ROADS[0]; const k = idxAtDist(hz.pts, JUNCTION.r+12, -1), p=hz.pts[k], n=nrm(hz.pts,k), ang=Math.atan2(hz.pts[k+1][1]-hz.pts[k-1][1], hz.pts[k+1][0]-hz.pts[k-1][0]); const off=hz.w/2+FP.main*0.55; rg.save(); rg.translate(p[0]-n[0]*off, p[1]-n[1]*off); rg.rotate(ang); rg.fillStyle="rgba(0,0,0,.2)"; rg.fillRect(-2.3,-0.6,4.8,1.4); rg.fillStyle="#2d5f8a"; rg.fillRect(-2.4,-0.75,4.8,1.3); rg.fillStyle="#e8e8e0"; rg.textAlign="center"; rg.textBaseline="middle"; rg.font=`700 0.42px "Noto Sans Kannada",sans-serif`; rg.fillText("ಬಸ್ ನಿಲ್ದಾಣ · BUS STOP",0,-0.1); rg.restore(); }
}
// is a point on some other road's surface (so markings of this road should stop there)?
function insideOther(q, rd){ if (Math.hypot(q[0]-JUNCTION.x,q[1]-JUNCTION.z) < JUNCTION.r+1) return true; for (const o of ROADS){ if (o===rd || roadOrder(o.kind) < roadOrder(rd.kind)) continue; if (nearestOnRoad(o,q[0],q[1]).d < o.w/2+0.3) return true; } return false; }
function nrm(p,k){ const a=p[Math.max(0,k-1)], b=p[Math.min(p.length-1,k+1)], tx=b[0]-a[0], tz=b[1]-a[1], L=Math.hypot(tx,tz)||1; return [tz/L, -tx/L]; }
function segStroke(g, pts){ if (pts.length<2) return; g.beginPath(); g.moveTo(pts[0][0],pts[0][1]); for (let i=1;i<pts.length;i++){ if (Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])>3) g.moveTo(pts[i][0],pts[i][1]); else g.lineTo(pts[i][0],pts[i][1]); } g.stroke(); }
// index of the point at a given distance from the junction, on one side (sgn) of it
function idxAtDist(p, dist, sgn){ let i0=0, b0=1e9; p.forEach((q,i)=>{ const d=Math.hypot(q[0],q[1]); if (d<b0){ b0=d; i0=i; } }); let best=-1, bd=1e9; for (let i=1;i<p.length-1;i++){ if (sgn>0 ? i<=i0 : i>=i0) continue; const d=Math.abs(Math.hypot(p[i][0],p[i][1])-dist); if (d<bd){ bd=d; best=i; } } return best; }
const WALLS = ["#f6c453","#f28b82","#7fd1ae","#7ab8f5","#f7a072","#c3a6f2","#9be3a0","#ffb3c7","#f9e27d","#ffd8a8","#8fd8e8","#e8875f"];
// one building in local coords: x along the road (centred), y from the front edge (0) back to depth d
function drawBuildingLocal(g, L, R, shop){
  const w=L.w, d=L.d, floors = Math.max(MAP.floorMin||1, Math.min(MAP.floorMax, 1+Math.floor(R()*3)+(R()<0.15?2:0))), sh = 0.25+floors*0.32, type=R(), wall=pick(R,WALLS); L.floors=floors; L.wall=wall; L.shop=shop; L.roof=type;
  g.fillStyle="rgba(0,0,0,.28)"; g.fillRect(-w/2+sh*0.6, sh*0.6, w, d);
  // facade lip on the street side: shutter for shops, wall with a balcony rail for houses, posters and rain stains
  if (L.front){ g.fillStyle=shade(wall,-0.2); g.fillRect(-w/2, -0.45, w, 0.45);
    if (shop){ g.fillStyle="#7f8388"; g.fillRect(-w/2+0.25, -0.42, w-0.5, 0.38); g.fillStyle="rgba(0,0,0,.25)"; for (let q=-0.42;q<-0.05;q+=0.08) g.fillRect(-w/2+0.25, q, w-0.5, 0.02); }
    else { g.strokeStyle="#3a3a3a"; g.lineWidth=0.04; g.beginPath(); g.moveTo(-w/2+0.3,-0.3); g.lineTo(w/2-0.3,-0.3); g.stroke(); for (let q=-w/2+0.3;q<w/2-0.3;q+=0.25){ g.beginPath(); g.moveTo(q,-0.3); g.lineTo(q,-0.05); g.stroke(); } }
    if (R()<0.35){ for (let k=0;k<2;k++){ g.fillStyle=pick(R,["#d8c7a0","#c9b38a","#e0d7c3","#b9a07c"]); g.save(); g.translate(-w/2+0.5+R()*(w-1.2), -0.4); g.rotate((R()-0.5)*0.2); g.fillRect(0,0,0.45,0.32); g.restore(); } } // peeling posters
    if (shop && R()<0.7){ const tc=pick(R,["#3f6a8f","#4f7a4f","#9a5a2e","#7a7f80","#8f3f3f"]); g.fillStyle=tc; g.fillRect(-w/2+0.1, -1.35, w-0.2, 0.9); g.fillStyle="rgba(255,255,255,.12)"; for (let q=-w/2+0.1;q<w/2;q+=0.5) g.fillRect(q,-1.35,0.25,0.9); g.fillStyle="rgba(0,0,0,.15)"; g.fillRect(-w/2+0.1,-0.5,w-0.2,0.06); } // faded awning
  }
  // roof
  if (type<0.6){ // concrete terrace
    const base=pick(R,["#bdb7aa","#c4bdb0","#b2ada3","#c9c2b4"]); g.fillStyle=shade(base,-0.1); g.fillRect(-w/2,0,w,d); g.fillStyle=base; g.fillRect(-w/2+0.25,0.25,w-0.5,d-0.5);
    for (let k=0;k<4;k++){ g.fillStyle=`rgba(${R()<0.5?"70,70,60":"60,80,50"},${0.07+R()*0.1})`; g.beginPath(); g.ellipse(-w/2+R()*w, R()*d, 0.4+R()*1.2, 0.3+R()*0.8, R()*3, 0, 7); g.fill(); }
    g.fillStyle="rgba(40,40,35,.12)"; g.fillRect(-w/2+0.25, d-0.6, w-0.5, 0.35); // rain stain along the back
    if (R()<0.75){ const tx=-w/2+0.9+R()*(w-1.8), tz=0.9+R()*(d-1.8); L.tank=[tx,tz]; g.fillStyle="rgba(0,0,0,.3)"; g.beginPath(); g.arc(tx+0.25,tz+0.25,0.55,0,7); g.fill(); g.fillStyle="#141414"; g.beginPath(); g.arc(tx,tz,0.55,0,7); g.fill(); g.strokeStyle="#3a3a3a"; g.lineWidth=0.06; g.beginPath(); g.arc(tx,tz,0.35,0,7); g.stroke(); } // Sintex tank
    if (R()<0.3 && w>4.5){ g.fillStyle="#59656f"; g.fillRect(-w/2+0.5, d*0.55, 1.8, 0.8); g.fillStyle="#7d8b96"; for (let q=0;q<4;q++) g.fillRect(-w/2+0.5+q*0.45, d*0.55, 0.05, 0.8); } // solar water heater
    if (R()<0.25){ g.strokeStyle="#5a5a5a"; g.lineWidth=0.06; for (let q=0;q<4;q++){ const sx=-w/2+0.4+q*(w-0.8)/3; g.beginPath(); g.moveTo(sx,d-0.3); g.lineTo(sx+0.1,d-0.75); g.stroke(); } } // rebar for the next floor
    if (R()<0.3){ g.strokeStyle="#ccc"; g.lineWidth=0.04; g.beginPath(); g.moveTo(-w/2+0.6, d*0.75); g.lineTo(w/2-0.6, d*0.72); g.stroke(); for (let q=0;q<4;q++){ g.fillStyle=pick(R,["#a33","#2a6496","#c9a227","#eee","#6a3d7a"]); g.fillRect(-w/2+0.8+q*(w-1.6)/4, d*0.73, 0.35, 0.45); } } // drying clothes
    if (floors>=3 && R()<0.5){ g.fillStyle="#a9a397"; g.fillRect(w/2-2.0, d-2.2, 1.6, 1.8); g.fillStyle="rgba(0,0,0,.15)"; g.fillRect(w/2-0.4, d-2.2, 0.2, 1.8); } // stair head-room
  } else if (type<0.74){ // faded blue tarp held down with tyres and bricks
    g.fillStyle="#b2ada3"; g.fillRect(-w/2,0,w,d); g.fillStyle=pick(R,["#4d6f92","#56789a","#466584"]); g.fillRect(-w/2+0.2,0.2,w-0.4,d-0.4);
    g.strokeStyle="rgba(255,255,255,.12)"; g.lineWidth=0.12; for (let q=0.6;q<d;q+=0.8){ g.beginPath(); g.moveTo(-w/2+0.2,q); g.quadraticCurveTo(0,q+0.3,w/2-0.2,q-0.1); g.stroke(); }
    g.fillStyle="#1d1d1d"; for (let q=0;q<2;q++){ g.beginPath(); g.arc(-w/4+q*w/2, d*(0.35+q*0.3), 0.32, 0, 7); g.fill(); } g.fillStyle="#9b5a3c"; g.fillRect(w/2-0.9, 0.5, 0.45, 0.22);
  } else if (type<0.88){ // corrugated tin sheet with rust
    g.fillStyle="#8d989c"; g.fillRect(-w/2,0,w,d); g.fillStyle="rgba(0,0,0,.12)"; for (let q=-w/2;q<w/2;q+=0.25) g.fillRect(q,0,0.1,d);
    g.fillStyle="rgba(140,75,40,.35)"; g.fillRect(-w/2+R()*w*0.5, R()*d*0.5, w*0.3, d*0.25); g.strokeStyle="rgba(0,0,0,.2)"; g.lineWidth=0.05; g.beginPath(); g.moveTo(-w/2,d/2); g.lineTo(w/2,d/2); g.stroke();
  } else { // old Mangalore-tile roof
    g.fillStyle="#9a5236"; g.fillRect(-w/2,0,w,d); g.fillStyle="rgba(0,0,0,.14)"; for (let q=0;q<d;q+=0.25) g.fillRect(-w/2,q,w,0.07);
    g.fillStyle="#6f3520"; g.fillRect(-w/2,d/2-0.12,w,0.24); g.fillStyle="rgba(255,255,255,.06)"; g.fillRect(-w/2,0,w,d/2-0.12); for (let k=0;k<5;k++){ g.fillStyle="rgba(40,40,30,.15)"; g.fillRect(-w/2+R()*w, R()*d, 0.5, 0.3); }
  }
  g.strokeStyle="rgba(0,0,0,.35)"; g.lineWidth=0.08; g.strokeRect(-w/2+0.04,0.04,w-0.08,d-0.08);
  // shop signboard along the front edge of the roof + things outside the shop
  if (shop){ const bw = Math.min(w-0.3, 6.5); g.fillStyle="rgba(0,0,0,.25)"; g.fillRect(-bw/2+0.08,0.08,bw,1.25); g.fillStyle=shop[2]; g.fillRect(-bw/2,0,bw,1.25); g.strokeStyle="rgba(255,255,255,.25)"; g.lineWidth=0.05; g.strokeRect(-bw/2+0.08,0.08,bw-0.16,1.09);
    g.save(); if (Math.cos(L.ang) < -0.05){ g.translate(0,1.25); g.rotate(Math.PI); }
    g.fillStyle=shop[3]; g.textAlign="center"; g.textBaseline="middle"; g.font=`700 0.5px "Noto Sans Kannada",sans-serif`; g.fillText(shop[0], 0, 0.42, bw-0.3); g.font=`800 0.34px "Baloo 2",sans-serif`; g.fillText(shop[1], 0, 0.95, bw-0.3); g.textBaseline="alphabetic"; g.restore();
    shopFront(g, shop[4], w, R); }
}
// what sits on the footpath outside each kind of shop (local coords, y<0 is the footpath)
function shopFront(g, kind, w, R){
  const y = L => -0.6-L;
  if (kind==="coconut"){ for (let k=0;k<9;k++){ g.fillStyle=k%3?"#5f8d3a":"#4e7a2e"; g.beginPath(); g.arc(-0.8+(k%3)*0.45+R()*0.1, y(0.6)+Math.floor(k/3)*0.4, 0.22, 0, 7); g.fill(); } for (let k=0;k<4;k++){ g.fillStyle="#8a6a3e"; g.beginPath(); g.arc(0.8+R()*0.8, y(0.3)+R()*0.6, 0.16, 0, 7); g.fill(); } }
  if (kind==="grocery"||kind==="veg"){ for (let k=0;k<3;k++){ g.fillStyle=k%2?"#2f5f9a":"#b03a3a"; g.fillRect(-1.4+k*0.75, y(0.7), 0.6, 0.45); g.fillStyle=kind==="veg"?pick(R,["#6b8f2f","#b7472a","#d9a03a"]):"rgba(255,255,255,.3)"; g.fillRect(-1.35+k*0.75, y(0.65), 0.5, 0.35); } }
  if (kind==="tea"||kind==="darshini"||kind==="coffee"){ for (let k=0;k<4;k++){ g.fillStyle=pick(R,["#b03a3a","#2f5f9a","#d9d9d9"]); g.beginPath(); g.arc(-1.2+k*0.65+R()*0.2, y(0.4)+R()*0.4, 0.2, 0, 7); g.fill(); } if (kind==="darshini"){ g.fillStyle="#cfd3d6"; g.fillRect(0.9, y(0.5), 1.2, 0.45); g.strokeStyle="#8a9094"; g.lineWidth=0.04; g.strokeRect(0.9, y(0.5), 1.2, 0.45); } }
  if (kind==="flowers"){ for (let k=0;k<3;k++){ g.fillStyle="#9a7a4a"; g.beginPath(); g.arc(-0.8+k*0.7, y(0.4), 0.3, 0, 7); g.fill(); g.fillStyle=pick(R,["#e8902a","#f2f2e6","#d64f6b"]); g.beginPath(); g.arc(-0.8+k*0.7, y(0.4), 0.22, 0, 7); g.fill(); } }
  if (kind==="puncture"||kind==="garage"){ for (let k=0;k<3;k++){ g.strokeStyle="#1d1d1d"; g.lineWidth=0.16; g.beginPath(); g.arc(-1+k*0.2, y(0.5)-k*0.08, 0.32, 0, 7); g.stroke(); } g.fillStyle="rgba(20,20,20,.25)"; g.beginPath(); g.ellipse(0.8, y(0.4), 0.7, 0.35, 0, 0, 7); g.fill(); }
  if (kind==="medical"){ g.fillStyle="#1f8a4c"; g.fillRect(w/2-0.9, y(0.1), 0.5, 0.15); g.fillRect(w/2-0.72, y(0.27), 0.15, 0.5); }
  if (kind==="bakery"||kind==="mobile") if (R()<0.7){ g.fillStyle="rgba(0,0,0,.25)"; g.fillRect(-0.3, y(0.8), 0.6, 1.4); g.fillStyle=pick(R,["#7a2e2e","#2e4a7a","#d9d4c7","#3b3b3b"]); rr(g,-0.25,y(0.9),0.5,1.3,0.2); g.fill(); } // parked scooter
}
// independent house with a compound wall, small yard, bougainvillea over the wall, maybe a coconut palm
function drawCompoundHouse(g, L, R){
  const w=L.w, d=L.d; g.fillStyle="#8b8169"; g.fillRect(-w/2,0,w,d); g.fillStyle="rgba(90,110,60,.35)"; g.fillRect(-w/2+0.3,0.3,w-0.6,d*0.35);
  const hw=w*0.62, hd=d*0.55; g.fillStyle="rgba(0,0,0,.25)"; g.fillRect(-hw/2+0.5,d-hd-0.2+0.5,hw,hd); const hcol=pick(R,["#c4bdb0","#b9b3a6","#9a5236"]); L.compound={hw,hd,col:hcol}; g.fillStyle=hcol; g.fillRect(-hw/2, d-hd-0.2, hw, hd); g.strokeStyle="rgba(0,0,0,.3)"; g.lineWidth=0.06; g.strokeRect(-hw/2, d-hd-0.2, hw, hd);
  if (R()<0.7){ g.fillStyle="#141414"; g.beginPath(); g.arc(-hw/2+0.8, d-hd+0.5, 0.45, 0, 7); g.fill(); }
  g.strokeStyle="#d8cfba"; g.lineWidth=0.22; g.strokeRect(-w/2+0.11,0.11,w-0.22,d-0.22); g.fillStyle="#555"; g.fillRect(-0.6,0,1.2,0.22); // wall + gate
  for (let k=0;k<6;k++){ const cx=-w/2+0.2+R()*1.5, cz=R()*1.6; g.fillStyle=pick(R,["#b8467a","#c2558a","#9e3b6b","#d06a9a"]); g.beginPath(); g.arc(cx,cz,0.3+R()*0.35,0,7); g.fill(); } g.fillStyle="#4d6b33"; g.beginPath(); g.arc(-w/2+0.6,0.6,0.35,0,7); g.fill();
  if (R()<0.5){ const px=w/2-1.0, pz=1.2; g.strokeStyle="#4f7a2e"; g.lineWidth=0.18; for (let k=0;k<8;k++){ const a=k/8*6.28+R()*0.3; g.beginPath(); g.moveTo(px,pz); g.quadraticCurveTo(px+Math.cos(a)*0.9, pz+Math.sin(a)*0.9-0.2, px+Math.cos(a)*1.7, pz+Math.sin(a)*1.7); g.stroke(); } g.fillStyle="#6b5a2e"; g.beginPath(); g.arc(px,pz,0.2,0,7); g.fill(); } // coconut palm
}
function drawStreetBit(g, kind, x, z, ang, R){
  g.save(); g.translate(x,z); g.rotate(ang);
  if (kind==="box"){ g.fillStyle="rgba(0,0,0,.25)"; g.fillRect(-0.3,-0.2,0.8,0.55); g.fillStyle="#7f8a86"; g.fillRect(-0.4,-0.3,0.8,0.55); g.strokeStyle="#5a625f"; g.lineWidth=0.05; g.strokeRect(-0.4,-0.3,0.8,0.55); g.fillStyle="#d9b53a"; g.fillRect(-0.12,-0.2,0.24,0.12); } // electrical junction box
  if (kind==="bin"){ g.fillStyle="rgba(0,0,0,.25)"; g.fillRect(-0.3,-0.3,0.8,0.8); g.fillStyle=pick(R,["#2f6b3f","#2c5a8a"]); g.fillRect(-0.4,-0.4,0.8,0.8); g.fillStyle="rgba(255,255,255,.15)"; g.fillRect(-0.4,-0.4,0.8,0.15); for (let k=0;k<3;k++){ g.fillStyle=pick(R,["#d9d4c7","#8a6a3e","#b03a3a"]); g.fillRect(-0.6+R()*1.2,-0.6+R()*1.2,0.15,0.1); } } // garbage bin + litter
  if (kind==="plant"){ g.fillStyle="#9a5a3c"; g.beginPath(); g.arc(0,0,0.3,0,7); g.fill(); g.fillStyle="#4f7a2e"; g.beginPath(); g.arc(0,0,0.35,0,7); g.fill(); }
  if (kind==="sand"){ g.fillStyle="#b89c6a"; g.beginPath(); g.ellipse(0,0,1.0,0.6,0,0,7); g.fill(); g.fillStyle="#cbb07c"; g.beginPath(); g.ellipse(-0.15,-0.1,0.55,0.3,0,0,7); g.fill(); }
  if (kind==="milk"){ for (let k=0;k<4;k++){ g.fillStyle=k%2?"#2c5a8a":"#3a6ea5"; g.fillRect(-0.5+(k%2)*0.5,-0.25+Math.floor(k/2)*0.5,0.45,0.45); g.strokeStyle="rgba(0,0,0,.3)"; g.lineWidth=0.03; g.strokeRect(-0.5+(k%2)*0.5,-0.25+Math.floor(k/2)*0.5,0.45,0.45); } } // stacked milk crates
  g.restore();
}
// Bengaluru's rain trees: big shady canopies, see-through enough to spot autos
function drawRainTree(g, rg, x, y, r, R){ ART.trees.push({ x, y, r });
  g.fillStyle="rgba(20,30,10,.2)"; g.beginPath(); for (let a=0;a<10;a++){ const rr2=r*(0.85+R()*0.3); g.lineTo(x+0.8+Math.cos(a/10*6.28)*rr2, y+1.0+Math.sin(a/10*6.28)*rr2*0.85); } g.closePath(); g.fill();
  g.fillStyle="#5d4632"; g.beginPath(); g.arc(x, y, 0.28, 0, 7); g.fill();
  rg.globalAlpha = 0.82;
  for (let i=0;i<9;i++){ const a=i/9*6.28+R(), d=r*0.5*R(); rg.fillStyle = pick(R,["#3d5e2c","#46683a","#4f7140","#3a5629"]); rg.beginPath(); rg.arc(x+Math.cos(a)*d, y+Math.sin(a)*d, r*(0.42+R()*0.25), 0, 7); rg.fill(); }
  for (let i=0;i<7;i++){ rg.fillStyle="rgba(150,180,100,.25)"; rg.beginPath(); rg.arc(x-r*0.35+R()*r*0.5, y-r*0.35+R()*r*0.5, r*0.16, 0, 7); rg.fill(); }
  if (R()<0.2) for (let i=0;i<10;i++){ rg.fillStyle="rgba(200,110,140,.55)"; rg.beginPath(); rg.arc(x+(R()-0.5)*r*1.3, y+(R()-0.5)*r*1.3, 0.14, 0, 7); rg.fill(); }
  rg.globalAlpha = 1;
}
function drawSite(g, rg, R){ if (!SITE_POLY) return;
  g.fillStyle="#c4683a"; polyPath(g, SITE_POLY); g.fill();
  for (let k=0;k<70;k++){ const x=16+R()*22, z=1+R()*20; if (!inPoly(x,z,SITE_POLY)) continue; g.fillStyle=`rgba(${R()<0.5?"80,55,25":"170,140,95"},.18)`; g.beginPath(); g.ellipse(x,z,0.4+R()*1.2,0.3+R()*0.8,R()*3,0,7); g.fill(); }
  g.strokeStyle="rgba(60,40,15,.25)"; g.lineWidth=0.35; g.beginPath(); g.moveTo(17,15); g.quadraticCurveTo(26,5,35,12); g.stroke(); g.beginPath(); g.moveTo(17.6,15.6); g.quadraticCurveTo(26,5.8,34.4,12.6); g.stroke();
  for (const s of siteBits){ g.fillStyle="rgba(0,0,0,.2)"; g.beginPath(); g.ellipse(s.x+0.3,s.z+0.4,s.r*1.1,s.r*0.9,0,0,7); g.fill(); g.fillStyle="#c2a473"; g.beginPath(); g.arc(s.x,s.z,s.r,0,7); g.fill(); g.fillStyle="#d3b886"; g.beginPath(); g.arc(s.x-0.2,s.z-0.2,s.r*0.55,0,7); g.fill(); }
  for (let k=0;k<6;k++){ g.fillStyle="#d7d2c4"; g.fillRect(22+(k%3)*0.75, 11+Math.floor(k/3)*0.5, 0.7, 0.45); } // cement bags
  g.strokeStyle="#6a4a3a"; g.lineWidth=0.08; for (let k=0;k<6;k++){ g.beginPath(); g.moveTo(15,13+k*0.12); g.lineTo(18,12.8+k*0.12); g.stroke(); } // rebar bundle
  // blue construction sheets along the boundary (gates are cut by the roads drawn later)
  g.strokeStyle="#3d6d9e"; g.lineWidth=0.35; polyPath(g, SITE_POLY); g.stroke(); g.strokeStyle="rgba(255,255,255,.35)"; g.lineWidth=0.1; g.setLineDash([2,1.2]); polyPath(g, SITE_POLY); g.stroke(); g.setLineDash([]);
  rg.fillStyle="#e9e2c6"; rr(rg,21,19.6,9,0.9,0.1); rg.fill(); rg.fillStyle="#222"; rg.textAlign="center"; rg.textBaseline="middle"; rg.font=`800 0.42px "Baloo 2"`; rg.fillText("METRO WORK IN PROGRESS · INCONVENIENCE REGRETTED", 25.5, 20.07, 8.6);
}
function drawPark(g, rg, R){ if (!PARK_POLY) return; const TK = MAP.park.track;
  g.fillStyle="#62783f"; polyPath(g, PARK_POLY); g.fill();
  for (let k=0;k<80;k++){ const x=TK[0]-12+R()*24, z=TK[1]-11+R()*22; if (!inPoly(x,z,PARK_POLY)) continue; g.fillStyle = R()<0.5 ? "rgba(255,255,230,.06)" : "rgba(30,50,10,.1)"; g.beginPath(); g.arc(x,z,0.4+R()*1.2,0,7); g.fill(); }
  g.strokeStyle="#b7a682"; g.lineWidth=1.4; g.beginPath(); g.ellipse(TK[0],TK[1],TK[2],TK[3],0.2,0,7); g.stroke(); // walking track
  for (const [x,z,a] of [[TK[0],TK[1]-TK[3]-0.6,0],[TK[0]+TK[2]-0.5,TK[1]+1,1.4],[TK[0]-TK[2]-0.5,TK[1],1.6]]){ g.save(); g.translate(x,z); g.rotate(a); g.fillStyle="#6d6a62"; g.fillRect(-0.8,-0.2,1.6,0.4); g.restore(); } // benches
  for (const t of parkTrees){ g.fillStyle="rgba(0,0,0,.2)"; g.beginPath(); g.arc(t.x+0.6,t.z+0.7,2.2,0,7); g.fill(); g.fillStyle="#5d4632"; g.beginPath(); g.arc(t.x,t.z,0.5,0,7); g.fill(); rg.globalAlpha=0.85; rg.fillStyle="#3f5f2d"; rg.beginPath(); rg.arc(t.x,t.z,2.2,0,7); rg.fill(); rg.fillStyle="#4f7140"; rg.beginPath(); rg.arc(t.x-0.5,t.z-0.5,1.3,0,7); rg.fill(); rg.globalAlpha=1; }
  g.strokeStyle="#3f6b3a"; g.lineWidth=0.18; polyPath(g, PARK_POLY); g.stroke(); // green railing
}

function drawClutter(g, o){
  g.save(); g.translate(o.x,o.z); g.rotate(o.h||0);
  if (o.kind==="scooter"||o.kind==="bike"){ g.fillStyle="rgba(0,0,0,.28)"; g.fillRect(-0.25,-0.75,0.7,1.6); g.fillStyle="#1d1d1d"; g.fillRect(-0.08,-0.85,0.16,0.3); g.fillRect(-0.08,0.55,0.16,0.3); g.fillStyle=o.col; rr(g,-0.3,-0.6,0.6,(o.kind==="bike"?1.1:1.25),0.25); g.fill(); g.fillStyle="#2a2a2a"; rr(g,-0.18,-0.1,0.36,0.6,0.12); g.fill(); g.strokeStyle="#777"; g.lineWidth=0.06; g.beginPath(); g.moveTo(-0.4,-0.55); g.lineTo(0.4,-0.55); g.stroke(); if (o.kind==="bike"){ g.fillStyle="#c8a24a"; g.fillRect(-0.3,0.35,0.6,0.45); } } // scooter / delivery bike with a box
  if (o.kind==="transformer"){ g.fillStyle="rgba(0,0,0,.3)"; g.fillRect(-0.55,-0.45,1.3,1.1); g.fillStyle="#6f7a74"; g.fillRect(-0.7,-0.6,1.4,1.2); g.strokeStyle="#4d5550"; g.lineWidth=0.06; g.strokeRect(-0.7,-0.6,1.4,1.2); g.fillStyle="#d9b53a"; g.beginPath(); g.moveTo(0,-0.35); g.lineTo(0.22,0.05); g.lineTo(-0.22,0.05); g.fill(); g.strokeStyle="#333"; g.lineWidth=0.05; for (let k=0;k<3;k++){ g.beginPath(); g.moveTo(-0.5+k*0.5,-0.6); g.lineTo(-0.5+k*0.5,-0.9); g.stroke(); } } // transformer box
  if (o.kind==="teastall"){ g.fillStyle="rgba(0,0,0,.3)"; g.fillRect(-0.9,-0.6,2.0,1.4); g.fillStyle="#6b4b2e"; g.fillRect(-1.0,-0.7,2.0,1.4); g.fillStyle="#c9c4b5"; g.fillRect(-0.85,-0.55,0.7,0.5); g.fillStyle="#b8b8b0"; g.beginPath(); g.arc(0.4,-0.2,0.25,0,7); g.fill(); g.fillStyle="#3e7ab8"; g.fillRect(-1.05,-0.95,2.1,0.3); for (let k=0;k<3;k++){ g.fillStyle=k%2?"#b03a3a":"#2f5f9a"; g.beginPath(); g.arc(-0.7+k*0.7,1.05,0.2,0,7); g.fill(); } } // tea stall cart + plastic stools
  if (o.kind==="hatch"){ g.fillStyle="rgba(0,0,0,.3)"; g.fillRect(-0.7+0.2,-1.8+0.25,1.5,3.6); g.fillStyle=o.col; rr(g,-0.75,-1.8,1.5,3.6,0.35); g.fill(); g.fillStyle="#2c3640"; rr(g,-0.6,-0.9,1.2,0.6,0.1); g.fill(); rr(g,-0.6,0.9,1.2,0.45,0.1); g.fill(); g.fillStyle="rgba(255,255,255,.15)"; g.fillRect(-0.6,-0.3,1.2,1.1); } // parked hatchback
  g.restore();
}

export { BOARDS, FP, SHOPS, WALLS, buildMapArt, idxAtDist, insideOther, mapCanvas, nrm, pick, roofCanvas, rr };
