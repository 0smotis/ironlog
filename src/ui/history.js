/* ====================== HISTORY ====================== */
function vHistory() {
  const ws = workoutsSorted();
  const right = `<div class="seg" style="width:auto"><button class="${UI.histMode === 'list' ? 'on' : ''}" onclick="UI.histMode='list';render()">List</button><button class="${UI.histMode === 'cal' ? 'on' : ''}" onclick="UI.histMode='cal';render()">Calendar</button></div>`;
  let body;
  if (UI.histMode === 'cal') body = calendarHTML();
  else if (!ws.length) body = '<div class="empty">No workouts yet. Your finished workouts appear here.</div>';
  else { let month = ''; body = ws.map(w => { const m = new Date(w.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); const head = m !== month ? `<div class="eyebrow" style="margin-top:6px">${m} · ${ws.filter(x => new Date(x.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) === m).length} workouts</div>` : ''; month = m; return head + workoutCard(w); }).join(''); }
  return `${topbar('History', { right })}${body}`;
}
function workoutCard(w) {
  const st = workoutStats(w);
  return `<button class="card stack" style="text-align:left;gap:6px" onclick="A.openWorkout('${w.id}')"><div class="row between"><b style="font-size:16px">${esc(w.name)}</b><span class="small muted">${relDate(w.start)}</span></div>
  <div class="row small muted" style="gap:10px;flex-wrap:wrap"><span>${I.clock} ${fmtDurShort(st.duration)}</span>${workoutKind(w) === 'mobility' ? `<span class="pill good">${I.stretch} Mobility</span>` : `<span>${I.bell} ${fmtVol(st.volume)} ${unit()}</span>`}${st.prs ? `<span class="pill pr">${I.trophy} ${st.prs} PR</span>` : ''}<span class="pill acc">+${w.xp || 0} XP</span>${flagPillHTML(w)}</div>
  <div class="small" style="line-height:1.5">${exercisesWithUndone(w).map(({ x, undone }) => { const ex = exById(x.exId); if (undone) return `<div class="row between undone"><span>0/${x.sets.length} × ${esc(ex.name)}</span><span>Not done</span></div>`; const best = x.sets.filter(s => s.type !== 'W').sort((a, b) => e1rm(effWeight(b, ex, w.start), b.reps) - e1rm(effWeight(a, ex, w.start), a.reps))[0]; const left = (x.undone || []).length; return `<div class="row between"><span>${x.sets.length}${left ? `<span class="undone">/${x.sets.length + left}</span>` : ''} × ${esc(ex.name)}</span><span class="muted tnum">${best ? setDisp(best, ex) : ''}</span></div>`; }).join('')}</div></button>`;
}
function calendarHTML() {
  const now = new Date(); const m = UI.calMonth ? new Date(UI.calMonth) : new Date(now.getFullYear(), now.getMonth(), 1);
  const byDay = dayMap(); // shared with the Home calendar (core/derived)
  const first = new Date(m.getFullYear(), m.getMonth(), 1); const ws = S.settings.weekStart; const lead = (first.getDay() - ws + 7) % 7; const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']; const hdr = Array.from({ length: 7 }, (_, i) => names[(ws + i) % 7]);
  let cells = ''; for (let i = 0; i < lead; i++) cells += '<div></div>';
  for (let d = 1; d <= days; d++) { const t = new Date(m.getFullYear(), m.getMonth(), d); const k = dateKey(t); const has = byDay[k], mob = has && has.every(w => workoutKind(w) === 'mobility'); cells += `<button class="d ${has ? 'has' : ''} ${mob ? 'mob' : ''} ${k === dateKey(now) ? 'today' : ''}" ${has ? `onclick="A.calDay('${k}')"` : ''}>${d}</button>`; }
  const monthW = workoutsSorted().filter(w => new Date(w.start).getMonth() === m.getMonth() && new Date(w.start).getFullYear() === m.getFullYear());
  const sel = UI.calDay && byDay[UI.calDay] ? byDay[UI.calDay] : null;
  return `<div class="card"><div class="row between" style="margin-bottom:8px"><button class="iconbtn" onclick="A.calNav(-1)">${I.back}</button><b>${m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><button class="iconbtn" onclick="A.calNav(1)">${I.chev}</button></div><div class="cal">${hdr.map(h => `<div class="dh">${h}</div>`).join('')}${cells}</div><div class="small muted" style="margin-top:8px">${monthW.length} workouts · ${fmtVol(monthW.reduce((a, w) => a + workoutStats(w).volume, 0))} ${unit()} this month</div></div>${sel ? sel.map(workoutCard).join('') : ''}`;
}
A.calNav = d => { const now = new Date(); const m = UI.calMonth ? new Date(UI.calMonth) : new Date(now.getFullYear(), now.getMonth(), 1); m.setMonth(m.getMonth() + d); UI.calMonth = m.getTime(); UI.calDay = null; render(); };
A.calDay = k => { UI.calDay = k; render(); };
// A set that was never done: what was written in for it, or a dash when nothing was.
function undoneDisp(s, ex) { return s.weight == null && s.reps == null ? '—' : setDisp(s, ex); }
A.openWorkout = id => go('workoutDetail', { id });
function vWorkoutDetail() {
  const w = S.workouts[UI.params.id]; if (!w) { UI.view = 'history'; return vHistory(); } const st = workoutStats(w), marks = evSetMarks(w);
  return `${topbar(w.name, { back: true, sub: `${fmtDate(w.start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${fmtTime(w.start)}`, right: `<button class="iconbtn" onclick="A.wdMenu('${w.id}')">${I.more}</button>` })}
  <div class="grid3"><div class="tile"><div class="v">${fmtDurShort(st.duration)}</div><div class="l">Duration</div></div><div class="tile"><div class="v">${fmtVol(st.volume)}</div><div class="l">Volume ${unit()}</div></div><div class="tile"><div class="v">${st.sets}</div><div class="l">Sets</div></div><div class="tile"><div class="v">${st.prs}</div><div class="l">PRs</div></div><div class="tile"><div class="v">${st.reps}</div><div class="l">Reps</div></div><div class="tile"><div class="v">+${w.xp || 0}</div><div class="l">XP</div></div></div>
  ${reviewCardHTML(w)}${nextTimeCardHTML(w)}
  ${w.notes ? `<div class="card small">${esc(w.notes)}</div>` : ''}
  ${exercisesWithUndone(w).map(({ x, undone }) => { const ex = exById(x.exId), rows = undone ? x.sets.map(s => ({ s, undone: true })) : setsWithUndone(x), all = rows.map(r => r.s); return `<div class="card stack${undone ? ' undone' : ''}" style="gap:6px"><button class="row between" style="text-align:left" onclick="A.openEx('${ex.id}')"><b style="color:var(--accent-text)">${esc(ex.name)}</b>${undone ? '<span class="pill">Not done</span>' : x.ss ? `<span class="pill info">SS ${x.ss}</span>` : ''}</button>${x.notes ? `<div class="small muted">${esc(x.notes)}</div>` : ''}${rows.map((r, j) => { const s = r.s; return r.undone ? `<div class="row small undone" style="gap:8px"><span class="tnum" style="width:20px">${setLabel(s, j, all)}</span><span class="tnum">${undoneDisp(s, ex)}</span>${undone ? '' : '<span>not done</span>'}</div>` : `<div class="row small" style="gap:8px"><span class="muted tnum" style="width:20px">${setLabel(s, j, all)}</span><span class="tnum">${setDisp(s, ex)}</span>${setMarkHTML(marks, x, s)}${s.rpe ? `<span class="muted">@${s.rpe}</span>` : ''}${s.pr && s.pr.length ? `<span class="pill pr">${I.trophy} ${s.pr.map(k => PR_LABEL[k]).join(', ')}</span>` : ''}</div>`; }).join('')}</div>`; }).join('')}
  <div class="row"><button class="btn block" onclick="A.repeatWorkout('${w.id}')">${I.copy} Repeat</button><button class="btn block" onclick="A.editWorkout('${w.id}')">${I.edit} Edit</button></div>`;
}
A.wdMenu = id => sheet(`<div class="menu"><button onclick="A.closeLayer();A.repeatWorkout('${id}')">${I.copy} Repeat this workout</button><button onclick="A.closeLayer();A.editWorkout('${id}')">${I.edit} Edit workout</button><button onclick="A.closeLayer();A.saveAsTemplate('${id}')">${I.note} Save as routine</button><button onclick="A.closeLayer();A.combineWorkoutWith('${id}')">${I.link} Combine with…</button><button class="danger" onclick="A.closeLayer();A.delWorkout('${id}')">${I.trash} Delete workout</button></div>`);
A.repeatWorkout = async id => { const w = S.workouts[id]; if (S.active && !(await confirmDlg('Workout in progress', 'Starting a new workout will discard the one in progress.', 'Discard & start', true))) return; S.active = newWorkoutFromTemplate({ name: w.name, exercises: w.exercises.map(x => ({ exId: x.exId, notes: x.notes, restSec: x.restSec, ss: x.ss, sets: x.sets.map(s => ({ type: s.type, weight: s.weight, reps: s.reps })) })) }); S.active.templateId = w.templateId || null; if (w.kind) S.active.kind = w.kind; save('active', 'main'); UI.stack = []; go('workout', {}, false); };
A.editWorkout = id => { UI._editBackup = JSON.parse(JSON.stringify(S.workouts[id])); UI.editingWorkoutId = id; go('workout'); };
A.delWorkout = async id => { if (await confirmDlg('Delete workout?', 'This removes the workout and its PRs from your history.', 'Delete', true)) { delete S.workouts[id]; save('workouts', id); arRebuildSave(); UI.stack = []; go('history', {}, false); } };

