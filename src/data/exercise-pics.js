/* ---------- exercise pictures: every built-in exercise gets at least two (start / finish, or entry / hold) ----------
   Sources, in order: the Everkinetic illustrations (3 poses each, assets/exercise-art.js), photos from Free Exercise DB
   (public domain, assets/exercise-photos.js) and the pose drawings below for everything else (calisthenics skills, mobility). */
/* ---------- exercise pose drawings: a stick figure posed by joint angles (no network, themes with the app) ----------
   Angles are in degrees, absolute on screen: 0 points down, 90 forward (right), 180 up, 270 / -90 back (left).
   Pose keys: t torso (hip → shoulder), h head tilt off the torso, a1 f1 near upper arm / forearm, a2 f2 far arm,
   l1 s1 near thigh / shin, l2 s2 far leg, ft1 ft2 foot angle (default: shin + 90), fv front view (limbs spread
   sideways, both drawn bright), at [point, x, y] pins a joint (default: lowest point on the floor, centred),
   nf no floor, hi which limbs are accented ('a' near arm, 'A' both arms, 'l' near leg, 'L' both legs, 't' torso,
   '' none), p props: [type, point, ...numbers]. Points: hip sh head elb1 hand1 elb2 hand2 knee1 ank1 toe1 knee2 ank2 toe2. */
const PZ = { W: 240, H: 160, G: 150, T: 38, NK: 14, HR: 9, UA: 22, FA: 20, TH: 28, SH: 28, FT: 7 };
function pzDir(a, n) { const r = a * Math.PI / 180; return [Math.sin(r) * n, Math.cos(r) * n]; }
function pzAdd(p, a, n) { const d = pzDir(a, n); return [p[0] + d[0], p[1] + d[1]]; }
function pzJoints(q, th) {
  th = th || 0; const ka = q.lv && /a/.test(q.lv[2] || ''), kl = q.lv && /l/.test(q.lv[2] || '');
  const ra = v => v + (ka ? 0 : th), rl = v => v + (kl ? 0 : th);
  const P = {}, t = (q.t == null ? 180 : q.t) + th, fv = !!q.fv;
  P.hip = [0, 0];
  P.sh = pzAdd(P.hip, t, PZ.T);
  P.head = pzAdd(P.sh, t + (q.h || 0), PZ.NK);
  const A1 = q.a1 == null ? 0 : q.a1, F1 = q.f1 == null ? A1 : q.f1;
  const A2 = q.a2 == null ? A1 : q.a2, F2 = q.f2 == null ? (q.a2 == null ? F1 : A2) : q.f2;
  const L1 = q.l1 == null ? 0 : q.l1, S1 = q.s1 == null ? L1 : q.s1;
  const L2 = q.l2 == null ? L1 : q.l2, S2 = q.s2 == null ? (q.l2 == null ? S1 : L2) : q.s2;
  const a1 = ra(A1), f1 = ra(F1), a2 = ra(A2), f2 = ra(F2), l1 = rl(L1), s1 = rl(S1), l2 = rl(L2), s2 = rl(S2);
  const sw = fv ? 11 : 0, hw = fv ? 7 : 0;
  const r1 = pzAdd(P.sh, t - 90, sw), r2 = pzAdd(P.sh, t + 90, sw);       // in front view: 1 = screen right
  const k1 = pzAdd(P.hip, t - 90, hw), k2 = pzAdd(P.hip, t + 90, hw);
  P.sh1 = r1; P.sh2 = r2; P.hp1 = k1; P.hp2 = k2;
  P.elb1 = pzAdd(r1, a1, PZ.UA); P.hand1 = pzAdd(P.elb1, f1, PZ.FA);
  P.elb2 = pzAdd(r2, a2, PZ.UA); P.hand2 = pzAdd(P.elb2, f2, PZ.FA);
  P.knee1 = pzAdd(k1, l1, PZ.TH); P.ank1 = pzAdd(P.knee1, s1, PZ.SH);
  P.knee2 = pzAdd(k2, l2, PZ.TH); P.ank2 = pzAdd(P.knee2, s2, PZ.SH);
  if (!fv) {
    P.toe1 = pzAdd(P.ank1, q.ft1 == null ? s1 + 90 : rl(q.ft1), PZ.FT);
    P.toe2 = pzAdd(P.ank2, q.ft2 == null ? s2 + 90 : rl(q.ft2), PZ.FT);
  } else { P.toe1 = P.ank1; P.toe2 = P.ank2; }
  return P;
}
// lv: [pointA, pointB, keep] turns the figure (all but the kept limbs: 'a' arms, 'l' legs) until A and B are level.
function pzSolve(q) {
  if (!q.lv) return pzJoints(q, 0);
  const f = th => { const P = pzJoints(q, th); return P[q.lv[0]][1] - P[q.lv[1]][1] - (q.lv[3] || 0); };
  let best = 0, bd = Infinity;
  for (let th = -90; th < 90; th += 1) {
    const a = f(th), b = f(th + 1);
    if (a === 0 || a * b < 0) { let lo = th, hi = th + 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; } if (Math.abs(lo) < bd) { bd = Math.abs(lo); best = lo; } }
  }
  return pzJoints(q, best);
}
function pzPlace(q, P) {
  let dx, dy;
  if (q.at) { const p = P[q.at[0]]; dx = q.at[1] - p[0]; dy = q.at[2] - p[1]; }
  else {
    const pts = Object.values(P);
    let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(p => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]); });
    maxY = Math.max(maxY, P.head[1] + PZ.HR);
    dx = PZ.W / 2 - (minX + maxX) / 2; dy = PZ.G - 2.5 - maxY;
    if (q.dx) dx += q.dx;
    if (q.dy) dy += q.dy;
  }
  Object.keys(P).forEach(k => { P[k] = [P[k][0] + dx, P[k][1] + dy]; });
  return P;
}
const PZ_C = { body: 'var(--text2)', hi: 'var(--accent)', prop: 'var(--muted)', line: 'var(--line)' };
function pzR(n) { return Math.round(n * 10) / 10; }
function pzLine(pts, c, w, o) { return `<polyline points="${pts.map(p => pzR(p[0]) + ',' + pzR(p[1])).join(' ')}" stroke="${c}" stroke-width="${w || 5}"${o ? ` opacity="${o}"` : ''}/>`; }
function pzPt(P, v) { return typeof v === 'string' ? P[v] : v; }
function pzProp(pr, P) {
  const [k, a, ...n] = pr, p = a != null ? pzPt(P, a) : null, C = PZ_C, G = PZ.G;
  switch (k) {
    case 'bar': { const x = p[0] + (n[0] || 0), y = p[1] + (n[1] || 0); return pzLine([[x - 24, y], [x + 24, y]], C.prop, 5); }
    case 'hbar': return pzLine([[p[0] - (n[0] || 40), p[1] + (n[1] || 0)], [p[0] + (n[0] || 40), p[1] + (n[1] || 0)]], C.prop, 5);
    case 'rings': return `<line x1="${pzR(p[0])}" y1="0" x2="${pzR(p[0])}" y2="${pzR(p[1] - 6)}" stroke="${C.line}" stroke-width="2.5"/><circle cx="${pzR(p[0])}" cy="${pzR(p[1])}" r="6" stroke="${C.prop}" stroke-width="3"/>`;
    case 'pp': { const y = p[1] + 4; return pzLine([[p[0] - 13, y], [p[0] + 13, y]], C.prop, 4) + pzLine([[p[0] - 9, y], [p[0] - 9, G]], C.line, 3) + pzLine([[p[0] + 9, y], [p[0] + 9, G]], C.line, 3); }
    case 'dip': { const y = p[1] + 4, w = n[0] || 34; return pzLine([[p[0] - w, y], [p[0] + w, y]], C.prop, 5) + pzLine([[p[0] - w + 6, y], [p[0] - w + 6, G]], C.line, 3) + pzLine([[p[0] + w - 6, y], [p[0] + w - 6, G]], C.line, 3); }
    case 'wall': { const x = p ? p[0] + (n[0] || 0) : n[0]; return pzLine([[x, 0], [x, G]], C.line, 5); }
    case 'box': { const x = p[0] + (n[0] || 0), w = n[1] || 40, y = p[1] + (n[2] == null ? 4 : n[2]); return `<rect x="${pzR(x)}" y="${pzR(y)}" width="${w}" height="${pzR(G - y)}" stroke="${C.line}" stroke-width="4" rx="3"/>`; }
    case 'rope': return pzLine([[p[0] + (n[0] || 0), 0], [p[0] + (n[0] || 0), G - 6]], C.prop, 4);
    case 'plate': return `<circle cx="${pzR(p[0])}" cy="${pzR(p[1])}" r="${n[0] || 15}" stroke="${C.prop}" stroke-width="4"/>`;
    case 'roller': return `<circle cx="${pzR(p[0] + (n[0] || 0))}" cy="${pzR(p[1] + (n[1] == null ? 9 : n[1]))}" r="7" stroke="${C.prop}" stroke-width="4"/>`;
    case 'band': { const q = pzPt(P, n[0] != null && typeof n[0] !== 'number' ? n[0] : pr[2]); return pzLine([p, q], C.hi, 2.5, .7); }
    case 'arrow': { // motion cue: dashed accent arrow from the point by (dx, dy)
      const x1 = p[0] + (n[2] || 0), y1 = p[1] + (n[3] || 0), x2 = x1 + n[0], y2 = y1 + n[1], ang = Math.atan2(y2 - y1, x2 - x1);
      const h1 = [x2 - 7 * Math.cos(ang - .5), y2 - 7 * Math.sin(ang - .5)], h2 = [x2 - 7 * Math.cos(ang + .5), y2 - 7 * Math.sin(ang + .5)];
      return `<path d="M${pzR(x1)} ${pzR(y1)}L${pzR(x2)} ${pzR(y2)}" stroke="${C.hi}" stroke-width="2.5" stroke-dasharray="4 4" opacity=".8"/>` + pzLine([h1, [x2, y2], h2], C.hi, 2.5, .8);
    }
    case 'line': return pzLine([[a, n[0]], [n[1], n[2]]], C.line, 4);
    case 'step': { const x = a, w = n[0], h = n[1]; return `<rect x="${x}" y="${G - h}" width="${w}" height="${h}" stroke="${C.line}" stroke-width="4" rx="3"/>`; }
    case 'slope': return pzLine([[0, G - a], [PZ.W, G - n[0]]], C.line, 4);
    default: return '';
  }
}
function pzHi(bp) {
  if (['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms'].includes(bp)) return 'A';
  if (['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Cardio'].includes(bp)) return 'L';
  if (bp === 'Core') return 't';
  return '';
}
// The part of the 240 × 160 canvas worth showing: the figure with some room around it, at 3:2, so small poses fill the frame.
function poseVB(q) {
  const P = pzPlace(q, pzSolve(q)), pts = Object.values(P);
  let x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
  x0 = Math.min(x0, P.head[0] - PZ.HR); x1 = Math.max(x1, P.head[0] + PZ.HR); y0 = Math.min(y0, P.head[1] - PZ.HR); y1 = Math.max(y1, P.head[1] + PZ.HR);
  if (!q.nf) y1 = Math.max(y1, PZ.G + 3);
  (q.p || []).forEach(pr => { if (['bar', 'hbar', 'pp', 'dip', 'box', 'plate', 'rings'].includes(pr[0]) && typeof pr[1] === 'string' && P[pr[1]]) { const h = P[pr[1]]; x0 = Math.min(x0, h[0] - 20); x1 = Math.max(x1, h[0] + 20); y0 = Math.min(y0, h[1] - 10); } });
  x0 -= 18; x1 += 18; y0 -= 12; y1 += 6;
  let w = Math.max(x1 - x0, 150), h = Math.max(y1 - y0, 100);
  if (w / h > 1.5) h = w / 1.5; else w = h * 1.5;
  if (w >= PZ.W || h >= PZ.H) return `0 0 ${PZ.W} ${PZ.H}`;
  let cx = (x0 + x1) / 2 - w / 2, cy = y1 - h;            // keep the floor at the bottom edge
  cx = Math.max(0, Math.min(PZ.W - w, cx)); cy = Math.max(0, Math.min(PZ.H - h, cy));
  return `${pzR(cx)} ${pzR(cy)} ${pzR(w)} ${pzR(h)}`;
}
// One pose → the inner markup of a 240 × 160 SVG.
function poseSVG(q, bp) {
  const P = pzPlace(q, pzSolve(q)), C = PZ_C, hi = q.hi != null ? q.hi : pzHi(bp), fv = !!q.fv;
  const col = (part, near) => {
    if (part === 'a' && (hi.includes('A') || (near && hi.includes('a')))) return C.hi;
    if (part === 'l' && (hi.includes('L') || (near && hi.includes('l')))) return C.hi;
    return C.body;
  };
  const far = fv ? null : .45;
  let s = '';
  if (!q.nf) s += `<line x1="6" y1="${PZ.G}" x2="${PZ.W - 6}" y2="${PZ.G}" stroke="${C.line}" stroke-width="4"/>`;
  (q.p || []).filter(pr => pr[0] !== 'arrow').forEach(pr => { s += pzProp(pr, P); });
  s += pzLine([P.hp2, P.knee2, P.ank2, P.toe2], col('l', fv), 5, far);
  s += pzLine([P.sh2, P.elb2, P.hand2], col('a', fv), 5, far);
  const tc = hi.includes('t') ? C.hi : C.body;
  s += pzLine([P.hip, P.sh], tc, 6);
  if (fv) s += pzLine([P.sh1, P.sh2], tc, 5) + pzLine([P.hp1, P.hp2], tc, 5);
  s += `<circle cx="${pzR(P.head[0])}" cy="${pzR(P.head[1])}" r="${PZ.HR}" stroke="${C.body}" stroke-width="5"/>`;
  s += pzLine([P.hp1, P.knee1, P.ank1, P.toe1], col('l', true), 5);
  s += pzLine([P.sh1, P.elb1, P.hand1], col('a', true), 5);
  (q.p || []).filter(pr => pr[0] === 'arrow').forEach(pr => { s += pzProp(pr, P); });
  return s;
}

