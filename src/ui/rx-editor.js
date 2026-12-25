/* ====================== PRESCRIPTION & SESSION TIME (Phase 4A) ====================== */
// Routine editor: RoleChip and RxSummary on every slot (→ RxEditorSheet), TimeBar (estimate vs cap, fit steps).
// Logger: TargetHint under each exercise, CapMeter under the top bar, RPE or RIR input (settings.effortMode).
// RIR is only an input/display mode: what's stored is always RPE (RIR = 10 − RPE, MASTER_PLAN AD-9).

/* ---- effort mode ---- */
function effortRir() { return S.settings.effortMode === 'rir'; }
function effortLabel() { return effortRir() ? 'RIR' : 'RPE'; }
// stored RPE → the number shown in the input
function effortShow(rpe) { if (rpe == null || rpe === '') return ''; return effortRir() ? +(10 - rpe).toFixed(1) : rpe; }
// typed number → RPE to store (null when blank)
function effortRead(v) { if (v === '' || v == null || isNaN(+v)) return null; return effortRir() ? clamp(10 - +v, 1, 10) : clamp(+v, 1, 10); }
function effortText(rpe) { return effortRir() ? `RIR ${+(10 - rpe).toFixed(1)}` : `RPE ${rpe}`; }
function trainingCard() {
  const s = S.settings, opt = (v, l) => `<button class="${(s.effortMode || 'rpe') === v ? 'on' : ''}" onclick="A.set('effortMode','${v}')">${l}</button>`;
  return `<div class="card stack" style="gap:12px"><div class="eyebrow">Training</div>
    <div class="row between"><span>Effort input<div class="small muted">RPE 1–10, or reps in reserve (RIR = 10 − RPE). Saved as RPE either way, so old logs still compare.</div></span><div class="seg" style="width:auto">${opt('rpe', 'RPE')}${opt('rir', 'RIR')}</div></div>
    ${reviewSettingsRow()}
    ${arSettingsRows()}</div>`;
}

/* ---- prescription schemes ---- */
const RX_SCHEMES = {
  none: { label: 'None', hint: 'Just the sets you wrote. Priority and lock still apply.' },
  linear: { label: 'Linear', hint: 'Same reps; add weight every successful session.' },
  double: { label: 'Double progression', hint: 'Work up a rep range, then add weight and start again at the bottom.' },
  dup: { label: 'Undulating (H/M/L)', hint: 'Heavy, moderate and light days, each with its own rep range.' },
  rpe: { label: 'RPE-based', hint: 'Load picked from your best recent set to land at the target effort.' },
  chain: { label: 'Calisthenics chain', hint: 'Add reps to the top of the range, then move to the next step.' },
  timed: { label: 'Timed holds', hint: 'Add 5 s per set up to the top hold, then the next step.' },
  density: { label: 'Density', hint: 'More rounds or less rest when it felt easy (circuits and conditioning).' },
};
// DUP_ZONES (the default undulating zones) lives in domain/rules.js: the engine reads it too.
function rxPlannedReps(x) { const r = (x.sets || []).filter(s => s.type !== 'W' && +s.reps > 0).map(s => +s.reps); return r.length ? r : []; }
// A starting prescription for a scheme, from the slot's own sets and the exercise's chain.
function rxDefaults(scheme, x, prev = {}) {
  const ex = exById(x.exId), ch = chainOf(x.exId), C = ch && CHAINS[ch[0]], reps = rxPlannedReps(x), timed = ex.type === 'dur';
  const keep = { priority: prev.priority, lock: prev.lock };
  if (scheme === 'none') return { scheme, ...keep };
  if (scheme === 'linear') return { scheme, repMin: reps[0] || 5, repMax: reps[0] || 5, targetRpe: 8, incr: null, ...keep };
  if (scheme === 'double') return { scheme, repMin: 8, repMax: 12, targetRpe: 8, incr: null, ...keep };
  if (scheme === 'dup') return { scheme, targetRpe: 8, incr: null, zones: DUP_ZONES.map(z => ({ ...z })), ...keep };
  if (scheme === 'rpe') return { scheme, repMin: reps[0] || 5, repMax: reps[0] || 5, targetRpe: 8, ...keep };
  if (scheme === 'chain') return { scheme, chainId: ch ? ch[0] : null, repMin: C ? C.repMin : 8, repMax: C ? C.repMax : 15, targetRpe: 8, ...keep };
  if (scheme === 'timed') return { scheme, chainId: ch ? ch[0] : null, repMin: C && C.timed ? C.repMin : 20, repMax: C && C.timed ? C.repMax : (timed ? 60 : 30), ...keep };
  return { scheme: 'density', ...keep };
}
// Drops empty fields so stored rx stays small.
function rxClean(rx) { const o = {}; Object.entries(rx || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && !(k === 'lock' && !v)) o[k] = v; }); if (!o.scheme) o.scheme = 'none'; return o; }
// "8–12 reps @ RPE 8 · double progression" (or "0:20–0:40 holds" for timed)
function rxRangeText(rx, x) {
  const ex = exById(x.exId), timed = ex.type === 'dur' || rx.scheme === 'timed', fmt = v => timed ? fmtDur(v) : v;
  if (rx.scheme === 'dup' && Array.isArray(rx.zones)) return rx.zones.map(z => `${z.key} ${z.sets}×${z.repMin}–${z.repMax}`).join(' · ');
  if (rx.repMin && rx.repMax) return rx.repMin === rx.repMax ? `${fmt(rx.repMin)}${timed ? '' : ' reps'}` : `${fmt(rx.repMin)}–${fmt(rx.repMax)}${timed ? '' : ' reps'}`;
  const reps = rxPlannedReps(x); if (!reps.length) return '';
  const lo = Math.min(...reps), hi = Math.max(...reps);
  return timed ? (lo === hi ? fmtDur(lo) : `${fmtDur(lo)}–${fmtDur(hi)}`) : lo === hi ? `${lo} reps` : `${lo}–${hi} reps`;
}
function rxSummary(rx, x) {
  if (!rx) return '';
  const bits = [], range = rxRangeText(rx, x);
  if (rx.scheme !== 'none') { if (range) bits.push(range); if (rx.targetRpe) bits.push('@ ' + effortText(rx.targetRpe)); bits.push(RX_SCHEMES[rx.scheme] ? RX_SCHEMES[rx.scheme].label.toLowerCase() : rx.scheme); }
  if (rx.scheme === 'chain' && rx.chainId && CHAINS[rx.chainId]) bits.push(CHAINS[rx.chainId].name + ' chain');
  if (rx.priority) bits.push(`priority ${rx.priority}`);
  if (rx.lock) bits.push('locked');
  return bits.join(' · ');
}

