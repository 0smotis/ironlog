import { REVIEW_KIT } from './helpers.mjs';

// Session review, part 2 (MASTER_PLAN §4.6.5–4.6.7): which questions are asked, what the answers become
// (a cause on each finding, w.checkin, w.status), and the routine edits an answer can make.
const BENCH = 'b_bench-press-barbell', SQUAT = 'b_squat-barbell', ROW = 'b_bent-over-row-barbell', CURL = 'b_bicep-curl-dumbbell', FACE = 'b_face-pull', OHP = 'b_overhead-press-barbell', DBB = 'b_bench-press-dumbbell', PLANK = 'b_plank';
const x3 = (w, r) => [[w, r], [w, r], [w, r]];

export default t => {
  const { assert } = t;
  const kit = ctx => { ctx.run(REVIEW_KIT); return ctx; };
  const J = v => JSON.stringify(v, (k, x) => x === undefined ? 'ok' : x);
  const one = (ctx, spec, logs, opts = '{}', extra = '{}') => { kit(ctx); ctx.run(`mkRoutine('r', ${J(spec)}, ${extra}); var w = runW('r', ${J(logs)}, ${opts});`); return ctx.get('w'); };
  // answers question i of w with the option carrying that cause (or that label), with the follow-up's extras
  const ANS = `function ans(w, pick, more, i) { const q = pickQuestions(w, { now: w.end, max: 9 })[i || 0]; const o = q.options.find(o => o.cause === pick || o.label === pick || o.act === pick); if (!o) throw new Error('no option ' + pick + ' in ' + q.id + ': ' + q.options.map(o => o.label).join(' | ')); return reviewAnswer(w, q, o, more, w.end); }`;
  const six = [BENCH, SQUAT, ROW, CURL, FACE, OHP].map(ex => ({ ex, sets: x3(100, 8) }));

  t.test('review: the question order: session first, then one per lift for its worst finding, three at most', ctx => {
    // squat skipped in the middle, bench half done, row light, curls 2 of 3 sets, face pulls short
    const spec = [{ ex: BENCH, sets: x3(185, 8) }, { ex: SQUAT, sets: x3(225, 5) }, { ex: ROW, sets: x3(135, 8) }, { ex: CURL, sets: x3(25, 12) }, { ex: FACE, sets: x3(40, 12) }, { ex: OHP, sets: x3(95, 8) }];
    const w = one(ctx, spec, [x3(185, 4), null, x3(115, 8), [[25, 12], null, [25, 12]], x3(40, 8), undefined]);
    const s = i => w.plan.exercises[i].slotId;
    const all = ctx.get('pickQuestions(w, { max: 9 })');
    assert.deepEqual(all.map(q => [q.id, q.slotId || null]), [['sessionDown', null], ['liftSkipped', s(1)], ['liftShort', s(0)], ['loadDown', s(2)], ['liftShort', s(4)], ['liftShort', s(3)]], 'worst first');
    assert.equal(ctx.get('pickQuestions(w).length'), 3); assert.equal(ctx.get('reviewOpenCount(w)'), 6);
    assert.equal(new Set(all.filter(q => q.slotId).map(q => q.slotId)).size, 5, 'never two questions about one lift');
    // passing a question over in this sitting brings up the next
    assert.deepEqual(ctx.get(`pickQuestions(w, { skip: new Set(['systemic:session']) }).map(q => q.id)`), ['liftSkipped', 'liftShort', 'loadDown']);
    // every option of every question carries a label; follow-ups are one of the four kinds
    all.forEach(q => q.options.forEach(o => { assert.ok(o.label); assert.ok(!o.follow || ['pain', 'time', 'body', 'act'].includes(o.follow)); }));
  });

  t.test('review: a session answer spreads to the lifts it explains (§4.6.5)', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 8) }, { ex: SQUAT, sets: x3(225, 5) }, { ex: ROW, sets: x3(135, 8) }, { ex: CURL, sets: x3(25, 12) }];
    const logs = [x3(185, 3), x3(225, 3), x3(115, 8), [[25, 12], null, [25, 12]]];
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(spec)});`);
    const run = (pick, more = '{}') => { ctx.run(`var w = runW('r', ${J(logs)}, { keep: false }); ans(w, ${JSON.stringify(pick)}, ${more});`); return ctx.get('w'); };
    const cause = (w, i) => w.review.findings.filter(f => f.slotId === w.plan.exercises[i].slotId).map(f => f.cause || null);
    // off day: every shortfall except a main lift that was far short from its first set
    let w = run('offDay');
    assert.deepEqual([cause(w, 0), cause(w, 1), cause(w, 2), cause(w, 3)], [[null], ['offDay'], ['offDay'], ['offDay']]);
    assert.equal(w.checkin.offDay, true); assert.equal(w.checkin.stop, undefined, 'the session was finished'); assert.equal(w.status, 'partial');
    assert.deepEqual(ctx.get('pickQuestions(w, { now: w.end }).map(q => q.slotId)'), [w.plan.exercises[0].slotId], 'the bench is still asked about');
    // weights too high: reps only; the light row and the missing set stay open
    w = run('tooHeavy');
    assert.deepEqual([cause(w, 0), cause(w, 1), cause(w, 2), cause(w, 3)], [['tooHeavy'], ['tooHeavy'], [null], [null]]);
    assert.deepEqual(w.checkin.flags.map(f => f.tag), ['tooHeavy', 'tooHeavy']);
    // pain in the knee: the lifts that load it
    w = run('pain', `{ joints: [{ area: 'knee', sev: 2 }] }`);
    assert.deepEqual([cause(w, 0), cause(w, 1)], [[null], ['pain']]);
    assert.deepEqual(w.checkin.joints, [{ area: 'knee', sev: 2 }]); assert.deepEqual(w.checkin.flags, [{ slotId: w.plan.exercises[1].slotId, exId: SQUAT, tag: 'pain' }]);
    // worn out, with how the body felt
    w = run('Still worn out from training', `{ body: 0 }`);
    assert.equal(w.checkin.body, 0); assert.deepEqual(cause(w, 1), ['fatigue']); assert.equal(w.checkin.stop, 'fatigue', 'sets were left undone');
    // an answer about one lift wins over the session's
    ctx.run(`ans(w, 'form', {}, 0);`); w = ctx.get('w');
    assert.equal(ctx.get('pickQuestions(w, { now: w.end }).length'), 0);
    ctx.run(`var w = runW('r', ${J(logs)}, { keep: false }); ans(w, 'offDay'); var q = reviewQuestion(w, fOf(w, 'repsShort', 1)); reviewAnswer(w, q, q.options.find(o => o.cause === 'form'), {}, w.end);`);
    assert.deepEqual(ctx.get(`[fOf(w, 'repsShort', 1).cause, fOf(w, 'repsShort', 1).src, fOf(w, 'loadDown', 2).src]`), ['form', 'answer', 'session']);
    assert.deepEqual(ctx.get('w.checkin.flags.map(f => f.tag)'), ['tooTechnical']);
  });

  t.test('review: stopping early: time, fatigue, pain, equipment and "meant to" each become the right checkin', ctx => {
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(six)});`);
    const logs = [undefined, undefined, [[100, 8], [100, 8], null], null, null, null];
    const run = (pick, more = '{}') => { ctx.run(`var w = runW('r', ${J(logs)}, { keep: false }); ans(w, ${JSON.stringify(pick)}, ${more}); reviewClose(w, w.end + 60000);`); return ctx.get('w'); };
    let w = run('time', '{ hadMin: 40 }');
    assert.deepEqual(w.checkin, { at: w.end + 60000, src: 'review', stop: 'time', hadMin: 40 });
    assert.equal(w.status, 'cutShort'); assert.ok(w.review.findings.filter(f => f.slotId).every(f => f.cause === 'time'), 'the tail and the unfinished lift');
    assert.equal(w.review.skipped, undefined); assert.equal(w.review.closedAt, w.end + 60000);
    assert.deepEqual(ctx.get('reviewPill(w)'), { text: 'Cut short · out of time', tone: 'warn' });
    w = run('fatigue', '{ body: 1 }');
    assert.equal(w.checkin.stop, 'fatigue'); assert.equal(w.checkin.body, 1); assert.equal(ctx.get('pickQuestions(w, { now: w.end }).length'), 0);
    w = run('pain', `{ joints: [{ area: 'wrist', sev: 3 }, { area: 'nose', sev: 9 }] }`);
    assert.equal(w.checkin.stop, 'pain'); assert.deepEqual(w.checkin.joints, [{ area: 'wrist', sev: 3 }], 'only real joints, severity 1 to 3');
    assert.match(ctx.get(`reviewPainNote(w, w.checkin.joints)`), /professional/);
    w = run('equipment');
    assert.equal(w.checkin.stop, 'equipment'); assert.equal(w.checkin.ignore.length, 4, 'left for equipment: not held against the lifts');
    w = run('onPurpose');
    assert.equal(w.checkin.stop, 'other'); assert.equal(w.checkin.ignore.length, 4); assert.equal(w.status, 'cutShort');
    // closing the sheet without answering leaves it open for later, and says so
    ctx.run(`var w = runW('r', ${J(logs)}, { keep: false }); reviewAsked(w, pickQuestions(w)[0]); reviewClose(w, w.end + 5);`); w = ctx.get('w');
    assert.equal(w.review.skipped, true); assert.deepEqual(w.review.asked, ['stopEarly']); assert.equal('checkin' in w, false); assert.equal(w.status, 'partial');
    ctx.run(`ans(w, 'time'); reviewClose(w, w.end + 9);`); assert.equal(ctx.get('w.review.skipped'), undefined);
  });

  t.test('review: per-lift causes: tags, what is ignored, and effort from the log', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 8) }, { ex: SQUAT, sets: x3(225, 5) }, { ex: CURL, sets: x3(25, 12) }, { ex: FACE, sets: x3(40, 12) }, { ex: OHP, sets: x3(95, 8) }, { ex: ROW, sets: x3(135, 8) }];
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(spec)});`);
    ctx.run(`var w = runW('r', [${J([[185, 8, 8], [185, 6, 9], [185, 5, 9]])}, ${J([[225, 5, 7], [225, 5, 8], [225, 5, 8]])}, ${J(x3(25, 8))}, null, 'ok', 'ok']);`);
    const s = i => ctx.get(`w.plan.exercises[${i}].slotId`);
    assert.deepEqual(ctx.get('pickQuestions(w, { now: w.end }).map(q => q.id)'), ['liftShort', 'liftShort', 'liftSkipped']);
    ctx.run(`ans(w, 'form'); ans(w, 'logging'); ans(w, 'equipment');`);
    assert.deepEqual(ctx.get('w.checkin.flags'), [{ slotId: s(0), exId: BENCH, tag: 'tooTechnical' }]);
    assert.deepEqual(ctx.get('w.checkin.ignore'), [s(2), s(3)], 'logged wrong and equipment are not the lift\'s doing');
    assert.equal(ctx.get('w.checkin.effort'), 8.5, 'the mean of the top RPE of each main lift');
    assert.equal(ctx.get('w.checkin.stop'), undefined);
    // answering again replaces the earlier answer
    ctx.run(`var q = reviewQuestion(w, fOf(w, 'repsShort', 0)); reviewAnswer(w, q, q.options.find(o => o.cause === 'tooHeavy'), {}, w.end);`);
    assert.equal(ctx.get('w.review.answers.length'), 3); assert.deepEqual(ctx.get('w.checkin.flags.map(f => f.tag)'), ['tooHeavy']);
    // a check-in typed into an earlier build (no src) is never overwritten
    ctx.run(`w.checkin = { at: 5, effort: 6, flags: [] }; resolveAnswers(w);`);
    assert.deepEqual(ctx.get('w.checkin'), { at: 5, effort: 6, flags: [] });
  });

  t.test('review: fixing the log drops the flag and its answer; unrelated answers stay', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 8) }, { ex: CURL, sets: x3(25, 12) }];
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(spec)}); var w = runW('r', [${J(x3(185, 4))}, ${J(x3(25, 6))}]); ans(w, 'logging'); ans(w, 'tooHeavy');`);
    assert.equal(ctx.get('w.review.answers.length'), 2); assert.equal(ctx.get('w.review.verdict'), 'wellBelow');
    // the bench was 8s all along: edit the reps and save the way the editor does
    ctx.run(`w.exercises[0].sets.forEach(s => { s.reps = 8; }); finishPlanFields(w);`);
    assert.equal(ctx.get('fOf(w, "repsHalf", 0)'), null); assert.deepEqual(ctx.get('w.review.answers.map(a => a.cause)'), ['tooHeavy']);
    assert.equal(ctx.get('w.review.work'), 0.75); assert.deepEqual(ctx.get('w.checkin.flags.map(f => f.exId)'), [CURL]);
    // and the curls too: nothing left, no checkin
    ctx.run(`w.exercises[1].sets.forEach(s => { s.reps = 12; }); finishPlanFields(w);`);
    assert.deepEqual(ctx.get('[w.review.findings, w.review.answers, "checkin" in w, w.review.verdict]'), [[], null, false, 'onPlan']);
  });

  t.test('review: actions change the routine: today\'s numbers, lower 5 and 10 %, swaps, removal', ctx => {
    const spec = [{ ex: BENCH, sets: [[45, 10, 'W'], ...x3(185, 8)] }, { ex: CURL, sets: x3(25, 12) }, { ex: FACE, sets: x3(40, 12) }];
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(spec)});`);
    const tw = i => ctx.get(`S.templates.r.exercises[${i}].sets.map(s => [s.weight, s.reps])`);
    // "Meant to" on a lighter weight offers making it the plan straight away
    ctx.run(`var w = runW('r', [${J([[45, 10], [165, 8], [165, 8], [160, 8]])}, 'ok', 'ok']); var q = pickQuestions(w, { now: w.end })[0], o = q.options.find(o => o.cause === 'onPurpose');`);
    assert.deepEqual(ctx.get('[q.id, o.follow, o.acts]'), ['loadDown', 'act', [{ act: 'adoptLoad', label: 'Make 165 lbs the plan' }]]);
    ctx.run(`var a = reviewAnswer(w, q, o, { act: 'adoptLoad' }, w.end), r = applyReviewAct(w, a);`);
    assert.deepEqual(ctx.get('r'), { tid: 'r', text: "Bench Press (Barbell): today's weight is now the plan" });
    assert.deepEqual(tw(0), [[45, 10], [165, 8], [165, 8], [160, 8]], 'working sets only, each from its own set');
    // short reps answered "meant to": the action is offered only the second time running
    ctx.run(`var w1 = runW('r', ['ok', ${J(x3(25, 8))}, 'ok'], { start: T0 + DAY }); var q1 = pickQuestions(w1, { now: w1.end })[0], o1 = q1.options.find(o => o.cause === 'onPurpose');`);
    assert.equal(ctx.get('o1.follow'), undefined); ctx.run(`reviewAnswer(w1, q1, o1, {}, w1.end); derivedReset();`);
    ctx.run(`var w2 = runW('r', ['ok', ${J([[25, 8], [25, 8], [25, 7]])}, 'ok'], { start: T0 + 2 * DAY }); var q2 = pickQuestions(w2, { now: w2.end })[0], o2 = q2.options.find(o => o.cause === 'onPurpose');`);
    assert.deepEqual(ctx.get('o2.acts'), [{ act: 'adoptReps', label: "Make today's reps the plan" }]);
    ctx.run(`applyReviewAct(w2, reviewAnswer(w2, q2, o2, { act: 'adoptReps' }, w2.end));`);
    assert.deepEqual(tw(1), [[25, 8], [25, 8], [25, 7]]);
    // lower 5 % and 10 %: rounded down to a loadable weight, never below the bar, always a real drop
    ctx.run(`S.settings.barWeight = 45; var f = { key: 'repeatShort:' + w.plan.exercises[0].slotId, code: 'repeatShort', sev: 3, slotId: w.plan.exercises[0].slotId, exId: '${BENCH}', n: { runs: 3 } }; w.review.findings.push(f);`);
    ctx.run(`var r5 = applyReviewAct(w, { key: f.key, act: 'lower5' });`);
    assert.deepEqual(tw(0), [[45, 10], [155, 8], [155, 8], [150, 8]], '165 × 0.95 = 156.75 → 155; 160 × 0.95 = 152 → 150'); assert.match(ctx.get('r5.text'), /lowered 5 %/);
    ctx.run(`applyReviewAct(w, { key: f.key, act: 'lower10' });`);
    assert.deepEqual(tw(0), [[45, 10], [135, 8], [135, 8], [135, 8]]);
    ctx.run(`S.templates.r.exercises[0].sets.forEach(s => { if (s.type !== 'W') s.weight = 47.5; }); applyReviewAct(w, { key: f.key, act: 'lower5' });`);
    assert.deepEqual(tw(0).slice(1), x3(45, 8), 'one step down, to the bar');
    assert.equal(ctx.get(`applyReviewAct(w, { key: f.key, act: 'lower5' })`), null, 'nothing under the empty bar');
    // a variation picked from the library replaces the lift; its weights start blank
    ctx.run(`var rs = applyReviewAct(w, { key: f.key, act: 'swapVariation' }, '${DBB}');`);
    assert.equal(ctx.get('rs.text'), 'Bench Press (Dumbbell) replaces Bench Press (Barbell) in R r'); assert.deepEqual(tw(0), [[45, 10], [null, 8], [null, 8], [null, 8]]);
    assert.equal(ctx.get('S.templates.r.exercises[0].slotId'), ctx.get('w.plan.exercises[0].slotId'), 'the slot keeps its id, so history still lines up');
    // a swap made in the session, kept
    ctx.run(`mkRoutine('s', ${J([{ ex: OHP, sets: x3(95, 8) }, { ex: CURL, sets: x3(25, 12) }])}); var ws = runW('s', [${J(x3(40, 10))}, 'ok'], { mut: w => { w.exercises[0].exId = '${DBB}'; } });
      var fs = fOf(ws, 'swapped', 0), rk = applyReviewAct(ws, { key: fs.key, act: 'keepSwap' });`);
    assert.equal(ctx.get('rk.text'), 'Bench Press (Dumbbell) replaces Overhead Press (Barbell) in R s');
    assert.deepEqual(ctx.get(`[S.templates.s.exercises[0].exId, S.templates.s.exercises[0].sets.map(s => [s.weight, s.reps])]`), [DBB, x3(40, 10)]);
    // removal takes the slot out of the routine and out of any block
    ctx.run(`S.templates.r.blocks = [{ id: 'b1', kind: 'circuit', rounds: 3, slotIds: [S.templates.r.exercises[1].slotId, S.templates.r.exercises[2].slotId] }];
      var f3 = { key: 'repeatSkip:' + w.plan.exercises[2].slotId, code: 'repeatSkip', sev: 3, slotId: w.plan.exercises[2].slotId, exId: '${FACE}', n: { runs: 3 } }; w.review.findings.push(f3); var rr = applyReviewAct(w, { key: f3.key, act: 'removeSlot' });`);
    assert.equal(ctx.get('rr.text'), 'Face Pull removed from R r'); assert.deepEqual(ctx.get('S.templates.r.exercises.map(x => x.exId)'), [DBB, CURL]);
    assert.deepEqual(ctx.get('S.templates.r.blocks[0].slotIds.length'), 1);
    // the routine is gone (deleted, or a repeat of a past workout): questions still ask why, but offer no action
    ctx.run(`delete S.templates.r; var qn = reviewQuestion(w, f); var ql = reviewQuestion(w, fOf(w, 'loadDown', 0));`);
    assert.deepEqual(ctx.get('qn.options.map(o => o.label)'), ['Keep trying']); assert.equal(ctx.get(`ql.options.find(o => o.cause === 'onPurpose').follow`), undefined);
    assert.equal(ctx.get(`applyReviewAct(w, { key: f.key, act: 'lower5' })`), null);
    assert.deepEqual(ctx.get(`pickQuestions(w, { now: w.end, max: 9 }).filter(q => q.id === 'repeatShort' || q.id === 'repeatSkip')`), [], 'a pattern with nothing to change is not asked about');
  });

  t.test('review: settings: off asks nothing, always adds one effort question to a clean session', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 8) }, { ex: CURL, sets: x3(25, 12) }];
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(spec)}); var clean = runW('r', []), short = runW('r', [${J(x3(185, 4))}], { start: T0 + 1000 });`);
    const q = (w, mode) => ctx.get(`(S.settings.autoreg = Object.assign({}, S.settings.autoreg, { checkin: '${mode}' }), pickQuestions(${w}, { now: ${w}.end }).map(q => q.id))`);
    assert.deepEqual([q('clean', 'smart'), q('short', 'smart')], [[], ['liftShort']]);
    assert.deepEqual([q('clean', 'off'), q('short', 'off')], [[], []]);
    assert.equal(ctx.get('short.review.findings.length'), 1, 'off still evaluates and flags');
    assert.deepEqual([q('clean', 'always'), q('short', 'always')], [['effort'], ['liftShort']]);
    ctx.run(`var qe = pickQuestions(clean, { now: clean.end })[0]; reviewAnswer(clean, qe, qe.options[2], {}, clean.end);`);
    assert.deepEqual(ctx.get('[clean.checkin.effort, clean.checkin.src]'), [9, 'review']); assert.deepEqual(q('clean', 'always'), []);
    ctx.run(`finishPlanFields(clean)`); assert.equal(ctx.get('clean.checkin.effort'), 9, 'the effort answer survives a re-save');
  });

  t.test('review: no nagging: questions expire after a week, a repeated "meant to" is remembered for a month', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 8) }, { ex: CURL, sets: x3(25, 12) }, { ex: FACE, sets: x3(40, 12) }];
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(spec)});`);
    const logs = `['ok', ${J(x3(25, 8))}, 'ok']`;
    ctx.run(`var a = runW('r', ${logs}, { start: T0 - 9 * DAY });`);
    assert.equal(ctx.get('pickQuestions(a, { now: a.end + 6 * DAY }).length'), 1); assert.deepEqual(ctx.get('pickQuestions(a, { now: a.end + 8 * DAY })'), []);
    assert.deepEqual(ctx.get('pickQuestions(a)'), [], 'nine days on, History only shows the flag');
    // "meant to" twice running, the offer to make it the plan declined: carried over, not asked a third time
    ctx.run(`ans(a, 'onPurpose'); derivedReset(); var b = runW('r', ${logs}, { start: T0 - 6 * DAY }); ans(b, 'onPurpose'); derivedReset(); var c = runW('r', ${logs}, { start: T0 - 3 * DAY });`);
    assert.deepEqual(ctx.get(`[fOf(c, 'repsShort', 1).cause, fOf(c, 'repsShort', 1).src]`), ['onPurpose', 'evidence']); assert.deepEqual(ctx.get('pickQuestions(c, { now: c.end })'), []);
    assert.deepEqual(ctx.get('c.checkin.ignore'), [ctx.get('c.plan.exercises[1].slotId')]);
    // three sessions short running would be a pattern, but sessions put down to "meant to" don't count toward it
    assert.equal(ctx.get(`fOf(c, 'repeatShort', 1)`), null);
    // a pattern question answered "Keep trying" waits a month
    ctx.run(`mkRoutine('p', ${J([{ ex: OHP, sets: x3(95, 8) }, { ex: SQUAT, sets: x3(225, 5) }])});
      var sh = [${J(x3(95, 5))}, 'ok']; runW('p', sh, { start: T0 - 8 * DAY }); runW('p', sh, { start: T0 - 6 * DAY }); var p3 = runW('p', sh, { start: T0 - 4 * DAY });`);
    assert.equal(ctx.get('pickQuestions(p3, { now: p3.end })[0].id'), 'repeatShort');
    ctx.run(`ans(p3, 'Keep trying'); derivedReset(); var p4 = runW('p', sh, { start: T0 - 2 * DAY });`);
    assert.ok(ctx.get(`fOf(p4, 'repeatShort', 0)`), 'still flagged'); assert.deepEqual(ctx.get('pickQuestions(p4, { now: p4.end }).map(q => q.id)'), ['liftShort'], 'but only the ordinary question');
  });

  t.test('review: a daily routine asks at most one question, a mobility flow none', ctx => {
    const day = [PLANK, 'b_push-up', FACE, CURL, 'b_chin-tucks'].map(ex => ({ ex, sets: [[null, 10], [null, 10]] }));
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('day', ${J(day)}, { daily: true });`);
    ctx.run(`var w = runW('day', ['ok', 'ok', null, null, null]);`);
    assert.deepEqual(ctx.get('pickQuestions(w, { max: 9 }).map(q => q.id)'), ['stopEarly']);
    ctx.run(`ans(w, 'time', { hadMin: 5 });`); assert.deepEqual(ctx.get('[w.checkin.stop, w.checkin.hadMin, w.status]'), ['time', 5, 'cutShort']); assert.deepEqual(ctx.get('pickQuestions(w)'), []);
    ctx.run(`var m = runW('day', ['ok', null, null, null, null], { mut: w => { w.daily = false; w.kind = 'mobility'; } });`);
    assert.deepEqual(ctx.get('pickQuestions(m)'), []); assert.equal(ctx.get('reviewPill(m).tone'), 'warn');
  });

  t.test('review: the logger\'s "Last time" note and History\'s pill', ctx => {
    const spec = [{ ex: BENCH, sets: x3(135, 10) }, { ex: SQUAT, sets: x3(225, 5) }, { ex: PLANK, sets: x3(null, 60) }, { ex: CURL, sets: x3(25, 12) }];
    kit(ctx); ctx.run(ANS); ctx.run(`mkRoutine('r', ${J(spec)}); var a = runW('r', [${J(x3(135, 5))}, ${J([[205, 5], [205, 5], null])}, ${J(x3(null, 30))}, 'ok'], { start: T0 - 3 * DAY }); ans(a, 'tooHeavy', {}, 1);
      var now = newWorkoutFromTemplate(S.templates.r); now.start = T0;`);
    assert.equal(ctx.get(`lastTimeNote('${BENCH}', now)`), 'Last time: 5, 5, 5 of 10 · too heavy');
    assert.equal(ctx.get(`lastTimeNote('${SQUAT}', now)`), 'Last time: 2 of 3 sets · 205 lbs, planned 225 lbs');
    assert.equal(ctx.get(`lastTimeNote('${PLANK}', now)`), 'Last time: 0:30, 0:30, 0:30 of 1:00');
    assert.equal(ctx.get(`lastTimeNote('${CURL}', now)`), '', 'nothing to say about a lift done as written');
    assert.equal(ctx.get(`lastTimeNote('${OHP}', now)`), '');
    assert.deepEqual(ctx.get('reviewPill(a)'), { text: 'Below plan · 5 flags', tone: 'warn' });
    assert.deepEqual(ctx.get('verdictText(a.review)'), { label: 'Below plan', detail: '67 % of the planned work' });
    // a clean session after it: the note goes
    ctx.run(`var b = runW('r', [], { start: T0 - DAY });`);
    assert.equal(ctx.get(`lastTimeNote('${BENCH}', now)`), ''); assert.equal(ctx.get('reviewPill(b)'), null);
    ctx.run(`var c = runW('r', [${J(x3(135, 13))}, ${J(x3(245, 5))}, ${J(x3(null, 80))}, 'ok'], { start: T0 - 3600e3 });`);
    assert.deepEqual(ctx.get('reviewPill(c)'), { text: 'Above plan', tone: 'good' });
  });

  t.test('review: stored inside the workout document, undone with one step, and bookkeeping saves make no step', ctx => {
    kit(ctx); ctx.run(ANS);
    ctx.run(`store.persist = true; undoBaseline(); mkRoutine('r', ${J([{ ex: BENCH, sets: x3(135, 10) }, { ex: SQUAT, sets: x3(225, 5) }])}); save('templates', 'r'); undoTick();
      var w = runW('r', [${J(x3(135, 5))}]); save('workouts', w.id); undoTick();`); ctx.flushTimers();
    const stored = JSON.parse(ctx.localStorage._map.get('ironlog_v1'));
    const sw = stored.workouts[ctx.get('w.id')];
    assert.equal(sw.review.rev, 1); assert.equal(sw.review.findings[0].code, 'repsHalf'); assert.equal(sw.status, 'completed', 'every set was ticked: completion counts sets, the review counts the work');
    assert.deepEqual(Object.keys(stored).filter(k => /review/i.test(k)), [], 'no new collection: an older page keeps the data it does not read');
    const steps = ctx.get('UNDO.past.length');
    // an answer is one undo step, named for what it was
    ctx.run(`ans(w, 'tooHeavy'); save('workouts', w.id); undoTick();`);
    assert.equal(ctx.get('UNDO.past.length'), steps + 1); assert.equal(ctx.get('undoText(UNDO.past[UNDO.past.length - 1]).text'), 'Answered session review');
    // showing and closing the sheet is saved, but is not a step of its own
    ctx.run(`reviewClose(w, w.end + 5); saveQuiet('workouts', w.id); undoTick();`); ctx.flushTimers();
    assert.equal(ctx.get('UNDO.past.length'), steps + 1);
    assert.equal(JSON.parse(ctx.localStorage._map.get('ironlog_v1')).workouts[ctx.get('w.id')].review.closedAt, ctx.get('w.end + 5'));
    // undo takes the answer back and leaves the flag and the close stamp
    ctx.run(`undoStep(-1); undoTick();`);
    assert.deepEqual(ctx.get(`[S.workouts[w.id].review.answers, S.workouts[w.id].review.findings[0].cause, "checkin" in S.workouts[w.id]]`), [null, null, false]);
    // an action is one step with the routine: undoing it restores the routine too
    ctx.run(`w = S.workouts[w.id]; var f = fOf(w, 'repsHalf', 0); var q = reviewQuestion(w, f); var a = reviewAnswer(w, q, q.options.find(o => o.cause === 'tooHeavy'), { act: 'lower10' }, w.end);
      w.review.findings.push({ key: 'repeatShort:' + f.slotId, code: 'repeatShort', sev: 3, slotId: f.slotId, exId: f.exId, n: { runs: 3 } });
      var r = applyReviewAct(w, { key: 'repeatShort:' + f.slotId, act: 'lower10' }); undoName(r.text); save('templates', r.tid); save('workouts', w.id); undoTick();`);
    assert.deepEqual(ctx.get(`S.templates.r.exercises[0].sets.map(s => s.weight)`), [120, 120, 120]);
    assert.equal(ctx.get('undoText(UNDO.past[UNDO.past.length - 1]).text'), 'Bench Press (Barbell): weight lowered 10 %');
    ctx.run(`undoStep(-1); undoTick();`);
    assert.deepEqual(ctx.get(`S.templates.r.exercises[0].sets.map(s => s.weight)`), [135, 135, 135]);
  });
};
