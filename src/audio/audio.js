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
    A.engine = withRecording(ctx, A.sfx, buildEngine(ctx, A.sfx));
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
// ---- the player's auto: a single-cylinder two-stroke rickshaw (Bajaj-style), not a smooth car engine ----
// A rough, raspy "brrrr": a buzzy pulse tone that throbs with every firing (one per crank turn, ~30 a second at
// idle, ~95 flat out), a few small metal clicks, a nasal exhaust band and no bass. Chosen by ear from three
// versions on a test page (it was "B. Brrrr"). Synthesised with Web Audio, so there is no file to download.
function buildEngine(ctx, out){
  const white = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  const noise = () => { const n = ctx.createBufferSource(); n.buffer = white; n.loop = true; n.start(); return n; };
  // firing clock: a sawtooth at the firing rate, shaped into a short hit and a throb (phase 0 = the firing)
  const clock = ctx.createOscillator(); clock.type = 'sawtooth'; clock.frequency.value = 30;
  const N = 1024, hit = new Float32Array(N), throb = new Float32Array(N);
  for (let i = 0; i < N; i++){ const ph = i / (N - 1); hit[i] = Math.exp(-ph * 34); throb[i] = 0.25 + 0.75 * Math.exp(-ph * 6); }
  const hitShape = ctx.createWaveShaper(); hitShape.curve = hit; clock.connect(hitShape);
  const throbShape = ctx.createWaveShaper(); throbShape.curve = throb; clock.connect(throbShape);
  // small metal click per firing
  const tak = ctx.createGain(); tak.gain.value = 0; hitShape.connect(tak.gain);
  const ring1 = ctx.createBiquadFilter(); ring1.type = 'bandpass'; ring1.frequency.value = 2400; ring1.Q.value = 9;
  const ring2 = ctx.createBiquadFilter(); ring2.type = 'bandpass'; ring2.frequency.value = 1300; ring2.Q.value = 6;
  const n1 = noise(); n1.connect(ring1); n1.connect(ring2); ring1.connect(tak); ring2.connect(tak);
  // the raspy two-stroke buzz: a narrow pulse wave (rich harmonics) at the firing rate, throbbing with each firing
  const buzz = ctx.createOscillator(), harm = 32, re = new Float32Array(harm), im = new Float32Array(harm);
  for (let k = 1; k < harm; k++) im[k] = Math.sin(Math.PI * k * 0.18) / k;
  buzz.setPeriodicWave(ctx.createPeriodicWave(re, im)); buzz.frequency.value = 30; buzz.start();
  const nasal = ctx.createBiquadFilter(); nasal.type = 'peaking'; nasal.frequency.value = 750; nasal.Q.value = 2; nasal.gain.value = 9;
  const buzzG = ctx.createGain(); buzzG.gain.value = 0; throbShape.connect(buzzG.gain); buzz.connect(nasal); nasal.connect(buzzG);
  // mix: no bass (that made the earlier version sound wet and rude), a hint of loose-panel rattle
  const mix = ctx.createGain();
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 220; hp.Q.value = 0.8;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
  const takG = ctx.createGain(); takG.gain.value = 0.5; tak.connect(takG); takG.connect(mix);
  const buzzMix = ctx.createGain(); buzzMix.gain.value = 0.9; buzzG.connect(buzzMix); buzzMix.connect(mix);
  const rat = ctx.createBiquadFilter(); rat.type = 'bandpass'; rat.frequency.value = 3800; rat.Q.value = 10;
  const ratG = ctx.createGain(); ratG.gain.value = 0.05; noise().connect(rat); rat.connect(ratG); ratG.connect(mix);
  mix.connect(hp); hp.connect(lp);
  const level = ctx.createGain(); level.gain.value = 0; lp.connect(level); level.connect(out);
  clock.start();
  return {
    // speed: forward speed (0 to ~18); boost: a power-up boost is on
    update(speed, alive, boost){
      const t = ctx.currentTime, rev = Math.min(1, speed / 18);
      const f = (30 + rev * 65 + (boost ? 12 : 0)) * (1 + (Math.random() - 0.5) * 0.04 * (1 - rev)); // slight unevenness at idle
      clock.frequency.setTargetAtTime(f, t, 0.04); buzz.frequency.setTargetAtTime(f, t, 0.04);
      nasal.frequency.setTargetAtTime(750 + rev * 700, t, 0.1);
      ring1.frequency.setTargetAtTime(2300 + rev * 500, t, 0.1);
      level.gain.setTargetAtTime(alive ? 0.82 + rev * 0.52 : 0, t, 0.1); // the test page's level x1.5: just under the old engine
    },
  };
}
// A real auto, recorded: if /sounds/engine.mp3 exists it replaces the synth (played on a loop, faster and higher
// as the auto speeds up). Until it has loaded, or if there is no file, the synthesised engine plays.
const ENGINE_FILE = '/sounds/engine.mp3';
function withRecording(ctx, out, synth){
  let rec = null, mute = false; // rec = { src, gain } once the recording is playing
  fetch(ENGINE_FILE).then(r => r.ok && /audio|octet/.test(r.headers.get('content-type') || '') ? r.arrayBuffer() : null)
    .then(b => b && new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
    .then(buf => { if (!buf) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain(); src.buffer = buf; src.loop = true; gain.gain.value = 0;
      src.connect(gain); gain.connect(out); src.start(); rec = { src, gain }; })
    .catch(() => { /* no recording: keep the synth */ });
  return {
    get recorded(){ return !!rec; },
    update(speed, alive, boost){
      if (!rec){ synth.update(speed, alive, boost); return; }
      if (!mute){ synth.update(0, false, false); mute = true; } // silence the synth for good once the recording plays
      const t = ctx.currentTime, rev = Math.min(1, speed / 18);
      rec.src.playbackRate.setTargetAtTime(0.85 + rev * 0.75 + (boost ? 0.12 : 0), t, 0.08); // idle at 0.85x, flat out at 1.6x
      rec.gain.gain.setTargetAtTime(alive ? 0.75 + rev * 0.45 : 0, t, 0.1);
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
