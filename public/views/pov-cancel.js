// The POV task cancelled in Salesforce, at the top of the POV's Overview: what Kendra knows (trial, users disabled), the
// SE's explanation with the timeline and the support case, and the manager who reads it and cancels the POV.
import { $, esc, api, ask, attempt, day, when, toast } from '../core.js';
import { ideas, forHappened, forOutcome } from '../suggest.js';

const TRIAL = { active: 'Still active', expired: 'Expired', stopped: 'Stopped', none: 'No trial was created', unknown: 'Created; Kendra cannot tell whether it still runs' };
const key = (id) => `cc.povCancel.${id}`;
/** What was typed in a form and not saved yet, kept in this browser. */
export const keptAt = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') ?? {};
  } catch {
    return {};
  }
};
const kept = (id) => keptAt(key(id));
const users = (n) => `${n} user${n === 1 ? '' : 's'}`;
const names = (l) => l.join(' or ') || 'an Admin';

/** Where the trial stands, and what Kendra did about its users. */
function facts(c) {
  const t = c.trial;
  const u = c.production
    ? 'Kept for production: nobody is disabled'
    : c.gateError
      ? `<span class="bad-t">${esc(c.gateError)}</span>${c.disabled ? ` (${users(c.disabled)} disabled)` : ''}`
      : c.disabled
        ? `${users(c.disabled)} outside Checkmarx disabled by Kendra`
        : !['active', 'unknown'].includes(t.state)
          ? ''
          : t.connected
            ? 'None disabled: Kendra checks every 5 minutes'
            : '<span class="bad-t">The tenant is not connected to Kendra, so its users cannot be disabled from here</span>';
  const rows = [
    ['POV task', `${esc(c.taskStatus || 'Cancelled')} in Salesforce, seen ${esc(when(c.at))}`],
    ['Trial', `${esc(TRIAL[t.state])}${t.end ? ` · licence ${t.start ? `${esc(day(t.start))} to ` : 'to '}${esc(day(t.end))}` : ''}${t.said ? ` · trials report: ${esc(t.said)}` : ''}`],
    ...(u ? [['Tenant users', u]] : []),
    ...(c.sfStage ? [['Opportunity', `${esc(c.sfStage)} in Salesforce${c.sfOver ? ' (closed or omitted)' : ' (still open)'}`]] : []),
  ];
  return `<dl class="pc-facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
const said = (c) => `<div class="stack" style="gap:8px">
    ${c.caseUrl ? `<div><b>Support case</b><br><a href="${esc(c.caseUrl)}" target="_blank" rel="noopener noreferrer">Open the case in Salesforce ↗</a></div>` : ''}
    <div><b>Timeline</b><div class="pc-text">${esc(c.timeline)}</div></div>
    <div><b>What happened</b><div class="pc-text">${esc(c.happened)}</div></div>
    <div class="small muted">${esc(c.byName)}, ${esc(when(c.explainedAt))}</div></div>`;

export function cancelPanel(d) {
  const c = d.cancel;
  if (!c) return '';
  if (!c.open) return c.done && c.explainedAt ? `<details class="panel"><summary class="body small">Why this POV was cancelled, as ${esc(c.byName)} explained it</summary><div class="body">${facts(c)}${said(c)}</div></details>` : '';
  const head = (t) => `<section class="panel pc-panel" id="povCancelled"><div class="head"><h3>The POV task is cancelled in Salesforce</h3><span class="small muted">${t}</span></div><div class="body stack" style="gap:12px">${facts(c)}`;
  if (c.explainedAt)
    return `${head('Explained: a manager reads it')}${said(c)}
      ${c.canCancel ? '<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn danger-fill" data-pc="approve">I have read it: cancel the POV</button><button type="button" class="btn" data-pc="return">Send it back…</button></div>' : ''}
      <p class="small muted" style="margin:0">The opportunity is still open in Salesforce, so the POV stays open until ${esc(names(c.readers))} cancels it. If Salesforce closes or omits the opportunity first, Kendra cancels the POV itself.</p></div></section>`;
  if (!c.canExplain) return `${head('Waiting for the SE')}<p style="margin:0">The SE has not said what happened yet.</p></div></section>`;
  const k = kept(d.opportunity.id);
  const timeline = k.timeline ?? (c.timeline || c.known.map((x) => `${x.day}: ${x.what}`).join('\n'));
  return `${head('The SE says what happened')}
    ${c.returned ? `<div class="sf-tip"><b>${esc(c.returned.byName)} sent it back:</b> ${esc(c.returned.note)}</div>` : ''}
    <form id="pcForm" class="stack" style="gap:10px" novalidate>
      ${c.caseNeeded ? `<label class="field">Salesforce link of the support case raised to stop the POV tenant<input name="caseUrl" type="url" maxlength="600" value="${esc(k.caseUrl ?? c.caseUrl ?? '')}" placeholder="https://….lightning.force.com/lightning/r/Case/500…/view"></label>` : ''}
      <label class="field">Timeline<textarea name="timeline" rows="6" maxlength="4000">${esc(timeline)}</textarea><small class="muted">🤖 Started for you: correct it, add the rest.</small></label>
      <label class="field">What happened<textarea name="happened" rows="3" maxlength="32000" placeholder="💬 Why, and what was agreed with the customer">${esc(k.happened ?? (c.happened || d.opportunity.salesforce?.taskComments || ''))}</textarea></label>${ideas([...forOutcome('cancelled', d).slice(0, 4), ...forHappened(d).slice(0, 1)], 'happened')}
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary">Complete</button><button type="button" class="btn" data-pc="save">Save for later</button></div>
      <p class="small muted" style="margin:0">${c.sfOver ? 'The opportunity is closed or omitted in Salesforce: completing this cancels the POV.' : `The opportunity is still open in Salesforce: the POV stays open until ${esc(names(c.readers))} has read this and cancels it.`}</p>
    </form></div></section>`;
}

export function wireCancel(main, d, rerender) {
  const id = d.opportunity.id;
  const base = `/opportunities/${encodeURIComponent(id)}/pov-cancel`;
  const form = $('#pcForm', main);
  const values = () => Object.fromEntries(new FormData(form));
  // What is typed is kept in this browser until it is saved: a live update never takes it away.
  form?.addEventListener('input', () => localStorage.setItem(key(id), JSON.stringify(values())));
  const post = async (path, body, msg) => {
    const r = await attempt(() => api(`${base}${path}`, { method: 'POST', body }));
    if (!r) return;
    if (!path) localStorage.removeItem(key(id));
    toast(typeof msg === 'function' ? msg(r) : msg);
    rerender();
  };
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    post('', { ...values(), complete: true }, (r) => (r.opportunity.stage === 'cancelled' ? 'Completed: the POV is cancelled' : 'Completed: your manager is told'));
  });
  $('[data-pc="save"]', main)?.addEventListener('click', () => post('', values(), 'Saved'));
  $('[data-pc="approve"]', main)?.addEventListener('click', async () => {
    if (await ask(`Cancel the POV of ${d.opportunity.customer}? The SE’s explanation is kept as the reason.`, { ok: 'Cancel the POV', danger: true })) post('/approve', { read: d.cancel.explainedAt }, 'POV cancelled');
  });
  $('[data-pc="return"]', main)?.addEventListener('click', async () => {
    const note = await ask('What is missing in the explanation?', { title: 'Send it back', input: '', type: 'textarea', ok: 'Send it back', suggest: ideas([{ i: '📅', t: 'Add the dates' }, { i: '❓', t: 'Say why the customer stopped' }, { i: '🔗', t: 'Add the support case' }], 'answer') });
    if (note?.trim()) post('/return', { note }, 'Sent back to the SE');
  });
}
