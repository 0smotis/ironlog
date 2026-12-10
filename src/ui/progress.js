/* ====================== PROGRESS ====================== */
function vProgress() {
  const tab = UI.progTab; const tabs = [['overview', 'Overview'], ['goals', 'Goals'], ['records', 'Records'], ['badges', 'Badges'], ['measure', 'Body']];
  const fn = { overview: pOverview, goals: pGoals, records: pRecords, badges: pBadges, measure: pMeasure }[tab] || pOverview;
  return `${topbar('Progress')}<div class="chipbar">${tabs.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" onclick="UI.progTab='${k}';render()">${l}</button>`).join('')}</div>${fn()}`;
}
function pOverview() {
  const lv = levelInfo(totalXP()), st = streakInfo(), life = lifetimeStats(); const ws = workoutsSorted();
  // weekly buckets, last 12 weeks
  const wk0 = startOfWeek(Date.now()); const weeks = Array.from({ length: 12 }, (_, i) => wk0 - (11 - i) * 7 * DAY);
  const wCount = weeks.map(k => ({ x: k, y: ws.filter(w => startOfWeek(w.start) === k).length }));
  const wVol = weeks.map(k => ({ x: k, y: ws.filter(w => startOfWeek(w.start) === k && countsAsTraining(w)).reduce((a, w) => a + workoutStats(w).volume, 0) }));
  const muscles = {}; ws.filter(w => w.start > Date.now() - 30 * DAY && countsAsTraining(w)).forEach(w => w.exercises.forEach(x => { if (isMobRole(x)) return; const bp = exById(x.exId).bodyPart; muscles[bp] = (muscles[bp] || 0) + x.sets.filter(s => s.type !== 'W').length; }));
  const mu = Object.entries(muscles).sort((a, b) => b[1] - a[1]); const muMax = mu[0] ? mu[0][1] : 1;
  return `<div class="card row" style="gap:14px">${ringHTML(lv)}<div class="stack" style="flex:1;gap:4px"><div><b>Level ${lv.level}</b> · ${esc(lv.title)}</div><div class="bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div><div class="small muted tnum">${lv.xp.toLocaleString()} XP · ${(lv.next - lv.xp).toLocaleString()} to next level</div></div></div>
  <div class="grid3"><div class="tile"><div class="v">${st.current}<small>wk</small></div><div class="l">Current streak</div></div><div class="tile"><div class="v">${st.best}<small>wk</small></div><div class="l">Best streak</div></div><div class="tile"><div class="v">${st.thisWeek}<small>/${st.target}</small></div><div class="l">This week</div></div><div class="tile"><div class="v">${life.workouts}</div><div class="l">Workouts</div></div><div class="tile"><div class="v">${fmtVol(life.volume)}</div><div class="l">Lifetime ${unit()}</div></div><div class="tile"><div class="v">${life.prs}</div><div class="l">PRs</div></div></div>
  <div class="card"><div class="eyebrow" style="margin-bottom:6px">Consistency · last 26 weeks</div>${heatmapHTML()}</div>
  <div class="card"><div class="eyebrow" style="margin-bottom:4px">Workouts per week</div>${chartBars(wCount, v => v + (v === 1 ? ' workout' : ' workouts'), st.target)}</div>
  <div class="card"><div class="eyebrow" style="margin-bottom:4px">Volume per week (${unit()})</div>${chartBars(wVol, v => fmtVol(v) + ' ' + unit())}</div>
  ${mu.length ? `<div class="card"><div class="eyebrow" style="margin-bottom:8px">Sets by muscle group · last 30 days</div><div class="stack" style="gap:6px">${mu.map(([k, v]) => `<div class="row" style="gap:8px"><span class="small" style="width:90px">${k}</span><div class="bar" style="flex:1"><i style="width:${Math.round(v / muMax * 100)}%"></i></div><span class="small muted tnum" style="width:28px;text-align:right">${v}</span></div>`).join('')}</div></div>` : ''}`;
}
function heatmapHTML() {
  const byDay = {}; workoutsSorted().forEach(w => { const k = dateKey(w.start); byDay[k] = (byDay[k] || 0) + workoutStats(w).sets; });
  const end = startOfWeek(Date.now()) + 6 * DAY; const start = end - (26 * 7 - 1) * DAY; let cells = '';
  for (let t = start; t <= end; t += DAY) { const k = dateKey(t); const v = byDay[k] || 0; const l = v === 0 ? '' : v < 10 ? 'l1' : v < 20 ? 'l2' : 'l3'; cells += `<i class="${l}" title="${k}${v ? ' · ' + v + ' sets' : ''}" ${t > Date.now() ? 'style="opacity:.3"' : ''}></i>`; }
  return `<div class="heat">${cells}</div>`;
}
function pGoals() {
  const gs = Object.values(S.goals).sort((a, b) => (a.done - b.done) || (a.deadline || 9e15) - (b.deadline || 9e15));
  return `<button class="btn primary block" onclick="A.newGoal()">${I.plus} New goal</button>${gs.length ? gs.map(g => { const p = goalProgress(g); const days = g.deadline ? Math.ceil((g.deadline - Date.now()) / DAY) : null; return `<div class="card stack" style="gap:6px" data-goal="${g.id}"><div class="row between"><b>${esc(goalTitle(g))}</b>${g.done ? `<span class="pill good">${I.check} Done</span>` : `<button class="iconbtn" style="width:30px;height:30px" onclick="A.goalMenu('${g.id}')">${I.more}</button>`}</div><div class="bar ${g.done ? 'good' : ''}"><i style="width:${Math.round(p.pct * 100)}%"></i></div><div class="row between small muted"><span>${esc(p.label)}</span><span>${g.done ? 'Reached ' + relDate(g.doneAt) : days != null ? (days >= 0 ? days + ' days left' : Math.abs(days) + ' days overdue') : 'No deadline'}</span></div>${g.note ? `<div class="small muted">${esc(g.note)}</div>` : ''}</div>`; }).join('') : `<div class="empty">Set a target — a lift, a body-weight number, or a weekly habit — and watch the bar fill. Each finished goal is worth ${S.settings.xp.goal} XP.</div>`}`;
}
A.goalMenu = id => sheet(`<div class="menu"><button onclick="A.closeLayer();A.newGoal('${id}')">${I.edit} Edit goal</button><button class="danger" onclick="A.closeLayer();A.delGoal('${id}')">${I.trash} Delete goal</button></div>`);
A.delGoal = id => { delete S.goals[id]; save('goals', id); render(); };
A.newGoal = (id = null) => {
  const g = id ? S.goals[id] : { type: 'e1rm', exId: 'b_bench-press-barbell', target: '', reps: 5, deadline: null, note: '' };
  const exOpts = allExercises().filter(e => ['wr', 'bww', 'abw', 'bw'].includes(e.type)).map(e => `<option value="${e.id}" ${g.exId === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('');
  const o = modal(`<h2>${id ? 'Edit goal' : 'New goal'}</h2>
  <div class="field"><label class="lab">Goal type</label><select class="f" id="g_type" onchange="A.goalTypeUI()">${Object.entries(GOAL_TYPES).map(([k, v]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div class="field" id="g_exf"><label class="lab">Exercise</label><select class="f" id="g_ex">${exOpts}</select></div>
  <div class="grid2"><div class="field"><label class="lab" id="g_tl">Target</label><input class="f" type="number" inputmode="decimal" id="g_target" value="${g.target === '' ? '' : (['e1rm', 'weightReps', 'bodyweight'].includes(g.type) ? toDisp(g.target) : g.target)}"></div><div class="field" id="g_repsf"><label class="lab">Reps</label><input class="f" type="number" inputmode="numeric" id="g_reps" value="${g.reps || 5}"></div></div>
  <div class="field"><label class="lab">Deadline (optional)</label><input class="f" type="date" id="g_dl" value="${g.deadline ? dateKey(g.deadline) : ''}"></div>
  <div class="field"><label class="lab">Why this matters (optional)</label><input class="f" id="g_note" value="${esc(g.note || '')}"></div>
  <div class="row" style="justify-content:flex-end"><button class="btn ghost" onclick="A.closeLayer()">Cancel</button><button class="btn primary" onclick="A.saveGoal(${id ? `'${id}'` : 'null'})">Save</button></div>`);
  A.goalTypeUI();
};
A.goalTypeUI = () => { const t = $('#g_type').value; $('#g_exf').hidden = !['e1rm', 'weightReps'].includes(t); $('#g_repsf').hidden = t !== 'weightReps'; $('#g_tl').textContent = { e1rm: `Target est. 1RM (${unit()})`, weightReps: `Target weight (${unit()})`, weekly: 'Workouts per week', workouts: 'Total workouts', volume: `Lifetime volume (${unit()})`, bodyweight: `Target body weight (${unit()})` }[t]; };
A.saveGoal = id => {
  const t = $('#g_type').value; let target = +$('#g_target').value; if (!(target > 0)) { toast('Enter a target'); return; }
  if (['e1rm', 'weightReps', 'bodyweight', 'volume'].includes(t)) target = fromDisp(target);
  const g = id ? S.goals[id] : { id: uid(), createdAt: Date.now(), done: false };
  const dl = $('#g_dl').value; Object.assign(g, { type: t, exId: $('#g_ex').value, target, reps: +$('#g_reps').value || 1, deadline: dl ? new Date(dl + 'T23:59:59').getTime() : null, note: $('#g_note').value });
  if (t === 'bodyweight' && g.start == null) g.start = bodyWeight();
  if (t === 'weekly' && S.settings.weeklyTarget !== target) { S.settings.weeklyTarget = target; save('settings', 'main'); }
  S.goals[g.id] = g; save('goals', g.id); closeLayer(); const done = checkGoals(); if (done.length) { toast('Already reached — nice!'); checkAchievements(); } render();
};
function pRecords() {
  const ids = new Set(); workoutsSorted().forEach(w => w.exercises.forEach(x => ids.add(x.exId)));
  const rows = [...ids].map(id => ({ ex: exById(id), rec: recordsFor(id) })).filter(r => r.rec.max1rm > 0 || r.rec.maxReps > 0 || r.rec.maxDur > 0).sort((a, b) => b.rec.max1rm - a.rec.max1rm);
  const big3 = ['b_bench-press-barbell', 'b_squat-barbell', 'b_deadlift-barbell'].map(id => ({ ex: exById(id), v: recordsFor(id).max1rm }));
  const total = big3.reduce((a, b) => a + b.v, 0);
  return `<div class="card"><div class="row between"><div class="eyebrow">Big 3 total (est. 1RM)</div><b class="num" style="font-size:22px">${fmtW(Math.round(total))}</b></div><div class="grid3" style="margin-top:8px">${big3.map(b => `<div class="tile flat" style="padding:8px"><div class="v" style="font-size:22px">${b.v ? toDisp(Math.round(b.v)) : '—'}</div><div class="l">${b.ex.name.split(' (')[0]}</div></div>`).join('')}</div>${total > 0 && total < 1000 ? `<div class="small muted" style="margin-top:6px">${fmtW(Math.round(1000 - total))} to the 1000 lb club</div>` : ''}</div>
  ${rows.length ? `<div class="card"><div class="tablewrap"><table class="rec"><tr><th>Exercise</th><th style="text-align:right">Est. 1RM</th><th style="text-align:right">Max</th><th style="text-align:right">Reps</th></tr>${rows.map(r => `<tr onclick="A.openEx('${r.ex.id}')" style="cursor:pointer"><td>${esc(r.ex.name)}</td><td class="n">${r.rec.max1rm ? toDisp(Math.round(r.rec.max1rm)) : '—'}</td><td class="n">${r.rec.maxW ? toDisp(r.rec.maxW) : r.rec.maxDur ? fmtDur(r.rec.maxDur) : '—'}</td><td class="n">${r.rec.maxReps || '—'}</td></tr>`).join('')}</table></div></div>` : '<div class="empty">Records appear once you log completed sets.</div>'}`;
}
function pBadges() {
  const got = S.profile.achievements || {}; const n = Object.keys(got).length; const icon = k => I[k] || I.medal;
  return `<div class="card row between"><div><b>${n} / ${ACH.length} unlocked</b><div class="small muted">Badges unlock automatically as you train</div></div><div class="ring" style="width:48px;height:48px"><svg viewBox="0 0 72 72" style="width:48px;height:48px"><circle cx="36" cy="36" r="30" fill="none" stroke="var(--surface2)" stroke-width="8"/><circle cx="36" cy="36" r="30" fill="none" stroke="var(--gold)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${2 * Math.PI * 30}" stroke-dashoffset="${2 * Math.PI * 30 * (1 - n / ACH.length)}"/></svg></div></div>
  <div class="ach">${ACH.map(([id, name, desc, , ic]) => `<div class="badge ${got[id] ? '' : 'locked'}" title="${esc(desc)}"><div class="ic">${icon(ic)}</div><div class="n">${esc(name)}</div><div class="d">${esc(desc)}</div>${got[id] ? `<div class="d" style="color:var(--gold)">${fmtDate(got[id], { month: 'short', day: 'numeric', year: '2-digit' })}</div>` : ''}</div>`).join('')}</div>`;
}
function pMeasure() {
  const es = S.measurements.entries.slice().sort((a, b) => b.date - a.date); const sel = UI.measureType || 'weight'; const mt = MEASURE_TYPES.find(m => m[0] === sel);
  const series = es.filter(e => e.type === sel).sort((a, b) => a.date - b.date).map(e => ({ x: e.date, y: e.value }));
  const dispM = (t, v) => t === 'weight' ? fmtW(v) : t === 'bodyfat' ? v + ' %' : (unit() === 'kg' ? (v * 2.54).toFixed(1) + ' cm' : v + ' in');
  const latest = {}; es.forEach(e => { if (!latest[e.type]) latest[e.type] = e; });
  return `<button class="btn primary block" onclick="A.newMeasure()">${I.plus} Log measurement</button>
  <div class="chipbar">${MEASURE_TYPES.map(m => `<button class="chip ${sel === m[0] ? 'on' : ''}" onclick="UI.measureType='${m[0]}';render()">${m[1]}</button>`).join('')}</div>
  <div class="card"><div class="row between"><div class="eyebrow">${mt[1]}</div>${latest[sel] ? `<b class="num" style="font-size:22px">${dispM(sel, latest[sel].value)}</b>` : ''}</div>${series.length > 1 ? chartLine(series, v => dispM(sel, v)) : '<div class="small muted" style="margin-top:6px">Log two or more entries to see the trend.</div>'}</div>
  ${series.length ? `<div class="card list" style="padding:0 14px">${es.filter(e => e.type === sel).map(e => `<div class="item"><div class="main"><div class="title tnum">${dispM(sel, e.value)}</div><div class="sub">${fmtDate(e.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div></div><button class="btn xs danger" onclick="A.delMeasure('${e.id}')">${I.trash}</button></div>`).join('')}</div>` : ''}`;
}
A.newMeasure = () => {
  const sel = UI.measureType || 'weight';
  modal(`<h2>Log measurement</h2><div class="field"><label class="lab">Type</label><select class="f" id="m_type">${MEASURE_TYPES.map(m => `<option value="${m[0]}" ${sel === m[0] ? 'selected' : ''}>${m[1]}</option>`).join('')}</select></div><div class="grid2"><div class="field"><label class="lab">Value</label><input class="f" type="number" inputmode="decimal" step="any" id="m_val" autofocus></div><div class="field"><label class="lab">Date</label><input class="f" type="date" id="m_date" value="${dateKey(Date.now())}"></div></div><div class="small muted">Weight in ${unit()}; body fat in %; girths in ${unit() === 'kg' ? 'cm' : 'inches'}.</div><div class="row" style="justify-content:flex-end"><button class="btn ghost" onclick="A.closeLayer()">Cancel</button><button class="btn primary" onclick="A.saveMeasure()">Save</button></div>`);
};
A.saveMeasure = () => {
  const type = $('#m_type').value; let v = +$('#m_val').value; if (!(v > 0)) { toast('Enter a value'); return; }
  if (type === 'weight') v = fromDisp(v); else if (type !== 'bodyfat' && unit() === 'kg') v = v / 2.54;
  const d = $('#m_date').value; S.measurements.entries.push({ id: uid(), type, value: +v.toFixed(2), date: d ? new Date(d + 'T12:00:00').getTime() : Date.now() });
  save('measurements', 'main'); closeLayer(); UI.measureType = type; checkAchievements(); checkGoals(); render();
};
A.delMeasure = id => { S.measurements.entries = S.measurements.entries.filter(e => e.id !== id); save('measurements', 'main'); render(); };

