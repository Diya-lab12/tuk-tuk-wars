import { SKINS } from '../game/config.js';
import { rr } from './map-art.js';

// auto sprite (top-down, facing down = +z), cached per look
const spriteCache = {};
function autoSprite(skinKey, garland, stripe){
  const key = skinKey+garland+(stripe||""); if (spriteCache[key]) return spriteCache[key];
  const sk = SKINS.find(s=>s.key===skinKey) || SKINS[0], s = 40, c = document.createElement('canvas'); c.width = 2.2*s; c.height = 3.2*s; const g = c.getContext('2d');
  g.translate(c.width/2, c.height/2); const M = v => v*s;
  // Bengaluru auto, seen from above: 3 wheels (one in front), green body, yellow canopy with black trim,
  // small windscreen, open sides, rear bumper and a yellow commercial number plate.
  g.fillStyle="#141414"; rr(g,M(-0.12),M(0.98),M(0.24),M(0.42),4); g.fill(); // single front wheel
  rr(g,M(-0.86),M(-1.05),M(0.24),M(0.52),4); g.fill(); rr(g,M(0.62),M(-1.05),M(0.24),M(0.52),4); g.fill(); // two rear wheels
  g.fillStyle = sk.body; g.beginPath(); g.moveTo(M(-0.66),M(-1.3)); g.lineTo(M(0.66),M(-1.3)); g.lineTo(M(0.68),M(0.35)); g.quadraticCurveTo(M(0.5),M(1.18),M(0),M(1.26)); g.quadraticCurveTo(M(-0.5),M(1.18),M(-0.68),M(0.35)); g.closePath(); g.fill();
  g.lineWidth = 2; g.strokeStyle = "#151515"; g.stroke();
  g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.moveTo(M(-0.3),M(0.75)); g.quadraticCurveTo(M(0),M(1.12),M(0.3),M(0.75)); g.closePath(); g.fill(); // shine on the nose
  g.fillStyle = "#f2eac2"; g.beginPath(); g.arc(0,M(1.12),M(0.09),0,7); g.fill(); // headlight
  g.strokeStyle="#2a2a2a"; g.lineWidth=3; g.beginPath(); g.moveTo(M(-0.32),M(0.62)); g.lineTo(M(0.32),M(0.62)); g.stroke(); // handlebar
  g.fillStyle = "#26323d"; rr(g,M(-0.5),M(0.42),M(1.0),M(0.14),3); g.fill(); g.fillStyle="rgba(190,225,255,.45)"; g.fillRect(M(-0.42),M(0.44),M(0.35),M(0.05)); // small windscreen
  g.fillStyle = "#2c2c2a"; g.fillRect(M(-0.62),M(-0.9),M(0.12),M(1.1)); g.fillRect(M(0.5),M(-0.9),M(0.12),M(1.1)); // open passenger sides (dark seat edge)
  // canopy (yellow fabric over a frame) with black trim and seams, slightly worn
  g.fillStyle = sk.top; rr(g,M(-0.72),M(-1.24),M(1.44),M(1.64),M(0.22)); g.fill();
  g.fillStyle = "rgba(90,70,20,.12)"; for (let k=0;k<5;k++){ g.beginPath(); g.ellipse(M(-0.5+((k*37)%10)/10),M(-1.0+((k*53)%14)/10),M(0.12),M(0.07),k,0,7); g.fill(); }
  g.strokeStyle="#151515"; g.lineWidth=3.5; rr(g,M(-0.72),M(-1.24),M(1.44),M(1.64),M(0.22)); g.stroke();
  g.strokeStyle = "rgba(0,0,0,.2)"; g.lineWidth=1.5; for (let k=0;k<3;k++){ g.beginPath(); g.moveTo(M(-0.66),M(-0.85+k*0.4)); g.lineTo(M(0.66),M(-0.85+k*0.4)); g.stroke(); }
  g.fillStyle="#151515"; g.fillRect(M(-0.72),M(0.3),M(1.44),M(0.1)); // front trim
  // rear: bumper, number plate, little stickers
  g.fillStyle="#151515"; rr(g,M(-0.6),M(-1.42),M(1.2),M(0.12),3); g.fill();
  g.fillStyle="#e7c33a"; g.fillRect(M(-0.26),M(-1.36),M(0.52),M(0.12)); g.fillStyle="#151515"; g.font=`800 ${M(0.09)}px sans-serif`; g.textAlign="center"; g.textBaseline="middle"; g.fillText("KA 05",0,M(-1.3));
  g.fillStyle="#c0392b"; g.fillRect(M(-0.55),M(-1.12),M(0.18),M(0.1)); g.fillStyle="#2e86c1"; g.fillRect(M(0.38),M(-1.1),M(0.16),M(0.1));
  if (stripe){ g.fillStyle = stripe; g.fillRect(M(-0.72),M(-0.2),M(1.44),M(0.2)); g.strokeStyle="#151515"; g.lineWidth=1; g.strokeRect(M(-0.72),M(-0.2),M(1.44),M(0.2)); }
  if (skinKey==="flower") for (let k=0;k<9;k++){ g.fillStyle=["#ffeb3b","#ff5722","#fff"][k%3]; g.beginPath(); g.arc(M(-0.6+(k%3)*0.6),M(-1.05+Math.floor(k/3)*0.55),M(0.13),0,7); g.fill(); }
  if (skinKey==="disco"){ g.fillStyle="#ff00ff"; g.beginPath(); g.arc(0,M(-0.4),M(0.22),0,7); g.fill(); g.fillStyle="#00e5ff"; g.beginPath(); g.arc(M(0.08),M(-0.48),M(0.08),0,7); g.fill(); }
  if (skinKey==="royal"){ g.fillStyle="#ffd700"; g.beginPath(); g.moveTo(M(-0.3),M(-0.2)); for (let k=0;k<5;k++) g.lineTo(M(-0.3+k*0.15),M(k%2?-0.55:-0.35)); g.lineTo(M(0.3),M(-0.2)); g.fill(); }
  if (skinKey==="metro"){ g.fillStyle="#00a99d"; g.fillRect(M(-0.86),M(-0.8),M(1.72),M(0.16)); g.fillStyle="#6a2c91"; g.fillRect(M(-0.86),M(-0.55),M(1.72),M(0.1)); }
  if (skinKey==="festival"){ g.strokeStyle="#ff1744"; g.lineWidth=4; g.setLineDash([6,5]); rr(g,M(-0.78),M(-1.24),M(1.56),M(1.72),M(0.25)); g.stroke(); g.setLineDash([]); }
  if (skinKey==="electric"){ g.fillStyle="#00c853"; g.beginPath(); g.moveTo(0,M(-0.9)); g.lineTo(M(-0.18),M(-0.45)); g.lineTo(0,M(-0.45)); g.lineTo(M(-0.1),M(-0.05)); g.lineTo(M(0.2),M(-0.6)); g.lineTo(M(0.02),M(-0.6)); g.closePath(); g.fill(); }
  if (skinKey==="corporate"){ g.fillStyle="#2196f3"; g.fillRect(M(-0.25),M(-1.32),M(0.5),M(1.88)); }
  if (skinKey==="wedding" || garland==="marigold" || garland==="jasmine"){ const col = garland==="jasmine" ? "#fffde7" : "#ff9800"; for (let k=0;k<9;k++){ g.fillStyle = k%2 ? col : (garland==="jasmine"?"#c8e6c9":"#ff5722"); g.beginPath(); g.arc(M(-0.62+k*0.155),M(0.95+Math.sin(k/8*Math.PI)*0.18),M(0.09),0,7); g.fill(); } }
  c.look = { skin:skinKey, garland, stripe }; return spriteCache[key] = c;
}
// item icons
const ICON = {}, ICONIMG = {};
function drawIcons(){
  const mk = (k,f) => { const c=document.createElement('canvas'); c.width=c.height=96; f(c.getContext('2d')); ICON[k]=c.toDataURL(); ICONIMG[k]=c; };
  mk("chai", g=>{ g.fillStyle="#fff9"; g.beginPath(); g.moveTo(28,24); g.lineTo(68,24); g.lineTo(62,84); g.lineTo(34,84); g.fill(); g.fillStyle="#b9772f"; g.beginPath(); g.moveTo(31,42); g.lineTo(65,42); g.lineTo(62,82); g.lineTo(34,82); g.fill(); g.strokeStyle="#fff"; g.lineWidth=4; for (const x of [38,50,60]){ g.beginPath(); g.moveTo(x,20); g.quadraticCurveTo(x+6,12,x,4); g.stroke(); } });
  mk("horn", g=>{ g.fillStyle="#222"; g.beginPath(); g.arc(22,48,14,0,7); g.fill(); g.fillStyle="#f5c400"; g.beginPath(); g.moveTo(30,42); g.lineTo(80,18); g.lineTo(84,78); g.lineTo(30,54); g.fill(); g.strokeStyle="#ff4757"; g.lineWidth=5; for (const r of [10,18]){ g.beginPath(); g.arc(84,48,r,-0.9,0.9); g.stroke(); } });
  mk("banana", g=>{ g.strokeStyle="#ffe135"; g.lineWidth=16; g.lineCap="round"; g.beginPath(); g.arc(48,30,34,0.5,2.6); g.stroke(); g.strokeStyle="#6d4c41"; g.lineWidth=6; g.beginPath(); g.moveTo(76,46); g.lineTo(84,40); g.stroke(); });
  mk("dung", g=>{ g.fillStyle="#6b4423"; g.beginPath(); g.ellipse(48,74,34,12,0,0,7); g.fill(); g.beginPath(); g.ellipse(48,58,24,10,0,0,7); g.fill(); g.beginPath(); g.ellipse(48,44,14,8,0,0,7); g.fill(); g.strokeStyle="#9ccc65"; g.lineWidth=3; g.beginPath(); g.moveTo(22,30); g.quadraticCurveTo(26,20,30,26); g.moveTo(70,24); g.quadraticCurveTo(74,14,78,20); g.stroke(); });
  mk("coconut", g=>{ g.fillStyle="#3c8d2f"; g.beginPath(); g.arc(48,52,32,0,7); g.fill(); g.fillStyle="#6fbf3f"; g.beginPath(); g.arc(40,42,10,0,7); g.fill(); g.fillStyle="#6d4c41"; g.fillRect(44,14,8,12); });
  mk("mango", g=>{ g.fillStyle="#ffb300"; g.beginPath(); g.ellipse(50,54,26,32,0.5,0,7); g.fill(); g.fillStyle="#ff8f00"; g.beginPath(); g.ellipse(58,62,14,20,0.5,0,7); g.fill(); g.fillStyle="#2e7d32"; g.beginPath(); g.ellipse(58,18,14,6,-0.6,0,7); g.fill(); g.strokeStyle="#5d4037"; g.lineWidth=4; g.beginPath(); g.moveTo(44,24); g.lineTo(48,14); g.stroke(); });
  mk("coffee", g=>{ g.fillStyle="#b0bec5"; g.beginPath(); g.ellipse(48,80,34,9,0,0,7); g.fill(); g.fillStyle="#cfd8dc"; g.beginPath(); g.moveTo(30,30); g.lineTo(66,30); g.lineTo(60,78); g.lineTo(36,78); g.fill(); g.fillStyle="#8d5524"; g.beginPath(); g.ellipse(48,32,18,5,0,0,7); g.fill(); g.strokeStyle="#fff"; g.lineWidth=3; for (const x of [40,50,58]){ g.beginPath(); g.moveTo(x,24); g.quadraticCurveTo(x+5,16,x,8); g.stroke(); } });
  mk("rain", g=>{ g.fillStyle="#90a4ae"; for (const [x,y,r] of [[34,40,16],[52,32,20],[68,42,15],[50,46,18]]){ g.beginPath(); g.arc(x,y,r,0,7); g.fill(); } g.strokeStyle="#42a5f5"; g.lineWidth=5; g.lineCap="round"; for (const x of [30,44,58,72]){ g.beginPath(); g.moveTo(x,66); g.lineTo(x-6,84); g.stroke(); } });
  mk("pothole", g=>{ g.fillStyle="#7a7874"; g.beginPath(); g.roundRect(6,14,84,68,14); g.fill(); g.fillStyle="#9a9792"; for (let k=0;k<14;k++){ g.fillRect(10+((k*37)%74),18+((k*23)%58),4,3); }
    g.fillStyle="#1a1816"; g.beginPath(); for (let k=0;k<=16;k++){ const a=k/16*6.283, r=24+((k*7)%5)*2.2; g.lineTo(48+Math.cos(a)*r*1.25, 50+Math.sin(a)*r*0.8); } g.fill();
    g.fillStyle="#3b352b"; g.beginPath(); g.ellipse(52,54,14,8,0,0,7); g.fill(); g.strokeStyle="#2b2926"; g.lineWidth=3; g.lineCap="round"; g.beginPath(); g.moveTo(16,26); g.lineTo(26,36); g.moveTo(80,72); g.lineTo(70,64); g.moveTo(84,24); g.lineTo(74,32); g.stroke(); });
  mk("shield", g=>{ g.fillStyle="#1e5bb8"; g.beginPath(); g.moveTo(48,8); g.lineTo(84,22); g.lineTo(78,62); g.lineTo(48,88); g.lineTo(18,62); g.lineTo(12,22); g.closePath(); g.fill(); g.fillStyle="#fff"; g.fillRect(12,40,72,10); g.fillStyle="#ddd"; g.beginPath(); g.ellipse(48,60,14,8,0,0,7); g.fill(); g.fillRect(56,56,16,6); });
}

export { ICON, ICONIMG, autoSprite, drawIcons };
