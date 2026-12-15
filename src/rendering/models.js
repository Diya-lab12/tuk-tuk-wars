import { SKINS } from '../game/config.js';
import { G } from '../game/state.js';
import { HQ, THREE, X3, canvasTex, lam, scene, shade } from './renderer.js';
import { W3 } from './city.js';

// ---- vehicles and characters ----
function plateTex(txt){ return canvasTex(128,48,(g,w,h)=>{ g.fillStyle="#f2c230"; g.fillRect(0,0,w,h); g.strokeStyle="#111"; g.lineWidth=4; g.strokeRect(3,3,w-6,h-6); g.fillStyle="#111"; g.font="800 26px 'Baloo 2',sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(txt,w/2,h/2+2); }); }
function blobShadow(w,l){ const m = new THREE.Mesh(new THREE.PlaneGeometry(w,l).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map:W3.shadowTex, transparent:true, depthWrite:false, opacity: HQ() ? 0.6 : 1 })); m.position.y=0.03; return m; } // soft contact shadow; the sun adds the real one on High
function makeAuto(look, idx){
  const sk = SKINS.find(s=>s.key===look.skin) || SKINS[0], grp = new THREE.Group(), body = new THREE.Group(); grp.add(blobShadow(2.2,3.4)); grp.add(body);
  // parts are collected per material and merged into one mesh each at the end: lots of detail, few draw calls
  const parts = new Map(), o3 = new THREE.Object3D();
  const add = (geo, mat, x,y,z, rx=0,ry=0,rz=0, sx=1,sy=1,sz=1) => { o3.position.set(x,y,z); o3.rotation.set(rx,ry,rz); o3.scale.set(sx,sy,sz); o3.updateMatrix();
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(o3.matrix); g.clearGroups(); for (const k of Object.keys(g.attributes)) if (!['position','normal','uv'].includes(k)) g.deleteAttribute(k);
    if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(g); };
  const RB = (w,h,d,r,seg=3) => new X3.RoundedBox(w,h,d,seg,r), cyl = (r1,r2,h,n,...a) => new THREE.CylinderGeometry(r1,r2,h,n,1,...a);
  // materials: clear-coated paint, vinyl canopy, rubber, chrome, tinted glass
  const paint = HQ() ? new THREE.MeshPhysicalMaterial({ color:sk.body, roughness:0.36, metalness:0.12, clearcoat:0.85, clearcoatRoughness:0.1 }) : lam({ color:sk.body, roughness:0.4, metalness:0.12 });
  const paintDS = paint.clone(); paintDS.side = THREE.DoubleSide;
  const hood = lam({ color:sk.top, roughness:0.7, side:THREE.DoubleSide }), blk = lam({ color:0x161616, roughness:0.5 }), rubber = lam({ color:0x111111, roughness:0.95 });
  const chrome = lam({ color:0xdcdcdc, metalness:1, roughness:0.2 }), seatM = lam({ color:0x2b2622, roughness:0.5 }), khaki = lam({ color:0xb59a62, roughness:0.85 }), skin = lam({ color:0x6b4a33, roughness:0.6 });
  const glass = lam({ color:0x1a2830, roughness:0.03, transparent:true, opacity:0.4, envMapIntensity:2.4, side:THREE.DoubleSide, depthWrite:false });
  const lamp = lam({ color:0xfff6d8, emissive:0xffe6a0, emissiveIntensity:0.7, roughness:0.1 }), amber = lam({ color:0xffa000, emissive:0xff8a00, emissiveIntensity:0.35, roughness:0.2 }), red = lam({ color:0xb00010, emissive:0xff1020, emissiveIntensity:0.45, roughness:0.2 });
  // wheels: tyre, silver hub and nut, three of them; a curved mudguard and fork over the front one
  const tyre = cyl(0.28,0.28,0.19,26).rotateZ(Math.PI/2), hub = cyl(0.14,0.14,0.2,18).rotateZ(Math.PI/2), nut = cyl(0.045,0.045,0.21,10).rotateZ(Math.PI/2);
  for (const [x,z] of [[0,1.05],[-0.66,-0.8],[0.66,-0.8]]){ add(tyre, rubber, x,0.28,z); add(hub, chrome, x,0.28,z); add(nut, blk, x,0.28,z); }
  add(cyl(0.35,0.35,0.24,20,true,0.25,2.35).rotateZ(Math.PI/2), paintDS, 0,0.28,1.05);
  for (const sx of [-0.11,0.11]) add(cyl(0.03,0.03,0.62,8), chrome, sx,0.6,1.0, -0.2);
  // body: rounded rear tub, front cowl and the curved nose that holds the headlamp
  add(RB(1.36,0.56,1.76,0.14), paint, 0,0.64,-0.35);
  add(RB(1.02,0.6,0.82,0.2), paint, 0,0.68,0.78);
  add(cyl(0.5,0.44,0.72,26,false,-Math.PI/2,Math.PI), paintDS, 0,1.0,0.86, 0,0,0, 1,1,0.5);
  add(new THREE.TorusGeometry(0.11,0.022,8,26), chrome, 0,1.08,1.11); add(new THREE.SphereGeometry(0.1,18,12), lamp, 0,1.08,1.1, 0,0,0, 1,1,0.45);
  for (const sx of [-0.36,0.36]) add(new THREE.SphereGeometry(0.045,12,8), amber, sx,1.24,1.0);
  add(new THREE.PlaneGeometry(1.16,0.6), glass, 0,1.47,0.85, -0.18);                                 // windscreen
  // canopy: an arched vinyl roof, arched back panel with a small rear window, side flaps, black rails and trims
  const arch = cyl(0.7,0.7,2.0,26,true,Math.PI/2,Math.PI).rotateX(Math.PI/2);
  add(arch, hood, 0,1.56,-0.2, 0,0,0, 1,0.42,1);
  add(cyl(0.715,0.715,0.06,26,true,Math.PI/2,Math.PI).rotateX(Math.PI/2), blk, 0,1.56,0.79, 0,0,0, 1,0.43,1);
  { const sh = new THREE.Shape(); sh.moveTo(-0.7,0); sh.lineTo(0.7,0); sh.lineTo(0.7,0.74); sh.absellipse(0,0.74,0.7,0.294,0,Math.PI,false); sh.lineTo(-0.7,0);
    add(new THREE.ExtrudeGeometry(sh,{ depth:0.05, bevelEnabled:false, curveSegments:20 }), hood, 0,0.82,-1.22); }
  add(RB(0.72,0.24,0.02,0.05,2), lam({ color:0x10171c, roughness:0.05, envMapIntensity:2 }), 0,1.47,-1.232);
  for (const sx of [-0.7,0.7]){ add(new THREE.PlaneGeometry(0.85,0.34), hood, sx,1.39,-0.78, 0,Math.PI/2);
    add(cyl(0.025,0.025,2.0,8).rotateX(Math.PI/2), blk, sx,1.56,-0.2);                                   // canopy rail
    add(cyl(0.028,0.028,0.5,8), blk, sx*0.93,1.33,0.84, -0.18);                                          // windscreen pillar
    add(cyl(0.028,0.028,0.66,8), blk, sx*0.97,1.23,-0.35);                                               // rear pillar
    add(cyl(0.02,0.02,1.8,8).rotateX(Math.PI/2), chrome, sx*0.97,1.02,-0.25);                            // grab rail
    add(cyl(0.012,0.012,0.24,6), blk, sx*0.84,1.44,0.88, 0,0,-Math.sign(sx)*0.9);                         // mirror stalk
    add(cyl(0.075,0.075,0.025,16).rotateX(Math.PI/2), chrome, sx*0.98,1.53,0.88);                        // mirror
    add(RB(0.16,0.1,0.04,0.02,2), red, sx*0.74,0.72,-1.235); }                                           // tail light
  // inside: passenger seat, driver in khaki with arms on the handlebar
  add(RB(1.12,0.2,0.56,0.07,2), seatM, 0,1.0,-0.78); add(RB(1.12,0.48,0.14,0.06,2), seatM, 0,1.28,-1.08, 0.12);
  add(new THREE.CapsuleGeometry(0.18,0.26,4,12), khaki, 0,1.27,0.36, 0.12);
  add(new THREE.SphereGeometry(0.14,18,14), skin, 0,1.64,0.4); add(new THREE.SphereGeometry(0.147,16,10,0,Math.PI*2,0,Math.PI/2), blk, 0,1.655,0.39, -0.25);
  for (const sx of [-0.2,0.2]) add(new THREE.CapsuleGeometry(0.05,0.28,4,8), khaki, sx,1.3,0.52, -1.0);
  add(cyl(0.022,0.022,0.64,8).rotateZ(Math.PI/2), chrome, 0,1.18,0.66); for (const sx of [-0.3,0.3]) add(cyl(0.032,0.032,0.1,10).rotateZ(Math.PI/2), blk, sx,1.18,0.66);
  add(cyl(0.05,0.05,1.26,12).rotateZ(Math.PI/2), blk, 0,0.42,-1.27);                                   // rear bumper
  const plate = lam({ map:plateTex("KA 05"), roughness:0.5, side:THREE.DoubleSide }); add(new THREE.PlaneGeometry(0.5,0.19), plate, 0,0.6,-1.236, 0,Math.PI);
  if (look.stripe){ const st = lam({ color:look.stripe, roughness:0.45, side:THREE.DoubleSide }); add(RB(1.38,0.09,1.78,0.04,2), st, 0,0.8,-0.35);
    add(cyl(0.706,0.706,0.14,26,true,Math.PI/2,Math.PI).rotateX(Math.PI/2), st, 0,1.56,-1.0, 0,0,0, 1,0.425,1); }
  if (look.garland && look.garland!=="none"){ const gm = lam({ color: look.garland==="jasmine"?0xf4f1e6:0xf09a20, roughness:0.7 }); for (let k=0;k<7;k++) add(new THREE.SphereGeometry(0.07,10,8), gm, -0.45+k*0.15,1.5+Math.sin(k/6*Math.PI)*-0.1,0.8); }
  for (const [mat, gs] of parts){ const m = new THREE.Mesh(X3.merge(gs), mat); body.add(m); gs.forEach(g=>g.dispose()); }
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.9,16,12), new THREE.MeshBasicMaterial({ color:0x4fc3ff, transparent:true, opacity:0.22, depthWrite:false })); shield.position.y=1; shield.visible=false; grp.add(shield);
  const siren = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.16,0.2), new THREE.MeshBasicMaterial({ color:0xff1744 })); siren.position.set(0,1.94,0.2); siren.visible=false; body.add(siren);
  const chai = new THREE.Sprite(new THREE.SpriteMaterial({ map:W3.iconTex.chai, depthTest:false })); chai.scale.set(0.9,0.9,1); chai.visible=false; grp.add(chai);
  const stars = [0,1,2].map(()=>{ const s=new THREE.Sprite(new THREE.SpriteMaterial({ map:W3.starTex, depthTest:false })); s.scale.set(0.55,0.55,1); s.visible=false; grp.add(s); return s; });
  shade(grp); scene.add(grp); return { grp, body, shield, siren, chai, stars, look:JSON.stringify(look) };
}
function busTex(num, front){ return canvasTex(front?256:1024, front?256:256, (g,w,h)=>{
  g.fillStyle="#2a5d9c"; g.fillRect(0,0,w,h); g.fillStyle="#e6e6e0"; g.fillRect(0,0,w,26);
  if (!front){ for (let x=40;x<w-30;x+=86){ g.fillStyle="#1b2730"; g.fillRect(x,40,72,80); g.fillStyle="rgba(170,190,200,.25)"; g.fillRect(x+4,44,30,72); } g.fillStyle="#1b2730"; g.fillRect(w-110,40,60,180); g.fillStyle="#d9b53a"; g.fillRect(0,140,w,14); g.fillStyle="#e6e6e0"; g.font="800 40px 'Baloo 2',sans-serif"; g.fillText("BMTC  ·  ಬೆಂ.ಮ.ಸಾ.ಸಂ", 60, 200); g.fillStyle="rgba(0,0,0,.2)"; g.fillRect(0,h-20,w,20); }
  else { g.fillStyle="#1b2730"; g.fillRect(20,70,w-40,110); g.fillStyle="#111"; g.fillRect(40,28,w-80,36); g.fillStyle="#ffb300"; g.font="800 30px monospace"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(num,w/2,47); g.fillStyle="#fff6c8"; g.fillRect(24,200,40,22); g.fillRect(w-64,200,40,22); } }); }
