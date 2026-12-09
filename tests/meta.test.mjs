export default t => {
  const { assert } = t;

  t.test('meta: every library exercise resolves a valid pattern, region, load and movers', ctx => {
    const bad = ctx.get(`Object.keys(LIB).map(id => [id, exMeta(id)]).filter(([id, m]) =>
      !MOVE_PATTERNS.includes(m.pattern) || !['upper', 'lower', 'core', 'full'].includes(m.region) || typeof m.compound !== 'boolean' ||
      !['barbell','dumbbell','machine','cable','kettlebell','band','bodyweight','none'].includes(m.load) || !Array.isArray(m.movers) || m.movers.some(j => !JOINT_AREAS.includes(j))).map(x => x[0])`);
    assert.deepEqual(bad, []);
    assert.ok(ctx.get('Object.keys(LIB).length') >= 480);
  });

  t.test('meta: chains only name library exercises, in one chain each, and exMeta reports the step', ctx => {
    const missing = ctx.get(`Object.values(CHAINS).flatMap(c => c.steps).filter(id => !LIB[id])`);
    assert.deepEqual(missing, []);
    const all = ctx.get(`Object.values(CHAINS).flatMap(c => c.steps)`); assert.equal(new Set(all).size, all.length);
    for (const cid of ['push', 'pull', 'row', 'dip', 'squat', 'legRaise', 'bridge', 'twist', 'hspu', 'planche', 'frontLever', 'backLever']) assert.ok(ctx.get(`!!CHAINS.${cid}`), cid);
    assert.deepEqual(ctx.get(`exMeta('b_pistol-squat').chain`), ['squat', 7]);
    assert.deepEqual(ctx.get(`exMeta('b_l-sit').chain`), ['legRaise', 7]);
    assert.ok(ctx.get(`Object.values(CHAINS).every(c => c.repMin > 0 && c.repMax >= c.repMin)`));
  });

  t.test('meta: main lifts resolve as expected', ctx => {
    const m = id => ctx.get(`exMeta('${id}')`);
    const sq = m('b_squat-barbell'); assert.deepEqual([sq.pattern, sq.region, sq.compound, sq.load], ['squat', 'lower', true, 'barbell']); assert.deepEqual(sq.movers, ['knee', 'hip', 'ankle']);
    assert.equal(m('b_bench-press-barbell').pattern, 'hpush'); assert.equal(m('b_bench-press-barbell').region, 'upper');
    assert.equal(m('b_deadlift-barbell').pattern, 'hinge'); assert.equal(m('b_deadlift-barbell').region, 'lower');
    assert.equal(m('b_overhead-press-barbell').pattern, 'vpush'); assert.equal(m('b_pull-up').pattern, 'vpull');
    assert.equal(m('b_bent-over-row-barbell').pattern, 'hpull'); assert.equal(m('b_bicep-curl-dumbbell').pattern, 'elbowFlex');
    assert.equal(m('b_leg-curl-lying').pattern, 'kneeFlex'); assert.equal(m('b_leg-extension').pattern, 'kneeExt');
    assert.equal(m('b_standing-calf-raise').pattern, 'calf'); assert.equal(m('b_plank').pattern, 'core');
    assert.equal(m('b_lateral-raise-dumbbell').pattern, 'iso'); assert.equal(m('b_lateral-raise-dumbbell').compound, false);
    assert.equal(m('b_couch-stretch').pattern, 'mobility'); assert.equal(m('b_running').pattern, 'cardio');
    assert.equal(m('b_bulgarian-split-squat').pattern, 'lunge'); assert.equal(m('b_bulgarian-split-squat').unilateral, true);
    assert.equal(m('b_power-clean').pattern, 'power'); assert.equal(m('b_farmer-s-walk').pattern, 'carry');
  });

  t.test('meta: custom exercises use their own meta over the derived defaults; unknown ids still resolve', ctx => {
    ctx.run(`S.exercises.c_1 = { id: 'c_1', name: 'Zercher Squat', bodyPart: 'Quads', category: 'Barbell', type: 'wr', custom: true };
      S.exercises.c_2 = { id: 'c_2', name: 'Thing', bodyPart: 'Back', category: 'Other', type: 'wr', custom: true, meta: { pattern: 'hinge', movers: ['hip'] } };`);
    assert.equal(ctx.get(`exMeta('c_1').pattern`), 'squat');
    const m2 = ctx.get(`exMeta('c_2')`); assert.equal(m2.pattern, 'hinge'); assert.deepEqual(m2.movers, ['hip']); assert.equal(m2.region, 'lower');
    assert.equal(ctx.get(`exMeta('nope').pattern`), 'iso');
  });

  t.test('meta: Mobility is a body part', ctx => {
    assert.ok(ctx.get(`BODY_PARTS.includes('Mobility')`));
  });
};
