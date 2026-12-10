/* ---------- exercise variations: one word → its variations, grouped by equipment ---------- */
// A family ("Squat") lists library exercises (by id slug, without 'b_') with a short note on what that
// variation is for. Lists and the picker show the family as one row that opens into its variations.
// Custom exercises join a family through their optional `family` field (the family id).
// The few variations the library lacked are added here, before LIB is built (data/library-index.js).
const VAR_NEW = [
  ['Low Bar Squat (Barbell)', 'Quads', 'Barbell', 'wr'], ['Wide Stance Squat (Barbell)', 'Glutes', 'Barbell', 'wr'],
  ['Heels Elevated Squat (Barbell)', 'Quads', 'Barbell', 'wr'], ['Zercher Squat', 'Quads', 'Barbell', 'wr'],
  ['Safety Bar Squat', 'Quads', 'Barbell', 'wr'], ['Pin Squat (Barbell)', 'Quads', 'Barbell', 'wr'],
  ['Deficit Deadlift (Barbell)', 'Back', 'Barbell', 'wr'], ['Paused Bench Press (Barbell)', 'Chest', 'Barbell', 'wr'],
  ['Larsen Press (Barbell)', 'Chest', 'Barbell', 'wr'],
];
VAR_NEW.forEach(r => { if (!LIB_RAW.some(x => x[0].toLowerCase() === r[0].toLowerCase())) LIB_RAW.push(r); });

