// Writes tests/fixtures/v1-sample.json: a deterministic schema-v1 backup (what the page exported before schema v2).
//   node tests/fixtures/make-v1-sample.mjs
// It covers the shapes v1 data can have: weight, bodyweight, weighted-bodyweight, timed and distance sets, warm-ups,
// PR flags, a custom exercise, a daily routine, an example routine that was started, an empty workout, a workout
// that crosses midnight, weight logs that change over time, goals, and a workout still in progress.
import { writeFileSync } from 'node:fs';

let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const DAY = 86400000, T0 = Date.UTC(2026, 6, 6, 22, 0, 0); // Mon 6 Jul 2026, 18:00 New York
const id = n => 'fx' + n.toString(36).padStart(5, '0'); let nid = 1;
const set = (type, weight, reps, extra = {}) => ({ type, weight, reps, rpe: null, done: true, doneAt: 0, pr: [], ...extra });

const templates = {
  t_push: { id: 't_push', name: 'Push A', folder: 'PPL', createdAt: T0 - 30 * DAY, updatedAt: T0 - 30 * DAY, exercises: [
    { exId: 'b_bench-press-barbell', notes: '', restSec: 150, ss: 0, sets: [{ type: 'W', weight: 95, reps: 8 }, { type: 'N', weight: 155, reps: 6 }, { type: 'N', weight: 155, reps: 6 }, { type: 'N', weight: 155, reps: 6 }] },
    { exId: 'b_overhead-press-dumbbell', notes: '', restSec: 90, ss: 0, sets: [{ type: 'N', weight: 40, reps: 10 }, { type: 'N', weight: 40, reps: 10 }, { type: 'N', weight: 40, reps: 10 }] },
    { exId: 'b_lateral-raise-dumbbell', notes: '', restSec: 60, ss: 1, sets: [{ type: 'N', weight: 15, reps: 15 }, { type: 'N', weight: 15, reps: 15 }] },
    { exId: 'b_triceps-rope-pushdown', notes: '', restSec: 60, ss: 1, sets: [{ type: 'N', weight: 40, reps: 12 }, { type: 'N', weight: 40, reps: 12 }] } ] },
  t_pull: { id: 't_pull', name: 'Calisthenics Pull', folder: 'PPL', createdAt: T0 - 30 * DAY, updatedAt: T0 - 20 * DAY, exercises: [
    { exId: 'b_pull-up', notes: '', restSec: 150, ss: 0, sets: [{ type: 'N', weight: 0, reps: 8 }, { type: 'N', weight: 0, reps: 8 }, { type: 'N', weight: 0, reps: 8 }] },
    { exId: 'b_weighted-dip', notes: '', restSec: 120, ss: 0, sets: [{ type: 'N', weight: 25, reps: 8 }, { type: 'N', weight: 25, reps: 8 }] },
    { exId: 'b_inverted-row', notes: '', restSec: 90, ss: 0, sets: [{ type: 'N', weight: null, reps: 12 }, { type: 'N', weight: null, reps: 12 }] },
    { exId: 'b_l-sit', notes: '', restSec: 60, ss: 0, sets: [{ type: 'N', weight: null, reps: 20 }, { type: 'N', weight: null, reps: 20 }] } ] },
  t_legs: { id: 't_legs', name: 'Legs', folder: '', createdAt: T0 - 30 * DAY, updatedAt: T0 - 30 * DAY, lastUsed: 0, exercises: [
    { exId: 'b_squat-barbell', notes: 'belt on top set', restSec: 180, ss: 0, sets: [{ type: 'W', weight: 135, reps: 5 }, { type: 'N', weight: 225, reps: 5 }, { type: 'N', weight: 225, reps: 5 }, { type: 'N', weight: 225, reps: 5 }] },
    { exId: 'b_romanian-deadlift-barbell', notes: '', restSec: 120, ss: 0, sets: [{ type: 'N', weight: 185, reps: 8 }, { type: 'N', weight: 185, reps: 8 }] },
    { exId: 'c_fx-sled', notes: '', restSec: 90, ss: 0, sets: [{ type: 'N', weight: 90, reps: 10 }, { type: 'N', weight: 90, reps: 10 }] },
    { exId: 'b_running', notes: '', restSec: 0, ss: 0, sets: [{ type: 'N', weight: 1.5, reps: 720 }] } ] },
  t_daily: { id: 't_daily', name: 'Morning mobility', folder: '', daily: true, remindAt: '07:30', createdAt: T0 - 30 * DAY, updatedAt: T0 - 30 * DAY, exercises: [
    { exId: 'b_couch-stretch', notes: 'Per side.', restSec: 10, ss: 0, sets: [{ type: 'N', weight: 0, reps: 60 }, { type: 'N', weight: 0, reps: 60 }] },
    { exId: 'b_tibialis-raise', notes: '', restSec: 15, ss: 0, sets: [{ type: 'N', weight: 0, reps: 20 }] } ] },
};
const exercises = { 'c_fx-sled': { id: 'c_fx-sled', name: 'Sled Drag (Backward)', bodyPart: 'Quads', category: 'Other', type: 'wr', notes: '', custom: true, createdAt: T0 - 30 * DAY } };

