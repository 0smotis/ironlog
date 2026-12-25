/* ====================== WORKOUT (active) ====================== */
// newWorkoutFromTemplate() lives in domain/plan.js
A.startEmpty = () => { S.active = newWorkoutFromTemplate(null); save('active', 'main'); go('workout'); };
A.startTemplate = async id => {
  if (S.active) { if (!(await confirmDlg('Workout in progress', 'Starting a new workout will discard the one in progress.', 'Discard & start', true))) return; }
  const t = S.templates[id] || exampleTemplates().find(x => x.id === id); if (!t) return;
  S.active = newWorkoutFromTemplate(t); if (S.templates[id]) { S.templates[id].lastUsed = Date.now(); save('templates', id); }
  save('active', 'main'); go('workout');
  mobAfterStart(t); // warm-up the routine or settings ask for (ui/mobility.js)
};
A.resume = () => go('workout');
function curW() { return UI.editingWorkoutId ? S.workouts[UI.editingWorkoutId] : S.active; }
function saveW(debounce = 1200) { if (UI.editingWorkoutId) save('workouts', UI.editingWorkoutId, { debounce }); else save('active', 'main', { debounce }); }

let clockT = null;
function startClock() { stopClock(); const tick = () => { const w = curW(); const el = $('#wclock'); if (el && w && !UI.editingWorkoutId) { el.textContent = fmtDur((Date.now() - w.start) / 1000); capMeterTick(w); } }; tick(); clockT = setInterval(tick, 1000); }
function stopClock() { clearInterval(clockT); clockT = null; }

