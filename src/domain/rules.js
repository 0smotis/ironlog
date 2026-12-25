/* ---------- auto-regulation rules: thresholds, increments, loadable weights (MASTER_PLAN §4.2, Phase 5B) ---------- */
// Every threshold the engine uses lives here under a stable key. progression.overrides can replace any single value
// (MASTER_PLAN §3.7). The estimator and fit-ladder keys (est.*, fit.*) come from EST_RULES in domain/timefit.js and
// the session-review keys (ev.*) from EV_RULES in domain/evaluate.js, so DEFAULT_RULES is the one full list.
const RULES_REV = 2; // bump when a rule's meaning changes; stored on each workout's autoreg record
const AR_RULES = {
  'ar.targetRpe': 8,          // target RPE when the prescription has none
  'ar.easyGap': 2,            // R1: highest RPE ≤ target − 2
  'ar.onTargetSlack': 0.5,    // R2: highest RPE ≤ target + 0.5
  'ar.grindOver': 1,          // R3: last-set RPE ≥ target + 1 …
  'ar.grindRpe': 9.5,         // … or ≥ 9.5
  'ar.minorMissReps': 2,      // R4: short by ≤ 2 reps in total
  'ar.majorMissReps': 3,      // R5: short by ≥ 3 reps …
  'ar.majorMissSets': 2,      // … or ≥ 2 sets failed
  'ar.easyCapPct': 0.05,      // R1: 2 × increment, capped at +5 %
  'ar.missCut': 0.05,         // R5: −5 % now
  'ar.stall2Cut': 0.05,       // R6: stall 2 → −5 %
  'ar.stall3Cut': 0.10,       // R6: stall 3 → −10 %, stall reset
  'ar.painCut': 0.10,         // R8: −10 %
  'ar.timedStep': 5,          // timed holds: +5 s per set (R2)
  'ar.timedEasy': 10,         // timed holds: +10 s (R1)
  'ar.maxJumpPct': 0.04,      // a jump bigger than 4 % of the load → add reps first
  'ar.deadliftIncr': 10,      // barbell deadlifts under linear while not stalled
  'ar.chainTopRuns': 2,       // chain: two sessions in a row at the top of the range → next step
  'ar.densityEasy': 7,        // density: effort ≤ 7 → one more round, or 5 s less rest
  'ar.densityHard': 9.5,      // density: effort ≥ 9.5 or incomplete → one round fewer
  'ar.densityRest': 5,
  'ar.tmPct': 0.9,            // undulating: training max = 90 % of est. 1RM
  'ar.fatigueEffort': 9,      // R10: effort ≥ 9 and body "beat up" …
  'ar.fatigueWindow': 3,      // … in 2 of the last 3 sessions (an off day counts as one) …
  'ar.fatigueHits': 2,
  'ar.fatigueSlots': 3,       // … or ≥ 3 lifts missed reps in one session
  'ar.deloadLoad': 0.10,      // deload week: −10 % load …
  'ar.deloadAccessory': 0.40, // … and −40 % accessory sets
  'ar.deloadDays': 7,
  'ar.deloadGapDays': 14,     // no new deload proposal within 14 days of the last one ending
  'ar.layoffDays': 14,        // R11: not trained for > 14 days → −10 %
  'ar.layoffCut': 0.10,
  'ar.layoff2Days': 28,       //      > 28 days → −20 %
  'ar.layoff2Cut': 0.20,
  'ar.bwShift': 0.03,         // bodyweight lifts: misses after a ≥ 3 % bodyweight gain don't count as a stall
  'ar.capPrompt': 0.85,       // live prompt at 85 % of the time cap with sets left
  'ar.flagEasy': 6,           // a lift answered "too easy" / "too heavy" stands in for sets with no RPE
  'ar.flagHard': 9.5,
};
const DEFAULT_RULES = Object.assign({}, EST_RULES, EV_RULES, AR_RULES);
function rule(k, prog = S.progression) {
  const o = prog && prog.overrides, v = o && o[k];
  if ((typeof v === 'number' && isFinite(v)) || typeof v === 'boolean') return v;
  return DEFAULT_RULES[k];
}

// Default undulating zones (sets × rep range at % of training max); the routine editor starts a 'dup' slot with these.
const DUP_ZONES = [{ key: 'H', sets: 3, repMin: 3, repMax: 5, pct: 85 }, { key: 'M', sets: 3, repMin: 6, repMax: 8, pct: 75 }, { key: 'L', sets: 2, repMin: 10, repMax: 12, pct: 65 }];

