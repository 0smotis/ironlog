/* ---------- session review, part 1: evaluate → flag (MASTER_PLAN §3.12, §4.6.1–4.6.4, §4.6.8; Phase 5A) ---------- */
// evaluate(w) compares a finished workout with the plan frozen on it when it started: sets done, reps (or seconds)
// against the planned floor, weight against the planned weight, effort against the target, time against the cap.
// It returns { rev, verdict, work, findings } and changes nothing; domain/review.js stores it on the workout as
// w.review, picks the questions and turns the answers into causes. Everything here is DOM-free.
//
//   work     plan adherence 0..1: mean over the planned working sets of min(done, floor) ÷ floor (0 for a set not done)
//   verdict  'above' | 'onPlan' | 'below' | 'wellBelow'
//   Finding  { key: `${code}:${slotId | 'session'}`, code, sev: 1 note · 2 watch · 3 flag, slotId?, exId? (the lift
//              actually done), n?, ev?: Evidence[], cause?, src?, block? (the interval block a finding sums up) }
//   n        { sets: [done, planned], reps: [done, planned], load: [done, planned] (as entered, lbs), basis: 'plan' | 'last',
//              q: 'sec' | 'dist' (reps holds seconds or miles), at: weight the short reps were done at,
//              slots: [short, started], sec: [took, limit], rpe: last-set effort, runs: sessions in a row }
// Only working sets count: warm-ups (W) and drop sets (D) are left out, as everywhere else.
const EV_REV = 1;
// Thresholds, under stable keys; progression.overrides can replace any of them (like EST_RULES in domain/timefit.js).
const EV_RULES = {
  'ev.wellBelow': 0.6, 'ev.below': 0.9,             // verdict: work ≤ 0.60 well below, < 0.90 below
  'ev.half': 0.5, 'ev.halfMin': 3,                  // repsHalf: ≤ 50 % of the planned reps and at least 3 reps short
  'ev.minorReps': 2, 'ev.minorTimed': 0.1,          // a minor miss: one set, 1–2 reps; timed sets up to 10 %
  'ev.loadTol': 0.05, 'ev.loadFlag': 0.1,           // a weight difference counts from 5 % (and one loadable step); flag at 10 %
  'ev.overReps': 2, 'ev.overTimed': 0.2,            // above: every set ≥ ceiling + 2 reps (timed: + 20 %)
  'ev.grindOver': 1, 'ev.grindRpe': 9.5, 'ev.easyUnder': 2, 'ev.lowRpe': 7,
  'ev.fade': 0.7, 'ev.repeatN': 3,
  'ev.compWatch': 0.8, 'ev.compFlag': 0.5, 'ev.sysSlots': 3,
  'ev.capHit': 0.95, 'ev.overEst': 1.15, 'ev.restLong': 1.5, 'ev.restShort': 0.6, 'ev.breakSec': 900, 'ev.burstSec': 5,
  'ev.layoffDays': 14, 'ev.bwUp': 0.03, 'ev.painDays': 14,
  'ev.maxQ': 3, 'ev.askDays': 7, 'ev.muteDays': 30, 'ev.maxFindings': 12, 'ev.dailyAsk': 0.5,
};
function evRule(k) { const o = S.progression && S.progression.overrides, v = o && o[k]; return typeof v === 'number' && isFinite(v) ? v : EV_RULES[k]; }

// Codes that make a slot's shortfall; the order findings of equal weight are listed in.
const EV_SHORT = ['skipped', 'setsShort', 'repsShort', 'repsHalf', 'loadDown'];
const EV_CODES = ['cutShort', 'systemic', 'lowCompletion', 'repeatSkip', 'repeatShort', 'skipped', 'repsHalf', 'repsShort', 'setsShort', 'loadDown', 'swapped', 'grind', 'overTime', 'above', 'easy', 'strongDay'];
const EV_ROLE_ORDER = { main: 0, secondary: 1, skill: 2, accessory: 3, conditioning: 4, prep: 5, mobility: 5 };
const EV_LOADED = ['wr', 'bww', 'abw'];

