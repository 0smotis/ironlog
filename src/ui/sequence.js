/* ---------- sequence timer (MASTER_PLAN §5 FlowRunner) ---------- */
// The countdown core here is shared: the single-set hold timer (ui/timers.js) runs one segment through it, and the
// mobility flow runner below runs a queue of them, with a lead-in before each drill, a side switch between sides,
// auto-advance, pause, skip and +15.
//
// A segment is a plain object: { total (s), end (ms), leadEnd (ms, 0 = no lead-in), startAt, paused: { left } | null,
// lastTick, lastLead }. `end` includes the lead-in, so the phone's alarm (restEndMs) rings when the work ends.
function cdBegin(st, sec, lead = 0, now = Date.now()) {
  Object.assign(st, { total: sec, leadEnd: lead ? now + lead * 1000 : 0, startAt: now + lead * 1000, end: now + (lead + sec) * 1000, paused: null, lastTick: 0, lastLead: 0 });
  return st;
}
function cdLeft(st) { return st.paused ? st.paused.left : Math.max(0, st.end - Date.now()); }
function cdLeading(st, now = Date.now()) { return !st.paused && !!st.leadEnd && now < st.leadEnd; }
// Pause or resume. Pausing during the lead-in drops what was left of it.
function cdPause(st, now = Date.now()) {
  if (st.paused) { st.end = now + st.paused.left; st.leadEnd = 0; st.paused = null; st.lastTick = 0; }
  else { st.paused = { left: Math.max(0, st.end - now - (st.leadEnd > now ? st.leadEnd - now : 0)) }; st.leadEnd = 0; }
}
function cdAdj(st, d) { if (st.paused) st.paused.left += d * 1000; else st.end += d * 1000; st.total = Math.max(1, st.total + d); st.lastTick = 0; }
// Advances the sounds and reports where the segment is:
// { phase: 'paused' | 'lead' | 'run' | 'over', secs, left, pct, started (the lead-in just ended) }
function cdStep(st, now = Date.now()) {
  if (st.paused) return { phase: 'paused', secs: Math.ceil(st.paused.left / 1000), left: st.paused.left, pct: 1 - st.paused.left / (st.total * 1000) };
  if (st.leadEnd && now < st.leadEnd) {
    const s = Math.ceil((st.leadEnd - now) / 1000);
    if (st.lastLead !== s) { st.lastLead = s; if (appOnScreen() && st.ticks !== false) playSnd('tick', 0.7, st.ticks === true); }
    return { phase: 'lead', secs: s, left: st.total * 1000, pct: 0 };
  }
  let started = false;
  if (st.leadEnd) { st.leadEnd = 0; started = true; if (appOnScreen()) { playSnd('set', 0.9); vibe('short'); } }
  const left = Math.max(0, st.end - now), s = Math.ceil(left / 1000);
  if (s >= 1 && s <= 3 && left > 0 && st.lastTick !== s && left < s * 1000 - 50) { st.lastTick = s; if (st.ticks == null) sfx.tick(); else if (st.ticks && appOnScreen()) playSnd('tick', 0.7, true); }
  return { phase: left <= 0 ? 'over' : 'run', secs: s, left, pct: clamp(1 - left / (st.total * 1000), 0, 1), started };
}

