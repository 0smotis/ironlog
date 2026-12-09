/* ---------- Home: workout calendar, week strip ⇄ month grid, with a day sheet (MASTER_PLAN §5 WorkoutCalendar) ---------- */
// Past days show exactly what History shows (the shared dayMap); today and later show the plan.
// Paging and switching week/month re-render only this card (id "hcal").
const DOW_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'], DOW_NAME = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function calAnchor() { return UI.home.calCursor || dateKey(Date.now()); }
function homeCalendar() {
  const today = dateKey(Date.now()), mode = S.settings.home.cal === 'month' ? 'month' : 'week', anchor = calAnchor();
  let from, to, title, cells = '';
  const ws = S.settings.weekStart;
  if (mode === 'week') {
    from = dateKey(startOfWeek(keyToDate(anchor).getTime())); to = addDays(from, 6);
    const a = keyToDate(from), b = keyToDate(to);
    title = a.getMonth() === b.getMonth() ? `${fmtDate(a, { month: 'short', day: 'numeric' })} – ${b.getDate()}` : `${fmtDate(a, { month: 'short', day: 'numeric' })} – ${fmtDate(b, { month: 'short', day: 'numeric' })}`;
  } else {
    const a = keyToDate(anchor), first = new Date(a.getFullYear(), a.getMonth(), 1, 12);
    from = dateKey(startOfWeek(first.getTime()));
    const last = new Date(a.getFullYear(), a.getMonth() + 1, 0, 12);
    to = addDays(dateKey(startOfWeek(last.getTime())), 6);
    title = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
  const info = scheduleRange(from, to, today), month = keyToDate(anchor).getMonth();
  for (let k = from; k <= to; k = addDays(k, 1)) cells += dayCell(info[k], mode === 'month' && keyToDate(k).getMonth() !== month);
  const days = Object.values(info).filter(d => mode === 'week' || keyToDate(d.key).getMonth() === month);
  const done = days.filter(d => d.workouts.some(isTrainingSession)).length, planned = days.filter(d => d.state === 'scheduled').length, missed = days.filter(d => d.state === 'missed').length;
  const p = activeProgram(), nx = p ? nextPlanned(today) : null, nxT = nx ? routineById(nx.plannedId) : null;
  const isNow = mode === 'week' ? from <= today && today <= to : keyToDate(today).getMonth() === month && keyToDate(today).getFullYear() === keyToDate(anchor).getFullYear();
  return `<div class="card stack" id="hcal" style="gap:10px">
    <div class="row between"><div class="row" style="gap:4px"><button class="iconbtn sm" onclick="A.calStep(-1)" aria-label="Previous">${I.back}</button><button class="caltitle" onclick="A.calToday()" ${isNow ? 'disabled' : ''}>${esc(title)}</button><button class="iconbtn sm" onclick="A.calStep(1)" aria-label="Next">${I.chev}</button></div>
      <div class="seg sm"><button class="${mode === 'week' ? 'on' : ''}" onclick="A.calMode('week')">Week</button><button class="${mode === 'month' ? 'on' : ''}" onclick="A.calMode('month')">Month</button></div></div>
    <div class="hcal ${mode}">${Array.from({ length: 7 }, (_, i) => `<div class="dh">${mode === 'week' ? DOW_NAME[(ws + i) % 7] : DOW_SHORT[(ws + i) % 7]}</div>`).join('')}${cells}</div>
    <div class="row between small muted" style="flex-wrap:wrap;gap:6px"><span>${[done ? `${done} trained` : '', planned ? `${planned} planned` : '', missed ? `${missed} missed` : ''].filter(Boolean).join(' · ') || (p ? 'Nothing planned' : 'No plan yet')}</span>
      <span class="calkey"><i class="k done"></i>done <i class="k sched"></i>planned <i class="k miss"></i>missed <i class="k mob"></i>mobility</span></div>
    <div class="row between" style="gap:8px">${p ? `<span class="small">${nxT ? `Next: <b>${esc(nxT.name)}</b> · ${relDate(keyToDate(nx.key).getTime())}` : nx ? 'Next: <b>routine removed</b>' : '<span class="muted">Nothing planned in the next 2 weeks</span>'}</span>` : '<span class="small muted">Pick which routine falls on which day.</span>'}<button class="btn sm soft" onclick="A.planWeek()">${I.cal} ${p ? 'Edit plan' : 'Plan my week'}</button></div>
  </div>`;
}
function dayCell(d, dim) {
  const n = keyToDate(d.key).getDate(), cls = ['d', 'st-' + d.state];
  if (d.today) cls.push('today'); if (dim) cls.push('dim');
  if (d.state === 'done') cls.push('k-' + (d.kinds.includes('strength') ? 'strength' : d.kinds.includes('conditioning') ? 'conditioning' : d.kinds[0] || 'strength'));
  if (d.missedTraining) cls.push('missed-too');
  const t = d.plannedId ? routineById(d.plannedId) : null;
  const tip = d.state === 'done' ? d.workouts.map(w => w.name).join(', ') : d.state === 'scheduled' ? (t ? t.name : 'Routine removed') : d.state === 'missed' ? 'Missed' : d.state === 'rest' ? 'Rest day' : '';
  const label = `${fmtDate(keyToDate(d.key), { weekday: 'long', month: 'long', day: 'numeric' })}${tip ? ': ' + tip : ''}`;
  const sub = d.state === 'done' && d.workouts.length > 1 ? `<small>×${d.workouts.length}</small>` : '';
  return `<button class="${cls.join(' ')}" onclick="A.calDaySheet('${d.key}')" aria-label="${esc(label)}" title="${esc(tip)}"><span>${n}</span>${sub}<i class="mk"></i></button>`;
}
function refreshCalendar() { if (UI.view === 'home') renderRegion('hcal', homeCalendar()); }
A.calStep = dir => {
  const a = keyToDate(calAnchor());
  if (S.settings.home.cal === 'month') { a.setDate(1); a.setMonth(a.getMonth() + dir); } else a.setDate(a.getDate() + 7 * dir);
  UI.home.calCursor = dateKey(a.getTime()); refreshCalendar();
};
A.calToday = () => { UI.home.calCursor = null; refreshCalendar(); };
A.calMode = m => { S.settings.home.cal = m; save('settings', 'main'); refreshCalendar(); };

/* ---- DaySheet: a finished session's summary, or the plan for that day (Start / Move / Skip / plan a routine) ---- */
A.calDaySheet = k => {
  const today = dateKey(Date.now()), d = scheduleRange(k, k, today)[k], p = activeProgram();
  UI.home.daySheet = k;
  const when = fmtDate(keyToDate(k), { weekday: 'long', month: 'long', day: 'numeric' });
  const parts = [`<h2>${esc(when)}</h2>`];
  d.workouts.forEach(w => parts.push(sessionSummary(w)));
  const t = d.plannedId ? routineById(d.plannedId) : null;
  if (!d.past && d.state !== 'done' && p) {
    if (d.state === 'scheduled') parts.push(plannedBlock(k, d, t, today));
    else parts.push(`<div class="card flat stack" style="gap:8px;background:var(--surface2)"><b>${d.skipped ? 'Rest day · skipped from the plan' : 'Rest day'}</b><div class="small muted">Nothing planned. You can put a routine on this day.</div>${planPicker(k)}${d.override ? `<button class="btn sm ghost" onclick="A.dayUndo('${k}')">Undo change to this day</button>` : ''}</div>`);
  } else if (d.state === 'done' && !d.past && d.plannedId && !d.workouts.some(isTrainingSession)) parts.push(plannedBlock(k, d, t, today));
  if (d.past && d.state === 'missed') parts.push(`<div class="card flat stack" style="gap:4px;background:var(--surface2)"><b>Missed</b><div class="small muted">${t ? `${esc(t.name)} was planned.` : 'A session was planned.'} ${p && p.schedule.mode === 'rotation' ? 'Your rotation picks up where it left off.' : 'Nothing moves; the plan carries on.'}</div></div>`);
  if (d.past && d.missedTraining) parts.push(`<div class="small muted">${t ? esc(t.name) : 'A training session'} was planned this day.</div>`);
  if (!d.workouts.length && (d.past || !p)) {
    if (!(d.past && d.state === 'missed')) parts.push(`<div class="empty" style="padding:16px">${d.past ? 'No workout logged.' : 'No plan yet.'}</div>`);
    if (!p) parts.push(`<button class="btn soft block" onclick="A.closeLayer();A.planWeek()">${I.cal} Plan my week</button>`);
  }
  if (k === today && !S.active && d.state !== 'scheduled') parts.push(`<button class="btn ghost block" onclick="A.closeLayer();A.startEmpty()">${I.plus} Start an empty workout</button>`);
  sheet(parts.join(''), { onClose: () => { UI.home.daySheet = null; } });
};
function sessionSummary(w) {
  const st = workoutStats(w), comp = w.completion != null ? Math.round(w.completion * 100) : null, kind = workoutKind(w);
  const lines = w.exercises.map(x => { const ex = exById(x.exId); const best = x.sets.filter(s => s.type !== 'W').sort((a, b) => e1rm(effWeight(b, ex, w.start), b.reps) - e1rm(effWeight(a, ex, w.start), a.reps))[0]; return `<div class="row between"><span>${x.sets.length} × ${esc(ex.name)}</span><span class="muted tnum">${best ? setDisp(best, ex) : ''}</span></div>`; }).join('');
  return `<div class="card stack" style="gap:8px"><div class="row between"><b style="font-size:16px">${esc(w.name)}</b><span class="small muted">${fmtTime(w.start)}</span></div>
    <div class="grid3"><div class="tile flat"><div class="v">${fmtDurShort(st.duration)}</div><div class="l">Duration</div></div><div class="tile flat"><div class="v">${fmtVol(st.volume)}</div><div class="l">Volume ${unit()}</div></div><div class="tile flat"><div class="v">${st.sets}</div><div class="l">Sets</div></div></div>
    <div class="row small muted" style="gap:8px;flex-wrap:wrap">${kind !== 'strength' ? `<span class="pill info">${esc(kind)}</span>` : ''}${st.prs ? `<span class="pill pr">${I.trophy} ${st.prs} PR</span>` : ''}${comp != null ? `<span class="pill ${comp >= 100 ? 'good' : ''}">${comp}% of plan</span>` : ''}<span class="pill acc">+${w.xp || 0} XP</span>${w.daily ? '<span class="pill">Daily</span>' : ''}</div>
    ${lines ? `<div class="small" style="line-height:1.5">${lines}</div>` : ''}${w.notes ? `<div class="small muted">${esc(w.notes)}</div>` : ''}
    <button class="btn sm block" onclick="A.closeLayer();A.openWorkout('${w.id}')">Open full workout</button></div>`;
}
function plannedBlock(k, d, t, today) {
  if (!t) return `<div class="card flat stack" style="gap:8px;background:var(--surface2)"><b>Routine removed</b><div class="small muted">The routine planned for this day was deleted.</div><button class="btn sm primary" onclick="A.closeLayer();A.planWeek()">Re-plan my week</button>${planPicker(k)}</div>`;
  // only free days: moving onto a day that already has a session (or training done) would silently replace it
  const free = scheduleRange(today, addDays(today, 13), today);
  const moveTo = Object.values(free).filter(x => x.key !== k && x.state !== 'scheduled' && !x.workouts.some(isTrainingSession)).slice(0, 7).map(x => x.key);
  return `<div class="card flat stack" style="gap:8px;background:var(--surface2)"><div class="eyebrow">Planned</div><div class="row between"><b>${esc(t.name)}</b><span class="small muted">${t.exercises.length} exercises · ~${routineMinutes(t)} min</span></div>
    <div class="small muted" style="line-height:1.4">${esc(t.exercises.slice(0, 5).map(x => exById(x.exId).name).join(', '))}${t.exercises.length > 5 ? ` +${t.exercises.length - 5} more` : ''}</div>
    ${k === today ? (S.active && S.active.templateId === d.plannedId ? `<button class="btn primary block" onclick="A.closeLayer();A.resume()">Resume</button>` : `<button class="btn primary block" onclick="A.closeLayer();A.startTemplate('${d.plannedId}')">${I.play} Start now</button>`) : ''}
    <div class="small">Move to <span class="muted">· free days</span></div><div class="chips">${moveTo.length ? '' : '<span class="small muted">No free day in the next two weeks</span>'}${moveTo.map(x => `<button class="chip" onclick="A.dayMove('${k}','${x}')">${x === today ? 'Today' : `${DOW_NAME[keyDow(x)]} ${keyToDate(x).getDate()}`}</button>`).join('')}</div>
    <div class="row" style="gap:8px"><button class="btn sm ghost block" onclick="A.daySkip('${k}')">Skip · rest day</button>${d.override ? `<button class="btn sm ghost block" onclick="A.dayUndo('${k}')">Undo change</button>` : ''}</div></div>`;
}
function planPicker(k) {
  const opts = planRoutineOptions();
  if (!opts.length) return '';
  return `<div class="row" style="gap:8px"><select class="f" id="dp_sel" style="min-height:38px">${opts}</select><button class="btn sm primary" onclick="A.daySet('${k}', document.getElementById('dp_sel').value)">Plan it</button></div>`;
}
// <option>s for routine selects: your routines first, then the example routines you haven't hidden.
function planRoutineOptions(selected = '') {
  const mine = Object.values(S.templates).filter(t => !t.example).sort((a, b) => a.name.localeCompare(b.name));
  const ex = exampleTemplates().filter(t => !S.templates[t.id] && !(S.profile.hiddenEx || []).includes(t.id));
  const o = t => `<option value="${t.id}" ${t.id === selected ? 'selected' : ''}>${esc(t.name)}</option>`;
  return (mine.length ? `<optgroup label="My routines">${mine.map(o).join('')}</optgroup>` : '') + (ex.length ? `<optgroup label="Examples">${ex.map(o).join('')}</optgroup>` : '');
}
function afterDayChange(ids, k, msg) { ids.forEach(id => save('programs', id)); closeLayer(); if (msg) toast(msg); refreshCalendar(); refreshGoals(); if (k) A.calDaySheet(k); }
A.daySkip = k => afterDayChange(setDayOverride(k, { skip: true }), k, 'Skipped · rest day');
A.dayUndo = k => afterDayChange(setDayOverride(k, null), k, 'Back to the plan');
A.daySet = (k, id) => { if (!id) return; afterDayChange(setDayOverride(k, { templateId: id }), k, `${(routineById(id) || {}).name || 'Routine'} planned`); };
A.dayMove = (from, to) => afterDayChange(moveSession(from, to), to, `Moved to ${fmtDate(keyToDate(to), { weekday: 'long' })}`);
