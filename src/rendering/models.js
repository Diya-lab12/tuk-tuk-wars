import { SKINS } from '../game/config.js';
import { G } from '../game/state.js';
import { THREE, canvasTex, lam, scene } from './renderer.js';
import { W3 } from './city.js';

// ---- vehicles and characters ----
function plateTex(txt){ return canvasTex(128,48,(g,w,h)=>{ g.fillStyle="#f2c230"; g.fillRect(0,0,w,h); g.strokeStyle="#111"; g.lineWidth=4; g.strokeRect(3,3,w-6,h-6); g.fillStyle="#111"; g.font="800 26px 'Baloo 2',sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(txt,w/2,h/2+2); }); }
function blobShadow(w,l){ const m = new THREE.Mesh(new THREE.PlaneGeometry(w,l).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map:W3.shadowTex, transparent:true, depthWrite:false })); m.position.y=0.03; return m; }
function makeAuto(look, idx){
  const sk = SKINS.find(s=>s.key===look.skin) || SKINS[0], grp = new THREE.Group(), body = new THREE.Group(); grp.add(blobShadow(2.2,3.4)); grp.add(body);
  const M = c => lam({ color:c }), add = (geo, mat, x,y,z, rx=0) => { const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.rotation.x=rx; body.add(m); return m; };
  const bodyM = M(sk.body), topM = M(sk.top), blk = M(0x161616), wheelG = new THREE.CylinderGeometry(0.27,0.27,0.2,12).rotateZ(Math.PI/2);
  add(wheelG, blk, 0,0.27,1.05); add(wheelG, blk, -0.66,0.27,-0.8); add(wheelG, blk, 0.66,0.27,-0.8);
  add(new THREE.BoxGeometry(1.34,0.5,1.75), bodyM, 0,0.62,-0.35);           // rear tub
  add(new THREE.BoxGeometry(1.0,0.55,0.75), bodyM, 0,0.66,0.78);           // front cowl
  add(new THREE.BoxGeometry(0.9,0.5,0.25), bodyM, 0,1.05,0.98, -0.25);      // dashboard nose
  add(new THREE.BoxGeometry(1.36,0.08,1.95), topM, 0,1.82,-0.2);           // canopy roof
  add(new THREE.BoxGeometry(1.38,0.06,1.97), blk, 0,1.76,-0.2);            // black trim under the canopy edge
  add(new THREE.BoxGeometry(1.36,0.95,0.06), topM, 0,1.3,-1.18);          // canopy back
  for (const sx of [-0.66,0.66]){ add(new THREE.BoxGeometry(0.05,0.95,0.05), blk, sx,1.3,0.72); add(new THREE.BoxGeometry(0.05,0.9,0.05), blk, sx,1.3,-0.35); add(new THREE.BoxGeometry(0.04,0.04,1.9), blk, sx,1.0,-0.22); }
  add(new THREE.PlaneGeometry(1.2,0.62), new THREE.MeshLambertMaterial({ color:0x24323c, transparent:true, opacity:0.75, side:THREE.DoubleSide }), 0,1.42,0.84, -0.18); // windscreen
  add(new THREE.BoxGeometry(1.2,0.12,0.12), blk, 0,0.42,-1.25);          // rear bumper
  add(new THREE.SphereGeometry(0.11,8,6), lam({ color:0xfff4c0, emissive:0x554411 }), 0,0.92,1.17); // headlamp
  add(new THREE.BoxGeometry(1.1,0.5,0.55), M(0x2a2a2a), 0,0.95,-0.75);   // passenger seat
  add(new THREE.BoxGeometry(0.42,0.5,0.32), M(0xb59a62), 0,1.2,0.38);    // driver in khaki uniform
  add(new THREE.SphereGeometry(0.15,10,8), M(0x6b4a33), 0,1.6,0.38);
  const plate = add(new THREE.PlaneGeometry(0.5,0.19), lam({ map:plateTex("KA 05"), side:THREE.DoubleSide }), 0,0.62,-1.231); plate.rotation.y=Math.PI;
  if (look.stripe){ add(new THREE.BoxGeometry(1.38,0.1,1.77), M(look.stripe), 0,0.78,-0.35); add(new THREE.BoxGeometry(1.38,0.1,0.5), M(look.stripe), 0,1.55,-1.0); }
  if (look.garland && look.garland!=="none"){ for (let k=0;k<7;k++) add(new THREE.SphereGeometry(0.07,6,5), M(look.garland==="jasmine"?0xf4f1e6:0xf09a20), -0.45+k*0.15,1.5+Math.sin(k/6*Math.PI)*-0.1,0.86); }
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.9,16,12), new THREE.MeshBasicMaterial({ color:0x4fc3ff, transparent:true, opacity:0.22, depthWrite:false })); shield.position.y=1; shield.visible=false; grp.add(shield);
  const siren = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.16,0.2), new THREE.MeshBasicMaterial({ color:0xff1744 })); siren.position.set(0,1.94,0.2); siren.visible=false; body.add(siren);
  const chai = new THREE.Sprite(new THREE.SpriteMaterial({ map:W3.iconTex.chai, depthTest:false })); chai.scale.set(0.9,0.9,1); chai.visible=false; grp.add(chai);
  const stars = [0,1,2].map(()=>{ const s=new THREE.Sprite(new THREE.SpriteMaterial({ map:W3.starTex, depthTest:false })); s.scale.set(0.55,0.55,1); s.visible=false; grp.add(s); return s; });
  scene.add(grp); return { grp, body, shield, siren, chai, stars, look:JSON.stringify(look) };
}
function busTex(num, front){ return canvasTex(front?256:1024, front?256:256, (g,w,h)=>{
  g.fillStyle="#2a5d9c"; g.fillRect(0,0,w,h); g.fillStyle="#e6e6e0"; g.fillRect(0,0,w,26);
  if (!front){ for (let x=40;x<w-30;x+=86){ g.fillStyle="#1b2730"; g.fillRect(x,40,72,80); g.fillStyle="rgba(170,190,200,.25)"; g.fillRect(x+4,44,30,72); } g.fillStyle="#1b2730"; g.fillRect(w-110,40,60,180); g.fillStyle="#d9b53a"; g.fillRect(0,140,w,14); g.fillStyle="#e6e6e0"; g.font="800 40px 'Baloo 2',sans-serif"; g.fillText("BMTC  ·  ಬೆಂ.ಮ.ಸಾ.ಸಂ", 60, 200); g.fillStyle="rgba(0,0,0,.2)"; g.fillRect(0,h-20,w,20); }
  else { g.fillStyle="#1b2730"; g.fillRect(20,70,w-40,110); g.fillStyle="#111"; g.fillRect(40,28,w-80,36); g.fillStyle="#ffb300"; g.font="800 30px monospace"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(num,w/2,47); g.fillStyle="#fff6c8"; g.fillRect(24,200,40,22); g.fillRect(w-64,200,40,22); } }); }
