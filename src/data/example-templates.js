/* ---------- example templates ---------- */
function exampleTemplates() {
  const ex = (name, sets, w, r, rest = 90) => ({ exId: 'b_' + name, sets: Array.from({ length: sets }, () => ({ type: 'N', weight: w, reps: r })), restSec: rest, notes: '' });
  const mk = (name, exs) => ({ id: 'ex_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, folder: 'Examples', example: true, exercises: exs, createdAt: 0, updatedAt: 0 });
  return [
    mk('Push A', [ex('bench-press-barbell', 4, 135, 8, 120), ex('overhead-press-dumbbell', 3, 40, 10), ex('incline-bench-press-dumbbell', 3, 50, 10), ex('lateral-raise-dumbbell', 3, 15, 15, 60), ex('triceps-rope-pushdown', 3, 40, 12, 60)]),
    mk('Pull A', [ex('deadlift-barbell', 3, 225, 5, 180), ex('pull-up', 3, 0, 8, 120), ex('seated-cable-row', 3, 120, 10), ex('face-pull', 3, 30, 15, 60), ex('bicep-curl-dumbbell', 3, 25, 12, 60)]),
    mk('Legs A', [ex('squat-barbell', 4, 185, 6, 180), ex('romanian-deadlift-barbell', 3, 155, 10, 120), ex('leg-press', 3, 270, 12), ex('leg-curl-lying', 3, 70, 12, 60), ex('standing-calf-raise', 4, 90, 15, 60)]),
    mk('Upper', [ex('bench-press-barbell', 4, 135, 6, 150), ex('bent-over-row-barbell', 4, 115, 8, 120), ex('overhead-press-barbell', 3, 75, 8, 120), ex('lat-pulldown-cable', 3, 110, 10), ex('ez-bar-curl', 3, 50, 12, 60), ex('skullcrusher-barbell', 3, 50, 12, 60)]),
    mk('Lower', [ex('squat-barbell', 4, 185, 5, 180), ex('hip-thrust-barbell', 3, 185, 10, 120), ex('bulgarian-split-squat', 3, 30, 10), ex('leg-extension', 3, 80, 15, 60), ex('seated-calf-raise', 4, 70, 15, 60)]),
    mk('Calisthenics Push', [ex('pike-push-up', 3, 0, 8, 120), ex('dip-chest', 4, 0, 8, 120), ex('diamond-push-up', 3, 0, 12, 90), ex('pseudo-planche-push-up', 3, 0, 8, 90), ex('tuck-planche', 4, 0, 15, 90), ex('l-sit', 4, 0, 15, 60)]),
    mk('Calisthenics Pull', [ex('pull-up', 4, 0, 6, 150), ex('chin-up', 3, 0, 8, 120), ex('archer-pull-up', 3, 0, 4, 120), ex('inverted-row', 3, 0, 12, 90), ex('tuck-front-lever', 4, 0, 10, 90), ex('hanging-leg-raise', 3, 0, 10, 60)]),
    mk('Calisthenics Legs & Core', [ex('pistol-squat', 3, 0, 5, 120), ex('bulgarian-split-squat', 3, 30, 10, 90), ex('jump-squat', 3, 0, 12, 90), ex('nordic-curl', 3, 0, 5, 120), ex('hollow-body-hold', 3, 0, 30, 60), ex('dragon-flag-negative', 3, 0, 5, 90)]),
    mk('Full Body', [ex('squat-barbell', 3, 155, 8, 150), ex('bench-press-barbell', 3, 135, 8, 120), ex('bent-over-row-barbell', 3, 115, 8, 120), ex('overhead-press-barbell', 2, 75, 8), ex('plank', 3, 0, 60, 45)]),
    ...hybridATGTemplates(),
    ...postureTemplates(),
    ...balanceTemplates(),
  ];
}

/* ---- Hybrid Calisthenics + ATG program (4 days) ---- */
function hybridATGTemplates() {
  const ex = (name, sets, w, r, rest = 90, notes = '') => ({ exId: 'b_' + name, sets: Array.from({ length: sets }, () => ({ type: 'N', weight: w, reps: r })), restSec: rest, notes });
  const mk = (name, exs) => ({ id: 'hatg_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, folder: 'Hybrid + ATG', example: true, exercises: exs, createdAt: 0, updatedAt: 0 });
  // warm-up: bridge + twist, every session
  const warm = () => [
    ex('short-bridge', 2, 0, 10, 45, 'Bridge chain — spinal extension. Climb when 2x10 is clean.'),
    ex('seated-twist', 2, 0, 10, 45, 'Twist chain — rotation + thoracic mobility.'),
  ];
  // knee prep: squat days only (ATG steps 1-3, tibialis twice per the book)
  const knee = () => [
    ex('tibialis-raise', 2, 0, 25, 45, 'ATG Step 1 + 2b.'),
    ex('fhl-calf-raise', 2, 0, 15, 45, 'ATG Step 2.'),
    ex('kot-calf-raise', 2, 0, 15, 45, 'ATG Step 3.'),
  ];
  // cooldown: every session
  const cool = () => [
    ex('elephant-walk', 1, 0, 60, 30, 'ATG Step 6 — this is your hinge. Hamstrings + posterior chain.'),
    ex('couch-stretch', 2, 0, 30, 15, 'ATG Step 8 — per side. Undoes the desk.'),
    ex('dead-hang', 1, 0, 30, 30, 'Grip + scapular control. Free muscle-up work.'),
  ];
  return [
    mk('Day 1 — Pull + Core', [
      ...warm(),
      ex('pull-up', 3, 0, 5, 150, 'PULL CHAIN. Own the top of the rep range on all sets with clean form before moving a step.'),
      ex('hanging-knee-raise', 3, 0, 8, 90, 'LEG RAISE CHAIN → ends at the L-sit (ATG Step 7).'),
      ...cool(),
    ]),
    mk('Day 2 — Push + Squat', [
      ...warm(), ...knee(),
      ex('push-up', 3, 0, 10, 90, 'PUSH CHAIN. Wall → incline → knee → full → diamond → assisted one-arm.'),
      ex('squat-barbell', 5, 135, 5, 180, 'The one loaded lift. 5x5, add the smallest increment when all sets are clean.'),
      ...cool(),
    ]),
    mk('Day 3 — Pull + Core (Skill)', [
      ...warm(),
      ex('explosive-pull-up', 4, 0, 3, 180, 'MUSCLE-UP GATE. Pull to the lowest rib you can reach. Low reps, full recovery, fresh only.'),
      ex('straight-bar-dip', 3, 0, 6, 150, 'The top half of the muscle-up. Full range, controlled.'),
      ex('muscle-up-transition-drill', 3, 0, 3, 150, 'Only once the two chains above are solid. Banded, or slow negatives from the top.'),
      ex('hanging-leg-raise', 3, 0, 8, 90, 'Leg raise chain.'),
      ...cool(),
    ]),
    mk('Day 4 — Push + Squat (ATG)', [
      ...warm(), ...knee(),
      ex('dip-chest', 3, 0, 8, 120, 'Push chain.'),
      ex('atg-split-squat', 3, 0, 8, 90, 'ATG Step 5 — per side.'),
      ex('patrick-step', 3, 0, 10, 90, 'ATG Step 4 — per side.'),
      ex('tuck-l-sit', 3, 0, 20, 60, 'ATG Step 7 — where the leg raise chain is headed.'),
      ...cool(),
    ]),
    mk('Desk Break (2 min)', [
      ex('dead-hang', 1, 0, 30, 15, 'Trigger: every time you close the books.'),
      ex('band-pull-apart', 1, 0, 20, 15),
      ex('tibialis-raise', 1, 0, 20, 15),
      ex('couch-stretch', 2, 0, 30, 10, 'Per side.'),
    ]),
  ];
}

