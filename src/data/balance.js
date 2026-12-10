/* ---------- balance: static, dynamic, landing and loaded single-leg work ---------- */
// Loaded after data/exercise-meta.js, so it only appends (same pattern as data/joint-iso.js and data/posture.js):
// new balance exercises, then the 'Balance' example routines that exampleTemplates() lists (built live, never stored).
// Balance moves from data/joint-iso.js (single leg balance, tandem, BOSU, balance board…) are reused here.
// [name, bodyPart, category, type, movers, unilateral, cue]   region is always 'lower'
const BAL_LEG = ['ankle', 'knee', 'hip'];
const BALANCE_EX_RAW = [
  // ---- no equipment: static ----
  ['Single Leg Balance (Head Turns)', 'Full Body', 'Bodyweight', 'dur', BAL_LEG, true, 'Balance on one leg and turn the head slowly side to side, then up and down. Stand by a wall. Each side.'],
  ['Single Leg Knee Drive Hold', 'Full Body', 'Bodyweight', 'dur', BAL_LEG, true, 'Drive one knee up to hip height, toes pulled up, and hold. Standing leg tall, hips level. Each side.'],
  ['Tree Pose', 'Full Body', 'Bodyweight', 'dur', BAL_LEG, true, 'Sole of one foot against the inside of the other calf or thigh (never on the knee), hands at the chest or overhead. Each side.'],
  ['Warrior III Hold', 'Full Body', 'Bodyweight', 'dur', ['hip', 'knee', 'ankle', 'lowerBack'], true, 'Hinge on one leg until the body and back leg make a T, arms forward or at the sides. Hips square to the floor. Each side.'],
  ['Half Kneeling Inline Hold', 'Full Body', 'Bodyweight', 'dur', ['hip', 'knee'], true, 'Half-kneel with the front foot directly in line with the back knee, as if on a tightrope. Stay tall, glute squeezed. Each side.'],
  ['Heel Walk', 'Full Body', 'Bodyweight', 'dur', ['ankle'], false, 'Walk on your heels with the toes pulled up high. Short steps, stay tall.'],
  ['Toe Walk', 'Full Body', 'Bodyweight', 'dur', ['ankle'], false, 'Walk up on the balls of the feet, heels high. Short steps, no sinking.'],
  ['Backward Heel to Toe Walk', 'Full Body', 'Bodyweight', 'reps', ['ankle', 'hip'], false, 'Walk backward in a straight line, toe touching heel each step. Clear space behind you. Count the steps.'],
  // ---- no equipment: dynamic ----
  ['Single Leg Clock Reach', 'Full Body', 'Bodyweight', 'bw', BAL_LEG, true, 'Balance on one leg, bend the knee a little and reach one hand to 12, 3, 6 and 9 o\'clock on the floor around you. Each reach is a rep. Each side.'],
  ['Standing Hip CARs', 'Full Body', 'Bodyweight', 'dur', BAL_LEG, true, 'Balance on one leg and draw the biggest slow circle you can with the other knee, both directions. Hold a wall at first. Each side.'],
  ['Reverse Lunge to Knee Drive', 'Full Body', 'Bodyweight', 'bw', BAL_LEG, true, 'Step back into a lunge, then drive up to a knee-high balance and hold 1 s before the next rep. Each side.'],
  ['Single Leg Hop and Stick', 'Full Body', 'Bodyweight', 'bw', BAL_LEG, true, 'Small hop forward on one leg; land softly on the same leg and freeze for 2 s, knee over the toes. Each side.'],
  ['Lateral Hop and Stick', 'Full Body', 'Bodyweight', 'bw', BAL_LEG, true, 'Hop sideways off one leg and land on the other; freeze for 2 s before hopping back. Each landing is a rep.'],
  // ---- equipment ----
  ['Single Leg Ball Toss', 'Full Body', 'Other', 'reps', BAL_LEG, true, 'Balance on one leg and throw a ball against a wall (or with a partner); catch without putting the foot down. Each side.'],
  ['Banded Single Leg Balance', 'Full Body', 'Band', 'dur', BAL_LEG, true, 'Band around the standing knee, pulling it inward from the side. Balance and keep the knee over the toes. Each side.'],
  ['Single Leg Squat (BOSU)', 'Full Body', 'Other', 'bw', BAL_LEG, true, 'Stand on one leg on the BOSU dome and squat a quarter to half way, knee tracking over the toes. Each side.'],
  ['Single Leg RDL (Kettlebell)', 'Hamstrings', 'Kettlebell', 'wr', ['hip', 'knee', 'ankle', 'lowerBack'], true, 'Kettlebell in the hand opposite the standing leg. Hinge until the body is near horizontal, hips square, then stand. Each side.'],
  ['Single Leg Cable Row', 'Back', 'Cable', 'wr', ['shoulder', 'elbow', 'upperBack', 'ankle', 'hip'], true, 'Stand on the leg opposite the pulling arm, slight knee bend. Row without the hips twisting. Each side.'],
  ['Single Leg Overhead Press (Dumbbell)', 'Shoulders', 'Dumbbell', 'wr', ['shoulder', 'elbow', 'ankle', 'hip'], true, 'Stand on one leg and press a dumbbell overhead with either arm. Ribs down, no leaning. Each side.'],
  ['Stability Ball Kneeling Hold', 'Full Body', 'Other', 'dur', ['hip', 'knee', 'lowerBack'], false, 'Kneel on a stability ball, hands on it at first, then sit up tall. Have something to grab nearby.'],
  ['Balance Beam Walk', 'Full Body', 'Other', 'reps', ['ankle', 'hip'], false, 'Walk heel to toe along a low beam, a curb or a 2×4. Forward, then backward. Count the steps.'],
];
BALANCE_EX_RAW.forEach(([name, bodyPart, category, type, movers, uni, cue]) => {
  const id = 'b_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  if (LIB[id]) return;
  LIB_RAW.push([name, bodyPart, category, type]);
  LIB[id] = { id, name, bodyPart, category, type, builtin: true, notes: cue };
  const compound = type === 'wr';
  EX_META[id] = { pattern: compound ? (bodyPart === 'Back' ? 'hpull' : bodyPart === 'Shoulders' ? 'vpush' : 'hinge') : 'iso', region: compound && bodyPart !== 'Hamstrings' ? 'full' : 'lower', compound, movers: movers.slice() };
  if (uni) EX_META[id].unilateral = true;
});

