/* ---------- session review, part 2: ask → resolve (MASTER_PLAN §3.12, §4.6.5–4.6.7; Phase 5A) ---------- */
// evaluate() (domain/evaluate.js) says what was off. This file stores that on the workout as w.review, picks the
// questions worth asking (at most ev.maxQ, only about what was flagged), turns the answers into a cause on each
// finding and into w.checkin (the fields the auto-regulation engine reads), and makes the routine edits an answer
// can ask for. Nothing here touches the DOM; ui/review.js draws it.
//
//   w.review = { rev, at, verdict, work, findings, asked?: QuestionId[], answers?: Answer[], skipped?: true, closedAt? }
//   Answer   = { q, key (the finding it answers), at, cause?, effort?, joints?: [{ area, sev }], hadMin?, body?, act? }
//   w.checkin (derived, never typed in) += { src: 'review', offDay?: true, ignore?: slotId[] }; effort and body are optional
const VERDICT_LABEL = { above: 'Above plan', onPlan: 'On plan', below: 'Below plan', wellBelow: 'Well below plan' };
const CAUSE_LABEL = { tooHeavy: 'too heavy', fatigue: 'ran out of gas', offDay: 'off day', pain: 'pain', form: 'form broke down', time: 'out of time', equipment: 'equipment', onPurpose: 'meant to', layoff: 'back after a break', tooEasy: 'too easy', goodDay: 'good day', logging: 'logged wrong', other: 'other' };
const EVIDENCE_LABEL = { firstSetMiss: 'short from the first set', fade: 'faded set by set', toFailure: 'taken to failure', lowRpe: 'stopped with reps in hand', tail: 'at the end of the session', capHit: 'the time cap was up', restLong: 'rests ran long', restShort: 'rests were short', layoff: 'first time in over two weeks', bwUp: 'bodyweight is up', jointHold: 'a joint you flagged lately', deload: 'deload session', noTiming: '' };
const JOINT_LABEL = { neck: 'Neck', shoulder: 'Shoulder', elbow: 'Elbow', wrist: 'Wrist', upperBack: 'Upper back', lowerBack: 'Lower back', hip: 'Hip', knee: 'Knee', ankle: 'Ankle' };
const REVIEW_ACT_LABEL = { adoptLoad: "Made today's weight the plan", adoptReps: "Made today's reps the plan", lower5: 'Lowered the weight 5 %', lower10: 'Lowered the weight 10 %', keepSwap: 'Kept the swap', swapVariation: 'Swapped the exercise', removeSlot: 'Removed it from the routine' };
// Findings that are the same story on a slot from one session to the next.
function evFamily(code) { return code === 'skipped' ? 'skip' : ['setsShort', 'repsShort', 'repsHalf'].includes(code) ? 'short' : code === 'loadDown' ? 'load' : code === 'swapped' ? 'swap' : null; }
function evLoadText(type, lbs) { return type === 'bww' ? '+' + fmtW(lbs) : type === 'abw' ? '−' + fmtW(lbs) : fmtW(lbs); }
function evEffortText(rpe) { return S.settings.effortMode === 'rir' ? 'RIR ' + +(10 - rpe).toFixed(1) : 'RPE ' + rpe; }
function evPlural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }

