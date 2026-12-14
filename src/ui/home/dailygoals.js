/* ---------- Home: Daily Goals card (MASTER_PLAN §5 DailyGoalsCard; replaces "Today's dailies") ---------- */
// Today's training focus from the plan, the user's daily goals, then the daily routines exactly as before.
// Ticking or counting re-renders only this card (id "dg").
function dailyGoalsCard() {
  const k = dateKey(Date.now()), focus = todayFocus(k), goals = goalsForDay(k), dailies = dailyRoutines();
  let left = 0;
  const focusRow = focusRowHTML(focus); if (focus.state === 'scheduled') left++;
  const goalRows = goals.map(g => { const st = goalStatus(g, k); if (!st.done) left++; return goalRowHTML(g, st); }).join('');
  const dailyRows = dailies.map(t => { if (!dailyDays(t).has(k)) left++; return dailyRoutineRow(t, k); }).join('');
  const nothing = !goals.length && !dailies.length && focus.state === 'noplan';
  const total = goals.length + dailies.length + (focus.state === 'scheduled' || focus.state === 'done' ? 1 : 0);
  return `<div class="card stack dgcard" id="dg" style="gap:12px">
    <div class="row between"><b>Daily goals</b><span class="small muted">${nothing ? fmtDate(Date.now(), { weekday: 'long', month: 'short', day: 'numeric' }) : left ? `${left} to go` : total ? 'All done for today' : ''}</span></div>
    ${focusRow}${goalRows}${dailyRows}
    ${nothing ? `<div class="small muted">Add habits to tick off each day (protein, steps, a stretch) and plan which routine falls on which day.</div>` : ''}
    <div class="row" style="gap:8px"><button class="btn sm soft" onclick="A.editGoals()">${I.edit} ${goals.length || Object.values(S.dailyGoals || {}).some(g => g && !g.archived) ? 'Edit goals' : 'Add a goal'}</button>${focus.state === 'noplan' ? `<button class="btn sm soft" onclick="A.planWeek()">${I.cal} Plan my week</button>` : ''}</div>
  </div>`;
}
function focusRowHTML(f) {
  if (f.state === 'noplan') return '';
  const t = f.templateId ? routineById(f.templateId) : null, name = t ? t.name : 'Routine removed';
  const chk = done => `<span class="dchk ${done ? 'on' : ''}">${done ? I.check : ''}</span>`;
  if (f.state === 'done') {
    const w = f.workout;
    return `<div class="row focusrow" style="gap:10px">${chk(true)}<div style="flex:1;min-width:0"><b>${esc(t ? `Complete ${t.name}` : (w && w.name) || 'Training')}</b><div class="small muted">Today's training · ${w ? `${w.name} · ${fmtDurShort(workoutStats(w).duration)}` : 'done'}</div></div><span class="pill good">Done</span></div>`;
  }
  if (f.state === 'rest') return `<div class="row focusrow" style="gap:10px"><span class="dchk rest">${I.flag}</span><div style="flex:1;min-width:0"><b>Rest day</b><div class="small muted">${f.skipped ? 'Skipped from the plan' : 'Nothing planned today'} · recover well</div></div><button class="btn sm soft" onclick="A.calDaySheet('${dateKey(Date.now())}')">Plan</button></div>`;
  const active = S.active && S.active.templateId === f.templateId;
  const btn = f.missing ? `<button class="btn sm soft" onclick="A.planWeek()">Re-plan</button>`
    : active ? `<button class="btn sm primary" onclick="A.resume()">Resume</button>`
      : `<button class="btn sm primary" onclick="A.startTemplate('${f.templateId}')">Start</button>`;
  return `<div class="row focusrow" style="gap:10px">${chk(false)}<div style="flex:1;min-width:0"><b>${esc(f.missing ? 'Routine removed' : `Complete ${name}`)}</b><div class="small muted">Today's training${t ? ` · ${t.exercises.length} exercises · ~${routineMinutes(t)} min` : ' · the planned routine was deleted'}${active ? ' · in progress' : ''}</div></div>${btn}</div>`;
}
function goalRowHTML(g, st) {
  const sub = [g.remindAt ? fmtClock(g.remindAt) : '', g.days ? g.days.map(d => ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][d]).join(' ') : ''].filter(Boolean).join(' · ');
  if (g.kind === 'count') {
    const u = g.unit ? ' ' + esc(g.unit) : '';
    return `<div class="stack goalrow" style="gap:6px"><div class="row" style="gap:10px"><button class="dchk ${st.done ? 'on' : ''}" onclick="A.goalTap('${g.id}')" aria-label="${st.done ? 'Reset' : 'Mark done'}">${st.done ? I.check : ''}</button>
      <div style="flex:1;min-width:0"><b>${esc(g.title)}</b><div class="small muted"><button class="link tnum" style="font-size:13px" onclick="A.goalValue('${g.id}')">${fmtGoalNum(st.value)} / ${fmtGoalNum(st.target)}${u}</button>${sub ? ' · ' + esc(sub) : ''}</div></div>
      <div class="stepper"><button onclick="A.goalStep('${g.id}',-1)" aria-label="Less">−</button><button onclick="A.goalStep('${g.id}',1)" aria-label="More">+${fmtGoalNum(+g.step || 1)}</button></div></div>
      <div class="bar ${st.done ? 'good' : ''}"><i style="width:${Math.round(st.pct * 100)}%"></i></div></div>`;
  }
  if (g.kind === 'mobility') {
    const prog = st.target ? `${fmtGoalNum(st.value)} / ${st.target} min` : st.value ? `${fmtGoalNum(st.value)} min logged` : 'Any mobility counts';
    return `<div class="row goalrow" style="gap:10px"><button class="dchk ${st.done ? 'on' : ''}" onclick="A.goalTap('${g.id}')" aria-label="${st.done ? 'Untick' : 'Tick off'}" ${st.auto ? 'disabled' : ''}>${st.done ? I.check : ''}</button><div style="flex:1;min-width:0"><b>${esc(g.title)}</b><div class="small muted">${prog}${goalMobLabel(g) !== g.title ? ' · ' + esc(goalMobLabel(g)) : ''}${sub ? ' · ' + esc(sub) : ''}</div></div><button class="iconbtn" onclick="A.mobGoalEdit('${g.id}')" aria-label="Edit the exercises">${I.edit}</button>${st.done ? '<span class="pill good">Done</span>' : `<button class="btn sm primary" onclick="A.mobGoalStart('${g.id}')">${I.play} Start</button>`}</div>`;
  }
  if (g.kind === 'bodyweight') {
    return `<div class="row goalrow" style="gap:10px"><span class="dchk ${st.done ? 'on' : ''}">${st.done ? I.check : ''}</span><div style="flex:1;min-width:0"><b>${esc(g.title)}</b><div class="small muted">${st.auto ? `Logged ${fmtW(st.value)}` : 'Not logged yet'}${sub ? ' · ' + esc(sub) : ''}</div></div>${st.auto ? '' : `<button class="btn sm primary" onclick="A.quickWeight()">${I.scale} Log</button>`}</div>`;
  }
  return `<div class="row goalrow" style="gap:10px"><button class="dchk ${st.done ? 'on' : ''}" onclick="A.goalTap('${g.id}')" aria-label="${st.done ? 'Untick' : 'Tick off'}" ${st.auto ? 'disabled' : ''}>${st.done ? I.check : ''}</button><button style="all:unset;flex:1;min-width:0;cursor:pointer" onclick="A.goalTap('${g.id}')"><b>${esc(g.title)}</b>${sub || st.auto ? `<div class="small muted">${st.auto ? 'Logged · ' : ''}${esc(sub)}</div>` : ''}</button></div>`;
}
function fmtGoalNum(v) { v = +v || 0; return Number.isInteger(v) ? v.toLocaleString() : (+v.toFixed(2)).toString(); }
function refreshGoals() { if (UI.view === 'home') renderRegion('dg', dailyGoalsCard()); else if (UI.view === 'mobility') render(); }