const VAR_FAMILIES = [
  { id: 'squat', name: 'Squat', members: [
    ['squat-barbell', 'Back squat · all-round legs'], ['low-bar-squat-barbell', 'Bar lower on the back · glutes & hamstrings'],
    ['wide-stance-squat-barbell', 'Wide stance · glute & adductor focus'], ['heels-elevated-squat-barbell', 'Heels raised · quad focus'],
    ['front-squat-barbell', 'Front rack · quads & upper back'], ['zercher-squat', 'Bar in the elbows · quads & core'],
    ['safety-bar-squat', 'Safety bar · easier on shoulders'], ['box-squat', 'Sit back to a box · hips'],
    ['pause-squat', 'Pause in the hole · strength from the bottom'], ['pin-squat-barbell', 'From pins · dead-stop start'],
    ['landmine-squat', 'Landmine · upright, back friendly'],
    ['goblet-squat', 'Weight at the chest · upright, quads'], ['heel-elevated-goblet-squat', 'Heels raised · quad focus'],
    ['dumbbell-sumo-squat', 'Wide stance · glutes & adductors'],
    ['smith-machine-squat', 'Fixed bar path · quads'], ['hack-squat-machine', 'Quad focus · back supported'],
    ['belt-squat', 'Load at the hips · no spine load'], ['leg-press', 'Seated push · quads & glutes'],
    ['banded-squat', 'Band resistance'],
    ['bodyweight-squat', ''], ['air-squat', ''], ['jump-squat', 'Explosive'], ['hindu-squat', 'Heels up, high reps'],
    ['cossack-squat', 'Side to side · adductors & hips'], ['sissy-squat', 'Knees forward · quad focus'],
    ['skater-squat', 'Single leg · knee down behind'], ['shrimp-squat', 'Single leg · rear foot held'],
    ['pistol-squat', 'Single leg · leg out front'], ['box-pistol-squat', 'Pistol to a box'], ['assisted-pistol-squat', 'Pistol with support'],
    ['weighted-pistol-squat', 'Pistol with load'], ['assisted-squat', 'Holding on · first step'], ['close-squat', 'Feet together'],
    ['uneven-squat', 'One foot raised · toward single leg'], ['half-one-leg-squat', 'Single leg, half depth']] },
  { id: 'lunge', name: 'Lunge & split squat', members: [
    ['bulgarian-split-squat', 'Rear foot elevated · glutes & quads'], ['split-squat', 'Both feet down · quads'],
    ['front-foot-elevated-split-squat', 'Front foot raised · deeper, glutes'], ['lunge-dumbbell', 'Step forward · quads'],
    ['walking-lunge', 'Continuous steps'], ['reverse-lunge-dumbbell', 'Step back · knee friendly, glutes'],
    ['deficit-reverse-lunge', 'From a step · glute focus'], ['dumbbell-curtsy-lunge', 'Cross behind · glute medius'],
    ['dumbbell-lateral-lunge', 'Sideways · adductors'], ['step-up', 'Onto a box · glutes & quads'],
    ['smith-machine-split-squat', 'Fixed bar path'], ['smith-machine-bulgarian-split-squat', 'Rear foot elevated, fixed path'],
    ['smith-machine-reverse-lunge', 'Step back, fixed path'],
    ['bodyweight-bulgarian-split-squat', ''], ['atg-split-squat', 'Knee over toe · full depth'], ['bodyweight-lunge', ''],
    ['reverse-lunge', 'Step back'], ['curtsy-lunge', 'Cross behind'], ['lateral-lunge', 'Sideways'],
    ['step-up-bodyweight', ''], ['jumping-lunge', 'Explosive'], ['split-jump', 'Explosive']] },
  { id: 'deadlift', name: 'Deadlift', members: [
    ['deadlift-barbell', 'Conventional · whole posterior chain'], ['sumo-deadlift-barbell', 'Wide stance · glutes & adductors, upright'],
    ['trap-bar-deadlift', 'Handles at your sides · more quads, back friendly'], ['deficit-deadlift-barbell', 'Standing on a plate · strength off the floor'],
    ['rack-pull', 'From pins · lockout & upper back'], ['romanian-deadlift-barbell', 'Hinge from the top · hamstrings & glutes'],
    ['stiff-leg-deadlift', 'Straighter legs · hamstrings'], ['good-morning-barbell', 'Bar on the back · hamstrings & low back'],
    ['landmine-romanian-deadlift', 'Landmine hinge'],
    ['romanian-deadlift-dumbbell', 'Hamstrings & glutes'], ['single-leg-romanian-deadlift', 'One leg · glutes & balance'],
    ['dumbbell-sumo-deadlift', 'Wide stance · glutes & adductors'],
    ['kettlebell-romanian-deadlift', 'Hamstrings & glutes'], ['kettlebell-swing', 'Explosive hinge'],
    ['smith-machine-romanian-deadlift', 'Fixed bar path'], ['cable-pull-through', 'Cable behind · glute focus'],
    ['single-leg-romanian-deadlift-bodyweight', 'One leg · balance']] },
  { id: 'hipthrust', name: 'Hip thrust & bridge', members: [
    ['hip-thrust-barbell', 'Back on a bench · glute max'], ['barbell-glute-bridge', 'From the floor · shorter range'],
    ['dumbbell-hip-thrust', ''], ['dumbbell-glute-bridge', ''], ['hip-thrust-machine', ''], ['smith-machine-hip-thrust', 'Fixed bar path'],
    ['banded-hip-thrust', ''], ['banded-glute-bridge', ''], ['glute-bridge', ''], ['single-leg-glute-bridge', 'One leg'],
    ['hip-bridge', ''], ['frog-pump', 'Soles together · glute pump'], ['glute-bridge-march', 'Alternating legs · stability']] },
  { id: 'bench', name: 'Bench press', members: [
    ['bench-press-barbell', 'Flat · chest, triceps, shoulders'], ['paused-bench-press-barbell', 'Pause on the chest · no bounce'],
    ['larsen-press-barbell', 'Legs up · no leg drive'], ['close-grip-bench-press', 'Narrow grip · triceps focus'],
    ['incline-bench-press-barbell', 'Incline · upper chest'], ['decline-bench-press-barbell', 'Decline · lower chest'],
    ['smith-machine-bench-press', 'Fixed bar path'],
    ['bench-press-dumbbell', 'More range, each side works alone'], ['incline-bench-press-dumbbell', 'Upper chest'],
    ['decline-dumbbell-press', 'Lower chest'], ['chest-press-machine', 'Supported · easy to push close to failure']] },
  { id: 'ohp', name: 'Overhead press', members: [
    ['overhead-press-barbell', 'Standing, strict'], ['push-press', 'Leg drive · heavier loads'], ['landmine-press', 'Angled · shoulder friendly'],
    ['overhead-press-dumbbell', 'Standing'], ['seated-shoulder-press-dumbbell', 'Seated · less lower back'],
    ['arnold-press', 'Rotating · front & side delts'], ['shoulder-press-machine', 'Supported'],
    ['pike-push-up', 'Hips high'], ['elevated-pike-push-up', 'Feet raised · harder'], ['wall-handstand-push-up', 'Against a wall'],
    ['handstand-push-up', ''], ['deficit-handstand-push-up', 'Extra range'], ['freestanding-handstand-push-up', 'No wall']] },
  { id: 'row', name: 'Row', members: [
    ['bent-over-row-barbell', 'Upper back & lats'], ['pendlay-row', 'From the floor each rep · explosive'], ['t-bar-row', 'Chest-height handles · mid back'],
    ['meadows-row', 'One arm landmine · lats'],
    ['bent-over-row-dumbbell', 'Both arms'], ['single-arm-row-dumbbell', 'One arm, braced · lats'],
    ['seated-cable-row', 'Mid back'], ['single-arm-cable-row', 'One arm · lats'], ['machine-row', ''],
    ['chest-supported-row-machine', 'Chest on a pad · no low-back load'], ['banded-row', ''],
    ['inverted-row', 'Under a bar'], ['australian-pull-up', ''], ['feet-elevated-inverted-row', 'Feet raised · harder'],
    ['ring-row', 'On rings'], ['towel-row', 'Grip'], ['doorway-row', 'At home']] },
  { id: 'pullup', name: 'Pull-up', members: [
    ['pull-up', 'Overhand · lats'], ['chin-up', 'Underhand · more biceps'], ['neutral-grip-pull-up', 'Palms facing · elbow friendly'],
    ['wide-grip-pull-up', 'Wide · lats'], ['close-grip-pull-up', ''], ['chest-to-bar-pull-up', 'Higher pull'],
    ['weighted-pull-up', 'Added load'], ['weighted-chin-up', 'Added load'], ['archer-pull-up', 'Toward one arm'],
    ['typewriter-pull-up', 'Side to side at the top'], ['l-sit-pull-up', 'Legs out · core'], ['explosive-pull-up', 'Power'],
    ['high-pull-up', 'To the waist'], ['commando-pull-up', 'Side grip'], ['towel-pull-up', 'Grip strength'], ['ring-pull-up', 'On rings'],
    ['assisted-pull-up', 'Machine help'], ['assisted-chin-up', 'Machine help'], ['band-assisted-pull-up', 'Band help'],
    ['negative-pull-up', 'Slow lowering'], ['jumping-pull-up', 'Jump to the top'], ['one-arm-pull-up', 'One arm']] },
  { id: 'pulldown', name: 'Lat pulldown', members: [
    ['lat-pulldown-cable', ''], ['wide-grip-lat-pulldown', 'Wide · lats'], ['close-grip-lat-pulldown', 'Close · lats & lower lats'],
    ['lat-pulldown-machine', ''], ['straight-arm-pulldown', 'Arms straight · lats only'], ['banded-lat-pulldown', '']] },
  { id: 'pushup', name: 'Push-up', members: [
    ['push-up', ''], ['wide-push-up', 'Wide hands · chest'], ['diamond-push-up', 'Hands together · triceps'],
    ['decline-push-up', 'Feet raised · upper chest'], ['incline-push-up', 'Hands raised · easier'], ['knee-push-up', 'Easier'],
    ['wall-push-up', 'Easiest'], ['archer-push-up', 'Toward one arm'], ['pseudo-planche-push-up', 'Leaning forward · shoulders'],
    ['clap-push-up', 'Explosive'], ['explosive-push-up', 'Explosive'], ['hindu-push-up', 'Flowing · shoulders & mobility'],
    ['typewriter-push-up', 'Side to side'], ['one-arm-push-up', 'One arm'], ['sphinx-push-up', 'From the forearms · triceps'],
    ['ring-push-up', 'On rings · stability'], ['parallette-push-up', 'Deeper range'], ['weighted-push-up', 'Added load']] },
  { id: 'dip', name: 'Dip', members: [
    ['dip', ''], ['dip-chest', 'Lean forward · chest'], ['dip-triceps', 'Upright · triceps'], ['weighted-dip', 'Added load'],
    ['ring-dip', 'On rings · stability'], ['bulgarian-ring-dip', 'Rings wide · deep chest'], ['korean-dip', 'Bar behind you'],
    ['straight-bar-dip', 'On one bar'], ['bench-dip', 'Hands on a bench · triceps'], ['chair-dip', 'At home'], ['assisted-dip', 'Machine help']] },
  { id: 'curl', name: 'Curl', members: [
    ['bicep-curl-barbell', ''], ['ez-bar-curl', 'Angled grip · wrist friendly'], ['drag-curl', 'Bar drags up the body · long head'],
    ['reverse-curl-barbell', 'Overhand · forearms'], ['preacher-curl-barbell', 'Arm on a pad · short head'],
    ['bicep-curl-dumbbell', ''], ['hammer-curl-dumbbell', 'Palms in · brachialis & forearms'], ['incline-curl-dumbbell', 'Arms behind · long-head stretch'],
    ['concentration-curl', 'Seated, one arm'], ['spider-curl', 'Chest on an incline · short head'],
    ['bicep-curl-cable', 'Constant tension'], ['rope-hammer-curl', 'Palms in'], ['preacher-curl-machine', ''], ['bodyweight-bicep-curl-rings', 'On rings']] },
  { id: 'triceps', name: 'Triceps extension', members: [
    ['triceps-pushdown-cable', ''], ['triceps-rope-pushdown', 'Rope · split at the bottom'],
    ['overhead-triceps-extension-cable', 'Overhead · long-head stretch'], ['overhead-triceps-extension-dumbbell', 'Overhead · long-head stretch'],
    ['single-arm-dumbbell-tricep-extension', 'One arm overhead'], ['skullcrusher-barbell', 'Lying'], ['skullcrusher-dumbbell', 'Lying'],
    ['single-dumbbell-skullcrusher', 'Lying, one dumbbell'], ['jm-press', 'Press-extension hybrid · heavy'],
    ['triceps-kickback', 'Bent over · short head'], ['bodyweight-skullcrusher', 'On a bar']] },
  { id: 'legcurl', name: 'Leg curl', members: [
    ['leg-curl-lying', 'Lying'], ['leg-curl-seated', 'Seated · longer hamstring stretch'], ['leg-curl', ''],
    ['nordic-curl', 'Lowering against bodyweight · hardest'], ['assisted-nordic-curl', 'Band or hands help'], ['glute-ham-raise', 'GHD'],
    ['sliding-leg-curl', 'Feet on sliders'], ['stability-ball-hamstring-curl', 'On a ball'], ['towel-hamstring-curl', 'At home']] },
  { id: 'calf', name: 'Calf raise', members: [
    ['standing-calf-raise', 'Straight knee · gastrocnemius'], ['seated-calf-raise', 'Bent knee · soleus'], ['donkey-calf-raise', 'Hinged over'],
    ['calf-press-leg-press', 'On the leg press'], ['bodyweight-calf-raise', ''], ['single-leg-calf-raise', 'One leg'],
    ['kot-calf-raise', 'Knee forward · soleus'], ['fhl-calf-raise', 'Big-toe focus']] },
  { id: 'raise', name: 'Shoulder raise', members: [
    ['lateral-raise-dumbbell', 'Side delts'], ['lateral-raise-cable', 'Side delts · constant tension'], ['lateral-raise-machine', 'Side delts'],
    ['front-raise-dumbbell', 'Front delts'], ['cable-front-raise', 'Front delts'], ['plate-front-raise', 'Front delts'],
    ['rear-delt-fly-dumbbell', 'Rear delts'], ['bent-over-rear-delt-raise', 'Rear delts'], ['rear-delt-fly-machine', 'Rear delts'],
    ['cable-rear-delt-fly', 'Rear delts'], ['face-pull', 'Rear delts & rotator cuff'], ['banded-face-pull', 'Rear delts & rotator cuff'],
    ['upright-row-barbell', 'Side delts & traps']] },
  { id: 'fly', name: 'Chest fly', members: [
    ['chest-fly-dumbbell', 'Stretch at the bottom'], ['chest-fly-cable', 'Constant tension'], ['cable-crossover', 'High to low · lower chest'],
    ['incline-cable-fly', 'Low to high · upper chest'], ['pec-deck-machine', 'Supported'], ['ring-fly', 'On rings · hard']] },
  { id: 'plank', name: 'Plank', members: [
    ['plank', ''], ['rkc-plank', 'Everything squeezed · harder'], ['side-plank', 'Obliques'], ['side-plank-hip-dip', 'Obliques, moving'],
    ['copenhagen-plank', 'Top leg on a bench · adductors'], ['reverse-plank', 'Face up · posterior chain'], ['bear-plank', 'Knees hovering'],
    ['plank-shoulder-tap', 'Anti-rotation'], ['plank-jack', 'Conditioning'], ['plank-to-push-up', 'Up and down']] },
  { id: 'legraise', name: 'Leg raise', members: [
    ['hanging-leg-raise', 'Hanging · straight legs'], ['hanging-knee-raise', 'Hanging · bent knees, easier'], ['hanging-knee-raise-twist', 'Obliques'],
    ['toes-to-bar', 'Full range'], ['knees-to-elbows', ''], ['captain-s-chair-knee-raise', 'Back supported'],
    ['lying-leg-raise', 'On the floor'], ['leg-raise', ''], ['flat-knee-raise', 'Easiest'], ['reverse-crunch', 'Hips curl up']] },
];