function makeTraffic(t){
  const grp = new THREE.Group(); grp.add(blobShadow(t.wid+0.8, t.len+0.8));
  if (t.kind==="bus"){ const side=busTex(t.num,false), front=busTex(t.num,true), top=lam({ color:0xe6e6e0 }); const mats=[lam({map:side}),lam({map:side}),top,lam({color:0x333333}),lam({map:front}),lam({map:busTex(t.num,true)})];
    const b=new THREE.Mesh(new THREE.BoxGeometry(t.wid,2.9,t.len), mats); b.position.y=1.85; grp.add(b);
    for (const [x,z] of [[-1.1,3.4],[1.1,3.4],[-1.1,-3.4],[1.1,-3.4]]){ const w=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,0.3,12).rotateZ(Math.PI/2), lam({ color:0x151515 })); w.position.set(x,0.5,z); grp.add(w); } }
  else { const cab=new THREE.Mesh(new THREE.BoxGeometry(t.wid,2.4,1.9), lam({ color:0x3d5f86 })); cab.position.set(0,1.6,t.len/2-0.95); grp.add(cab);
    const glass=new THREE.Mesh(new THREE.PlaneGeometry(t.wid-0.3,0.9), lam({ color:0x1e2a36 })); glass.position.set(0,2.2,t.len/2+0.01); grp.add(glass);
    const tex = canvasTex(512,128,(g,w,h)=>{ g.fillStyle="#e9e7e0"; g.fillRect(0,0,w,h); g.fillStyle="#2a5d9c"; g.font="800 44px 'Baloo 2',sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText("DRINKING WATER",w/2,h/2-6); g.font="700 26px 'Noto Sans Kannada',sans-serif"; g.fillText("ಕುಡಿಯುವ ನೀರು",w/2,h-20); g.fillStyle="rgba(0,0,0,.08)"; for (let x=0;x<w;x+=110) g.fillRect(x,0,6,h); });
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,t.len-2.3,18).rotateX(Math.PI/2), lam({ map:tex })); tank.position.set(0,1.9,-1.0); grp.add(tank);
    const ch=new THREE.Mesh(new THREE.BoxGeometry(t.wid-0.3,0.35,t.len-0.4), lam({ color:0x2b2b2b })); ch.position.y=0.75; grp.add(ch);
    for (const z of [t.len/2-1.2, -t.len/2+1.4]) for (const x of [-1.0,1.0]){ const w=new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.48,0.3,12).rotateZ(Math.PI/2), lam({ color:0x151515 })); w.position.set(x,0.48,z); grp.add(w); } }
  scene.add(grp); return grp;
}
function makeCow(){ const grp=new THREE.Group(), body=new THREE.Group(), wh=lam({ color:0xeae4d6 }); grp.add(blobShadow(1.4,2.4)); grp.add(body);
  const b=new THREE.Mesh(new THREE.BoxGeometry(0.85,0.8,1.7), wh); b.position.y=1.0; body.add(b);
  const hump=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.3,0.4), wh); hump.position.set(0,1.5,0.55); body.add(hump);
  const head=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.45,0.6), wh); head.position.set(0,1.3,1.05); body.add(head);
  const nose=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.25,0.15), lam({ color:0xd59a8a })); nose.position.set(0,1.18,1.38); body.add(nose);
  for (const s of [-1,1]){ const h=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.35,5), lam({ color:0x6b5a46 })); h.position.set(s*0.16,1.62,1.0); h.rotation.z=-s*0.5; body.add(h); }
  const legs=[]; for (const [x,z] of [[0.3,0.6],[-0.3,0.6],[0.3,-0.6],[-0.3,-0.6]]){ const l=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.65,0.16), wh); l.position.set(x,0.33,z); body.add(l); legs.push(l); }
  const spot=new THREE.Mesh(new THREE.BoxGeometry(0.87,0.4,0.5), lam({ color:0x8a6040 })); spot.position.set(0,1.1,-0.3); body.add(spot);
  scene.add(grp); return { grp, body, legs }; }
