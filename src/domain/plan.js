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
      // Phase 5B (domain/autoreg.js): the routine slot's own signature, the routine's lift when a chain step replaced
      // it, the undulating day, and what auto-regulation changed for this session
      if (x.tsig) e.tsig = x.tsig; if (x.base) e.base = x.base; if (x.zone) e.zone = x.zone; if (x.adj) e.adj = x.adj;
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
  // routine ⊕ time fit ⊕ lift state: what auto-regulation prescribes for today (the routine itself is never edited)
  const comp = t ? arCompose(composeRoutine(t).exercises, t) : { exercises: [], blocks: [] }, src = comp.exercises;
  const slots = src.map(x => x.slotId || newSlotId()), idMap = {};
  src.forEach((x, i) => { if (x.slotId) idMap[x.slotId] = slots[i]; });
  const w = { id: uid(), name: t ? t.name : 'Workout', templateId: t ? t.id : null, daily: !!(t && t.daily), start: Date.now(), end: null, notes: '', exercises: src.map((x, i) => { const e = { exId: x.exId, notes: x.notes || '', restSec: x.restSec ?? S.settings.restDefault, ss: x.ss || 0, sets: x.sets.map((s, p) => ({ type: s.type || 'N', weight: s.weight ?? null, reps: s.reps ?? null, rpe: null, done: false, pr: [], p })), slotId: slots[i] }; if (x.role) e.role = x.role; return e; }) };
  if (t && t.kind) w.kind = t.kind;
  const blocks = comp.blocks && comp.blocks.length ? blocksForWorkout(comp.blocks, idMap) : [];
  if (blocks.length) w.blocks = blocks;
  if (src.length) {
    w.plan = planFrom(src.map((x, i) => ({ ...x, slotId: slots[i] }))); // frozen prescription (MASTER_PLAN §3.1)
    if (blocks.length) w.plan.blocks = JSON.parse(JSON.stringify(blocks));
    if (+t.capSec > 0) w.plan.capSec = +t.capSec;
    if (comp.deload) w.plan.deload = true;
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

/* ---------- left undone: what was on the list at Finish but never ticked ---------- */
// Finish keeps only done sets in w.exercises (its v1 meaning, which stats, PRs and records rely on). What it drops is
// remembered beside them so History can show it greyed out:
//   x.undone = [{ type, weight, reps, at }]   sets left undone in an exercise that has done sets; at = how many of the
//                                             exercise's done sets come before it
//   w.undone = [{ exId, at, sets: [{ type, weight, reps }] }]   exercises with no done set; at = how many of the
//                                             workout's kept exercises come before it
// Both are optional and nothing else reads them, so workouts saved before this simply have none. Saving an edited
// workout keeps what was already recorded and adds whatever is unticked now.
function undoneSet(s) { return { type: s.type || 'N', weight: s.weight ?? null, reps: s.reps ?? null }; }
function dropUndone(w) {
  // walks a list in its listed order, with the undone entries already recorded slotted back in where they were
  const walk = (items, old, each) => { const o = (Array.isArray(old) ? old : []).slice().sort((a, b) => a.at - b.at); let k = 0; items.forEach((it, i) => { while (k < o.length && o[k].at <= i) each(o[k++], true); each(it, false); }); while (k < o.length) each(o[k++], true); };
  const kept = [], gone = [];
  walk(w.exercises, w.undone, (x, old) => {
    if (old) { gone.push({ ...x, at: kept.length }); return; }
    const done = [], und = [];
    walk(x.sets || [], x.undone, (s, was) => { if (!was && s.done) done.push(s); else und.push({ ...undoneSet(s), at: done.length }); });
    if (!done.length) { if (und.length) gone.push({ exId: x.exId, at: kept.length, sets: und.map(undoneSet) }); return; }
    x.sets = done; if (und.length) x.undone = und; else delete x.undone;
    kept.push(x);
  });
  w.exercises = kept;
  if (gone.length) w.undone = gone; else delete w.undone;
  return w;
}
// An exercise's sets in the order they were listed, done and undone together: [{ s, undone }]
function setsWithUndone(x) {
  const done = x.sets || [], und = (Array.isArray(x.undone) ? x.undone : []).slice().sort((a, b) => a.at - b.at), out = []; let k = 0;
  for (let i = 0; i <= done.length; i++) {
    while (k < und.length && (und[k].at <= i || i === done.length)) out.push({ s: und[k++], undone: true });
    if (i < done.length) out.push({ s: done[i], undone: false });
  }
  return out;
}
// A workout's exercises in the order they were listed: [{ x, undone }] (an undone x is { exId, sets } with no done set)
function exercisesWithUndone(w) {
  const xs = w.exercises || [], und = (Array.isArray(w.undone) ? w.undone : []).slice().sort((a, b) => a.at - b.at), out = []; let k = 0;
  for (let i = 0; i <= xs.length; i++) {
    while (k < und.length && (und[k].at <= i || i === xs.length)) out.push({ x: und[k++], undone: true });
    if (i < xs.length) out.push({ x: xs[i], undone: false });
  }
  return out;
}

// On Finish, and when an edited workout is saved: store completion, the status and the session review.
// The review (domain/review.js) compares the workout with its plan and keeps the answers already given; status is
// 'cutShort' once the review knows why the session stopped early, otherwise 'completed' or 'partial'.
function finishPlanFields(w) {
  const c = completionOf(w); if (c == null) return;
  w.completion = Math.round(c * 1000) / 1000;
  w.status = c >= 1 ? 'completed' : 'partial';
  reviewRefresh(w);
}