function makeTraffic(t){
  const grp = new THREE.Group(); grp.add(blobShadow(t.wid+0.8, t.len+0.8));
  if (t.kind==="bus"){ const side=busTex(t.num,false), front=busTex(t.num,true), top=lam({ color:0xe6e6e0 }); const mats=[lam({map:side}),lam({map:side}),top,lam({color:0x333333}),lam({map:front}),lam({map:busTex(t.num,true)})];
    const b=new THREE.Mesh(new THREE.BoxGeometry(t.wid,2.9,t.len), mats); b.position.y=1.85; grp.add(b);
    for (const [x,z] of [[-1.1,3.4],[1.1,3.4],[-1.1,-3.4],[1.1,-3.4]]){ const w=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,0.3,24).rotateZ(Math.PI/2), lam({ color:0x141414, roughness:0.95 })); w.position.set(x,0.5,z); grp.add(w); const hb=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.26,0.32,16).rotateZ(Math.PI/2), lam({ color:0xbdbdbd, metalness:0.9, roughness:0.3 })); hb.position.copy(w.position); grp.add(hb); } }
  else { const cab=new THREE.Mesh(new THREE.BoxGeometry(t.wid,2.4,1.9), lam({ color:0x3d5f86, roughness:0.4, metalness:0.1 })); cab.position.set(0,1.6,t.len/2-0.95); grp.add(cab);
    const glass=new THREE.Mesh(new THREE.PlaneGeometry(t.wid-0.3,0.9), lam({ color:0x1e2a36, roughness:0.05, envMapIntensity:2 })); glass.position.set(0,2.2,t.len/2+0.01); grp.add(glass);
    const tex = canvasTex(512,128,(g,w,h)=>{ g.fillStyle="#e9e7e0"; g.fillRect(0,0,w,h); g.fillStyle="#2a5d9c"; g.font="800 44px 'Baloo 2',sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText("DRINKING WATER",w/2,h/2-6); g.font="700 26px 'Noto Sans Kannada',sans-serif"; g.fillText("ಕುಡಿಯುವ ನೀರು",w/2,h-20); g.fillStyle="rgba(0,0,0,.08)"; for (let x=0;x<w;x+=110) g.fillRect(x,0,6,h); });
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,t.len-2.3,18).rotateX(Math.PI/2), lam({ map:tex })); tank.position.set(0,1.9,-1.0); grp.add(tank);
    const ch=new THREE.Mesh(new THREE.BoxGeometry(t.wid-0.3,0.35,t.len-0.4), lam({ color:0x2b2b2b })); ch.position.y=0.75; grp.add(ch);
    for (const z of [t.len/2-1.2, -t.len/2+1.4]) for (const x of [-1.0,1.0]){ const w=new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.48,0.3,24).rotateZ(Math.PI/2), lam({ color:0x141414, roughness:0.95 })); w.position.set(x,0.48,z); grp.add(w); const hb=new THREE.Mesh(new THREE.CylinderGeometry(0.24,0.24,0.32,16).rotateZ(Math.PI/2), lam({ color:0xbdbdbd, metalness:0.9, roughness:0.3 })); hb.position.copy(w.position); grp.add(hb); } }
  shade(grp); scene.add(grp); return grp;
}
function makeCow(){ const grp=new THREE.Group(), body=new THREE.Group(), wh=lam({ color:0xeae4d6 }); grp.add(blobShadow(1.4,2.4)); grp.add(body);
  const b=new THREE.Mesh(new THREE.BoxGeometry(0.85,0.8,1.7), wh); b.position.y=1.0; body.add(b);
  const hump=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.3,0.4), wh); hump.position.set(0,1.5,0.55); body.add(hump);
  const head=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.45,0.6), wh); head.position.set(0,1.3,1.05); body.add(head);
  const nose=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.25,0.15), lam({ color:0xd59a8a })); nose.position.set(0,1.18,1.38); body.add(nose);
  for (const s of [-1,1]){ const h=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.35,5), lam({ color:0x6b5a46 })); h.position.set(s*0.16,1.62,1.0); h.rotation.z=-s*0.5; body.add(h); }
  const legs=[]; for (const [x,z] of [[0.3,0.6],[-0.3,0.6],[0.3,-0.6],[-0.3,-0.6]]){ const l=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.65,0.16), wh); l.position.set(x,0.33,z); body.add(l); legs.push(l); }
  const spot=new THREE.Mesh(new THREE.BoxGeometry(0.87,0.4,0.5), lam({ color:0x8a6040 })); spot.position.set(0,1.1,-0.3); body.add(spot);
  shade(grp); scene.add(grp); return { grp, body, legs }; }