const pzX = (b, o) => Object.assign({}, b, o);
// ---- base poses ----
const PZB = {
  stand: { t: 180, a1: 8, f1: 8, a2: -8, l1: 0, s1: 0, l2: 0, s2: 0 },
  plank: { t: 90, a1: 0, f1: 0, l1: -90, s1: -90, ft1: 0, ft2: 0, lv: ['hand1', 'toe1', 'a'] },
  pushBot: { t: 90, a1: -62, f1: 0, l1: -90, s1: -90, ft1: 0, ft2: 0, lv: ['hand1', 'toe1', 'a'] },
  hang: { t: 180, a1: 172, f1: 172, a2: 188, f2: 188, l1: 4, s1: 0, l2: -4, s2: -6, ft1: 30, ft2: 30, nf: 1, at: ['hand1', 120, 14], p: [['bar', 'hand1']] },
  hs: { t: 0, h: -28, a1: 16, f1: 16, a2: 12, f2: 12, l1: 180, s1: 180, l2: 180, s2: 180, ft1: 180, ft2: 180, hi: 'A' },
  tuckPl: { t: 98, a1: -14, f1: -14, l1: 68, s1: -112, ft1: -112, hi: 'A' },
  advPl: { t: 90, a1: -22, f1: -22, l1: 0, s1: -90, ft1: -90, hi: 'A' },
  strPl: { t: 90, a1: -24, f1: -24, l1: -82, s1: -82, l2: -98, s2: -98, ft1: -82, ft2: -98, hi: 'A' },
  fullPl: { t: 90, a1: -26, f1: -26, l1: -90, s1: -90, ft1: -90, hi: 'A' },
};
const pzBent = { a1: -100, f1: -4 }; // planche push-up bottom: elbows back, forearms vertical
const PZ_POSES = {
  // ---- push ----
  'b_aztec-push-up': [pzX(PZB.pushBot, {}), { t: -35, h: 0, a1: 60, f1: 60, l1: 35, s1: 35, ft1: 35, ft2: 35, hi: 'A', dy: -34, p: [['arrow', 'hip', 0, -18, 0, -6]] }],
  'b_ring-push-up': [pzX(PZB.plank, { dy: -12, p: [['rings', 'hand1']] }), pzX(PZB.pushBot, { dy: -12, p: [['rings', 'hand1']] })],
  'b_parallette-push-up': [pzX(PZB.plank, { dy: -14, p: [['pp', 'hand1']] }), pzX(PZB.pushBot, { dy: -14, p: [['pp', 'hand1']] })],
  'b_sphinx-push-up': [pzX(PZB.plank, { a1: 0, f1: 92, lv: ['elb1', 'toe1', 'a'] }), pzX(PZB.plank, { a1: -28, f1: 40, p: [['arrow', 'elb1', 0, -16, 8, -4]] })],
  'b_bodyweight-skullcrusher': [pzX(PZB.plank, { a1: 22, f1: 22, lv: ['hand1', 'toe1', 'a', -22], p: [['box', 'hand1', -16, 30, 3]] }), pzX(PZB.plank, { a1: 80, f1: -40, lv: ['hand1', 'toe1', 'a', -22], p: [['box', 'hand1', -16, 30, 3]] })],
  'b_pseudo-planche-push-up': [pzX(PZB.plank, { a1: -24, f1: -24 }), pzX(PZB.pushBot, { a1: -96, f1: -8 })],
  'b_planche-lean': [pzX(PZB.plank, {}), pzX(PZB.plank, { a1: -30, f1: -30 })],
  'b_tuck-planche': [pzX(PZB.tuckPl, { t: 120, a1: 0, f1: 0, l1: 120, s1: -20, ft1: -20, lv: ['hand1', 'toe1', 'a'] }), pzX(PZB.tuckPl, {})],
  'b_advanced-tuck-planche': [pzX(PZB.tuckPl, {}), pzX(PZB.advPl, {})],
  'b_straddle-planche': [pzX(PZB.advPl, {}), pzX(PZB.strPl, {})],
  'b_full-planche': [pzX(PZB.strPl, {}), pzX(PZB.fullPl, {})],
  'b_tuck-planche-push-up': [pzX(PZB.tuckPl, {}), pzX(PZB.tuckPl, pzBent)],
  'b_straddle-planche-push-up': [pzX(PZB.strPl, {}), pzX(PZB.strPl, pzBent)],
  'b_full-planche-push-up': [pzX(PZB.fullPl, {}), pzX(PZB.fullPl, pzBent)],
  'b_90-degree-push-up': [pzX(PZB.fullPl, pzBent), { t: 0, h: 0, a1: 80, f1: 0, a2: 80, f2: 0, l1: 172, s1: 172, ft1: 172, ft2: 172, hi: 'A' }],
  // ---- handstands ----
  'b_wall-handstand-hold': [{ t: 30, h: 0, a1: 18, f1: 18, l1: 205, s1: 205, ft1: 205, l2: -30, s2: 5, lv: ['hand1', 'toe2', 'a'], hi: 'A', p: [['wall', 'toe1', -6]] }, pzX(PZB.hs, { p: [['wall', 'toe1', -8]] })],
  'b_chest-to-wall-handstand': [{ t: 45, h: 0, a1: 0, f1: 0, l1: 225, s1: 225, ft1: 135, ft2: 135, lv: ['hand1', 'toe1', 'a', 66], hi: 'A', p: [['wall', 'toe1', -5]] }, pzX(PZB.hs, { t: -4, a1: -4, f1: -4, a2: -4, f2: -4, l1: 184, s1: 184, l2: 184, s2: 184, ft1: 184, ft2: 184, p: [['wall', 'toe1', -6]] })],
  'b_freestanding-handstand': [{ t: 30, h: 0, a1: 18, f1: 18, l1: 205, s1: 205, ft1: 205, l2: -30, s2: 5, lv: ['hand1', 'toe2', 'a'], hi: 'A', p: [['arrow', 'toe1', 20, -14, 4, 0]] }, pzX(PZB.hs, {})],
  'b_one-arm-handstand': [pzX(PZB.hs, { fv: 1, a1: 6, f1: 6, a2: -6, f2: -6, l1: 170, s1: 170, l2: 190, s2: 190 }), { fv: 1, t: 8, a1: 2, f1: 2, a2: -95, f2: -95, l1: 150, s1: 150, l2: 210, s2: 210, hi: 'a' }],
  'b_handstand-walk': [pzX(PZB.hs, { a1: 24, f1: 24, a2: 0, f2: 0, p: [['arrow', 'hand1', 24, 0, 8, -2]] }), pzX(PZB.hs, { a1: 0, f1: 0, a2: 24, f2: 24 })],
  'b_freestanding-handstand-push-up': [pzX(PZB.hs, {}), pzX(PZB.hs, { t: -18, a1: 62, f1: -8, a2: 62, f2: -8, l1: 168, s1: 168, l2: 168, s2: 168, ft1: 168, ft2: 168 })],
  'b_deficit-handstand-push-up': [pzX(PZB.hs, { dy: -16, p: [['pp', 'hand1']] }), pzX(PZB.hs, { t: -18, a1: 62, f1: -8, a2: 62, f2: -8, l1: 168, s1: 168, l2: 168, s2: 168, ft1: 168, ft2: 168, dy: -16, p: [['pp', 'hand1']] })],
  'b_handstand-press': [{ t: 28, h: -10, a1: 6, f1: 6, l1: -28, s1: -28, ft1: 30, ft2: 30, hi: 'A', lv: ['hand1', 'toe1', 'a'], p: [['arrow', 'hip', 0, -22, -6, -8]] }, pzX(PZB.hs, {})],
  'b_crow-pose': [{ t: 150, h: -10, a1: 30, f1: 0, l1: 140, s1: 0, l2: 140, s2: 0, ft1: 90, lv: ['hand1', 'toe1', 'a'], hi: 'A' }, { t: 72, h: -10, a1: 8, f1: -4, l1: 78, s1: -122, ft1: -122, ft2: -122, hi: 'A' }],
  'b_frog-stand': [{ t: 150, h: -10, a1: 30, f1: 0, l1: 140, s1: 0, l2: 140, s2: 0, ft1: 90, lv: ['hand1', 'toe1', 'a'], hi: 'A' }, { t: 80, h: -10, a1: 4, f1: -4, l1: 100, s1: -110, ft1: -110, ft2: -110, hi: 'A' }],
  'b_elbow-lever': [{ t: 98, h: 0, a1: -40, f1: 14, l1: 10, s1: -100, ft1: -100, hi: 'A' }, { t: 98, h: 0, a1: -40, f1: 14, l1: -82, s1: -82, ft1: -82, hi: 'A' }],
};

