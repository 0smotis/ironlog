/* ---------- schedule: which routine is planned for which day (MASTER_PLAN §3.8, AD-10) ---------- */
// One schedule model, programs/{id}, at most one active. Phase 2 writes it from "Plan my week" (source 'manual');
// the Phase 4 generator writes the same shape. Past days always show what was logged; the plan is projected onto
// today and later only. Weekday mode: a missed day stays missed and nothing moves. Rotation mode: the cursor only
// advances when a program workout finishes, so a missed day just slides to the next training day.

// 'YYYY-MM-DD' → a Date at local noon (noon keeps day arithmetic safe across daylight-saving changes)
function keyToDate(k) { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1, 12); }
function addDays(k, n) { const d = keyToDate(k); d.setDate(d.getDate() + n); return dateKey(d.getTime()); }
function keyDow(k) { return keyToDate(k).getDay(); }

let _exampleIndex = null;
// A saved routine, or a built-in example routine by its id (examples are not stored, so the schedule can name them too).
function routineById(id) {
  if (!id) return null;
  if (S.templates[id]) return S.templates[id];
  if (!_exampleIndex) { _exampleIndex = {}; exampleTemplates().forEach(t => { _exampleIndex[t.id] = t; }); }
  return _exampleIndex[id] || null;
}
// Minutes a routine is expected to take: the time-fit estimator with its fit and the lifter's pace (domain/timefit.js).
function routineMinutes(t) { return t ? Math.max(1, Math.round(routineEstSec(t) / 60)) : 0; }

function activeProgram() {
  const ps = Object.values(S.programs || {}).filter(p => p && p.active && p.schedule);
  return ps.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
}
function scheduleTemplateIds(sc) {
  if (!sc) return [];
  if (sc.mode === 'weekday') return Object.values(sc.map || {}).filter(Boolean);
  return (sc.order || []).filter(Boolean);
}
// Workouts that count as a training session for the plan: not daily routines, not mobility.
function isTrainingSession(w) { return !!w && !w.daily && countsAsTraining(w); }

// Rotation: the routine each training day gets, from today on. Days with an override don't take a turn,
// except an override that names the routine whose turn it is (a moved session).
function rotationProjection(p, todayKey, toKey) {
  const sc = p.schedule, order = (sc.order || []).filter(Boolean), days = sc.days || [], out = {};
  if (!order.length || !days.length) return out;
  const ov = p.overrides || {};
  const cur = ((Math.floor(+sc.cursor) || 0) % order.length + order.length) % order.length;
  const doneToday = (dayMap()[todayKey] || []).some(w => isTrainingSession(w) && order.includes(w.templateId));
  let n = 0;
  for (let k = todayKey, guard = 0; k <= toKey && guard < 800; k = addDays(k, 1), guard++) {
    if (p.startDate && k < p.startDate) continue;
    const o = ov[k];
    if (o && o.skip) continue;
    if (o && o.templateId) { if (o.templateId === order[(cur + n) % order.length]) n++; continue; }
    if (!days.includes(keyDow(k))) continue;
    if (k === todayKey && doneToday) continue;
    out[k] = order[(cur + n++) % order.length];
  }
  return out;
}

// Day info for every day from fromKey to toKey (inclusive):
// { key, dow, past, today, workouts (finished, newest first), kinds, state, plannedId, missing, skipped, override }
// state: 'done' (something was logged) · 'scheduled' (today or later, a routine is planned) · 'missed' (a past
// planned day with no training session) · 'rest' (a plan is active and nothing is planned) · 'none' (no plan).
function scheduleRange(fromKey, toKey, todayKey = dateKey(Date.now())) {
  const p = activeProgram(), dm = dayMap(), out = {};
  const ov = (p && p.overrides) || {};
  const rot = p && p.schedule.mode === 'rotation' && toKey >= todayKey ? rotationProjection(p, todayKey, toKey) : {};
  for (let k = fromKey, guard = 0; k <= toKey && guard < 800; k = addDays(k, 1), guard++) {
    const ws = dm[k] || [], dow = keyDow(k);
    const info = { key: k, dow, past: k < todayKey, today: k === todayKey, workouts: ws, kinds: [...new Set(ws.map(workoutKind))], state: 'none', plannedId: null, missing: false, skipped: false, override: !!ov[k] };
    let planned = null;
    if (p && (!p.startDate || k >= p.startDate)) {
      const o = ov[k];
      if (o && o.skip) info.skipped = true;
      else if (o && o.templateId) planned = o.templateId;
      else if (p.schedule.mode === 'weekday') planned = (p.schedule.map || {})[dow] || null;
      else if (k >= todayKey) planned = rot[k] || null;
      else if ((p.schedule.days || []).includes(dow) && (p.schedule.order || []).length) planned = '*'; // a past rotation day: some routine was due
    }
    if (planned && planned !== '*') { info.plannedId = planned; info.missing = !routineById(planned); }
    if (ws.length) info.state = 'done';
    else if (planned) info.state = info.past ? 'missed' : 'scheduled';
    else info.state = p && (!p.startDate || k >= p.startDate) ? 'rest' : 'none';
    // a past day where only a daily routine or mobility was logged still counts as missed training
    if (info.past && planned && ws.length && !ws.some(isTrainingSession)) info.missedTraining = true;
    out[k] = info;
  }
  return out;
}

