/* ====================== INTERVAL BLOCKS: editor + runner (Phase 4A) ====================== */
// BlockEditor (routine editor): wrap neighbouring exercises into a circuit, intervals, Tabata, EMOM or AMRAP block.
// IntervalRunner (workout): plays a block's timeline (domain/blocks.js blockSegments) on the shared countdown core
// (ui/sequence.js cdBegin/cdStep/cdPause/cdAdj) and logs one set per round. The clock runs on absolute times:
// each timed segment starts when the previous one ended, so a phone that slept through segments catches up on
// return instead of pausing the interval (EMOM rounds still open then are logged as missed).

/* ---------- editor ---------- */
function tBlockSync(t) {
  // drop slot ids that left the routine, empty blocks, and give block slots one set per round
  const ids = new Set(t.exercises.map(x => x.slotId));
  t.blocks = (t.blocks || []).map(b => ({ ...b, slotIds: (b.slotIds || []).filter(id => ids.has(id)) })).filter(b => b.slotIds.length);
  t.blocks.forEach(b => { syncBlockSets(normBlock(b), t.exercises); t.exercises.forEach(x => { if (b.slotIds.includes(x.slotId)) x.ss = 0; }); });
  if (!t.blocks.length) delete t.blocks;
}
// Label shown above the first exercise of a block in the routine editor.
function tBlockHead(t, x, i) {
  const b = blockOf(x.slotId, t.blocks); if (!b) return '';
  const first = t.exercises.findIndex(y => b.slotIds.includes(y.slotId)); if (first !== i) return '';
  const nb = normBlock(b), n = blockSlots(nb, t.exercises).length, k = t.blocks.indexOf(b);
  return `<div class="blockhead"><div style="flex:1;min-width:0"><b>${esc(blockLabel(nb))}</b><div class="small muted">${n} exercise${n === 1 ? '' : 's'} · ~${Math.max(1, Math.round(blockSec(nb, t.exercises) / 60))} min</div></div><button class="btn xs" onclick="A.blockEdit(${k})">Edit</button></div>`;
}
function blockEditorHTML(t) {
  const n = t.exercises.length;
  return `<div class="card stack" style="gap:8px"><div class="row between"><div class="eyebrow">Intervals & circuits</div>${n ? `<button class="btn xs" onclick="A.blockNew()">${I.plus} New block</button>` : ''}</div>
    <div class="small muted">${(t.blocks || []).length ? 'Start a block from the workout screen and the runner times every round for you.' : 'Wrap exercises into a circuit, intervals, Tabata, EMOM or AMRAP. Each round logs one set per exercise.'}</div></div>`;
}
// The block sheet: kind, the exercises in it, and its timing. k = index of the block being edited, or -1 for new.
A.blockNew = () => { const t = UI.tmplEdit; ensureSlots(t.exercises); const free = t.exercises.filter(x => !blockOf(x.slotId, t.blocks)); if (!free.length) { toast('Every exercise is already in a block'); return; } UI.blkEdit = { k: -1, b: normBlock({ kind: 'circuit', slotIds: [] }) }; blockSheet(); };
A.blockEdit = k => { const t = UI.tmplEdit; ensureSlots(t.exercises); UI.blkEdit = { k, b: normBlock(t.blocks[k]) }; blockSheet(); };
function blockSheet() {
  const t = UI.tmplEdit, E = UI.blkEdit, b = E.b;
  const field = (id, label, v, hint, time) => `<div class="row between"><span>${label}${hint ? `<div class="small muted">${hint}</div>` : ''}</span><input class="f" id="${id}" type="${time ? 'text' : 'number'}" inputmode="numeric" style="width:84px;min-height:36px;text-align:center" value="${time ? fmtDur(v) : v}"></div>`;
  const rows = t.exercises.map((x, i) => {
    const other = blockOf(x.slotId, (t.blocks || []).filter((_, j) => j !== E.k)), on = b.slotIds.includes(x.slotId);
    return `<label class="row" style="gap:10px;${other ? 'opacity:.45' : ''}"><input type="checkbox" ${on ? 'checked' : ''} ${other ? 'disabled' : ''} onchange="A.blockPick('${x.slotId}',this.checked)"><span style="flex:1">${esc(exById(x.exId).name)}</span>${other ? '<span class="small muted">in another block</span>' : ''}</label>`;
  }).join('');
  sheet(`<h2>${E.k < 0 ? 'New block' : 'Edit block'}</h2>
    <div class="seg" style="flex-wrap:wrap">${BLOCK_KIND_ORDER.map(k => `<button class="${b.kind === k ? 'on' : ''}" onclick="A.blockKind('${k}')">${BLOCK_KINDS[k].label}</button>`).join('')}</div>
    <div class="small muted">${{ circuit: 'Every exercise in turn, then rest and go again. Rep sets wait for you; timed sets count down.', intervals: 'Work and rest on the clock, every exercise each round.', tabata: '20 s hard, 10 s rest, 8 rounds: 4 minutes per exercise.', emom: 'A new round starts every minute. Finish your reps and rest for what is left; the clock never waits.', amrap: 'As many rounds as you can before the time is up. Tap Round done after each one.' }[b.kind]}</div>
    <div class="stack" style="gap:6px">${rows}</div>
    ${b.kind === 'amrap' ? field('bk_cap', 'Time cap (m:ss)', b.capSec, '', true) : field('bk_rounds', b.kind === 'emom' ? 'Minutes' : 'Rounds', b.rounds)}
    ${b.kind === 'intervals' || b.kind === 'tabata' ? field('bk_work', 'Work (seconds)', b.workSec) + field('bk_rest', 'Rest (seconds)', b.restSec) : ''}
    ${b.kind === 'emom' ? field('bk_work', 'Round every (seconds)', b.workSec, '60 for a classic EMOM') : ''}
    ${b.kind === 'circuit' ? field('bk_rest', 'Rest between exercises (s)', b.restSec) + field('bk_rrest', 'Rest between rounds (s)', b.roundRestSec) : ''}
    <div class="row" style="gap:8px">${E.k >= 0 ? `<button class="btn danger block" onclick="A.blockDel()">Remove block</button>` : ''}<button class="btn primary block" onclick="A.blockSave()">Save block</button></div>`, { onClose: () => { UI.blkEdit = null; } });
}
function blockRead() {
  const b = UI.blkEdit.b, v = id => { const el = document.getElementById(id); return el ? el.value.trim() : null; };
  const r = v('bk_rounds'); if (r != null) b.rounds = +r; const w = v('bk_work'); if (w != null) b.workSec = +w;
  const rs = v('bk_rest'); if (rs != null) b.restSec = +rs; const rr = v('bk_rrest'); if (rr != null) b.roundRestSec = +rr;
  const c = v('bk_cap'); if (c != null) b.capSec = parseDur(c);
  return b;
}
function blockReopen() { const keep = UI.blkEdit; closeLayer(); UI.blkEdit = keep; blockSheet(); }
A.blockKind = k => { blockRead(); const b = UI.blkEdit.b; UI.blkEdit.b = normBlock({ id: b.id, kind: k, slotIds: b.slotIds }); blockReopen(); };
A.blockPick = (id, on) => { const b = blockRead(); b.slotIds = on ? [...new Set([...b.slotIds, id])] : b.slotIds.filter(s => s !== id); };
A.blockSave = () => {
  const t = UI.tmplEdit, E = UI.blkEdit; const b = normBlock(blockRead());
  if (!b.slotIds.length) { toast('Pick at least one exercise'); return; }
  // keep the block's exercises together, in routine order, starting where its first one sits
  const inB = t.exercises.filter(x => b.slotIds.includes(x.slotId)), at = t.exercises.findIndex(x => b.slotIds.includes(x.slotId));
  const rest = t.exercises.filter(x => !b.slotIds.includes(x.slotId)); const before = t.exercises.slice(0, at).filter(x => !b.slotIds.includes(x.slotId)).length;
  rest.splice(before, 0, ...inB); t.exercises = rest;
  t.blocks = (t.blocks || []).slice(); if (E.k >= 0) t.blocks[E.k] = b; else t.blocks.push(b);
  tBlockSync(t); UI.blkEdit = null; closeLayer(); render();
};
A.blockDel = () => { const t = UI.tmplEdit, E = UI.blkEdit; if (E.k >= 0) t.blocks.splice(E.k, 1); tBlockSync(t); UI.blkEdit = null; closeLayer(); render(); };