/* ---- words ---- */
// One plain sentence per finding; every card and prompt is built from it.
function findingText(f, w) {
  const n = f.n || {}, ex = f.exId ? exById(f.exId) : null, type = ex ? ex.type : 'wr', px = evPlanSlot(w, f.slotId);
  const blk = f.block ? ((w.plan && w.plan.blocks) || w.blocks || []).find(b => b.id === f.block) : null;
  const name = blk ? blockLabel(normBlock(blk)) : ex ? ex.name : '';
  const amt = v => n.q === 'sec' ? fmtDur(v) : n.q === 'dist' ? v + ' mi' : v, mins = s => Math.round(s / 60);
  switch (f.code) {
    case 'skipped': return `${name} wasn't done`;
    case 'setsShort': return `${name}: ${n.sets[0]} of ${n.sets[1]} planned sets`;
    case 'repsShort': case 'repsHalf': return `${name}: ${amt(n.reps[0])} of ${amt(n.reps[1])} planned${n.q ? '' : ' reps'}${n.at > 0 ? ' at ' + evLoadText(type, n.at) : ''}`;
    case 'loadDown': return `${name}: ${evLoadText(type, n.load[0])} instead of ${n.basis === 'last' ? "last time's" : 'the planned'} ${evLoadText(type, n.load[1])}`;
    case 'swapped': return `${name} instead of ${px ? exById(px.exId).name : 'the planned lift'}`;
    case 'grind': return `${name}: every rep made, but the last set was ${n.rpe >= 10 ? 'to failure' : 'a grind (' + evEffortText(n.rpe) + ')'}`;
    case 'easy': return `${name}: every rep made with room to spare`;
    case 'above':
      if (n.reps) { const by = (n.reps[0] - n.reps[1]) / Math.max(1, n.sets[0]); return `${name}: every set beat the plan by ${n.q === 'sec' ? fmtDur(Math.floor(by)) : n.q === 'dist' ? evRound(by) + ' mi' : evPlural(Math.floor(by), 'rep')}`; }
      if (n.load) return `${name}: ${evLoadText(type, n.load[0])} against ${n.basis === 'last' ? "last time's" : 'the planned'} ${evLoadText(type, n.load[1])}`;
      return `${name}: ${n.sets[0]} sets, ${n.sets[1]} planned`;
    case 'repeatShort': return `${name} has come up short ${n.runs} sessions running`;
    case 'repeatSkip': return `${name} skipped ${n.runs} times in a row`;
    case 'cutShort': return n.sets[0] ? `Stopped with ${evPlural(n.sets[1] - n.sets[0], 'set')} left` : 'Finished without a set done';
    case 'lowCompletion': return `${n.sets[0]} of ${n.sets[1]} planned sets done`;
    case 'systemic': return `${n.slots[0]} of ${n.slots[1]} lifts came in under plan`;
    case 'overTime': {
      const cap = !!(w.plan && +w.plan.capSec > 0 && +w.plan.capSec === n.sec[1]), over = mins(n.sec[0] - n.sec[1]);
      return cap ? (over > 0 ? `Ran ${over} min over the ${mins(n.sec[1])}-min cap` : `Used the whole ${mins(n.sec[1])}-min cap`) : `Took ${mins(n.sec[0])} min, planned for about ${mins(n.sec[1])}`;
    }
    case 'strongDay': return 'Ahead of the plan on most lifts';
  }
  return f.code;
}
function evidenceText(f) { return (f.ev || []).map(e => EVIDENCE_LABEL[e]).filter(Boolean).join(' · '); }
// "Below plan · 72 % of the planned work"
function verdictText(rv) {
  const pct = rv.work == null ? '' : `${Math.round(rv.work * 100)} % of the planned work`;
  return { label: VERDICT_LABEL[rv.verdict] || 'On plan', detail: rv.verdict === 'onPlan' && !(rv.findings || []).length ? 'everything done as written' : pct };
}
// History's pill: { text, tone: 'warn' | 'good' } or null when the session went to plan.
function reviewPill(w) {
  const rv = w && w.review; if (!rv) return null;
  const fs = rv.findings || [], flags = fs.filter(f => f.sev >= 2).length, cut = fs.find(f => f.code === 'cutShort');
  if (cut) return { text: 'Cut short' + (cut.cause ? ' · ' + CAUSE_LABEL[cut.cause] : ''), tone: 'warn' };
  if (rv.verdict === 'below' || rv.verdict === 'wellBelow') return { text: VERDICT_LABEL[rv.verdict] + (flags ? ' · ' + evPlural(flags, 'flag') : ''), tone: 'warn' };
  if (rv.verdict === 'above') return { text: 'Above plan', tone: 'good' };
  return null;
}
// "Last time: 5, 5, 5 of 10 · too heavy": shown in the logger when the lift was flagged in its last session.
function lastTimeNote(exId, w) {
  const h = exHistory(exId, w.start, w.id)[0]; if (!h) return '';
  const pw = h.workout, rv = pw.review, slotId = h.ex.slotId; if (!rv || !slotId) return '';
  const fs = (rv.findings || []).filter(f => f.slotId === slotId && f.exId === exId && f.sev >= 2 && ['setsShort', 'repsShort', 'repsHalf', 'loadDown'].includes(f.code)); if (!fs.length) return '';
  const px = evPlanSlot(pw, slotId), d = evDone(pw, slotId), ex = exById(exId), bits = [];
  const rep = fs.find(f => f.code === 'repsShort' || f.code === 'repsHalf'), sets = fs.find(f => f.code === 'setsShort'), load = fs.find(f => f.code === 'loadDown');
  if (rep && px) {
    const got = [], want = []; (px.sets || []).forEach((s, i) => { const ds = d.byP.get(i); if (!isWorkingSet(s) || !ds) return; got.push(+ds.reps || 0); if (+s.reps > 0) want.push(+s.reps); });
    const t = ex.type === 'dur' || ex.type === 'dd' ? fmtDur : v => v, same = want.length && want.every(v => v === want[0]);
    bits.push(got.map(t).join(', ') + (same ? ' of ' + t(want[0]) : ''));
  }
  if (sets) bits.push(`${sets.n.sets[0]} of ${sets.n.sets[1]} sets`);
  if (load) bits.push(`${evLoadText(ex.type, load.n.load[0])}, planned ${evLoadText(ex.type, load.n.load[1])}`);
  const cause = (fs.find(f => f.cause) || {}).cause;
  return 'Last time: ' + bits.join(' · ') + (cause ? ' · ' + CAUSE_LABEL[cause] : '');
}

