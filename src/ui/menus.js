import { ACH, GARLANDS, HORNS, ITEMS, ITEM_KEYS, LEVELS, NEED_RANK, PERSONAS, SKINS, SLOGANS } from '../game/config.js';
import { cleanName, exportAllData, isTouch, player, playerName, setPlayerName, matchLog, profile, prog, resetAllMemory, saveProfile, saveProg, saveSettings, settings } from '../game/save.js';
import { aiStatus } from '../ai/llm-client.js';
import { SFX, applyVolumes, audio } from '../audio/audio.js';
import { LEVEL_MAP, MAPS, scName } from '../maps/maps.js';
import { G } from '../game/state.js';
import { ICON, autoSprite } from '../rendering/sprites.js';
import { learner } from '../ai/memory.js';
import { newMatch } from '../game/match.js';
import { endTutorial, finishTutorial, startTutorial } from '../game/tutorial.js';
import { describeMemory } from '../game/analysis.js';
import { applyGfx, resize } from '../rendering/renderer.js';
import { $, applyControlLayout, checkRotate, esc, setPlaying, showScreen } from './hud.js';
import { pause, resume } from '../game/loop.js';
import { closeWish, openWish, submitWish } from '../ai/ai-layer.js';
import { talkLog, talkStop } from '../audio/talk.js';
import { playSample, voiceStatus } from '../audio/voice.js';
import { DRIVERS, LINES, RJ_LINES } from '../audio/lines.js';

// ---------------- 19. MENUS ----------------
function toMenu(){ if (G.tut) endTutorial(); talkStop(); G.state="menu"; setPlaying(false); $('demoPanel').style.display='none';
  if (!nameAsked){ askName(); return; } // every time the game opens: the name comes first, before anything else
  $('menuInfo').innerHTML = `<span>Hi, ${esc(playerName())}</span> <span class="coins">${prog.coins} coins</span> <span>${esc(SKINS.find(s=>s.key===prog.skin).name)}</span>`; renderLevelCards(); showScreen('sMenu'); checkRotate(); }
// level select on the title screen: one card per level with its area, difficulty, what it takes to win, best stars and lock
function renderLevelCards(){
  const stars = prog.stars || {};
  $('levelCards').innerHTML = LEVELS.map(L=>{ const m=MAPS[LEVEL_MAP[L.id-1]], locked=L.id>prog.unlocked, n=stars[L.id]||0, sel=prog.level===L.id;
    return `<button class="lvl ${sel?'sel':''} ${locked?'locked':''}" data-l="${L.id}" role="radio" aria-checked="${sel}" ${locked?'aria-disabled="true"':''}>
      <span class="lnum">Level ${L.id}</span><b>${esc(m.name)}</b><span class="ldiff d${L.id}">${esc(L.sub)}</span>
      ${locked ? `<span class="lock">🔒 Win level ${L.id-1} to unlock</span>` : `<span class="lstars" aria-label="${n} of 3 stars">${"★".repeat(n)}<i>${"★".repeat(3-n)}</i></span><span class="lwin">Win: ${NEED_RANK[L.id-1]===1 ? "first place" : `top ${NEED_RANK[L.id-1]}`} with a knockout</span>`}</button>`; }).join('');
  for (const b of $('levelCards').querySelectorAll('.lvl')) b.onclick=()=>{ const id=+b.dataset.l; if (id>prog.unlocked){ b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; } prog.level=id; saveProg(); renderLevelCards(); };
}

