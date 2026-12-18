import { settings } from '../game/save.js';

// ---------------- 3. AUDIO (synthesised sound + the drivers' voices; master, music, ambience, effects, voices, RJ) ----------------
let A = null;
function audio(){
  if (!A){ try {
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const master = ctx.createGain(); master.connect(ctx.destination);
    const duck = ctx.createGain(); duck.connect(master); // music and ambience dip while someone talks
    const mk = (to = master) => { const g = ctx.createGain(); g.connect(to); return g; };
    A = { ctx, master, duck, music:mk(duck), amb:mk(duck), sfx:mk(), voice:mk(), rj:mk() };
    A.engine = buildEngine(ctx, A.sfx);
    const buf = ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate), d = buf.getChannelData(0); let l=0;
    for (let i=0;i<d.length;i++){ l = (l + 0.02*(Math.random()*2-1))/1.02; d[i] = l*3.5; }
    A.noise = buf;
    const ns = ctx.createBufferSource(); ns.buffer = buf; ns.loop = true; const nf = ctx.createBiquadFilter(); nf.type="lowpass"; nf.frequency.value=450; const ng = ctx.createGain(); ng.gain.value=0.5;
    ns.connect(nf); nf.connect(ng); ng.connect(A.amb); ns.start();
    applyVolumes();
  } catch(e){ A = null; } }
  if (A && A.ctx.state==="suspended") A.ctx.resume();
  return A;
}
// ---- the player's auto: a single-cylinder two-stroke (Bajaj-style), not a smooth car engine ----
// Each turn of the crank fires once: a short bark of exhaust noise through a thin, nasal pipe, plus a buzzy
// metal tone and a body rattle. At idle the firings are slow and uneven ("put-put-put"); revving packs them
// into a raspy buzz. Built from Web Audio nodes, so there is no file to download.
function buildEngine(ctx, out){
  const white = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  const noise = () => { const n = ctx.createBufferSource(); n.buffer = white; n.loop = true; n.start(); return n; };
  // firing clock: a sawtooth at the firing rate, shaped into a sharp hit that decays before the next one
  const clock = ctx.createOscillator(); clock.type = 'sawtooth'; clock.frequency.value = 22;
  const shape = ctx.createWaveShaper(), N = 512, curve = new Float32Array(N);
  for (let i = 0; i < N; i++){ const ph = i / (N - 1); curve[i] = Math.exp(-ph * 7); } // phase 0 = firing
  shape.curve = curve; clock.connect(shape);
  const fire = ctx.createGain(); fire.gain.value = 0; shape.connect(fire.gain); // gated by each firing
  // exhaust bark: noise through a narrow, nasal band (an auto's pipe is short and thin)
  const bark = ctx.createBiquadFilter(); bark.type = 'bandpass'; bark.frequency.value = 420; bark.Q.value = 1.6;
  noise().connect(bark); bark.connect(fire);
  // buzzy metal tone that rides on the firings
  const buzzO = ctx.createOscillator(); buzzO.type = 'sawtooth'; buzzO.frequency.value = 22; buzzO.start();
  const buzzF = ctx.createBiquadFilter(); buzzF.type = 'bandpass'; buzzF.frequency.value = 950; buzzF.Q.value = 3;
  const buzzG = ctx.createGain(); buzzG.gain.value = 0.55; buzzO.connect(buzzF); buzzF.connect(buzzG); buzzG.connect(fire);
  // tinny body: cut the low end so it never sounds big or deep, lift the "tin can" band
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
  const tin = ctx.createBiquadFilter(); tin.type = 'peaking'; tin.frequency.value = 1800; tin.Q.value = 1.2; tin.gain.value = 5;
  fire.connect(hp); hp.connect(tin);
  // loose panels rattling: high noise, half-gated by the firings
  const rat = ctx.createBiquadFilter(); rat.type = 'bandpass'; rat.frequency.value = 3300; rat.Q.value = 7;
  const ratG = ctx.createGain(); ratG.gain.value = 0.12; noise().connect(rat); rat.connect(ratG); shape.connect(ratG.gain); ratG.connect(tin);
  const level = ctx.createGain(); level.gain.value = 0; tin.connect(level); level.connect(out);
  clock.start();
  let wob = 1;
  return {
    // speed: forward speed (0 to ~20), boost: turbo/chai boost on
    update(speed, alive, boost){
      const t = ctx.currentTime, rev = Math.min(1, speed / 18);
      // a two-stroke idles unevenly; the wobble smooths out as it revs
      wob += ((1 + (Math.random() - 0.5) * (0.22 - rev * 0.16)) - wob) * 0.5;
      const f = (20 + rev * 52 + (boost ? 10 : 0)) * wob;
      clock.frequency.setTargetAtTime(f, t, 0.03); buzzO.frequency.setTargetAtTime(f, t, 0.03);
      bark.frequency.setTargetAtTime(380 + rev * 520, t, 0.08);
      buzzF.frequency.setTargetAtTime(850 + rev * 700, t, 0.08);
      level.gain.setTargetAtTime(alive ? 0.9 + rev * 0.7 : 0, t, 0.1); // a little under the old engine's loudness
    },
  };
}
function applyVolumes(){ if (!A) return; A.master.gain.value = settings.master/100; A.music.gain.value = settings.music/100*0.45; A.amb.gain.value = settings.amb/100*0.35; A.sfx.gain.value = settings.sfx/100*0.6;
  A.voice.gain.value = settings.voices/100*1.1; A.rj.gain.value = settings.rj/100*0.9; }