/* ---- storing the review ---- */
// A cause the lifter has already given twice running for the same thing on this slot, and declined to make the plan
// of: carried over for ev.muteDays instead of asking again (worked out from earlier reviews, nothing is stored).
function reviewMuteCause(w, f) {
  const fam = evFamily(f.code); if (!fam || !f.slotId || f.block) return null;
  const runs = evPriorRuns(w, f.slotId, 12), horizon = evRule('ev.muteDays') * DAY;
  const got = r => {
    const rv = r.w.review, g = rv && (rv.findings || []).find(x => x.slotId === f.slotId && evFamily(x.code) === fam);
    if (!g || !['onPurpose', 'equipment'].includes(g.cause)) return null;
    const a = (rv.answers || []).find(x => x.key === g.key); return { cause: g.cause, src: g.src, act: a && a.act };
  };
  for (let i = 0; i + 1 < runs.length; i++) {
    if (w.start - runs[i].w.start > horizon) break;
    const a = got(runs[i]), b = got(runs[i + 1]);
    if (a && b && a.src === 'answer' && !a.act && a.cause === b.cause) return a.cause;
  }
  return null;
}
// The same cause was given for this on the slot's previous run: time to offer making it the plan.
function reviewSaidBefore(w, f, cause) {
  const fam = evFamily(f.code), r = fam && f.slotId ? evPriorRuns(w, f.slotId, 1)[0] : null, rv = r && r.w.review;
  return !!rv && (rv.findings || []).some(x => x.slotId === f.slotId && evFamily(x.code) === fam && x.cause === cause && x.src !== 'evidence');
}
// A pattern question answered "keep" waits ev.muteDays before it can come back.
function reviewWaits(w, f) {
  const horizon = evRule('ev.muteDays') * DAY;
  return evPriorRuns(w, f.slotId, 12).some(r => w.start - r.w.start <= horizon && ((r.w.review && r.w.review.answers) || []).some(a => a.key === f.key && !a.act));
}
// Evaluates w and stores the result as w.review. Answers whose finding is still there are kept, so saving an edited
// workout or finishing again loses nothing; a finding that disappeared takes its answer with it.
// Returns the review, or null (and stores nothing) for a workout without a plan.
function reviewRefresh(w, now = Date.now()) {
  const r = evaluate(w); if (!r) return null;
  const old = w.review || null, keys = new Set(r.findings.map(f => f.key));
  const rv = { rev: r.rev, at: now, verdict: r.verdict, work: r.work, findings: r.findings };
  rv.findings.forEach(f => { if (f.cause || f.sev < 2) return; const c = reviewMuteCause(w, f); if (c) { f.cause = c; f.src = 'evidence'; } });
  if (old) {
    const answers = (old.answers || []).filter(a => a.q === 'effort' || keys.has(a.key));
    if (old.asked && old.asked.length) rv.asked = old.asked.slice();
    if (answers.length) rv.answers = answers;
    if (old.skipped) rv.skipped = true;
    if (old.closedAt) rv.closedAt = old.closedAt;
  }
  w.review = rv; resolveAnswers(w);
  return rv;
}

