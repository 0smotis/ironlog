/* ====================== MOBILITY (MASTER_PLAN §5 MobilityScreen, MobilityEditor, MobilityAttach) ====================== */
// Standalone flows start a kind:'mobility' workout; warm-ups and cool-downs go into the lifting session as role
// 'prep' / 'mobility' exercises. The runner is ui/sequence.js.
function mobMin(sec) { return `${Math.max(1, Math.round(sec / 60))} min`; }
function mobTargetsText(ts) { return (ts || []).slice(0, 4).map(t => MOB_TARGET_LABEL[t]).join(' · '); }
function mobFlowCopy(r) { return { name: r.name, mode: r.mode, context: r.context, targets: (r.targets || []).slice(), steps: r.steps.map(s => ({ ...s })), estSec: flowEstSec(r.steps) }; }
function mobStepText(s) { const ex = exById(s.exId); return `${s.reps ? `${s.reps} reps` : fmtDur(s.sec)}${s.sides === 2 ? (ex.type === 'dur' || s.reps ? ' per side' : ' × 2') : ''}`; }

/* ---- running a flow ---- */
// Into the lifting session in progress: 'pre' → warm-up drills before the lifting, 'post' → cool-down at the end.
function mobRunInWorkout(flow, context) {
  const w = S.active; if (!w || !flow || !flow.steps.length) return;
  const role = context === 'pre' ? 'prep' : 'mobility';
  insertFlow(w, flow, role); saveW(300);
  flowStart({ roles: [role], title: flow.name, context, mode: flow.mode });
}
// As its own session. With a workout already running, offer to add it there instead.
function mobRunStandalone(flow) {
  if (!flow || !flow.steps.length) { toast('This flow has no drills'); return; }
  const begin = () => { S.active = newWorkoutFromTemplate(flowAsRoutine(flow)); flowTagSteps(S.active.exercises, flow.steps); S.active.kind = 'mobility'; save('active', 'main'); flowStart({ title: flow.name, context: 'standalone', mode: flow.mode }); };
  if (!S.active) { begin(); return; }
  const lifting = workoutKind(S.active) !== 'mobility', started = S.active.exercises.some(x => !isMobRole(x) && x.sets.some(s => s.done));
  const o = modal(`<h2>Workout in progress</h2><p class="t2" style="margin:0">${esc(S.active.name)} is still running.</p>
    <div class="stack" style="gap:8px">${lifting ? `<button class="btn primary block" id="mr_add">Add as ${started ? 'a cool-down' : 'a warm-up'} to it</button>` : ''}<button class="btn danger block" id="mr_new">Discard it & start this flow</button><button class="btn ghost block" id="mr_no">Cancel</button></div>`);
  if (lifting) o.querySelector('#mr_add').onclick = () => { o.remove(); mobRunInWorkout(flow, started ? 'post' : 'pre'); };
  o.querySelector('#mr_new').onclick = () => { o.remove(); stopRest(); if (holdOn()) holdClear(); flowStop(true); begin(); };
  o.querySelector('#mr_no').onclick = () => o.remove();
}

// Workout screen: resume a flow that is running or has drills left.
function mobWorkoutCard(w, editing) {
  if (editing) return '';
  const F = UI.flow, live = F && flowW() === w && F.phase !== 'done';
  const all = workoutKind(w) === 'mobility', open = w.exercises.filter(x => (all || isMobRole(x)) && x.sets.some(s => !s.done));
  if (!live && !open.length) return '';
  const what = live ? F.title : all ? 'the flow' : open[0].role === 'prep' ? 'the warm-up' : 'the cool-down';
  return `<button class="card mobrun row" style="gap:10px;text-align:left" onclick="${live ? 'A.flowOpen()' : 'A.flowResume()'}"><span class="mobplay">${I.play}</span><div style="flex:1;min-width:0"><b>${live ? `${esc(what)} is running` : `Resume ${esc(what)}`}</b><div class="small muted">${live ? `Drill ${F.idx + 1} of ${F.queue.length} · open the timer` : `${open.length} ${open.length === 1 ? 'drill' : 'drills'} left · guided timer`}</div></div>${I.chev}</button>`;
}
// "Save as flow" from a finished mobility session's summary.
A.mobSaveFromWorkout = async wid => {
  const w = S.workouts[wid]; if (!w) return; const name = await promptDlg('Name this flow', w.name); if (name === null) return;
  const steps = w.exercises.map(x => { const ex = exById(x.exId), d = mobDrill(x.exId), sides = x.sets.length === 2 && d && d.mob.perSide ? 2 : 1; const o = { exId: x.exId, sides, sec: ex.type === 'dur' ? Math.max(...x.sets.map(z => +z.reps || 0), 10) : (d ? d.mob.sec : 40) }; if (ex.type !== 'dur') o.reps = Math.max(...x.sets.map(z => +z.reps || 0), 1); return o; });
  const id = saveMobFlow({ name: name || w.name, mode: steps.length && flowEstSec(steps) >= 1200 ? 'deep' : flowEstSec(steps) >= 600 ? 'standard' : 'express', context: 'standalone', steps });
  save('mobilityRoutines', id); toast('Flow saved · find it under Mobility');
};

