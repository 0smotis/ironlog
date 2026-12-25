/* ---------- auto-regulation engine (MASTER_PLAN §4.2, §4.6.7; Phase 5B) ---------- */
// The plan frozen on a workout (w.plan) + what was done + what the session review found and was told (w.review,
// w.checkin) → one decision per prescribed lift. Decisions become the next prescription in liftStates, which is only
// a cache: rebuildable at any time by replaying, in order, every finished workout that carries a plan (AD-6). The
// routine's own sets are never edited (AD-4): newWorkoutFromTemplate composes routine ⊕ fit ⊕ lift state (arCompose).
// A review that was never answered still moves the lifts: the data-only rules R1–R5 apply as written.
//
// LiftState  liftStates/{exId} = { id, v: { [variant]: VState }, hold?: { reason: 'pain'|'technical', since },
//                                  lastAt, lastWorkoutId, bw?, rev, log: [{ at, workoutId, ruleId, action, variant, from, to }] }
//   The prescription is kept per variant (scheme + rep range), so the same lift in two routines progresses together
//   when it is prescribed the same way, and separately when it isn't (heavy triples vs. sets of ten).
// VState     { scheme, weight?, reps?, secs?, tier?, sets?, rest?, zones?, zoneNext?, tm?, stall, grind, easy, topRuns,
//              tmpl: { [templateId]: slot signature }, at, workoutId }
//   tmpl remembers each routine's own sets when the state was made: if the lifter later edits that routine's sets,
//   the routine wins there (AD-4 "user edits always win") and the next session from it starts a new baseline.
// Workout.autoreg = { rev, at, decisions: [Decision + { undone?, set? }], session?: [{ ruleId, action, detail, accepted?, undone? }] }
//   undone: the lifter kept this session's prescription; set: the lifter typed their own next values.

function arActive(rx) { return !!rx && !!rx.scheme && rx.scheme !== 'none' && !rx.lock; }
function arVariant(rx) { const r = rx || {}; return [r.scheme || 'none', r.repMin || '', r.repMax || ''].join(':'); }
function arOn() { return !(S.settings.autoreg && S.settings.autoreg.on === false); }
// Signature of a routine slot's own sets (exercise, first working weight and reps, number of working sets).
function arTsig(x) { const ws = (x.sets || []).filter(isWorkingSet), f = ws[0] || {}; return [x.exId, f.weight ?? '', f.reps ?? '', ws.length].join('|'); }
function arChainSteps(rx, exId) { const ch = (rx && rx.chainId && CHAINS[rx.chainId]) ? [rx.chainId] : chainOf(exId); const C = ch && CHAINS[ch[0]]; return C ? { C, steps: C.steps } : null; }
// How a lift progresses: by load, by reps (bodyweight, optionally along a chain), by hold time, or by density.
function arMode(rx, ex) {
  if (!rx) return null;
  if (rx.scheme === 'density') return 'density';
  if (ex.type === 'dur') return 'timed';
  if (ex.type === 'bw' || ex.type === 'reps') return 'reps';
  if (['wr', 'bww', 'abw'].includes(ex.type)) return rx.scheme === 'dup' ? 'dup' : 'weighted';
  return null; // distance work isn't auto-regulated
}
function arDeloadOn(now = Date.now(), prog = S.progression) {
  const d = prog && prog.deload; if (!d || !d.accepted) return false;
  const k = dateKey(now); return k >= d.from && k <= d.to;
}
// The effort the lifter gave for the whole session (the review's "How hard was that?", or a check-in typed into an
// earlier build). The average the review works out from logged RPE is not an answer and stands in for nothing.
function arSessEffort(w) {
  const ci = w.checkin || {}, a = ((w.review && w.review.answers) || []).find(x => x.q === 'effort' && x.effort > 0);
  if (a) return +a.effort;
  return ci.src !== 'review' && ci.effort != null && ci.effort !== '' ? +ci.effort : null;
}

/* ---- evaluating one prescribed lift ---- */
const AR_REASON = {
  R1: 'Felt easy: every set made with room to spare', R1f: 'You said it was too easy',
  R2: 'On target', R3: 'Last set was a grind, so the same again', R3s: 'Second grind in a row: counts as a stall',
  R4: n => `Missed ${n} rep${n === 1 ? '' : 's'}: repeat it`, R5: n => `Missed ${n} reps`, R5f: 'You said it was too heavy',
  R6a: 'Stalled twice in a row', R6b: 'Stalled three times: lighter, back to the bottom of the range. A different scheme may suit this lift better.',
  R7: 'Form broke down: same load until a clean session', R7c: 'Form broke down: one step back until a clean session', R7ok: 'Clean session after the form flag: it can go up next time',
  R8: 'Pain reported: lighter, and no increases until you clear it. A pain-free variation of the same movement may help.', R8h: 'Still on a pain hold: no increases until you clear it',
  R9: 'Ran out of time before finishing it: no change, not a stall',
  DL: 'Deload week: progression paused', BW: 'You weigh more than last time, so this miss isn\'t counted as a stall',
  OFF: 'Off day: the same again, not counted as a stall', LAY: 'First session back after a break: not counted as a stall',
  GAS: 'Ran out of gas: repeat it', RUSH: 'Rests were cut short: the same again with the full rest, not counted as a stall',
};

