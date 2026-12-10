/* ---------- posture: forward head, rounded shoulders, front-heavy stance ---------- */
// Loaded after data/exercise-meta.js, so it only appends (same pattern as data/joint-iso.js): new posture, neck and low-back exercises,
// then the 'Posture' example routines (posture, low back, neck) that exampleTemplates() lists. Example routines are built live, never stored.
// [name, bodyPart, category, type, movers, region, unilateral, cue]
const POSTURE_EX_RAW = [
  ['Wall Posture Hold', 'Back', 'Bodyweight', 'dur', ['neck', 'upperBack', 'shoulder'], 'upper', false, 'Heels a few inches from a wall; back of the head, shoulder blades and glutes touch it. Tuck the chin, ribs down, lower back close to the wall, arms by your sides palms forward. Breathe and hold.'],
  ['Band External Rotation', 'Shoulders', 'Band', 'bw', ['shoulder'], 'upper', true, 'Band anchored at elbow height, elbow at your side bent 90° (a rolled towel under the arm helps). Rotate the forearm out away from the body, pause, return slowly. Each side.'],
  ['Cable External Rotation', 'Shoulders', 'Cable', 'wr', ['shoulder'], 'upper', true, 'Cable at elbow height, elbow pinned at your side bent 90°. Rotate the forearm out, pause, return slowly. Light weight. Each side.'],
  // neck: easy holds first, then plate work. Light pressure; nothing should hurt or cause dizziness.
  ['Neck Isometric Flexion (Hand Press)', 'Shoulders', 'Bodyweight', 'dur', ['neck'], 'upper', false, 'Sit tall, chin slightly tucked. Palm on the forehead; push the head forward into the hand, which stops it. Light to moderate effort, no movement.'],
  ['Neck Isometric Extension (Hand Press)', 'Shoulders', 'Bodyweight', 'dur', ['neck'], 'upper', false, 'Hands clasped behind the head. Push the head back into the hands without tipping the chin up. Light to moderate effort.'],
  ['Neck Isometric Side Bend (Hand Press)', 'Shoulders', 'Bodyweight', 'dur', ['neck'], 'upper', true, 'Palm above the ear. Push the head sideways into the hand; head stays straight. Each side.'],
  ['Chin Tuck Head Lift', 'Shoulders', 'Bodyweight', 'dur', ['neck'], 'upper', false, 'On your back, knees bent. Tuck the chin (double chin), then lift the head about an inch and hold. Builds the deep neck flexors that hold the head back over the shoulders.'],
  ['Banded Chin Tuck', 'Shoulders', 'Band', 'bw', ['neck'], 'upper', false, 'Light band around the back of the head, anchored in front at eye level. Glide the chin straight back against the band, pause 2 s, return.'],
  ['Levator Scapulae Stretch', 'Shoulders', 'Bodyweight', 'dur', ['neck'], 'upper', true, 'Turn the head 45° toward the armpit and look down. Gently pull the head down with the same-side hand; the other hand holds the chair seat. Each side.'],
  ['Plate Neck Flexion', 'Shoulders', 'Other', 'wr', ['neck'], 'upper', false, 'Lie on your back on a bench, head off the end, a light plate on a folded towel on the forehead. Tuck the chin toward the chest and lower slowly. Start very light.'],
  ['Plate Neck Extension', 'Shoulders', 'Other', 'wr', ['neck'], 'upper', false, 'Lie face down on a bench, head off the end, a light plate on a towel behind the head. Raise the head to neutral, not past it, and lower slowly. Start very light.'],
  // low back: spread the work to the core, side core and glutes
  ['McGill Curl Up', 'Core', 'Bodyweight', 'reps', ['lowerBack'], 'core', false, 'On your back, one knee bent, hands under the lower back. Brace, then lift the head and shoulders an inch as one piece and hold 8–10 s per rep. The neck does not bend.'],
  ['Back Extension Hold', 'Back', 'Bodyweight', 'dur', ['lowerBack', 'hip'], 'core', false, 'On a back-extension bench (or face down on the floor for a superman), hold the body in a straight line, glutes squeezed. No over-arching.'],
  ['Suitcase Carry', 'Core', 'Dumbbell', 'dur', ['lowerBack', 'hip', 'wrist'], 'core', true, 'One dumbbell or kettlebell in one hand. Walk tall without leaning toward the weight. Pick a load you can carry 30–40 s. Each side; do an extra set on the weaker side.'],
];
POSTURE_EX_RAW.forEach(([name, bodyPart, category, type, movers, region, uni, cue]) => {
  const id = 'b_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  if (LIB[id]) return;
  LIB_RAW.push([name, bodyPart, category, type]);
  LIB[id] = { id, name, bodyPart, category, type, builtin: true, notes: cue };
  EX_META[id] = { pattern: 'iso', region, compound: false, movers: movers.slice() };
  if (uni) EX_META[id].unilateral = true;
});