/* ---------- workout: block header with Start ---------- */
function ivBlockHead(w, x, i, editing) {
  const b = blockOf(x.slotId, w.blocks); if (!b) return '';
  const nb = normBlock(b), first = w.exercises.findIndex(y => nb.slotIds.includes(y.slotId)); if (first !== i) return '';
  const done = blockRoundsDone(nb, w.exercises), total = nb.kind === 'amrap' ? null : nb.rounds;
  const running = UI.iv && UI.iv.bid === b.id && UI.iv.phase !== 'done';
  const allDone = total != null && done >= total;
  return `<div class="blockhead live"><div style="flex:1;min-width:0"><b>${esc(blockLabel(nb))}</b><div class="small muted">${total != null ? `${done}/${total} rounds` : `${done} round${done === 1 ? '' : 's'}`} · ~${Math.max(1, Math.round(blockSec(nb, w.exercises) / 60))} min</div></div>
    ${editing ? '' : running ? `<button class="btn sm primary" onclick="A.ivOpen()">${I.play} Open</button>` : allDone ? `<span class="pill good">Done</span>` : `<button class="btn sm primary" onclick="A.ivStart('${b.id}')">${I.play} ${done ? 'Resume' : 'Start'}</button>`}</div>`;
}
function ivPill(w, x) { const b = blockOf(x.slotId, w.blocks); return b ? ` <span class="pill info">${esc((BLOCK_KINDS[b.kind] || BLOCK_KINDS.circuit).label)}</span>` : ''; }

