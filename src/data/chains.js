/* ---------- calisthenics progression chains ---------- */
// Easiest step first. repMin/repMax is the working range on each step (seconds for timed chains); the engine
// (Phase 5) moves to the next step once the top of the range is reached and back a step when a lift is too hard.
// Chains with timed steps mixed into rep steps (leg raise → L-sit, bridges) use each step's own exercise type.
const CHAINS = {
  push: { name: 'Push-up', repMin: 8, repMax: 15, steps: ['b_wall-push-up', 'b_incline-push-up', 'b_knee-push-up', 'b_push-up', 'b_diamond-push-up', 'b_archer-push-up', 'b_one-arm-push-up'] },
  pull: { name: 'Pull-up', repMin: 4, repMax: 10, steps: ['b_vertical-pull', 'b_scapular-pull-up', 'b_band-assisted-pull-up', 'b_negative-pull-up', 'b_pull-up', 'b_chest-to-bar-pull-up', 'b_archer-pull-up', 'b_one-arm-pull-up-negative', 'b_one-arm-pull-up'] },
  row: { name: 'Row', repMin: 8, repMax: 15, steps: ['b_horizontal-pull', 'b_inverted-row', 'b_feet-elevated-inverted-row', 'b_tuck-front-lever-row', 'b_front-lever-row'] },
  dip: { name: 'Dip', repMin: 5, repMax: 12, steps: ['b_bench-dip', 'b_assisted-dip', 'b_dip-chest', 'b_straight-bar-dip', 'b_ring-dip', 'b_bulgarian-ring-dip'] },
  squat: { name: 'Squat to pistol', repMin: 6, repMax: 15, steps: ['b_assisted-squat', 'b_bodyweight-squat', 'b_close-squat', 'b_uneven-squat', 'b_half-one-leg-squat', 'b_assisted-pistol-squat', 'b_box-pistol-squat', 'b_pistol-squat', 'b_weighted-pistol-squat'] },
  legRaise: { name: 'Leg raise to L-sit', repMin: 8, repMax: 15, steps: ['b_knee-tuck', 'b_flat-knee-raise', 'b_lying-leg-raise', 'b_hanging-knee-raise', 'b_hanging-leg-raise', 'b_tuck-l-sit', 'b_one-leg-l-sit', 'b_l-sit'] },
  bridge: { name: 'Bridge', repMin: 8, repMax: 15, steps: ['b_short-bridge', 'b_straight-bridge', 'b_angled-bridge', 'b_head-bridge', 'b_back-bridge', 'b_wheel-pose-full-bridge'] },
  twist: { name: 'Twist', repMin: 10, repMax: 20, steps: ['b_seated-twist', 'b_lying-twist', 'b_straight-leg-twist', 'b_full-twist'] },
  hspu: { name: 'Handstand push-up', repMin: 3, repMax: 8, steps: ['b_pike-push-up', 'b_elevated-pike-push-up', 'b_wall-handstand-push-up', 'b_deficit-handstand-push-up', 'b_freestanding-handstand-push-up'] },
  planche: { name: 'Planche', repMin: 10, repMax: 20, timed: true, steps: ['b_planche-lean', 'b_tuck-planche', 'b_advanced-tuck-planche', 'b_straddle-planche', 'b_full-planche'] },
  frontLever: { name: 'Front lever', repMin: 10, repMax: 20, timed: true, steps: ['b_tuck-front-lever', 'b_advanced-tuck-front-lever', 'b_one-leg-front-lever', 'b_straddle-front-lever', 'b_full-front-lever'] },
  backLever: { name: 'Back lever', repMin: 10, repMax: 20, timed: true, steps: ['b_german-hang', 'b_tuck-back-lever', 'b_advanced-tuck-back-lever', 'b_straddle-back-lever', 'b_full-back-lever'] },
};
// exId → [chainId, step]; an exercise sits in at most one chain
let CHAIN_INDEX = null;
function chainOf(exId) {
  if (!CHAIN_INDEX) { CHAIN_INDEX = {}; Object.entries(CHAINS).forEach(([cid, c]) => c.steps.forEach((id, i) => { if (!CHAIN_INDEX[id]) CHAIN_INDEX[id] = [cid, i]; })); }
  return CHAIN_INDEX[exId] || null;
}
