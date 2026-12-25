import { REVIEW_KIT } from './helpers.mjs';

// Session review, part 1 (MASTER_PLAN §4.6.1–4.6.4, §4.6.8): what evaluate() says about a workout against its plan.
const BENCH = 'b_bench-press-barbell', SQUAT = 'b_squat-barbell', ROW = 'b_bent-over-row-barbell', CURL = 'b_bicep-curl-dumbbell', FACE = 'b_face-pull', PULL = 'b_pull-up', ASSIST = 'b_assisted-pull-up', PLANK = 'b_plank', RUN = 'b_running', OHP = 'b_overhead-press-barbell', DBB = 'b_bench-press-dumbbell';
const x3 = (w, r) => [[w, r], [w, r], [w, r]];

export default t => {
  const { assert } = t;
  const kit = ctx => { ctx.run(REVIEW_KIT); return ctx; };
  const J = v => JSON.stringify(v, (k, x) => x === undefined ? 'ok' : x); // 'ok' = done as planned (undefined doesn't survive JSON)
  // one routine, one run: returns the stored workout
  const one = (ctx, spec, logs, opts = '{}', extra = '{}') => { kit(ctx); ctx.run(`mkRoutine('r', ${J(spec)}, ${extra}); var w = runW('r', ${J(logs)}, ${opts});`); return ctx.get('w'); };

  t.test('evaluate: Noah\'s example: 3 × 10 at 135 logged 5, 5, 5 is half the work, flagged, and asked about', ctx => {
    let w = one(ctx, [{ ex: BENCH, sets: x3(135, 10) }], [x3(135, 5)]);
    assert.equal(w.review.work, 0.5); assert.equal(w.review.verdict, 'wellBelow', 'the routine\'s only lift');
    const f = ctx.get('fOf(w, "repsHalf", 0)');
    assert.equal(f.sev, 3); assert.deepEqual(f.n.reps, [15, 30]); assert.equal(f.n.at, 135); assert.equal(f.key, 'repsHalf:' + w.plan.exercises[0].slotId);
    assert.equal(ctx.get('findingText(fOf(w, "repsHalf", 0), w)'), 'Bench Press (Barbell): 15 of 30 planned reps at 135 lbs');
    const q = ctx.get('pickQuestions(w)');
    assert.equal(q.length, 1); assert.equal(q[0].id, 'liftShort'); assert.match(q[0].prompt, /15 of 30 planned reps at 135 lbs\. What happened\?/);
    // with a second lift done as written the session is below, not well below
    w = ctx.get(`(mkRoutine('r2', ${J([{ ex: BENCH, sets: x3(135, 10) }, { ex: SQUAT, sets: x3(225, 5) }])}), w = runW('r2', ${J([x3(135, 5)])}))`);
    assert.equal(w.review.work, 0.75); assert.equal(w.review.verdict, 'below');
    // answering Too heavy stores the cause and hands the engine a tooHeavy flag
    ctx.run(`var q = pickQuestions(w)[0]; reviewAnswer(w, q, q.options.find(o => o.cause === 'tooHeavy'))`);
    assert.equal(ctx.get('fOf(w, "repsHalf", 0).cause'), 'tooHeavy'); assert.equal(ctx.get('fOf(w, "repsHalf", 0).src'), 'answer');
    assert.deepEqual(ctx.get('w.checkin.flags'), [{ slotId: w.plan.exercises[0].slotId, exId: BENCH, tag: 'tooHeavy' }]);
    assert.equal(ctx.get('w.checkin.src'), 'review'); assert.deepEqual(ctx.get('pickQuestions(w)'), []);
  });

  t.test('evaluate: a session logged exactly to plan has no findings and asks nothing; no plan, no review', ctx => {
    const w = one(ctx, [{ ex: BENCH, sets: [[45, 10, 'W'], ...x3(135, 10)] }, { ex: CURL, sets: x3(25, 12) }], []);
    assert.deepEqual(w.review.findings, []); assert.equal(w.review.verdict, 'onPlan'); assert.equal(w.review.work, 1);
    assert.equal(w.status, 'completed'); assert.equal('checkin' in w, false);
    assert.deepEqual(ctx.get('pickQuestions(w)'), []);
    assert.deepEqual(ctx.get('verdictText(w.review)'), { label: 'On plan', detail: 'everything done as written' });
    assert.equal(ctx.get('reviewPill(w)'), null);
    // empty workouts, history before Phase 1B and patch-file imports carry no plan
    ctx.run(`var e = newWorkoutFromTemplate(null); e.exercises.push({ exId: '${BENCH}', notes: '', restSec: 90, ss: 0, sets: [{ type: 'N', weight: 135, reps: 5, done: true }] }); e.end = e.start + 600000; finishPlanFields(e)`);
    assert.equal(ctx.get('"review" in e'), false); assert.equal(ctx.get('evaluate(e)'), null); assert.equal(ctx.get('reviewRefresh(e)'), null);
    // run twice, same answer
    assert.deepEqual(ctx.get('evaluate(w)'), ctx.get('evaluate(w)'));
  });

  t.test('evaluate: sets: skipped by role, setsShort by how many were done, extra sets never make up for a missing one', ctx => {
    const spec = [{ ex: BENCH, sets: x3(135, 5) }, { ex: DBB, sets: x3(50, 8) }, { ex: CURL, sets: [[25, 10], [25, 10], [25, 10], [25, 10]] }, { ex: FACE, sets: x3(40, 12) }];
    let w = one(ctx, spec, [undefined, null, [[25, 10], null, [25, 10], [25, 10]], [[40, 12], null, null]]);
    assert.equal(ctx.get('fOf(w, "skipped", 1).sev'), 3, 'a secondary lift');
    assert.deepEqual(ctx.get('[fOf(w, "setsShort", 2).sev, fOf(w, "setsShort", 2).n.sets]'), [2, [3, 4]]);
    assert.equal(ctx.get('fOf(w, "setsShort", 3).sev'), 3, 'half or fewer done');
    assert.equal(w.review.work, 0.538, '(3 + 0 + 3 + 1) of 13, to three places');
    w = ctx.get(`(w = runW('r', [undefined, undefined, undefined, null]))`);
    assert.equal(ctx.get('fOf(w, "skipped", 3).sev'), 2, 'an accessory');
    // one planned set missed, two added on top: still short
    w = ctx.get(`(w = runW('r', [undefined, undefined, undefined, [[40, 12], [40, 12], null]], { mut: w => { w.exercises[3].sets.push({ type: 'N', weight: 40, reps: 12, done: true, doneAt: 1 }, { type: 'N', weight: 40, reps: 12, done: true, doneAt: 2 }); } }))`);
    assert.deepEqual(ctx.get('fOf(w, "setsShort", 3).n.sets'), [2, 3]);
    // a planned set deleted mid-session, and an exercise removed, count as not done
    w = ctx.get(`(w = runW('r', undefined, { mut: w => { w.exercises[0].sets.splice(1, 1); w.exercises.splice(3, 1); } }))`);
    assert.deepEqual(ctx.get('fOf(w, "setsShort", 0).n.sets'), [2, 3]); assert.ok(ctx.get('fOf(w, "skipped", 3)'));
  });

  t.test('evaluate: reps: minor and major misses, half, heavy triples, rep ranges, blank reps', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 5) }, { ex: DBB, sets: x3(50, 10) }, { ex: CURL, sets: x3(25, 12) }, { ex: FACE, sets: x3(40, 3) }];
    let w = one(ctx, spec, [[[185, 5], [185, 5], [185, 4]], [[50, 10], [50, 9], [50, 9]], [[25, 12], [25, 10], [25, 11]], [[40, 3], [40, 3], [40, 2]]]);
    assert.deepEqual(ctx.get('[fOf(w, "repsShort", 0).sev, fOf(w, "repsShort", 0).n.reps]'), [2, [14, 15]], 'one set, one rep: minor (R4)');
    assert.equal(ctx.get('fOf(w, "repsShort", 1).sev'), 3, 'two sets short: major (R5)');
    assert.equal(ctx.get('fOf(w, "repsShort", 2).sev'), 3, 'three reps in total: major');
    assert.equal(ctx.get('fOf(w, "repsShort", 3).sev'), 2, 'one rep short of a triple is minor, not half');
    assert.equal(ctx.get('fOf(w, "repsHalf")'), null);
    assert.deepEqual(ctx.get('pickQuestions(w).map(q => q.slotId || q.id)'), ['sessionDown', w.plan.exercises[1].slotId, w.plan.exercises[2].slotId], 'all four down: the session question first; minor misses are noted, not asked about');
    // doing more than the floor on one set never offsets a short one
    w = ctx.get(`(w = runW('r', [[[185, 8], [185, 2], [185, 5]]]))`);
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 0).n.reps'), [12, 15]);
    // a rep range: the bottom of the range is on plan even when 10 was prefilled; under it is short
    ctx.run(`mkRoutine('rng', ${J([{ ex: BENCH, sets: x3(135, 10), rx: { scheme: 'double', repMin: 8, repMax: 12, targetRpe: 8 } }])})`);
    w = ctx.get(`(w = runW('rng', [${J(x3(135, 8))}]))`);
    assert.deepEqual(w.review.findings, []); assert.equal(w.review.work, 1);
    w = ctx.get(`(w = runW('rng', [${J(x3(135, 6))}]))`);
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 0).n.reps'), [18, 24]);
    // planned reps blank: the target's repMin; neither: scored on sets only
    ctx.run(`mkRoutine('blank', ${J([{ ex: BENCH, sets: x3(135, null), rx: { scheme: 'linear', repMin: 5, repMax: 5 } }, { ex: CURL, sets: x3(25, null) }])})`);
    w = ctx.get(`(w = runW('blank', [${J(x3(135, 3))}, ${J(x3(25, 2))}]))`);
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 0).n.reps'), [9, 15]);
    assert.equal(ctx.get('w.review.findings.filter(f => f.slotId === w.plan.exercises[1].slotId).length'), 0);
  });

  t.test('evaluate: weight: lighter than planned, kg rounding, last time as the basis, assisted and weighted bodyweight', ctx => {
    let w = one(ctx, [{ ex: SQUAT, sets: x3(225, 5) }], [x3(205, 5)]);
    assert.deepEqual(ctx.get('[fOf(w, "loadDown", 0).sev, fOf(w, "loadDown", 0).n]'), [2, { load: [205, 225], basis: 'plan' }]);
    assert.equal(w.review.work, 1, 'reps were made'); assert.equal(w.review.verdict, 'onPlan');
    assert.equal(ctx.get('findingText(fOf(w, "loadDown", 0), w)'), 'Squat (Barbell): 205 lbs instead of the planned 225 lbs');
    w = ctx.get(`(w = runW('r', [${J(x3(200, 5))}]))`);
    assert.equal(ctx.get('fOf(w, "loadDown", 0).sev'), 3, '11 % lighter'); assert.equal(w.review.verdict, 'below', 'a severity-3 shortfall');
    w = ctx.get(`(w = runW('r', [[[225, 5], [225, 5], [205, 5]]]))`);
    assert.equal(ctx.get('fOf(w, "loadDown", 0)'), null, 'one set of three is not half');
    // 60 kg typed against a planned 135 lb is 2 % off: never a flag
    ctx.run(`mkRoutine('kg', ${J([{ ex: BENCH, sets: x3(135, 5) }])})`);
    w = ctx.get(`(w = runW('kg', [${J(x3(60 / 0.45359237, 5))}]))`);
    assert.deepEqual(w.review.findings, []);
    w = ctx.get(`(w = runW('kg', [${J(x3(130, 5))}]))`);
    assert.deepEqual(w.review.findings, [], '5 lb is one step but under 5 %');
    // planned weight blank: compared with the same set last time; a lift never done has nothing to compare
    ctx.run(`mkRoutine('nw', ${J([{ ex: OHP, sets: x3(null, 5) }])})`);
    w = ctx.get(`(w = runW('nw', [${J(x3(100, 5))}], { start: T0 - 3 * DAY }))`);
    assert.deepEqual(w.review.findings, []);
    w = ctx.get(`(w = runW('nw', [${J(x3(85, 5))}]))`);
    assert.deepEqual(ctx.get('fOf(w, "loadDown", 0).n'), { load: [85, 100], basis: 'last' });
    assert.match(ctx.get('findingText(fOf(w, "loadDown", 0), w)'), /85 lbs instead of last time's 100 lbs/);
    // assisted: more assistance is lighter. weighted bodyweight with 0 planned: nothing to flag at bodyweight
    ctx.run(`S.settings.bodyWeight = 180; mkRoutine('bw', ${J([{ ex: ASSIST, sets: x3(40, 8) }, { ex: PULL, sets: x3(0, 6) }])})`);
    w = ctx.get(`(w = runW('bw', [${J(x3(70, 8))}, ${J(x3(0, 6))}]))`);
    assert.equal(ctx.get('fOf(w, "loadDown", 0).sev'), 3, '140 → 110 effective'); assert.equal(ctx.get('fOf(w, "loadDown", 1)'), null);
    assert.match(ctx.get('findingText(fOf(w, "loadDown", 0), w)'), /−70 lbs instead of the planned −40 lbs/);
    w = ctx.get(`(w = runW('bw', [${J(x3(20, 8))}, ${J(x3(25, 6))}]))`);
    assert.deepEqual(ctx.get('codes(w)'), ['above', 'above', 'strongDay'], 'less help and added weight are both more than planned');
  });

  t.test('evaluate: a replaced exercise is "swapped": sets compared, reps and load not; twice running is a watch', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 5) }, { ex: CURL, sets: x3(25, 12) }];
    const swap = `{ mut: w => { w.exercises[0].exId = '${DBB}'; } }`;
    let w = one(ctx, spec, [x3(60, 3)], swap);
    assert.deepEqual(ctx.get('codes(w)'), ['swapped']); assert.equal(ctx.get('fOf(w, "swapped", 0).sev'), 1); assert.equal(ctx.get('fOf(w, "swapped", 0).exId'), DBB);
    assert.equal(w.review.work, 1); assert.deepEqual(ctx.get('pickQuestions(w)'), []);
    w = ctx.get(`(w = runW('r', [${J(x3(60, 3))}], { start: T0 + DAY, ...${swap} }))`);
    assert.equal(ctx.get('fOf(w, "swapped", 0).sev'), 2);
    const q = ctx.get('pickQuestions(w, { now: w.end })');
    assert.equal(q[0].id, 'swapped'); assert.match(q[0].prompt, /You did Bench Press \(Dumbbell\) instead of Bench Press \(Barbell\) again/);
    assert.equal(ctx.get('findingText(fOf(w, "swapped", 0), w)'), 'Bench Press (Dumbbell) instead of Bench Press (Barbell)');
  });

  t.test('evaluate: effort: grind, easy and above need every floor met; extra work only counts when the plan was done', ctx => {
    const rx = { scheme: 'linear', repMin: 5, repMax: 5, targetRpe: 8 };
    const spec = [{ ex: BENCH, sets: x3(185, 5), rx }, { ex: SQUAT, sets: x3(225, 5), rx }, { ex: ROW, sets: x3(135, 8) }, { ex: CURL, sets: x3(25, 10) }];
    let w = one(ctx, spec, [[[185, 5, 8], [185, 5, 8.5], [185, 5, 9]], [[225, 5, 6], [225, 5, 6], [225, 5, 6]], [[135, 10], [135, 10], [135, 11]], [[25, 10], [25, 10], [25, 10, null, 'F']]]);
    assert.deepEqual(ctx.get('[fOf(w, "grind", 0).sev, fOf(w, "grind", 0).n.rpe]'), [2, 9], 'last set a point over the target');
    assert.equal(ctx.get('fOf(w, "easy", 1).sev'), 1, 'two under the target');
    assert.deepEqual(ctx.get('fOf(w, "above", 2).n'), { reps: [31, 24], sets: [3, 3] });
    assert.equal(ctx.get('findingText(fOf(w, "above", 2), w)'), 'Bent Over Row (Barbell): every set beat the plan by 2 reps');
    assert.equal(ctx.get('fOf(w, "grind", 3).n.rpe'), 10, 'a failure set counts as RPE 10');
    assert.equal(w.review.verdict, 'above', 'no shortfall and half the lifts above or easy'); assert.ok(ctx.get('fOf(w, "strongDay")'));
    assert.deepEqual(ctx.get('reviewPill(w)'), { text: 'Above plan', tone: 'good' });
    // no RPE logged: no effort finding
    w = ctx.get(`(w = runW('r', []))`); assert.deepEqual(w.review.findings, []);
    // 5 % heavier with every floor met is above; heavier but short is just short
    w = ctx.get(`(w = runW('r', [${J(x3(195, 5))}]))`);
    assert.deepEqual(ctx.get('fOf(w, "above", 0).n'), { load: [195, 185], basis: 'plan' });
    w = ctx.get(`(w = runW('r', [${J(x3(195, 3))}]))`);
    assert.equal(ctx.get('fOf(w, "above", 0)'), null); assert.ok(ctx.get('fOf(w, "repsShort", 0)'));
    // an extra set after the planned ones is above; the same extra set never offsets a short one
    const extra = `{ mut: w => { w.exercises[3].sets.push({ type: 'N', weight: 25, reps: 10, done: true, doneAt: 5 }); } }`;
    w = ctx.get(`(w = runW('r', [], ${extra}))`); assert.deepEqual(ctx.get('fOf(w, "above", 3).n'), { sets: [4, 3] });
    w = ctx.get(`(w = runW('r', [undefined, undefined, undefined, ${J(x3(25, 6))}], ${extra}))`); assert.equal(ctx.get('fOf(w, "above", 3)'), null);
  });

  t.test('evaluate: evidence: what the log already says about why, and the causes it settles', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 8) }, { ex: DBB, sets: x3(50, 10) }, { ex: CURL, sets: x3(25, 12) }, { ex: FACE, sets: x3(40, 12) }];
    let w = one(ctx, spec, [[[185, 5], [185, 4], [185, 4]], [[50, 10], [50, 8], [50, 6]], [[25, 12], [25, 12], [25, 9, 9.5]], [[40, 12], [40, 9, 6], [40, 9, 7]]]);
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 0).ev'), ['firstSetMiss']);
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 1).ev'), ['fade'], 'first set made, last at 60 %');
    assert.deepEqual(ctx.get('[fOf(w, "repsShort", 2).ev, fOf(w, "repsShort", 2).cause, fOf(w, "repsShort", 2).src]'), [['toFailure'], 'tooHeavy', 'evidence'], 'RPE 9.5 on the short set settles it');
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 3).ev'), ['lowRpe']); assert.equal(ctx.get('fOf(w, "repsShort", 3).cause'), undefined);
    const q = ctx.get('pickQuestions(w, { max: 9 })');
    assert.deepEqual(q.map(x => x.id)[0], 'sessionDown'); assert.equal(q.length, 4); assert.equal(ctx.get('pickQuestions(w).length'), 3, 'never more than three'); assert.ok(!q.some(x => x.slotId === w.plan.exercises[2].slotId), 'no question where the log answered');
    assert.equal(q.find(x => x.slotId === w.plan.exercises[0].slotId).options[0].cause, 'tooHeavy', 'short from the first set: Too heavy first');
    assert.equal(q.find(x => x.slotId === w.plan.exercises[1].slotId).options[0].label, 'Ran out of gas', 'faded: fatigue first');
    assert.deepEqual(q.find(x => x.slotId === w.plan.exercises[3].slotId).options.slice(0, 2).map(o => o.cause), ['onPurpose', 'pain'], 'stopped with reps in hand');
    // a failure set on a half-done lift is still asked about
    w = ctx.get(`(w = runW('r', [[[185, 3, null, 'F'], [185, 3], [185, 3]]]))`);
    assert.equal(ctx.get('fOf(w, "repsHalf", 0).cause'), undefined); assert.equal(ctx.get('pickQuestions(w, { now: w.end }).length'), 1);
    // fade with rests cut to under 60 % of the planned 90 s: "Rushed it" leads
    w = ctx.get(`(w = runW('r', [undefined, [[50, 10], [50, 8], [50, 6]]], { gap: 60 }))`);
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 1).ev'), ['fade', 'restShort']);
    assert.equal(ctx.get('pickQuestions(w, { now: w.end })[0].options[0].label'), 'Rushed it');
    // ticked in a burst: no rest or cap evidence
    w = ctx.get(`(w = runW('r', [undefined, [[50, 10], [50, 8], [50, 6]]], { gap: 1 }))`);
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 1).ev'), ['fade']);
  });

  t.test('evaluate: evidence: layoff, bodyweight up, a joint flagged lately, deload', ctx => {
    kit(ctx);
    ctx.run(`S.settings.bodyWeight = 180; mkRoutine('r', ${J([{ ex: BENCH, sets: x3(185, 5) }, { ex: PULL, sets: x3(0, 8) }])});
      var a = runW('r', [], { start: T0 - 20 * DAY });`);
    // back after 20 days: a minor miss is put down to the layoff, a major one is still asked about
    let w = ctx.get(`(w = runW('r', [[[185, 5], [185, 5], [185, 4]], ${J(x3(0, 5))}]))`);
    assert.deepEqual(ctx.get('[fOf(w, "repsShort", 0).ev, fOf(w, "repsShort", 0).cause, fOf(w, "repsShort", 0).src]'), [['layoff'], 'layoff', 'evidence']);
    assert.equal(ctx.get('fOf(w, "repsShort", 1).cause'), undefined); assert.ok(ctx.get('fOf(w, "repsShort", 1).ev.includes("layoff")'));
    // bodyweight up 4 % since the lift's last session
    ctx.run(`S.measurements.entries.push({ id: 'm1', type: 'weight', value: 180, date: T0 - 30 * DAY }, { id: 'm2', type: 'weight', value: 188, date: T0 + DAY }); derivedReset();`);
    w = ctx.get(`(w = runW('r', [undefined, ${J(x3(0, 5))}], { start: T0 + 2 * DAY }))`);
    assert.ok(ctx.get('fOf(w, "repsShort", 1).ev.includes("bwUp")'));
    assert.equal(ctx.get('pickQuestions(w, { now: w.end })[0].options[0].label'), 'Heavier bodyweight');
    // a pain answer naming the shoulder: the next short press offers Pain first, shoulder ready
    ctx.run(`var q = pickQuestions(w, { now: w.end })[0]; reviewAnswer(w, q, q.options.find(o => o.cause === 'pain'), { joints: [{ area: 'shoulder', sev: 2 }] });
      var w2 = runW('r', [${J(x3(185, 3))}], { start: T0 + 4 * DAY }); var q2 = pickQuestions(w2, { now: w2.end })[0];`);
    assert.ok(ctx.get('fOf(w2, "repsShort", 0).ev.includes("jointHold")')); assert.equal(ctx.get('q2.options[0].cause'), 'pain'); assert.equal(ctx.get('q2.joint'), 'shoulder');
    // a deload session drops every shortfall one severity and raises no "above"
    w = ctx.get(`(w = runW('r', [${J(x3(185, 3))}, ${J(x3(0, 12))}], { start: T0 + 6 * DAY, mut: w => { w.plan.deload = true; } }))`);
    assert.deepEqual(ctx.get('[fOf(w, "repsShort", 0).sev, fOf(w, "repsShort", 0).ev.includes("deload")]'), [2, true]); assert.equal(ctx.get('fOf(w, "above")'), null);
  });

  t.test('evaluate: the session: cut short, the time cap, low completion, several lifts down, over time', ctx => {
    const six = [BENCH, SQUAT, ROW, CURL, FACE, OHP].map(ex => ({ ex, sets: x3(100, 8) }));
    // stopping after 3 of 6 exercises at 58 min of a 60-min cap: time, from the log, and nothing asked
    let w = one(ctx, six, [undefined, undefined, undefined, null, null, null], '{ gap: 387 }', '{ capSec: 3600 }');
    assert.deepEqual(ctx.get('[fOf(w, "cutShort").sev, fOf(w, "cutShort").n.sets, fOf(w, "cutShort").ev, fOf(w, "cutShort").cause, fOf(w, "cutShort").src]'), [3, [9, 18], ['tail', 'capHit'], 'time', 'evidence']);
    assert.ok(ctx.get('[3, 4, 5].every(i => fOf(w, "skipped", i).cause === "time")')); assert.deepEqual(ctx.get('pickQuestions(w)'), []);
    assert.equal(w.status, 'cutShort'); assert.equal(w.checkin.stop, 'time'); assert.equal(w.review.verdict, 'wellBelow');
    assert.deepEqual(ctx.get('reviewPill(w)'), { text: 'Cut short · out of time', tone: 'warn' });
    assert.equal(ctx.get('findingText(fOf(w, "cutShort"), w)'), 'Stopped with 9 sets left');
    // the same stop with time to spare: one session question instead of three per-lift ones
    w = ctx.get(`(w = runW('r', [undefined, undefined, undefined, null, null, null]))`);
    assert.equal(ctx.get('fOf(w, "cutShort").cause'), undefined); assert.equal(w.status, 'partial');
    const q = ctx.get('pickQuestions(w)');
    assert.equal(q.length, 1); assert.equal(q[0].id, 'stopEarly'); assert.match(q[0].prompt, /^You stopped with 9 sets left \(Overhead Press \(Barbell\), Bicep Curl \(Dumbbell\) and 1 more not started\)\. What happened\?$/, 'the main lift is named first');
    // a lift skipped in the middle is not a cut-short session
    w = ctx.get(`(w = runW('r', [undefined, null, undefined, undefined, undefined, undefined]))`);
    assert.equal(ctx.get('fOf(w, "cutShort")'), null); assert.equal(ctx.get('fOf(w, "lowCompletion")'), null, '15 of 18 is over 80 %');
    w = ctx.get(`(w = runW('r', [undefined, null, null, null, undefined, null]))`);
    assert.deepEqual(ctx.get('[fOf(w, "lowCompletion").sev, fOf(w, "lowCompletion").n.sets]'), [3, [6, 18]]);
    // finishing with nothing done
    w = ctx.get(`(w = runW('r', [null, null, null, null, null, null]))`);
    assert.equal(w.review.verdict, 'wellBelow'); assert.equal(w.review.work, 0); assert.ok(ctx.get('fOf(w, "cutShort")'));
    assert.deepEqual(ctx.get('pickQuestions(w).map(q => [q.id, q.prompt])'), [['stopEarly', 'You finished without a set done. What happened?']]);
    // three lifts short out of six started: systemic, asked as one session question
    w = ctx.get(`(w = runW('r', [${J(x3(100, 5))}, ${J(x3(100, 5))}, ${J(x3(100, 5))}]))`);
    assert.deepEqual(ctx.get('[fOf(w, "systemic").sev, fOf(w, "systemic").n.slots]'), [3, [3, 6]]);
    assert.equal(ctx.get('pickQuestions(w)[0].id'), 'sessionDown');
    w = ctx.get(`(w = runW('r', [${J(x3(100, 5))}, ${J(x3(100, 5))}]))`); assert.equal(ctx.get('fOf(w, "systemic")'), null);
    // over the cap, with rests running long
    w = ctx.get(`(w = runW('r', [], { gap: 260 }))`);
    assert.deepEqual(ctx.get('[fOf(w, "overTime").sev, fOf(w, "overTime").n.sec, fOf(w, "overTime").ev]'), [2, [4680, 3600], ['restLong']]);
    assert.equal(ctx.get('findingText(fOf(w, "overTime"), w)'), 'Ran 18 min over the 60-min cap'); assert.equal(w.review.verdict, 'onPlan');
    // no cap: 115 % of the estimate; ticked in a burst: no overTime at all
    ctx.run(`mkRoutine('nocap', ${J(six)})`);
    w = ctx.get(`(w = runW('nocap', [], { gap: 400 }))`); assert.match(ctx.get('findingText(fOf(w, "overTime"), w)'), /^Took 120 min, planned for about \d+$/);
    w = ctx.get(`(w = runW('nocap', [], { gap: 1, end: T0 + 3 * 3600e3 }))`); assert.equal(ctx.get('fOf(w, "overTime")'), null);
  });

  t.test('evaluate: patterns: three sessions short running, three skips in a row', ctx => {
    kit(ctx);
    ctx.run(`mkRoutine('r', ${J([{ ex: OHP, sets: x3(95, 8) }, { ex: FACE, sets: x3(40, 12) }, { ex: BENCH, sets: x3(135, 8) }])});
      var short = [${J(x3(95, 5))}, null, 'ok'];
      var a = runW('r', short, { start: T0 - 6 * DAY }), b = runW('r', short, { start: T0 - 3 * DAY });`);
    assert.equal(ctx.get('fOf(b, "repeatShort")'), null, 'two is not a pattern');
    let w = ctx.get(`(w = runW('r', short))`);
    assert.deepEqual(ctx.get('[fOf(w, "repeatShort", 0).sev, fOf(w, "repeatShort", 0).n.runs]'), [3, 3]);
    assert.deepEqual(ctx.get('[fOf(w, "repeatSkip", 1).sev, fOf(w, "repeatSkip", 1).n.runs]'), [3, 3]);
    assert.equal(ctx.get('findingText(fOf(w, "repeatShort", 0), w)'), 'Overhead Press (Barbell) has come up short 3 sessions running');
    const q = ctx.get('pickQuestions(w)');
    assert.deepEqual(q.map(x => x.id), ['repeatShort', 'repeatSkip'], 'one question per lift, for its worst finding');
    assert.deepEqual(q[0].options.map(o => o.act || null), ['lower5', 'lower10', 'adoptReps', 'swapVariation', null]);
    assert.deepEqual(q[1].options.map(o => o.act || null), ['removeSlot', 'swapVariation', null]);
    // a session in between that was short for lack of time breaks the run
    ctx.run(`var fb = fOf(b, "repsShort", 0); fb.cause = 'time'; fb.src = 'answer'; derivedReset(); var w3 = runW('r', short, { start: T0 + DAY, keep: false });`);
    assert.equal(ctx.get('fOf(w3, "repeatShort", 0)'), null);
    // the pattern follows the lift into another routine; the skip follows the slot
    ctx.run(`fb.cause = 'tooHeavy'; derivedReset(); mkRoutine('other', ${J([{ ex: OHP, sets: x3(95, 8) }, { ex: FACE, sets: x3(40, 12) }])}); var w4 = runW('other', [${J(x3(95, 5))}, null], { start: T0 + DAY, keep: false });`);
    assert.ok(ctx.get('fOf(w4, "repeatShort", 0)')); assert.equal(ctx.get('fOf(w4, "repeatSkip")'), null);
  });

  t.test('evaluate: timed holds, distance, interval blocks, daily routines and mobility flows', ctx => {
    // holds: minor up to 10 % of the planned seconds; half at 50 %
    let w = one(ctx, [{ ex: PLANK, sets: x3(null, 60) }, { ex: RUN, sets: [[2, 1200]] }, { ex: RUN, sets: [[null, 600]] }], [[[null, 60], [null, 60], [null, 50]], [[1.5, 1300]], [[null, 250]]]);
    assert.deepEqual(ctx.get('[fOf(w, "repsShort", 0).sev, fOf(w, "repsShort", 0).n]'), [2, { reps: [170, 180], q: 'sec' }]);
    assert.equal(ctx.get('findingText(fOf(w, "repsShort", 0), w)'), 'Plank: 2:50 of 3:00 planned');
    assert.deepEqual(ctx.get('fOf(w, "repsShort", 1).n'), { reps: [1.5, 2], q: 'dist' }, 'distance when a distance was planned');
    assert.deepEqual(ctx.get('fOf(w, "repsHalf", 2).n'), { reps: [250, 600], q: 'sec' }, 'else the seconds');
    w = ctx.get(`(w = runW('r', [${J(x3(null, 80))}]))`); assert.deepEqual(ctx.get('fOf(w, "above", 0).n'), { reps: [240, 180], sets: [3, 3], q: 'sec' });
    // an EMOM with missed rounds is short by those sets, as one finding for the block; an AMRAP is never short
    ctx.run(`var tb = mkRoutine('blk', ${J([{ ex: 'b_push-up', sets: [[null, 10], [null, 10], [null, 10], [null, 10]] }, { ex: CURL, sets: [[20, 10], [20, 10], [20, 10], [20, 10]] }, { ex: 'b_dip', sets: [[null, 8]] }, { ex: BENCH, sets: x3(135, 5) }, { ex: SQUAT, sets: x3(135, 5) }, { ex: ROW, sets: x3(135, 5) }])});
      tb.blocks = [{ id: 'be', kind: 'emom', rounds: 4, workSec: 60, slotIds: [tb.exercises[0].slotId, tb.exercises[1].slotId] }, { id: 'ba', kind: 'amrap', capSec: 300, slotIds: [tb.exercises[2].slotId] }];`);
    w = ctx.get(`(w = runW('blk', [[[null, 10], [null, 4], null, [null, 10]], [[20, 10], [20, 10], null, null], null, 'ok', 'ok', 'ok']))`);
    assert.deepEqual(ctx.get('w.review.findings.map(f => [f.code, f.block, f.n.sets])'), [['setsShort', 'be', [5, 8]]], 'reps inside a block are not compared, the AMRAP not at all');
    assert.match(ctx.get('findingText(w.review.findings[0], w)'), /^EMOM · 4 min: 5 of 8 planned sets$/); assert.deepEqual(ctx.get('pickQuestions(w)'), [], 'block rounds are never asked about one by one');
    // a daily routine: completion and skips only; at 100 % nothing, at 40 % exactly one question
    ctx.run(`mkRoutine('day', ${J([PLANK, 'b_push-up', FACE, CURL, 'b_chin-tucks'].map(ex => ({ ex, sets: [[null, 10], [null, 10]] })))}, { daily: true })`);
    w = ctx.get(`(w = runW('day', [[[null, 3], [null, 3]]]))`);
    assert.deepEqual(w.review.findings, [], 'reps are not judged in a daily routine'); assert.deepEqual(ctx.get('pickQuestions(w)'), []);
    w = ctx.get(`(w = runW('day', [undefined, undefined, null, null, null]))`);
    assert.equal(w.review.work, 0.4); assert.deepEqual(ctx.get('pickQuestions(w).map(q => q.id)'), ['stopEarly']);
    w = ctx.get(`(w = runW('day', [undefined, null, undefined, undefined, undefined]))`);
    assert.deepEqual(ctx.get('codes(w)'), ['skipped']); assert.deepEqual(ctx.get('pickQuestions(w)'), [], 'one drill skipped at 80 % asks nothing');
    // a mobility flow: completion only, never a question
    w = ctx.get(`(w = runW('day', [undefined, null, null, null, null], { mut: w => { w.daily = false; w.kind = 'mobility'; } }))`);
    assert.deepEqual(ctx.get('codes(w)'), ['lowCompletion']); assert.equal(ctx.get('fOf(w, "lowCompletion").sev'), 2); assert.deepEqual(ctx.get('pickQuestions(w)'), []);
    // warm-up drills added around a lifting session sit outside the plan and are ignored
    ctx.run(`mkRoutine('lift', ${J([{ ex: BENCH, sets: x3(135, 5) }])})`);
    w = ctx.get(`(w = runW('lift', [], { mut: w => { w.exercises.unshift({ exId: 'b_chin-tucks', role: 'prep', notes: '', restSec: 0, ss: 0, sets: [{ type: 'N', weight: null, reps: 10, done: false }] }); } }))`);
    assert.deepEqual(w.review.findings, []); assert.equal(w.review.work, 1);
  });

  t.test('evaluate: at most 12 findings, worst first; set markers for History', ctx => {
    const many = Array.from({ length: 16 }, (_, i) => ({ ex: [BENCH, SQUAT, ROW, CURL, FACE, OHP, DBB, PULL][i % 8], sets: x3(100, 8) }));
    let w = one(ctx, many, many.map((_, i) => i % 2 ? x3(100, 7) : x3(100, 3)));
    assert.equal(w.review.findings.length, 12); assert.ok(w.review.findings.every((f, i, a) => !i || a[i - 1].sev >= f.sev));
    assert.equal(w.review.findings[0].code, 'systemic');
    ctx.run(`mkRoutine('m', ${J([{ ex: BENCH, sets: [[45, 10, 'W'], ...x3(185, 5)] }, { ex: SQUAT, sets: x3(225, 5) }])}); var w = runW('m', [[[45, 10], [185, 5], [185, 3], [205, 5]], [[205, 5], [225, 8], null]]);
      var marks = [...evSetMarks(w)].map(([k, v]) => [k.split(':')[1], v.kind, v.text]);`);
    assert.deepEqual(ctx.get('marks'), [['2', 'short', '5 → 3'], ['3', 'up', '▲'], ['0', 'light', '225 lbs → 205 lbs'], ['1', 'up', '▲']]);
  });
};
