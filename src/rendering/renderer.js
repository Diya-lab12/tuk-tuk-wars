import { settings } from '../game/save.js';
import { HALF } from '../maps/geometry.js';
import { buildWorld3D } from './city.js';
import { $, checkRotate } from '../ui/hud.js';

// ---------------- 15. RENDERING (three.js 3D, chase camera behind your auto) ----------------
// Game logic stays in metres on the x/z ground plane. three.js uses the same axes (y is up).
let THREE = null, X3 = {}; // X3: three.js add-ons loaded with it (rounded boxes, geometry merging)
const cv = $('c'), ctx = cv.getContext('2d'); // 2D overlay on top: names, health bars, pop texts, arrows
let W=0, H=0, DPR=1, renderer=null, scene=null, camera=null; const setScene = s => (scene = s), setCamera = c => (camera = c);
const cam = { x:0, z:0, yaw:0, mode:"chase", px:0, py:30, pz:30, lx:0, ly:0, lz:0, fov:62 };
const ART = { lots:[], trees:[], poles:[], occ:null };
// smoothness: the 3D view renders at a capped resolution, and drops it further on its own when frames run slow
const PERF = { scale:1, acc:0, n:0, t:0, slow:0 };
const prMax = () => settings.gfx==="high" ? Math.min(devicePixelRatio||1, 1.25) : Math.min(devicePixelRatio||1, 1)*0.8;
function applyPR(){ if (renderer) renderer.setPixelRatio(prMax()*PERF.scale); }
function perfTick(dt){ PERF.acc += dt; PERF.n++; PERF.t += dt; if (PERF.t < 1.5) return; const avg = PERF.acc/PERF.n; PERF.acc=0; PERF.n=0; PERF.t=0;
  if (document.hidden) return;
  if (avg > 0.021 && PERF.scale > 0.55){ PERF.scale = Math.max(0.55, PERF.scale-0.15); applyPR(); PERF.slow++; }
  else if (avg < 0.0135 && PERF.scale < 1){ PERF.scale = Math.min(1, PERF.scale+0.08); applyPR(); } }
function resize(){ DPR = Math.min(devicePixelRatio||1, 1.5); W=innerWidth; H=innerHeight; cv.width=W*DPR; cv.height=H*DPR;
  if (renderer){ applyPR(); renderer.setSize(W,H,false); camera.aspect=W/H; camera.updateProjectionMatrix(); }
  checkRotate(); }
addEventListener('resize', resize);
// one camera: behind and above your auto (the inside and high views were removed)