/* ---------- runner ---------- */
// UI.iv = { wid, bid, title, segs, idx, seg (countdown), phase ('run' | 'open' | 'done'), openAt, t, startAt, endAt,
//           emomTapped: { [r]: true }, missed: [{ slotId, r }], hist (steps Back can take back, see ivRemember) }
function ivW() { const I_ = UI.iv; return I_ && S.active && S.active.id === I_.wid && !UI.editingWorkoutId ? S.active : null; }
function ivB() { const w = ivW(); return w ? normBlock((w.blocks || []).find(b => b.id === UI.iv.bid) || {}) : null; }
function ivX(slotId) { const w = ivW(); return w ? w.exercises.find(x => x.slotId === slotId) || null : null; }
function ivOn() { return !!(UI.iv && UI.iv.phase !== 'done' && ivW()); }
// A segment is already done when every set it would log is done (so a resumed block picks up where it was).
// w: the workout (the runner's own, unless given — A.ivStart asks before the runner exists).
function ivSegDone(sg, w = ivW()) {
  const find = id => w ? w.exercises.find(x => x.slotId === id) || null : null;
  if (sg.t === 'work') { const x = find(sg.slotId); return !x || !x.sets[sg.r] || x.sets[sg.r].done; }
  if (sg.t === 'emom') return sg.slotIds.every(id => { const x = find(id); return !x || !x.sets[sg.r] || x.sets[sg.r].done; });
  return false;
}
A.ivStart = bid => {
  const w = S.active; if (!w || UI.editingWorkoutId) return;
  const raw = (w.blocks || []).find(b => b.id === bid); if (!raw) return;
  const b = normBlock(raw); if (syncBlockSets(b, w.exercises, true)) saveW(300);
  const segs = blockSegments(b, w.exercises); if (!segs.length) { toast('This block has no exercises left'); return; }
  let idx = 0; while (idx < segs.length && (segs[idx].t === 'rest' || ivSegDone(segs[idx], w))) idx++;
  if (idx >= segs.length) { toast('Every round of this block is logged'); return; }
  if (typeof holdOn === 'function' && holdOn()) holdClear();
  if (RT.end) stopRest();
  if (typeof flowOn === 'function' && flowOn()) flowStop(true);
  primeAudio(); ivStop(true);
  UI.iv = { wid: w.id, bid, title: blockLabel(b), segs, idx, seg: {}, phase: 'run', openAt: 0, t: null, startAt: Date.now(), endAt: 0, emomTapped: {}, missed: [], hist: [] };
  ivBegin(Date.now(), FLOW_LEAD);
  go('iv');
};
function ivStop(quiet) { const I_ = UI.iv; if (I_) clearInterval(I_.t); UI.iv = null; if (!quiet) { WN.last = ''; wnSync(true); } }
// Starts segment idx at time `at` (the end of the previous one, so the clock is continuous).
function ivBegin(at = Date.now(), lead = 0) {
  const I_ = UI.iv; if (!I_) return;
  const sg = I_.segs[I_.idx];
  if (sg.t === 'work' && sg.sec == null) { I_.phase = 'open'; I_.openAt = at; }
  else { I_.phase = 'run'; cdBegin(I_.seg, sg.sec, lead, at); }
  clearInterval(I_.t); I_.t = setInterval(ivTick, 200);
  ivRender(); WN.last = ''; wnSync(true);
}
// Logs what segment idx did, at time `at`. full: its countdown ran out (vs Done tapped early).
function ivLog(sg, at, full) {
  const w = ivW(), I_ = UI.iv; if (!w) return;
  if (sg.t === 'work') {
    const x = ivX(sg.slotId); if (!x || !x.sets[sg.r] || x.sets[sg.r].done) return;
    const timed = exById(x.exId).type === 'dur';
    let reps; if (timed) reps = sg.sec == null ? Math.max(1, Math.round((at - I_.openAt) / 1000)) : full ? sg.sec : Math.max(1, Math.round(sg.sec - cdLeft(I_.seg) / 1000));
    blockMarkSet(w, x, sg.r, at, reps);
  } else if (sg.t === 'emom' && !I_.emomTapped[sg.r]) {
    sg.slotIds.forEach(id => { const x = ivX(id); if (x && x.sets[sg.r] && !x.sets[sg.r].done) I_.missed.push({ slotId: id, r: sg.r }); });
  }
  saveW(300);
}
// Moves to the next segment that still has something to do, starting it at `at`.
function ivNext(at) {
  const I_ = UI.iv; I_.idx++;
  while (I_.idx < I_.segs.length && I_.segs[I_.idx].t !== 'rest' && ivSegDone(I_.segs[I_.idx]) && I_.segs[I_.idx].t !== 'emom') I_.idx++;
  // a trailing rest after the last thing to do is still played (Tabata is 4:00)
  if (I_.idx >= I_.segs.length) { ivFinishAll(at); return; }
  ivBegin(at, 0);
}
function ivTick() {
  const I_ = UI.iv; if (!I_ || I_.phase === 'done') return;
  if (!ivW()) { ivStop(); return; }
  if (I_.phase === 'open') { ivPaint(); return; }
  // catch up: every timed segment that has already ended is logged at its own end time
  let guard = 0;
  while (I_.phase === 'run' && !I_.seg.paused && Date.now() >= I_.seg.end && guard++ < 500) {
    const sg = I_.segs[I_.idx], end = I_.seg.end, late = Date.now() - end > 1500;
    if (!late && appOnScreen()) { if (sg.t === 'rest' || sg.t === 'emom') { sfx.set(); vibe('short'); } else { beep(); } }
    ivRemember(sg.t === 'rest'); ivLog(sg, end, true); ivNext(end);
    if (!UI.iv || UI.iv.phase !== 'run') return;
  }
  const r = cdStep(I_.seg); ivPaint(r);
}
function ivFinishAll(at = Date.now()) {
  const I_ = UI.iv; clearInterval(I_.t); I_.phase = 'done'; I_.endAt = at;
  if (appOnScreen()) { sfx.finish(); vibe(); }
  ivRender(); WN.last = ''; wnSync(true);
}
function ivRender() { if (UI.view === 'iv') render(); else if (UI.view === 'workout' && !$('#layer').lastElementChild) render(); }
function ivRemainingSec() {
  const I_ = UI.iv; if (!I_) return 0; let s = 0;
  I_.segs.forEach((sg, i) => { if (i < I_.idx) return; if (i === I_.idx) s += I_.phase === 'run' ? cdLeft(I_.seg) / 1000 : 0; else s += sg.sec != null ? sg.sec : blockWorkGuess(ivX(sg.slotId) || { exId: '' }, (ivX(sg.slotId) || { sets: [] }).sets[sg.r]); });
  return s;
}
function ivPaint(r) {
  const t = document.getElementById('iv_t'); if (!t) return;
  const I_ = UI.iv, sg = I_.segs[I_.idx], ph = document.getElementById('iv_ph'), ring = document.getElementById('iv_ring'), pb = document.getElementById('iv_pause');
  let txt, pct = 0, label;
  if (I_.phase === 'open') { txt = fmtDur((Date.now() - I_.openAt) / 1000); label = 'Go · tap Done'; pct = 0; }
  else { txt = r.phase === 'lead' ? String(r.secs) : fmtDur(r.secs); pct = r.phase === 'lead' ? 0 : r.pct || 0; label = r.phase === 'paused' ? 'Paused' : r.phase === 'lead' ? 'Get ready' : sg.t === 'rest' ? sg.label || 'Rest' : sg.t === 'emom' ? (I_.emomTapped[sg.r] ? 'Done · rest' : 'Work') : sg.t === 'amrap' ? 'As many rounds as possible' : 'Work'; }
  if (t.textContent !== txt) t.textContent = txt;
  if (ph && ph.textContent !== label) ph.textContent = label;
  if (ring) ring.style.strokeDashoffset = String(FL_C * (1 - pct));
  if (pb) pb.textContent = r && r.phase === 'paused' ? 'Resume' : 'Pause';
  const root = document.getElementById('ivv'); if (root) root.dataset.ph = I_.phase === 'open' ? 'run' : sg.t === 'rest' || (sg.t === 'emom' && I_.emomTapped[sg.r]) ? 'rest' : r ? r.phase : 'run';
  const rem = document.getElementById('iv_rem'); if (rem) rem.textContent = fmtDur(ivRemainingSec());
  const am = document.getElementById('iv_am'); if (am && sg.t === 'amrap') am.textContent = String(blockRoundsDone(ivB(), ivW().exercises));
}