A.goalTap = id => {
  const g = S.dailyGoals[id]; if (!g) return; const k = dateKey(Date.now());
  const before = goalStatus(g, k).done, key = toggleGoal(g, k); if (!key) return;
  save('dailyLog', key);
  if (!before) { primeAudio(); sfx.set(); }
  refreshGoals();
};
A.goalStep = (id, dir) => {
  const g = S.dailyGoals[id]; if (!g) return; const k = dateKey(Date.now());
  const before = goalStatus(g, k).done; save('dailyLog', stepGoal(g, k, dir), { debounce: 600 });
  if (!before && goalStatus(g, k).done) { primeAudio(); sfx.set(); }
  refreshGoals();
};
A.goalValue = async id => {
  const g = S.dailyGoals[id]; if (!g) return; const k = dateKey(Date.now());
  const v = await promptDlg(`${g.title}: today's total`, String(goalStatus(g, k).value), g.unit || 'Number'); if (v === null || v === '') return;
  if (isNaN(+v)) { toast('Enter a number'); return; }
  save('dailyLog', setGoalValue(g, k, +v)); refreshGoals();
};
// Quick body-weight entry from Home (a normal 'weight' measurement, marked as entered on Home).
A.quickWeight = () => {
  modal(`<h2>Log body weight</h2><div class="field"><label class="lab">Weight (${unit()})</label><input class="f" type="number" inputmode="decimal" step="any" id="qw_val" placeholder="${toDisp(bodyWeight())}" autofocus></div>
  <div class="small muted">Saved for today. Edit or delete entries in Progress → Body.</div>
  <div class="row" style="justify-content:flex-end"><button class="btn ghost" onclick="A.closeLayer()">Cancel</button><button class="btn primary" onclick="A.saveQuickWeight()">Save</button></div>`);
  const el = $('#qw_val'); if (el) el.onkeydown = e => { if (e.key === 'Enter') A.saveQuickWeight(); };
};
A.saveQuickWeight = () => {
  const v = +$('#qw_val').value; if (!(v > 0)) { toast('Enter your weight'); return; }
  S.measurements.entries.push({ id: uid(), type: 'weight', value: +fromDisp(v).toFixed(2), date: Date.now(), src: 'home' });
  save('measurements', 'main'); closeLayer(); checkAchievements(); const done = checkGoals(); if (done.length) toast('Body-weight goal reached!');
  render();
};

