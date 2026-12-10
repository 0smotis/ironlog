/* ---------- joint isometrics (wrist, elbow, knee) and balance work ---------- */
// Loaded after data/library-index.js (LIB) and data/exercise-meta.js (EX_META), so this file only appends:
// no existing exercise, id or field changes, and old workouts keep loading. Ids follow the usual rule (b_<slug of name>).
// Holds are tracked as duration ('dur'), so the ⏱ timed-set timer runs them; the cue shows on the exercise's About tab.
// Each joint has easy no-equipment versions (hand / table / chair / wall presses) and gym versions (dumbbell, cable, machine, band).
// [name, bodyPart, category, type, movers, region, unilateral, cue]
const JOINT_ISO_RAW = [
  // ---- wrist: no equipment ----
  ['Isometric Wrist Flexion (Hand Press)', 'Forearms', 'Bodyweight', 'dur', ['wrist'], 'upper', true, 'Forearm on a table, palm up. Press the palm up into your other hand, which stops any movement. Build to a firm push (about 70%) and hold. Each side.'],
  ['Isometric Wrist Extension (Hand Press)', 'Forearms', 'Bodyweight', 'dur', ['wrist'], 'upper', true, 'Forearm on a table, palm down. Lift the back of the hand into your other hand, which stops it. Firm push, no movement. Each side.'],
  ['Isometric Radial Deviation (Hand Press)', 'Forearms', 'Bodyweight', 'dur', ['wrist'], 'upper', true, 'Forearm resting thumb side up. Push the thumb side of the hand up into your other hand and hold. Each side.'],
  ['Isometric Ulnar Deviation (Hand Press)', 'Forearms', 'Bodyweight', 'dur', ['wrist'], 'upper', true, 'Forearm resting thumb side up, other hand under the pinky side. Push the pinky side down into it and hold. Each side.'],
  ['Isometric Forearm Rotation (Hand Press)', 'Forearms', 'Bodyweight', 'dur', ['wrist', 'elbow'], 'upper', true, 'Elbow bent 90° at your side. Shake hands with your other hand and try to turn the palm down while the other hand stops it; next set, turn it up. Each side.'],
  ['Knuckle Plank Hold', 'Forearms', 'Bodyweight', 'dur', ['wrist', 'shoulder'], 'upper', false, 'Plank on your fists on a mat, wrists stacked straight under the knuckles. Squeeze the fists and keep the wrists from bending. Knees down to make it easier.'],
  ['Quadruped Wrist Lean Hold', 'Forearms', 'Bodyweight', 'dur', ['wrist'], 'upper', false, 'On hands and knees, fingers spread, shoulders over the wrists. Shift forward until the wrists feel loaded and hold, pressing through the fingertips.'],
  ['Towel Wring Hold', 'Forearms', 'Other', 'dur', ['wrist', 'elbow'], 'upper', false, 'Hold a rolled towel in both hands and twist as if wringing it out. Hold the squeeze; switch directions next set.'],
  // ---- wrist: equipment ----
  ['Isometric Wrist Curl Hold (Dumbbell)', 'Forearms', 'Dumbbell', 'dur', ['wrist'], 'upper', true, 'Forearm on a bench, palm up, hand just past the edge. Hold the dumbbell with the wrist level (or curled slightly up) and don\'t let it sink. Each side.'],
  ['Isometric Reverse Wrist Curl Hold (Dumbbell)', 'Forearms', 'Dumbbell', 'dur', ['wrist'], 'upper', true, 'Forearm on a bench, palm down, hand past the edge. Hold a light dumbbell with the wrist level. Each side.'],
  ['Isometric Wrist Extension Hold (Band)', 'Forearms', 'Band', 'dur', ['wrist'], 'upper', true, 'Stand on a light band, forearm on your thigh, palm down. Lift the hand until the wrist is level and hold against the band. Each side.'],
  ['Lever Hold (Dumbbell)', 'Forearms', 'Dumbbell', 'dur', ['wrist', 'elbow'], 'upper', true, 'Hold one end of a dumbbell (or a hammer) thumb up, weight in front. Keep it level, or tilted slightly up. Grip further from the weight to make it harder. Each side.'],
  ['Plate Pinch Hold', 'Forearms', 'Other', 'dur', ['wrist'], 'upper', false, 'Pinch two smooth plates together between fingers and thumb, arms by your sides, wrists straight. Hold without letting them slip.'],
  // ---- elbow: no equipment ----
  ['Isometric Elbow Flexion (Table Press)', 'Biceps', 'Bodyweight', 'dur', ['elbow'], 'upper', true, 'Sit at a table, elbow bent 90°, palm up under the tabletop. Push up as if curling the table. Firm effort, no movement. Each side.'],
  ['Isometric Elbow Extension (Table Press)', 'Triceps', 'Bodyweight', 'dur', ['elbow'], 'upper', true, 'Elbow bent 90° at your side, fist on the tabletop, pinky side down. Press straight down like a pushdown; keep the shoulder relaxed. Each side.'],
  ['Towel Curl Hold', 'Biceps', 'Other', 'dur', ['elbow'], 'upper', true, 'Stand on the middle of a towel, both ends in one hand. Curl up to a 90° elbow and pull hard against your foot. Each side.'],
  ['Push Up Isometric Hold', 'Triceps', 'Bodyweight', 'dur', ['elbow', 'shoulder', 'wrist'], 'upper', false, 'Lower halfway, elbows at 90° and tucked about 45°. Hold with a tight plank. Knees down or hands on a bench to make it easier.'],
  ['Bench Dip Hold', 'Triceps', 'Bodyweight', 'dur', ['elbow', 'shoulder'], 'upper', false, 'Hands on a chair or bench behind you. Lower until the elbows are near 90° and hold, shoulders down, chest up. Stop higher if the front of the shoulder complains.'],
  ['Flexed Arm Hang', 'Biceps', 'Bodyweight', 'dur', ['elbow', 'shoulder'], 'upper', false, 'Jump or step up to chin over the bar and hold with the elbows bent. Easier: hold at 90°, or keep the feet on a box.'],
  // ---- elbow: equipment ----
  ['Isometric Curl Hold (Dumbbell)', 'Biceps', 'Dumbbell', 'dur', ['elbow'], 'upper', false, 'Curl to a 90° elbow and hold, palms up, elbows at your sides. Stay tall; no leaning back.'],
  ['Isometric Hammer Curl Hold (Dumbbell)', 'Biceps', 'Dumbbell', 'dur', ['elbow', 'wrist'], 'upper', false, 'Thumbs up, curl to a 90° elbow and hold. Loads the brachioradialis and the outside of the elbow.'],
  ['Isometric Curl Hold (Cable)', 'Biceps', 'Cable', 'dur', ['elbow'], 'upper', false, 'Low pulley. Curl to a 90° elbow and hold, elbows pinned to your sides.'],
  ['Isometric Curl Hold (Band)', 'Biceps', 'Band', 'dur', ['elbow'], 'upper', false, 'Stand on a band, curl to a 90° elbow and hold. Shorten the band to make it harder.'],
  ['Isometric Pushdown Hold (Cable)', 'Triceps', 'Cable', 'dur', ['elbow'], 'upper', false, 'High pulley. Push down until the elbows are at 90° (or just short of locked) and hold, elbows at your sides.'],
  ['Isometric Triceps Extension Hold (Band)', 'Triceps', 'Band', 'dur', ['elbow'], 'upper', false, 'Anchor a band high (a door anchor works). Press down to elbows at 90° and hold, elbows at your sides.'],
  // ---- knee: no equipment ----
  ['Quad Set Hold', 'Quads', 'Bodyweight', 'dur', ['knee'], 'lower', true, 'Sit or lie with the leg straight, a rolled towel under the knee. Tighten the thigh to press the knee down into the towel and hold. The easiest starting point. Each side.'],
  ['Isometric Knee Extension (Ankle Cross)', 'Quads', 'Bodyweight', 'dur', ['knee'], 'lower', true, 'Sit on a chair, ankles crossed. Push the back leg forward into the front leg while the front leg pushes back; nothing moves. Switch legs.'],
  ['Isometric Hamstring Curl (Heel Dig)', 'Hamstrings', 'Bodyweight', 'dur', ['knee'], 'lower', true, 'Sit on a chair, knee at 90°. Dig the heel down and back into the floor as if curling it under the chair, and hold. Each side.'],
  ['Single Leg Wall Sit', 'Quads', 'Bodyweight', 'dur', ['knee', 'hip'], 'lower', true, 'From a wall sit with knees at 90°, lift one foot a few inches and hold. Sit higher on the wall to make it easier. Each side.'],
  ['Split Squat Hold', 'Quads', 'Bodyweight', 'dur', ['knee', 'hip', 'ankle'], 'lower', true, 'Lower into a split squat until the front knee is about 90°, back knee hovering. Torso tall, weight through the front foot. Each side.'],
  ['Hamstring Bridge Hold', 'Hamstrings', 'Bodyweight', 'dur', ['knee', 'hip'], 'lower', false, 'On your back, heels on a chair or bench, knees slightly bent. Lift the hips and hold, pulling the heels down and toward you. One leg to make it harder.'],
  ['Reverse Nordic Hold', 'Quads', 'Bodyweight', 'dur', ['knee', 'hip'], 'lower', false, 'Kneel tall on a pad, hips straight. Lean back as one piece until the thighs work hard, and hold. Only go as far as feels solid; build depth over weeks.'],
  // ---- knee: equipment ----
  ['Isometric Leg Extension Hold (Machine)', 'Quads', 'Machine', 'dur', ['knee'], 'lower', false, 'Lift to a knee angle of about 60–90° (not locked out) and hold. A common knee-tendon protocol is 5 × 45 s at a hard but comfortable effort, 2 min rest.'],
  ['Isometric Leg Curl Hold (Machine)', 'Hamstrings', 'Machine', 'dur', ['knee'], 'lower', false, 'Curl to a knee angle of about 90° and hold, hips pressed into the pad.'],
  ['Spanish Squat Hold (Band)', 'Quads', 'Band', 'dur', ['knee'], 'lower', false, 'Loop a heavy band or strap behind both knees, anchored to a post. Sit back until the knees are near 90° with the shins upright, and hold.'],
  ['Terminal Knee Extension Hold (Band)', 'Quads', 'Band', 'dur', ['knee'], 'lower', true, 'Band around the back of the knee, anchored in front. Straighten the knee against the band, squeeze the thigh and hold. Each side.'],
  ['Leg Press Isometric Hold', 'Quads', 'Machine', 'dur', ['knee', 'hip'], 'lower', false, 'Lower the sled until the knees are at 90° and hold it there. One leg to make it harder.'],
  ['Goblet Squat Hold', 'Quads', 'Dumbbell', 'dur', ['knee', 'hip', 'ankle'], 'lower', false, 'Hold a dumbbell or kettlebell at the chest. Sit to knees at about 90° and hold, chest up, heels down.'],
  // ---- balance: no equipment ----
  ['Single Leg Balance', 'Full Body', 'Bodyweight', 'dur', ['ankle', 'knee', 'hip'], 'lower', true, 'Stand on one foot, knee soft, hips level. Spread the toes and grip the floor lightly. Stand near a wall at first. Each side.'],
  ['Single Leg Balance (Eyes Closed)', 'Full Body', 'Bodyweight', 'dur', ['ankle', 'knee', 'hip'], 'lower', true, 'Same as single leg balance, eyes closed. Stand next to a wall or counter. Each side.'],
  ['Tandem Balance (Heel to Toe)', 'Full Body', 'Bodyweight', 'dur', ['ankle', 'hip'], 'lower', false, 'One foot directly in front of the other, heel touching toes. Hold, then switch which foot is in front next set.'],
  ['Heel to Toe Walk', 'Full Body', 'Bodyweight', 'reps', ['ankle', 'hip'], 'lower', false, 'Walk in a straight line, heel touching toes each step, eyes ahead. Count the steps.'],
  ['Single Leg Balance Reach', 'Full Body', 'Bodyweight', 'bw', ['ankle', 'knee', 'hip'], 'lower', true, 'Balance on one leg and reach the other foot forward, out to the side and behind, tapping lightly. Count the taps. Each side.'],
  ['Single Leg Calf Raise Hold', 'Calves', 'Bodyweight', 'dur', ['ankle'], 'lower', true, 'On one foot, rise onto the ball of the foot and hold at the top, ankle straight. Don\'t roll out. Each side.'],
  ['Bird Dog Hold', 'Core', 'Bodyweight', 'dur', ['lowerBack', 'hip', 'shoulder'], 'core', true, 'On hands and knees, reach the opposite arm and leg long and hold, hips level. Each side.'],
  // ---- balance: equipment ----
  ['Single Leg Balance (Foam Pad)', 'Full Body', 'Other', 'dur', ['ankle', 'knee', 'hip'], 'lower', true, 'Stand on one foot on a balance pad, knee soft. Keep the pad still. Each side.'],
  ['Single Leg Balance (BOSU)', 'Full Body', 'Other', 'dur', ['ankle', 'knee', 'hip'], 'lower', true, 'Stand on one foot on the dome of a BOSU, knee soft, hips level. Each side.'],
  ['BOSU Squat Hold', 'Full Body', 'Other', 'dur', ['knee', 'hip', 'ankle'], 'lower', false, 'Stand on the dome of a BOSU (or the flat side for harder), sit to a half squat and hold steady.'],
  ['Balance Board Hold', 'Full Body', 'Other', 'dur', ['ankle', 'knee', 'hip'], 'lower', false, 'Stand on a wobble or rocker board, knees soft. Keep the edges off the floor.'],
  ['Suitcase Single Leg Balance (Dumbbell)', 'Full Body', 'Dumbbell', 'dur', ['ankle', 'knee', 'hip'], 'lower', true, 'Dumbbell in one hand, stand on the opposite leg. Stay tall without leaning toward the weight. Each side.'],
  ['Single Leg Pallof Hold (Cable)', 'Core', 'Cable', 'dur', ['hip', 'lowerBack', 'ankle'], 'core', true, 'Stand side-on to the cable on one leg, handle pressed out at chest height. Resist the pull without turning. Each side.'],
];
JOINT_ISO_RAW.forEach(([name, bodyPart, category, type, movers, region, uni, cue]) => {
  const id = 'b_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  if (LIB[id]) return; // never shadow an existing built-in
  LIB_RAW.push([name, bodyPart, category, type]);
  LIB[id] = { id, name, bodyPart, category, type, builtin: true, notes: cue };
  EX_META[id] = { pattern: 'iso', region, compound: false, movers: movers.slice() };
  if (uni) EX_META[id].unilateral = true;
});