/* ---- controls ---- */
A.ivPause = () => { const I_ = UI.iv; if (!I_ || I_.phase !== 'run') return; cdPause(I_.seg); ivTick(); WN.last = ''; wnSync(true); };
A.ivAdj = d => { const I_ = UI.iv; if (!I_ || I_.phase !== 'run') return; cdAdj(I_.seg, d); ivTick(); WN.last = ''; wnSync(true); };
// Done: open set → log it; timed work → log the time worked and move on; lead-in → start now; EMOM → this round's
// sets are done (rest for the rest of the minute); AMRAP → one more round; rest → skip the rest.
A.ivDone = () => {
  const I_ = UI.iv; if (!I_ || I_.phase === 'done') return; const now = Date.now(), sg = I_.segs[I_.idx];
  if (I_.phase === 'run' && cdLeading(I_.seg)) { I_.seg.leadEnd = now; I_.seg.startAt = now; I_.seg.end = now + I_.seg.total * 1000; ivTick(); WN.last = ''; wnSync(true); return; }
  if (sg.t === 'emom') { if (I_.emomTapped[sg.r]) return; ivRemember(); const w = ivW(); I_.emomTapped[sg.r] = true; sg.slotIds.forEach(id => { const x = ivX(id); if (x && x.sets[sg.r] && !x.sets[sg.r].done) blockMarkSet(w, x, sg.r, now); }); saveW(300); sfx.set(); ivRender(); return; }
  if (sg.t === 'amrap') { ivRemember(); amrapRound(ivW(), ivB(), now); saveW(300); sfx.set(); vibe('short'); ivRender(); return; }
  if (I_.phase === 'run' && I_.seg.paused) cdPause(I_.seg, now);
  ivRemember(); ivLog(sg, now, false); if (sg.t !== 'rest' && appOnScreen()) sfx.set(); ivNext(now);
};
A.ivSkip = () => { const I_ = UI.iv; if (!I_ || I_.phase === 'done') return; clearInterval(I_.t); ivRemember(); const sg = I_.segs[I_.idx]; if (sg.t === 'emom') ivLog(sg, Date.now(), true); ivNext(Date.now()); };
// Back: every segment the runner leaves (and every round tapped) is remembered with the block's sets as they were, so a
// Done, Round done or Skip tapped by mistake can be taken back one at a time. auto: a rest that simply ran out is
// passed over on the way back. Lives as long as the runner.
function ivRemember(auto = false) {
  const I_ = UI.iv, w = ivW(); if (!w) return;
  I_.hist.push({ idx: I_.idx, auto, tapped: { ...I_.emomTapped }, missed: I_.missed.slice(), sets: JSON.stringify(blockSlots(ivB(), w.exercises).map(x => [x.slotId, x.sets])) });
  if (I_.hist.length > 60) I_.hist.shift();
}
A.ivBack = () => {
  const I_ = UI.iv; if (!I_ || !ivW()) return;
  let h; do h = I_.hist.pop(); while (h && h.auto); if (!h) { toast('Nothing to go back to'); ivRender(); return; }
  JSON.parse(h.sets).forEach(([id, sets]) => { const x = ivX(id); if (x) x.sets = sets; });
  I_.emomTapped = h.tapped; I_.missed = h.missed; saveW(300);
  if (h.idx === I_.idx && I_.phase !== 'done') { ivRender(); return; } // a round tapped in this segment: the clock runs on
  I_.idx = h.idx; I_.endAt = 0; primeAudio(); ivBegin(Date.now(), FLOW_LEAD);
};
function ivBackBtn(label = 'Back') { return UI.iv && UI.iv.hist.some(h => !h.auto) ? `<button class="btn ghost sm fback" onclick="A.ivBack()">${I.back} ${label}</button>` : ''; }
A.ivMin = () => { UI.stack = []; go(S.active ? 'workout' : 'home', {}, false); };
A.ivOpen = () => { if (UI.iv && ivW()) go('iv'); };
A.ivEnd = async () => {
  const I_ = UI.iv; if (!I_) { A.ivMin(); return; }
  if (I_.phase === 'run' && !I_.seg.paused) cdPause(I_.seg);
  if (!(await confirmDlg('End this block?', 'Rounds logged so far are kept; the rest stay open in the workout.', 'End block'))) { if (UI.iv && UI.iv.seg.paused) A.ivPause(); return; }
  I_.endAt = Date.now(); clearInterval(I_.t); I_.phase = 'done'; WN.last = ''; wnSync(true); render();
};
A.ivClose = () => { ivStop(); UI.stack = []; go(S.active ? 'workout' : 'home', {}, false); };
// Reps on the summary: fixes a logged round, or logs a missed one with the reps achieved.
A.ivReps = (slotId, j, v) => {
  const w = ivW() || S.active, x = w && w.exercises.find(y => y.slotId === slotId); if (!x || !x.sets[j]) return;
  const ex = exById(x.exId), n = ex.type === 'dur' ? parseDur(v) : v === '' ? null : Math.max(0, Math.round(+v));
  if (x.sets[j].done) { x.sets[j].reps = n; const at = x.sets[j].doneAt; x.sets[j].done = false; blockMarkSet(w, x, j, at, n); }
  else if (n > 0) blockMarkSet(w, x, j, (UI.iv && UI.iv.endAt) || Date.now(), n);
  if (UI.iv) UI.iv.missed = UI.iv.missed.filter(m => !(m.slotId === slotId && m.r === j && x.sets[j].done));
  saveW(300);
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && UI.iv && UI.iv.phase !== 'done') ivTick(); });

