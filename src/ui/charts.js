/* ====================== CHARTS ====================== */
const chartStore = {};
// opts (all optional; calls without opts draw exactly as before):
//   x0, x1   fixed date window (ms) instead of the data's own span
//   extra    [{ points, cls }] more lines drawn under the main one (no dots), e.g. a moving average
//   target   { y, label } dashed horizontal line, kept inside the y range
//   dots     false hides the dots (the last point keeps its dot)
function chartLine(points, fmt, opts = {}) {
  const id = 'c' + uid(); chartStore[id] = { points, fmt, type: 'line', x0: opts.x0, x1: opts.x1 };
  const W = 360, H = 170, L = 40, R = 10, T = 14, B = 26;
  const extra = (opts.extra || []).filter(e => e && e.points && e.points.length);
  const xs = points.map(p => p.x), ys = points.map(p => p.y).concat(...extra.map(e => e.points.map(p => p.y)), opts.target ? [opts.target.y] : []);
  const x0 = opts.x0 ?? Math.min(...xs), x1 = opts.x1 ?? (Math.max(...xs) || x0 + 1); let y0 = Math.min(...ys), y1 = Math.max(...ys); if (y0 === y1) { y0 -= 1; y1 += 1; } const pad = (y1 - y0) * 0.12; y0 = Math.max(0, y0 - pad); y1 += pad;
  const sx = x => L + (x - x0) / (x1 - x0 || 1) * (W - L - R), sy = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const ticks = niceTicks(y0, y1, 4);
  const pathOf = pts => pts.map((p, i) => (i ? 'L' : 'M') + sx(p.x).toFixed(1) + ' ' + sy(p.y).toFixed(1)).join(' ');
  const path = pathOf(points);
  const area = path + ` L${sx(points[points.length - 1].x).toFixed(1)} ${sy(y0)} L${sx(points[0].x).toFixed(1)} ${sy(y0)} Z`;
  const xt = xTicks(x0, x1, 4);
  const last = points[points.length - 1];
  const tgt = opts.target ? `<line class="tgt" x1="${L}" x2="${W - R}" y1="${sy(opts.target.y).toFixed(1)}" y2="${sy(opts.target.y).toFixed(1)}"/><text class="tgtl" x="${W - R}" y="${(sy(opts.target.y) - 4).toFixed(1)}" text-anchor="end">${esc(opts.target.label || '')}</text>` : '';
  return `<div class="chartwrap" data-chart="${id}"><svg class="chart" viewBox="0 0 ${W} ${H}" style="aspect-ratio:${W}/${H}">
    ${ticks.map(t => `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(t).toFixed(1)}" y2="${sy(t).toFixed(1)}"/><text x="${L - 6}" y="${(sy(t) + 3.5).toFixed(1)}" text-anchor="end">${shortNum(t)}</text>`).join('')}
    ${xt.map((t, i) => `<text x="${sx(t).toFixed(1)}" y="${H - 8}" text-anchor="${opts.x1 != null && i === xt.length - 1 ? 'end' : 'middle'}">${fmtDate(t, { month: 'short', day: 'numeric' })}</text>`).join('')}
    ${tgt}<path class="ar" d="${area}"/>${extra.map(e => `<path class="${e.cls || 'ln2'}" d="${pathOf(e.points)}"/>`).join('')}<path class="ln" d="${path}"/>
    ${points.map(p => opts.dots === false && p !== last ? '' : `<circle class="pt" cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="${p === last ? 4.5 : 3}"/>`).join('')}
    <line class="cross" id="${id}_x" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/>
  </svg><div class="ctip" id="${id}_t"></div></div>`;
}
// opts.labelEvery: date label on every nth bar (default 3)
function chartBars(points, fmt, target, opts = {}) {
  const id = 'c' + uid(); chartStore[id] = { points, fmt, type: 'bar' };
  const W = 360, H = 150, L = 36, R = 10, T = 12, B = 24; const n = points.length; const ys = points.map(p => p.y); let y1 = Math.max(1, ...ys, target || 0) * 1.12; const y0 = 0;
  const bw = (W - L - R) / n; const sy = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B); const ticks = niceTicks(0, y1, 3);
  return `<div class="chartwrap" data-chart="${id}"><svg class="chart" viewBox="0 0 ${W} ${H}" style="aspect-ratio:${W}/${H}">
    ${ticks.map(t => `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(t).toFixed(1)}" y2="${sy(t).toFixed(1)}"/><text x="${L - 6}" y="${(sy(t) + 3.5).toFixed(1)}" text-anchor="end">${shortNum(t)}</text>`).join('')}
    ${target ? `<line x1="${L}" x2="${W - R}" y1="${sy(target).toFixed(1)}" y2="${sy(target).toFixed(1)}" stroke="var(--good)" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${W - R}" y="${(sy(target) - 4).toFixed(1)}" text-anchor="end" style="fill:var(--good)">target ${target}</text>` : ''}
    ${points.map((p, i) => { const x = L + i * bw + bw * 0.18, w = bw * 0.64, y = sy(p.y), h = Math.max(0, sy(0) - y); return `<rect class="bar ${p.y ? '' : 'dim'}" x="${x.toFixed(1)}" y="${(p.y ? y : sy(0) - 2).toFixed(1)}" width="${w.toFixed(1)}" height="${(p.y ? h : 2).toFixed(1)}" rx="3"/>${i % (opts.labelEvery || 3) === 0 || i === n - 1 ? `<text x="${(x + w / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${fmtDate(p.x, { month: 'short', day: 'numeric' })}</text>` : ''}`; }).join('')}
  </svg><div class="ctip" id="${id}_t"></div></div>`;
}
function niceTicks(a, b, n) { const span = b - a || 1; const raw = span / n; const mag = Math.pow(10, Math.floor(Math.log10(raw))); const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || mag; const out = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(6)); return out; }
function xTicks(a, b, n) { if (a === b) return [a]; const out = []; for (let i = 0; i <= n; i++) out.push(a + (b - a) * i / n); return out; }
function shortNum(v) { const d = unit() === 'kg' ? v : v; return Math.abs(d) >= 1000 ? (d / 1000).toFixed(d % 1000 ? 1 : 0) + 'k' : (+d.toFixed(1)).toString(); }
function wireChart(el) {
  const c = chartStore[el.dataset.chart]; if (!c) return; const svg = el.querySelector('svg'); const tip = el.querySelector('.ctip'); const cross = el.querySelector('.cross');
  const move = e => {
    const r = svg.getBoundingClientRect(); const px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; const frac = px / r.width; const W = 360, L = c.type === 'line' ? 40 : 36, R = 10; const vx = frac * W;
    let i;
    if (c.type === 'bar') { i = clamp(Math.floor((vx - L) / ((W - L - R) / c.points.length)), 0, c.points.length - 1); }
    else { const xs = c.points.map(p => p.x); const x0 = c.x0 ?? Math.min(...xs), x1 = c.x1 ?? (Math.max(...xs) || x0 + 1); const t = x0 + (vx - L) / (W - L - R) * (x1 - x0); i = 0; let best = Infinity; c.points.forEach((p, k) => { const d = Math.abs(p.x - t); if (d < best) { best = d; i = k; } }); }
    const p = c.points[i]; if (!p) return;
    const xs = c.points.map(p => p.x); const x0 = c.x0 ?? Math.min(...xs), x1 = c.x1 ?? (Math.max(...xs) || x0 + 1);
    const cx = c.type === 'line' ? L + (p.x - x0) / (x1 - x0 || 1) * (W - L - R) : L + (i + 0.5) * ((W - L - R) / c.points.length);
    if (cross) { cross.style.display = ''; cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); }
    tip.style.display = 'block'; tip.style.left = (cx / W * r.width) + 'px'; tip.style.top = '8px'; tip.textContent = `${fmtDate(p.x, { month: 'short', day: 'numeric' })} · ${c.fmt(p.y)}`;
  };
  const leave = () => { tip.style.display = 'none'; if (cross) cross.style.display = 'none'; };
  svg.addEventListener('mousemove', move); svg.addEventListener('touchstart', move, { passive: true }); svg.addEventListener('touchmove', move, { passive: true }); svg.addEventListener('mouseleave', leave); svg.addEventListener('touchend', leave);
}

