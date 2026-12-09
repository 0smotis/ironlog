/* ---- boot ---- */
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#layer').lastElementChild) closeLayer(); });
initStore();
