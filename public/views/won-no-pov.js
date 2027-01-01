// Won, with its POV task cancelled in Salesforce or no POV task at all: the SE says how, at the top of the POV's Overview.
// It goes by itself when a Salesforce read brings a POV task that is not cancelled.
import { $, esc, api, attempt, when, toast } from '../core.js';
import { ideas, forWonNoPov } from '../suggest.js';
import { keptAt } from './pov-cancel.js';

const key = (id) => `cc.wonNoPov.${id}`;
export function wonPanel(d) {
  const w = d.won;
  if (!w || (!w.open && !w.at)) return '';
  if (!w.open) return `<details class="panel"><summary class="body small">🏆 Won without a POV: how, as ${esc(w.byName)} explained it</summary><div class="body"><div class="pc-text">${esc(w.text)}</div><div class="small muted">${esc(when(w.at))}</div></div></details>`;
  const why = w.why === 'cancelled' ? 'its POV task is <b>Cancelled</b> in Salesforce' : 'Salesforce has <b>no POV task</b> for it';
  return `<section class="panel pc-panel" id="wonNoPov"><div class="head"><h3>Won without a POV?</h3><span class="small muted">Salesforce read ${esc(when(w.readAt))}</span></div><div class="body stack" style="gap:12px">
    <p style="margin:0">The deal is won, but ${why}.</p>
    ${w.canExplain ? `<form id="wonForm" class="stack" style="gap:10px" novalidate><label class="field">How was it won?<textarea name="text" rows="3" maxlength="4000" placeholder="💬 What took the place of the POV">${esc(keptAt(key(d.opportunity.id)).text ?? '')}</textarea></label>${ideas(forWonNoPov(), 'text')}
      <div><button class="btn primary">Save</button></div></form>` : '<p class="muted" style="margin:0">Waiting for the SE.</p>'}
    <p class="small muted" style="margin:0">☁️ There was a POV? Put its task right in Salesforce: this goes at the next read.</p></div></section>`;
}
export function wireWon(main, d, rerender) {
  const form = $('#wonForm', main);
  if (!form) return;
  const id = d.opportunity.id;
  form.addEventListener('input', () => localStorage.setItem(key(id), JSON.stringify({ text: form.elements.text.value })));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!(await attempt(() => api(`/opportunities/${encodeURIComponent(id)}/won-no-pov`, { method: 'POST', body: { text: form.elements.text.value } })))) return;
    localStorage.removeItem(key(id));
    toast('Saved: your manager can read it');
    rerender();
  });
}
