// Exercise variation families (data/variations.js): one word → variations grouped by equipment.
export default t => {
  const { assert } = t;

  t.test('variations: every family member is a real library exercise, and no exercise sits in two families', ctx => {
    const bad = ctx.get(`VAR_FAMILIES.flatMap(f => f.members.filter(([s]) => !LIB['b_' + s]).map(([s]) => f.id + ':' + s))`);
    assert.deepEqual(bad, []);
    const dup = ctx.get(`(() => { const seen = {}, d = []; VAR_FAMILIES.forEach(f => f.members.forEach(([s]) => { if (seen[s]) d.push(s); seen[s] = 1; })); return d; })()`);
    assert.deepEqual(dup, []);
  });

  t.test('variations: Squat branches into barbell back, front, low-bar, glute-focused… grouped by equipment', ctx => {
    ctx.run(`var f = varFamilyOf('b_squat-barbell'), ms = varMembers(f), gs = varGroups(ms);`);
    assert.equal(ctx.get('f.name'), 'Squat');
    const barbell = ctx.get(`gs.find(g => g[0] === 'Barbell')[1].map(e => e.id)`);
    for (const id of ['b_squat-barbell', 'b_front-squat-barbell', 'b_low-bar-squat-barbell', 'b_wide-stance-squat-barbell', 'b_heels-elevated-squat-barbell'])
      assert.ok(barbell.includes(id), id);
    assert.deepEqual(ctx.get('gs.map(g => g[0])'), ['Barbell', 'Dumbbell', 'Machine', 'Bodyweight', 'Band'], 'equipment in the usual order');
    assert.match(ctx.get(`varFocus('b_wide-stance-squat-barbell')`), /glute/i);
    for (const id of ['b_low-bar-squat-barbell', 'b_zercher-squat', 'b_safety-bar-squat', 'b_pin-squat-barbell']) assert.equal(ctx.get(`exMeta('${id}').pattern`), 'squat', id);
    assert.equal(ctx.get(`exMeta('b_deficit-deadlift-barbell').pattern`), 'hinge');
    assert.equal(ctx.get(`exMeta('b_larsen-press-barbell').pattern`), 'hpush');
  });

  t.test('variations: a custom exercise joins a family through its own family field', ctx => {
    ctx.run(`S.exercises.c_gs = { id: 'c_gs', name: 'My Glute Squat', bodyPart: 'Glutes', category: 'Barbell', type: 'wr', custom: true, family: 'squat' };`);
    assert.equal(ctx.get(`varFamilyOf('c_gs').id`), 'squat');
    assert.ok(ctx.get(`varMembers(varFamily('squat')).some(e => e.id === 'c_gs')`));
    ctx.run(`S.exercises.c_x = { id: 'c_x', name: 'Odd', bodyPart: 'Core', category: 'Other', type: 'reps', custom: true, family: 'nope' };`);
    assert.equal(ctx.get(`varFamilyOf('c_x')`), null, 'unknown family ignored');
  });
};
