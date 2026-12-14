/* ---------- mobility builder: time-adaptive flows (MASTER_PLAN §4.3, §3.5) ---------- */
// DOM-free. A flow is a transient routine-shaped object { name, mode, context, targets, steps, estSec }; steps are
// { exId, sec (per side), sides: 1|2, reps? }. Standalone flows start as kind:'mobility' workouts; flows attached to a
// lifting session go into that workout as role 'prep' (before) or 'mobility' (after) exercises.
const MOB_MODES = {
  express: { label: 'Express', lo: 180, hi: 300, span: '3–5 min' },
  standard: { label: 'Standard', lo: 600, hi: 720, span: '10–12 min' },
  deep: { label: 'Deep Recovery', lo: 1200, hi: 1500, span: '20+ min' },
};
const MOB_MODE_ORDER = ['express', 'standard', 'deep'];
const MOB_ROLES = ['prep', 'mobility'];
const FLOW_LEAD = 5, FLOW_SWITCH = 5; // seconds: "next up" before each drill, side switch between sides
const MOB_TARGET_LABEL = { ankles: 'Ankles', calves: 'Calves', hips: 'Hips', hipFlexors: 'Hip flexors', adductors: 'Adductors', hamstrings: 'Hamstrings', glutes: 'Glutes', lumbar: 'Lower back', tspine: 'T-spine', lats: 'Lats', pecs: 'Chest', shoulders: 'Shoulders', wrists: 'Wrists', neck: 'Neck' };
// Movement pattern → the areas to prepare (squat → ankles, hips, t-spine; hinge → hamstrings, hips;
// push → shoulders, t-spine, wrists; pull → lats, shoulders, t-spine), most important first.
const PATTERN_MOB = {
  squat: ['ankles', 'hips', 'tspine'], hinge: ['hamstrings', 'hips'], lunge: ['hips', 'hipFlexors', 'ankles'],
  hpush: ['shoulders', 'tspine', 'wrists'], vpush: ['shoulders', 'tspine', 'wrists'], hpull: ['lats', 'shoulders', 'tspine'], vpull: ['lats', 'shoulders', 'tspine'],
  elbowFlex: ['wrists', 'shoulders'], elbowExt: ['shoulders', 'wrists'], kneeFlex: ['hamstrings', 'hips'], kneeExt: ['hipFlexors', 'ankles'], calf: ['ankles', 'calves'],
  core: ['lumbar', 'hips'], carry: ['wrists', 'shoulders', 'hips'], power: ['hips', 'ankles', 'tspine', 'shoulders'], cardio: ['hips', 'calves', 'ankles'], iso: [], mobility: [],
};
// Joint area (movers, audit limitations) → areas
const JOINT_MOB = { neck: ['neck'], shoulder: ['shoulders'], elbow: ['wrists'], wrist: ['wrists'], upperBack: ['tspine'], lowerBack: ['lumbar'], hip: ['hips'], knee: ['ankles', 'hipFlexors'], ankle: ['ankles', 'calves'] };
const MOB_BALANCED = ['hips', 'tspine', 'shoulders', 'hamstrings', 'ankles']; // no session: balanced full body
const MOB_DESK = ['tspine', 'hipFlexors', 'neck', 'lumbar', 'lats'];        // rest day Express: desk decompression
const MOB_BREATH = ['b_crocodile-breathing', 'b_90-90-breathing-feet-on-wall'];

function mobHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function uniq(a) { return [...new Set(a.filter(Boolean))]; }