function makeCop(){ const grp=new THREE.Group(); const b=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.26,1.1,8), lam({ color:0xc8a96b })); b.position.y=0.95; grp.add(b);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6), lam({ color:0x6b4a33 })); head.position.y=1.65; grp.add(head);
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.19,0.1,10), lam({ color:0xf4f4f4 })); cap.position.y=1.8; grp.add(cap);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.6,0.08), lam({ color:0xc8a96b })); arm.geometry.translate(0,-0.3,0); arm.position.set(0.28,1.4,0); grp.add(arm);
  for (const s of [-1,1]){ const l=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.45,0.12), lam({ color:0x6d5a3a })); l.position.set(s*0.1,0.22,0); grp.add(l); }
  scene.add(grp); return { grp, arm }; }
function makeProp(p){ const grp=new THREE.Group();
  if (p.cart){ const box=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.25,1.1), lam({ color:0x8d6e63 })); box.position.y=0.85; grp.add(box); for (let k=0;k<10;k++){ const v=new THREE.Mesh(new THREE.SphereGeometry(0.17,7,5), lam({ color:[0xff7043,0x8bc34a,0xd9a03a,0x9c27b0][k%4] })); v.position.set(-0.6+(k%5)*0.3,1.1,-0.25+Math.floor(k/5)*0.45); grp.add(v); }
    for (const x of [-0.6,0.6]){ const w=new THREE.Mesh(new THREE.CylinderGeometry(0.38,0.38,0.08,12).rotateX(Math.PI/2), lam({ color:0x3b2a1a })); w.position.set(x,0.38,0.6); grp.add(w); } }
  else { for (let k=0;k<3;k++){ const b=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.6,0.6), lam({ color:k===1?0xb38a5c:0xc19a6b })); b.position.set(-0.6+k*0.6,0.3,0); grp.add(b); } const t=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.6,0.6), lam({ color:0xa98058 })); t.position.set(-0.3,0.9,0); grp.add(t); }
  grp.position.set(p.x,0,p.z); scene.add(grp); return grp; }