/* ---- answers → causes → checkin ---- */
// Works out every finding's cause from the answers (evidence-settled causes stay), spreads a session answer to the
// slots it explains (§4.6.5), then rewrites w.checkin and w.status. Safe to run any number of times.
function resolveAnswers(w) {
  const rv = w && w.review; if (!rv) return null;
  const fs = rv.findings || [], by = new Map(fs.map(f => [f.key, f])), answers = rv.answers || [];
  const pxs = (w.plan && w.plan.exercises) || [], blocks = (w.plan && w.plan.blocks) || w.blocks || [], roles = slotRoles(pxs, blocks), roleOf = {};
  pxs.forEach((p, i) => { roleOf[p.slotId] = roles[i]; });
  fs.forEach(f => { if (f.src === 'answer' || f.src === 'session') { delete f.cause; delete f.src; } });
  const isShort = f => !!f.slotId && EV_SHORT.includes(f.code), session = a => a.q === 'stopEarly' || a.q === 'sessionDown';
  // a main lift that was already far short on its first set is asked about even after "tired" or "off day"
  const hard = new Set(fs.filter(f => f.code === 'repsHalf' && (f.ev || []).includes('firstSetMiss') && roleOf[f.slotId] === 'main').map(f => f.slotId));
  answers.forEach(a => {
    if (!session(a) || !a.cause) return;
    const f = by.get(a.key); if (!f) return;
    f.cause = a.cause; f.src = 'answer';
    const c = a.cause, joints = (a.joints || []).map(j => j.area);
    fs.forEach(g => {
      if (g === f || g.cause) return;
      let hit = false;
      if (!g.slotId) hit = ['cutShort', 'systemic', 'lowCompletion'].includes(g.code);
      else if (f.code === 'cutShort' && isShort(g) && (g.ev || []).includes('tail')) hit = true; // the tail belongs to whatever stopped the session
      else if (c === 'onPurpose') hit = g.sev >= 2 || isShort(g) || g.code === 'swapped';
      else if (c === 'time') hit = g.code === 'setsShort' || (isShort(g) && (g.ev || []).includes('tail'));
      else if (c === 'fatigue' || c === 'offDay') hit = isShort(g) && !hard.has(g.slotId);
      else if (c === 'pain') hit = isShort(g) && (exMeta(g.exId).movers || []).some(m => joints.includes(m));
      else if (c === 'equipment') hit = g.code === 'skipped' || g.code === 'swapped';
      else if (c === 'tooHeavy') hit = g.code === 'repsShort' || g.code === 'repsHalf';
      if (hit) { g.cause = c; g.src = 'session'; }
    });
  });
  // an answer about one lift wins over what the session answer said about it, and covers the slot's other shortfalls
  answers.forEach(a => {
    if (session(a) || a.q === 'effort' || !a.cause) return;
    const f = by.get(a.key); if (!f) return;
    f.cause = a.cause; f.src = 'answer';
    if (isShort(f) || f.code === 'repeatShort' || f.code === 'repeatSkip') fs.forEach(g => { if (g !== f && g.slotId === f.slotId && isShort(g) && g.src !== 'evidence' && g.src !== 'answer') { g.cause = a.cause; g.src = 'answer'; } });
  });

  /* checkin: the §3.1 shape the engine reads */
  const ck = { at: rv.closedAt || rv.at, src: 'review' }, flags = [], ignore = [], joints = {};
  const TAG = { tooHeavy: 'tooHeavy', tooEasy: 'tooEasy', form: 'tooTechnical', pain: 'pain' };
  fs.forEach(f => {
    if (!f.slotId || !f.cause || f.block) return;
    const tag = TAG[f.cause];
    if (tag && !flags.some(x => x.slotId === f.slotId && x.tag === tag)) flags.push({ slotId: f.slotId, exId: f.exId, tag });
    if (['onPurpose', 'logging', 'other', 'equipment'].includes(f.cause) && !ignore.includes(f.slotId)) ignore.push(f.slotId);
  });
  answers.forEach(a => (a.joints || []).forEach(j => { if (JOINT_AREAS.includes(j.area)) joints[j.area] = Math.max(joints[j.area] || 0, clamp(Math.round(+j.sev) || 1, 1, 3)); }));
  const sess = fs.find(f => f.code === 'cutShort' && f.cause) || fs.find(f => f.code === 'lowCompletion' && f.cause) || fs.find(f => f.code === 'systemic' && f.cause), sa = answers.find(session);
  const left = (w.completion ?? 1) < 1;
  if (sess) {
    const c = sess.cause;
    if (sess.code !== 'systemic' || (c === 'fatigue' && left)) { if (c === 'time' || c === 'fatigue' || c === 'pain' || c === 'equipment') ck.stop = c; else if (c === 'onPurpose') ck.stop = 'other'; }
    if (c === 'offDay') ck.offDay = true;
  }
  if (sa) { if (sa.hadMin > 0) ck.hadMin = Math.round(sa.hadMin); if (sa.body != null) ck.body = clamp(Math.round(+sa.body) || 0, 0, 2); }
  if (flags.length) ck.flags = flags;
  if (ignore.length) ck.ignore = ignore;
  if (Object.keys(joints).length) ck.joints = Object.keys(joints).map(area => ({ area, sev: joints[area] }));
  const eff = answers.find(a => a.q === 'effort' && a.effort > 0);
  if (eff) ck.effort = clamp(+eff.effort, 1, 10);
  else {
    const tops = [];
    pxs.forEach((px, i) => {
      if (roles[i] !== 'main' && roles[i] !== 'secondary') return;
      const d = evDone(w, px.slotId), r = []; (px.sets || []).forEach((s, k) => { const ds = d.byP.get(k); if (isWorkingSet(s) && ds) { const v = evRpe(ds); if (v != null) r.push(v); } });
      if (r.length) tops.push(Math.max(...r));
    });
    if (tops.length >= 2) ck.effort = Math.round(tops.reduce((a, b) => a + b, 0) / tops.length * 10) / 10;
  }
  // a check-in typed into an earlier build of the app (no src) is left as it is
  if (!w.checkin || w.checkin.src === 'review') { if (Object.keys(ck).length > 2) w.checkin = ck; else delete w.checkin; }
  if (w.completion != null) { const cut = fs.find(f => f.code === 'cutShort'); w.status = cut && cut.cause ? 'cutShort' : w.completion >= 1 ? 'completed' : 'partial'; }
  return rv;
}