const workouts = {}; const best = {};
function log(tmpl, start, opts = {}) {
  const w = { id: id(nid++), name: tmpl ? tmpl.name : 'Workout', templateId: tmpl ? tmpl.id : null, daily: !!(tmpl && tmpl.daily), start, end: 0, notes: '', exercises: [] };
  let t = start + 60000;
  (tmpl ? tmpl.exercises : []).forEach((x, xi) => {
    if (opts.skipLast && xi === tmpl.exercises.length - 1) return;
    const sets = x.sets.map((s, j) => {
      if (opts.partial && j === x.sets.length - 1 && x.sets.length > 1) return null; // ran short: last set not logged
      const bump = s.type === 'W' ? 0 : Math.floor(opts.week / 3) * (x.exId.startsWith('b_squat') || x.exId.startsWith('b_romanian') ? 10 : 5);
      const weight = s.weight == null ? null : x.exId === 'b_running' ? s.weight : s.weight + (s.weight ? bump : 0);
      const reps = s.reps + (x.exId === 'b_pull-up' ? Math.floor(rnd() * 3) - 1 : 0);
      t += (x.restSec + 40) * 1000;
      const out = set(s.type, weight, reps, { doneAt: t, rpe: s.type === 'N' && rnd() < 0.4 ? 7 + Math.round(rnd() * 4) / 2 : null });
      const key = x.exId; if (s.type !== 'W' && (weight || 0) * reps > (best[key] || 0)) { if (best[key]) out.pr = ['1rm']; best[key] = (weight || 0) * reps; }
      return out;
    }).filter(Boolean);
    if (sets.length) w.exercises.push({ exId: x.exId, notes: x.notes, restSec: x.restSec, ss: x.ss, sets });
  });
  w.end = Math.max(t + 120000, start + (opts.minutes || 5) * 60000);
  const nsets = w.exercises.reduce((a, x) => a + x.sets.length, 0), prs = w.exercises.reduce((a, x) => a + x.sets.filter(s => s.pr.length).length, 0);
  w.xp = 50 + nsets * 5 + prs * 50 + Math.round((w.end - start) / 60000) * 2; w.xpBonus = 0;
  if (opts.bonus) { w.xpBonus = opts.bonus; w.xp += opts.bonus; }
  workouts[w.id] = w; return w;
}
for (let week = 0; week < 16; week++) {
  const base = T0 + week * 7 * DAY;
  log(templates.t_push, base, { week, partial: week % 5 === 4 });
  log(templates.t_pull, base + 2 * DAY + 3600000, { week });
  if (week % 4 !== 3) log(templates.t_legs, base + 4 * DAY, { week, skipLast: week % 3 === 0, bonus: week > 0 ? 100 : 0 });
  for (let d = 0; d < 7; d++) if (rnd() < 0.5) log(templates.t_daily, base + d * DAY - 11 * 3600000, { week, minutes: 4 });
}
log(null, T0 + 3 * DAY, { minutes: 2 });                     // empty workout, finished anyway
const late = log(templates.t_push, T0 + 9 * DAY + 5 * 3600000 + 1800000, { week: 1 }); // 23:30 local, ends after midnight
late.name = 'Late push';
const example = log({ id: 'ex_full-body', name: 'Full Body', exercises: [{ exId: 'b_squat-barbell', notes: '', restSec: 150, ss: 0, sets: [{ type: 'N', weight: 155, reps: 8 }] }, { exId: 'b_plank', notes: '', restSec: 45, ss: 0, sets: [{ type: 'N', weight: 0, reps: 60 }] }] }, T0 + 5 * DAY, { week: 0 });
example.templateId = 'ex_full-body';