const PZB2 = {
  hang: { t: 180, h: 0, a1: 166, f1: 166, a2: 172, f2: 172, l1: 4, s1: 0, l2: -4, s2: -6, ft1: 40, ft2: 40, nf: 1, at: ['hand1', 120, 14], p: [['bar', 'hand1']], hi: 'A' },
  top: { t: 174, h: 0, a1: 32, f1: 160, a2: 26, f2: 164, l1: 10, s1: -6, l2: 4, s2: -12, ft1: 40, ft2: 40, nf: 1, at: ['hand1', 120, 40], p: [['bar', 'hand1']], hi: 'A' },
  fvHang: { fv: 1, t: 180, h: 0, a1: 160, f1: 160, a2: 200, f2: 200, l1: 4, l2: -4, nf: 1, at: ['hand1', 150, 14], hi: 'A' },
  FL: { t: -90, h: 0, a1: 174, f1: 174, l1: 90, s1: 90, ft1: 90, ft2: 90, nf: 1, at: ['hand1', 84, 30], p: [['bar', 'hand1']], hi: 'A' },
  BL: { t: -90, h: 0, a1: 150, f1: 150, l1: 90, s1: 90, ft1: 90, ft2: 90, nf: 1, at: ['hand1', 112, 40], p: [['bar', 'hand1']], hi: 'A' },
  inv: { t: 0, h: 0, a1: 178, f1: 178, l1: 180, s1: 180, l2: 176, s2: 176, ft1: 180, ft2: 176, nf: 1, at: ['hand1', 120, 70], p: [['bar', 'hand1']], hi: 'A' },
  sup: { t: 178, h: 0, a1: -4, f1: 4, a2: -8, f2: 0, l1: 4, s1: 0, l2: -4, s2: -4, ft1: 40, ft2: 40, nf: 1, at: ['hand1', 120, 96], p: [['bar', 'hand1']], hi: 'A' },
};
const pzRg = (q, ring) => pzX(q, { p: [[ring ? 'rings' : 'bar', 'hand1']] });
const pzTuckFL = { l1: -145, s1: 70, l2: -145, s2: 70, ft1: 70, ft2: 70 };
const pzAdvFL = { l1: 180, s1: 90, l2: 180, s2: 90, ft1: 90, ft2: 90 };
const pzTuckBL = { l1: -40, s1: 80, l2: -40, s2: 80, ft1: 80, ft2: 80 };
const pzAdvBL = { l1: 0, s1: 90, l2: 0, s2: 90, ft1: 90, ft2: 90 };
const pzStrad = { l1: 84, s1: 84, l2: 96, s2: 96, ft1: 84, ft2: 96 };
const pzFlagT = { fv: 1, t: -90, h: 0, a1: -140, f1: -140, a2: -40, f2: -40, l1: 94, s1: 94, l2: 86, s2: 86, nf: 0, hi: 'A', at: ['hand1', 40, 34] };
Object.assign(PZ_POSES, {
  // ---- pull ----
  'b_jumping-pull-up': [{ t: 172, h: 0, a1: 168, f1: 168, l1: 40, s1: -30, l2: 36, s2: -34, ft1: 60, ft2: 60, hi: 'A', p: [['bar', 'hand1'], ['arrow', 'hip', 0, -18, 14, 0]] }, pzX(PZB2.top, { nf: 0, at: ['hand1', 120, 30] })],
  'b_archer-pull-up': [pzX(PZB2.fvHang, { a1: 140, f1: 140, a2: 220, f2: 220, at: ['hand1', 170, 14], p: [['hbar', 'hand1', 80, 0]] }), pzX(PZB2.fvHang, { a1: 20, f1: 175, a2: -96, f2: -96, at: ['hand1', 170, 30], p: [['hbar', 'hand1', 80, 0]] })],
  'b_typewriter-pull-up': [pzX(PZB2.fvHang, { a1: 15, f1: 160, a2: -100, f2: -100, at: ['hand1', 170, 34], p: [['hbar', 'hand1', 80, 0], ['arrow', 'head', -36, 0, -14, 0]] }), pzX(PZB2.fvHang, { a1: 100, f1: 100, a2: -15, f2: -160, at: ['hand2', 70, 34], p: [['hbar', 'hand2', 80, 0]] })],
  'b_chest-to-bar-pull-up': [pzX(PZB2.hang, {}), pzX(PZB2.top, { t: 192, a1: -20, f1: 140, a2: -24, f2: 136, l1: 16, s1: 6, l2: 10, s2: 0, at: ['hand1', 124, 50] })],
  'b_high-pull-up': [pzX(PZB2.hang, {}), pzX(PZB2.top, { t: 186, a1: -40, f1: 80, a2: -44, f2: 76, l1: 16, s1: 4, l2: 10, s2: -2, at: ['hand1', 124, 64] })],
  'b_explosive-pull-up': [pzX(PZB2.hang, {}), pzX(PZB2.top, { a1: 20, f1: 175, a2: 14, f2: 178, at: ['hand1', 120, 30], p: [['bar', 'hand1', 0, 14], ['arrow', 'head', 0, -16, 16, 4]] })],
  'b_one-arm-pull-up': [pzX(PZB2.fvHang, { a1: 176, f1: 176, a2: -12, f2: -6, at: ['hand1', 130, 14], p: [['hbar', 'hand1', 60, 0]] }), pzX(PZB2.fvHang, { a1: 18, f1: 176, a2: -20, f2: 20, at: ['hand1', 130, 40], p: [['hbar', 'hand1', 60, 0]] })],
  'b_one-arm-pull-up-negative': [pzX(PZB2.fvHang, { a1: 18, f1: 176, a2: -20, f2: 20, at: ['hand1', 130, 40], p: [['hbar', 'hand1', 60, 0]] }), pzX(PZB2.fvHang, { a1: 110, f1: 178, a2: -16, f2: 10, at: ['hand1', 130, 30], p: [['hbar', 'hand1', 60, 0], ['arrow', 'head', 0, 18, -20, 0]] })],
  'b_ring-pull-up': [pzRg(PZB2.hang, 1), pzRg(PZB2.top, 1)],
  'b_australian-pull-up': [{ t: 125, h: 0, a1: 150, f1: 150, a2: 154, f2: 154, l1: -55, s1: -55, ft1: 125, ft2: 125, hi: 'A', lv: ['ank1', 'ank1'], p: [['bar', 'hand1'], ['line', 0, 0, 0, 0]] }, { t: 125, h: 0, a1: 40, f1: 150, a2: 44, f2: 154, l1: -55, s1: -55, ft1: 125, ft2: 125, hi: 'A', p: [['bar', 'hand1']] }],
  'b_feet-elevated-inverted-row': [{ t: 98, h: 0, a1: 175, f1: 175, l1: -82, s1: -82, ft1: 98, ft2: 98, hi: 'A', at: ['hand1', 150, 40], p: [['bar', 'hand1'], ['box', 'ank1', -14, 34, 4]] }, { t: 98, h: 0, a1: 60, f1: 165, l1: -82, s1: -82, ft1: 98, ft2: 98, hi: 'A', at: ['hand1', 150, 58], p: [['bar', 'hand1'], ['box', 'ank1', -14, 34, 4]] }],
  'b_legless-rope-climb': [{ t: 180, h: 0, a1: 176, f1: 176, a2: 170, f2: 184, l1: 92, s1: 92, ft1: 92, ft2: 92, nf: 1, at: ['hand1', 120, 14], hi: 'A', p: [['rope', 'hand1']] }, { t: 180, h: 0, a1: 30, f1: 176, a2: 176, f2: 176, l1: 92, s1: 92, ft1: 92, ft2: 92, nf: 1, at: ['hand2', 120, 12], hi: 'A', p: [['rope', 'hand2'], ['arrow', 'hand2', 0, -12, 14, 8]] }],
  'b_negative-muscle-up': [pzX(PZB2.sup, {}), pzX(PZB2.sup, { t: 160, a1: -120, f1: 40, a2: -124, f2: 36, l1: 20, s1: 10, l2: 14, s2: 4, at: ['hand1', 124, 70], p: [['bar', 'hand1'], ['arrow', 'hip', 0, 20, -16, 0]] })],
  'b_muscle-up-transition-drill': [{ t: 140, h: 0, a1: 150, f1: 150, l1: -40, s1: -40, ft1: 140, ft2: 140, hi: 'A', lv: ['ank1', 'ank1'], p: [['bar', 'hand1']] }, { t: 165, h: 0, a1: -40, f1: 50, l1: -40, s1: -40, ft1: 140, ft2: 140, hi: 'A', p: [['bar', 'hand1']] }],
  'b_hefesto': [{ t: 172, h: 0, a1: -168, f1: -168, l1: 8, s1: 4, l2: 4, s2: 0, ft1: 40, ft2: 40, nf: 1, at: ['hand1', 116, 14], hi: 'A', p: [['bar', 'hand1']] }, pzX(PZB2.sup, { a1: -26, f1: -20, a2: -30, f2: -24, at: ['hand1', 108, 92] })],
  'b_ice-cream-maker': [pzX(PZB2.FL, {}), pzX(PZB2.top, {})],
  'b_vertical-pull': [pzX(PZB2.hang, {}), pzX(PZB2.top, {})],
  // ---- rings & curls ----
  'b_bodyweight-bicep-curl-rings': [{ t: 130, h: 0, a1: 130, f1: 130, l1: -50, s1: -50, ft1: 130, ft2: 130, hi: 'A', p: [['rings', 'hand1']] }, { t: 150, h: 0, a1: 100, f1: -150, l1: -30, s1: -30, ft1: 150, ft2: 150, hi: 'A', p: [['rings', 'hand1']] }],
  'b_ring-face-pull': [{ t: 130, h: 0, a1: 130, f1: 130, l1: -50, s1: -50, ft1: 130, ft2: 130, hi: 'A', p: [['rings', 'hand1']] }, { t: 150, h: 0, a1: 150, f1: -170, l1: -30, s1: -30, ft1: 150, ft2: 150, hi: 'A', p: [['rings', 'hand1']] }],
  'b_ring-fly': [pzX(PZB.plank, { dy: -10, hi: 'A', p: [['rings', 'hand1']] }), pzX(PZB.plank, { a1: 45, f1: 45, dy: -4, hi: 'A', p: [['rings', 'hand1'], ['arrow', 'hand1', 16, 0, 8, -6]] })],
  'b_ring-support-hold': [pzRg(PZB2.sup, 1), { fv: 1, t: 180, h: 0, a1: 4, f1: 0, a2: -4, f2: 0, l1: 3, l2: -3, nf: 1, at: ['hand1', 133, 90], hi: 'A', p: [['rings', 'hand1'], ['rings', 'hand2']] }],
  'b_ring-turned-out-support': [{ fv: 1, t: 180, h: 0, a1: 4, f1: 0, a2: -4, f2: 0, l1: 3, l2: -3, nf: 1, at: ['hand1', 133, 90], hi: 'A', p: [['rings', 'hand1'], ['rings', 'hand2']] }, { fv: 1, t: 180, h: 0, a1: 14, f1: 14, a2: -14, f2: -14, l1: 3, l2: -3, nf: 1, at: ['hand1', 140, 90], hi: 'A', p: [['rings', 'hand1'], ['rings', 'hand2'], ['arrow', 'elb1', 10, 0, 6, 0]] }],
  'b_iron-cross': [{ fv: 1, t: 180, h: 0, a1: 4, f1: 0, a2: -4, f2: 0, l1: 3, l2: -3, nf: 1, at: ['hand1', 133, 90], hi: 'A', p: [['rings', 'hand1'], ['rings', 'hand2']] }, { fv: 1, t: 180, h: 0, a1: 92, f1: 92, a2: -92, f2: -92, l1: 2, l2: -2, nf: 1, at: ['hand1', 174, 40], hi: 'A', p: [['rings', 'hand1'], ['rings', 'hand2']] }],
  'b_maltese': [pzX(PZB.fullPl, { nf: 1, at: ['hand1', 150, 120], p: [['rings', 'hand1']] }), pzX(PZB.fullPl, { a1: -62, f1: -62, nf: 1, at: ['hand1', 116, 118], p: [['rings', 'hand1']] })],
  'b_victorian': [pzX(PZB2.BL, { nf: 1, at: ['hand1', 112, 40], p: [['rings', 'hand1']] }), pzX(PZB2.BL, { a1: 116, f1: 116, nf: 1, at: ['hand1', 136, 100], p: [['rings', 'hand1']] })],
  'b_skin-the-cat': [pzRg(PZB2.hang, 1), pzX(PZB2.inv, { l1: -40, s1: -40, l2: -36, s2: -36, ft1: -40, ft2: -36, p: [['rings', 'hand1'], ['arrow', 'toe1', -14, 14, -6, 0]] })],
  'b_german-hang': [pzX(PZB2.inv, { l1: -40, s1: -40, l2: -36, s2: -36, ft1: -40, ft2: -36, p: [['rings', 'hand1']] }), { t: 150, h: 10, a1: -150, f1: -150, l1: 20, s1: 0, l2: 14, s2: -6, ft1: 60, ft2: 60, nf: 1, at: ['hand1', 104, 20], hi: 'A', p: [['rings', 'hand1']] }],
  // ---- levers & flags ----
  'b_tuck-front-lever': [pzX(PZB2.hang, {}), pzX(PZB2.FL, pzTuckFL)],
  'b_advanced-tuck-front-lever': [pzX(PZB2.FL, pzTuckFL), pzX(PZB2.FL, pzAdvFL)],
  'b_one-leg-front-lever': [pzX(PZB2.FL, pzAdvFL), pzX(PZB2.FL, { l2: 180, s2: 90, ft2: 90 })],
  'b_straddle-front-lever': [pzX(PZB2.FL, { l2: 180, s2: 90, ft2: 90 }), pzX(PZB2.FL, pzStrad)],
  'b_full-front-lever': [pzX(PZB2.FL, pzStrad), pzX(PZB2.FL, {})],
  'b_front-lever-raise': [pzX(PZB2.inv, {}), pzX(PZB2.FL, { p: [['bar', 'hand1'], ['arrow', 'toe1', 0, 22, -4, -26]] })],
  'b_front-lever-row': [pzX(PZB2.FL, {}), pzX(PZB2.FL, { a1: 96, f1: 160, at: ['hand1', 112, 30] })],
  'b_tuck-front-lever-row': [pzX(PZB2.FL, pzTuckFL), pzX(PZB2.FL, Object.assign({ a1: 96, f1: 160, at: ['hand1', 112, 30] }, pzTuckFL))],
  'b_front-lever-pull-up': [pzX(PZB2.FL, {}), pzX(PZB2.FL, { a1: 120, f1: 176, at: ['hand1', 104, 30] })],
  'b_tuck-back-lever': [pzX(PZB2.inv, { l1: 40, s1: -100, l2: 40, s2: -100, ft1: -100, ft2: -100 }), pzX(PZB2.BL, pzTuckBL)],
  'b_advanced-tuck-back-lever': [pzX(PZB2.BL, pzTuckBL), pzX(PZB2.BL, pzAdvBL)],
  'b_straddle-back-lever': [pzX(PZB2.BL, pzAdvBL), pzX(PZB2.BL, pzStrad)],
  'b_full-back-lever': [pzX(PZB2.BL, pzStrad), pzX(PZB2.BL, {})],
  'b_back-lever-pull-up': [pzX(PZB2.BL, {}), pzX(PZB2.inv, { p: [['bar', 'hand1'], ['arrow', 'toe1', 0, -20, 12, 10]] })],
  'b_human-flag-tuck': [pzX(pzFlagT, { l1: 150, s1: 20, l2: 30, s2: 160, p: [['wall', 'hand1', 0]] }), pzX(pzFlagT, { l1: 120, s1: -150, l2: 60, s2: -30, p: [['wall', 'hand1', 0]] })],
  'b_human-flag': [pzX(pzFlagT, { l1: 112, s1: 112, l2: 68, s2: 68, p: [['wall', 'hand1', 0]] }), pzX(pzFlagT, { p: [['wall', 'hand1', 0]] })],
});