/* ---- routine editor: role chip + prescription row ---- */
// roles: the editor's slotRoles() for the whole routine, so inferred roles show what the time fit will assume.
function slotRxHTML(x, i, role) {
  const own = x.role && ROLES.includes(x.role), sum = rxSummary(x.rx, x);
  return `<div class="row small" style="gap:6px;flex-wrap:wrap"><button class="pill ${own ? 'acc' : ''}" onclick="A.tRole(${i})" title="Role in the session">${own ? ROLE_LABEL[x.role] : 'Auto · ' + (ROLE_LABEL[role] || 'Accessory')}</button>
    <button class="btn xs ${sum ? '' : 'ghost'}" style="flex:1;justify-content:flex-start;text-align:left;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" onclick="A.tRx(${i})">${sum ? esc(sum) : '+ Target & progression'}</button></div>`;
}
A.tRole = i => {
  const t = UI.tmplEdit, x = t.exercises[i], inferred = slotRoles(t.exercises.map(y => ({ ...y, role: y === x ? undefined : y.role })), t.blocks)[i];
  const row = (v, label, hint) => `<button onclick="A.tRoleSet(${i},'${v}')" class="${(x.role || '') === v ? 'on' : ''}"><span style="flex:1;text-align:left">${label}</span><span class="small muted">${hint}</span></button>`;
  sheet(`<h2>${esc(exById(x.exId).name)} · role</h2><div class="small muted" style="margin:-4px 0 6px">Roles decide what the time fit may shorten: main lifts are never cut, accessories go first.</div><div class="menu">
    ${row('', `Automatic (${ROLE_LABEL[inferred]})`, 'from the exercise')}
    ${row('main', 'Main lift', 'never trimmed')}${row('secondary', 'Secondary', 'never dropped')}${row('accessory', 'Accessory', 'trimmed first')}
    ${row('skill', 'Skill', 'low-fatigue practice')}${row('conditioning', 'Conditioning', 'circuits, intervals')}${row('prep', 'Warm-up', 'drills before lifting')}${row('mobility', 'Mobility', 'cool-down drills')}</div>`);
};
A.tRoleSet = (i, v) => { const x = UI.tmplEdit.exercises[i]; if (v) x.role = v; else delete x.role; closeLayer(); render(); };

