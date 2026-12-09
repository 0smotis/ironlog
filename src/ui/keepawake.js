/* ---- keep screen awake during a workout (best effort) ---- */
let wakeLock = null;
async function keepAwake(on) { try { if (on && S.settings.keepAwake && navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (UI.view === 'workout' || UI.view === 'flow')) keepAwake(true); });

