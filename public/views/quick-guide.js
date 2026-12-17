// The quick guide in the side menu: the steps of a POV, each with how to do it in Kendra and how many of your own POVs
// need it today. It is built from the same checks as the daily email (GET /guide), so it is never out of date: a step
// done everywhere shows a tick, one with work to do shows the count and opens the POV where it is done.
import { esc, api } from '../core.js';

let last = '';
let lastAt = 0;
let loading = null;
const OPEN_KEY = 'cc.guide.open';
const isOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) !== '0';
  } catch {
    return true;
  }
};
const keepOpen = (open) => {
  try {
    localStorage.setItem(OPEN_KEY, open ? '1' : '0');
  } catch {}
};
const mac = () => /Mac|iPhone|iPad/.test(navigator.platform);

function html(g) {
  const todo = g.steps.reduce((t, s) => t + s.count, 0);
  const steps = g.steps
    .map((s) => {
      const shown = s.items.slice(0, 3);
      const items = shown.map((i) => `<a href="${esc(i.href)}" class="qg-item ${i.level === 'bad' ? 'bad' : ''}" title="${esc(`${i.customer}: ${i.text}`)}">${esc(i.action.replace(/\s*\([^)]*\)\s*$/, ''))}<small>${esc(i.customer)}</small></a>`).join('');
      const more = s.count > shown.length ? `<a class="qg-more" href="#/dashboard">and ${s.count - shown.length} more on the Portfolio</a>` : '';
      return `<details class="qg-step${s.count ? ' todo' : ''}"><summary><span class="qg-mark" aria-hidden="true">${s.count ? s.count : '✓'}</span><span>${esc(s.title)}</span><span class="sr-only">${s.count ? `${s.count} to do` : 'nothing to do'}</span></summary><p>${esc(s.how)}</p>${items}${more}</details>`;
    })
    .join('');
  return `<details class="qg" ${isOpen() ? 'open' : ''}><summary class="qg-head"><span>Quick guide</span><span class="qg-sum">${g.povs ? (todo ? `${todo} to do` : 'all up to date') : ''}</span></summary>
    <div class="qg-body">${steps}
      <p class="qg-tip"><kbd>${mac() ? '⌘' : 'Ctrl'} K</kbd> finds any POV, person or page.</p>
      <a class="qg-full" href="#/settings/help">The full user guide</a></div></details>`;
}

function paint(box, markup) {
  if (!box || box.qgHtml === markup) return;
  // Steps opened by the reader stay open when the counts change.
  const opened = new Set([...box.querySelectorAll('.qg-step[open] summary span:nth-child(2)')].map((s) => s.textContent));
  box.innerHTML = markup;
  box.qgHtml = markup;
  for (const d of box.querySelectorAll('.qg-step')) if (opened.has(d.querySelector('summary span:nth-child(2)').textContent)) d.open = true;
  box.querySelector('.qg')?.addEventListener('toggle', (e) => keepOpen(e.target.open));
}

/** Fills the guide in the menu: at once from what it showed last, then with today's counts (at most every 20 s; 3 s after a change). */
export function refreshGuide({ minAge = 20_000 } = {}) {
  const box = document.getElementById('navGuide');
  if (!box) return;
  if (last) paint(box, last);
  if (loading || Date.now() - lastAt < minAge) return;
  loading = api('/guide')
    .then((g) => {
      last = html(g);
      lastAt = Date.now();
      paint(document.getElementById('navGuide'), last);
    })
    .catch(() => {})
    .finally(() => (loading = null));
}
