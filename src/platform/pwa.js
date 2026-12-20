// Browser and device integration for the hosted game (not part of the original artifact):
//  - registers the service worker (offline play); a new version installs by itself and the page switches to it only from the main menu
//  - "Install" button where the browser supports it; an Add to Home Screen hint on iPhone/iPad Safari
//  - full screen + landscape lock on touch devices where supported, and a screen wake lock during matches
//  - suspends the synthesized audio while the game is in the background
//  - asks the browser to keep saved progress and AI memory (persistent storage)
// Every feature is optional: when a browser lacks one, it is skipped silently.
import { registerSW } from 'virtual:pwa-register';
import { A } from '../audio/audio.js';
import { isTouch } from '../game/save.js';

const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let playing = false;

// ---- small notices ----
function toast(text, actions, { timeout = 0 } = {}){
  document.querySelector('.arw-toast')?.remove();
  const el = document.createElement('div');
  el.className = 'arw-toast'; el.setAttribute('role', 'status');
  const msg = document.createElement('span'); msg.textContent = text; el.append(msg);
  for (const a of actions) {
    const b = document.createElement('button'); b.textContent = a.label; if (a.ghost) b.className = 'ghost';
    b.addEventListener('click', e => { e.stopPropagation(); el.remove(); a.run && a.run(); });
    el.append(b);
  }
  document.body.append(el);
  if (timeout) setTimeout(() => el.remove(), timeout);
  return el;
}

// ---- match state: the HUD is shown only while a match runs (setPlaying in src/ui/hud.js) ----
const hud = document.getElementById('hud');
const onPlayState = () => {
  const now = !!hud && hud.style.display === 'block';
  if (now === playing) return;
  playing = now;
  document.body.classList.toggle('arw-playing', playing);
  if (playing) keepAwake(); else { releaseWake(); flushPending(); }
};
if (hud) new MutationObserver(onPlayState).observe(hud, { attributes: true, attributeFilter: ['style'] });

// ---- service worker: offline cache with versioned precache ----
// A new version downloads in the background and takes over straight away (skipWaiting + clientsClaim in vite.config.js),
// so nobody stays stuck on an old copy. This page reloads into it only while the main menu is showing, never mid-match.
let pending = null;
function flushPending(){ if (pending && !playing) { const p = pending; pending = null; p(); } }
let reloading = false;
function reloadWhenSafe(){
  if (reloading) return; reloading = true;
  const now = () => { if (playing || !['sMenu', 'sName'].some(id => document.getElementById(id)?.classList.contains('on'))) return false;
    toast('Loading the new version of the game…', []); setTimeout(() => location.reload(), 700); return true; };
  if (!now()) { const t = setInterval(() => { if (now()) clearInterval(t); }, 1000); }
}
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onNeedReload: reloadWhenSafe,
    onOfflineReady(){
      pending = () => toast('Ready to play offline.', [{ label: 'OK', ghost: true }], { timeout: 5000 });
      flushPending();
    },
    // a tab left open for hours still looks for new versions
    onRegisteredSW(_url, reg){ if (reg) setInterval(() => reg.update().catch(() => { /* offline */ }), 30 * 60 * 1000); },
  });
}

// ---- install ----
let installEvt = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); installEvt = e;
  if (!playing && !sessionStorage.getItem('arw-install-later')) {
    toast('Install Tuk Tuk Wars for full-screen play, even offline.', [
      { label: 'Install', run: async () => { try { await installEvt.prompt(); } catch { /* dismissed */ } installEvt = null; } },
      { label: 'Not now', ghost: true, run: () => sessionStorage.setItem('arw-install-later', '1') },
    ]);
  }
});
addEventListener('appinstalled', () => { installEvt = null; document.querySelector('.arw-toast')?.remove(); });
if (isIOS && !standalone()) {
  let hinted = false;
  try { hinted = localStorage.getItem('arw-ios-hint') === '1'; } catch { /* storage blocked */ }
  if (!hinted) setTimeout(() => {
    if (!playing) toast('To install: tap Share, then "Add to Home Screen".', [
      { label: 'Got it', ghost: true, run: () => { try { localStorage.setItem('arw-ios-hint', '1'); } catch { /* ignore */ } } },
    ]);
  }, 4000);
}

// ---- full screen and landscape (touch devices, browsers that allow it) ----
async function goFullscreen(){
  if (!isTouch || standalone() || document.fullscreenElement || document.webkitFullscreenElement) return;
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || goFullscreen.tried) return;
  goFullscreen.tried = true; // ask once per visit; if the player leaves full screen, respect that
  try { await req.call(el, { navigationUI: 'hide' }); } catch { return; }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* not supported (e.g. iOS) */ }
}
// the match is started by a button tap; ask for full screen inside that tap so the browser allows it
document.addEventListener('click', e => { if (isTouch && e.isTrusted && e.target.closest && e.target.closest('.screen button')) goFullscreen(); }, true);

// ---- keep the screen on during a match ----
let wake = null;
async function keepAwake(){
  if (!('wakeLock' in navigator) || wake || document.hidden) return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch { wake = null; }
}
function releaseWake(){ if (wake) { wake.release().catch(() => {}); wake = null; } }

// ---- background: the game already pauses itself (src/controls/input.js); also silence the audio engine ----
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (A && A.ctx.state === 'running') A.ctx.suspend().catch(() => {}); }
  else {
    if (A && A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
    if (playing) keepAwake();
  }
});

// ---- iOS Safari ignores user-scalable=no; block pinch zoom (double-tap zoom is already off via touch-action in the CSS) ----
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });

// ---- keep saved progress and AI memory from being cleared under storage pressure ----
addEventListener('pointerdown', () => { navigator.storage?.persist?.().catch(() => {}); }, { once: true });