/* ---- lock-screen banner (APK): the phone rings at the end of the current segment ---- */
function ivNative(payload) {
  if (!ivOn()) return false;
  const I_ = UI.iv, sg = I_.segs[I_.idx], name = sg.slotId ? exById((ivX(sg.slotId) || {}).exId || '').name : '';
  const what = sg.t === 'rest' ? (sg.label || 'Rest') : sg.t === 'emom' ? `Round ${sg.r + 1}` : sg.t === 'amrap' ? 'AMRAP' : `${name} · round ${sg.r + 1}`;
  payload.title = `${I_.title}`; payload.text = what;
  if (I_.phase !== 'run' || I_.seg.paused) { payload.restEndMs = 0; payload.restTotalMs = 0; payload.title = (I_.phase === 'open' ? 'Go · ' : 'Paused · ') + what; }
  else { payload.restEndMs = I_.seg.end; payload.restTotalMs = I_.seg.total * 1000; payload.restTitle = what; payload.restOverTitle = `Time! ${what} done`; payload.restOverText = 'Open IronLog to keep the clock in step'; }
  payload.canComplete = false; payload.completeRestSec = 0;
  return true;
}
// Banner buttons while a block runs: Skip acts as Done; −15 / +15 move the end of the current segment.
function ivAction(d) {
  if (!ivOn()) return false;
  const I_ = UI.iv, a = d.action;
  if (a === 'restSkip') { A.ivDone(); return true; }
  if ((a === 'restMinus' || a === 'restPlus') && I_.phase === 'run' && !I_.seg.paused && d.restEndMs > 0) {
    const delta = Math.round((d.restEndMs - I_.seg.end) / 1000); I_.seg.end = d.restEndMs; I_.seg.total = Math.max(1, I_.seg.total + delta); I_.seg.lastTick = 0; ivTick(); WN.last = ''; wnSync(true); return true;
  }
  return a === 'restSync' || a === 'complete';
}

