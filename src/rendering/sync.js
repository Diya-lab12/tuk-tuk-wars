import { PERSONAS } from '../game/config.js';
import { profile } from '../game/save.js';
import { G } from '../game/state.js';
import { pathAt } from '../game/streets.js';
import { learner } from '../ai/memory.js';
import { parts, smoke } from './effects.js';
import { DPR, H, THREE, lam, scene } from './renderer.js';
import { KERB, W3 } from './city.js';
import { blobShadow, buildDecals, makeAuto, makeCop, makeCow, makeHazard, makeProp, makeTraffic } from './models.js';

// ---- per-frame sync of game state into the 3D scene ----
function syncPool(list, store2, make, upd){ const seen = new Set();
  for (const o of list){ let m = store2.get(o); if (!m){ m = make(o); store2.set(o,m); } seen.add(o); upd(o,m); }
  for (const [o,m] of store2){ if (!seen.has(o)){ scene.remove(m.grp||m); store2.delete(o); } } }
// (the W3.*Map pools used here are created in city.js, right after W3, so they exist before any module uses them)
function sync3D(){
  const t = G.time;
  syncPool(G.karts, W3.karts, k=>makeAuto(k.sprite&&k.sprite.look||{skin:"classic"}), (k,m)=>{
    const want = JSON.stringify(k.sprite&&k.sprite.look||{skin:"classic"}); if (m.look!==want){ scene.remove(m.grp); const n=makeAuto(JSON.parse(want)); Object.assign(m,n); }
    m.grp.visible = k.alive; if (!k.alive) return;
    if (!k.isPlayer && (!m.ring || m.ring.parent!==m.grp)){ m.ring = new THREE.Mesh(new THREE.RingGeometry(1.5,1.95,28).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color:k.color, transparent:true, opacity:0.85, depthWrite:false })); m.ring.position.y=0.06; m.grp.add(m.ring); }
    const b = k.bounce>0 ? Math.sin(k.bounce/0.5*Math.PI)*0.35 : 0;
    const gy = W3.hAt(k.x,k.z); m.y = (m.y===undefined ? gy : m.y + (gy-m.y)*0.35); m.grp.position.set(k.x, m.y, k.z); m.grp.rotation.y = k.h;
    m.body.position.y = b + Math.abs(Math.sin(t*22+k.x))*0.03*Math.min(1,k.speed/5); m.body.rotation.z = -k.wob*1.6; m.body.rotation.x = b*0.3;
    const s = (1 + (k.hurtT>0 ? k.hurtT : 0)) * (k.giant>0 ? 1.7 : 1); m.body.scale.set(s,s,s);
    m.body.visible = !(k.invuln>0 && Math.floor(t*10)%2);
    m.shield.visible = k.shield>0; m.siren.visible = k.shield>0; if (k.shield>0) m.siren.material.color.setHex(Math.floor(t*8)%2?0xff1744:0x2979ff);
    m.chai.visible = k.boost>0; m.chai.position.set(0, 2.7+Math.abs(Math.sin(t*8))*0.3, 0);
    const st = k.spin>0 || k.skid>0 || k.stun>0; m.stars.forEach((s2,i)=>{ s2.visible=st; const a=t*6+i*2.1; s2.position.set(Math.cos(a)*1.0, 2.3+Math.sin(a*1.3)*0.15, Math.sin(a)*1.0); }); });
  syncPool(G.traffic, W3.trafficMap, makeTraffic, (o,m)=>{ m.position.set(o.x,0,o.z); m.rotation.y = Math.atan2(o.fx||0, o.fz||1); });
  syncPool(G.cows, W3.cowMap, makeCow, (c,m)=>{ m.grp.position.set(c.x,0,c.z); m.grp.rotation.y = c.h; const sit=c.sit>0; m.body.position.y = sit?-0.55:0; m.body.rotation.x = c.mode==="graze" ? 0.25 : 0; m.legs.forEach((l,i)=>{ l.visible=!sit; l.rotation.x = Math.sin(c.walk*7+(i%2)*Math.PI)*0.4; }); });
  syncPool(G.police||[], W3.copMap, makeCop, (p,m)=>{ m.grp.position.set(p.x,KERB*0,p.z); m.arm.rotation.z = 1.2+Math.sin(t*5)*0.9; });
  syncPool(G.props, W3.propMap, makeProp, (p,m)=>{ m.visible = p.down<=0; });
  syncPool(G.crates, W3.crateMap, c=>{ const g=new THREE.Group();
    const b=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.7,1.7), new THREE.MeshStandardMaterial({ map:W3.crateTex, emissiveMap:W3.crateTex, emissive:0xffffff, emissiveIntensity:0.75, roughness:0.4 })); b.position.y=1.6; g.add(b); g.add(blobShadow(2,2));
    if (!W3.beamMat) W3.beamMat = new THREE.MeshBasicMaterial({ color:0xff4fa3, transparent:true, opacity:0.45, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide, fog:false });
    if (!W3.beamGeo) W3.beamGeo = new THREE.CylinderGeometry(0.6,0.95,16,14,1,true).translate(0,8,0);
    if (!W3.haloMat) W3.haloMat = new THREE.MeshBasicMaterial({ color:0xff3d7f, transparent:true, opacity:0.9, depthWrite:false, fog:false });
    const beam = new THREE.Mesh(W3.beamGeo, W3.beamMat); g.add(beam);
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.5,1.9,36).rotateX(-Math.PI/2), W3.haloMat); halo.position.y=0.06; g.add(halo);
    const pulse = new THREE.Mesh(new THREE.RingGeometry(0.9,1.1,36).rotateX(-Math.PI/2), W3.beamMat); pulse.position.y=0.07; g.add(pulse);
    g.position.set(c.x,0,c.z); scene.add(g); return { grp:g, box:b, pulse }; },
    (c,m)=>{ m.grp.visible = c.cd<=0; m.box.position.y = 1.6+Math.sin(t*3+c.idx)*0.3; m.box.rotation.y = t*1.5+c.idx; m.box.rotation.x = Math.sin(t*1.3+c.idx)*0.15;
      const ph = (t*0.9+c.idx*0.37)%1; m.pulse.scale.setScalar(1+ph*2.4); m.grp.position.set(c.x,W3.hAt(c.x,c.z),c.z); if (c.idx===0) W3.beamMat.opacity = 0.38+Math.sin(t*4)*0.12; });
  syncPool(G.hazards, W3.hz, h=>({ grp:makeHazard(h) }), (h,m)=>{ const f = h.life-h.age < 2 ? (h.life-h.age)/2 : 1; m.grp.scale.setScalar(Math.max(0.05,f)); const dr=m.grp.userData.drops; if (dr){ dr.position.y = -((t*9)%5); } });
  syncPool(G.shots, W3.shotMap, s=>{ const mg = s.kind==="mango"; const g=new THREE.Mesh(new THREE.SphereGeometry(mg?0.5:0.45,10,8), mg ? new THREE.MeshBasicMaterial({ color:0xffa000 }) : lam({ color:0x2f8f3a })); if (mg) g.scale.set(0.85,0.85,1.15); scene.add(g); return { grp:g, mg }; },
    (s,m)=>{ if (m.mg){ m.grp.position.set(s.x, 1.1, s.z); m.grp.rotation.y = Math.atan2(s.vx,s.vz); if (Math.random()<0.5) smoke(s.x,s.z,"#ffcc80",0.45); } else m.grp.position.set(s.x, 0.6+Math.abs(Math.sin(s.t*8))*0.7, s.z); });
  syncPool(G.fx, W3.ringMap, f=>{ const g=new THREE.Mesh(new THREE.RingGeometry(0.85,1,32).rotateX(-Math.PI/2), W3.ringMat.clone()); g.material.color.set(f.col||"#fff"); scene.add(g); return { grp:g }; }, (f,m)=>{ const k=Math.max(0,f.t/f.life); m.grp.visible = f.t>=0 && f.kind==="ring"; const r=0.8+k*(f.r||1); m.grp.scale.set(r,1,r); m.grp.position.set(f.x,0.25,f.z); m.grp.material.opacity = 1-k; });
  if (W3.decalsFor !== G.potholes) buildDecals();
  if (W3.dungIM){ const dm = W3.dungIM, m4d = new THREE.Matrix4(), list = G.cowDung||[]; list.forEach((d,i)=>{ m4d.compose(new THREE.Vector3(d.x, W3.hAt(d.x,d.z)+0.04, d.z), new THREE.Quaternion(), new THREE.Vector3(d.r, d.r*0.32, d.r*0.85)); dm.setMatrixAt(i,m4d); }); dm.count = list.length; dm.instanceMatrix.needsUpdate = true; }
  if (W3.metro){ const M = W3.metro, u = (t*11) % (2*M.L), s = u < M.L ? u : 2*M.L-u, [x,z,dx,dz] = pathAt(M.path, Math.max(20, Math.min(M.L-20, s))); M.grp.position.set(x,0,z); M.grp.rotation.y = Math.atan2(dx,dz); }
  // skid marks
  const mi = W3.markIM, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0,1,0), one = new THREE.Vector3(1,1,1); let n=0;
  for (const mk of G.marks){ if (mk.a<0.03 || n>=260) continue; q.setFromAxisAngle(up, mk.h); m4.compose(new THREE.Vector3(mk.x,0.015,mk.z), q, one); mi.setMatrixAt(n++, m4); } mi.count=n; mi.instanceMatrix.needsUpdate=true;
  // particles
  const pa = W3.pts.geometry.attributes, col = new THREE.Color();
  parts.forEach((p,i)=>{ if (p.life<=0){ pa.alpha.array[i]=0; return; } const a=p.life/p.max; pa.position.array[i*3]=p.x; pa.position.array[i*3+1]=p.y+0.3; pa.position.array[i*3+2]=p.z; col.set(p.col); pa.color.array[i*3]=col.r; pa.color.array[i*3+1]=col.g; pa.color.array[i*3+2]=col.b;
    pa.size.array[i] = p.soft ? p.size*(2-a)*2.2 : (p.size*a+0.1)*2; pa.alpha.array[i] = p.soft ? a*0.5 : Math.min(1,a*1.5); });
  for (const k of ["position","color","size","alpha"]) pa[k].needsUpdate = true;
  W3.pts.material.uniforms.scale.value = H*DPR*0.6;
  // signals change colour
  if (W3.signalLights) W3.signalLights.forEach((l,i)=>l.material.color.setHex((G.signal+i)%2 ? 0xd32f2f : 0x2ecc71));
  if (G.demo) syncDemo(); else if (W3.demo) W3.demo.visible=false;
}
// AI demo mode: heat map on the ground, each driver's planned path, predicted spots, interception points
function syncDemo(){
  if (!W3.demo){ W3.demo = new THREE.Group(); scene.add(W3.demo); W3.heatC = document.createElement('canvas'); W3.heatC.width=W3.heatC.height=8; W3.heatT = new THREE.CanvasTexture(W3.heatC); W3.heatT.magFilter=THREE.NearestFilter; W3.heatT.minFilter=THREE.NearestFilter;
    const s = learner.size*8; const hp = new THREE.Mesh(new THREE.PlaneGeometry(s,s).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ map:W3.heatT, transparent:true, depthWrite:false })); const [cx,cz]=learner.zoneCenter(0); hp.position.set(cx-learner.size/2+s/2, 0.35, cz-learner.size/2+s/2); W3.demo.add(hp);
    W3.pathLines = PERSONAS.map(p=>{ const l=new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color:p.color, transparent:true, opacity:0.85, depthTest:false })); W3.demo.add(l); return l; });
    W3.predRings = [0,1,2].map(i=>{ const r=new THREE.Mesh(new THREE.RingGeometry(1.2,1.5,24).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color:0xff1744, transparent:true, opacity:i?0.5:0.95, depthTest:false })); W3.demo.add(r); return r; });
    W3.planMarks = [0,1,2,3,4].map(()=>{ const m=new THREE.Mesh(new THREE.OctahedronGeometry(0.8), new THREE.MeshBasicMaterial({ color:0xffffff })); W3.demo.add(m); return m; }); }
  W3.demo.visible = true;
  const g = W3.heatC.getContext('2d'), mx = Math.max(1, ...profile.heat); g.clearRect(0,0,8,8); for (let i=0;i<64;i++){ const a=profile.heat[i]/mx; if (a<0.05) continue; const [cx,cz]=learner.zoneCenter(i), col=Math.round((cx-learner.zoneCenter(0)[0])/learner.size), row=Math.round((cz-learner.zoneCenter(0)[1])/learner.size); g.fillStyle=`rgba(255,40,90,${a*0.45})`; g.fillRect(col,row,1,1); } W3.heatT.needsUpdate = true;
  G.karts.filter(k=>k.ai).forEach((k,i)=>{ const l=W3.pathLines[i]; if (!l) return; if (!k.alive || !k.ai.path){ l.visible=false; return; } l.visible=true; const pts=[new THREE.Vector3(k.x,0.6,k.z)]; for (let j=k.ai.pi;j<k.ai.path.length;j++) pts.push(new THREE.Vector3(k.ai.path[j].x,0.6,k.ai.path[j].z)); const pa=l.geometry.getAttribute('position'); if (pa && pa.count!==pts.length){ l.geometry.dispose(); l.geometry=new THREE.BufferGeometry(); } l.geometry.setFromPoints(pts); }); // three.js reuses the old buffer, so a shorter path needs a fresh geometry
  W3.predRings.forEach((r,i)=>{ const p = G.predAll && G.predAll[i]; r.visible=!!p; if (p) r.position.set(p.x,0.5,p.z); });
  W3.planMarks.forEach((m,i)=>{ const pl=(G.plans||[])[i]; m.visible=!!pl; if (pl){ m.position.set(pl.x,1.4+Math.sin(G.time*3)*0.2,pl.z); m.material.color.set(pl.by.color); m.rotation.y=G.time*2; } });
}

export { sync3D };
