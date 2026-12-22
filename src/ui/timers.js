/* ---- rest timer ---- */
const RT = { end: 0, total: 0, at: 0, t: null }; // at: when it was started, so undoing the set that started it stops it too
function startRest(sec) { RT.lastTick = 0; RT.total = sec; RT.at = Date.now(); RT.end = RT.at + sec * 1000; clearInterval(RT.t); RT.t = setInterval(tickRest, 250); tickRest(); wnSync(); }
function stopRest() { clearInterval(RT.t); RT.t = null; RT.end = 0; const el = $('#rest'); el.classList.add('hidden'); el.innerHTML = ''; wnSync(); }
function tickRest() {
  const el = $('#rest'); const left = Math.max(0, RT.end - Date.now()); const s = Math.ceil(left / 1000);
  if (el.classList.contains('hidden') || !el.firstElementChild) {
    el.innerHTML = `<div class="in"><span class="t" id="rt_t"></span><div class="bar"><i id="rt_b"></i></div><button onclick="A.restAdj(-15)">−15</button><button onclick="A.restAdj(15)">+15</button><button onclick="A.restSkip()">Skip</button></div>`;
    el.classList.remove('hidden');
  }
  const t = $('#rt_t'), b = $('#rt_b'); const txt = fmtDur(s);
  if (t && t.textContent !== txt) t.textContent = txt;
  if (b) b.style.width = Math.round((1 - left / (RT.total * 1000)) * 100) + '%';
  if (s >= 1 && s <= 3 && left > 0 && RT.lastTick !== s && left < s * 1000 - 50) { RT.lastTick = s; sfx.tick(); }
  if (left <= 0) { const late = Date.now() - RT.end > 2000; stopRest(); if (!late) { beep(); toast('Rest over — next set!'); } }
}
A.restAdj = d => { RT.lastTick = 0; RT.end += d * 1000; RT.total = Math.max(1, RT.total + d); tickRest(); wnSync(); };
A.restSkip = () => {
  const { end, total } = RT; stopRest(); if (end - Date.now() < 3000) return;
  toastAct(toast('Rest skipped'), 'Undo', () => { const left = Math.ceil((end - Date.now()) / 1000); if (RT.end || holdOn() || left < 1) return; startRest(left); RT.total = total; tickRest(); }, 4000);
};
A.restSheet = () => { const opts = [30, 45, 60, 90, 120, 150, 180, 240, 300]; sheet(`<h2>Rest timer</h2><div class="chips">${opts.map(o => `<button class="chip" onclick="A.closeLayer();primeAudio();startRest(${o})">${fmtDur(o)}</button>`).join('')}</div><p class="small muted" style="margin:0">Timers start automatically after each completed set (change in Settings). Tap an exercise's rest chip to set a per-exercise rest.</p>`); };

