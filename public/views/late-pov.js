// A POV added to Kendra long after its task started, at the top of its Overview: the reason and what happened, in place of
// the meetings and the tenant nobody can record any more. Filled from the POV task's comments in Salesforce when it has any.
import { $, esc, api, ask, attempt, day, when, toast } from '../core.js';
import { ideas, forLate, forHappened } from '../suggest.js';
import { keptAt } from './pov-cancel.js';

const key = (id) => `cc.latePov.${id}`;
/** What Kendra understood of the comments, in a line. */
export function commentsRead(r) {
  if (!r?.written) return '';
  return `<p class="small muted" style="margin:0">Kendra read: ${r.topics.length ? esc(r.topics.join(', ').toLowerCase()) : 'nothing on what was done'}. ${r.reason ? `Reason: “${esc(r.reason)}”` : 'No reason given.'}${r.missing.length ? ` <span class="warn-t">Missing: ${esc(r.missing.join(', '))}.</span>` : ''}</p>`;
}

export function latePanel(d) {
  const l = d.late;
  if (!l || (!l.open && !l.done)) return '';
  if (!l.open)
    return `<details class="panel"><summary class="body small">Added to Kendra late: what happened, as ${esc(l.done.byName)} explained it</summary><div class="body stack" style="gap:8px">
      <div><b>Reason</b><div class="pc-text">${esc(l.reason)}</div></div><div><b>What happened</b><div class="pc-text">${esc(l.happened)}</div></div>
      ${l.caseUrl ? `<div><a href="${esc(l.caseUrl)}" target="_blank" rel="noopener noreferrer">Support case in Salesforce ↗</a></div>` : ''}<div class="small muted">${esc(when(l.done.at))}</div></div></details>`;
  const head = `<section class="panel pc-panel pc-late" id="latePov"><div class="head"><h3>What happened on this POV?</h3><span class="small muted">Added to Kendra late</span></div><div class="body stack" style="gap:12px">
    <p style="margin:0">${l.start ? `The POV task started on ${esc(day(l.start))}` : 'The POV task ended'}${l.taskStatus ? ` (${esc(l.taskStatus)} in Salesforce)` : ''}, before this POV was added to Kendra. Its meetings, criteria and tenant are not asked for.</p>`;
  const task = l.read.written ? `<div><b class="small">${l.read.from === 'tech' ? 'Technical status and next steps in Salesforce' : 'Comments on the POV task in Salesforce'}</b>${commentsRead(l.read)}</div>` : `<p class="small muted" style="margin:0">${l.read.inReport ? 'The POV task has no comments in Salesforce.' : 'The POV report has no Comments column yet, so what is written on the POV task is not read.'}</p>`;
  if (!l.canExplain) return `${head}${task}<p class="muted" style="margin:0">Waiting for the SE.</p></div></section>`;
  const k = keptAt(key(d.opportunity.id));
  const result = k.result ?? (l.result || l.read.result);
  const radio = (v, t) => `<label class="pc-radio"><input type="radio" name="result" value="${v}" ${result === v ? 'checked' : ''}> ${t}</label>`;
  return `${head}${task}
    <form id="lateForm" class="stack" style="gap:10px" novalidate>
      <label class="field">Reason<textarea name="reason" rows="2" maxlength="2000" placeholder="💬 Why it was not followed here">${esc(k.reason ?? (l.reason || l.read.reason))}</textarea></label>${ideas(forLate(), 'reason')}
      <label class="field">What happened on the POV<textarea name="happened" rows="5" maxlength="32000" placeholder="💬 What was done, and how it ended">${esc(k.happened ?? (l.happened || l.comments))}</textarea></label>${ideas(forHappened(d), 'happened')}
      <fieldset style="border:0;padding:0;margin:0"><legend class="small muted" style="padding:0;margin-bottom:4px">Was the POV successful?</legend><div class="pc-radios">${radio('successful', 'Yes')}${radio('unsuccessful', 'No')}</div></fieldset>
      ${l.trial.state === 'active' && l.askCase ? `<details ${k.caseUrl || l.caseUrl ? 'open' : ''}><summary class="small muted">🎫 Its trial still runs: add the support case (optional)</summary><label class="field" style="margin-top:8px">Salesforce link of the case raised to stop it<input name="caseUrl" type="url" maxlength="600" value="${esc(k.caseUrl ?? l.caseUrl ?? '')}" placeholder="https://….lightning.force.com/lightning/r/Case/500…/view"></label></details>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary">Mark as done</button><button type="button" class="btn" data-late="save">Save for later</button><button type="button" class="btn ghost" data-late="track">The POV is still running…</button></div>
      <p class="small muted" style="margin:0">✅ Once done, nothing more is asked.</p>
    </form></div></section>`;
}

export function wireLate(main, d, rerender) {
  const id = d.opportunity.id;
  const form = $('#lateForm', main);
  if (!form) return;
  const values = () => Object.fromEntries(new FormData(form));
  form.addEventListener('input', () => localStorage.setItem(key(id), JSON.stringify(values())));
  const post = async (body, msg) => {
    if (!(await attempt(() => api(`/opportunities/${encodeURIComponent(id)}/late`, { method: 'POST', body })))) return;
    localStorage.removeItem(key(id));
    toast(msg);
    rerender();
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    post({ ...values(), complete: true }, 'Done: the POV is completed');
  });
  $('[data-late="save"]', main).addEventListener('click', () => post(values(), 'Saved'));
  $('[data-late="track"]', main).addEventListener('click', async () => {
    if (await ask('Is this POV still running?', { ok: 'Follow it as usual', detail: 'Its tenant, success criteria, notes and meetings are then asked for, as on any other POV.' })) post({ track: true }, 'Followed as any other POV');
  });
}