/* ---- targets ---- */
function exMobTargets(exId) {
  const m = exMeta(exId); if (m.pattern === 'mobility' || m.mob) return [];
  const t = PATTERN_MOB[m.pattern] || [];
  return t.length ? t.slice() : uniq((m.movers || []).flatMap(j => JOINT_MOB[j] || []));
}
function isMobRole(x) { return !!x && MOB_ROLES.includes(x.role); }
// Prime movers: main/secondary slots; without roles, the compound lifts; without those, every lifting slot.
function primeSlots(exs) {
  const list = (exs || []).filter(x => x && x.exId && !isMobRole(x) && exMeta(x.exId).pattern !== 'mobility');
  const main = list.filter(x => x.role === 'main' || x.role === 'secondary'); if (main.length) return main;
  const comp = list.filter(x => exMeta(x.exId).compound); return comp.length ? comp : list;
}
// Areas for a session, most important first (a lift's first area weighs 3, second 2, the rest 1).
function sessionTargets(exs) {
  const w = {};
  primeSlots(exs).forEach(x => exMobTargets(x.exId).forEach((t, i) => { w[t] = (w[t] || 0) + (3 - Math.min(i, 2)); }));
  return MOB_TARGETS.filter(t => w[t]).sort((a, b) => w[b] - w[a] || MOB_TARGETS.indexOf(a) - MOB_TARGETS.indexOf(b));
}
function limitationTargets() {
  const lim = (S.audit && S.audit.answers && S.audit.answers.limitations) || [];
  return uniq(lim.flatMap(l => JOINT_MOB[l && l.area] || []));
}
// Today's session: the lifting workout in progress, else today's planned (or finished) routine, else none (rest day).
function mobSession(k = dateKey(Date.now())) {
  const a = S.active;
  if (a && workoutKind(a) !== 'mobility' && (a.exercises || []).some(x => !isMobRole(x))) return { source: 'active', name: a.name, exercises: a.exercises, templateId: a.templateId || null };
  const f = todayFocus(k);
  if ((f.state === 'scheduled' || f.state === 'done') && f.templateId) { const t = routineById(f.templateId); if (t) return { source: f.state === 'done' ? 'done' : 'plan', name: t.name, exercises: t.exercises, templateId: t.id }; }
  return { source: 'none', name: '', exercises: [] };
}
// The areas a flow should work on when the user hasn't picked them.
function autoTargets(mode, exs) {
  const prime = sessionTargets(exs), lim = limitationTargets();
  if (mode === 'express') return prime.length ? prime : MOB_DESK.slice();
  if (mode === 'standard') { const t = uniq([...prime.slice(0, 3), lim[0]]); return t.length ? t : MOB_BALANCED.slice(); }
  return uniq([...lim, ...prime, ...MOB_BALANCED]);
}

/* ---- drills ---- */
let _mobPool = null, _mobPoolKey = '';
function mobDrills() {
  const custom = Object.values(S.exercises || {}).filter(e => e && e.meta && e.meta.mob);
  const key = custom.map(e => e.id).join();
  if (_mobPool && _mobPoolKey === key) return _mobPool;
  const ids = Object.keys(MOB_META).filter(id => LIB[id]).concat(custom.map(e => e.id));
  _mobPool = ids.map(id => ({ id, ex: exById(id), mob: exMeta(id).mob })).filter(d => d.mob && Array.isArray(d.mob.targets));
  _mobPoolKey = key; return _mobPool;
}
function mobDrill(id) { return mobDrills().find(d => d.id === id) || null; }
// Drills logged as reps (bodyweight / reps types) run on a time box; timed drills log the seconds held.
function mobByReps(exId) { return exById(exId).type !== 'dur'; }
function mobStep(d, sec) { const st = { exId: d.id, sec: sec ?? d.mob.sec, sides: d.mob.perSide ? 2 : 1 }; if (mobByReps(d.id)) st.reps = d.mob.reps || 10; return st; }

