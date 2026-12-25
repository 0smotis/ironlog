/* ===================== Touch-and-hold multi-select ===================== */
// Press and hold a routine, workout, exercise, set, goal… to start selecting; tap more of the same kind to add or
// remove them; then act on all of them from the bar at the bottom (delete, folder, superset, block, set type…).
//
// Nothing in the screens' own code needs to know about this. After every render, SEL_RULES finds the selectable
// rows on the current screen by the handler they already carry (e.g. onclick="A.openWorkout('id')") and tags them
// data-sel="kind:id". A capturing click listener turns taps into toggles while selecting, so the row's own
// onclick never runs. Selection lives in memory only and ends when the screen changes.

const SEL_HOLD_MS = 450, SEL_SLOP = 10;
let SEL = null;                                   // { kind, view, ids: string[] }
let selPress = null, selSkipClick = 0, selRaf = 0;

function selArg(el) { const m = el && (el.getAttribute('onclick') || '').match(/\(\s*'([^']+)'/); return m ? m[1] : null; }
function selArgs(el) { const m = el && (el.getAttribute('onclick') || '').match(/\(\s*(\d+)\s*,\s*(\d+)\s*\)/); return m ? m[1] + ':' + m[2] : null; }

// kind · screen · rows · id of a row · handle (where a hold may start, when the row also holds inputs)
const SEL_RULES = [
  { kind: 'routine', view: 'home', q: 'button[onclick^="A.tmplMenu("]', id: selArg },
  { kind: 'dgoal', view: 'home', q: '.goalrow', id: el => { const m = el.innerHTML.match(/A\.(?:goalTap|goalStep|goalValue|mobGoalStart)\(\s*'([^']+)'/); return m && S.dailyGoals && S.dailyGoals[m[1]] ? m[1] : null; } },
  { kind: 'workout', view: 'history', q: 'button[onclick^="A.openWorkout("]', id: selArg },
  { kind: 'exercise', view: 'exercises', q: '#exlist button[onclick^="A.openEx("]', id: selArg },
  { kind: 'wex', view: 'workout', q: '.exblock[id^="exb"]', id: el => el.id.slice(3), handle: '.exhead' },
  { kind: 'wset', view: 'workout', q: '.setrow', id: el => selArgs(el.querySelector('[onclick^="A.toggleDone("]')), handle: '.sn,.prev' },
  { kind: 'tex', view: 'template', q: '.exblock', id: (el, k) => String(k), handle: '.exhead' },
  { kind: 'tset', view: 'template', q: '.setrow', id: el => selArgs(el.querySelector('[onclick^="A.tDelSet("]')), handle: '.sn' },
  { kind: 'goal', view: 'progress', q: '[data-goal]', id: el => S.goals[el.dataset.goal] ? el.dataset.goal : null },
  { kind: 'measure', view: 'progress', q: '.item', id: el => selArg(el.querySelector('[onclick^="A.delMeasure("]')) },
  { kind: 'flow', view: 'mobility', q: 'button[onclick^="A.mobFlowMenu("]', id: el => { const id = selArg(el), r = id && S.mobilityRoutines && S.mobilityRoutines[id]; return r && !r.builtin && !mobIsPreset(id) ? id : null; } },
];
const SEL_NOUN = { routine: 'routine', dgoal: 'goal', workout: 'workout', exercise: 'exercise', wex: 'exercise', wset: 'set', tex: 'exercise', tset: 'set', goal: 'goal', measure: 'entry', flow: 'flow' };
const selN = (n, kind) => { const w = SEL_NOUN[kind] || 'item'; return `${n} ${n === 1 ? w : w === 'entry' ? 'entries' : w + 's'}`; };
const selKindOf = d => d.slice(0, d.indexOf(':'));
const selIdOf = d => d.slice(d.indexOf(':') + 1);

/* ---- tagging and painting ---- */
function selDecorate() {
  selRaf = 0; const scr = $('#screen'); if (!scr) return;
  if (SEL && SEL.view !== UI.view) SEL = null;
  SEL_RULES.forEach(r => {
    if (r.view !== UI.view) return; let k = 0;
    scr.querySelectorAll(r.q).forEach(el => {
      const id = r.id(el, k++); if (id == null) return;
      const tag = r.kind + ':' + id; if (el.dataset.sel !== tag) el.dataset.sel = tag;
      if (r.handle) { el.dataset.selh = r.handle; el.querySelectorAll(r.handle).forEach(h => h.classList.add('selh')); }
      else el.classList.add('selh');
    });
  });
  if (SEL) { const have = new Set(selAllIds()); if (SEL.ids.some(id => !have.has(id)) && SEL_INDEXED.includes(SEL.kind)) SEL = null; }
  selPaint();
}
const SEL_INDEXED = ['wex', 'wset', 'tex', 'tset'];        // ids are positions: stale once the list changes
function selAllIds() { if (!SEL) return []; return [...new Set($$('#screen [data-sel]').map(el => el.dataset.sel).filter(d => selKindOf(d) === SEL.kind).map(selIdOf))]; }
function selPaint() {
  const on = !!SEL; document.body.classList.toggle('selecting', on);
  $$('#screen [data-sel]').forEach(el => { const d = el.dataset.sel, same = on && selKindOf(d) === SEL.kind; el.classList.toggle('sel-can', same); el.classList.toggle('sel-on', same && SEL.ids.includes(selIdOf(d))); });
  selBar();
}
function selQueue() { if (!selRaf) selRaf = requestAnimationFrame(selDecorate); }
function selClear() { SEL = null; selPaint(); }
A.selClear = selClear;
function selStart(el) {
  const d = el.dataset.sel; SEL = { kind: selKindOf(d), view: UI.view, ids: [selIdOf(d)] };
  if (S.settings.vibrate && navigator.vibrate) try { navigator.vibrate(12); } catch (e) { }
  selPaint();
}
function selToggle(el) {
  const id = selIdOf(el.dataset.sel), i = SEL.ids.indexOf(id);
  if (i >= 0) SEL.ids.splice(i, 1); else SEL.ids.push(id);
  if (!SEL.ids.length) selClear(); else selPaint();
}
A.selAll = () => { if (!SEL) return; const all = selAllIds(); if (SEL.ids.length >= all.length) { selClear(); return; } SEL.ids = all; selPaint(); };

// The selectable row a press or tap belongs to. Without a kind (starting a hold) a row with a handle only counts
// when the press is on its handle, so holding inside a weight or reps box never starts a selection.
function selFind(t, kind) {
  for (let el = t; el && el.nodeType === 1 && el.id !== 'screen'; el = el.parentElement) {
    const d = el.dataset && el.dataset.sel; if (!d) continue;
    if (kind) { if (selKindOf(d) === kind) return el; continue; }
    if (el.dataset.selh) { const h = t.closest(el.dataset.selh); if (!h || !el.contains(h)) continue; }
    return el;
  }
  return null;
}

/* ---- the bar ---- */
function selBar() {
  let top = document.getElementById('seltop'), act = document.getElementById('selacts');
  if (!SEL) { if (top) top.remove(); if (act) act.remove(); selBar.acts = null; return; }
  if (!top) { top = document.createElement('div'); top.id = 'seltop'; top.className = 'seltop'; document.body.appendChild(top); }
  if (!act) { act = document.createElement('div'); act.id = 'selacts'; act.className = 'selacts'; document.body.appendChild(act); }
  const n = SEL.ids.length, all = selAllIds().length;
  const topH = `<button class="iconbtn" onclick="A.selClear()" aria-label="Cancel selection">${I.x}</button><b class="selcount">${n} selected</b>${all > 1 ? `<button class="btn xs" onclick="A.selAll()">${n >= all ? 'Select none' : 'Select all'}</button>` : ''}`;
  if (top._h !== topH) { top.innerHTML = topH; top._h = topH; }  // unchanged bars are left alone, so a tap that lands during a clock tick still counts
  const acts = (SEL_ACTIONS[SEL.kind] || (() => []))(SEL.ids.slice());
  selBar.acts = acts;
  const actH = acts.map((a, k) => `<button class="selact ${a.danger ? 'danger' : ''}" ${a.off ? 'disabled' : ''} onclick="A.selDo(${k})">${I[a.ic] || ''}<span>${esc(a.label)}</span></button>`).join('');
  if (act._h !== actH) { act.innerHTML = actH; act._h = actH; }
}
A.selDo = k => { const a = selBar.acts && selBar.acts[k]; if (a && !a.off) a.fn(); };
function selDone(msg) { SEL = null; render(); if (msg) toast(msg); }

/* ---- actions per kind ---- */
function selOwnRoutine(id, moved) {
  if (S.templates[id]) return id;
  const ex = exampleTemplates().find(x => x.id === id); if (!ex) return null;
  const c = JSON.parse(JSON.stringify(ex)); c.id = uid(); delete c.example; c.folder = ''; ensureSlots(c.exercises);
  c.createdAt = c.updatedAt = Date.now(); S.templates[c.id] = c; save('templates', c.id);
  if (moved) { S.profile.hiddenEx = [...new Set([...(S.profile.hiddenEx || []), id])]; save('profile', 'main'); }
  return c.id;
}
function selFolders() { return [...new Set([...(S.profile.folders || []), ...Object.values(S.templates).map(x => x.folder).filter(Boolean)])]; }
function selFolderSheet() {
  const fs = selFolders(); UI._selFolders = fs;
  sheet(`<h2>Move ${selN(SEL.ids.length, 'routine')} to</h2><div class="menu">${fs.map((f, k) => `<button onclick="A.selToFolder(${k})">${I.note} ${esc(f)}</button>`).join('')}<button onclick="A.selToFolder(-1)">${I.x} No folder</button><button onclick="A.selNewFolder()">${I.plus} New folder…</button></div>`);
}
function selMoveTo(f) {
  if (!SEL) return; const n = SEL.ids.length;
  SEL.ids.forEach(id => { const own = selOwnRoutine(id, true); if (!own) return; const t = S.templates[own]; t.folder = f; t.updatedAt = Date.now(); save('templates', own); });
  closeLayer(); selDone(`${selN(n, 'routine')} moved to ${f ? `"${f}"` : 'no folder'}`);
}
A.selToFolder = k => selMoveTo(k < 0 ? '' : (UI._selFolders || [])[k] || '');
A.selNewFolder = async () => {
  closeLayer(); const n = await promptDlg('New folder', '', 'e.g. Push / Pull / Legs'); if (!n || !SEL) return;
  S.profile.folders = [...new Set([...(S.profile.folders || []), n])]; save('profile', 'main'); selMoveTo(n);
};
function selDupRoutines(ids) {
  ids.forEach(id => {
    if (!S.templates[id]) { selOwnRoutine(id, false); return; }
    const t = JSON.parse(JSON.stringify(S.templates[id])); t.id = uid(); t.name += ' (copy)'; t.createdAt = t.updatedAt = Date.now();
    delete t.lastUsed; delete t.daily; delete t.remindAt; S.templates[t.id] = t; save('templates', t.id);
  });
  selDone(`${selN(ids.length, 'routine')} duplicated`);
}
async function selDelRoutines(ids) {
  const own = ids.filter(id => S.templates[id]), ex = ids.filter(id => !S.templates[id]);
  const p = activeProgram(), inPlan = own.some(id => p && (p.templateIds || []).includes(id));
  const body = [own.length ? `${selN(own.length, 'routine')} will be removed. Your workout history stays.` : '', ex.length ? `${selN(ex.length, 'routine').replace(' routine', ' example routine')} will be hidden.` : '', inPlan ? 'Some are in your weekly plan: those days will show "routine removed" until you re-plan.' : ''].filter(Boolean).join(' ');
  if (!(await confirmDlg(own.length ? `Delete ${selN(own.length, 'routine')}?` : 'Hide example routines?', body, own.length ? 'Delete' : 'Hide', true))) return;
  own.forEach(id => { delete S.templates[id]; save('templates', id); });
  if (ex.length) { S.profile.hiddenEx = [...new Set([...(S.profile.hiddenEx || []), ...ex])]; save('profile', 'main'); }
  selDone(own.length ? `${selN(own.length, 'routine')} deleted` : 'Hidden');
}
function selExStart(ids) {
  if (!S.active) S.active = newWorkoutFromTemplate(null);
  const w = S.active; ids.forEach(id => w.exercises.push({ exId: id, notes: '', restSec: S.settings.restDefault, ss: 0, sets: lastSetsFor(id) }));
  save('active', 'main'); SEL = null; UI.stack = []; go('workout', {}, false);
}
function selExRoutine(ids) {
  UI.tmplEdit = { id: uid(), name: '', folder: '', createdAt: Date.now(), isNew: true, exercises: ids.map(id => ({ exId: id, slotId: newSlotId(), restSec: S.settings.restDefault, notes: '', ss: 0, sets: [0, 1, 2].map(() => ({ type: 'N', weight: null, reps: null })) })) };
  SEL = null; go('template');
}
async function selExDelete(ids) {
  const own = ids.filter(id => S.exercises[id]), skip = ids.length - own.length; if (!own.length) return;
  if (!(await confirmDlg(`Delete ${selN(own.length, 'exercise')}?`, `Past workouts that used ${own.length === 1 ? 'it' : 'them'} will show "Unknown exercise".${skip ? ` ${selN(skip, 'exercise')} built into the library can't be deleted and stay.` : ''}`, 'Delete', true))) return;
  own.forEach(id => { delete S.exercises[id]; save('exercises', id); });
  selDone(`${selN(own.length, 'exercise')} deleted`);
}
// Exercises in the workout on screen (live or a past one being edited) or in the routine editor
const selWx = () => { const w = curW(); return w ? { xs: w.exercises, blocks: w.blocks, saved: () => saveW(300) } : null; };
const selTx = () => { const t = UI.tmplEdit; return t ? { xs: t.exercises, blocks: t.blocks, saved: () => tBlockSync(t) } : null; };
function selExActions(get, ids, routine) {
  const c = get(); if (!c) return [];
  const idx = ids.map(Number), free = bulkSsFree(c.xs, idx, c.blocks), anySS = idx.some(i => c.xs[i] && c.xs[i].ss);
  const acts = [
    { ic: 'link', label: 'Superset', off: free.length < 2, fn: () => { const c = get(); const skipped = idx.length - bulkSsFree(c.xs, idx, c.blocks).length; bulkSuperset(c.xs, idx, c.blocks); c.saved(); selDone(skipped ? `Grouped · ${selN(skipped, 'exercise')} in an interval block left out` : 'Grouped as a superset'); } },
    { ic: 'x', label: 'Ungroup', off: !anySS, fn: () => { const c = get(); bulkUngroup(c.xs, idx); c.saved(); selDone('Ungrouped'); } },
  ];
  if (routine) acts.push({ ic: 'timer', label: 'Block', off: !idx.some(i => c.xs[i] && !blockOf(c.xs[i].slotId, c.blocks)), fn: () => {
    const t = UI.tmplEdit; ensureSlots(t.exercises); const slots = idx.sort((a, b) => a - b).map(i => t.exercises[i]).filter(x => x && !blockOf(x.slotId, t.blocks)).map(x => x.slotId);
    SEL = null; render(); UI.blkEdit = { k: -1, b: normBlock({ kind: 'circuit', slotIds: slots }) }; blockSheet();
  } });
  acts.push({ ic: 'trash', label: 'Remove', danger: true, fn: async () => {
    const c = get(), logged = !routine && idx.some(i => c.xs[i] && c.xs[i].sets.some(s => s.done));
    if (logged && !(await confirmDlg(`Remove ${selN(idx.length, 'exercise')}?`, 'Sets you already completed in them are discarded too.', 'Remove', true))) return;
    bulkRemoveEx(c.xs, idx); c.saved(); selDone(`${selN(idx.length, 'exercise')} removed`);
  } });
  return acts;
}
function selSetActions(get, ids) {
  return [
    { ic: 'flag', label: 'Set type', fn: () => sheet(`<h2>Set type for ${selN(ids.length, 'set')}</h2><div class="menu">${[['N', 'Normal'], ['W', 'Warm-up'], ['D', 'Drop set'], ['F', 'Failure']].map(([k, l]) => `<button onclick="A.selSetType('${k}')"><span class="sn ${k}" style="width:28px;height:28px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;font-weight:600">${k === 'N' ? '1' : k}</span> ${l}</button>`).join('')}</div>`) },
    { ic: 'trash', label: 'Delete', danger: true, fn: () => { const c = get(); const n = bulkRemoveSets(c.xs, ids); c.saved(); selDone(`${selN(n, 'set')} deleted`); } },
  ];
}
A.selSetType = k => { if (!SEL) return; const c = SEL.kind === 'tset' ? selTx() : selWx(); if (!c) return; const n = bulkSetType(c.xs, SEL.ids, k); c.saved(); closeLayer(); selDone(`${selN(n, 'set')} changed`); };

const SEL_ACTIONS = {
  routine: ids => [
    { ic: 'link', label: 'Combine', off: ids.length < 2, fn: () => { SEL = null; selPaint(); combineRoutinesDlg(ids); } },
    { ic: 'note', label: 'Folder', fn: selFolderSheet },
    { ic: 'copy', label: 'Duplicate', fn: () => selDupRoutines(ids) },
    { ic: 'trash', label: ids.some(id => S.templates[id]) ? 'Delete' : 'Hide', danger: true, fn: () => selDelRoutines(ids) },
  ],
  dgoal: ids => [{ ic: 'trash', label: 'Remove', danger: true, fn: async () => {
    if (!(await confirmDlg(`Remove ${selN(ids.length, 'goal')}?`, 'They leave your daily list. Days you already ticked stay in your log.', 'Remove', true))) return;
    ids.forEach(id => { if (archiveDailyGoal(id)) save('dailyGoals', id); }); selDone(`${selN(ids.length, 'goal')} removed`);
  } }],
  workout: ids => [{ ic: 'link', label: 'Combine', off: ids.length < 2, fn: () => { SEL = null; selPaint(); combineWorkoutsDlg(ids); } }, { ic: 'trash', label: 'Delete', danger: true, fn: async () => {
    if (!(await confirmDlg(`Delete ${selN(ids.length, 'workout')}?`, 'This removes them and their PRs from your history.', 'Delete', true))) return;
    ids.forEach(id => { delete S.workouts[id]; save('workouts', id); }); arRebuildSave(); selDone(`${selN(ids.length, 'workout')} deleted`);
  } }],
  exercise: ids => [
    { ic: S.active ? 'plus' : 'play', label: S.active ? 'Add to workout' : 'Start workout', fn: () => selExStart(ids) },
    { ic: 'note', label: 'New routine', fn: () => selExRoutine(ids) },
    { ic: 'trash', label: 'Delete', danger: true, off: !ids.some(id => S.exercises[id]), fn: () => selExDelete(ids) },
  ],
  wex: ids => selExActions(selWx, ids, false),
  tex: ids => selExActions(selTx, ids, true),
  wset: ids => selSetActions(selWx, ids),
  tset: ids => selSetActions(selTx, ids),
  goal: ids => [{ ic: 'trash', label: 'Delete', danger: true, fn: async () => {
    if (!(await confirmDlg(`Delete ${selN(ids.length, 'goal')}?`, 'Finished goals keep the XP they earned.', 'Delete', true))) return;
    ids.forEach(id => { delete S.goals[id]; save('goals', id); }); selDone(`${selN(ids.length, 'goal')} deleted`);
  } }],
  measure: ids => [{ ic: 'trash', label: 'Delete', danger: true, fn: async () => {
    if (!(await confirmDlg(`Delete ${selN(ids.length, 'measure')}?`, 'These measurements are removed from your log and charts.', 'Delete', true))) return;
    const del = new Set(ids); S.measurements.entries = S.measurements.entries.filter(e => !del.has(e.id)); save('measurements', 'main'); selDone(`${selN(ids.length, 'measure')} deleted`);
  } }],
  flow: ids => [{ ic: 'trash', label: 'Delete', danger: true, fn: async () => {
    if (!(await confirmDlg(`Delete ${selN(ids.length, 'flow')}?`, 'Sessions you already did stay in your history.', 'Delete', true))) return;
    ids.forEach(id => { const r = S.mobilityRoutines[id]; if (r) { r.archived = true; r.updatedAt = Date.now(); save('mobilityRoutines', id); } }); selDone(`${selN(ids.length, 'flow')} deleted`);
  } }],
};

/* ---- input ---- */
function selCancelPress() { if (selPress) { clearTimeout(selPress.t); selPress = null; } }
function selFire() { const p = selPress; selPress = null; if (!p || SEL || !p.el.isConnected) return; selSkipClick = Date.now() + 900; selStart(p.el); }
document.addEventListener('pointerdown', e => {
  selCancelPress(); if (SEL || e.button > 0 || !e.isPrimary) return;
  const t = e.target; if (!t.closest || !t.closest('#screen') || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  const el = selFind(t); if (!el) return;
  selPress = { el, x: e.clientX, y: e.clientY, t: setTimeout(selFire, SEL_HOLD_MS) };
}, true);
document.addEventListener('pointermove', e => { if (selPress && Math.hypot(e.clientX - selPress.x, e.clientY - selPress.y) > SEL_SLOP) selCancelPress(); }, true);
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, selCancelPress, true));
window.addEventListener('scroll', selCancelPress, { capture: true, passive: true });
// A long press on a phone (or a right-click on a computer) also raises the context menu: use it, don't show it.
document.addEventListener('contextmenu', e => {
  const t = e.target; if (!t.closest || !t.closest('#screen') || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  const el = SEL ? selFind(t, SEL.kind) : selFind(t); if (!el) return;
  e.preventDefault();
  if (!SEL) { selCancelPress(); selSkipClick = Date.now() + 900; selStart(el); }
}, true);
// While selecting, a tap on a row of the same kind toggles it instead of running the row's own handler.
document.addEventListener('click', e => {
  const t = e.target; const inScreen = t.closest && t.closest('#screen');
  if (selSkipClick) { const skip = Date.now() < selSkipClick; selSkipClick = 0; if (skip && inScreen) { e.preventDefault(); e.stopPropagation(); return; } }
  if (!SEL || !inScreen) return;
  const el = selFind(t, SEL.kind); if (!el) return;
  e.preventDefault(); e.stopPropagation(); selToggle(el);
}, true);
// …and doesn't open the keyboard in a weight or reps box.
document.addEventListener('mousedown', e => { if (SEL && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && selFind(e.target, SEL.kind)) e.preventDefault(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && SEL && !$('#layer').lastElementChild) selClear(); });
// Re-tag after every render or region re-render.
new MutationObserver(selQueue).observe($('#screen'), { childList: true, subtree: true });