function makeCop(){ const grp=new THREE.Group(); const b=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.26,1.1,8), lam({ color:0xc8a96b })); b.position.y=0.95; grp.add(b);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6), lam({ color:0x6b4a33 })); head.position.y=1.65; grp.add(head);
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.19,0.1,10), lam({ color:0xf4f4f4 })); cap.position.y=1.8; grp.add(cap);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.6,0.08), lam({ color:0xc8a96b })); arm.geometry.translate(0,-0.3,0); arm.position.set(0.28,1.4,0); grp.add(arm);
  for (const s of [-1,1]){ const l=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.45,0.12), lam({ color:0x6d5a3a })); l.position.set(s*0.1,0.22,0); grp.add(l); }
  shade(grp); scene.add(grp); return { grp, arm }; }
function makeProp(p){ const grp=new THREE.Group();
  if (p.cart){ const box=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.25,1.1), lam({ color:0x8d6e63 })); box.position.y=0.85; grp.add(box); for (let k=0;k<10;k++){ const v=new THREE.Mesh(new THREE.SphereGeometry(0.17,7,5), lam({ color:[0xff7043,0x8bc34a,0xd9a03a,0x9c27b0][k%4] })); v.position.set(-0.6+(k%5)*0.3,1.1,-0.25+Math.floor(k/5)*0.45); grp.add(v); }
    for (const x of [-0.6,0.6]){ const w=new THREE.Mesh(new THREE.CylinderGeometry(0.38,0.38,0.08,12).rotateX(Math.PI/2), lam({ color:0x3b2a1a })); w.position.set(x,0.38,0.6); grp.add(w); } }
  else { for (let k=0;k<3;k++){ const b=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.6,0.6), lam({ color:k===1?0xb38a5c:0xc19a6b })); b.position.set(-0.6+k*0.6,0.3,0); grp.add(b); } const t=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.6,0.6), lam({ color:0xa98058 })); t.position.set(-0.3,0.9,0); grp.add(t); }
  grp.position.set(p.x,0,p.z); shade(grp); scene.add(grp); return grp; }
