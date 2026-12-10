export default t => {
  const { assert } = t;

  t.test('pictures: every library exercise has at least two pictures', ctx => {
    const few = ctx.get(`Object.keys(LIB).filter(id => exPictures(id).length < 2)`);
    assert.deepEqual(few, []);
  });

  t.test('pictures: pose drawings only name library exercises and render', ctx => {
    assert.deepEqual(ctx.get(`Object.keys(PZ_POSES).filter(id => !LIB[id])`), []);
    assert.deepEqual(ctx.get(`Object.keys(EX_PHOTOS).filter(id => !LIB[id] && !['b_wide-stance-squat-barbell', 'b_zercher-squat', 'b_zercher-squat-barbell'].includes(id))`), []);
    const bad = ctx.get(`Object.entries(PZ_POSES).filter(([id, fr]) => fr.length !== 2 || fr.some(q => { const s = poseSVG(q, LIB[id].bodyPart); return !/<polyline/.test(s) || /NaN|undefined/.test(s); })).map(x => x[0])`);
    assert.deepEqual(bad, []);
    assert.ok(ctx.get(`Object.values(EX_PHOTOS).every(a => a.length === 2 && a.every(s => s.startsWith('data:image/webp;base64,')))`));
  });

  t.test('pictures: a custom exercise named like a built-in borrows its pictures', ctx => {
    ctx.run(`S.exercises.c_x = { id: 'c_x', name: 'Tuck Planche', bodyPart: 'Skills', category: 'Bodyweight', type: 'dur', custom: true }`);
    assert.equal(ctx.get(`picKey('c_x')`), 'b_tuck-planche');
    assert.equal(ctx.get(`exPictures('c_x').length`), 2);
    assert.equal(ctx.get(`picKey('b_paused-bench-press-barbell')`), 'b_bench-press-barbell');
  });

  t.test('pictures: your own pictures come first, on that exercise only, and stay out of localStorage', ctx => {
    ctx.run(`store.persist = true;
      S.exPics.p2 = { id: 'p2', exId: 'b_tuck-planche', src: 'data:image/webp;base64,BBB', createdAt: 20 };
      S.exPics.p1 = { id: 'p1', exId: 'b_tuck-planche', src: 'data:image/webp;base64,AAA', cap: 'Mine', createdAt: 10 };
      save('exPics', 'p1'); save('exPics', 'p2'); writeLocalNow()`);
    const pics = ctx.get(`exPictures('b_tuck-planche').map(p => p.kind + ':' + (p.pid || ''))`);
    assert.deepEqual(pics.slice(0, 3), ['mine:p1', 'mine:p2', 'pose:']);
    assert.equal(ctx.get(`exPictures('b_full-planche').filter(p => p.kind === 'mine').length`), 0);
    const ext = JSON.parse(ctx.get(`localStorage.getItem('ironlog_ext_v1')`));
    assert.equal(ext.exPics, undefined); assert.ok(ext.dailyGoals);
    assert.equal(JSON.parse(ctx.get(`localStorage.getItem('ironlog_v1')`)).exPics, undefined);
  });

  t.test('pictures: a backup carries your pictures; migrate gives older data an empty exPics', ctx => {
    ctx.run(`S.exPics.p1 = { id: 'p1', exId: 'b_pull-up', src: 'data:image/webp;base64,AAA', createdAt: 1 }`);
    assert.equal(ctx.get(`JSON.parse(JSON.stringify({ data: S })).data.exPics.p1.exId`), 'b_pull-up');
    ctx.run(`mergeState({ ...emptyExt(), settings: {}, workouts: {} }); delete S.exPics; runMigrate('import')`);
    assert.deepEqual(ctx.get('S.exPics'), {});
  });
};