function prevSets(exId, w) { const h = exHistory(exId, w.start, w.id); return h.length ? h[0].sets : []; }
function vWorkout() {
  const w = curW(); if (!w) { UI.view = 'home'; return vHome(); }
  const editing = !!UI.editingWorkoutId; const st = workoutStats(w); const rpe = S.settings.showRPE;
  return `<div class="wtop">
    <button class="iconbtn" onclick="A.leaveWorkout()" aria-label="Minimize">${I.down}</button>
    <div style="flex:1;min-width:0"><span class="clock" id="wclock">${editing ? fmtDur(st.duration) : fmtDur((Date.now() - w.start) / 1000)}</span> <span class="small muted tnum">· ${fmtVol(st.volume)} ${unit()} · ${st.sets} sets${st.prs ? ` · ${st.prs} PR` : ''}</span></div>
    ${undoBtns(false)}<button class="iconbtn" onclick="A.restSheet()" aria-label="Rest timer">${I.timer}</button>
    <button class="btn good sm" onclick="A.finish()">${editing ? 'Save' : 'Finish'}</button>
  </div>
  ${capMeterHTML(w)}
  <input class="wname" id="wname" value="${esc(w.name)}" placeholder="Workout name" oninput="A.wField('name',this.value)">
  ${editing ? `<div class="row small muted" style="gap:8px"><span>Started</span><input type="datetime-local" class="f" style="min-height:34px;padding:4px 8px;width:auto" value="${localISO(w.start)}" onchange="A.wStart(this.value)"></div>` : ''}
  <textarea class="exnote" placeholder="Workout notes" oninput="A.wField('notes',this.value)">${esc(w.notes)}</textarea>
  ${mobWorkoutCard(w, editing)}
  ${w.exercises.map((x, i) => ivBlockHead(w, x, i, editing) + exBlock(x, i, w, rpe)).join('')}
  <button class="btn soft block" onclick="A.addExercises()">${I.plus} Add exercises</button>
  <div class="row" style="gap:10px"><button class="btn ghost block" onclick="A.plateCalc()">${I.plate} Plates</button>${editing ? `<button class="btn danger block" onclick="A.cancelEdit()">Discard changes</button></div>` : `<button class="btn ghost block" onclick="A.mobSessionSheet()">${I.stretch} Mobility</button></div>
  <button class="btn danger block" onclick="A.cancelWorkout()">Cancel workout</button>`}`;
}
function localISO(t) { const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }
function exBlock(x, i, w, rpe) {
  const ex = exById(x.exId); const prev = prevSets(x.exId, w); const rec = recordsFor(x.exId, w.start, w.id);
  const cols = colsFor(ex.type); const hold = ex.type === 'dur' && !UI.editingWorkoutId;
  return `<div class="exblock ${x.ss ? 'ss' + x.ss : ''}" id="exb${i}">
    <div class="exhead"><button class="name" onclick="A.openEx('${x.exId}')">${esc(ex.name)}${x.ss ? ` <span class="pill info">Superset ${x.ss}</span>` : ''}${x.role === 'prep' && workoutKind(w) !== 'mobility' ? ' <span class="pill good">Warm-up</span>' : x.role === 'mobility' && workoutKind(w) !== 'mobility' ? ' <span class="pill good">Cool-down</span>' : ''}${ivPill(w, x)}</button>${exVideoBtn(x.exId, true)}<button class="iconbtn" onclick="A.exMenu(${i})" aria-label="Exercise options">${I.more}</button></div>
    ${targetHintHTML(w, x)}${autoBadgeHTML(w, x)}${lastTimeNoteHTML(w, x)}
    <textarea class="exnote" placeholder="Notes for this exercise" oninput="A.exField(${i},'notes',this.value)">${esc(x.notes)}</textarea>
    <div class="rest-inline">${I.timer} Rest <button class="btn xs" onclick="A.exRest(${i})">${x.restSec ? fmtDur(x.restSec) : 'off'}</button>${rec.max1rm ? `<span style="margin-left:auto">Best 1RM ${fmtW(Math.round(rec.max1rm))}</span>` : ''}</div>
    <div class="sets ${rpe ? '' : 'norpe'}" style="grid-template-columns:40px 1fr ${cols.map(() => '66px').join(' ')} ${rpe ? '44px' : ''} ${hold ? '44px ' : ''}44px">
      <div class="h">Set</div><div class="h">Previous</div>${cols.map(c => `<div class="h">${c.label}</div>`).join('')}${rpe ? `<div class="h">${effortLabel()}</div>` : ''}${hold ? '<div class="h">Timer</div>' : ''}<div class="h">${I.check}</div>
      ${x.sets.map((s, j) => setRow(s, j, i, x, ex, prev, cols, rpe, hold)).join('')}
    </div>
    <button class="btn sm block addset" onclick="A.addSet(${i})">${I.plus} Add set</button>
  </div>`;
}
function colsFor(type) {
  if (type === 'wr') return [{ k: 'weight', label: unit(), ph: '0' }, { k: 'reps', label: 'Reps', ph: '0' }];
  if (type === 'bww') return [{ k: 'weight', label: '+' + unit(), ph: '0' }, { k: 'reps', label: 'Reps', ph: '0' }];
  if (type === 'abw') return [{ k: 'weight', label: '−' + unit(), ph: '0' }, { k: 'reps', label: 'Reps', ph: '0' }];
  if (type === 'bw' || type === 'reps') return [{ k: 'reps', label: 'Reps', ph: '0' }];
  if (type === 'dur') return [{ k: 'reps', label: 'Time', ph: 'm:ss', time: true }];
  if (type === 'dd') return [{ k: 'weight', label: 'Miles', ph: '0', raw: true }, { k: 'reps', label: 'Time', ph: 'm:ss', time: true }];
  return [{ k: 'weight', label: unit(), ph: '0' }, { k: 'reps', label: 'Reps', ph: '0' }];
}
function setLabel(s, j, sets) { if (s.type === 'W') return 'W'; if (s.type === 'D') return 'D'; if (s.type === 'F') return 'F'; let n = 0; for (let k = 0; k <= j; k++) if (sets[k].type !== 'W') n++; return n; }
function setRow(s, j, i, x, ex, prev, cols, rpe, hold) {
  const p = prev[j]; const pv = p ? setDisp(p, ex) : '';
  const val = (c) => { const v = s[c.k]; if (v == null || v === '') return ''; if (c.time) return fmtDur(v); if (c.raw || c.k === 'reps') return v; return toDisp(v); };
  const ph = (c) => { if (!p) return c.ph; const v = p[c.k]; if (v == null) return c.ph; if (c.time) return fmtDur(v); if (c.raw || c.k === 'reps') return v; return toDisp(v); };
  return `<div class="setrow ${s.done ? 'done' : ''}">
    <button class="sn ${s.type}" onclick="A.setType(${i},${j})" aria-label="Set type">${setLabel(s, j, x.sets)}${s.pr && s.pr.length ? `<span class="tro">${I.trophy}</span>` : ''}</button>
    <button class="prev" onclick="A.fillPrev(${i},${j})" title="Tap to use previous">${esc(pv)}</button>
    ${cols.map(c => `<input type="${c.time ? 'text' : 'number'}" inputmode="decimal" step="any" placeholder="${ph(c)}" value="${val(c)}" onchange="A.setVal(${i},${j},'${c.k}',this.value,${!!c.time})" aria-label="${c.label}">`).join('')}
    ${rpe ? `<input type="number" inputmode="decimal" step="0.5" min="0" max="10" placeholder="—" value="${effortShow(s.rpe)}" onchange="A.setVal(${i},${j},'rpe',this.value,false)" aria-label="${effortLabel()}">` : ''}
    ${hold ? holdBtn(s, i, j) : ''}<button class="ck" onclick="A.toggleDone(${i},${j})" aria-label="Complete set">${I.check}</button>
  </div>`;
}
function parseDur(v) { if (v == null || v === '') return null; v = String(v).trim(); if (/^\d+$/.test(v)) return +v; const parts = v.split(':').map(Number); if (parts.some(isNaN)) return null; return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1]; }
A.wField = (k, v) => { const w = curW(); w[k] = v; saveW(); };
A.wStart = v => { const w = curW(); const t = new Date(v).getTime(); if (!isNaN(t)) { const d = (w.end || Date.now()) - w.start; w.start = t; if (w.end) w.end = t + d; saveW(300); } };
A.exField = (i, k, v) => { curW().exercises[i][k] = v; saveW(); };
A.setVal = (i, j, k, v, isTime) => {
  const w = curW(), x = w.exercises[i], s = x.sets[j]; const ex = exById(x.exId);
  if (k === 'rpe') s.rpe = effortRead(v); // RIR mode: typed RIR, stored as RPE (ui/rx-editor.js)
  else if (isTime) s.reps = parseDur(v);
  else if (k === 'reps') s.reps = v === '' ? null : Math.max(0, Math.round(+v));
  else if (ex.type === 'dd') s.weight = v === '' ? null : +v;
  else s.weight = fromDisp(v);
  saveW();
};
A.addSet = i => { const x = curW().exercises[i]; const last = x.sets[x.sets.length - 1]; x.sets.push({ type: 'N', weight: last ? last.weight : null, reps: last ? last.reps : null, rpe: null, done: false, pr: [] }); saveW(300); render(); };
A.fillPrev = (i, j) => { const w = curW(), x = w.exercises[i]; const p = prevSets(x.exId, w)[j]; if (!p) return; x.sets[j].weight = p.weight; x.sets[j].reps = p.reps; saveW(300); render(); };
A.setType = (i, j) => {
  const x = curW().exercises[i], s = x.sets[j];
  sheet(`<h2>Set ${j + 1}</h2><div class="menu">
    <button onclick="A.applyType(${i},${j},'W')"><span class="k" style="color:var(--gold)">W</span> Warm-up set <span class="small muted" style="margin-left:auto">not counted for PRs</span></button>
    <button onclick="A.applyType(${i},${j},'N')"><span class="k">${setLabel({ type: 'N' }, j, x.sets)}</span> Normal set</button>
    <button onclick="A.applyType(${i},${j},'D')"><span class="k" style="color:var(--info)">D</span> Drop set</button>
    <button onclick="A.applyType(${i},${j},'F')"><span class="k" style="color:var(--warn)">F</span> Failure set</button>
    <button class="danger" onclick="A.delSet(${i},${j})">${I.trash} Remove set</button></div>`);
};
A.applyType = (i, j, t) => { curW().exercises[i].sets[j].type = t; closeLayer(); saveW(300); render(); };
A.delSet = (i, j) => { const x = curW().exercises[i]; x.sets.splice(j, 1); closeLayer(); saveW(300); render(); };
A.toggleDone = (i, j) => {
  const w = curW(), x = w.exercises[i], s = x.sets[j]; const ex = exById(x.exId);
  if (typeof HT !== 'undefined' && HT.s === s) { clearInterval(HT.t); holdClear(); }
  if (!s.done) {
    // autofill from previous / placeholder when blank
    const p = prevSets(x.exId, w)[j];
    const cols = colsFor(ex.type);
    cols.forEach(c => { if (s[c.k] == null || s[c.k] === '') { if (S.settings.prevAutofill && p && p[c.k] != null) s[c.k] = p[c.k]; else if (c.k === 'reps' && ex.type !== 'dur' && ex.type !== 'dd') s[c.k] = null; } });
    if (['wr', 'bw', 'bww', 'abw', 'reps'].includes(ex.type) && !(s.reps > 0)) { toast('Enter reps before completing the set'); return; }
    if (ex.type === 'wr' && !(s.weight >= 0) ) s.weight = 0;
    s.done = true; s.doneAt = Date.now();
    // PRs: records before this workout + earlier completed sets in this workout
    const rec = recordsFor(x.exId, w.start, w.id);
    w.exercises.forEach(y => { if (y.exId !== x.exId) return; y.sets.forEach(z => { if (z !== s && z.done && (z.doneAt || 0) <= s.doneAt) foldRecord(rec, z, ex, w.start); }); });
    s.pr = detectPRs(s, ex, rec, w.start);
    if (s.pr.length) { toast(`${ex.name}: new ${s.pr.map(k => PR_LABEL[k]).join(' & ')} PR!`); }
    primeAudio(); if (s.pr.length) sfx.pr(); else sfx.set();
    if (S.settings.autoRest && x.restSec && !UI.editingWorkoutId) startRest(x.restSec);
  } else { s.done = false; s.pr = []; }
  saveW(300); render();
}
A.exMenu = i => {
  const w = curW(), x = w.exercises[i]; const ex = exById(x.exId);
  sheet(`<h2>${esc(ex.name)}</h2><div class="menu">
    <button onclick="A.closeLayer();A.openEx('${x.exId}')">${I.chart} Exercise details & history</button>
    <button onclick="A.closeLayer();A.videoSheet('${x.exId}')"><span style="width:20px;text-align:center;color:var(--accent)">▶</span> Form videos</button>
    <button onclick="A.closeLayer();A.replaceEx(${i})">${I.swap} ${varFamilyOf(x.exId) ? 'Switch variation or replace' : 'Replace exercise'}</button>
    <button onclick="A.closeLayer();A.superset(${i})">${I.link} ${x.ss ? 'Remove from superset' : 'Superset with next exercise'}</button>
    <button onclick="A.closeLayer();A.moveEx(${i},-1)" ${i === 0 ? 'disabled' : ''}>${I.up} Move up</button>
    <button onclick="A.closeLayer();A.moveEx(${i},1)" ${i === w.exercises.length - 1 ? 'disabled' : ''}>${I.down} Move down</button>
    <button onclick="A.closeLayer();A.exRest(${i})">${I.timer} Rest timer for this exercise</button>
    <button class="danger" onclick="A.closeLayer();A.removeEx(${i})">${I.trash} Remove exercise</button></div>`);
};
A.moveEx = (i, d) => { const xs = curW().exercises; const j = i + d; if (j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j], xs[i]]; saveW(300); render(); };
A.removeEx = i => { curW().exercises.splice(i, 1); saveW(300); render(); };
A.superset = i => { const xs = curW().exercises; const x = xs[i]; if (x.ss) { const g = x.ss; xs.forEach(y => { if (y.ss === g) y.ss = 0; }); } else { const n = xs[i + 1]; if (!n) { toast('Add another exercise below first'); return; } const g = n.ss || (Math.max(0, ...xs.map(y => y.ss || 0)) % 3) + 1; x.ss = g; n.ss = g; } saveW(300); render(); };
A.exRest = i => {
  const x = curW().exercises[i]; const opts = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
  sheet(`<h2>Rest after each set</h2><div class="chips">${opts.map(o => `<button class="chip ${x.restSec === o ? 'on' : ''}" onclick="A.setExRest(${i},${o})">${o ? fmtDur(o) : 'Off'}</button>`).join('')}</div><div class="row"><input class="f" type="number" id="restCustom" placeholder="Custom seconds" inputmode="numeric"><button class="btn" onclick="A.setExRest(${i},+document.getElementById('restCustom').value||0)">Set</button></div>`);
};
A.setExRest = (i, v) => { curW().exercises[i].restSec = v; closeLayer(); saveW(300); render(); };
A.replaceEx = i => openPicker({ single: true, title: 'Replace with', near: curW().exercises[i].exId, onPick: ids => { const x = curW().exercises[i]; x.exId = ids[0]; x.sets.forEach(s => { s.done = false; s.pr = []; }); saveW(300); render(); } });
A.addExercises = () => openPicker({ onPick: ids => { const w = curW(); ids.forEach(id => { const t = lastSetsFor(id); w.exercises.push({ exId: id, notes: '', restSec: S.settings.restDefault, ss: 0, sets: t }); }); saveW(300); render(); setTimeout(() => { const b = $('#exb' + (w.exercises.length - 1)); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); } });
function lastSetsFor(exId) { const h = exHistory(exId); const n = h.length ? Math.max(1, h[0].sets.length) : 3; const prev = h.length ? h[0].sets : []; return Array.from({ length: n }, (_, j) => ({ type: prev[j] && prev[j].type === 'W' ? 'W' : 'N', weight: null, reps: null, rpe: null, done: false, pr: [] })); }
A.leaveWorkout = () => { if (UI.editingWorkoutId) { A.cancelEdit(); return; } UI.stack = []; go('home', {}, false); };
A.cancelWorkout = async () => { if (await confirmDlg('Cancel workout?', 'All sets from this session will be discarded.', 'Cancel workout', true)) { S.active = null; save('active', 'main'); stopRest(); UI.stack = []; go('home', {}, false); } };
A.cancelEdit = () => { const id = UI.editingWorkoutId; if (UI._editBackup) { S.workouts[id] = UI._editBackup; save('workouts', id); } UI.editingWorkoutId = null; UI._editBackup = null; go('workoutDetail', { id }, false); };

/* ---- finish ---- */
// skipMob: true when the cool-down offer was already answered (or isn't wanted), so Finish goes straight through.
A.finish = async (skipMob) => {
  const w = curW(); const editing = !!UI.editingWorkoutId;
  if (!editing && skipMob !== true && mobBeforeFinish(w)) return; // offers a cool-down first (ui/mobility.js)
  if (!editing && UI.flow) flowStop(true);
  if (!editing && UI.iv) ivStop(true);
  const anyDone = w.exercises.some(x => x.sets.some(s => s.done));
  if (!anyDone && !editing) { if (!(await confirmDlg('No completed sets', 'Finish anyway? The workout will be saved with no sets.', 'Finish'))) return; }
  // keep only done sets; what was left undone is remembered beside them for History (domain/plan.js)
  dropUndone(w);
  if (!editing) w.end = Date.now(); // set before the review, which looks at how long the session took
  finishPlanFields(w); // completion and the session review vs. the plan frozen at start (no-op for workouts without one)
  if (editing) {
    // recompute PRs and XP in chronological order
    recomputeWorkoutPRs(w); w.xp = xpFor(w).base; UI.editingWorkoutId = null; UI._editBackup = null; save('workouts', w.id); arSync(w); checkAchievements(); checkGoals(); toast('Workout updated'); go('workoutDetail', { id: w.id }, false); return;
  }
  stopRest();
  const xp = xpFor(w); let bonus = 0;
  const stBefore = streakInfo();
  S.workouts[w.id] = w; S.active = null;
  const progId = programOnFinish(w); if (progId) save('programs', progId); // plan: programId on the workout, rotation moves on
  const stAfter = streakInfo();
  if (stAfter.thisWeek === stAfter.target && stBefore.thisWeek < stBefore.target) { const X = S.settings.xp; bonus += Math.min(X.streakWeek * 3, X.streakWeek + (X.streakStep ?? 25) * Math.max(0, stAfter.current - 1)); }
  w.xp = xp.base + bonus; w.xpBonus = bonus;
  save('workouts', w.id); save('active', 'main');
  const fresh = checkAchievements(); const goalsDone = checkGoals();
  if (w.templateId && S.templates[w.templateId]) {
    const t = S.templates[w.templateId]; t.lastUsed = w.end;
    const tf = timefitAfterFinish(w, t); // two roomy sessions in a row give back the most recent time-fit step
    if (tf.restored) setTimeout(() => toast(`${t.name}: you've had time to spare, so the last time-saving change was undone`, 5000), 1200);
    save('templates', w.templateId);
  }
  arSync(w); // what the session changes for next time (domain/autoreg.js)
  UI.stack = []; go('home', {}, false);
  showSummary(w, xp, bonus, fresh, goalsDone, stAfter);
  reviewAfterFinish(w); // questions about what was flagged, over the summary (ui/review.js)
};
function recomputeWorkoutPRs(w) {
  const recs = {}; const flat = [];
  w.exercises.forEach(x => x.sets.forEach(s => flat.push({ x, s })));
  flat.sort((a, b) => (a.s.doneAt || 0) - (b.s.doneAt || 0));
  flat.forEach(({ x, s }) => { const ex = exById(x.exId); recs[x.exId] = recs[x.exId] || recordsFor(x.exId, w.start, w.id); s.pr = detectPRs(s, ex, recs[x.exId], w.start); foldRecord(recs[x.exId], s, ex, w.start); });
}
function showSummary(w, xp, bonus, fresh, goalsDone, st) {
  const stats = workoutStats(w); const prs = [];
  w.exercises.forEach(x => x.sets.forEach(s => { if (s.pr && s.pr.length) prs.push(`${exById(x.exId).name}: ${setDisp(s, exById(x.exId))} — ${s.pr.map(k => PR_LABEL[k]).join(', ')}`); }));
  const lv = levelInfo(totalXP()); const lvBefore = levelInfo(totalXP() - w.xp);
  modal(`<div class="eyebrow">Workout complete</div><h1>${esc(w.name)}</h1>
  ${reviewCardHTML(w)}${nextTimeCardHTML(w)}
  <div class="xpbig">+${w.xp.toLocaleString()} XP</div>
  <div class="small muted">${[`${xp.workout} for finishing`, xp.sets || workoutKind(w) !== 'mobility' ? `${xp.sets} for ${xp.setCount ?? workoutStats(w).sets} sets` : '', xp.mobility ? `${xp.mobility} for mobility` : '', xp.reps ? `${xp.reps} for ${xp.repCount} reps` : '', xp.minutes ? `${xp.minutes} for ${xp.minCount} min` : '', xp.volume ? `${xp.volume} for volume` : '', xp.prs ? `${xp.prs} for PRs` : '', bonus ? `${bonus} week-${st.current} streak bonus` : ''].filter(Boolean).join(' + ')}</div>
  ${lv.level > lvBefore.level ? `<div class="card accent"><b>Level up!</b> You're now level ${lv.level} — ${esc(lv.title)}</div>` : `<div class="bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div><div class="small muted">Level ${lv.level} · ${(lv.next - lv.xp).toLocaleString()} XP to next</div>`}
  <div class="grid3"><div class="tile"><div class="v">${fmtDurShort(stats.duration)}</div><div class="l">Duration</div></div>${workoutKind(w) === 'mobility' ? `<div class="tile"><div class="v">${w.exercises.length}</div><div class="l">Drills</div></div>` : `<div class="tile"><div class="v">${fmtVol(stats.volume)}</div><div class="l">Volume ${unit()}</div></div>`}<div class="tile"><div class="v">${stats.sets}</div><div class="l">Sets</div></div></div>
  ${prs.length ? `<div class="stack" style="gap:6px"><div class="eyebrow">${prs.length} personal record${prs.length > 1 ? 's' : ''}</div>${prs.map(p => `<div class="summary-pr">${I.trophy}<span>${esc(p)}</span></div>`).join('')}</div>` : ''}
  ${fresh.length ? `<div class="stack" style="gap:6px"><div class="eyebrow">Achievements unlocked</div>${fresh.map(a => `<div class="summary-pr">${I.medal}<span><b>${esc(a.name)}</b> — ${esc(a.desc)}</span></div>`).join('')}</div>` : ''}
  ${goalsDone.length ? `<div class="stack" style="gap:6px"><div class="eyebrow">Goals reached (+${S.settings.xp.goal} XP each)</div>${goalsDone.map(g => `<div class="summary-pr">${I.target}<span>${esc(goalTitle(g))}</span></div>`).join('')}</div>` : ''}
  ${figPending() ? `<button class="btn primary block" onclick="A.closeLayer();A.openFigs()">Open ${figPending()} new figurine${figPending() > 1 ? 's' : ''}</button>` : ''}
  <div class="small muted">${st.thisWeek}/${st.target} workouts this week · ${st.current} week streak</div>
  <button class="link" onclick="A.undoFinish('${w.id}')">Finished by mistake? Undo and keep going</button>
  <div class="row">${workoutKind(w) === 'mobility' ? `<button class="btn ghost block" onclick="A.closeLayer();A.mobSaveFromWorkout('${w.id}')">Save as flow</button>` : `<button class="btn ghost block" onclick="A.closeLayer();A.saveAsTemplate('${w.id}')">Save as routine</button>`}<button class="btn primary block" onclick="A.closeLayer()">Done</button></div>`);
  if (prs.length || fresh.length || lv.level > lvBefore.level) confetti();
  if (lv.level > lvBefore.level) sfx.levelup(); else if (fresh.length) sfx.sparkle(); else sfx.finish();
}
// Takes the finish back even after review questions were answered (each answer is an undo step of its own).
A.undoFinish = id => { let n = 0; do { A.undo(); } while (S.workouts[id] && !S.active && undoPeek() && ++n < 12); };
A.saveAsTemplate = async id => {
  const w = S.workouts[id] || S.active; if (!w) return; const name = await promptDlg('Routine name', w.name); if (!name) return;
  const t = { id: uid(), name, folder: '', createdAt: Date.now(), updatedAt: Date.now(), exercises: w.exercises.map(x => ({ exId: x.exId, notes: x.notes, restSec: x.restSec, ss: x.ss || 0, sets: x.sets.map(s => ({ type: s.type, weight: s.weight, reps: s.reps })) })) };
  S.templates[t.id] = t; save('templates', t.id); checkAchievements(); toast('Routine saved'); render();
};