/* ---------- mobility flow runner ---------- */
// UI.flow = { wid, title, context ('pre'|'post'|'standalone'), mode, roles, queue: [{ slotId, exId }], idx, j (set index),
//             phase ('run'|'wait'|'done'), leadKind ('next'|'switch'), seg, auto, done, startAt, t }
// Each queue item is a workout exercise (found by slotId, so moving exercises can't confuse it); its sets are the
// sides (or rounds). Steps never start the rest timer, and sets are logged without PR checks.
function flowOn() { return !!(UI.flow && UI.flow.phase !== 'done' && flowW()); }
function flowW() { return UI.flow && S.active && S.active.id === UI.flow.wid && !UI.editingWorkoutId ? S.active : null; }
function flowX(it) { const w = flowW(); return w && it ? w.exercises.find(x => x.slotId === it.slotId) || null : null; }
function flowSetIdx(x) { return x ? x.sets.findIndex(s => !s.done) : -1; }
function flowItemSec(x, j) {
  if (exById(x.exId).type === 'dur') return Math.max(5, +x.sets[j].reps || 30);
  if (x.step && +x.step.sec > 0) return Math.max(5, +x.step.sec);
  const d = mobDrill(x.exId); return d ? d.mob.sec : 40;
}
function flowPerSide(x) { if (!x || x.sets.length !== 2) return false; if (x.step) return x.step.sides === 2; const d = mobDrill(x.exId); return !!(d && d.mob.perSide); }
function flowSideLabel(x, j) { if (!x || x.sets.length < 2) return ''; return flowPerSide(x) ? (j === 0 ? 'Left side' : 'Right side') : `Round ${j + 1} of ${x.sets.length}`; }
function flowCue(exId) { const d = mobDrill(exId); return d ? d.mob.cue || '' : ''; }
function flowRemainingSec() {
  const F = UI.flow; if (!F) return 0; let s = 0;
  F.queue.forEach((it, i) => {
    if (i < F.idx) return; const x = flowX(it); if (!x) return;
    x.sets.forEach((z, j) => { if (z.done) return; if (i === F.idx && j === F.j && F.phase === 'run') s += F.seg.open ? Math.max(0, F.seg.total - flowOpenEl(F.seg) / 1000) : cdLeft(F.seg) / 1000; else s += flowItemSec(x, j) + mobLeadSec(j > 0 ? 'switch' : 'next'); });
  });
  return s;
}

// No-timer mode (settings.mobility.timer 'none'): the segment gets open: true. The lead-in still counts down, then a
// clock counts up from startAt until Done is tapped; it never ends by itself and the phone's alarm is not set.
// paused: { el } holds the time already done while paused.
function flowOpenEl(st, now = Date.now()) { return st.paused ? (st.paused.el ?? 0) : st.leadEnd && now < st.leadEnd ? 0 : Math.max(0, now - st.startAt); }
function flowOpenStep(st, now = Date.now()) {
  if (st.paused) return { phase: 'paused', secs: Math.floor(flowOpenEl(st, now) / 1000), el: flowOpenEl(st, now), pct: 0 };
  let started = false;
  if (st.leadEnd) { const r = cdStep(st, now); if (r.phase === 'lead') return r; started = true; } // lead-in ticks and the start sound
  const el = flowOpenEl(st, now);
  return { phase: 'run', secs: Math.floor(el / 1000), el, pct: clamp(el / (Math.max(1, st.total) * 1000), 0, 1), started };
}
function flowSegStep(st) { return st.open ? flowOpenStep(st) : cdStep(st); }
function flowSegPause(st, now = Date.now()) {
  if (!st.open) { cdPause(st, now); return; }
  if (st.paused) { st.startAt = now - (st.paused.el ?? 0); st.paused = null; st.leadEnd = 0; }
  else { st.paused = { el: flowOpenEl(st, now) }; st.leadEnd = 0; }
}
// Switches the drill on screen between counting down and no timer, keeping the time already done.
function flowSegSetOpen(st, open, now = Date.now()) {
  if (!!st.open === open) return;
  const leading = !st.paused && st.leadEnd && now < st.leadEnd;
  if (open) {
    if (!leading) { const done = st.paused ? Math.max(0, st.total * 1000 - st.paused.left) : Math.max(0, now - (st.end - st.total * 1000)); if (st.paused) st.paused = { el: done }; else st.startAt = now - done; }
    st.open = true;
  } else {
    const done = leading ? 0 : flowOpenEl(st, now);
    if (st.paused) st.paused = { left: Math.max(1000, st.total * 1000 - done) };
    else st.end = leading ? st.startAt + st.total * 1000 : Math.max(now + 1000, now - done + st.total * 1000);
    st.open = false; st.lastTick = 0;
  }
}