/* ---- goal editor (MASTER_PLAN §5 GoalEditorSheet) ---- */
A.editGoals = () => {
  const gs = dailyGoalList();
  sheet(`<h2>Daily goals</h2><p class="small muted" style="margin:0">Habits to tick off on Home each day. Today's training comes from your weekly plan, and daily routines show here too.</p>
  ${gs.length ? `<div class="list">${gs.map((g, i) => `<div class="item"><button class="main" style="text-align:left" onclick="A.closeLayer();A.goalForm('${g.id}')"><div class="title">${esc(g.title)}</div><div class="sub">${esc(goalSummary(g))}</div></button>
    <button class="iconbtn" onclick="A.goalMove('${g.id}',-1)" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${I.up}</button><button class="iconbtn" onclick="A.goalMove('${g.id}',1)" ${i === gs.length - 1 ? 'disabled' : ''} aria-label="Move down">${I.down}</button></div>`).join('')}</div>` : '<div class="empty">No daily goals yet.</div>'}
  <button class="btn primary block" onclick="A.closeLayer();A.goalForm()">${I.plus} New goal</button>
  <button class="btn soft block" onclick="A.closeLayer();A.planWeek()">${I.cal} Plan my week</button>`);
};
function goalSummary(g) {
  const days = g.days ? g.days.map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ') : 'Every day';
  const what = g.kind === 'count' ? `${fmtGoalNum(g.target)}${g.unit ? ' ' + g.unit : ''} (+${fmtGoalNum(g.step || 1)} per tap)` : g.kind === 'bodyweight' ? 'Log body weight' : g.kind === 'mobility' ? `${(g.mobility && g.mobility.minMin) || 'Any'} min of mobility (${goalMobLabel(g)})` : 'Tick off';
  return [what, days, g.remindAt ? 'reminder ' + fmtClock(g.remindAt) : ''].filter(Boolean).join(' · ');
}
A.goalMove = (id, dir) => { moveDailyGoal(id, dir).forEach(x => save('dailyGoals', x)); closeLayer(); A.editGoals(); refreshGoals(); };
A.goalForm = (id = null) => {
  const g = id ? S.dailyGoals[id] : { kind: 'check', title: '', target: '', unit: '', step: 1, days: null, remindAt: '' };
  const mg = g.mobility || { mode: 'express', minMin: MOB_GOAL_MIN.express };
  const order = Array.from({ length: 7 }, (_, i) => (S.settings.weekStart + i) % 7), on = new Set(g.days || []);
  modal(`<h2>${id ? 'Edit goal' : 'New daily goal'}</h2>
  <div class="field"><label class="lab">Goal</label><input class="f" id="gf_title" value="${esc(g.title)}" placeholder="e.g. Hit protein target" autofocus></div>
  <div class="field"><label class="lab">Type</label><select class="f" id="gf_kind" onchange="A.goalFormKind()">${Object.entries(GOAL_KINDS).map(([k, l]) => `<option value="${k}" ${g.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="row" id="gf_mob" style="gap:10px"><div class="field" style="flex:1"><label class="lab">Flow when you tap Start</label><select class="f" id="gf_mode" onchange="A.goalFormMode()">${goalFlowOptions(g)}</select></div><div class="field" style="width:110px"><label class="lab">Minutes a day</label><input class="f" type="number" inputmode="numeric" id="gf_min" value="${mg.minMin ?? ''}" placeholder="0 = any"></div></div>
  <div class="grid3" id="gf_count"><div class="field"><label class="lab">Target</label><input class="f" type="number" inputmode="decimal" step="any" id="gf_target" value="${g.target ?? ''}" placeholder="160"></div><div class="field"><label class="lab">Unit</label><input class="f" id="gf_unit" value="${esc(g.unit || '')}" placeholder="g"></div><div class="field"><label class="lab">Per tap</label><input class="f" type="number" inputmode="decimal" step="any" id="gf_step" value="${g.step ?? 1}"></div></div>
  <div class="field"><label class="lab">Days <span class="muted">· none picked = every day</span></label><div class="chips" id="gf_days">${order.map(d => `<button class="chip ${on.has(d) ? 'on' : ''}" data-d="${d}" onclick="this.classList.toggle('on')">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]}</button>`).join('')}</div></div>
  <div class="row between"><span>Reminder<div class="small muted">Android app · skipped once it's done</div></span><input type="time" class="f" style="width:140px;min-height:36px" id="gf_time" value="${g.remindAt || ''}"></div>
  <div class="row" style="justify-content:space-between">${id ? `<button class="btn danger" onclick="A.goalRemove('${id}')">${I.trash} Remove</button>` : '<span></span>'}<div class="row" style="gap:8px"><button class="btn ghost" onclick="A.closeLayer()">Cancel</button><button class="btn primary" onclick="A.goalSave(${id ? `'${id}'` : 'null'})">Save</button></div></div>`);
  A.goalFormKind();
};
A.goalFormKind = () => { const k = $('#gf_kind').value; $('#gf_count').hidden = k !== 'count'; $('#gf_mob').hidden = k !== 'mobility'; const t = $('#gf_title'); if (k === 'bodyweight' && !t.value) t.value = 'Log body weight'; if (k === 'mobility' && !t.value) t.value = 'Mobility'; };
// "Flow when you tap Start": the three built modes, then your saved flows and the ready-made ones.
// Option values: a mode key, or 'flow:<id>'.
function goalFlowOptions(g) {
  const mg = g.mobility || { mode: 'express' }, cur = goalMobFlow(g), sel = cur ? 'flow:' + cur.id : MOB_MODES[mg.mode] ? mg.mode : 'express';
  const opt = (v, l) => `<option value="${v}" ${sel === v ? 'selected' : ''}>${esc(l)}</option>`;
  const mine = mobSavedFlows(), ready = mobPresetsView();
  return `<optgroup label="Built for the day">${MOB_MODE_ORDER.map(k => opt(k, `${MOB_MODES[k].label} · ${MOB_MODES[k].span}`)).join('')}</optgroup>`
    + (mine.length ? `<optgroup label="My saved flows">${mine.map(r => opt('flow:' + r.id, `${r.name} · ${mobMin(r.estSec)}`)).join('')}</optgroup>` : '')
    + `<optgroup label="Ready-made">${ready.map(r => opt('flow:' + r.id, `${r.name} · ${mobMin(r.estSec)}`)).join('')}</optgroup>`;
}
function goalFormFlow() { const v = $('#gf_mode').value; return v.startsWith('flow:') ? { flowId: v.slice(5), mode: '' } : { flowId: '', mode: v }; }
A.goalFormMode = () => { const { flowId, mode } = goalFormFlow(), f = flowId ? mobFlowById(flowId) : null; $('#gf_min').value = f ? Math.max(1, Math.round(f.estSec / 60)) : MOB_GOAL_MIN[mode] ?? ''; };
A.goalSave = id => {
  const kind = $('#gf_kind').value, title = $('#gf_title').value.trim();
  if (!title && kind !== 'bodyweight' && kind !== 'mobility') { toast('Name the goal'); return; }
  if (kind === 'count' && !(+$('#gf_target').value > 0)) { toast('Enter a target'); return; }
  const days = $$('#gf_days .chip.on').map(b => +b.dataset.d);
  const gid = saveDailyGoal({ title, kind, target: +$('#gf_target').value, unit: $('#gf_unit').value, step: +$('#gf_step').value || 1, days, remindAt: $('#gf_time').value, ...goalFormFlow(), minMin: $('#gf_min').value }, id);
  save('dailyGoals', gid); closeLayer(); toast(id ? 'Goal updated' : 'Goal added'); refreshGoals();
};
A.goalRemove = async id => {
  const g = S.dailyGoals[id]; if (!g) return; closeLayer();
  if (!(await confirmDlg('Remove goal?', `"${g.title}" leaves your daily list. Days you already ticked stay in your log.`, 'Remove', true))) return;
  if (archiveDailyGoal(id)) save('dailyGoals', id); refreshGoals();
};
