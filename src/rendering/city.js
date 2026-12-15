import { BUILD, FOOT, HALF, T, TS, offsetLine, spline, tileAt, tileX, tileZ } from '../maps/geometry.js';
import { JUNCTION, MAP, PARK_POLY, ROADS, SITE_POLY } from '../maps/maps.js';
import { edgeAt, grid, inPoly, medianRuns, nearestOnRoad, parkTrees, pillars, rng, scooters, siteBits, solidAt } from '../maps/navigation.js';
import { BOARDS, FP, SHOPS, WALLS, idxAtDist, insideOther, mapCanvas, nrm, pick } from './map-art.js';
import { ICONIMG } from './sprites.js';
import { pathLen } from '../game/streets.js';
import { PARKED } from '../game/match.js';
import { parts } from './effects.js';
import { ART, Geo, H, THREE, W, canvasTex, hash, lam, noiseTex, renderer, resize, rgb, scene, setCamera, setScene, shade } from './renderer.js';
import { facadeTex, makeShopAtlas, shopAtlas, shopUV, signTex } from './textures.js';
import { makeAuto } from './models.js';
import { camBlocked, snapCam } from './camera.js';

// ---- the 3D city, built once from the same data as the map ----
const W3 = { karts:new Map(), traffic:[], cows:[], police:[], props:[], crates:[], hz:new Map(), shots:[], decalsFor:null, decals:null, rings:[], demo:null };
W3.trafficMap = new Map(); W3.cowMap = new Map(); W3.copMap = new Map(); W3.propMap = new Map(); W3.crateMap = new Map(); W3.shotMap = new Map(); W3.ringMap = new Map(); // pools for sync.js (moved from the sync section so it runs after W3 exists)
let groundMat=null, groundTex=null;
const KERB = 0.18;
function disposeScene(sc){ if (!sc) return; sc.traverse(o=>{ if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material)?o.material:[o.material]) : []; for (const m of ms){ for (const k of ['map','bumpMap']) if (m[k] && m[k]!==groundTex) m[k].dispose(); m.dispose(); } }); if (groundTex) groundTex.dispose(); }
// green overhead gantries across the outer ring (area name + direction boards), Kannada first
const GANTRY = { indira:[["ಎಂ.ಜಿ. ರಸ್ತೆ","M.G. ROAD  ↑"],["ದೊಮ್ಮಲೂರು","DOMLUR  →"],["ಹಳೆ ವಿಮಾನ ನಿಲ್ದಾಣ ರಸ್ತೆ","OLD AIRPORT ROAD  ←"]],
  silk:[["ಎಲೆಕ್ಟ್ರಾನಿಕ್ ಸಿಟಿ","ELECTRONIC CITY  ↑"],["ಕೋರಮಂಗಲ","KORAMANGALA  →"],["ಮಡಿವಾಳ","MADIWALA  ←"]],
  chick:[["ಮೆಜೆಸ್ಟಿಕ್","MAJESTIC  ↑"],["ಕೆ.ಆರ್. ಮಾರುಕಟ್ಟೆ","K.R. MARKET  →"],["ಅವೆನ್ಯೂ ರಸ್ತೆ","AVENUE ROAD  ←"]] };
function ringInfo(){ const o=ROADS.find(r=>r.id==="outer"), i=ROADS.find(r=>r.id==="inner"); return { Ro:Math.hypot(o.ctrl[0][0],o.ctrl[0][1]), wo:o.w, Ri:Math.hypot(i.ctrl[0][0],i.ctrl[0][1]), wi:i.w }; }
function gantries(){ const { Ro, wo } = ringInfo(), post = lam({ color:0x9a9a9a }), list = [MAP.board].concat(GANTRY[MAP.id]||[]);
  list.forEach((txt,k)=>{ const a = (22+k*90)*Math.PI/180, r0 = Ro-wo/2-1.2, r1 = Ro+wo/2+1.2, grp = new THREE.Group(); grp.position.set(Math.cos(a)*Ro,0,Math.sin(a)*Ro); grp.rotation.y = -a; scene.add(grp);
    for (const r of [r0-Ro, r1-Ro]){ const p = new THREE.Mesh(new THREE.BoxGeometry(0.35,7.4,0.35), post); p.position.set(r,3.7,0); grp.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(r1-r0,0.35,0.35), post); beam.position.set(0,7.2,0); grp.add(beam);
    const tex = signTex([[txt[0],'700 52px "Noto Sans Kannada",sans-serif',0.36],[txt[1],'800 42px "Baloo 2",sans-serif',0.76]], k===0 ? "#0e5a32" : "#1d6b3a", "#f4f4ec", 640, 170);
    for (const fl of [0,1]){ const sg = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(9, wo-2), 2.4), MAP.evening ? new THREE.MeshBasicMaterial({ map:tex }) : lam({ map:tex })); sg.position.set(0,6.0,fl?-0.03:0.03); sg.rotation.y = fl ? Math.PI : 0; grp.add(sg); } }); }
// rooftop hoardings, Kannada flag bunting, coconut and flower carts on the footpaths
const ADS = [["ಫಿಲ್ಟರ್ ಕಾಫಿ ₹15","MALLIGE DARSHINI · FILTER COFFEE","#4a2c17","#ffe0a3"],["ಹೆಲ್ಮೆಟ್ ಧರಿಸಿ","WEAR A HELMET · TRAFFIC POLICE","#c62828","#ffffff"],["ಬೆಣ್ಣೆ ದೋಸೆ","BENNE DOSE CORNER · OPEN 6 AM","#f6c453","#3a2410"],
  ["ದೊನ್ನೆ ಬಿರಿಯಾನಿ","DONNE BIRYANI · OPEN LATE","#1b5e20","#fff3c4"],["ನಮ್ಮ ಬೆಂಗಳೂರು","NAMMA BENGALURU · NAMMA HEMME","#ffd600","#c62828"],["ಸ್ವಲ್ಪ ಅಡ್ಜಸ್ಟ್ ಮಾಡಿ","STUCK IN TRAFFIC? SWALPA ADJUST MAADI","#1565c0","#ffffff"],
  ["ರೇಷ್ಮೆ ಸೀರೆ ಮಳಿಗೆ","SILK SAREE SALE · CHICKPET","#880e4f","#ffd54f"],["ಎಳನೀರು ₹40","TENDER COCONUT · FRESH","#2e7d32","#ffffff"]];