// Starts (or resumes) a flow over the active workout's mobility exercises. o: { roles, title, context, mode }
// A mobility session runs every exercise; a lifting session runs only the exercises with those roles.
function flowStart(o = {}) {
  const w = S.active; if (!w || UI.editingWorkoutId) return false;
  if (ensureSlots(w.exercises)) saveW(300);
  const all = workoutKind(w) === 'mobility', roles = o.roles || MOB_ROLES;
  const queue = w.exercises.filter(x => (all || roles.includes(x.role)) && x.sets.some(s => !s.done)).map(x => ({ slotId: x.slotId, exId: x.exId }));
  if (!queue.length) { toast('Nothing left to do in this flow'); return false; }
  if (holdOn()) holdClear();
  if (RT.end) stopRest();
  primeAudio(); flowStop(true);
  UI.flow = { wid: w.id, title: o.title || w.name, context: o.context || (all ? 'standalone' : 'pre'), mode: o.mode || '', roles: all ? null : roles, queue, idx: 0, j: 0, phase: 'run', leadKind: 'next', seg: {}, auto: false, done: 0, hist: [], startAt: Date.now(), t: null };
  flowBegin('next', false);
  go('flow');
  return true;
}
function flowStop(quiet) { const F = UI.flow; if (F) clearInterval(F.t); UI.flow = null; if (!quiet) { WN.last = ''; wnSync(true); } }
function flowBegin(kind, paint = true) {
  const F = UI.flow; if (!F) return;
  const x = flowX(F.queue[F.idx]); if (!x) { flowAdvance({ skip: true }); return; }
  F.j = flowSetIdx(x); F.leadKind = kind; F.phase = 'run'; F.auto = false;
  cdBegin(F.seg, flowItemSec(x, F.j), mobLeadSec(kind));
  F.seg.open = mobTimerOff();
  const tk = (S.settings.mobility || {}).ticks; F.seg.ticks = tk === 'on' ? true : tk === 'off' ? false : null;
  clearInterval(F.t); F.t = setInterval(flowTick, 200);
  if (paint) flowRender();
  WN.last = ''; wnSync(true);
}
function flowTick() {
  const F = UI.flow; if (!F || F.phase !== 'run') return;
  if (!flowW()) { flowStop(); return; }
  const x = flowX(F.queue[F.idx]);
  if (!x) { flowAdvance({ skip: true }); return; } // removed by hand
  if (!x.sets[F.j] || x.sets[F.j].done) { flowAdvance({ resync: true }); return; } // ticked off by hand
  const r = flowSegStep(F.seg); flowPaint(r, x);
  if (r.phase === 'over') flowComplete(true);
}
// Logs the current side: full = the countdown ran out; otherwise "Done" was tapped and the time actually held is logged.
function flowComplete(full) {
  const F = UI.flow, x = flowX(F.queue[F.idx]), now = Date.now();
  const late = full && now - F.seg.end > 2000;
  if (x && x.sets[F.j] && !x.sets[F.j].done) {
    const s = x.sets[F.j];
    flowRemember({ reps: s.reps, doneAt: s.doneAt, pr: s.pr });
    if (exById(x.exId).type === 'dur') s.reps = full ? F.seg.total : Math.max(1, Math.round(F.seg.open ? flowOpenEl(F.seg) / 1000 : F.seg.total - cdLeft(F.seg) / 1000));
    s.done = true; s.doneAt = late ? F.seg.end : now; s.pr = []; F.done++;
    saveW(300);
  }
  if (!late && appOnScreen()) mobDrillEndCue();
  flowAdvance({ late });
}
// Next side of the same drill, else the next drill with something left. While the phone is locked (a late tick
// with the page hidden) the flow waits and the next step starts when IronLog is back on screen; with guided mode
// off it waits for "Next" every time.
function flowAdvance(o = {}) {
  const F = UI.flow; if (!F) return;
  if (!F._kept) flowRemember(null); F._kept = false;
  let kind = 'switch';
  if (flowSetIdx(flowX(F.queue[F.idx])) < 0 || o.skip) {
    kind = 'next'; F.idx++;
    while (F.idx < F.queue.length && flowSetIdx(flowX(F.queue[F.idx])) < 0) F.idx++;
  }
  if (F.idx >= F.queue.length) { flowFinishAll(); return; }
  const hidden = !appOnScreen();
  if ((o.late && hidden) || (S.settings.mobility.guided === false && !o.skip && !o.resync)) {
    clearInterval(F.t); F.phase = 'wait'; F.leadKind = kind; F.auto = !!(o.late && hidden);
    const x = flowX(F.queue[F.idx]); F.j = flowSetIdx(x);
    flowRender(); WN.last = ''; wnSync(true); return;
  }
  flowBegin(kind);
}
// Back: each step the runner leaves is remembered (with the set as it was before it was logged), so a Done or
// Skip tapped by mistake can be taken back, one step at a time. Not stored: it lives as long as the runner.
function flowRemember(snap) {
  const F = UI.flow; if (!F) return; F.hist = F.hist || [];
  F.hist.push({ idx: F.idx, j: F.j, snap }); if (F.hist.length > 60) F.hist.shift();
  F._kept = true;
}
function flowCanBack() { const F = UI.flow; return !!(F && F.hist && F.hist.length); }
A.flowBack = () => {
  const F = UI.flow; if (!F || !flowW() || !flowCanBack()) return;
  let x = null;
  while (F.hist.length) {
    const h = F.hist.pop(); x = flowX(F.queue[h.idx]); if (!x) continue;
    const s = x.sets[h.j];
    if (h.snap && s && s.done) {
      s.done = false; s.reps = h.snap.reps; s.pr = h.snap.pr || [];
      if (h.snap.doneAt) s.doneAt = h.snap.doneAt; else delete s.doneAt;
      F.done = Math.max(0, F.done - 1); saveW(300);
    }
    if (flowSetIdx(x) >= 0) { F.idx = h.idx; break; }
    x = null;
  }
  if (!x) { toast('Nothing to go back to'); flowRender(); return; }
  clearInterval(F.t); delete F.endAt; F._kept = false;
  primeAudio(); flowBegin('next');
  toast(`Back to ${exById(x.exId).name}${flowSideLabel(x, F.j) ? ' · ' + flowSideLabel(x, F.j) : ''}`);
};
function flowBackBtn(label = 'Back') {
  return flowCanBack() ? `<button class="btn ghost sm fback" onclick="A.flowBack()">${I.back} ${label}</button>` : '';
}
function flowFinishAll() {
  const F = UI.flow; clearInterval(F.t); F.phase = 'done'; F.endAt = Date.now();
  if (appOnScreen()) { sfx.finish(); vibe(); }
  flowRender(); WN.last = ''; wnSync(true);
}
function flowRender() { if (UI.view === 'flow') render(); else if (UI.view === 'workout' && !$('#layer').lastElementChild) render(); }
function flowPaint(r, x) {
  const t = document.getElementById('fl_t'); if (!t) return;
  const F = UI.flow, ph = document.getElementById('fl_ph'), ring = document.getElementById('fl_ring'), pb = document.getElementById('fl_pause');
  const reps = exById(x.exId).type !== 'dur' ? x.sets[F.j].reps : 0, d = mobDrill(x.exId);
  const hold = d && ['static', 'capsule', 'decompress'].includes(d.mob.style);
  const txt = r.phase === 'lead' ? String(r.secs) : fmtDur(r.secs);
  const goal = document.getElementById('fl_goal'); if (goal) goal.hidden = !F.seg.open || r.phase === 'lead';
  if (t.textContent !== txt) t.textContent = txt;
  if (ph) ph.textContent = r.phase === 'paused' ? 'Paused' : r.phase === 'lead' ? (F.leadKind === 'switch' ? 'Switch sides' : 'Get ready') : reps ? `${reps} reps` : hold ? 'Hold' : 'Move';
  if (ring) ring.style.strokeDashoffset = String(FL_C * (1 - (r.phase === 'lead' ? 0 : r.pct || 0)));
  if (pb) pb.textContent = r.phase === 'paused' ? 'Resume' : 'Pause';
  const root = document.getElementById('flowv'); if (root) root.dataset.ph = r.phase;
  const rem = document.getElementById('fl_rem'); if (rem) rem.textContent = fmtDur(flowRemainingSec());
}
const FL_C = 2 * Math.PI * 88;

