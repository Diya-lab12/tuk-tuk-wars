import { prog } from './save.js';
import { tileAt } from '../maps/geometry.js';
import { LEVEL_MAP } from '../maps/maps.js';
import { grid, pillars, solidTile } from '../maps/navigation.js';
import { G, input } from './state.js';
import { mapCanvas, roofCanvas } from '../rendering/map-art.js';
import { autoSprite, drawIcons } from '../rendering/sprites.js';
import { Kart } from '../physics/vehicle.js';
import { loadMap } from './match.js';
import { THREE, cam, camera, init3D, renderer, resize, scene, setCamMode } from '../rendering/renderer.js';
import { W3 } from '../rendering/city.js';
import { $ } from '../ui/hud.js';
import { frame, update } from './loop.js';
import { toMenu } from '../ui/menus.js';

// ---------------- 20. BOOT ----------------
async function boot(){
  try { await Promise.race([Promise.all([document.fonts.load('700 40px "Noto Sans Kannada"',"ಸಿಲ್ಕ್"), document.fonts.load('800 40px "Baloo 2"')]), new Promise(r=>setTimeout(r,2500))]); } catch(e){}
  drawIcons(); resize();
  loadMap(LEVEL_MAP[prog.level-1]);
  try { await init3D(); } catch(e){ $('loading').textContent = 'Could not load the 3D engine. Check your internet and reload.'; console.error(e); return; }
  const P = new Kart({ isPlayer:true, name:"You", short:"You", color:"#F5C542", x:0, z:20 }); P.sprite = autoSprite(prog.skin, prog.garland); G.karts=[P]; G.player=P;
  setCamMode(cam.mode);
  $('loading').remove(); toMenu(); requestAnimationFrame(frame);
}
window.__maps = ()=>[mapCanvas, roofCanvas]; window.__tileAt=tileAt; window.__solid=solidTile; window.__pillars=()=>pillars; window.__gridinfo = ()=>grid;
boot(); window.__setLevel = l=>{ prog.level=l+1; };
window.__G = G; window.__3 = ()=>({ camera, scene, renderer, THREE, cam }); window.__loadMap = loadMap; window.__stalls = ()=>W3.stalls; window.__input = input; window.__step = (n,fn)=>{ for (let i=0;i<n && G.state==="playing";i++){ fn&&fn(); update(1/30); } };