function makeHazard(h){ const grp=new THREE.Group();
  if (h.kind==="dung"){ for (const [r,y] of [[0.9,0.12],[0.6,0.35],[0.35,0.55]]){ const m=new THREE.Mesh(new THREE.SphereGeometry(r,10,6), lam({ color:0x5d3a1a })); m.scale.y=0.45; m.position.y=y; grp.add(m); } }
  else if (h.kind==="pothole"){ // a ragged dark hole with broken asphalt round the rim and muddy water at the bottom
    const R = k => { const x = Math.sin((k+1)*12.9898+h.seed*78.233)*43758.5453; return x-Math.floor(x); }, rag = (geo, amt) => { const p = geo.attributes.position; for (let i=0;i<p.count;i++){ const x=p.getX(i), z=p.getY(i), a=Math.atan2(z,x), f=1+amt*(Math.sin(a*3+h.seed*9)*0.6+Math.sin(a*7+h.seed*4)*0.4); p.setXY(i, x*f, z*f); } return geo; };
    const hole = new THREE.Mesh(rag(new THREE.CircleGeometry(1.5,40),0.12).rotateX(-Math.PI/2), lam({ color:0x161514, roughness:1 })); hole.position.y=0.02; grp.add(hole);
    const mud = new THREE.Mesh(rag(new THREE.CircleGeometry(0.85,28),0.18).rotateX(-Math.PI/2), lam({ color:0x2e2a22, roughness:0.05, metalness:0.1, envMapIntensity:1.6 })); mud.position.set(0.15,0.03,-0.1); grp.add(mud);
    const rim = new THREE.Mesh(rag(new THREE.RingGeometry(1.35,1.85,40),0.12).rotateX(-Math.PI/2), lam({ color:0x575654, roughness:0.95 })); rim.position.y=0.035; grp.add(rim);
    const rub = lam({ color:0x6a6763, roughness:0.95 }); for (let k=0;k<9;k++){ const a=k/9*6.28+R(k)*0.6, r=1.55+R(k+20)*0.45, c=new THREE.Mesh(new THREE.DodecahedronGeometry(0.1+R(k+40)*0.12,0), rub); c.position.set(Math.cos(a)*r, 0.07, Math.sin(a)*r); c.rotation.set(R(k+60)*3, R(k+80)*3, 0); c.scale.y=0.55; grp.add(c); } }
  else if (h.kind==="banana"){ const m=new THREE.Mesh(new THREE.TorusGeometry(0.5,0.13,6,12,2.4), lam({ color:0xffe135 })); m.rotation.x=-Math.PI/2; m.position.y=0.12; m.rotation.z=h.seed*6; grp.add(m); }
  else if (h.kind==="rain"){ const d=new THREE.Mesh(new THREE.CircleGeometry(h.r,28).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color:0x3d8bfd, transparent:true, opacity:0.32, depthWrite:false })); d.position.y=0.06; grp.add(d);
    const cm = lam({ color:0x9aa7b4 }); for (let k=0;k<6;k++){ const a=k/6*6.28+h.seed*3, r=k?1.6:0; const c=new THREE.Mesh(new THREE.SphereGeometry(k?1.3:1.8,10,7), cm); c.position.set(Math.cos(a)*r, 5.2+(k%2)*0.4, Math.sin(a)*r); c.scale.y=0.7; grp.add(c); }
    const rg = new THREE.BufferGeometry(), rp = []; for (let k=0;k<70;k++){ const a=Math.random()*6.28, r=Math.sqrt(Math.random())*h.r*0.8; rp.push(Math.cos(a)*r, Math.random()*5, Math.sin(a)*r); } rg.setAttribute('position', new THREE.Float32BufferAttribute(rp,3));
    const drops = new THREE.Points(rg, new THREE.PointsMaterial({ color:0x8fd3ff, size:0.18 })); grp.add(drops); grp.userData.drops = drops; }
  else { const m=new THREE.Mesh(new THREE.CircleGeometry(1.2,12).rotateX(-Math.PI/2), lam({ color:0x2a2522 })); m.position.y=0.03; grp.add(m); }
  grp.position.set(h.x,0,h.z); shade(grp); scene.add(grp); return grp; }
