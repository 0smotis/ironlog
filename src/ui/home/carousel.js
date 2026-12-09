/* ---------- Home: progress chart carousel with a pinned chart (MASTER_PLAN §5 ChartCarousel) ---------- */
// Slides come from settings.home.slides. The pinned chart (settings.home.pinned) always comes first, so Home opens
// on it. The slide in view is kept in UI.home.slide and put back after every re-render (homeAfterRender).
const HOME_RANGES = [['4w', '4W'], ['12w', '12W'], ['6m', '6M'], ['1y', '1Y']];
const BASE_CHARTS = [['bw', 'Bodyweight trend'], ['tonnage', 'Weekly tonnage'], ['frequency', 'Workouts per week'], ['completion', 'Completion rate']];

function chartIdValid(id) {
  if (BASE_CHARTS.some(c => c[0] === id)) return true;
  const m = /^(e1rm|vol):(.+)$/.exec(id || ''); return !!(m && (LIB[m[2]] || S.exercises[m[2]]));
}
function homeSlides() {
  const h = S.settings.home, out = [];
  if (h.pinned && chartIdValid(h.pinned)) out.push(h.pinned);
  (h.slides || []).forEach(id => { if (chartIdValid(id) && !out.includes(id)) out.push(id); });
  return out;
}
function chartName(id) {
  const b = BASE_CHARTS.find(c => c[0] === id); if (b) return b[1];
  const [kind, exId] = id.split(':'), ex = exById(exId), m = liftMetric(ex);
  if (kind === 'vol') return `${ex.name} · volume`;
  return `${ex.name} · ${m === 'e1rm' ? 'est. 1RM' : m === 'hold' ? 'longest hold' : m === 'distance' ? 'distance' : 'best reps'}`;
}
const toDispN = lbs => unit() === 'kg' ? lbs * KG : lbs; // chart values in the display unit, so the axis reads right
const fmtSigned = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(+v.toFixed(d));

function chartCarousel() {
  const slides = homeSlides(), h = S.settings.home;
  const idx = clamp(UI.home.slide || 0, 0, Math.max(0, slides.length - 1));
  return `<div class="card stack carousel" id="hc" style="gap:10px">
    <div class="row between"><b>Progress</b><div class="row" style="gap:6px"><div class="seg sm">${HOME_RANGES.map(([k, l]) => `<button class="${h.range === k ? 'on' : ''}" onclick="A.homeRange('${k}')">${l}</button>`).join('')}</div><button class="iconbtn sm" onclick="A.manageSlides()" aria-label="Choose charts">${I.edit}</button></div></div>
    ${slides.length ? `<div class="ctrack" id="hc_track">${slides.map(id => `<div class="slide" data-id="${esc(id)}">${slideHTML(id)}</div>`).join('')}</div>
    ${slides.length > 1 ? `<div class="dots" id="hc_dots">${slides.map((id, i) => `<button class="${i === idx ? 'on' : ''}" onclick="A.homeSlide(${i})" aria-label="${esc(chartName(id))}"></button>`).join('')}</div>` : ''}`
    : `<div class="empty" style="padding:18px">No charts on Home. <button class="link" onclick="A.manageSlides()">Add a chart</button></div>`}
  </div>`;
}
function slideHead(id, value, sub) {
  const pinned = S.settings.home.pinned === id;
  return `<div class="row between" style="align-items:flex-start;gap:8px"><div class="stack" style="gap:2px;min-width:0"><div class="eyebrow">${esc(chartName(id))}</div>${value != null ? `<div class="row" style="gap:8px;align-items:baseline;flex-wrap:wrap"><b class="num" style="font-size:24px">${value}</b>${sub ? `<span class="small muted">${sub}</span>` : ''}</div>` : ''}</div>
    <button class="pinbtn ${pinned ? 'on' : ''}" onclick="A.pinSlide('${esc(id)}')" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin' : 'Pin to top'}">${I.pin}<span>${pinned ? 'Pinned' : 'Pin'}</span></button></div>`;
}
const slideEmpty = (msg, btn = '') => `<div class="slideempty small muted">${msg}${btn ? `<div style="margin-top:8px">${btn}</div>` : ''}</div>`;