/* ---- controls ---- */
A.flowPause = () => { const F = UI.flow; if (!F || F.phase !== 'run') return; flowSegPause(F.seg); flowTick(); WN.last = ''; wnSync(true); };
A.flowAdj = d => { const F = UI.flow; if (!F || F.phase !== 'run' || F.seg.open) return; cdAdj(F.seg, d); flowTick(); WN.last = ''; wnSync(true); };
// Done: during the lead-in, start now; while working, log what was held and move on.
A.flowDone = () => {
  const F = UI.flow; if (!F || F.phase !== 'run') return;
  if (cdLeading(F.seg)) { const now = Date.now(); F.seg.leadEnd = now; F.seg.startAt = now; F.seg.end = now + F.seg.total * 1000; flowTick(); WN.last = ''; wnSync(true); return; }
  flowComplete(false);
};
A.flowSkip = () => { const F = UI.flow; if (!F || F.phase === 'done') return; clearInterval(F.t); flowAdvance({ skip: true }); };
A.flowNext = () => { const F = UI.flow; if (!F || F.phase !== 'wait') return; primeAudio(); flowBegin(F.leadKind); };
A.flowMin = () => { UI.stack = []; go(S.active ? 'workout' : 'home', {}, false); };
A.flowOpen = () => { if (UI.flow && flowW()) go('flow'); };
// Resume the mobility exercises still open in the workout (after leaving the runner or reloading the page).
A.flowResume = () => {
  const w = S.active; if (!w) return;
  if (UI.flow && flowW()) { go('flow'); return; }
  if (workoutKind(w) === 'mobility') { flowStart({ title: w.name, context: 'standalone' }); return; }
  const open = r => w.exercises.some(x => x.role === r && x.sets.some(s => !s.done));
  if (open('prep')) flowStart({ roles: ['prep'], title: 'Warm-up', context: 'pre' });
  else if (open('mobility')) flowStart({ roles: ['mobility'], title: 'Cool-down', context: 'post' });
};
A.flowEnd = async () => {
  const F = UI.flow, w = flowW(); if (!F || !w) { flowStop(); A.flowMin(); return; }
  if (F.context !== 'standalone') { flowStop(); UI.stack = []; go('workout', {}, false); toast('Flow stopped · what you did is kept'); return; }
  if (F.phase === 'run' && !F.seg.paused) flowSegPause(F.seg);
  const done = w.exercises.reduce((n, x) => n + x.sets.filter(s => s.done).length, 0);
  if (!done) {
    if (await confirmDlg('End this flow?', 'Nothing has been logged yet, so the session will be discarded.', 'End flow', true)) { flowStop(); S.active = null; save('active', 'main'); UI.stack = []; go('home', {}, false); }
    else if (UI.flow && UI.flow.seg.paused) A.flowPause();
    return;
  }
  const mins = Math.max(1, Math.round((Date.now() - w.start) / 60000));
  const o = modal(`<h2>End the flow early?</h2><p class="t2" style="margin:0">You've done ${done} ${done === 1 ? 'side' : 'sides'} in ${mins} min.</p>
    <div class="stack" style="gap:8px"><button class="btn primary block" id="fe_save">Save what I did</button><button class="btn danger block" id="fe_drop">Discard the session</button><button class="btn ghost block" id="fe_keep">Keep going</button></div>`, { onClose: () => { if (UI.flow && UI.flow.seg.paused) A.flowPause(); } });
  o.querySelector('#fe_save').onclick = () => { o._onClose = null; o.remove(); flowStop(true); A.finish(true); };
  o.querySelector('#fe_drop').onclick = () => { o._onClose = null; o.remove(); flowStop(); S.active = null; save('active', 'main'); UI.stack = []; go('home', {}, false); };
  o.querySelector('#fe_keep').onclick = () => { o.remove(); if (UI.flow && UI.flow.seg.paused) A.flowPause(); };
};
// From the "flow complete" screen.
A.flowFinish = () => {
  const F = UI.flow; if (!F) { A.flowMin(); return; }
  const ctx = F.context; flowStop();
  if (ctx === 'standalone' || ctx === 'post') A.finish(true);
  else { UI.stack = []; go('workout', {}, false); }
};
document.addEventListener('visibilitychange', () => {
  const F = UI.flow; if (document.visibilityState !== 'visible' || !F) return;
  if (F.phase === 'wait' && F.auto && flowW()) flowBegin(F.leadKind);
  else if (F.phase === 'run') flowTick();
});

