// Touch-and-hold multi-select: bulk superset, ungroup, remove and set edits (domain/bulk.js).
const ex = (exId, ss = 0, slotId = exId) => ({ exId, slotId, notes: '', restSec: 90, ss, sets: [{ type: 'N', weight: 100, reps: 5 }, { type: 'N', weight: 100, reps: 5 }, { type: 'W', weight: 45, reps: 10 }] });

export default t => {
  const { assert } = t;
  const names = ctx => ctx.get('X.map(x => x.exId + (x.ss ? "/" + x.ss : ""))');

  t.test('bulk: superset moves the picked exercises together, in order, where the first one was', ctx => {
    ctx.load('X', ['a', 'b', 'c', 'd', 'e'].map(id => ex(id)));
    assert.deepEqual(ctx.get('bulkSuperset(X, [3, 1], [])'), [1, 2]);
    assert.deepEqual(names(ctx), ['a', 'b/1', 'd/1', 'c', 'e']);
    ctx.run('bulkSuperset(X, [0, 4], [])');
    assert.deepEqual(names(ctx), ['a/2', 'e/2', 'b/1', 'd/1', 'c'], 'a free group id is used');
  });

  t.test('bulk: regrouping leaves no group of one, and needs two exercises outside interval blocks', ctx => {
    ctx.load('X', [ex('a', 1), ex('b', 1), ex('c'), ex('d')]);
    ctx.run('bulkSuperset(X, [1, 2], [])');
    assert.deepEqual(names(ctx), ['a', 'b/1', 'c/1', 'd'], 'a is left alone, so its group is cleared');
    ctx.load('X', [ex('a'), ex('b'), ex('c')]);
    assert.equal(ctx.get('bulkSuperset(X, [0, 1], [{ kind: "circuit", slotIds: ["b"] }])'), null);
    assert.deepEqual(ctx.get('bulkSsFree(X, [0, 1, 2], [{ kind: "circuit", slotIds: ["b"] }])'), [0, 2]);
  });

  t.test('bulk: ungroup and remove tidy the groups they break', ctx => {
    ctx.load('X', [ex('a', 1), ex('b', 1), ex('c', 2), ex('d', 2), ex('e', 2)]);
    assert.equal(ctx.get('bulkUngroup(X, [0, 2])'), 2);
    assert.deepEqual(names(ctx), ['a', 'b', 'c', 'd/2', 'e/2']);
    assert.deepEqual(ctx.get('bulkRemoveEx(X, [4, 0]).map(x => x.exId)'), ['a', 'e']);
    assert.deepEqual(names(ctx), ['b', 'c', 'd']);
  });

  t.test('bulk: sets are removed and retyped by exercise:set key', ctx => {
    ctx.load('X', [ex('a'), ex('b')]);
    assert.equal(ctx.get('bulkRemoveSets(X, ["0:0", "0:2", "1:1", "1:1", "9:0", "x"])'), 3);
    assert.deepEqual(ctx.get('X.map(x => x.sets.map(s => s.type))'), [['N'], ['N', 'W']]);
    assert.equal(ctx.get('bulkSetType(X, ["0:0", "1:1"], "D")'), 2);
    assert.equal(ctx.get('bulkSetType(X, ["0:0"], "Z")'), 0);
    assert.deepEqual(ctx.get('X.map(x => x.sets.map(s => s.type))'), [['D'], ['N', 'D']]);
  });
};