function bengaluruDressing(){
  const lots = ART.lots.map((L,li)=>({L,li})).filter(o=>o.L.front && !o.L.compound && (o.L.floors||1)>=2 && o.L.w>=5).sort((a,b)=>hash(a.li+3)-hash(b.li+3)).slice(0, MAP.id==="chick"?9:7);
  lots.forEach(({L,li},k)=>{ const ad = ADS[(k+Math.floor(hash(li)*8))%ADS.length], ca=Math.cos(L.ang), sa=Math.sin(L.ang), Hb = 0.4+(L.floors||1)*3.0, w = Math.min(L.w-0.6, 7), x = L.cx - sa*L.d*0.3, z = L.cz + ca*L.d*0.3;
    const tex = canvasTex(512,200,(c,W2,H2)=>{ c.fillStyle=ad[2]; c.fillRect(0,0,W2,H2); c.fillStyle=ad[3]; c.textAlign="center"; c.textBaseline="middle"; c.font='800 64px "Noto Sans Kannada",sans-serif'; c.fillText(ad[0],W2/2,H2*0.38,W2-30); c.font='800 30px "Baloo 2",sans-serif'; c.fillText(ad[1],W2/2,H2*0.78,W2-24); c.strokeStyle="rgba(0,0,0,.35)"; c.lineWidth=10; c.strokeRect(5,5,W2-10,H2-10); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w*0.39), MAP.evening ? new THREE.MeshBasicMaterial({ map:tex, side:THREE.DoubleSide }) : lam({ map:tex, side:THREE.DoubleSide })); m.position.set(x, Hb+0.9+w*0.2, z); m.rotation.y = Math.atan2(sa, -ca); scene.add(m);
    for (const s of [-1,1]){ const p = new THREE.Mesh(new THREE.BoxGeometry(0.12,1.2,0.12), lam({ color:0x555555 })); p.position.set(x+ca*s*w*0.35, Hb+0.6, z+sa*s*w*0.35); scene.add(p); } });
  if (MAP.ring){ const { Ro, wo, Ri, wi } = ringInfo(), rm = (Ri+wi/2 + Ro-wo/2)/2, bg = new Geo(), red = rgb("#d32f2f"), yel = rgb("#ffd600");
    for (const rd of ROADS.filter(r=>r.kind==="main" && !r.loop)) for (const end of [0,1]){ const P = end ? rd.pts.slice().reverse() : rd.pts; let k = P.findIndex(q=>Math.hypot(q[0],q[1]) < rm); k = Math.max(1, Math.min(P.length-2, k)); const p = P[k], n = nrm(P, k), half = rd.w/2+FP.main;
      for (let q=0;q<26;q++){ const t0=q/26, t1=(q+1)/26, o0=-half+t0*2*half, o1=-half+t1*2*half, y=t=>6.4-1.2*4*t*(1-t), col = q%2 ? red : yel;
        const a=[p[0]+n[0]*o0, y(t0), p[1]+n[1]*o0], b=[p[0]+n[0]*o1, y(t1), p[1]+n[1]*o1], c=[(a[0]+b[0])/2, (a[1]+b[1])/2-0.7, (a[2]+b[2])/2]; bg.quad(a,b,c,c,null,col); } }
    scene.add(bg.mesh(lam({ vertexColors:true, side:THREE.DoubleSide }))); }
  const cg = new Geo(), RC = rng(91), outer = ROADS.find(r=>r.id==="outer") || ROADS[0]; let n = 0;
  for (let tries=0; tries<300 && n<8; tries++){ const k = Math.floor(RC()*(outer.pts.length-2))+1, nn = nrm(outer.pts,k), off = outer.w/2+FP.main-0.9, x = outer.pts[k][0]+nn[0]*off, z = outer.pts[k][1]+nn[1]*off; const [r,c]=tileAt(x,z); if (r<1||c<1||r>=T-1||c>=T-1||grid[r][c]!==FOOT) continue;
    const ang = Math.atan2(outer.pts[k+1][1]-outer.pts[k-1][1], outer.pts[k+1][0]-outer.pts[k-1][0]); cg.box(x,z,KERB+0.5,1.7,1.0,0.12,ang,rgb("#8d6e63")); cg.box(x,z,KERB,0.12,0.12,0.5,ang,rgb("#3b2a1a"));
    const coconut = n%2===0; for (let q=0;q<7;q++){ const dx=(q%4-1.5)*0.38, dz=(Math.floor(q/4)-0.5)*0.4; cg.box(x+Math.cos(ang)*dx-Math.sin(ang)*dz, z+Math.sin(ang)*dx+Math.cos(ang)*dz, KERB+0.62, 0.34,0.34,0.3, q, coconut ? rgb(q%3?"#4caf50":"#7cb342") : rgb(q%2?"#ffffff":"#ff9800")); }
    cg.box(x,z,KERB+0.62,0.06,0.06,1.6,0,rgb("#555")); cg.box(x,z,KERB+2.2,1.8,1.4,0.08,ang,rgb(coconut?"#1e88e5":"#e53935")); n++; }
  scene.add(cg.mesh(lam({ vertexColors:true })));
}
// chai stalls and flower shops at the back of the footpaths, with people around them
const STALL_SIGNS = { chai:[["ಚಹಾ ಅಂಗಡಿ",'700 50px "Noto Sans Kannada",sans-serif',0.38],["CHAI ₹10 · BUN ₹15",'800 34px "Baloo 2",sans-serif',0.78]], flower:[["ಹೂವಿನ ಅಂಗಡಿ",'700 50px "Noto Sans Kannada",sans-serif',0.38],["MALLIGE · MARIGOLD",'800 34px "Baloo 2",sans-serif',0.78]] };
function streetStalls(){
  if (!MAP.ring) return; const RS = rng(57), { Ro, wo, Ri, wi } = ringInfo(), g = new Geo(), balls = [], deg = Math.PI/180;
  const spots = [], want = MAP.id==="chick" ? 9 : 7, avoid = a => [0,90,180,270].some(d=>Math.abs(((a/deg-d)%360+540)%360-180)<9) || [22,112,202,292].some(d=>Math.abs(((a/deg-d)%360+540)%360-180)<6);
  for (let tries=0; tries<400 && spots.length<want; tries++){ const outerRing = RS()<0.7, a = RS()*Math.PI*2, outside = outerRing ? true : RS()<0.5;
    if (avoid(a)) continue; const R0 = outerRing ? Ro : Ri, w = outerRing ? wo : wi, fp = outerRing ? FP.main : FP.side, rr = R0 + (outside?1:-1)*(w/2+fp-0.75), x = Math.cos(a)*rr, z = Math.sin(a)*rr;
    const [r,c] = tileAt(x,z); if (r<1||c<1||r>=T-1||c>=T-1 || grid[r][c]!==FOOT) continue; if (spots.some(s=>Math.hypot(s.x-x,s.z-z)<12)) continue;
    spots.push({ x, z, face: outside ? a+Math.PI : a, kind: spots.length%2 ? "flower" : "chai" }); }
  W3.stalls = spots;
  const shirts = ["#e53935","#1e88e5","#43a047","#fdd835","#8e24aa","#fb8c00","#00897b","#f06292"], skin = ["#8d5524","#a0673a","#6b4423","#c68642"];
  for (const s of spots){ const dx = Math.cos(s.face), dz = Math.sin(s.face), ang = Math.atan2(-dx, dz), ca = Math.cos(ang), sa = Math.sin(ang), P = (lx,lz) => [s.x + lx*ca - lz*sa, s.z + lx*sa + lz*ca], y0 = KERB;
    const B = (lx,lz,y,w,d,h,col) => { const [x,z] = P(lx,lz); g.box(x,z,y0+y,w,d,h,ang,rgb(col)); };
    const chai = s.kind==="chai", roofCol = chai ? "#1565c0" : "#d81b60";
    B(0,-0.65,0,2.6,0.12,2.3, chai ? "#8d6e63" : "#a1887f"); B(0,0.25,0,2.4,0.55,0.95,"#6d4c41"); B(0,0.25,0.95,2.5,0.62,0.06,"#4e342e");
    for (const [lx,lz] of [[-1.25,-0.6],[1.25,-0.6],[-1.25,0.85],[1.25,0.85]]) B(lx,lz,0,0.07,0.07,2.3,"#5d4037");
    B(0,0.1,2.3,3.0,2.0,0.07,roofCol);
    if (chai){ B(-0.6,0.25,1.0,0.5,0.4,0.18,"#424242"); B(-0.6,0.25,1.18,0.34,0.34,0.38,"#cfd8dc"); B(-0.6,0.25,1.56,0.1,0.1,0.08,"#90a4ae"); // stove + big kettle
      for (let q=0;q<6;q++) B(0.1+q*0.17,0.35,1.0,0.08,0.08,0.13,"#d4a24c"); // glasses of chai
      B(0.75,0.15,1.0,0.36,0.3,0.25,"#fff3e0"); // jar of buns
      B(0,1.55,0,1.8,0.38,0.42,"#455a64"); B(-0.8,1.55,0,0.06,0.3,0.42,"#37474f"); B(0.8,1.55,0,0.06,0.3,0.42,"#37474f"); } // bench
    else { for (let q=0;q<26;q++){ const lx=-1.0+(q%9)*0.25, lz=0.1+Math.floor(q/9)*0.18, [x,z]=P(lx,lz); balls.push([x, y0+1.08+Math.floor(q/9)*0.05, z, 0.12, q%3===2 ? "#ffffff" : q%3 ? "#ffb300" : "#ff6f00"]); }
      for (let st=0; st<7; st++){ const lx=-1.2+st*0.4, [x,z]=P(lx,0.95); for (let k=0;k<8;k++) balls.push([x, y0+2.2-k*0.12, z, 0.06, (st+k)%2 ? "#ff8f00" : "#fffde7"]); } } // hanging garlands
    // people: a seller behind the counter, customers in front
    const people = chai ? [[0.3,-0.25],[ -0.4,1.25],[0.5,1.35],[1.0,1.1]] : [[0,-0.25],[0.6,1.3]];
    people.forEach(([lx,lz],i)=>{ const sh = shirts[Math.floor(RS()*shirts.length)], sk = skin[Math.floor(RS()*skin.length)]; B(lx,lz,0,0.32,0.22,0.8, i===0 ? "#eceff1" : "#37474f"); B(lx,lz,0.8,0.42,0.26,0.62,sh); B(lx,lz,1.42,0.24,0.24,0.26,sk); B(lx,lz,1.66,0.25,0.25,0.06,"#212121"); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3,0.62), MAP.evening ? new THREE.MeshBasicMaterial({ map:signTex(STALL_SIGNS[s.kind], chai ? "#0d47a1" : "#880e4f", "#fff8e1", 512, 140), side:THREE.DoubleSide }) : lam({ map:signTex(STALL_SIGNS[s.kind], chai ? "#0d47a1" : "#880e4f", "#fff8e1", 512, 140), side:THREE.DoubleSide }));
    const [sx,sz] = P(0,1.12); sign.position.set(sx, y0+2.05, sz); sign.rotation.y = Math.atan2(dx,dz); scene.add(sign); }
  scene.add(g.mesh(lam({ vertexColors:true })));
  if (balls.length){ const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0), lam({ color:0xffffff }), balls.length), m4 = new THREE.Matrix4();
    balls.forEach(([x,y,z,r,c],i)=>{ m4.compose(new THREE.Vector3(x,y,z), new THREE.Quaternion(), new THREE.Vector3(r,r,r)); im.setMatrixAt(i,m4); im.setColorAt(i,new THREE.Color(c)); }); scene.add(im); }
  // Silk Board landmark: the Central Silk Board office and the famous traffic hoarding
  if (MAP.id==="silk"){ const a = 225*deg, rr = Ro+wo/2+FP.main+5.5, x = Math.cos(a)*rr, z = Math.sin(a)*rr, bg = new Geo(); bg.box(x,z,0,16,9,13,a+Math.PI/2,rgb("#e8dcc4")); for (let f=0;f<4;f++) bg.box(x+Math.cos(a)*-0.05,z+Math.sin(a)*-0.05,1.2+f*3,16.2,9.2,0.25,a+Math.PI/2,rgb("#8d6e63"));
    scene.add(bg.mesh(lam({ vertexColors:true })));
    const tex = signTex([["ಕೇಂದ್ರ ರೇಷ್ಮೆ ಮಂಡಳಿ",'700 54px "Noto Sans Kannada",sans-serif',0.36],["CENTRAL SILK BOARD",'800 46px "Baloo 2",sans-serif',0.76]],"#1b5e20","#fff8e1",640,170);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(11,2.9), lam({ map:tex, side:THREE.DoubleSide })); sg.position.set(Math.cos(a)*(rr-4.6), 10.2, Math.sin(a)*(rr-4.6)); sg.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); scene.add(sg);
    const a2 = 135*deg, r2 = Ro+wo/2+FP.main+2, hx = Math.cos(a2)*r2, hz = Math.sin(a2)*r2;
    const ht = canvasTex(640,240,(c,w,h)=>{ c.fillStyle="#ffeb3b"; c.fillRect(0,0,w,h); c.fillStyle="#b71c1c"; c.textAlign="center"; c.font='800 58px "Baloo 2",sans-serif'; c.fillText("WELCOME TO SILK BOARD",w/2,90,w-30); c.fillStyle="#212121"; c.font='700 40px "Baloo 2",sans-serif'; c.fillText("See you in 2 hours 🙂",w/2,160,w-30); c.font='600 30px "Noto Sans Kannada",sans-serif'; c.fillText("ಸ್ವಲ್ಪ ತಾಳ್ಮೆ ಇರಲಿ",w/2,210,w-30); });
    const hm = new THREE.Mesh(new THREE.PlaneGeometry(10,3.75), lam({ map:ht, side:THREE.DoubleSide })); hm.position.set(hx, 9, hz); hm.rotation.y = Math.atan2(-Math.cos(a2), -Math.sin(a2)); scene.add(hm);
    for (const sd of [-1,1]){ const post = new THREE.Mesh(new THREE.BoxGeometry(0.3,7.2,0.3), lam({ color:0x666666 })); post.position.set(hx+Math.sin(a2)*sd*4, 3.6, hz-Math.cos(a2)*sd*4); scene.add(post); } }
}
function onMapBuilt(){ if (renderer){ buildWorld3D(); resize(); snapCam(); } }
function buildWorld3D(){
  disposeScene(scene);
  for (const k of ["karts","trafficMap","cowMap","copMap","propMap","crateMap","hz","shotMap","ringMap"]) W3[k].clear(); W3.decalsFor=null; W3.decals=null; W3.demo=null; W3.signals=[];
  setScene(new THREE.Scene());
  const eve = !!MAP.evening, haze = eve ? 0x4b3d5c : 0xc6dcea;
  scene.background = new THREE.Color(haze); scene.fog = new THREE.Fog(haze, eve?32:48, eve?110:135);
  // sky dome: a gradient that meets the fog exactly at the horizon, a glowing sun, slow soft clouds
  const sunDir = (eve ? new THREE.Vector3(-0.62, 0.17, -0.77) : new THREE.Vector3(-0.42, 0.72, -0.55)).normalize();
  const skyMat = new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{ zen:{ value:new THREE.Color(eve?0x0b1333:0x2c6fd0) }, hor:{ value:new THREE.Color(haze) }, gnd:{ value:new THREE.Color(eve?0x1b1720:0x8a806f) },
      sunCol:{ value:new THREE.Color(eve?0xff7032:0xfff1d6) }, sunDir:{ value: eve ? new THREE.Vector3(-0.62,-0.035,-0.77).normalize() : sunDir.clone() },
      cloudCol:{ value:new THREE.Color(eve?0x3a2f45:0xf6f7fa) }, cloud:{ value: eve?0.55:1.0 }, time:{ value:0 } },
    vertexShader:`varying vec3 vDir; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix*viewMatrix*wp; gl_Position.z = gl_Position.w; }`,
    fragmentShader:`uniform vec3 zen, hor, gnd, sunCol, sunDir, cloudCol; uniform float cloud, time; varying vec3 vDir;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x), mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x), f.y); }
      float fbm(vec2 p){ float a=0.5, s=0.0; for (int k=0;k<5;k++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
      void main(){ vec3 d = normalize(vDir); float h = d.y; float s = max(dot(d, normalize(sunDir)), 0.0);
        vec3 col = h > 0.0 ? mix(hor, zen, pow(clamp(h,0.0,1.0), 0.55)) : mix(hor, gnd, clamp(-h*5.0,0.0,1.0));
        col += sunCol*(pow(s,6.0)*0.22 + pow(s,40.0)*0.55);
        if (h > 0.0){ vec2 uv = d.xz/(h+0.14)*1.4 + vec2(time*0.006, time*0.003); float c = smoothstep(0.48, 0.82, fbm(uv)) * smoothstep(0.0, 0.2, h) * cloud;
          vec3 cc = cloudCol*(0.78 + 0.3*h) + sunCol*pow(s,5.0)*0.35; col = mix(col, cc, c*0.85); }
        col += sunCol*smoothstep(0.9995, 0.99975, s)*8.0*step(0.0, h);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  W3.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat); W3.sky.frustumCulled = false; W3.sky.renderOrder = -1; scene.add(W3.sky);
  // reflections and soft fill light come from the same sky (glossy paint, glass, chrome pick it up)
  if (W3.envRT){ W3.envRT.dispose(); W3.envRT = null; }
  { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(W3.sky.geometry, skyMat));
    W3.envRT = pm.fromScene(es, 0.02, 0.1, 300); pm.dispose(); scene.environment = W3.envRT.texture; scene.environmentIntensity = eve ? 0.38 : 0.45; }
  setCamera(new THREE.PerspectiveCamera(62, W/H, 0.1, 170));
  scene.add(new THREE.HemisphereLight(eve?0x8a90c8:0xdcebff, eve?0x40342c:0x8c7b60, eve?0.5:0.3));
  // the sun casts real shadows (High graphics); the shadow box follows the camera, see render()
  const sun = new THREE.DirectionalLight(eve?0xffa060:0xffe6c2, eve?1.5:3.8); sun.position.copy(sunDir).multiplyScalar(80);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.045;
  { const c = sun.shadow.camera; c.near = 1; c.far = 230; c.left = c.bottom = -34; c.right = c.top = 34; c.updateProjectionMatrix(); }
  if ('intensity' in sun.shadow) sun.shadow.intensity = eve ? 0.7 : 0.92;
  scene.add(sun, sun.target); W3.sun = { light:sun, dir:sunDir.clone(), ext:34 };
  groundTex = new THREE.CanvasTexture(mapCanvas); groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy(); groundTex.generateMipmaps = true; groundTex.minFilter = THREE.LinearMipmapLinearFilter;
  // fine grain and patches, so asphalt and paving catch the light instead of looking painted
  const grain = noiseTex(256, (g,n)=>{ const id=g.createImageData(n,n); for (let i=0;i<n*n;i++){ const v=140+Math.random()*100|0; id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=v; id.data[i*4+3]=255; } g.putImageData(id,0,0);
    for (let k=0;k<220;k++){ g.fillStyle=`rgba(${Math.random()<0.5?"40,40,40":"235,235,235"},${0.05+Math.random()*0.08})`; g.beginPath(); g.arc(Math.random()*n,Math.random()*n,2+Math.random()*9,0,7); g.fill(); } }, 2*HALF/3);
  groundMat = lam({ map:groundTex, color:0xfff1e2, roughness:0.93, bumpMap:grain, bumpScale:0.9 }); // slightly warm, so asphalt is not blue in the sky light
  // 1. ground: drivable surfaces at 0, footpaths and plots raised as a kerb, medians higher
  const sd = new Float32Array(T*T), md = new Float32Array(T*T).fill(9);
  const medRuns = []; for (const rd of ROADS) if (rd.med) for (const run of medianRuns(rd)) medRuns.push({ pts:run, half:rd.med/2 });
  const polyDist = (x,z,poly) => { if (!poly) return 1e9; let best=1e9; for (let i=0,j=poly.length-1;i<poly.length;j=i++){ const [ax,az]=poly[j],[bx,bz]=poly[i], dx=bx-ax, dz=bz-az, L2=dx*dx+dz*dz; let t=((x-ax)*dx+(z-az)*dz)/L2; t=Math.max(0,Math.min(1,t)); best=Math.min(best, Math.hypot(x-ax-dx*t, z-az-dz*t)); } return inPoly(x,z,poly) ? -best : best; };
  for (let r=0;r<T;r++) for (let c=0;c<T;c++){ const x=tileX(c), z=tileZ(r); let s = edgeAt[r][c];
    s = Math.min(s, Math.hypot(x-JUNCTION.x,z-JUNCTION.z)-JUNCTION.r, polyDist(x,z,PARK_POLY), polyDist(x,z,SITE_POLY));
    sd[r*T+c] = s; for (const m of medRuns){ if (Math.abs(x-m.pts[0][0])>70) continue; const d = nearestOnRoad(m,x,z).d - m.half; if (d < md[r*T+c]) md[r*T+c] = d; } }
  const samp = (arr,x,z) => { const fx=(x+HALF)/TS-0.5, fz=(z+HALF)/TS-0.5, c0=Math.max(0,Math.min(T-2,Math.floor(fx))), r0=Math.max(0,Math.min(T-2,Math.floor(fz))), tx=Math.max(0,Math.min(1,fx-c0)), tz=Math.max(0,Math.min(1,fz-r0));
    return (arr[r0*T+c0]*(1-tx)+arr[r0*T+c0+1]*tx)*(1-tz) + (arr[(r0+1)*T+c0]*(1-tx)+arr[(r0+1)*T+c0+1]*tx)*tz; };
  W3.hAt = (x,z) => { const m = samp(md,x,z); if (m < 0) return 0.32; const s = samp(sd,x,z); return s > 0.05 ? KERB : 0; };
  { const N = Math.round(2*HALF/0.5)+1, step = 2*HALF/(N-1), pos = new Float32Array(N*N*3), uv = new Float32Array(N*N*2), idx = [];
    for (let j=0;j<N;j++) for (let i=0;i<N;i++){ const x=-HALF+i*step, z=-HALF+j*step, k=j*N+i; pos[k*3]=x; pos[k*3+1]=W3.hAt(x,z); pos[k*3+2]=z; uv[k*2]=i/(N-1); uv[k*2+1]=1-j/(N-1); }
    for (let j=0;j<N-1;j++) for (let i=0;i<N-1;i++){ const a=j*N+i, b=a+1, c=a+N, d=c+1; idx.push(a,c,b, b,c,d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos,3)); g.setAttribute('uv', new THREE.BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, groundMat); m.userData.noCast = true; scene.add(m); }
  // dusty ground outside the playable square, with plain filler blocks to close the horizon
  { const outer = new THREE.Mesh(new THREE.PlaneGeometry(600,600), lam({ color:0x857a68 })); outer.rotation.x=-Math.PI/2; outer.position.y=-0.06; outer.userData.noCast = true; scene.add(outer);
    const fg = new Geo(), R = rng(7);
    for (let k=0;k<170;k++){ const side=k%4, t=-80+R()*160, dist=HALF+3+R()*22; let x = side<2 ? t : (side===2?-dist:dist), z = side<2 ? (side===0?-dist:dist) : t;
      const w=5+R()*7, d=5+R()*7, h=4+R()*12; fg.box(x,z,0,w,d,h,R()*0.3,rgb(pick(R,WALLS)),false); }
    scene.add(fg.mesh(lam({ vertexColors:true, map:facadeTex(1) }))); }
  // 2. buildings: walls with facade textures, roofs that reuse the drawn map (tanks, tarps, tin, tiles)
  const styles = [0,1,2,3,4].map(facadeTex), wallGeo = styles.map(()=>new Geo()), roofGeo = new Geo(), shopGeo = new Geo(), awnGeo = new Geo();
  makeShopAtlas(); const tanks = []; const comp = new Geo(), trim = new Geo();
  // a band around a building that sticks out of its walls: c = wall corners, q = the same corners pushed out
  const band = (c, q, y, h, col) => { for (let k=0;k<4;k++){ const a=c[k], b=c[(k+1)%4], A=q[k], B=q[(k+1)%4];
    trim.wall(B[0],B[1],A[0],A[1],y,y+h,0,1,0,1,col);
    trim.quad([a[0],y+h,a[1]],[b[0],y+h,b[1]],[B[0],y+h,B[1]],[A[0],y+h,A[1]],null,col);
    trim.quad([A[0],y,A[1]],[B[0],y,B[1]],[b[0],y,b[1]],[a[0],y,a[1]],null,col); } };
  ART.lots.forEach((L,li)=>{ const ca=Math.cos(L.ang), sa=Math.sin(L.ang), P=(lx,ly)=>[L.cx+lx*ca-ly*sa, L.cz+lx*sa+ly*ca];
    if (L.compound){ // compound wall + small house set back from the gate
      const c=[P(-L.w/2,0),P(L.w/2,0),P(L.w/2,L.d),P(-L.w/2,L.d)], cw=rgb("#d8cfba");
      for (let k=0;k<4;k++){ const a=c[k], b=c[(k+1)%4]; if (k===0){ const g1=P(-0.6,0), g2=P(0.6,0); comp.wall(g1[0],g1[1],a[0],a[1],0,1.5,0,1,0,0.5,cw); comp.wall(b[0],b[1],g2[0],g2[1],0,1.5,0,1,0,0.5,cw); } else comp.wall(b[0],b[1],a[0],a[1],0,1.5,0,Math.hypot(b[0]-a[0],b[1]-a[1])/3.5,0,0.5,cw); }
      const hc = L.compound, hy0 = L.d-hc.hd-0.2, hh = 3.4; const q=[P(-hc.hw/2,hy0),P(hc.hw/2,hy0),P(hc.hw/2,hy0+hc.hd),P(-hc.hw/2,hy0+hc.hd)];
      for (let k=0;k<4;k++){ const a=q[k], b=q[(k+1)%4], len=Math.hypot(b[0]-a[0],b[1]-a[1]); wallGeo[4].wall(b[0],b[1],a[0],a[1],0,hh,0,Math.max(1,Math.round(len/3.5)),0,hh/3,rgb(hc.col==="#9a5236"?"#d6c3a0":hc.col)); }
      const t=q.map(p=>[(p[0]+HALF)/(2*HALF), 1-(p[1]+HALF)/(2*HALF)]); roofGeo.quad([q[0][0],hh,q[0][1]],[q[3][0],hh,q[3][1]],[q[2][0],hh,q[2][1]],[q[1][0],hh,q[1][1]],[t[0][0],t[0][1],t[3][0],t[3][1],t[2][0],t[2][1],t[1][0],t[1][1]]);
      return; }
    const floors = L.floors||1, Hb = 0.4 + floors*3.0, top = Hb + (L.roof<0.6 ? 0.8 : 0), style = L.wall==="#c49a78" ? 3 : Math.floor(hash(li)*5)%5===3 ? 0 : Math.floor(hash(li)*5);
    const col = style===3 ? [1,1,1] : rgb(L.wall||"#d6cbb5");
    const c=[P(-L.w/2,0),P(L.w/2,0),P(L.w/2,L.d),P(-L.w/2,L.d)];
    for (let k=0;k<4;k++){ const a=c[k], b=c[(k+1)%4], len=Math.hypot(b[0]-a[0],b[1]-a[1]), nb=Math.max(1,Math.round(len/3.5)); wallGeo[style].wall(b[0],b[1],a[0],a[1],0,top,0,nb,-0.13,top/3-0.13,col); }
    { const out = o => [P(-L.w/2-o,-o),P(L.w/2+o,-o),P(L.w/2+o,L.d+o),P(-L.w/2-o,L.d+o)], tc = style===3 ? rgb("#b9b2a5") : col.map(v=>v*0.86);
      for (let f=1; f<floors; f++) band(c, out(0.17), 0.4+f*3.0-0.62, 0.09, tc); // concrete sunshade over each floor's windows
      band(c, out(0.09), top-0.18, 0.2, tc); }                                    // cornice along the roof line
    const t=c.map(p=>[(p[0]+HALF)/(2*HALF), 1-(p[1]+HALF)/(2*HALF)]);
    roofGeo.quad([c[0][0],Hb,c[0][1]],[c[3][0],Hb,c[3][1]],[c[2][0],Hb,c[2][1]],[c[1][0],Hb,c[1][1]],[t[0][0],t[0][1],t[3][0],t[3][1],t[2][0],t[2][1],t[1][0],t[1][1]]);
    if (L.tank){ const [x,z]=P(L.tank[0],L.tank[1]); tanks.push([x,Hb,z]); }
    if (L.shop){ const si = SHOPS.indexOf(L.shop), a=P(-L.w/2+0.15,-0.04), b=P(L.w/2-0.15,-0.04);
      shopGeo.quad([b[0],KERB,b[1]],[a[0],KERB,a[1]],[a[0],3.25,a[1]],[b[0],3.25,b[1]], shopUV(si));
      if (hash(li+3)<0.7){ const a2=P(-L.w/2+0.1,-1.1), b2=P(L.w/2-0.1,-1.1), ac=rgb(pick(()=>hash(li+9),["#3f6a8f","#4f7a4f","#9a5a2e","#7a7f80","#8f3f3f","#2f5d8a"]));
        awnGeo.quad([b[0],3.0,b[1]],[a[0],3.0,a[1]],[a2[0],2.7,a2[1]],[b2[0],2.7,b2[1]],[0,0,1,0,1,1,0,1],ac); } } });
  wallGeo.forEach((g,i)=>scene.add(g.mesh(lam({ vertexColors:true, map:styles[i], bumpMap:styles[i], bumpScale:1.4, roughness:0.92, side:THREE.DoubleSide }))));
  scene.add(trim.mesh(lam({ vertexColors:true, roughness:0.9, bumpMap:grain, bumpScale:0.6, side:THREE.DoubleSide })));
  scene.add(comp.mesh(lam({ vertexColors:true, map:styles[0], side:THREE.DoubleSide })));
  scene.add(roofGeo.mesh(groundMat));
  scene.add(shopGeo.mesh(MAP.evening ? new THREE.MeshBasicMaterial({ map:shopAtlas, side:THREE.DoubleSide }) : lam({ map:shopAtlas, side:THREE.DoubleSide })));
  { const bt = canvasTex(1024,512,(g)=>{ BOARDS.forEach((b,i)=>{ const ox=(i%2)*512, oy=Math.floor(i/2)*128; g.fillStyle=b[2]; g.fillRect(ox,oy,512,128); g.strokeStyle=b[3]; g.lineWidth=4; g.strokeRect(ox+6,oy+6,500,116); g.fillStyle=b[3]; g.textAlign="center"; g.textBaseline="middle"; g.font='700 40px "Noto Sans Kannada",sans-serif'; g.fillText(b[0],ox+256,oy+44,480); g.font='800 30px "Baloo 2",sans-serif'; g.fillText(b[1],ox+256,oy+98,480); }); });
    const bg = new Geo(); ART.lots.forEach((L,li)=>{ if (!L.front || L.compound || (L.floors||1)<2 || hash(li+17) > (MAP.id==="chick"?0.7:0.4)) return; const bi = Math.floor(hash(li+5)*BOARDS.length), ca=Math.cos(L.ang), sa=Math.sin(L.ang), P=(lx,ly)=>[L.cx+lx*ca-ly*sa, L.cz+lx*sa+ly*ca];
      const bw = Math.min(L.w-0.6, 4.4), a=P(-bw/2,-0.06), b=P(bw/2,-0.06), u0=(bi%2)/2, v1=1-Math.floor(bi/2)/4, v0=v1-0.25; bg.quad([b[0],3.7,b[1]],[a[0],3.7,a[1]],[a[0],4.8,a[1]],[b[0],4.8,b[1]],[u0,v0,u0+0.5,v0,u0+0.5,v1,u0,v1]); });
    scene.add(bg.mesh(MAP.evening ? new THREE.MeshBasicMaterial({ map:bt, side:THREE.DoubleSide }) : lam({ map:bt, side:THREE.DoubleSide }))); }
  scene.add(awnGeo.mesh(lam({ vertexColors:true, side:THREE.DoubleSide, map:canvasTex(64,64,(g,w,h)=>{ g.fillStyle="#ddd"; g.fillRect(0,0,w,h); g.fillStyle="#fff"; for (let x=0;x<w;x+=16) g.fillRect(x,0,8,h); }) })));
  if (tanks.length){ const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55,0.5,1.1,10), lam({ color:0x1a1a1a }), tanks.length), m4=new THREE.Matrix4(); tanks.forEach(([x,y,z],i)=>{ m4.makeTranslation(x,y+0.55,z); im.setMatrixAt(i,m4); }); scene.add(im); }
  // 3. metro viaduct over Hosur Road, on pillars in the median
  const metroRd = ROADS.find(r=>r.metro); if (metroRd) { const hz = metroRd, ext = (a,b)=>{ const dx=b[0]-a[0], dz=b[1]-a[1], l=Math.hypot(dx,dz)||1; return [b[0]+dx/l*30, b[1]+dz/l*30]; },
      pts = [ext(hz.pts[1],hz.pts[0]), ...hz.pts, ext(hz.pts[hz.pts.length-2],hz.pts[hz.pts.length-1])], L = offsetLine(pts, 3.7), Rr = offsetLine(pts, -3.7), g = new Geo(), cc = rgb("#b8b3a8"), dk = rgb("#8f8b82"), y0=9.0, y1=10.3;
    for (let i=0;i<pts.length-1;i++){ const a=L[i], b=L[i+1], c=Rr[i], d=Rr[i+1];
      g.quad([a[0],y0,a[1]],[c[0],y0,c[1]],[d[0],y0,d[1]],[b[0],y0,b[1]],null,dk); // underside
      g.quad([a[0],y1,a[1]],[b[0],y1,b[1]],[d[0],y1,d[1]],[c[0],y1,c[1]],null,cc);
      g.wall(a[0],a[1],b[0],b[1],y0,y1+1.0,0,1,0,1,cc); g.wall(d[0],d[1],c[0],c[1],y0,y1+1.0,0,1,0,1,cc); }
    for (const p of pillars){ if (p.kind!=="metro") continue; g.box(p.x,p.z,0,1.8,1.3,y0-1.2,p.ang||0,cc); g.box(p.x,p.z,y0-1.2,1.6,6.6,1.2,(p.ang||0),cc); }
    scene.add(g.mesh(lam({ vertexColors:true, side:THREE.DoubleSide })));
    // Namma Metro train (purple line) gliding along the viaduct
    { const tex = canvasTex(512,96,(c,w,h)=>{ c.fillStyle="#7b3fa0"; c.fillRect(0,0,w,h); c.fillStyle="#d9d9e8"; c.fillRect(0,h*0.62,w,h*0.12); c.fillStyle="#22223a"; for (let x=18;x<w-30;x+=58) c.fillRect(x,14,40,30); c.fillStyle="#fff"; c.font='700 22px "Noto Sans Kannada",sans-serif'; c.textAlign="center"; c.fillText("ನಮ್ಮ ಮೆಟ್ರೋ · NAMMA METRO", w/2, h-8); });
      const train = new THREE.Group(), carM = lam({ map:tex }), capM = lam({ color:0x6a3590 });
      for (let k=0;k<3;k++){ const car = new THREE.Mesh(new THREE.BoxGeometry(2.8,3.0,14), capM); car.position.set(0,y1+1.6,(k-1)*14.6); train.add(car); for (const sx of [1,-1]){ const side = new THREE.Mesh(new THREE.PlaneGeometry(14,3.0), carM); side.rotation.y=sx*Math.PI/2; side.position.set(sx*1.41,y1+1.6,(k-1)*14.6); train.add(side); } }
      scene.add(train); W3.metro = { grp:train, path:pts, L:pathLen(pts) }; } }
  // 3a. curving flyovers (Silk Board double-decker style): yellow-and-black parapets, hatched markings, single columns
  { const stripe = canvasTex(64,16,(g,w,h)=>{ g.fillStyle="#e0b830"; g.fillRect(0,0,w,h); g.fillStyle="#1d1d1d"; g.fillRect(w/2,0,w/2,h); },true);
    const deckTex = canvasTex(256,512,(g,w,h)=>{ g.fillStyle="#5f6264"; g.fillRect(0,0,w,h); for (let i=0;i<900;i++){ g.fillStyle=`rgba(${Math.random()<0.5?"40,40,40":"150,150,150"},.12)`; g.fillRect(Math.random()*w,Math.random()*h,2,2); }
      g.fillStyle="#e0b830"; g.fillRect(10,0,6,h); g.fillRect(w-16,0,6,h); g.fillStyle="#f2f2ee"; for (let y=0;y<h;y+=64){ g.fillRect(w/3-3,y,6,34); g.fillRect(2*w/3-3,y,6,34); }
      g.save(); g.beginPath(); g.rect(30,300,w-60,120); g.clip(); g.strokeStyle="#e0b830"; g.lineWidth=10; for (let q=-200;q<400;q+=26){ g.beginPath(); g.moveTo(q,300); g.lineTo(q+120,420); g.stroke(); } g.restore(); g.strokeStyle="#e0b830"; g.lineWidth=5; g.strokeRect(30,300,w-60,120); },true);
    const top = new Geo(), side = new Geo(), under = new Geo(), cols = new Geo(), cc = rgb("#b5b0a6");
    for (const fl of (MAP.flyovers||[])){ const pts = spline(fl.ctrl), Lf = offsetLine(pts, 4.2), Rf = offsetLine(pts, -4.2), y1 = fl.y, y0 = fl.y-1.1; let v=0, acc=0;
      for (let i=0;i<pts.length-1;i++){ const a=Lf[i], b=Lf[i+1], c=Rf[i], d=Rf[i+1], l=Math.hypot(pts[i+1][0]-pts[i][0], pts[i+1][1]-pts[i][1]), v2=v+l/20;
        top.quad([c[0],y1,c[1]],[a[0],y1,a[1]],[b[0],y1,b[1]],[d[0],y1,d[1]],[0,v,1,v,1,v2,0,v2]);
        under.quad([a[0],y0,a[1]],[c[0],y0,c[1]],[d[0],y0,d[1]],[b[0],y0,b[1]],null,rgb("#7d7a73"));
        side.wall(a[0],a[1],b[0],b[1],y0,y1+0.9,v*16,v2*16,0,1); side.wall(d[0],d[1],c[0],c[1],y0,y1+0.9,v*16,v2*16,0,1); v=v2;
        acc += l; const [mx,mz] = pts[i]; if (acc > 14 && Math.abs(mx)<HALF-2 && Math.abs(mz)<HALF-2 && solidAt(mx,mz) && !camBlocked(mx,mz)){ acc=0; cols.box(mx,mz,0,1.5,1.5,y0,0,cc); cols.box(mx,mz,y0-1,2.2,7.6,1,Math.atan2(pts[i+1][1]-mz, pts[i+1][0]-mx),cc); } } }
    if ((MAP.flyovers||[]).length){ scene.add(top.mesh(lam({ map:deckTex, side:THREE.DoubleSide }))); scene.add(side.mesh(lam({ map:stripe, side:THREE.DoubleSide }))); scene.add(under.mesh(lam({ vertexColors:true, side:THREE.DoubleSide }))); scene.add(cols.mesh(lam({ vertexColors:true }))); } }
  // black bollards with a white band along footpath edges near the junction
  if (MAP.bollards){ const spots=[]; for (const rd of ROADS){ if (rd.kind!=="main") continue; for (const sg of [1,-1]){ const e = offsetLine(rd.pts, sg*(rd.w/2+0.4)); let acc=0;
      for (let i=1;i<e.length;i++){ acc += Math.hypot(e[i][0]-e[i-1][0], e[i][1]-e[i-1][1]); if (acc<1.6) continue; acc=0; const [x,z]=e[i], dj=Math.hypot(x,z); if (dj<JUNCTION.r+1 || dj>JUNCTION.r+(MAP.bigTrees?40:22) || insideOther(e[i],rd) || ROADS.some(o=>o!==rd && nearestOnRoad(o,x,z).d < o.w/2+0.6)) continue; spots.push([x,z]); } } }
    const m4b = new THREE.Matrix4(), bo = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1,0.11,0.95,8), lam({ color:0x161616 }), spots.length), band = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.112,0.112,0.08,8), lam({ color:0xf2f2f2 }), spots.length);
    spots.forEach(([x,z],i)=>{ m4b.makeTranslation(x,KERB+0.47,z); bo.setMatrixAt(i,m4b); m4b.makeTranslation(x,KERB+0.78,z); band.setMatrixAt(i,m4b); }); scene.add(bo); scene.add(band); }
  // blue tarps over material stacks on the red-dirt construction site
  if (MAP.site){ const tg = new Geo(), RT = rng(31); for (let k=0;k<7;k++){ let x,z,t=0; do { x=MAP.site.poly[0][0]+RT()*20; z=MAP.site.poly[0][1]+RT()*18; } while ((!inPoly(x,z,SITE_POLY) || siteBits.some(b=>Math.hypot(b.x-x,b.z-z)<2.5)) && t++<50); tg.box(x,z,0,1.6+RT()*1.8,1.2+RT()*1.4,0.14,RT()*3,rgb(pick(RT,["#2f6db3","#3b7ac2","#2a5f9e"]))); } scene.add(tg.mesh(lam({ vertexColors:true }))); }
  // 3b. a low hedge (Indiranagar) or compound wall line behind every footpath, so road edges read clearly
  { const g = new Geo(), hedge = MAP.hedge, h = hedge ? 1.0 : 0.9, col = rgb(hedge ? "#4d6b33" : "#cfc6b0");
    for (const rd of ROADS){ if (rd.kind==="gully") continue; for (const sgn of [1,-1]){ const e = offsetLine(rd.pts, sgn*(rd.w/2+FP[rd.kind]+0.2)); let u=0;
      for (let i=0;i<e.length-1;i++){ const a=e[i], b=e[i+1], m=[(a[0]+b[0])/2,(a[1]+b[1])/2], l=Math.hypot(b[0]-a[0],b[1]-a[1]); u+=l;
        if (Math.abs(m[0])>HALF-1 || Math.abs(m[1])>HALF-1 || insideOther(m, rd) || ROADS.some(o=>o!==rd && nearestOnRoad(o,m[0],m[1]).d < o.w/2+FP[o.kind]+0.4)) continue;
        if (ART.lots.some(L=>L.front && Math.hypot(L.cx-m[0],L.cz-m[1]) < L.w*0.55)) continue; // a building already stands here
        if (sgn>0) g.wall(a[0],a[1],b[0],b[1],0,h,u/2,(u+l)/2,0,1,col); else g.wall(b[0],b[1],a[0],a[1],0,h,u/2,(u+l)/2,0,1,col); } } }
    scene.add(g.mesh(lam({ vertexColors:true, side:THREE.DoubleSide, map: hedge ? canvasTex(64,32,(c,w,hh)=>{ c.fillStyle="#cfd8c0"; c.fillRect(0,0,w,hh); for (let i=0;i<120;i++){ c.fillStyle=`rgba(${30+Math.random()*40|0},${60+Math.random()*50|0},20,.5)`; c.beginPath(); c.arc(Math.random()*w,Math.random()*hh,2+Math.random()*3,0,7); c.fill(); } },true) : facadeTex(0) }))); }
  // 4. medians: painted kerb sides (yellow and black)
  { const g = new Geo(); for (const m of medRuns){ for (const s of [1,-1]){ const e = offsetLine(m.pts, s*m.half); let u=0; for (let i=0;i<e.length-1;i++){ const a=e[i], b=e[i+1], l=Math.hypot(b[0]-a[0],b[1]-a[1]); if (s>0) g.wall(a[0],a[1],b[0],b[1],0,0.32,u,u+l/1.8,0,1); else g.wall(b[0],b[1],a[0],a[1],0,0.32,u,u+l/1.8,0,1); u+=l/1.8; } } }
    scene.add(g.mesh(lam({ map:canvasTex(64,16,(g,w,h)=>{ g.fillStyle="#d9b53a"; g.fillRect(0,0,w,h); g.fillStyle="#1d1d1d"; g.fillRect(w/2,0,w/2,h); },true), side:THREE.DoubleSide }))); }
  // 5. rain trees, park trees, poles with sagging cables
  { const g = new Geo(), leaf = ["#3f8f3a","#4fa046","#5cb352","#37803a","#6abf4b"], R = rng(11);
    const blob = new THREE.SphereGeometry(1, 20, 14), trunk = new THREE.CylinderGeometry(0.2,0.34,1,10);
    { const p = blob.attributes.position, v = new THREE.Vector3(); for (let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i); // lumpy, not a perfect ball
        v.multiplyScalar(1 + 0.15*Math.sin(v.x*4.1+1.3)*Math.sin(v.y*5.3+0.7)*Math.sin(v.z*4.7+2.1) + 0.07*Math.sin(v.x*9.7+v.z*8.3+v.y*3.1)); p.setXYZ(i,v.x,v.y,v.z); } blob.computeVertexNormals(); }
    const leafTex = canvasTex(256,256,(g,w,h)=>{ g.fillStyle="#cfcfcf"; g.fillRect(0,0,w,h); for (let k=0;k<1400;k++){ const v=110+Math.random()*145|0; g.fillStyle=`rgb(${v},${v},${v})`; g.save(); g.translate(Math.random()*w,Math.random()*h); g.rotate(Math.random()*6.3); g.beginPath(); g.ellipse(0,0,3+Math.random()*4,1.5+Math.random()*2,0,0,7); g.fill(); g.restore(); } }, true);
    leafTex.repeat.set(3,2);
    const bark = noiseTex(64, (g,n)=>{ g.fillStyle="#999"; g.fillRect(0,0,n,n); for (let k=0;k<60;k++){ g.fillStyle=`rgba(${Math.random()<0.5?"20,20,20":"240,240,240"},.35)`; g.fillRect(Math.random()*n,0,1+Math.random()*3,n); } });
    // trees and poles only at the back of the footpath or on plots, never standing in a road
    const backSpot = (x,z) => { const [r,c]=tileAt(x,z); if (r<1||c<1||r>=T-1||c>=T-1) return false; const t=grid[r][c]; if (t===BUILD) return true; if (t!==FOOT) return false; return [[0,1],[1,0],[0,-1],[-1,0]].some(([a,b])=>grid[r+a][c+b]===BUILD); };
    ART.trees = ART.trees.filter(t=>backSpot(t.x,t.y)); ART.poles = ART.poles.map(line=>line.filter(([x,z])=>backSpot(x,z))).filter(l=>l.length);
    const trees = ART.trees.concat(parkTrees.map(t=>({ x:t.x, y:t.z, r:2.4 })));
    const tm = new THREE.InstancedMesh(trunk, lam({ color:0x5d4632, roughness:0.95, bumpMap:bark, bumpScale:2 }), trees.length), m4 = new THREE.Matrix4(), blobs = [];
    trees.forEach((t,i)=>{ if (MAP.bigTrees) t = { ...t, r:t.r*1.3 }; const th = (MAP.bigTrees?5.2:3.6)+R()*1.4; m4.compose(new THREE.Vector3(t.x,th/2,t.y), new THREE.Quaternion(), new THREE.Vector3(1,th,1)); tm.setMatrixAt(i,m4);
      const fl = R(), pal = fl<0.18 ? ["#ff7eb6","#ff9ccb","#f0609d"] : fl<0.3 ? ["#ffd23f","#ffc61a","#ffe066"] : leaf; for (let k=0;k<5;k++){ const a=k/5*6.28+R(), d=t.r*0.45*R(); blobs.push([t.x+Math.cos(a)*d, th+0.8+R()*1.6, t.y+Math.sin(a)*d, t.r*(0.55+R()*0.3), (pal!==leaf && k===0) ? leaf[0] : pal[Math.floor(R()*pal.length)]]); } });
    scene.add(tm);
    const bm = new THREE.InstancedMesh(blob, lam({ color:0xffffff, map:leafTex, bumpMap:leafTex, bumpScale:2.5, roughness:0.82 }), blobs.length);
    blobs.forEach(([x,y,z,r,c],i)=>{ m4.compose(new THREE.Vector3(x,y,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0,i,0)), new THREE.Vector3(r,r*0.62,r)); bm.setMatrixAt(i,m4); bm.setColorAt(i,new THREE.Color(c)); });
    scene.add(bm);
    // Indiranagar: gardens and big trees in the open plots behind the footpaths
    if (MAP.gardenTrees){ const RG = rng(23), extra = []; let tries=0; while (extra.length < MAP.gardenTrees && tries++ < 4000){ const c=2+Math.floor(RG()*(T-4)), r=2+Math.floor(RG()*(T-4)); if (grid[r][c]!==BUILD || ART.occ[r*T+c] || edgeAt[r][c] < 4.5) continue; const x=tileX(c), z=tileZ(r); if (extra.some(e=>Math.hypot(e.x-x,e.y-z)<6) || ART.lots.some(L=>Math.hypot(L.cx-x,L.cz-z)<3)) continue; extra.push({ x, y:z, r:2.4+RG()*1.4 }); }
      const tm2 = new THREE.InstancedMesh(trunk, lam({ color:0x5d4632 }), extra.length), bl2=[]; extra.forEach((t,i)=>{ const th=3.4+R()*1.2; m4.compose(new THREE.Vector3(t.x,th/2,t.y), new THREE.Quaternion(), new THREE.Vector3(1,th,1)); tm2.setMatrixAt(i,m4); for (let k=0;k<4;k++){ const a=k/4*6.28+R(), d=t.r*0.4*R(); bl2.push([t.x+Math.cos(a)*d, th+0.8+R()*1.4, t.y+Math.sin(a)*d, t.r*(0.55+R()*0.3), leaf[Math.floor(R()*leaf.length)]]); } }); scene.add(tm2);
      const bm2 = new THREE.InstancedMesh(blob, lam({ color:0xffffff, flatShading:true }), bl2.length); bl2.forEach(([x,y,z,r,c],i)=>{ m4.compose(new THREE.Vector3(x,y,z), new THREE.Quaternion(), new THREE.Vector3(r,r*0.62,r)); bm2.setMatrixAt(i,m4); bm2.setColorAt(i,new THREE.Color(c)); }); scene.add(bm2); }
    const allPoles = ART.poles.flat(); const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1,0.15,7.5,10), lam({ color:0xa8a49a, roughness:0.8 }), allPoles.length);
    allPoles.forEach(([x,z],i)=>{ m4.makeTranslation(x,3.75+KERB,z); pm.setMatrixAt(i,m4); }); scene.add(pm);
    const cab = []; const R2 = rng(5);
    const sag = (ax,az,bx,bz,y,s) => { for (let k=0;k<8;k++){ const t0=k/8, t1=(k+1)/8, f=t=>y - s*4*t*(1-t); cab.push(ax+(bx-ax)*t0, f(t0), az+(bz-az)*t0, ax+(bx-ax)*t1, f(t1), az+(bz-az)*t1); } };
    for (const line of ART.poles) for (let i=1;i<line.length;i++){ const [ax,az]=line[i-1],[bx,bz]=line[i]; if (Math.hypot(bx-ax,bz-az)>24 || [0.25,0.5,0.75].some(t=>camBlocked(ax+(bx-ax)*t, az+(bz-az)*t))) continue; for (let w=0;w<1+Math.floor(R2()*2);w++) sag(ax,az,bx,bz,6.9+KERB-w*0.25,0.6+R2()*0.9); }
    if (!MAP.ring) for (let i=0;i<ART.poles.length-1;i+=2){ const A=ART.poles[i], B=ART.poles[i+1]; for (let k=0;k<Math.min(A.length,B.length);k++){ if (R2()<0.5 || Math.hypot(A[k][0]-B[k][0],A[k][1]-B[k][1])>22 || camBlocked((A[k][0]+B[k][0])/2,(A[k][1]+B[k][1])/2)) continue; sag(A[k][0],A[k][1],B[k][0],B[k][1],7.0+KERB,1.2); } }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cab,3)); scene.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color:0x202020 }))); }
  // 6. park railing, metro site sheets, sand piles, roadside clutter, island booth, signals, board, bus stop, closed-road barricades
  { const g = new Geo(), sheet = new Geo();
    const open = (x,z) => ROADS.some(rd=>nearestOnRoad(rd,x,z).d < rd.w/2+0.6);
    const fence = (poly, geo, h, ids, col) => { if (!poly) return; for (let i=0,j=poly.length-1;i<poly.length;j=i++){ const [ax,az]=poly[j],[bx,bz]=poly[i], n=Math.ceil(Math.hypot(bx-ax,bz-az)/1.0);
        for (let k=0;k<n;k++){ const x0=ax+(bx-ax)*k/n, z0=az+(bz-az)*k/n, x1=ax+(bx-ax)*(k+1)/n, z1=az+(bz-az)*(k+1)/n; if (open((x0+x1)/2,(z0+z1)/2)) continue; geo.wall(x0,z0,x1,z1,0,h,k*0.5,(k+1)*0.5,0,1,col); } } };
    fence(PARK_POLY, g, 1.1, ["park1","park2","bomm"], null);
    scene.add(g.mesh(lam({ transparent:true, alphaTest:0.5, side:THREE.DoubleSide, map:canvasTex(64,64,(c,w,h)=>{ c.clearRect(0,0,w,h); c.fillStyle="#2f6b3a"; c.fillRect(0,4,w,6); c.fillRect(0,h-14,w,6); for (let x=2;x<w;x+=10) c.fillRect(x,4,4,h-8); },true) })));
    fence(SITE_POLY, sheet, 2.4, ["site1","site2","hosur","madi"], null);
    scene.add(sheet.mesh(lam({ side:THREE.DoubleSide, map:canvasTex(256,128,(c,w,h)=>{ c.fillStyle="#3d6d9e"; c.fillRect(0,0,w,h); c.fillStyle="rgba(255,255,255,.12)"; for (let x=0;x<w;x+=8) c.fillRect(x,0,3,h); c.fillStyle="#e9e2c6"; c.fillRect(0,40,w,40); c.fillStyle="#1f3f66"; c.font="800 22px 'Baloo 2',sans-serif"; c.textAlign="center"; c.textBaseline="middle"; c.fillText("NAMMA METRO · WORK IN PROGRESS",w/2,61,w-10); },true) })));
    const props = new Geo();
    for (const s of siteBits){ const cone = new THREE.Mesh(new THREE.ConeGeometry(s.r+0.4, 1.5, 9), lam({ color:0xc2a473, flatShading:true })); cone.position.set(s.x,0.75,s.z); scene.add(cone); }
    if (MAP.site && !MAP.ring) for (let k=0;k<6;k++) props.box(22+(k%3)*0.75, 11+Math.floor(k/3)*0.5, 0, 0.7, 0.45, 0.25, 0, rgb("#d7d2c4"));
    for (const o of scooters){ const a = -(o.h||0); // canvas rotate -> local along x
      if (o.kind==="scooter"||o.kind==="bike"){ props.box(o.x,o.z,0.25,0.6,1.3,0.55,o.h,rgb(o.col)); props.box(o.x,o.z,0.8,0.36,0.6,0.12,o.h,rgb("#2a2a2a")); if (o.kind==="bike") props.box(o.x+Math.sin(-o.h)*0.5,o.z+Math.cos(o.h)*0.5,0.8,0.55,0.45,0.45,o.h,rgb("#c8a24a")); }
      if (o.kind==="transformer"){ props.box(o.x,o.z,KERB,1.4,1.2,1.4,o.h,rgb("#6f7a74")); }
      if (o.kind==="teastall"){ props.box(o.x,o.z,0.3,2.0,1.4,0.9,o.h,rgb("#6b4b2e")); props.box(o.x,o.z,1.9,2.2,1.6,0.06,o.h,rgb("#3e7ab8")); }
      if (o.kind==="hatch"){ props.box(o.x,o.z,0.3,1.5,3.6,0.75,o.h,rgb(o.col)); props.box(o.x,o.z,1.05,1.3,2.0,0.55,o.h,rgb("#2c3640")); } }
    // island with the traffic police booth
    if (MAP.junction.island){ props.box(0,0,0,2.2,2.2,2.4,0,rgb("#efefe8")); props.box(0,0,2.4,2.8,2.8,0.2,0,rgb("#b23030")); }
    // signals
    for (const a of [0.6,2.2,3.8,5.4]){ const x=Math.cos(a)*(JUNCTION.r+1.5), z=Math.sin(a)*(JUNCTION.r+1.5); if (!solidAt(x,z)) continue; props.box(x,z,0,0.18,0.18,4.2,0,rgb("#333")); props.box(x,z,3.2,0.45,0.45,1.3,a,rgb("#1b1b1b")); W3.signals = (W3.signals||[]).concat([{x,z,a}]); }
    scene.add(props.mesh(lam({ vertexColors:true })));
    const boothSign = new THREE.Mesh(new THREE.PlaneGeometry(2.1,0.9), lam({ map:signTex([["ಸಂಚಾರ ಪೊಲೀಸ್",'700 46px "Noto Sans Kannada",sans-serif',0.38],["TRAFFIC POLICE",'800 34px "Baloo 2",sans-serif',0.76]],"#efefe8","#1d1d1d",512,200), side:THREE.DoubleSide }));
    if (MAP.junction.island) for (let k=0;k<4;k++){ const b=boothSign.clone(); b.rotation.y=k*Math.PI/2; b.position.set(Math.sin(k*Math.PI/2)*1.12,1.7,Math.cos(k*Math.PI/2)*1.12); scene.add(b); }
    // junction name board on two posts
    { const b = new THREE.Mesh(new THREE.PlaneGeometry(7.2,1.8), lam({ map:signTex([[MAP.board[0],'700 50px "Noto Sans Kannada",sans-serif',0.36],[MAP.board[1],'800 40px "Baloo 2",sans-serif',0.76]],"#0e5a32","#f2f2ea",640,160), side:THREE.DoubleSide })); const BR=-(JUNCTION.r+3)*0.78; b.position.set(BR,5.2,BR); b.rotation.y = 0.08+Math.PI*0.25; if (!MAP.ring){ scene.add(b);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,5,6), lam({ color:0x888888 })); for (const s of [-1,1]){ const p=post.clone(); p.position.set(BR+s*3*Math.cos(b.rotation.y),2.5,BR-s*3*Math.sin(b.rotation.y)); scene.add(p); } }
      if (MAP.ring) gantries(); }
    // bus stop shelter on Hosur Road
    { const hz=ROADS[0], k = idxAtDist(hz.pts, 30, -1), p=hz.pts[k], n=nrm(hz.pts,k), ang=Math.atan2(hz.pts[k+1][1]-hz.pts[k-1][1], hz.pts[k+1][0]-hz.pts[k-1][0]), off=hz.w/2+FP.main*0.55, x=p[0]-n[0]*off, z=p[1]-n[1]*off;
      const grp = new THREE.Group(); grp.position.set(x,KERB,z); grp.rotation.y = -ang; scene.add(grp);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8,0.12,1.6), lam({ color:0x2d5f8a })); roof.position.y=2.6; grp.add(roof);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6,0.8), lam({ map:signTex([["ಬಸ್ ನಿಲ್ದಾಣ · BUS STOP",'700 54px "Noto Sans Kannada",sans-serif',0.5]],"#2d5f8a","#e8e8e0",640,110), side:THREE.DoubleSide })); sign.position.set(0,2.15,0.5); grp.add(sign);
      for (const sx of [-2.2,2.2]){ const post=new THREE.Mesh(new THREE.BoxGeometry(0.1,2.6,0.1), lam({ color:0x777777 })); post.position.set(sx,1.3,0.6); grp.add(post); }
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.6,0.1,0.5), lam({ color:0x9a9a92 })); bench.position.set(0,0.5,0.4); grp.add(bench); }
    // closed-road barricades where roads leave the map (Bengaluru Traffic Police style)
    { const bar = new Geo(), stripe = canvasTex(128,32,(c,w,h)=>{ c.fillStyle="#f2f2ee"; c.fillRect(0,0,w,h); c.fillStyle="#c62828"; for (let x=-h;x<w;x+=32){ c.beginPath(); c.moveTo(x,h); c.lineTo(x+16,h); c.lineTo(x+16+h,0); c.lineTo(x+h,0); c.fill(); } },true);
      for (const rd of ROADS){ if (rd.kind==="gully") continue; for (const end of [0,1]){ const pts = end ? rd.pts.slice().reverse() : rd.pts; const k = pts.findIndex(p=>Math.max(Math.abs(p[0]),Math.abs(p[1]))<HALF-1.5); if (k<1) continue; const p=pts[k], n=nrm(pts,k);
        const a=[p[0]+n[0]*rd.w/2, p[1]+n[1]*rd.w/2], b=[p[0]-n[0]*rd.w/2, p[1]-n[1]*rd.w/2], l=Math.hypot(b[0]-a[0],b[1]-a[1]);
        bar.wall(a[0],a[1],b[0],b[1],0.4,1.2,0,l/1.6,0,1); bar.wall(b[0],b[1],a[0],a[1],0.4,1.2,0,l/1.6,0,1); } }
      scene.add(bar.mesh(lam({ map:stripe, side:THREE.DoubleSide }))); }
    bengaluruDressing(); streetStalls();
    W3.dungIM = new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,5), lam({ color:0x5d3a1a }), 30); W3.dungIM.count = 0; scene.add(W3.dungIM);
  }
  // 7. pools for moving things
  W3.markIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24,0.9).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color:0x1e1e1e, transparent:true, opacity:0.35, depthWrite:false }), 260); W3.markIM.count=0; scene.add(W3.markIM);
  const PN = parts.length, pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(PN*3),3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(PN*3),3)); pg.setAttribute('size', new THREE.Float32BufferAttribute(new Float32Array(PN),1)); pg.setAttribute('alpha', new THREE.Float32BufferAttribute(new Float32Array(PN),1));
  W3.pts = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, vertexColors:true, uniforms:{ scale:{ value:400 } },
    vertexShader:"attribute float size; attribute float alpha; varying vec3 vC; varying float vA; uniform float scale; void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }",
    fragmentShader:"varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if (r>0.5) discard; gl_FragColor=vec4(vC, vA*smoothstep(0.5,0.3,r)); }" }));
  W3.pts.frustumCulled = false; scene.add(W3.pts);
  W3.ringMat = new THREE.MeshBasicMaterial({ color:0xffffff, transparent:true, depthWrite:false, side:THREE.DoubleSide });
  W3.crateTex = canvasTex(128,128,(g,w,h)=>{ const gr=g.createLinearGradient(0,0,w,h); gr.addColorStop(0,"#ff3d7f"); gr.addColorStop(1,"#ffb300"); g.fillStyle=gr; g.fillRect(0,0,w,h); g.strokeStyle="#fff"; g.lineWidth=8; g.strokeRect(6,6,w-12,h-12); g.fillStyle="#fff"; g.font="800 92px 'Baloo 2',sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText("?",w/2,h/2+6); });
  W3.iconTex = {}; for (const k of Object.keys(ICONIMG)){ const t = new THREE.CanvasTexture(ICONIMG[k]); t.colorSpace=THREE.SRGBColorSpace; W3.iconTex[k]=t; }
  W3.starTex = canvasTex(64,64,(g,w,h)=>{ g.fillStyle="#ffeb3b"; g.strokeStyle="#7a5a00"; g.lineWidth=4; g.font="800 56px sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.strokeText("★",w/2,h/2+2); g.fillText("★",w/2,h/2+2); });
  W3.shadowTex = canvasTex(64,64,(g,w,h)=>{ const r=g.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2); r.addColorStop(0,"rgba(0,0,0,.55)"); r.addColorStop(1,"rgba(0,0,0,0)"); g.fillStyle=r; g.fillRect(0,0,w,h); });
  // parked scooters in rows and a few parked autos on the footpath (solid, see footObstacles)
  { const pg = new Geo(), wheels = new Geo();
    for (const [x,z,h,cl] of PARKED.scooters){ const c=rgb(cl); pg.box(x,z,KERB+0.32,0.36,1.35,0.5,h,c); pg.box(x,z,KERB+0.82,0.3,0.55,0.12,h,rgb("#222")); pg.box(x+Math.cos(h+Math.PI/2)*0.55,z+Math.sin(h+Math.PI/2)*0.55,KERB+0.82,0.6,0.05,0.05,h,rgb("#777"));
      for (const e of [-0.55,0.55]) wheels.box(x+Math.cos(h+Math.PI/2)*e, z+Math.sin(h+Math.PI/2)*e, KERB, 0.1, 0.5, 0.5, h, rgb("#141414")); }
    if (PARKED.scooters.length){ scene.add(pg.mesh(lam({ vertexColors:true }))); scene.add(wheels.mesh(lam({ vertexColors:true }))); }
    for (const [x,z,rot,skin] of PARKED.autos){ const m = makeAuto({ skin }); m.grp.position.set(x, KERB, z); m.grp.rotation.y = rot; } }
  // Chickpet evening: strings of lights across every street
  if (MAP.strings){ const pos=[], col=[], cc=[[1,0.86,0.55],[1,0.8,0.4],[1,0.95,0.8],[1,0.3,0.25],[0.4,0.9,0.4],[0.4,0.6,1]];
    for (const rd of ROADS){ let acc=0; for (let k=1;k<rd.pts.length-1;k++){ acc += Math.hypot(rd.pts[k][0]-rd.pts[k-1][0], rd.pts[k][1]-rd.pts[k-1][1]); if (acc<5) continue; acc=0; const [x,z]=rd.pts[k]; if (Math.abs(x)>HALF-2||Math.abs(z)>HALF-2) continue; const nn=nrm(rd.pts,k), half=rd.w/2+(FP[rd.kind]||0)+0.3;
      for (let q=0;q<=1;q+=0.025){ const o=-half+q*2*half, y=6.2-1.0*4*q*(1-q); pos.push(x+nn[0]*o, y, z+nn[1]*o); const c=cc[Math.floor(q*40)%cc.length]; col.push(...c); } } }
    const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); sgeo.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
    scene.add(new THREE.Points(sgeo, new THREE.PointsMaterial({ size:0.22, vertexColors:true, sizeAttenuation:true, fog:false }))); }
  shade(scene);
}

export { KERB, W3, buildWorld3D, onMapBuilt };