function makeHazard(h){ const grp=new THREE.Group();
  if (h.kind==="dung"){ for (const [r,y] of [[0.9,0.12],[0.6,0.35],[0.35,0.55]]){ const m=new THREE.Mesh(new THREE.SphereGeometry(r,10,6), lam({ color:0x5d3a1a })); m.scale.y=0.45; m.position.y=y; grp.add(m); } }
  else if (h.kind==="banana"){ const m=new THREE.Mesh(new THREE.TorusGeometry(0.5,0.13,6,12,2.4), lam({ color:0xffe135 })); m.rotation.x=-Math.PI/2; m.position.y=0.12; m.rotation.z=h.seed*6; grp.add(m); }
  else if (h.kind==="rain"){ const d=new THREE.Mesh(new THREE.CircleGeometry(h.r,28).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color:0x3d8bfd, transparent:true, opacity:0.32, depthWrite:false })); d.position.y=0.06; grp.add(d);
    const cm = lam({ color:0x9aa7b4 }); for (let k=0;k<6;k++){ const a=k/6*6.28+h.seed*3, r=k?1.6:0; const c=new THREE.Mesh(new THREE.SphereGeometry(k?1.3:1.8,10,7), cm); c.position.set(Math.cos(a)*r, 5.2+(k%2)*0.4, Math.sin(a)*r); c.scale.y=0.7; grp.add(c); }
    const rg = new THREE.BufferGeometry(), rp = []; for (let k=0;k<70;k++){ const a=Math.random()*6.28, r=Math.sqrt(Math.random())*h.r*0.8; rp.push(Math.cos(a)*r, Math.random()*5, Math.sin(a)*r); } rg.setAttribute('position', new THREE.Float32BufferAttribute(rp,3));
    const drops = new THREE.Points(rg, new THREE.PointsMaterial({ color:0x8fd3ff, size:0.18 })); grp.add(drops); grp.userData.drops = drops; }
  else { const m=new THREE.Mesh(new THREE.CircleGeometry(1.2,12).rotateX(-Math.PI/2), lam({ color:0x2a2522 })); m.position.y=0.03; grp.add(m); }
  grp.position.set(h.x,0,h.z); scene.add(grp); return grp; }
function buildDecals(){
  if (W3.decals) scene.remove(W3.decals); const grp = new THREE.Group(); W3.decals = grp; W3.decalsFor = G.potholes;
  for (const p of G.potholes){ const sh = new THREE.Shape(); for (let a=0;a<7;a++){ const r=p.r*(0.8+0.25*Math.sin(a*2.3+p.seed*9)), x=Math.cos(a/7*6.28)*r, z=Math.sin(a/7*6.28)*r*0.85; a?sh.lineTo(x,z):sh.moveTo(x,z); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI/2), lam({ color:p.water?0x4a5552:0x34302c, side:THREE.DoubleSide })); m.position.set(p.x,0.02,p.z); grp.add(m);
    const rim = new THREE.Mesh(new THREE.RingGeometry(p.r*0.85,p.r*1.05,12).rotateX(-Math.PI/2), lam({ color:0x6a655c })); rim.position.set(p.x,0.025,p.z); grp.add(rim); }
  for (const p of G.puddles){ const m = new THREE.Mesh(new THREE.CircleGeometry(p.r,24).rotateX(-Math.PI/2), new THREE.MeshPhongMaterial({ color:0x6f8f9f, transparent:true, opacity:0.6, shininess:90, specular:0xffffff })); m.scale.z=0.8; m.position.set(p.x,0.02,p.z); grp.add(m); }
  scene.add(grp); }

export { blobShadow, buildDecals, makeAuto, makeCop, makeCow, makeHazard, makeProp, makeTraffic };