function buildDecals(){
  if (W3.decals) scene.remove(W3.decals); const grp = new THREE.Group(); W3.decals = grp; W3.decalsFor = G.potholes;
  for (const p of G.potholes){ const sh = new THREE.Shape(); for (let a=0;a<7;a++){ const r=p.r*(0.8+0.25*Math.sin(a*2.3+p.seed*9)), x=Math.cos(a/7*6.28)*r, z=Math.sin(a/7*6.28)*r*0.85; a?sh.lineTo(x,z):sh.moveTo(x,z); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI/2), lam({ color:p.water?0x4a5552:0x34302c, side:THREE.DoubleSide })); m.position.set(p.x,0.02,p.z); grp.add(m);
    const rim = new THREE.Mesh(new THREE.RingGeometry(p.r*0.85,p.r*1.05,12).rotateX(-Math.PI/2), lam({ color:0x6a655c })); rim.position.set(p.x,0.025,p.z); grp.add(rim); }
  for (const p of G.puddles){ const m = new THREE.Mesh(new THREE.CircleGeometry(p.r,24).rotateX(-Math.PI/2), new THREE.MeshPhongMaterial({ color:0x6f8f9f, transparent:true, opacity:0.6, shininess:90, specular:0xffffff })); m.scale.z=0.8; m.position.set(p.x,0.02,p.z); grp.add(m); }
  scene.add(grp); }

export { blobShadow, buildDecals, makeAuto, makeCop, makeCow, makeHazard, makeProp, makeTraffic };