// Today's training focus for the Daily Goals card.
// { state: 'noplan' | 'scheduled' | 'done' | 'rest', templateId, missing, skipped, workout }
function todayFocus(k = dateKey(Date.now())) {
  const p = activeProgram(); if (!p) return { state: 'noplan' };
  const info = scheduleRange(k, k, k)[k];
  const trained = info.workouts.filter(isTrainingSession);
  let planned = info.plannedId;
  if (!planned && trained.length && p.schedule.mode === 'rotation') { const w = trained.find(x => (p.schedule.order || []).includes(x.templateId)); if (w) planned = w.templateId; }
  if (trained.length) { // the planned routine, or any training session if the routine was swapped
    const w = trained.find(x => x.templateId === planned) || trained[0];
    return { state: 'done', templateId: planned || w.templateId || null, workout: w, missing: false };
  }
  if (!planned) return { state: 'rest', skipped: info.skipped };
  return { state: 'scheduled', templateId: planned, missing: info.missing };
}

// The next planned session after today (for the calendar footer).
function nextPlanned(todayKey = dateKey(Date.now()), horizon = 14) {
  const r = scheduleRange(addDays(todayKey, 1), addDays(todayKey, horizon), todayKey);
  return Object.values(r).find(d => d.state === 'scheduled') || null;
}

/* ---- writing the plan (each returns the program ids to save) ---- */
// Creates or updates the manual program from "Plan my week". Starts today, so changing the plan never turns
// earlier days into misses. Any other active program is paused (never deleted).
function upsertManualProgram(schedule, now = Date.now()) {
  const today = dateKey(now), ids = [];
  const all = Object.values(S.programs || {});
  let p = all.find(x => x && x.source === 'manual' && x.active) || all.find(x => x && x.source === 'manual') || null;
  all.forEach(x => { if (x && x.active && x !== p) { x.active = false; x.updatedAt = now; ids.push(x.id); } });
  if (!p) p = { id: 'p' + uid(), name: 'My week', source: 'manual', modality: 'custom', overrides: {}, createdAt: now };
  const sc = schedule.mode === 'weekday'
    ? { mode: 'weekday', map: Object.fromEntries(Object.entries(schedule.map || {}).filter(([d, id]) => id && +d >= 0 && +d <= 6)) }
    : { mode: 'rotation', days: [...new Set((schedule.days || []).map(Number).filter(d => d >= 0 && d <= 6))].sort(), order: (schedule.order || []).filter(Boolean), cursor: 0 };
  if (sc.mode === 'rotation' && sc.order.length) sc.cursor = clamp(Math.floor(+schedule.cursor) || 0, 0, sc.order.length - 1);
  p.schedule = sc; p.templateIds = [...new Set(scheduleTemplateIds(sc))];
  p.overrides = Object.fromEntries(Object.entries(p.overrides || {}).filter(([k]) => k >= today));
  p.startDate = today; p.active = true; p.updatedAt = now;
  S.programs[p.id] = p; ids.push(p.id);
  return ids;
}
function stopProgram(id, now = Date.now()) { const p = S.programs[id]; if (!p) return []; p.active = false; p.updatedAt = now; return [id]; }
function setDayOverride(k, o, now = Date.now()) {
  const p = activeProgram(); if (!p) return [];
  p.overrides = p.overrides || {};
  if (o) p.overrides[k] = o; else delete p.overrides[k];
  if (o && o.templateId && !p.templateIds.includes(o.templateId)) p.templateIds = p.templateIds.concat(o.templateId);
  p.updatedAt = now; return [p.id];
}
// Moves the session planned on fromKey to toKey (the old day becomes a rest day).
function moveSession(fromKey, toKey, todayKey = dateKey(Date.now())) {
  const info = scheduleRange(fromKey, fromKey, todayKey)[fromKey];
  if (!info.plannedId || fromKey === toKey) return [];
  const id = info.plannedId;
  setDayOverride(fromKey, { skip: true });
  return setDayOverride(toKey, { templateId: id });
}

// On Finish: tag the workout with the active program and, in rotation mode, move the cursor past this routine.
// Returns the program id to save, or null.
function programOnFinish(w) {
  const p = activeProgram(); if (!p || !w || !w.templateId || !isTrainingSession(w)) return null;
  if (!(p.templateIds || []).includes(w.templateId)) return null;
  w.programId = p.id;
  if (p.schedule.mode !== 'rotation') return null;
  const order = p.schedule.order || []; if (!order.length) return null;
  const cur = ((Math.floor(+p.schedule.cursor) || 0) % order.length + order.length) % order.length;
  let at = -1;
  for (let i = 0; i < order.length; i++) { const j = (cur + i) % order.length; if (order[j] === w.templateId) { at = j; break; } }
  if (at < 0) return null;
  p.schedule.cursor = (at + 1) % order.length; p.updatedAt = Date.now();
  return p.id;
}