/* ---- which questions ---- */
// The routine slot an answer's action would change: { t, x }, or null when the routine or the slot is gone
// (a repeat of a past workout, a deleted routine), in which case no action is offered.
function reviewActSlot(w, slotId) { const t = w && w.templateId ? S.templates[w.templateId] : null, x = t && slotId ? (t.exercises || []).find(e => e.slotId === slotId) : null; return x ? { t, x } : null; }
// Phase 5B: lifts with a progression target are adjusted by the engine, so "use today's numbers" isn't offered for them.
function reviewEngineHas(w, slotId) { const px = evPlanSlot(w, slotId); return typeof arOn === 'function' && arOn() && !!(px && px.rx && px.rx.scheme && px.rx.scheme !== 'none' && !px.rx.lock); }
// One question for a finding: { id, key, slotId?, prompt, hint?, joint?, options: [{ label, cause?, act?, effort?, follow?: 'pain' | 'time' | 'body' | 'act', acts?: [{ act, label }] }] }
function reviewQuestion(w, f) {
  const n = f.n || {}, ex = f.exId ? exById(f.exId) : null, name = ex ? ex.name : '', ev = f.ev || [], px = evPlanSlot(w, f.slotId);
  const can = !!(f.slotId && reviewActSlot(w, f.slotId)), o = (label, cause, more) => ({ label, ...(cause ? { cause } : {}), ...(more || {}) });
  const offer = (cause, act, label) => can && (cause !== 'onPurpose' || f.code === 'loadDown' || f.code === 'swapped' || reviewSaidBefore(w, f, cause)) ? { follow: 'act', acts: [{ act, label }] } : {};
  const q = { id: '', key: f.key, prompt: '', options: [] }; if (f.slotId) q.slotId = f.slotId;
  const hint = evidenceText(f); if (hint) q.hint = hint;
  switch (f.code) {
    case 'cutShort': case 'lowCompletion': {
      q.id = 'stopEarly';
      const left = n.sets[1] - n.sets[0], not = (w.review.findings || []).filter(g => g.code === 'skipped').map(g => g.block ? 'the block' : exById(g.exId).name);
      const names = not.length ? ` (${not.length <= 2 ? not.join(' and ') : not.slice(0, 2).join(', ') + ' and ' + (not.length - 2) + ' more'} not started)` : '';
      q.prompt = n.sets[0] ? `You stopped with ${evPlural(left, 'set')} left${names}. What happened?` : 'You finished without a set done. What happened?';
      q.options = [o('Out of time', 'time', { follow: 'time' }), o('Too tired', 'fatigue', { follow: 'body' }), o('Pain', 'pain', { follow: 'pain' }), o('Equipment taken', 'equipment'), o('Meant to', 'onPurpose')];
      break;
    }
    case 'systemic':
      q.id = 'sessionDown'; q.prompt = `${n.slots[0]} of ${n.slots[1]} lifts came in under plan. What was going on?`;
      q.options = [o('Off day (sleep, food, stress)', 'offDay'), o('Still worn out from training', 'fatigue', { follow: 'body' }), o('Pain', 'pain', { follow: 'pain' }), o('Weights are set too high', 'tooHeavy'), o('Rushed it', 'fatigue')];
      break;
    case 'repeatSkip':
      q.id = 'repeatSkip'; q.prompt = `You've skipped ${name} ${n.runs} times in a row. Keep it?`;
      q.options = [o('Remove it from the routine', 'onPurpose', { act: 'removeSlot' }), o('Swap it', 'onPurpose', { act: 'swapVariation' }), o('Keep it')];
      break;
    case 'repeatShort': {
      q.id = 'repeatShort'; q.prompt = `${name} has come up short ${n.runs} sessions running. Change something?`;
      const hit = reviewActSlot(w, f.slotId), loaded = !!hit && ['wr', 'bww'].includes(exById(hit.x.exId).type) && (hit.x.sets || []).some(s => isWorkingSet(s) && +s.weight > 0);
      q.options = [...(loaded ? [o('Lower the weight 5 %', 'tooHeavy', { act: 'lower5' }), o('Lower it 10 %', 'tooHeavy', { act: 'lower10' })] : []), o('Aim for fewer reps', 'tooHeavy', { act: 'adoptReps' }), o('Try a variation', null, { act: 'swapVariation' }), o('Keep trying')];
      break;
    }
    case 'skipped':
      q.id = 'liftSkipped'; q.prompt = `${name} wasn't done. Why?`;
      q.options = [o('No time', 'time'), o('Equipment taken', 'equipment'), o('Pain', 'pain', { follow: 'pain' }), o('Too tired', 'fatigue'), o("Didn't want it", 'onPurpose', offer('onPurpose', 'removeSlot', 'Remove it from the routine'))];
      break;
    case 'repsHalf': case 'repsShort': case 'setsShort':
      q.id = 'liftShort'; q.prompt = findingText(f, w) + '. What happened?';
      q.options = [o(ev.includes('bwUp') ? 'Heavier bodyweight' : 'Too heavy', 'tooHeavy'), o('Ran out of gas', 'fatigue'), o('Pain', 'pain', { follow: 'pain' }), o('Form broke down', 'form'), o('Meant to', 'onPurpose', f.code === 'setsShort' ? {} : offer('onPurpose', 'adoptReps', "Make today's reps the plan")), o('Logged it wrong', 'logging')];
      if (ev.includes('restShort')) q.options.splice(1, 0, o('Rushed it', 'fatigue'));
      break;
    case 'loadDown':
      q.id = 'loadDown'; q.prompt = findingText(f, w) + '. Why?';
      q.options = [o('Planned weight is too heavy', 'tooHeavy'), o('Off day', 'offDay'), o('Pain', 'pain', { follow: 'pain' }), o('Weights not available', 'equipment'), o('Meant to', 'onPurpose', reviewEngineHas(w, f.slotId) ? {} : offer('onPurpose', 'adoptLoad', `Make ${evLoadText(ex.type, n.load[0])} the plan`))];
      break;
    case 'above':
      q.id = 'liftAbove'; q.prompt = findingText(f, w) + '. Was the plan…';
      q.options = [o('Too easy, raise it', 'tooEasy', reviewEngineHas(w, f.slotId) ? {} : offer('tooEasy', n.load ? 'adoptLoad' : 'adoptReps', "Use today's numbers as the plan")), o('Good day, keep it', 'goodDay')];
      break;
    case 'swapped':
      q.id = 'swapped'; q.prompt = `You did ${name} instead of ${px ? exById(px.exId).name : 'the planned lift'} again. Why?`;
      q.options = [o('Equipment', 'equipment'), o('Pain', 'pain', { follow: 'pain' }), o('Like it better', 'onPurpose', offer('onPurpose', 'keepSwap', 'Use it in this routine from now on'))];
      break;
  }
  // what the log already shows decides which answer is offered first
  const lead = test => { const k = q.options.findIndex(test); if (k > 0) q.options.unshift(q.options.splice(k, 1)[0]); };
  if (q.id === 'liftShort') {
    if (ev.includes('fade')) lead(x => x.label === (ev.includes('restShort') ? 'Rushed it' : 'Ran out of gas'));
    if (ev.includes('firstSetMiss') || ev.includes('bwUp')) lead(x => x.cause === 'tooHeavy');
    if (ev.includes('lowRpe')) { lead(x => x.cause === 'pain'); lead(x => x.cause === 'onPurpose'); }
  }
  if (ev.includes('jointHold') && q.options.some(x => x.cause === 'pain')) { lead(x => x.cause === 'pain'); q.joint = reviewSoreJoint(w, f); }
  // actions need the routine: without it (a repeat, a deleted routine) those options go
  if (!can) q.options = q.options.filter(x => !x.act);
  return q;
}
// The joint flagged lately that this slot's lift loads (for pre-selecting it in the pain follow-up).
function reviewSoreJoint(w, f) {
  const movers = exMeta(f.exId).movers || [], horizon = evRule('ev.painDays') * DAY;
  for (const pw of derivedSorted()) {
    if (pw.start >= w.start || pw.id === w.id) continue; if (w.start - pw.start > horizon) break;
    for (const a of (pw.review && pw.review.answers) || []) for (const j of a.joints || []) if (movers.includes(j.area)) return j.area;
  }
  return null;
}
// The questions still worth asking about w, in order: the session question first, then one per lift for its worst
// finding (repeatSkip › repeatShort › skipped › repsHalf › repsShort › setsShort › loadDown › swapped), then at most
// one "was the plan too easy". opts: { max, skip: Set of finding keys passed over in this sitting, now }.
function pickQuestions(w, opts = {}) {
  const rv = w && w.review; if (!rv || !w.plan || !w.end) return [];
  const mode = (S.settings.autoreg || {}).checkin || 'smart'; if (mode === 'off') return [];
  const now = opts.now ?? Date.now(); if (now - w.end > evRule('ev.askDays') * DAY) return [];
  if (workoutKind(w) === 'mobility') return [];
  const fs = rv.findings || [], answers = rv.answers || [], answered = new Set(answers.map(a => a.key)), skip = opts.skip || new Set();
  const fresh = f => !f.cause && !answered.has(f.key) && !skip.has(f.key), open = f => f.sev >= 2 && fresh(f);
  const max = opts.max ?? evRule('ev.maxQ'), out = [];
  if (w.daily) { // a daily routine never becomes a questionnaire: one question, and only when half or less was done
    const s = fs.find(f => f.code === 'cutShort' || f.code === 'lowCompletion');
    if (s && open(s) && rv.work != null && rv.work <= evRule('ev.dailyAsk')) return [reviewQuestion(w, s)];
    const r = fs.find(f => f.code === 'repeatSkip' && open(f) && !reviewWaits(w, f) && reviewActSlot(w, f.slotId));
    return r ? [reviewQuestion(w, r)] : [];
  }
  const cutF = fs.find(f => f.code === 'cutShort'), sess = cutF || fs.find(f => f.code === 'systemic');
  if (sess && open(sess) && !answers.some(a => a.q === 'stopEarly' || a.q === 'sessionDown')) out.push(reviewQuestion(w, sess));
  const ORDER = ['repeatSkip', 'repeatShort', 'skipped', 'repsHalf', 'repsShort', 'setsShort', 'loadDown', 'swapped'];
  const spoken = new Set(fs.filter(f => f.slotId && answered.has(f.key)).map(f => f.slotId)), pick = new Map();
  fs.forEach(f => {
    if (!f.slotId || f.block || !ORDER.includes(f.code) || !open(f) || spoken.has(f.slotId)) return;
    if (cutF && (f.ev || []).includes('tail')) return; // what was left at the end is the session question's, never one per lift
    if (f.code === 'repsShort' && f.sev < 3) return; // a minor miss is noted, not asked about
    if ((f.code === 'repeatSkip' || f.code === 'repeatShort') && (reviewWaits(w, f) || !reviewActSlot(w, f.slotId))) return;
    const cur = pick.get(f.slotId); if (!cur || ORDER.indexOf(f.code) < ORDER.indexOf(cur.code)) pick.set(f.slotId, f);
  });
  fs.forEach(f => { if (pick.get(f.slotId) === f) out.push(reviewQuestion(w, f)); });
  const up = fs.find(f => f.code === 'above' && fresh(f) && (f.n.reps || f.n.load) && !spoken.has(f.slotId) && !pick.has(f.slotId) && (() => { const px = evPlanSlot(w, f.slotId); return !!(px && px.rx && px.rx.scheme && px.rx.scheme !== 'none'); })());
  if (up) out.push(reviewQuestion(w, up));
  if (!out.length && mode === 'always' && !fs.some(f => f.sev >= 2) && !answered.has('effort:session') && !skip.has('effort:session'))
    out.push({ id: 'effort', key: 'effort:session', prompt: 'How hard was that?', options: [{ label: 'Easy', effort: 5 }, { label: 'Solid', effort: 7 }, { label: 'Hard', effort: 9 }, { label: 'Maxed', effort: 10 }] });
  return out.slice(0, Math.max(0, max));
}
function reviewOpenCount(w) { return pickQuestions(w, { max: 99 }).length; }
// Notes that a question was put in front of the lifter.
function reviewAsked(w, q) { const rv = w.review; if (!rv) return; (rv.asked = rv.asked || []).push(q.id); }
// Records an answer (replacing an earlier one to the same finding) and works the causes out again.
// more: { joints, hadMin, body, act } from the follow-up.
function reviewAnswer(w, q, opt, more = {}, now = Date.now()) {
  const rv = w && w.review; if (!rv) return null;
  const a = { q: q.id, key: q.key, at: now };
  if (opt.cause) a.cause = opt.cause; if (opt.effort) a.effort = opt.effort; if (opt.act) a.act = opt.act;
  if (Array.isArray(more.joints) && more.joints.length) a.joints = more.joints.map(j => ({ area: j.area, sev: clamp(Math.round(+j.sev) || 1, 1, 3) }));
  if (more.hadMin > 0) a.hadMin = Math.round(more.hadMin); if (more.body != null) a.body = more.body; if (more.act) a.act = more.act;
  rv.answers = (rv.answers || []).filter(x => x.key !== a.key).concat([a]);
  resolveAnswers(w); return a;
}
// The sheet was closed: stamps the time, and notes when questions were left open.
function reviewClose(w, now = Date.now()) {
  const rv = w && w.review; if (!rv) return;
  rv.closedAt = now; if (reviewOpenCount(w)) rv.skipped = true; else delete rv.skipped;
  resolveAnswers(w);
}
// Pain wording (MASTER_PLAN X6): no diagnosis, only a nudge when it was bad or keeps coming back.
function reviewPainNote(w, joints) {
  if (!joints || !joints.length) return '';
  if (joints.some(j => j.sev >= 3)) return "If it stopped you, it's worth having a professional look at it.";
  const horizon = evRule('ev.painDays') * DAY, seen = {};
  derivedSorted().forEach(pw => { if (pw.id === w.id || pw.start >= w.start || w.start - pw.start > horizon) return; const areas = new Set(); ((pw.review && pw.review.answers) || []).forEach(a => (a.joints || []).forEach(j => areas.add(j.area))); areas.forEach(a => { seen[a] = (seen[a] || 0) + 1; }); });
  const again = joints.find(j => (seen[j.area] || 0) >= 2);
  return again ? `That's the ${JOINT_LABEL[again.area].toLowerCase()} three sessions in two weeks. Worth having a professional look at it.` : '';
}