const PZB3 = {
  st: { t: 180, h: 0, a1: 8, f1: 8, a2: -8, f2: -8, l1: 0, s1: 0, l2: 0, s2: 0 },
  sq: { t: 140, h: 10, a1: 92, f1: 92, a2: 88, f2: 88, l1: 80, s1: -18, l2: 80, s2: -18, ft1: 90, ft2: 90 },
  lunge: { t: 180, h: 0, a1: 6, f1: 6, a2: -6, f2: -6, l1: 84, s1: 0, l2: -18, s2: -86, ft1: 90, ft2: 0, lv: ['toe1', 'knee2', 'a', 2] },
  supPP: { t: 180, h: 0, a1: 2, f1: 2, l1: 90, s1: 90, l2: 90, s2: 90, ft1: 90, ft2: 90, at: ['hand1', 132, 128], hi: 't', p: [['pp', 'hand1']] },
  back: { t: 90, h: 0, a1: -90, f1: -90, l1: -90, s1: -90, ft1: 180, ft2: 180 }, // lying face up, head right
  hb: { t: 90, h: 0, a1: -80, f1: -80, l1: -130, s1: 0, l2: -130, s2: 0, ft1: 90, ft2: 90 }, // lying, knees bent
  fvHang: { fv: 1, t: 180, h: 0, a1: 164, f1: 164, a2: 196, f2: 196, l1: 3, l2: -3, nf: 1, at: ['hand1', 132, 14], hi: 't', p: [['hbar', 'hand1', 40, 0]] },
  top: { fv: 1, t: 180, nf: 1, hi: 't' }, // top-down views (lying), no floor line
  run1: { t: 172, h: 0, a1: -40, f1: 60, a2: 50, f2: 140, l1: 60, s1: -10, l2: -40, s2: -100, ft1: 90, ft2: -10, hi: 'L' },
  run2: { t: 172, h: 0, a1: 50, f1: 140, a2: -40, f2: 60, l1: -40, s1: -100, l2: 60, s2: -10, ft1: -10, ft2: 90, hi: 'L' },
};
const pzKOT = { t: 170, h: 0, a1: 20, f1: 20, a2: 10, f2: 10, l1: 20, s1: -28, l2: 20, s2: -28 };
Object.assign(PZ_POSES, {
  // ---- legs ----
  'b_hindu-squat': [pzX(PZB3.st, { a1: 90, f1: 90, a2: 90, f2: 90, ft1: 60, ft2: 60 }), pzX(PZB3.sq, { t: 150, a1: -30, f1: -30, a2: -34, f2: -34, l1: 86, s1: -40, l2: 86, s2: -40, ft1: 40, ft2: 40 })],
  'b_reverse-lunge': [pzX(PZB3.st, {}), pzX(PZB3.lunge, { p: [['arrow', 'knee2', -20, 0, -8, -10]] })],
  'b_jumping-lunge': [pzX(PZB3.lunge, {}), { t: 180, h: 0, a1: 40, f1: 80, a2: -40, f2: 0, l1: 50, s1: -10, l2: -30, s2: -90, ft1: 80, ft2: 0, hi: 'L', dy: -20, p: [['arrow', 'hip', 0, -16, 16, 0]] }],
  'b_bodyweight-bulgarian-split-squat': [{ t: 180, h: 0, a1: 6, f1: 6, l1: 14, s1: -4, l2: -24, s2: -110, ft2: -160, hi: 'L', lv: ['toe1', 'toe2', 'a', 30], p: [['box', 'toe2', -30, 36, 1]] }, { t: 176, h: 0, a1: 6, f1: 6, l1: 82, s1: 4, l2: -10, s2: -90, ft2: -160, hi: 'L', lv: ['toe1', 'toe2', 'a', 30], p: [['box', 'toe2', -30, 36, 1]] }],
  'b_single-leg-romanian-deadlift-bodyweight': [pzX(PZB3.st, { l2: -12, s2: -40, ft2: 30 }), { t: 96, h: 0, a1: 0, f1: 0, a2: 6, f2: 6, l1: 8, s1: 0, l2: -88, s2: -88, ft2: 0, hi: 'L' }],
  'b_assisted-nordic-curl': [{ t: 180, h: 0, a1: 10, f1: 30, l1: 0, s1: -90, l2: 0, s2: -90, ft1: -90, ft2: -90, hi: 'L', p: [['line', 54, 144, 66, 144]] }, { t: 146, h: 0, a1: 80, f1: 60, l1: -34, s1: -90, l2: -34, s2: -90, ft1: -90, ft2: -90, lv: ['knee1', 'ank1', 'a'], hi: 'L', p: [['arrow', 'head', 8, 14, 8, 6]] }],
  'b_duck-walk': [pzX(PZB3.sq, { t: 160, a1: 60, f1: 90, l1: 100, s1: -10, l2: 60, s2: -60, ft2: 40 }), pzX(PZB3.sq, { t: 160, a1: 60, f1: 90, l1: 60, s1: -60, ft1: 40, l2: 100, s2: -10 })],
  'b_natural-leg-extension': [{ t: 180, h: 0, a1: 90, f1: 90, l1: 0, s1: -90, l2: 0, s2: -90, ft1: -90, ft2: -90, hi: 'L' }, { t: 214, h: 0, a1: 120, f1: 120, l1: 34, s1: -90, l2: 34, s2: -90, ft1: -90, ft2: -90, lv: ['knee1', 'ank1', 'a'], hi: 'L' }],
  'b_close-squat': [pzX(PZB3.st, { a1: 90, f1: 90, a2: 90, f2: 90, l2: 0, s2: 0 }), pzX(PZB3.sq, {})],
  'b_uneven-squat': [pzX(PZB3.st, { a1: 90, f1: 90, a2: 90, f2: 90, l1: 20, s1: -10, lv: ['toe2', 'toe1', 'a', 14], p: [['box', 'toe1', -18, 26, 1]] }), pzX(PZB3.sq, { l1: 96, s1: -10, lv: ['toe2', 'toe1', 'a', 14], p: [['box', 'toe1', -18, 26, 1]] })],
  'b_half-one-leg-squat': [pzX(PZB3.st, { a1: 90, f1: 90, a2: 90, f2: 90, l2: 30, s2: 30, ft2: 90 }), { t: 158, h: 0, a1: 90, f1: 90, a2: 88, f2: 88, l1: 50, s1: -24, l2: 74, s2: 74, ft1: 90, ft2: 74, hi: 'L' }],
  'b_assisted-squat': [pzX(PZB3.st, { a1: 70, f1: 90, a2: 66, f2: 90, p: [['wall', 'hand1', 4]] }), pzX(PZB3.sq, { t: 150, a1: 60, f1: 80, a2: 56, f2: 76, p: [['wall', 'hand1', 4]] })],
  'b_patrick-step': [{ t: 180, h: 0, a1: 20, f1: 20, l1: 0, s1: 0, l2: 2, s2: 2, ft2: 90, hi: 'L', at: ['toe1', 108, 108], p: [['box', 'toe1', -56, 52, 0]] }, { t: 176, h: 0, a1: 30, f1: 30, l1: 40, s1: -30, l2: 10, s2: 10, ft2: 60, hi: 'L', at: ['toe1', 108, 108], p: [['box', 'toe1', -56, 52, 0]] }],
  'b_kot-calf-raise': [pzX(pzKOT, { hi: 'L' }), pzX(pzKOT, { hi: 'L', ft1: 160, ft2: 160, s1: -18, s2: -18, p: [['arrow', 'ank1', 0, -14, -10, 0]] })],
  'b_fhl-calf-raise': [{ t: 180, h: 0, a1: 10, f1: 10, l1: 0, s1: 0, ft1: 110, ft2: 110, hi: 'L', at: ['toe1', 130, 116], p: [['box', 'toe1', -48, 46, 0]] }, { t: 180, h: 0, a1: 10, f1: 10, l1: 0, s1: 0, ft1: 30, ft2: 30, hi: 'L', at: ['toe1', 130, 116], p: [['box', 'toe1', -48, 46, 0], ['arrow', 'ank1', 0, -12, -10, 0]] }],
  'b_tibialis-raise': [{ t: 165, h: 0, a1: 0, f1: 0, l1: 12, s1: 12, ft1: 100, ft2: 100, hi: 'L', lv: ['toe1', 'ank1', 'a', 0], p: [['wall', 'head', -14]] }, { t: 165, h: 0, a1: 0, f1: 0, l1: 12, s1: 12, ft1: 150, ft2: 150, hi: 'L', p: [['wall', 'head', -14], ['arrow', 'toe1', 0, -12, 4, -4]] }],
  'b_elephant-walk': [{ t: 44, h: 0, a1: -4, f1: -4, l1: -6, s1: -6, l2: 24, s2: -24, ft1: 90, ft2: 90, hi: 'L', lv: ['hand1', 'toe1', 'a'] }, { t: 44, h: 0, a1: -4, f1: -4, l1: 24, s1: -24, l2: -6, s2: -6, ft1: 90, ft2: 90, hi: 'L', lv: ['hand1', 'toe2', 'a'] }],
  'b_couch-stretch': [{ t: 150, h: 0, a1: 40, f1: 0, l1: 80, s1: 0, l2: -10, s2: 180, ft2: 180, hi: 'L', lv: ['toe1', 'knee2', 'a'], p: [['wall', 'toe2', -4]] }, { t: 180, h: 0, a1: 60, f1: 40, l1: 80, s1: 0, l2: -10, s2: 180, ft2: 180, hi: 'L', lv: ['toe1', 'knee2', 'a'], p: [['wall', 'toe2', -4]] }],
  'b_knee-tuck': [{ t: 214, h: 0, a1: -24, f1: -24, l1: 100, s1: 100, ft1: 100, ft2: 100, hi: 't' }, { t: 204, h: 0, a1: -24, f1: -24, l1: 150, s1: 50, ft1: 50, ft2: 50, hi: 't' }],
  // ---- core ----
  'b_tuck-l-sit': [pzX(PZB3.supPP, { l1: 104, s1: 0, l2: 104, s2: 0, ft1: 90, ft2: 90, at: ['hand1', 132, 120] }), pzX(PZB3.supPP, { l1: 140, s1: 0, l2: 140, s2: 0, ft1: 60, ft2: 60 })],
  'b_one-leg-l-sit': [pzX(PZB3.supPP, { l1: 140, s1: 0, l2: 140, s2: 0, ft1: 60, ft2: 60 }), pzX(PZB3.supPP, { l2: 140, s2: 0, ft2: 60 })],
  'b_l-sit-hanging': [{ t: 180, h: 0, a1: 166, f1: 166, a2: 172, f2: 172, l1: 4, s1: 0, l2: -4, s2: -6, ft1: 40, ft2: 40, nf: 1, at: ['hand1', 120, 14], hi: 't', p: [['bar', 'hand1']] }, { t: 180, h: 0, a1: 166, f1: 166, a2: 172, f2: 172, l1: 90, s1: 90, ft1: 90, ft2: 90, nf: 1, at: ['hand1', 120, 14], hi: 't', p: [['bar', 'hand1']] }],
  'b_v-sit': [pzX(PZB3.supPP, {}), pzX(PZB3.supPP, { t: 200, a1: -10, f1: -10, l1: 140, s1: 140, l2: 140, s2: 140, ft1: 140, ft2: 140, at: ['hand1', 126, 128] })],
  'b_straddle-l-sit': [pzX(PZB3.supPP, {}), { fv: 1, t: 180, h: 0, a1: 4, f1: 4, a2: -4, f2: -4, l1: 94, s1: 94, l2: -94, s2: -94, at: ['hand1', 138, 128], hi: 't', p: [['pp', 'hand1'], ['pp', 'hand2']] }],
  'b_manna-progression': [pzX(PZB3.supPP, {}), pzX(PZB3.supPP, { t: 214, a1: -24, f1: -24, l1: 154, s1: 154, l2: 154, s2: 154, ft1: 154, ft2: 154, at: ['hand1', 104, 128] })],
  'b_knees-to-elbows': [{ t: 180, h: 0, a1: 166, f1: 166, a2: 172, f2: 172, l1: 4, s1: 0, l2: -4, s2: -6, ft1: 40, ft2: 40, nf: 1, at: ['hand1', 120, 14], hi: 't', p: [['bar', 'hand1']] }, { t: 196, h: 0, a1: 150, f1: 170, l1: 160, s1: 30, l2: 160, s2: 30, ft1: 60, ft2: 60, nf: 1, at: ['hand1', 120, 14], hi: 't', p: [['bar', 'hand1']] }],
  'b_windshield-wiper': [pzX(PZB3.fvHang, { l1: 140, s1: 140, l2: 150, s2: 150, p: [['hbar', 'hand1', 40, 0], ['arrow', 'ank1', -30, 30, 0, 8]] }), pzX(PZB3.fvHang, { l1: -150, s1: -150, l2: -140, s2: -140 })],
  'b_hanging-windshield-wiper': [pzX(PZB3.fvHang, { l1: 140, s1: 140, l2: 150, s2: 150, p: [['hbar', 'hand1', 40, 0], ['arrow', 'ank1', -30, 30, 0, 8]] }), pzX(PZB3.fvHang, { l1: -150, s1: -150, l2: -140, s2: -140 })],
  'b_lying-windshield-wiper': [pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -90, s1: -90, l2: -90, s2: -90, p: [['arrow', 'ank1', 0, 22, -10, 8]] }), pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -40, s1: -40, l2: -46, s2: -46 })],
  'b_dragon-flag-negative': [{ t: 6, h: 90, a1: 150, f1: 90, l1: 178, s1: 178, ft1: 178, ft2: 178, hi: 't', at: ['sh', 70, 116], p: [['box', 'sh', -40, 150, 6]] }, { t: 76, h: 90, a1: 150, f1: 90, l1: -104, s1: -104, ft1: -104, ft2: -104, hi: 't', at: ['sh', 70, 116], p: [['box', 'sh', -40, 150, 6], ['arrow', 'toe1', 0, 20, 6, 0]] }],
  'b_tuck-dragon-flag': [{ t: 6, h: 90, a1: 150, f1: 90, l1: 150, s1: 0, ft1: 60, ft2: 60, hi: 't', at: ['sh', 70, 116], p: [['box', 'sh', -40, 150, 6]] }, { t: 76, h: 90, a1: 150, f1: 90, l1: -50, s1: -160, ft1: -160, ft2: -160, hi: 't', at: ['sh', 70, 116], p: [['box', 'sh', -40, 150, 6]] }],
  'b_dragon-flag-hold': [{ t: 6, h: 90, a1: 150, f1: 90, l1: 178, s1: 178, ft1: 178, ft2: 178, hi: 't', at: ['sh', 70, 116], p: [['box', 'sh', -40, 150, 6]] }, { t: 70, h: 90, a1: 150, f1: 90, l1: -110, s1: -110, ft1: -110, ft2: -110, hi: 't', at: ['sh', 70, 116], p: [['box', 'sh', -40, 150, 6]] }],
  'b_plank-to-push-up': [pzX(PZB.plank, { a1: 0, f1: 92, lv: ['elb1', 'toe1', 'a'], hi: 't' }), pzX(PZB.plank, { hi: 't' })],
  'b_reverse-plank': [{ t: 160, h: 0, a1: -20, f1: -20, l1: 90, s1: 90, ft1: 180, ft2: 180, hi: 't', lv: ['hand1', 'ank1', 'a'] }, { t: 102, h: -20, a1: -6, f1: -6, l1: -78, s1: -78, ft1: 180, ft2: 180, hi: 't', lv: ['hand1', 'ank1', 'a'] }],
  'b_hanging-knee-raise-twist': [pzX(PZB3.fvHang, {}), pzX(PZB3.fvHang, { l1: 130, s1: 10, l2: 140, s2: 20 })],
  'b_back-bridge': [pzX(PZB3.hb, { a1: 150, f1: 20, p: [] }), { t: 56, h: 0, a1: 16, f1: 16, a2: 12, f2: 12, l1: -48, s1: 4, l2: -48, s2: 4, ft1: 90, ft2: 90, hi: 't', lv: ['hand1', 'ank1', 'a'] }],
  'b_wheel-pose-full-bridge': [{ t: 66, h: 0, a1: -110, f1: -110, l1: -118, s1: 0, l2: -118, s2: 0, ft1: 90, ft2: 90, hi: 't', lv: ['sh', 'ank1', 'a', -6] }, { t: 56, h: 0, a1: 16, f1: 16, a2: 12, f2: 12, l1: -48, s1: 4, l2: -48, s2: 4, ft1: 90, ft2: 90, hi: 't', lv: ['hand1', 'ank1', 'a'] }],
  'b_short-bridge': [pzX(PZB3.hb, { hi: 't' }), { t: 66, h: 0, a1: -110, f1: -110, l1: -118, s1: 0, l2: -118, s2: 0, ft1: 90, ft2: 90, hi: 't', lv: ['sh', 'ank1', 'a', -6] }],
  'b_straight-bridge': [{ t: 160, h: 0, a1: -20, f1: -20, l1: 90, s1: 90, ft1: 180, ft2: 180, hi: 't', lv: ['hand1', 'ank1', 'a'] }, { t: 102, h: -20, a1: -6, f1: -6, l1: -78, s1: -78, ft1: 180, ft2: 180, hi: 't', lv: ['hand1', 'ank1', 'a'] }],
  'b_angled-bridge': [{ t: 160, h: 0, a1: -20, f1: -20, l1: 70, s1: 0, ft1: 90, ft2: 90, hi: 't', lv: ['hand1', 'ank1', 'a', -30], p: [['box', 'hand1', -30, 40, 2]] }, { t: 70, h: 0, a1: 0, f1: 0, l1: -60, s1: 0, ft1: 90, ft2: 90, hi: 't', lv: ['hand1', 'ank1', 'a', -30], p: [['box', 'hand1', -20, 40, 2]] }],
  'b_head-bridge': [pzX(PZB3.hb, { a1: 150, f1: 20, hi: 't' }), { t: 40, h: 0, a1: 60, f1: -10, l1: -60, s1: 0, l2: -60, s2: 0, ft1: 90, ft2: 90, hi: 't', lv: ['head', 'ank1', 'a', -9] }],
  'b_seated-twist': [{ t: 180, h: 0, a1: 90, f1: 90, a2: 90, f2: 90, l1: 90, s1: 90, ft1: 180, ft2: 180, hi: 't' }, { t: 180, h: 0, a1: -60, f1: -100, a2: 70, f2: 40, l1: 90, s1: 90, ft1: 180, ft2: 180, hi: 't' }],
  'b_lying-twist': [pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -120, s1: -60, l2: -120, s2: -60 }), pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -50, s1: -120, l2: -40, s2: -110, p: [['arrow', 'knee1', 0, 18, 0, 6]] })],
  'b_straight-leg-twist': [pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -90, s1: -90, l2: -90, s2: -90 }), pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -10, s1: -10, l2: -16, s2: -16 })],
  'b_full-twist': [pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -30, s1: -30, l2: -36, s2: -36 }), pzX(PZB3.top, { t: 90, a1: 0, f1: 0, a2: 180, f2: 180, l1: -150, s1: -150, l2: -144, s2: -144 })],
  'b_kip-up': [{ t: 80, h: 0, a1: 160, f1: 0, l1: 170, s1: 120, l2: 170, s2: 120, ft1: 120, ft2: 120, hi: 't', lv: ['sh', 'hand1', 'a'] }, pzX(PZB3.sq, { t: 160, a1: 120, f1: 120, a2: 116, f2: 116, hi: 't', p: [['arrow', 'hip', 0, -18, -20, 0]] })],
  // ---- conditioning ----
  'b_burpee-pull-up': [pzX(PZB.plank, { hi: '' }), { t: 174, h: 0, a1: 32, f1: 160, a2: 26, f2: 164, l1: 10, s1: -6, l2: 4, s2: -12, ft1: 40, ft2: 40, at: ['hand1', 120, 34], p: [['bar', 'hand1']], hi: '' }],
  'b_burpee-box-jump': [pzX(PZB.plank, { hi: '' }), pzX(PZB3.sq, { t: 150, a1: 60, f1: 80, hi: 'L', dy: -40, p: [['box', 'toe1', -36, 48, 0]] })],
  'b_shadow-boxing': [{ t: 176, h: 0, a1: 40, f1: 160, a2: 30, f2: 165, l1: 14, s1: 4, l2: -16, s2: -10, ft1: 90, ft2: 70, hi: 'A' }, { t: 172, h: 0, a1: 92, f1: 92, a2: 30, f2: 165, l1: 18, s1: 8, l2: -20, s2: -14, ft1: 90, ft2: 70, hi: 'A' }],
  'b_sprint': [pzX(PZB3.run1, {}), pzX(PZB3.run2, {})],
  'b_hill-sprint': [pzX(PZB3.run1, { t: 160, nf: 1, dy: -24, p: [['slope', 0, 40]] }), pzX(PZB3.run2, { t: 160, nf: 1, dy: -24, p: [['slope', 0, 40]] })],
});

