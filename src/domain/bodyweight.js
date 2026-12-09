/* ---------- bodyweight log ---------- */
// The bodyweight log is the 'weight' entries in S.measurements (MASTER_PLAN AD-8): these are selectors, nothing is stored twice.
// Weight entries sorted oldest → newest (stable, so same-time entries keep the order they were logged in).
function bwEntries() {
  const c = derivedCache(); if (c.bw) return c.bw;
  return (c.bw = (S.measurements.entries || []).filter(e => e.type === 'weight' && isFinite(+e.value) && isFinite(+e.date)).slice().sort((a, b) => a.date - b.date));
}
// One point per day: [{ key: 'YYYY-MM-DD', date: noon of that day (ms), value: mean of that day's entries, n }]
function bodyweightLogs() {
  const c = derivedCache(); if (c.bwDays) return c.bwDays;
  const days = new Map();
  bwEntries().forEach(e => { const k = dateKey(e.date); const d = days.get(k) || { key: k, date: startOfDay(e.date) + 12 * 3600000, sum: 0, n: 0 }; d.sum += +e.value; d.n++; days.set(k, d); });
  return (c.bwDays = [...days.values()].map(d => ({ key: d.key, date: d.date, value: Math.round(d.sum / d.n * 100) / 100, n: d.n })));
}
// Bodyweight (lbs) at time t: the latest entry at or before t, else the earliest entry, else Settings → body weight.
// t omitted (or Infinity) gives the latest entry, exactly what bodyWeight() returns.
function bodyWeightAt(t) {
  const es = bwEntries(); if (!es.length) return S.settings.bodyWeight;
  if (t == null || isNaN(t)) t = Infinity;
  let lo = 0, hi = es.length - 1, at = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (es[mid].date <= t) { at = mid; lo = mid + 1; } else hi = mid - 1; }
  if (at < 0) return +es[0].value;
  while (at > 0 && es[at - 1].date === es[at].date) at--; // same timestamp: the first one logged, like bodyWeight()
  return +es[at].value;
}

/* ---- trend (MASTER_PLAN §3.3 bwTrend) ---- */
// Chart ranges used on Home: the window ends today and covers this many days.
const RANGE_DAYS = { '4w': 28, '12w': 84, '6m': 182, '1y': 365 };
function rangeStart(range, now = Date.now()) { const d = new Date(startOfDay(now)); d.setDate(d.getDate() - (RANGE_DAYS[range] || 84) + 1); return d.getTime(); }
// { from, points: [{x, y}] daily values in range, ema7: [{x, y}] 7-day exponential average (computed over all history,
//   so the first point in range is already settled), ratePerWeek (lbs/week, least squares over the range; null with
//   fewer than 2 days or a span under 3 days), latest: { date, value } | null, change (lbs over the range), goal }
function bwTrend(range, now = Date.now()) {
  const end = startOfDay(now) + DAY, logs = bodyweightLogs().filter(p => p.date < end), from = rangeStart(range, now); // entries dated after today are left out
  let ema = null, prev = null;
  const emaAll = logs.map(p => {
    if (ema == null) ema = p.value;
    else { const dt = Math.max(0, (p.date - prev) / DAY); ema += (1 - Math.pow(0.75, dt)) * (p.value - ema); } // α = 2/(7+1) per day
    prev = p.date; return { x: p.date, y: Math.round(ema * 100) / 100 };
  });
  const points = logs.filter(p => p.date >= from).map(p => ({ x: p.date, y: p.value }));
  const ema7 = emaAll.filter(p => p.x >= from);
  let ratePerWeek = null;
  if (points.length >= 2 && points[points.length - 1].x - points[0].x >= 3 * DAY) {
    const n = points.length, mx = points.reduce((a, p) => a + p.x, 0) / n, my = points.reduce((a, p) => a + p.y, 0) / n;
    let sxy = 0, sxx = 0; points.forEach(p => { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) * (p.x - mx); });
    ratePerWeek = sxx ? Math.round(sxy / sxx * 7 * DAY * 100) / 100 : null;
  }
  const last = logs[logs.length - 1] || null;
  const g = Object.values(S.goals || {}).filter(x => x && x.type === 'bodyweight' && !x.done).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  return { from, points, ema7, ratePerWeek, latest: last ? { date: last.date, value: last.value } : null, change: points.length >= 2 ? Math.round((points[points.length - 1].y - points[0].y) * 100) / 100 : null, goal: g ? { id: g.id, target: +g.target, deadline: g.deadline || null } : null };
}
