/* ---------- daily goals: today's habits and training checklist (MASTER_PLAN §3.4) ---------- */
// dailyGoals/{id} holds the goal; dailyLog/{YYYY-MM-DD} holds that day's ticks and counts, one entry per goal.
// Editing a goal mid-day keeps the day's log (it is keyed by goal id). Kinds: check, count, bodyweight, mobility
// (minutes of mobility logged that day, from mobility sessions and warm-up / cool-down drills).
const GOAL_KINDS = { check: 'Tick it off', count: 'Count up to a target', bodyweight: 'Log body weight', mobility: 'Mobility minutes' };
const MOB_GOAL_MIN = { express: 3, standard: 10, deep: 20 };

function dailyGoalList() {
  return Object.values(S.dailyGoals || {}).filter(g => g && !g.archived)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt || 0) - (b.createdAt || 0));
}
// days: null or [] = every day; otherwise the weekdays (0 = Sunday) the goal applies to
function goalOnDay(g, k) { return !Array.isArray(g.days) || !g.days.length || g.days.includes(keyDow(k)); }
function goalsForDay(k) { return dailyGoalList().filter(g => goalOnDay(g, k)); }
function goalCheck(k, id) { const l = (S.dailyLog || {})[k]; return (l && l.checks && l.checks[id]) || null; }

// { done, value?, target?, pct?, auto? }  auto = ticked by something logged elsewhere (can't be unticked here)
function goalStatus(g, k) {
  const c = goalCheck(k, g.id) || {};
  if (g.kind === 'count') {
    const target = Math.max(1, +g.target || 1), value = Math.max(0, +c.value || 0);
    return { done: value >= target, value, target, pct: clamp(value / target, 0, 1) };
  }
  if (g.kind === 'bodyweight') {
    const day = bodyweightLogs().find(e => e.key === k);
    return { done: !!day || !!c.done, auto: !!day, value: day ? day.value : null };
  }
  if (g.kind === 'mobility') {
    const need = Math.max(0, +(g.mobility && g.mobility.minMin) || 0), mins = mobilityMinutesOn(k);
    const m = need ? mins >= need : mins > 0 || (dayMap()[k] || []).some(w => workoutKind(w) === 'mobility');
    return { done: m || !!c.done, auto: m, value: mins, target: need };
  }
  return { done: !!c.done };
}

// Writes one goal's entry in a day's log. Returns the day key (the dailyLog document to save).
function setGoalCheck(k, id, patch, now = Date.now()) {
  if (!S.dailyLog[k] || typeof S.dailyLog[k] !== 'object') S.dailyLog[k] = { id: k, checks: {}, updatedAt: now };
  const log = S.dailyLog[k]; log.id = k; log.checks = log.checks || {};
  log.checks[id] = { ...(log.checks[id] || {}), ...patch, at: now }; log.updatedAt = now;
  return k;
}
// Tick/untick a check (or bodyweight/mobility goal not already ticked by a log). Returns the key to save, or null.
function toggleGoal(g, k, now = Date.now()) {
  const st = goalStatus(g, k);
  if (g.kind === 'count') return setGoalCheck(k, g.id, st.done ? { value: 0, done: false } : { value: st.target, done: true }, now);
  if (st.auto) return null;
  return setGoalCheck(k, g.id, { done: !st.done }, now);
}
// Count goals: step up or down (dir ±1), or set an exact value. Going over the target is allowed.
function stepGoal(g, k, dir, now = Date.now()) {
  const st = goalStatus(g, k), step = Math.max(0.01, +g.step || 1);
  const value = Math.max(0, Math.round((st.value + dir * step) * 100) / 100);
  return setGoalCheck(k, g.id, { value, done: value >= st.target }, now);
}
function setGoalValue(g, k, v, now = Date.now()) {
  const value = Math.max(0, Math.round((+v || 0) * 100) / 100);
  return setGoalCheck(k, g.id, { value, done: value >= Math.max(1, +g.target || 1) }, now);
}

