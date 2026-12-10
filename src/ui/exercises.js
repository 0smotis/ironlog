/* ====================== EXERCISES ====================== */
function vExercises() {
  const f = UI.exFilter; const q = f.q.toLowerCase();
  const items = allExercises().filter(e => (!q || e.name.toLowerCase().includes(q)) && (!f.bp || e.bodyPart === f.bp) && (!f.cat || e.category === f.cat));
  const counts = {}; workoutsSorted().forEach(w => w.exercises.forEach(x => counts[x.exId] = (counts[x.exId] || 0) + 1));
  return `${topbar('Exercises', { right: `<button class="btn primary sm" onclick="A.newExercise()">${I.plus} New</button>` })}
  <input class="f" placeholder="Search ${allExercises().length} exercises" value="${esc(f.q)}" oninput="UI.exFilter.q=this.value;A.refreshExList()">
  <div class="chipbar">${['', ...BODY_PARTS].map(b => `<button class="chip ${f.bp === b ? 'on' : ''}" onclick="UI.exFilter.bp='${b}';render()">${b || 'All muscles'}</button>`).join('')}</div>
  <div class="chipbar">${['', ...CATEGORIES].map(c => `<button class="chip ${f.cat === c ? 'on' : ''}" onclick="UI.exFilter.cat='${c}';render()">${c || 'All equipment'}</button>`).join('')}</div>
  <div class="card list" id="exlist" style="padding:0 14px">${exListHTML(items, counts)}</div>`;
}
function exListHTML(items, counts) {
  const f = UI.exFilter, row = inFam => e => `<button class="item" onclick="A.openEx('${e.id}')"><div class="main"><div class="title">${esc(e.name)}${e.builtin ? '' : ' <span class="pill">custom</span>'}</div><div class="sub">${esc(exSubText(e, inFam))}${counts[e.id] ? ` · ${counts[e.id]} workouts` : ''}</div></div>${I.chev}</button>`;
  return items.length ? exRows(items, f.open || (f.open = {}), f.q.toLowerCase()).map(r => r.fam ? famRowHTML(r, 'A.exFam', row(true)) : row(false)(r.ex)).join('') : '<div class="empty">No exercises match.</div>';
}
A.exFam = (id, cur) => { (UI.exFilter.open || (UI.exFilter.open = {}))[id] = !cur; A.refreshExList(); };
// Exercise page: the other variations of the same family, one tap away.
function exVariationsHTML(id) {
  const f = varFamilyOf(id), ms = f ? varMembers(f) : []; if (ms.length < 2) return '';
  const focus = varFocus(id);
  return `<div class="card stack" style="gap:6px"><div class="row between"><span class="eyebrow">${esc(f.name)} variations</span><span class="small muted">${ms.length}</span></div>${focus ? `<div class="small">${esc(focus)}</div>` : ''}
    <div class="chipbar">${ms.map(e => `<button class="chip ${e.id === id ? 'on' : ''}" onclick="A.exVar('${e.id}')">${esc(e.name)}</button>`).join('')}</div></div>`;
}
A.exVar = id => { if (id === UI.params.id) return; UI.params.id = id; render(); };
A.refreshExList = () => { const f = UI.exFilter, q = f.q.toLowerCase(); const items = allExercises().filter(e => (!q || e.name.toLowerCase().includes(q)) && (!f.bp || e.bodyPart === f.bp) && (!f.cat || e.category === f.cat)); const counts = {}; workoutsSorted().forEach(w => w.exercises.forEach(x => counts[x.exId] = (counts[x.exId] || 0) + 1)); $('#exlist').innerHTML = exListHTML(items, counts); };
A.openEx = id => go('exercise', { id, tab: 'history' });
function vExercise() {
  const ex = exById(UI.params.id); const tab = UI.params.tab || 'history'; const hist = exHistory(ex.id); const rec = recordsFor(ex.id);
  const tabs = [['history', 'History'], ['records', 'Records'], ['charts', 'Charts'], ['about', 'About']];
  let body = '';
  if (tab === 'history') body = hist.length ? hist.map(h => `<button class="card stack" style="text-align:left;gap:6px" onclick="A.openWorkout('${h.workout.id}')"><div class="row between"><b>${esc(h.workout.name)}</b><span class="small muted">${relDate(h.workout.start)}</span></div>${h.sets.map((s, j) => `<div class="row small" style="gap:8px"><span class="muted tnum" style="width:20px">${setLabel(s, j, h.sets)}</span><span class="tnum">${setDisp(s, ex)}</span>${s.rpe ? `<span class="muted">@${s.rpe}</span>` : ''}${s.pr && s.pr.length ? `<span class="pill pr">${I.trophy} ${s.pr.map(k => PR_LABEL[k]).join(', ')}</span>` : ''}</div>`).join('')}${h.ex.notes ? `<div class="small muted">${esc(h.ex.notes)}</div>` : ''}</button>`).join('') : '<div class="empty">No history yet. Add this exercise to a workout.</div>';
  else if (tab === 'records') {
    const isW = ['wr', 'bww', 'abw', 'bw'].includes(ex.type);
    body = `<div class="grid2">${isW ? `<div class="tile"><div class="v">${rec.max1rm ? toDisp(Math.round(rec.max1rm)) : '—'}<small>${unit()}</small></div><div class="l">Est. 1RM</div></div><div class="tile"><div class="v">${rec.maxW ? toDisp(rec.maxW) : '—'}<small>${unit()}</small></div><div class="l">Max weight</div></div><div class="tile"><div class="v">${rec.maxVol ? fmtVol(rec.maxVol) : '—'}<small>${unit()}</small></div><div class="l">Best set volume</div></div>` : ''}<div class="tile"><div class="v">${ex.type === 'dur' ? (rec.maxDur ? fmtDur(rec.maxDur) : '—') : (rec.maxReps || '—')}</div><div class="l">${ex.type === 'dur' ? 'Longest' : 'Max reps'}</div></div></div>
    ${isW && Object.keys(rec.reps).length ? `<div class="card"><div class="eyebrow" style="margin-bottom:6px">Rep records</div><div class="tablewrap"><table class="rec"><tr><th>Reps</th><th style="text-align:right">Best ${ex.type === 'bw' ? '' : unit()}</th><th style="text-align:right">Est. 1RM</th></tr>${Object.entries(rec.reps).sort((a, b) => a[0] - b[0]).map(([r, w]) => `<tr><td>${r}</td><td class="n">${ex.type === 'bw' ? '—' : toDisp(w)}</td><td class="n">${toDisp(Math.round(e1rm(ex.type === 'bw' ? bodyWeight() : (ex.type === 'wr' ? w : bodyWeight() + (ex.type === 'abw' ? -w : w)), +r)))}</td></tr>`).join('')}</table></div></div>` : ''}
    ${isW && rec.max1rm ? `<div class="card"><div class="eyebrow" style="margin-bottom:6px">Percentages of est. 1RM</div><div class="chips">${[50, 60, 70, 75, 80, 85, 90, 95].map(p => `<span class="pill">${p}% · ${toDisp(Math.round(rec.max1rm * p / 100 / 2.5) * 2.5)}</span>`).join('')}</div></div>` : ''}`;
  } else if (tab === 'charts') {
    const sessions = hist.slice().reverse(); const isW = ['wr', 'bww', 'abw', 'bw'].includes(ex.type);
    const pts = (fn) => sessions.map(h => ({ x: h.workout.start, y: fn(h) })).filter(p => p.y > 0);
    const best1 = pts(h => Math.max(0, ...h.sets.filter(s => s.type !== 'W').map(s => e1rm(effWeight(s, ex, h.workout.start), +s.reps || 0))));
    const bestW = pts(h => Math.max(0, ...h.sets.filter(s => s.type !== 'W').map(s => +s.weight || 0)));
    const vol = pts(h => h.sets.reduce((a, s) => a + setVolume(s, ex, h.workout.start), 0));
    const reps = pts(h => h.sets.reduce((a, s) => a + (+s.reps || 0), 0));
    const c = (title, p, fmt) => `<div class="card"><div class="eyebrow" style="margin-bottom:4px">${title}</div>${p.length > 1 ? chartLine(p, fmt) : '<div class="small muted">Log at least two sessions to see a trend.</div>'}</div>`;
    body = isW ? c('Estimated 1RM', best1, v => fmtW(Math.round(v))) + (ex.type !== 'bw' ? c('Heaviest set', bestW, v => fmtW(v)) : '') + c('Session volume', vol, v => fmtVol(v) + ' ' + unit()) : c(ex.type === 'dur' ? 'Total time' : 'Total reps', reps, v => ex.type === 'dur' ? fmtDur(v) : v + ' reps');
  } else body = `<div class="card stack"><div><span class="eyebrow">Muscle group</span><div>${ex.bodyPart}</div></div><div><span class="eyebrow">Equipment</span><div>${ex.category}</div></div><div><span class="eyebrow">Tracking</span><div>${EX_TYPES[ex.type]}</div></div>${ex.notes ? `<div><span class="eyebrow">Notes</span><div>${esc(ex.notes)}</div></div>` : ''}<div class="small muted">${hist.length} sessions · ${hist.reduce((a, h) => a + h.sets.length, 0)} sets logged</div>${ex.builtin ? '' : `<div class="row"><button class="btn sm" onclick="A.newExercise('', '${ex.id}')">${I.edit} Edit</button><button class="btn sm danger" onclick="A.delExercise('${ex.id}')">${I.trash} Delete</button></div>`}</div>`;
  return `${topbar(ex.name, { back: true, sub: `${ex.bodyPart} · ${ex.category}` })}${exGallery(ex.id)}${exVideoBtn(ex.id)}${exVariationsHTML(ex.id)}<div class="seg">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="UI.params.tab='${k}';render()">${l}</button>`).join('')}</div>${body}`;
}