function flowEstSec(steps) { return (steps || []).reduce((a, s) => a + (+s.sec || 0) * (s.sides || 1) + FLOW_LEAD + FLOW_SWITCH * ((s.sides || 1) - 1), 0); }
function stepTotal(s) { return (+s.sec || 0) * (s.sides || 1); }
// Scales the steps' hold times (each drill between minT and maxT seconds in total, per side rounded to 5 s) so the
// flow's estimate lands near `aim`.
function scaleSteps(steps, aim, minT, maxT) {
  for (let pass = 0; pass < 3; pass++) {
    const fixed = steps.reduce((a, s) => a + FLOW_LEAD + FLOW_SWITCH * (s.sides - 1), 0), work = steps.reduce((a, s) => a + stepTotal(s), 0);
    if (!work) return;
    const f = Math.max(0, aim - fixed) / work;
    steps.forEach(s => { const T = clamp(stepTotal(s) * f, minT, maxT); s.sec = Math.max(10, Math.round(T / s.sides / 5) * 5); });
  }
}
function fitWindow(steps, lo, hi, minT, maxT) {
  const est = flowEstSec(steps);
  if (est < lo) scaleSteps(steps, lo + Math.min(30, (hi - lo) / 4), minT, maxT);
  else if (est > hi) scaleSteps(steps, hi - Math.min(30, (hi - lo) / 4), minT, maxT);
  return flowEstSec(steps);
}

// Greedy pick: each next drill covers the most wanted, not-yet-covered areas (earlier areas weigh more).
// styles: allowed styles in order of preference. Ties go to a seeded shuffle so "Shuffle" gives a different flow.
// fill: areas that only break ties (used to pad a short wanted list with sensible extras).
function pickDrills(pool, want, n, { styles, seed = '', taken = [], needHit = false, styleW = 0.3, fill = [] } = {}) {
  const out = [], cover = {};
  const used = new Set(taken.map(d => d.id));
  for (let k = 0; k < n; k++) {
    let best = null, bs = -Infinity;
    pool.forEach(d => {
      if (used.has(d.id) || (styles && !styles.includes(d.mob.style))) return;
      let s = 0, hit = false;
      d.mob.targets.forEach(t => { const r = want.indexOf(t); if (r >= 0) { hit = true; const wt = want.length - r; s += cover[t] ? wt * 0.5 : wt * 2; } });
      if (needHit && !hit) return;
      if (hit) s += want.length; // any wanted area beats none
      d.mob.targets.forEach(t => { if (!want.includes(t) && fill.includes(t) && !cover[t]) s += 0.25; });
      if (styles) s += (styles.length - styles.indexOf(d.mob.style)) * styleW;
      s += (mobHash(seed + '|' + d.id) % 1000) / 2000; // < 0.5: only breaks near-ties
      if (s > bs) { bs = s; best = d; }
    });
    if (!best) break;
    out.push(best); used.add(best.id); best.mob.targets.forEach(t => { cover[t] = (cover[t] || 0) + 1; });
  }
  return out;
}

// pool for a context: before lifting, long static holds are left out for the day's prime movers
function mobPool(context, prime) {
  return mobDrills().filter(d => !(context === 'pre' && d.mob.pre === false && d.mob.targets.some(t => prime.includes(t))));
}