/* ---- alerts: Settings → Mobility can give flows their own sound, vibration and 3-2-1 ticks ---- */
// settings.mobility.sound: 'same' (the rest sound) | a REST_SOUNDS key | 'off'; .vibe: 'same' | a VIBES key | 'off';
// .ticks: 'same' | 'on' | 'off'. A sound or pattern picked here plays even if the general Sound / Vibrate switch is off.
function mobAlert() {
  const s = S.settings, m = s.mobility || {}, snd = m.sound || 'same', vb = m.vibe || 'same', tk = m.ticks || 'same';
  return {
    sound: snd === 'same' ? !!s.sound : snd !== 'off', soundId: snd === 'same' || snd === 'off' ? s.restSound || 'chime' : snd,
    countdown: tk === 'same' ? !!s.countdownTicks : tk === 'on',
    vibrate: vb === 'same' ? !!s.vibrate && s.vibePattern !== 'off' : vb !== 'off', vibePattern: vb === 'same' || vb === 'off' ? s.vibePattern || 'triple' : vb,
  };
}
function vibeNow(p) { try { if (navigator.vibrate) navigator.vibrate(VIBES[p] || VIBES.triple); } catch (e) { } }
// End of a drill or side with IronLog on screen: a short buzz as before, unless a mobility sound/vibration is picked.
function mobDrillEndCue() {
  const m = S.settings.mobility || {}, a = mobAlert();
  if ((m.vibe || 'same') === 'same') vibe('short'); else if (a.vibrate) vibeNow(a.vibePattern);
  if ((m.sound || 'same') !== 'same' && a.sound) playSnd('rest_' + a.soundId, 1, true);
}

