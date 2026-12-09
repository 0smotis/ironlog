/* ---------- exercise meta: movement pattern, region, load, joints doing the work, progression chain ---------- */
// exMeta(id) merges, field by field: defaults derived from the exercise's bodyPart / category / name,
// then a custom exercise's own `meta`, then the explicit tables (MOB_META for mobility drills, EX_META). The chain comes from CHAINS.
const JOINT_AREAS = ['neck', 'shoulder', 'elbow', 'wrist', 'upperBack', 'lowerBack', 'hip', 'knee', 'ankle'];
const MOVE_PATTERNS = ['squat', 'hinge', 'lunge', 'hpush', 'vpush', 'hpull', 'vpull', 'elbowFlex', 'elbowExt', 'kneeFlex', 'kneeExt', 'calf', 'core', 'carry', 'iso', 'power', 'cardio', 'mobility'];
const MOB_TARGETS = ['ankles', 'calves', 'hips', 'hipFlexors', 'adductors', 'hamstrings', 'glutes', 'lumbar', 'tspine', 'lats', 'pecs', 'shoulders', 'wrists', 'neck'];
const PATTERN_MOVERS = {
  squat: ['knee', 'hip', 'ankle'], hinge: ['hip', 'lowerBack'], lunge: ['knee', 'hip', 'ankle'],
  hpush: ['shoulder', 'elbow', 'wrist'], vpush: ['shoulder', 'elbow', 'wrist'], hpull: ['shoulder', 'elbow', 'upperBack'], vpull: ['shoulder', 'elbow', 'upperBack'],
  elbowFlex: ['elbow'], elbowExt: ['elbow'], kneeFlex: ['knee'], kneeExt: ['knee'], calf: ['ankle'], core: ['lowerBack'],
  carry: ['wrist', 'shoulder', 'hip'], power: ['hip', 'knee', 'ankle', 'shoulder'], cardio: [], mobility: [],
};
const COMPOUND_PATTERNS = ['squat', 'hinge', 'lunge', 'hpush', 'vpush', 'hpull', 'vpull', 'carry', 'power'];
const BP_REGION = { Chest: 'upper', Back: 'upper', Shoulders: 'upper', Biceps: 'upper', Triceps: 'upper', Forearms: 'upper', Quads: 'lower', Hamstrings: 'lower', Glutes: 'lower', Calves: 'lower', Core: 'core', Skills: 'full', 'Full Body': 'full', Cardio: 'full', Mobility: 'full' };
const BP_PATTERN = { Chest: 'hpush', Back: 'hpull', Shoulders: 'vpush', Biceps: 'elbowFlex', Triceps: 'elbowExt', Forearms: 'iso', Quads: 'squat', Hamstrings: 'hinge', Glutes: 'hinge', Calves: 'calf', Core: 'core', Skills: 'iso', 'Full Body': 'power', Cardio: 'cardio', Mobility: 'mobility' };
const BP_ISO_MOVERS = { Chest: ['shoulder'], Back: ['upperBack', 'shoulder'], Shoulders: ['shoulder'], Forearms: ['wrist', 'elbow'], Glutes: ['hip'], Quads: ['knee'], Hamstrings: ['knee', 'hip'], Calves: ['ankle'], Skills: ['shoulder', 'elbow', 'wrist'] };
const PATTERN_REGION = { squat: 'lower', hinge: 'lower', lunge: 'lower', kneeFlex: 'lower', kneeExt: 'lower', calf: 'lower', hpush: 'upper', vpush: 'upper', hpull: 'upper', vpull: 'upper', elbowFlex: 'upper', elbowExt: 'upper', core: 'core', carry: 'full', power: 'full', cardio: 'full', mobility: 'full' };
const CAT_LOAD = { Barbell: 'barbell', Dumbbell: 'dumbbell', Machine: 'machine', Cable: 'cable', Kettlebell: 'kettlebell', Band: 'band', Bodyweight: 'bodyweight', Rings: 'bodyweight', Parallettes: 'bodyweight', Cardio: 'none', Other: 'none' };
// name → pattern, first match wins (lower-case name)
const EX_PATTERN_RULES = [
  [/stretch|foam roll|child.s pose|forward fold|cat cow|arm circles|leg swings|torso twists|elephant walk|hip airplane|world.s greatest/, 'mobility'],
  [/^(running|treadmill|treadmill incline walk|cycling|stationary bike|rowing machine|elliptical|stair climber|stair climbing|jump rope|walking|swimming|assault bike|skierg|hiking|sprint|hill sprint|high knees|jumping jack|star jump|shadow boxing|seal jack|fast feet|lateral shuffle|plank jack|battle ropes)$/, 'cardio'],
  [/leg curl|nordic|glute ham|hamstring curl|hamstring walkout/, 'kneeFlex'],
  [/leg extension|sissy squat|patrick step|step.?down/, 'kneeExt'],
  [/calf|tibialis|donkey calf/, 'calf'],
  [/wrist curl|wrist extension|dead hang|active hang|german hang/, 'iso'],
  [/farmer|carry|sled|crawl|duck walk|crab walk/, 'carry'],
  [/clean|snatch|jerk|thruster|swing|burpee|box jump|broad jump|tuck jump|split jump|jump squat|jumping lunge|skater hop|sprawl|squat thrust|kip up/, 'power'],
  [/muscle.?up|pull.?up|chin.?up|pulldown|rope climb|vertical pull|scapular pull|ice cream maker|hefesto/, 'vpull'],
  [/front lever|back lever|\brow\b|horizontal pull|face pull|rear delt|pull apart|reverse snow angel|prone [yt] raise/, 'hpull'],
  [/handstand push|pike push|overhead press|shoulder press|push press|arnold|landmine press|wall walk|handstand press|90.degree push/, 'vpush'],
  [/handstand|crow pose|frog stand/, 'vpush'],
  [/planche|push.?up|bench press|chest press|dip|fly|crossover|pec deck|incline press|decline .*press|jm press|floor press/, 'hpush'],
  [/glute kickback|cable kickback|donkey kick|banded kickback|fire hydrant|clamshell|abduction|adduction|side.lying (hip|leg)|lateral walk|monster walk/, 'iso'],
  [/skullcrusher|pushdown|kickback|triceps|tricep/, 'elbowExt'],
  [/curl/, 'elbowFlex'],
  [/lateral raise|front raise|upright row|shrug|y raise|t raise/, 'iso'],
  [/deadlift|rdl|good morning|hip thrust|glute bridge|hip bridge|frog pump|back extension|hyperextension|pull.through|rack pull|reverse hyper/, 'hinge'],
  [/lunge|split squat|step up|bulgarian|cossack|curtsy|skater squat|shrimp/, 'lunge'],
  [/squat|leg press|hack|pistol|wall sit/, 'squat'],
  [/plank|hollow|l.sit|v.sit|v up|dragon flag|crunch|sit up|leg raise|knee raise|knee tuck|toes to bar|knees to elbows|ab wheel|rollout|fallout|twist|wiper|pallof|dead bug|bird dog|mountain climber|flutter|scissor|bridge|superman|arch hold|side bend|woodchop|heel tap|toe touch|inchworm|human flag|half burpee/, 'core'],
];
// single-joint work even when the pattern is a compound one (flyes, raises, pull-aparts)
const ISOLATION_RE = /\bfly\b|crossover|pec deck|raise|pull apart|face pull|straight arm pulldown|snow angel/;
const UNILATERAL_RE = /single|one arm|one leg|one-arm|one-leg|split squat|lunge|step up|step down|pistol|bulgarian|archer|shrimp|skater|cossack|curtsy|patrick step|concentration|kickback|typewriter|uneven squat|half one leg/;

