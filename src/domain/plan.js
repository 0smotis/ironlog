/* ---------- the plan: what a routine prescribed, frozen on the workout when it starts ---------- */
// w.exercises keeps its v1 meaning (what was done). w.plan is written once when the workout starts and never edited,
// so completion, missed reps and "ran out of time" can still be worked out after Finish drops the undone sets.
// Every planned exercise has a slotId (also kept on the routine and on the workout exercise); every set that came
// from the plan carries p = its index in that slot's planned sets. Sets added during the session have no p.
function newSlotId() { return 's' + uid(); }
// Gives each exercise without a slotId a new one. Returns how many it added.
function ensureSlots(exs) { let n = 0; (exs || []).forEach(x => { if (x && !x.slotId) { x.slotId = newSlotId(); n++; } }); return n; }

// Session kind (MASTER_PLAN §3.1). Workouts without one are strength sessions, which is all v1 history.
function workoutKind(w) { return (w && w.kind) || 'strength'; }
// Mobility sessions don't count toward the weekly target, tonnage or sets-by-muscle.
function countsAsTraining(w) { return workoutKind(w) !== 'mobility'; }

// Prescription copied from routine exercises that already have slot ids.
function planFrom(exs) {
  return {
    exercises: exs.map(x => {
      const e = { slotId: x.slotId, exId: x.exId };
      if (x.role) e.role = x.role;
      if (x.rx) e.rx = JSON.parse(JSON.stringify(x.rx));
      e.restSec = x.restSec ?? S.settings.restDefault; e.ss = x.ss || 0;
      e.sets = (x.sets || []).map(s => ({ type: s.type || 'N', weight: s.weight ?? null, reps: s.reps ?? null }));
      return e;
    })
  };
}

// A new workout from a routine (or an empty one when t is null). Writes the frozen plan and each set's p.
// The routine is composed with its time fit first (domain/timefit.js), so the plan is what was actually prescribed;
// its kind, blocks and time cap come along (Phase 4A).
function newWorkoutFromTemplate(t) {
  // A saved routine keeps its slot ids (the caller saves it); example routines and repeats get fresh ones for this workout.
  if (t && t.id && S.templates[t.id] === t) ensureSlots(t.exercises);
  const src = t ? composeRoutine(t).exercises : [];
  const slots = src.map(x => x.slotId || newSlotId()), idMap = {};
  src.forEach((x, i) => { if (x.slotId) idMap[x.slotId] = slots[i]; });
  const w = { id: uid(), name: t ? t.name : 'Workout', templateId: t ? t.id : null, daily: !!(t && t.daily), start: Date.now(), end: null, notes: '', exercises: src.map((x, i) => { const e = { exId: x.exId, notes: x.notes || '', restSec: x.restSec ?? S.settings.restDefault, ss: x.ss || 0, sets: x.sets.map((s, p) => ({ type: s.type || 'N', weight: s.weight ?? null, reps: s.reps ?? null, rpe: null, done: false, pr: [], p })), slotId: slots[i] }; if (x.role) e.role = x.role; return e; }) };
  if (t && t.kind) w.kind = t.kind;
  const blocks = t && t.blocks && t.blocks.length ? blocksForWorkout(t.blocks, idMap) : [];
  if (blocks.length) w.blocks = blocks;
  if (src.length) {
    w.plan = planFrom(src.map((x, i) => ({ ...x, slotId: slots[i] }))); // frozen prescription (MASTER_PLAN §3.1)
    if (blocks.length) w.plan.blocks = JSON.parse(JSON.stringify(blocks));
    if (+t.capSec > 0) w.plan.capSec = +t.capSec;
    w.plan.estSec = Math.round(tfEstimate(w.plan.exercises, blocks).sec * templatePace(t.id));
  }
  return w;
}

// Working sets are the ones auto-regulation and completion look at: warm-ups (W) and drop sets (D) are left out.
function isWorkingSet(s) { return !!s && s.type !== 'W' && s.type !== 'D'; }

// Share of the planned working sets that were completed, 0..1 (null when the workout has no plan or plans no working sets).
// Sets are matched to the plan by slotId + p, so replacing, moving or supersetting an exercise doesn't change the answer;
// extra sets and added exercises don't count, and a removed exercise counts as not done.
function completionOf(w) {
  if (!w || !w.plan || !Array.isArray(w.plan.exercises)) return null;
  const want = new Map(); let total = 0;
  w.plan.exercises.forEach(px => {
    const idx = new Set(); (px.sets || []).forEach((s, i) => { if (isWorkingSet(s)) idx.add(i); });
    if (px.slotId) want.set(px.slotId, idx); total += idx.size;
  });
  if (!total) return null;
  const hit = new Set();
  (w.exercises || []).forEach(x => {
    const idx = want.get(x.slotId); if (!idx) return;
    (x.sets || []).forEach(s => { if (s.done && s.p != null && idx.has(s.p)) hit.add(x.slotId + ':' + s.p); });
  });
  return hit.size / total;
}

// On Finish: store completion and a provisional status (the Phase 5 check-in can refine it to 'cutShort').
function finishPlanFields(w) {
  const c = completionOf(w); if (c == null) return;
  w.completion = Math.round(c * 1000) / 1000;
  if (w.status !== 'cutShort') w.status = c >= 1 ? 'completed' : 'partial';
}