/* ---- lock-screen banner (APK): the phone's alarm rings when the current drill ends ---- */
function flowNative(payload) {
  if (!flowOn()) return false;
  const F = UI.flow, it = F.queue[F.idx], x = flowX(it), name = exById(it.exId).name, side = flowSideLabel(x, F.j);
  payload.title = `${F.title} · drill ${F.idx + 1} of ${F.queue.length}`; payload.text = name + (side ? ' · ' + side : '');
  if (F.phase !== 'run' || F.seg.paused) { payload.restEndMs = 0; payload.restTotalMs = 0; payload.title = (F.phase === 'wait' ? 'Up next · ' : 'Paused · ') + name; }
  else if (F.seg.open) { payload.restEndMs = 0; payload.restTotalMs = 0; payload.title = 'Now · ' + name; payload.text = (side ? side + ' · ' : '') + 'no timer, tap Done in IronLog'; }
  else { Object.assign(payload, mobAlert()); payload.restEndMs = F.seg.end; payload.restTotalMs = F.seg.total * 1000; payload.restTitle = name + (side ? ' · ' + side : ''); payload.restOverTitle = `Time! ${name} done`; payload.restOverText = 'Open IronLog for the next drill'; }
  payload.canComplete = false; payload.completeRestSec = 0;
  return true;
}
// Banner buttons while a flow runs: Skip acts as Done; −15 / +15 move the end of the current drill.
function flowAction(d) {
  if (!flowOn()) return false;
  const F = UI.flow, a = d.action;
  if (a === 'restSkip') { A.flowDone(); return true; }
  if ((a === 'restMinus' || a === 'restPlus') && F.phase === 'run' && !F.seg.paused && !F.seg.open && d.restEndMs > 0) {
    const delta = Math.round((d.restEndMs - F.seg.end) / 1000); F.seg.end = d.restEndMs; F.seg.total = Math.max(1, F.seg.total + delta); F.seg.lastTick = 0; flowTick(); WN.last = ''; wnSync(true); return true;
  }
  return a === 'restSync' || a === 'complete';
}

