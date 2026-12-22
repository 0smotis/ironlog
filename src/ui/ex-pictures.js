/* ---------- exercise pictures: the gallery on the exercise page, a full-size viewer, and a compact pair for flows ---------- */
function picCaption(p, ex) {
  if (p.kind === 'mine') return p.cap || 'My picture';
  if (p.q && p.q.c) return p.q.c;
  if (p.kind === 'wg') return ['Start', 'Mid-way', 'Finish'][p.frame] || '';
  if (p.kind === 'pose' && ex.type === 'dur') return ['Entry', 'Hold'][p.frame] || '';
  return ['Start', 'Finish'][p.frame] || '';
}
function picInner(p, bp) {
  if (p.kind === 'wg') return `<span class="wgart still" style="--wg:url(${WG_HD ? `art/${p.slug}.svg` : WG_ART[p.slug]});-webkit-mask-position:${p.frame * 50}% 0;mask-position:${p.frame * 50}% 0"></span>`;
  if (p.kind === 'photo' || p.kind === 'mine') return `<img src="${p.src}" alt="" decoding="async">`;
  if (p.kind === 'pose') return `<svg viewBox="${poseVB(p.q)}" fill="none" stroke-linecap="round" stroke-linejoin="round">${poseSVG(p.q, bp)}</svg>`;
  return `<svg viewBox="0 0 240 150" fill="none" stroke-linecap="round" stroke-linejoin="round">${p.svg}</svg>`;
}
function picCredits(pics) {
  const k = new Set(pics.map(p => p.kind)), out = [];
  if (k.has('wg')) out.push('<a class="muted" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener" style="text-decoration:none">Illustration: Bryl Lim &amp; Everkinetic · CC BY-SA 4.0</a>');
  if (k.has('photo')) out.push('<a class="muted" href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener" style="text-decoration:none">Photos: Free Exercise DB · public domain</a>');
  return out.length ? `<div class="small" style="text-align:center">${out.join(' · ')}</div>` : '';
}
// Exercise page: the animated illustration (when there is one), then every picture as a tappable still.
function exGallery(id) {
  const pics = exPictures(id);
  const ex = exById(id), k = picKey(id), s = WG_MAP[k], m = s ? (WG_META[s] || []) : [];
  const anim = s && WG_ART[s] ? `<button class="wgart" style="--wg:url(${WG_HD ? `art/${s}.svg` : WG_ART[s]})" onclick="this.classList.toggle('paused')" aria-label="Exercise illustration — tap to pause"></button>` : '';
  const mus = m[0] ? `<div class="small" style="text-align:center"><b style="color:var(--accent-text)">${esc(m[0])}</b>${m[1] && m[1].length ? ` <span class="muted">· also ${esc(m[1].join(', '))}</span>` : ''}</div>` : '';
  const cells = pics.map((p, i) => {
    const cap = picCaption(p, ex);
    return `<button class="piccell" onclick="A.exPic('${id}',${i})" aria-label="${esc(cap)} — picture ${i + 1} of ${pics.length}"><span class="picimg ${p.kind}">${picInner(p, ex.bodyPart)}</span><span class="piccap">${esc(cap)}</span></button>`;
  }).join('') + `<button class="piccell" onclick="A.addExPic('${id}')" aria-label="Add your own picture"><span class="picimg add"><span style="font-size:26px;line-height:1">＋</span><span class="small">Add my picture</span></span><span class="piccap">From camera or gallery</span></button>`;
  return `<div class="card stack" style="padding:12px 10px;gap:10px;align-items:center">${anim}${mus}<div class="picrow" style="--n:${Math.min(pics.length + 1, 3)}">${cells}</div>${picCredits(pics)}</div>`;
}
// Full-size viewer with previous / next.
A.exPic = (id, i) => {
  const pics = exPictures(id), n = pics.length; if (!n) return;
  i = ((i % n) + n) % n;
  const ex = exById(id), p = pics[i];
  modal(`<div class="eyebrow" style="margin-bottom:8px">${esc(ex.name)}</div><div class="picimg big ${p.kind}">${picInner(p, ex.bodyPart)}</div>
  <div class="row" style="justify-content:space-between;align-items:center;margin-top:12px;gap:8px">
    <button class="iconbtn" onclick="closeLayer();A.exPic('${id}',${i - 1})" aria-label="Previous picture">‹</button>
    <div class="small" style="text-align:center"><b>${esc(picCaption(p, ex))}</b> <span class="muted">· ${i + 1} / ${n}</span></div>
    <button class="iconbtn" onclick="closeLayer();A.exPic('${id}',${i + 1})" aria-label="Next picture">›</button>
  </div>${picCredits([p])}${p.kind === 'mine' ? `<div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
    <button class="btn sm" onclick="A.capExPic('${id}','${p.pid}')">Caption</button>${i > 0 ? `<button class="btn sm" onclick="A.firstExPic('${id}','${p.pid}')">Show first</button>` : ''}
    <button class="btn sm danger" onclick="A.delExPic('${id}','${p.pid}')">Delete</button></div>` : ''}<button class="btn" style="width:100%;margin-top:12px" onclick="closeLayer()">Close</button>`);
};
// ---- your own pictures: any exercise, built-in or custom; resized on the phone before they are stored ----
const MYPIC_MAX = 720, MYPIC_CHARS = 240000; // longest side in px; ~180 KB per picture at most
function picShrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      let side = MYPIC_MAX, q = .8, out = '';
      for (let k = 0; k < 6; k++) {
        const sc = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * sc)), h = Math.max(1, Math.round(im.naturalHeight * sc));
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
        out = c.toDataURL('image/webp', q); if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q);
        if (out.length <= MYPIC_CHARS) break;
        side = Math.round(side * .8); q = Math.max(.5, q - .08);
      }
      res(out);
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('not an image')); };
    im.src = url;
  });
}
A.addExPic = id => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.style.display = 'none';
  inp.onchange = async () => {
    const files = [...(inp.files || [])]; inp.remove(); if (!files.length) return;
    const srcs = [];
    for (const f of files) { try { srcs.push(await picShrink(f)); } catch (e) { toast('Could not read ' + (f.name || 'that file')); } }
    const n = srcs.length; // stored together, so they're one undo step
    srcs.forEach((src, k) => { const pid = uid(); S.exPics[pid] = { id: pid, exId: id, src, createdAt: Date.now() + k }; save('exPics', pid); });
    if (n) { toast(n === 1 ? 'Picture added' : n + ' pictures added'); render(); }
  };
  document.body.appendChild(inp); inp.click();
};
A.capExPic = async (id, pid) => {
  const p = S.exPics[pid]; if (!p) return;
  const v = await promptDlg('Caption', p.cap || '', 'e.g. Bottom position'); if (v == null) return;
  if (v) p.cap = v.slice(0, 40); else delete p.cap;
  save('exPics', pid); closeLayer(); render(); A.exPic(id, exPictures(id).findIndex(x => x.pid === pid));
};
A.firstExPic = (id, pid) => {
  const mine = Object.values(S.exPics).filter(p => p.exId === id), min = Math.min(...mine.map(p => p.createdAt || 0));
  S.exPics[pid].createdAt = min - 1; save('exPics', pid); closeLayer(); render(); A.exPic(id, 0);
};
A.delExPic = async (id, pid) => {
  if (!(await confirmDlg('Delete this picture?', 'Only your own picture is removed. The built-in pictures stay.', 'Delete', true))) return;
  delete S.exPics[pid]; save('exPics', pid); closeLayer(); render(); toast('Picture deleted');
};
// Mobility flows and interval screens show one figure; exercises without the animated illustration show their first two pictures.
function exPicPair(id) {
  const pics = exPictures(id).slice(0, 2); if (!pics.length) return '';
  const ex = exById(id);
  return `<div class="card" style="padding:10px"><div class="picrow" style="--n:${pics.length}">${pics.map(p => `<span class="piccell"><span class="picimg ${p.kind}">${picInner(p, ex.bodyPart)}</span><span class="piccap">${esc(picCaption(p, ex))}</span></span>`).join('')}</div></div>`;
}
