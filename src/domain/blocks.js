/* ---------- interval blocks: circuit, EMOM, AMRAP, intervals, Tabata (MASTER_PLAN §3.1, Phase 4A) ---------- */
// A block groups slots of a routine or workout by slotId:
//   { id, kind, slotIds, rounds?, workSec?, restSec?, roundRestSec?, capSec? }
// Sets stay flat inside exercises[]: one set per round on each slot, so stats, PRs, history and every v1 reader
// work unchanged. AMRAP has no fixed round count: a set is added to each slot as each round is completed.
//   circuit   – rounds of every slot in order; restSec between slots, roundRestSec between rounds. Rep sets are
//               open (tap Done), timed sets count down.
//   intervals – every slot works workSec then rests restSec, round after round.
//   tabata    – intervals with the classic 8 × 20 s / 10 s defaults.
//   emom      – a new round starts every workSec (60 s): each slot's set for that round is done inside the minute;
//               the clock never waits, a round not finished in time is logged as missed.
//   amrap     – as many rounds as possible of every slot in capSec.
const BLOCK_KINDS = {
  circuit: { label: 'Circuit', rounds: 3, restSec: 15, roundRestSec: 90 },
  intervals: { label: 'Intervals', rounds: 6, workSec: 40, restSec: 20 },
  tabata: { label: 'Tabata', rounds: 8, workSec: 20, restSec: 10 },
  emom: { label: 'EMOM', rounds: 10, workSec: 60 },
  amrap: { label: 'AMRAP', capSec: 600 },
};
const BLOCK_KIND_ORDER = ['circuit', 'intervals', 'tabata', 'emom', 'amrap'];
function newBlockId() { return 'b' + uid(); }
// Fills defaults and clamps a block (missing or bad numbers fall back to the kind's defaults). Returns a new object.
function normBlock(b) {
  const kind = BLOCK_KINDS[b && b.kind] ? b.kind : 'circuit', d = BLOCK_KINDS[kind], n = (v, lo, hi, def) => { const x = Math.round(+v); return x >= lo && x <= hi ? x : def; };
  const out = { id: (b && b.id) || newBlockId(), kind, slotIds: [...new Set(((b && b.slotIds) || []).filter(Boolean))] };
  if (kind === 'amrap') out.capSec = n(b.capSec, 30, 3600, d.capSec);
  else out.rounds = n(b.rounds, 1, 60, d.rounds);
  if (kind === 'intervals' || kind === 'tabata' || kind === 'emom') out.workSec = n(b.workSec, 5, 600, d.workSec);
  if (kind === 'intervals' || kind === 'tabata' || kind === 'circuit') out.restSec = n(b.restSec, 0, 600, d.restSec);
  if (kind === 'circuit') out.roundRestSec = n(b.roundRestSec, 0, 900, d.roundRestSec);
  return out;
}
function blockOf(slotId, blocks) { return slotId ? (blocks || []).find(b => b && (b.slotIds || []).includes(slotId)) || null : null; }
// The block's exercises, in the order they sit in the routine/workout (moving exercises reorders the block).
function blockSlots(b, exs) { const ids = new Set(b.slotIds || []); return (exs || []).filter(x => x && ids.has(x.slotId)); }
function blockTimed(x) { const t = exById(x.exId).type; return t === 'dur' || t === 'dd'; }
function blockLabel(b) {
  const L = (BLOCK_KINDS[b.kind] || BLOCK_KINDS.circuit).label;
  if (b.kind === 'amrap') return `${L} · ${fmtDur(b.capSec)}`;
  if (b.kind === 'emom') return `${L} · ${b.rounds} min${b.workSec !== 60 ? ` (every ${fmtDur(b.workSec)})` : ''}`;
  if (b.kind === 'circuit') return `${L} · ${b.rounds} round${b.rounds === 1 ? '' : 's'}`;
  return `${L} · ${b.rounds} × ${b.workSec} s / ${b.restSec} s`;
}
// Sets each slot should carry: one per round (AMRAP keeps what it has, at least one).
function blockSetCount(b, x) { return b.kind === 'amrap' ? Math.max(1, (x.sets || []).length) : b.rounds; }
// Makes every slot in the block carry one set per round (copying its last set). For routines and workouts alike;
// done sets are never removed. Returns true when anything changed.
function syncBlockSets(b, exs, logged = false) {
  let changed = false;
  blockSlots(b, exs).forEach(x => {
    const want = blockSetCount(b, x), sets = x.sets || (x.sets = []);
    while (sets.length < want) { const l = sets[sets.length - 1] || {}; sets.push(logged ? { type: 'N', weight: l.weight ?? null, reps: l.reps ?? null, rpe: null, done: false, pr: [] } : { type: 'N', weight: l.weight ?? null, reps: l.reps ?? null }); changed = true; }
    while (sets.length > want && !sets[sets.length - 1].done) { sets.pop(); changed = true; }
  });
  return changed;
}

