/* ---------- theme ---------- */
function applyTheme() {
  const r = document.documentElement; const t = S.settings.theme;
  if (t === 'dark' || t === 'light') r.setAttribute('data-theme', t); else r.removeAttribute('data-theme');
  if (S.settings.accent && S.settings.accent !== 'ember') r.setAttribute('data-accent', S.settings.accent); else r.removeAttribute('data-accent');
}