// Routines in the 'Posture' folder (posture, low back, neck). The idea: open up what's tight in front (chest, hip flexors), strengthen
// what holds you upright from behind (upper back, rear delts, rotator cuff, glutes), and teach the head and ribs where to sit.
// Durations are in seconds (reps field); weights are lbs starting points to adjust.
function postureTemplates() {
  const ex = (name, sets, w, r, rest = 60, notes = '') => ({ exId: 'b_' + name, sets: Array.from({ length: sets }, () => ({ type: 'N', weight: w, reps: r })), restSec: rest, ss: 0, notes });
  const mk = (name, exs) => ({ id: 'pst_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''), name, folder: 'Posture', example: true, exercises: exs, createdAt: 0, updatedAt: 0 });
  return [
    mk('Posture Reset (Daily)', [
      ex('chin-tucks', 2, 0, 10, 20, 'Glide the head straight back, hold 3 s each rep. Undoes the forward head.'),
      ex('wall-posture-hold', 2, 0, 45, 20, 'Learn what upright feels like: head, shoulder blades and glutes on the wall, ribs down.'),
      ex('wall-slides', 2, 0, 10, 30, 'Forearms and the back of the hands stay near the wall as you slide up.'),
      ex('prone-y-raise', 2, 0, 10, 30, 'Thumbs up, lift from the shoulder blades, pause 2 s at the top.'),
      ex('prone-t-raise', 2, 0, 10, 30, 'Squeeze the shoulder blades together; neck long, chin tucked.'),
      ex('doorway-chest-stretch', 2, 0, 45, 15, 'One set per side. Opens the tight front of the shoulders.'),
      ex('kneeling-hip-flexor-stretch', 2, 0, 45, 15, 'One set per side. Squeeze the back glute and tuck the pelvis under; no arching.'),
      ex('glute-bridge', 2, 0, 15, 30, 'Ribs down, pause 2 s at the top. Glutes pull the pelvis back to neutral.'),
      ex('dead-bug', 2, 0, 10, 30, 'Lower back pressed into the floor the whole time; breathe out as the limbs lower.'),
    ]),
    mk('Posture Desk Break', [
      ex('chin-tucks', 1, 0, 10, 10, 'Every time you get up from studying.'),
      ex('band-pull-apart', 1, 0, 20, 10, 'No band? Do prone T raises.'),
      ex('doorway-chest-stretch', 2, 0, 30, 5, 'One set per side.'),
      ex('wall-posture-hold', 1, 0, 30, 0),
    ]),
    mk('Posture Gym A — Upper Back', [
      ex('face-pull', 3, 30, 15, 60, 'Pull to the forehead, thumbs back; finish with the hands beside the ears.'),
      ex('chest-supported-row-machine', 3, 90, 10, 90, 'Chest stays on the pad; drive the elbows back and pause with the shoulder blades squeezed.'),
      ex('cable-rear-delt-fly', 3, 15, 15, 60, 'Arms nearly straight, sweep out wide; slow on the way back.'),
      ex('cable-external-rotation', 2, 10, 15, 45, 'Per side. Light weight; strengthens the cuff that holds the shoulders back.'),
      ex('back-extension', 3, 0, 12, 60, 'Neutral spine, rise to a straight line; no over-arching at the top.'),
      ex('rkc-plank', 3, 0, 20, 45, 'Squeeze everything; ribs pulled toward the hips.'),
      ex('doorway-chest-stretch', 2, 0, 45, 15, 'One set per side.'),
      ex('chin-tucks', 2, 0, 10, 20),
    ]),
    mk('Posture Gym B — Hips & Core', [
      ex('thoracic-extension-foam-roller', 1, 0, 60, 15, 'Warm-up: extend over the roller at a few spots up the mid-back; hands behind the head.'),
      ex('romanian-deadlift-dumbbell', 3, 40, 10, 90, 'Hips back, long spine; feel the hamstrings, not the lower back.'),
      ex('hip-thrust-barbell', 3, 135, 10, 90, 'Chin tucked, ribs down; lock out with the glutes, not by arching.'),
      ex('seated-cable-row', 3, 100, 12, 75, 'Sit tall; finish each rep with the shoulder blades back and down.'),
      ex('pallof-press', 3, 20, 10, 45, 'Per side. Resist the rotation; stay stacked over the hips.'),
      ex('dead-bug', 3, 0, 10, 45),
      ex('couch-stretch', 2, 0, 45, 15, 'One set per side. Front-heavy usually means tight hip flexors.'),
      ex('puppy-pose', 1, 0, 60, 0, 'Lets the lats and chest relax overhead.'),
    ]),
    mk('Low Back Support', [
      ex('90-90-hip-switch', 1, 0, 60, 15, 'Warm-up: rotate the knees side to side, sitting tall.'),
      ex('mcgill-curl-up', 3, 0, 6, 45, 'Hold each rep 8–10 s. Swap the bent knee halfway through each set.'),
      ex('side-plank', 4, 0, 25, 30, 'Alternate sides. Add a fifth set on the side that feels weaker.'),
      ex('bird-dog-hold', 4, 0, 15, 20, 'Alternate sides. Hips level; reach long rather than high.'),
      ex('suitcase-carry', 4, 0, 30, 45, 'Alternate hands. Walk tall; no leaning toward the weight.'),
      ex('back-extension-hold', 3, 0, 20, 45, 'Straight line from head to heels; glutes squeezed.'),
      ex('glute-bridge', 3, 0, 12, 45, 'Pause 2 s at the top. Ribs down.'),
      ex('couch-stretch', 2, 0, 45, 15, 'One set per side. Tight hip flexors pull on the lower back.'),
      ex('child-s-pose', 1, 0, 60, 0, 'Breathe into the lower back.'),
    ]),
    mk('Neck & Head Position', [
      ex('neck-cars', 1, 0, 30, 15, 'Warm-up: slow half circles, well inside what feels comfortable.'),
      ex('chin-tucks', 2, 0, 10, 20, 'Hold 3 s each rep.'),
      ex('chin-tuck-head-lift', 3, 0, 20, 30, 'Build to 30–40 s. Stop if the chin starts to poke up.'),
      ex('neck-isometric-flexion-hand-press', 2, 0, 15, 20),
      ex('neck-isometric-extension-hand-press', 2, 0, 15, 20),
      ex('neck-isometric-side-bend-hand-press', 4, 0, 15, 20, 'Alternate sides.'),
      ex('prone-y-raise', 2, 0, 10, 30, 'Lower traps hold the shoulders down, away from the ears.'),
      ex('upper-trap-stretch', 2, 0, 30, 10, 'One set per side.'),
      ex('levator-scapulae-stretch', 2, 0, 30, 10, 'One set per side.'),
    ]),
    mk('Neck Gym (Plates & Cable)', [
      ex('chin-tucks', 1, 0, 10, 15, 'Warm-up.'),
      ex('plate-neck-flexion', 2, 5, 15, 60, 'Slow, full control. Add weight only when 2 × 20 is easy.'),
      ex('plate-neck-extension', 2, 10, 15, 60, 'Raise to neutral only, never past it.'),
      ex('banded-chin-tuck', 2, 0, 12, 30),
      ex('face-pull', 3, 30, 15, 60, 'Finish with the hands beside the ears, chin tucked.'),
      ex('cable-external-rotation', 2, 10, 15, 45, 'Per side.'),
      ex('upper-trap-stretch', 2, 0, 30, 10, 'One set per side.'),
    ]),
    mk('Posture at Home (Band + Bodyweight)', [
      ex('banded-face-pull', 3, 0, 15, 45, 'Anchor the band at face height (a door anchor works).'),
      ex('banded-row', 3, 0, 15, 45, 'Pause 2 s with the shoulder blades squeezed.'),
      ex('band-external-rotation', 2, 0, 15, 30, 'Per side.'),
      ex('band-pull-apart', 3, 0, 20, 30),
      ex('reverse-snow-angel', 2, 0, 10, 30, 'Face down, hands hovering off the floor the whole way.'),
      ex('arch-hold-superman', 3, 0, 20, 30, 'Small lift; long neck, eyes on the floor.'),
      ex('single-leg-glute-bridge', 3, 0, 10, 30, 'Per side.'),
      ex('dead-bug', 3, 0, 10, 30),
      ex('couch-stretch', 2, 0, 45, 15, 'One set per side.'),
      ex('open-book-rotation', 2, 0, 30, 15, 'One set per side. Rotation through the upper back.'),
    ]),
  ];
}
