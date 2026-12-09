/* ---------- session time: estimator, fit ladder, restore (MASTER_PLAN §4.1, Phase 4A) ---------- */
// The estimate for a session is Σ over slots of sets × (work + rest), plus a transition before each exercise,
// times the lifter's own pace for that routine. A routine with a time cap (Routine.capSec) is fitted to it with the
// ladder F1–F5; every step is recorded in Routine.auto and applied on top of the routine when a workout starts
// (composeRoutine). The routine's own sets are never edited (AD-4), so "Reset fit" or a restore gives them back.
//
// Routine.auto = { budgetSec, pace, estSec, rest: { [slotId]: sec }, trim: { [slotId]: -n }, drop: [slotId],
//                  pairs: [[slotIdA, slotIdB]], steps: [Step], spare: 0..2, rev, at, sig, cannotFit? }
//   Step = { f: 'F1', slotId, from, to } | { f: 'F2', a, b } | { f: 'F3', slotId } | { f: 'F4', slotId }
// `steps` keeps the order the ladder took (a restore undoes the most recent one); rest/trim/drop/pairs are rebuilt
// from it. `sig` fingerprints the routine and budget the fit was made for, so the editor knows when to refit.

// Thresholds, under stable keys; progression.overrides can replace any of them (MASTER_PLAN §3.7).
const EST_RULES = {
  'est.repSec': 3, 'est.setup': 15, 'est.workMin': 20, 'est.workMax': 75, 'est.transition': 45, 'est.mainSetup': 120,
  'est.timedDefault': 30, 'est.distanceDefault': 600, 'est.repsDefault': 8,
  'fit.paceMin': 0.8, 'fit.paceMax': 1.4, 'fit.paceRuns': 5, 'fit.restAccessory': 60, 'fit.restIsolation': 45,
  'fit.mainRest': 120, 'fit.mainRestHeavy': 150, 'fit.minSets': 2, 'fit.spareShare': 0.1, 'fit.spareRuns': 2,
};
function tfRule(k) { const o = S.progression && S.progression.overrides, v = o && o[k]; return typeof v === 'number' && isFinite(v) ? v : EST_RULES[k]; }

/* ---- roles ---- */
const ROLES = ['main', 'secondary', 'accessory', 'skill', 'prep', 'mobility', 'conditioning'];
const ROLE_LABEL = { main: 'Main', secondary: 'Secondary', accessory: 'Accessory', skill: 'Skill', prep: 'Warm-up', mobility: 'Mobility', conditioning: 'Conditioning' };
const ROLE_PRIORITY = { main: 1, secondary: 2, skill: 2, conditioning: 2, accessory: 3, prep: 3, mobility: 3 };
// Roles for every slot: the slot's own role, else one inferred from the exercise. Barbell compounds are main lifts
// (or, in a routine with none, the first compound); other compounds are secondary; skills, mobility drills and
// cardio get their own roles; everything else is accessory. Slots inside a block are conditioning.
function slotRoles(exs, blocks) {
  exs = exs || []; const metas = exs.map(x => exMeta(x.exId));
  const lifting = i => !['mobility'].includes(metas[i].pattern);
  const firstLift = exs.findIndex((x, i) => lifting(i));
  const isCompound = i => metas[i].compound && exById(exs[i].exId).type !== 'dur';
  const anyBarbell = exs.some((x, i) => isCompound(i) && metas[i].load === 'barbell' && !blockOf(x.slotId, blocks));
  let firstCompound = -1;
  return exs.map((x, i) => {
    if (x.role && ROLES.includes(x.role)) return x.role;
    if (blockOf(x.slotId, blocks)) return 'conditioning';
    const m = metas[i], ex = exById(x.exId);
    if (m.pattern === 'mobility') return firstLift < 0 || i < firstLift ? 'prep' : 'mobility';
    if (m.pattern === 'cardio') return 'conditioning';
    if (ex.bodyPart === 'Skills') return 'skill';
    if (isCompound(i)) {
      if (anyBarbell) return m.load === 'barbell' ? 'main' : 'secondary';
      if (firstCompound < 0) { firstCompound = i; return 'main'; }
      return 'secondary';
    }
    return 'accessory';
  });
}
function slotPriority(x, role) { const p = x && x.rx && +x.rx.priority; return p >= 1 && p <= 3 ? p : ROLE_PRIORITY[role] || 3; }
function slotLocked(x) { return !!(x && x.rx && x.rx.lock); }