// Explicit entries: compound lifts and chain members where the derived default is wrong or too vague.
// Only the fields that differ need to be given.
const EX_META = {
  // barbell / dumbbell main lifts
  'b_squat-barbell': { pattern: 'squat', compound: true }, 'b_front-squat-barbell': { pattern: 'squat', compound: true }, 'b_box-squat': { pattern: 'squat', compound: true }, 'b_pause-squat': { pattern: 'squat', compound: true },
  'b_deadlift-barbell': { pattern: 'hinge', region: 'lower', movers: ['hip', 'lowerBack', 'knee'] }, 'b_sumo-deadlift-barbell': { pattern: 'hinge', region: 'lower', movers: ['hip', 'lowerBack', 'knee'] }, 'b_trap-bar-deadlift': { pattern: 'hinge', region: 'lower', movers: ['hip', 'knee', 'lowerBack'] }, 'b_rack-pull': { pattern: 'hinge', region: 'lower' },
  'b_romanian-deadlift-barbell': { pattern: 'hinge' }, 'b_romanian-deadlift-dumbbell': { pattern: 'hinge' }, 'b_stiff-leg-deadlift': { pattern: 'hinge' }, 'b_good-morning-barbell': { pattern: 'hinge' }, 'b_hip-thrust-barbell': { pattern: 'hinge', movers: ['hip'] },
  'b_bench-press-barbell': { pattern: 'hpush' }, 'b_bench-press-dumbbell': { pattern: 'hpush' }, 'b_incline-bench-press-barbell': { pattern: 'hpush' }, 'b_incline-bench-press-dumbbell': { pattern: 'hpush' }, 'b_decline-bench-press-barbell': { pattern: 'hpush' }, 'b_close-grip-bench-press': { pattern: 'hpush', compound: true, region: 'upper' },
  'b_overhead-press-barbell': { pattern: 'vpush' }, 'b_overhead-press-dumbbell': { pattern: 'vpush' }, 'b_push-press': { pattern: 'vpush', movers: ['shoulder', 'elbow', 'wrist', 'knee', 'hip'] }, 'b_landmine-press': { pattern: 'vpush' },
  'b_bent-over-row-barbell': { pattern: 'hpull', movers: ['shoulder', 'elbow', 'upperBack', 'lowerBack'] }, 'b_pendlay-row': { pattern: 'hpull', movers: ['shoulder', 'elbow', 'upperBack', 'lowerBack'] }, 'b_t-bar-row': { pattern: 'hpull' }, 'b_meadows-row': { pattern: 'hpull', unilateral: true },
  'b_pull-up': { pattern: 'vpull' }, 'b_chin-up': { pattern: 'vpull' }, 'b_weighted-pull-up': { pattern: 'vpull' }, 'b_weighted-chin-up': { pattern: 'vpull' }, 'b_lat-pulldown-cable': { pattern: 'vpull' },
  'b_dip-chest': { pattern: 'hpush', movers: ['shoulder', 'elbow'] }, 'b_dip-triceps': { pattern: 'hpush', region: 'upper', movers: ['shoulder', 'elbow'] }, 'b_dip': { pattern: 'hpush', region: 'upper', movers: ['shoulder', 'elbow'] }, 'b_weighted-dip': { pattern: 'hpush', movers: ['shoulder', 'elbow'] },
  'b_power-clean': { pattern: 'power' }, 'b_clean-and-jerk': { pattern: 'power', movers: ['hip', 'knee', 'ankle', 'shoulder', 'wrist'] }, 'b_snatch': { pattern: 'power', movers: ['hip', 'knee', 'ankle', 'shoulder', 'wrist'] }, 'b_thruster': { pattern: 'power' }, 'b_kettlebell-swing': { pattern: 'hinge', movers: ['hip', 'lowerBack'] }, 'b_turkish-get-up': { pattern: 'carry', movers: ['shoulder', 'hip', 'wrist'] },
  'b_leg-press': { pattern: 'squat', compound: true }, 'b_hack-squat-machine': { pattern: 'squat', compound: true }, 'b_goblet-squat': { pattern: 'squat' }, 'b_belt-squat': { pattern: 'squat' },
  'b_inverted-row': { pattern: 'hpull' }, 'b_back-extension': { pattern: 'hinge', compound: false },
  'b_upright-row-barbell': { pattern: 'iso', movers: ['shoulder'] }, 'b_scapular-push-up': { pattern: 'hpush', compound: false, movers: ['shoulder', 'upperBack'] },
  'b_side-plank-hip-dip': { pattern: 'core' }, 'b_plank-to-push-up': { pattern: 'core', movers: ['lowerBack', 'shoulder', 'wrist'] },
  // the elbow is the working joint here, not the shoulder
  'b_bodyweight-skullcrusher': { pattern: 'elbowExt' }, 'b_sphinx-push-up': { pattern: 'elbowExt' }, 'b_bodyweight-bicep-curl-rings': { pattern: 'elbowFlex' },
  // push chain
  'b_wall-push-up': { pattern: 'hpush' }, 'b_incline-push-up': { pattern: 'hpush' }, 'b_knee-push-up': { pattern: 'hpush' }, 'b_push-up': { pattern: 'hpush' }, 'b_diamond-push-up': { pattern: 'hpush' }, 'b_archer-push-up': { pattern: 'hpush', unilateral: true }, 'b_one-arm-push-up': { pattern: 'hpush', unilateral: true },
  // pull and row chains
  'b_vertical-pull': { pattern: 'vpull' }, 'b_scapular-pull-up': { pattern: 'vpull', compound: false, movers: ['shoulder', 'upperBack'] }, 'b_band-assisted-pull-up': { pattern: 'vpull' }, 'b_negative-pull-up': { pattern: 'vpull' }, 'b_chest-to-bar-pull-up': { pattern: 'vpull' }, 'b_archer-pull-up': { pattern: 'vpull', unilateral: true }, 'b_one-arm-pull-up-negative': { pattern: 'vpull', unilateral: true }, 'b_one-arm-pull-up': { pattern: 'vpull', unilateral: true },
  'b_horizontal-pull': { pattern: 'hpull' }, 'b_feet-elevated-inverted-row': { pattern: 'hpull' }, 'b_tuck-front-lever-row': { pattern: 'hpull' }, 'b_front-lever-row': { pattern: 'hpull' },
  // dip chain
  'b_bench-dip': { pattern: 'hpush', movers: ['shoulder', 'elbow'] }, 'b_assisted-dip': { pattern: 'hpush', movers: ['shoulder', 'elbow'] }, 'b_straight-bar-dip': { pattern: 'hpush', movers: ['shoulder', 'elbow', 'wrist'] }, 'b_ring-dip': { pattern: 'hpush', movers: ['shoulder', 'elbow'] }, 'b_bulgarian-ring-dip': { pattern: 'hpush', movers: ['shoulder', 'elbow'] }, 'b_korean-dip': { pattern: 'hpush', movers: ['shoulder', 'elbow'] },
  // squat chain
  'b_assisted-squat': { pattern: 'squat' }, 'b_bodyweight-squat': { pattern: 'squat' }, 'b_close-squat': { pattern: 'squat' }, 'b_uneven-squat': { pattern: 'squat', unilateral: true }, 'b_half-one-leg-squat': { pattern: 'squat', unilateral: true }, 'b_assisted-pistol-squat': { pattern: 'squat', unilateral: true }, 'b_box-pistol-squat': { pattern: 'squat', unilateral: true }, 'b_pistol-squat': { pattern: 'squat', unilateral: true }, 'b_weighted-pistol-squat': { pattern: 'squat', unilateral: true },
  // leg raise → L-sit, bridge and twist chains
  'b_knee-tuck': { pattern: 'core', movers: ['hip', 'lowerBack'] }, 'b_flat-knee-raise': { pattern: 'core', movers: ['hip', 'lowerBack'] }, 'b_lying-leg-raise': { pattern: 'core', movers: ['hip', 'lowerBack'] }, 'b_hanging-knee-raise': { pattern: 'core', movers: ['hip', 'shoulder'] }, 'b_hanging-leg-raise': { pattern: 'core', movers: ['hip', 'shoulder'] },
  'b_tuck-l-sit': { pattern: 'core', movers: ['hip', 'shoulder', 'wrist'] }, 'b_one-leg-l-sit': { pattern: 'core', movers: ['hip', 'shoulder', 'wrist'] }, 'b_l-sit': { pattern: 'core', movers: ['hip', 'shoulder', 'wrist'] },
  'b_short-bridge': { pattern: 'core', movers: ['hip', 'lowerBack'] }, 'b_straight-bridge': { pattern: 'core', movers: ['hip', 'shoulder', 'lowerBack'] }, 'b_angled-bridge': { pattern: 'core', movers: ['hip', 'lowerBack', 'shoulder'] }, 'b_head-bridge': { pattern: 'core', movers: ['neck', 'lowerBack', 'hip'] }, 'b_back-bridge': { pattern: 'core', movers: ['lowerBack', 'shoulder', 'wrist'] }, 'b_wheel-pose-full-bridge': { pattern: 'core', movers: ['lowerBack', 'shoulder', 'wrist'] },
  'b_seated-twist': { pattern: 'core' }, 'b_lying-twist': { pattern: 'core' }, 'b_straight-leg-twist': { pattern: 'core' }, 'b_full-twist': { pattern: 'core' },
  // handstand push-up chain
  'b_pike-push-up': { pattern: 'vpush' }, 'b_elevated-pike-push-up': { pattern: 'vpush' }, 'b_wall-handstand-push-up': { pattern: 'vpush' }, 'b_deficit-handstand-push-up': { pattern: 'vpush' }, 'b_freestanding-handstand-push-up': { pattern: 'vpush' }, 'b_handstand-push-up': { pattern: 'vpush' },
  // static chains
  'b_planche-lean': { pattern: 'hpush', compound: true, movers: ['shoulder', 'wrist', 'elbow'] }, 'b_tuck-planche': { pattern: 'hpush', compound: true, movers: ['shoulder', 'wrist', 'elbow'] }, 'b_advanced-tuck-planche': { pattern: 'hpush', compound: true, movers: ['shoulder', 'wrist', 'elbow'] }, 'b_straddle-planche': { pattern: 'hpush', compound: true, movers: ['shoulder', 'wrist', 'elbow'] }, 'b_full-planche': { pattern: 'hpush', compound: true, movers: ['shoulder', 'wrist', 'elbow'] },
  'b_tuck-front-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow', 'upperBack'] }, 'b_advanced-tuck-front-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow', 'upperBack'] }, 'b_one-leg-front-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow', 'upperBack'] }, 'b_straddle-front-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow', 'upperBack'] }, 'b_full-front-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow', 'upperBack'] },
  'b_german-hang': { pattern: 'mobility', region: 'upper', movers: ['shoulder', 'elbow'] }, 'b_tuck-back-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow'] }, 'b_advanced-tuck-back-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow'] }, 'b_straddle-back-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow'] }, 'b_full-back-lever': { pattern: 'hpull', compound: true, movers: ['shoulder', 'elbow'] },
  // ATG / Knee Ability Zero
  'b_tibialis-raise': { pattern: 'calf', movers: ['ankle'] }, 'b_fhl-calf-raise': { pattern: 'calf' }, 'b_kot-calf-raise': { pattern: 'calf', movers: ['knee', 'ankle'] }, 'b_patrick-step': { pattern: 'kneeExt', movers: ['knee', 'ankle'], unilateral: true }, 'b_atg-split-squat': { pattern: 'lunge', unilateral: true, movers: ['knee', 'hip', 'ankle'] },
  'b_elephant-walk': { pattern: 'mobility', region: 'lower', movers: ['hip', 'knee'] }, 'b_couch-stretch': { pattern: 'mobility', region: 'lower', movers: ['hip', 'knee'], unilateral: true },
};