// Four routines in the 'Balance' folder, from basic to athletic. Per-side work is written as an even number of sets:
// alternate legs set to set. Durations are in seconds (reps field); weights are lbs starting points to adjust.
function balanceTemplates() {
  const ex = (name, sets, w, r, rest = 30, notes = '') => ({ exId: 'b_' + name, sets: Array.from({ length: sets }, () => ({ type: 'N', weight: w, reps: r })), restSec: rest, ss: 0, notes });
  const mk = (name, exs) => ({ id: 'bal_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''), name, folder: 'Balance', example: true, exercises: exs, createdAt: 0, updatedAt: 0 });
  return [
    mk('Balance 1 — Basics (Home)', [
      ex('single-leg-balance', 4, 0, 30, 10, 'Alternate legs. Near a wall; touch it only if you must.'),
      ex('tandem-balance-heel-to-toe', 2, 0, 30, 10, 'Switch the front foot on the second set.'),
      ex('heel-to-toe-walk', 2, 0, 20, 15, '20 steps, eyes ahead.'),
      ex('heel-walk', 2, 0, 30, 15),
      ex('toe-walk', 2, 0, 30, 15),
      ex('single-leg-knee-drive-hold', 4, 0, 20, 10, 'Alternate legs.'),
      ex('single-leg-calf-raise-hold', 4, 0, 20, 10, 'Alternate legs. Ankle straight, no rolling out.'),
      ex('half-kneeling-inline-hold', 2, 0, 30, 10, 'One set per side.'),
    ]),
    mk('Balance 2 — Moving (Home)', [
      ex('single-leg-balance-head-turns', 4, 0, 30, 10, 'Alternate legs.'),
      ex('single-leg-balance-eyes-closed', 4, 0, 20, 10, 'Alternate legs. Stand by a counter.'),
      ex('tree-pose', 2, 0, 30, 10, 'One set per side.'),
      ex('single-leg-clock-reach', 4, 0, 8, 20, 'Alternate legs. Each reach is a rep.'),
      ex('standing-hip-cars', 4, 0, 30, 15, 'Alternate legs. Both directions each set.'),
      ex('single-leg-romanian-deadlift-bodyweight', 4, 0, 8, 30, 'Alternate legs. Hips square; slow on the way down.'),
      ex('reverse-lunge-to-knee-drive', 4, 0, 8, 30, 'Alternate legs. Freeze 1 s at the top.'),
      ex('step-down', 4, 0, 8, 30, 'Alternate legs. Off a step or stair; knee over the toes, tap the heel and return.'),
      ex('warrior-iii-hold', 4, 0, 20, 15, 'Alternate legs.'),
    ]),
    mk('Balance 3 — Athletic (Landing & Single Leg)', [
      ex('standing-hip-cars', 2, 0, 30, 10, 'Warm-up. One set per side.'),
      ex('single-leg-hop-and-stick', 4, 0, 6, 45, 'Alternate legs. Quality landings only; stop the set when they get noisy.'),
      ex('lateral-hop-and-stick', 3, 0, 8, 45, 'Each landing is a rep.'),
      ex('skater-hop', 3, 0, 10, 45, 'Stick each landing for a beat before the next hop.'),
      ex('hip-airplane', 4, 0, 5, 30, 'Alternate legs. Slow opens and closes.'),
      ex('skater-squat', 4, 0, 6, 60, 'Alternate legs.'),
      ex('box-pistol-squat', 4, 0, 5, 60, 'Alternate legs. Lower box as it gets easy.'),
      ex('backward-heel-to-toe-walk', 2, 0, 20, 15),
    ]),
    mk('Balance Gym', [
      ex('single-leg-balance-bosu', 4, 0, 30, 15, 'Alternate legs. Warm-up.'),
      ex('single-leg-squat-bosu', 4, 0, 8, 45, 'Alternate legs.'),
      ex('single-leg-rdl-kettlebell', 4, 35, 8, 60, 'Alternate legs.'),
      ex('single-leg-cable-row', 4, 40, 10, 45, 'Alternate sides.'),
      ex('single-leg-overhead-press-dumbbell', 4, 20, 8, 45, 'Alternate sides.'),
      ex('banded-single-leg-balance', 4, 0, 30, 15, 'Alternate legs.'),
      ex('single-leg-pallof-hold-cable', 4, 0, 20, 15, 'Alternate sides.'),
      ex('stability-ball-kneeling-hold', 3, 0, 30, 30),
      ex('turkish-get-up', 2, 20, 3, 60, 'Per side; light. Slow and controlled.'),
    ]),
  ];
}