/* ---- countdown settings: the runner's timer button and Settings → Mobility share these controls ---- */
const MOB_LEAD_OPTS = [0, 3, 5, 10, 15];
function mobTimingHTML() {
  const m = S.settings.mobility || {}, lead = mobLeadSec('next'), sw = mobLeadSec('switch'), off = mobTimerOff();
  const chips = (key, cur) => `<div class="chips">${MOB_LEAD_OPTS.map(v => `<button class="chip ${cur === v ? 'on' : ''}" onclick="A.mobTimingSet('${key}',${v})">${v ? v + ' s' : 'Off'}</button>`).join('')}<button class="chip ${MOB_LEAD_OPTS.includes(cur) ? '' : 'on'}" onclick="A.mobTimingCustom('${key}')">${MOB_LEAD_OPTS.includes(cur) ? 'Custom' : cur + ' s'}</button></div>`;
  return `<div class="stack" style="gap:6px"><span>Drill timer<div class="small muted">${off ? 'No countdown: a clock counts up and you tap Done when you\'re finished' : 'Each drill counts down and moves on by itself'}</div></span><div class="seg" style="width:auto"><button class="${off ? '' : 'on'}" onclick="A.mobTimingSet('timer','count')">Count down</button><button class="${off ? 'on' : ''}" onclick="A.mobTimingSet('timer','none')">No timer</button></div></div>
    <div class="stack" style="gap:6px"><span>Get-ready countdown<div class="small muted">Before each drill · Off starts it straight away</div></span>${chips('lead', lead)}</div>
    <div class="stack" style="gap:6px"><span>Switch sides<div class="small muted">Between the left and right side of a drill</div></span>${chips('switchLead', sw)}</div>`;
}
function mobTimingBox() { return `<div class="stack mobtiming" style="gap:12px">${mobTimingHTML()}</div>`; }
A.flowTiming = () => {
  sheet(`<h2>Countdown</h2>${mobTimingBox()}<div class="small muted">Saved for every flow · also in Settings → Mobility. Countdown lengths apply from the next drill.</div><button class="btn primary block" onclick="A.closeLayer()">Done</button>`);
};
A.mobTimingSet = (k, v) => {
  if (k === 'timer') v = v === 'none' ? 'none' : 'count'; else v = clamp(Math.round(+v || 0), 0, 60);
  S.settings.mobility = { ...S.settings.mobility, [k]: v }; save('settings', 'main');
  const F = UI.flow;
  if (k === 'timer' && F && F.phase === 'run' && flowW()) { flowSegSetOpen(F.seg, v === 'none'); WN.last = ''; wnSync(true); }
  const lay = $('#layer').lastElementChild, box = lay && lay.querySelector('.mobtiming');
  if (box) box.outerHTML = mobTimingBox(); // the runner's sheet: refresh it in place
  render();
};
A.mobTimingCustom = async k => {
  const cur = mobLeadSec(k === 'switchLead' ? 'switch' : 'next'), v = await promptDlg(k === 'lead' ? 'Get-ready countdown (seconds)' : 'Switch sides (seconds)', String(cur), '0–60');
  if (v === null || v === '') return; if (isNaN(+v)) { toast('Enter a number of seconds'); return; }
  A.mobTimingSet(k, v);
};

