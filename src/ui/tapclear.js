/* ---------- tap a set box to replace its number (no deleting first) ---------- */
// On focus the old number moves into the grey placeholder and the box empties, so you just type.
// Leave without typing and the old number comes back untouched.
const TAP_SEL = '.setrow input';
document.addEventListener('focusin', e => {
  const el = e.target; if (!el.matches || !el.matches(TAP_SEL) || !S.settings.tapClears) return;
  if (el.value === '' || el.dataset.prev != null) return;
  el.dataset.prev = el.value; el.dataset.ph = el.placeholder; el.placeholder = el.value; el.value = '';
}, true);
// Some browsers fire "change" for the emptied box: put the old number back and stop it reaching the handler.
document.addEventListener('change', e => {
  const el = e.target; if (!el.matches || !el.matches(TAP_SEL) || el.dataset.prev == null) return;
  if (el.value === '') { el.value = el.dataset.prev; e.stopPropagation(); }
}, true);
document.addEventListener('focusout', e => {
  const el = e.target; if (!el.matches || !el.matches(TAP_SEL) || el.dataset.prev == null) return;
  if (el.value === '') el.value = el.dataset.prev;
  if (el.dataset.ph != null) el.placeholder = el.dataset.ph;
  delete el.dataset.prev; delete el.dataset.ph;
}, true);

