/* ====================== CHANGES FILE (merge import) ======================
  Applies targeted edits without replacing anything else. JSON:
  { "app": "IronLog", "type": "patch", "unit": "lbs", "note": "optional", "ops": [ ... ] }
  ops:
    { "op": "upsertRoutine", "match": "existing name or id (optional)", "routine": { "name", "folder", "exercises": [EX] } }
    { "op": "deleteRoutine", "match": "name or id" }
    { "op": "addWorkout",    "workout": { "name", "date": "YYYY-MM-DD", "time": "18:00", "durationMin": 55, "notes", "exercises": [EX] } }
    { "op": "editWorkout",   "match": { "date": "YYYY-MM-DD", "name": "optional" } | { "id" },
                             "set": { "name", "notes", "date", "time", "durationMin" },   (all optional)
                             "exercises": [EX],                                          (optional: replaces the whole list)
                             "removeSets": [ { "exercise": "Push Up", "sets": [4, 5], "occurrence": 1 } ] }  (1-based)
    { "op": "deleteWorkout", "match": { "date", "name" } | { "id" } }
  EX = { "exercise": "exact library name" | "exId", "restSec", "notes",
         "sets": [ { "reps", "weight", "time": "m:ss", "type": "N|W|D|F", "rpe" } ]  or  "sets": 3, "reps": 10, "weight": 135,
         "type"/"bodyPart" only used if the exercise doesn't exist and has to be created,
         "role": "main|secondary|accessory|skill|conditioning|prep|mobility",                       (optional, Phase 4A)
         "rx": { "scheme": "none|linear|double|dup|rpe|chain|timed|density", "repMin", "repMax",
                 "targetRpe", "incr" (file's unit), "priority": 1-3, "lock": true } }                 (optional, Phase 4A)
  upsertRoutine.routine may also carry (all optional, Phase 4A):
    "kind": "strength|conditioning|mobility", "capMin": 45 (or "capSec"),
    "blocks": [ { "kind": "circuit|intervals|tabata|emom|amrap", "exercises": [1, 2] (1-based positions in the list),
                  "rounds", "workSec", "restSec", "roundRestSec", "capSec" } ]
  addWorkout.workout may carry "kind". Files without any of these keep working exactly as before.                  */