// Creates or updates a goal from editor fields. Returns the goal id to save.
function saveDailyGoal(fields, id = null, now = Date.now()) {
  const g = id && S.dailyGoals[id] ? S.dailyGoals[id] : { id: 'g' + uid(), createdAt: now, order: dailyGoalList().reduce((m, x) => Math.max(m, (x.order ?? 0) + 1), 0) };
  const kind = GOAL_KINDS[fields.kind] ? fields.kind : 'check';
  g.title = String(fields.title || '').trim() || (kind === 'bodyweight' ? 'Log body weight' : kind === 'mobility' ? 'Mobility' : 'Daily goal');
  g.kind = kind;
  if (kind === 'count') { g.target = Math.max(1, +fields.target || 1); g.unit = String(fields.unit || '').trim(); g.step = Math.max(0.01, +fields.step || 1); }
  else { delete g.target; delete g.unit; delete g.step; }
  if (kind === 'mobility') {
    // flowId: a saved flow (yours or ready-made) that Start runs in place of building the mode's flow.
    // fields.flowId undefined keeps the goal's current flow; '' or null goes back to a built flow.
    const prev = g.mobility || {}, fid = fields.flowId === undefined ? prev.flowId : fields.flowId, flow = fid ? mobFlowById(fid) : null;
    const mode = flow ? (MOB_MODES[flow.mode] ? flow.mode : 'standard') : MOB_MODES[fields.mode] ? fields.mode : prev.mode || 'express';
    const minMin = fields.minMin != null && fields.minMin !== '' ? Math.max(0, Math.round(+fields.minMin || 0)) : flow ? Math.max(1, Math.round(flow.estSec / 60)) : MOB_GOAL_MIN[mode];
    g.mobility = { mode, minMin };
    if (flow) g.mobility.flowId = flow.id;
    const tg = (fields.targets || prev.targets || []).filter(t => MOB_TARGETS.includes(t)); if (tg.length) g.mobility.targets = tg;
  } else delete g.mobility;
  const days = Array.isArray(fields.days) ? [...new Set(fields.days.map(Number).filter(d => d >= 0 && d <= 6))].sort() : [];
  g.days = days.length && days.length < 7 ? days : null;
  if (/^\d{2}:\d{2}$/.test(fields.remindAt || '')) g.remindAt = fields.remindAt; else delete g.remindAt;
  g.updatedAt = now;
  S.dailyGoals[g.id] = g;
  return g.id;
}
// A mobility goal's saved flow (null when it builds one from its mode, or the flow was deleted).
function goalMobFlow(g) { const id = g && g.mobility && g.mobility.flowId; return id ? mobFlowById(id) : null; }
// What Start runs: the saved flow's name, else the mode's label.
function goalMobLabel(g) { const f = goalMobFlow(g), m = (g && g.mobility || {}).mode; return f ? f.name : MOB_MODES[m] ? MOB_MODES[m].label : 'Express'; }
// Removing a goal archives it, so past days' logs still make sense.
function archiveDailyGoal(id, now = Date.now()) { const g = S.dailyGoals[id]; if (!g) return null; g.archived = true; g.updatedAt = now; return id; }
// Moves a goal up or down the list. Returns the ids whose order changed.
function moveDailyGoal(id, dir, now = Date.now()) {
  const list = dailyGoalList(), i = list.findIndex(g => g.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [];
  [list[i], list[j]] = [list[j], list[i]];
  const changed = [];
  list.forEach((g, n) => { if (g.order !== n) { g.order = n; g.updatedAt = now; changed.push(g.id); } });
  return changed;
}

// Phone reminders for goals (sent with the daily routine reminders, ids prefixed 'goal_').
// lastDone = today when the goal is done or not due today, which is how the phone skips today's reminder.
function goalReminders(k = dateKey(Date.now())) {
  return dailyGoalList().filter(g => g.remindAt).map(g => {
    const st = goalStatus(g, k), skip = st.done || !goalOnDay(g, k);
    const what = g.kind === 'count' ? `${st.value} / ${st.target}${g.unit ? ' ' + g.unit : ''} so far` : g.kind === 'bodyweight' ? 'Step on the scale and log it'
      : g.kind === 'mobility' ? `${goalMobLabel(g)}${goalMobFlow(g) ? '' : ' flow'} · ${st.target ? st.target + ' min' : 'a few minutes'}` : 'Tap to tick it off';
    return { id: 'goal_' + g.id, time: g.remindAt, lastDone: skip ? k : '', title: g.title, text: what };
  });
}

// Two copies of the day logs (this device and the cloud) merged goal by goal: the newer entry wins (MASTER_PLAN X5).
// Returns { merged, push }: push lists the days where the merged copy differs from the remote one.
function mergeDailyLogs(local, remote) {
  const merged = {}, push = [];
  const keys = new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]);
  keys.forEach(k => {
    const L = (local || {})[k], R = (remote || {})[k];
    if (!R) { if (L) { merged[k] = L; push.push(k); } return; }
    if (!L) { merged[k] = R; return; }
    const checks = { ...(R.checks || {}) }; let differs = false;
    Object.entries(L.checks || {}).forEach(([id, c]) => { const r = checks[id]; if (!r || (c.at || 0) > (r.at || 0)) { checks[id] = c; differs = true; } });
    merged[k] = { ...R, id: k, checks, updatedAt: Math.max(L.updatedAt || 0, R.updatedAt || 0) };
    if (differs) push.push(k);
  });
  return { merged, push };
}
