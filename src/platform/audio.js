const REST_SOUNDS = [['chime', 'Chime'], ['bell', 'Bell'], ['boxing', 'Boxing bell'], ['digital', 'Digital'], ['whistle', 'Whistle'], ['gong', 'Gong'], ['marimba', 'Marimba'], ['arcade', 'Arcade']];
const VIBES = { triple: [200, 100, 200, 100, 400], short: [200], long: [800], heartbeat: [120, 100, 120, 500, 120, 100, 120], ramp: [80, 80, 160, 80, 320, 80, 600] };
const VIBE_LABELS = [['triple', 'Triple'], ['short', 'Short'], ['long', 'Long'], ['heartbeat', 'Heartbeat'], ['ramp', 'Ramp'], ['off', 'Off']];
let audioCtx = null; const SBUF = {}, SLOAD = {};
function primeAudio() {
  try {
    const fresh = !audioCtx; audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (fresh) setTimeout(() => Object.keys(SND_DATA).forEach(loadSnd), 50);
  } catch (e) { }
}
function loadSnd(k) {
  if (SBUF[k]) return Promise.resolve(SBUF[k]); if (SLOAD[k]) return SLOAD[k];
  const src = SND_DATA[k]; if (!src || !audioCtx) return Promise.resolve(null);
  SLOAD[k] = new Promise(res => {
    try {
      const bin = atob(src.slice(src.indexOf(',') + 1)); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const p = audioCtx.decodeAudioData(u.buffer, b => { SBUF[k] = b; res(b); }, () => res(null)); if (p && p.catch) p.catch(() => res(null));
    } catch (e) { res(null); }
  });
  return SLOAD[k];
}
function playSnd(k, gain = 1, force = false) {
  const s = S.settings; if (!s.sound && !force) return; primeAudio(); if (!audioCtx) return;
  loadSnd(k).then(b => { if (!b) return; try { const src = audioCtx.createBufferSource(), g = audioCtx.createGain(); g.gain.value = clamp((s.soundVolume ?? 0.8) * gain, 0, 1); src.buffer = b; src.connect(g); g.connect(audioCtx.destination); src.start(); } catch (e) { } });
}
function vibe(pattern) { const p = pattern || S.settings.vibePattern || 'triple'; if (!S.settings.vibrate || p === 'off' || !navigator.vibrate) return; try { navigator.vibrate(VIBES[p] || VIBES.triple); } catch (e) { } }
// In the Android app the phone plays the rest alarm itself whenever IronLog isn't on screen (so it still rings when locked).
function appOnScreen() { return document.visibilityState === 'visible'; }
function beep() { if (typeof wnNative === 'function' && wnNative() && !appOnScreen()) return; vibe(); playSnd('rest_' + (S.settings.restSound || 'chime')); }
const sfx = {
  tick: () => { if (S.settings.countdownTicks && appOnScreen()) playSnd('tick', 0.7); },
  set: () => { if (S.settings.setSound && appOnScreen()) playSnd('set', 0.8); },
  pr: () => { if (S.settings.celebrateSounds && appOnScreen()) { playSnd('pr'); if (navigator.vibrate && S.settings.vibrate) try { navigator.vibrate([60, 60, 60, 60, 200]); } catch (e) { } } },
  levelup: () => { if (S.settings.celebrateSounds) playSnd('levelup'); },
  sparkle: () => { if (S.settings.celebrateSounds) playSnd('sparkle'); },
  finish: () => { if (S.settings.celebrateSounds) playSnd('finish'); },
};
