import { ITEMS, LIVES } from '../game/config.js';
import { isTouch, profile, settings, topOf } from '../game/save.js';
import { scName } from '../maps/maps.js';
import { G } from '../game/state.js';
import { ICON } from '../rendering/sprites.js';
import { rankKarts } from '../game/match.js';

// ---------------- 16. HUD + UI ----------------
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function showScreen(id){ for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id===id); }
function setPlaying(on){ $('hud').style.display = on?'block':'none'; $('ctl').style.display = on?'block':'none'; applyControlLayout(); }
function updateHUD(){
  const P=G.player; if (!P) return; const hp=Math.max(0,Math.round(P.hp));
  $('hpFill').style.width=hp+"%"; $('hpFill').classList.toggle('low',hp<35); $('hpTxt').textContent=hp;
  $('lives').innerHTML = "Lives "+Array.from({length:LIVES},(_,i)=>`<span class="${i<G.lives?'on':''}"></span>`).join('');
  $('kills').textContent = `${P.kills} elimination${P.kills===1?"":"s"}`;
  const b=[]; if (P.boost>0) b.push(`CHAI ${P.boost.toFixed(1)}s`); if (P.shield>0) b.push(`SHIELD ${P.shield.toFixed(1)}s`); if (P.onPuddle) b.push("SLIPPERY"); if (P.skid>0) b.push("SKIDDING");
  $('buffs').innerHTML = b.map(x=>`<span>${x}</span>`).join('');
}
function updateItemUI(){
  const P=G.player; if (!P) return; const it=P.item;
  if (it){ $('fireIcon').src=ICON[it]; $('fireIcon').style.display='block'; $('fireTxt').innerHTML=esc(ITEMS[it].short)+`<small>${isTouch?"TAP!":"SPACE"}</small>`; $('fire').style.background=ITEMS[it].col; $('fire').classList.add('ready'); }
  else { $('fireIcon').style.display='none'; $('fireTxt').innerHTML = P.itemCd>0?"WAIT":"NO ITEM<small>grab a ? box</small>"; $('fire').style.background="#3a3d42"; $('fire').classList.remove('ready'); }
}
function updateBoard(){ $('board').innerHTML = rankKarts().map((k,i)=>`<div class="${k.isPlayer?'me':''} ${k.alive?'':'dead'}"><span>${i+1}</span><span>${esc(k.short)}</span><span>${k.kills}</span></div>`).join(''); }
function addFeed(t){ G.feed.unshift(t); G.feed=G.feed.slice(0,3); $('feed').innerHTML = G.feed.map(esc).join('<br>'); }
let callT=0, lastVoice=0;
function callout(who,text,ms=2200){ const c=$('call'); c.textContent=""; const b=document.createElement('b'); b.textContent=who+": "; c.append(b,document.createTextNode(text)); c.classList.add('show'); clearTimeout(callT); callT=setTimeout(()=>c.classList.remove('show'),ms); }
function voice(k,lines,text){ if (G.time-lastVoice<2.5 && !text) return; lastVoice=G.time; callout(k?k.name:"You", text || lines[Math.floor(Math.random()*lines.length)]); }
let banT=0; function banner(t){ const b=$('banner'); b.textContent=t; b.classList.add('show'); clearTimeout(banT); banT=setTimeout(()=>b.classList.remove('show'),1000); }
function demoPanel(){
  if (!G.demo) return; const P=G.player, S=G.stats;
  const e = profile.escape, et = e.left+e.right+e.straight, sc = topOf(profile.shortcuts), fc = topOf(profile.crates), it = topOf(profile.items);
  const ais = G.karts.filter(k=>k.ai).map(k=>`<span style="color:${k.color}">${esc(k.short)}</span>: ${k.ai.state}${k.ai.mem.has(P)?" (sees you)":""}`).join("<br>");
  $('demoPanel').innerHTML = `<b>AI demo</b> · adaptive AI ${G.adaptive?"ON":"OFF"}<br>
  Prediction: ${G.predicted?`${G.predicted.src} ${Math.round(G.predicted.p*100)}%`:"no one sees you"}<br>
  Fav shortcut: ${sc?esc(scName(sc[0]))+` (${sc[1].toFixed(1)})`:"none yet"}<br>
  Escape habit: ${et>=1?`L ${Math.round(100*e.left/et)}% · R ${Math.round(100*e.right/et)}% · S ${Math.round(100*e.straight/et)}%`:"no data"}<br>
  Fav box: ${fc?`#${fc[0]} (${fc[1].toFixed(1)})`:"none"} · Fav item: ${it?ITEMS[it[0]].short:"none"}<br>
  Aggression: ${profile.total?Math.round(100*profile.near/profile.total):0}% near rivals · rear hits ${Math.round(profile.rear.behind)}<br>
  ${ais}`;
}

// controls layout from settings
function applyControlLayout(){ $('ctl').classList.toggle('lefty', !!settings.lefty); $('ctl').style.setProperty('--js', ({S:"96px",M:"124px",L:"156px"})[settings.joy]); }
function checkRotate(){ const show = isTouch && innerHeight > innerWidth && !G.portraitOk && (G.state==="playing"||G.state==="countdown"); $('rotate').style.display = show ? 'flex' : 'none'; }
$('rotateAnyway').onclick = () => { G.portraitOk = true; checkRotate(); };

export { $, addFeed, applyControlLayout, banner, callout, checkRotate, demoPanel, esc, setPlaying, showScreen, updateBoard, updateHUD, updateItemUI, voice };
