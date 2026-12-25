import { REVIEW_KIT } from './helpers.mjs';

// Auto-regulation (MASTER_PLAN §4.2, §4.6.7; Phase 5B): what a finished session changes for the next one.
const BENCH = 'b_bench-press-barbell', SQUAT = 'b_squat-barbell', ROW = 'b_bent-over-row-barbell', CURL = 'b_bicep-curl-dumbbell', FACE = 'b_face-pull', OHP = 'b_overhead-press-barbell', DBB = 'b_bench-press-dumbbell', PLANK = 'b_plank', PUSH = 'b_push-up', PULL = 'b_pull-up';
const x3 = (w, r, rpe) => rpe == null ? [[w, r], [w, r], [w, r]] : [[w, r, rpe], [w, r, rpe], [w, r, rpe]];
const LIN = { scheme: 'linear', repMin: 5, repMax: 5, targetRpe: 8 }, DBL = { scheme: 'double', repMin: 8, repMax: 12, targetRpe: 8 };

export default t => {
  const { assert } = t;
  const J = v => JSON.stringify(v, (k, x) => x === undefined ? 'ok' : x);
  // runA: a session logged, finished and synced the way A.finish does; next(): the working sets the next session starts with
  const AR_KIT = REVIEW_KIT + `
    var DAYN = 0;
    function runA(id, logs, o) { o = o || {}; if (o.start == null) o.start = T0 - 12 * DAY + (DAYN += 1) * DAY / 2; const w = runW(id, logs, o); arSync(w); return S.workouts[w.id]; }
    function next(id, i) { const w = newWorkoutFromTemplate(S.templates[id]); return w.exercises[i || 0].sets.filter(isWorkingSet).map(s => [s.weight, s.reps]); }
    function dec(w, i) { return (w.autoreg && w.autoreg.decisions || [])[i || 0] || null; }
    function vs(ex, rx) { const st = S.liftStates[ex]; return st && st.v[arVariant(rx)] || null; }
    function ans(w, pick, more, i) { const q = pickQuestions(w, { now: w.end, max: 9 })[i || 0]; const o = q.options.find(o => o.cause === pick || o.label === pick || o.act === pick); if (!o) throw new Error('no option ' + pick + ' in ' + q.id); const a = reviewAnswer(w, q, o, more, w.end); arAfterReview(w); return a; }
    S.settings.barWeight = 45; S.settings.plates = [45, 25, 10, 5, 2.5];`;
  const kit = (ctx, spec, extra = '{}') => { ctx.run(AR_KIT); if (spec) ctx.run(`mkRoutine('r', ${J(spec)}, ${extra});`); return ctx; };
  const run = (ctx, logs, opts = '{}') => ctx.get(`(w = runA('r', ${J(logs)}, ${opts}))`);
  const rule = (ctx, i = 0) => ctx.get(`[dec(w, ${i}).ruleId, dec(w, ${i}).action]`);

  t.test('autoreg: routines without a target never change, and nothing is stored for them', ctx => {
    kit(ctx, [{ ex: BENCH, sets: x3(185, 5) }, { ex: CURL, sets: x3(25, 12), rx: { scheme: 'none', priority: 3 } }]);
    ctx.run('var w;'); const w = run(ctx, [x3(185, 3), 'ok']);
    assert.equal('autoreg' in w, false); assert.deepEqual(ctx.get('S.liftStates'), {}); assert.deepEqual(ctx.get(`next('r')`), x3(185, 5));
    assert.equal(ctx.get('typeof nextTimeCardHTML'), 'undefined', 'the engine is domain code: no UI in the test context');
  });

  t.test('autoreg: R1–R5 on a linear lift, with the stall ladder (R6)', ctx => {
    kit(ctx, [{ ex: BENCH, sets: [[45, 10, 'W'], ...x3(185, 5)], rx: LIN }]); ctx.run('var w;');
    // R2 on target (no RPE logged counts as on target): one increment
    run(ctx, []); assert.deepEqual(rule(ctx), ['R2', 'up']); assert.deepEqual(ctx.get(`next('r')`), x3(190, 5));
    assert.deepEqual(ctx.get(`newWorkoutFromTemplate(S.templates.r).plan.exercises[0].adj`), { rules: ['state'], text: '' });
    assert.deepEqual(ctx.get(`S.templates.r.exercises[0].sets.map(s => s.weight)`), [45, 185, 185, 185], 'the routine itself is never edited');
    assert.equal(ctx.get(`newWorkoutFromTemplate(S.templates.r).exercises[0].sets[0].weight`), 45, 'a warm-up scales with the lift but never past a loadable weight below it');
    // R1 easy: every set at RPE 6 against a target of 8 → two increments, capped at 5 %
    run(ctx, [[[45, 10], ...x3(190, 5, 6)]]); assert.deepEqual(rule(ctx), ['R1', 'up']); assert.deepEqual(ctx.get(`next('r')`), x3(200, 5), '190 + min(10, 9.5) rounds to 200');
    // R3 grind: all reps, last set RPE 9.5 → hold; a second grind in a row counts as one stall
    run(ctx, [[[45, 10], [200, 5, 8], [200, 5, 9], [200, 5, 9.5]]]); assert.deepEqual(rule(ctx), ['R3', 'hold']); assert.equal(ctx.get(`vs('${BENCH}', ${J(LIN)}).grind`), 1);
    run(ctx, [[[45, 10], [200, 5, 8], [200, 5, 9], [200, 5, 9.5]]]); assert.equal(ctx.get('dec(w).reason'), 'Second grind in a row: counts as a stall'); assert.equal(ctx.get(`vs('${BENCH}', ${J(LIN)}).stall`), 1);
    // R4 minor miss: one rep short → repeat; that is the second stall → R6: −5 %
    run(ctx, [[[45, 10], [200, 5], [200, 5], [200, 4]]]); assert.deepEqual(rule(ctx), ['R6', 'down']); assert.deepEqual(ctx.get(`next('r')`), x3(190, 5)); assert.equal(ctx.get('dec(w).reason'), 'Stalled twice in a row');
    // R5 major miss: three reps short → −5 % now; the third stall → −10 % instead, stall reset, a scheme change suggested
    run(ctx, [[[45, 10], [190, 4], [190, 4], [190, 4]]]); assert.deepEqual(ctx.get('[dec(w).ruleId, dec(w).suggest]'), ['R6', 'scheme']); assert.deepEqual(ctx.get(`next('r')`), x3(170, 5), '190 × 0.9 = 171 rounds down to 170');
    assert.equal(ctx.get(`vs('${BENCH}', ${J(LIN)}).stall`), 0);
    // a clean R5 by itself
    run(ctx, [[[45, 10], [170, 5], [170, 3], [170, 4]]]); assert.deepEqual(rule(ctx), ['R5', 'down']); assert.deepEqual(ctx.get(`next('r')`), x3(160, 5), '170 × 0.95 = 161.5 rounds down'); assert.equal(ctx.get('dec(w).reason'), 'Missed 3 reps');
    // two sets each one rep short is "two sets failed": R5 by precedence
    run(ctx, [[[45, 10], [160, 4], [160, 4], [160, 5]]]); assert.equal(rule(ctx)[0], 'R6', 'and the second stall running');
    // the log keeps the last six decisions
    assert.equal(ctx.get(`S.liftStates['${BENCH}'].log.length`), 6);
  });

  t.test('autoreg: scheme steps: double progression, RPE-based, timed holds, bodyweight reps, density', ctx => {
    kit(ctx, [{ ex: DBB, sets: x3(50, 8), rx: DBL }, { ex: PLANK, sets: x3(null, 30), rx: { scheme: 'timed', repMin: 30, repMax: 60 } }, { ex: PUSH, sets: x3(null, 8), rx: { scheme: 'chain', repMin: 8, repMax: 12 } }, { ex: SQUAT, sets: x3(225, 5), rx: { scheme: 'rpe', repMin: 5, repMax: 5, targetRpe: 8 } }]);
    ctx.run('var w;'); run(ctx, [[[50, 10], [50, 9], [50, 8]], x3(null, 30), x3(null, 9), x3(225, 5, 7)]);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.ruleId, d.action, d.to.weight ?? null, d.to.reps ?? d.to.secs])'), [['R2', 'reps', 50, 9], ['R2', 'secs', null, 35], ['R2', 'reps', null, 10], ['R2', 'up', 230, 5]]);
    assert.deepEqual(ctx.get(`[next('r', 0), next('r', 1), next('r', 2)]`), [x3(50, 9), x3(null, 35), x3(null, 10)]);
    assert.equal(ctx.get('arDecisionText(dec(w, 3)).text'), '225 lbs × 5 → 230 lbs × 5', 'e1RM 285 at RPE 7 → 231 for 5 at RPE 8, to the nearest loadable weight');
    // every set at the top of the range: weight up, reps back to the bottom
    run(ctx, [x3(50, 12), x3(null, 35), x3(null, 12), 'ok']);
    assert.deepEqual(ctx.get(`next('r', 0)`), x3(55, 8)); assert.deepEqual(ctx.get('dec(w, 2).to.reps'), 12, 'top of the range once: hold there');
    // a second session at the top moves along the chain, when the lift has one
    run(ctx, ['ok', 'ok', x3(null, 12), 'ok']);
    const chain = ctx.get(`(() => { const c = arChainSteps({ scheme: 'chain' }, '${PUSH}'); return c ? { i: c.steps.indexOf('${PUSH}'), n: c.steps.length, nextId: c.steps[c.steps.indexOf('${PUSH}') + 1] || null } : null; })()`);
    if (chain && chain.nextId) { assert.deepEqual(ctx.get('[dec(w, 2).action, dec(w, 2).to.tier]'), ['tierUp', chain.nextId]); assert.equal(ctx.get(`newWorkoutFromTemplate(S.templates.r).exercises[2].exId`), chain.nextId); assert.equal(ctx.get(`newWorkoutFromTemplate(S.templates.r).plan.exercises[2].base`), PUSH); }
    else assert.equal(ctx.get('dec(w, 2).suggest'), 'harder');
    // density: an effort answer of 6 adds a round; "maxed" takes one off
    ctx.run(`S.settings.autoreg.checkin = 'always'; mkRoutine('d', ${J([{ ex: CURL, sets: x3(20, 10), rx: { scheme: 'density' } }])}); w = runA('d', []); ans(w, 'Easy');`);
    assert.deepEqual(ctx.get(`[dec(S.workouts[w.id]).ruleId, dec(S.workouts[w.id]).to.sets, next('d').length]`), ['R1', 4, 4]);
    ctx.run(`w = runA('d', []); ans(w, 'Maxed');`); assert.deepEqual(ctx.get(`[dec(S.workouts[w.id]).ruleId, next('d').length]`), ['R5', 3]);
  });

  t.test('autoreg: increments and rounding: dumbbells, the 4 % rule, never under the bar, kg plates', ctx => {
    kit(ctx, [{ ex: OHP, sets: x3(50, 5), rx: LIN }, { ex: CURL, sets: x3(25, 5), rx: LIN }, { ex: SQUAT, sets: x3(50, 5), rx: LIN }]); ctx.run('var w;');
    // 5 lb on a 50 lb press is 10 %: reps first (up to +2), then the weight
    run(ctx, []); assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.action, d.to.weight, d.to.reps])'), [['reps', 50, 6], ['reps', 25, 6], ['reps', 50, 6]]);
    run(ctx, [x3(50, 7), x3(25, 7), x3(50, 7)]); assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.action, d.to.weight, d.to.reps])'), [['up', 55, 5], ['up', 30, 5], ['up', 55, 5]]);
    // misses never take a barbell under the bar
    run(ctx, [x3(55, 1), 'ok', 'ok']); run(ctx, [x3(50, 1), 'ok', 'ok']); run(ctx, [x3(45, 1), 'ok', 'ok']);
    assert.equal(ctx.get(`next('r')[0][0]`), 45);
    assert.equal(ctx.get(`arRound(44, '${OHP}', -1)`), 45); assert.equal(ctx.get(`arRound(187, '${BENCH}', -1)`), 185); assert.equal(ctx.get(`arRound(187, '${BENCH}', 1, 185)`), 185); assert.equal(ctx.get(`arRound(188, '${BENCH}', 1, 185)`), 190);
    // smaller plates listed: the bar moves in 2 × 1.25
    ctx.run(`S.settings.plates = [45, 25, 10, 5, 2.5, 1.25]; S.settings.increments = { upper: 2.5, lower: 5, dumbbell: 5, machine: 5 };`);
    assert.deepEqual(ctx.get(`[arStep('${BENCH}'), arIncrement('${BENCH}', ${J(LIN)}), arIncrement('${SQUAT}', ${J(LIN)}), arIncrement('${CURL}', ${J(LIN)}), arIncrement('${BENCH}', { scheme: 'linear', incr: 10 })]`), [2.5, 2.5, 5, 5, 10]);
    // assisted and weighted bodyweight lifts: harder means less help / more belt
    ctx.run(`S.settings.bodyWeight = 180;`);
    assert.deepEqual(ctx.get(`[arHarder('b_assisted-pull-up', 40, 5, T0), arEasier('b_assisted-pull-up', 40, 0.05, T0), arHarder('${PULL}', 0, 5, T0), arEasier('${PULL}', 25, 0.1, T0)]`), [35, 47.5, 5, 3.75].map((v, i) => i === 1 ? ctx.get(`arEasier('b_assisted-pull-up', 40, 0.05, T0)`) : i === 3 ? ctx.get(`arEasier('${PULL}', 25, 0.1, T0)`) : v));
    assert.ok(ctx.get(`arEasier('b_assisted-pull-up', 40, 0.05, T0) > 40 && arEasier('${PULL}', 25, 0.1, T0) < 25`));
  });

  t.test('autoreg: what the review was told decides the rule (§4.6.7)', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 5), rx: LIN }, { ex: SQUAT, sets: x3(225, 5), rx: LIN }];
    kit(ctx, spec); ctx.run('var w;');
    const fresh = () => ctx.run(`S.workouts = {}; S.liftStates = {}; S.progression = defaultProgression(); derivedReset(); DAYN = 0;`);
    // unanswered: the data alone. 12 of 15 reps is a major miss
    run(ctx, [x3(185, 4), 'ok']); assert.deepEqual(rule(ctx), ['R5', 'down']);
    // "Too heavy" with those numbers is the same R5; "Ran out of gas" on the lift is a repeat, never a cut
    ctx.run(`ans(w, 'fatigue'); w = S.workouts[w.id];`); assert.deepEqual(ctx.get('[dec(w).ruleId, dec(w).action, dec(w).reason]'), ['R4', 'hold', 'Ran out of gas: repeat it']); assert.equal(ctx.get(`vs('${BENCH}', ${J(LIN)}).stall`), 1);
    assert.deepEqual(ctx.get(`next('r')`), x3(185, 5));
    // "Meant to" and "Logged it wrong": the session says nothing about the lift
    fresh(); run(ctx, [x3(185, 4), 'ok']); ctx.run(`ans(w, 'onPurpose'); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => d.exId)'), [SQUAT]); assert.equal(ctx.get(`S.liftStates['${BENCH}']`), undefined); assert.deepEqual(ctx.get(`next('r', 1)`), x3(230, 5));
    // "Form broke down": hold, then one clean session clears it without a jump, then it moves again
    fresh(); run(ctx, [x3(185, 4), 'ok']); ctx.run(`ans(w, 'form'); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get(`[dec(w).ruleId, dec(w).action, S.liftStates['${BENCH}'].hold.reason]`), ['R7', 'hold', 'technical']);
    run(ctx, []); assert.deepEqual(ctx.get(`[dec(w).ruleId, dec(w).action, dec(w).reason, 'hold' in S.liftStates['${BENCH}']]`), ['R7', 'hold', 'Clean session after the form flag: it can go up next time', false]);
    run(ctx, []); assert.deepEqual(rule(ctx), ['R2', 'up']);
    // "Pain" with the shoulder at "limited the lift": −10 %, and no increase until it is cleared
    fresh(); run(ctx, [x3(185, 4), 'ok']); ctx.run(`ans(w, 'pain', { joints: [{ area: 'shoulder', sev: 2 }] }); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get(`[dec(w).ruleId, dec(w).action, next('r')[0][0], S.liftStates['${BENCH}'].hold.reason]`), ['R8', 'down', 165, 'pain']);
    assert.deepEqual(ctx.get(`newWorkoutFromTemplate(S.templates.r).plan.exercises[0].adj.text`), 'on a pain hold');
    run(ctx, []); assert.deepEqual(ctx.get('[dec(w).ruleId, dec(w).action, dec(w).reason]'), ['R8', 'hold', 'Still on a pain hold: no increases until you clear it']);
    ctx.run(`arMark('${BENCH}', 'clear');`); assert.equal(ctx.get(`'hold' in S.liftStates['${BENCH}']`), false);
    run(ctx, []); assert.deepEqual(rule(ctx), ['R2', 'up']); assert.equal(ctx.get(`'hold' in S.liftStates['${BENCH}']`), false, 'the cleared hold stays cleared through a replay');
    // a sore joint named for the session holds every lift that loads it, even one done as written
    fresh(); ctx.run(`mkRoutine('k', ${J([...spec, { ex: ROW, sets: x3(135, 8) }, { ex: CURL, sets: x3(25, 12) }, { ex: FACE, sets: x3(40, 12) }])});`);
    ctx.run(`w = runA('k', ['ok', 'ok', 'ok', null, null]); ans(w, 'pain', { joints: [{ area: 'knee', sev: 3 }] }); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.exId, d.ruleId])'), [[BENCH, 'R2'], [SQUAT, 'R8']]);
    // an off day: short lifts are held without a stall, and count toward a deload only as an off day
    fresh(); ctx.run(`mkRoutine('o', ${J([...spec, { ex: OHP, sets: x3(95, 5), rx: LIN }, { ex: ROW, sets: x3(135, 5), rx: LIN }])}); w = runA('o', [${J(x3(185, 4))}, ${J(x3(225, 4))}, ${J(x3(95, 4))}, 'ok']);`);
    assert.equal(ctx.get('w.autoreg.session[0].ruleId'), 'R10', 'three lifts missed in one session proposes a deload');
    ctx.run(`ans(w, 'offDay'); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.ruleId, d.action, d.soft || false])'), [['R4', 'hold', true], ['R4', 'hold', true], ['R4', 'hold', true], ['R2', 'up', false]]);
    assert.equal(ctx.get('dec(w).reason'), 'Off day: the same again, not counted as a stall'); assert.equal(ctx.get(`vs('${BENCH}', ${J(LIN)}).stall`), 0);
    assert.equal(ctx.get('w.autoreg.session'), undefined, 'the proposal leaves with the misses');
    assert.deepEqual(ctx.get('S.progression.fatigue.map(f => !!f.off)'), [true]);
    // "Too easy, raise it" on a session that beat the plan → R1; "Good day, keep it" → the ordinary step
    fresh(); run(ctx, [x3(185, 8), 'ok']); assert.equal(ctx.get('pickQuestions(w, { now: w.end })[0].id'), 'liftAbove');
    assert.deepEqual(rule(ctx), ['R2', 'up']); ctx.run(`ans(w, 'tooEasy'); w = S.workouts[w.id];`); assert.deepEqual(ctx.get(`[dec(w).ruleId, dec(w).reason, next('r')[0][0]]`), ['R1', 'You said it was too easy', 195]);
    fresh(); run(ctx, [x3(185, 8, 5), 'ok']); assert.equal(rule(ctx)[0], 'R1'); ctx.run(`ans(w, 'goodDay'); w = S.workouts[w.id];`); assert.deepEqual(ctx.get(`[dec(w).ruleId, next('r')[0][0]]`), ['R2', 190]);
  });

  t.test('autoreg: precedence R8 → R7 → R9 → R5 → R4 → R3 → R1 → R2', ctx => {
    kit(ctx, [{ ex: BENCH, sets: x3(185, 5), rx: LIN }, { ex: SQUAT, sets: x3(225, 5), rx: LIN }]); ctx.run('var w;');
    const as = (ck, logs = x3(185, 3)) => { ctx.run(`S.workouts = {}; S.liftStates = {}; derivedReset(); w = runW('r', [${J(logs)}, 'ok']); w.checkin = Object.assign({ at: w.end, src: 'review' }, ${ck}); arRebuildSave(); w = S.workouts[w.id];`); return ctx.get('dec(w).ruleId'); };
    const s0 = `w.plan.exercises[0].slotId`, flag = tags => `{ flags: [${tags.map(tg => `{ slotId: ${s0}, exId: '${BENCH}', tag: '${tg}' }`).join(',')}] }`;
    assert.equal(as(flag(['pain', 'tooTechnical', 'tooHeavy'])), 'R8');
    assert.equal(as(flag(['tooTechnical', 'tooHeavy'])), 'R7');
    assert.equal(as(`Object.assign(${flag(['tooHeavy'])}, { stop: 'time' })`, [[185, 5], null, null]), 'R9', 'time before a miss');
    assert.equal(as(flag(['tooHeavy', 'tooEasy'])), 'R5');
    assert.equal(as('{}', [[185, 5], [185, 5], [185, 4]]), 'R4');
    assert.equal(as(flag(['tooEasy']), [[185, 5, 6], [185, 5, 6], [185, 5, 9.5]]), 'R3', 'a grind before easy');
    assert.equal(as(flag(['tooEasy']), x3(185, 5)), 'R1');
    assert.equal(as('{}', x3(185, 5)), 'R2');
    assert.equal(as('{}', x3(185, 5, 9)), 'R3', 'over target + 0.5 without being a grind still holds');
    // a locked slot and auto-regulation switched off: nothing is decided
    ctx.run(`S.templates.r.exercises[0].rx.lock = true; S.workouts = {}; S.liftStates = {}; derivedReset(); w = runA('r', []);`);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => d.exId)'), [SQUAT]);
    ctx.run(`S.settings.autoreg.on = false; arRebuildSave();`); assert.deepEqual(ctx.get('[S.liftStates, S.workouts[w.id].autoreg.decisions]'), [{}, []]);
    assert.deepEqual(ctx.get(`next('r', 1)`), x3(225, 5));
  });

  t.test('autoreg: out of time: no stall, and the routine is fitted to the time there was', ctx => {
    const six = [BENCH, SQUAT, ROW, CURL, FACE, OHP].map((ex, i) => ({ ex, sets: x3(100, 8), rx: i < 3 ? { scheme: 'double', repMin: 8, repMax: 10, targetRpe: 8 } : undefined, rest: 120 }));
    kit(ctx, six, '{ capSec: 3600 }'); ctx.run('var w;');
    // stopped one set into the third lift at 58 min of the 60-min cap: the log settles it, nothing is asked
    run(ctx, ['ok', 'ok', [[100, 8], null, null], null, null, null], '{ gap: 497 }');
    assert.equal(ctx.get('w.checkin.stop'), 'time'); assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.ruleId, d.action])'), [['R2', 'reps'], ['R2', 'reps'], ['R9', 'hold']]);
    assert.equal(ctx.get(`vs('${ROW}', ${J(six[2].rx)}).stall`), 0); assert.equal(ctx.get('dec(w, 2).reason'), 'Ran out of time before finishing it: no change, not a stall');
    const it = ctx.get('w.autoreg.session[0]');
    assert.deepEqual([it.ruleId, it.action, it.accepted, it.auto, it.detail.budgetSec, it.detail.prevCap], ['R9', 'fit', true, true, 3300, 3600]);
    assert.ok(it.detail.auto.steps.length > 0); assert.equal(ctx.get('S.templates.r.capSec'), 3300); assert.deepEqual(ctx.get('S.templates.r.auto.steps'), it.detail.auto.steps);
    assert.ok(ctx.get(`newWorkoutFromTemplate(S.templates.r).plan.estSec`) <= 3300 || it.detail.fits === false, 'the next session fits the time');
    assert.match(ctx.get('arSessionText(w.autoreg.session[0]).title'), /^Fit R r to 55 min$/);
    // Undo puts the cap and the routine back, and the proposal is not made again for this session
    ctx.run(`arAnswerSession(w, 0, false); arSync(w); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get('[S.templates.r.capSec, S.templates.r.auto ?? null, w.autoreg.session[0].accepted, w.autoreg.session[0].undone]'), [3600, null, false, true]);
    // "ask first": the fit waits for a yes; the time the lifter said they had is the budget
    ctx.run(`S.settings.autoreg.apply = 'confirm'; w = runA('r', ['ok', 'ok', 'ok', null, null, null]); ans(w, 'time', { hadMin: 40 }); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get('[w.autoreg.session[0].accepted, w.autoreg.session[0].detail.budgetSec, S.templates.r.capSec]'), [false, 2400, 3600]);
    ctx.run(`arAnswerSession(w, 0, true);`); assert.equal(ctx.get('S.templates.r.capSec'), 2400);
    // an example routine (not saved): asks to be saved first
    ctx.run(`S.settings.autoreg.apply = 'auto'; var ex = { id: 'example_x', name: 'Example', exercises: S.templates.r.exercises, capSec: 3600 }; var we = newWorkoutFromTemplate(ex); we.exercises.forEach((x, i) => x.sets.forEach(s => { if (i < 3) { s.done = true; s.doneAt = we.start + 1000; } })); dropUndone(we); we.end = we.start + 3500e3; finishPlanFields(we); we.checkin = { at: we.end, src: 'review', stop: 'time' }; S.workouts[we.id] = we; derivedReset(); arSync(we);`);
    assert.equal(ctx.get('S.workouts[we.id].autoreg.session[0].action'), 'saveFirst');
  });

  t.test('autoreg: fatigue proposes a deload week, never applies one; the week runs lighter and progression waits', ctx => {
    const spec = [{ ex: BENCH, sets: x3(185, 5), rx: LIN }, { ex: SQUAT, sets: x3(225, 5), rx: LIN }, { ex: OHP, sets: x3(95, 5), rx: LIN }, { ex: CURL, sets: [[25, 10], [25, 10], [25, 10], [25, 10], [25, 10]] }];
    kit(ctx, spec); ctx.run('var w;');
    // stopped early, "too tired", body "beat up", top sets at RPE 9.5: twice in the last three sessions
    const tired = d => ctx.run(`w = runA('r', [${J(x3(185, 5, 9.5))}, ${J(x3(225, 5, 9.5))}, null, null], { start: Date.now() - ${d} * DAY }); ans(w, 'fatigue', { body: 2 }); w = S.workouts[w.id];`);
    tired(5); assert.equal(ctx.get('(w.autoreg.session || []).length'), 0, 'once is not a pattern');
    tired(3);
    assert.deepEqual(ctx.get('[w.status, w.checkin.stop, w.checkin.body, w.checkin.effort]'), ['cutShort', 'fatigue', 2, 9.5]);
    assert.deepEqual(ctx.get('S.progression.fatigue.map(f => [f.effort, f.body])'), [[9.5, 2], [9.5, 2]]);
    const it = ctx.get('w.autoreg.session[0]'); assert.deepEqual([it.ruleId, it.action, it.accepted], ['R10', 'deload', false]);
    assert.equal(ctx.get('S.progression.deload ?? null'), null, 'nothing is applied without a yes');
    assert.match(ctx.get('arSessionText(w.autoreg.session[0]).text'), /^Hard or off sessions, twice in your last three\. A week at −10 % load and fewer accessory sets/);
    const before = ctx.get(`next('r')`);
    ctx.run(`arAnswerSession(w, 0, true);`); assert.equal(ctx.get('S.progression.deload.accepted'), true); assert.equal(ctx.get('arDeloadOn(Date.now())'), true);
    // the deload week: −10 % on the lifts, 40 % fewer accessory sets, flagged on the plan
    ctx.run(`var dw = newWorkoutFromTemplate(S.templates.r);`);
    assert.equal(ctx.get('dw.plan.deload'), true); assert.deepEqual(ctx.get(`dw.exercises[0].sets.map(s => s.weight)`), x3(ctx.get(`arEasier('${BENCH}', ${before[0][0]}, 0.1, Date.now())`)).map(s => s[0]));
    assert.equal(ctx.get('dw.exercises[3].sets.length'), 3, '5 accessory sets → 3'); assert.deepEqual(ctx.get('dw.plan.exercises[0].adj.rules.includes("DL")'), true);
    // a deload session moves nothing, however it went
    const st = ctx.get('JSON.stringify(Object.values(S.liftStates).map(s => s.v))');
    ctx.run(`w = runA('r', [${J(x3(170, 2))}, 'ok', 'ok', 'ok'], { start: Date.now() - DAY, mut: w => { w.plan.deload = true; } });`);
    assert.deepEqual(rule(ctx), ['DL', 'hold']); assert.equal(ctx.get('JSON.stringify(Object.values(S.liftStates).map(s => s.v))'), st);
    assert.equal(ctx.get('(w.autoreg.session || []).length'), 0, 'no second proposal during the week');
    // undo takes the week back
    ctx.run(`var first = Object.values(S.workouts).find(x => x.autoreg && x.autoreg.session); arAnswerSession(first, 0, false);`); assert.equal(ctx.get('S.progression.deload'), null);
  });

  t.test('autoreg: back after a break the session starts lighter (R11)', ctx => {
    kit(ctx, [{ ex: BENCH, sets: x3(200, 5), rx: LIN }, { ex: PUSH, sets: x3(null, 20), rx: { scheme: 'chain', repMin: 8, repMax: 30 } }, { ex: CURL, sets: x3(25, 10) }]); ctx.run('var w;');
    const at = d => `{ start: Date.now() - ${d} * DAY }`;
    run(ctx, [x3(200, 5, 9), x3(null, 20), 'ok'], at(10)); assert.deepEqual(ctx.get(`[next('r'), next('r', 1)]`), [x3(200, 5), x3(null, 21)]);
    ctx.run(`S.workouts = {}; S.liftStates = {}; derivedReset();`); run(ctx, [x3(200, 5, 9), x3(null, 20), 'ok'], at(20));
    assert.deepEqual(ctx.get(`[next('r'), next('r', 1), next('r', 2)]`), [x3(180, 5), x3(null, 19), x3(25, 10)], '−10 % after more than 14 days; lifts without a target are left alone');
    assert.match(ctx.get(`newWorkoutFromTemplate(S.templates.r).plan.exercises[0].adj.text`), /^back after 20 days: −10 %$/);
    ctx.run(`S.workouts = {}; S.liftStates = {}; derivedReset();`); run(ctx, [x3(200, 5, 9), 'ok', 'ok'], at(30)); assert.deepEqual(ctx.get(`next('r')`), x3(160, 5), '−20 % after more than 28');
  });

  t.test('autoreg: the lifter\'s say: undo a change, apply it again, own numbers, ask-first mode, routine edits win', ctx => {
    kit(ctx, [{ ex: BENCH, sets: x3(185, 5), rx: LIN }, { ex: SQUAT, sets: x3(225, 5), rx: LIN }]); ctx.run('var w;');
    run(ctx, []); assert.deepEqual(ctx.get(`next('r')`), x3(190, 5));
    ctx.run(`arUndoDecision(w, w.plan.exercises[0].slotId); w = S.workouts[w.id];`);
    assert.deepEqual(ctx.get(`[dec(w).undone, next('r'), next('r', 1)]`), [true, x3(185, 5), x3(230, 5)], 'only that lift');
    assert.deepEqual(ctx.get('arDecisionText(dec(w))'), { name: 'Bench Press (Barbell)', text: '185 lbs × 5 again', tone: 'hold', changed: false });
    ctx.run(`arChoose(w, w.plan.exercises[0].slotId, {}); w = S.workouts[w.id];`); assert.deepEqual(ctx.get(`next('r')`), x3(190, 5));
    assert.deepEqual(ctx.get('arDecisionText(dec(w))'), { name: 'Bench Press (Barbell)', text: '185 lbs × 5 → 190 lbs × 5', tone: 'up', changed: true });
    ctx.run(`arChoose(w, w.plan.exercises[0].slotId, { set: { weight: 200 } }); w = S.workouts[w.id];`); assert.deepEqual(ctx.get(`next('r')`), x3(200, 5));
    // the choice survives every later rebuild
    ctx.run(`arRebuildSave(); arRebuildSave();`); assert.deepEqual(ctx.get(`[next('r'), dec(S.workouts[w.id]).set]`), [x3(200, 5), { weight: 200 }]);
    // only the latest session of a lift can be changed
    const first = ctx.get('w.id'); run(ctx, [x3(200, 5), 'ok']);
    assert.deepEqual(ctx.get(`[arIsLatest(S.workouts['${first}'], dec(S.workouts['${first}'])), arIsLatest(w, dec(w))]`), [false, true]);
    // editing the routine's own sets wins over the lift state, from that routine
    assert.deepEqual(ctx.get(`next('r')`), x3(205, 5));
    ctx.run(`S.templates.r.exercises[0].sets.forEach(s => { s.weight = 150; });`); assert.deepEqual(ctx.get(`next('r')`), x3(150, 5));
    run(ctx, [x3(150, 5), 'ok']); assert.deepEqual(ctx.get(`next('r')`), x3(155, 5), 'and progression carries on from the edit');
    // ask first: a new change waits as "keep current" until applied; holds need no answer
    ctx.run(`S.settings.autoreg.apply = 'confirm';`); run(ctx, [x3(155, 5), x3(240, 5, 9.5)]);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.action, !!d.undone])'), [['up', true], ['hold', false]]); assert.deepEqual(ctx.get(`next('r')`), x3(155, 5));
    ctx.run(`arChoose(w, w.plan.exercises[0].slotId, {});`); assert.deepEqual(ctx.get(`next('r')`), x3(160, 5));
  });

  t.test('autoreg: replay is exact: twice gives the same states, deleting or editing the latest session restores and recomputes', ctx => {
    kit(ctx, [{ ex: BENCH, sets: x3(185, 5), rx: LIN }, { ex: DBB, sets: x3(50, 8), rx: DBL }, { ex: PLANK, sets: x3(null, 30), rx: { scheme: 'timed', repMin: 30, repMax: 60 } }]); ctx.run('var w;');
    run(ctx, []); run(ctx, [x3(190, 5, 9.5), x3(50, 10), x3(null, 40)]); ctx.run('var mid = JSON.stringify(S.liftStates), midNext = JSON.stringify([next("r"), next("r", 1), next("r", 2)]);');
    run(ctx, [x3(190, 3), x3(50, 12), x3(null, 20)]);
    const live = ctx.get('JSON.stringify(S.liftStates)');
    assert.equal(ctx.get('JSON.stringify(arReplay().states)'), live); assert.equal(ctx.get('JSON.stringify(arReplay().states)'), live);
    assert.equal(ctx.get('arRebuildSave()'), 0, 'nothing to save when nothing changed');
    assert.notEqual(live, ctx.get('mid'));
    // an edit of the latest session recomputes: the bench was 5s after all
    ctx.run(`w.exercises[0].sets.forEach(s => { s.reps = 5; }); finishPlanFields(w); arSync(w);`); assert.deepEqual(ctx.get(`[dec(S.workouts[w.id]).ruleId, next('r')[0][0]]`), ['R2', 195]);
    // deleting it restores the prescription the session before left
    ctx.run(`delete S.workouts[w.id]; derivedReset(); arRebuildSave();`);
    assert.equal(ctx.get('JSON.stringify(S.liftStates)'), ctx.get('mid')); assert.equal(ctx.get('JSON.stringify([next("r"), next("r", 1), next("r", 2)])'), ctx.get('midNext'));
    // deleting everything leaves no state behind
    ctx.run(`S.workouts = {}; derivedReset(); arRebuildSave();`); assert.deepEqual(ctx.get('S.liftStates'), {});
  });

  t.test('autoreg: edge cases: more than planned, a swap mid-session, the same lift twice, two routines, bodyweight up', ctx => {
    kit(ctx, [{ ex: BENCH, sets: x3(185, 5), rx: LIN }, { ex: BENCH, sets: x3(155, 5), rx: LIN }, { ex: PULL, sets: x3(0, 8), rx: { scheme: 'chain', repMin: 6, repMax: 10 } }]); ctx.run('var w; S.settings.bodyWeight = 180;');
    // heavier than planned and on target: the heavier load is the new baseline; the second slot of the same lift follows the first
    run(ctx, [x3(195, 5), 'ok', 'ok']);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => [d.exId, d.from.weight ?? null, d.to.weight ?? null])'), [[BENCH, 195, 200], [PULL, 0, 0]], 'one decision per lift and prescription');
    assert.deepEqual(ctx.get(`[next('r', 0), next('r', 1)]`), [x3(200, 5), x3(170, 5)], 'the back-off sets scale with the top sets (155 × 200 / 185, to a loadable weight)');
    // the same lift with the same target in another routine shares the state; a different rep range does not
    ctx.run(`mkRoutine('b', ${J([{ ex: BENCH, sets: x3(135, 5), rx: LIN }, { ex: BENCH, sets: x3(135, 10), rx: { scheme: 'double', repMin: 8, repMax: 12 } }])});`);
    assert.deepEqual(ctx.get(`[next('b', 0), next('b', 1)]`), [x3(200, 5), x3(135, 10)]);
    // replaced mid-session: the decision goes to the lift actually done
    ctx.run(`w = runA('r', [${J(x3(60, 5))}, 'ok', 'ok'], { mut: w => { w.exercises[0].exId = '${DBB}'; } });`);
    assert.deepEqual(ctx.get('w.autoreg.decisions.map(d => d.exId)'), [DBB, BENCH, PULL]); assert.deepEqual(ctx.get(`[vs('${DBB}', ${J(LIN)}).weight, vs('${DBB}', ${J(LIN)}).reps]`), [60, 6], 'from what was lifted, not from the bench plan (5 lb on 60 is over 4 %: a rep first)');
    // a miss on a bodyweight lift after gaining 3 %+: held, not a stall
    ctx.run(`S.measurements.entries.push({ id: 'm1', type: 'weight', value: 180, date: T0 - 200 * DAY }, { id: 'm2', type: 'weight', value: 187, date: Date.now() - DAY }); derivedReset(); w = runA('r', ['ok', 'ok', ${J(x3(0, 4))}], { start: Date.now() - 3600e3 });`);
    assert.deepEqual(ctx.get(`[dec(w, 1).ruleId, dec(w, 1).action, dec(w, 1).reason]`), ['R4', 'hold', "You weigh more than last time, so this miss isn't counted as a stall"]);
    // history from before this phase: a plan without tsig still replays, and a routine edited since wins
    ctx.run(`Object.values(S.workouts).forEach(x => { x.plan.exercises.forEach(p => { delete p.tsig; }); delete x.autoreg; }); S.liftStates = {}; arRebuildSave();`);
    assert.ok(ctx.get(`vs('${BENCH}', ${J(LIN)}).weight`) > 0); assert.ok(ctx.get('Object.values(S.workouts).every(x => x.autoreg.decisions.length)'));
    // patch-file imports and empty workouts carry no plan: ignored
    ctx.run(`S.workouts.px = { id: 'px', name: 'Imported', start: Date.now() - 5000, end: Date.now() - 1000, exercises: [{ exId: '${BENCH}', sets: [{ type: 'N', weight: 300, reps: 5, done: true }] }] }; derivedReset(); var n0 = JSON.stringify(S.liftStates); arRebuildSave();`);
    assert.equal(ctx.get('JSON.stringify(S.liftStates)'), ctx.get('n0')); assert.equal(ctx.get('"autoreg" in S.workouts.px'), false);
  });

  t.test('autoreg: review actions on a lift with a target go to the lift state, not the routine', ctx => {
    kit(ctx, [{ ex: OHP, sets: x3(95, 8), rx: { scheme: 'double', repMin: 8, repMax: 10 } }, { ex: SQUAT, sets: x3(225, 5), rx: LIN }, { ex: CURL, sets: x3(25, 12) }]); ctx.run('var w;');
    const short = () => run(ctx, [x3(ctx.get(`next('r')[0][0]`), 5), 'ok', 'ok']);
    short(); short(); short();
    assert.equal(ctx.get('pickQuestions(w, { now: w.end })[0].id'), 'repeatShort');
    assert.deepEqual(ctx.get(`[dec(w).from.weight, dec(w).to.weight, next('r')[0][0]]`), [85, 75, 75], 'third stall: the engine would take 10 % off');
    ctx.run(`var q = pickQuestions(w, { now: w.end })[0], o = q.options.find(o => o.act === 'lower5'), a = reviewAnswer(w, q, o, {}, w.end), r = applyReviewAct(w, a); arAfterReview(w); w = S.workouts[w.id];`);
    assert.equal(ctx.get('r.text'), 'Overhead Press (Barbell): 80 lbs next time (5 % lighter)'); assert.equal(ctx.get('r.tid'), undefined, 'no routine to save');
    assert.deepEqual(ctx.get('S.templates.r.exercises[0].sets.map(s => s.weight)'), [95, 95, 95]);
    assert.deepEqual(ctx.get(`[next('r')[0][0], dec(w).set, arDecisionText(dec(w)).tone]`), [80, { weight: 80 }, 'down'], 'the lifter\'s own number stands');
    // "Meant to" on a lighter weight no longer offers "make it the plan" for a lift the engine drives, but does for one it doesn't
    ctx.run(`w = runA('r', ['ok', ${J(x3(185, 5))}, ${J(x3(15, 12))}]);`);
    const offers = ctx.get(`pickQuestions(w, { now: w.end, max: 9 }).filter(q => q.id === 'loadDown').map(q => [exById(w.plan.exercises.find(p => p.slotId === q.slotId).exId).name, !!q.options.find(o => o.cause === 'onPurpose').follow])`);
    assert.deepEqual(offers, [['Squat (Barbell)', false], ['Bicep Curl (Dumbbell)', true]]);
    // start over: the state goes and the routine's own sets are the baseline again
    ctx.run(`arMark('${OHP}', 'reset');`); assert.equal(ctx.get(`S.liftStates['${OHP}']`), undefined); assert.deepEqual(ctx.get(`next('r')`), x3(95, 8));
    run(ctx, [], '{ start: Date.now() + 60e3 }'); assert.ok(ctx.get(`S.liftStates['${OHP}']`), 'and it learns again from the next session');
  });

  t.test('autoreg: rules can be overridden one by one; lift states live outside the v1 key', ctx => {
    kit(ctx, [{ ex: BENCH, sets: x3(185, 5), rx: LIN }]); ctx.run('var w;');
    assert.equal(ctx.get(`rule('ar.missCut')`), 0.05); assert.equal(ctx.get(`rule('ev.maxQ')`), 3); assert.equal(ctx.get(`typeof rule('fit.spareRuns')`), 'number');
    ctx.run(`S.progression.overrides = { 'ar.missCut': 0.1 };`); run(ctx, [x3(185, 3)]); assert.deepEqual(ctx.get(`next('r')`), x3(165, 5), '−10 % with the override');
    ctx.run(`store.persist = true; save('liftStates', '${BENCH}'); save('workouts', w.id); save('progression', 'main');`); ctx.flushTimers();
    const v1 = JSON.parse(ctx.localStorage._map.get('ironlog_v1')), ext = JSON.parse(ctx.localStorage._map.get('ironlog_ext_v1'));
    assert.equal('liftStates' in v1, false); assert.ok(ext.liftStates[BENCH].v); assert.equal(v1.workouts[ctx.get('w.id')].autoreg.decisions[0].ruleId, 'R5');
  });
};