// music and ambience dip to make room for a voice (smoothly, so it never clicks)
function duckFor(on){ if (A) A.duck.gain.setTargetAtTime(on ? 0.45 : 1, A.ctx.currentTime, on ? 0.08 : 0.4); }
function tone(fs, dur, type="square", vol=0.2, slide=1, bus="sfx", delay=0){
  if (!A) return; const t = A.ctx.currentTime+delay, g = A.ctx.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur); g.connect(A[bus]);
  for (const f of fs){ const o = A.ctx.createOscillator(); o.type=type; o.frequency.setValueAtTime(f,t); if (slide!==1) o.frequency.exponentialRampToValueAtTime(Math.max(30,f*slide),t+dur); o.connect(g); o.start(t); o.stop(t+dur+0.02); }
}
function noise(dur, vol=0.3, freq=1200, bus="sfx", delay=0, q=1){
  if (!A) return; const t = A.ctx.currentTime+delay, s = A.ctx.createBufferSource(); s.buffer = A.noise; const f = A.ctx.createBiquadFilter(); f.type="bandpass"; f.frequency.value=freq; f.Q.value=q;
  const g = A.ctx.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur); s.connect(f); f.connect(g); g.connect(A[bus]); s.start(t, Math.random()); s.stop(t+dur+0.05);
}
const SFX = {
  horn(k){ if (k==="tune") [523,659,784,659].forEach((f,i)=>tone([f,f*1.01],0.13,"square",0.12,1,"sfx",i*0.13)); else if (k==="air") tone([233,277],0.9,"sawtooth",0.16); else { tone([392,415],0.15,"square",0.14); tone([392,415],0.2,"square",0.14,1,"sfx",0.21); } },
  doom(){ tone([110,138,165,220],1.0,"sawtooth",0.25,0.9); noise(0.7,0.4,300); },
  chai(){ noise(0.35,0.2,2500); tone([150],0.8,"sawtooth",0.14,3.4,"sfx",0.15); },
  hit(){ tone([160],0.18,"square",0.2,0.4); noise(0.12,0.3,800); },
  coconut(){ tone([300],0.1,"triangle",0.2,0.5); noise(0.07,0.25,2500); },
  crack(){ tone([700,350],0.12,"triangle",0.2,0.5); noise(0.1,0.3,3000); },
  bonk(){ tone([520,260],0.12,"triangle",0.16,0.6); },
  pickup(){ tone([660,990,1320],0.13,"triangle",0.12); tone([1320,1760],0.12,"square",0.05,1,"sfx",0.12); },
  click(){ tone([620,880],0.05,"triangle",0.07); },
  skid(){ noise(0.3,0.15,1800,"sfx",0,4); },
  splat(){ noise(0.3,0.35,400); tone([90],0.3,"sine",0.2,0.6); },
  slip(){ tone([900],0.45,"sine",0.12,0.25); noise(0.35,0.15,2200,"sfx",0,6); },
  shield(){ tone([2100,2300],0.35,"square",0.06); tone([2100,2300],0.2,"square",0.06,1,"sfx",0.4); }, // police whistle
  ko(){ tone([400,200],0.55,"square",0.2,0.3); noise(0.45,0.35,500); },
  moo(){ tone([120,123],0.7,"sawtooth",0.12,0.75); },
  bounce(){ tone([90],0.2,"sine",0.25,0.5); },
  bus(){ tone([60,62],1.0,"sawtooth",0.08); },
  tick(f){ tone([f],0.22,"square",0.15); },
  win(){ [523,659,784,1046].forEach((f,i)=>tone([f],0.3,"triangle",0.15,1,"sfx",i*0.12)); },
  lose(){ [392,330,262].forEach((f,i)=>tone([f],0.4,"triangle",0.15,1,"sfx",i*0.18)); },
};
let musicNext = 0, musicStep = 0;
const PAT = { kick:"x...x..x..x.x...", tap:"..x...x...xx..x.", shk:"x.x.x.x.x.x.x.x.", bell:"x.......x...x..." };
function musicTick(){ // original dhol / tabla / shaker loop, 112 bpm
  if (!A || settings.music===0) return; const step = 60/112/4, now = A.ctx.currentTime; if (musicNext < now) musicNext = now+0.05;
  while (musicNext < now+0.2){ const i = musicStep%16, d = musicNext-now;
    if (PAT.kick[i]==="x") tone([95],0.25,"sine",0.5,0.45,"music",d);
    if (PAT.tap[i]==="x") tone([380+((musicStep>>4)%2)*60],0.09,"triangle",0.25,0.8,"music",d);
    if (PAT.shk[i]==="x") noise(0.05,0.12,6000,"music",d,2);
    if (PAT.bell[i]==="x" && (musicStep>>4)%4===3) tone([1320],0.3,"sine",0.06,1,"music",d);
    musicNext += step; musicStep++; }
}
const buzz = ms => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch(e){} };

export { A, SFX, applyVolumes, audio, buzz, duckFor, musicTick, tone };