function renderGarage(){
  $('garCoins').textContent = `· ${prog.coins} coins`;
  $('skinList').innerHTML = SKINS.map(s=>{ const own=prog.owned.includes(s.key); return `<button class="choice ${prog.skin===s.key?'sel':''} ${own||prog.coins>=s.cost?'':'locked'}" data-k="${s.key}"><canvas width="44" height="64" data-skin="${s.key}"></canvas><b>${s.name}</b>${own?"Owned":`<span class="coins">${s.cost} coins</span>`}</button>`; }).join('');
  for (const c of $('skinList').querySelectorAll('canvas')){ const sp=autoSprite(c.dataset.skin, prog.garland); const g=c.getContext('2d'); g.drawImage(sp,0,0,44,64); }
  $('sloganList').innerHTML = SLOGANS.map((s,i)=>`<button class="choice ${prog.slogan===i?'sel':''}" data-i="${i}"><b>${esc(s)}</b></button>`).join('');
  $('hornList').innerHTML = HORNS.map(h=>`<button class="choice ${prog.horn===h.key?'sel':''}" data-k="${h.key}"><b>${h.name}</b>Tap to hear</button>`).join('');
  $('garlandList').innerHTML = GARLANDS.map(h=>`<button class="choice ${prog.garland===h.key?'sel':''}" data-k="${h.key}"><b>${h.name}</b></button>`).join('');
  for (const b of $('skinList').querySelectorAll('.choice')) b.onclick=()=>{ const s=SKINS.find(x=>x.key===b.dataset.k); if (!prog.owned.includes(s.key)){ if (prog.coins<s.cost) return; prog.coins-=s.cost; prog.owned.push(s.key); } prog.skin=s.key; saveProg(); renderGarage(); };
  for (const b of $('sloganList').querySelectorAll('.choice')) b.onclick=()=>{ prog.slogan=+b.dataset.i; saveProg(); renderGarage(); };
  for (const b of $('hornList').querySelectorAll('.choice')) b.onclick=()=>{ prog.horn=b.dataset.k; saveProg(); audio(); SFX.horn(prog.horn); renderGarage(); };
  for (const b of $('garlandList').querySelectorAll('.choice')) b.onclick=()=>{ prog.garland=b.dataset.k; saveProg(); renderGarage(); };
}
// quick start: one short card before a player's first match (then never again), and the first page of How to play
function openQuick(next){
  $('qItems').innerHTML = ITEM_KEYS.map(k=>`<div class="qitem"><img src="${ICON[k]}" alt=""><span><b>${ITEMS[k].name}</b>${ITEMS[k].tip}</span></div>`).join('');
  $('qUse').textContent = isTouch ? "tap the big button" : "press Space";
  $('qCtrlIc').textContent = isTouch ? "👆" : "⌨️";
  $('qCtrl').innerHTML = isTouch ? "<b>Drive:</b> hold the left side of the screen and slide left or right to steer. <b>DRIFT</b> for tight turns." : "<b>Drive:</b> W or ↑ to go, A/D or ←/→ to steer, S to brake. <b>Shift</b> drifts.";
  $('qGo').textContent = next ? "Let's go!" : "Got it";
  $('qGo').onclick = () => next ? next() : toMenu();
  prog.quickSeen = true; saveProg();
  showScreen('sQuick'); $('qGo').focus();
}
const playFirst = () => prog.tutorialDone ? newMatch(false) : startTutorial(); // first Play: the 10-second tutorial
function renderHow(){
  $('howItems').innerHTML = ITEM_KEYS.map(k=>`<div class="item"><img src="${ICON[k]}" alt=""><span><b>${ITEMS[k].name}</b><br>${ITEMS[k].desc}</span></div>`).join('');
  $('howAi').innerHTML = PERSONAS.map(p=>`<li><b style="color:${p.color}">${p.name}:</b> ${p.desc}</li>`).join('');
}
function renderSettings(){
  for (const [id,key] of [["vMaster","master"],["vMusic","music"],["vAmb","amb"],["vSfx","sfx"],["vVoice","voices"],["vRj","rj"]]){ const el=$(id); el.value=settings[key]; $(id+"T").textContent=settings[key]; el.oninput=()=>{ settings[key]=+el.value; $(id+"T").textContent=el.value; audio(); applyVolumes(); saveSettings(); }; }
  $('subList').innerHTML = `<button class="choice ${settings.subs?'sel':''}" id="subTog"><b>${settings.subs?"On":"Off"}</b>Speech bubbles over the autos show what each driver says</button>`;
  $('subTog').onclick=()=>{ settings.subs=!settings.subs; saveSettings(); renderSettings(); };
  renderVoiceLab(); renderData();
  $('ctlList').innerHTML = [["S","Small joystick"],["M","Medium joystick"],["L","Large joystick"]].map(([k,n])=>`<button class="choice ${settings.joy===k?'sel':''}" data-j="${k}"><b>${n}</b></button>`).join('') + `<button class="choice ${settings.lefty?'sel':''}" data-l="1"><b>Left-handed</b>${settings.lefty?"On: joystick right, buttons left":"Off"}</button>`;
  for (const b of $('ctlList').querySelectorAll('.choice')) b.onclick=()=>{ if (b.dataset.j) settings.joy=b.dataset.j; else settings.lefty=!settings.lefty; saveSettings(); applyControlLayout(); renderSettings(); };
  $('gfxList').innerHTML = [["high","High","Real shadows, sharper, more particles"],["low","Low","No shadows. Faster on older phones"]].map(([k,n,d])=>`<button class="choice ${settings.gfx===k?'sel':''}" data-k="${k}"><b>${n}</b>${d}</button>`).join('');
  for (const b of $('gfxList').querySelectorAll('.choice')) b.onclick=()=>{ settings.gfx=b.dataset.k; saveSettings(); resize(); applyGfx(); renderSettings(); };
  $('devList').innerHTML = `<button class="choice ${settings.dev?'sel':''}" id="devTog"><b>${settings.dev?"On":"Off"}</b>Shows the AI status here and the AI coach's retrieval steps on the results screen</button>`;
  $('devTog').onclick=()=>{ settings.dev=!settings.dev; saveSettings(); renderSettings(); };
  const t = v => v ? new Date(v).toLocaleTimeString() : "never", S = aiStatus, V = voiceStatus;
  $('aiStatusBox').style.display = settings.dev ? 'block' : 'none';
  $('aiStatusBox').innerHTML = `<b>Live AI:</b> ${S.enabled ? "available" : "off, fallback mode active"}<br><b>Model:</b> ${esc(S.model || "unknown")}${S.modelFast && S.modelFast!==S.model ? ` (fast tasks: ${esc(S.modelFast)})` : ""}<br>
    <b>Last successful call:</b> ${t(S.lastOk)}${S.lastMs!=null?` · ${S.lastMs} ms`:""}<br><b>Last error:</b> ${esc(S.lastError || "none")}${S.lastErrorAt?` at ${t(S.lastErrorAt)}`:""}<br>
    <b>Answers this session (live / fallback):</b> RJ ${S.live.rj}/${S.fallback.rj} · Wish ${S.live.wish}/${S.fallback.wish} · Coach ${S.live.coach}/${S.fallback.coach}<br>
    <b>Match history for the coach:</b> ${matchLog.length} match${matchLog.length===1?"":"es"} stored<br>
    <b>Driver lines written live by the AI:</b> ${S.live.line||0} · live attempts that fell back to the library: ${S.fallback.line||0}<br>
    <b>Voices:</b> ${V.enabled ? `live voice on (${esc(V.provider)}, ${esc(V.model||"")})` : "no live voice (no SARVAM_API_KEY on the server)"} · recorded clips: ${V.library}${V.libraryModel?` (${esc(V.libraryModel)})`:""}<br>
    <b>Lines played this session:</b> recorded clip ${V.played.clip} · live voice ${V.played.live} · text only ${V.played.text} · live voice calls ${V.liveCalls}${V.lastMs!=null?` (last ${V.lastMs} ms)`:""}<br>
    <b>Last voice error:</b> ${esc(V.lastError || "none")}${V.lastErrorAt?` at ${t(V.lastErrorAt)}`:""}
    ${talkLog.length ? `<table class="ranks"><tr><td><b>time</b></td><td><b>driver</b></td><td><b>line</b></td><td><b>source</b></td><td><b>triggered by</b></td></tr>${talkLog.slice().reverse().map(l=>`<tr><td>${l.t}</td><td>${esc(l.who)}</td><td>${esc(l.text)}</td><td>${esc(l.src)} · ${esc(l.audio)}${l.ms!=null?` · ${l.ms} ms`:""}</td><td>${esc(l.why||l.event)}</td></tr>`).join("")}</table>` : ""}`;
  const m = describeMemory(); $('memInfo').textContent = profile.matches ? `The AI has watched ${Math.round(profile.matches)} match${profile.matches>=2?"es":""}.${m?" It remembers "+m+".":""}` : "The AI hasn't watched you play yet.";
}
// one sample line per driver, to hear the voices (and check the Kannada) before playing
const SAMPLES = { ravi: LINES.ravi.chase[0], manju: LINES.manju.start[0], shivu: LINES.shivu.predict[0], thimma: LINES.thimma.hurt[0], chandra: LINES.chandra.item[0], rj: RJ_LINES.start[0] };
function renderVoiceLab(){
  const V = voiceStatus;
  $('voiceInfo').textContent = V.library ? `${V.library} recorded lines. Tap a driver to hear them.` : V.enabled ? "Voices are generated live (Sarvam AI). Tap a driver to hear them." : "No voices yet: the drivers talk in speech bubbles. Tap to read their lines.";
  $('voiceLab').innerHTML = Object.entries(SAMPLES).map(([v, l]) => `<button class="choice" data-v="${v}"><b>${esc(v==="rj" ? "RJ Anna" : DRIVERS[v].name)}</b>${esc(l.text)}<small></small></button>`).join('');
  for (const b of $('voiceLab').querySelectorAll('.choice')) b.onclick = async () => { audio(); const sm = b.querySelector('small'); sm.textContent = "loading...";
    const how = await playSample(b.dataset.v, SAMPLES[b.dataset.v]);
    sm.textContent = how === 'clip' ? "recorded clip" : how === 'sample' ? "voice sample" : how === 'live' ? "live voice (Sarvam AI)" : "no voice available, text only"; };
}
function renderRecords(){
  const r=prog.records; $('recTable').innerHTML = r.length ? `<tr><td>#</td><td>KOs</td><td>Dmg</td><td>Place</td><td>Level</td></tr>`+r.map((x,i)=>`<tr><td>${i+1}</td><td>${x.kills}</td><td>${x.dmg}</td><td>#${x.place}</td><td>${LEVELS[x.level-1].name}</td></tr>`).join('') : `<tr><td>No matches yet.</td></tr>`;
  $('achList').innerHTML = ACH.map(a=>`<div class="${prog.ach[a.key]?'got':''}"><b>${a.name}</b><br>${a.desc}${a.goal?` (${Math.min(a.goal,Math.round(prog.counters[a.stat]||0))}/${a.goal})`:""}</div>`).join('');
}
function renderDemo(){
  $('demoOpts').innerHTML = `<button class="choice ${G.adaptive?'sel':''}" data-a="1"><b>Adaptive AI</b>Uses your saved habits</button><button class="choice ${!G.adaptive?'sel':''}" data-a="0"><b>Non-adaptive AI</b>Same AI, ignores your habits (for comparison)</button>`;
  for (const b of $('demoOpts').querySelectorAll('.choice')) b.onclick=()=>{ G.adaptive = b.dataset.a==="1"; renderDemo(); };
  const e=profile.escape, et=e.left+e.right+e.straight, h=profile.history;
  const sc = Object.entries(profile.shortcuts).filter(([,v])=>v>0.3).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${scName(k)} ${v.toFixed(1)}`).join(", ");
  $('demoMem').innerHTML = `<b>What the AI remembers right now</b> (older matches count less)<br>
  Matches watched: ${Math.round(profile.matches)}<br>Shortcut use: ${sc||"none yet"}<br>
  Escape after hits: ${et>=1?`left ${Math.round(100*e.left/et)}%, right ${Math.round(100*e.right/et)}%, straight ${Math.round(100*e.straight/et)}%`:"no data"}<br>
  Driving style: ${profile.total?`${Math.round(100*profile.near/profile.total)}% of the time near rivals${learner.defensive()?" (defensive, so they pressure you)":""}`:"no data"}<br>
  Traps: ${learner.dungUser()?"you drop a lot, so they keep their distance behind you":"normal"} · Rear attacks: ${learner.rearAttacker()?"frequent, so they weave":"normal"}<br>
  ${h.length?`Recent matches (KOs / times caught at shortcut / box-ins): ${h.map(x=>`${x.kills}/${x.intercepts}/${x.boxIns}${x.adaptive?"":"*"}`).join(" · ")}${h.some(x=>!x.adaptive)?" (* non-adaptive)":""}`:""}`;
}
$('mPlay').onclick=playFirst;
$('mGarage').onclick=()=>{ renderGarage(); G.state="garage"; showScreen('sGarage'); }; $('garageDone').onclick=toMenu;
$('mHow').onclick=startTutorial; $('mGuide').onclick=()=>openQuick(null); $('qTut').onclick=startTutorial; $('tutSkip').onclick=finishTutorial; $('qMore').onclick=()=>{ renderHow(); showScreen('sHow'); }; $('howBack').onclick=toMenu; $('mAI').onclick=()=>showScreen('sAI'); $('aiBack').onclick=toMenu;
$('wishBtn').addEventListener('pointerdown', e=>{ e.preventDefault(); openWish(); }); $('wishGo').onclick=submitWish; $('wishCancel').onclick=closeWish;
let setReturn='menu';
$('mSettings').onclick=()=>{ setReturn='menu'; renderSettings(); showScreen('sSettings'); };
$('setBack').onclick=()=>{ if (setReturn==='pause') showScreen('sPause'); else toMenu(); };
// ---- the player's name: asked on first open, changeable in Settings ----
let nameReturn = null, nameAsked = false;
function askName(back){ nameReturn = back || null; $('nameIn').value = player.name; $('nameErr').textContent = '';
  $('nameTitle').textContent = player.name ? `Welcome back, ${player.name}` : 'Welcome to Tuk Tuk Wars';
  $('nameAsk').textContent = player.name ? 'Playing as someone else? Change your name below.' : "What's your name? The scoreboard and the rival drivers will use it."; showScreen('sName'); setTimeout(() => $('nameIn').focus(), 50); }
function submitName(){
  const raw = $('nameIn').value, c = cleanName(raw);
  if (!c){ $('nameErr').textContent = raw.trim() ? 'Use letters or numbers, please.' : 'Type your name to start.'; return; }
  setPlayerName(c); nameAsked = true; if (G.player && G.player.isPlayer){ G.player.name = G.player.short = playerName(); }
  if (nameReturn) { const b = nameReturn; nameReturn = null; b(); } else toMenu();
}
$('nameGo').onclick = submitName;
$('nameIn').addEventListener('keydown', e => { if (e.key === 'Enter') submitName(); e.stopPropagation(); }); // typing never steers the auto
$('resetMem').onclick=()=>{ resetAllMemory(); renderSettings(); $('resetMem').textContent="Forgotten on every map. Fresh start."; };
// "Your data": what is stored, in plain words, and a download of all of it (JSON)
function renderData(){
  const d = exportAllData(), maps = Object.entries(d.aiMemoryByMap), wins = matchLog.filter(m => m.won).length;
  $('dataBox').innerHTML = `<b>Name:</b> ${esc(playerName())} <button class="btn small" id="nameChange">Change</button><br><b>Your tester code:</b> ${esc(d.tester)} (anonymous; put it on the feedback form)<br>
    <b>Progress:</b> level ${prog.unlocked} unlocked, ${prog.coins} coins, ${prog.records.length} record${prog.records.length===1?"":"s"}, ${Object.keys(prog.ach).length} achievement${Object.keys(prog.ach).length===1?"":"s"}<br>
    <b>Match history:</b> ${matchLog.length} match${matchLog.length===1?"":"es"} (${wins} won). Per match: map, level, place, knockouts, deaths, damage, power-ups, favourite route and shortcut, how you escaped, where you were knocked out<br>
    <b>What the AI has learned:</b> ${maps.length ? maps.map(([id, p]) => `${esc(MAPS[id]?.name || id)} (${Math.round(p.matches||0)} matches)`).join(", ") : "nothing yet"}. It tracks where you drive, your shortcuts, power-ups, which way you escape after a hit, if you attack from behind, how close you get to rivals and where you get knocked out<br>
    <b>Settings:</b> sound levels, subtitles, controls and graphics<br>
    <b>Not collected:</b> email, password, location, contacts, or anything outside this game. Your name stays on this device and is never sent to the AI`;
  $('nameChange').onclick = () => askName(() => { showScreen('sSettings'); renderSettings(); });
}
$('dataDl').onclick = () => { const d = exportAllData(), url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `tuk-tuk-wars-data-${d.tester}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); };
$('mRecords').onclick=()=>{ renderRecords(); showScreen('sRecords'); }; $('recBack').onclick=toMenu;
$('mDemo').onclick=()=>{ renderDemo(); showScreen('sDemo'); }; $('demoBack').onclick=toMenu; $('demoStart').onclick=()=>newMatch(true);
$('demoReset').onclick=()=>{ resetAllMemory(); renderDemo(); $('demoReset').textContent="Memory reset on every map"; };
$('pauseBtn').onclick=pause; $('pResume').onclick=resume; $('pRestart').onclick=()=>{ const t=!!G.tut; G.state="x"; if (t){ endTutorial(); startTutorial(); } else newMatch(G.demo); };
$('pSettings').onclick=()=>{ setReturn='pause'; renderSettings(); showScreen('sSettings'); };
$('pQuit').onclick=()=>{ saveProfile(); saveProg(); toMenu(); };
$('resNext').onclick=()=>{ if (G.lastWon && prog.level<prog.unlocked){ prog.level++; saveProg(); } newMatch(G.demo); };
$('resRetry').onclick=()=>newMatch(G.demo);
$('resMenu').onclick=toMenu; $('resGarage').onclick=()=>{ renderGarage(); G.state="garage"; showScreen('sGarage'); };
$('resDemo').onclick=()=>{ renderDemo(); showScreen('sDemo'); };

export { toMenu };

// every button answers a press with a click sound
document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('.btn,.choice,.tile,.lvl,#tutSkip,#pauseBtn'); if (b && !b.disabled){ audio(); SFX.click(); } }, true);