function slideHTML(id) {
  const range = S.settings.home.range, from = rangeStart(range), now = Date.now();
  if (id === 'bw') {
    const tr = bwTrend(range), u = unit();
    const logBtn = `<button class="btn sm primary" onclick="A.quickWeight()">${I.scale} Log weight</button>`;
    if (!tr.latest) return slideHead(id, null) + slideEmpty('Log your body weight to start a trend.', logBtn);
    const rate = tr.ratePerWeek != null ? `${fmtSigned(toDispN(tr.ratePerWeek))} ${u}/wk` : '';
    const goal = tr.goal ? ` · goal ${fmtW(tr.goal.target)}` : '';
    const head = slideHead(id, fmtW(tr.latest.value), rate + goal);
    if (tr.points.length < 2) return head + slideEmpty(tr.points.length ? 'One entry in this range. Log another to see the trend.' : `No entries in this range · last ${relDate(tr.latest.date).toLowerCase()}.`, logBtn);
    const pts = tr.points.map(p => ({ x: p.x, y: toDispN(p.y) })), ema = tr.ema7.map(p => ({ x: p.x, y: toDispN(p.y) }));
    return head + chartLine(pts, v => `${+v.toFixed(1)} ${u}`, { x0: from, x1: now, extra: [{ points: ema, cls: 'ln2' }], target: tr.goal ? { y: toDispN(tr.goal.target), label: 'goal' } : null, dots: pts.length <= 40 })
      + `<div class="row between small muted"><span><i class="lg ln"></i> daily <i class="lg ln2"></i> 7-day avg</span><button class="link" onclick="A.quickWeight()">+ Log weight</button></div>`;
  }
  if (id === 'tonnage' || id === 'frequency' || id === 'completion') {
    const ser = weeklySeries(id, range), weeks = ser.length, lab = { labelEvery: weeks > 26 ? 8 : weeks > 12 ? 4 : weeks > 4 ? 3 : 1 };
    if (id === 'tonnage') {
      const pts = ser.map(p => ({ x: p.x, y: Math.round(toDispN(p.y)) })), tot = pts.reduce((a, p) => a + p.y, 0);
      if (!tot) return slideHead(id, null) + slideEmpty('No training volume in this range yet.');
      const avg = Math.round(tot / pts.length);
      return slideHead(id, `${fmtVol(ser[ser.length - 1].y)} ${unit()}`, `this week · avg ${shortNum(avg)}/wk`) + chartBars(pts, v => `${Math.round(v).toLocaleString()} ${unit()}`, 0, lab);
    }
    if (id === 'frequency') {
      const tgt = Math.max(1, Math.round(+S.settings.weeklyTarget) || 4), cur = ser[ser.length - 1].y;
      if (!ser.some(p => p.y)) return slideHead(id, `0/${tgt}`, 'this week') + slideEmpty('No workouts in this range yet.');
      const hit = ser.filter(p => p.y >= tgt).length;
      return slideHead(id, `${cur}/${tgt}`, `this week · target hit ${hit} of ${weeks} wk`) + chartBars(ser, v => v + (v === 1 ? ' workout' : ' workouts'), tgt, lab);
    }
    const have = ser.filter(p => p.n);
    if (!have.length) return slideHead(id, null) + slideEmpty('Completion shows once you finish workouts started from a routine: the share of planned sets you did.');
    const avg = Math.round(have.reduce((a, p) => a + p.y, 0) / have.length);
    return slideHead(id, `${avg}%`, `average over ${have.reduce((a, p) => a + p.n, 0)} sessions`) + chartBars(ser, v => `${v}% of planned sets`, 100, lab);
  }
  const [kind, exId] = id.split(':'), ex = exById(exId), m = liftMetric(ex), tr = liftTrend(exId, from);
  if (!tr.length) return slideHead(id, null) + slideEmpty(`No ${esc(ex.name)} sessions in this range.`, `<button class="link" onclick="A.openEx('${exId}')">Exercise history</button>`);
  const fmtBest = v => m === 'e1rm' ? `${Math.round(v)} ${unit()}` : m === 'hold' ? fmtDur(v) : m === 'distance' ? `${+v.toFixed(2)} mi` : `${Math.round(v)} reps`;
  const pts = tr.map(p => ({ x: p.x, y: kind === 'vol' ? Math.round(toDispN(p.vol)) : m === 'e1rm' ? Math.round(toDispN(p.best) * 10) / 10 : p.best })).filter(p => p.y > 0);
  if (!pts.length) return slideHead(id, null) + slideEmpty(`No ${kind === 'vol' ? 'volume' : 'sets'} to chart for ${esc(ex.name)} in this range.`);
  const last = pts[pts.length - 1].y, first = pts[0].y, diff = last - first;
  const value = kind === 'vol' ? `${Math.round(last).toLocaleString()} ${unit()}` : fmtBest(last);
  const sub = pts.length > 1 ? `${fmtSigned(diff, 0)} over ${pts.length} sessions` : '1 session in range';
  const fmt = kind === 'vol' ? v => `${Math.round(v).toLocaleString()} ${unit()}` : fmtBest;
  return slideHead(id, value, sub) + (pts.length > 1 ? chartLine(pts, fmt, { x0: from, x1: now, dots: pts.length <= 40 }) : slideEmpty('Train it again to see the trend.'));
}

