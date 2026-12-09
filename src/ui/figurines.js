/* ---------- figurines (Study Quest collection) ---------- */
const FIG_RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const FIG_RCOL = ['#9aa4b2', '#4caf50', '#3d8bfd', '#a56bf0', '#f0a020'];
const FIG_ODDS = [55, 25, 12, 6, 2]; // % chance per drop, by rarity
const FIG_BY_COLL = FIG_COLL.map((_, c) => FIG_DATA.map((f, i) => i).filter(i => FIG_DATA[i][3] === c));
const FIG_INDEX = Object.fromEntries(FIG_DATA.map((f, i) => [f[0], i]));
try { document.head.insertAdjacentHTML('beforeend', `<style>.fig{background-image:url(${FIG_SPRITE})}</style>`); } catch (e) { }
function figState() { if (!S.profile.figs) S.profile.figs = { owned: {}, opened: 0 }; return S.profile.figs; }
const figOwned = i => !!figState().owned[FIG_DATA[i][0]];
const figCount = () => Object.keys(figState().owned).filter(id => id in FIG_INDEX).length;
function figPending() { return Math.max(0, Math.floor(totalXP() / Math.max(1, +S.settings.xp.perFig || 250)) - (figState().opened || 0)); }
function figImg(i, size = 48, owned = true) {
  const x = (i % FIG_COLS) * size, y = Math.floor(i / FIG_COLS) * size;
  return `<span class="fig${owned ? '' : ' unseen'}" style="width:${size}px;height:${size}px;background-size:${FIG_COLS * size}px auto;background-position:-${x}px -${y}px"></span>`;
}
function figPull() {
  const owned = figState().owned, left = [[], [], [], [], []];
  FIG_DATA.forEach((f, i) => { if (!owned[f[0]]) left[f[2]].push(i); });
  let roll = Math.random() * 100, r = 0; while (r < 4 && roll >= FIG_ODDS[r]) { roll -= FIG_ODDS[r]; r++; }
  const order = [0, 1, 2, 3, 4].sort((a, b) => Math.abs(a - r) - Math.abs(b - r) || b - a); // rolled tier first, then nearest
  for (const t of order) if (left[t].length) return left[t][Math.floor(Math.random() * left[t].length)];
  return Math.floor(Math.random() * FIG_DATA.length); // the whole set is complete: duplicates
}
A.openFigs = () => {
  const fs = figState(), n = figPending(); if (!n) return;
  const got = [];
  for (let k = 0; k < n; k++) {
    const i = figPull(), id = FIG_DATA[i][0], o = fs.owned[id];
    fs.owned[id] = o ? { ...o, n: (o.n || 1) + 1 } : { t: Date.now(), n: 1 };
    fs.opened = (fs.opened || 0) + 1; got.push({ i, dup: !!o });
  }
  save('profile', 'main');
  got.sort((a, b) => FIG_DATA[b.i][2] - FIG_DATA[a.i][2]);
  const best = FIG_DATA[got[0].i][2];
  modal(`<div class="eyebrow">${n === 1 ? 'New figurine' : `${n} new figurines`}</div>
    <h1 style="color:${FIG_RCOL[best]}">${n === 1 ? esc(FIG_DATA[got[0].i][1]) : `Best pull: ${FIG_RARITY[best]}`}</h1>
    <div class="figreveal">${got.map(g => { const f = FIG_DATA[g.i]; return `<button class="figcard" style="--rc:${FIG_RCOL[f[2]]}" onclick="A.figInfo(${g.i})">${figImg(g.i, 64)}<b>${esc(f[1])}</b><span style="color:${FIG_RCOL[f[2]]}">${FIG_RARITY[f[2]]}${g.dup ? ' · dupe' : ''}</span></button>`; }).join('')}</div>
    <div class="small muted" style="text-align:center">${figCount().toLocaleString()} of ${FIG_DATA.length.toLocaleString()} found</div>
    <div class="row"><button class="btn ghost block" onclick="A.closeLayer();go('figs')">Collection</button><button class="btn primary block" onclick="A.closeLayer()">Done</button></div>`);
  if (best >= 3) confetti();
  sfx.sparkle();
  render();
};
A.figInfo = i => {
  const f = FIG_DATA[i], own = figState().owned[f[0]], col = FIG_RCOL[f[2]];
  sheet(`<div style="display:flex;justify-content:center;padding:6px 0">${figImg(i, 160, !!own)}</div>
    <h2 style="text-align:center;margin:0">${own ? esc(f[1]) : '???'}</h2>
    <div style="text-align:center"><span class="pill" style="color:${col};border-color:${col}">${FIG_RARITY[f[2]]}</span></div>
    <div class="small muted" style="text-align:center">${esc(FIG_COLL[f[3]])}${FIG_FAM[f[4]] ? ' · ' + esc(FIG_FAM[f[4]]) : ''}</div>
    ${own ? `<p style="text-align:center;font-style:italic;margin:4px 0">${esc(f[5])}</p><div class="small muted" style="text-align:center">Found ${fmtDate(own.t)}${own.n > 1 ? ` · ×${own.n}` : ''}</div>` : `<p class="small muted" style="text-align:center">Not found yet. Keep training.</p>`}`);
};
function figHomeCard() {
  const n = figCount(), p = figPending(), fs = figState();
  const recent = Object.entries(fs.owned).filter(([id]) => id in FIG_INDEX).sort((a, b) => b[1].t - a[1].t).slice(0, 5).map(([id]) => FIG_INDEX[id]);
  return `<div class="card stack" style="gap:10px"><button class="row between" style="all:unset;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px" onclick="go('figs')">
      <div class="stack" style="gap:2px"><b>Figurines</b><span class="small muted">${n.toLocaleString()} of ${FIG_DATA.length.toLocaleString()} found · 1 per ${(+S.settings.xp.perFig || 250).toLocaleString()} XP</span></div>
      <div class="row" style="gap:2px">${recent.map(i => figImg(i, 32)).join('')}</div></button>
    ${p ? `<button class="btn primary block" onclick="A.openFigs()">Open ${p} new figurine${p > 1 ? 's' : ''}</button>` : ''}</div>`;
}
function vFigs() {
  const c = UI.params.coll, n = figCount(), p = figPending();
  const byR = [0, 1, 2, 3, 4].map(r => { const all = FIG_DATA.filter(f => f[2] === r); return [all.filter(f => figState().owned[f[0]]).length, all.length]; });
  const head = `${p ? `<button class="btn primary block" onclick="A.openFigs()">Open ${p} new figurine${p > 1 ? 's' : ''}</button>` : ''}
    <div class="card stack" style="gap:8px"><div class="row between"><b>${n.toLocaleString()} / ${FIG_DATA.length.toLocaleString()}</b><span class="small muted">${Math.round(n / FIG_DATA.length * 1000) / 10}%</span></div>
    <div class="bar"><i style="width:${n / FIG_DATA.length * 100}%"></i></div>
    <div class="row" style="gap:10px;flex-wrap:wrap">${byR.map(([o, t], r) => `<span class="small" style="color:${FIG_RCOL[r]}">${FIG_RARITY[r]} ${o}/${t}</span>`).join('')}</div></div>`;
  if (c == null) {
    return `${topbar('Figurines', { back: true, sub: 'Study Quest collection' })}${head}
    <div class="stack" style="gap:10px">${FIG_COLL.map((name, ci) => {
      const ids = FIG_BY_COLL[ci], own = ids.filter(figOwned), pct = own.length / ids.length;
      return `<button class="card stack" style="text-align:left;gap:8px" onclick="go('figs',{coll:${ci}})">
        <div class="row between"><b>${esc(name)}</b><span class="small muted tnum">${own.length}/${ids.length}</span></div>
        <div class="bar"><i style="width:${pct * 100}%"></i></div>
        <div class="row" style="gap:2px;min-height:32px">${own.length ? own.slice(-8).map(i => figImg(i, 32)).join('') : ids.slice(0, 8).map(i => figImg(i, 32, false)).join('')}</div></button>`;
    }).join('')}</div>`;
  }
  const ids = FIG_BY_COLL[c] || [], fams = [...new Set(ids.map(i => FIG_DATA[i][4]))].sort((a, b) => FIG_FAM[a].localeCompare(FIG_FAM[b]));
  return `${topbar(FIG_COLL[c], { back: true, sub: `${ids.filter(figOwned).length} of ${ids.length} found` })}
    ${fams.map(fi => { const g = ids.filter(i => FIG_DATA[i][4] === fi).sort((a, b) => FIG_DATA[a][2] - FIG_DATA[b][2] || FIG_DATA[a][1].localeCompare(FIG_DATA[b][1]));
      return `${FIG_FAM[fi] ? `<div class="eyebrow">${esc(FIG_FAM[fi])} · ${g.filter(figOwned).length}/${g.length}</div>` : ''}
      <div class="figgrid">${g.map(i => `<button class="figcell" style="--rc:${figOwned(i) ? FIG_RCOL[FIG_DATA[i][2]] : 'transparent'}" onclick="A.figInfo(${i})" aria-label="${figOwned(i) ? esc(FIG_DATA[i][1]) : 'Not found'}">${figImg(i, 48, figOwned(i))}</button>`).join('')}</div>`; }).join('')}`;
}