/* ---- loads ---- */
// What kind of load a lift moves, for increments and rounding. Weighted and assisted bodyweight lifts load the belt
// or the assistance, which moves in plate steps.
function arLoadKind(exId) {
  const ex = exById(exId); if (ex.type === 'bww' || ex.type === 'abw') return 'belt';
  const l = exMeta(exId).load;
  if (l === 'barbell') return 'barbell';
  if (l === 'dumbbell' || l === 'kettlebell') return 'dumbbell';
  return 'machine';
}
function arIncs() { return { ...DEFAULT_SETTINGS.increments, ...(S.settings.increments || {}) }; }
function smallestPlate() { const p = (S.settings.plates || []).map(Number).filter(v => v > 0); return p.length ? Math.min(...p) : 2.5; }
// Rounding step for a lift (lbs): two of the smallest plate on a bar, one plate on a belt, the dumbbell/machine increment.
function arStep(exId) {
  const k = arLoadKind(exId), inc = arIncs();
  if (k === 'barbell') return 2 * smallestPlate();
  if (k === 'belt') return smallestPlate();
  return Math.max(0.5, +(k === 'dumbbell' ? inc.dumbbell : inc.machine) || 5);
}
// Increment for one step up (lbs). rx.incr wins; barbell upper lifts never move less than two of the smallest plate;
// barbell deadlifts move 10 lb under linear progression while not stalled.
function arIncrement(exId, rx, stall = 0) {
  if (rx && +rx.incr > 0) return +rx.incr;
  const k = arLoadKind(exId), inc = arIncs(), m = exMeta(exId), two = 2 * smallestPlate();
  if (k === 'barbell') {
    if (m.region === 'lower' || m.region === 'full') {
      if (rx && rx.scheme === 'linear' && !stall && m.pattern === 'hinge' && /deadlift/i.test(exById(exId).name)) return rule('ar.deadliftIncr');
      return Math.max(+inc.lower || 5, two);
    }
    return Math.max(+inc.upper || 5, two);
  }
  if (k === 'belt') return Math.max(+inc.dumbbell || 5, smallestPlate());
  return +(k === 'dumbbell' ? inc.dumbbell : inc.machine) || 5;
}
// Nearest loadable weight. dir > 0: an increase (nearest, but never below the start); dir < 0: a decrease (round down);
// barbells never go below the bar, everything else never below 0.
function arRound(w, exId, dir = 0, from = null) {
  const k = arLoadKind(exId), step = arStep(exId), base = k === 'barbell' ? +S.settings.barWeight || 0 : 0;
  let n = (w - base) / step;
  n = dir < 0 ? Math.floor(n + 1e-9) : Math.round(n);
  let out = Math.round((base + n * step) * 100) / 100;
  if (dir > 0 && from != null && out < from) out = from;
  return Math.max(base, out);
}
// Effective load (lbs) the lifter moved, used for e1RM and percentage changes.
function arEffLoad(exId, weight, at) { const ex = exById(exId); return ex.type === 'wr' ? +weight || 0 : effWeight({ weight }, ex, at); }
// The stored weight that gives an effective load (inverse of arEffLoad).
function arFromEff(exId, eff, at) {
  const ex = exById(exId), bw = bodyWeightAt(at);
  if (ex.type === 'bww') return eff - bw; if (ex.type === 'abw') return bw - eff; return eff;
}
// A load made harder by `add` lbs of effective load (assisted lifts lose assistance), rounded to a loadable weight
// and at least one rounding step harder than before.
function arHarder(exId, weight, add, at) {
  const ex = exById(exId), w0 = +weight || 0, step = arStep(exId);
  if (ex.type === 'abw') { const a = arRound(Math.max(0, w0 - add), exId, 1); return a >= w0 && w0 > 0 ? Math.max(0, arRound(w0 - step, exId, -1)) : a; }
  let w = arRound(w0 + add, exId, 1, w0); if (w <= w0) w = arRound(w0 + step, exId, 1, w0 + step);
  return w;
}
// A load made easier by a share of the effective load (−5 % → pct 0.05), rounded down (assisted lifts gain assistance).
function arEasier(exId, weight, pct, at) {
  const ex = exById(exId), w0 = +weight || 0, eff = arEffLoad(exId, w0, at), cut = eff * pct;
  if (ex.type === 'abw') return Math.min(bodyWeightAt(at), Math.ceil((w0 + cut) / arStep(exId) - 1e-9) * arStep(exId));
  if (ex.type === 'bww') return Math.max(0, arRound(w0 - cut, exId, -1));
  return arRound(w0 - cut, exId, -1);
}