const PZB4 = {
  quad: { t: 90, h: 0, a1: 0, f1: 0, a2: 0, f2: 0, l1: 0, s1: -90, l2: 0, s2: -90, ft1: -90, ft2: -90, lv: ['hand1', 'knee1', 'al'], hi: '' },
  halfK: { t: 180, h: 0, a1: 30, f1: 60, l1: 84, s1: 0, l2: -4, s2: -90, ft1: 90, ft2: -90, lv: ['toe1', 'knee2', 'a', 2], hi: 'L' },
  prone: { t: 90, h: 0, a1: 90, f1: 90, l1: -90, s1: -90, ft1: -90, ft2: -90, hi: '' },
  supine: { t: 90, h: 0, a1: -90, f1: -90, l1: -90, s1: -90, ft1: 180, ft2: 180, hi: '' },
  dd: { t: 40, h: 0, a1: 40, f1: 40, l1: -40, s1: -40, l2: -40, s2: -40, ft1: 50, ft2: 50, lv: ['hand1', 'toe1', 'a'], hi: '' },
  top: { fv: 1, nf: 1, t: 90, a1: 0, f1: 0, a2: 180, f2: 180, hi: '' },
  sit: { t: 180, h: 0, a1: 30, f1: 60, a2: 30, f2: 60, l1: 90, s1: 90, ft1: 180, ft2: 180, hi: '' },
};
Object.assign(PZ_POSES, {
  'b_thruster': [{ t: 150, h: 10, a1: 30, f1: 160, l1: 80, s1: -18, l2: 80, s2: -18, ft1: 90, ft2: 90, hi: '', p: [['plate', 'hand1', 11]] }, { t: 180, h: 0, a1: 168, f1: 172, a2: 172, f2: 176, l1: 0, s1: 0, hi: 'A', dy: 0, p: [['plate', 'hand1', 9]] }],
  // ---- mobility ----
  'b_ankle-rocks-knee-to-wall': [pzX(PZB4.halfK, { p: [['wall', 'toe1', 12]] }), pzX(PZB4.halfK, { l1: 74, s1: 30, p: [['wall', 'toe1', 12], ['arrow', 'knee1', 10, 0, 4, -8]] })],
  'b_90-90-hip-switch': [{ t: 180, h: 0, a1: 30, f1: 40, a2: -30, f2: -40, l1: 90, s1: 0, l2: -150, s2: -90, ft1: 90, ft2: -90, hi: 'L', lv: ['hip', 'ank1', 'a', -14] }, { t: 180, h: 0, a1: 30, f1: 40, a2: -30, f2: -40, l1: 150, s1: 90, l2: -90, s2: 0, ft1: 90, ft2: -90, hi: 'L', lv: ['hip', 'ank2', 'a', -14], p: [['arrow', 'knee1', 0, -14, 0, -6]] }],
  'b_90-90-hip-hold': [{ t: 180, h: 0, a1: 30, f1: 40, a2: -30, f2: -40, l1: 90, s1: 0, l2: -150, s2: -90, ft1: 90, ft2: -90, hi: 'L', lv: ['hip', 'ank1', 'a', -14] }, { t: 130, h: 0, a1: 60, f1: 30, a2: 50, f2: 20, l1: 90, s1: 0, l2: -150, s2: -90, ft1: 90, ft2: -90, hi: 'L', lv: ['hip', 'ank1', 'a', -14] }],
  'b_hip-cars': [{ t: 180, h: 0, a1: 40, f1: 40, l1: 0, s1: 0, l2: 90, s2: 0, ft2: 90, hi: 'L', p: [['wall', 'hand1', 2]] }, { fv: 1, t: 180, h: 0, a1: 30, f1: 30, a2: -20, f2: -20, l1: -4, s1: -4, l2: -100, s2: -10, hi: 'L', p: [['arrow', 'knee2', 0, -16, -8, 0]] }],
  'b_neck-cars': [{ fv: 1, t: 180, h: -32, a1: 6, f1: 6, a2: -6, f2: -6, l1: 4, l2: -4, p: [['arrow', 'head', 26, 6, 10, -14]] }, { fv: 1, t: 180, h: 32, a1: 6, f1: 6, a2: -6, f2: -6, l1: 4, l2: -4 }],
  'b_chin-tucks': [pzX(PZB3.st, { h: 22, hi: '' }), pzX(PZB3.st, { h: -10, hi: '', p: [['arrow', 'head', -12, 0, 14, 0]] })],
  'b_quadruped-wrist-rocks': [pzX(PZB4.quad, {}), pzX(PZB4.quad, { a1: -26, f1: -26, a2: -26, f2: -26, p: [['arrow', 'sh', 14, 0, 6, -10]] })],
  'b_wrist-flexor-stretch': [pzX(PZB4.quad, { a1: 10, f1: 10, a2: 10, f2: 10 }), pzX(PZB4.quad, { t: 76, a1: 22, f1: 22, a2: 22, f2: 22, l1: 40, s1: -90, l2: 40, s2: -90, p: [['arrow', 'hip', -14, 0, -6, -10]] })],
  'b_thread-the-needle': [pzX(PZB4.quad, { a2: 180, f2: 180 }), pzX(PZB4.quad, { t: 100, h: 30, a1: -84, f1: -90, a2: 10, f2: 10, lv: ['hand2', 'knee1', 'a'] })],
  'b_open-book-rotation': [pzX(PZB4.top, { a1: -10, f1: -10, a2: -14, f2: -14, l1: 20, s1: -70, l2: 20, s2: -70 }), pzX(PZB4.top, { a1: -10, f1: -10, a2: 175, f2: 175, l1: 20, s1: -70, l2: 20, s2: -70, p: [['arrow', 'hand2', 0, -16, 0, -4]] })],
  'b_thoracic-extension-foam-roller': [{ t: 96, h: 30, a1: 140, f1: 30, l1: -130, s1: 0, l2: -130, s2: 0, ft1: 90, ft2: 90, hi: '', lv: ['hip', 'ank1', 'a', -6], p: [['roller', 'sh', -12, 10]] }, { t: 80, h: 30, a1: 120, f1: 30, l1: -130, s1: 0, l2: -130, s2: 0, ft1: 90, ft2: 90, hi: '', lv: ['hip', 'ank1', 'a', -6], p: [['roller', 'sh', -14, 8], ['arrow', 'head', 0, 12, 4, 4]] }],
  'b_band-shoulder-dislocates': [{ fv: 1, t: 180, h: 0, a1: 40, f1: 40, a2: -40, f2: -40, l1: 4, l2: -4, hi: 'A', p: [['band', 'hand1', 'hand2']] }, { fv: 1, t: 180, h: 0, a1: 140, f1: 140, a2: -140, f2: -140, l1: 4, l2: -4, hi: 'A', p: [['band', 'hand1', 'hand2']] }],
  'b_wall-slides': [{ fv: 1, t: 180, h: 0, a1: 70, f1: 170, a2: -70, f2: -170, l1: 4, l2: -4, hi: 'A' }, { fv: 1, t: 180, h: 0, a1: 150, f1: 160, a2: -150, f2: -160, l1: 4, l2: -4, hi: 'A', p: [['arrow', 'hand1', 0, -14, 8, 0]] }],
  'b_adductor-rock-back': [pzX(PZB4.quad, { hi: 'L', l2: 0, s2: -90 }), pzX(PZB4.quad, { hi: 'L', t: 110, a1: 30, f1: 30, a2: 30, f2: 30, l1: 30, s1: -90, l2: 30, s2: -90, p: [['arrow', 'hip', -16, 0, -6, -10]] })],
  'b_pigeon-stretch': [{ t: 170, h: 0, a1: 10, f1: 10, l1: 92, s1: -90, l2: -92, s2: -92, ft1: -90, ft2: -90, hi: 'L', lv: ['knee1', 'ank2', 'a'] }, { t: 98, h: 0, a1: 90, f1: 90, l1: 92, s1: -90, l2: -92, s2: -92, ft1: -90, ft2: -90, hi: 'L', lv: ['knee1', 'ank2', 'a'] }],
  'b_figure-4-stretch': [{ t: 90, h: 0, a1: -90, f1: -90, l1: -150, s1: 120, l2: -130, s2: 0, ft1: 120, ft2: 90, hi: 'L', lv: ['sh', 'ank2', 'a', -6] }, { t: 90, h: 0, a1: -140, f1: -150, l1: -170, s1: 100, l2: -160, s2: -100, ft1: 100, ft2: 0, hi: 'L', lv: ['sh', 'hip', 'a'] }],
  'b_lizard-stretch': [pzX(PZB4.halfK, { t: 150, a1: 10, f1: 10, l1: 88, s1: 4, l2: -40, s2: -90, ft2: -90 }), pzX(PZB4.halfK, { t: 112, a1: -30, f1: 70, l1: 92, s1: 8, l2: -60, s2: -90, ft2: -90, lv: ['toe1', 'knee2', 'a', 2] })],
  'b_standing-hamstring-sweep': [pzX(PZB3.st, { l1: 20, s1: 20, ft1: 160, l2: -8, s2: -8, hi: 'L' }), { t: 112, h: 0, a1: 10, f1: 30, a2: -10, f2: 10, l1: 20, s1: 20, ft1: 160, l2: -14, s2: -6, hi: 'L', p: [['arrow', 'hand1', 0, 14, 12, 0]] }],
  'b_jefferson-curl': [pzX(PZB3.st, { at: ['toe1', 130, 110], p: [['box', 'toe1', -44, 44, 0]] }), { t: 14, h: -40, a1: 10, f1: 10, l1: 0, s1: 0, hi: 't', at: ['toe1', 130, 110], p: [['box', 'toe1', -44, 44, 0]] }],
  'b_puppy-pose': [pzX(PZB4.quad, {}), { t: 58, h: 0, a1: 96, f1: 92, l1: 0, s1: -90, l2: 0, s2: -90, ft1: -90, ft2: -90, lv: ['hand1', 'knee1', 'al'], hi: 'A' }],
  'b_cobra-stretch': [pzX(PZB4.prone, { a1: 0, f1: 90, lv: ['elb1', 'toe1', 'a'] }), pzX(PZB4.prone, { t: 124, h: 10, a1: -8, f1: -8, l1: -90, s1: -90, lv: ['hand1', 'hip', 'a'] })],
  'b_supine-spinal-twist': [pzX(PZB4.top, { a1: 0, f1: 0, a2: 180, f2: 180, l1: -90, s1: -90, l2: -120, s2: -60 }), pzX(PZB4.top, { a1: 0, f1: 0, a2: 180, f2: 180, l1: -90, s1: -90, l2: -40, s2: -120, p: [['arrow', 'knee2', 0, 18, 0, 6]] })],
  'b_crocodile-breathing': [pzX(PZB4.prone, { a1: 120, f1: -100, h: 0, lv: ['hip', 'toe1', 'a', -2] }), pzX(PZB4.prone, { a1: 120, f1: -100, h: 0, lv: ['hip', 'toe1', 'a', -2], p: [['arrow', 'hip', 0, -10, 12, -6]] })],
  'b_90-90-breathing-feet-on-wall': [{ t: 90, h: 0, a1: -90, f1: -90, l1: -180, s1: -90, ft1: -180, ft2: -180, lv: ['sh', 'hip', 'a'], hi: '', p: [['wall', 'toe1', -2]] }, { t: 90, h: 0, a1: -90, f1: -90, l1: -180, s1: -90, ft1: -180, ft2: -180, lv: ['sh', 'hip', 'a'], hi: '', p: [['wall', 'toe1', -2], ['arrow', 'hip', 0, -10, 18, -8]] }],
  'b_seated-thoracic-twist': [pzX(PZB4.sit, { a1: 90, f1: -90, a2: 90, f2: -90 }), pzX(PZB4.sit, { a1: -80, f1: -60, a2: 90, f2: 90 })],
  'b_scorpion-stretch': [pzX(PZB4.prone, { a1: 0, f1: 0, a2: 0, f2: 0, h: 10, lv: ['hip', 'toe1', 'a', -2] }), pzX(PZB4.prone, { a1: 0, f1: 0, a2: 0, f2: 0, h: 10, l1: -150, s1: -40, ft1: -40, lv: ['hip', 'toe2', 'a', -2], p: [['arrow', 'toe1', 10, 10, 6, 0]] })],
  'b_downward-dog-calf-pedal': [pzX(PZB4.dd, { s1: -30, l1: -30, s2: -48, l2: -48, ft2: 40, lv: ['hand1', 'toe1', 'a'] }), pzX(PZB4.dd, { s1: -48, l1: -48, ft1: 40, s2: -30, l2: -30, lv: ['hand1', 'toe2', 'a'] })],
  'b_squat-to-stand': [{ t: 40, h: 0, a1: -4, f1: -4, l1: 4, s1: 4, ft1: 90, ft2: 90, hi: 'L', lv: ['hand1', 'ank1', 'a'] }, pzX(PZB3.sq, { t: 150, a1: 20, f1: -10, a2: 20, f2: -10, hi: 'L' })],
  'b_banded-ankle-distraction': [pzX(PZB4.halfK, { p: [['band', 'ank1', [24, 142]]] }), pzX(PZB4.halfK, { l1: 74, s1: 30, p: [['band', 'ank1', [24, 142]], ['arrow', 'knee1', 10, 0, 4, -8]] })],
  'b_bretzel-stretch': [pzX(PZB4.top, { a1: 0, f1: 0, a2: 0, f2: 0, l1: 40, s1: -60, l2: -40, s2: 90 }), pzX(PZB4.top, { a1: 0, f1: 0, a2: 175, f2: 175, l1: 40, s1: -60, l2: -40, s2: 90, p: [['arrow', 'hand2', 0, -14, 0, -4]] })],

  // ---- dips & support ----
  'b_straight-bar-dip': [pzX(PZB2.sup, { nf: 0, at: ['hand1', 124, 82] }), { t: 156, h: 0, a1: -84, f1: 4, a2: -88, f2: 0, l1: 10, s1: -60, l2: 6, s2: -64, ft1: -20, ft2: -20, at: ['hand1', 132, 82], hi: 'A', p: [['bar', 'hand1']] }],
  'b_korean-dip': [{ t: 178, h: 0, a1: -16, f1: -10, l1: 30, s1: 10, l2: 26, s2: 6, ft1: 60, ft2: 60, at: ['hand1', 112, 82], hi: 'A', p: [['bar', 'hand1']] }, { t: 168, h: 0, a1: -100, f1: 10, l1: 40, s1: 20, l2: 36, s2: 16, ft1: 70, ft2: 70, at: ['hand1', 104, 82], hi: 'A', p: [['bar', 'hand1']] }],
  'b_bulgarian-ring-dip': [{ t: 178, h: 0, a1: 2, f1: 2, l1: 10, s1: -60, l2: 6, s2: -64, ft1: -20, ft2: -20, nf: 1, at: ['hand1', 124, 82], hi: 'A', p: [['rings', 'hand1']] }, { t: 158, h: 0, a1: -96, f1: 8, l1: 10, s1: -60, l2: 6, s2: -64, ft1: -20, ft2: -20, nf: 1, at: ['hand1', 128, 72], hi: 'A', p: [['rings', 'hand1']] }],
  'b_top-of-muscle-up-hold': [pzX(PZB2.sup, { t: 160, a1: -120, f1: 40, a2: -124, f2: 36, l1: 20, s1: 10, l2: 14, s2: 4, at: ['hand1', 124, 70], p: [['bar', 'hand1']] }), pzX(PZB2.sup, {})],
  'b_horizontal-pull': [{ t: 125, h: 0, a1: 150, f1: 150, a2: 154, f2: 154, l1: -55, s1: -55, ft1: 125, ft2: 125, hi: 'A', p: [['bar', 'hand1']] }, { t: 125, h: 0, a1: 40, f1: 150, a2: 44, f2: 154, l1: -55, s1: -55, ft1: 125, ft2: 125, hi: 'A', p: [['bar', 'hand1']] }],
});