// One plan exercise → a Decision (or null when there is nothing to judge). states: lift states before this workout.
function arSlot(w, px, states, sessEffort, seen) {
  const rx = px.rx, x = (w.exercises || []).find(y => y.slotId === px.slotId);
  const planned = px.exId, doneId = x ? x.exId : planned, base = px.base || planned;
  const ch1 = chainOf(doneId), ch2 = chainOf(planned), sameChain = doneId !== planned && ch1 && ch2 && ch1[0] === ch2[0];
  const key = doneId === planned || sameChain ? base : doneId; // replaced mid-session: the lift actually done
  const variant = arVariant(rx), sk = key + '#' + variant;
  if (seen.has(sk)) return null; // same lift twice with the same prescription: the first slot drives it
  const ex = exById(doneId), mode = arMode(rx, ex); if (!mode) return null;
  const ci = w.checkin || {}, stop = ci.stop || null;
  // "meant to", "logged it wrong", equipment: the session says nothing about the lift (§4.6.7)
  if ((ci.ignore || []).includes(px.slotId)) return null;
  seen.add(sk);
  const st = states[key] || null, prev = (st && st.v && st.v[variant]) || null;
  // what the review settled about this slot: the cause on its shortfalls, by evidence or by answer
  const sf = ((w.review && w.review.findings) || []).filter(f => f.slotId === px.slotId && !f.block), causes = new Set(sf.map(f => f.cause).filter(Boolean));
  const liftCause = c => sf.some(f => f.cause === c && f.src === 'answer');
  const flags = (ci.flags || []).filter(f => f.slotId === px.slotId || (!f.slotId && f.exId === doneId)).map(f => f.tag);
  const movers = exMeta(doneId).movers || [];
  const pain = flags.includes('pain') || (ci.joints || []).some(j => +j.sev >= 2 && movers.includes(j.area));
  const tgtRpe = +rx.targetRpe || rule('ar.targetRpe');
  // an answer about the lift stands in for sets with no RPE; else the session's effort answer; else on target
  const fallback = flags.includes('tooEasy') ? rule('ar.flagEasy') : flags.includes('tooHeavy') ? rule('ar.flagHard') : sessEffort != null ? sessEffort : tgtRpe;
  const pws = (px.sets || []).map((s, i) => ({ s, i })).filter(o => isWorkingSet(o.s));
  const doneByP = new Map(); (x ? x.sets : []).forEach(s => { if (s.done && s.p != null && !doneByP.has(s.p)) doneByP.set(s.p, s); });
  const timeStop = stop === 'time' || causes.has('time');
  const ignoreUndone = timeStop || stop === 'equipment' || stop === 'other' || causes.has('equipment');
  const rangeTarget = ['double', 'chain', 'timed'].includes(rx.scheme) || mode === 'reps' || mode === 'timed';
  let short = 0, failed = 0, considered = 0, maxRpe = 0, lastRpe = null, minGot = Infinity, undoneTime = 0, doneN = 0, topW = null, allTop = true;
  const loRep = +rx.repMin || null, hiRep = +rx.repMax || null;
  pws.forEach(({ s: ps, i }) => {
    const t = rangeTarget && loRep ? loRep : (+ps.reps || loRep || 1), s = doneByP.get(i);
    if (!s) { if (timeStop) undoneTime++; if (ignoreUndone) return; considered++; short += t; failed++; minGot = Math.min(minGot, 0); allTop = false; return; }
    considered++; doneN++;
    const got = +s.reps || 0; minGot = Math.min(minGot, got);
    if (got < t) { short += t - got; failed++; }
    if (!(hiRep && got >= hiRep)) allTop = false;
    const r = s.type === 'F' ? 10 : s.rpe != null && s.rpe !== '' ? +s.rpe : fallback;
    maxRpe = Math.max(maxRpe, r); lastRpe = r;
    if (s.weight != null && (topW == null || +s.weight > topW)) topW = +s.weight;
  });
  if (!considered && !undoneTime) return null;
  if (minGot === Infinity) minGot = 0;
  // what was prescribed this session
  const firstW = pws[0] ? pws[0].s : {}, plannedW = pws.reduce((m, o) => o.s.weight != null && (m == null || +o.s.weight > m) ? +o.s.weight : m, null);
  const from = { reps: +firstW.reps || null };
  // replaced mid-session with a different lift: the planned load was for the other lift, so what was lifted is the baseline
  if (mode === 'weighted' || mode === 'dup') from.weight = key !== base && topW != null ? topW : plannedW != null ? plannedW : topW;
  if (mode === 'timed') { from.secs = +firstW.reps || null; delete from.reps; }
  if (mode === 'reps' || mode === 'timed') from.tier = doneId;
  if (mode === 'density') { from.sets = pws.length; from.rest = px.restSec ?? null; delete from.reps; }
  if (mode === 'dup') from.zone = px.zone || (rx.zones && rx.zones[0] && rx.zones[0].key) || 'H';

  // which rule (precedence R8 → R7 → R9 → R5 → R4 → R3 → R1 → R2)
  let rid, why;
  if (w.plan.deload) rid = 'DL';
  else if (pain) rid = 'R8';
  else if (flags.includes('tooTechnical')) rid = 'R7';
  else if (undoneTime) rid = 'R9';
  else if (mode === 'density') {
    const E = sessEffort != null ? sessEffort : doneN ? maxRpe : tgtRpe, incomplete = failed > 0;
    rid = incomplete || E >= rule('ar.densityHard') ? 'R5' : flags.includes('tooHeavy') ? 'R5' : E <= rule('ar.densityEasy') || flags.includes('tooEasy') ? 'R1' : 'R2';
  }
  else if (flags.includes('tooHeavy') || short >= rule('ar.majorMissReps') || failed >= rule('ar.majorMissSets')) { rid = 'R5'; why = flags.includes('tooHeavy') && !short ? AR_REASON.R5f : null; }
  else if (short > 0) rid = 'R4';
  else if (lastRpe != null && (lastRpe >= tgtRpe + rule('ar.grindOver') || lastRpe >= rule('ar.grindRpe'))) rid = 'R3';
  else if (flags.includes('tooEasy') || maxRpe <= tgtRpe - rule('ar.easyGap')) { rid = 'R1'; why = flags.includes('tooEasy') ? AR_REASON.R1f : null; }
  else if (maxRpe <= tgtRpe + rule('ar.onTargetSlack')) rid = 'R2';
  else rid = 'R3';
  // "Good day, keep it": the step the scheme gives for a session on target, not the bigger jump (§4.6.7)
  if (rid === 'R1' && causes.has('goodDay') && !flags.includes('tooEasy')) rid = 'R2';

  // holds carried from earlier sessions
  let hold = undefined; // undefined: leave as is · object: set · null: clear
  if (rid === 'R8') hold = { reason: 'pain', since: w.end || w.start };
  else if (rid === 'R7') hold = { reason: 'technical', since: w.end || w.start };
  const held = st && st.hold;
  let action = 'hold', holdOnly = false;
  if (held && held.reason === 'pain' && ['R1', 'R2', 'R3'].includes(rid)) { rid = 'R8'; why = AR_REASON.R8h; holdOnly = true; }
  else if (held && held.reason === 'technical' && ['R1', 'R2', 'R3'].includes(rid)) { rid = 'R7'; why = AR_REASON.R7ok; holdOnly = true; hold = null; }

  // misses that are held without counting as a stall: an off day, the first session back, a ≥ 3 % bodyweight gain on
  // a bodyweight lift, rests cut short. "Ran out of gas" on one lift is a repeat (R4), never a cut.
  const bwNow = ['bw', 'bww', 'abw'].includes(ex.type) ? bodyWeightAt(w.start) : null;
  const bwUp = bwNow != null && st && +st.bw > 0 && bwNow >= +st.bw * (1 + rule('ar.bwShift'));
  const rushed = liftCause('fatigue') && sf.some(f => (f.ev || []).includes('restShort'));
  const soft = flags.includes('tooHeavy') ? null : causes.has('offDay') ? 'OFF' : causes.has('layoff') ? 'LAY' : rushed ? 'RUSH' : bwUp ? 'BW' : null;
  let suggest = null;

  // counters
  const c = { stall: prev ? prev.stall || 0 : 0, grind: prev ? prev.grind || 0 : 0, easy: prev ? prev.easy || 0 : 0, topRuns: prev ? prev.topRuns || 0 : 0 };
  let r6 = 0, softHit = false;
  if (!holdOnly) {
    if (rid === 'R1') { c.easy++; c.stall = 0; c.grind = 0; }
    else if (rid === 'R2') { c.stall = 0; c.grind = 0; c.easy = 0; }
    else if (rid === 'R3') { c.grind++; c.easy = 0; if (c.grind >= 2) { c.stall++; c.grind = 0; why = AR_REASON.R3s; } }
    else if ((rid === 'R4' || rid === 'R5') && soft) { why = AR_REASON[soft]; rid = 'R4'; softHit = true; if (soft === 'RUSH') suggest = 'rest'; }
    else if (rid === 'R4' || rid === 'R5') { if (rid === 'R5' && liftCause('fatigue')) { rid = 'R4'; why = AR_REASON.GAS; } c.stall++; c.grind = 0; c.easy = 0; }
    if (['R3', 'R4', 'R5'].includes(rid) && !softHit && mode !== 'density') { if (c.stall >= 3) { r6 = 3; c.stall = 0; } else if (c.stall === 2 && (rid !== 'R3' || why === AR_REASON.R3s)) r6 = 2; }
  }

  // next prescription
  const to = { ...from }, inc = (mode === 'weighted' || mode === 'dup') ? arIncrement(doneId, rx, c.stall) : 0;
  const eff = v => arEffLoad(doneId, v, w.start);
  const cutTo = pct => { if (to.weight != null) to.weight = arEasier(doneId, from.weight, pct, w.start); };
  let zonesNext = null, zoneNext = null, tm = prev ? prev.tm : null;
  const chain = arChainSteps(rx, doneId);
  // a step along the chain; a step into a timed hold (or out of one) gets a starting hold time (or reps)
  const tierMove = d => {
    if (!chain) return false; const i = chain.steps.indexOf(doneId), j = i + d; if (i < 0 || j < 0 || j >= chain.steps.length) return false;
    to.tier = chain.steps[j]; const nt = exById(to.tier).type;
    if (nt === 'dur' && mode !== 'timed') { to.secs = chain.C.timed ? chain.C.repMin : 10; }
    if (nt !== 'dur' && mode === 'timed') { to.reps = chain.C.timed ? 5 : chain.C.repMin; }
    return true;
  };
  const lo = loRep || (chain && chain.C.repMin) || from.reps || from.secs || 1;
  const hi = hiRep || (chain && chain.C.repMax) || (mode === 'timed' ? (from.secs || 30) + 30 : lo);
  const rpeOf = s2 => s2.type === 'F' ? 10 : s2.rpe != null && s2.rpe !== '' ? +s2.rpe : fallback;
  const allTopOf = top => !!top && doneN > 0 && doneN === considered && [...doneByP.entries()].filter(([p]) => isWorkingSet(px.sets[p] || {})).every(([, s2]) => (+s2.reps || 0) >= top);
  const bestE1 = () => { let e1 = 0; doneByP.forEach((s2, p) => { if (!isWorkingSet(px.sets[p] || {})) return; e1 = Math.max(e1, eff(s2.weight) * (1 + ((+s2.reps || 0) + (10 - rpeOf(s2))) / 30)); }); return e1; };

  if (mode === 'weighted') {
    const s = rx.scheme === 'chain' ? 'double' : rx.scheme;
    const big = s === 'linear' && from.weight != null && inc > rule('ar.maxJumpPct') * Math.max(1, eff(from.weight));
    const lo2 = loRep || from.reps || 5, hi2 = s === 'double' ? (hiRep || lo2) : big ? lo2 + 2 : lo2;
    if (['R1', 'R2'].includes(rid) && !holdOnly && topW != null && from.weight != null && topW > from.weight) from.weight = to.weight = topW; // lifted more than planned: new baseline
    if (holdOnly || ['R3', 'R4', 'R7', 'R9', 'DL'].includes(rid)) { action = 'hold'; }
    else if (rid === 'R5') { cutTo(rule('ar.missCut')); if (s === 'double') to.reps = lo2; action = 'down'; }
    else if (rid === 'R8') { cutTo(rule('ar.painCut')); action = 'down'; }
    else if (rx.scheme === 'rpe' && (rid === 'R1' || rid === 'R2')) {
      const e1 = bestE1();
      if (e1 > 0) { const load = e1 / (1 + (lo2 + (10 - tgtRpe)) / 30); to.weight = arRound(arFromEff(doneId, load, w.start), doneId, 0); to.reps = lo2; action = to.weight > from.weight ? 'up' : to.weight < from.weight ? 'down' : 'hold'; }
    }
    else if (rid === 'R1') {
      if (from.weight != null) { const add = Math.min(2 * inc, Math.max(inc, rule('ar.easyCapPct') * eff(from.weight))); to.weight = arHarder(doneId, from.weight, add, w.start); action = 'up'; }
      if (s === 'double') to.reps = Math.max(from.reps || lo2, lo2);
    }
    else if (rid === 'R2') {
      if (s === 'linear' && !big) { if (from.weight != null) { to.weight = arHarder(doneId, from.weight, inc, w.start); action = 'up'; } to.reps = lo2; }
      else if (allTopOf(hi2)) { if (from.weight != null) { to.weight = arHarder(doneId, from.weight, inc, w.start); action = 'up'; } to.reps = lo2; }
      else { to.reps = clamp(minGot + 1, lo2, hi2); action = to.reps !== from.reps ? 'reps' : 'hold'; }
    }
    if (r6 === 2) { cutTo(rule('ar.stall2Cut')); action = 'down'; rid = 'R6'; why = AR_REASON.R6a; }
    if (r6 === 3) { cutTo(rule('ar.stall3Cut')); if (['double', 'linear'].includes(s)) to.reps = lo2; action = 'down'; rid = 'R6'; why = AR_REASON.R6b; suggest = 'scheme'; }
  } else if (mode === 'dup') {
    const zones = rx.zones && rx.zones.length ? rx.zones : DUP_ZONES, zk = from.zone, zd = zones.find(z => z.key === zk) || zones[0];
    const zs = { ...((prev && prev.zones) || {}) };
    const best = bestE1(); if (best > 0) tm = Math.round(best * rule('ar.tmPct') * 10) / 10;
    let zw = from.weight, zr = from.reps || zd.repMin;
    if (holdOnly || ['R3', 'R4', 'R7', 'R9', 'DL'].includes(rid)) action = 'hold';
    else if (rid === 'R5' || rid === 'R8') { zw = arEasier(doneId, zw, rule(rid === 'R5' ? 'ar.missCut' : 'ar.painCut'), w.start); zr = zd.repMin; action = 'down'; }
    else if (rid === 'R1') { zw = arHarder(doneId, zw, Math.min(2 * inc, Math.max(inc, rule('ar.easyCapPct') * eff(zw))), w.start); action = 'up'; }
    else if (rid === 'R2') { if (allTopOf(zd.repMax)) { zw = arHarder(doneId, zw, inc, w.start); zr = zd.repMin; action = 'up'; } else { zr = clamp(minGot + 1, zd.repMin, zd.repMax); action = zr !== from.reps ? 'reps' : 'hold'; } }
    if (r6) { zw = arEasier(doneId, from.weight, rule(r6 === 3 ? 'ar.stall3Cut' : 'ar.stall2Cut'), w.start); zr = zd.repMin; action = 'down'; rid = 'R6'; why = r6 === 3 ? AR_REASON.R6b : AR_REASON.R6a; if (r6 === 3) suggest = 'scheme'; }
    zs[zd.key] = { weight: zw, reps: zr };
    if (tm) zones.forEach(z => { if (!zs[z.key] && z.pct) zs[z.key] = { weight: arRound(arFromEff(doneId, tm * z.pct / 100, w.start), doneId, -1), reps: z.repMin }; });
    zonesNext = zs; const zi = zones.findIndex(z => z.key === zd.key); zoneNext = zones[(zi + 1) % zones.length].key;
    to.weight = zw; to.reps = zr;
  } else if (mode === 'reps') {
    to.reps = from.reps;
    if (holdOnly || ['R3', 'R4', 'R9', 'DL'].includes(rid)) action = 'hold';
    else if (rid === 'R7') { if (tierMove(-1)) { to.reps = lo; action = 'tierDown'; why = AR_REASON.R7c; } }
    else if (rid === 'R8') { if (tierMove(-1)) { to.reps = lo; action = 'tierDown'; } else { to.reps = lo; action = to.reps !== from.reps ? 'reps' : 'hold'; } }
    else if (rid === 'R5') { if (minGot < lo && tierMove(-1)) { to.reps = lo; action = 'tierDown'; } else { to.reps = Math.max(lo, Math.min(from.reps || lo, minGot)); action = to.reps !== from.reps ? 'reps' : 'hold'; } }
    else if (rid === 'R1') { if (((from.reps || 0) >= hi || allTopOf(hi)) && tierMove(1)) { to.reps = lo; action = 'tierUp'; c.topRuns = 0; } else { to.reps = hi; action = to.reps !== from.reps ? 'reps' : 'hold'; } }
    else if (rid === 'R2') {
      if (allTopOf(hi)) { c.topRuns++; if (c.topRuns >= rule('ar.chainTopRuns') && tierMove(1)) { to.reps = lo; c.topRuns = 0; action = 'tierUp'; } else { to.reps = hi; action = 'hold'; if (!chain || chain.steps.indexOf(doneId) === chain.steps.length - 1) suggest = 'harder'; } }
      else { c.topRuns = 0; to.reps = clamp(minGot + 1, lo, hi); action = to.reps !== from.reps ? 'reps' : 'hold'; }
    }
    if (r6 === 2) { to.reps = lo; rid = 'R6'; why = AR_REASON.R6a; action = to.reps !== from.reps ? 'reps' : 'hold'; }
    if (r6 === 3) { rid = 'R6'; why = AR_REASON.R6b; if (tierMove(-1)) action = 'tierDown'; to.reps = lo; if (action !== 'tierDown') action = to.reps !== from.reps ? 'reps' : 'hold'; suggest = 'scheme'; }
  } else if (mode === 'timed') {
    const step = rule('ar.timedStep'), base0 = from.secs || lo;
    to.secs = base0;
    if (holdOnly || ['R3', 'R4', 'R9', 'DL'].includes(rid)) action = 'hold';
    else if (rid === 'R7') { if (tierMove(-1)) { to.secs = lo; action = 'tierDown'; why = AR_REASON.R7c; } }
    else if (rid === 'R8') { if (tierMove(-1)) { to.secs = lo; action = 'tierDown'; } else { to.secs = Math.max(5, Math.round(base0 * (1 - rule('ar.painCut')))); action = 'secs'; } }
    else if (rid === 'R5') { if (minGot < lo && tierMove(-1)) { to.secs = lo; action = 'tierDown'; } else { to.secs = Math.max(5, Math.min(base0, Math.max(lo, minGot))); action = to.secs !== base0 ? 'secs' : 'hold'; } }
    else if (rid === 'R1') { if (base0 >= hi && tierMove(1)) { to.secs = lo; action = 'tierUp'; } else { to.secs = Math.min(hi, Math.max(base0, minGot) + rule('ar.timedEasy')); action = to.secs !== base0 ? 'secs' : 'hold'; } }
    else if (rid === 'R2') { if (minGot >= hi && tierMove(1)) { to.secs = lo; action = 'tierUp'; } else { to.secs = Math.min(hi, Math.max(lo, minGot + step)); action = to.secs !== base0 ? 'secs' : 'hold'; if (minGot >= hi) suggest = 'harder'; } }
    if (r6 === 2) { to.secs = lo; rid = 'R6'; why = AR_REASON.R6a; action = to.secs !== base0 ? 'secs' : 'hold'; }
    if (r6 === 3) { rid = 'R6'; why = AR_REASON.R6b; if (tierMove(-1)) action = 'tierDown'; to.secs = lo; if (action !== 'tierDown') action = to.secs !== base0 ? 'secs' : 'hold'; suggest = 'scheme'; }
  } else if (mode === 'density') {
    const flip = prev ? prev.flip || 0 : 0, restStep = rule('ar.densityRest');
    if (holdOnly || ['R3', 'R4', 'R7', 'R9', 'DL', 'R2'].includes(rid)) action = 'hold';
    else if (rid === 'R1') { if (flip % 2 === 0 || !(from.rest > restStep)) { to.sets = from.sets + 1; action = 'sets'; } else { to.rest = from.rest - restStep; action = 'rest'; } c.flip = flip + 1; }
    else if (rid === 'R5' || rid === 'R8') { to.sets = Math.max(1, from.sets - 1); action = to.sets !== from.sets ? 'sets' : 'hold'; }
  }

  const reasonOf = () => {
    if (why) return why;
    if (rid === 'R4') return AR_REASON.R4(short); if (rid === 'R5') return mode === 'density' ? (failed ? 'Not every round got done' : 'Felt very hard') : AR_REASON.R5(short);
    if (rid === 'R1' && mode === 'density') return 'Felt easy';
    if (rid === 'R2' && mode === 'density') return 'About right: same again';
    if (rid === 'R7') return mode === 'weighted' || mode === 'dup' ? AR_REASON.R7 : AR_REASON.R7c;
    return AR_REASON[rid] || '';
  };
  const d = { slotId: px.slotId, exId: key, done: doneId, variant, scheme: rx.scheme, mode, ruleId: rid, action, from, to, reason: reasonOf() };
  if (suggest) d.suggest = suggest;
  if (hold !== undefined) d.hold = hold;
  if (bwNow != null) d.bw = bwNow;
  if (softHit) d.soft = true; // a miss that doesn't count toward a stall or toward R10
  // full next state for this variant (counters + values); choices (keep / own values) are applied by arApply
  d.next = { scheme: rx.scheme, ...c, ...(tm ? { tm } : {}), ...(zonesNext ? { zones: zonesNext, zoneNext } : {}) };
  if (w.plan.deload) d.next = prev ? { ...prev } : d.next;
  return d;
}

