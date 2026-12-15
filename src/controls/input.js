import { isTouch } from '../game/save.js';
import { audio } from '../audio/audio.js';
import { G, input } from '../game/state.js';
import { toggleCam } from '../rendering/renderer.js';
import { $ } from '../ui/hud.js';
import { pause, resume } from '../game/loop.js';
import { closeWish, openWish, submitWish } from '../ai/ai-layer.js';

// ---------------- 17. INPUT ----------------
addEventListener('keydown', e=>{ if (e.target && e.target.tagName==="INPUT"){ if (e.code==="Enter") submitWish(); if (e.code==="Escape") closeWish(); return; } input.keys[e.code]=true; if (e.code==="KeyE" && !e.repeat) openWish(); if (["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)) e.preventDefault();
  if (G.state==="playing"){ if (e.code==="Space"&&!e.repeat) input.fire=true; if (e.code==="KeyH"&&!e.repeat) input.horn=true; if (e.code==="KeyC"&&!e.repeat) toggleCam(); if (e.code==="KeyP"||e.code==="Escape") pause(); }
  else if (G.state==="paused" && (e.code==="KeyP"||e.code==="Escape")) resume(); });
addEventListener('keyup', e=>{ input.keys[e.code]=false; });
addEventListener('blur', ()=>{ input.keys={}; if (G.state==="playing") pause(); });
document.addEventListener('visibilitychange', ()=>{ if (document.hidden && G.state==="playing") pause(); });
const joy=$('joy'), base=$('knobBase'), knob=$('knob'); let joyId=null, jx0=0, jy0=0;
joy.addEventListener('pointerdown', e=>{ joyId=e.pointerId; joy.setPointerCapture(e.pointerId); const r=joy.getBoundingClientRect(), js=base.offsetWidth||124; jx0=e.clientX; jy0=e.clientY; base.style.display='block'; base.style.left=(jx0-r.left-js/2)+'px'; base.style.top=(jy0-r.top-js/2)+'px'; $('joyHint').style.display='none'; moveJoy(e); audio(); });
joy.addEventListener('pointermove', e=>{ if (e.pointerId===joyId) moveJoy(e); });
const endJoy = e=>{ if (e.pointerId!==joyId) return; joyId=null; input.jx=input.jy=0; input.joyOn=false; base.style.display='none'; knob.style.transform=''; };
joy.addEventListener('pointerup', endJoy); joy.addEventListener('pointercancel', endJoy);
function moveJoy(e){ const m=(base.offsetWidth||124)*0.42; let dx=e.clientX-jx0, dy=e.clientY-jy0; const d=Math.hypot(dx,dy); if (d>m){ dx=dx/d*m; dy=dy/d*m; } knob.style.transform=`translate(${dx}px,${dy}px)`; input.jx=dx/m; input.jy=dy/m; input.joyOn=true; }
const holdPad = (id,key) => { const el=$(id), on=e=>{ e.preventDefault(); input[key]=true; el.classList.add('on'); audio(); }, off=()=>{ input[key]=false; el.classList.remove('on'); }; el.addEventListener('pointerdown',on); el.addEventListener('pointerup',off); el.addEventListener('pointercancel',off); el.addEventListener('pointerleave',off); };
holdPad('drift','drift'); if (!isTouch) $('drift').innerHTML='DRIFT<br><span style="font-size:10px;opacity:.8">SHIFT</span>';
$('fire').addEventListener('pointerdown', e=>{ e.preventDefault(); input.fire=true; });
$('camBtn').addEventListener('click', e=>{ e.preventDefault(); toggleCam(); });
// chase camera: steering is relative to your auto. Left/right steer, up = go, down = brake/reverse.
function playerControl(P){
  const k = input.keys; const drift = !!(k.ShiftLeft||k.ShiftRight||input.drift);
  const ks = (k.KeyD||k.ArrowRight?1:0)-(k.KeyA||k.ArrowLeft?1:0), kt = (k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0);
  if (ks||kt) return { throttle:kt, steer:ks, drift };
  if (input.joyOn){ const jx = Math.abs(input.jx)<0.12 ? 0 : input.jx, jy = input.jy;
    const steer = Math.max(-1,Math.min(1, Math.sign(jx)*Math.pow(Math.abs(jx),1.3)*1.25));
    const throttle = jy > 0.5 ? -1 : Math.min(1, 0.7 + Math.max(0,-jy)*0.6); // touching the stick drives forward
    return { throttle, steer, drift }; }
  return { throttle:0, steer:0, drift };
}

export { playerControl };
