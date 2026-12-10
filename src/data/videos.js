/* ---------- form videos: Jeff Nippard and Jeremy Ethier (plus Ben Patrick / Team ATG for the ATG moves) ---------- */
const EX_VIDEOS = {"b_bench-press-barbell":["https://www.youtube.com/watch?v=vcBig73ojpE","Jeff Nippard"],"b_incline-bench-press-dumbbell":["https://www.youtube.com/watch?v=0G2_XV7slIg","Jeff Nippard"],"b_chest-fly-cable":["https://www.youtube.com/watch?v=-EIhKMDSjBY","Jeff Nippard"],"b_lateral-raise-cable":["https://www.youtube.com/watch?v=0VvQ6olHi4I","Jeff Nippard"],"b_overhead-triceps-extension-cable":["https://youtu.be/qIW3z-ydg-M","Jeff Nippard"],"b_pull-up":["https://youtu.be/Hdc7Mw6BIEE?t=155","Jeff Nippard"],"b_chest-supported-row-machine":["https://www.youtube.com/watch?v=sw1LwNZ3F_w","Jeff Nippard"],"b_lat-pulldown-cable":["https://www.youtube.com/watch?v=O94yEoGXtBY","Jeff Nippard"],"b_face-pull":["https://www.youtube.com/watch?v=qfc70k40318","Jeff Nippard"],"b_incline-curl-dumbbell":["https://www.youtube.com/watch?v=soxrZlIl35U","Jeff Nippard"],"b_shrug-barbell":["https://www.youtube.com/watch?v=9B-5irFdB3c&t=388s","Jeff Nippard"],"b_squat-barbell":["https://www.youtube.com/watch?v=bEv6CCg2BC8","Jeff Nippard"],"b_romanian-deadlift-barbell":["https://youtu.be/_oyxCn2iSjU?t=95","Jeff Nippard"],"b_leg-extension":["https://www.youtube.com/watch?v=ljO4jkwv8wQ","Jeff Nippard"],"b_leg-curl-seated":["https://youtu.be/e_48W0vlU58","Jeff Nippard"],"b_standing-calf-raise":["https://www.youtube.com/watch?v=-qsRtp_PbVM","Jeff Nippard"],"b_hanging-leg-raise":["https://www.youtube.com/watch?v=hdng3Nm1x_E","Jeff Nippard"],"b_seated-shoulder-press-dumbbell":["https://youtu.be/ae9IxwoEpQ8?t=507","Jeff Nippard"],"b_neutral-grip-pull-up":["https://www.youtube.com/watch?v=Hdc7Mw6BIEE","Jeff Nippard"],"b_seated-cable-row":["https://www.youtube.com/watch?v=4mRy8U542Fo","Jeff Nippard"],"b_lateral-raise-dumbbell":["https://www.youtube.com/watch?v=v_ZkxWzYnMc","Jeff Nippard"],"b_bicep-curl-cable":["https://youtu.be/i1YgFZB6alI?t=487","Jeff Nippard"],"b_triceps-rope-pushdown":["https://www.youtube.com/watch?v=94DXwlcX8Po","Jeff Nippard"],"b_deadlift-barbell":["https://www.youtube.com/watch?v=VL5Ab0T07e4","Jeff Nippard"],"b_leg-press":["https://www.youtube.com/watch?v=7H-KpNTYw_k","Jeff Nippard"],"b_bulgarian-split-squat":["https://youtu.be/htDXu61MPio","Jeff Nippard"],"b_leg-curl-lying":["https://www.youtube.com/watch?v=1Tq3QdYUuHs&t=2s","Jeff Nippard"],"b_seated-calf-raise":["https://www.youtube.com/watch?v=-qsRtp_PbVM","Jeff Nippard"],"b_cable-crunch":["https://www.youtube.com/watch?v=ToJeyhydUxU","Jeff Nippard"],"b_tibialis-raise":["https://www.youtube.com/watch?v=ZDAk4nJQvz0","Ben Patrick (ATG)"],"b_atg-split-squat":["https://youtu.be/iwm_oODyGag","Ben Patrick (ATG)"],"b_elephant-walk":["https://www.youtube.com/watch?v=cxGfrD9_Uzs","Ben Patrick (ATG)"],"b_nordic-curl":["https://www.youtube.com/watch?v=xC6kqsVCgaY","Ben Patrick (ATG)"],"b_hammer-curl-dumbbell":["https://www.youtube.com/watch?v=zC3nLlEvin4&t=15s","Jeff Nippard"],"b_overhead-press-barbell":["https://www.youtube.com/watch?v=_RlRDWO2jfg","Jeff Nippard"],"b_push-up":["https://www.youtube.com/watch?v=IODxDxX7oi4","Jeff Nippard"],"b_step-up":["https://www.youtube.com/watch?v=NcBM4Pl0ZU8","Jeff Nippard"],"b_hip-thrust-barbell":["https://www.youtube.com/watch?v=xDmFkJxPzeM","Jeff Nippard"],"b_pendlay-row":["https://www.youtube.com/watch?v=axoeDmW0oAY","Jeff Nippard"],"b_ez-bar-curl":["https://www.youtube.com/watch?v=i1YgFZB6alI","Jeff Nippard"],"b_skullcrusher-dumbbell":["https://www.youtube.com/watch?v=popGXI-qs98","Jeff Nippard"],"b_skullcrusher-barbell":["https://www.youtube.com/watch?v=popGXI-qs98","Jeff Nippard"],"b_front-squat-barbell":["https://youtu.be/v-mQm_droHg?t=135","Jeff Nippard"],"b_pec-deck-machine":["https://youtu.be/-EIhKMDSjBY?t=151","Jeff Nippard"],"b_arnold-press":["https://www.youtube.com/watch?v=6Z15_WdXmVw","Jeff Nippard"],"b_upright-row-barbell":["https://www.youtube.com/watch?v=nwkLwMRHMQo","Jeff Nippard"],"b_close-grip-bench-press":["https://www.youtube.com/watch?v=xGfUcV11x5g","Jeff Nippard"],"b_weighted-pull-up":["https://www.youtube.com/watch?v=Hdc7Mw6BIEE","Jeff Nippard"],"b_weighted-dip":["https://www.youtube.com/watch?v=yN6Q1UI_xkE","Jeff Nippard"],"b_single-arm-row-dumbbell":["https://youtu.be/djKXLt7kv7Q?t=115","Jeff Nippard"],"b_concentration-curl":["https://youtu.be/kr4LtmKn9EE","Jeff Nippard"],"b_decline-bench-press-barbell":["https://www.youtube.com/watch?v=LfyQBUKR8SE","Jeff Nippard"],"b_hip-abduction-machine":["https://youtu.be/zfUWbpdjczg","Jeff Nippard"],"b_rear-delt-fly-machine":["https://www.youtube.com/watch?v=qfc70k40318","Jeff Nippard"],"b_spider-curl":["https://www.youtube.com/watch?v=ebyOmAZUqzo&t=698s","Jeff Nippard"],"b_chin-up":["https://youtu.be/-d2Uui6MtRk","Jeff Nippard"],"b_good-morning-barbell":["https://www.youtube.com/watch?v=f23vXjoG2e8","Jeff Nippard"],"b_glute-ham-raise":["https://www.youtube.com/watch?v=w0X0Vw6Vu1Y","Jeff Nippard"],"b_bicycle-crunch":["https://youtu.be/2RrGnjxSsiA?t=369","Jeff Nippard"],"b_tuck-l-sit":["https://www.youtube.com/watch?v=l75YRR2jEFg","Ben Patrick (ATG)"]};
// Jeremy Ethier form videos (checked: uploaded by his channel). Variants share the closest main-lift video.
const _JE = { bench: 'https://www.youtube.com/watch?v=4Y2ZdHCOXok', dead: 'https://www.youtube.com/watch?v=XxWcirHIwVo', squat: 'https://www.youtube.com/watch?v=iZTxa8NJH2g', pull: 'https://www.youtube.com/watch?v=GSYYXRjtkUQ', push: 'https://www.youtube.com/watch?v=MO10KOoQx5E', curl: 'https://www.youtube.com/watch?v=jjnJHhzZUUM', bss: 'https://www.youtube.com/watch?v=A3ctWjao8cc' };
const EX_VIDEOS_JE = {};
[['bench', ['bench-press-barbell', 'incline-bench-press-barbell', 'decline-bench-press-barbell', 'smith-machine-bench-press', 'bench-press-dumbbell']],
 ['dead', ['deadlift-barbell', 'trap-bar-deadlift', 'rack-pull']],
 ['squat', ['squat-barbell', 'pause-squat', 'box-squat', 'smith-machine-squat', 'goblet-squat']],
 ['pull', ['pull-up', 'chin-up', 'negative-pull-up', 'band-assisted-pull-up', 'assisted-pull-up', 'jumping-pull-up', 'scapular-pull-up']],
 ['push', ['push-up', 'incline-push-up', 'knee-push-up', 'wide-push-up', 'decline-push-up', 'wall-push-up']],
 ['curl', ['bicep-curl-dumbbell', 'bicep-curl-barbell', 'bicep-curl-cable', 'ez-bar-curl']],
 ['bss', ['bulgarian-split-squat', 'bodyweight-bulgarian-split-squat']]
].forEach(([k, ids]) => ids.forEach(id => EX_VIDEOS_JE['b_' + id] = _JE[k]));
// Jeff Nippard: extra variants that share one of his technique videos.
[['https://www.youtube.com/watch?v=vcBig73ojpE', ['incline-bench-press-barbell', 'smith-machine-bench-press']],
 ['https://www.youtube.com/watch?v=bEv6CCg2BC8', ['pause-squat', 'box-squat', 'smith-machine-squat']],
 ['https://www.youtube.com/watch?v=VL5Ab0T07e4', ['trap-bar-deadlift', 'rack-pull']],
 ['https://www.youtube.com/watch?v=_RlRDWO2jfg', ['overhead-press-dumbbell', 'push-press']],
 ['https://www.youtube.com/watch?v=Hdc7Mw6BIEE', ['wide-grip-pull-up', 'close-grip-pull-up', 'assisted-pull-up', 'band-assisted-pull-up', 'negative-pull-up']],
 ['https://www.youtube.com/watch?v=O94yEoGXtBY', ['lat-pulldown-machine', 'straight-arm-pulldown']],
 ['https://youtu.be/_oyxCn2iSjU?t=95', ['romanian-deadlift-dumbbell', 'stiff-leg-deadlift']],
 ['https://www.youtube.com/watch?v=xDmFkJxPzeM', ['hip-thrust-machine', 'glute-bridge']],
 ['https://www.youtube.com/watch?v=yN6Q1UI_xkE', ['dip-chest', 'dip-triceps', 'straight-bar-dip', 'assisted-dip', 'ring-dip']]
].forEach(([u, ids]) => ids.forEach(id => { if (!EX_VIDEOS['b_' + id]) EX_VIDEOS['b_' + id] = [u, 'Jeff Nippard']; }));
const VID_CREATORS = ['Jeff Nippard', 'Jeremy Ethier'];
// Custom exercises named like a built-in one use the built-in's videos.
function vidKey(id) { if (EX_VIDEOS[id] || EX_VIDEOS_JE[id] || LIB[id]) return id; const ex = exById(id); const b = 'b_' + String(ex.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''); return LIB[b] ? b : id; }
// "Bench Press (Barbell)" → "Barbell Bench Press", for YouTube searches.
function vidQueryName(name) { const m = String(name).match(/^(.*?)\s*\(([^)]+)\)\s*$/); return (m ? `${m[2]} ${m[1]}` : String(name)).replace(/\s+/g, ' ').trim(); }
function vidSearchUrl(who, name) { return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${who} ${vidQueryName(name)} form`); }
function myVideos() { if (!S.settings.myVideos || typeof S.settings.myVideos !== 'object') S.settings.myVideos = {}; return S.settings.myVideos; }
// Everything we can offer for one exercise: your pinned link, then each creator's video (or a search on their channel), then other coaches.
function exVideoList(id) {
  const ex = exById(id), k = vidKey(id), out = [], mine = myVideos()[id];
  if (mine) out.push({ kind: 'mine', who: 'Your video', url: mine });
  const jn = EX_VIDEOS[k], je = EX_VIDEOS_JE[k];
  out.push(jn && jn[1] === 'Jeff Nippard' ? { kind: 'video', who: 'Jeff Nippard', url: jn[0] } : { kind: 'search', who: 'Jeff Nippard', url: vidSearchUrl('Jeff Nippard', ex.name) });
  out.push(je ? { kind: 'video', who: 'Jeremy Ethier', url: je } : { kind: 'search', who: 'Jeremy Ethier', url: vidSearchUrl('Jeremy Ethier', ex.name) });
  if (jn && !VID_CREATORS.includes(jn[1])) out.push({ kind: 'video', who: jn[1], url: jn[0] });
  return out;
}
function exHasDirectVideo(id) { return exVideoList(id).some(v => v.kind !== 'search'); }
function vidRow(v) {
  const icon = v.kind === 'search' ? '<span aria-hidden="true" style="font-size:15px">🔍</span>' : '<span aria-hidden="true" style="color:var(--accent);font-size:15px">▶</span>';
  const what = v.kind === 'search' ? 'Search their channel' : v.kind === 'mine' ? 'Your pinned link' : 'Form video';
  return `<a class="item vidrow" href="${esc(v.url)}" target="_blank" rel="noopener" style="text-decoration:none;color:inherit">${icon}<div class="main"><div class="title">${esc(v.who)}</div><div class="sub">${what}</div></div>${I.chev}</a>`;
}
function exVideoCard(id) {
  const list = exVideoList(id), mine = myVideos()[id];
  return `<div class="card" style="padding:4px 14px 10px"><div class="eyebrow" style="margin:10px 0 2px">Form videos</div><div class="list">${list.map(vidRow).join('')}</div>
  <div class="row" style="gap:8px;margin-top:8px"><button class="btn sm" onclick="A.pinVideo('${id}')">${I.link} ${mine ? 'Change my link' : 'Pin my own video'}</button>${mine ? `<button class="btn sm ghost" onclick="A.unpinVideo('${id}')">Remove</button>` : ''}</div></div>`;
}
// Compact ▶ on the workout screen opens the same choices in a sheet.
function exVideoBtn(id, compact) {
  if (!compact) return exVideoCard(id);
  const direct = exHasDirectVideo(id);
  return `<button class="iconbtn" onclick="A.videoSheet('${id}')" aria-label="Form videos" title="Form videos" style="color:${direct ? 'var(--accent)' : 'var(--text2)'};font-size:15px">▶</button>`;
}
// Full-quality art pack (APK only): if www/art/ is installed next to index.html, use its vector files instead of the compressed copies.
let WG_HD = false;
(function () { try { const im = new Image(); im.onload = () => { WG_HD = true; if (UI.view === 'exercise') render(); }; im.src = 'art/_probe.svg'; } catch (e) { } })();
function wgFigure(id) {
  const s = WG_MAP[id]; if (!s || !WG_ART[s]) return '';
  const m = WG_META[s] || [];
  const mus = m[0] ? `<div class="small" style="text-align:center"><b style="color:var(--accent-text)">${esc(m[0])}</b>${m[1] && m[1].length ? ` <span class="muted">· also ${esc(m[1].join(', '))}</span>` : ''}</div>` : '';
  return `<div class="card stack" style="padding:12px 10px;gap:8px;align-items:center"><button class="wgart" style="--wg:url(${WG_HD ? `art/${s}.svg` : WG_ART[s]})" onclick="this.classList.toggle('paused')" aria-label="Exercise illustration — tap to pause"></button>${mus}<a class="small muted" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener" style="text-decoration:none">Illustration: Bryl Lim &amp; Everkinetic · CC BY-SA 4.0</a></div>`;
}
function exFigure(id) {
  const w = wgFigure(id); if (w) return w;
  const c = FIGS[id]; if (!c) return exPicPair(id);
  return `<div class="card" style="padding:12px 10px"><svg viewBox="0 0 240 150" width="100%" style="max-width:300px;display:block;margin:0 auto" fill="none" stroke-linecap="round" stroke-linejoin="round">${c}</svg></div>`;
}