function evMedian(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function evRound(v) { return Math.round(v * 100) / 100; }
// The weight a set really moves: bodyweight lifts add (or, when assisted, subtract) what was entered.
function evEff(type, weight, at) { return effWeight({ weight }, { type }, at); }
function evRpe(s) { return s.type === 'F' ? 10 : s.rpe != null && s.rpe !== '' && isFinite(+s.rpe) ? +s.rpe : null; }
function evPlanSlot(w, slotId) { return w && w.plan && slotId ? (w.plan.exercises || []).find(p => p.slotId === slotId) || null : null; }
// Smallest change in weight that can actually be loaded for a lift (lbs).
function evStep(exId) {
  const m = exMeta(exId), inc = S.settings.increments || {}, plates = (S.settings.plates || []).filter(p => +p > 0);
  const pair = plates.length ? 2 * Math.min(...plates) : 5;
  if (m.load === 'barbell') return pair;
  if (m.load === 'dumbbell' || m.load === 'kettlebell') return +inc.dumbbell > 0 ? +inc.dumbbell : 5;
  if (m.load === 'machine' || m.load === 'cable') return +inc.machine > 0 ? +inc.machine : 5;
  return Math.min(pair, 5);
}
// The done sets of one slot: byP = planned-set index → the set logged for it; extra = working sets added on top.
function evDone(w, slotId) {
  const out = { x: null, byP: new Map(), extra: 0 };
  (w.exercises || []).forEach(x => {
    if (!slotId || x.slotId !== slotId) return; if (!out.x) out.x = x;
    (x.sets || []).forEach(s => { if (!s.done) return; if (s.p != null && !out.byP.has(s.p)) out.byP.set(s.p, s); else if (isWorkingSet(s)) out.extra++; });
  });
  return out;
}
function evSlotDoneN(w, px) { const d = evDone(w, px.slotId); let n = 0; (px.sets || []).forEach((s, i) => { if (isWorkingSet(s) && d.byP.has(i)) n++; }); return n; }

// What each planned set asks for: [{ i, working, q: 'reps' | 'sec' | 'dist' | null, floor, ceil, load, basis }].
// Rep ranges (a target with repMin < repMax) score against the bottom of the range, so anything inside it is on plan;
// otherwise floor = ceiling = the planned reps (blank: rx.repMin; neither: the set is scored on being done).
// load is the planned weight as entered; blank falls back to the same working set the last time the lift was done.
function evTargets(px, last) {
  const type = exById(px.exId).type, rx = px.rx || null;
  const zone = rx && rx.scheme === 'dup' && px.zone && Array.isArray(rx.zones) ? rx.zones.find(z => z.key === px.zone) : null;
  const src = zone || (rx && rx.scheme && rx.scheme !== 'none' && rx.scheme !== 'dup' ? rx : null);
  const lo = src ? +src.repMin || 0 : 0, hi = src ? +src.repMax || 0 : 0, ranged = lo > 0 && hi > lo;
  let k = -1;
  return (px.sets || []).map((s, i) => {
    const working = isWorkingSet(s), t = { i, working, q: null, floor: null, ceil: null, load: null, basis: null };
    if (!working) return t; k++;
    if (type === 'dd' && +s.weight > 0) { t.q = 'dist'; t.floor = t.ceil = +s.weight; return t; }
    const planned = +s.reps > 0 ? +s.reps : 0;
    t.q = type === 'dur' || type === 'dd' ? 'sec' : 'reps';
    if (ranged) { t.floor = planned ? Math.min(lo, planned) : lo; t.ceil = Math.max(hi, planned); }
    else if (planned) t.floor = t.ceil = planned;
    else if (lo > 0) t.floor = t.ceil = lo;
    else t.q = null;
    if (EV_LOADED.includes(type)) {
      if (s.weight != null && s.weight !== '') { t.load = +s.weight; t.basis = 'plan'; }
      else { const ls = last && last[k]; if (ls && ls.weight != null) { t.load = +ls.weight; t.basis = 'last'; } }
    }
    return t;
  });
}
// Is the done weight lighter (−1) or heavier (+1) than planned by enough to count: 5 % and one loadable step.
function evLoadCmp(type, exId, planned, done, at) {
  const P = evEff(type, planned, at), D = evEff(type, done, at), need = Math.max(evRule('ev.loadTol') * Math.abs(P), evStep(exId) * 0.999);
  return { dir: P - D >= need ? -1 : D - P >= need ? 1 : 0, rel: P > 0 ? (P - D) / P : 0 };
}

// The earlier sessions that planned a lift (newest first, at most repeatN − 1), re-evaluated: was it short at
// severity 3, and was that explained by an answer that doesn't count against the lift. Memoised in core/derived.
function evTrend(exId, before, excludeId) {
  const c = derivedCache(), m = c.evTrend || (c.evTrend = new Map()), k = exId + '|' + before + '|' + excludeId;
  if (m.has(k)) return m.get(k);
  const out = [], want = evRule('ev.repeatN') - 1;
  for (const pw of derivedSorted()) {
    if (out.length >= want) break;
    if (pw.start >= before || pw.id === excludeId || !pw.plan) continue;
    const ids = (pw.plan.exercises || []).filter(p => p.exId === exId).map(p => p.slotId); if (!ids.length) continue;
    const r = evaluate(pw, { shallow: true }); if (!r) continue;
    const fs = r.findings.filter(f => ids.includes(f.slotId) && f.code !== 'skipped' && EV_SHORT.includes(f.code)), stored = (pw.review && pw.review.findings) || [];
    out.push({ id: pw.id, at: pw.start, short: fs.some(f => f.sev >= 3), explained: fs.some(f => { const s = stored.find(x => x.key === f.key); return !!s && ['time', 'equipment', 'onPurpose'].includes(s.cause); }) });
  }
  m.set(k, out); return out;
}
// Earlier runs of the same routine that planned this slot, newest first.
function evPriorRuns(w, slotId, n) {
  const out = []; if (!w.templateId) return out;
  for (const pw of derivedSorted()) {
    if (out.length >= n) break;
    if (pw.start >= w.start || pw.id === w.id || pw.templateId !== w.templateId) continue;
    const px = evPlanSlot(pw, slotId); if (px) out.push({ w: pw, px });
  }
  return out;
}

function evaluate(w, ctx = {}) {
  if (!w || !w.plan || !Array.isArray(w.plan.exercises) || !w.plan.exercises.length) return null;
  const pxs = w.plan.exercises, blocks = w.plan.blocks || w.blocks || [], roles = slotRoles(pxs, blocks);
  const at = w.start, end = w.end || Date.now(), deep = !ctx.shallow, deload = !!w.plan.deload;
  const mobility = workoutKind(w) === 'mobility', setsOnly = !!w.daily || mobility, repeatN = evRule('ev.repeatN');

  /* ---- timing: when each set was ticked ---- */
  let doneN = 0; const stamps = [];
  (w.exercises || []).forEach(x => (x.sets || []).forEach(s => { if (!s.done) return; doneN++; if (+s.doneAt > 0) stamps.push(+s.doneAt); }));
  stamps.sort((a, b) => a - b);
  const gaps = stamps.slice(1).map((t, i) => (t - stamps[i]) / 1000);
  // ticked in a burst (or no times at all): nothing can be said about rest or the cap
  const noTiming = stamps.length < 2 || stamps.length < doneN * 0.8 || gaps.filter(g => g < evRule('ev.burstSec')).length * 2 >= gaps.length;

  /* ---- every planned slot against what was logged for it ---- */
  const slots = pxs.map((px, i) => {
    const role = roles[i], block = blockOf(px.slotId, blocks), d = evDone(w, px.slotId);
    const exId = d.x ? d.x.exId : px.exId, swapped = !!d.x && d.x.exId !== px.exId, type = exById(px.exId).type;
    const mode = block && block.kind === 'amrap' ? 'none' : setsOnly || block || swapped || role === 'prep' || role === 'mobility' ? 'sets' : 'full';
    const hist = exHistory(px.exId, at, w.id), last = hist.length ? hist[0] : null;
    const sl = { px, i, role, block, slotId: px.slotId, exId, swapped, mode, type, x: d.x, extra: d.extra, last, rows: [], planned: 0, done: 0, f: [], ev: [] };
    evTargets(px, last ? last.sets.filter(isWorkingSet) : null).forEach(t => {
      if (!t.working) return; sl.planned++;
      const s = d.byP.get(t.i) || null; if (s) sl.done++;
      let score = s ? 1 : 0, got = null, short = 0;
      if (s && mode === 'full' && t.q && t.floor > 0) { got = t.q === 'dist' ? +s.weight || 0 : +s.reps || 0; score = Math.min(got, t.floor) / t.floor; short = Math.max(0, t.floor - got); }
      sl.rows.push({ t, s, score, got, short });
    });
    sl.work = sl.planned ? sl.rows.reduce((a, r) => a + r.score, 0) / sl.planned : null;
    return sl;
  });

  // The planned working sets in the order a session runs them: supersets and blocks go round by round.
  const seq = [];
  for (let i = 0; i < slots.length; i++) {
    const a = slots[i]; let j = i;
    const same = k => a.block ? slots[k].block === a.block : !!a.px.ss && !slots[k].block && slots[k].px.ss === a.px.ss;
    while (j + 1 < slots.length && same(j + 1)) j++;
    const g = slots.slice(i, j + 1).filter(s => s.mode !== 'none'), rounds = Math.max(0, ...g.map(s => s.rows.length));
    for (let r = 0; r < rounds; r++) g.forEach(s => { if (s.rows[r]) seq.push(s.rows[r]); });
    i = j;
  }
  let lastDone = -1; seq.forEach((r, k) => { if (r.s) lastDone = k; });
  const total = seq.length, firstUndone = seq.findIndex(r => !r.s), doneAll = seq.filter(r => r.s).length;
  const tail = firstUndone >= 0 && firstUndone > lastDone; // everything left undone sits at the end
  const work = total ? seq.reduce((a, r) => a + r.score, 0) / total : null, comp = total ? doneAll / total : null;

  const findings = [];
  const add = (sl, code, sev, n, more) => {
    const f = { key: code + ':' + (sl ? sl.slotId : 'session'), code, sev };
    if (sl) { f.slotId = sl.slotId; f.exId = sl.exId; sl.f.push(f); }
    if (n) f.n = n; if (more) Object.assign(f, more);
    findings.push(f); return f;
  };
  // seconds of rest before each set of a slot after its first: the gap between ticks minus the set's own work
  const rests = sl => {
    if (noTiming || !sl.x || sl.px.ss || sl.block) return [];
    const ts = (sl.x.sets || []).filter(s => s.done && +s.doneAt > 0).sort((p, q) => p.doneAt - q.doneAt), out = [];
    for (let k = 1; k < ts.length; k++) { const g = (ts[k].doneAt - ts[k - 1].doneAt) / 1000; if (g <= evRule('ev.breakSec')) out.push(Math.max(0, g - tfSetWork(ts[k], sl.x))); }
    return out;
  };
  // joints named in a pain answer lately
  const sore = new Set();
  if (deep) for (const pw of derivedSorted()) {
    if (pw.start >= at || pw.id === w.id) continue; if (at - pw.start > evRule('ev.painDays') * DAY) break;
    ((pw.review && pw.review.answers) || []).forEach(a => (a.joints || []).forEach(j => sore.add(j.area)));
    ((pw.checkin && pw.checkin.joints) || []).forEach(j => sore.add(j.area));
  }

  /* ---- interval blocks: rounds done ÷ rounds planned, one finding for the block (AMRAP is never short) ---- */
  const seenBlocks = new Set();
  slots.forEach(sl => {
    const b = sl.block; if (!b || sl.mode === 'none' || seenBlocks.has(b)) return; seenBlocks.add(b);
    const mine = slots.filter(s => s.block === b), planned = mine.reduce((a, s) => a + s.planned, 0), done = mine.reduce((a, s) => a + s.done, 0);
    if (!planned || mobility) return;
    if (!done) add(sl, 'skipped', 2, { sets: [0, planned] }, { block: b.id });
    else if (done < planned) add(sl, 'setsShort', done * 2 <= planned ? 3 : 2, { sets: [done, planned] }, { block: b.id });
  });

  /* ---- per slot ---- */
  slots.forEach(sl => {
    if (sl.mode === 'none' || sl.block || !sl.planned || mobility) return;
    const low = sl.role === 'prep' || sl.role === 'mobility';
    if (!sl.done) add(sl, 'skipped', low ? 1 : !setsOnly && ['main', 'secondary', 'skill'].includes(sl.role) ? 3 : 2);
    else {
      if (sl.swapped) { let again = false; if (deep) { const pr = evPriorRuns(w, sl.slotId, 1)[0]; if (pr) { const x = evDone(pr.w, sl.slotId).x; again = !!x && x.exId !== pr.px.exId; } } add(sl, 'swapped', again ? 2 : 1); }
      if (sl.done < sl.planned && !setsOnly) add(sl, 'setsShort', low ? 1 : sl.done * 2 <= sl.planned ? 3 : 2, { sets: [sl.done, sl.planned] });
    }
    if (sl.mode === 'full' && sl.done) {
      const did = sl.rows.filter(r => r.s), scored = did.filter(r => r.got != null), shortSets = scored.filter(r => r.short > 0), q = scored.length ? scored[0].t.q : null;
      /* weight */
      const cmp = did.filter(r => r.t.load != null && r.s.weight != null && r.s.weight !== '').map(r => ({ r, ...evLoadCmp(sl.type, sl.exId, r.t.load, +r.s.weight, at) }));
      const lighter = cmp.filter(c => c.dir < 0), heavier = cmp.filter(c => c.dir > 0);
      let loadDown = null;
      if (lighter.length && lighter.length * 2 >= did.length) {
        const rel = lighter.reduce((a, c) => a + c.rel, 0) / lighter.length, c0 = lighter[0];
        loadDown = add(sl, 'loadDown', rel >= evRule('ev.loadFlag') ? 3 : 2, { load: [+c0.r.s.weight, c0.r.t.load], basis: c0.r.t.basis });
      }
      /* reps or seconds */
      if (shortSets.length) {
        const floorSum = scored.reduce((a, r) => a + r.t.floor, 0), gotSum = scored.reduce((a, r) => a + Math.min(r.got, r.t.floor), 0), shortSum = floorSum - gotSum;
        const n = { reps: [evRound(gotSum), evRound(floorSum)] }; if (q !== 'reps') n.q = q;
        if (EV_LOADED.includes(sl.type) && shortSets[0].s.weight != null) n.at = +shortSets[0].s.weight;
        const half = gotSum <= evRule('ev.half') * floorSum && (q !== 'reps' || shortSum >= evRule('ev.halfMin'));
        const minor = q === 'reps' ? shortSets.length === 1 && shortSum <= evRule('ev.minorReps') : shortSum <= evRule('ev.minorTimed') * floorSum;
        add(sl, half ? 'repsHalf' : 'repsShort', half || !minor ? 3 : 2, n);
        /* what the log already says about why */
        const first = sl.rows[0], lastDid = scored[scored.length - 1];
        if (first.s && first.short > 0) sl.ev.push('firstSetMiss');
        else if (first.s && first.got != null && scored.length > 1 && lastDid.got <= evRule('ev.fade') * lastDid.t.floor) sl.ev.push('fade');
        if (shortSets.some(r => (evRpe(r.s) ?? 0) >= evRule('ev.grindRpe'))) sl.ev.push('toFailure');
        if (shortSets.some(r => r.s.type !== 'F' && r.s.rpe != null && r.s.rpe !== '' && +r.s.rpe <= evRule('ev.lowRpe'))) sl.ev.push('lowRpe');
        if (sl.ev.includes('fade')) { const med = evMedian(rests(sl)), planned = +sl.px.restSec || 0; if (med != null && planned > 0 && med <= evRule('ev.restShort') * planned) sl.ev.push('restShort'); }
        if (['bw', 'bww', 'abw'].includes(sl.type) && sl.last) { const b0 = bodyWeightAt(sl.last.workout.start), b1 = bodyWeightAt(at); if (b0 > 0 && (b1 - b0) / b0 >= evRule('ev.bwUp')) sl.ev.push('bwUp'); }
      }
      /* everything made: was it a grind, easy, or more than planned */
      if (sl.done === sl.planned && !shortSets.length && !loadDown) {
        const rp = did.map(r => evRpe(r.s)).filter(v => v != null), lastRpe = evRpe(did[did.length - 1].s), target = sl.px.rx && +sl.px.rx.targetRpe > 0 ? +sl.px.rx.targetRpe : null;
        if (lastRpe != null && (lastRpe >= evRule('ev.grindRpe') || (target != null && lastRpe >= target + evRule('ev.grindOver')))) add(sl, 'grind', 2, { rpe: lastRpe });
        else if (target != null && rp.length && Math.max(...rp) <= target - evRule('ev.easyUnder')) add(sl, 'easy', 1, { rpe: Math.max(...rp) });
        if (!deload) {
          const over = scored.length === did.length && scored.length > 0 && scored.every(r => r.t.q === 'reps' ? r.got >= r.t.ceil + evRule('ev.overReps') : r.got >= r.t.ceil * (1 + evRule('ev.overTimed')));
          if (over) { const n = { reps: [evRound(scored.reduce((a, r) => a + r.got, 0)), evRound(scored.reduce((a, r) => a + r.t.ceil, 0))], sets: [sl.done, sl.planned] }; if (q !== 'reps') n.q = q; add(sl, 'above', 1, n); }
          else if (heavier.length && heavier.length * 2 >= did.length) add(sl, 'above', 1, { load: [+heavier[0].r.s.weight, heavier[0].r.t.load], basis: heavier[0].r.t.basis });
          else if (sl.extra > 0) add(sl, 'above', 1, { sets: [sl.done + sl.extra, sl.planned] });
        }
      }
    }
    /* context for any shortfall on the slot */
    if (sl.f.some(f => EV_SHORT.includes(f.code)) && !low && !setsOnly) {
      if (sl.last && at - sl.last.workout.start > evRule('ev.layoffDays') * DAY) sl.ev.push('layoff');
      if ((exMeta(sl.exId).movers || []).some(m => sore.has(m))) sl.ev.push('jointHold');
    }
  });

  /* ---- the session as a whole ---- */
  const cap = +w.plan.capSec || 0, est = +w.plan.estSec || 0, dur = (end - at) / 1000;
  const capHit = !noTiming && cap > 0 && (stamps[stamps.length - 1] - at) / 1000 >= evRule('ev.capHit') * cap;
  const isShort = f => !!f.slotId && EV_SHORT.includes(f.code);
  const skippedN = findings.filter(f => f.code === 'skipped').length;
  let cut = null;
  if (!mobility && tail && skippedN) { cut = add(null, 'cutShort', 3, { sets: [doneAll, total] }); cut.ev = ['tail']; if (capHit) { cut.ev.push('capHit'); cut.cause = 'time'; cut.src = 'evidence'; } }
  else if (comp != null && comp < evRule('ev.compWatch')) add(null, 'lowCompletion', comp <= evRule('ev.compFlag') && !mobility ? 3 : 2, { sets: [doneAll, total] });
  // evidence onto the slot findings; the tail belongs to whatever stopped the session
  slots.forEach(sl => sl.f.forEach(f => {
    if (!isShort(f)) return;
    const ev = sl.ev.filter(e => e === 'layoff' || e === 'jointHold' || f.code === 'repsShort' || f.code === 'repsHalf');
    if (tail && (f.code === 'skipped' || f.code === 'setsShort')) { ev.push('tail'); if (capHit) { ev.push('capHit'); f.cause = 'time'; f.src = 'evidence'; } }
    if (deload) { ev.push('deload'); f.sev = Math.max(1, f.sev - 1); }
    if (ev.length) f.ev = ev;
    if (f.cause) return;
    if (f.code === 'repsShort' && ev.includes('toFailure')) { f.cause = 'tooHeavy'; f.src = 'evidence'; }
    else if (f.sev === 2 && ev.includes('layoff')) { f.cause = 'layoff'; f.src = 'evidence'; }
  }));
  // systemic: several lifts down in one session, not counting sets lost to the tail
  if (!setsOnly) {
    const started = slots.filter(sl => sl.mode !== 'none' && sl.done > 0);
    const down = started.filter(sl => sl.f.some(f => ['repsShort', 'repsHalf', 'loadDown'].includes(f.code) || (f.code === 'setsShort' && !(f.ev || []).includes('tail'))));
    if (down.length >= evRule('ev.sysSlots') && down.length * 2 >= started.length) add(null, 'systemic', 3, { slots: [down.length, started.length] });
  }
  if (!noTiming && !setsOnly && dur > 0 && dur < 6 * 3600) {
    const lim = cap || (est ? est * evRule('ev.overEst') : 0);
    if (lim && dur >= lim) {
      const f = add(null, 'overTime', 2, { sec: [Math.round(dur), cap || est] }), ratios = [];
      slots.forEach(sl => { const p = +sl.px.restSec || 0; if (p > 0) rests(sl).forEach(r => ratios.push(r / p)); });
      const med = evMedian(ratios); if (med != null && med >= evRule('ev.restLong')) f.ev = ['restLong'];
    }
  }

  /* ---- patterns over the last sessions ---- */
  if (deep && !mobility) slots.forEach(sl => {
    if (sl.block || sl.mode === 'none') return;
    if (sl.f.some(f => f.code === 'skipped' && f.sev >= 2)) {
      const runs = evPriorRuns(w, sl.slotId, repeatN - 1);
      if (runs.length >= repeatN - 1 && runs.every(r => !evSlotDoneN(r.w, r.px))) add(sl, 'repeatSkip', 3, { runs: repeatN });
    } else if (sl.mode === 'full' && sl.f.some(f => f.sev >= 3 && f.code !== 'skipped' && EV_SHORT.includes(f.code))) {
      const tr = evTrend(sl.px.exId, at, w.id);
      if (tr.length >= repeatN - 1 && tr.every(t => t.short && !t.explained)) add(sl, 'repeatShort', 3, { runs: repeatN });
    }
  });

  /* ---- verdict ---- */
  const anyShort = findings.some(isShort), flagged = findings.some(f => isShort(f) && f.sev >= 3);
  const scoredSlots = slots.filter(sl => sl.mode === 'full' && sl.done > 0), up = scoredSlots.filter(sl => sl.f.some(f => f.code === 'above' || f.code === 'easy'));
  let verdict = 'onPlan';
  if (work != null && work <= evRule('ev.wellBelow')) verdict = 'wellBelow';
  else if ((work != null && work < evRule('ev.below')) || flagged) verdict = 'below';
  else if (!anyShort && scoredSlots.length && up.length * 2 >= scoredSlots.length) { verdict = 'above'; add(null, 'strongDay', 1); }

  const bySlot = {}; slots.forEach(sl => { bySlot[sl.slotId] = sl; });
  const rank = f => f.slotId ? EV_ROLE_ORDER[bySlot[f.slotId].role] ?? 3 : -1, size = f => f.slotId ? 1 - (bySlot[f.slotId].work ?? 1) : 1, pos = f => f.slotId ? bySlot[f.slotId].i : -1;
  findings.sort((a, b) => b.sev - a.sev || rank(a) - rank(b) || size(b) - size(a) || pos(a) - pos(b) || EV_CODES.indexOf(a.code) - EV_CODES.indexOf(b.code));
  return { rev: EV_REV, verdict, work: work == null ? null : Math.round(work * 1000) / 1000, findings: findings.slice(0, evRule('ev.maxFindings')) };
}

// History's set markers: `${slotId}:${p}` → { kind: 'short' | 'light' | 'up', text } for done sets that differed from
// the plan ("10 → 5", "225 lb → 205 lb", "▲"). Only lifts that are compared rep for rep get them.
function evSetMarks(w) {
  const out = new Map(); if (!w || !w.plan || w.daily || workoutKind(w) === 'mobility') return out;
  const pxs = w.plan.exercises || [], blocks = w.plan.blocks || w.blocks || [], roles = slotRoles(pxs, blocks);
  pxs.forEach((px, i) => {
    if (blockOf(px.slotId, blocks) || roles[i] === 'prep' || roles[i] === 'mobility') return;
    const d = evDone(w, px.slotId); if (!d.x || d.x.exId !== px.exId) return;
    const ex = exById(px.exId), hist = exHistory(px.exId, w.start, w.id), fmt = (t, v) => t.q === 'sec' ? fmtDur(v) : t.q === 'dist' ? v + ' mi' : String(v);
    evTargets(px, hist.length ? hist[0].sets.filter(isWorkingSet) : null).forEach(t => {
      const s = d.byP.get(t.i); if (!t.working || !s) return;
      const got = t.q === 'dist' ? +s.weight || 0 : +s.reps || 0, k = px.slotId + ':' + t.i;
      const c = t.load != null && s.weight != null && s.weight !== '' ? evLoadCmp(ex.type, px.exId, t.load, +s.weight, w.start).dir : 0;
      if (t.q && t.floor > 0 && got < t.floor) out.set(k, { kind: 'short', text: `${fmt(t, t.floor)} → ${fmt(t, got)}` });
      else if (c < 0) out.set(k, { kind: 'light', text: `${fmtW(t.load)} → ${fmtW(+s.weight)}` });
      else if (c > 0 || (t.q && t.ceil > 0 && (t.q === 'reps' ? got >= t.ceil + evRule('ev.overReps') : got >= t.ceil * (1 + evRule('ev.overTimed'))))) out.set(k, { kind: 'up', text: '▲' });
    });
  });
  return out;
}