/* ---- RxEditorSheet ---- */
A.tRx = i => { const x = UI.tmplEdit.exercises[i]; UI.rxEdit = { i, rx: x.rx ? JSON.parse(JSON.stringify(x.rx)) : rxDefaults('none', x) }; rxSheet(); };
function rxSheet() {
  const E = UI.rxEdit, x = UI.tmplEdit.exercises[E.i], rx = E.rx, ex = exById(x.exId), ch = chainOf(x.exId);
  const timed = ex.type === 'dur' || rx.scheme === 'timed', lab = effortLabel();
  const num = (id, v, ph, w = 72) => `<input class="f" id="${id}" type="${timed && /rep/.test(id) ? 'text' : 'number'}" inputmode="decimal" step="any" style="width:${w}px;min-height:36px;text-align:center" value="${v ?? ''}" placeholder="${ph}">`;
  const showRange = ['linear', 'double', 'rpe', 'chain', 'timed'].includes(rx.scheme), showRpe = ['linear', 'double', 'dup', 'rpe', 'chain'].includes(rx.scheme), showIncr = ['linear', 'double', 'dup'].includes(rx.scheme);
  const R = v => v == null ? '' : timed ? fmtDur(v) : v;
  const schemes = Object.entries(RX_SCHEMES).filter(([k]) => !(k === 'chain' || k === 'timed') || ch || k === rx.scheme || (k === 'timed' && ex.type === 'dur'));
  sheet(`<h2>${esc(ex.name)}</h2><div class="small muted" style="margin:-4px 0 4px">Target & progression · used by auto-regulation and the time fit</div>
    <div class="field"><label class="lab">Scheme</label><select class="f" id="rx_s" onchange="A.rxScheme(this.value)">${schemes.map(([k, v]) => `<option value="${k}" ${rx.scheme === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select><div class="small muted" style="margin-top:4px">${esc((RX_SCHEMES[rx.scheme] || {}).hint || '')}${rx.scheme === 'chain' && ch ? ` · ${esc(CHAINS[ch[0]].name)} chain, step ${ch[1] + 1} of ${CHAINS[ch[0]].steps.length}` : ''}</div></div>
    ${showRange ? `<div class="row between"><span>${timed ? 'Hold range (m:ss)' : 'Rep range'}</span><div class="row" style="gap:6px">${num('rx_lo', R(rx.repMin), timed ? '0:20' : '8')}<span class="muted">to</span>${num('rx_hi', R(rx.repMax), timed ? '0:40' : '12')}</div></div>` : ''}
    ${rx.scheme === 'dup' ? `<div class="stack" style="gap:6px"><div class="small muted">Zones: sets × rep range at % of training max</div>${(rx.zones || DUP_ZONES).map((z, k) => `<div class="row" style="gap:6px"><b style="width:22px">${z.key}</b>${num('rx_z' + k + 's', z.sets, '3', 52)}<span class="muted">×</span>${num('rx_z' + k + 'a', z.repMin, '3', 52)}<span class="muted">–</span>${num('rx_z' + k + 'b', z.repMax, '5', 52)}${num('rx_z' + k + 'p', z.pct, '85', 58)}<span class="muted">%</span></div>`).join('')}</div>` : ''}
    ${showRpe ? `<div class="row between"><span>Target ${lab}<div class="small muted">${effortRir() ? 'Reps left in the tank on the last set' : 'How hard the last set should feel'}</div></span>${num('rx_rpe', rx.targetRpe != null ? effortShow(rx.targetRpe) : '', effortRir() ? '2' : '8')}</div>` : ''}
    ${showIncr ? `<div class="row between"><span>Increment (${unit()})<div class="small muted">Blank = your default for this kind of lift</div></span>${num('rx_inc', rx.incr != null ? toDisp(rx.incr) : '', 'Auto')}</div>` : ''}
    <div class="row between"><span>Priority<div class="small muted">When time is short: 1 is never trimmed, 3 goes first</div></span><div class="seg" style="width:auto">${[['', 'Auto'], [1, '1'], [2, '2'], [3, '3']].map(([v, l]) => `<button class="${String(rx.priority || '') === String(v) ? 'on' : ''}" onclick="A.rxPrio('${v}')">${l}</button>`).join('')}</div></div>
    <div class="row between"><span>Lock<div class="small muted">Auto-regulation and the time fit leave this exercise alone</div></span><button class="btn xs ${rx.lock ? 'good' : ''}" onclick="A.rxLock()">${rx.lock ? 'Locked' : 'Off'}</button></div>
    <div class="row" style="gap:8px"><button class="btn ghost block" onclick="A.rxClear()">Remove target</button><button class="btn primary block" onclick="A.rxSave()">Save</button></div>`, { onClose: () => { UI.rxEdit = null; } });
}
// Reads the open sheet's inputs into the draft (before re-drawing it or saving).
function rxRead() {
  const E = UI.rxEdit; if (!E) return null; const rx = E.rx, x = UI.tmplEdit.exercises[E.i], timed = exById(x.exId).type === 'dur' || rx.scheme === 'timed';
  const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : null; };
  const n = (id, min, max) => { const v = val(id); if (v == null) return undefined; if (v === '') return null; const k = timed && /^rx_(lo|hi)$/.test(id) ? parseDur(v) : +v; return k == null || isNaN(k) ? null : clamp(k, min, max); };
  const lo = n('rx_lo', 1, 3600), hi = n('rx_hi', 1, 3600);
  if (lo !== undefined) rx.repMin = lo; if (hi !== undefined) rx.repMax = hi;
  if (rx.repMin && rx.repMax && rx.repMin > rx.repMax) [rx.repMin, rx.repMax] = [rx.repMax, rx.repMin];
  const rpe = val('rx_rpe'); if (rpe != null) rx.targetRpe = effortRead(rpe);
  const inc = val('rx_inc'); if (inc != null) rx.incr = inc === '' ? null : fromDisp(inc);
  if (rx.scheme === 'dup') rx.zones = (rx.zones || DUP_ZONES).map((z, k) => ({ key: z.key, sets: n('rx_z' + k + 's', 1, 10) ?? z.sets, repMin: n('rx_z' + k + 'a', 1, 30) ?? z.repMin, repMax: n('rx_z' + k + 'b', 1, 30) ?? z.repMax, pct: n('rx_z' + k + 'p', 30, 100) ?? z.pct }));
  return rx;
}
A.rxScheme = v => { const E = UI.rxEdit; if (!E) return; rxRead(); const x = UI.tmplEdit.exercises[E.i]; E.rx = rxDefaults(v, x, E.rx); const keep = UI.rxEdit; closeLayer(); UI.rxEdit = keep; rxSheet(); };
A.rxPrio = v => { const E = UI.rxEdit; if (!E) return; rxRead(); if (v) E.rx.priority = +v; else delete E.rx.priority; const keep = UI.rxEdit; closeLayer(); UI.rxEdit = keep; rxSheet(); };
A.rxLock = () => { const E = UI.rxEdit; if (!E) return; rxRead(); E.rx.lock = !E.rx.lock; const keep = UI.rxEdit; closeLayer(); UI.rxEdit = keep; rxSheet(); };
A.rxSave = () => {
  const E = UI.rxEdit; if (!E) return; const rx = rxClean(rxRead()), x = UI.tmplEdit.exercises[E.i];
  if (rx.scheme === 'none' && !rx.priority && !rx.lock) delete x.rx; else x.rx = rx;
  closeLayer(); render();
};
A.rxClear = () => { const E = UI.rxEdit; if (!E) return; delete UI.tmplEdit.exercises[E.i].rx; closeLayer(); render(); };

/* ---- logger: TargetHint ---- */
// "Target 8–12 reps @ RPE 8" from the plan frozen on the workout (falls back to nothing for workouts without one).
function targetHintHTML(w, x) {
  const px = w && w.plan && x.slotId ? (w.plan.exercises || []).find(p => p.slotId === x.slotId) : null;
  const rx = px && px.rx; if (!rx || rx.scheme === 'none') return '';
  const range = rxRangeText(rx, px), bits = [];
  if (range) bits.push(range); if (rx.targetRpe) bits.push('@ ' + effortText(rx.targetRpe));
  if (!bits.length) return '';
  const role = px.role && ['main', 'secondary', 'skill'].includes(px.role) ? `<span class="pill">${ROLE_LABEL[px.role]}</span> ` : '';
  return `<div class="small target">${role}<span class="muted">Target</span> <b>${esc(bits.join(' '))}</b></div>`;
}

/* ---- routine editor: TimeBar ---- */
const CAP_CHOICES = [20, 30, 45, 60, 75, 90];
// Keeps the draft's fit current: a routine with a cap and a fit (t.auto) is refitted whenever its exercises, sets,
// rests, roles, priorities or cap change. "Reset fit" leaves t.auto empty until the lifter asks for a fit again.
function tfEditorSync(t) {
  if (!(+t.capSec > 0)) { delete t.auto; return; }
  ensureSlots(t.exercises);
  if (t.auto && t.auto.sig !== tfSig(t, +t.capSec)) t.auto = fitRoutine(t, +t.capSec, templatePace(t.id)).auto;
}
function timeBarHTML(t) {
  tfEditorSync(t);
  const pace = templatePace(t.id), base = Math.round(tfEstimate(t.exercises, t.blocks).sec * pace);
  const cap = +t.capSec || 0, est = cap && t.auto ? routineEstSec(t, pace) : base, steps = tfStepsText(t.auto, t.exercises);
  const over = cap && est > cap, pct = cap ? clamp(est / cap, 0, 1.25) : 0, mins = s => Math.round(s / 60);
  const chips = `<div class="chips"><button class="chip ${cap ? '' : 'on'}" onclick="A.tCap(0)">No cap</button>${CAP_CHOICES.map(m => `<button class="chip ${cap === m * 60 ? 'on' : ''}" onclick="A.tCap(${m})">${m} min</button>`).join('')}</div>`;
  const paceTxt = pace !== 1 ? ` · your pace on this routine ${pace}×` : '';
  return `<div class="card stack" style="gap:10px" id="timebar"><div class="row between"><div class="eyebrow">Session time</div><b class="tnum">~${mins(est)} min${cap ? ` <span class="muted">/ ${mins(cap)}</span>` : ''}</b></div>
    ${cap ? `<div class="bar ${over ? 'over' : ''}"><i style="width:${Math.round(pct / 1.25 * 100)}%"></i></div>` : ''}
    <div class="small muted">Estimate from sets, reps and rests${paceTxt}${t.auto && steps.length ? ` · ${mins(base)} min as written` : ''}</div>
    ${chips}
    ${cap && t.auto && steps.length ? `<div class="stack" style="gap:4px"><div class="small"><b>Fitted to ${mins(cap)} min</b> <span class="muted">· applied when you start it; your sets here stay as written</span></div>${steps.map(s => `<div class="small">· ${esc(s.text)}</div>`).join('')}</div>` : ''}
    ${cap && t.auto && t.auto.cannotFit ? `<div class="small" style="color:var(--warn)">Still about ${mins(est - cap)} min over: main and secondary lifts are never cut. Split this into two routines or raise the cap.</div>` : ''}
    ${cap && !t.auto && over ? `<div class="row between"><span class="small" style="color:var(--warn)">About ${mins(est - cap)} min over the cap</span><button class="btn xs primary" onclick="A.tFit()">Fit to cap</button></div>` : ''}
    ${cap && t.auto && steps.length ? `<button class="btn sm ghost" onclick="A.tFitReset()">Reset fit</button>` : ''}
  </div>`;
}
A.tCap = m => {
  const t = UI.tmplEdit; if (!t) return;
  if (!m) { delete t.capSec; delete t.auto; render(); return; }
  t.capSec = m * 60; ensureSlots(t.exercises); t.auto = fitRoutine(t, t.capSec, templatePace(t.id)).auto; render();
};
A.tFit = () => { const t = UI.tmplEdit; if (!t || !t.capSec) return; ensureSlots(t.exercises); t.auto = fitRoutine(t, t.capSec, templatePace(t.id)).auto; render(); };
A.tFitReset = () => { const t = UI.tmplEdit; if (!t) return; t.auto = null; render(); };

/* ---- logger: CapMeter ---- */
function capMeterHTML(w) {
  const cap = w && w.plan && +w.plan.capSec; if (!cap || UI.editingWorkoutId) return '';
  return `<div class="capm" id="capm"><div class="bar"><i id="capm_b"></i></div><span class="small muted tnum" id="capm_t"></span></div>`;
}
function capMeterTick(w) {
  const cap = w && w.plan && +w.plan.capSec, b = document.getElementById('capm_b'), tx = document.getElementById('capm_t'); if (!cap || !b) return;
  const el = (Date.now() - w.start) / 1000, p = el / cap;
  b.style.width = Math.round(clamp(p, 0, 1) * 100) + '%';
  document.getElementById('capm').classList.toggle('warn', p >= 0.85 && p < 1); document.getElementById('capm').classList.toggle('over', p >= 1);
  const est = w.plan.estSec ? ` · est. ${Math.round(w.plan.estSec / 60)}` : '';
  const txt = `${Math.floor(el / 60)} / ${Math.round(cap / 60)} min cap${est}`; if (tx.textContent !== txt) tx.textContent = txt;
  capPromptTick(w); // 85 % of the cap with planned sets left (ui/nexttime.js)
}