/* ---- the estimator ---- */
function tfPerSide(x) { const m = exMeta(x.exId); return !!m.unilateral && !m.mob; }
// Seconds of work in one set: reps × 3 s + 15 s setup, clamped 20–75 s; timed sets take their time (× 2 if each side).
function tfSetWork(s, x) {
  const ex = exById(x.exId);
  if (ex.type === 'dur' || ex.type === 'dd') {
    const sec = +s.reps > 0 ? +s.reps : ex.type === 'dd' ? tfRule('est.distanceDefault') : tfRule('est.timedDefault');
    return sec * (ex.type === 'dur' && tfPerSide(x) ? 2 : 1);
  }
  let reps = +s.reps;
  if (!(reps > 0)) { const rx = x.rx; reps = rx && +rx.repMin > 0 ? (+rx.repMax > 0 ? (+rx.repMin + +rx.repMax) / 2 : +rx.repMin) : tfRule('est.repsDefault'); }
  return clamp(reps * tfRule('est.repSec') + tfRule('est.setup'), tfRule('est.workMin'), tfRule('est.workMax'));
}
function tfRest(x) { const r = x.restSec ?? S.settings.restDefault; return Math.max(0, +r || 0); }
// Transition before a slot: 45 s, or 120 s before a barbell main lift that has no warm-up sets (loading the bar).
function tfTransition(x, role, first) {
  const m = exMeta(x.exId), heavy = role === 'main' && m.load === 'barbell' && !(x.sets || []).some(s => s.type === 'W');
  return heavy ? tfRule('est.mainSetup') : first ? 0 : tfRule('est.transition');
}
// Estimate (seconds, before pace) of a list of routine or workout exercises. Superset groups (adjacent slots with
// the same ss) count rest once per round; blocks count as one item (domain/blocks.js).
// Returns { sec, items: [{ slotIds, sec, kind: 'slot'|'group'|'block' }] }
function tfEstimate(exs, blocks) {
  exs = exs || []; blocks = (blocks || []).map(normBlock);
  const roles = slotRoles(exs, blocks), items = [], seen = new Set(); let total = 0;
  for (let i = 0; i < exs.length; i++) {
    const x = exs[i], b = blockOf(x.slotId, blocks), first = !items.length;
    if (b) {
      if (seen.has(b.id)) continue; seen.add(b.id);
      const sec = blockSec(b, exs) + (first ? 0 : tfRule('est.transition'));
      items.push({ kind: 'block', slotIds: b.slotIds.slice(), sec }); total += sec; continue;
    }
    let j = i;
    if (x.ss) while (j + 1 < exs.length && exs[j + 1].ss === x.ss && !blockOf(exs[j + 1].slotId, blocks)) j++;
    const grp = exs.slice(i, j + 1); let sec = tfTransition(x, roles[i], first);
    if (grp.length === 1) (x.sets || []).forEach(s => { sec += tfSetWork(s, x) + tfRest(x); });
    else {
      const rounds = Math.max(...grp.map(g => (g.sets || []).length)), rest = Math.max(...grp.map(tfRest));
      for (let r = 0; r < rounds; r++) { let work = 0, any = false; grp.forEach(g => { const s = (g.sets || [])[r]; if (s) { work += tfSetWork(s, g); any = true; } }); if (any) sec += work + rest; }
    }
    items.push({ kind: grp.length > 1 ? 'group' : 'slot', slotIds: grp.map(g => g.slotId), sec }); total += sec; i = j;
  }
  return { sec: Math.round(total), items };
}
// What a finished (or running) workout was expected to take for the sets actually done.
function tfWorkoutEstSec(w) {
  const exs = (w.exercises || []).map(x => ({ ...x, sets: (x.sets || []).filter(s => s.done) })).filter(x => x.sets.length);
  return tfEstimate(exs, w.blocks).sec;
}
// The lifter's pace on a routine: median of actual ÷ estimated over its last 5 finished runs, clamped 0.8–1.4.
// No history (or none long enough to judge) gives 1.
function templatePace(tid, workouts = S.workouts) {
  if (!tid) return 1;
  const runs = Object.values(workouts || {}).filter(w => w && w.templateId === tid && w.end > w.start && !w.daily && workoutKind(w) !== 'mobility')
    .sort((a, b) => b.start - a.start);
  const ratios = [];
  for (const w of runs) {
    if (ratios.length >= tfRule('fit.paceRuns')) break;
    const dur = (w.end - w.start) / 1000, est = tfWorkoutEstSec(w);
    if (est < 300 || dur < 300 || dur > 4 * 3600) continue; // too short to judge, or left running
    ratios.push(dur / est);
  }
  if (!ratios.length) return 1;
  ratios.sort((a, b) => a - b); const m = ratios.length >> 1, med = ratios.length % 2 ? ratios[m] : (ratios[m - 1] + ratios[m]) / 2;
  return Math.round(clamp(med, tfRule('fit.paceMin'), tfRule('fit.paceMax')) * 100) / 100;
}

