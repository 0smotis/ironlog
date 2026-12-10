// Phase 3: time-adaptive mobility (MASTER_PLAN §4.3, §3.5).
const SQUAT_DAY = `[{ exId: 'b_squat-barbell', slotId: 's1' }, { exId: 'b_leg-press', slotId: 's2' }, { exId: 'b_leg-extension', slotId: 's3' }, { exId: 'b_standing-calf-raise', slotId: 's4' }]`;
const TARGET_SETS = [null, ['ankles', 'hips'], ['shoulders', 'tspine', 'wrists'], ['lumbar'], ['neck', 'lats', 'pecs'], ['hamstrings', 'glutes', 'adductors', 'hipFlexors', 'calves']];

export default t => {
  const { assert } = t;

  t.test('mobility library: ~40 new drills; the existing five keep their ids; every drill has targets, style, time and a cue', ctx => {
    const added = ctx.get(`Object.keys(MOB_META).filter(id => MOB_META[id].pattern === 'mobility' && LIB[id] && LIB[id].bodyPart === 'Mobility').length`);
    assert.ok(added >= 35 && added <= 45, `${added} new drills`);
    assert.deepEqual(ctx.get(`Object.keys(MOB_META).filter(id => !LIB[id])`), [], 'every drill is in the library');
    for (const id of ['b_couch-stretch', 'b_elephant-walk', 'b_dead-hang', 'b_stretching', 'b_foam-rolling']) assert.ok(ctx.get(`!!LIB['${id}']`), id);
    assert.equal(ctx.get(`new Set(LIB_RAW.map(r => r[0].toLowerCase())).size === LIB_RAW.length`), true, 'no duplicate names');
    const bad = ctx.get(`mobDrills().filter(d => !d.mob.targets.length || d.mob.targets.some(x => !MOB_TARGETS.includes(x)) || !['dynamic','activation','capsule','static','decompress'].includes(d.mob.style) || !(d.mob.sec > 0) || !d.mob.cue || typeof d.mob.pre !== 'boolean').map(d => d.id)`);
    assert.deepEqual(bad, []);
    assert.equal(ctx.get(`exMeta('b_couch-stretch').mob.pre`), false, 'long static holds are not for before lifting');
    assert.equal(ctx.get(`exMeta('b_deep-squat-hold').pattern`), 'mobility');
    assert.equal(ctx.get(`exMeta('b_couch-stretch').pattern`), 'mobility', 'explicit meta still wins');
    assert.ok(ctx.get(`MOB_TARGETS.every(x => mobDrills().some(d => d.mob.targets.includes(x)))`), 'every area has drills');
  });

  t.test('mobility presets: 6–8 flows, valid drills, each inside its mode\'s time window', ctx => {
    const ps = ctx.get(`mobPresets().map(p => ({ id: p.id, mode: p.mode, est: p.estSec, n: p.steps.length, ok: p.steps.every(s => !!LIB[s.exId]) }))`);
    assert.ok(ps.length >= 6 && ps.length <= 8);
    const win = ctx.get('MOB_MODES');
    ps.forEach(p => { assert.ok(p.ok, p.id); assert.ok(p.est >= win[p.mode].lo && p.est <= win[p.mode].hi, `${p.id} ${p.est}s`); });
  });

  t.test('builder: each mode lands inside its time window for 6 different target sets and every context', ctx => {
    ctx.run(`var ex = ${SQUAT_DAY}`);
    const win = ctx.get('MOB_MODES');
    for (const mode of ['express', 'standard', 'deep']) for (const context of ['pre', 'post', 'standalone']) for (const targets of TARGET_SETS) {
      const f = ctx.get(`buildFlow({ mode: '${mode}', context: '${context}', exercises: ex, targets: ${JSON.stringify(targets)}, seed: 'x' })`);
      const label = `${mode}/${context}/${JSON.stringify(targets)}`;
      assert.ok(f.estSec >= win[mode].lo && f.estSec <= win[mode].hi, `${label}: ${f.estSec}s`);
      assert.equal(f.estSec, ctx.get(`flowEstSec(${JSON.stringify(f.steps)})`));
      if (mode === 'express') { assert.ok(f.steps.length >= 4 && f.steps.length <= 5, label); f.steps.forEach(s => assert.ok(s.sec * s.sides >= 40 && s.sec * s.sides <= 60, `${label} ${s.exId} ${s.sec}x${s.sides}`)); }
      assert.equal(new Set(f.steps.map(s => s.exId)).size, f.steps.length, `${label}: no drill twice`);
    }
  });

  t.test('builder: Express before a squat day works ankles, hips and t-spine with dynamic drills only, no long static holds', ctx => {
    ctx.run(`var ex = ${SQUAT_DAY}`);
    assert.deepEqual(ctx.get('sessionTargets(ex).slice(0, 3)'), ['ankles', 'hips', 'tspine']);
    for (const seed of ['a', 'b', 'c', 'd']) {
      const f = ctx.get(`buildFlow({ mode: 'express', context: 'pre', exercises: ex, seed: '${seed}' })`);
      const drills = f.steps.map(s => ctx.get(`exMeta('${s.exId}').mob`));
      drills.forEach(d => { assert.ok(['dynamic', 'activation'].includes(d.style)); assert.equal(d.pre, true); });
      const hit = new Set(drills.flatMap(d => d.targets));
      for (const a of ['ankles', 'hips', 'tspine']) assert.ok(hit.has(a), `${seed}: ${a}`);
    }
  });

  t.test('builder: Standard is a dynamic warm-up then capsule work; Deep ends with breathing and leans on static / decompression', ctx => {
    ctx.run(`var ex = ${SQUAT_DAY}`);
    const st = ctx.get(`buildFlow({ mode: 'standard', context: 'pre', exercises: ex, seed: 's' }).steps.map(s => exMeta(s.exId).mob.style)`);
    assert.ok(st.slice(0, 4).every(s => s === 'dynamic' || s === 'activation'), st.join());
    assert.ok(st.slice(4).includes('capsule'));
    assert.ok(!st.includes('static'), 'no static holds before lifting');
    const dp = ctx.get(`buildFlow({ mode: 'deep', context: 'standalone', seed: 's' })`);
    assert.ok(ctx.get(`MOB_BREATH`).includes(dp.steps[dp.steps.length - 1].exId));
    const styles = dp.steps.map(s => ctx.get(`exMeta('${s.exId}').mob.style`));
    assert.ok(styles.filter(s => s === 'static' || s === 'decompress').length >= styles.length / 2, styles.join());
    assert.ok(dp.steps.every(s => s.sec * s.sides >= 60), 'long holds');
  });

  t.test('builder: deterministic for a seed; Shuffle (another seed) can change it; rest day Express is desk decompression', ctx => {
    const a = ctx.get(`buildFlow({ mode: 'standard', seed: 1 })`), b = ctx.get(`buildFlow({ mode: 'standard', seed: 1 })`);
    assert.deepEqual(a, b);
    const names = new Set(Array.from({ length: 8 }, (_, i) => JSON.stringify(ctx.get(`buildFlow({ mode: 'standard', seed: ${i} }).steps.map(s => s.exId)`))));
    assert.ok(names.size > 1, 'shuffling gives other flows');
    const desk = ctx.get(`buildFlow({ mode: 'express', context: 'standalone', exercises: [] })`);
    assert.equal(desk.name, 'Desk decompression'); assert.deepEqual(desk.targets, ctx.get('MOB_DESK'));
  });

  t.test('builder: audit limitations weigh in (Standard adds the top one; Deep leads with it)', ctx => {
    ctx.run(`S.audit = { answers: { limitations: [{ area: 'wrist' }] } }; var ex = ${SQUAT_DAY}`);
    assert.ok(ctx.get(`autoTargets('standard', ex)`).includes('wrists'));
    assert.equal(ctx.get(`autoTargets('deep', ex)[0]`), 'wrists');
    const n = ctx.get(`buildFlow({ mode: 'deep', exercises: ex, seed: 1 }).steps.filter(s => exMeta(s.exId).mob.targets.includes('wrists')).length`);
    assert.ok(n >= 2, `${n} wrist drills`);
  });

  t.test('time: per-side drills count twice; estimates add the lead-in and the side switch', ctx => {
    assert.equal(ctx.get(`flowEstSec([{ exId: 'b_couch-stretch', sec: 60, sides: 2 }])`), 60 * 2 + 5 + 5);
    assert.equal(ctx.get(`flowEstSec([{ exId: 'b_cat-cow-stretch', sec: 45, sides: 1 }, { exId: 'b_arm-circles', sec: 40, sides: 1 }])`), 45 + 40 + 10);
    const sets = ctx.get(`flowExercises({ steps: [{ exId: 'b_couch-stretch', sec: 50, sides: 2 }, { exId: 'b_band-pull-apart', sec: 40, sides: 1, reps: 15 }] }, 'prep')`);
    assert.equal(sets[0].sets.length, 2); assert.equal(sets[0].sets[0].reps, 50, 'timed drills log seconds');
    assert.equal(sets[1].sets[0].reps, 15, 'reps drills log reps');
    assert.ok(sets.every(x => x.role === 'prep' && x.restSec === 0 && x.slotId), 'no rest between steps');
  });

  t.test('budget: a warm-up longer than the time left before the cap is downgraded; nothing fits → none', ctx => {
    assert.deepEqual(ctx.get(`fitMobMode('deep', Infinity)`), { mode: 'deep', downgraded: false, from: 'deep' });
    assert.deepEqual(ctx.get(`fitMobMode('deep', 700)`), { mode: 'standard', downgraded: true, from: 'deep' });
    assert.deepEqual(ctx.get(`fitMobMode('standard', 400)`), { mode: 'express', downgraded: true, from: 'standard' });
    assert.equal(ctx.get(`fitMobMode('express', 120).mode`), null);
    // Phase 4A: the lifting time is the time-fit estimate: 5 × (8 reps × 3 s + 15 s work + 150 s rest) + 120 s bar setup = 1065 s
    ctx.run(`var r = { exercises: [{ exId: 'b_squat-barbell', restSec: 150, sets: [{}, {}, {}, {}, {}] }], capSec: 22 * 60 }`);
    assert.equal(ctx.get('routineEstSec(r)'), 1065);
    assert.equal(ctx.get('preBudgetSec(r)'), 22 * 60 - 1065);
    assert.equal(ctx.get(`fitMobMode('standard', preBudgetSec(r)).mode`), 'express');
    assert.equal(ctx.get(`preBudgetSec({ exercises: [] })`), null, 'no cap: Infinity (JSON null)');
  });

  t.test('attach: routine choice wins over settings; ask / a mode / off; dailies only when attached; missing flow falls back', ctx => {
    ctx.run(`var r = { id: 'r', exercises: [] }`);
    assert.deepEqual(ctx.get(`mobAttach(r, 'pre')`), { action: 'ask', mode: 'express' });
    assert.deepEqual(ctx.get(`mobAttach(r, 'post')`), { action: 'off' });
    ctx.run(`S.settings.mobility.pre = 'standard'`); assert.deepEqual(ctx.get(`mobAttach(r, 'pre')`), { action: 'auto', mode: 'standard' });
    ctx.run(`r.mobility = { pre: null, post: 'auto' }`);
    assert.deepEqual(ctx.get(`mobAttach(r, 'pre')`), { action: 'off' });
    assert.deepEqual(ctx.get(`mobAttach(r, 'post')`), { action: 'auto', mode: 'express' });
    ctx.run(`r.mobility = { pre: 'mp_std_hips' }`); assert.deepEqual(ctx.get(`mobAttach(r, 'pre')`), { action: 'flow', flowId: 'mp_std_hips' });
    ctx.run(`r.mobility = { pre: 'gone' }`); assert.equal(ctx.get(`mobAttach(r, 'pre').missing`), 'gone');
    assert.equal(ctx.get(`mobAttach({ daily: true, exercises: [] }, 'pre').action`), 'off');
  });

  t.test('a lifting session with a warm-up stays strength: completion, volume and set XP ignore the drills', ctx => {
    ctx.run(`S.templates.r = { id: 'r', name: 'Legs', exercises: [{ exId: 'b_squat-barbell', restSec: 120, sets: [{ type: 'N', weight: 225, reps: 5 }, { type: 'N', weight: 225, reps: 5 }] }] };
      var w = newWorkoutFromTemplate(S.templates.r); var f = buildFlow({ mode: 'express', context: 'pre', exercises: w.exercises, seed: 1 });
      insertFlow(w, f, 'prep'); var before = JSON.stringify(w.plan);
      w.exercises.forEach(x => x.sets.forEach(s => { s.done = true; }));
      w.end = w.start + 40 * 60000`);
    assert.equal(ctx.get('workoutKind(w)'), 'strength');
    assert.equal(ctx.get('w.exercises[0].role'), 'prep'); assert.equal(ctx.get(`w.exercises[w.exercises.length - 1].exId`), 'b_squat-barbell', 'warm-up first');
    assert.equal(ctx.get('JSON.stringify(w.plan)'), ctx.get('before'), 'the frozen plan is untouched');
    assert.equal(ctx.get('completionOf(w)'), 1);
    assert.equal(ctx.get('workoutStats(w).volume'), 225 * 5 * 2, 'bodyweight drills add no volume');
    const xp = ctx.get('xpFor(w)'), X = ctx.get('S.settings.xp');
    assert.equal(xp.setCount, 2); assert.equal(xp.sets, 2 * X.set); assert.equal(xp.mobility, X.mobility);
    assert.equal(xp.base, X.workout + 2 * X.set + 10 * X.rep + Math.floor(2250 / 1000) * X.volumePer1k + X.mobility + 40 * X.minute + xp.prs);
    ctx.run(`var c = buildFlow({ mode: 'express', context: 'post', exercises: w.exercises, seed: 1 }); insertFlow(w, c, 'mobility')`);
    assert.equal(ctx.get(`w.exercises[w.exercises.length - 1].role`), 'mobility', 'cool-down at the end');
  });

  t.test('a completed Standard flow ticks the mobility goal, shows on the calendar, leaves the weekly lifting count alone, earns mobility XP', ctx => {
    ctx.run(`var today = dateKey(Date.now()), t0 = startOfDay(Date.now()) + 60e3;
      S.workouts.lift = { id: 'lift', name: 'Lift', start: t0, end: t0 + 3600e3, exercises: [{ exId: 'b_squat-barbell', sets: [{ type: 'N', weight: 200, reps: 5, done: true, pr: [] }] }] };
      var g = S.dailyGoals[saveDailyGoal({ title: 'Mobility', kind: 'mobility', mode: 'standard' })];`);
    assert.equal(ctx.get('g.mobility.minMin'), 10);
    assert.equal(ctx.get('goalStatus(g, today).done'), false);
    const weekBefore = ctx.get('streakInfo().thisWeek');
    ctx.run(`var f = buildFlow({ mode: 'standard', context: 'standalone', seed: 1 });
      var w = newWorkoutFromTemplate(flowAsRoutine(f)); w.kind = 'mobility';
      w.exercises.forEach(x => x.sets.forEach(s => { s.done = true; }));
      w.start = t0 + 2 * 3600e3; w.end = w.start + f.estSec * 1000; S.workouts[w.id] = w; save('workouts', w.id);`);
    const st = ctx.get('goalStatus(g, today)');
    assert.equal(st.done, true); assert.equal(st.auto, true); assert.ok(st.value >= 10, `${st.value} min`);
    const day = ctx.get('scheduleRange(today, today, today)[today]');
    assert.equal(day.state, 'done'); assert.ok(day.kinds.includes('mobility'));
    assert.equal(ctx.get('streakInfo().thisWeek'), weekBefore, 'weekly lifting count unchanged');
    assert.equal(ctx.get('workoutStats(w).volume'), 0, 'no tonnage from mobility');
    const xp = ctx.get('xpFor(w)'), X = ctx.get('S.settings.xp');
    assert.equal(xp.base, X.mobility + Math.round(ctx.get('f.estSec') / 60) * X.minute);
  });

  t.test('mobility goal: minutes come from sessions and from warm-up / cool-down drills; 0 minutes = any mobility', ctx => {
    ctx.run(`var today = dateKey(Date.now()), t0 = startOfDay(Date.now()) + 60e3;
      S.workouts.a = { id: 'a', name: 'Legs', start: t0, end: t0 + 1800e3, exercises: [
        { exId: 'b_couch-stretch', role: 'prep', sets: [{ type: 'N', reps: 60, done: true, pr: [] }, { type: 'N', reps: 60, done: true, pr: [] }] },
        { exId: 'b_band-pull-apart', role: 'prep', sets: [{ type: 'N', reps: 15, done: true, pr: [] }] },
        { exId: 'b_squat-barbell', sets: [{ type: 'N', weight: 200, reps: 5, done: true, pr: [] }] }] };
      var g3 = S.dailyGoals[saveDailyGoal({ kind: 'mobility', mode: 'express' })], g0 = S.dailyGoals[saveDailyGoal({ kind: 'mobility', mode: 'deep', minMin: 0 })];`);
    assert.equal(ctx.get('mobilityMinutesOn(today)'), 3, '120 s held + 15 reps × 4 s');
    assert.equal(ctx.get('g3.title'), 'Mobility'); assert.equal(ctx.get('g3.mobility.minMin'), 3);
    assert.equal(ctx.get('goalStatus(g3, today).done'), true);
    assert.equal(ctx.get('goalStatus(g0, today).done'), true);
    ctx.run(`S.workouts.a.exercises.splice(0, 2)`); ctx.run('derivedReset()');
    assert.equal(ctx.get('goalStatus(g0, today).done'), false, 'no mobility logged');
    assert.equal(ctx.get('toggleGoal(g0, today)'), ctx.get('today'), 'can still be ticked by hand');
    assert.ok(ctx.get(`goalReminders(today).length === 0`));
  });

  t.test('mobility goal: a saved flow can replace the built mode; Start label, minutes and reminder follow it; deleting it falls back', ctx => {
    ctx.run(`var today = dateKey(Date.now());
      var fid = saveMobFlow({ name: 'Hip and mobility work', mode: 'standard', context: 'standalone', steps: [{ exId: 'b_hip-cars', sec: 60, sides: 2 }, { exId: 'b_couch-stretch', sec: 90, sides: 2 }, { exId: 'b_wall-slides', sec: 40, sides: 1, reps: 10 }] });
      var f = S.mobilityRoutines[fid];
      var g = S.dailyGoals[saveDailyGoal({ title: 'Hips', kind: 'mobility', mode: 'express', targets: ['hips'], remindAt: '07:30' })];
      saveDailyGoal({ title: 'Hips', kind: 'mobility', flowId: fid, remindAt: '07:30' }, g.id);`);
    assert.equal(ctx.get('g.mobility.flowId'), ctx.get('fid'));
    assert.equal(ctx.get('g.mobility.mode'), 'standard', 'mode follows the flow');
    assert.equal(ctx.get('g.mobility.minMin'), Math.round(ctx.get('f.estSec') / 60), 'minutes default to the flow length');
    assert.deepEqual(ctx.get('g.mobility.targets'), ['hips'], 'areas kept on edit');
    assert.equal(ctx.get('goalMobLabel(g)'), 'Hip and mobility work');
    assert.ok(ctx.get('goalReminders(today)[0].text').startsWith('Hip and mobility work · '));
    ctx.run(`saveDailyGoal({ title: 'Hips', kind: 'mobility', minMin: 12 }, g.id)`);
    assert.equal(ctx.get('g.mobility.flowId'), ctx.get('fid'), 'an edit that does not name a flow keeps it');
    ctx.run(`saveDailyGoal({ title: 'Hips', kind: 'mobility', mode: 'mp_nope', flowId: 'mp_deep_full' }, g.id)`);
    assert.equal(ctx.get('g.mobility.flowId'), 'mp_deep_full', 'ready-made flows work too');
    ctx.run(`saveDailyGoal({ title: 'Hips', kind: 'mobility', flowId: fid }, g.id); f.archived = true;`);
    assert.equal(ctx.get('goalMobFlow(g)'), null); assert.equal(ctx.get('goalMobLabel(g)'), 'Standard', 'deleted flow → the mode');
    ctx.run(`saveDailyGoal({ title: 'Hips', kind: 'mobility', mode: 'deep', flowId: '' }, g.id)`);
    assert.equal(ctx.get('g.mobility.flowId'), undefined); assert.equal(ctx.get('g.mobility.mode'), 'deep'); assert.equal(ctx.get('g.mobility.minMin'), 20);
  });

  t.test('saved flows: stored in mobilityRoutines (the v2 key), estimate kept, presets copied not changed', ctx => {
    ctx.run(`var id = saveMobFlow({ name: ' Morning hips ', mode: 'standard', context: 'standalone', targets: ['hips', 'nope'], steps: [{ exId: 'b_hip-cars', sec: 40, sides: 2 }, { exId: 'b_wall-slides', sec: 40, sides: 1, reps: 10 }] })`);
    const r = ctx.get('S.mobilityRoutines[id]');
    assert.equal(r.name, 'Morning hips'); assert.deepEqual(r.targets, ['hips']); assert.equal(r.estSec, 40 * 2 + 5 + 5 + 40 + 5);
    assert.equal(ctx.get('mobFlowById(id).id'), ctx.get('id'));
    assert.equal(ctx.get(`mobFlowById('mp_deep_full').builtin`), true);
    ctx.run(`openPersist(); save('mobilityRoutines', id)`); ctx.flushTimers();
    const ext = JSON.parse(ctx.localStorage.getItem('ironlog_ext_v1'));
    assert.ok(ext.mobilityRoutines[ctx.get('id')], 'written to ironlog_ext_v1');
    assert.ok(!JSON.parse(ctx.localStorage.getItem('ironlog_v1')).mobilityRoutines, 'the v1 key is unchanged in shape');
    ctx.run(`S.mobilityRoutines[id].archived = true`);
    assert.equal(ctx.get('mobFlowById(id)'), null); assert.equal(ctx.get('mobSavedFlows().length'), 0);
  });

  t.test('today\'s session: the lifting workout in progress, else today\'s planned routine, else a rest day', ctx => {
    ctx.run(`S.templates.p = { id: 'p', name: 'Push', exercises: [{ exId: 'b_bench-press-barbell', sets: [{}] }] };
      upsertManualProgram({ mode: 'weekday', map: { [keyDow(dateKey(Date.now()))]: 'p' } });`);
    assert.equal(ctx.get('mobSession().source'), 'plan'); assert.equal(ctx.get('mobSession().name'), 'Push');
    assert.deepEqual(ctx.get('sessionTargets(mobSession().exercises)'), ['shoulders', 'tspine', 'wrists']);
    ctx.run(`S.active = newWorkoutFromTemplate({ name: 'Pull', exercises: [{ exId: 'b_pull-up', sets: [{}] }] })`);
    assert.equal(ctx.get('mobSession().source'), 'active'); assert.equal(ctx.get(`sessionTargets(mobSession().exercises)[0]`), 'lats');
    ctx.run(`S.active.kind = 'mobility'; S.programs = {}`);
    assert.equal(ctx.get('mobSession().source'), 'none');
  });
};