/* ---- the warm-up / cool-down offer around a lifting session ---- */
// Shows the three modes built for this session (with their real length) and runs the one picked.
function mobOfferSheet(context, { title, sub = '', budget = Infinity, defMode, skipLabel, onSkip } = {}) {
  const w = S.active; if (!w) return;
  const seed = dateKey(Date.now()), exs = w.exercises, flows = {};
  const rows = MOB_MODE_ORDER.map(m => {
    const f = flows[m] = buildFlow({ mode: m, context, exercises: exs, seed }), over = f.estSec > budget;
    return `<button class="mobopt ${m === defMode ? 'def' : ''}" ${over ? 'disabled' : ''} onclick="A.mobOffer('${m}')"><div class="row between"><b>${MOB_MODES[m].label}</b><span class="small muted tnum">${mobMin(f.estSec)}</span></div><div class="small muted">${f.steps.length} drills · ${esc(f.steps.slice(0, 3).map(s => exById(s.exId).name).join(', '))}${f.steps.length > 3 ? '…' : ''}${over ? ' · longer than your time cap allows' : ''}</div></button>`;
  });
  // Your own saved flows made for this moment (or for any time), in place of a built one.
  const mine = mobSavedFlows().filter(r => r.context === context || r.context === 'standalone').map(r => {
    const over = r.estSec > budget;
    return `<button class="mobopt" ${over ? 'disabled' : ''} onclick="A.mobOfferFlow('${r.id}')"><div class="row between"><b>${esc(r.name)}</b><span class="small muted tnum">${mobMin(r.estSec)}</span></div><div class="small muted">${r.steps.length} drills · ${esc(r.steps.slice(0, 3).map(s => exById(s.exId).name).join(', '))}${r.steps.length > 3 ? '…' : ''}${over ? ' · longer than your time cap allows' : ''}</div></button>`;
  });
  UI._mobOffer = { context, flows, onSkip };
  sheet(`<h2>${esc(title)}</h2>${sub ? `<p class="small muted" style="margin:0">${sub}</p>` : ''}<div class="stack" style="gap:8px">${rows.join('')}</div>
    ${mine.length ? `<div class="eyebrow">My saved flows</div><div class="stack" style="gap:8px">${mine.join('')}</div>` : ''}
    <button class="btn ghost block" onclick="A.mobOfferSkip()">${esc(skipLabel || 'Skip')}</button>
    <div class="small muted">Change what happens by default in Settings → Mobility, or per routine in its editor.</div>`);
}
A.mobOffer = m => { const o = UI._mobOffer; UI._mobOffer = null; closeLayer(); if (o && o.flows[m]) mobRunInWorkout(o.flows[m], o.context); };
A.mobOfferFlow = id => { const o = UI._mobOffer, r = mobFlowById(id); UI._mobOffer = null; closeLayer(); if (o && r) mobRunInWorkout(mobFlowCopy(r), o.context); };
A.mobOfferSkip = () => { const o = UI._mobOffer; UI._mobOffer = null; closeLayer(); if (o && o.onSkip) o.onSkip(); };

// After a routine starts (A.startTemplate): the pre-workout warm-up it asks for.
function mobAfterStart(t) {
  const w = S.active; if (!w || workoutKind(w) === 'mobility') return;
  const a = mobAttach(t, 'pre'); if (a.action === 'off') return;
  const budget = preBudgetSec(t), cap = t && t.capSec ? `${Math.round(t.capSec / 60)}-min cap` : 'time cap';
  const focus = mobTargetsText(sessionTargets(w.exercises));
  if (a.action === 'ask') {
    const fit = fitMobMode(a.mode, budget);
    if (!fit.mode) return; // no warm-up fits before the cap
    mobOfferSheet('pre', { title: 'Warm up first?', sub: focus ? `For ${esc(w.name)}: ${esc(focus)}` : '', budget, defMode: fit.mode, skipLabel: 'Skip the warm-up' });
    return;
  }
  let flow;
  if (a.action === 'flow') {
    flow = mobFlowCopy(mobFlowById(a.flowId));
    if (flow.estSec > budget) {
      const fit = fitMobMode(flow.mode, budget); if (!fit.mode) { toast(`No time for a warm-up within the ${cap}`); return; }
      toast(`${flow.name} is longer than the time left before your ${cap}: ${MOB_MODES[fit.mode].label} instead`, 4000);
      flow = buildFlow({ mode: fit.mode, context: 'pre', exercises: w.exercises, seed: dateKey(Date.now()) });
    }
  } else {
    const fit = fitMobMode(a.mode, budget);
    if (!fit.mode) { toast(`No time for a warm-up within the ${cap}`); return; }
    if (fit.downgraded) toast(`Warm-up shortened to ${MOB_MODES[fit.mode].label} to fit your ${cap}`, 4000);
    if (a.missing) toast('The warm-up flow attached to this routine was removed: building one instead', 4000);
    flow = buildFlow({ mode: fit.mode, context: 'pre', exercises: w.exercises, seed: dateKey(Date.now()) });
  }
  mobRunInWorkout(flow, 'pre');
}
// Before Finish (A.finish): offer a cool-down when the routine or settings ask for one. Returns true if it took over.
function mobBeforeFinish(w) {
  if (!w || UI.editingWorkoutId || workoutKind(w) === 'mobility') return false;
  if (w.exercises.some(x => x.role === 'mobility')) return false; // already cooled down
  if (!w.exercises.some(x => !isMobRole(x) && x.sets.some(s => s.done))) return false;
  const a = mobAttach(w.templateId ? routineById(w.templateId) : null, 'post'); if (a.action === 'off') return false;
  if (a.action === 'flow') {
    const r = mobFlowById(a.flowId), o = modal(`<h2>Cool down first?</h2><p class="t2" style="margin:0">${esc(r.name)} · ${mobMin(r.estSec)}</p><div class="stack" style="gap:8px"><button class="btn primary block" id="cd_go">Start the cool-down</button><button class="btn ghost block" id="cd_skip">Finish now</button></div>`);
    o.querySelector('#cd_go').onclick = () => { o.remove(); mobRunInWorkout(mobFlowCopy(r), 'post'); };
    o.querySelector('#cd_skip').onclick = () => { o.remove(); A.finish(true); };
    return true;
  }
  mobOfferSheet('post', { title: 'Cool down before you finish?', sub: mobTargetsText(sessionTargets(w.exercises)) ? `Easing off: ${esc(mobTargetsText(sessionTargets(w.exercises)))}` : '', defMode: a.mode, skipLabel: 'Finish now', onSkip: () => A.finish(true) });
  return true;
}
// "Mobility" button on the workout screen: a warm-up before any lifting is done, a cool-down after.
A.mobSessionSheet = () => {
  const w = S.active; if (!w || UI.editingWorkoutId) return;
  if (workoutKind(w) === 'mobility') { A.flowResume(); return; }
  const started = w.exercises.some(x => !isMobRole(x) && x.sets.some(s => s.done)), ctx = started ? 'post' : 'pre';
  const focus = mobTargetsText(sessionTargets(w.exercises));
  mobOfferSheet(ctx, { title: started ? 'Cool-down' : 'Warm-up', sub: focus ? `${started ? 'Easing off' : 'Preparing'}: ${esc(focus)}` : 'No lifting in this workout yet: a balanced full-body flow', defMode: mobDefaultMode(ctx), skipLabel: 'Cancel' });
};

