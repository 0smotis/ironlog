/* ---------- state ---------- */
const DEFAULT_SETTINGS = {
  units: 'lbs', restDefault: 90, autoRest: true, sound: true, vibrate: true, weekStart: 1, weeklyTarget: 4,
  showRPE: true, accent: 'ember', theme: 'system', bodyWeight: 170, barWeight: 45, plates: [45, 35, 25, 10, 5, 2.5],
  xp: { set: 5, workout: 50, pr: 50, volumePer1k: 10, streakWeek: 100, goal: 200, rep: 1, minute: 2, streakStep: 25, perFig: 250, mobility: 15 }, name: 'Noah', prevAutofill: true, keepAwake: true, tapClears: true, workoutNotif: true, dailyNotif: true,
  restSound: 'chime', soundVolume: 0.8, countdownTicks: true, setSound: true, celebrateSounds: true, vibePattern: 'triple', alarmStream: false, lockDetails: true, holdLeadIn: 3, pinBanner: true,
  // schema v2 (MASTER_PLAN §3.9): used from Phase 2 on; nested groups are deep-merged over saved values
  home: { pinned: 'bw', slides: ['bw', 'tonnage', 'frequency'], range: '12w', cal: 'week' },
  effortMode: 'rpe',
  autoreg: { on: true, apply: 'auto', checkin: 'smart' },
  increments: { upper: 5, lower: 5, dumbbell: 5, machine: 5 },
  mobility: { pre: 'ask', post: 'off', screen: 'standard', guided: true, sound: 'same', vibe: 'same', ticks: 'same', lead: 5, switchLead: 5, timer: 'count' },
};
// Settings groups that hold objects: saved values are merged into a fresh copy of the defaults, one level deep.
const SETTINGS_GROUPS = ['xp', 'home', 'autoreg', 'increments', 'mobility'];
function mergeSettings(saved) {
  const out = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  SETTINGS_GROUPS.forEach(g => { const v = saved && saved[g]; out[g] = { ...DEFAULT_SETTINGS[g], ...(v && typeof v === 'object' && !Array.isArray(v) ? v : {}) }; });
  out.home.slides = Array.isArray(out.home.slides) ? out.home.slides.slice() : DEFAULT_SETTINGS.home.slides.slice();
  return out;
}
function defaultProgression() { return { rev: 0, overrides: {}, fatigue: [] }; }
const S = { settings: mergeSettings({}), exercises: {}, templates: {}, workouts: {}, measurements: { entries: [] }, goals: {}, profile: { achievements: {}, folders: [] }, active: null,
  // schema v2 collections, kept in localStorage 'ironlog_ext_v1' (the v1 page never reads or overwrites that key)
  dailyGoals: {}, dailyLog: {}, mobilityRoutines: {}, programs: {}, liftStates: {}, audit: null, progression: defaultProgression(),
  exPics: {} }; // your own exercise pictures: exPics/{id} = { id, exId, src (data URL), cap?, createdAt } — kept in IndexedDB, not localStorage
const UI = { view: 'home', stack: [], params: {}, exFilter: { q: '', bp: '', cat: '' }, histMode: 'list', calMonth: null, progTab: 'overview', tmplEdit: null, picker: null, editingWorkoutId: null,
  home: { slide: 0, calCursor: null, daySheet: null }, // home: carousel slide in view, calendar week/month shown, open day sheet
  review: null }; // the open session review sheet: { wid, q, step, … } (ui/review.js)