/* ---- the three modes ---- */
// opts: { mode, context: 'pre'|'post'|'standalone', targets?, exercises? (the session), seed? }
function buildFlow(opts = {}) {
  const mode = MOB_MODES[opts.mode] ? opts.mode : 'express', context = opts.context || 'standalone', seed = String(opts.seed ?? '');
  const exs = opts.exercises || [], prime = sessionTargets(exs);
  const targets = uniq(opts.targets && opts.targets.length ? opts.targets : autoTargets(mode, exs)).filter(t => MOB_TARGETS.includes(t));
  const want = targets.length ? targets : MOB_BALANCED.slice();
  const pool = mobPool(context, prime), W = MOB_MODES[mode];
  let steps = [];
  if (mode === 'express') {
    // 4–5 drills × 40–60 s, dynamic / activation only
    const ds = pickDrills(pool, want, 5, { styles: ['dynamic', 'activation'], seed, fill: MOB_BALANCED });
    steps = ds.map(d => mobStep(d, d.mob.perSide ? 25 : 50));
    scaleSteps(steps, 255, 40, 60);
    while (flowEstSec(steps) > W.hi && steps.length > 4) steps.pop();
    fitWindow(steps, W.lo, W.hi, 40, 60);
  } else if (mode === 'standard') {
    // ~4 min dynamic warm-up, then 6–8 min targeted capsule work on the top 2 areas
    const warm = pickDrills(pool, uniq([...want, ...MOB_BALANCED]), 4, { styles: ['dynamic', 'activation'], seed });
    const A = warm.map(d => mobStep(d));
    scaleSteps(A, 240, 40, 75);
    const areas = uniq([...want, ...MOB_BALANCED]).slice(0, 2), taken = warm.slice(), B = [];
    const deepStyles = context === 'pre' ? ['capsule', 'dynamic', 'activation'] : ['capsule', 'static', 'dynamic', 'activation'];
    areas.forEach(t => { const ds = pickDrills(pool, [t], 2, { styles: deepStyles, seed, taken, needHit: true }); ds.forEach(d => { taken.push(d); B.push(mobStep(d)); }); });
    if (B.length < 4) pickDrills(pool, areas.concat(want), 4 - B.length, { styles: deepStyles, seed, taken }).forEach(d => { taken.push(d); B.push(mobStep(d)); });
    scaleSteps(B, 420, 45, 120);
    steps = A.concat(B);
    const est = flowEstSec(steps);
    if (est < W.lo || est > W.hi) { const aB = (est < W.lo ? W.lo + 30 : W.hi - 30) - flowEstSec(A); scaleSteps(B, aB, 45, 150); steps = A.concat(B); }
  } else {
    // decompression → hips / hamstrings → t-spine / shoulders → ankles / wrists → breathing; long holds, full body,
    // weighted toward audit limitations (and the chosen areas)
    const lim = limitationTargets(), taken = [];
    const blocks = [
      { t: ['lumbar', 'tspine'], st: ['decompress'], n: 2 },
      { t: ['hips', 'hamstrings', 'glutes', 'hipFlexors', 'adductors'], st: ['static', 'decompress', 'capsule'], n: 3 },
      { t: ['tspine', 'shoulders', 'lats', 'pecs', 'neck'], st: ['static', 'decompress', 'capsule'], n: 3 },
      { t: ['ankles', 'calves', 'wrists'], st: ['static', 'capsule'], n: 2 },
    ];
    const rank = t => { const a = lim.indexOf(t), b = want.indexOf(t); return (a >= 0 ? a : 50) * 100 + (b >= 0 ? b : 50); };
    const noBreath = pool.filter(d => !MOB_BREATH.includes(d.id));
    blocks.forEach(b => {
      const bw = b.t.slice().sort((x, y) => rank(x) - rank(y));
      const n = b.n + (b.t.some(t => lim.includes(t)) ? 1 : 0) + (opts.targets && opts.targets.length && b.t.includes(want[0]) ? 1 : 0);
      pickDrills(noBreath, bw, n, { styles: b.st, seed, taken, needHit: true, styleW: 1.5 }).forEach(d => { taken.push(d); steps.push(mobStep(d, d.mob.perSide ? 60 : 90)); });
    });
    const br = pool.filter(d => MOB_BREATH.includes(d.id));
    if (br.length) { const d = br[mobHash(seed) % br.length]; steps.push(mobStep(d, 120)); }
    scaleSteps(steps, 1320, 60, 180);
    fitWindow(steps, W.lo, W.hi, 60, 240);
  }
  return { name: mobFlowName(mode, context, exs.length && prime.length), mode, context, targets: want, steps, estSec: flowEstSec(steps) };
}
function mobFlowName(mode, context, hasSession) {
  const L = MOB_MODES[mode].label;
  if (context === 'pre') return `${L} warm-up`;
  if (context === 'post') return `${L} cool-down`;
  if (mode === 'deep') return 'Deep Recovery';
  return mode === 'express' && !hasSession ? 'Desk decompression' : `${L} mobility`;
}

