// The days a person gets their Kendra emails on: theirs to pick, at least as many as their supervisor asks for. Shown on
// Your profile and on Daily emails.
import { esc, api, toast } from '../core.js';

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri']];
export const daysText = (days) => (days.length >= 5 ? 'Every working day' : days.map((d) => DAYS[d - 1][1]).join(', '));
/** The fewest a week, to choose from; `blank` is what an empty choice says. */
export const minOptions = (min, blank = '') => `${blank ? `<option value="" ${min ? '' : 'selected'}>${esc(blank)}</option>` : ''}${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${n === min ? 'selected' : ''}>${n === 5 ? 'Every working day' : `At least ${n} a week`}</option>`).join('')}`;

const html = (p) => `<div class="md-pick"><div class="status-pick" role="group" aria-label="The days your emails come">${DAYS.map(([d, l]) => `<button type="button" data-day="${d}" aria-pressed="${p.days.includes(d)}"${p.min >= 5 ? ' disabled' : ''}>${l}</button>`).join('')}</div>
  ${p.min >= 5 ? '' : `<div class="md-pre"><button type="button" class="linkish" data-preset="1,2,3,4,5">Every working day</button>${p.min <= 3 ? '<button type="button" class="linkish" data-preset="1,3,5">Every other day</button>' : ''}</div>`}
  <p class="small muted" style="margin:0" aria-live="polite">${p.min >= 5 ? `${p.boss ? `${esc(p.boss)} asks for them every working day.` : 'They come every working day.'}` : p.min > 1 ? `${p.boss ? esc(p.boss) : 'Your supervisor'} asks for at least ${p.min} a week: pick the days that suit you.` : 'Pick the days that suit you: at least one a week.'}</p></div>`;

export async function mountMailDays(box) {
  if (!box) return;
  let p;
  try {
    p = await api('/me/mail-days');
  } catch (e) {
    box.innerHTML = `<p class="small bad-t">${esc(e.message)}</p>`;
    return;
  }
  const draw = (focus) => {
    box.innerHTML = html(p);
    for (const b of box.querySelectorAll('[data-day]')) b.addEventListener('click', () => {
      const d = Number(b.dataset.day);
      const next = p.days.includes(d) ? p.days.filter((x) => x !== d) : [...p.days, d];
      if (next.length < p.min) return toast(p.min === 1 ? 'Keep at least one day' : `At least ${p.min} a week: add another day first`);
      return save(next, `[data-day="${d}"]`);
    });
    for (const b of box.querySelectorAll('[data-preset]')) b.addEventListener('click', () => save(b.dataset.preset.split(',').map(Number), `[data-preset="${b.dataset.preset}"]`));
    if (focus) box.querySelector(focus)?.focus();
  };
  const save = async (days, focus) => {
    try {
      p = await api('/me/mail-days', { method: 'PUT', body: { days } });
      toast(`Saved: ${daysText(p.days)}`);
    } catch (e) {
      toast(e.message);
    }
    draw(focus);
  };
  draw();
}
