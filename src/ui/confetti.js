/* ---- confetti ---- */
function confetti() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#confetti'); c.classList.remove('hidden'); c.width = innerWidth; c.height = innerHeight; const ctx = c.getContext('2d');
  const cols = [getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#D9480F', '#E6B422', '#3DBB74', '#6C93E8']; const ps = Array.from({ length: 120 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, s: 5 + Math.random() * 6, col: cols[Math.floor(Math.random() * cols.length)], r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2 }));
  let t = 0; const step = () => { ctx.clearRect(0, 0, c.width, c.height); ps.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); }); if (++t < 160) requestAnimationFrame(step); else { ctx.clearRect(0, 0, c.width, c.height); c.classList.add('hidden'); } }; step();
}