/* ---- composing a routine with its fit ---- */
function tfClone(v) { return JSON.parse(JSON.stringify(v)); }
// rest/trim/drop/pairs from the ordered steps
function tfRebuild(auto) {
  auto.rest = {}; auto.trim = {}; auto.drop = []; auto.pairs = [];
  (auto.steps || []).forEach(st => {
    if (st.f === 'F1') auto.rest[st.slotId] = st.to;
    else if (st.f === 'F2') auto.pairs.push([st.a, st.b]);
    else if (st.f === 'F3') auto.trim[st.slotId] = (auto.trim[st.slotId] || 0) - 1;
    else if (st.f === 'F4' && !auto.drop.includes(st.slotId)) auto.drop.push(st.slotId);
  });
  return auto;
}
function tfWorkingIdx(sets) { const out = []; (sets || []).forEach((s, i) => { if (s.type !== 'W') out.push(i); }); return out; }
// A copy of the exercises with a fit applied. Main lifts are never touched; slots inside blocks are left alone;
// slot ids, roles and rx are kept.
function applyAuto(exs, auto, blocks) {
  let out = tfClone(exs || []);
  if (!auto) return out;
  const roles = slotRoles(out, blocks), role = {}; out.forEach((x, i) => { role[x.slotId] = roles[i]; });
  const minSets = tfRule('fit.minSets'), free = id => id && role[id] !== 'main' && !blockOf(id, blocks);
  out = out.filter(x => !(free(x.slotId) && (auto.drop || []).includes(x.slotId)));
  out.forEach(x => {
    if (!free(x.slotId)) return;
    const r = (auto.rest || {})[x.slotId]; if (r != null) x.restSec = r;
    let n = -((auto.trim || {})[x.slotId] || 0);
    while (n-- > 0) { const wk = tfWorkingIdx(x.sets); if (wk.length <= minSets) break; x.sets.splice(wk[wk.length - 1], 1); }
  });
  (auto.pairs || []).forEach(([a, b]) => {
    const ia = out.findIndex(x => x.slotId === a), ib0 = out.findIndex(x => x.slotId === b);
    if (ia < 0 || ib0 < 0 || !free(a) || !free(b) || out[ia].ss || out[ib0].ss) return;
    const [xb] = out.splice(ib0, 1); const at = out.findIndex(x => x.slotId === a); out.splice(at + 1, 0, xb);
    const near = new Set([out[at - 1] && out[at - 1].ss, out[at + 2] && out[at + 2].ss]);
    const g = [1, 2, 3].find(n => !near.has(n)) || 1; out[at].ss = g; out[at + 1].ss = g;
  });
  return out;
}
// The routine as a workout should start it: the fit applied, when there is one.
function composeRoutine(t) {
  if (!t) return { exercises: [], blocks: [] };
  const blocks = t.blocks || [];
  return { exercises: t.auto && +t.capSec > 0 ? applyAuto(t.exercises, t.auto, blocks) : tfClone(t.exercises || []), blocks };
}
// Estimated seconds for a routine as it would start now (fit applied, the lifter's pace on it).
function routineEstSec(t, pace) {
  if (!t) return 0;
  const p = pace ?? templatePace(t.id);
  return Math.round(tfEstimate(composeRoutine(t).exercises, t.blocks).sec * p);
}

