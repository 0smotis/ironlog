/* ===================== Bulk edits (multi-select) ===================== */
// Pure helpers behind touch-and-hold selection: grouping exercises into a superset, ungrouping, and removing or
// retyping many sets at once. They work on a workout's or routine's `exercises` array in place and never touch
// the DOM. Superset ids stay 1–3 (the ss1–ss3 colours), the same as A.superset / A.tSS.

// Exercise indexes that can join a superset: not inside an interval block.
function bulkSsFree(xs, idxs, blocks) { return [...new Set(idxs)].filter(i => xs[i] && !blockOf(xs[i].slotId, blocks)).sort((a, b) => a - b); }

// A superset group of one is no superset: clear it.
function bulkSsTidy(xs) {
  const n = {}; xs.forEach(x => { if (x.ss) n[x.ss] = (n[x.ss] || 0) + 1; });
  xs.forEach(x => { if (x.ss && n[x.ss] < 2) x.ss = 0; });
}

// Puts the chosen exercises into one superset. They are moved together, in their current order, to where the first
// of them sits, so the group is adjacent (the time estimate and the logger read a superset as neighbours).
// Returns the new indexes of the group, or null when fewer than two exercises can be grouped.
function bulkSuperset(xs, idxs, blocks) {
  const pick = bulkSsFree(xs, idxs, blocks); if (pick.length < 2) return null;
  const picked = pick.map(i => xs[i]);
  picked.forEach(x => { x.ss = 0; });
  bulkSsTidy(xs);
  const used = new Set(xs.filter(x => !picked.includes(x) && x.ss).map(x => x.ss));
  const g = [1, 2, 3].find(k => !used.has(k)) || (Math.max(0, ...xs.map(x => x.ss || 0)) % 3) + 1;
  const at = pick[0];
  for (let k = pick.length - 1; k >= 0; k--) xs.splice(pick[k], 1);
  xs.splice(at, 0, ...picked);
  picked.forEach(x => { x.ss = g; });
  bulkSsTidy(xs);
  return picked.map((_, k) => at + k);
}

// Takes the chosen exercises out of their supersets. Returns how many were in one.
function bulkUngroup(xs, idxs) {
  let n = 0; [...new Set(idxs)].forEach(i => { if (xs[i] && xs[i].ss) { xs[i].ss = 0; n++; } });
  bulkSsTidy(xs); return n;
}

// Removes exercises by index. Returns the removed exercises.
function bulkRemoveEx(xs, idxs) {
  const out = []; [...new Set(idxs)].filter(i => xs[i]).sort((a, b) => b - a).forEach(i => out.unshift(xs.splice(i, 1)[0]));
  bulkSsTidy(xs); return out;
}

// Sets are addressed as 'i:j' (exercise i, set j).
function bulkSetKeys(keys) { return [...new Set(keys)].map(k => String(k).split(':').map(Number)).filter(([i, j]) => Number.isInteger(i) && Number.isInteger(j)); }
function bulkRemoveSets(xs, keys) {
  let n = 0; const by = {};
  bulkSetKeys(keys).forEach(([i, j]) => { (by[i] = by[i] || []).push(j); });
  Object.entries(by).forEach(([i, js]) => { const x = xs[i]; if (!x) return; js.sort((a, b) => b - a).forEach(j => { if (x.sets[j]) { x.sets.splice(j, 1); n++; } }); });
  return n;
}
function bulkSetType(xs, keys, type) {
  if (!['N', 'W', 'D', 'F'].includes(type)) return 0; let n = 0;
  bulkSetKeys(keys).forEach(([i, j]) => { const s = xs[i] && xs[i].sets[j]; if (s) { s.type = type; n++; } });
  return n;
}