// ---- joint isometrics, balance, posture and neck (added Dec 10) ----
const PZB5 = {
  st: { t: 180, h: 0, a1: 10, f1: 10, a2: -10, f2: -10, l1: 0, s1: 0, l2: 0, s2: 0, hi: '' },
  sl: { t: 180, h: 0, a1: 14, f1: 14, a2: -14, f2: -14, l1: 0, s1: 0, l2: 62, s2: -6, ft2: 84, hi: 'L' },
  walk: { t: 180, h: 0, a1: -18, f1: -8, a2: 18, f2: 28, l1: 18, s1: 14, l2: -18, s2: -22, ft2: 30, hi: 'L' },
  hp: { t: 180, h: 0, a1: 6, f1: 90, a2: 26, f2: 84, l1: 0, s1: 0, l2: 0, s2: 0, hi: 'a' },
  seat: { t: 180, h: 0, a1: 10, f1: 80, l1: 90, s1: 0, l2: 90, s2: 0, ft1: 90, ft2: 90, hi: 'L' },
  quad: { t: 90, h: 0, a1: 0, f1: 0, a2: 0, f2: 0, l1: 0, s1: -90, l2: 0, s2: -90, ft1: -90, ft2: -90, lv: ['hand1', 'knee1', 'al'], hi: '' },
};
const pzHP = (dx, dy) => [pzX(PZB5.hp, {}), pzX(PZB5.hp, { p: [['arrow', 'hand1', dx, dy, 0, 0]] })];
const pzSL = (o, p) => [pzX(PZB5.st, Object.assign({ hi: 'L', p }, o || {})), pzX(PZB5.sl, Object.assign({ p }, o || {}))];
const pzPad = h => [['box', 'toe1', -16, 34, 0 - (h || 0)]];
Object.assign(PZ_POSES, {
  // wrist & forearm
  'b_isometric-wrist-flexion-hand-press': pzHP(0, -16),
  'b_isometric-wrist-extension-hand-press': pzHP(0, 16),
  'b_isometric-radial-deviation-hand-press': pzHP(0, -16),
  'b_isometric-ulnar-deviation-hand-press': pzHP(0, 16),
  'b_isometric-forearm-rotation-hand-press': pzHP(16, 0),
  'b_knuckle-plank-hold': [pzX(PZB5.quad, { hi: 'A' }), pzX(PZB.plank, { hi: 'A' })],
  'b_quadruped-wrist-lean-hold': [pzX(PZB5.quad, { hi: 'A' }), pzX(PZB5.quad, { hi: 'A', a1: -24, f1: -24, a2: -24, f2: -24, p: [['arrow', 'sh', 14, 0, 6, -10]] })],
  'b_towel-wring-hold': [pzX(PZB5.st, { a1: 30, f1: 96, a2: 26, f2: 100, hi: 'A', p: [['band', 'hand1', 'hand2']] }), pzX(PZB5.st, { a1: 30, f1: 96, a2: 26, f2: 100, hi: 'A', p: [['band', 'hand1', 'hand2'], ['arrow', 'hand1', 0, -14, 4, 0], ['arrow', 'hand2', 0, 14, -4, 0]] })],
  'b_isometric-wrist-extension-hold-band': [pzX(PZB5.st, { a1: 6, f1: 90, hi: 'a', p: [['band', 'hand1', 'toe1']] }), pzX(PZB5.st, { a1: 6, f1: 90, hi: 'a', p: [['band', 'hand1', 'toe1'], ['arrow', 'hand1', 0, -14, 6, -2]] })],
  'b_lever-hold-dumbbell': [pzX(PZB5.st, { a1: 4, f1: 4, hi: 'a', p: [['plate', 'hand1', 5]] }), pzX(PZB5.st, { a1: 6, f1: 90, hi: 'a', p: [['plate', 'hand1', 5], ['arrow', 'hand1', 12, 0, 6, -8]] })],
  'b_plate-pinch-hold-x': [],
  // elbow
  'b_isometric-elbow-flexion-table-press': [pzX(PZB5.seat, { a1: 6, f1: 90, hi: 'a', p: [['hbar', 'hand1', 26, -7]] }), pzX(PZB5.seat, { a1: 6, f1: 90, hi: 'a', p: [['hbar', 'hand1', 26, -7], ['arrow', 'hand1', 0, -16, -10, 0]] })],
  'b_isometric-elbow-extension-table-press': [pzX(PZB5.seat, { a1: 10, f1: 100, hi: 'a', p: [['hbar', 'hand1', 26, 6]] }), pzX(PZB5.seat, { a1: 10, f1: 100, hi: 'a', p: [['hbar', 'hand1', 26, 6], ['arrow', 'hand1', 0, 14, -10, -16]] })],
  'b_towel-curl-hold': [pzX(PZB5.st, { a1: 4, f1: 4, hi: 'A', p: [['band', 'hand1', 'toe1']] }), pzX(PZB5.st, { a1: 6, f1: 92, a2: 2, f2: 88, hi: 'A', p: [['band', 'hand1', 'toe1']] })],
  'b_flexed-arm-hang': [pzX(PZB2.hang, {}), pzX(PZB2.top, {})],
  'b_isometric-curl-hold-band': [pzX(PZB5.st, { a1: 4, f1: 4, hi: 'A', p: [['band', 'hand1', 'toe1']] }), pzX(PZB5.st, { a1: 6, f1: 92, a2: 2, f2: 88, hi: 'A', p: [['band', 'hand1', 'toe1']] })],
  'b_isometric-triceps-extension-hold-band': [pzX(PZB5.st, { a1: 4, f1: 160, hi: 'A', p: [['band', 'hand1', [150, 4]]] }), pzX(PZB5.st, { a1: 4, f1: 8, hi: 'A', p: [['band', 'hand1', [150, 4]]] })],
  // knee
  'b_quad-set-hold': [{ t: 170, h: 0, a1: -20, f1: -20, l1: 90, s1: 90, ft1: 170, ft2: 170, hi: 'L', p: [['roller', 'knee1', 0, 6]] }, { t: 170, h: 0, a1: -20, f1: -20, l1: 90, s1: 90, ft1: 150, ft2: 170, hi: 'L', p: [['roller', 'knee1', 0, 6], ['arrow', 'knee1', 0, 12, 0, -18]] }],
  'b_isometric-knee-extension-ankle-cross': [pzX(PZB5.seat, { a1: 0, f1: 30, p: [['box', 'hip', -24, 30, 4]] }), pzX(PZB5.seat, { a1: 0, f1: 30, s1: 10, s2: -6, p: [['box', 'hip', -24, 30, 4], ['arrow', 'ank1', 12, -10, 2, -4]] })],
  'b_isometric-hamstring-curl-heel-dig': [pzX(PZB5.seat, { a1: 0, f1: 30, s1: 20, p: [['box', 'hip', -24, 30, 4]] }), pzX(PZB5.seat, { a1: 0, f1: 30, s1: 20, p: [['box', 'hip', -24, 30, 4], ['arrow', 'ank1', -14, 0, 0, -4]] })],
  'b_single-leg-wall-sit': [{ t: 180, h: 0, a1: 10, f1: 10, l1: 90, s1: 0, l2: 90, s2: 0, ft1: 90, ft2: 90, hi: 'L', p: [['wall', 'sh', -5]] }, { t: 180, h: 0, a1: 10, f1: 10, l1: 90, s1: 0, l2: 94, s2: 94, ft2: 170, hi: 'L', p: [['wall', 'sh', -5]] }],
  'b_hamstring-bridge-hold': [{ t: 90, h: 0, a1: -90, f1: -90, l1: -116, s1: -66, ft1: 170, ft2: 170, hi: 'L', lv: ['sh', 'hip', 'a'], p: [['box', 'ank1', -14, 30, 3]] }, { t: 80, h: 0, a1: -100, f1: -100, l1: -86, s1: -40, ft1: 170, ft2: 170, hi: 'L', lv: ['sh', 'ank1', 'a', 26], p: [['box', 'ank1', -14, 30, 3]] }],
  'b_reverse-nordic-hold': [{ t: 180, h: 0, a1: 0, f1: 0, l1: 0, s1: -90, l2: 0, s2: -90, ft1: -90, ft2: -90, hi: 'L' }, { t: 214, h: 0, a1: 10, f1: 10, l1: 34, s1: -90, l2: 34, s2: -90, ft1: -90, ft2: -90, lv: ['knee1', 'ank1', 'a'], hi: 'L' }],
  'b_spanish-squat-hold-band': [pzX(PZB5.st, { a1: 90, f1: 90, a2: 90, f2: 90, hi: 'L', p: [['band', 'knee1', [214, 118]]] }), { t: 166, h: 0, a1: 90, f1: 90, a2: 90, f2: 90, l1: 92, s1: 0, l2: 92, s2: 0, ft1: 90, ft2: 90, hi: 'L', p: [['band', 'knee1', [214, 118]]] }],
  'b_terminal-knee-extension-hold-band': [pzX(PZB5.st, { l1: 20, s1: -16, hi: 'L', p: [['band', 'knee1', [210, 112]]] }), pzX(PZB5.st, { hi: 'L', p: [['band', 'knee1', [210, 112]], ['arrow', 'knee1', -12, 0, -4, 0]] })],
  // balance
  'b_single-leg-balance': pzSL(),
  'b_single-leg-balance-eyes-closed': pzSL({ h: -12 }),
  'b_tandem-balance-heel-to-toe': [pzX(PZB5.st, { l1: 8, s1: 8, l2: -6, s2: -6, hi: 'L' }), { fv: 1, t: 180, h: 0, a1: 60, f1: 60, a2: -60, f2: -60, l1: 2, l2: -2, hi: 'L' }],
  'b_heel-to-toe-walk': [pzX(PZB5.walk, { l1: 10, s1: 8, l2: -10, s2: -12, p: [['arrow', 'toe1', 16, 0, 4, 4]] }), pzX(PZB5.walk, { a1: 18, f1: 28, a2: -18, f2: -8, l1: -10, s1: -12, l2: 10, s2: 8, ft1: 30, ft2: null })],
  'b_single-leg-balance-reach': [pzX(PZB5.sl, {}), pzX(PZB5.sl, { t: 172, a1: 40, f1: 40, a2: -40, f2: -40, l1: 16, s1: -10, l2: 66, s2: 70, ft2: 150 })],
  'b_single-leg-calf-raise-hold': [pzX(PZB5.sl, { l2: 10, s2: -60 }), pzX(PZB5.sl, { l2: 10, s2: -60, ft1: 20, p: [['arrow', 'ank1', 0, -12, -10, 0]] })],
  'b_bird-dog-hold': [pzX(PZB5.quad, { hi: 't' }), pzX(PZB5.quad, { hi: 't', a1: 96, f1: 96, l2: -90, s2: -90, ft2: -90, lv: ['hand2', 'knee1', 'al'] })],
  'b_single-leg-balance-foam-pad': pzSL({}, pzPad()),
  'b_single-leg-balance-bosu': pzSL({}, [['roller', 'toe1', -4, 4]]),
  'b_bosu-squat-hold': [pzX(PZB5.st, { a1: 90, f1: 90, a2: 90, f2: 90, hi: 'L', dy: -10, p: pzPad(-1) }), pzX(PZB3.sq, { l1: 90, s1: -10, l2: 90, s2: -10, hi: 'L', dy: -10, p: pzPad(-1) })],
  'b_suitcase-single-leg-balance-dumbbell': pzSL({ a1: 2, f1: 2 }, [['plate', 'hand1', 6]]),
  'b_single-leg-pallof-hold-cable': [pzX(PZB5.sl, { a1: 30, f1: 60, a2: 30, f2: 60, hi: 't', p: [['band', 'hand1', [20, 90]]] }), pzX(PZB5.sl, { a1: 90, f1: 90, a2: 90, f2: 90, hi: 't', p: [['band', 'hand1', [20, 90]]] })],
  'b_single-leg-balance-head-turns': [{ fv: 1, t: 180, h: -22, a1: 14, f1: 14, a2: -14, f2: -14, l1: 3, s1: 3, l2: -40, s2: 10, hi: 'L' }, { fv: 1, t: 180, h: 22, a1: 14, f1: 14, a2: -14, f2: -14, l1: 3, s1: 3, l2: -40, s2: 10, hi: 'L' }],
  'b_single-leg-knee-drive-hold': [pzX(PZB5.st, { hi: 'L' }), pzX(PZB5.sl, { a1: -40, f1: 60, a2: 50, f2: 140, l2: 92, s2: 0, ft2: 90 })],
  'b_tree-pose': [pzX(PZB5.st, { fv: 1, a1: 10, f1: 10, a2: -10, f2: -10, l1: 3, l2: -3, hi: 'L' }), { fv: 1, t: 180, h: 0, a1: 170, f1: 176, a2: -170, f2: -176, l1: 3, s1: 3, l2: -66, s2: 50, hi: 'L' }],
  'b_warrior-iii-hold': [pzX(PZB5.st, { a1: 176, f1: 176, a2: 176, f2: 176, hi: 'L' }), { t: 92, h: 0, a1: 92, f1: 92, a2: 92, f2: 92, l1: 6, s1: 0, l2: -88, s2: -88, ft2: 0, hi: 'L' }],
  'b_half-kneeling-inline-hold': [{ t: 180, h: 0, a1: 10, f1: 10, l1: 0, s1: -90, l2: 0, s2: -90, ft1: -90, ft2: -90, hi: 't' }, pzX(PZB4.halfK, { a1: 10, f1: 10, hi: 't' })],
  'b_heel-walk': [pzX(PZB5.walk, { ft1: 150, ft2: 150, p: [['arrow', 'toe1', 16, 0, 4, 4]] }), pzX(PZB5.walk, { a1: 18, f1: 28, a2: -18, f2: -8, l1: -18, s1: -22, l2: 18, s2: 14, ft1: 150, ft2: 150 })],
  'b_toe-walk': [pzX(PZB5.walk, { ft1: 20, ft2: 10, p: [['arrow', 'toe1', 16, 0, 4, 4]] }), pzX(PZB5.walk, { a1: 18, f1: 28, a2: -18, f2: -8, l1: -18, s1: -22, l2: 18, s2: 14, ft1: 10, ft2: 20 })],
  'b_backward-heel-to-toe-walk': [pzX(PZB5.walk, { l1: 10, s1: 8, l2: -10, s2: -12, p: [['arrow', 'toe2', -16, 0, -4, 4]] }), pzX(PZB5.walk, { a1: 18, f1: 28, a2: -18, f2: -8, l1: -10, s1: -12, l2: 10, s2: 8, ft1: 30, ft2: null })],
  'b_single-leg-clock-reach': [pzX(PZB5.sl, {}), { t: 128, h: 0, a1: 20, f1: 20, a2: -10, f2: -10, l1: 30, s1: -22, l2: -60, s2: -60, ft2: 20, hi: 'L' }],
  'b_standing-hip-cars': [pzX(PZ_POSES['b_hip-cars'][0], { p: [] }), pzX(PZ_POSES['b_hip-cars'][1], {})],
  'b_reverse-lunge-to-knee-drive': [pzX(PZB3.lunge, {}), pzX(PZB5.sl, { a1: -40, f1: 60, a2: 50, f2: 140, l2: 92, s2: 0, ft2: 90, p: [['arrow', 'knee2', 0, -14, 10, 4]] })],
  'b_single-leg-ball-toss': [pzX(PZB5.sl, { a1: 40, f1: 120, a2: 36, f2: 124, hi: 'L', p: [['plate', 'hand1', 8]] }), pzX(PZB5.sl, { a1: 96, f1: 96, a2: 92, f2: 92, hi: 'L', p: [['arrow', 'hand1', 26, -8, 8, 0]] })],
  'b_banded-single-leg-balance': pzSL({}, [['band', 'knee1', [24, 112]]]),
  'b_single-leg-squat-bosu': [pzX(PZB5.sl, { dy: -10, p: pzPad(-1) }), { t: 150, h: 0, a1: 90, f1: 90, a2: 90, f2: 90, l1: 70, s1: -20, l2: 60, s2: 40, ft1: 90, ft2: 90, hi: 'L', dy: -10, p: pzPad(-1) }],
  'b_single-leg-cable-row': [pzX(PZB5.sl, { a1: 90, f1: 90, a2: 90, f2: 90, hi: 'A', p: [['band', 'hand1', [226, 84]]] }), pzX(PZB5.sl, { a1: -30, f1: 90, a2: -34, f2: 86, hi: 'A', p: [['band', 'hand1', [226, 84]]] })],
  'b_single-leg-overhead-press-dumbbell': [pzX(PZB5.sl, { a1: 30, f1: 170, a2: 26, f2: 174, hi: 'A', p: [['plate', 'hand1', 6]] }), pzX(PZB5.sl, { a1: 176, f1: 176, a2: 178, f2: 178, hi: 'A', p: [['plate', 'hand1', 6]] })],
  'b_stability-ball-kneeling-hold': [{ t: 120, h: 0, a1: 10, f1: 10, l1: 30, s1: -90, l2: 30, s2: -90, ft1: -90, ft2: -90, hi: 't', dy: -26, p: [['plate', 'knee1', 22]] }, { t: 180, h: 0, a1: 60, f1: 70, l1: 0, s1: -100, l2: 0, s2: -100, ft1: -100, ft2: -100, hi: 't', dy: -30, p: [['plate', 'knee1', 22]] }],
  'b_balance-beam-walk': [pzX(PZB5.walk, { a1: 70, f1: 80, a2: -70, f2: -80, l1: 10, s1: 8, l2: -10, s2: -12, dy: -8, p: [['box', 'toe1', -70, 120, 1]] }), pzX(PZB5.walk, { a1: 70, f1: 80, a2: -70, f2: -80, l1: -10, s1: -12, l2: 10, s2: 8, ft2: null, dy: -8, p: [['box', 'toe2', -60, 120, 1]] })],
  // posture & neck
  'b_wall-posture-hold': [pzX(PZB5.st, { h: 16, a1: 0, f1: 0, hi: 't', p: [['wall', 'hip', -13]] }), pzX(PZB5.st, { h: -6, a1: 176, f1: 176, a2: 176, f2: 176, hi: 'A', p: [['wall', 'hip', -13]] })],
  'b_neck-isometric-flexion-hand-press': [pzX(PZB5.st, { a1: 70, f1: 176, hi: '' }), pzX(PZB5.st, { a1: 70, f1: 176, hi: '', p: [['arrow', 'head', -12, 0, 16, 0]] })],
  'b_chin-tuck-head-lift': [{ t: 90, h: 0, a1: -90, f1: -90, l1: -130, s1: 0, l2: -130, s2: 0, ft1: 90, ft2: 90, hi: '' }, { t: 90, h: 50, a1: -90, f1: -90, l1: -130, s1: 0, l2: -130, s2: 0, ft1: 90, ft2: 90, hi: '', p: [['arrow', 'head', 0, -10, 0, -12]] }],
  'b_banded-chin-tuck': [pzX(PZB5.st, { h: 22, a1: 0, f1: 0, hi: '', p: [['band', 'head', [214, 18]]] }), pzX(PZB5.st, { h: -10, a1: 0, f1: 0, hi: '', p: [['band', 'head', [214, 18]], ['arrow', 'head', -12, 0, -12, 0]] })],
  'b_levator-scapulae-stretch': [{ fv: 1, t: 180, h: 0, a1: 10, f1: 10, a2: -10, f2: -10, l1: 4, l2: -4, hi: '' }, { fv: 1, t: 180, h: 34, a1: 150, f1: -120, a2: -10, f2: -10, l1: 4, l2: -4, hi: '' }],
  'b_mcgill-curl-up': [{ t: 90, h: 0, a1: -100, f1: -60, l1: -90, s1: -90, l2: -130, s2: 0, ft1: 180, ft2: 90, hi: 't' }, { t: 104, h: 6, a1: -100, f1: -60, l1: -90, s1: -90, l2: -130, s2: 0, ft1: 180, ft2: 90, hi: 't', p: [['arrow', 'head', 0, -10, 0, -12]] }],
  'b_suitcase-carry': [pzX(PZB5.walk, { a1: 2, f1: 2, a2: 18, f2: 28, hi: 't', p: [['plate', 'hand1', 6], ['arrow', 'toe1', 16, 0, 4, 4]] }), pzX(PZB5.walk, { a1: 2, f1: 2, a2: -18, f2: -8, l1: -18, s1: -22, l2: 18, s2: 14, ft2: null, hi: 't', p: [['plate', 'hand1', 6]] })],
});
delete PZ_POSES['b_plate-pinch-hold-x'];