/* ---- the runner screen ---- */
function vFlow() {
  const F = UI.flow, w = flowW();
  if (!F || !w) { UI.flow = null; UI.view = S.active ? 'workout' : 'home'; return S.active ? vWorkout() : vHome(); }
  if (F.phase === 'done') return flowDoneHTML(F, w);
  const n = F.queue.length, it = F.queue[F.idx], x = flowX(it), ex = exById(it.exId), d = mobDrill(it.exId);
  const j = F.j >= 0 ? F.j : flowSetIdx(x), side = flowSideLabel(x, j), cue = flowCue(it.exId);
  const reps = ex.type !== 'dur' && x && x.sets[j] ? x.sets[j].reps : 0;
  const nx = F.queue.slice(F.idx + 1).find(q => flowSetIdx(flowX(q)) >= 0);
  const tgt = d ? d.mob.targets.map(t => MOB_TARGET_LABEL[t]).join(' · ') : ex.bodyPart;
  const dots = F.queue.map((q, i) => `<i class="${flowSetIdx(flowX(q)) < 0 ? 'on' : ''} ${i === F.idx ? 'cur' : ''}"></i>`).join('');
  const waiting = F.phase === 'wait';
  return `<div class="flowv" id="flowv" data-ph="${waiting ? 'wait' : 'lead'}">
    <div class="ftop"><button class="iconbtn" onclick="A.flowMin()" aria-label="Back to the workout">${I.down}</button>
      <div style="flex:1;min-width:0"><div class="eyebrow">${esc(F.title)}</div><div class="small muted">Drill ${F.idx + 1} of ${n} · <span id="fl_rem">${fmtDur(flowRemainingSec())}</span> left</div></div>
      <button class="iconbtn" onclick="A.flowTiming()" aria-label="Countdown settings">${I.timer}</button><button class="btn sm ghost" onclick="A.flowEnd()">End</button></div>
    <div class="fdots">${dots}</div>
    ${exFigure(it.exId)}
    <div class="fname">${esc(ex.name)}</div>
    <div class="row" style="gap:6px;justify-content:center;flex-wrap:wrap">${side ? `<span class="pill acc">${side}</span>` : ''}${reps ? `<span class="pill">${reps} reps</span>` : ''}<span class="pill">${esc(tgt)}</span></div>
    ${cue ? `<p class="fcue">${esc(cue)}</p>` : ''}
    ${waiting ? `<div class="fwait"><div class="small muted">${F.auto ? 'Paused while your phone was locked' : F.leadKind === 'switch' ? 'Next: the other side' : 'Ready when you are'}</div><button class="btn primary block" style="min-height:56px;font-size:17px" onclick="A.flowNext()">${I.play} ${F.leadKind === 'switch' ? 'Start the other side' : 'Start'}</button>${flowBackBtn()}</div>`
      : `<div class="fclock"><svg viewBox="0 0 200 200"><circle class="bg" cx="100" cy="100" r="88"/><circle class="fg" id="fl_ring" cx="100" cy="100" r="88" stroke-dasharray="${FL_C}" stroke-dashoffset="${FL_C}"/></svg><div class="in"><div class="fph" id="fl_ph">Get ready</div><div class="ft" id="fl_t">${F.seg.leadEnd ? Math.max(0, Math.ceil((F.seg.leadEnd - Date.now()) / 1000)) : F.seg.open ? '0:00' : fmtDur(F.seg.total)}</div><div class="small muted" id="fl_goal" ${F.seg.open && !F.seg.leadEnd ? '' : 'hidden'}>aim ${fmtDur(F.seg.total)}</div></div></div>
      <div class="fctl"><button class="btn" id="fl_pause" onclick="A.flowPause()">Pause</button>${F.seg.open ? '' : '<button class="btn" onclick="A.flowAdj(15)">+15</button>'}<button class="btn good" onclick="A.flowDone()">Done</button><button class="btn ghost" onclick="A.flowSkip()">Skip</button></div>${flowBackBtn()}`}
    ${nx ? `<div class="fnext small"><span class="muted">Next up</span> <b>${esc(exById(nx.exId).name)}</b></div>` : `<div class="fnext small muted">Last drill</div>`}
  </div>`;
}
function flowDoneHTML(F, w) {
  const drills = F.queue.filter(q => { const x = flowX(q); return x && x.sets.some(s => s.done); }).length;
  const mins = Math.max(1, Math.round(((F.endAt || Date.now()) - (F.context === 'standalone' ? w.start : F.startAt)) / 60000));
  const label = F.context === 'standalone' ? 'Finish & save' : F.context === 'post' ? 'Finish workout' : 'Start lifting';
  return `<div class="flowv done stack" style="gap:14px;text-align:center">
    <div class="eyebrow">${esc(F.title)}</div><h1 style="margin:0">Flow complete</h1>
    <div class="grid2"><div class="tile"><div class="v">${drills}</div><div class="l">Drills</div></div><div class="tile"><div class="v">${mins}<small>min</small></div><div class="l">Time</div></div></div>
    ${F.context === 'standalone' ? `<div class="small muted">+${S.settings.xp.mobility ?? 15} XP plus minutes when you save. Mobility doesn't count toward your weekly lifting target.</div>` : ''}
    <button class="btn primary block" style="min-height:52px" onclick="A.flowFinish()">${label}</button>
    ${flowBackBtn('Go back to the last drill')}
    ${F.context === 'pre' ? '' : `<button class="btn ghost block" onclick="A.flowMin()">Back to the session</button>`}
  </div>`;
}
