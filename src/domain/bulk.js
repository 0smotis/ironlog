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

/* ---- combining (added 2026-12-14) ---- */
// Superset groups after joining exercise lists: every source keeps its own groups (keyed by source + old ss id), and
// group ids are handed out 1, 2, 3, 1… so two groups that end up next to each other never share an id and merge.
function bulkRegroup(xs) {
  const ids = {}; let next = 0, prevG = 0;
  xs.forEach(x => {
    const key = x._g; delete x._g;
    if (!key) { x.ss = 0; prevG = 0; return; }
    if (!ids[key]) { let g = (next % 3) + 1; if (g === prevG) g = (g % 3) + 1; ids[key] = g; next = g; }
    x.ss = ids[key]; prevG = x.ss;
  });
  bulkSsTidy(xs);
}
// Joins exercise lists in order. Every exercise gets a fresh slot id and each source's interval blocks follow their
// own exercises. sources: [{ exercises, blocks?, role? (given to exercises that have none) }]
function bulkJoin(sources) {
  const exercises = [], blocks = [];
  sources.forEach((src, k) => {
    const map = {};
    (src.exercises || []).forEach(x => {
      const c = JSON.parse(JSON.stringify(x)), sid = newSlotId();
      if (x.slotId) map[x.slotId] = sid; c.slotId = sid; c._g = x.ss ? k + ':' + x.ss : 0;
      if (src.role && !c.role) c.role = src.role;
      exercises.push(c);
    });
    (src.blocks || []).forEach(b => { const ids = (b.slotIds || []).map(id => map[id]).filter(Boolean); if (ids.length) blocks.push({ ...JSON.parse(JSON.stringify(b)), id: newBlockId(), slotIds: ids }); });
  });
  bulkRegroup(exercises);
  return { exercises, blocks };
}
function bulkJoinNames(list) { return [...new Set(list.map(x => String(x.name || '').trim()).filter(Boolean))].join(' + ') || 'Combined'; }

// A new routine made of several routines, in the order given. The originals are not touched.
// Kept: each exercise as written (sets, rest, notes, role, target), supersets and interval blocks; the folder when all
// share one; kind 'mobility' when all are; the first warm-up and the last cool-down attached. Not carried over: the
// time cap and its fit (it was made for one routine), daily status and reminders, last used.
function combineRoutines(list, { name, id = uid(), now = Date.now() } = {}) {
  const ts = (list || []).filter(t => t && Array.isArray(t.exercises)); if (!ts.length) return null;
  const { exercises, blocks } = bulkJoin(ts);
  const folders = [...new Set(ts.map(t => t.folder || ''))];
  const t = { id, name: String(name || '').trim() || bulkJoinNames(ts), folder: folders.length === 1 ? folders[0] : '', exercises, createdAt: now, updatedAt: now };
  if (blocks.length) t.blocks = blocks;
  if (ts.every(x => x.kind === 'mobility')) t.kind = 'mobility';
  const pre = ts.find(x => x.mobility && Object.prototype.hasOwnProperty.call(x.mobility, 'pre'));
  const post = ts.slice().reverse().find(x => x.mobility && Object.prototype.hasOwnProperty.call(x.mobility, 'post'));
  if (pre || post) { t.mobility = {}; if (pre) t.mobility.pre = pre.mobility.pre; if (post) t.mobility.post = post.mobility.post; }
  return t;
}

// One finished workout made of several, in time order: it keeps the earliest one's id, runs from the earliest start
// to the latest finish, and holds every exercise and set. The caller deletes the others and recomputes PRs.
// XP stays the sum of the originals (base + bonus), so nothing earned is lost. The plan, completion and status are
// dropped (they described one routine). A mobility session joined to lifting keeps its drills as cool-down / warm-up
// drills (role 'mobility'), so they stay out of volume and set counts.
function combineWorkouts(list, { name, now = Date.now() } = {}) {
  const ws = (list || []).filter(w => w && w.end && Array.isArray(w.exercises)).sort((a, b) => a.start - b.start); if (ws.length < 2) return null;
  const kinds = ws.map(workoutKind), allMob = kinds.every(k => k === 'mobility');
  const { exercises, blocks } = bulkJoin(ws.map((w, k) => ({ exercises: w.exercises, blocks: w.blocks, role: !allMob && kinds[k] === 'mobility' ? 'mobility' : '' })));
  const first = ws[0], out = {
    id: first.id, name: String(name || '').trim() || bulkJoinNames(ws), templateId: (ws.find(w => w.templateId) || {}).templateId || null,
    daily: ws.every(w => w.daily), start: first.start, end: Math.max(...ws.map(w => w.end)),
    notes: ws.map(w => String(w.notes || '').trim()).filter(Boolean).join('\n'), exercises, updatedAt: now,
    xp: ws.reduce((a, w) => a + (+w.xp || 0), 0), xpBonus: ws.reduce((a, w) => a + (+w.xpBonus || 0), 0), combinedFrom: ws.map(w => w.id),
  };
  // exercises nobody got to (domain/plan.js) keep their place among the joined exercises
  let off = 0; const undone = [];
  ws.forEach(w => { (Array.isArray(w.undone) ? w.undone : []).forEach(u => undone.push({ ...JSON.parse(JSON.stringify(u)), at: off + Math.min(Math.max(0, +u.at || 0), w.exercises.length) })); off += w.exercises.length; });
  if (undone.length) out.undone = undone;
  if (blocks.length) out.blocks = blocks;
  if (allMob) out.kind = 'mobility';
  else if (!kinds.includes('strength')) out.kind = 'conditioning';
  const pid = (ws.find(w => w.programId) || {}).programId; if (pid) out.programId = pid;
  return out;
}