/* ---- mode choice and time budget ---- */
// The default mode for a context from settings.mobility (pre/post: a mode, 'ask' or 'off').
// standalone = the mode the Mobility tab opens on (settings.mobility.screen: the last mode picked there, or Settings).
function mobDefaultMode(context) {
  const s = S.settings.mobility || {}, v = context === 'post' ? s.post : context === 'pre' ? s.pre : s.screen;
  return MOB_MODES[v] ? v : context === 'standalone' ? 'standard' : 'express';
}
// Largest mode at or below `mode` that fits the budget (seconds). mode null = nothing fits.
function fitMobMode(mode, budgetSec) {
  if (!(budgetSec < Infinity)) return { mode, downgraded: false, from: mode };
  let i = MOB_MODE_ORDER.indexOf(mode);
  while (i >= 0 && MOB_MODES[MOB_MODE_ORDER[i]].lo > budgetSec) i--;
  return i < 0 ? { mode: null, downgraded: true, from: mode } : { mode: MOB_MODE_ORDER[i], downgraded: MOB_MODE_ORDER[i] !== mode, from: mode };
}
// Time left for a warm-up before a routine with a session cap (Routine.capSec): the cap minus the time-fit
// estimate of the lifting (domain/timefit.js). No cap = no limit.
function preBudgetSec(t) { return t && +t.capSec > 0 ? Math.max(0, +t.capSec - routineEstSec(t)) : Infinity; }

// What a routine asks for around the session: { action: 'off'|'ask'|'auto'|'flow', mode?, flowId? }
// Routine.mobility[context]: undefined = follow settings · 'auto' = build one · a flow id · null = off.
function mobAttach(t, context) {
  const own = t && t.mobility && Object.prototype.hasOwnProperty.call(t.mobility, context) ? t.mobility[context] : undefined;
  if (own === null) return { action: 'off' };
  if (own === 'auto') return { action: 'auto', mode: mobDefaultMode(context) };
  if (typeof own === 'string' && own) return mobFlowById(own) ? { action: 'flow', flowId: own } : { action: 'auto', mode: mobDefaultMode(context), missing: own };
  if (t && (t.daily || t.kind === 'mobility')) return { action: 'off' }; // dailies and mobility routines: only when attached
  const set = (S.settings.mobility || {})[context];
  if (!set || set === 'off') return { action: 'off' };
  if (set === 'ask') return { action: 'ask', mode: mobDefaultMode(context) };
  return { action: 'auto', mode: set };
}