/* ---- Mobility screen ---- */
function mobUI() { if (!UI.mob) UI.mob = { mode: mobDefaultMode('standalone'), forId: 'auto', targets: null, seed: 0, built: false }; return UI.mob; }
A.openMobility = (p = {}) => { const m = mobUI(); if (p.mode && MOB_MODES[p.mode]) m.mode = p.mode; go('mobility'); };
function mobForExercises(m) {
  if (m.forId === 'rest') return { name: 'Rest day', exercises: [] };
  if (m.forId !== 'auto') { const t = routineById(m.forId); if (t) return { name: t.name, exercises: t.exercises }; m.forId = 'auto'; }
  const s = mobSession(); return { name: s.source === 'none' ? 'Rest day' : s.name, exercises: s.exercises, source: s.source };
}
// The flow shown for the picked mode: your own version of the mode when you pinned one ("My Standard"), unless you
// asked for a built one this visit; otherwise built from the session and areas.
function mobPreview() {
  const m = mobUI(), sess = mobForExercises(m), my = !m.built && mobMyFlow(m.mode);
  if (my) return { sess, my, flow: { ...mobFlowCopy(my), targets: (my.targets || []).slice() } };
  return { sess, flow: buildFlow({ mode: m.mode, context: 'standalone', exercises: sess.exercises, targets: m.targets, seed: dateKey(Date.now()) + ':' + m.seed }) };
}
function vMobility() {
  const m = mobUI(), { sess, flow, my } = mobPreview(), auto = !m.targets, L = MOB_MODES[m.mode].label, myAny = mobMyFlow(m.mode);
  const routines = Object.values(S.templates).filter(t => !t.example && t.kind !== 'mobility').sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0)).slice(0, 12);
  const autoLabel = m.forId === 'auto' ? (sess.source === 'active' ? `Now: ${sess.name}` : sess.source === 'plan' ? `Today: ${sess.name}` : sess.source === 'done' ? `Done today: ${sess.name}` : 'Today: rest day') : 'Today';
  const todayMin = mobilityMinutesOn(dateKey(Date.now()));
  const mine = mobSavedFlows(), presets = mobPresetsView();
  const card = r => { const pins = mobMyModesOf(r.id); return `<button class="card stack" style="text-align:left;gap:4px" onclick="A.mobFlowMenu('${r.id}')"><div class="row between"><b>${esc(r.name)}</b><span class="small muted tnum">${mobMin(r.estSec)}</span></div><div class="small muted">${MOB_MODES[r.mode] ? MOB_MODES[r.mode].label : ''} · ${r.steps.length} drills${r.targets && r.targets.length ? ' · ' + esc(mobTargetsText(r.targets)) : ''}${r.edited ? ' · edited' : ''}${pins.length ? ` · my ${pins.map(k => MOB_MODES[k].label).join(', ')}` : ''}</div></button>`; };
  return `${topbar('Mobility', { back: UI.stack.length > 0, sub: todayMin ? `${todayMin} min logged today` : 'Time-adaptive warm-ups and recovery' })}
  ${mobTodayCard()}
  <div class="seg mobmodes">${MOB_MODE_ORDER.map(k => `<button class="${m.mode === k ? 'on' : ''}" onclick="A.mobMode('${k}')"><b>${MOB_MODES[k].label}</b><small>${MOB_MODES[k].span}</small></button>`).join('')}</div>
  ${my ? `<div class="card stack" style="gap:8px"><div class="row between"><b>My ${esc(L)}</b><span class="pill acc">Your own</span></div><div class="small muted">This mode runs your own flow, "${esc(my.name)}". Edit it below, or build one from today's session instead.</div><div class="row" style="gap:12px;flex-wrap:wrap"><button class="link" onclick="A.mobBuilt(true)">Build one from the session</button><button class="link" onclick="A.mobUnpin()">Stop using my ${esc(L)}</button></div></div>` : `<div class="card stack" style="gap:10px">
    ${myAny ? `<div class="row between small"><span class="muted">Built for this visit</span><button class="link" onclick="A.mobBuilt(false)">Use my ${esc(L)}</button></div>` : ''}
    <div class="row between"><span class="small"><b>For</b></span><select class="f" style="width:auto;min-height:34px;max-width:65%" onchange="A.mobFor(this.value)">
      <option value="auto" ${m.forId === 'auto' ? 'selected' : ''}>${esc(autoLabel)}</option><option value="rest" ${m.forId === 'rest' ? 'selected' : ''}>Rest day / desk break</option>
      ${routines.map(t => `<option value="${t.id}" ${m.forId === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
    <div class="row between"><span class="small muted">${auto ? 'Areas picked from the session' : 'Your areas'}</span>${auto ? '' : '<button class="link" onclick="A.mobAuto()">Use the session</button>'}</div>
    <div class="chips">${MOB_TARGETS.map(t => `<button class="chip ${flow.targets.includes(t) ? 'on' : ''}" onclick="A.mobTarget('${t}')">${MOB_TARGET_LABEL[t]}</button>`).join('')}</div>
  </div>`}
  <div class="card stack" style="gap:8px">
    <div class="row between"><div><b>${esc(flow.name)}</b><div class="small muted">${flow.steps.length} drills · about ${mobMin(flow.estSec)}</div></div><div class="row" style="gap:6px"><button class="btn xs soft" onclick="A.mobEditPreview()">${I.edit} Edit</button>${my ? '' : `<button class="btn xs soft" onclick="A.mobShuffle()">${I.swap} Shuffle</button>`}</div></div>
    <div class="list">${flow.steps.map((s, i) => `<div class="item"><span class="mobn">${i + 1}</span><div class="main"><div class="title">${esc(exById(s.exId).name)}</div><div class="sub">${esc(mobStepText(s))} · ${esc(mobTargetsText((mobDrill(s.exId) || { mob: { targets: [] } }).mob.targets))}</div></div><button class="iconbtn" onclick="A.openEx('${s.exId}')" aria-label="Exercise details">${I.chev}</button></div>`).join('') || '<div class="empty">No drills match. Pick another area.</div>'}</div>
    <div class="row" style="gap:8px">${my ? '' : `<button class="btn soft block" onclick="A.mobSavePreview()">${I.copy} Save as flow</button>`}<button class="btn primary block" onclick="A.mobStartPreview()">${I.play} Start</button></div>
  </div>
  <div class="sechead"><h2>Saved flows</h2><button class="link" onclick="A.mobEdit()">+ New flow</button></div>
  ${mine.length ? `<div class="grid2">${mine.map(card).join('')}</div>` : '<div class="empty">Save a flow you like, or build your own.</div>'}
  <div class="sechead"><h2>Ready-made</h2></div><div class="grid2">${presets.map(card).join('')}</div>`;
}
// Today's mobility daily goals (Daily Base and any others), the same rows as on Home: Start runs the goal's flow.
function mobTodayCard() {
  const k = dateKey(Date.now()), goals = goalsForDay(k).filter(g => g.kind === 'mobility'); if (!goals.length) return '';
  const left = goals.filter(g => !goalStatus(g, k).done).length;
  return `<div class="card stack dgcard" style="gap:12px"><div class="row between"><b>Daily</b><span class="small muted">${left ? `${left} to go` : 'All done for today'}</span></div>${goals.map(g => goalRowHTML(g, goalStatus(g, k))).join('')}</div>`;
}
A.mobMode = k => { if (!MOB_MODES[k]) return; mobUI().mode = k; if ((S.settings.mobility || {}).screen !== k) { S.settings.mobility = { ...S.settings.mobility, screen: k }; save('settings', 'main'); } render(); };
A.mobFor = v => { const m = mobUI(); m.forId = v; m.targets = null; render(); };
A.mobAuto = () => { mobUI().targets = null; render(); };
A.mobShuffle = () => { mobUI().seed++; render(); };
A.mobTarget = t => {
  const m = mobUI(), cur = m.targets ? m.targets.slice() : mobPreview().flow.targets.slice();
  m.targets = cur.includes(t) ? cur.filter(x => x !== t) : cur.concat(t);
  if (!m.targets.length) m.targets = null; render();
};
A.mobStartPreview = () => mobRunStandalone(mobPreview().flow);
A.mobBuilt = on => { mobUI().built = !!on; render(); };
A.mobUnpin = () => { const m = mobUI(); if (mobSetMy(m.mode, null)) save('settings', 'main'); m.built = false; toast(`${MOB_MODES[m.mode].label} is built from your session again`); render(); };
// Edit: your own version opens as itself; a built flow opens as a new flow you can start, save, or keep as your mode.
A.mobEditPreview = () => {
  const m = mobUI(), { flow, my } = mobPreview();
  if (my) { A.mobEdit(my.id); return; }
  UI.mobEdit = { id: null, ...mobFlowCopy(flow), name: m.mode === 'standard' && flow.name === 'Standard mobility' ? 'My Standard' : flow.name, pin: m.mode, fromMode: m.mode };
  go('mobEdit');
};
A.mobSavePreview = async () => {
  const f = mobPreview().flow, name = await promptDlg('Name this flow', f.name); if (name === null) return;
  const id = saveMobFlow({ ...f, name: name || f.name }); save('mobilityRoutines', id); toast('Flow saved'); render();
};
// Started from a mobility daily goal on Home.
A.mobGoalStart = id => {
  const g = S.dailyGoals[id]; if (!g) return; const mg = g.mobility || {};
  const f = goalMobFlow(g); if (f) { mobRunStandalone(mobFlowCopy(f)); return; }
  if (mg.flowId) toast(`The flow this goal used was deleted: building a ${MOB_MODES[mg.mode] ? MOB_MODES[mg.mode].label : 'Express'} flow instead`, 4000);
  const my = mobMyFlow(MOB_MODES[mg.mode] ? mg.mode : 'express'); if (my && !(mg.targets && mg.targets.length)) { mobRunStandalone(mobFlowCopy(my)); return; }
  const sess = mobSession();
  mobRunStandalone(buildFlow({ mode: MOB_MODES[mg.mode] ? mg.mode : 'express', context: 'standalone', exercises: sess.exercises, targets: mg.targets, seed: dateKey(Date.now()) }));
};
// "Edit" on a mobility daily goal (Home and the Mobility tab): edits the drills Start runs. A goal on a saved or
// ready-made flow edits that flow; a goal that builds a mode edits your own version of the mode if you have one,
// else today's built flow, which is saved as the goal's own flow.
A.mobGoalEdit = id => {
  const g = S.dailyGoals[id]; if (!g) return; const mg = g.mobility || {}, f = goalMobFlow(g);
  if (f) { A.mobEdit(f.id); return; }
  const mode = MOB_MODES[mg.mode] ? mg.mode : 'express', my = mobMyFlow(mode);
  if (my && !(mg.targets && mg.targets.length)) { A.mobEdit(my.id); return; }
  const built = buildFlow({ mode, context: 'standalone', exercises: mobSession().exercises, targets: mg.targets, seed: dateKey(Date.now()) });
  UI.mobEdit = { id: null, ...mobFlowCopy(built), name: g.title || built.name, goalId: id };
  go('mobEdit');
};
A.mobFlowMenu = id => {
  const r = mobFlowById(id); if (!r) return; const preset = mobIsPreset(id), edited = mobPresetEdited(id);
  sheet(`<h2>${esc(r.name)}</h2><div class="small muted" style="margin-top:-6px">${MOB_MODES[r.mode] ? MOB_MODES[r.mode].label : ''} · about ${mobMin(r.estSec)}${preset ? edited ? ' · ready-made, edited by you' : ' · ready-made' : ''}</div>
  <div class="stack" style="gap:6px">${r.steps.map(s => `<div class="row between small"><span>${esc(exById(s.exId).name)}</span><span class="muted">${esc(mobStepText(s))}</span></div>`).join('')}</div>
  <button class="btn primary block" onclick="A.closeLayer();A.mobStartFlow('${id}')">${I.play} Start</button>
  <div class="menu"><button onclick="A.closeLayer();A.mobEdit('${id}')">${I.edit} Edit flow</button>${preset ? `<button onclick="A.closeLayer();A.mobCopy('${id}')">${I.copy} Copy & edit</button>${edited ? `<button onclick="A.closeLayer();A.mobRestore('${id}')">${I.back} Restore the original</button>` : ''}` : `<button onclick="A.closeLayer();A.mobCopy('${id}')">${I.copy} Duplicate</button><button class="danger" onclick="A.closeLayer();A.mobDelete('${id}')">${I.trash} Delete flow</button>`}</div>`);
};
A.mobCopy = id => { const r = mobFlowById(id); if (!r) return; UI.mobEdit = { id: null, ...mobFlowCopy(r), name: r.name + ' (my copy)' }; go('mobEdit'); };
A.mobRestore = async id => {
  const r = S.mobilityRoutines[id], p = mobPresets().find(x => x.id === id); if (!r || !p) return;
  if (!(await confirmDlg('Restore the original?', `Your changes to "${p.name}" are dropped and the ready-made version comes back.`, 'Restore'))) return;
  r.archived = true; r.updatedAt = Date.now(); save('mobilityRoutines', id); toast(`${p.name} restored`); if (UI.view === 'mobEdit') { UI.mobEdit = null; back(); } else render();
};
A.mobStartFlow = id => { const r = mobFlowById(id); if (r) mobRunStandalone(mobFlowCopy(r)); };
A.mobDelete = async id => {
  const r = S.mobilityRoutines[id]; if (!r) return;
  if (!(await confirmDlg('Delete flow?', `"${r.name}" will be removed. Sessions you already did stay in your history.`, 'Delete', true))) return;
  r.archived = true; r.updatedAt = Date.now(); save('mobilityRoutines', id);
  let unpinned = false; mobMyModesOf(id).forEach(k => { if (mobSetMy(k, null)) unpinned = true; }); if (unpinned) save('settings', 'main');
  render();
};

/* ---- Mobility editor ---- */
// Edits a flow in place: your own flows, and ready-made ones too (stored as your version under the same id).
// UI.mobEdit = { id, name, mode, context, targets, steps, pin? (keep as my <mode>), goalId? (attach to that goal) }
A.mobEdit = (id = null) => {
  const r = id ? mobFlowById(id) : null;
  UI.mobEdit = r ? { id: r.id, ...mobFlowCopy(r), name: r.name, pin: mobMyModesOf(r.id)[0] || null } : { id: null, name: '', mode: 'standard', context: 'standalone', targets: [], steps: [] };
  go('mobEdit');
};
function vMobEdit() {
  const e = UI.mobEdit; if (!e) { UI.view = 'mobility'; return vMobility(); }
  const preset = mobIsPreset(e.id), goal = e.goalId && S.dailyGoals[e.goalId];
  return `${topbar(e.id ? 'Edit flow' : e.fromMode ? `Edit ${MOB_MODES[e.fromMode].label}` : 'New flow', { back: true, right: `<button class="btn primary sm" onclick="A.meSave()">Save</button>`, sub: preset ? 'Ready-made · your changes replace it, Restore brings it back' : goal ? `Saved as the flow "${goal.title}" starts` : '' })}
  <div class="field"><label class="lab">Name</label><input class="f" value="${esc(e.name)}" placeholder="e.g. Morning hips" oninput="UI.mobEdit.name=this.value"></div>
  <div class="row" style="gap:10px"><div class="field" style="flex:1"><label class="lab">Mode</label><select class="f" onchange="UI.mobEdit.mode=this.value;if(UI.mobEdit.pin)UI.mobEdit.pin=this.value;render()">${MOB_MODE_ORDER.map(k => `<option value="${k}" ${e.mode === k ? 'selected' : ''}>${MOB_MODES[k].label}</option>`).join('')}</select></div>
    <div class="field" style="flex:1"><label class="lab">Use it</label><select class="f" onchange="UI.mobEdit.context=this.value"><option value="standalone" ${e.context === 'standalone' ? 'selected' : ''}>On its own</option><option value="pre" ${e.context === 'pre' ? 'selected' : ''}>Before lifting</option><option value="post" ${e.context === 'post' ? 'selected' : ''}>After lifting</option></select></div></div>
  <div class="small muted">${e.steps.length} drills · about ${mobMin(flowEstSec(e.steps))}</div>
  ${e.steps.map((s, i) => { const ex = exById(s.exId), byReps = mobByReps(s.exId); return `<div class="exblock"><div class="exhead"><span class="name">${esc(ex.name)}</span><button class="btn xs" onclick="A.meSwap(${i})" aria-label="Replace drill">${I.swap}</button><button class="btn xs" onclick="A.meMove(${i},-1)" ${i === 0 ? 'disabled' : ''}>${I.up}</button><button class="btn xs" onclick="A.meMove(${i},1)" ${i === e.steps.length - 1 ? 'disabled' : ''}>${I.down}</button><button class="btn xs danger" onclick="A.meDel(${i})">${I.trash}</button></div>
    <div class="row small" style="gap:8px;flex-wrap:wrap">${byReps ? `<span>Reps</span><input class="f" type="number" inputmode="numeric" style="width:70px;min-height:32px;padding:4px 8px" value="${s.reps || 10}" onchange="A.meSet(${i},'reps',this.value)">` : `<span>Seconds</span><input class="f" type="number" inputmode="numeric" style="width:76px;min-height:32px;padding:4px 8px" value="${s.sec}" onchange="A.meSet(${i},'sec',this.value)">`}
      ${byReps ? `<span>Time box</span><input class="f" type="number" inputmode="numeric" style="width:70px;min-height:32px;padding:4px 8px" value="${s.sec}" onchange="A.meSet(${i},'sec',this.value)"><span class="muted">s</span>` : ''}
      <button class="btn xs ${s.sides === 2 ? 'good' : ''}" onclick="A.meSides(${i})">${s.sides === 2 ? 'Each side' : 'Once'}</button></div></div>`; }).join('')}
  <button class="btn soft block" onclick="A.meAdd()">${I.plus} Add drills</button>
  <label class="row between card" style="gap:10px;cursor:pointer"><span>Use as my ${MOB_MODES[e.mode] ? MOB_MODES[e.mode].label : 'Standard'}<div class="small muted">The Mobility tab shows this flow for ${MOB_MODES[e.mode] ? MOB_MODES[e.mode].label : 'Standard'} instead of building one, and goals set to that mode run it</div></span><input type="checkbox" ${e.pin ? 'checked' : ''} onchange="UI.mobEdit.pin=this.checked?UI.mobEdit.mode:null" style="width:22px;height:22px"></label>
  ${e.steps.length ? `<button class="btn primary block" onclick="A.meStart()">${I.play} ${e.id || e.goalId ? 'Save & start' : 'Start without saving'}</button>` : ''}
  ${preset && mobPresetEdited(e.id) ? `<button class="btn block" onclick="A.mobRestore('${e.id}')">${I.back} Restore the original</button>` : ''}
  ${e.id && !preset ? `<button class="btn danger block" onclick="A.meDelete()">${I.trash} Delete flow</button>` : ''}`;
}
A.meSet = (i, k, v) => { const s = UI.mobEdit.steps[i]; s[k] = Math.max(k === 'reps' ? 1 : 5, Math.round(+v || 0)); render(); };
A.meSides = i => { const s = UI.mobEdit.steps[i]; s.sides = s.sides === 2 ? 1 : 2; render(); };
A.meMove = (i, d) => { const xs = UI.mobEdit.steps, j = i + d; if (j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j], xs[i]]; render(); };
A.meDel = i => { UI.mobEdit.steps.splice(i, 1); render(); };
A.meSwap = i => openPicker({ single: true, title: 'Replace with', near: UI.mobEdit.steps[i].exId, onPick: ids => {
  const e = UI.mobEdit, old = e.steps[i], id = ids[0], d = mobDrill(id); if (!old || !id) return;
  const st = d ? mobStep(d) : { exId: id, sec: old.sec || 45, sides: old.sides || 1 }; if (d) { st.sec = old.sec || st.sec; st.sides = d.mob.perSide ? 2 : old.sides || 1; }
  if (mobByReps(id)) st.reps = old.reps || st.reps || 10; else delete st.reps;
  e.steps[i] = st; render();
} });
A.meAdd = () => openPicker({ title: 'Add drills', onPick: ids => { ids.forEach(id => { const d = mobDrill(id); UI.mobEdit.steps.push(d ? mobStep(d) : { exId: id, sec: 45, sides: 1, ...(mobByReps(id) ? { reps: 10 } : {}) }); }); render(); } });
A.meDelete = async () => { const id = UI.mobEdit && UI.mobEdit.id; if (!id) return; await A.mobDelete(id); if (S.mobilityRoutines[id] && S.mobilityRoutines[id].archived) { UI.mobEdit = null; back(); } };
// Saves the flow, keeps or drops it as "my <mode>", and attaches it to the goal it was opened from. Returns its id.
function meCommit() {
  const e = UI.mobEdit; if (!e) return null;
  if (!e.name.trim()) { toast('Name your flow'); return null; } if (!e.steps.length) { toast('Add at least one drill'); return null; }
  const id = saveMobFlow(e, e.id); save('mobilityRoutines', id);
  const pinned = mobMyModesOf(id); let set = false;
  if (e.pin) set = mobSetMy(e.mode, id); else pinned.forEach(k => { if (mobSetMy(k, null)) set = true; });
  if (set) save('settings', 'main');
  const g = e.goalId && S.dailyGoals[e.goalId];
  if (g && g.kind === 'mobility') { const f = S.mobilityRoutines[id]; g.mobility = { ...(g.mobility || {}), flowId: id, mode: f.mode }; delete g.mobility.targets; g.updatedAt = Date.now(); save('dailyGoals', g.id); }
  if (UI.mob && e.pin) UI.mob.built = false;
  return id;
}
A.meSave = () => { const id = meCommit(); if (!id) return; UI.mobEdit = null; toast('Flow saved'); back(); };
// Start: a saved flow (or one opened from a goal) is saved first; a flow opened from a mode runs as edited, unsaved.
A.meStart = () => {
  const e = UI.mobEdit; if (!e || !e.steps.length) return;
  if (e.id || e.goalId || e.pin) { const id = meCommit(); if (!id) return; UI.mobEdit = null; back(); mobRunStandalone(mobFlowCopy(mobFlowById(id))); return; }
  const flow = { ...mobFlowCopy({ ...e, targets: e.targets || [] }), name: e.name.trim() || 'Mobility' }; UI.mobEdit = null; back(); mobRunStandalone(flow);
};

/* ---- routine editor: MobilityAttach ---- */
function mobAttachHTML(t) {
  const flows = mobSavedFlows().concat(mobPresetsView());
  const sel = ctx => {
    const own = t.mobility && Object.prototype.hasOwnProperty.call(t.mobility, ctx) ? t.mobility[ctx] : undefined;
    const set = (S.settings.mobility || {})[ctx], def = set === 'ask' ? 'ask first' : MOB_MODES[set] ? MOB_MODES[set].label : 'off';
    const v = own === undefined ? '' : own === null ? 'off' : own;
    const fl = flows.filter(r => r.context === ctx || r.context === 'standalone' || r.id === v);
    return `<select class="f" style="width:auto;min-height:34px;max-width:62%" onchange="A.tMob('${ctx}',this.value)"><option value="" ${v === '' ? 'selected' : ''}>Default (${def})</option><option value="auto" ${v === 'auto' ? 'selected' : ''}>Build one each time</option>${fl.map(r => `<option value="${r.id}" ${v === r.id ? 'selected' : ''}>${esc(r.name)} · ${mobMin(r.estSec)}</option>`).join('')}<option value="off" ${v === 'off' ? 'selected' : ''}>Off</option></select>`;
  };
  return `<div class="card stack" style="gap:10px"><div class="eyebrow">Mobility</div>
    <div class="row between"><span>Warm-up<div class="small muted">When you start this routine</div></span>${sel('pre')}</div>
    <div class="row between"><span>Cool-down<div class="small muted">Offered when you finish</div></span>${sel('post')}</div></div>`;
}
A.tMob = (ctx, v) => {
  const t = UI.tmplEdit; if (!t) return; t.mobility = { ...(t.mobility || {}) };
  if (v === '') delete t.mobility[ctx]; else t.mobility[ctx] = v === 'off' ? null : v;
  if (!Object.keys(t.mobility).length) delete t.mobility;
};

/* ---- Settings → Mobility ---- */
function mobSettingsCard() {
  const s = S.settings.mobility || {};
  const seg = (ctx, opts) => `<div class="seg" style="width:auto;flex-wrap:wrap">${opts.map(([v, l]) => `<button class="${s[ctx] === v ? 'on' : ''}" onclick="A.mobSet('${ctx}','${v}')">${l}</button>`).join('')}</div>`;
  const opts = [['ask', 'Ask'], ['express', 'Express'], ['standard', 'Standard'], ['deep', 'Deep'], ['off', 'Off']];
  return `<div class="card stack" style="gap:12px"><div class="eyebrow">Mobility</div>
    <div class="stack" style="gap:6px"><span>Mobility tab opens on<div class="small muted">Also changes when you pick a mode on the Mobility tab</div></span><div class="seg" style="width:auto;flex-wrap:wrap">${MOB_MODE_ORDER.map(k => `<button class="${mobDefaultMode('standalone') === k ? 'on' : ''}" onclick="A.mobScreenMode('${k}')">${MOB_MODES[k].label}</button>`).join('')}</div></div>
    <div class="stack" style="gap:6px"><span>Before lifting<div class="small muted">When a routine starts: ask, build that warm-up straight away, or nothing</div></span>${seg('pre', opts)}</div>
    <div class="stack" style="gap:6px"><span>After lifting<div class="small muted">Offered when you tap Finish</div></span>${seg('post', opts)}</div>
    <div class="eyebrow" style="margin-top:4px">Countdown</div>
    ${mobTimingBox()}
    <div class="row between"><span>Guided flows<div class="small muted">Move to the next drill on its own; off = tap Start for each</div></span><button class="btn xs ${s.guided !== false ? 'good' : ''}" onclick="A.mobSet('guided',${s.guided === false})">${s.guided !== false ? 'On' : 'Off'}</button></div>
    <div class="stack" style="gap:6px"><span>Drill-end sound<div class="small muted">When a drill or side ends, also with the phone locked · tap to hear it</div></span><div class="chips">${[['same', 'Same as rest'], ...REST_SOUNDS, ['off', 'Off']].map(([k, l]) => `<button class="chip ${(s.sound || 'same') === k ? 'on' : ''}" onclick="A.mobAlertSet('sound','${k}')">${l}</button>`).join('')}</div></div>
    <div class="stack" style="gap:6px"><span>Drill-end vibration</span><div class="chips">${[['same', 'Same as rest'], ...VIBE_LABELS.filter(v => v[0] !== 'off'), ['off', 'Off']].map(([k, l]) => `<button class="chip ${(s.vibe || 'same') === k ? 'on' : ''}" onclick="A.mobAlertSet('vibe','${k}')">${l}</button>`).join('')}</div></div>
    <div class="stack" style="gap:6px"><span>3-2-1 ticks<div class="small muted">In the get-ready countdown and the last three seconds of each drill</div></span><div class="chips">${[['same', 'Same as rest'], ['on', 'On'], ['off', 'Off']].map(([k, l]) => `<button class="chip ${(s.ticks || 'same') === k ? 'on' : ''}" onclick="A.mobAlertSet('ticks','${k}')">${l}</button>`).join('')}</div></div>
    <button class="btn block" onclick="A.mobTestAlert()">${typeof wnNative === 'function' && wnNative() ? 'Test mobility lock-screen alert (5 s)' : 'Test mobility alert'}</button>
    ${num('XP per mobility session', 'xp.mobility', 'Plus the per-minute XP; mobility never counts toward the weekly target')}</div>`;
  function num(label, path, hint) { return `<div class="row between"><span>${label}<div class="small muted">${hint}</div></span><input class="f" type="number" inputmode="numeric" style="width:90px;min-height:36px;text-align:right" value="${S.settings.xp.mobility ?? 15}" onchange="A.setPath('${path}',+this.value)"></div>`; }
}
A.mobScreenMode = k => { if (!MOB_MODES[k]) return; if (UI.mob) UI.mob.mode = k; A.mobSet('screen', k); };
A.mobSet = (k, v) => { S.settings.mobility = { ...S.settings.mobility, [k]: v }; save('settings', 'main'); render(); };
// Sound / vibration / ticks for flows: save, let you hear or feel it, and refresh a running banner.
A.mobAlertSet = (k, v) => {
  primeAudio(); A.mobSet(k, v); const a = mobAlert();
  if (k === 'sound' && a.sound) playSnd('rest_' + a.soundId, 1, true);
  if (k === 'vibe' && a.vibrate) vibeNow(a.vibePattern);
  WN.last = ''; wnSync(true);
};
A.mobTestAlert = () => {
  primeAudio(); const a = mobAlert();
  if (typeof wnNative === 'function' && wnNative()) { wnCall('test', { ...wnSoundOpts(), ...a, seconds: 5 }).then(() => toast('Lock your phone — the mobility alert fires in 5 s')).catch(e => toast('Test failed: ' + (e && e.message || e))); return; }
  toast('Mobility alert in 5 s'); let n = 5;
  const t = setInterval(() => { n--; if (n <= 3 && n >= 1 && a.countdown) playSnd('tick', 0.7, true); if (n <= 0) { clearInterval(t); if (a.vibrate) vibeNow(a.vibePattern); if (a.sound) playSnd('rest_' + a.soundId, 1, true); } }, 1000);
};
