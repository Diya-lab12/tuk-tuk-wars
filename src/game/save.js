import { ITEMS } from './config.js';
// ---------------- 2. SAVE DATA (localStorage, optional) ----------------
const store = {
  get(k,d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } },
  set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} },
};
const isTouch = matchMedia('(pointer:coarse)').matches;
const settings = Object.assign({ master:90, music:45, amb:55, sfx:80, voices:85, rj:75, subs:true, gfx:(matchMedia("(pointer:coarse)").matches && Math.min(screen.width,screen.height)<900 ? "low" : "high"), joy:"M", lefty:false }, store.get("arw3-settings", {}));
const prog = Object.assign({ unlocked:1, level:1, coins:0, owned:["classic","vintage"], skin:"classic", slogan:0, horn:"classic", garland:"none", wins:{}, streak:0, ach:{}, counters:{}, records:[], scUsed:{} }, store.get("arw3-progress", {}));
const saveSettings = () => store.set("arw3-settings", settings), saveProg = () => store.set("arw3-progress", prog);
// The AI's long-term memory of YOU. Updated from real gameplay telemetry.
function freshProfile(){ return { matches:0, t1:{}, t2:{}, heat:new Array(64).fill(0), shortcuts:{}, items:{}, crates:{}, escape:{left:0,right:0,straight:0}, rear:{behind:0,front:0}, near:0, total:0, speedSum:0, speedN:0, deathSpots:{}, routes:{}, history:[] }; }
let profile = freshProfile(), profileKey = "arw7-profile-silk";
const saveProfile = () => store.set(profileKey, profile);
function loadProfile(id){ profileKey = "arw7-profile-"+id; profile = Object.assign(freshProfile(), store.get(profileKey, id==="silk" ? store.get("arw3-profile", {}) : {}));
  for (const k of Object.keys(profile.items||{})) if (!ITEMS[k]) delete profile.items[k]; /* forget power-ups that were removed */ } function resetProfile(){ profile = freshProfile(); saveProfile(); }
// Past matches for the AI Coach's retrieval (RAG): one small aggregated record per match, newest last, at most 30.
const matchLog = store.get("arw-matchlog", []);
function logMatch(rec){ matchLog.push(rec); while (matchLog.length > 30) matchLog.shift(); store.set("arw-matchlog", matchLog); }
// "Make the AI forget me": wipes the learned profile of EVERY map and the match history, so all rivals
// go back to knowing nothing about you (the profile of the map in play is reset in memory too).
function resetAllMemory(){
  try { for (let i = localStorage.length-1; i >= 0; i--){ const k = localStorage.key(i); if (/^arw7-profile-|^arw3-profile$|^arw-matchlog$/.test(k)) localStorage.removeItem(k); } } catch(e){}
  matchLog.length = 0; profile = freshProfile(); saveProfile();
}
function fadeProfile(){ // older habits matter less (x0.8 per match), so the AI keeps up when you change style
  const f = 0.8, fade = o => { for (const k in o){ if (typeof o[k]==="number") o[k]*=f; else if (o[k] && typeof o[k]==="object" && !Array.isArray(o[k])) fade(o[k]); } };
  ["shortcuts","items","crates","escape","rear","deathSpots","routes"].forEach(k=>fade(profile[k]));
  profile.heat = profile.heat.map(v=>v*f);
  for (const t of [profile.t1, profile.t2]) for (const k in t) for (const n in t[k]) t[k][n][0] *= f;
  profile.near*=f; profile.total*=f; profile.speedSum*=f; profile.speedN*=f;
}
const topOf = o => { let b=null, bv=0; for (const k in o) if (o[k]>bv){ bv=o[k]; b=k; } return b ? [b,bv] : null; };
const sumOf = o => Object.values(o).reduce((a,b)=>a+b,0);
// the player's name, asked when the game is first opened (kept on this device only; the AI is never sent it)
const player = Object.assign({ name: "", since: null }, store.get("arw-player", {}));
// letters in any script (English, Kannada…), digits, spaces, . _ - ; at most 14 characters
const cleanName = s => String(s||"").normalize("NFC").replace(/<[^>]*>/g, " ").replace(/[^\p{L}\p{M}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 14).trim();
function setPlayerName(n){ const c = cleanName(n); if (!c) return false; player.name = c; player.since = player.since || new Date().toISOString(); store.set("arw-player", player); return true; }
const playerName = () => player.name || "You";
// an anonymous code for user testing: links a tester's downloaded data to their feedback form (no name, no email)
function testerCode(){ let c = store.get("arw-tester", null); if (!c){ const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; c = "TT-" + Array.from({ length:5 }, () => A[Math.floor(Math.random()*A.length)]).join(""); store.set("arw-tester", c); } return c; }
// everything this game stores in this browser, for "Download my data"
function exportAllData(){
  const out = { player: { name: player.name, since: player.since }, tester: testerCode(), exported: new Date().toISOString(), game: "Tuk Tuk Wars", device: { touch: isTouch, screen: `${screen.width}x${screen.height}` }, settings, progress: prog, matchHistory: matchLog, aiMemoryByMap: {} };
  try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); const m = /^arw7-profile-(.+)$/.exec(k); if (m) out.aiMemoryByMap[m[1]] = store.get(k, {}); } } catch(e){}
  return out;
}

export { cleanName, exportAllData, player, playerName, setPlayerName, fadeProfile, isTouch, testerCode, loadProfile, logMatch, matchLog, profile, prog, resetAllMemory, resetProfile, saveProfile, saveProg, saveSettings, settings, store, sumOf, topOf };
