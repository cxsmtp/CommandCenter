// The customer view (show.html?opp=<id>): one POV on its own page, for the SE to share on screen with the customer.
// No menu, no search, no notifications and nothing about any other customer: it reads this POV's own data only (the
// POV, its Light Mission Zero, its Light Credit Guard and its success criteria). Closing the tab ends it.
import { $, esc, api, state, fmt, when } from '../core.js';
import { lmzTab, mountLmz } from './lmz-tab.js';
import { guardTab, mountGuard } from './guard-tab.js';

const TABS = [
  ['lmz', 'Light Mission Zero'],
  ['guard', 'Light Credit Guard'],
  ['criteria', 'Success criteria'],
];
const STATUS = { not_started: ['', 'Not started'], in_progress: ['warn-t', 'In progress'], met: ['ok-t', 'Completed successfully'], not_met: ['bad-t', 'Not met'], na: ['muted', 'Not applicable'] };
const root = $('#root');
const oppId = new URLSearchParams(location.search).get('opp') ?? '';

function stuck(what, how = '') {
  root.innerHTML = `<div class="show-stuck"><h1>${esc(what)}</h1>${how ? `<p class="muted">${how}</p>` : ''}</div>`;
}

function criteriaHtml(o) {
  const list = (o.criteria ?? []).filter((c) => c.status !== 'na');
  const met = list.filter((c) => c.status === 'met').length;
  if (!list.length) return '<section class="panel"><div class="body"><p class="muted" style="margin:0">No success criteria yet.</p></div></section>';
  return `<section class="panel"><div class="head"><h3>Success criteria</h3><span class="small muted">${fmt(met)} of ${fmt(list.length)} completed successfully</span></div>
    <div class="bar-track" style="margin:0 16px"><i style="width:${Math.round((met / list.length) * 100)}%"></i></div>
    <table class="tbl" style="margin-top:8px"><thead><tr><th>Criterion</th><th>Priority</th><th>Status</th></tr></thead><tbody>
      ${list.map((c) => `<tr><td><b>${esc(c.title)}</b>${c.statement && c.statement !== c.title ? `<div class="small muted">${esc(c.statement)}</div>` : ''}${c.status === 'met' && (c.autoEvidence ?? [])[0] ? `<div class="small ok-t">✓ ${esc(String(c.autoEvidence[0]).slice(0, 300))}</div>` : ''}</td><td>${c.priority === 'must' ? 'Must have' : 'Nice to have'}</td><td><span class="${STATUS[c.status]?.[0] ?? ''}">${esc(STATUS[c.status]?.[1] ?? c.status)}</span>${c.confirmedAt ? `<div class="small muted">${esc(when(c.confirmedAt))}</div>` : ''}</td></tr>`).join('')}
    </tbody></table></section>`;
}

async function main() {
  if (!oppId) return stuck('No POV was chosen.', 'Open it from the POV’s Light Mission Zero tab.');
  try {
    state.session = await api('/session');
  } catch {
    state.session = null;
  }
  if (!state.session?.user) return stuck('Sign in to Kendra first.', 'Sign in in another tab, then open this page again from the POV.');
  let d;
  try {
    d = await api(`/opportunities/${encodeURIComponent(oppId)}`);
  } catch (e) {
    return stuck('This POV cannot be shown.', esc(e.message));
  }
  const o = d.opportunity;
  document.title = `${o.customer} · POV`;
  let active = location.hash.replace('#', '') || 'lmz';
  if (!TABS.some(([k]) => k === active)) active = 'lmz';
  const draw = () => {
    root.innerHTML = `<div class="show">
      <header class="show-top">
        <div class="show-who">${o.logo ? `<img src="/api/opportunities/${encodeURIComponent(o.id)}/logo" alt="" class="show-logo">` : ''}<div><h1>${esc(o.customer)}</h1><p class="small muted">Proof of value${o.startDate ? ` · ${esc(o.startDate)}${o.endDate ? ` to ${esc(o.endDate)}` : ''}` : ''}</p></div></div>
        <button class="btn ghost" data-act="close" title="End the customer view">Close</button>
      </header>
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === active}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div id="showBody">${active === 'lmz' ? lmzTab() : active === 'guard' ? guardTab() : criteriaHtml(o)}</div>
    </div>`;
    for (const b of root.querySelectorAll('[data-tab]'))
      b.addEventListener('click', () => {
        active = b.dataset.tab;
        history.replaceState(null, '', `#${active}`);
        draw();
      });
    root.querySelector('[data-act="close"]').addEventListener('click', () => {
      window.close();
      // A tab the script did not open cannot close itself: say so.
      setTimeout(() => stuck('You can close this tab now.'), 200);
    });
    if (active === 'lmz') mountLmz($('#lmzTab', root), o.id, { present: true });
    if (active === 'guard') mountGuard($('#guardTab', root), o.id, { present: true });
  };
  draw();
}

// Signed out in another tab: this page stops showing the POV.
document.addEventListener('cc:signed-out', () => stuck('Signed out.', 'Sign in to Kendra again, then open this page from the POV.'));
main();
