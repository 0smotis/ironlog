/* ---------- mobility drills and preset flows (MASTER_PLAN §3.2 mob meta, §3.5 MobilityRoutines) ---------- */
// Drills are ordinary library exercises: the ones already in the library keep their ids and only gain `mob` meta;
// the new ones are added to LIB_RAW here (body part 'Mobility'), before LIB is built.
// mob = { targets, style, sec, perSide, pre, reps?, cue }
//   sec      seconds per side (timed drills), or the time box for a reps-based drill
//   perSide  done once per side: two sets, one per side, with a side-switch cue between them
//   pre      false = a long static hold, left out before lifting for the day's prime movers (§4.3)
//   reps     reps per side for drills logged as reps (type bw / reps)
//   cue      the movement cue shown in the flow runner
const MOB_SLUG = name => 'b_' + String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
// [name or '@existing id', bodyPart, category, type, targets, style, sec, perSide, pre, cue, reps]
const MOB_DRILLS = [
  // already in the library
  ['@b_leg-swings', , , , ['hips', 'hamstrings', 'hipFlexors'], 'dynamic', 25, true, true, 'Hold a wall. Swing one leg front to back, loose and controlled; let the range grow with each swing.'],
  ['@b_arm-circles', , , , ['shoulders'], 'dynamic', 40, false, true, 'Arms straight out to the sides. Small circles growing bigger; reverse direction halfway.'],
  ['@b_cat-cow-stretch', , , , ['lumbar', 'tspine'], 'dynamic', 45, false, true, 'On hands and knees. Inhale, drop the belly and lift the chest; exhale, round up through the whole spine.'],
  ['@b_world-s-greatest-stretch', , , , ['hips', 'hipFlexors', 'tspine', 'hamstrings'], 'dynamic', 30, true, true, 'Step into a long lunge, same-side elbow toward the instep, then rotate that arm up to the ceiling. Move slowly.'],
  ['@b_torso-twists', , , , ['tspine', 'lumbar'], 'dynamic', 40, false, true, 'Feet planted, hips square. Rotate through the upper back side to side and let the arms follow.'],
  ['@b_hip-airplane', , , , ['hips', 'glutes'], 'activation', 30, true, true, 'Hinge on one leg, open the pelvis toward the ceiling, then close it back down under control. Hold a support if needed.', 5],
  ['@b_couch-stretch', , , , ['hipFlexors'], 'static', 60, true, false, 'Back knee against a wall or couch, front foot planted. Squeeze the glute, stay tall and breathe into the front of the hip.'],
  ['@b_elephant-walk', , , , ['hamstrings', 'calves'], 'dynamic', 45, false, true, 'Hands on the floor, legs nearly straight. Bend one knee at a time to walk the stretch through the hamstrings.'],
  ['@b_dead-hang', , , , ['lats', 'shoulders', 'lumbar'], 'decompress', 40, false, true, 'Full grip on the bar, feet off the floor. Let the shoulders rise and the spine lengthen; breathe slowly.'],
  ['@b_child-s-pose', , , , ['lumbar', 'lats'], 'decompress', 60, false, false, 'Knees wide, hips back to the heels, arms long in front. Breathe into the lower back.'],
  ['@b_hamstring-stretch', , , , ['hamstrings'], 'static', 45, true, false, 'Heel forward, knee soft, hinge from the hips with a long back until you feel the back of the thigh.'],
  ['@b_butterfly-stretch', , , , ['adductors', 'hips'], 'static', 60, false, false, 'Soles of the feet together, sit tall, let the knees fall; hinge forward a little to go deeper.'],
  ['@b_doorway-chest-stretch', , , , ['pecs', 'shoulders'], 'static', 45, true, false, 'Forearm on the door frame at shoulder height, step through until the chest opens. Keep the shoulder down.'],
  ['@b_standing-quad-stretch', , , , ['hipFlexors'], 'static', 40, true, false, 'Heel to glute, knees together, tuck the pelvis under slightly. Hold something for balance.'],
  ['@b_seated-forward-fold', , , , ['hamstrings', 'lumbar'], 'static', 60, false, false, 'Legs long, hinge forward from the hips and let the head relax. Breathe out to sink a little further.'],
  ['@b_wall-calf-stretch', , , , ['calves', 'ankles'], 'static', 40, true, false, 'Hands on the wall, back leg straight, heel down. Lean in until the calf stretches.'],
  ['@b_kneeling-hip-flexor-stretch', , , , ['hipFlexors'], 'static', 45, true, false, 'Half-kneeling, squeeze the back glute and shift forward a little. Stay tall; no arching.'],
  ['@b_cross-body-shoulder-stretch', , , , ['shoulders'], 'static', 40, true, false, 'Bring one arm across the chest and hug it in with the other. Keep the shoulder down, away from the ear.'],
  ['@b_band-pull-apart', , , , ['shoulders', 'tspine'], 'activation', 40, false, true, 'Arms straight, pull the band apart to the chest by squeezing the shoulder blades together. Control the return.', 15],
  ['@b_reverse-snow-angel', , , , ['shoulders', 'tspine'], 'activation', 40, false, true, 'Face down, arms by the sides. Sweep them out and overhead without touching the floor, then back.', 10],
  ['@b_cossack-squat', , , , ['adductors', 'hips', 'ankles'], 'dynamic', 45, false, true, 'Wide stance. Sit into one hip with the other leg straight and toes up, then shift across. Go as deep as is comfortable.', 8],
  ['@b_scapular-push-up', , , , ['shoulders'], 'activation', 40, false, true, 'In a plank with straight arms, let the chest sink between the shoulder blades, then push the floor away.', 12],
  ['@b_hip-bridge', , , , ['glutes', 'hips'], 'activation', 40, false, true, 'Feet flat, drive through the heels and squeeze the glutes to lift the hips. Pause at the top.', 15],
  ['@b_inchworm', , , , ['hamstrings', 'shoulders'], 'dynamic', 45, false, true, 'Fold forward, walk the hands out to a plank, then walk the feet in toward the hands with straight legs.', 6],
  // new drills
  ['Ankle Rocks (Knee to Wall)', 'Mobility', 'Bodyweight', 'dur', ['ankles', 'calves'], 'dynamic', 25, true, true, 'Front foot a hand from the wall. Drive the knee forward over the toes without the heel lifting; rock in and out.'],
  ['Deep Squat Hold', 'Mobility', 'Bodyweight', 'dur', ['ankles', 'hips', 'adductors'], 'capsule', 45, false, true, 'Sit into the bottom of a squat, heels down, chest up. Shift gently side to side. Hold a post if you need to.'],
  ['90/90 Hip Switch', 'Mobility', 'Bodyweight', 'dur', ['hips', 'glutes'], 'dynamic', 45, false, true, 'Sit with both knees bent to 90°. Rotate both knees over to the other side, using your hands only if you need them.'],
  ['90/90 Hip Hold', 'Mobility', 'Bodyweight', 'dur', ['hips', 'glutes'], 'capsule', 40, true, true, 'In the 90/90 position, sit tall and lean the chest over the front shin. Press the knee down lightly, then relax.'],
  ['Hip CARs', 'Mobility', 'Bodyweight', 'dur', ['hips'], 'capsule', 30, true, true, 'On all fours or standing, draw the biggest slow circle you can with the knee while the rest of the body stays still.'],
  ['Shoulder CARs', 'Mobility', 'Bodyweight', 'dur', ['shoulders'], 'capsule', 30, true, true, 'Make a fist and brace. Take the arm through the largest slow circle you can without the torso moving.'],
  ['Wrist Circles', 'Mobility', 'Bodyweight', 'dur', ['wrists'], 'dynamic', 30, false, true, 'Interlace the fingers and roll the wrists through full circles, both directions.'],
  ['Quadruped Wrist Rocks', 'Mobility', 'Bodyweight', 'dur', ['wrists'], 'capsule', 40, false, true, 'Hands flat, fingers forward, then turned back. Rock your weight slowly over the hands and back.'],
  ['Thread the Needle', 'Mobility', 'Bodyweight', 'dur', ['tspine', 'shoulders'], 'dynamic', 30, true, true, 'On all fours, reach one arm under and through, then open it up to the ceiling. Follow the hand with your eyes.'],
  ['Open Book Rotation', 'Mobility', 'Bodyweight', 'dur', ['tspine', 'pecs'], 'dynamic', 30, true, true, 'Lie on your side, knees stacked at 90°. Open the top arm across to the floor behind you, then close it.'],
  ['Thoracic Extension (Foam Roller)', 'Mobility', 'Other', 'dur', ['tspine'], 'capsule', 45, false, true, 'Roller across the upper back, hands behind the head. Extend back over it, then move it up an inch and repeat.'],
  ['Band Shoulder Dislocates', 'Mobility', 'Band', 'reps', ['shoulders', 'pecs'], 'dynamic', 40, false, true, 'Wide grip on a band or stick. Keep the arms straight and take it over your head and behind you, then back.', 12],
  ['Wall Slides', 'Mobility', 'Bodyweight', 'reps', ['shoulders', 'tspine'], 'activation', 40, false, true, 'Back and arms against the wall. Slide up into a Y and down into a W without losing contact.', 10],
  ['Adductor Rock Back', 'Mobility', 'Bodyweight', 'dur', ['adductors', 'hips'], 'dynamic', 25, true, true, 'On hands and knees with one leg straight out to the side. Rock the hips back toward the heel and forward again.'],
  ['Pigeon Stretch', 'Mobility', 'Bodyweight', 'dur', ['glutes', 'hips'], 'static', 60, true, false, 'Front shin across the body, back leg long. Square the hips and fold forward over the front leg.'],
  ['Figure-4 Stretch', 'Mobility', 'Bodyweight', 'dur', ['glutes'], 'static', 45, true, false, 'On your back, ankle over the opposite knee. Pull that thigh toward you until the outer hip stretches.'],
  ['Lizard Stretch', 'Mobility', 'Bodyweight', 'dur', ['hipFlexors', 'adductors'], 'static', 45, true, false, 'Long lunge with both hands inside the front foot. Sink the hips; lower to the forearms if you can.'],
  ['Hip Flexor Rock', 'Mobility', 'Bodyweight', 'dur', ['hipFlexors'], 'dynamic', 25, true, true, 'Half-kneeling. Squeeze the back glute and rock gently forward and back, a little further each time.'],
  ['Standing Hamstring Sweep', 'Mobility', 'Bodyweight', 'dur', ['hamstrings'], 'dynamic', 40, false, true, 'Heel forward, toes up. Hinge and sweep both hands down past the shin, then switch legs as you walk.'],
  ['Jefferson Curl', 'Mobility', 'Bodyweight', 'reps', ['hamstrings', 'lumbar'], 'capsule', 40, false, true, 'Chin to chest, roll down one vertebra at a time, then roll back up. Bodyweight or very light only.', 6],
  ['Puppy Pose', 'Mobility', 'Bodyweight', 'dur', ['lats', 'shoulders', 'tspine'], 'static', 60, false, false, 'Hips over the knees, walk the hands forward and let the chest sink toward the floor.'],
  ['Cobra Stretch', 'Mobility', 'Bodyweight', 'dur', ['lumbar'], 'decompress', 40, false, false, 'Face down, hands under the shoulders. Press up and let the hips and belly relax toward the floor.'],
  ['Supine Spinal Twist', 'Mobility', 'Bodyweight', 'dur', ['lumbar', 'tspine'], 'decompress', 45, true, false, 'On your back, drop both knees to one side with the arms out wide. Let gravity do the work.'],
  ['Knees-to-Chest Rock', 'Mobility', 'Bodyweight', 'dur', ['lumbar'], 'decompress', 45, false, false, 'On your back, hug both knees in and rock gently side to side to massage the lower back.'],
  ['Crocodile Breathing', 'Mobility', 'Bodyweight', 'dur', ['lumbar'], 'decompress', 90, false, false, 'Face down, forehead on your hands. Breathe slowly into the belly and lower back; make the exhale long.'],
  ['90/90 Breathing (Feet on Wall)', 'Mobility', 'Bodyweight', 'dur', ['lumbar', 'hips'], 'decompress', 90, false, false, 'On your back, feet on a wall with hips and knees at 90°. Flatten the lower back, breathe in through the nose, out slowly.'],
  ['Neck CARs', 'Mobility', 'Bodyweight', 'dur', ['neck'], 'capsule', 30, false, true, 'Slow half-circles: chin to chest, ear toward shoulder, eyes up. Stay well inside what feels comfortable.'],
  ['Upper Trap Stretch', 'Mobility', 'Bodyweight', 'dur', ['neck'], 'static', 30, true, false, 'Ear toward the shoulder, the opposite hand reaching down. Add light pressure from the other hand.'],
  ['Chin Tucks', 'Mobility', 'Bodyweight', 'reps', ['neck'], 'activation', 30, false, true, 'Sit tall and glide the chin straight back into a double chin. Hold a second, then release.', 10],
  ['Seated Thoracic Twist', 'Mobility', 'Bodyweight', 'dur', ['tspine'], 'dynamic', 20, true, true, 'Sit tall, arms crossed on the chest. Rotate from the upper back, breathing out as you turn.'],
  ['Scorpion Stretch', 'Mobility', 'Bodyweight', 'dur', ['hipFlexors', 'tspine'], 'dynamic', 25, true, true, 'Face down, arms out. Swing one foot across toward the opposite hand, hips rotating, then return.'],
  ['Downward Dog Calf Pedal', 'Mobility', 'Bodyweight', 'dur', ['calves', 'hamstrings', 'shoulders'], 'dynamic', 40, false, true, 'In downward dog, bend one knee and press the other heel down. Alternate in a slow walk.'],
  ['Wrist Flexor Stretch', 'Mobility', 'Bodyweight', 'dur', ['wrists'], 'static', 30, true, false, 'Arm straight, palm up. Gently pull the fingers back with the other hand.'],
  ['Squat to Stand', 'Mobility', 'Bodyweight', 'reps', ['hamstrings', 'hips', 'ankles'], 'dynamic', 45, false, true, 'Grab the toes, drop into a deep squat with the chest up, then straighten the legs while holding on.', 8],
  ['Banded Ankle Distraction', 'Mobility', 'Band', 'dur', ['ankles'], 'capsule', 30, true, true, 'Band low around the front of the ankle, pulling backward. Drive the knee forward over the toes and back.'],
  ['Bretzel Stretch', 'Mobility', 'Bodyweight', 'dur', ['tspine', 'hipFlexors'], 'static', 60, true, false, 'On your side, hold the top knee down and the bottom foot behind you, then rotate the chest open.'],
  ['Standing Side Reach', 'Mobility', 'Bodyweight', 'dur', ['lats'], 'dynamic', 30, false, true, 'Reach one arm up and over, lengthening the side of the body. Alternate sides with each breath.'],
];
// Joints a mobility target loads (used as the drill's movers, so pain/limitation rules can see it)
const MOB_TARGET_JOINT = { ankles: 'ankle', calves: 'ankle', hips: 'hip', hipFlexors: 'hip', adductors: 'hip', hamstrings: 'hip', glutes: 'hip', lumbar: 'lowerBack', tspine: 'upperBack', lats: 'shoulder', pecs: 'shoulder', shoulders: 'shoulder', wrists: 'wrist', neck: 'neck' };
const MOB_UPPER = ['tspine', 'lats', 'pecs', 'shoulders', 'wrists', 'neck'], MOB_LOWER = ['ankles', 'calves', 'hips', 'hipFlexors', 'adductors', 'hamstrings', 'glutes'];
const MOB_META = {};
MOB_DRILLS.forEach(([name, bodyPart, category, type, targets, style, sec, perSide, pre, cue, reps]) => {
  const existing = name[0] === '@', id = existing ? name.slice(1) : MOB_SLUG(name);
  const mob = { targets: targets.slice(), style, sec, perSide: !!perSide, pre: !!pre, cue };
  if (reps) mob.reps = reps;
  if (existing) { MOB_META[id] = { mob }; return; }
  const clash = LIB_RAW.some(r => r[0].toLowerCase() === name.toLowerCase() || MOB_SLUG(r[0]) === id);
  if (!clash) LIB_RAW.push([name, bodyPart, category, type]);
  const region = targets.every(t => MOB_UPPER.includes(t)) ? 'upper' : targets.every(t => MOB_LOWER.includes(t)) ? 'lower' : 'full';
  MOB_META[id] = { pattern: 'mobility', region, compound: false, movers: [...new Set(targets.map(t => MOB_TARGET_JOINT[t]))], mob };
  if (perSide) MOB_META[id].unilateral = true;
});