function exPatternFromName(ex) {
  const n = String(ex.name || '').toLowerCase(), rule = EX_PATTERN_RULES.find(([re]) => re.test(n));
  return rule ? rule[1] : BP_PATTERN[ex.bodyPart] || 'iso';
}
// region, compound and movers that follow from a pattern (isolation and core work fall back to the body part)
function exPatternDefaults(ex, pattern) {
  const bodyPartLed = pattern === 'iso' || pattern === 'core';
  return {
    region: bodyPartLed ? (BP_REGION[ex.bodyPart] || 'full') : PATTERN_REGION[pattern] || BP_REGION[ex.bodyPart] || 'full',
    compound: COMPOUND_PATTERNS.includes(pattern) && ex.type !== 'dur' && !ISOLATION_RE.test(String(ex.name || '').toLowerCase()),
    movers: (pattern === 'iso' ? BP_ISO_MOVERS[ex.bodyPart] || [] : PATTERN_MOVERS[pattern] || []).slice(),
  };
}
function exMeta(id) {
  const ex = exById(id);
  const own = { ...(ex.meta && typeof ex.meta === 'object' ? ex.meta : {}), ...(MOB_META[id] || {}), ...(EX_META[id] || {}) }; // MOB_META: data/mobility-lib.js
  const pattern = MOVE_PATTERNS.includes(own.pattern) ? own.pattern : exPatternFromName(ex);
  const m = { pattern, ...exPatternDefaults(ex, pattern), load: CAT_LOAD[ex.category] || 'none' };
  if (UNILATERAL_RE.test(String(ex.name || '').toLowerCase())) m.unilateral = true;
  Object.assign(m, own, { pattern });
  const ch = chainOf(id); if (ch) m.chain = ch.slice();
  return m;
}