// All decisions for a workout. states: lift states before it (not changed here).
function arEvaluate(w, states) {
  const out = { decisions: [], misses: 0 };
  if (!w || !w.plan || !Array.isArray(w.plan.exercises) || !arOn()) return out;
  const sessEffort = arSessEffort(w), seen = new Set();
  w.plan.exercises.forEach(px => { if (!arActive(px.rx)) return; const d = arSlot(w, px, states, sessEffort, seen); if (d) out.decisions.push(d); });
  out.misses = out.decisions.filter(d => !d.soft && (['R4', 'R5'].includes(d.ruleId) || (d.ruleId === 'R6' && d.action === 'down'))).length;
  return out;
}

// What a decision leaves on the workout (the record), with the lifter's choice.
function arRecord(d, choice = {}) {
  const r = { slotId: d.slotId, exId: d.exId, done: d.done, variant: d.variant, mode: d.mode, ruleId: d.ruleId, action: d.action, from: d.from, to: d.to, reason: d.reason };
  if (d.suggest) r.suggest = d.suggest; if (d.soft) r.soft = true;
  if (choice.undone) r.undone = true;
  if (choice.set) r.set = choice.set;
  return r;
}
// The values the next session gets: the engine's, the lifter's own, or (kept) this session's.
function arChosen(d, choice = {}) { return choice.undone ? { ...d.from } : choice.set ? { ...d.to, ...choice.set } : { ...d.to }; }
// Applies a decision to the lift states (in place). marks: progression.marks (manual clears and resets).
function arApply(states, w, d, choice = {}, marks = {}) {
  const m = marks[d.exId] || {}, at = w.end || w.start;
  if (m.reset && m.reset >= at) return; // progression reset after this session
  const st = states[d.exId] || (states[d.exId] = { id: d.exId, v: {}, log: [] });
  if (!st.v) st.v = {}; if (!st.log) st.log = [];
  const prev = st.v[d.variant] || null, vals = arChosen(d, choice);
  // a workout from before Phase 5B has no tsig on its plan: the planned sets were the routine's own then
  const tid = w.templateId || '_', px0 = (w.plan.exercises || []).find(p => p.slotId === d.slotId), tsig = px0 ? px0.tsig || arTsig({ ...px0, exId: px0.base || px0.exId }) : null;
  const next = { ...d.next, ...(prev && prev.tmpl ? { tmpl: { ...prev.tmpl } } : { tmpl: {} }), at, workoutId: w.id };
  ['weight', 'reps', 'secs', 'tier', 'sets', 'rest'].forEach(k => { if (vals[k] !== undefined && vals[k] !== null) next[k] = vals[k]; });
  if (vals.zone && next.zones && (choice.set || choice.undone)) next.zones = { ...next.zones, [vals.zone]: { weight: vals.weight, reps: vals.reps } };
  if (tsig) next.tmpl[tid] = tsig;
  if (w.plan.deload && prev) { st.v[d.variant] = { ...prev }; } else st.v[d.variant] = next;
  st.lastAt = Math.max(st.lastAt || 0, w.start); st.lastWorkoutId = w.id; // replay runs in finish order: this is the latest
  if (d.bw != null) st.bw = d.bw;
  if (d.hold === null) delete st.hold;
  else if (d.hold && !(m.clear && m.clear >= at)) st.hold = d.hold;
  st.rev = RULES_REV;
  st.log.push({ at, workoutId: w.id, ruleId: d.ruleId, action: choice.undone ? 'kept' : d.action, variant: d.variant, from: d.from, to: vals });
  if (st.log.length > 6) st.log.splice(0, st.log.length - 6);
}