/* ---- the runner screen ---- */
function vIv() {
  const I_ = UI.iv, w = ivW();
  if (!I_ || !w) { UI.iv = null; UI.view = S.active ? 'workout' : 'home'; return S.active ? vWorkout() : vHome(); }
  const b = ivB();
  if (I_.phase === 'done') return ivDoneHTML(I_, w, b);
  const sg = I_.segs[I_.idx], works = I_.segs.filter(s => s.t !== 'rest'), pos = works.indexOf(sg);
  const roundTxt = sg.t === 'amrap' ? `Cap ${fmtDur(b.capSec)}` : `Round ${(sg.r != null ? sg.r : (I_.segs.slice(0, I_.idx).reverse().find(s => s.r != null) || { r: 0 }).r) + 1} of ${b.rounds}`;
  const nextSeg = I_.segs.slice(I_.idx + 1).find(s => s.t !== 'rest');
  const cur = sg.t === 'work' ? ivX(sg.slotId) : null, ex = cur ? exById(cur.exId) : null;
  const loadTxt = (e, s) => s && s.weight && ['wr', 'bww', 'abw'].includes(e.type) ? ` · ${e.type === 'bww' ? '+' : e.type === 'abw' ? '−' : ''}${fmtW(s.weight)}` : '';
  const set = cur && cur.sets[sg.r], tgt = set && set.reps ? (ex.type === 'dur' ? fmtDur(set.reps) : `${set.reps} reps`) + loadTxt(ex, set) : '';
  const list = sg.t === 'emom' || sg.t === 'amrap' ? `<div class="stack" style="gap:6px">${sg.slotIds.map(id => { const x = ivX(id); if (!x) return ''; const s = x.sets[sg.t === 'emom' ? sg.r : Math.max(0, x.sets.findIndex(z => !z.done))] || x.sets[x.sets.length - 1]; const e = exById(x.exId); return `<div class="row between card flat" style="padding:10px 12px"><b>${esc(e.name)}</b><span class="muted">${s && s.reps ? (e.type === 'dur' ? fmtDur(s.reps) : s.reps + ' reps') : ''}${loadTxt(e, s)}</span></div>`; }).join('')}</div>` : '';
  const dots = works.map((s, i) => `<i class="${ivSegDone(s) ? 'on' : ''} ${i === pos ? 'cur' : ''}"></i>`).join('');
  const doneLabel = sg.t === 'emom' ? (I_.emomTapped[sg.r] ? 'Logged' : 'Round done') : sg.t === 'amrap' ? 'Round done' : sg.t === 'rest' ? 'Skip rest' : 'Done';
  return `<div class="flowv" id="ivv" data-ph="lead">
    <div class="ftop"><button class="iconbtn" onclick="A.ivMin()" aria-label="Back to the workout">${I.down}</button>
      <div style="flex:1;min-width:0"><div class="eyebrow">${esc(I_.title)}</div><div class="small muted">${roundTxt} · <span id="iv_rem">${fmtDur(ivRemainingSec())}</span> left</div></div>
      <button class="btn sm ghost" onclick="A.ivEnd()">End</button></div>
    ${works.length <= 60 ? `<div class="fdots">${dots}</div>` : ''}
    ${cur ? exFigure(cur.exId) : ''}
    <div class="fname">${sg.t === 'rest' ? esc(sg.label || 'Rest') : cur ? esc(ex.name) : sg.t === 'amrap' ? 'Rounds: <span id="iv_am">' + blockRoundsDone(b, w.exercises) + '</span>' : `Minute ${sg.r + 1}`}</div>
    ${tgt ? `<div class="row" style="justify-content:center"><span class="pill acc">${esc(tgt)}</span></div>` : ''}
    ${list}
    <div class="fclock"><svg viewBox="0 0 200 200"><circle class="bg" cx="100" cy="100" r="88"/><circle class="fg" id="iv_ring" cx="100" cy="100" r="88" stroke-dasharray="${FL_C}" stroke-dashoffset="${FL_C}"/></svg><div class="in"><div class="fph" id="iv_ph">Get ready</div><div class="ft" id="iv_t">${I_.phase === 'open' ? '0:00' : FLOW_LEAD}</div></div></div>
    <div class="fctl"><button class="btn" id="iv_pause" onclick="A.ivPause()" ${I_.phase === 'open' ? 'disabled' : ''}>Pause</button><button class="btn" onclick="A.ivAdj(15)" ${I_.phase === 'open' ? 'disabled' : ''}>+15</button><button class="btn good" onclick="A.ivDone()">${doneLabel}</button><button class="btn ghost" onclick="A.ivSkip()">Skip</button></div>${ivBackBtn()}
    ${nextSeg ? `<div class="fnext small"><span class="muted">Next up</span> <b>${esc(nextSeg.t === 'emom' ? `Minute ${nextSeg.r + 1}` : exById((ivX(nextSeg.slotId) || {}).exId || '').name)}</b></div>` : `<div class="fnext small muted">Last one</div>`}
  </div>`;
}
function ivDoneHTML(I_, w, b) {
  const xs = blockSlots(b, w.exercises), mins = Math.max(1, Math.round(((I_.endAt || Date.now()) - I_.startAt) / 60000));
  const missed = new Set(I_.missed.map(m => m.slotId + ':' + m.r));
  const table = xs.map(x => {
    const e = exById(x.exId), timed = e.type === 'dur', n = b.kind === 'amrap' ? x.sets.filter(s => s.done).length : b.rounds;
    const cells = x.sets.slice(0, Math.max(n, 1)).map((s, j) => { const miss = missed.has(x.slotId + ':' + j) && !s.done; return `<input class="f" style="width:58px;min-height:34px;text-align:center;${miss ? 'border-color:var(--warn)' : ''}" ${timed ? 'type="text"' : 'type="number" inputmode="numeric"'} placeholder="${miss ? '?' : s.done ? '' : '—'}" value="${s.done && s.reps != null ? (timed ? fmtDur(s.reps) : s.reps) : ''}" onchange="A.ivReps('${x.slotId}',${j},this.value)" aria-label="Round ${j + 1}">`; }).join('');
    const missedHere = x.sets.map((s, j) => missed.has(x.slotId + ':' + j) && !s.done ? j + 1 : 0).filter(Boolean);
    return `<div class="stack" style="gap:6px"><b>${esc(e.name)}</b>${missedHere.length ? `<div class="small" style="color:var(--warn)">Missed: round${missedHere.length > 1 ? 's' : ''} ${missedHere.join(', ')}</div>` : ''}<div class="row" style="gap:6px;flex-wrap:wrap">${cells}</div></div>`;
  }).join('');
  return `<div class="flowv done stack" style="gap:14px">
    <div class="eyebrow" style="text-align:center">${esc(I_.title)}</div><h1 style="margin:0;text-align:center">Block complete</h1>
    <div class="grid2"><div class="tile"><div class="v">${blockRoundsDone(b, w.exercises)}</div><div class="l">Rounds</div></div><div class="tile"><div class="v">${mins}<small>min</small></div><div class="l">Time</div></div></div>
    <div class="card stack" style="gap:10px"><div class="eyebrow">${I_.missed.length ? 'Reps per round · fill in the missed rounds with what you got' : 'Reps per round · fix any that were different'}</div>${table}</div>
    <button class="btn primary block" style="min-height:52px" onclick="A.ivClose()">Back to the workout</button>
    ${ivBackBtn('Go back into the block')}
  </div>`;
}
