/* ---------- Android notification (APK only): live timer, current set, next exercise ---------- */
// Talks to the WorkoutNotification plugin added to the Android project. In a browser this does nothing.
const WN = { last: '', timer: null, off: false };
function wnNative() { const C = window.Capacitor; return !!(C && typeof C.nativePromise === 'function' && (!C.isNativePlatform || C.isNativePlatform())); }
function wnCall(method, opts) { return window.Capacitor.nativePromise('WorkoutNotification', method, opts || {}); }
function wnSync(now) { if (WN.off || !wnNative()) return; clearTimeout(WN.timer); WN.timer = setTimeout(wnPush, now ? 0 : 400); }
function wnSoundOpts() { const s = S.settings; return { sound: !!s.sound, soundId: s.restSound || 'chime', volume: s.soundVolume ?? 0.8, countdown: !!s.countdownTicks, vibrate: !!s.vibrate && s.vibePattern !== 'off', vibePattern: s.vibePattern || 'triple', alarmStream: !!s.alarmStream, lockDetails: s.lockDetails !== false, pinBanner: s.pinBanner !== false }; }
// Buttons on the notification (−15 s, +15 s, Skip, Complete set) arrive here, even if they were tapped while the phone was locked.
function wnActions() {
  if (!wnNative() || wnActions.on || typeof window.Capacitor.addListener !== 'function') return; wnActions.on = true;
  try { window.Capacitor.addListener('WorkoutNotification', 'action', d => { if (d && d.action) wnHandleAction(d); }); } catch (e) { console.warn('notification actions', e); }
}
function wnHandleAction(d) {
  const a = d.action;
  if (typeof flowAction === 'function' && flowAction(d)) return; // a mobility flow is running (ui/sequence.js)
  if (typeof ivAction === 'function' && ivAction(d)) return; // an interval block is running (ui/intervals.js)
  if (holdOn() && (a === 'restMinus' || a === 'restPlus' || a === 'restSkip')) {
    if (a === 'restSkip') A.holdDone();
    else if (d.restEndMs > 0 && !HT.paused) { const delta = Math.round((d.restEndMs - HT.end) / 1000); HT.end = d.restEndMs; HT.total = Math.max(1, HT.total + delta); if (HT.s) HT.s.reps = HT.total; HT.lastTick = 0; tickHold(); saveW(300); WN.last = ''; wnSync(true); }
    return;
  }
  if (a === 'restMinus' || a === 'restPlus' || a === 'restSkip' || a === 'restSync') {
    if (d.restEndMs > Date.now()) { RT.end = d.restEndMs; RT.total = Math.max(1, Math.round((d.restTotalMs || RT.total * 1000) / 1000)); RT.lastTick = 0; if (!RT.t) RT.t = setInterval(tickRest, 250); tickRest(); }
    else { stopRest(); }
    WN.last = ''; wnSync(true); return;
  }
  if (a === 'complete') {
    const w = S.active; if (!w || UI.editingWorkoutId) return;
    for (let i = 0; i < w.exercises.length; i++) {
      const j = w.exercises[i].sets.findIndex(z => !z.done); if (j < 0) continue;
      A.toggleDone(i, j); const s = w.exercises[i].sets[j]; if (s.done && d.at) s.doneAt = d.at;
      // the phone already started this rest when the button was tapped — keep its clock
      if (d.restEndMs > Date.now()) { RT.end = d.restEndMs; RT.total = Math.max(1, Math.round((d.restTotalMs || 0) / 1000) || RT.total); RT.lastTick = 0; if (!RT.t) RT.t = setInterval(tickRest, 250); tickRest(); }
      else if (d.restEndMs > 0) { clearInterval(RT.t); RT.t = null; RT.end = 0; const el = $('#rest'); el.classList.add('hidden'); el.innerHTML = ''; }
      saveW(300); break;
    }
    WN.last = ''; wnSync(true);
  }
}
// What the notification should say if "Complete set" is tapped while the app is asleep (the phone starts the rest itself).
function wnAfter() {
  const w = S.active; const out = { completeRestSec: 0, restTitleAfter: 'Resting', restOverTextAfter: 'Next set' }; if (!w) return out;
  const exs = w.exercises || []; let ci = -1, cj = -1;
  for (let i = 0; i < exs.length && ci < 0; i++) { const j = exs[i].sets.findIndex(z => !z.done); if (j >= 0) { ci = i; cj = j; } }
  if (ci < 0) return out;
  out.completeRestSec = S.settings.autoRest ? (exs[ci].restSec || 0) : 0;
  let ni = -1, nj = -1;
  for (let i = ci; i < exs.length && ni < 0; i++) { const j = exs[i].sets.findIndex((z, k) => !z.done && !(i === ci && k === cj)); if (j >= 0) { ni = i; nj = j; } }
  if (ni < 0) { out.restTitleAfter = 'Rest · last set done'; out.restOverTextAfter = 'All sets done — tap to finish'; return out; }
  const nm = exById(exs[ni].exId).name, txt = `${nm} · Set ${nj + 1} of ${exs[ni].sets.length}`;
  out.restTitleAfter = `Rest · then ${nm}, set ${nj + 1} of ${exs[ni].sets.length}`; out.restOverTextAfter = txt; return out;
}
function wnPush() {
  if (WN.off || !wnNative()) return;
  const st = S.active && !UI.editingWorkoutId && S.settings.workoutNotif ? wnStatus() : null;
  if (!st) { if (WN.last !== 'stop') { WN.last = 'stop'; wnCall('stop').catch(() => { }); } return; }
  const payload = { ...st, ...wnSoundOpts(), restEndMs: RT.end > Date.now() ? RT.end : 0, restTotalMs: RT.end > Date.now() ? RT.total * 1000 : 0, remindAfterMs: 30 * 60 * 1000, canComplete: / · Set \d+ of \d+$/.test(st.title || ''), ...wnAfter() }; delete payload.short;
  // A running timed set (plank, hang…) or mobility flow uses the phone's countdown + alarm, so it still rings with the screen locked.
  if (typeof flowNative === 'function' && flowNative(payload)) { /* payload filled in by the flow runner */ }
  else if (typeof ivNative === 'function' && ivNative(payload)) { /* payload filled in by the interval runner */ }
  else if (holdOn()) {
    const hf = holdFind(), setTxt = hf ? `set ${hf.j + 1} of ${hf.x.sets.length}` : '';
    if (HT.paused) { payload.title = `Paused · ${HT.name}`; payload.restEndMs = 0; payload.restTotalMs = 0; }
    else { payload.restEndMs = HT.end; payload.restTotalMs = HT.total * 1000; payload.restTitle = `Hold · ${HT.name}${setTxt ? ', ' + setTxt : ''}`; payload.restOverTitle = `Time! ${HT.name} done`; payload.restOverText = 'Set logged — open IronLog'; }
    payload.canComplete = false; payload.completeRestSec = 0;
  }
  const key = JSON.stringify(payload); if (key === WN.last) return; WN.last = key;
  wnCall('update', payload).catch(e => { const m = String(e && e.message || e); if (/not implemented|not available|plugin/i.test(m)) WN.off = true; console.warn('workout notification', m); });
}