/* ---- replay (AD-6) ---- */
// Workouts the engine learns from: finished, with a plan, and not recorded with auto-regulation off.
function arHistory(workouts = S.workouts) {
  return Object.values(workouts || {}).filter(w => w && w.end && w.plan && Array.isArray(w.plan.exercises) && !(w.autoreg && w.autoreg.off))
    .sort((a, b) => (a.end - b.end) || (a.start - b.start) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
// One session's entry in the fatigue list (R10), or null when it says nothing about fatigue.
function arFatigueOf(w) {
  const ci = w.checkin || {}, eff = arSessEffort(w) ?? (ci.effort != null ? +ci.effort : null);
  if (eff == null && ci.body == null && !ci.offDay) return null;
  const f = { at: w.end, effort: eff ?? 0, body: ci.body ?? 1 }; if (ci.offDay) f.off = true; return f;
}
// Rebuilds every lift state from history. Returns { states, fatigue, records: { [workoutId]: decisions } }.
function arReplay(workouts = S.workouts, prog = S.progression) {
  const states = {}, fatigue = [], records = {}, marks = (prog && prog.marks) || {}, confirm = (S.settings.autoreg || {}).apply === 'confirm';
  arHistory(workouts).forEach(w => {
    const res = arEvaluate(w, states), old = (w.autoreg && w.autoreg.decisions) || [];
    records[w.id] = res.decisions.map(d => {
      // 'confirm' mode: a new decision waits as "keep current" until the lifter applies it
      const o = old.find(r => r.slotId === d.slotId && r.exId === d.exId), choice = o ? { undone: o.undone, set: o.set } : confirm && d.action !== 'hold' ? { undone: true } : {};
      arApply(states, w, d, choice, marks);
      return arRecord(d, choice);
    });
    const f = arFatigueOf(w); if (f) fatigue.push(f);
  });
  return { states, fatigue: fatigue.slice(-10), records };
}
// Rebuilds, then saves only what changed: lift states, the fatigue list, and each workout's record of what was
// decided from it (w.autoreg.decisions). Called after Finish, after a review answer, after a finished workout is
// edited or deleted, and after an import; everything it saves joins the undo step of whatever caused it.
function arRebuildSave() {
  const r = arReplay();
  const keys = new Set([...Object.keys(S.liftStates || {}), ...Object.keys(r.states)]); let n = 0;
  keys.forEach(k => {
    const a = S.liftStates[k], b = r.states[k];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) return;
    if (b) S.liftStates[k] = b; else delete S.liftStates[k];
    save('liftStates', k); n++;
  });
  Object.entries(r.records).forEach(([id, recs]) => {
    const w = S.workouts[id]; if (!w) return;
    if (!w.autoreg) { if (!recs.length) return; w.autoreg = { rev: RULES_REV, at: w.end, decisions: recs }; save('workouts', id); return; }
    if (JSON.stringify(w.autoreg.decisions || []) !== JSON.stringify(recs)) { w.autoreg.decisions = recs; w.autoreg.rev = RULES_REV; save('workouts', id); }
  });
  if (S.progression && JSON.stringify(S.progression.fatigue || []) !== JSON.stringify(r.fatigue)) { S.progression.fatigue = r.fatigue; save('progression', 'main'); }
  return n;
}

/* ---- session-level proposals: time fit (R9) and deload (R10) ---- */
// Minutes the lifter had: what they told the review, else the session's length rounded down to 5 min (10 min minimum).
function arHadSec(w) { const ci = w.checkin || {}; if (+ci.hadMin > 0) return Math.round(+ci.hadMin * 60); return Math.max(600, Math.floor((w.end - w.start) / 300000) * 300); }
// What this session asks of the routine and the weeks ahead, as proposals: [{ ruleId: 'R9' | 'R10', action, detail }].
function arSession(w, now = w.end || Date.now(), prog = S.progression) {
  const items = [], ci = w.checkin || {}, recs = (w.autoreg && w.autoreg.decisions) || [];
  // R9: ran out of time → fit the routine to the time the lifter actually had
  if (ci.stop === 'time' && w.templateId && workoutKind(w) !== 'mobility' && !w.daily) {
    const t = S.templates[w.templateId];
    if (!t) items.push({ ruleId: 'R9', action: 'saveFirst', detail: { templateId: w.templateId } });
    else {
      ensureSlots(t.exercises);
      const had = arHadSec(w), budget = Math.min(+t.capSec > 0 ? +t.capSec : Infinity, had);
      const fr = fitRoutine(t, budget, templatePace(t.id), now);
      items.push({ ruleId: 'R9', action: fr.auto.steps.length ? 'fit' : 'cap', detail: { templateId: t.id, budgetSec: budget, prevCap: +t.capSec > 0 ? +t.capSec : null, prevAuto: t.auto ? tfClone(t.auto) : null, auto: fr.auto, estSec: fr.estSec, baseSec: fr.baseSec, fits: fr.fits } });
    }
  }
  // R10: fatigue → propose a deload week (never applied without a yes)
  if (arOn() && !arDeloadOn(now, prog) && !(w.plan && w.plan.deload)) {
    const win = rule('ar.fatigueWindow'), recent = ((prog && prog.fatigue) || []).filter(f => f.at <= (w.end || now)).slice(-win);
    const hits = recent.filter(f => (+f.effort >= rule('ar.fatigueEffort') && +f.body === 2) || f.off).length;
    const misses = recs.filter(d => !d.soft && !d.undone && (['R4', 'R5'].includes(d.ruleId) || (d.ruleId === 'R6' && d.action === 'down'))).length;
    const last = prog && prog.deload, gapOk = !last || !last.to || dateKey(now) > dateKey(new Date(last.to + 'T12:00').getTime() + rule('ar.deloadGapDays') * DAY);
    const declined = workoutsSorted().filter(x => x.id !== w.id && x.end <= now).slice(0, 2).some(x => x.autoreg && (x.autoreg.session || []).some(s => s.ruleId === 'R10' && !s.accepted));
    const why = hits >= rule('ar.fatigueHits') ? 'fatigue' : misses >= rule('ar.fatigueSlots') ? 'misses' : null;
    if (why && gapOk && !declined) {
      const from = dateKey(now), toD = new Date(now); toD.setDate(toD.getDate() + rule('ar.deloadDays') - 1);
      items.push({ ruleId: 'R10', action: 'deload', detail: { from, to: dateKey(toD), reason: why === 'fatigue' ? 'Hard or off sessions, twice in your last three' : `${misses} lifts missed reps today`, load: rule('ar.deloadLoad'), accessory: rule('ar.deloadAccessory') } });
    }
  }
  return items;
}
// Puts an accepted proposal into effect / takes it back. Saves what it changes (not the workout).
function arSessionApply(it) {
  if (it.ruleId === 'R9' && it.detail && S.templates[it.detail.templateId] && it.action !== 'saveFirst') {
    const t = S.templates[it.detail.templateId]; t.capSec = it.detail.budgetSec; t.auto = tfClone(it.detail.auto); t.updatedAt = Date.now(); save('templates', t.id);
  }
  if (it.ruleId === 'R10') { S.progression.deload = { from: it.detail.from, to: it.detail.to, reason: it.detail.reason, accepted: true }; save('progression', 'main'); }
}
function arSessionRevert(it) {
  if (it.ruleId === 'R9') { const t = S.templates[it.detail.templateId]; if (t) { if (it.detail.prevCap) t.capSec = it.detail.prevCap; else delete t.capSec; if (it.detail.prevAuto) t.auto = tfClone(it.detail.prevAuto); else delete t.auto; t.updatedAt = Date.now(); save('templates', t.id); } }
  if (it.ruleId === 'R10') { S.progression.deload = null; save('progression', 'main'); }
}
// Works the proposals out again for w (the session just finished, or just answered about) and stores them on
// w.autoreg.session. A proposal already answered (applied, declined, undone) keeps its answer. In 'auto' mode a time
// fit is applied straight away, with Undo on the Next time card; a deload always waits for a yes.
function arSessionSync(w, now = Date.now()) {
  if (!w || !w.end || !w.plan) return false;
  const old = (w.autoreg && w.autoreg.session) || [], auto = arOn() && (S.settings.autoreg || {}).apply !== 'confirm';
  const latest = !workoutsSorted().some(x => x.id !== w.id && x.end > w.end && x.templateId === w.templateId);
  const fresh = arSession(w, w.end), out = [];
  ['R9', 'R10'].forEach(rid => {
    const o = old.find(s => s.ruleId === rid), f = fresh.find(s => s.ruleId === rid);
    if (o && (o.accepted || o.undone || o.declined)) { out.push(o); return; } // answered: it stands (Undo takes it back)
    if (!f) return;
    const it = { ruleId: rid, action: f.action, detail: f.detail, accepted: false };
    if (rid === 'R9' && auto && latest && f.action !== 'saveFirst' && arOn()) { arSessionApply(it); it.accepted = true; it.auto = true; }
    out.push(it);
  });
  if (JSON.stringify(old) === JSON.stringify(out)) return false;
  if (!w.autoreg) w.autoreg = { rev: RULES_REV, at: w.end, decisions: [] };
  if (out.length) w.autoreg.session = out; else delete w.autoreg.session;
  save('workouts', w.id); return true;
}
// The one call the screens make: rebuild every lift state, then this session's proposals.
function arSync(w) { arRebuildSave(); if (w && S.workouts[w.id]) arSessionSync(S.workouts[w.id]); }
// Phase 5A hook (ui/review.js): an answer was stored, so the next session follows it.
function arAfterReview(w) { arSync(w); }

/* ---- the lifter's say on a decision or proposal ---- */
// The workout whose decision is the latest one for a lift (only that one can be changed).
function arIsLatest(w, d) { const st = S.liftStates[d.exId]; return !!st && st.lastWorkoutId === w.id; }
// Keep this session's prescription instead of the change (undone: true), take the change after all (false), or
// type your own next values (set: { weight?, reps?, secs? }).
function arChoose(w, slotId, choice) {
  const r = w && w.autoreg && (w.autoreg.decisions || []).find(x => x.slotId === slotId); if (!r) return false;
  delete r.undone; delete r.set;
  if (choice && choice.undone) r.undone = true;
  if (choice && choice.set) r.set = choice.set;
  save('workouts', w.id); arRebuildSave(); return true;
}
function arUndoDecision(w, slotId) { return arChoose(w, slotId, { undone: true }); }
// Apply (yes = true), decline, or undo a session proposal by index.
function arAnswerSession(w, i, yes) {
  const it = w && w.autoreg && (w.autoreg.session || [])[i]; if (!it) return false;
  if (yes && !it.accepted) { arSessionApply(it); it.accepted = true; delete it.undone; delete it.declined; }
  else if (!yes && it.accepted) { arSessionRevert(it); it.accepted = false; it.undone = true; delete it.auto; }
  else if (!yes) it.declined = true;
  save('workouts', w.id); return true;
}
// Manual marks: clear a pain/form hold, or start a lift's progression over (from the routine's own sets).
function arMark(exId, kind, now = Date.now()) {
  const p = S.progression; p.marks = p.marks || {}; p.marks[exId] = { ...(p.marks[exId] || {}), [kind]: now };
  save('progression', 'main'); arRebuildSave();
  if (kind === 'clear' && S.liftStates[exId] && S.liftStates[exId].hold) { delete S.liftStates[exId].hold; save('liftStates', exId); }
}
// Phase 5A hook (domain/review.js applyReviewAct): on a lift the engine drives, "lower it 5 / 10 %" and "make today's
// weight the plan" set the next prescription in the lift state; the routine's own sets stay as written.
function arReviewAct(w, f, a, x) {
  if (!arOn() || !['lower5', 'lower10', 'adoptLoad', 'adoptReps'].includes(a.act)) return null;
  const px = evPlanSlot(w, f.slotId); if (!px || !arActive(px.rx) || !x || !arActive(x.rx)) return null;
  const r = w.autoreg && (w.autoreg.decisions || []).find(d => d.slotId === f.slotId); if (!r || !arIsLatest(w, r)) return null;
  const name = exById(r.done || r.exId).name, d = evDone(w, f.slotId), did = [...d.byP.values()].filter(isWorkingSet);
  const set = {}; let text = '';
  if (a.act === 'lower5' || a.act === 'lower10') {
    if (r.from.weight == null) return null;
    const pct = a.act === 'lower5' ? 0.05 : 0.10; let nw = arEasier(r.done, r.from.weight, pct, w.start);
    if (exById(r.done).type !== 'abw' && nw >= r.from.weight) nw = arRound(r.from.weight - arStep(r.done), r.done, -1);
    if (nw === r.from.weight) return null;
    set.weight = nw; text = `${name}: ${fmtW(nw)} next time (${a.act === 'lower5' ? 5 : 10} % lighter)`;
  } else if (a.act === 'adoptLoad') {
    const ws = did.map(s => +s.weight).filter(v => v >= 0 && isFinite(v)); if (!ws.length || r.from.weight == null) return null;
    set.weight = Math.max(...ws); text = `${name}: ${fmtW(set.weight)} is the plan from next time`;
  } else {
    const rs = did.map(s => +s.reps || 0).filter(v => v > 0); if (!rs.length) return null;
    if (r.mode === 'timed') set.secs = Math.min(...rs); else set.reps = Math.min(...rs);
    text = `${name}: today's ${r.mode === 'timed' ? 'hold' : 'reps'} are the plan from next time`;
  }
  delete r.undone; r.set = set; // saved with the workout by the caller; arAfterReview rebuilds the states
  return { text };
}

/* ---- composing the next workout (AD-4: routine ⊕ fit ⊕ lift state) ---- */
// When this lift was last trained (finished workouts, any routine), or null.
function arLastTrained(exId, before = Date.now()) {
  const h = exHistory(exId, before); const hit = h.find(e => e.sets.some(s => isWorkingSet(s)));
  return hit ? hit.workout.start : null;
}
// exs: the routine's exercises with the time fit applied (composeRoutine). Returns { exercises, blocks, deload }.
// Each changed slot gets adj: { rules, text } (the logger's "Auto" badge); every slot gets tsig (its routine signature).
function arCompose(exs, t, opts = {}) {
  const now = opts.now ?? Date.now(), out = tfClone(exs || []), blocks = tfClone(opts.blocks || (t && t.blocks) || []);
  const tid = (t && t.id) || '_', on = arOn(), deload = on && arDeloadOn(now);
  const roles = slotRoles(out, blocks), first = {};
  out.forEach((x, i) => {
    x.tsig = arTsig(x);
    if (!on || slotLocked(x)) return;
    const notes = [], rules = [];
    if (arActive(x.rx)) {
      const key = x.exId, variant = arVariant(x.rx), st = S.liftStates[key], vs = st && st.v && st.v[variant];
      const own = vs && vs.tmpl && vs.tmpl[tid], useState = vs && !(own && own !== x.tsig); // the routine was edited since: it wins
      const ws = (x.sets || []).filter(isWorkingSet), tw = ws.reduce((m, s) => s.weight != null && +s.weight > m ? +s.weight : m, 0);
      const mode0 = arMode(x.rx, exById(key)), sk = key + '#' + variant;
      if (x.rx.scheme === 'dup' && mode0 === 'dup') {
        const zones = x.rx.zones && x.rx.zones.length ? x.rx.zones : DUP_ZONES, zk = useState && vs.zoneNext ? vs.zoneNext : zones[0].key, zd = zones.find(z => z.key === zk) || zones[0], zs = useState && vs.zones && vs.zones[zd.key];
        const proto = ws[0] || { type: 'N', weight: null, reps: zd.repMin }, warm = (x.sets || []).filter(s => s.type === 'W');
        const zw = zs ? zs.weight : useState && vs.tm && zd.pct ? arRound(arFromEff(key, vs.tm * zd.pct / 100, now), key, -1) : proto.weight;
        x.sets = [...warm, ...Array.from({ length: zd.sets || ws.length || 3 }, () => ({ type: proto.type === 'F' ? 'N' : proto.type || 'N', weight: zw ?? null, reps: zs ? zs.reps : zd.repMin }))];
        x.zone = zd.key; notes.push(({ H: 'Heavy', M: 'Moderate', L: 'Light' }[zd.key] || zd.key) + ' day');
        if (useState && vs.workoutId) rules.push('state');
      } else if (useState && !first[sk]) {
        const mode = arMode(x.rx, exById(vs.tier || key));
        if (vs.tier && vs.tier !== key && (mode === 'reps' || mode === 'timed')) { x.base = key; x.exId = vs.tier; notes.push(exById(vs.tier).name); }
        if (mode === 'weighted' && vs.weight != null) {
          const ratio = tw > 0 ? vs.weight / tw : null;
          x.sets.forEach(s => { if (isWorkingSet(s)) { s.weight = vs.weight; if (vs.reps != null) s.reps = vs.reps; } else if (s.type === 'W' && ratio && s.weight != null) s.weight = Math.min(vs.weight, arRound(+s.weight * ratio, key, -1)); });
        } else if (mode === 'weighted' && vs.reps != null) x.sets.forEach(s => { if (isWorkingSet(s)) s.reps = vs.reps; });
        else if (mode === 'reps' && vs.reps != null) x.sets.forEach(s => { if (isWorkingSet(s)) s.reps = vs.reps; });
        else if (mode === 'timed' && vs.secs != null) x.sets.forEach(s => { if (isWorkingSet(s)) s.reps = vs.secs; });
        else if (mode === 'density') {
          const b = blockOf(x.slotId, blocks);
          if (b && vs.sets) b.rounds = vs.sets;
          else if (vs.sets) { const proto = ws[ws.length - 1] || { type: 'N', weight: null, reps: null }; const n = ws.length; if (vs.sets > n) for (let k = n; k < vs.sets; k++) x.sets.push({ ...proto }); else if (vs.sets < n) { let drop = n - vs.sets; for (let k = x.sets.length - 1; k >= 0 && drop > 0; k--) if (isWorkingSet(x.sets[k])) { x.sets.splice(k, 1); drop--; } } }
          if (vs.rest != null && !b) x.restSec = vs.rest;
        }
        if (arTsig(x) !== x.tsig || x.restSec !== exs[i].restSec || x.base) rules.push('state');
        first[sk] = { ratio: tw > 0 && vs.weight != null ? vs.weight / tw : null };
      } else if (first[sk] && first[sk].ratio) {
        const r = first[sk].ratio; // same lift again with the same prescription: scaled like the first slot
        x.sets.forEach(s => { if (s.weight != null && (isWorkingSet(s) || s.type === 'W')) s.weight = arRound(+s.weight * r, key, r >= 1 ? 1 : -1); });
        rules.push('state');
      }
      if (!first[sk]) first[sk] = { ratio: null };
      if (st && st.hold) notes.push(st.hold.reason === 'pain' ? 'on a pain hold' : 'form first');
      // R11 layoff: lighter after a break
      const last = Math.max(arLastTrained(key, now) || 0, arLastTrained(x.exId, now) || 0) || null;
      if (last) {
        const days = (now - last) / DAY, cut = days > rule('ar.layoff2Days') ? rule('ar.layoff2Cut') : days > rule('ar.layoffDays') ? rule('ar.layoffCut') : 0;
        if (cut) {
          const ex = exById(x.exId), m = arMode(x.rx, ex);
          x.sets.forEach(s => {
            if (!(isWorkingSet(s) || s.type === 'W')) return;
            if ((m === 'weighted' || m === 'dup') && s.weight != null) s.weight = arEasier(x.exId, s.weight, cut, now);
            else if ((m === 'reps' || m === 'timed') && isWorkingSet(s) && +s.reps > 0) s.reps = Math.max(1, Math.round(+s.reps * (1 - cut)));
          });
          rules.push('R11'); notes.push(`back after ${Math.floor(days)} days: −${Math.round(cut * 100)} %`);
        }
      }
    }
    // deload week: −10 % load on every lift, −40 % of accessory sets
    if (deload && ['main', 'secondary', 'accessory', 'skill'].includes(roles[i])) {
      const ex = exById(x.exId);
      if (['wr', 'bww', 'abw'].includes(ex.type)) x.sets.forEach(s => { if (s.weight != null && s.type !== 'D') s.weight = arEasier(x.exId, s.weight, rule('ar.deloadLoad'), now); });
      if (roles[i] === 'accessory') { const wk = x.sets.filter(isWorkingSet).length, keep = Math.max(1, Math.round(wk * (1 - rule('ar.deloadAccessory')))); let drop = wk - keep; for (let k = x.sets.length - 1; k >= 0 && drop > 0; k--) if (isWorkingSet(x.sets[k])) { x.sets.splice(k, 1); drop--; } }
      rules.push('DL'); notes.push('deload week');
    }
    if (rules.length) x.adj = { rules, text: notes.join(' · ') };
  });
  return { exercises: out, blocks, deload };
}
// Planned working sets still undone in a live workout (sets the plan prescribed, by slot and index).
function arUndonePlanned(w) {
  if (!w || !w.plan) return 0; let n = 0;
  w.plan.exercises.forEach(px => {
    const x = (w.exercises || []).find(y => y.slotId === px.slotId);
    (px.sets || []).forEach((s, i) => { if (!isWorkingSet(s)) return; const d = x && x.sets.some(z => z.p === i && z.done); if (!d) n++; });
  });
  return n;
}

/* ---- words ---- */
// "185 lbs × 8" / "0:40 holds" / "Knee Push-Up × 8" for a decision's from / to values.
function arValText(d, v) {
  const ex = exById(v.tier || d.done || d.exId), bits = [];
  if (v.tier && v.tier !== (d.done || d.exId)) bits.push(ex.name);
  if (d.mode === 'weighted' || d.mode === 'dup') { if (v.weight != null) bits.push(evLoadText(ex.type, v.weight)); if (v.reps != null) bits.push('× ' + v.reps); }
  else if (d.mode === 'timed' || (v.secs != null && v.reps == null)) { if (v.secs != null) bits.push(fmtDur(v.secs) + ' holds'); }
  else if (d.mode === 'reps') { if (v.reps != null) bits.push('× ' + v.reps); }
  else if (d.mode === 'density') { bits.push(evPlural(v.sets, 'round')); if (v.rest != null) bits.push(v.rest + ' s rest'); }
  return bits.join(' ');
}
// One line for the Next time card: { name, text, tone: 'up' | 'down' | 'hold', changed }.
function arDecisionText(d) {
  const name = exById(d.exId).name, vals = arChosen({ from: d.from, to: d.to }, { undone: d.undone, set: d.set });
  const a = arValText(d, d.from), b = arValText(d, vals), changed = a !== b;
  const tone = !changed ? 'hold' : ['up', 'tierUp'].includes(d.action) && !d.set ? 'up' : d.set ? (vals.weight != null && d.from.weight != null && vals.weight > d.from.weight ? 'up' : 'down') : ['reps', 'secs', 'sets', 'rest'].includes(d.action) ? ((vals.reps ?? vals.secs ?? vals.sets ?? 0) >= (d.from.reps ?? d.from.secs ?? d.from.sets ?? 0) ? 'up' : 'down') : 'down';
  return { name, text: changed ? `${a} → ${b}` : `${b || 'same'} again`, tone, changed };
}
function arSessionText(it) {
  const d = it.detail || {}, t = d.templateId ? S.templates[d.templateId] : null, m = s => Math.round(s / 60);
  if (it.ruleId === 'R9') {
    if (it.action === 'saveFirst') return { title: 'Ran out of time', text: 'Save this as your own routine and the app can fit it to the time you have.' };
    const steps = (d.auto && d.auto.steps) || [], n = { F1: 0, F2: 0, F3: 0, F4: 0 }; steps.forEach(s => { n[s.f]++; });
    const bits = []; if (n.F1) bits.push('shorter rests on ' + evPlural(n.F1, 'lift')); if (n.F2) bits.push(evPlural(n.F2, 'superset')); if (n.F3) bits.push(evPlural(n.F3, 'set') + ' trimmed'); if (n.F4) bits.push(evPlural(n.F4, 'accessory', 'accessories') + ' dropped');
    return { title: `Fit ${t ? t.name : 'the routine'} to ${m(d.budgetSec)} min`, text: (bits.length ? bits.join(', ') : 'it already fits; the cap is set') + (d.fits === false ? '. Still a little over: main lifts are never cut.' : '') };
  }
  return { title: 'Deload week?', text: `${d.reason}. A week at −${Math.round(d.load * 100)} % load and fewer accessory sets (${d.from.slice(5)} to ${d.to.slice(5)}).` };
}