let _varIdx = null;
function varIndex() {
  if (_varIdx) return _varIdx;
  const byId = {}, fams = {};
  VAR_FAMILIES.forEach(f => { fams[f.id] = f; f.members.forEach(([slug, focus]) => { const id = 'b_' + slug; if (!byId[id]) byId[id] = { fam: f.id, focus }; }); });
  _varIdx = { byId, fams }; return _varIdx;
}
function varFamily(famId) { return varIndex().fams[famId] || null; }
// The family an exercise belongs to: a custom exercise's own `family`, else the table.
function varFamilyOf(exId) {
  const c = typeof S !== 'undefined' && S.exercises ? S.exercises[exId] : null;
  if (c && c.family && varFamily(c.family)) return varFamily(c.family);
  const e = varIndex().byId[exId]; return e ? varFamily(e.fam) : null;
}
function varFocus(exId) { const e = varIndex().byId[exId]; return e ? e.focus : ''; }
// Every exercise in a family, in table order, then custom ones by name. `pool` (exercise objects) limits it.
function varMembers(fam, pool = allExercises()) {
  if (!fam) return [];
  const ids = new Set(pool.map(e => e.id)), out = [];
  fam.members.forEach(([slug]) => { const id = 'b_' + slug; if (ids.has(id) && LIB[id]) out.push(LIB[id]); });
  pool.filter(e => !e.builtin && e.family === fam.id).sort((a, b) => a.name.localeCompare(b.name)).forEach(e => out.push(e));
  return out;
}
// Members grouped by equipment, in the CATEGORIES order: [[category, exercises[]], …]
function varGroups(members) {
  const g = {}; members.forEach(e => { (g[e.category] = g[e.category] || []).push(e); });
  return CATEGORIES.filter(c => g[c]).map(c => [c, g[c]]);
}