const entries = []; for (let k = 0; k <= 16; k++) entries.push({ id: 'm' + k, type: 'weight', value: +(182 - k * 0.6 + (k % 3) * 0.3).toFixed(2), date: T0 - DAY + k * 7 * DAY + 12 * 3600000 - 22 * 3600000 });
entries.push({ id: 'm_bf', type: 'bodyfat', value: 17.5, date: T0 });
entries.push({ id: 'm_waist', type: 'waist', value: 33, date: T0 });

const active = { id: 'fx_active', name: 'Push A', templateId: 't_push', daily: false, start: T0 + 16 * 7 * DAY, end: null, notes: '', updatedAt: T0 + 16 * 7 * DAY + 600000,
  exercises: templates.t_push.exercises.map(x => ({ exId: x.exId, notes: '', restSec: x.restSec, ss: x.ss, sets: x.sets.map((s, j) => ({ type: s.type, weight: s.weight, reps: s.reps, rpe: null, done: j < 2, pr: [], ...(j < 2 ? { doneAt: T0 + 16 * 7 * DAY + (j + 1) * 120000 } : {}) })) })) };

const settings = { units: 'lbs', restDefault: 120, autoRest: true, sound: true, vibrate: true, weekStart: 1, weeklyTarget: 3, showRPE: true, accent: 'ember', theme: 'dark', bodyWeight: 175, barWeight: 45, plates: [45, 25, 10, 5, 2.5],
  xp: { set: 6, workout: 50, pr: 50, volumePer1k: 10, streakWeek: 100, goal: 200, rep: 1, minute: 2, streakStep: 25, perFig: 250 }, name: 'Noah', prevAutofill: true, keepAwake: true, tapClears: true, workoutNotif: true, dailyNotif: true,
  restSound: 'gong', soundVolume: 0.7, countdownTicks: true, setSound: true, celebrateSounds: true, vibePattern: 'heartbeat', alarmStream: false, lockDetails: true, holdLeadIn: 5, pinBanner: true, myVideos: { 'b_pull-up': 'https://example.com/pullup' } };
const goals = {
  g1: { id: 'g1', type: 'e1rm', exId: 'b_bench-press-barbell', target: 225, deadline: null, note: '', done: false, createdAt: T0 },
  g2: { id: 'g2', type: 'bodyweight', target: 172, start: 182, deadline: null, note: '', done: false, createdAt: T0 },
  g3: { id: 'g3', type: 'workouts', target: 20, deadline: null, note: '', done: true, doneAt: T0 + 50 * DAY, createdAt: T0 },
};
const profile = { achievements: { first: T0, w10: T0 + 20 * DAY }, folders: ['PPL'], figs: { owned: { iv_acetaminophen: { t: T0, n: 1 } }, opened: 1 }, hiddenEx: ['ex_push-a'] };
const data = { settings, exercises, templates, workouts, measurements: { entries }, goals, profile, active };
writeFileSync(new URL('./v1-sample.json', import.meta.url), JSON.stringify({ app: 'IronLog', version: 1, exported: '2026-11-01T12:00:00.000Z', data }, null, 1) + '\n');
console.log('v1-sample.json:', Object.keys(workouts).length, 'workouts');