const PATCH_GUIDE = `IronLog changes file — JSON with {"app":"IronLog","type":"patch","unit":"lbs","note":"...","ops":[...]}.
Ops: upsertRoutine {match?, routine:{name, folder?, daily?:true, remindAt?:"HH:MM", exercises:[EX]}} · deleteRoutine {match} · addWorkout {workout:{name, date:"YYYY-MM-DD", time:"HH:MM", durationMin, notes?, exercises:[EX]}} · editWorkout {match:{date, name?}|{id}, set?:{name,notes,date,time,durationMin}, exercises?:[EX] (replaces list), removeSets?:[{exercise, sets:[1-based], occurrence?}]} · deleteWorkout {match:{date,name?}|{id}}.
EX = {exercise:"exact name from the list below", restSec?, notes?, sets:[{reps, weight?, time?:"m:ss" (timed exercises), type?:"N|W|D|F", rpe?}] or sets:N, reps, weight, role?:"main|secondary|accessory|skill|conditioning|prep|mobility", rx?:{scheme:"none|linear|double|dup|rpe|chain|timed|density", repMin?, repMax?, targetRpe?, incr?, priority?:1-3, lock?}}. Weights in the file's unit. Unknown exercise names get created (give type: wr|bw|bww|abw|dur|reps and bodyPart).
Routine extras (optional): kind:"strength|conditioning|mobility", capMin (session time cap; the routine is fitted to it), blocks:[{kind:"circuit|intervals|tabata|emom|amrap", exercises:[1-based positions in the routine's list], rounds?, workSec?, restSec?, roundRestSec?, capSec? (AMRAP)}]. Each round of a block is one set per exercise. addWorkout can carry kind.`;
function patchNum(v) { if (v == null || v === '') return null; const n = +v; return isNaN(n) ? null : n; }
function patchToLbs(v, u) { const n = patchNum(v); return n == null ? null : (/^k/i.test(u || 'lbs') ? n / KG : n); }
function patchWhen(date, time) { const t = new Date(`${date}T${/^\d{1,2}:\d{2}$/.test(time || '') ? time.padStart(5, '0') : '18:00'}`).getTime(); return isNaN(t) ? null : t; }
function patchResolveEx(spec, created) {
  if (spec.exId && (S.exercises[spec.exId] || LIB[spec.exId])) return { ex: exById(spec.exId) };
  const name = String(spec.exercise || spec.name || '').trim(); if (!name) return { error: 'an exercise has no name' };
  const k = name.toLowerCase(); if (created[k]) return { ex: created[k] };
  const m = matchExercise(name);
  if (m && m.exact) return { ex: m.ex };
  if (m) return { ex: m.ex, warn: `“${name}” matched to “${m.ex.name}”` };
  const type = EX_TYPES[spec.type] ? spec.type : 'wr';
  const ex = { id: 'c_' + uid(), name, bodyPart: spec.bodyPart || 'Full Body', category: spec.category || 'Other', type, notes: 'Created by a changes file', custom: true, createdAt: Date.now() };
  created[k] = ex; return { ex, warn: `new exercise “${name}” (${EX_TYPES[type]})` };
}
function patchBuildExercises(list, u, created, logged, t0) {
  const out = [], warns = []; let n = 0;
  for (const spec of (Array.isArray(list) ? list : [])) {
    const r = patchResolveEx(spec, created); if (r.error) return { error: r.error }; if (r.warn) warns.push(r.warn);
    const ex = r.ex;
    const raw = Array.isArray(spec.sets) ? spec.sets : Array.from({ length: clamp(+spec.sets || 3, 1, 30) }, () => ({ reps: spec.reps, weight: spec.weight, time: spec.time }));
    const sets = raw.map(s => {
      const timed = ex.type === 'dur' || ex.type === 'dd';
      const set = { type: ['N', 'W', 'D', 'F'].includes(s.type) ? s.type : 'N', weight: ex.type === 'dd' ? patchNum(s.miles ?? s.weight) : patchToLbs(s.weight, u), reps: timed ? (s.time != null ? parseDur(s.time) : patchNum(s.reps ?? s.seconds)) : patchNum(s.reps) };
      if (logged) { set.rpe = patchNum(s.rpe); set.done = s.done !== false; set.doneAt = t0 + (n++) * 90000; set.pr = []; }
      return set;
    });
    const e = { exId: ex.id, notes: spec.notes || '', restSec: patchNum(spec.restSec ?? spec.rest) ?? S.settings.restDefault, ss: spec.ss || 0, sets };
    if (ROLES.includes(spec.role)) e.role = spec.role; else if (spec.role != null) warns.push(`role “${spec.role}” ignored`);
    if (spec.rx != null) { const rx = patchRx(spec.rx, u); if (rx) e.rx = rx; else warns.push(`rx for “${ex.name}” ignored (unknown scheme)`); }
    out.push(e);
  }
  return { exercises: out, warns };
}
// Phase 4A extras for routines: a prescription, blocks (by 1-based position) and kind. Bad values are dropped with a warning.
function patchRx(r, u) {
  if (!r || typeof r !== 'object' || !RX_SCHEMES[r.scheme || 'none']) return null;
  const n = (v, lo, hi) => { const k = patchNum(v); return k == null ? undefined : clamp(k, lo, hi); };
  const rx = { scheme: r.scheme || 'none', repMin: n(r.repMin, 1, 3600), repMax: n(r.repMax, 1, 3600), targetRpe: n(r.targetRpe, 1, 10), incr: r.incr != null ? patchToLbs(r.incr, u) : undefined, priority: [1, 2, 3].includes(+r.priority) ? +r.priority : undefined, lock: r.lock === true || undefined };
  if (rx.scheme === 'chain' || rx.scheme === 'timed') rx.chainId = typeof r.chainId === 'string' && CHAINS[r.chainId] ? r.chainId : undefined;
  if (rx.scheme === 'dup') rx.zones = Array.isArray(r.zones) ? r.zones.slice(0, 3).map((z, k) => ({ key: ['H', 'M', 'L'][k], sets: n(z.sets, 1, 10) ?? 3, repMin: n(z.repMin, 1, 30) ?? 5, repMax: n(z.repMax, 1, 30) ?? 8, pct: n(z.pct, 30, 100) ?? 75 })) : DUP_ZONES.map(z => ({ ...z }));
  return rxClean(rx);
}
function patchBlocks(list, exercises) {
  const blocks = [], warns = [], used = new Set();
  (Array.isArray(list) ? list : []).forEach((b, k) => {
    const pos = (Array.isArray(b && b.exercises) ? b.exercises : []).map(Number).filter(p => p >= 1 && p <= exercises.length && !used.has(p));
    if (!b || !BLOCK_KINDS[b.kind] || !pos.length) { warns.push(`block ${k + 1} skipped (needs a kind and exercise positions)`); return; }
    pos.forEach(p => used.add(p));
    blocks.push(normBlock({ ...b, id: newBlockId(), slotIds: pos.map(p => exercises[p - 1].slotId) }));
  });
  return { blocks, warns };
}
function patchFindRoutines(match) {
  if (!match) return [];
  const hidden = S.profile.hiddenEx || [];
  const pool = [...Object.values(S.templates), ...exampleTemplates().filter(t => !S.templates[t.id] && !hidden.includes(t.id))];
  const byId = pool.filter(t => t.id === match); if (byId.length) return byId;
  const q = String(match).trim().toLowerCase(); return pool.filter(t => (t.name || '').toLowerCase() === q);
}
function patchFindWorkouts(m) {
  if (!m) return [];
  if (typeof m === 'string') m = /^\d{4}-\d{2}-\d{2}$/.test(m) ? { date: m } : { id: m };
  if (m.id) return S.workouts[m.id] ? [S.workouts[m.id]] : [];
  let list = workoutsSorted();
  if (m.date) list = list.filter(w => dateKey(w.start) === m.date);
  if (m.name) { const q = m.name.toLowerCase(); const ex = list.filter(w => (w.name || '').toLowerCase() === q); list = ex.length ? ex : list.filter(w => (w.name || '').toLowerCase().includes(q)); }
  return list;
}
const patchCount = exs => exs.reduce((n, x) => n + x.sets.length, 0);
const patchWDesc = w => `“${w.name}” on ${fmtDate(w.start)}`;
function planPatch(obj) {
  const u = obj.unit || 'lbs', created = {}, items = [];
  const add = (desc, status, notes, run) => items.push({ desc, status, notes: notes || [], run });
  const one = (list, what) => list.length === 1 ? null : list.length ? `${list.length} ${what} match — be more specific` : `no ${what} found`;
  (Array.isArray(obj.ops) ? obj.ops : []).forEach((op, oi) => {
    const tag = `#${oi + 1}`;
    try {
      if (op.op === 'upsertRoutine') {
        const r = op.routine || {}; const found = patchFindRoutines(op.match || r.name);
        if (found.length > 1) return add(`${tag} Update routine “${op.match || r.name}”`, 'error', [one(found, 'routines')]);
        const b = patchBuildExercises(r.exercises, u, created, false); if (b.error) return add(`${tag} Routine “${r.name}”`, 'error', [b.error]);
        if (!b.exercises.length) return add(`${tag} Routine “${r.name || op.match}”`, 'error', ['no exercises listed']);
        const t = found[0];
        // slot ids: an exercise already in the routine keeps its slot (first unused match), new ones get fresh ids
        const pool = (t ? t.exercises || [] : []).filter(x => x.slotId).slice();
        b.exercises.forEach(x => { const k = pool.findIndex(y => y.exId === x.exId); x.slotId = k >= 0 ? pool.splice(k, 1)[0].slotId : newSlotId(); });
        const bl = patchBlocks(r.blocks, b.exercises); b.warns.push(...bl.warns);
        const cap = r.capMin != null ? patchNum(r.capMin) * 60 : r.capSec != null ? patchNum(r.capSec) : undefined;
        const kind = ['strength', 'conditioning', 'mobility'].includes(r.kind) ? r.kind : undefined; if (r.kind != null && !kind) b.warns.push(`kind “${r.kind}” ignored`);
        const extra = [bl.blocks.length ? `${bl.blocks.length} block${bl.blocks.length > 1 ? 's' : ''}` : '', cap > 0 ? `${Math.round(cap / 60)}-min cap` : '', kind && kind !== 'strength' ? kind : ''].filter(Boolean).join(', ');
        add(`${tag} ${t ? 'Update' : 'Create'} routine “${r.name || t.name}” · ${b.exercises.length} exercises, ${patchCount(b.exercises)} sets${r.daily ? ` · daily${r.remindAt ? `, reminder ${fmtClock(r.remindAt)}` : ''}` : ''}${extra ? ` · ${extra}` : ''}`, b.warns.length ? 'warn' : 'ok', b.warns, U => {
          const id = t ? t.id : uid(); U('templates', id);
          const prev = t || {}; const nt = { ...prev, id, name: r.name || prev.name || 'Routine', folder: r.folder ?? prev.folder ?? '', example: false, exercises: b.exercises, createdAt: prev.createdAt || Date.now(), updatedAt: Date.now(), ...(r.daily != null ? { daily: !!r.daily } : {}), ...(r.remindAt != null ? { remindAt: /^\d{2}:\d{2}$/.test(r.remindAt) ? r.remindAt : '' } : {}) };
          if (kind) nt.kind = kind;
          if (r.blocks !== undefined) { if (bl.blocks.length) nt.blocks = bl.blocks; else delete nt.blocks; }
          else if (nt.blocks) { const ids = new Set(nt.exercises.map(x => x.slotId)); nt.blocks = nt.blocks.map(x => ({ ...x, slotIds: x.slotIds.filter(s => ids.has(s)) })).filter(x => x.slotIds.length); if (!nt.blocks.length) delete nt.blocks; }
          (nt.blocks || []).forEach(x => syncBlockSets(normBlock(x), nt.exercises));
          if (cap !== undefined) { if (cap > 0) nt.capSec = Math.round(cap); else delete nt.capSec; }
          // the exercise list was replaced, so any earlier time fit is redone for the cap (or dropped without one)
          delete nt.auto; if (+nt.capSec > 0) { const f = fitRoutine(nt, nt.capSec, templatePace(id)); nt.auto = f.auto; }
          S.templates[id] = nt; save('templates', id);
        });
      } else if (op.op === 'deleteRoutine') {
        const found = patchFindRoutines(op.match); const err = one(found, 'routines');
        if (err) return add(`${tag} Delete routine “${op.match}”`, 'error', [err]);
        const t = found[0];
        add(`${tag} Delete routine “${t.name}”`, 'ok', t.example && !S.templates[t.id] ? ['built-in routine — it will be hidden'] : [], U => {
          if (S.templates[t.id]) { U('templates', t.id); delete S.templates[t.id]; dbWrite('templates', t.id, null); }
          if (t.example) { U('profile', 'main'); S.profile.hiddenEx = [...new Set([...(S.profile.hiddenEx || []), t.id])]; save('profile', 'main'); }
        });
      } else if (op.op === 'addWorkout') {
        const w0 = op.workout || {}; const start = patchWhen(w0.date, w0.time);
        if (!start) return add(`${tag} Log workout “${w0.name || '?'}”`, 'error', ['needs a date as YYYY-MM-DD']);
        const b = patchBuildExercises(w0.exercises, u, created, true, start); if (b.error) return add(`${tag} Log workout “${w0.name}”`, 'error', [b.error]);
        const dupe = patchFindWorkouts({ date: w0.date, name: w0.name }).filter(w => (w.name || '').toLowerCase() === (w0.name || '').toLowerCase());
        const notes = [...b.warns]; if (dupe.length) notes.push('a workout with this name already exists that day — this adds another');
        add(`${tag} Log workout “${w0.name || 'Workout'}” on ${fmtDate(start)} · ${b.exercises.length} exercises, ${patchCount(b.exercises)} sets`, notes.length ? 'warn' : 'ok', notes, U => {
          const w = { id: uid(), name: w0.name || 'Workout', templateId: null, start, end: start + (patchNum(w0.durationMin) || 55) * 60000, notes: w0.notes || '', exercises: b.exercises };
          if (['conditioning', 'mobility'].includes(w0.kind)) w.kind = w0.kind;
          U('workouts', w.id); recomputeWorkoutPRs(w); w.xp = xpFor(w).base; w.xpBonus = 0; S.workouts[w.id] = w; save('workouts', w.id);
        });
      } else if (op.op === 'editWorkout') {
        const found = patchFindWorkouts(op.match); const err = one(found, 'logged workouts');
        if (err) return add(`${tag} Edit workout ${JSON.stringify(op.match)}`, 'error', [err + (found.length > 1 ? ': ' + found.map(w => w.name).join(', ') : '')]);
        const w = found[0], st = op.set || {}, parts = [], notes = [];
        let newEx = null;
        if (op.exercises) { const b = patchBuildExercises(op.exercises, u, created, true, w.start); if (b.error) return add(`${tag} Edit ${patchWDesc(w)}`, 'error', [b.error]); newEx = b.exercises; notes.push(...b.warns); parts.push(`replace exercises (${newEx.length} exercises, ${patchCount(newEx)} sets)`); }
        const removals = [];
        for (const r of (op.removeSets || [])) {
          const res = patchResolveEx({ exercise: r.exercise, exId: r.exId }, {});
          const base = newEx || w.exercises;
          const hits = base.map((x, i) => ({ x, i })).filter(h => h.x.exId === res.ex?.id || exById(h.x.exId).name.toLowerCase() === String(r.exercise || '').toLowerCase());
          const h = hits[(+r.occurrence || 1) - 1];
          if (!h) return add(`${tag} Edit ${patchWDesc(w)}`, 'error', [`“${r.exercise}” isn't in that workout`]);
          const idx = [...new Set((r.sets || []).map(Number))].filter(n => n >= 1);
          const bad = idx.filter(n => n > h.x.sets.length);
          if (!idx.length || bad.length) return add(`${tag} Edit ${patchWDesc(w)}`, 'error', [`“${exById(h.x.exId).name}” has ${h.x.sets.length} sets — can't remove set ${bad.join(', ') || '(none listed)'}`]);
          removals.push({ i: h.i, idx }); parts.push(`remove set${idx.length > 1 ? 's' : ''} ${idx.join(', ')} of ${exById(h.x.exId).name}`);
        }
        if (st.name != null) parts.push(`rename to “${st.name}”`);
        if (st.notes != null) parts.push('update notes');
        if (st.date || st.time) parts.push(`move to ${st.date || dateKey(w.start)} ${st.time || ''}`.trim());
        if (st.durationMin != null) parts.push(`duration ${st.durationMin} min`);
        if (!parts.length) return add(`${tag} Edit ${patchWDesc(w)}`, 'error', ['nothing to change']);
        add(`${tag} Edit ${patchWDesc(w)}: ${parts.join('; ')}`, notes.length ? 'warn' : 'ok', notes, U => {
          U('workouts', w.id);
          if (newEx) w.exercises = newEx;
          removals.sort((a, b) => b.i - a.i).forEach(({ i, idx }) => { const x = w.exercises[i]; idx.sort((a, b) => b - a).forEach(n => x.sets.splice(n - 1, 1)); if (!x.sets.length) w.exercises.splice(i, 1); });
          if (st.name != null) w.name = String(st.name);
          if (st.notes != null) w.notes = String(st.notes);
          const dur = st.durationMin != null ? patchNum(st.durationMin) * 60000 : (w.end - w.start);
          if (st.date || st.time) { const ns = patchWhen(st.date || dateKey(w.start), st.time || `${String(new Date(w.start).getHours()).padStart(2, '0')}:${String(new Date(w.start).getMinutes()).padStart(2, '0')}`); if (ns) { const shift = ns - w.start; w.start = ns; w.exercises.forEach(x => x.sets.forEach(s => { if (s.doneAt) s.doneAt += shift; })); } }
          w.end = w.start + dur;
          recomputeWorkoutPRs(w); w.xp = xpFor(w).base + (w.xpBonus || 0); save('workouts', w.id);
        });
      } else if (op.op === 'deleteWorkout') {
        const found = patchFindWorkouts(op.match); const err = one(found, 'logged workouts');
        if (err) return add(`${tag} Delete workout ${JSON.stringify(op.match)}`, 'error', [err]);
        const w = found[0];
        add(`${tag} Delete workout ${patchWDesc(w)}`, 'ok', [], U => { U('workouts', w.id); delete S.workouts[w.id]; dbWrite('workouts', w.id, null); });
      } else add(`${tag} Unknown op “${op.op}”`, 'error', ['skipped']);
    } catch (e) { add(`${tag} ${op.op || 'op'}`, 'error', ['could not read: ' + e.message]); }
  });
  return { items, created: Object.values(created), note: obj.note || '' };
}
function isPatchJSON(text) { try { const o = JSON.parse(text); return o && o.type === 'patch' && Array.isArray(o.ops) ? o : null; } catch (e) { return null; } }
A.patchSheet = () => {
  sheet(`<h2>Apply changes</h2><p class="small muted" style="margin:0">Paste a changes file from Claude, or choose it. Only what it names is touched — everything else stays as it is. You'll see a preview first.</p>
  <input type="file" accept="application/json,.json,.txt,text/plain" id="pt_file" class="f">
  <textarea class="f" id="pt_json" style="min-height:140px;font-family:monospace;font-size:11px" placeholder='{"app":"IronLog","type":"patch","ops":[ ... ]}'></textarea>
  <button class="btn primary block" onclick="A.previewPatch()">Preview changes</button>
  <button class="btn ghost block" onclick="A.claudeContext()">Copy context for Claude</button>`);
  $('#pt_file').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { $('#pt_json').value = r.result; }; r.readAsText(f); };
};
A.previewPatch = (objIn) => {
  const obj = objIn || isPatchJSON(($('#pt_json') || {}).value || '');
  if (!obj) { toast('That isn’t an IronLog changes file'); return; }
  const plan = planPatch(obj); UI.patchPlan = plan; closeLayer();
  const good = plan.items.filter(i => i.status !== 'error').length;
  const icon = s => s === 'ok' ? '<span style="color:var(--good,#2f9e44)">✓</span>' : s === 'warn' ? '<span style="color:var(--warn,#e8590c)">⚠</span>' : '<span style="color:#C92A2A">✕</span>';
  sheet(`<h2>Preview changes</h2>${plan.note ? `<p class="small muted" style="margin:0">${esc(plan.note)}</p>` : ''}
    <div class="stack" style="gap:8px;max-height:52vh;overflow:auto">${plan.items.map(i => `<div class="card" style="padding:10px 12px"><div style="display:flex;gap:8px"><span>${icon(i.status)}</span><div style="flex:1;min-width:0"><div>${esc(i.desc)}</div>${i.notes.map(n => `<div class="small muted">${esc(n)}</div>`).join('')}${i.status === 'error' ? '<div class="small muted">Will be skipped.</div>' : ''}</div></div></div>`).join('') || '<div class="small muted">No changes found in that file.</div>'}</div>
    <div class="row" style="gap:10px"><button class="btn ghost block" onclick="A.closeLayer()">Cancel</button><button class="btn primary block" ${good ? '' : 'disabled'} onclick="A.applyPatch()">Apply ${good} change${good === 1 ? '' : 's'}</button></div>`);
};
A.applyPatch = () => {
  const plan = UI.patchPlan; if (!plan) return;
  const undo = [];
  const U = (coll, id) => { const k = coll + '/' + id; if (undo.some(x => x.k === k)) return; const v = coll === 'profile' ? S.profile : S[coll][id]; undo.push({ k, coll, id, prev: v == null ? null : JSON.parse(JSON.stringify(v)) }); };
  plan.created.forEach(ex => { U('exercises', ex.id); S.exercises[ex.id] = ex; save('exercises', ex.id); });
  let n = 0, failed = [];
  plan.items.forEach(i => { if (i.status === 'error' || !i.run) return; try { i.run(U); n++; } catch (e) { failed.push(i.desc + ': ' + e.message); reportErr(e, 'apply changes'); } });
  runMigrate('patch');
  UI.patchUndo = undo; UI.patchPlan = null; closeLayer(); checkGoals(); checkAchievements(); render();
  sheet(`<h2>${n} change${n === 1 ? '' : 's'} applied</h2>${failed.length ? `<div class="small muted">${failed.map(esc).join('<br>')}</div>` : ''}<p class="small muted" style="margin:0">Changed your mind? Undo works until you close the app.</p>
    <div class="row" style="gap:10px"><button class="btn ghost block" onclick="A.undoPatch()">Undo</button><button class="btn primary block" onclick="A.closeLayer()">Done</button></div>`);
};
A.undoPatch = () => {
  const undo = UI.patchUndo; if (!undo) return;
  undo.slice().reverse().forEach(({ coll, id, prev }) => {
    if (coll === 'profile') { S.profile = prev; save('profile', 'main'); return; }
    if (prev == null) { delete S[coll][id]; dbWrite(coll, id, null); } else { S[coll][id] = prev; save(coll, id); }
  });
  UI.patchUndo = null; closeLayer(); render(); toast('Changes undone');
};
A.claudeContext = () => {
  const hidden = S.profile.hiddenEx || [];
  const rts = [...Object.values(S.templates), ...exampleTemplates().filter(t => !S.templates[t.id] && !hidden.includes(t.id))];
  const exLine = x => { const ex = exById(x.exId); return `${ex.name}: ${x.sets.map(s => setDisp(s, ex) + (s.type !== 'N' ? ` [${s.type}]` : '')).join(', ')}`; };
  const since = Date.now() - 21 * DAY;
  const recent = workoutsSorted().filter(w => w.start >= since);
  const usedNames = new Set(); rts.forEach(t => t.exercises.forEach(x => usedNames.add(exById(x.exId).name))); recent.forEach(w => w.exercises.forEach(x => usedNames.add(exById(x.exId).name)));
  const txt = `${PATCH_GUIDE}

Units: ${unit()}. Today: ${dateKey(Date.now())}.

ROUTINES
${rts.map(t => `- ${t.name}${t.folder ? ` (folder: ${t.folder})` : ''}\n${t.exercises.map(x => '    ' + exLine(x)).join('\n')}`).join('\n')}

LOGGED WORKOUTS (last 21 days)
${recent.map(w => `- ${dateKey(w.start)} ${fmtTime(w.start)} “${w.name}”\n${w.exercises.map(x => '    ' + exLine(x)).join('\n')}`).join('\n') || '(none)'}

EXERCISE NAMES IN USE
${[...usedNames].sort().join(' · ')}`;
  closeLayer();
  sheet(`<h2>Context for Claude</h2><p class="small muted" style="margin:0">Paste this into Claude along with what you want changed. It describes the format and your current routines and recent workouts.</p>
    <textarea class="f" readonly id="cc_txt" style="min-height:220px;font-family:monospace;font-size:11px">${esc(txt)}</textarea>
    <button class="btn primary block" id="cc_copy">Copy</button>`);
  $('#cc_copy').onclick = async () => { const t = $('#cc_txt'); try { await navigator.clipboard.writeText(t.value); toast('Copied'); } catch (e) { t.focus(); t.select(); try { document.execCommand('copy'); toast('Copied'); } catch (e2) { toast('Select the text and copy it'); } } };
};

A.resetAll = async () => {
  if (!(await confirmDlg('Erase everything?', 'All workouts, routines, goals, measurements and XP will be deleted. Export first if you want a backup.', 'Erase all', true))) return;
  MAP_COLLS.forEach(c => Object.keys(S[c]).forEach(id => dbWrite(c, id, null)));
  S.exercises = {}; S.templates = {}; S.workouts = {}; S.goals = {}; S.measurements = { entries: [] }; S.profile = { achievements: {}, folders: [], schemaVersion: SCHEMA_VERSION }; S.active = null; S.settings = mergeSettings({});
  Object.assign(S, emptyExt()); derivedReset();
  save('settings', 'main'); save('profile', 'main'); save('measurements', 'main'); save('active', 'main'); save('progression', 'main'); save('audit', 'main');
  try { localStorage.removeItem(LS_KEY); localStorage.removeItem(LS_EXT_KEY); } catch (e) { }
  applyTheme(); toast('All data erased'); UI.stack = []; go('home', {}, false);
};