// Seconds a circuit's open (untimed) work set is expected to take: the same per-set work time as the estimator.
function blockWorkGuess(x, s) { return typeof tfSetWork === 'function' ? tfSetWork(s || {}, x) : 30; }
// Estimated length of the whole block, in seconds.
function blockSec(b, exs) {
  const xs = blockSlots(b, exs), n = xs.length; if (!n) return 0;
  if (b.kind === 'amrap') return b.capSec;
  if (b.kind === 'emom') return b.rounds * b.workSec;
  if (b.kind === 'intervals' || b.kind === 'tabata') return b.rounds * n * (b.workSec + b.restSec);
  let s = 0;
  for (let r = 0; r < b.rounds; r++) xs.forEach((x, k) => { s += blockWorkGuess(x, x.sets && x.sets[r]); if (k < n - 1) s += b.restSec; });
  return s + Math.max(0, b.rounds - 1) * b.roundRestSec;
}

// The runner's timeline for a block: an ordered list of segments.
//   { t: 'work', slotId, r, sec }       sec null = open (a circuit rep set: the lifter taps Done)
//   { t: 'rest', sec, label }
//   { t: 'emom', r, slotIds, sec }      one round of an EMOM: every slot's set r, inside sec
//   { t: 'amrap', sec }                 the whole AMRAP
function blockSegments(b, exs) {
  const xs = blockSlots(b, exs), n = xs.length, out = []; if (!n) return out;
  if (b.kind === 'amrap') return [{ t: 'amrap', sec: b.capSec, slotIds: xs.map(x => x.slotId) }];
  if (b.kind === 'emom') { for (let r = 0; r < b.rounds; r++) out.push({ t: 'emom', r, slotIds: xs.map(x => x.slotId), sec: b.workSec }); return out; }
  const iv = b.kind === 'intervals' || b.kind === 'tabata';
  for (let r = 0; r < b.rounds; r++) xs.forEach((x, k) => {
    const s = x.sets && x.sets[r];
    out.push({ t: 'work', slotId: x.slotId, r, sec: iv ? b.workSec : blockTimed(x) ? Math.max(5, +(s && s.reps) || 30) : null });
    if (iv) { if (b.restSec) out.push({ t: 'rest', sec: b.restSec, label: 'Rest' }); }
    else if (k < n - 1) { if (b.restSec) out.push({ t: 'rest', sec: b.restSec, label: 'Next exercise' }); }
    else if (r < b.rounds - 1 && b.roundRestSec) out.push({ t: 'rest', sec: b.roundRestSec, label: 'Round rest' });
  });
  return out;
}

/* ---- logging a set from the runner ---- */
// Marks set j of workout exercise x done at `at`, with PR detection like ticking it in the logger (no sounds, no rest
// timer). reps: a number to log (timed exercises: seconds worked); undefined keeps what the set already holds.
function blockMarkSet(w, x, j, at = Date.now(), reps) {
  const s = x.sets[j]; if (!s || s.done) return s || null;
  const ex = exById(x.exId);
  if (reps !== undefined) s.reps = reps;
  if (ex.type === 'wr' && !(s.weight >= 0)) s.weight = 0;
  s.done = true; s.doneAt = at;
  const rec = recordsFor(x.exId, w.start, w.id);
  w.exercises.forEach(y => { if (y.exId !== x.exId) return; y.sets.forEach(z => { if (z !== s && z.done && (z.doneAt || 0) <= at) foldRecord(rec, z, ex, w.start); }); });
  s.pr = (+s.reps > 0) ? detectPRs(s, ex, rec, w.start) : [];
  return s;
}
// AMRAP: one more full round. Each slot's next open set is logged (a set is added when the slot has none left).
function amrapRound(w, b, at = Date.now()) {
  return blockSlots(b, w.exercises).map(x => {
    let j = x.sets.findIndex(s => !s.done);
    if (j < 0) { const l = x.sets[x.sets.length - 1] || {}; x.sets.push({ type: 'N', weight: l.weight ?? null, reps: l.reps ?? null, rpe: null, done: false, pr: [] }); j = x.sets.length - 1; }
    return blockMarkSet(w, x, j, at);
  });
}
// Rounds completed in a block so far (lowest count of done sets across its slots).
function blockRoundsDone(b, exs) { const xs = blockSlots(b, exs); return xs.length ? Math.min(...xs.map(x => x.sets.filter(s => s.done).length)) : 0; }

/* ---- blocks carried from a routine onto a workout ---- */
// Copies a routine's blocks, mapping its slot ids to the workout's (repeats and example routines get fresh slot ids).
function blocksForWorkout(blocks, idMap) {
  return (blocks || []).map(b => { const nb = normBlock(b); nb.slotIds = nb.slotIds.map(id => idMap[id] || id); return nb; }).filter(b => b.slotIds.length);
}