/* ---- the fit ladder ---- */
function tfSig(t, budgetSec) {
  return JSON.stringify([budgetSec, (t.exercises || []).map(x => [x.slotId, x.exId, x.role || '', x.restSec ?? null, x.ss || 0, (x.sets || []).map(s => (s.type || 'N') + (s.reps ?? '')).join(','), x.rx ? [x.rx.priority || 0, x.rx.lock ? 1 : 0, x.rx.repMin || 0, x.rx.repMax || 0] : 0]), (t.blocks || []).map(b => JSON.stringify(normBlock(b)))]);
}
const ANTAGONIST = { hpush: ['hpull'], hpull: ['hpush'], vpush: ['vpull'], vpull: ['vpush'], elbowFlex: ['elbowExt'], elbowExt: ['elbowFlex'], kneeExt: ['kneeFlex'], kneeFlex: ['kneeExt'], calf: ['core'] };
// Fits routine t (whose exercises all have slot ids) to budgetSec at the given pace. Returns
// { auto, estSec (after the fit, paced), baseSec (before), fits }. auto is null when no step was needed.
function fitRoutine(t, budgetSec, pace = 1, now = Date.now()) {
  const exs = t.exercises || [], blocks = t.blocks || [];
  const est = a => Math.round(tfEstimate(applyAuto(exs, a, blocks), blocks).sec * pace);
  const auto = { budgetSec, pace, steps: [], spare: 0, rev: ((t.auto && t.auto.rev) || 0) + 1, at: now, sig: tfSig(t, budgetSec) };
  tfRebuild(auto);
  const baseSec = est(auto);
  const done = () => est(auto) <= budgetSec;
  if (done()) { auto.estSec = baseSec; return { auto, estSec: baseSec, baseSec, fits: true }; }
  const roles = slotRoles(exs, blocks), metas = exs.map(x => exMeta(x.exId));
  const idx = {}; exs.forEach((x, i) => { idx[x.slotId] = i; });
  const open = (x, i) => !blockOf(x.slotId, blocks) && !slotLocked(x) && roles[i] === 'accessory';
  const byLowest = list => list.slice().sort((a, b) => slotPriority(exs[b], roles[b]) - slotPriority(exs[a], roles[a]) || b - a);
  const add = st => { auto.steps.push(st); tfRebuild(auto); };
  // F1: shorten accessory (and warm-up) rests: 60 s, 45 s for isolation and warm-up drills
  const f1 = byLowest(exs.map((x, i) => i).filter(i => !blockOf(exs[i].slotId, blocks) && !slotLocked(exs[i]) && (roles[i] === 'accessory' || roles[i] === 'prep')));
  for (const i of f1) {
    const x = exs[i], floor = roles[i] === 'prep' || !metas[i].compound ? tfRule('fit.restIsolation') : tfRule('fit.restAccessory');
    if (tfRest(x) > floor) { add({ f: 'F1', slotId: x.slotId, from: tfRest(x), to: floor }); if (done()) break; }
  }
  // F2: pair accessories into antagonist supersets (never a main lift; no core pairing before a later heavy squat/hinge)
  if (!done()) {
    const heavyLowerAfter = i => exs.some((y, k) => k > i && (roles[k] === 'main' || roles[k] === 'secondary') && ['squat', 'hinge'].includes(metas[k].pattern));
    const cand = exs.map((x, i) => i).filter(i => open(exs[i], i) && !exs[i].ss), used = new Set();
    for (const i of cand) {
      if (done()) break; if (used.has(i)) continue;
      const pi = metas[i].pattern;
      const ok = k => {
        if (k === i || used.has(k)) return false;
        const pk = metas[k].pattern, core = pi === 'core' || pk === 'core';
        if (core && heavyLowerAfter(Math.min(i, k))) return false;
        return (ANTAGONIST[pi] || []).includes(pk) || (ANTAGONIST[pk] || []).includes(pi) || (core && pi !== pk);
      };
      const k = cand.filter(ok).sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[0];
      if (k == null) continue;
      used.add(i); used.add(k);
      const [a, b] = i < k ? [i, k] : [k, i];
      add({ f: 'F2', a: exs[a].slotId, b: exs[b].slotId });
    }
  }
  // F3: one set at a time off the lowest-priority accessories, round-robin, down to 2 working sets (priority 1 never)
  if (!done()) {
    const pool = byLowest(exs.map((x, i) => i).filter(i => open(exs[i], i) && slotPriority(exs[i], roles[i]) !== 1));
    const left = i => tfWorkingIdx(exs[i].sets).length + ((auto.trim[exs[i].slotId]) || 0);
    let moved = true;
    while (!done() && moved) {
      moved = false;
      for (const i of pool) { if (left(i) > tfRule('fit.minSets')) { add({ f: 'F3', slotId: exs[i].slotId }); moved = true; if (done()) break; } }
    }
  }
  // F4: drop the lowest-priority accessories, one at a time (main and secondary lifts are never dropped)
  if (!done()) {
    const pool = byLowest(exs.map((x, i) => i).filter(i => open(exs[i], i) && slotPriority(exs[i], roles[i]) !== 1));
    for (const i of pool) { add({ f: 'F4', slotId: exs[i].slotId }); if (done()) break; }
  }
  // F5: still over: nothing more changes automatically
  const estSec = est(auto), fits = estSec <= budgetSec;
  if (!fits) auto.cannotFit = true;
  auto.estSec = estSec;
  // pairs whose slots were later dropped and trims of dropped slots stay in steps (undo order) but have no effect
  return { auto, estSec, baseSec, fits };
}
// Plain-language list of what a fit changed (for the routine editor and the preview).
function tfStepsText(auto, exs) {
  if (!auto || !auto.steps) return [];
  const nm = id => { const x = (exs || []).find(y => y.slotId === id); return x ? exById(x.exId).name : 'Removed exercise'; };
  const out = [], trims = {}, dropped = new Set(auto.steps.filter(st => st.f === 'F4').map(st => st.slotId));
  auto.steps.forEach(st => {
    // a dropped exercise is listed once, as dropped
    if (st.f !== 'F4' && (dropped.has(st.slotId) || dropped.has(st.a) || dropped.has(st.b))) return;
    if (st.f === 'F1') out.push({ f: 'F1', text: `${nm(st.slotId)}: rest ${fmtDur(st.from)} → ${fmtDur(st.to)}` });
    else if (st.f === 'F2') out.push({ f: 'F2', text: `Superset ${nm(st.a)} with ${nm(st.b)}` });
    else if (st.f === 'F3') { if (trims[st.slotId]) trims[st.slotId].n++; else { trims[st.slotId] = { f: 'F3', n: 1, id: st.slotId }; out.push(trims[st.slotId]); } }
    else if (st.f === 'F4') out.push({ f: 'F4', text: `Dropped ${nm(st.slotId)}` });
  });
  return out.map(o => o.f === 'F3' ? { f: 'F3', text: `${nm(o.id)}: ${o.n} set${o.n > 1 ? 's' : ''} fewer` } : o);
}

/* ---- restore: give back the most recent step after 2 sessions with ≥ 10 % of the budget unused ---- */
// Called after a workout from routine t is saved. Returns { changed, restored?: Step } (the caller saves t).
function timefitAfterFinish(w, t) {
  const a = t && t.auto; if (!a || !(+t.capSec > 0) || !(w && w.end > w.start)) return { changed: false };
  const budget = +a.budgetSec || +t.capSec, dur = (w.end - w.start) / 1000;
  const complete = w.completion == null || w.completion >= 0.999;
  const spare = complete && dur <= budget * (1 - tfRule('fit.spareShare'));
  const before = a.spare || 0;
  a.spare = spare ? before + 1 : 0;
  if (a.spare >= tfRule('fit.spareRuns') && a.steps && a.steps.length) {
    const restored = a.steps.pop(); tfRebuild(a); a.spare = 0; a.rev = (a.rev || 0) + 1; a.at = w.end; delete a.cannotFit;
    a.estSec = routineEstSec(t);
    return { changed: true, restored };
  }
  return { changed: a.spare !== before };
}