/* ---------- hold timer: timed sets (planks, hangs, L-sits…) count down and log themselves ---------- */
// One segment of the shared sequence timer (cdBegin / cdStep / cdPause / cdAdj in ui/sequence.js); HT keeps the
// segment's fields (end, total, leadEnd, paused) that the phone banner reads.
// HT.s is the set object being timed (so reordering exercises mid-hold can't log the wrong set).
const HT = { s: null, exId: '', name: '', total: 0, end: 0, leadEnd: 0, startAt: 0, paused: null, t: null, lastTick: 0, lastLead: 0 };
function holdOn() { return !!HT.s; }
function holdBtn(s, i, j) {
  if (s.done) return `<button class="tm" disabled aria-label="Timer">${I.timer}</button>`;
  if (HT.s === s) { const lead = HT.leadEnd && Date.now() < HT.leadEnd; const txt = HT.paused ? fmtDur(Math.ceil(HT.paused.left / 1000)) : lead ? String(Math.ceil((HT.leadEnd - Date.now()) / 1000)) : fmtDur(Math.ceil(holdLeft() / 1000)); return `<button class="tm ${HT.paused ? 'paused' : 'on'}" id="htbtn" onclick="A.holdTap(${i},${j})" aria-label="${HT.paused ? 'Resume timer' : 'Pause timer'}">${txt}</button>`; }
  return `<button class="tm" onclick="A.holdTap(${i},${j})" aria-label="Start timer">${I.timer}</button>`;
}
function holdFind() { const w = S.active; if (!w || !HT.s) return null; for (let i = 0; i < w.exercises.length; i++) { const j = w.exercises[i].sets.indexOf(HT.s); if (j >= 0) return { i, j, x: w.exercises[i] }; } return null; }
function holdLeft() { return cdLeft(HT); } // countdown core: ui/sequence.js
function holdClear() { clearInterval(HT.t); Object.assign(HT, { s: null, exId: '', name: '', total: 0, end: 0, leadEnd: 0, startAt: 0, paused: null, t: null, lastTick: 0, lastLead: 0 }); const el = $('#hold'); if (el) { el.classList.add('hidden'); el.innerHTML = ''; } }
function holdTarget(i, j) { const w = S.active, x = w.exercises[i], s = x.sets[j]; if (s.reps > 0) return s.reps; const p = prevSets(x.exId, w)[j]; return p && p.reps > 0 ? p.reps : 0; }
A.holdTap = (i, j) => {
  if (UI.editingWorkoutId || !S.active) return;
  const s = S.active.exercises[i].sets[j]; if (!s || s.done) return;
  if (HT.s === s) { A.holdPause(); return; }
  const t = holdTarget(i, j); if (!t) { A.holdPick(i, j); return; }
  holdBegin(i, j, t);
};
A.holdPick = (i, j) => {
  const ex = exById(S.active.exercises[i].exId), opts = [10, 15, 20, 30, 45, 60, 90, 120, 180];
  const o = sheet(`<h2>${esc(ex.name)} · how long?</h2><div class="chips">${opts.map(v => `<button class="chip" onclick="A.closeLayer();A.holdSet(${i},${j},${v})">${fmtDur(v)}</button>`).join('')}</div>
    <div class="row" style="gap:8px"><input class="f" id="hp_in" placeholder="Custom (m:ss or seconds)" inputmode="numeric"><button class="btn primary" id="hp_go">Start</button></div>`);
  const go = () => { const v = parseDur(o.querySelector('#hp_in').value); if (!(v > 0)) { toast('Enter a time like 0:45 or 45'); return; } closeLayer(); A.holdSet(i, j, v); };
  o.querySelector('#hp_go').onclick = go; o.querySelector('#hp_in').onkeydown = e => { if (e.key === 'Enter') go(); };
};
A.holdSet = (i, j, v) => { const s = S.active && S.active.exercises[i] && S.active.exercises[i].sets[j]; if (!s) return; s.reps = v; saveW(300); holdBegin(i, j, v); };
function holdBegin(i, j, sec) {
  const x = S.active.exercises[i], s = x.sets[j];
  if (holdOn()) holdClear();
  if (RT.end) stopRest();
  if (typeof flowOn === 'function' && flowOn()) flowStop(true); // one timer at a time
  primeAudio();
  const lead = Math.max(0, +S.settings.holdLeadIn || 0);
  Object.assign(HT, { s, exId: x.exId, name: exById(x.exId).name });
  cdBegin(HT, sec, lead);
  HT.t = setInterval(tickHold, 200);
  render(); tickHold(); WN.last = ''; wnSync(true);
}
function holdBar() {
  let el = $('#hold'); if (!el) return null;
  if (el.classList.contains('hidden') || !el.firstElementChild) {
    el.innerHTML = `<div class="in"><div style="min-width:70px"><span class="t" id="ht_t"></span><div class="small" id="ht_l" style="opacity:.75;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px"></div></div><div class="bar"><i id="ht_b"></i></div><button id="ht_p" onclick="A.holdPause()">Pause</button><button onclick="A.holdAdj(15)">+15</button><button onclick="A.holdDone()">Done</button><button onclick="A.holdStop()" aria-label="Cancel timer">✕</button></div>`;
    el.classList.remove('hidden');
  }
  return el;
}
function tickHold() {
  if (!holdOn()) return;
  if (!holdFind()) { holdClear(); render(); return; }
  holdBar();
  const t = $('#ht_t'), l = $('#ht_l'), b = $('#ht_b'), p = $('#ht_p'), btn = document.getElementById('htbtn');
  if (p) p.textContent = HT.paused ? 'Resume' : 'Pause';
  const r = cdStep(HT); // lead-in ticks, start sound, 3-2-1 ticks (ui/sequence.js)
  if (r.phase === 'paused') { if (l) l.textContent = 'Paused · ' + HT.name; return; }
  if (r.phase === 'lead') {
    if (t) t.textContent = String(r.secs); if (l) l.textContent = 'Get ready · ' + HT.name; if (b) b.style.width = '0%';
    if (btn) btn.textContent = r.secs;
    return;
  }
  const txt = fmtDur(r.secs);
  if (t && t.textContent !== txt) t.textContent = txt;
  if (l) l.textContent = HT.name;
  if (b) b.style.width = Math.round((1 - r.left / (HT.total * 1000)) * 100) + '%';
  if (btn && btn.textContent !== txt) btn.textContent = txt;
  if (r.phase === 'over') holdFinish(true);
}
// full = the countdown ran out; otherwise "Done" was tapped and the time actually held is logged.
function holdFinish(full) {
  const f = holdFind(); const s = HT.s, end = HT.end, name = HT.name;
  const late = full && Date.now() - end > 2000;
  const held = full ? HT.total : Math.max(1, Math.round(HT.total - holdLeft() / 1000));
  const started = !HT.leadEnd || Date.now() >= HT.leadEnd || HT.paused;
  holdClear();
  if (!f || s.done) { render(); wnSync(true); return; }
  if (!full && !started) { render(); WN.last = ''; wnSync(true); return; }
  s.reps = held;
  if (full && !late) beep();
  A.toggleDone(f.i, f.j);
  if (late && s.done) { s.doneAt = end; saveW(300); }
  if (!s.pr || !s.pr.length) toast(`${name}: ${fmtDur(held)} logged`);
  WN.last = ''; wnSync(true);
}
A.holdPause = () => {
  if (!holdOn()) return;
  cdPause(HT);
  tickHold(); render(); WN.last = ''; wnSync(true);
};
A.holdAdj = d => { if (!holdOn()) return; cdAdj(HT, d); if (HT.s) { HT.s.reps = HT.total; saveW(300); } tickHold(); WN.last = ''; wnSync(true); };
A.holdDone = () => { if (holdOn()) holdFinish(false); };
A.holdStop = () => {
  if (!holdOn()) return; const { s, exId, name, total } = HT, left = holdLeft(); holdClear(); render(); WN.last = ''; wnSync(true);
  // Undo brings the countdown back paused where it was, to resume when you're in position again
  toastAct(toast('Timer cancelled'), 'Undo', () => {
    if (holdOn() || s.done) return; Object.assign(HT, { s, exId, name, total, paused: { left: Math.min(left, total * 1000) } }); if (!holdFind()) { holdClear(); return; }
    HT.t = setInterval(tickHold, 200); render(); tickHold(); WN.last = ''; wnSync(true);
  }, 4000);
};