// ---- which pictures an exercise has (built-ins; a custom exercise named like a built-in borrows its pictures) ----
// Built-in variations added later can point at the exercise whose pictures they share until they get their own.
const PIC_ALIAS = {
  'b_low-bar-squat-barbell': 'b_squat-barbell', 'b_heels-elevated-squat-barbell': 'b_squat-barbell', 'b_pin-squat-barbell': 'b_squat-barbell',
  'b_safety-bar-squat': 'b_squat-barbell', 'b_safety-bar-squat-barbell': 'b_squat-barbell', 'b_deficit-deadlift-barbell': 'b_deadlift-barbell',
  'b_paused-bench-press-barbell': 'b_bench-press-barbell', 'b_larsen-press-barbell': 'b_bench-press-barbell',
};
function picsOwn(id) {
  const out = [], s = WG_MAP[id];
  if (s && WG_ART[s]) [0, 1, 2].forEach(f => out.push({ kind: 'wg', slug: s, frame: f }));
  const ph = typeof EX_PHOTOS !== 'undefined' ? EX_PHOTOS[id] : null;
  if (ph) ph.forEach((src, i) => out.push({ kind: 'photo', src, frame: i }));
  const ps = PZ_POSES[id];
  if (ps) ps.forEach((q, i) => out.push({ kind: 'pose', q, frame: i }));
  if (out.length < 2 && FIGS[id]) out.push({ kind: 'fig', svg: FIGS[id], frame: out.length });
  return out;
}
function picKey(id) {
  if (picsOwn(id).length) return id;
  if (PIC_ALIAS[id]) return PIC_ALIAS[id];
  const ex = typeof exById === 'function' ? exById(id) : null;
  if (ex && ex.name) {
    const b = 'b_' + String(ex.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    if (b !== id && (picsOwn(b).length || PIC_ALIAS[b])) return PIC_ALIAS[b] || b;
  }
  return id;
}
// Pictures you added yourself (S.exPics) come first, on the exercise they were added to.
function picsMine(id) {
  const m = (typeof S !== 'undefined' && S.exPics) || {};
  return Object.values(m).filter(p => p && p.exId === id && p.src).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .map(p => ({ kind: 'mine', src: p.src, pid: p.id, cap: p.cap || '' }));
}
function exPictures(id) { return picsMine(id).concat(picsOwn(picKey(id))); }