// ---- small helpers ----
const C3 = hex => new THREE.Color(hex);
function canvasTex(w,h,draw,repeat){ const c=document.createElement('canvas'); c.width=w; c.height=h; const g=c.getContext('2d'); draw(g,w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; if (repeat){ t.wrapS=t.wrapT=THREE.RepeatWrapping; } t.anisotropy=4; return t; }
function hash(n){ const s=Math.sin(n*127.1+311.7)*43758.5453; return s-Math.floor(s); }
// merged geometry builder: quads and boxes with colours and uvs, one draw call per material
class Geo { constructor(){ this.p=[]; this.n=[]; this.uv=[]; this.c=[]; this.i=[]; }
  quad(a,b,c,d,uv,col){ // a,b,c,d: [x,y,z] counter-clockwise seen from the front
    const base=this.p.length/3, ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2], vx=d[0]-a[0], vy=d[1]-a[1], vz=d[2]-a[2];
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const L=Math.hypot(nx,ny,nz)||1; nx/=L; ny/=L; nz/=L;
    for (const q of [a,b,c,d]){ this.p.push(q[0],q[1],q[2]); this.n.push(nx,ny,nz); }
    const U = uv || [0,0,1,0,1,1,0,1]; this.uv.push(...U); const cc = col || [1,1,1]; for (let k=0;k<4;k++) this.c.push(cc[0],cc[1],cc[2]);
    this.i.push(base,base+1,base+2, base,base+2,base+3); }
  // vertical wall between two ground points, bottom y0 to top y1, outward side to the right of a->b
  wall(ax,az,bx,bz,y0,y1,u0,u1,v0,v1,col){ this.quad([ax,y0,az],[bx,y0,bz],[bx,y1,bz],[ax,y1,az],[u0,v0,u1,v0,u1,v1,u0,v1],col); }
  // oriented box: centre x,z, base y, size along (w), across (d), height h, heading ang (radians, 2D canvas rotate convention)
  box(cx,cz,y,w,d,h,ang,col,topUV){ const ca=Math.cos(ang), sa=Math.sin(ang), P=(lx,lz)=>[cx+lx*ca-lz*sa, cz+lx*sa+lz*ca];
    const c=[P(-w/2,-d/2),P(w/2,-d/2),P(w/2,d/2),P(-w/2,d/2)];
    for (let k=0;k<4;k++){ const a=c[k], b=c[(k+1)%4]; this.wall(b[0],b[1],a[0],a[1],y,y+h,0,1,0,1,col); }
    const t = topUV ? c.map(q=>[(q[0]+HALF)/(2*HALF), 1-(q[1]+HALF)/(2*HALF)]).flat() : null;
    this.quad([c[0][0],y+h,c[0][1]],[c[3][0],y+h,c[3][1]],[c[2][0],y+h,c[2][1]],[c[1][0],y+h,c[1][1]], t?[t[0],t[1],t[6],t[7],t[4],t[5],t[2],t[3]]:null, col); }
  mesh(mat){ const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2)); g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3)); g.setIndex(this.i); const m=new THREE.Mesh(g,mat); m.matrixAutoUpdate=false; return m; }
}
const rgb = hex => { const c=new THREE.Color(hex); return [c.r,c.g,c.b]; };
// physically based materials: matte by default; pass roughness / metalness for paint, glass, chrome
const lam = o => new THREE.MeshStandardMaterial({ roughness:0.88, metalness:0, ...o });
const HQ = () => settings.gfx==="high";
// sun shadows: every solid mesh casts and receives them (drawn only on High graphics);
// see-through and glowing things are skipped, and flat ground marked noCast only receives
function shade(obj){ obj.traverse(o=>{ if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material];
  if (ms.some(m=>m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial)) return; o.castShadow = !o.userData.noCast; o.receiveShadow = true; }); return obj; }
// grey noise for bump maps (asphalt grain, plaster, leaves); not colour, so no sRGB
function noiseTex(size, draw, rep){ const c=document.createElement('canvas'); c.width=c.height=size; const g=c.getContext('2d'); draw(g,size); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.NoColorSpace; t.wrapS=t.wrapT=THREE.RepeatWrapping; if (rep) t.repeat.set(rep,rep); t.anisotropy=4; return t; }
// switching graphics quality turns shadows on or off without rebuilding the city
function applyGfx(){ if (!renderer) return; renderer.shadowMap.enabled = HQ(); if (scene) scene.traverse(o=>{ if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); applyPR(); }

async function init3D(){
  const [three, rbox, utils] = await Promise.all([import('three'), import('three/examples/jsm/geometries/RoundedBoxGeometry.js'), import('three/examples/jsm/utils/BufferGeometryUtils.js')]);
  THREE = three; X3 = { RoundedBox: rbox.RoundedBoxGeometry, merge: utils.mergeGeometries };
  renderer = new THREE.WebGLRenderer({ canvas:$('gl'), antialias: settings.gfx==="high" && (devicePixelRatio||1) < 1.8, powerPreference:"high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; // filmic contrast and soft highlights
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.enabled = HQ();
  buildWorld3D(); resize();
}

export { ART, DPR, Geo, H, HQ, THREE, W, X3, applyGfx, cam, camera, canvasTex, ctx, hash, init3D, lam, noiseTex, perfTick, renderer, resize, rgb, scene, setCamera, setScene, shade };
