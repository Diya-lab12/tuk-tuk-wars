import { ITEMS, LIVES } from '../game/config.js';
import { isTouch, profile, settings, topOf } from '../game/save.js';
import { scName } from '../maps/maps.js';
import { G } from '../game/state.js';
import { ICON } from '../rendering/sprites.js';
import { rankKarts } from '../game/match.js';
import { talkLog } from '../audio/talk.js';

// ---------------- 16. HUD + UI ----------------
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function showScreen(id){ for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id===id); }
function setPlaying(on){ $('hud').style.display = on?'block':'none'; $('ctl').style.display = on?'block':'none'; applyControlLayout(); }
function updateHUD(){
  const P=G.player; if (!P) return; const hp=Math.max(0,Math.round(P.hp));
  $('hpFill').style.width=hp+"%"; $('hpFill').classList.toggle('low',hp<35); $('hpTxt').textContent=hp;
  $('lives').innerHTML = "Lives "+Array.from({length:LIVES},(_,i)=>`<span class="${i<G.lives?'on':''}"></span>`).join('');
  const kEl=$('kills'); if (kEl.dataset.n!==String(P.kills)){ kEl.dataset.n=P.kills; kEl.innerHTML = `<i>💥</i><b>${P.kills}</b><span>KO${P.kills===1?"":"s"}</span>`; pop(kEl); }
  const b=[]; if (P.boost>0) b.push(`CHAI ${P.boost.toFixed(1)}s`); if (P.shield>0) b.push(`SHIELD ${P.shield.toFixed(1)}s`); if (P.onPuddle) b.push("SLIPPERY"); if (P.skid>0) b.push("SKIDDING");
  $('buffs').innerHTML = b.map(x=>`<span>${x}</span>`).join('');
}
function updateItemUI(){
  const P=G.player; if (!P) return; const it=P.item;
  const was = $('fire').classList.contains('ready');
  if (it){ $('fireIcon').src=ICON[it]; $('fireIcon').style.display='block'; $('fireTxt').innerHTML=esc(ITEMS[it].short); $('useTip').textContent = isTouch ? "TAP TO USE" : "SPACE TO USE"; $('fire').style.setProperty('--ic', ITEMS[it].col); $('fire').classList.add('ready'); if (!was) pop($('fire')); }
  else { $('fireIcon').style.display='none'; $('fireTxt').innerHTML = P.itemCd>0?"WAIT":`<b class="q">?</b>`; $('useTip').textContent = P.itemCd>0 ? "" : "GRAB A ? BOX"; $('fire').style.removeProperty('--ic'); $('fire').classList.remove('ready'); }
}
function updateBoard(){ $('board').innerHTML = rankKarts().map((k,i)=>`<div class="${k.isPlayer?'me':''} ${k.alive?'':'dead'}"><span>${i+1}</span><span>${esc(k.short)}</span><span>${k.kills}</span></div>`).join(''); }
function addFeed(t){ G.feed.unshift(t); G.feed=G.feed.slice(0,3); $('feed').innerHTML = G.feed.map(esc).join('<br>'); }
let callT=0, lastVoice=0;
function callout(who,text,ms=2200){ const c=$('call'); c.textContent=""; const b=document.createElement('b'); b.textContent=who+": "; c.append(b,document.createTextNode(text)); c.classList.add('show'); clearTimeout(callT); callT=setTimeout(()=>c.classList.remove('show'),ms); }
function voice(k,lines,text){ if (G.time-lastVoice<2.5 && !text) return; lastVoice=G.time; callout(k?k.name:"You", text || lines[Math.floor(Math.random()*lines.length)]); }
// restart a CSS animation on an element (pop, bump)
function pop(el, cls='pop'){ el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
let banT=0; function banner(t, sub){ const b=$('banner'); b.innerHTML = `<b>${esc(t)}</b>${sub?`<small>${esc(sub)}</small>`:""}`; b.classList.add('show'); pop(b); clearTimeout(banT); banT=setTimeout(()=>b.classList.remove('show'),1300); }
function pickFlash(){ pop($('pickflash'), 'go'); }
let hintT=0; function hint(text, ms=4000){ const h=$('hint'); h.textContent=text; h.classList.add('show'); pop(h); clearTimeout(hintT); hintT=setTimeout(()=>h.classList.remove('show'), ms); }
let goalT=0; function showGoal(){ const g=$('goal'); g.classList.add('show'); pop(g); clearTimeout(goalT); goalT=setTimeout(()=>g.classList.remove('show'), 3800); }
function demoPanel(){
  if (!G.demo) return; const P=G.player, S=G.stats;
  const e = profile.escape, et = e.left+e.right+e.straight, sc = topOf(profile.shortcuts), fc = topOf(profile.crates), it = topOf(profile.items);
  // each rival's current decision and the real variables behind it (from the utility scoring in src/ai/drivers.js)
  const ais = G.karts.filter(k=>k.ai).map(k=>`<span style="color:${k.color}">${esc(k.short)}</span>: <b>${k.ai.state}</b>${k.ai.role?` [role: ${k.ai.role.kind}]`:""}${k.ai.mem.has(P)?" (sees you)":""}<br><small>${esc(k.ai.why||"")}</small>`).join("<br>");
  $('demoPanel').innerHTML = `<b>AI demo</b> · ${esc(G.lv.name)} (Level ${G.lv.id}) · adaptive AI ${G.adaptive?"ON":"OFF"}<br>
  ${G.tactic && G.tactic.mode!=="normal" ? `Tactic: <b>${G.tactic.mode}</b>: ${esc(G.tactic.why)}<br>` : ""}
  Plans: ${(G.plans||[]).map(p=>esc(p.label)+" by "+esc(p.by.short)).join(", ") || "none"}<br>
  Prediction: ${G.predicted?`${G.predicted.src} ${Math.round(G.predicted.p*100)}%`:"no one sees you"}<br>
  Fav shortcut: ${sc?esc(scName(sc[0]))+` (${sc[1].toFixed(1)})`:"none yet"}<br>
  Escape habit: ${et>=1?`L ${Math.round(100*e.left/et)}% · R ${Math.round(100*e.right/et)}% · S ${Math.round(100*e.straight/et)}%`:"no data"}<br>
  Fav box: ${fc?`#${fc[0]} (${fc[1].toFixed(1)})`:"none"} · Fav item: ${it?ITEMS[it[0]].short:"none"}<br>
  Aggression: ${profile.total?Math.round(100*profile.near/profile.total):0}% near rivals · rear hits ${Math.round(profile.rear.behind)}<br>
  ${ais}${talkLog.length ? `<br><b>Talking</b> (newest first):<br>${talkLog.slice(-3).reverse().map(l=>`<span style="color:${l.color||"#fff"}">${esc(l.who)}</span>: "${esc(l.text)}"<br><small>${esc(l.src)} · ${esc(l.audio)} · because ${esc(l.why||l.event)}</small>`).join("<br>")}` : ""}`;
}

// controls layout from settings
function applyControlLayout(){ $('ctl').classList.toggle('lefty', !!settings.lefty); $('ctl').style.setProperty('--js', ({S:"96px",M:"124px",L:"156px"})[settings.joy]); }
function checkRotate(){ const show = isTouch && innerHeight > innerWidth && !G.portraitOk && (G.state==="playing"||G.state==="countdown"); $('rotate').style.display = show ? 'flex' : 'none'; }
$('rotateAnyway').onclick = () => { G.portraitOk = true; checkRotate(); };

export { $, addFeed, applyControlLayout, banner, callout, checkRotate, demoPanel, esc, hint, pickFlash, pop, setPlaying, showGoal, showScreen, updateBoard, updateHUD, updateItemUI, voice };