/* ---- actions: the routine edits an answer can ask for ---- */
// Rounds a weight down to one that can be loaded, never below the empty bar.
function evRoundDown(lbs, exId) {
  const step = evStep(exId), bar = exMeta(exId).load === 'barbell' ? +S.settings.barWeight || 0 : 0;
  return Math.max(bar, bar + Math.floor((lbs - bar) / step + 1e-9) * step);
}
// Makes the edit answer a asks for on the routine w came from. exId: the exercise picked for 'swapVariation'.
// Returns { tid, text } (the caller saves templates/tid with the ordinary save(), so Undo covers it), or null when
// there is nothing to change. From Phase 5B a slot with a progression target takes weight changes in its lift state.
function applyReviewAct(w, a, exId) {
  const f = w && w.review ? (w.review.findings || []).find(x => x.key === a.key) : null, hit = f ? reviewActSlot(w, f.slotId) : null; if (!hit || !a.act) return null;
  const { t, x } = hit, px = evPlanSlot(w, f.slotId), d = evDone(w, f.slotId), name = exById(x.exId).name;
  const working = (x.sets || []).filter(isWorkingSet), did = [];
  ((px && px.sets) || []).forEach((s, i) => { if (isWorkingSet(s)) did.push(d.byP.get(i) || null); });
  const any = did.filter(Boolean), of = k => did[k] || any[any.length - 1] || null;
  let text = '';
  if (typeof arReviewAct === 'function') { const r = arReviewAct(w, f, a, x); if (r) return r; } // Phase 5B (domain/autoreg.js)
  if (a.act === 'adoptLoad') { if (!any.length) return null; working.forEach((s, k) => { const ds = of(k); if (ds.weight != null) s.weight = +ds.weight; }); text = `${name}: today's weight is now the plan`; }
  else if (a.act === 'adoptReps') { if (!any.length) return null; working.forEach((s, k) => { const ds = of(k); if (+ds.reps > 0) s.reps = +ds.reps; }); text = `${name}: today's reps are now the plan`; }
  else if (a.act === 'lower5' || a.act === 'lower10') {
    const k = a.act === 'lower5' ? 0.95 : 0.9; let n = 0;
    working.forEach((s, i) => {
      const base = +s.weight > 0 ? +s.weight : (of(i) && +of(i).weight) || 0; if (!(base > 0)) return;
      let nw = evRoundDown(base * k, x.exId); if (nw >= base) nw = evRoundDown(base - evStep(x.exId), x.exId);
      if (nw < base) { s.weight = nw; n++; }
    });
    if (!n) return null; text = `${name}: weight lowered ${a.act === 'lower5' ? 5 : 10} %`;
  }
  else if (a.act === 'keepSwap') { if (!d.x || d.x.exId === x.exId) return null; x.exId = d.x.exId; working.forEach((s, k) => { const ds = of(k); s.weight = ds && ds.weight != null ? +ds.weight : null; if (ds && +ds.reps > 0) s.reps = +ds.reps; }); text = `${exById(x.exId).name} replaces ${name} in ${t.name}`; }
  else if (a.act === 'swapVariation') { if (!exId || exId === x.exId) return null; x.exId = exId; working.forEach(s => { s.weight = null; }); text = `${exById(exId).name} replaces ${name} in ${t.name}`; }
  else if (a.act === 'removeSlot') {
    t.exercises = t.exercises.filter(e => e !== x);
    if (Array.isArray(t.blocks)) { t.blocks.forEach(b => { b.slotIds = (b.slotIds || []).filter(id => id !== f.slotId); }); t.blocks = t.blocks.filter(b => b.slotIds.length); if (!t.blocks.length) delete t.blocks; }
    text = `${name} removed from ${t.name}`;
  }
  else return null;
  t.updatedAt = Date.now();
  return { tid: t.id, text };
}