/* ---- saved flows and presets ---- */
let _mobPresets = null;
function mobPresets() {
  if (_mobPresets) return _mobPresets;
  _mobPresets = MOB_PRESET_RAW.map(([id, name, mode, context, targets, raw]) => {
    const steps = raw.map(([n, sec]) => { const exId = n[0] === '@' ? n.slice(1) : MOB_SLUG(n), d = mobDrill(exId); return d ? mobStep(d, sec) : null; }).filter(Boolean);
    return { id, name, mode, context, targets: targets.slice(), steps, estSec: flowEstSec(steps), builtin: true };
  });
  return _mobPresets;
}
// Ready-made flows can be edited in place (added 2026-12-14): the edit is stored as a mobilityRoutines document with
// the preset's own id, which mobFlowById already prefers. Deleting (archiving) that document restores the original.
function mobIsPreset(id) { return !!id && mobPresets().some(p => p.id === id); }
function mobPresetEdited(id) { const r = mobIsPreset(id) && (S.mobilityRoutines || {})[id]; return !!(r && !r.archived && Array.isArray(r.steps)); }
// The ready-made list as you see it: your edited version where there is one (still marked builtin, plus edited).
function mobPresetsView() { return mobPresets().map(p => mobPresetEdited(p.id) ? { ...S.mobilityRoutines[p.id], builtin: true, edited: true } : p); }
function mobSavedFlows() { return Object.values(S.mobilityRoutines || {}).filter(r => r && !r.archived && Array.isArray(r.steps) && !mobIsPreset(r.id)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); }
function mobFlowById(id) { const r = (S.mobilityRoutines || {})[id]; if (r && !r.archived) return r; return mobPresets().find(p => p.id === id) || null; }
// "My Standard" (added 2026-12-14): settings.mobility.my = { express?, standard?, deep? } → a flow id. When set, the
// Mobility tab shows that flow for the mode instead of building one, and a mobility goal that builds the mode runs it.
function mobMyFlow(mode) { const id = ((S.settings.mobility || {}).my || {})[mode]; return id ? mobFlowById(id) : null; }
function mobMyModesOf(id) { const my = (S.settings.mobility || {}).my || {}; return MOB_MODE_ORDER.filter(m => my[m] === id); }
// Pins (or unpins) a flow as the user's own version of a mode. Returns true when settings changed.
function mobSetMy(mode, id) {
  const m = S.settings.mobility || {}, my = { ...(m.my || {}) }, before = JSON.stringify(my);
  if (id) { MOB_MODE_ORDER.forEach(k => { if (my[k] === id) delete my[k]; }); if (MOB_MODES[mode]) my[mode] = id; }
  else delete my[mode];
  if (JSON.stringify(my) === before) return false;
  S.settings.mobility = { ...m, my }; return true;
}
// Countdown in the guided runner (added 2026-12-14): settings.mobility.lead (get-ready seconds before each drill,
// 0 = none), .switchLead (between sides), .timer ('count' = each drill counts down and moves on; 'none' = no timer,
// a clock counts up and you tap Done).
function mobLeadSec(kind) { const m = S.settings.mobility || {}, v = kind === 'switch' ? m.switchLead : m.lead; const n = Math.round(+v); return n >= 0 && n <= 60 ? n : (kind === 'switch' ? FLOW_SWITCH : FLOW_LEAD); }
function mobTimerOff() { return (S.settings.mobility || {}).timer === 'none'; }
// Stores a flow as a MobilityRoutine. Returns its id (the mobilityRoutines document to save).
// id: the flow to update; a ready-made flow's id stores your edited version of it under that id.
function saveMobFlow(flow, id = null, now = Date.now()) {
  const r = id && S.mobilityRoutines[id] ? S.mobilityRoutines[id] : { id: id && mobIsPreset(id) ? id : 'mf' + uid(), createdAt: now };
  delete r.archived;
  r.name = String(flow.name || '').trim() || 'My flow'; r.mode = MOB_MODES[flow.mode] ? flow.mode : 'standard';
  r.context = ['pre', 'post', 'standalone'].includes(flow.context) ? flow.context : 'standalone';
  r.targets = uniq(flow.targets || []).filter(t => MOB_TARGETS.includes(t));
  r.steps = (flow.steps || []).filter(s => s && s.exId).map(s => { const o = { exId: s.exId, sec: Math.max(5, Math.round(+s.sec || 30)), sides: s.sides === 2 ? 2 : 1 }; if (s.reps) o.reps = Math.max(1, Math.round(+s.reps)); if (s.note) o.note = String(s.note); return o; });
  r.estSec = flowEstSec(r.steps); r.updatedAt = now; delete r.builtin;
  S.mobilityRoutines[r.id] = r; return r.id;
}