// Called after every render of Home (ui/kit afterRender) and after a region re-render.
function homeAfterRender() {
  const tr = document.getElementById('hc_track'); if (!tr) return;
  const n = tr.children.length, idx = clamp(UI.home.slide || 0, 0, Math.max(0, n - 1));
  UI.home.slide = idx;
  const go = () => { tr.scrollLeft = idx * tr.clientWidth; };
  go(); requestAnimationFrame(go); // once now, once after layout settles (fonts, scrollbar)
  if (tr._wired) return; tr._wired = true;
  let t = null;
  tr.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const i = clamp(Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)), 0, tr.children.length - 1);
      if (i === UI.home.slide) return; UI.home.slide = i;
      $$('#hc_dots button').forEach((b, j) => b.classList.toggle('on', j === i));
    }, 80);
  }, { passive: true });
}
function refreshCarousel() { if (UI.view === 'home') renderRegion('hc', chartCarousel()); }

A.homeSlide = i => { const tr = $('#hc_track'); UI.home.slide = i; if (tr) tr.scrollTo({ left: i * tr.clientWidth, behavior: 'smooth' }); $$('#hc_dots button').forEach((b, j) => b.classList.toggle('on', j === i)); };
A.homeRange = r => { S.settings.home.range = r; save('settings', 'main'); refreshCarousel(); };
A.pinSlide = id => {
  const h = S.settings.home;
  if (h.pinned === id) { h.pinned = null; if (!h.slides.includes(id)) h.slides.unshift(id); UI.home.slide = homeSlides().indexOf(id); toast('Unpinned'); }
  else { h.pinned = id; if (!h.slides.includes(id)) h.slides.unshift(id); UI.home.slide = 0; toast(`${chartName(id)} pinned · Home opens on it`); }
  save('settings', 'main'); refreshCarousel();
};

/* ---- ManageSlidesSheet: add, remove, reorder charts and pick lifts ---- */
A.manageSlides = () => {
  const h = S.settings.home, list = (h.slides || []).filter(chartIdValid);
  if (h.pinned && chartIdValid(h.pinned) && !list.includes(h.pinned)) list.unshift(h.pinned);
  const addable = BASE_CHARTS.filter(([k]) => !list.includes(k));
  sheet(`<h2>Home charts</h2><p class="small muted" style="margin:0">Swipe through these on Home. The pinned chart always comes first.</p>
  ${list.length ? `<div class="list">${list.map((id, i) => `<div class="item"><div class="main"><div class="title">${esc(chartName(id))}</div>${h.pinned === id ? `<div class="sub">${I.pin} Pinned · shown first</div>` : ''}</div>
    <button class="iconbtn" onclick="A.slideMove(${i},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${I.up}</button><button class="iconbtn" onclick="A.slideMove(${i},1)" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Move down">${I.down}</button><button class="iconbtn" onclick="A.slideRemove(${i})" aria-label="Remove">${I.x}</button></div>`).join('')}</div>` : '<div class="empty">No charts yet.</div>'}
  <div class="eyebrow">Add a chart</div>
  <div class="menu">${addable.map(([k, l]) => `<button onclick="A.slideAdd('${k}')">${I.plus} ${l}</button>`).join('')}
    <button onclick="A.slideAddLift('e1rm')">${I.plus} A lift's est. 1RM (or best reps / hold)…</button>
    <button onclick="A.slideAddLift('vol')">${I.plus} A lift's volume…</button></div>`);
};
function slidesEdit(fn) {
  const h = S.settings.home, list = (h.slides || []).filter(chartIdValid);
  if (h.pinned && chartIdValid(h.pinned) && !list.includes(h.pinned)) list.unshift(h.pinned);
  fn(list); h.slides = list; if (h.pinned && !list.includes(h.pinned)) h.pinned = null;
  UI.home.slide = 0; save('settings', 'main'); closeLayer(); refreshCarousel(); A.manageSlides();
}
A.slideMove = (i, d) => slidesEdit(l => { const j = i + d; if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]]; });
A.slideRemove = i => slidesEdit(l => { l.splice(i, 1); });
A.slideAdd = id => slidesEdit(l => { if (!l.includes(id)) l.push(id); });
A.slideAddLift = kind => {
  closeLayer();
  openPicker({ single: true, title: kind === 'vol' ? 'Chart volume for' : 'Chart progress for', onPick: ids => { const id = `${kind}:${ids[0]}`; const h = S.settings.home; if (!h.slides.includes(id)) h.slides.push(id); save('settings', 'main'); UI.home.slide = homeSlides().indexOf(id); refreshCarousel(); A.manageSlides(); } });
};