// Preset flows (MobilityRoutine with builtin: true). Steps name drills; sec is per side; reps for reps-based drills.
// estSec is filled in by mobPresets() (domain/mobility.js) from the same estimate the builder uses.
const MOB_PRESET_RAW = [
  ['mp_express_lower', 'Squat & hinge prep', 'express', 'pre', ['ankles', 'hips', 'hamstrings', 'tspine'],
    [['Ankle Rocks (Knee to Wall)', 25], ['@b_leg-swings', 25], ['@b_world-s-greatest-stretch', 25], ['@b_cat-cow-stretch', 40], ['@b_hip-bridge', 40]]],
  ['mp_express_upper', 'Push & pull prep', 'express', 'pre', ['shoulders', 'tspine', 'wrists', 'lats'],
    [['@b_arm-circles', 40], ['Band Shoulder Dislocates', 40], ['Thread the Needle', 25], ['Wrist Circles', 30], ['@b_scapular-push-up', 40]]],
  ['mp_express_desk', 'Desk decompression', 'express', 'standalone', ['tspine', 'hipFlexors', 'neck', 'lumbar'],
    [['Seated Thoracic Twist', 20], ['Chin Tucks', 30], ['Hip Flexor Rock', 25], ['@b_cat-cow-stretch', 45], ['Standing Side Reach', 40]]],
  ['mp_std_full', 'Full-body warm-up', 'standard', 'pre', ['hips', 'tspine', 'shoulders', 'ankles', 'hamstrings'],
    [['@b_arm-circles', 40], ['@b_leg-swings', 25], ['@b_cat-cow-stretch', 45], ['@b_inchworm', 45], ['@b_world-s-greatest-stretch', 30], ['Deep Squat Hold', 60], ['90/90 Hip Switch', 60], ['Thoracic Extension (Foam Roller)', 60], ['Shoulder CARs', 30], ['Hip CARs', 30]]],
  ['mp_std_hips', 'Hips & ankles', 'standard', 'pre', ['hips', 'ankles', 'adductors', 'hamstrings'],
    [['@b_leg-swings', 25], ['Ankle Rocks (Knee to Wall)', 30], ['Squat to Stand', 45], ['Adductor Rock Back', 30], ['Hip CARs', 40], ['90/90 Hip Hold', 45], ['Deep Squat Hold', 90], ['Banded Ankle Distraction', 30]]],
  ['mp_std_upper', 'Shoulders & T-spine', 'standard', 'pre', ['shoulders', 'tspine', 'lats', 'wrists'],
    [['@b_arm-circles', 45], ['Band Shoulder Dislocates', 45], ['Thread the Needle', 30], ['Open Book Rotation', 30], ['Wall Slides', 60], ['Shoulder CARs', 40], ['Thoracic Extension (Foam Roller)', 75], ['Quadruped Wrist Rocks', 45], ['@b_dead-hang', 60], ['Neck CARs', 40]]],
  ['mp_deep_full', 'Full-body recovery', 'deep', 'standalone', ['lumbar', 'hips', 'hamstrings', 'tspine', 'shoulders', 'ankles', 'wrists'],
    [['Knees-to-Chest Rock', 60], ['Cobra Stretch', 45], ['@b_child-s-pose', 75], ['Pigeon Stretch', 75], ['@b_couch-stretch', 60], ['@b_seated-forward-fold', 90], ['@b_butterfly-stretch', 75], ['Puppy Pose', 75], ['@b_doorway-chest-stretch', 60], ['Supine Spinal Twist', 60], ['@b_wall-calf-stretch', 45], ['Wrist Flexor Stretch', 30], ['Crocodile Breathing', 120]]],
  ['mp_deep_back', 'Lower back & hips', 'deep', 'standalone', ['lumbar', 'hips', 'glutes', 'hipFlexors', 'hamstrings'],
    [['Crocodile Breathing', 90], ['Knees-to-Chest Rock', 60], ['Cobra Stretch', 45], ['@b_child-s-pose', 90], ['Figure-4 Stretch', 60], ['Lizard Stretch', 60], ['Pigeon Stretch', 75], ['Supine Spinal Twist', 60], ['@b_hamstring-stretch', 60], ['Bretzel Stretch', 45], ['90/90 Breathing (Feet on Wall)', 120]]],
];