/* ---- flows → workouts ---- */
function stepSets(s) { const n = s.sides === 2 ? 2 : 1, v = mobByReps(s.exId) ? (+s.reps || 10) : (+s.sec || 30); return Array.from({ length: n }, () => ({ type: 'N', weight: null, reps: v })); }
// Routine-shaped object for newWorkoutFromTemplate (a standalone session: kind 'mobility').
function flowAsRoutine(flow) {
  return { name: flow.name, exercises: flow.steps.map(s => ({ exId: s.exId, notes: s.note || '', restSec: 0, ss: 0, role: 'mobility', sets: stepSets(s) })) };
}
// The step's own time box and sides, kept on the workout exercise (optional `step` field) so the runner follows the
// flow as saved: seconds per side or round for drills logged as reps, and each-side vs rounds for drills without
// mobility data (ui/sequence flowItemSec / flowPerSide).
function flowStepTag(s) { return { sec: Math.max(5, Math.round(+s.sec || 30)), sides: s.sides === 2 ? 2 : 1 }; }
function flowTagSteps(exercises, steps) { exercises.forEach((x, i) => { if (steps[i] && steps[i].exId === x.exId) x.step = flowStepTag(steps[i]); }); }
// Workout exercises to insert into a lifting session: role 'prep' before, 'mobility' after. No rest between steps.
function flowExercises(flow, role) {
  return flow.steps.map(s => ({ exId: s.exId, notes: s.note || '', restSec: 0, ss: 0, role, slotId: newSlotId(), step: flowStepTag(s), sets: stepSets(s).map(z => ({ ...z, rpe: null, done: false, pr: [] })) }));
}
// A routine's exercises as flow steps (used to move a routine to the Mobility tab). Each set is one side or one
// round: an exercise done per side (mobility data, a one-sided exercise, or notes that say per side / per leg /
// left / right) with an even number of sets becomes n/2 steps of two sides; anything else one step per set.
// Timed exercises keep their seconds; rep exercises keep their reps, in a time box of the drill's time or 4 s a rep.
function routineToFlowSteps(t) {
  const out = [];
  ((t && t.exercises) || []).forEach(x => {
    const ex = exById(x.exId), d = mobDrill(x.exId), sets = (x.sets || []).filter(s => s.type !== 'W'); if (!ex || !sets.length) return;
    const perSide = sets.length % 2 === 0 && !!((d && d.mob.perSide) || (exMeta(x.exId) || {}).unilateral || /\b(per|each) (side|leg|arm)\b|\bleft\b|\bright\b/i.test(x.notes || ''));
    const sides = perSide ? 2 : 1;
    for (let i = 0; i < sets.length; i += sides) {
      const v = Math.max(1, Math.round(+sets[i].reps || 0)) || (d ? d.mob.sec : 30), st = { exId: x.exId, sides };
      if (ex.type === 'dur') st.sec = Math.max(5, v);
      else { st.reps = v; st.sec = Math.max(d ? d.mob.sec : 40, Math.ceil(v * 4 / 5) * 5); }
      if (x.notes) st.note = x.notes;
      out.push(st);
    }
  });
  return out;
}
function mobModeFor(estSec) { return estSec >= 1200 ? 'deep' : estSec >= 600 ? 'standard' : 'express'; }
// Inserts a flow into a workout: prep drills go before the lifting (after any earlier prep), cool-down drills at the end.
function insertFlow(w, flow, role) {
  const xs = flowExercises(flow, role);
  if (role === 'prep') { let at = 0; while (at < w.exercises.length && w.exercises[at].role === 'prep') at++; w.exercises.splice(at, 0, ...xs); }
  else w.exercises.push(...xs);
  return xs;
}

/* ---- logged mobility ---- */
// Seconds of mobility in a finished workout: a mobility session's whole duration, or the drills done as prep / cool-down.
function mobilitySecIn(w) {
  if (!w) return 0;
  if (workoutKind(w) === 'mobility') return w.end ? Math.max(0, (w.end - w.start) / 1000) : 0;
  let s = 0;
  (w.exercises || []).forEach(x => { if (!isMobRole(x)) return; const t = exById(x.exId).type; (x.sets || []).forEach(z => { if (z.done) s += t === 'dur' ? (+z.reps || 0) : (+z.reps || 0) * 4; }); });
  return s;
}
function mobilityMinutesOn(k) { return Math.round((dayMap()[k] || []).reduce((a, w) => a + mobilitySecIn(w), 0) / 6) / 10; }
