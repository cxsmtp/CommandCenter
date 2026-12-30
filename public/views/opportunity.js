// One opportunity, from discovery to the outcome: the micro view a manager drills into and the SE works in.
import { contactFields, wireContact, takeContact } from './contact.js';
import { cancelPanel, wireCancel } from './pov-cancel.js';
import { latePanel, wireLate } from './late-pov.js';
import { oppTitle, oppSub, $, $$, esc, fmt, api, pngFromSvg, state, can, ago, when, day, tc, toast, attempt, download, copy, openDialog, closeDialog, formData, HEALTH, sevBar, sevLegend, progressBar, ring, scanTypeBadge, stageBadge, daysBadge, alertList, table, peopleOptions, reloadPeople, ask, quarterSelect, quarterLabel, acvText, acvInput, typeahead } from '../core.js';

const AM_ROLES = ['Account manager', 'Checkmarx sponsor'];
const SE_ROLES = ['Solution engineer', 'Checkmarx technical lead'];
import { feed } from './dashboard.js';
import { aiTab, wireAiTab } from './ai-tab.js';
import { lmzTab, mountLmz } from './lmz-tab.js';
import { sfdcTab, mountSfdc } from './sfdc-tab.js';
import { guardTab, mountGuard } from './guard-tab.js';
import { getCatalog, capabilityPicker } from './new-opportunity.js';

const TABS = [
  ['overview', 'Overview'],
  ['criteria', 'Criteria'],
  ['tenant', 'Tenant'],
  ['lmz', 'MZ'],
  ['guard', 'CG'],
  ['sfdc', 'SFDC data'],
  ['ai', 'AI & value'],
  ['notes', 'Notes & tasks'],
  ['email', 'Customer'],
  ['report', 'Results'],
];
/** The tabs in the order an Admin set for everyone (Arrange tabs); any tab not in it keeps its place at the end. */
const tabsInOrder = () => {
  const order = state.meta?.oppTabs ?? [];
  const pos = (k) => (order.includes(k) ? order.indexOf(k) : order.length + TABS.findIndex(([x]) => x === k));
  return [...TABS].sort((a, b) => pos(a[0]) - pos(b[0]));
};
// Where the tabs that were folded into others now live.
const MOVED = { results: 'report', discovery: 'email', sessions: 'notes', history: 'report' };
let current = null; // the detail last read
let catalog = null;

// In a drawer (opened from a list), tabs and links stay in the drawer; on its own page, they move the page.
let drawerCtx = null;
const tabHref = (t, extra = '') => (drawerCtx ? `${drawerCtx.base}?open=${encodeURIComponent(oid())}&tab=${t}${extra ? `&x=${extra}` : ''}` : `#/opp/${oid()}/${t}${extra ? `?${extra}` : ''}`);
// Under a task link that comes from Salesforce: why it cannot be changed here, and where it is changed.
const SF_TASK_NOTE = '<p class="small muted" style="margin:-4px 0 0">From Salesforce, so it cannot be changed here: it is the POC task of this opportunity in the POV report, and every Salesforce read keeps it the same as Salesforce. If it is the wrong task, put the right one in Salesforce (one task with the Subject POC on the opportunity), then press Get Salesforce data.</p>';
const wants = (x) => new RegExp(`[?&](x=)?${x}(&|$)`).test(location.hash);

export async function renderOpportunity(main, id, tab, { crumbs, drawer = null }) {
  drawerCtx = drawer;
  const [d, cat] = await Promise.all([api(`/opportunities/${encodeURIComponent(id)}`), getCatalog()]);
  current = d;
  catalog = cat;
  const o = d.opportunity;
  const r = d.row;
  const active = TABS.some(([k]) => k === (MOVED[tab] ?? tab)) ? MOVED[tab] ?? tab : 'overview';
  crumbs(`<a href="#/dashboard">Portfolio</a> <span class="muted">/</span> <span class="chip" style="background:${tc(r.colour)}"></span> <b>${esc(oppTitle(o))}</b>`);
  const next = d.canEdit ? nextAction(d) : null;
  const links = [o.salesforceUrl ? `<a href="${esc(o.salesforceUrl)}" target="_blank" rel="noopener noreferrer">Salesforce ↗</a>` : '', o.sfTaskUrl ? `<a href="${esc(o.sfTaskUrl)}" target="_blank" rel="noopener noreferrer">SFDC task ↗</a>` : '', o.sharepointUrl ? `<a href="${esc(o.sharepointUrl)}" target="_blank" rel="noopener noreferrer">SharePoint ↗</a>` : '', o.tenant ? `<a href="${esc(o.tenant.baseUrl)}" target="_blank" rel="noopener noreferrer">Checkmarx One ↗</a>` : ''].filter(Boolean);
  main.innerHTML = `
    <div class="opp-top">
      <div class="grow">
        <h1>${esc(oppTitle(o))}</h1>${oppSub(o) ? `<div class="muted" style="margin-top:-2px">${esc(oppSub(o))}</div>` : ''}
        <div class="opp-line">
          ${d.canEdit ? `<label class="stage-pick" title="Move to another stage"><span class="sr">Stage</span><select id="stagePick">${Object.entries(state.meta.stages).map(([k, l]) => `<option value="${k}" ${k === o.stage ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : stageBadge(o.stage)}
          ${daysBadge(r)}${r.muted ? '<span class="badge">Muted</span>' : ''}${o.insightsOff ? '<span class="badge" title="Insights does not count this POV (••• to change)">Left out of Insights</span>' : ''}
          <span class="muted">${esc(r.owner.name)}${o.name !== o.customer ? ` · ${esc(o.name)}` : ''}${o.closeQuarter ? ` · closes ${esc(quarterLabel(o.closeQuarter))}` : ''}${Number.isFinite(o.acv) ? ` · <b class="acv">ACV ${esc(acvText(o.acv))}</b>` : ''}</span>
        </div>
        ${links.length || o.salesforce ? `<div class="opp-links">${links.join('')}${sfChip(o.salesforce)}</div>` : ''}
        ${r.sfId ? `<div class="opp-sfid small"><span class="muted">Opportunity ID</span> <code title="The Salesforce opportunity ID, from its link: this POV’s key">${esc(r.sfIdFull || r.sfId)}</code> <button type="button" class="btn ghost xs" data-copy="${esc(r.sfIdFull || r.sfId)}" aria-label="Copy the opportunity ID">Copy</button></div>` : ''}
      </div>
      <div class="actions">${next ? `<button class="btn primary" data-next="${next.key}">${esc(next.label)}</button>` : ''}${d.canEdit && o.stage !== 'cancelled' && !['won', 'lost'].includes(o.stage) && (o.tenant || ['pov', 'completed', 'on_hold'].includes(o.stage)) ? '<button class="btn" data-act="cancel-pov">Cancel POV</button>' : ''}${d.canEdit ? '<button class="btn" data-act="edit">Edit</button><button class="btn ghost" data-act="opp-menu" aria-label="More">•••</button>' : '<span class="badge">View only</span>'}</div>
    </div>
    <div class="tabs" role="tablist">${tabsInOrder().map(([k, label]) => `<button role="tab" aria-selected="${k === active}" data-tab="${k}">${label}${k === 'criteria' && r.progress.total ? ` <span class="muted">${r.progress.met}/${r.progress.total}</span>` : ''}${k === 'tenant' && r.live ? ` <span class="dot ${r.live.health}"></span>` : ''}</button>`).join('')}${state.session.user.role === 'admin' && !state.session.viewing ? '<button type="button" class="btn ghost small tabs-arrange" data-act="arrange-tabs" title="Arrange the tabs for everyone (Admin)" aria-label="Arrange tabs">⇄</button>' : ''}</div>
    <div id="tabBody">${VIEWS[active](d)}</div>`;

  for (const b of $$('[data-tab]', main)) b.addEventListener('click', () => (location.hash = tabHref(b.dataset.tab)));
  $('[data-act="arrange-tabs"]', main)?.addEventListener('click', () => arrangeTabs(() => document.dispatchEvent(new CustomEvent('cc:rerender'))));
  main.querySelector('[data-copy]')?.addEventListener('click', async (e) => {
    try {
      await navigator.clipboard.writeText(e.currentTarget.dataset.copy);
      toast('Opportunity ID copied');
    } catch {
      toast('Copy did not work here: select the ID instead.', { bad: true });
    }
  });
  main.querySelector('#stagePick')?.addEventListener('change', async (e) => {
    const to = e.target.value;
    e.target.value = o.stage; // until it is saved
    if (to === 'completed') return completePov();
    if (to === 'cancelled') return cancelPov();
    if (o.stage === 'cancelled') return revivePov(to);
    let outcomeReason;
    if (['won', 'lost', 'cancelled'].includes(to)) {
      outcomeReason = await ask(`Why was it ${to}?`, { input: '', placeholder: 'Optional: a line for the record', ok: 'Save' });
      if (outcomeReason === null) return;
    }
    await save({ stage: to, outcomeReason }, `Stage: ${state.meta.stages[to]}`);
  });
  main.querySelector('[data-next]')?.addEventListener('click', () => doFix(next.key));
  main.querySelector('[data-act="opp-menu"]')?.addEventListener('click', oppMenu);
  main.querySelector('[data-act="cancel-pov"]')?.addEventListener('click', cancelPov);
  main.querySelector('[data-act="edit"]')?.addEventListener('click', () => editAll());
  WIRES[active]?.(main, d);
  on(main, '[data-sf-log]', async (b) => {
    b.disabled = true;
    const r = await attempt(() => api(`/opportunities/${oid()}/salesforce/log`, { method: 'POST', body: { kind: b.dataset.sfLog, itemId: b.dataset.item || undefined } }));
    b.disabled = false;
    if (r) {
      toast('Sent to Salesforce');
      rerender();
    }
  });
}

// ——— Salesforce: the figures from the latest report, and logging to Salesforce ———
// ACV in US dollars (ACV converted in Salesforce): the only money Kendra shows, never the Amount in the deal's currency.
const usdAcv = (sf) => ((sf?.acvNew || 0) + (sf?.acvUpsell || 0) > 0 ? { value: (sf.acvNew || 0) + (sf.acvUpsell || 0), currency: 'USD' } : null);
const money = (a) => (a?.value ? acvText(a.value) : '');
const sfChip = (sf) => (sf ? `<span class="sf-chip" title="From the Salesforce report of ${esc(when(sf.reportAt))}"><span class="sf-cloud" aria-hidden="true"></span>${esc([sf.stage, money(usdAcv(sf)), sf.closeDate ? `closes ${day(sf.closeDate)}` : ''].filter(Boolean).join(' · '))}${sf.reportAt ? `<span class="muted"> · read ${esc(when(sf.reportAt))}</span>` : ''}</span>` : '');
const sfButton = (kind, itemId = '', logged = '') => (current.canEdit ? `<button class="btn sm ghost sf-log" data-sf-log="${kind}" ${itemId ? `data-item="${esc(itemId)}"` : ''} title="${logged ? `Sent to Salesforce ${esc(ago(logged))}` : 'Send to Salesforce as an activity'}">${logged ? '✓ Salesforce' : '→ Salesforce'}</button>` : '');
function sfPanel(o) {
  const sf = o.salesforce;
  const rows = sf ? [['Stage', sf.stage], ['ACV (USD)', money(usdAcv(sf))], ['Close date', sf.closeDate ? day(sf.closeDate) : ''], ['Probability', sf.probability !== undefined ? `${sf.probability}%` : ''], ['Forecast', sf.forecast], ['Next step', sf.nextStep], ['Owner', sf.owner]].filter(([, v]) => v) : [];
  const last = (o.sfLog ?? []).at(-1);
  return `<section class="panel"><div class="head"><h3>Salesforce</h3>${o.salesforceUrl ? `<a class="small" href="${esc(o.salesforceUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}</div><div class="body stack" style="gap:8px">
    ${rows.length ? `<dl class="sf-fields">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><div class="small muted">From the report of ${esc(when(sf.reportAt))}${sf.source === 'mailbox' ? ' (read from the report mailbox)' : ''}</div>` : '<span class="muted small">No Salesforce figures yet: they come with the next Get Salesforce data (an Admin reads the POV and MEDDIC reports for every POV). If the last read did not find this POV, the report in Salesforce has no row for its opportunity.</span>'}
    <div class="row center">${sfButton('status')}<span class="small muted">${last ? `Last sent ${esc(ago(last.at))}: ${esc(last.kind)}` : 'Sends where the POV stands as an activity'}</span></div>
  </div></section>`;
}

const rerender = () => document.dispatchEvent(new CustomEvent('cc:rerender'));
const oid = () => current.opportunity.id;
async function save(body, ok = 'Saved') {
  const r = await attempt(() => api(`/opportunities/${oid()}`, { method: 'PATCH', body }), ok);
  if (r) rerender();
  return r;
}
async function item(kind, body, ok = 'Saved') {
  const r = await attempt(() => api(`/opportunities/${oid()}/${kind}${body.id ? `/${body.id}` : ''}`, { method: 'POST', body }), ok);
  if (r) rerender();
  return r;
}
async function removeItem(kind, itemId, what) {
  // A must-have of a running POV was agreed at its start: removing it needs the reason, kept on the POV.
  const must = kind === 'criteria' && current.opportunity?.stage === 'pov' && current.opportunity.criteria?.find((c) => c.id === itemId)?.priority === 'must';
  if (must) {
    const why = await ask(`Remove ${what}? It is a must-have agreed when the POV started.`, { title: 'Why is it removed?', ok: 'Remove', danger: true, input: '', placeholder: 'e.g. The customer agreed it is out of scope (call of 12 Dec)' });
    if (why === null) return;
    if (await attempt(() => api(`/opportunities/${oid()}/${kind}/${itemId}?reason=${encodeURIComponent(why)}`, { method: 'DELETE' }), 'Removed')) rerender();
    return;
  }
  if (!(await ask(`Remove ${what}?`, { ok: 'Remove', danger: true }))) return;
  if (await attempt(() => api(`/opportunities/${oid()}/${kind}/${itemId}`, { method: 'DELETE' }), 'Removed')) rerender();
}
const ro = () => (current.canEdit ? '' : 'disabled');
const capName = (id) => catalog.catalog.find((c) => c.id === id)?.name ?? id;
const person = (id) => current.people[id] ?? '';

// ——— What to do next: from the gaps, each with the step that fixes it ———
const FIX = {
  tenant: 'connect', read: 'connect', key: 'connect', 'key-invalid': 'connect', 'tenant-gone': 'connect', 'tenant-disabled': 'go-tenant', unreachable: 'go-tenant', 'tenant-expired': 'go-tenant', 'tenant-ending': 'go-tenant', criteria: 'add-caps', 'must-open': 'go-criteria', engines: 'go-criteria', asked: 'add-caps', tools: 'go-criteria',
  overdue: 'edit', end: 'edit', salesforce: 'edit', sharepoint: 'edit', people: 'go-tenant', quiet: 'go-tenant', pool: 'go-tenant',
  stakeholders: 'add-person', tasks: 'go-notes', result: 'result', 'sf-lost': 'open-sf', 'sf-close': 'open-sf', 'sf-past': 'open-sf', 'sf-won': 'won',
};
const FIX_LABEL = { connect: 'Connect', 'add-caps': 'Add', 'go-criteria': 'Open', edit: 'Edit', 'go-tenant': 'Open', 'add-person': 'Add', 'go-notes': 'Open', result: 'Record', 'open-sf': 'Salesforce ↗', won: 'Mark won' };
/** Notes from the SE's manager: what they asked the SE to do on this POV, the SE's reply, and done or not. */
/** What a running POV waits on, and on whom (the customer or Checkmarx): it is Blocked while this is set. */
function blockerPanel(d) {
  const o = d.opportunity;
  if (o.stage !== 'pov' || (!o.blocker && !current.canEdit)) return '';
  const b = o.blocker;
  if (b?.text)
    return `<section class="panel bk-panel"><div class="body row center"><span class="dot bad"></span><div style="flex:1;min-width:200px"><b>Waiting on ${b.owner === 'customer' ? 'the customer' : 'Checkmarx'}</b> <span class="small muted">since ${esc(day(b.since))}${b.by ? ` · recorded by ${esc(person(b.by))}` : ''}</span><div>${esc(b.text)}</div></div>${current.canEdit ? '<button class="btn primary" data-act="unblock">It is unblocked</button>' : ''}</div></section>`;
  return `<details class="panel bk-panel"><summary class="body small">Waiting on the customer or on Checkmarx? Record it — the POV shows as Blocked, and who it waits on</summary><form id="bkForm" class="body row center" style="gap:8px;flex-wrap:wrap"><select name="owner" aria-label="Waiting on"><option value="customer">The customer</option><option value="checkmarx">Checkmarx</option></select><input name="text" required placeholder="e.g. Waiting for the repository access from their IT" style="flex:1;min-width:220px" aria-label="What it waits on"><input type="date" name="since" value="${new Date().toISOString().slice(0, 10)}" aria-label="Since"><button class="btn">Record</button></form></details>`;
}

function managerNotesPanel(d) {
  const o = d.opportunity;
  const notes = [...(o.managerNotes ?? [])].sort((a, b) => Number(a.done) - Number(b.done) || b.at.localeCompare(a.at));
  if (!notes.length && !d.canDirect) return '';
  const me = state.session.user.id;
  const isSe = me === o.ownerId;
  const today = new Date().toISOString().slice(0, 10);
  const open = notes.filter((n) => !n.done);
  const item = (n) => {
    const late = !n.done && n.due && n.due < today;
    const acts = [
      isSe && !n.done ? '<input class="mn-r" placeholder="Reply (optional): what you did" aria-label="Reply"><button class="btn sm primary" data-mn-done>Mark done</button>' : '',
      n.done && (isSe || d.canDirect) ? '<button class="btn sm ghost" data-mn-undo>Reopen</button>' : '',
      !isSe && d.canDirect && n.by === me ? '<button class="btn sm ghost" data-mn-del>Remove</button>' : '',
    ].join('');
    return `<li class="mn ${n.done ? 'done' : ''}" data-mn="${esc(n.id)}">
      <div class="mn-head"><b>${esc(n.byName || person(n.by) || 'Manager')}</b><span class="small muted">${esc(ago(n.at))}${n.due ? ` · <span class="${late ? 'bad-t' : ''}">by ${esc(day(n.due))}${late ? ' (overdue)' : ''}</span>` : ''}</span>${n.done ? `<span class="badge ok">Done${n.doneBy ? ` · ${esc(person(n.doneBy))}` : ''}</span>` : '<span class="badge warn">For the SE</span>'}</div>
      <div class="mn-text">${esc(n.text)}</div>
      ${n.reply ? `<div class="mn-reply"><span class="small muted">${esc(person(o.ownerId) || 'SE')}:</span> ${esc(n.reply)}</div>` : ''}
      ${acts ? `<div class="mn-acts">${acts}</div>` : ''}
    </li>`;
  };
  const form = d.canDirect
    ? `<form id="mnForm" class="mn-form"><textarea name="text" rows="2" required placeholder="What should ${esc(person(o.ownerId) || 'the SE')} do on this POV?" aria-label="Note for the SE"></textarea><div class="row center"><label class="small muted">By <input type="date" name="due" min="${today}"></label><span class="spacer"></span><button class="btn">Send to the SE</button></div></form>`
    : '';
  return `<section class="panel mnotes"><div class="head"><h3>Manager’s notes</h3><span class="small ${open.length ? 'warn-t' : 'muted'}">${open.length ? `${open.length} for the SE to do` : notes.length ? 'all done' : ''}</span></div>
    ${form}
    ${notes.length ? `<ul class="mn-list">${notes.map(item).join('')}</ul>` : ''}
  </section>`;
}
function wireManagerNotes(main) {
  const base = `/opportunities/${oid()}/manager-notes`;
  $('#mnForm', main)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const r = await attempt(() => api(base, { method: 'POST', body: { text: f.text.value, due: f.due.value } }), 'Sent to the SE: it is in their to-do and their end-of-day email');
    if (r) rerender();
  });
  for (const li of $$('[data-mn]', main)) {
    const id = li.dataset.mn;
    const patch = async (body, msg) => (await attempt(() => api(`${base}/${id}`, { method: 'PATCH', body }), msg)) && rerender();
    li.querySelector('[data-mn-done]')?.addEventListener('click', () => {
      const reply = li.querySelector('.mn-r')?.value.trim();
      patch({ done: true, ...(reply ? { reply } : {}) }, 'Done: your manager is told');
    });
    li.querySelector('[data-mn-undo]')?.addEventListener('click', () => patch({ done: false }, 'Reopened'));
    li.querySelector('[data-mn-del]')?.addEventListener('click', async () => {
      if (!(await ask('Remove this note? The SE no longer sees it.', { ok: 'Remove', danger: true }))) return;
      if (await attempt(() => api(`${base}/${id}`, { method: 'DELETE' }), 'Note removed')) rerender();
    });
  }
}
/** The one thing to do now, for the button beside the name. */
function nextAction(d) {
  const o = d.opportunity;
  const r = d.row;
  if (o.stage === 'cancelled') return { key: 'revive', label: 'Revive the POV' };
  if (d.cancel?.open && (d.cancel.explainedAt ? d.cancel.canCancel : d.cancel.canExplain)) return { key: 'pov-cancel', label: d.cancel.explainedAt ? 'Read why it was cancelled' : 'Explain the cancelled task' };
  if (d.late?.open) return { key: 'late-pov', label: 'Say what happened' };
  if (state.session.user.id === o.ownerId && (o.managerNotes ?? []).some((n) => !n.done)) return { key: 'manager-note', label: 'Do what your manager asked' };
  if (!o.sfTaskUrl && state.session.user.role !== 'admin' && !['won', 'lost'].includes(o.stage)) return { key: 'sf-task', label: 'Add the SFDC task link' };
  if (o.povResult === 'successful' && !['won', 'lost', 'cancelled'].includes(o.stage)) return { key: 'share', label: 'Share the results' };
  if (o.stage === 'completed' && !o.povResult) return { key: 'result', label: 'Record the result' };
  if (!r.progress.total && !(d.late?.done && o.stage === 'completed')) return { key: 'add-caps', label: 'Add success criteria' };
  if (['pov', 'technical'].includes(o.stage) && !o.tenant) return { key: 'connect', label: 'Connect the tenant' };
  if (o.stage === 'pov' && (r.daysLeft !== null && r.daysLeft <= 0 || (r.progress.must && r.progress.mustMet === r.progress.must))) return { key: 'result', label: 'Complete the POV' };
  return { key: 'note', label: 'Add a note' };
}
async function doFix(key, gap = null) {
  if (key === 'revive') return revivePov();
  if (key === 'pov-cancel') return showCancelled();
  if (key === 'late-pov') return showPanel('#latePov');
  if (key === 'sf-task') return addTaskLink();
  if (key === 'manager-note') return document.querySelector('.mnotes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (key === 'connect') return connectTenant();
  if (key === 'add-caps') return addCapabilities();
  if (key === 'edit') return editDetails();
  if (key === 'add-person') return editPerson(null);
  if (key === 'share') return (location.hash = tabHref('email', 'completion'));
  if (key === 'won') return save({ stage: 'won' }, 'Marked won');
  if (key === 'open-sf') return current.opportunity.salesforceUrl && open(current.opportunity.salesforceUrl, '_blank', 'noopener');
  if (key === 'note') {
    const text = await ask('Add a note', { input: '', placeholder: 'What happened, what was decided, what to remember', ok: 'Add note' });
    if (text?.trim()) item('notes', { text }, 'Note added');
    return;
  }
  if (key === 'result') return completePov();
  if (key.startsWith('go-')) location.hash = tabHref(key.slice(3));
}
const showCancelled = () => showPanel('#povCancelled');
/** Brings a panel of the Overview into view, ready to type in. */
function showPanel(sel) {
  const p = $(sel);
  if (!p) return (location.hash = tabHref('overview'));
  p.scrollIntoView({ behavior: 'smooth', block: 'start' });
  p.querySelector('input, textarea, button')?.focus({ preventScroll: true });
}
/** Cancel a POV (its tenant stays connected unless asked; it is then read only every 6 hours), or reopen it. */
async function cancelPov() {
  // Its task is cancelled in Salesforce: the explanation, and the manager who reads it, at the top of the Overview.
  if (current.cancel?.open) return showCancelled();
  const o = current.opportunity;
  await openDialog(
    `<form id="cancelPov" class="dbody stack" style="gap:10px"><h2>Cancel the POV</h2>
      <p class="muted" style="margin:0">${esc(o.customer)} moves to <b>POV cancelled</b>. Everything recorded so far is kept, and it can be revived later on new dates.</p>
      <label style="display:block">Why was it cancelled?<textarea name="reason" rows="3" style="display:block;width:100%;margin-top:4px" maxlength="1000" placeholder="Optional: a line for the record (the customer paused it, chose not to go on…)"></textarea></label>
      ${o.tenant ? `<label class="row" style="gap:8px;align-items:flex-start"><input type="checkbox" name="disconnect" style="margin-top:3px"><span>Also disconnect the tenant "${esc(o.tenant.tenant)}" and delete its stored API key<br><small class="muted">Kept otherwise: its last read stays on the page and it is read every 6 hours. Nothing changes in Checkmarx One.</small></span></label>` : ''}
      <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Keep it running</button><button class="btn danger-fill">Cancel the POV</button></div></form>`,
    {
      onOpen(dl) {
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          closeDialog();
          const ok = await attempt(() => api(`/opportunities/${oid()}`, { method: 'PATCH', body: { stage: 'cancelled', outcomeReason: String(f.get('reason') ?? '') } }), 'POV cancelled');
          if (ok && f.get('disconnect')) await attempt(() => api(`/opportunities/${oid()}/tenant`, { method: 'DELETE' }), 'Tenant disconnected');
          if (ok) rerender();
        });
      },
    },
  );
}
const plusDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const TASK_HINT = 'Open the POV task in Salesforce and copy the address bar';
/** The SFDC task link, asked on its own: required of everyone but an Admin. */
async function addTaskLink() {
  const o = current.opportunity;
  const v = await ask('The SFDC task link of this POV', { title: 'SFDC task link', input: o.sfTaskUrl ?? '', placeholder: 'https://….lightning.force.com/lightning/r/Task/00T…/view', ok: 'Save', detail: TASK_HINT });
  if (v === null) return;
  await save({ sfTaskUrl: v }, 'SFDC task link saved');
}
/** Bring a cancelled POV back, on new dates (and with its SFDC task link). */
async function revivePov(to = 'pov') {
  const o = current.opportunity;
  const admin = state.session.user.role === 'admin';
  const was = o.startDate && o.endDate ? Math.max(7, Math.round((Date.parse(o.endDate) - Date.parse(o.startDate)) / 86_400_000)) : 30;
  await openDialog(
    `<form id="revivePov" class="dbody stack" style="gap:10px"><h2>Revive the POV</h2>
      <p class="muted" style="margin:0">${esc(o.customer)} goes back to <b>${esc(state.meta.stages[to] ?? 'POV running')}</b> on new dates. Its cancellation stays in the history.${o.outcome?.reason ? ` It was cancelled because: ${esc(o.outcome.reason)}` : ''}</p>
      <div class="row"><label class="field">New POV start<input type="date" name="startDate" required value="${plusDays(0)}"></label><label class="field">New POV end<input type="date" name="endDate" required value="${plusDays(was)}"></label></div>
      <label class="field">SFDC task link${admin ? ' <span class="muted">(optional for an Admin)</span>' : ''}<input name="sfTaskUrl" type="url" ${admin ? '' : 'required'} value="${esc(o.sfTaskUrl ?? '')}" placeholder="${TASK_HINT}"${(o.sfLocked ?? []).includes('sfTaskUrl') ? ' readonly class="sf-readonly" title="From Salesforce (the POC task)"' : ''}></label>
      ${(o.sfLocked ?? []).includes('sfTaskUrl') ? SF_TASK_NOTE : ''}
      <p class="form-error" id="reviveErr" role="alert"></p>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Keep it cancelled</button><button class="btn primary">Revive the POV</button></div></form>`,
    {
      onOpen(dl) {
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.target));
          const err = dl.querySelector('#reviveErr');
          if (f.endDate < f.startDate) return void (err.textContent = 'The POV ends before it starts: pick an end date after the start.');
          try {
            await api(`/opportunities/${oid()}`, { method: 'PATCH', body: { stage: to, startDate: f.startDate, endDate: f.endDate, ...(f.sfTaskUrl || !admin ? { sfTaskUrl: f.sfTaskUrl } : {}) } });
          } catch (error) {
            return void (err.textContent = error.message);
          }
          closeDialog();
          toast('POV revived');
          rerender();
        });
      },
    },
  );
}

async function oppMenu() {
  const o = current.opportunity;
  await openDialog(
    `<div class="dbody"><h2>${esc(oppTitle(o))}</h2><nav class="more-list">
      <button type="button" data-m="wizard"><span>Edit in the wizard</span><small class="muted">Every section: details, goals, toolchain, plan, criteria</small></button>
      <button type="button" data-m="edit"><span>Edit details</span><small class="muted">Name, dates, owner, Salesforce and SharePoint links</small></button>
      <button type="button" data-m="insights"><span>${o.insightsOff ? 'Count it in Insights again' : 'Leave out of Insights'}</span><small class="muted">${o.insightsOff ? 'It is left out of every Insights number now' : 'A test, internal or demo POV: it stays on the Portfolio, Insights does not count it'}</small></button>
      <button type="button" data-m="note"><span>Add a note</span></button>
      <button type="button" data-m="sf"><span>Send the status to Salesforce</span><small class="muted">Through your Email to Salesforce address</small></button>
      <button type="button" data-m="results"><span>Open the results page</span></button>
      ${o.stage === 'cancelled' ? '<button type="button" data-m="reopen"><span>Revive the POV</span><small class="muted">Back to POV running, on new dates</small></button>' : current.canEdit && (o.tenant || o.stage === 'pov') && !['won', 'lost'].includes(o.stage) ? '<button type="button" data-m="cancel" class="bad-t"><span>Cancel the POV</span><small class="muted">Stops it; everything recorded is kept and it can be reopened</small></button>' : ''}
      <button type="button" data-m="delete" class="bad-t"><span>Delete this opportunity</span></button>
    </nav><div class="dialog-actions"><button class="btn" data-close>Close</button></div></div>`,
    {
      onOpen(dl) {
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        for (const b of dl.querySelectorAll('[data-m]'))
          b.addEventListener('click', () => {
            closeDialog();
            const m = b.dataset.m;
            setTimeout(async () => {
              if (m === 'edit') editDetails();
              if (m === 'wizard') editAll();
              if (m === 'insights') save({ insightsOff: !o.insightsOff }, o.insightsOff ? 'Counted in Insights again' : 'Left out of Insights');
              else if (m === 'note') doFix('note');
              else if (m === 'results') open(`/api/opportunities/${o.id}/results`, '_blank', 'noopener');
              else if (m === 'delete') removeOpportunity();
              else if (m === 'cancel') cancelPov();
              else if (m === 'reopen') revivePov();
              else if (m === 'sf' && (await attempt(() => api(`/opportunities/${oid()}/salesforce/log`, { method: 'POST', body: { kind: 'status' } }), 'Sent to Salesforce'))) rerender();
            }, 60);
          });
      },
    },
  );
}

/** A first draft of the summary, written from what is known; the SE only edits it. */
function draftSummary(d) {
  const o = d.opportunity;
  const r = d.row;
  const p = r.progress;
  const s = r.live?.summary;
  const parts = [];
  if (p.total) parts.push(p.met ? `${p.met} of ${p.total} success criteria are completed successfully${p.must ? `, including ${p.mustMet} of ${p.must} must-haves` : ''}.` : `The POV has ${p.total} success criteria${p.must ? ` (${p.must} must-haves)` : ''}; the first results are on their way.`);
  if (s) parts.push(`In the POV tenant, ${s.scans7d} scans ran in the last 7 days across ${s.projects} projects${s.fusion7d ? `, ${s.fusion7d} of them with Fusion` : ''}${(s.origins ?? []).length ? `, from ${s.origins.slice(0, 3).map((x) => x.name).join(', ')}` : ''}.`);
  const done = (o.criteria ?? []).filter((c) => c.status === 'met').slice(0, 4).map((c) => c.title);
  if (done.length) parts.push(`Shown working: ${done.join(', ')}.`);
  const open_ = (o.criteria ?? []).filter((c) => c.priority === 'must' && c.status !== 'met').slice(0, 3).map((c) => c.title);
  if (open_.length) parts.push(`Still to show: ${open_.join(', ')}${r.daysLeft !== null && o.stage === 'pov' ? `, with ${r.daysLeft} days left` : ''}.`);
  // (The team's own tasks stay out: this text is for the customer.)
  return parts.join(' ');
}

// ——— Overview ———
function overview(d) {
  const o = d.opportunity;
  const r = d.row;
  const s = r.live?.summary;
  const p = r.progress;
  const openTasks = (o.tasks ?? []).filter((t) => !t.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const success = o.povResult === 'successful';
  const todo = [
    ...r.alerts.filter(() => !r.muted).map((a) => ({ level: a.level, text: a.what, fix: '', key: a.what.includes('failed') ? 'go-tenant' : '' })),
    ...(r.gaps ?? []).filter((g) => !(g.key === 'result' && o.stage === 'completed')).map((g) => ({ level: g.level, text: g.text, fix: g.fix, key: FIX[g.key] ?? '' })),
  ];
  const shown = todo.filter((t) => t.level !== 'info');
  const later = todo.filter((t) => t.level === 'info');
  const line = (t) => `<div><span class="dot ${t.level === 'info' ? '' : t.level}"></span><span class="t">${esc(t.text)}${t.fix ? `<small>${esc(t.fix)}</small>` : ''}</span>${t.key && current.canEdit ? `<button class="btn sm" data-fix="${t.key}">${FIX_LABEL[t.key] ?? 'Open'}</button>` : ''}</div>`;
  return `${success ? `<section class="panel success-banner"><div class="body row center"><div style="flex:1;min-width:220px"><b>The POV was successful</b><div class="small muted">${p.met} of ${p.total} criteria completed successfully. Share the final presentation with the stakeholders.</div></div><button class="btn" data-act="deck">Presentation</button>${current.canEdit ? '<button class="btn primary" data-act="share-deck">Email it</button>' : ''}</div></section>` : ''}
  ${o.stage === 'completed' && !o.povResult && current.canEdit ? '<section class="panel"><div class="body row center"><span style="flex:1">The POV is complete. Was it successful?</span><button class="btn primary" data-result="successful">Successful</button><button class="btn" data-result="unsuccessful">Not successful</button></div></section>' : ''}
  <div class="layout"><div class="stack">
    ${cancelPanel(d)}
    ${latePanel(d)}
    ${blockerPanel(d)}
    ${managerNotesPanel(d)}
    <section class="panel"><div class="head"><h3>To do</h3><span class="small muted">${shown.length ? `${shown.length} thing${shown.length > 1 ? 's' : ''}` : ''}</span></div>
      <div class="todo">${shown.map(line).join('') || '<div class="all-good">✓ Nothing needs you on this one.</div>'}</div>
      ${later.length ? `<details class="todo-later"><summary class="small muted">${later.length} small thing${later.length > 1 ? 's' : ''} for later</summary><div class="todo">${later.map(line).join('')}</div></details>` : ''}
    </section>
    <section class="panel"><div class="head"><h3>Success criteria</h3><a href="${tabHref('criteria')}" class="small">Open</a></div><div class="body">
      ${p.total ? `<div class="crit-sum">${ring(p, { size: 64 })}<div><b>${p.met} of ${p.total} completed</b>${p.must ? `<div class="small muted">Must-haves ${p.mustMet} of ${p.must}</div>` : ''}${r.forecast?.criteria?.label ? `<div class="small ${r.forecast.criteria.state === 'late' ? 'bad-t' : r.forecast.criteria.state === 'at-risk' ? 'warn-t' : 'muted'}">${esc(r.forecast.criteria.label)}</div>` : ''}</div></div>` : `<p class="muted" style="margin:0 0 10px">None yet. A template picks them in two clicks.</p>${current.canEdit ? '<button class="btn primary" data-fix="add-caps">Add success criteria</button>' : ''}`}
    </div></section>
    ${s ? `<section class="panel"><div class="head"><h3>Tenant · ${esc(o.tenant.tenant)}</h3><a href="${tabHref('tenant')}" class="small">Open</a></div><div class="body">
      <div class="health small" style="margin-bottom:10px"><span class="dot ${r.live.health}"></span>${esc(HEALTH[r.live.health])} · read ${ago(s.at)}</div>
      <div class="stats"><div class="stat"><div class="v">${fmt(s.scans7d)}</div><div class="l">Scans, 7 days</div></div><div class="stat ${s.failed24h ? 'bad' : ''}"><div class="v">${fmt(s.failed24h)}</div><div class="l">Failed today</div></div><div class="stat"><div class="v">${fmt(s.fusion7d)}</div><div class="l">Fusion scans</div></div></div>
    </div></section>` : ''}
  </div><div class="stack">
    <section class="panel"><div class="head"><h3>Next tasks</h3><a href="${tabHref('notes')}" class="small">All</a></div><div class="body list">${openTasks.slice(0, 5).map((t) => `<div class="row center"><span class="${t.due && t.due < new Date().toISOString().slice(0, 10) ? 'bad-t' : ''}">${esc(t.title)}</span><span class="spacer"></span><span class="small muted">${t.due ? day(t.due) : ''}</span></div>`).join('') || '<span class="muted">Nothing open.</span>'}
      ${current.canEdit ? '<form id="quickTask" class="quick-add"><input name="title" placeholder="Add a task…" aria-label="New task"><button class="btn sm">Add</button></form>' : ''}</div></section>
    ${o.salesforce || o.salesforceUrl ? sfPanel(o) : ''}
    <section class="panel"><div class="head"><h3>Summary for the customer</h3><span class="small muted" id="sumState"></span></div><div class="body">
      <textarea id="summary" rows="4" style="width:100%" ${ro()} placeholder="Where the POV stands, in a few lines.">${esc(o.summary ?? '')}</textarea>
      ${current.canEdit ? `<div class="row center" style="margin-top:8px"><button class="btn sm" data-act="draft-summary">${o.summary ? 'Write it again for me' : 'Write it for me'}</button><span class="small muted">Saved as you type. Used in the report and the emails.</span></div>` : ''}
    </div></section>
  </div></div>`;
}

// ——— Live tenant ———
// The tab's range: 30 days unless the viewer chose another (kept in their browser). Its data is read on its own.
const RANGE_LABEL = { 30: 'last 30 days', 60: 'last 60 days', 90: 'last 90 days', all: 'since the beginning' };
const rangeData = new Map(); // `${oppId}|${range}` → the server's answer, or { error }
function tenantRange() {
  try {
    const v = localStorage.getItem('cc.tenantRange');
    if (v in RANGE_LABEL) return v;
  } catch {}
  return '30';
}
function rangePicker(range) {
  return `<div class="seg" role="group" aria-label="Range" style="width:auto">${Object.keys(RANGE_LABEL).map((k) => `<button type="button" data-range="${k}" aria-pressed="${k === range}">${k === 'all' ? 'From the beginning' : `${k} days`}</button>`).join('')}</div>`;
}

// Credits to one decimal, without trailing zeros.
const cr = (v) => (v === null || v === undefined ? '—' : fmt(Math.round(Number(v) * 10) / 10));
// A project's Fusion credits: what is left of its credits once AI Triage (1 each) and AI Remediation (3 each) are out.
const fusionOf = (x) => x.fusionCredits ?? Math.max(0, Math.round((x.credits - x.triage - 3 * x.remediation) * 100) / 100);
/** AI Triage's conclusions: how many it confirmed and how many it proposed as not exploitable. */
function verdictLine(v) {
  if (!v) return '';
  const all = v.confirmed + v.notExploitable + (v.other ?? 0);
  if (!all) return '<span class="muted">No triage results in the last 30 days</span>';
  const pc = (n) => `${Math.round((100 * n) / all)}%`;
  return `<div class="row small" style="gap:14px"><span><b>${fmt(v.confirmed)}</b> confirmed <span class="muted">${pc(v.confirmed)}</span></span><span><b>${fmt(v.notExploitable)}</b> proposed not exploitable <span class="muted">${pc(v.notExploitable)}</span></span>${v.other ? `<span><b>${fmt(v.other)}</b> other</span>` : ''}</div>
    <div class="progress" style="margin:6px 0 0" title="Confirmed ${fmt(v.confirmed)} · proposed not exploitable ${fmt(v.notExploitable)}"><span style="width:${(100 * v.confirmed) / all}%"></span></div>`;
}
/** The tenant's credits, as its own Credit Usage page shows them: available of the total, actions, burn rate, when they
 * run out, usage by action (each Fusion model on its own), what AI Triage concluded and the top consumers. */
function creditsPanel(c) {
  const rows = c.byProject ?? [];
  const split = c.split ?? { triage: (c.actions?.triage ?? 0) * 1, remediation: (c.actions?.remediation ?? 0) * 3, fusion: rows.reduce((n, x) => n + fusionOf(x), 0) };
  const byAction = c.byAction?.length ? c.byAction : [
    { name: 'Fusion scans', count: c.actions?.other ?? 0, credits: split.fusion },
    { name: 'Triage', count: c.actions?.triage ?? 0, credits: split.triage },
    { name: 'Remediation', count: c.actions?.remediation ?? 0, credits: split.remediation },
  ];
  const all = byAction.reduce((n, a) => n + a.credits, 0) || c.used30d || 0;
  const actionsTotal = c.totalActions ?? byAction.reduce((n, a) => n + a.count, 0);
  const stat = (v, l, tip = '') => `<div class="stat"${tip ? ` title="${esc(tip)}"` : ''}><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const when = c.depletionAt ? new Date(c.depletionAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
  const unit = (name) => (/triage/i.test(name) ? 'findings' : /remediation/i.test(name) ? 'fixes' : /fusion|scan/i.test(name) ? 'scans' : 'actions');
  const rem = c.remediationOutcome && Object.keys(c.remediationOutcome).length ? Object.entries(c.remediationOutcome).map(([k, v]) => `${esc(k)} <b>${fmt(v)}</b>`).join(' · ') : '';
  return `<div class="stats">${stat(`${cr(c.available)}<small class="muted"> / ${cr(c.total)}</small>`, 'Credits available', 'Available of the total, as the tenant shows it')}${stat(fmt(actionsTotal), 'Total actions', 'Paid AI actions in the last 30 days')}${stat(c.burn != null ? `${cr(c.burn)}<small class="muted">/mo</small>` : '—', 'Burn rate', c.burnFromTenant ? 'Credits a month, as the tenant works it out' : 'Credits a month, from the last 30 days')}${when ? stat(esc(when), 'Runs out about', 'Available ÷ burn rate') : ''}</div>
    ${c.total ? `<div class="progress" style="margin:10px 0" title="${cr(c.available)} of ${cr(c.total)} available"><span style="width:${Math.min(100, (100 * (c.available ?? 0)) / c.total)}%"></span></div>` : ''}
    <table class="mini-table small" style="width:100%;margin-top:6px"><thead><tr><th>Usage by action · 30 days</th><th class="n">Count</th><th class="n">Credits</th><th class="n">Share</th></tr></thead><tbody>
      ${byAction.map((a) => `<tr><td>${esc(a.name)}</td><td class="n" data-v="${a.count}">${fmt(a.count)} <span class="muted">${unit(a.name)}</span></td><td class="n">${cr(a.credits)}</td><td class="n muted">${all ? `${(Math.round((1000 * a.credits) / all) / 10).toFixed(1)}%` : ''}</td></tr>`).join('')}
      <tr><td><b>All</b></td><td class="n"><b>${fmt(actionsTotal)}</b></td><td class="n"><b>${cr(c.used30d ?? all)}</b></td><td></td></tr>
    </tbody></table>
    ${c.triageOutcome ? `<div style="margin-top:12px"><div class="small muted" style="margin-bottom:4px">AI Triage results · 30 days</div>${verdictLine(c.triageOutcome)}</div>` : ''}
    ${rem ? `<p class="small" style="margin:8px 0 0"><span class="muted">AI Remediation · 30 days:</span> ${rem}</p>` : ''}
    ${c.topUsers?.length ? `<div style="margin-top:12px"><div class="small muted" style="margin-bottom:4px">Top consumers by user · 30 days</div><table class="mini-table small" style="width:100%"><thead><tr><th>User</th><th class="n">Credits</th></tr></thead><tbody>${c.topUsers.slice(0, 5).map((u) => `<tr><td>${esc(u.name)}</td><td class="n">${cr(u.credits)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${c.state ? `<p class="small muted" style="margin:6px 0 0">Enforcement ${esc(c.state)}</p>` : ''}`;
}

/** Developer Assist as the tenant's analytics show it: developers of the seats, fixes and real-time detections by
 * scanner (30 days and a year), and the clients developers use it from. */
function devAssistPanel(a) {
  const stat = (v, l, tip = '') => `<div class="stat"${tip ? ` title="${esc(tip)}"` : ''}><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const scanners = [...new Set([...Object.keys(a.byScanner30d ?? {}), ...Object.keys(a.detectedByScanner30d ?? {}), ...Object.keys(a.byScanner ?? {})])];
  const clients = Object.entries(a.clients ?? {}).filter(([, n]) => n).sort((x, y) => y[1] - x[1]);
  return `<section class="panel" style="margin-bottom:16px"><div class="head"><h3>Developer Assist</h3><span class="small muted">from the tenant's analytics</span></div><div class="body">
    <div class="stats">
      ${stat(`${fmt(a.users30d)}${a.seats != null ? `<small class="muted"> / ${fmt(a.seats)}</small>` : ''}`, a.seats != null ? 'Developers of the seats · 30 d' : 'Developers · 30 d', 'Developers who used Developer Assist in the last 30 days, of the seats the licence gives')}
      ${stat(fmt(a.fixes30d), 'Fixes · 30 d', 'Fixes made with Developer Assist in the last 30 days')}
      ${stat(fmt(a.detected30d), 'Found as they typed · 30 d', 'Real-time detections in the IDE in the last 30 days')}
      ${stat(`${fmt(a.users)}<small class="muted"> · ${fmt(a.fixes)}</small>`, 'Developers · fixes, a year')}
    </div>
    ${scanners.length ? `<table class="mini-table small" style="width:100%;margin-top:10px"><thead><tr><th>Scanner</th><th class="n">Fixes · 30 d</th><th class="n">Found · 30 d</th><th class="n">Fixes · a year</th></tr></thead><tbody>
      ${scanners.map((k) => `<tr><td>${esc(k)}</td><td class="n">${fmt(a.byScanner30d?.[k] ?? 0)}</td><td class="n">${fmt(a.detectedByScanner30d?.[k] ?? 0)}</td><td class="n">${fmt(a.byScanner?.[k] ?? 0)}</td></tr>`).join('')}
    </tbody></table>` : ''}
    ${clients.length ? `<div style="margin-top:10px"><span class="small muted">Used from</span><div class="row small">${clients.map(([k, n]) => `<span class="badge">${esc(k)} · ${fmt(n)}</span>`).join('')}</div></div>` : ''}
    ${a.ai && (a.ai.triages || a.ai.remediations) ? `<p class="small muted" style="margin:8px 0 0">AI Assist, a year: ${fmt(a.ai.triages)} triages · ${fmt(a.ai.remediations)} remediations</p>` : ''}
  </div></section>`;
}

function tenant(d) {
  const o = d.opportunity;
  if (!o.tenant) return `<div class="hero-empty"><h2>No Checkmarx One tenant yet</h2><p>Paste the POV tenant's API key. Its scans, failures, Fusion and LAST scans, credits and the integrations used are then read every ${state.overview?.intervalMinutes ?? 10} minutes, and the success criteria pick up the evidence.</p>${current.canEdit ? '<button class="btn primary" data-act="connect">Connect a tenant</button>' : ''}</div>`;
  const r = d.row;
  const s = r.live?.summary;
  const range = tenantRange();
  const R = rangeData.get(`${o.id}|${range}`);
  const ready = R && !R.error;
  // Until the range is read: the latest read's week, said so.
  const span = ready ? RANGE_LABEL[range] : 'last 7 days';
  const status = ready ? (R.capped ? ` · the newest ${fmt(R.total)} scans` : '') : R?.error ? ` · ${RANGE_LABEL[range]} could not be read: ${R.error}` : ` · reading the ${RANGE_LABEL[range]}…`;
  const t0 = d.tenant;
  const t = ready
    ? {
        ...t0,
        scans: R.scans,
        events: R.events,
        projects: (t0?.projects ?? []).map((p) => ({ ...p, lastScan: R.lastScan[p.id] ?? null })),
        people: t0?.people ? { ...t0.people, users: t0.people.users.map((u) => ({ ...u, scans7d: R.people[String(u.email || u.username || '').toLowerCase()]?.scans ?? 0 })) } : t0?.people,
      }
    : t0;
  const scanTotal = ready ? R.total : (t?.scans ?? []).length;
  const muteUntil = o.mute?.until;
  const scanCols = [
    { label: 'Started', key: (x) => Date.parse(x.createdAt) || 0, html: (x) => `<span title="${esc(when(x.createdAt))}">${ago(x.createdAt)}</span>` },
    { label: 'Project', key: (x) => x.projectName, html: (x) => esc(x.projectName || x.projectId) },
    { label: 'Status', key: (x) => x.status, html: (x) => `<span class="status ${esc(x.status)}">${esc(x.status)}</span>${x.reason ? `<div class="small bad-t">${esc(x.reason)}</div>` : ''}` },
    { label: 'Type', key: (x) => x.scanType, html: (x) => scanTypeBadge(x.scanType) || '<span class="muted small">—</span>' },
    { label: 'Engines', key: (x) => (x.engines ?? []).join(','), html: (x) => esc((x.engines ?? []).join(', ')) },
    { label: 'Branch', key: (x) => x.branch, html: (x) => esc(x.branch) },
    { label: 'By', key: (x) => x.initiator, html: (x) => esc(x.initiator) },
    { label: 'From', key: (x) => x.origin, html: (x) => esc(x.origin || x.sourceType) },
    { label: 'Took', n: true, key: (x) => Date.parse(x.updatedAt) - Date.parse(x.createdAt) || 0, html: (x) => (/completed|failed|partial|canceled/i.test(x.status) && x.updatedAt ? `${Math.max(0, Math.round((Date.parse(x.updatedAt) - Date.parse(x.createdAt)) / 60000))} min` : '—') },
    { label: 'Logs', html: (x) => (can('tenant.logs') ? (x.engines ?? []).filter((e) => e !== 'ai').map((e) => `<button class="btn sm" data-log="${esc(x.id)}|${esc(e)}" title="Download the ${esc(e)} log">${esc(e)}</button>`).join(' ') : '') },
  ];
  const projCols = [
    { label: 'Project', key: (p) => p.name, html: (p) => `${esc(p.name)}${p.repoUrl ? `<div class="small muted">${esc(p.repoUrl)}</div>` : ''}` },
    { label: ready ? 'Last scan' : 'Last scan (7d)', key: (p) => p.lastScan?.status ?? '', html: (p) => (p.lastScan ? `<span class="status ${esc(p.lastScan.status)}">${esc(p.lastScan.status)}</span> ${scanTypeBadge(p.lastScan.scanType)} <span class="small muted">${ago(p.lastScan.updatedAt ?? p.lastScan.createdAt)}</span>` : '<span class="muted">—</span>') },
    { label: 'Critical', n: true, key: (p) => p.findings?.critical ?? -1, html: (p) => fmt(p.findings?.critical) },
    { label: 'High', n: true, key: (p) => p.findings?.high ?? -1, html: (p) => fmt(p.findings?.high) },
    { label: 'Medium', n: true, key: (p) => p.findings?.medium ?? -1, html: (p) => fmt(p.findings?.medium) },
    { label: 'Low', n: true, key: (p) => p.findings?.low ?? -1, html: (p) => fmt(p.findings?.low) },
    { label: 'Credits 30d', n: true, key: (p) => p.credits?.credits ?? -1, html: (p) => (p.credits ? `${fmt(Math.round(p.credits.credits * 10) / 10)}${p.credits.triage || p.credits.remediation ? `<div class="small muted">${p.credits.triage} triage · ${p.credits.remediation} fix</div>` : ''}` : '—') },
    { label: 'Created', key: (p) => Date.parse(p.createdAt) || 0, html: (p) => `<span class="small muted">${ago(p.createdAt)}</span>` },
    { label: 'Alerts', html: (p) => (current.canEdit ? `<button class="btn sm" data-mute-project="${esc(p.id)}">${p.muted ? 'Unmute' : 'Mute'}</button>` : p.muted ? 'Muted' : '') },
  ];
  const c = t?.credits;
  const ai = t?.ai;
  const hosts = [...new Set((t?.projects ?? []).map((p) => { try { return new URL(p.repoUrl).host; } catch { return ''; } }).filter(Boolean))];
  return `
    <div class="crit-top">
      <div><span class="health"><span class="dot ${r.live.refreshing ? 'loading' : r.live.health}"></span>${esc(r.live.refreshing ? 'Reading…' : HEALTH[r.live.health])}${s ? ` · read ${ago(s.at)}` : ''}</span>
        <div class="small muted">${esc(o.tenant.tenant)} · ${esc(o.tenant.regionLabel)}${o.tenant.keyExpiresAt ? ` · key expires ${day(o.tenant.keyExpiresAt)}` : ''}${muteUntil ? ` · alerts muted` : ''}${r.live.daily ? ` · <span title="Read once a day; Refresh now reads it at once">read once a day (${esc(r.live.daily)})</span>` : ''}</div><div class="small muted" id="rangeState">Showing: ${esc(span)}${esc(status)}</div></div>
      <span class="spacer"></span>
      ${rangePicker(range)}
      <button class="btn" data-act="refresh">Refresh now</button>
      <button class="btn ghost" data-act="tenant-tools" aria-label="More">•••</button>
    </div>
    ${r.live.error && r.live.health === 'failed' ? `<div class="panel body bad-t" style="margin-bottom:14px">Last read failed ${ago(r.live.error.at)}: ${esc(r.live.error.message)}</div>` : ''}
    ${t?.errors?.length ? `<div class="panel body small muted" style="margin-bottom:14px">Partly read: ${esc(t.errors.map((e) => `${e.part}: ${e.message}`).join(' · '))}</div>` : ''}
    <div class="headline headline-4">
      <div><b>${fmt(ready ? R.total : s?.scans7d)}</b><span>scans, ${esc(span)}</span></div>
      <div class="${s?.failed24h ? 'bad' : ''}"><b>${fmt(s?.failed24h)}</b><span>failed today</span></div>
      <div><b>${fmt(s ? s.running + s.queued : null)}</b><span>running now</span></div>
      <div class="${s?.findings?.critical ? 'bad' : ''}"><b>${fmt(s?.findings?.critical)}<small class="muted"> / ${fmt(s?.findings?.high)}</small></b><span>critical / high</span></div>
    </div>
    <div class="grid3" style="margin-bottom:16px">
      <section class="panel"><div class="head"><h3>Credits</h3></div><div class="body">
        ${c ? creditsPanel(c) : '<span class="muted">This tenant does not report credits (no AI licence, or the key lacks the permission).</span>'}
      </div></section>
      <section class="panel"><div class="head"><h3>Integrations & engines seen</h3><span class="small muted">${esc(span)}</span></div><div class="body stack" style="gap:8px">
        <div><span class="small muted">Scans came from</span><div class="row small">${((ready ? R.origins : s?.origins) ?? []).map((x) => `<span class="badge">${esc(x.name)} · ${x.count}</span>`).join('') || '<span class="muted">—</span>'}</div></div>
        <div><span class="small muted">Engines in completed scans</span><div class="row small">${((ready ? R.engines : s?.engines) ?? []).map((e) => `<span class="badge">${esc(e)}</span>`).join('') || '<span class="muted">—</span>'}</div></div>
        <div><span class="small muted">Code hosts of projects</span><div class="row small">${hosts.map((h) => `<span class="badge">${esc(h)}</span>`).join('') || '<span class="muted">—</span>'}</div></div>
        <div><span class="small muted">AI settings</span><div class="row small">${ai ? `<span class="badge ${ai.fusionEnabled ? 'fusion' : ''}">Fusion ${ai.fusionEnabled === null ? 'not set' : ai.fusionEnabled ? 'on' : 'off'}</span><span class="badge ${ai.llmBased ? 'last' : ''}">LLM-based scanning ${ai.llmBased === null ? 'not set' : ai.llmBased ? 'on' : 'off'}</span>${ai.model ? `<span class="badge">Model ${esc(ai.model)}</span>` : ''}` : '<span class="muted">Not readable with this key</span>'}</div></div>
      </div></section>
    </div>
    ${t?.devAssist ? devAssistPanel(t.devAssist) : ''}
    <details class="panel fold-panel"><summary><h3>Activity</h3><span class="small muted">${(t?.events ?? []).length} events, ${esc(span)}</span></summary>${feed(t?.events ?? [], [d.row], { showOpp: false })}</details>
    ${t?.people ? `<details class="panel fold-panel"><summary><h3>People</h3><span class="small muted">${t.people.users?.length ?? 0} in the tenant</span></summary>${peopleSection(t.people, ready ? span : 'last 7 days')}</details>` : ''}
    <div class="stack">
      ${t?.active?.length ? `<section class="panel"><div class="head"><h3>Running and queued</h3></div>${table('t-active', scanCols.slice(0, 8), t.active)}</section>` : ''}
      <details class="panel fold-panel"><summary><h3>Scans</h3><span class="small muted">${fmt(scanTotal)}, ${esc(span)}${(t?.scans ?? []).length > 50 ? ' · newest 50' : ''}</span></summary>${table('t-scans', scanCols, (t?.scans ?? []).slice(0, 50))}</details>
      <details class="panel fold-panel"><summary><h3>Projects</h3><span class="small muted">${(t?.projects ?? []).length}</span></summary><div class="body" style="padding-bottom:0"><input type="search" id="projQ" placeholder="Find a project" style="width:100%"></div><div id="projTable">${table('t-projects', projCols, t?.projects ?? [])}</div></details>
      ${c?.byProject?.length ? `<details class="panel fold-panel"><summary><h3>Credits by project</h3><span class="small muted">last 30 days · AI Triage 1 credit each, AI Remediation 3, Fusion the rest</span></summary>${table('t-credits', [
        { label: 'Project', key: (x) => x.name, html: (x) => esc(x.name) },
        { label: 'Credits', n: true, key: (x) => x.credits, html: (x) => `<b>${cr(x.credits)}</b>` },
        { label: 'Fusion scans', n: true, key: (x) => x.other, html: (x) => fmt(x.other) },
        { label: 'Fusion credits', n: true, key: (x) => fusionOf(x), html: (x) => cr(fusionOf(x)) },
        { label: 'AI Triage', n: true, key: (x) => x.triage, html: (x) => `${fmt(x.triage)}<div class="small muted">${cr(x.triage * 1)} credits</div>` },
        ...(c.byProject.some((x) => x.verdicts) ? [
          { label: 'Confirmed', n: true, key: (x) => x.verdicts?.confirmed ?? -1, html: (x) => (x.verdicts ? fmt(x.verdicts.confirmed) : '<span class="muted">—</span>') },
          { label: 'Proposed not exploitable', n: true, key: (x) => x.verdicts?.notExploitable ?? -1, html: (x) => (x.verdicts ? fmt(x.verdicts.notExploitable) : '<span class="muted">—</span>') },
        ] : []),
        { label: 'AI Remediation', n: true, key: (x) => x.remediation, html: (x) => `${fmt(x.remediation)}<div class="small muted">${cr(x.remediation * 3)} credits</div>` },
      ], c.byProject)}</details>` : ''}
    </div>`;
}

// ——— People in the tenant (IAM) ———
const PEOPLE_STATUS = { active: ['Active', 'ok'], quiet: ['This week', 'warn'], inactive: ['Inactive', 'bad'], never: ['Never signed in', 'bad'], unknown: ['Not known', ''] };
function peopleSection(p, span = 'last 7 days') {
  if (!p) return '';
  const cols = [
    { label: 'Person', key: (u) => u.name || u.email || u.username, html: (u) => `<b>${esc(u.name || u.email || u.username)}</b>${u.name && (u.email || u.username) ? `<div class="small muted">${esc(u.email || u.username)}</div>` : ''}${u.inIam ? '' : '<div class="small muted">not in IAM (service or CI account)</div>'}` },
    { label: 'Status', key: (u) => ['active', 'quiet', 'inactive', 'unknown', 'never'].indexOf(u.status), html: (u) => `<span class="badge ${PEOPLE_STATUS[u.status][1]}">${PEOPLE_STATUS[u.status][0]}</span>${u.enabled === false ? ' <span class="badge">disabled</span>' : ''}` },
    { label: 'Sign-ins 7d', n: true, key: (u) => u.logins7d ?? -1, html: (u) => (u.logins7d === null ? '—' : fmt(u.logins7d)) },
    { label: span === 'last 7 days' ? 'Scans 7d' : `Scans, ${span}`, n: true, key: (u) => u.scans7d, html: (u) => fmt(u.scans7d) },
    { label: 'Last active', key: (u) => Date.parse(u.lastActiveAt) || 0, html: (u) => (u.lastActiveAt ? `<span title="${esc(when(u.lastActiveAt))}">${ago(u.lastActiveAt)}</span>` : '—') },
    { label: 'Account since', key: (u) => Date.parse(u.createdAt) || 0, html: (u) => (u.createdAt ? day(u.createdAt) : '—') },
  ];
  const note = !p.iamRead ? 'This key cannot read the tenant’s IAM directory (it needs the IAM “view-users” role), so only the people who started scans are listed.' : !p.eventsKnown ? 'Sign-ins are not known: the tenant’s IAM does not keep login events, or the key may not read them (“view-events”). Activity comes from scans.' : 'From the tenant’s IAM (users and sign-ins) and the scans each person started.';
  return `<section class="panel" style="margin-bottom:16px"><div class="head"><h3>People in the tenant</h3><div class="row center small">${p.total !== null ? `<span class="badge">${p.total} users</span>` : ''}<span class="badge ok">${p.active} active</span><span class="badge warn">${p.quiet} this week</span><span class="badge bad">${p.inactive} inactive</span></div></div>
    <div class="body small muted" style="padding-bottom:0">${esc(note)}</div>${table('t-people', cols, p.users, { empty: 'Nobody yet.' })}</section>`;
}

/**
 * Completing the POV: every success criterion still open first gets its evidence (how it was shown, a link, its
 * screenshots) or says why it was not completed (what was shown, the alternative or product feedback, the support
 * case). Then: was it successful? Then the final presentation can be made.
 */
async function completePov() {
  const open = (current.opportunity.criteria ?? []).filter((c) => ['not_started', 'in_progress'].includes(c.status));
  if (open.length && !(await closeOutDialog(open))) return;
  const result = await askResult();
  if (!result) return;
  return save({ stage: 'completed', povResult: result }, result === 'successful' ? 'POV marked successful' : 'POV completed');
}

async function closeOutDialog(open) {
  const cat = await getCatalog().catch(() => null);
  const capOf = (c) => (cat?.catalog ?? []).find((x) => x.id === (c.capabilityId || c.capRef));
  let ok = false;
  const card = (c) => {
    const cap = capOf(c);
    const what = cap?.proof || c.test || '';
    return `<fieldset class="panel co-item" data-cid="${esc(c.id)}" style="padding:12px;margin:0 0 12px">
      <legend><b>${esc(c.title)}</b></legend>
      <div class="seg st-seg"><label><input type="radio" name="w-${esc(c.id)}" value="met" checked><span>It was shown</span></label><label><input type="radio" name="w-${esc(c.id)}" value="not_met"><span>Not completed</span></label></div>
      <div class="co-met stack" style="gap:6px;margin-top:8px">
        ${what ? `<p class="small muted" style="margin:0"><b>What to capture in Checkmarx One:</b> ${esc(what)} Take the screenshot from the customer’s tenant.</p>` : ''}
        <label class="field">How it was shown<textarea name="note" rows="2" placeholder="e.g. Shown in the Jira integration: tickets created from SAST findings">${esc(c.confirmNote ?? '')}</textarea></label>
        <div class="row"><label class="field grow">Evidence link <span class="muted small">optional</span><input name="link" type="url" value="${esc(c.evidenceLink ?? '')}" placeholder="https://"></label>
        <label class="field">Screenshots <span class="muted small">up to 4 a slide</span><input name="shots" type="file" accept="image/png,image/jpeg" multiple></label></div>
      </div>
      <div class="co-miss stack" style="gap:6px;margin-top:8px" hidden>
        <label class="field">Why it was not completed<textarea name="reason" rows="2" placeholder="e.g. The customer’s Jira was not ready in time"></textarea></label>
        <label class="field">What was shown instead <span class="muted small">optional</span><textarea name="shown" rows="2"></textarea></label>
        <label class="field">An alternative, or feedback to the product teams <span class="muted small">optional</span><textarea name="alternative" rows="2"></textarea></label>
        <label class="field">Salesforce support case <span class="muted small">optional</span><input name="caseUrl" type="url" placeholder="https://…salesforce.com/500…"></label>
      </div></fieldset>`;
  };
  await openDialog(`<form id="coForm"><h2>Complete the POV</h2>
    <p class="muted small">${open.length} success criteri${open.length === 1 ? 'on is' : 'a are'} still open. Give each its evidence, or say why it was not completed: the final presentation shows the evidence, and what was not completed goes in its appendix.</p>
    ${open.map(card).join('')}
    <p class="form-error" id="coFormErr" role="alert"></p>
    <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save and continue</button></div></form>`, {
    wide: true,
    onOpen(d) {
      d.querySelector('[data-close]').addEventListener('click', () => closeDialog());
      for (const fs of d.querySelectorAll('.co-item'))
        for (const r of fs.querySelectorAll('input[type=radio]'))
          r.addEventListener('change', () => {
            const miss = fs.querySelector('input[type=radio]:checked').value === 'not_met';
            fs.querySelector('.co-met').hidden = miss;
            fs.querySelector('.co-miss').hidden = !miss;
          });
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = d.querySelector('#coFormErr');
        const items = [...d.querySelectorAll('.co-item')].map((fs) => {
          const v = (n) => fs.querySelector(`[name="${n}"]`)?.value.trim() ?? '';
          return { fs, id: fs.dataset.cid, title: fs.querySelector('legend').textContent, how: fs.querySelector('input[type=radio]:checked').value, note: v('note'), link: v('link'), files: [...(fs.querySelector('[name="shots"]')?.files ?? [])], reason: v('reason'), shown: v('shown'), alternative: v('alternative'), caseUrl: v('caseUrl') };
        });
        const missing = items.find((x) => (x.how === 'met' ? !x.note && !x.link && !x.files.length : !x.reason));
        if (missing) {
          err.textContent = missing.how === 'met' ? `“${missing.title}”: say how it was shown, or add a link or a screenshot.` : `“${missing.title}”: say why it was not completed.`;
          missing.fs.scrollIntoView({ block: 'center' });
          return;
        }
        err.textContent = '';
        try {
          for (const x of items) {
            for (const f of x.files) {
              const r = await fetch(`/api/opportunities/${oid()}/screenshots?criterion=${encodeURIComponent(x.id)}`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': f.type || 'application/octet-stream' }, body: f });
              if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `${f.name} could not be added`);
            }
            const body = x.how === 'met' ? { status: 'met', confirmNote: x.note || (x.files.length ? 'Shown in Checkmarx One (screenshots)' : 'Shown, with the evidence linked'), evidenceLink: x.link } : { status: 'not_met', notMet: { reason: x.reason, shown: x.shown, alternative: x.alternative, caseUrl: x.caseUrl } };
            await api(`/opportunities/${oid()}/criteria/${x.id}`, { method: 'POST', body });
          }
          ok = true;
          closeDialog('ok');
        } catch (error) {
          err.textContent = error.message;
        }
      });
    },
  });
  if (ok) await rerender();
  return ok;
}

async function askResult() {
  let result = '';
  await openDialog(`<div class="dbody"><h2>The POV is complete</h2><p class="muted" style="margin:0">Was it successful? A successful POV gets its final presentation, ready to share with the stakeholders.</p><div class="dialog-actions"><button class="btn ghost" data-r="">Cancel</button><button class="btn" data-r="unsuccessful">Not successful</button><button class="btn primary" data-r="successful">Successful</button></div></div>`, {
    onOpen(d) {
      for (const b of d.querySelectorAll('[data-r]')) b.addEventListener('click', () => ((result = b.dataset.r), closeDialog()));
    },
  });
  return result;
}

// ——— Success criteria ———
const CRIT_ICON = { met: ['✓', 'ok'], in_progress: ['◐', 'warn'], not_started: ['○', 'muted'], missed: ['✕', 'bad'], na: ['–', 'muted'] };
let critFilter = 'todo';
/**
 * How a criterion was decided, or will be: by the tenant, by the SE (with or without the tenant's evidence), or what
 * it waits for. Shown on every criterion, so what Kendra decided and what a person decided are never mixed up.
 */
function decidedBy(c, ev) {
  if (c.status === 'na') return ['muted', 'Not applicable'];
  if (c.status === 'met' && c.statusSource === 'tenant') return ['ok', 'Decided by the tenant'];
  if (c.status === 'met' && c.proofType === 'demo') return ['ok', 'SE demo'];
  if (c.status === 'met' && /^Checked against /.test(c.confirmNote ?? '')) return ['ok', 'SE confirmed, tenant evidence'];
  if (c.status === 'met') return ['ok', 'SE confirmed'];
  if (c.status === 'missed') return ['muted', 'Set by the SE'];
  if (ev?.hold) return ['warn', 'Waiting for you'];
  if (ev?.level === 'detected') return ['ok', 'Tenant: at the next read'];
  if (ev?.level === 'unseen') return ['muted', 'API can’t see it: SE'];
  if (ev?.level === 'partial') return ['warn', 'Tenant: partly'];
  if (!c.capabilityId && !c.capRef) return current.tracking?.[c.id] && !current.tracking[c.id].manual ? ['warn', 'Track it? You decide'] : ['muted', 'Manual: you mark it'];
  return ['muted', current.opportunity?.tenant ? 'Not seen yet' : 'No tenant'];
}
/** One short line on where a criterion stands: what proves it, or what is missing. */
function critNote(c, ev) {
  // How it stands, and its priority: proven by the tenant, demonstrated, confirmed by the SE; or what the tenant shows.
  const prio = c.priority === 'must' ? 'Must have' : 'Nice to have';
  if (c.status !== 'met' && c.status !== 'na' && ev?.hold) return ['warn-t', `${prio} · evidence found: ${ev.hold.reason === 'condition' ? `check “${ev.hold.words}”` : 'check it is this POV’s'}, then confirm`];
  if (c.status === 'met' && c.statusSource === 'tenant') return ['ok-t', `Proven in the tenant${c.autoProof?.seenAt ? ` · ${ago(c.autoProof.seenAt)}` : ''}`];
  if (c.status === 'met' && c.proofType === 'demo') return ['ok-t', 'Demonstrated by the SE'];
  if (c.status === 'met') return ['ok-t', `Confirmed by the SE${c.confirmedAt ? ` · ${ago(c.confirmedAt)}` : ''}`];
  if (ev?.level === 'detected') return ['ok-t', `${prio} · seen in the tenant: done at the next read`];
  if (ev?.level === 'partial') return ['warn-t', `${prio} · partly shown in the tenant`];
  if (ev?.level === 'unseen') return ['muted', `${prio} · not recorded by Checkmarx One: confirm by hand`];
  if (c.demo) return ['', `${prio} · demo recorded`];
  if (ev?.level === 'mentioned') return ['muted', `${prio} · mentioned in your notes`];
  return ['muted', prio];
}
/**
 * Criteria Kendra could track by itself (typed in, or imported from the customer, and not decided on): how many, and
 * a way to accept all of them at once.
 */
function trackBanner(d, all, isDone) {
  const open = all.filter((c) => !isDone(c) && d.tracking?.[c.id] && !d.tracking[c.id].manual);
  if (!current.canEdit || !open.length) return '';
  return `<div class="track-banner"><span><b>${open.length} criteri${open.length === 1 ? 'on' : 'a'} Kendra can track by itself.</b> <span class="small muted">Read from their words: accept each one to have the tenant prove it, or keep it manual and mark it completed yourself.</span></span>${open.length > 1 ? `<button class="btn sm" data-track-all>Track all ${open.length} automatically</button>` : ''}</div>`;
}
/** Under a criterion Kendra could track: the capability its words point to, accept or keep manual. */
function trackOffer(c, t, done) {
  if (!t || t.manual || done || !current.canEdit) return '';
  return `<div class="track-offer" data-offer="${esc(c.id)}"><span class="small">Track automatically from <b>${esc(t.name)}</b>? <span class="muted">Its words say “${t.matched.map(esc).join('”, “')}”. ${esc(t.sentence)}${t.condition ? ` It asks for “${esc(t.condition)}”: you check that before it is completed.` : ''}</span></span>
    <span class="track-btns">${(t.others ?? []).filter((x) => x.provable).length ? `<select data-track-cap="${esc(c.id)}" aria-label="Capability that proves it">${[t, ...t.others.filter((x) => x.provable)].map((x) => `<option value="${esc(x.capabilityId)}">${esc(x.name)}</option>`).join('')}</select>` : ''}<button class="btn sm primary" data-track-auto="${esc(c.id)}">Track automatically</button><button class="btn sm" data-track-manual="${esc(c.id)}">Keep manual</button></span></div>`;
}
/** In a criterion's sheet: how it is tracked, and the way to change it (custom and imported criteria only). */
function trackLine(c, t, cap) {
  if (c.capabilityId || ['met', 'na'].includes(c.status)) return '';
  const edit = current.canEdit;
  if (c.capRef && c.tracking === 'auto') return `<p class="small track-line">Tracked automatically: the tenant proves it through <b>${esc(cap?.name ?? c.capRef)}</b>.${edit ? ' <button type="button" class="btn sm ghost" data-sheet-track="">Keep it manual instead</button>' : ''}</p>`;
  if (c.capRef) return '';
  if (t) return `<p class="small track-line">${t.manual ? 'Kept manual: mark it completed once shown.' : 'Not tracked yet.'} Kendra can track it from <b>${esc(t.name)}</b>.${edit ? ` <button type="button" class="btn sm" data-sheet-track="${esc(t.capabilityId)}">Track automatically</button>` : ''}</p>`;
  return '<p class="small track-line muted">Manual: Checkmarx One has nothing in its words to prove it. Set it to Completed successfully once shown.</p>';
}
/** The SE's choice for one criterion: tracked from the tenant by a capability, or marked completed by hand. */
async function setTracking(c, capId) {
  const body = capId ? { ...c, capRef: capId, tracking: 'auto' } : { ...c, capRef: '', tracking: 'manual' };
  return item('criteria', body, capId ? `"${c.title}" is tracked from the tenant` : `"${c.title}" stays manual: mark it completed once shown`);
}

/**
 * The customer's success criteria, imported: from a sheet (CSV or Excel) or lines pasted from their email or document.
 * Each one gets its business goal (one the POV has, one from the bank, or a new one in the customer's words) and its
 * priority; Kendra reads what capability its words point to, and the SE decides on the criteria page.
 */
function importCriteria() {
  openDialog(
    `<form class="dbody stack" id="impForm"><h2>Import the customer’s success criteria</h2>
      <p class="small muted" style="margin:0">A sheet (CSV or Excel) with a column named Criterion, Requirement or Success criteria (and, if they have them, Business goal, Priority and Details), or the list pasted from their email or document, one per line.</p>
      <label class="field">File<input type="file" name="file" accept=".csv,.xlsx,.tsv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
      <label class="field">Or paste them<textarea name="pasted" rows="7" placeholder="1. Scan our Java repositories and show the critical findings&#10;2. Find vulnerable open source libraries (must)&#10;3. Nice: create Jira tickets from findings"></textarea></label>
      <div class="dialog-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Read them</button></div></form>`,
    {
      onOpen(dl) {
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const file = dl.querySelector('input[name="file"]').files[0];
          const pasted = dl.querySelector('textarea[name="pasted"]').value;
          if (!file && !pasted.trim()) return toast('Pick a file or paste the criteria.', { bad: true });
          const res = await fetch(`/api/opportunities/${oid()}/import-criteria/read`, {
            method: 'POST',
            headers: file ? { 'X-Requested-With': 'Kendra', 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': file.type || 'application/octet-stream' } : { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' },
            body: file ?? JSON.stringify({ text: pasted }),
          });
          const j = await res.json().catch(() => ({}));
          if (!res.ok) return toast(j.error ?? 'That could not be read', { bad: true });
          closeDialog();
          setTimeout(() => reviewImport(j), 60);
        });
      },
    },
  );
}

function reviewImport({ rows, goals }) {
  const goalOptions = (sel) =>
    `<option value="">No business goal</option>${goals.pov.length ? `<optgroup label="This POV’s goals">${goals.pov.map((g) => `<option value="${esc(g.key)}" ${g.key === sel ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</optgroup>` : ''}${goals.bank.length ? `<optgroup label="From the bank">${goals.bank.map((g) => `<option value="${esc(g.key)}" ${g.key === sel ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</optgroup>` : ''}<option value="__new">+ New business goal…</option>`;
  const fresh = rows.filter((r) => !r.there).length;
  openDialog(
    `<form class="dbody stack imp-review" id="impReview"><h2>${rows.length} success criteri${rows.length === 1 ? 'on' : 'a'} read</h2>
      <p class="small muted" style="margin:0">Untick any to leave out. Link each to a business goal, or make a new one in the customer’s words. Where Kendra reads a capability in the words, it offers to track it on the criteria page: you accept it there, or keep it manual.</p>
      <div class="row center small"><label class="check"><input type="checkbox" data-imp-all ${fresh ? 'checked' : ''}> All</label><span class="spacer"></span><label class="small">Business goal for the ticked ones <select data-imp-goal-all><option value="">Keep each one’s</option>${goalOptions('').replace('<option value="">No business goal</option>', '')}</select></label></div>
      <div class="table-wrap"><table class="imp-table"><thead><tr><th></th><th>Success criterion</th><th>Priority</th><th>Business goal</th><th>Kendra can track it from</th></tr></thead><tbody>${rows
        .map(
          (r, i) => `<tr data-i="${i}" class="${r.there ? 'muted' : ''}"><td><input type="checkbox" name="pick" ${r.there ? '' : 'checked'} aria-label="Import ${esc(r.title)}"></td>
            <td><input name="title" value="${esc(r.title)}" aria-label="Success criterion">${r.statement ? `<div class="small muted">${esc(r.statement)}</div>` : ''}${r.there ? '<div class="small warn-t">Already on this POV</div>' : ''}</td>
            <td><select name="priority" aria-label="Priority"><option value="must" ${r.priority === 'must' ? 'selected' : ''}>Must have</option><option value="nice" ${r.priority === 'nice' ? 'selected' : ''}>Nice to have</option></select></td>
            <td><select name="goal" aria-label="Business goal">${goalOptions(r.goal || (r.goalText ? '__new' : ''))}</select><input name="newGoal" placeholder="The new business goal" value="${esc(r.goal ? '' : r.goalText)}" ${r.goal || !r.goalText ? 'hidden' : ''} aria-label="New business goal"></td>
            <td class="small">${r.tracking ? (r.tracking.provable ? `<b>${esc(r.tracking.name)}</b><div class="muted">“${r.tracking.matched.map(esc).join('”, “')}”</div>` : `<span class="muted">${esc(r.tracking.name)}: the API cannot show it, you mark it</span>`) : '<span class="muted">Nothing read: you mark it</span>'}</td></tr>`,
        )
        .join('')}</tbody></table></div>
      <div class="dialog-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Add the ticked ones</button></div></form>`,
    {
      wide: true,
      onOpen(dl) {
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        const trs = [...dl.querySelectorAll('tbody tr')];
        const newGoalShown = (tr) => {
          const inp = tr.querySelector('input[name="newGoal"]');
          inp.hidden = tr.querySelector('select[name="goal"]').value !== '__new';
          if (!inp.hidden) inp.focus();
        };
        for (const tr of trs) tr.querySelector('select[name="goal"]').addEventListener('change', () => newGoalShown(tr));
        dl.querySelector('[data-imp-all]').addEventListener('change', (e) => trs.forEach((tr) => (tr.querySelector('input[name="pick"]').checked = e.target.checked)));
        dl.querySelector('[data-imp-goal-all]').addEventListener('change', (e) => {
          if (!e.target.value) return;
          for (const tr of trs) {
            if (!tr.querySelector('input[name="pick"]').checked) continue;
            tr.querySelector('select[name="goal"]').value = e.target.value;
            tr.querySelector('input[name="newGoal"]').hidden = e.target.value !== '__new';
          }
          // One new business goal for all of them: typed once, in the first ticked row, copied to the others.
          if (e.target.value === '__new') {
            const first = trs.find((tr) => tr.querySelector('input[name="pick"]').checked)?.querySelector('input[name="newGoal"]');
            first?.focus();
            first?.addEventListener('input', () => trs.forEach((tr) => tr.querySelector('input[name="pick"]').checked && (tr.querySelector('input[name="newGoal"]').value = first.value)));
          }
        });
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const items = [];
          for (const tr of trs) {
            if (!tr.querySelector('input[name="pick"]').checked) continue;
            const r = rows[Number(tr.dataset.i)];
            const goal = tr.querySelector('select[name="goal"]').value;
            const newGoal = goal === '__new' ? tr.querySelector('input[name="newGoal"]').value.trim() : '';
            if (goal === '__new' && !newGoal) return toast('Name the new business goal, or pick one.', { bad: true }), tr.querySelector('input[name="newGoal"]').focus();
            items.push({ title: tr.querySelector('input[name="title"]').value.trim(), statement: r.statement, priority: tr.querySelector('select[name="priority"]').value, goal: goal === '__new' ? '' : goal, newGoal });
          }
          if (!items.length) return toast('Tick at least one, or Cancel.', { bad: true });
          const res = await attempt(() => api(`/opportunities/${oid()}/import-criteria`, { method: 'POST', body: { items } }));
          if (!res) return;
          closeDialog();
          toast(`Added ${res.added} success criteri${res.added === 1 ? 'on' : 'a'}${res.skipped ? ` (${res.skipped} already on the POV)` : ''}`);
          critFilter = 'todo';
          rerender();
        });
      },
    },
  );
}

function criteria(d) {
  const o = d.opportunity;
  const p = d.row.progress;
  const all = o.criteria ?? [];
  const isDone = (c) => ['met', 'na'].includes(c.status);
  const todo = all.filter((c) => !isDone(c));
  const shown = critFilter === 'todo' ? todo : critFilter === 'done' ? all.filter(isDone) : all;
  const cats = new Map([...state.meta.categories, ['custom', 'Your own']]);
  const groups = new Map();
  for (const c of shown.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === 'must' ? -1 : 1))) {
    const k = cats.get(c.category) ?? 'Your own';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c);
  }
  if (!all.length) return `<div class="hero-empty"><h2>No success criteria yet</h2><p>Pick a template or the capabilities the customer wants to see, or import the customer’s own list. Kendra then marks each one done by itself when the tenant proves it.</p>${current.canEdit ? '<div class="row" style="justify-content:center;gap:8px"><button class="btn primary" data-act="add-caps">Add success criteria</button><button class="btn" data-act="import-crit">Import the customer’s criteria…</button></div>' : ''}</div>`;
  return `<div class="crit-top">
      <div class="crit-sum">${ring(p, { size: 52 })}<div><b>${p.met} of ${p.total} done</b>${p.must ? `<div class="small muted">Must-haves ${p.mustMet} of ${p.must}</div>` : ''}${proofMix(all)}${(() => { const n = all.filter((c) => !isDone(c) && c.status !== 'missed' && d.evidence[c.id]?.hold).length; return n ? `<div class="small warn-t">${n} with evidence waiting for you to check and confirm</div>` : ''; })()}</div></div>
      <span class="spacer"></span>
      ${current.canEdit && dupCount(all) ? `<button class="btn" data-act="merge-dups" title="The same engine twice (picked on its own and through a business goal), or the same words twice">Merge ${dupCount(all)} duplicate${dupCount(all) === 1 ? '' : 's'}</button>` : ''}
      ${current.canEdit ? '<button class="btn" data-act="wording" title="Say what is tested in the words of what Checkmarx One will show">Match to evidence…</button><button class="btn primary" data-act="add-caps">Add</button><button class="btn" data-act="add-custom">Your own</button><button class="btn" data-act="import-crit" title="The customer’s success criteria, from a sheet, a CSV or pasted lines">Import…</button>' : ''}
    </div>
    ${trackBanner(d, all, isDone)}
    <div class="seg crit-filter" role="group" aria-label="Show">${[['todo', `To do · ${todo.length}`], ['done', `Done · ${all.length - todo.length}`], ['all', 'All']].map(([k, l]) => `<button data-cf="${k}" aria-pressed="${critFilter === k}">${l}</button>`).join('')}</div>
    ${shown.length ? `<div class="crit-cols">${[...groups].map(([label, list]) => `<div class="crit-group"><div class="group-title"><h2>${esc(label)}</h2></div><div class="crit-list">${list.map((c) => {
      const ev = d.evidence[c.id];
      const [icon, tone] = CRIT_ICON[c.status] ?? CRIT_ICON.not_started;
      const [nt, note] = critNote(c, ev);
      const quick = current.canEdit && c.status !== 'met' && ev?.level === 'detected' ? (ev.hold ? `<button class="btn sm primary" data-confirm-held="${esc(c.id)}">Check & confirm</button>` : `<button class="btn sm" data-met="${esc(c.id)}">Mark done</button>`) : '';
      const [dt, dl] = decidedBy(c, ev);
      return `<div class="crit-row" data-open-crit="${esc(c.id)}" tabindex="0" role="button" aria-label="${esc(c.title)}">
        <span class="crit-icon ${tone}" aria-hidden="true">${icon}</span>
        <span class="crit-t"><b>${esc(c.title)}</b><small class="${nt}">${esc(note)}</small></span>
        <span class="decided ${dt}" title="How it was decided">${esc(dl)}</span>
        ${quick}<span class="crit-go" aria-hidden="true">›</span>
      </div>${trackOffer(c, d.tracking?.[c.id], isDone(c))}`;
    }).join('')}</div></div>`).join('')}</div>` : `<p class="empty-line">${critFilter === 'todo' ? '✓ Every criterion is done.' : 'Nothing here yet.'}</p>`}`;
}

/** Everything about one criterion, in its own sheet. */
/**
 * The criterion's proof in the dialog: what proved it (kept with it when the tenant completed it), or for one still
 * open, what the tenant shows now (proven: done at the next read; partial: what is missing; unseen: confirm by hand).
 */
function critProofLine(c, ev, cap) {
  const when = (iso) => (iso ? day(iso) : '');
  const where = (p) => (p?.where ? ` <span class="muted">· In Checkmarx One: ${esc(p.where)}</span>` : '');
  if (c.status === 'met' && c.autoProof) return `<p class="small ok-t" style="margin:0">✓ Proven in the tenant${c.autoProof.seenAt ? ` (seen ${when(c.autoProof.seenAt)})` : ''}: ${esc(c.autoProof.sentence)}${where(c.autoProof)}</p>`;
  if (c.status === 'met' && c.statusSource === 'tenant') return `<p class="small ok-t" style="margin:0">✓ Completed in the tenant: ${esc((c.autoEvidence ?? [])[0] ?? '')}${ev?.level === 'detected' ? '' : ' <span class="muted">(its proof is attached at the next read that finds it)</span>'}</p>`;
  if (c.status === 'met' && c.confirmNote) return `<p class="small ok-t" style="margin:0">✓ Confirmed by the SE: ${esc(c.confirmNote)}</p>`;
  if (c.status === 'met' || c.status === 'na') return '';
  const p = ev?.proof;
  if (ev?.hold) return `<p class="small warn-t" style="margin:0">Evidence found: ${ev.evidence.map(esc).join(' · ')} <b>Not marked done by itself.</b> ${esc(ev.hold.why)}${where(p)}</p>`;
  if (ev?.level === 'detected') return `<p class="small ok-t" style="margin:0">Seen in the tenant: ${ev.evidence.map(esc).join(' · ')} It is marked done at the next read.${where(p)}</p>`;
  if (ev?.level === 'partial') return `<p class="small warn-t" style="margin:0">Partly shown: ${esc(p?.sentence ?? '')} <b>Still missing:</b> ${esc(p?.missing ?? '')}${where(p)}</p>`;
  if (ev?.level === 'unseen') return `<p class="small muted" style="margin:0">${esc(p?.missing ?? '')} Checkmarx One does not record this: set it yourself once shown.</p>`;
  return `<p class="small muted" style="margin:0">${p?.missing ? `To prove it: ${esc(p.missing)}` : lookFor(cap)}${current.opportunity.tenant ? '' : ' Connect the tenant for Kendra to check it.'} Looking at a screen in Checkmarx One leaves nothing to check: if you showed it, set it to Completed successfully.</p>`;
}

/**
 * The criterion's evidence, in full: how it stands, what was seen, first and last seen, the scans behind it (each
 * with a link into Checkmarx One), the API call it was read from and where a person sees it. For one completed in
 * the tenant, the proof kept then; for one completed before proofs were kept, the old line and today's evidence.
 */
function evidencePanel(c, ev, cap) {
  const o = current.opportunity;
  const base = o.tenant?.baseUrl ? String(o.tenant.baseUrl).replace(/\/$/, '') : '';
  const kept = c.status === 'met' && c.statusSource === 'tenant' ? c.autoProof : null;
  const p = kept ?? ev?.proof ?? null;
  const tone = { detected: 'ok', partial: 'warn', unseen: 'muted', none: 'muted', mentioned: 'muted' };
  let head;
  if (c.status === 'met' && c.statusSource === 'tenant') head = ['ok', `✓ Proven in the customer’s Checkmarx One${kept?.seenAt ? ` · seen ${day(kept.seenAt)}` : c.confirmedAt ? ` · ${day(c.confirmedAt)}` : ''}`];
  else if (c.status === 'met' && c.proofType === 'demo') head = ['ok', '✓ Demonstrated by the SE'];
  else if (c.status === 'met') head = ['ok', `✓ Confirmed by ${esc(person(c.confirmedBy) || 'the SE')}${c.confirmedAt ? ` · ${day(c.confirmedAt)}` : ''}${c.confirmNote ? `: ${esc(c.confirmNote)}` : ''} <span class="muted">(not read from the tenant)</span>`];
  else if (ev?.hold) head = ['warn', `Evidence found: waiting for you to check and confirm. ${esc(ev.hold.why)}`];
  else if (ev?.level === 'detected') head = ['ok', 'Seen in the tenant: marked done at the next read'];
  else if (ev?.level === 'partial') head = ['warn', 'Partly shown in the tenant'];
  else if (ev?.level === 'unseen') head = ['muted', 'Checkmarx One does not record this: confirm it by hand once shown'];
  else head = ['muted', o.tenant ? 'Not seen in the tenant yet' : 'No tenant connected yet'];
  const scanLink = (r) => (base && r.projectId && r.kind === 'scan' ? ` <a href="${esc(`${base}/projects/${encodeURIComponent(r.projectId)}/scans`)}" target="_blank" rel="noopener noreferrer">Open in Checkmarx One ↗</a>` : '');
  const refs = (p?.refs ?? []).map((r, i) => `<li><b>${r.kind === 'scan' ? (i === 0 ? 'Latest scan' : 'First scan') : r.kind === 'project' ? 'Project' : r.kind === 'dast' ? 'DAST scan' : esc(r.kind)}</b> ${esc(String(r.id).slice(0, 8))}${r.project ? ` · ${esc(r.project)}` : ''}${r.at ? ` · ${day(r.at)}` : ''}${r.origin ? ` · from ${esc(r.origin)}` : ''}${Number.isFinite(r.findings) ? ` · ${r.findings} findings` : ''}${scanLink(r)}</li>`).join('');
  const rows = [
    p?.sentence ? `<div><dt>What was seen</dt><dd>${esc(p.sentence)}</dd></div>` : '',
    p?.first || p?.at ? `<div><dt>Seen</dt><dd>${p.first && p.first !== p.at ? `first ${day(p.first)}, ` : ''}${p.at ? `latest ${day(p.at)}` : ''}</dd></div>` : '',
    refs ? `<div><dt>Behind it</dt><dd><ul class="ev-refs">${refs}</ul></dd></div>` : '',
    p?.missing && c.status !== 'met' ? `<div><dt>Still missing</dt><dd>${esc(p.missing)}</dd></div>` : '',
    p?.source ? `<div><dt>Read from</dt><dd><code>${esc(p.source)}</code></dd></div>` : '',
    p?.where ? `<div><dt>Where to see it</dt><dd>Checkmarx One → ${esc(p.where)}${base ? ` · <a href="${esc(base)}" target="_blank" rel="noopener noreferrer">open the tenant ↗</a>` : ''}</dd></div>` : '',
    // Completed before proofs were kept: the line it was completed on, and today's evidence above it.
    c.status === 'met' && c.statusSource === 'tenant' && !kept && (c.autoEvidence ?? []).length ? `<div><dt>Completed on</dt><dd>${(c.autoEvidence ?? []).map(esc).join(' · ')}${ev?.level === 'detected' ? '' : ' <span class="muted">(today’s checks do not find it yet: its proof is attached when they do)</span>'}</dd></div>` : '',
    c.status === 'met' && (c.shownTo ?? []).length ? `<div><dt>Shown to</dt><dd>${c.shownTo.map(esc).join(', ')}</dd></div>` : '',
    c.demo && c.status === 'met' ? `<div><dt>Demo</dt><dd>${esc(c.demo.date ?? '')}${c.demo.environment ? ` · ${esc(c.demo.environment)}` : ''}${c.demo.attendees ? ` · seen by ${esc(c.demo.attendees)}` : ''}</dd></div>` : '',
  ].filter(Boolean).join('');
  return `<section class="ev-panel ${tone[ev?.level] ?? ''}"><div class="ev-head ${head[0]}-t">${head[1]}</div>${rows ? `<dl class="ev-rows">${rows}</dl>` : !o.tenant ? '' : `<p class="small muted" style="margin:6px 0 0">${lookFor(cap)}</p>`}</section>`;
}

/**
 * The people a feature could have been shown to: the POV's stakeholders and team, and the people the customer's
 * Checkmarx One knows (its IAM, who scanned). Each with what tells them apart (title, company side, email).
 */
function knownPeople() {
  const o = current.opportunity;
  const out = new Map();
  const add = (name, hint) => {
    const n = String(name ?? '').trim();
    if (n && !out.has(n.toLowerCase())) out.set(n.toLowerCase(), { name: n, hint });
  };
  for (const p of o.stakeholders ?? []) if (p.side !== 'internal') add(p.name, [p.title, 'stakeholder'].filter(Boolean).join(' · '));
  for (const p of o.stakeholders ?? []) if (p.side === 'internal') add(p.name, [p.povRole || p.title, 'POV team'].filter(Boolean).join(' · '));
  if (current.owner?.name) add(current.owner.name, 'Solution engineer · POV team');
  for (const p of current.tenant?.people?.users ?? []) add(p.name || (p.email ? p.email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase()) : p.inIam ? p.username : ''), ['Checkmarx One', p.email].filter(Boolean).join(' · '));
  return [...out.values()];
}

/**
 * A list of names picked from the POV's people and the tenant's (narrowing as one types), or added as typed (Enter or
 * comma). `picked` is changed in place; `onChange` is told after each change. Returns { flush } to take what is typed.
 */
function namePicker(box, people, picked, onChange = () => {}) {
  const input = box.querySelector('input');
  const list = box.querySelector('.name-suggest');
  const chips = box.querySelector('.name-chips');
  let active = 0;
  const has = (n) => picked.some((x) => x.toLowerCase() === n.toLowerCase());
  const drawChips = () => {
    onChange(picked);
    chips.innerHTML = picked.map((n, i) => `<span class="name-chip">${esc(n)}<button type="button" data-unpick="${i}" aria-label="Remove ${esc(n)}">×</button></span>`).join('');
  };
  const matches = () => {
    const q = input.value.trim().toLowerCase();
    return people.filter((p) => !has(p.name) && (!q || p.name.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q))).slice(0, 8);
  };
  const drawList = () => {
    const m = matches();
    const q = input.value.trim();
    const fresh = q && !people.some((p) => p.name.toLowerCase() === q.toLowerCase()) && !has(q);
    const rows = [...m.map((p) => ({ name: p.name, hint: p.hint })), ...(fresh ? [{ name: q, hint: 'Add as a new name', fresh: true }] : [])];
    active = Math.min(active, Math.max(rows.length - 1, 0));
    list.innerHTML = rows.map((r, i) => `<li role="option" data-pick="${esc(r.name)}" aria-selected="${i === active}" class="${r.fresh ? 'fresh' : ''}"><b>${r.fresh ? `+ ${esc(r.name)}` : esc(r.name)}</b><small class="muted">${esc(r.hint)}</small></li>`).join('');
    list.hidden = !rows.length || document.activeElement !== input;
  };
  const pick = (name) => {
    const n = String(name ?? '').trim().slice(0, 120);
    if (n && !has(n)) picked.push(n);
    input.value = '';
    active = 0;
    drawChips();
    drawList();
    input.focus();
  };
  input.addEventListener('input', () => ((active = 0), drawList()));
  input.addEventListener('focus', drawList);
  input.addEventListener('blur', () => setTimeout(() => (list.hidden = true), 150));
  input.addEventListener('keydown', (e) => {
    const rows = [...list.querySelectorAll('[data-pick]')];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(rows.length, 1);
      drawList();
    } else if (e.key === 'Enter' || e.key === ',') {
      if (!input.value.trim() && e.key === 'Enter') return;
      e.preventDefault();
      pick(!list.hidden && rows[active] ? rows[active].dataset.pick : input.value);
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault();
      e.stopPropagation();
      list.hidden = true;
    } else if (e.key === 'Backspace' && !input.value && picked.length) {
      picked.pop();
      drawChips();
    }
  });
  list.addEventListener('mousedown', (e) => {
    const li = e.target.closest('[data-pick]');
    if (li) (e.preventDefault(), pick(li.dataset.pick));
  });
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-unpick]');
    if (b) (picked.splice(Number(b.dataset.unpick), 1), drawChips(), input.focus());
  });
  drawChips();
  return { flush: () => input.value.trim() && pick(input.value) };
}
/** The picker's markup: chips, a box to type in, the list. */
const namePickHtml = (placeholder = 'Type a name: pick from the list, or add a new one') => `<div class="name-pick" data-names><span class="name-chips"></span><input type="text" autocomplete="off" aria-label="Add a name" placeholder="${esc(placeholder)}" maxlength="120"><ul class="name-suggest" role="listbox" hidden></ul></div>`;
const peopleHint = (people) => (people.length ? `${people.length} people from this POV’s stakeholders and team${current.tenant?.people?.users?.length ? ' and the customer’s Checkmarx One' : ''}, or type a new name.` : 'Add the stakeholders on the Customer tab to pick them here, or type a name.');
/** Names kept as text ("A, B and C" or "A, B, C"): back to a list. */
const namesOf = (t) => String(t ?? '').split(/\s*(?:,|;|\band\b)\s*/).map((x) => x.trim()).filter(Boolean);

/**
 * Completed by hand: how it was shown, and to whom. Names come from the POV's people and the tenant's, picked from a
 * list that narrows as one types; a name not in it is added as typed (Enter or comma).
 */
function confirmShown(c) {
  const people = knownPeople();
  const picked = [...(c.shownTo ?? [])];
  openDialog(
    `<form class="dbody stack" id="shownForm"><h2>Completed: “${esc(c.title)}”</h2>
      <p class="small muted" style="margin:0">The tenant did not prove it: say how it was shown and to whom. Both go in the reports, as confirmed by you.</p>
      <label class="field">How was it shown?<textarea name="note" rows="2" required maxlength="300" placeholder="e.g. Jira ticket NW-123 created from a finding; walked through in the readout">${esc(c.confirmNote ?? '')}</textarea></label>
      <div class="field">Shown to
        <div class="name-pick" data-names>
          <span class="name-chips"></span>
          <input type="text" autocomplete="off" aria-label="Add a name" placeholder="Type a name: pick from the list, or add a new one" maxlength="120">
          <ul class="name-suggest" role="listbox" hidden></ul>
        </div>
        <span class="small muted">${people.length ? `${people.length} people from this POV’s stakeholders and team${current.tenant?.people?.users?.length ? ' and the customer’s Checkmarx One' : ''}.` : 'Add the stakeholders on the Customer tab to pick them here.'}</span>
      </div>
      <div class="dialog-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Mark completed</button></div></form>`,
    {
      onOpen(dl) {
        const { flush } = namePicker(dl.querySelector('[data-names]'), people, picked);
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          flush();
          const note = e.target.note.value.trim();
          if (!note) return toast('Say how it was shown: it goes in the reports.', { bad: true });
          closeDialog();
          await item('criteria', { ...c, status: 'met', confirmNote: note, shownTo: picked }, picked.length ? `Completed: shown to ${picked.length === 1 ? picked[0] : `${picked.length} people`}` : 'Completed');
        });
      },
    },
  );
}

/**
 * Criteria in the words of their evidence: each "what is tested" next to what Checkmarx One will show. Nothing
 * changes until the person ticks it and applies.
 */
async function matchWording() {
  const r = await attempt(() => api(`/opportunities/${oid()}/wording`));
  if (!r) return;
  const list = r.suggestions;
  if (!list.length) return toast('Every criterion tied to a capability already says what its evidence shows.');
  openDialog(
    `<form class="dbody stack" id="wordForm"><h2>Match criteria to their evidence</h2>
      <p class="small muted" style="margin:0">What is tested, said as what Checkmarx One will show (and Kendra reads), or as confirmed by the SE where its API cannot show it. It goes in the RW report and the success criteria report. Tick the ones to change; the others stay as they are.</p>
      <div class="row center small"><label class="check"><input type="checkbox" data-word-all checked> All ${list.length}</label></div>
      <div class="word-list">${list
        .map(
          (x) => `<label class="word-row"><input type="checkbox" name="w" value="${esc(x.id)}" checked>
            <div><b>${esc(x.title)}</b>${x.provable ? '' : ' <span class="tag">confirmed by the SE</span>'}
              <div class="word-was small muted">${x.current ? `Now: ${esc(x.current)}` : 'Now: nothing said about what is tested'}</div>
              <div class="word-new small">Becomes: ${esc(x.suggested)}</div></div></label>`,
        )
        .join('')}</div>
      <div class="dialog-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Apply to the ticked ones</button></div></form>`,
    {
      onOpen(dl) {
        const boxes = [...dl.querySelectorAll('input[name="w"]')];
        dl.querySelector('[data-word-all]').addEventListener('change', (e) => boxes.forEach((b) => (b.checked = e.target.checked)));
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const ids = boxes.filter((b) => b.checked).map((b) => b.value);
          if (!ids.length) return toast('Tick at least one, or Cancel.', { bad: true });
          closeDialog();
          const res = await attempt(() => api(`/opportunities/${oid()}/wording`, { method: 'POST', body: { ids } }));
          if (res) {
            toast(`${res.changed} criteri${res.changed === 1 ? 'on' : 'a'} now say${res.changed === 1 ? 's' : ''} what the evidence shows`);
            rerender();
          }
        });
      },
    },
  );
}

// Pipelines and IDEs whose scans may not name them (a build running the CLI): a scan from the build can be linked.
const LINKABLE = new Set(['jenkins', 'github-actions', 'gitlab-ci', 'azure-pipelines', 'bitbucket-pipelines', 'teamcity', 'bamboo', 'circleci', 'travis', 'codebuild', 'vscode', 'jetbrains', 'visual-studio', 'eclipse', 'cursor', 'copilot', 'claude-code', 'windsurf', 'kiro']);

/** Link a scan from the build (or the IDE) to a criterion: the server reads it from the tenant and checks it. */
function linkScan(c) {
  openDialog(
    `<form class="dbody stack" id="linkScanForm"><h2>Link a scan to “${esc(c.title)}”</h2>
      <p class="small muted">From a build or an IDE whose scans do not name it (a pipeline running the CLI). Kendra reads the scan from the tenant: it must have finished during the POV and not come from another tool.</p>
      <label class="field">Scan ID or its link in Checkmarx One<input name="scan" required autocomplete="off" placeholder="e.g. 6f543872-… or https://…/projects/…/scans?id=…"></label>
      <label class="field">Build link <span class="muted">(optional)</span><input name="build" type="url" autocomplete="off" placeholder="https://… the build or pipeline run that started it"></label>
      <p class="small muted">Next time, run the CLI with <code>--agent "${esc(c.title.split(' (')[0])}"</code> or <code>--tags</code> naming the tool: Kendra then sees it by itself.</p>
      <div class="dialog-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Check and link</button></div></form>`,
    {
      onOpen(dl) {
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          const ok = await attempt(() => api(`/opportunities/${oid()}/criteria/${encodeURIComponent(c.id)}/link-scan`, { method: 'POST', body: { scan: f.get('scan'), build: f.get('build') } }), 'Scan checked and linked: completed');
          if (ok) {
            closeDialog();
            rerender();
          }
        });
      },
    },
  );
}

/** What Kendra looks for in the tenant to mark a capability done, in words. */
function lookFor(cap) {
  const d = cap?.detect ?? {};
  const ASPM = { risks: 'risks listed in Risk Orchestration', applications: 'applications defined', 'risk-scores': 'applications scored by Application Risk Management', analytics: 'data in the Analytics dashboard', malicious: 'a supply chain risk check on an SCA scan', 'ai-inventory': 'AI assets in the AI Inventory', mcp: 'risks found through the Checkmarx MCP', schedules: 'a scan schedule running', dast: 'a DAST scan', policy: 'a policy applied to a project', violations: 'policy violations', cloud: 'a cloud account in Cloud Insights', sso: 'single sign-on set up', ldap: 'an LDAP directory', groups: 'access groups set up', triaged: 'findings triaged by hand', 'custom-states': 'triage states of their own', 'custom-presets': 'a SAST preset of their own' };
  const bits = [
    ...(d.engines ?? []).slice(0, 1).map((e) => `a completed scan with the ${e} engine`),
    ...(d.scanTypes ?? []).map((t) => `a completed ${t === 'fusion' ? 'Fusion' : 'LAST'} scan`),
    ...((d.origins ?? []).length ? [`scans started from ${d.origins.slice(0, 2).join(' or ')}`] : []),
    ...((d.repoHosts ?? []).length ? [`a project whose repository is on ${d.repoHosts[0].replace(/\.$/, '')}`] : []),
    ...(d.actions ?? []).map((a) => `AI ${a} actions used`),
    ...(d.aspm ?? []).map((k) => ASPM[k] ?? (k.startsWith('feedback:') ? `a ${k.slice(9)} feedback app set up` : k)),
  ];
  return bits.length ? `Kendra marks it done when the tenant shows ${[...new Set(bits)].slice(0, 3).join(', or ')}.` : 'Kendra cannot see this one in the tenant: set it yourself once shown.';
}

/** How the completed criteria were proven: by the tenant, demonstrated, confirmed by the SE. */
function proofMix(list) {
  const met = list.filter((c) => c.status === 'met');
  if (!met.length) return '';
  const tenant = met.filter((c) => c.statusSource === 'tenant').length;
  const demo = met.filter((c) => c.statusSource !== 'tenant' && c.proofType === 'demo').length;
  const se = met.length - tenant - demo;
  return `<div class="small muted">${[tenant && `${tenant} proven in the tenant`, demo && `${demo} demonstrated`, se && `${se} confirmed by the SE`].filter(Boolean).join(' · ')}</div>`;
}

/** How many criteria repeat another (the same engine, or the same words). */
function dupCount(list) {
  // (The same rule as the server's: src/opportunities.js dupKey.)
  const key = (c) => {
    if (c.capabilityId) {
      const goalOne = list.find((x) => !x.capabilityId && x.capRef === c.capabilityId);
      return goalOne ? `id:${goalOne.id}` : `cap:${c.capabilityId}`;
    }
    if (c.capRef || c.goal) return list.find((x) => !x.capabilityId && x.capRef === c.capRef && x.capRef) === c ? `id:${c.id}` : `goal:${c.goal}|${String(c.title).trim().toLowerCase()}`;
    return `own:${String(c.title).trim().toLowerCase()}`;
  };
  const keys = list.map(key);
  return keys.length - new Set(keys).size;
}
// The criterion last opened keeps the focus after the list redraws (it may move when its status changes), so the next
// Enter opens the one meant, not whichever row took its place.
let lastCritId = '';
function openCriterion(c) {
  lastCritId = c?.id ?? '';
  const d = current;
  const ev = d.evidence[c.id];
  const capId = c.capabilityId || c.capRef;
  const cap = capId ? catalog.catalog.find((x) => x.id === capId) : null;
  const statuses = Object.entries(state.meta.criterionStatus);
  return openDialog(
    `<div class="dbody crit-sheet">
      <div class="row center"><h2 style="flex:1">${esc(c.title)}</h2><button class="btn" data-close>Done</button></div>
      <div class="small muted">${c.priority === 'must' ? 'Must have' : 'Nice to have'}${cap ? ` · in Checkmarx One: ${esc(cap.cxName)}` : ''}</div>
      <div class="status-pick" role="group" aria-label="Status">${statuses.map(([k, l]) => `<button type="button" data-set="${k}" aria-pressed="${c.status === k}" ${ro()}>${esc(l)}</button>`).join('')}</div>
      ${trackLine(c, d.tracking?.[c.id], cap)}
      ${evidencePanel(c, ev, cap)}
      ${cap?.proof ? `<details class="small"><summary>How to show it</summary><p>${esc(cap.proof)}</p>${cap.tech ? `<p class="muted">How Kendra checks: ${esc(cap.tech)}</p>` : ''}</details>` : ''}
      <div>${demoLine(c) || (current.canEdit ? `<button class="btn sm" data-demo="${esc(c.id)}">Record a demo</button> <span class="small muted">If you showed it yourself instead of in their tenant</span>` : '')}</div>
      <details class="crit-timeline" data-timeline><summary>Timeline</summary><ol class="tl-list"><li class="muted small">Reading…</li></ol></details>
      <label class="field">Notes<textarea id="critNotes" rows="3" ${ro()} placeholder="What the customer saw, what they said">${esc(c.notes ?? '')}</textarea></label>
      ${current.canEdit ? `<div class="dialog-actions"><button type="button" class="btn ghost danger" data-del>Remove</button><span class="spacer"></span>${c.status !== 'met' && c.status !== 'na' && ev?.level !== 'detected' && LINKABLE.has(capId) && current.opportunity.tenant ? '<button type="button" class="btn" data-link-scan title="A scan from the build or the IDE: Kendra reads it from the tenant and checks it">Link a scan…</button>' : ''}${c.status !== 'met' && c.status !== 'na' && ev?.level !== 'detected' ? '<button type="button" class="btn" data-confirm title="Shown to the customer, but the tenant cannot prove it (or not yet): say how it was shown">Confirm it was shown…</button>' : ''}<button type="button" class="btn ghost" data-adv>More settings</button></div>` : ''}
    </div>`,
    {
      onOpen(dl) {
        const done = async (body, msg) => {
          closeDialog();
          await item('criteria', { ...c, ...body }, msg);
        };
        dl.querySelector('[data-close]').addEventListener('click', async () => {
          const notes = dl.querySelector('#critNotes')?.value ?? '';
          if (notes !== (c.notes ?? '')) return done({ notes }, 'Saved');
          closeDialog();
        });
        for (const b of dl.querySelectorAll('[data-set]'))
          b.addEventListener('click', () => {
            const notes = dl.querySelector('#critNotes').value;
            // Completed by hand: say how it was shown and to whom (the tenant did not prove it).
            if (b.dataset.set === 'met' && c.status !== 'met') return closeDialog(), setTimeout(() => confirmShown({ ...c, notes }), 60);
            done({ status: b.dataset.set, notes }, state.meta.criterionStatus[b.dataset.set]);
          });
        const tl = dl.querySelector('[data-timeline]');
        tl?.addEventListener('toggle', async () => {
          if (!tl.open || tl.dataset.read) return;
          tl.dataset.read = '1';
          const list = tl.querySelector('.tl-list');
          try {
            const { timeline } = await api(`/opportunities/${oid()}/criteria/${encodeURIComponent(c.id)}/timeline`);
            list.innerHTML = timeline.length ? timeline.map((e) => `<li class="tl-${esc(e.kind)}"><span class="tl-when" title="${esc(when(e.at))}">${esc(day(e.at))}</span><span class="tl-what">${esc(e.what)}</span><span class="tl-by muted">${esc(e.by)}</span></li>`).join('') : '<li class="muted small">Nothing recorded yet.</li>';
          } catch {
            list.innerHTML = '<li class="muted small">The timeline could not be read. Close and open the criterion to try again.</li>';
            delete tl.dataset.read;
          }
        });
        dl.querySelector('[data-sheet-track]')?.addEventListener('click', (e) => (closeDialog(), setTracking(c, e.currentTarget.dataset.sheetTrack)));
        dl.querySelector('[data-demo]')?.addEventListener('click', () => (closeDialog(), setTimeout(() => recordDemo(c), 60)));
        // Confirmed by the SE, with how it was shown (a Jira ticket, a sign-in through SSO…): reports say so, never as tenant proof.
        dl.querySelector('[data-confirm]')?.addEventListener('click', () => (closeDialog(), setTimeout(() => confirmShown(c), 60)));
        dl.querySelector('[data-link-scan]')?.addEventListener('click', () => (closeDialog(), setTimeout(() => linkScan(c), 60)));
        dl.querySelector('[data-del]')?.addEventListener('click', () => (closeDialog(), setTimeout(() => removeItem('criteria', c.id, 'this success criterion'), 60)));
        dl.querySelector('[data-adv]')?.addEventListener('click', () => (closeDialog(), setTimeout(() => editCriterion(c), 60)));
        on(dl, '[data-watch]', (b) => {
          const box = b.closest('.demo-box').querySelector('.demo-player');
          box.innerHTML = `<video controls autoplay playsinline controlslist="nodownload" disablepictureinpicture src="/api/opportunities/${oid()}/criteria/${b.dataset.watch}/demo-video"></video>`;
        });
      },
    },
  );
}

// ——— Discovery ———
function discovery(d) {
  const x = d.opportunity.discovery ?? {};
  const area = (k, label, rows = 3, ph = '') => `<label class="field">${label}<textarea name="${k}" rows="${rows}" ${ro()} placeholder="${esc(ph)}">${esc(x[k] ?? '')}</textarea></label>`;
  const picks = (k, cat, label) => `<fieldset class="item"><legend class="small muted">${label}</legend><div class="row">${catalog.catalog.filter((c) => c.category === cat).map((c) => `<label class="check"><input type="checkbox" data-list="1" name="${k}" value="${esc(c.id)}" ${(x[k] ?? []).includes(c.id) ? 'checked' : ''} ${ro()}>${esc(c.name.split(' (')[0].split(' — ')[0])}</label>`).join('')}</div></fieldset>`;
  return `<form id="discForm" class="stack">
    <div class="toolbar"><span class="muted small">Everything heard in discovery. Keywords here count as hints for the success criteria.</span><span class="spacer"></span>
      <button type="button" class="btn" data-act="copy-disc">Copy as text</button>
      <button type="button" class="btn" data-act="draft-disc">Draft recap email</button>
      ${current.canEdit ? '<button class="btn primary">Save discovery</button>' : ''}</div>
    <div class="grid2">
      ${area('goals', 'What they want to achieve', 4, 'Business drivers, compliance, the problem behind the project')}
      ${area('painPoints', 'Challenges today', 4, 'False positives, slow scans, developer adoption…')}
      ${area('currentTools', 'Tools in place today', 3, 'Current SAST/SCA vendors, contract dates')}
      ${area('environment', 'Environment', 3, 'Cloud / on-prem, network restrictions, SSO')}
      ${area('languages', 'Languages & frameworks', 2)}
      ${area('teamSize', 'Teams, developers, applications', 2)}
      ${area('timeline', 'Timeline & budget', 2)}
      ${area('decisionProcess', 'Decision process & people', 2)}
      ${area('competition', 'Competition', 2)}
    </div>
    ${picks('scm', 'scm', 'Source code management')}
    ${picks('ci', 'ci', 'CI/CD & build')}
    ${picks('tracking', 'tracking', 'Defect tracking & feedback')}
    ${picks('ide', 'ide', 'IDEs')}
    <fieldset class="item"><legend class="small muted">Capabilities they asked to see</legend>${capabilityPicker(catalog, { chosen: x.requested ?? [] }).replaceAll('name="capabilities"', 'name="requested"')}
      ${current.canEdit ? '<button type="button" class="btn sm" data-act="req-to-crit">Make these success criteria</button>' : ''}</fieldset>
    <div class="grid2">${area('notes', 'Other notes', 5)}${area('nextSteps', 'Next steps', 5)}</div>
  </form>`;
}

function discoveryText(o) {
  const x = o.discovery ?? {};
  const names = (ids) => (ids ?? []).map(capName).join(', ') || '—';
  return [`${o.customer} — discovery`, '', ['What they want to achieve', x.goals], ['Challenges today', x.painPoints], ['Tools in place today', x.currentTools], ['Environment', x.environment], ['Languages & frameworks', x.languages], ['Teams', x.teamSize], ['Timeline & budget', x.timeline], ['Decision process', x.decisionProcess], ['Competition', x.competition]].map((v) => (Array.isArray(v) ? `${v[0]}\n${v[1] || '—'}\n` : v)).join('\n') + `\nSource code management: ${names(x.scm)}\nCI/CD: ${names(x.ci)}\nDefect tracking: ${names(x.tracking)}\nIDEs: ${names(x.ide)}\nAsked to see: ${names(x.requested)}\n\nNotes\n${x.notes || '—'}\n\nNext steps\n${x.nextSteps || '—'}\n`;
}

// ——— Sessions ———
// A meeting held with notes written: its notes go to the customer as a PDF, with an email drafted for it.
const hasNotes = (x) => Boolean(x.did || x.notes || x.theirNext || x.ourNext);
const NOTES_MAIL_FROM = '2026-12-17';
const unsentNotes = (x) => hasNotes(x) && !x.notesSentAt && x.status !== 'planned' && x.date >= NOTES_MAIL_FROM && x.date <= new Date().toISOString().slice(0, 10);
/** Meetings held whose notes are not sent yet: first on the Notes tab, each with its drafted email. */
function unsentBanner(d) {
  const list = current.canEdit ? [...(d.opportunity.sessions ?? [])].filter(unsentNotes).sort((a, b) => b.date.localeCompare(a.date)) : [];
  return list.map((x) => `<div class="panel body row center" style="margin-bottom:12px;gap:12px;justify-content:space-between"><div><b>Send the notes of “${esc(x.title)}”</b><div class="small muted">Held ${day(x.date)}. The email is drafted for you, with the notes as a PDF attached.</div></div><button class="btn primary" data-mail-notes="${esc(x.id)}">Email the notes</button></div>`).join('');
}
/** The main technical contact is a partner: meetings and follow-ups are with them. */
const viaPartner = (o) => o.techContact?.lead === 'partner';
const withWhom = (o, x) => (viaPartner(o) && x.status !== 'done' && x.date >= new Date().toISOString().slice(0, 10) ? ` <span class="badge">With ${esc(o.techContact.partner || 'the partner')}</span>` : '');
function sessions(d) {
  const list = [...(d.opportunity.sessions ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="toolbar"><span class="muted small">Discovery calls, technical sessions, workshops, follow-ups (a meeting or an email: log whichever you did) and the readout.</span><span id="splitSlot"></span><span class="spacer"></span>${(d.opportunity.sessions ?? []).some((x) => x.status !== 'done' && x.date >= new Date().toISOString().slice(0, 10)) ? '<button class="btn" data-act="invites">Calendar invites</button>' : ''}${current.canEdit ? '<button class="btn primary" data-act="add-session">Add session</button>' : ''}</div>
    <div class="list">${list.map((x) => `<div class="item"><div class="top"><div><b>${esc(x.title)}</b> <span class="badge">${esc(state.meta.sessionTypes[x.type] ?? x.type)}</span>${withWhom(d.opportunity, x)} ${(x.status || (x.date <= new Date().toISOString().slice(0, 10) ? 'done' : 'planned')) === 'done' ? '<span class="badge ok">Completed</span>' : '<span class="badge warn">Planned</span>'}</div><span class="small muted">${day(x.date)}</span></div>
      ${x.attendees ? `<div class="small muted">${esc(x.attendees)}</div>` : ''}
      ${x.did ? `<div style="margin-top:6px"><b class="small">What we did</b><div class="notes-box small">${esc(x.did)}</div></div>` : ''}
      ${x.theirNext || x.ourNext ? `<div class="row small" style="margin-top:6px;align-items:flex-start">${x.theirNext ? `<div class="grow"><b>Next from ${viaPartner(d.opportunity) ? 'the partner and the customer' : 'the customer'}</b><div class="notes-box">${esc(x.theirNext)}</div></div>` : ''}${x.ourNext ? `<div class="grow"><b>From our side</b><div class="notes-box">${esc(x.ourNext)}</div></div>` : ''}</div>` : ''}
      ${x.notes ? `<div class="notes-box" style="margin-top:6px">${esc(x.notes)}</div>` : ''}
      ${x.followUps ? `<div style="margin-top:6px"><b class="small">Follow-ups</b><div class="notes-box small">${esc(x.followUps)}</div></div>` : ''}
      <div class="row" style="margin-top:8px">${hasNotes(x) ? `${current.canEdit && !x.notesSentAt && x.type !== 'followup_email' ? `<button class="btn sm${unsentNotes(x) ? ' primary' : ''}" data-mail-notes="${esc(x.id)}">Email the notes</button>` : ''}<a class="btn sm" href="/api/opportunities/${esc(oid())}/sessions/${esc(x.id)}/pdf" target="_blank" rel="noopener">Notes PDF</a>${x.notesSentAt ? `<span class="badge ok" title="${esc(when(x.notesSentAt))}">Notes sent ${ago(x.notesSentAt)}</span>${current.canEdit ? `<button class="btn sm ghost" data-mail-notes="${esc(x.id)}">Email again</button>` : ''}` : ''}` : ''}${x.type === 'followup_email' && current.canEdit ? `<a class="btn sm${hasNotes(x) ? '' : ' primary'}" href="${esc(tabHref('email', 'weekly'))}">Write the follow-up email</a>` : ''}<button class="btn sm" data-copy-session="${esc(x.id)}">Copy</button>${x.type !== 'followup_email' && x.status !== 'done' && x.date >= new Date().toISOString().slice(0, 10) ? `<button class="btn sm" data-ics-session="${esc(x.id)}">Invite (.ics)</button>` : ''}${current.canEdit ? `<button class="btn sm" data-edit-session="${esc(x.id)}">Edit</button><button class="btn sm ghost danger" data-del-session="${esc(x.id)}">Remove</button>` : ''}</div></div>`).join('') || '<div class="empty panel">No sessions yet.</div>'}</div>`;
}

// ——— Notes & tasks ———
function notes(d) {
  const o = d.opportunity;
  const list = [...(o.notes ?? [])].sort((a, b) => (b.pinned - a.pinned) || b.at.localeCompare(a.at));
  const tasks = [...(o.tasks ?? [])].sort((a, b) => a.done - b.done || (a.due || '9999').localeCompare(b.due || '9999'));
  const today = new Date().toISOString().slice(0, 10);
  return `<div class="layout"><div class="stack">
    ${current.canEdit ? `<form id="noteForm" class="panel body stack" style="gap:8px"><textarea name="text" rows="3" placeholder="A note: what happened, what was decided, what to remember." required></textarea><div class="row"><label class="check"><input type="checkbox" name="pinned"> Pin</label><span class="spacer"></span><button class="btn primary">Add note</button></div></form>` : ''}
    <div class="list">${list.map((n) => `<div class="item"><div class="top"><span class="small muted">${n.pinned ? 'Pinned · ' : ''}${esc(person(n.by))} · <span title="${esc(when(n.at))}">${ago(n.at)}</span></span><span class="row"><button class="btn sm" data-copy-note="${esc(n.id)}">Copy</button>${sfButton('note', n.id, n.sfLoggedAt)}${current.canEdit ? `<button class="btn sm" data-pin-note="${esc(n.id)}">${n.pinned ? 'Unpin' : 'Pin'}</button><button class="btn sm ghost danger" data-del-note="${esc(n.id)}">Remove</button>` : ''}</span></div><div class="notes-box">${esc(n.text)}</div></div>`).join('') || '<div class="empty panel">No notes yet.</div>'}</div>
  </div>
  <section class="panel"><div class="head"><h3>Tasks</h3></div><div class="body stack" style="gap:8px">
    ${current.canEdit ? `<form id="taskForm" class="row"><input name="title" placeholder="New task" required style="flex:1;min-width:140px"><input type="date" name="due" aria-label="Due"><button class="btn">Add</button></form>` : ''}
    ${tasks.map((t) => `<div class="row center"><label class="check" style="flex:1"><input type="checkbox" data-task="${esc(t.id)}" ${t.done ? 'checked' : ''} ${ro()}><span style="${t.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(t.title)}</span></label><span class="small ${!t.done && t.due && t.due < today ? 'bad-t' : 'muted'}">${t.due ? day(t.due) : ''}</span>${sfButton('task', t.id, t.sfLoggedAt)}${current.canEdit ? `<button class="btn sm ghost" data-del-task="${esc(t.id)}" aria-label="Remove">✕</button>` : ''}</div>`).join('') || '<span class="muted">No tasks.</span>'}
  </div></section></div>`;
}

// ——— Stakeholders & email ———
function email(d) {
  const o = d.opportunity;
  // The POV team first (the opportunity's SE, always; the account manager and other SEs added), then the customer.
  const team = (p) => p.side === 'internal';
  const rank = (p) => (p.owner ? 0 : AM_ROLES.includes(p.povRole) ? 1 : SE_ROLES.includes(p.povRole) ? 2 : team(p) ? 3 : 4);
  const ownerRow = d.owner && !(o.stakeholders ?? []).some((p) => p.email && p.email.toLowerCase() === String(d.owner.email).toLowerCase()) ? [{ id: '', owner: true, name: d.owner.name, title: d.owner.title || 'Solution Engineer', email: d.owner.email, side: 'internal', povRole: 'Solution engineer', notify: true }] : [];
  const rows = [...ownerRow, ...(o.stakeholders ?? [])].sort((a, b) => rank(a) - rank(b));
  const roleOf = (p) => (p.owner ? 'Opportunity SE' : AM_ROLES.includes(p.povRole) ? 'Account manager' : SE_ROLES.includes(p.povRole) ? 'Solution engineer' : p.povRole);
  const cols = [
    { label: 'Name', key: (p) => p.name, html: (p) => `<b>${esc(p.name)}</b><div class="small muted">${esc(p.title)}</div>` },
    { label: 'Email', key: (p) => p.email, html: (p) => (p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : '—') },
    { label: 'Side', key: (p) => p.side, html: (p) => (team(p) ? `${p.inDeck === false ? "" : "<span class=\"badge\">POV team</span> "}${esc(roleOf(p) || 'Checkmarx')}` : `${p.side === 'partner' ? `Partner${viaPartner(o) ? ' (to)' : ''}` : `Customer${viaPartner(o) ? '' : ' (to)'}`}${p.povRole ? ` · ${esc(p.povRole)}` : ''}`) },
    { label: 'Gets emails', key: (p) => p.notify, html: (p) => (p.notify ? (team(p) ? '✓ cc' : '✓') : '—') },
    { label: 'Invited', key: (p) => (p.invite !== false && p.email ? 'yes' : 'no'), html: (p) => (p.invite !== false && p.email ? '✓' : '—') },
    { label: 'In the deck', key: (p) => (p.inDeck !== false ? 'yes' : 'no'), html: (p) => (p.inDeck !== false ? '✓' : '<span class="muted">Not shown</span>') },
    { label: '', html: (p) => (!current.canEdit ? '' : p.owner ? (can('opps.reassign') ? '<button class="btn sm" data-act="change-se">Change</button>' : '') : `<button class="btn sm" data-edit-person="${esc(p.id)}">Edit</button> <button class="btn sm ghost danger" data-del-person="${esc(p.id)}">Remove</button>`) },
  ];
  const lo = d.opportunity;
  const logo = `<section class="panel" style="margin-bottom:16px"><div class="head"><h3>Customer logo</h3>${current.canEdit ? `<span class="row"><button class="btn sm" data-act="logo-add">${lo.logo ? 'Change' : 'Upload'}</button>${lo.logo ? '<button class="btn sm ghost danger" data-act="logo-rm">Remove</button>' : ''}<input type="file" id="logoFile" accept="image/png,image/jpeg,image/svg+xml,.svg" hidden></span>` : ''}</div>
    <div class="row" style="align-items:center;gap:16px">${lo.logo ? `<img src="/api/opportunities/${esc(lo.id)}/logo?v=${encodeURIComponent(lo.logo.at)}" alt="${esc(lo.customer)} logo" style="max-height:48px;max-width:200px">` : ''}<span class="small muted">${lo.logo ? 'On the cover of every presentation of this POV, next to the Checkmarx logo.' : 'A PNG, JPEG or SVG (an SVG or a transparent PNG shows no box behind it): it goes on the cover of every presentation of this POV, next to the Checkmarx logo (Settings → Branding).'}</span></div></section>`;
  return `${logo}<section class="panel" style="margin-bottom:16px"><div class="head"><h3>Stakeholders &amp; POV team</h3>${current.canEdit ? `<span class="row"><button class="btn sm" data-team="am">Add AM</button><button class="btn sm" data-team="se">Add SE</button>${d.tenant?.people?.users?.length ? '<button class="btn sm" data-act="add-from-tenant">Add from Checkmarx One</button>' : ''}<button class="btn sm" data-act="add-person">Add stakeholder</button><button class="btn sm" data-act="add-extra" title="A manager or anyone else who should be on the meeting invites and notes, without being named in the slide deck">Add other person</button></span>` : ''}</div>${table('people', cols, rows, { empty: 'Add the customer’s champion, decision makers and your account team.' })}</section>
  <div class="layout"><section class="panel"><div class="head"><h3>Write an email</h3></div><div class="body"><p class="small muted" style="margin:0 0 8px">Pick one: Kendra writes it from the POV, with the stakeholders filled in.</p><div class="row center">${Object.entries(state.meta.templates).map(([k, l]) => `<button class="btn sm" data-template="${k}">${esc(l)}</button>`).join('')}</div></div>
    <form id="mailForm" class="body stack" style="gap:8px" ${wants('completion') ? '' : 'hidden'}>
      <input type="hidden" name="template">
      <label class="field">To<input name="to" placeholder="name@customer.com, …"></label>
      <label class="field">Cc<input name="cc"></label>
      <label class="field">Subject<input name="subject"></label>
      <label class="field">Message<textarea name="body" rows="18" class="copy-area"></textarea></label>
      <label class="check"><input type="checkbox" name="attachDeck" id="attachDeck"> Attach the final presentation (.pptx)</label>
      <div class="row">
        <button class="btn primary" type="button" data-mail="eml" title="Opens in Outlook or your mail app as an email ready to send, from your own address">Download .eml</button>
        <button class="btn sm" type="button" data-mail="outlook" title="Opens in Outlook on the web, from your own address: check it and press Send there">Open in Outlook</button>
        <button class="btn ghost sm" type="button" data-mail="mailto">Open in mail app</button>
        <button class="btn ghost sm" type="button" data-mail="copy">Copy</button>
        ${can('mail.send') && current.canEdit && d.mailConfigured ? `<button class="btn ghost sm" data-mail="send" hidden title="Only for emails within the team">${d.mailFromOwn ? 'Send from my mailbox' : 'Send'}</button>` : ''}
      </div>
      <p class="small muted" style="margin:0">Emails to customers are sent from your own mail: download the .eml (or open it in Outlook), check it and press Send there. Kendra sends only within the team.</p>
    </form></section>
    <section class="panel"><div class="head"><h3>Outbox</h3></div><ul class="feed">${d.outbox.map((m) => `<li data-outbox="${esc(m.id)}" style="cursor:pointer"><span class="icon">${m.status === 'sent' ? '✉' : m.status === 'draft' ? '✎' : '⇩'}</span><div><div class="t">${esc(m.subject)}</div><div class="m">${esc(m.status)} · ${esc((m.to ?? []).join(', '))}${m.by ? ` · ${esc(person(m.by))}` : ' · scheduled draft'}</div></div><span class="when">${ago(m.at)}</span></li>`).join('') || '<li class="empty" style="display:block">Nothing yet.</li>'}</ul></section></div>`;
}

// ——— Results: the four documents, one line each, then what goes into them ———
function report(d) {
  const o = d.opportunity;
  const a = o.apma;
  const id = esc(o.id);
  const edit = current.canEdit;
  const tc = o.toolchain ?? {};
  const tools = (state.meta.toolchain ?? []).flatMap((t) => tc[t.key]?.tools ?? []);
  const meetings = o.sessions ?? [];
  const shots = o.screenshots ?? [];
  const empty = [!tools.length && 'toolchain', !meetings.length && 'meetings', !(o.stakeholders ?? []).some((p) => p.povRole) && 'POV roles'].filter(Boolean);
  const final = d.finals[0];
  const doc = (name, when, what, actions, extra = '') => `<div class="rdoc"><div class="rdoc-t"><b>${name}</b><span class="rdoc-when">${when}</span><span class="small muted">${what}</span>${extra}</div><div class="rdoc-a">${actions}</div></div>`;
  const link = (href, label, cls = 'btn sm') => `<a class="${cls}" href="${href}" target="_blank" rel="noopener">${label}</a>`;
  const docs = [
    doc('Work-in-progress deck', 'During the POV', 'Overview, platform, toolchain, plan, test plan per goal with today’s status, meeting notes.',
      `<button class="btn sm primary" data-act="wip">Download .pptx</button>${edit && o.sharepointUrl ? '<button class="btn sm" data-act="sp-publish">To SharePoint</button>' : ''}`,
      empty.length && edit ? `<span class="small warn-t">Still empty: ${empty.join(', ')}</span>` : ''),
    doc('Results page', 'At the end', 'The platform slide with this POV’s engines; each engine opens its proof. Prints to PDF.',
      `${link(`/api/opportunities/${id}/results`, 'Open', 'btn sm primary')}<button class="btn sm" data-act="dl-results">HTML</button>${o.stage === 'completed' ? '<button class="btn sm" data-act="deck">.pptx</button>' : `<button class="btn sm" disabled title="The final presentation is made once the POV is marked completed">.pptx</button>${edit ? '<button class="btn sm" data-act="close-out">Complete the POV</button>' : ''}`}`,
      `<span class="small muted">${final ? `Final copy kept ${esc(day(final.at))}: ${link(`/api/opportunities/${id}/results?final=1`, 'open', 'link')} · <button type="button" class="link" data-act="dl-final">download</button>${edit ? ' · <button type="button" class="link" data-act="freeze">keep a new one</button>' : ''}` : `A final copy is kept when the POV is marked successful${edit ? ` · <button type="button" class="link" data-act="freeze">keep one now</button>` : ''}`}</span>`),
    doc('Success-criteria report', 'At the end', 'The answer first, then every criterion with its status and evidence.',
      `${link(`/api/opportunities/${id}/report`, 'Open')}<button class="btn sm" data-act="dl-report">HTML</button>${o.sharepointUrl ? link(esc(o.sharepointUrl), 'SharePoint ↗') : ''}`),
    doc('Evidence pack', 'For the customer', 'Each criterion: how it was proven, the scans behind it, who it was shown to and its timeline; screenshots at the end.',
      `${link(`/api/opportunities/${id}/evidence-pack`, 'Open')}<button class="btn sm" data-act="dl-pack">HTML</button>`),
    doc('RW report', 'Anytime', 'The POV guide on one page: goals, success criteria, scope and plan.',
      `${link(`/api/opportunities/${id}/rw`, 'Open')}<button class="btn sm" data-act="dl-rw">HTML</button>`),
  ];
  const apmaLine = a
    ? `${a.dimensions.filter((x) => x.current != null).map((x) => `${esc(x.name)} <b>${x.current}</b>→${x.desired}`).join(' · ')}`
    : 'Optional: the customer’s APMA report (PDF) fills the APMA slide.';
  return `<div class="res-wrap">
    <section class="panel"><div class="head"><h3>Documents</h3>
      <label class="rdesign small muted">Design <select id="deckPick"${edit ? '' : ' disabled'}><option value="">Team’s choice</option></select></label></div>
      <div class="rdocs">${docs.join('')}</div></section>
    <section class="panel"><div class="head"><h3>What goes into the decks</h3></div><div class="rins">
      <div class="rin"><div><b>Plan, toolchain &amp; environment</b><span class="small muted">${tools.length} tools · ${meetings.length} meetings${empty.length ? ` · <span class="warn-t">${empty.length} empty</span>` : ''}</span></div>${edit ? '<button class="btn sm" data-act="wip-plan">Edit</button>' : ''}</div>
      <div class="rin"><div><b>APMA assessment</b><span class="small ${a ? '' : 'muted'}">${apmaLine}</span></div><div class="row">${a?.file ? link(`/api/opportunities/${id}/apma`, 'Open') : ''}${edit ? `<button class="btn sm" data-act="apma-up">${a ? 'Replace' : 'Add PDF'}</button>${a ? '<button class="btn sm ghost danger" data-act="apma-del">Remove</button>' : ''}` : ''}</div><input type="file" id="apmaFile" accept="application/pdf,.pdf" hidden></div>
      <div class="rin"><div><b>Screenshots</b><span class="small muted">${shots.length ? `${shots.length} · one slide each, before the appendix` : 'Optional: Analytics, compliance, triage, integrations…'}</span></div>${edit ? '<button class="btn sm" data-act="shot-add">Add</button>' : ''}<input type="file" id="shotFile" accept="image/png,image/jpeg" multiple hidden></div>
      ${shots.length ? `<details class="rshots"><summary class="small">Show and order the ${shots.length} screenshot${shots.length === 1 ? '' : 's'}</summary><ul class="shots">${shots.map((x, i) => `<li><img src="/api/opportunities/${id}/screenshots/${esc(x.id)}" alt="" loading="lazy"><span>Checkmarx ONE – <b>${esc(x.caption)}</b>${x.criterionId ? `<span class="small muted"> · evidence for “${esc((o.criteria ?? []).find((c) => c.id === x.criterionId)?.title ?? 'a removed criterion')}”</span>` : ''}</span>${edit ? `<span class="row"><button class="btn sm ghost" data-shot-up="${esc(x.id)}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="btn sm ghost" data-shot-down="${esc(x.id)}" ${i < shots.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button class="btn sm ghost" data-shot-name="${esc(x.id)}">Rename</button><button class="btn sm ghost danger" data-shot-del="${esc(x.id)}">Remove</button></span>` : ''}</li>`).join('')}</ul></details>` : ''}
    </div></section></div>`;
}

function editPlan() {
  const o = current.opportunity;
  const p = o.plan ?? {};
  const tc = o.toolchain ?? {};
  const TC = state.meta.toolchain ?? [];
  const lines = (a) => (a ?? []).join('\n');
  const picked = (k, n) => (tc[k]?.tools ?? []).includes(n);
  return openDialog(
    `<form id="planForm"><h2>Plan, toolchain &amp; environment</h2>
      <h3 class="sec-title" style="margin-top:0">The customer’s toolchain</h3>
      ${TC.map((t) => `<div class="field"><span>${esc(t.label)} <span class="muted small">· access needed</span> <input name="acc_${t.key}" value="${esc(tc[t.key]?.access || t.access)}" style="display:inline-block;width:auto;min-width:170px;padding:2px 8px;font-size:13px" aria-label="Access needed"></span>
        <div class="wz-chips">${t.tools.map(([n]) => `<button type="button" class="wz-chip ${picked(t.key, n) ? 'must' : ''}" data-tc="${t.key}" data-name="${esc(n)}" aria-pressed="${picked(t.key, n)}">${esc(n)}</button>`).join('')}</div>
        <input name="extra_${t.key}" value="${esc((tc[t.key]?.tools ?? []).filter((n) => !t.tools.some(([x]) => x === n)).join(', '))}" placeholder="Others, separated by commas" style="margin-top:6px"></div>`).join('')}
      <label class="field">Languages and frameworks<input name="languages" value="${esc(tc.languages || o.discovery?.languages || '')}"></label>
      <h3 class="sec-title">Objectives</h3>
      <div class="row"><label class="field">Scope <span class="muted small">one per line; the business goals if empty</span><textarea name="scope" rows="4">${esc(lines(p.scope))}</textarea></label>
        <label class="field">Support<textarea name="support" rows="4">${esc(lines(p.support?.length ? p.support : state.meta.planDefaults?.support))}</textarea></label>
        <label class="field">Success<textarea name="success" rows="4">${esc(lines(p.success?.length ? p.success : state.meta.planDefaults?.success))}</textarea></label></div>
      <div class="row"><label class="field">Out of scope<input name="outOfScope" value="${esc(p.outOfScope ?? '')}"></label><label class="field">Account name in the tenant<input name="accountName" value="${esc(p.accountName ?? '')}" placeholder="${esc(o.tenant?.tenant ?? '')}"></label></div>
      <h3 class="sec-title">Environment</h3>
      <div class="row"><label class="field">Repositories in scope <span class="muted small">names or a short list</span><input name="repositories" value="${esc(p.repositories ?? '')}" placeholder="e.g. payments-api, web-portal, 3 mobile apps"></label>
        <label class="field">DAST and API targets<input name="targets" value="${esc(p.targets ?? '')}" placeholder="e.g. staging web app, orders API"></label></div>
      <label class="field">Executive overview letter <span class="muted small">leave empty and Kendra writes it from the POV; paragraphs separated by an empty line</span><textarea name="letter" rows="6">${esc(p.letter ?? '')}</textarea></label>
      <label class="field">Closing line of the letter<input name="quote" value="${esc(p.quote ?? '')}" placeholder="“From code to confidence: building security from the ground up with Checkmarx.”"></label>
      <p class="small muted">Meetings and their notes are under Notes → Sessions; people and their POV roles under Customer → Stakeholders.</p>
      <p class="form-error" id="planErr" role="alert"></p>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`,
    {
      wide: true,
      onOpen(dl) {
        const f = dl.querySelector('#planForm');
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        for (const b of dl.querySelectorAll('[data-tc]'))
          b.addEventListener('click', () => {
            const on = b.getAttribute('aria-pressed') !== 'true';
            b.setAttribute('aria-pressed', String(on));
            b.classList.toggle('must', on);
          });
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          const v = (n) => f.querySelector(`[name="${n}"]`)?.value ?? '';
          const toolchain = Object.fromEntries(TC.map((t) => [t.key, { tools: [...[...dl.querySelectorAll(`[data-tc="${t.key}"][aria-pressed="true"]`)].map((b) => b.dataset.name), ...v(`extra_${t.key}`).split(',').map((x) => x.trim()).filter(Boolean)], access: v(`acc_${t.key}`) }]));
          toolchain.languages = v('languages');
          const split = (n) => v(n).split('\n').map((x) => x.trim()).filter(Boolean);
          try {
            await api(`/opportunities/${oid()}`, { method: 'PATCH', body: { toolchain, plan: { scope: split('scope'), support: split('support'), success: split('success'), outOfScope: v('outOfScope'), accountName: v('accountName'), repositories: v('repositories'), targets: v('targets'), letter: v('letter'), quote: v('quote') } } });
            closeDialog('ok');
            toast('Saved');
            rerender();
          } catch (error) {
            $('#planErr').textContent = error.message;
          }
        });
      },
    },
  );
}

// ——— History ———
function history(d) {
  const list = [...(d.opportunity.history ?? [])].reverse();
  return `<section class="panel"><ul class="feed" style="max-height:none">${list.map((h) => `<li><span class="icon">✎</span><div><div class="t">${esc(h.what)}</div><div class="m">${esc(person(h.by))}</div></div><span class="when" title="${esc(when(h.at))}">${ago(h.at)}</span></li>`).join('') || '<li class="empty" style="display:block">No changes yet.</li>'}</ul></section>`;
}

const VIEWS = {
  overview,
  tenant,
  ai: () => aiTab(),
  lmz: () => lmzTab(),
  guard: () => guardTab(),
  sfdc: () => sfdcTab(),
  criteria,
  notes: (d) => `${unsentBanner(d)}${notes(d)}<h2 class="sec-title">Sessions with ${viaPartner(d.opportunity) ? esc(d.opportunity.techContact.partner || 'the partner') : 'the customer'}</h2>${sessions(d)}`,
  email: (d) => `${(d.opportunity.goals ?? []).length ? '<section class="panel talk-panel" id="talkTrack" hidden></section>' : ''}${email(d)}<details class="panel fold-panel" ${wants('discovery') ? 'open' : ''}><summary><h3>Discovery</h3><span class="small muted">goals, tools, what they want to see</span></summary><div class="body">${discovery(d)}</div></details>`,
  report: (d) => `${report(d)}<details class="panel fold-panel"><summary><h3>Everything that happened</h3><span class="small muted">${(d.opportunity.history ?? []).length} entries</span></summary>${history(d)}</details>`,
};

// ——— Wiring ———
const on = (root, sel, fn) => $$(sel, root).forEach((el) => el.addEventListener('click', (e) => fn(el, e)));

const WIRES = {
  lmz(main) {
    mountLmz($('#lmzTab', main), oid());
  },
  guard(main) {
    mountGuard($('#guardTab', main), oid());
  },
  sfdc(main) {
    mountSfdc($('#sfdcTab', main), oid());
  },
  ai(main) {
    wireAiTab(main, oid(), { canEdit: current.canEdit, rerender });
  },
  overview(main, d) {
    $('#bkForm', main)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      if (await attempt(() => api(`/opportunities/${oid()}/blocker`, { method: 'PUT', body: f }), 'Recorded: the POV shows as Blocked')) rerender();
    });
    on(main, '[data-act="unblock"]', async () => {
      if (await attempt(() => api(`/opportunities/${oid()}/blocker`, { method: 'PUT', body: { text: '' } }), 'Unblocked')) rerender();
    });
    // From To do ("… (Edit details)"): the details form opens by itself.
    if (new URLSearchParams(location.hash.split('?')[1] ?? '').get('edit') && current.canEdit && !$('#dialog')?.open) {
      window.history.replaceState(null, '', location.hash.replace(/([?&])edit=[^&]*&?/, '$1').replace(/[?&]$/, ''));
      editDetails();
    }
    wireManagerNotes(main);
    wireCancel(main, current, rerender);
    wireLate(main, current, rerender);
    on(main, '[data-fix]', (b) => doFix(b.dataset.fix));
    const box = $('#summary');
    const state_ = $('#sumState');
    let t;
    const store = () =>
      api(`/opportunities/${oid()}`, { method: 'PATCH', body: { summary: box.value } })
        .then(() => (state_.textContent = 'Saved ✓'))
        .catch((e) => (state_.textContent = `Not saved: ${e.message}`));
    box?.addEventListener('input', () => {
      state_.textContent = 'Saving…';
      clearTimeout(t);
      t = setTimeout(store, 800);
    });
    on(main, '[data-act="draft-summary"]', () => {
      box.value = draftSummary(d);
      store();
    });
    $('#quickTask')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (e.target.title.value.trim()) item('tasks', { title: e.target.title.value }, 'Task added');
    });
    on(main, '[data-act="deck"]', () => attempt(() => download(`/opportunities/${oid()}/deck`), 'Presentation downloaded'));
    on(main, '[data-act="share-deck"]', () => (location.hash = tabHref('email', 'completion')));
    on(main, '[data-result]', (b) => save({ povResult: b.dataset.result }, b.dataset.result === 'successful' ? 'POV marked successful' : 'Saved'));
    on(main, '[data-act="connect"]', connectTenant);
  },
  tenant(main, d) {
    on(main, '[data-act="connect"]', connectTenant);
    const redraw = () => {
      const body = $('#tabBody');
      if (!body || current !== d) return;
      body.innerHTML = tenant(d);
      WIRES.tenant(body, d);
    };
    const loadRange = async (fresh = false) => {
      const range = tenantRange();
      const k = `${d.opportunity.id}|${range}`;
      if (!d.opportunity.tenant || (!fresh && rangeData.has(k))) return;
      rangeData.set(k, null);
      try {
        rangeData.set(k, await api(`/opportunities/${oid()}/tenant-range?range=${range}${fresh ? '&fresh=1' : ''}`));
      } catch (e) {
        rangeData.set(k, { error: e.message });
      }
      if (tenantRange() === range) redraw();
    };
    if (!rangeData.get(`${d.opportunity.id}|${tenantRange()}`)) loadRange();
    on(main, '[data-range]', (b) => {
      try {
        localStorage.setItem('cc.tenantRange', b.dataset.range);
      } catch {}
      redraw();
      loadRange();
    });
    on(main, '[data-act="refresh"]', async () => {
      if (await attempt(() => api(`/opportunities/${oid()}/refresh`, { method: 'POST' }), 'Reading the tenant…')) {
        for (const k of [...rangeData.keys()]) if (k.startsWith(`${d.opportunity.id}|`)) rangeData.delete(k);
        document.dispatchEvent(new CustomEvent('cc:want-update'));
        setTimeout(rerender, 400);
      }
    });
    on(main, '[data-act="disconnect"]', async () => {
      if (!(await ask('Disconnect this tenant and delete its stored API key? Nothing changes in Checkmarx One.', { ok: 'Disconnect', danger: true }))) return;
      if (await attempt(() => api(`/opportunities/${oid()}/tenant`, { method: 'DELETE' }), 'Disconnected')) rerender();
    });
    on(main, '[data-act="bundle"]', () => attempt(() => download(`/opportunities/${oid()}/troubleshoot`), 'Bundle downloaded'));
    on(main, '[data-log]', (b) => {
      const [scan, engine] = b.dataset.log.split('|');
      attempt(() => download(`/opportunities/${oid()}/logs/${encodeURIComponent(scan)}/${encodeURIComponent(engine)}`), 'Log downloaded');
    });
    on(main, '[data-act="tenant-tools"]', () => {
      const mu = d.opportunity.mute?.until;
      const mute = async (until) => {
        closeDialog();
        if (await attempt(() => api(`/opportunities/${oid()}/mute`, { method: 'PUT', body: { until, projects: d.opportunity.mute?.projects ?? [] } }), until ? 'Alerts muted' : 'Alerts on')) rerender();
      };
      openDialog(
        `<div class="dbody"><h2>Tenant</h2><nav class="more-list">
          ${mu ? '<button type="button" data-mu="off"><span>Turn alerts back on</span></button>' : '<button type="button" data-mu="24"><span>Mute alerts for a day</span><small class="muted">Failed scans and quiet days stop showing as needing you</small></button><button type="button" data-mu="168"><span>Mute alerts for a week</span></button>'}
          <button type="button" data-tt="sbom" data-fmt="cyclonedx"><span>Download an SBOM (CycloneDX)</span><small class="muted">From the latest SCA scan: the evidence for the SBOM criterion</small></button>
          <button type="button" data-tt="sbom" data-fmt="spdx"><span>Download an SBOM (SPDX)</span></button>
          <button type="button" data-tt="evcheck"><span>Download the evidence check</span><small class="muted">What Kendra read from the tenant and why each criterion is seen or not: tools, counts and dates, no keys or findings</small></button>
          ${can('tenant.logs') ? '<button type="button" data-tt="bundle"><span>Download the troubleshooting bundle</span><small class="muted">Every failed scan of the last 7 days, with its engine logs</small></button>' : ''}
          ${current.canEdit ? '<button type="button" data-tt="connect"><span>Replace the API key</span></button><button type="button" data-tt="disconnect" class="bad-t"><span>Disconnect the tenant</span><small class="muted">Deletes the stored key; nothing changes in Checkmarx One</small></button>' : ''}
          ${current.canEdit ? (d.opportunity.stage === 'cancelled' ? '<button type="button" data-tt="reopen"><span>Revive the POV</span><small class="muted">On new dates</small></button>' : ['won', 'lost'].includes(d.opportunity.stage) ? '' : '<button type="button" data-tt="cancel" class="bad-t"><span>Cancel the POV</span><small class="muted">Stops it; the tenant can stay connected</small></button>') : ''}
        </nav><div class="dialog-actions"><button class="btn" data-close>Close</button></div></div>`,
        {
          onOpen(dl) {
            dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
            for (const b of dl.querySelectorAll('[data-mu]')) b.addEventListener('click', () => mute(b.dataset.mu === 'off' ? null : new Date(Date.now() + Number(b.dataset.mu) * 3600e3).toISOString()));
            for (const b of dl.querySelectorAll('[data-tt="sbom"]')) b.addEventListener('click', () => (closeDialog(), attempt(() => download(`/opportunities/${oid()}/sbom?format=${b.dataset.fmt}`), 'SBOM downloaded')));
            dl.querySelector('[data-tt="evcheck"]')?.addEventListener('click', () => (closeDialog(), attempt(() => download(`/opportunities/${oid()}/evidence-check`), 'Evidence check downloaded')));
            dl.querySelector('[data-tt="bundle"]')?.addEventListener('click', () => (closeDialog(), attempt(() => download(`/opportunities/${oid()}/troubleshoot`), 'Bundle downloaded')));
            dl.querySelector('[data-tt="connect"]')?.addEventListener('click', () => (closeDialog(), setTimeout(connectTenant, 60)));
            dl.querySelector('[data-tt="cancel"]')?.addEventListener('click', () => (closeDialog(), setTimeout(cancelPov, 60)));
            dl.querySelector('[data-tt="reopen"]')?.addEventListener('click', () => (closeDialog(), setTimeout(() => revivePov(), 60)));
            dl.querySelector('[data-tt="disconnect"]')?.addEventListener('click', async () => {
              closeDialog();
              await new Promise((r) => setTimeout(r, 60));
              if (!(await ask('Disconnect this tenant and delete its stored API key? Nothing changes in Checkmarx One.', { ok: 'Disconnect', danger: true }))) return;
              if (await attempt(() => api(`/opportunities/${oid()}/tenant`, { method: 'DELETE' }), 'Disconnected')) rerender();
            });
          },
        },
      );
    });
    $('#mute')?.addEventListener('change', async (e) => {
      const v = e.target.value;
      if (!v) return;
      const until = v === 'off' ? null : v === 'forever' ? 'forever' : new Date(Date.now() + Number(v) * 3600e3).toISOString();
      if (await attempt(() => api(`/opportunities/${oid()}/mute`, { method: 'PUT', body: { until, projects: d.opportunity.mute?.projects ?? [] } }), until ? 'Muted' : 'Unmuted')) rerender();
    });
    on(main, '[data-mute-project]', async (b) => {
      const id = b.dataset.muteProject;
      const set = new Set(d.opportunity.mute?.projects ?? []);
      set.has(id) ? set.delete(id) : set.add(id);
      if (await attempt(() => api(`/opportunities/${oid()}/mute`, { method: 'PUT', body: { until: d.opportunity.mute?.until ?? null, projects: [...set] } }))) rerender();
    });
    $('#projQ')?.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase();
      for (const tr of $$('#projTable tbody tr')) tr.hidden = q && !tr.textContent.toLowerCase().includes(q);
    });
  },
  criteria(main, d) {
    on(main, '[data-act="add-caps"]', addCapabilities);
    on(main, '[data-act="add-custom"]', () => editCriterion(null));
    on(main, '[data-act="merge-dups"]', async () => {
      const n = dupCount(d.opportunity.criteria ?? []);
      if (!(await ask(`Merge ${n} duplicate success criteri${n === 1 ? 'on' : 'a'}?`, { ok: 'Merge', detail: 'For each engine (and each criterion in the same words) one is kept: the one furthest along, with the business goal, test, notes and demo of the others.' }))) return;
      const r = await attempt(() => api(`/opportunities/${oid()}/criteria/merge`, { method: 'POST', body: {} }));
      if (r) {
        toast(`Merged ${r.merged} duplicate${r.merged === 1 ? '' : 's'}`);
        rerender();
      }
    });
    on(main, '[data-act="wording"]', () => matchWording());
    on(main, '[data-act="import-crit"]', () => importCriteria());
    const critOf = (cid) => d.opportunity.criteria.find((x) => x.id === cid);
    on(main, '[data-track-auto]', (b, e) => {
      e.stopPropagation();
      const cid = b.dataset.trackAuto;
      const cap = main.querySelector(`[data-track-cap="${CSS.escape(cid)}"]`)?.value || d.tracking[cid].capabilityId;
      setTracking(critOf(cid), cap);
    });
    on(main, '[data-track-manual]', (b, e) => (e.stopPropagation(), setTracking(critOf(b.dataset.trackManual), '')));
    on(main, '[data-track-all]', async () => {
      const list = (d.opportunity.criteria ?? []).filter((c) => d.tracking?.[c.id] && !d.tracking[c.id].manual && !['met', 'na'].includes(c.status));
      if (!(await ask(`Track ${list.length} criteria automatically?`, { ok: 'Track them', detail: list.map((c) => `${c.title} → ${d.tracking[c.id].name}`).join('\n') }))) return;
      for (const c of list) await attempt(() => api(`/opportunities/${oid()}/criteria/${c.id}`, { method: 'POST', body: { ...c, capRef: d.tracking[c.id].capabilityId, tracking: 'auto' } }));
      toast(`${list.length} criteria are tracked from the tenant`);
      rerender();
    });
    on(main, '[data-cf]', (b) => ((critFilter = b.dataset.cf), rerender()));
    on(main, '[data-confirm-held]', async (b, e) => {
      e.stopPropagation();
      const c = d.opportunity.criteria.find((x) => x.id === b.dataset.confirmHeld);
      const ev = d.evidence[c.id];
      const seen = ev?.evidence?.[0] ?? '';
      if (!(await ask(`The tenant shows: ${seen}`, { title: c.title, detail: ev?.hold?.why ?? '', ok: ev?.hold?.reason === 'condition' ? 'It holds: mark done' : 'It is this POV’s: mark done' }))) return;
      const note = `Checked against ${ev?.hold?.reason === 'condition' ? `“${ev.hold.words}”` : 'this POV’s scope'} by the SE. Tenant: ${seen}`.slice(0, 300);
      item('criteria', { ...c, status: 'met', confirmNote: note }, `"${c.title}" confirmed`);
    });
    on(main, '[data-met]', (b, e) => {
      e.stopPropagation();
      const c = d.opportunity.criteria.find((x) => x.id === b.dataset.met);
      item('criteria', { ...c, status: 'met' }, `"${c.title}" done`);
    });
    for (const row of $$('[data-open-crit]', main)) {
      const go = (e) => !e.target.closest('button') && openCriterion(d.opportunity.criteria.find((x) => x.id === row.dataset.openCrit));
      row.addEventListener('click', go);
      row.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go(e)));
    }
    if (lastCritId) setTimeout(() => main.querySelector(`[data-open-crit="${CSS.escape(lastCritId)}"]`)?.focus({ preventScroll: true }), 80);
  },
  discovery(main, d) {
    const form = $('#discForm');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = formData(form);
      for (const k of ['scm', 'ci', 'tracking', 'ide', 'requested']) data[k] ??= [];
      save({ discovery: data }, 'Discovery saved');
    });
    on(main, '[data-act="copy-disc"]', () => copy(discoveryText(d.opportunity)));
    on(main, '[data-act="draft-disc"]', () => (location.hash = tabHref('email', 'discovery')));
    on(main, '[data-act="req-to-crit"]', async () => {
      const ids = $$('input[name="requested"]:checked', form).map((x) => x.value);
      if (!ids.length) return toast('Tick what they asked to see first.', { bad: true });
      if (await attempt(() => api(`/opportunities/${oid()}/criteria/bulk`, { method: 'POST', body: { capabilityIds: ids } }), 'Added as success criteria')) rerender();
    });
  },
  sessions(main, d) {
    on(main, '[data-act="add-session"]', () => editSession(null));
    // A POV planned before the weekly follow-up email: its check-ins still to come can be split (asked first).
    if (current.canEdit)
      api(`/opportunities/${oid()}/split-followups`)
        .then((r) => {
          const slot = $('#splitSlot', main);
          if (!slot || !r.count) return;
          slot.innerHTML = `<button class="btn sm" data-act="split-followups">${r.count === 1 ? 'Make 1 check-in a follow-up email' : `Make ${r.count} check-ins follow-up emails`}</button>`;
          slot.querySelector('button').addEventListener('click', async () => {
            const yes = await ask(`Make ${r.count} of the check-ins still to come follow-up emails?`, {
              title: 'A follow-up meeting and a follow-up email each week',
              detail: `In each week the first check-in stays a meeting (named Follow-up meeting) and the next one becomes a Follow-up email, logged the same way but with no invite. Only check-ins in the future with no details on them change (any with notes, attendees, next steps or their own title stay as they are): ${r.dates.join(', ')}.`,
              ok: 'Make them follow-up emails',
            });
            if (yes && (await attempt(() => api(`/opportunities/${oid()}/split-followups`, { method: 'POST', body: {} }), 'Check-ins split: a follow-up meeting and a follow-up email each week'))) rerender();
          });
        })
        .catch(() => {});
    on(main, '[data-act="invites"]', () => invitesDialog());
    on(main, '[data-ics-session]', (b) => attempt(() => download(`/opportunities/${oid()}/calendar`, { sessionId: b.dataset.icsSession, time: '10:00', minutes: 60 }), 'Invite downloaded'));
    on(main, '[data-edit-session]', (b) => editSession(d.opportunity.sessions.find((x) => x.id === b.dataset.editSession)));
    on(main, '[data-del-session]', (b) => removeItem('sessions', b.dataset.delSession, 'this session'));
    on(main, '[data-mail-notes]', (b) => mailNotes(b.dataset.mailNotes));
    // From the reminder (the end-of-day email, or Needs on the Portfolio): the draft opens by itself.
    // Only a meeting of this POV: the draft opens for its own id, never for what the address says.
    const asked = new URLSearchParams(location.hash.split('?')[1] ?? '').get('send');
    const meeting = asked ? d.opportunity.sessions?.find((x) => x.id === asked) : null;
    if (meeting && current.canEdit && !$('#dialog')?.open) {
      window.history.replaceState(null, '', location.hash.replace(/([?&])send=[^&]*&?/, '$1').replace(/[?&]$/, ''));
      mailNotes(meeting.id);
    }
    on(main, '[data-copy-session]', (b) => {
      const x = d.opportunity.sessions.find((s) => s.id === b.dataset.copySession);
      copy(`${x.title} — ${day(x.date)}\n${x.attendees ? `Attendees: ${x.attendees}\n` : ''}\n${x.notes}\n${x.followUps ? `\nFollow-ups\n${x.followUps}\n` : ''}`);
    });
  },
  notes(main, d) {
    $('#noteForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      item('notes', formData(e.target), 'Note added');
    });
    $('#taskForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      item('tasks', formData(e.target), 'Task added');
    });
    on(main, '[data-copy-note]', (b) => copy(d.opportunity.notes.find((n) => n.id === b.dataset.copyNote).text));
    on(main, '[data-pin-note]', (b) => {
      const n = d.opportunity.notes.find((x) => x.id === b.dataset.pinNote);
      item('notes', { ...n, pinned: !n.pinned });
    });
    on(main, '[data-del-note]', (b) => removeItem('notes', b.dataset.delNote, 'this note'));
    on(main, '[data-del-task]', (b) => removeItem('tasks', b.dataset.delTask, 'this task'));
    for (const c of $$('[data-task]', main))
      c.addEventListener('change', () => {
        const t = d.opportunity.tasks.find((x) => x.id === c.dataset.task);
        item('tasks', { ...t, done: c.checked }, c.checked ? 'Done' : 'Reopened');
      });
  },
  email(main, d) {
    // What to say: the value messages and use cases behind this POV's business goals (from the SEAL library).
    const box = $('#talkTrack');
    if (box)
      api(`/library/talk?goals=${encodeURIComponent(d.opportunity.goals.map((g) => g.key).join(','))}`)
        .then(({ talk }) => {
          if (!talk.length) return;
          box.hidden = false;
          box.innerHTML = `<div class="head"><h3>What to say</h3><span class="small muted">for the business goals of this POV</span></div><div class="body">${talk
            .map((t) => `<details class="talk" ${talk.length === 1 ? 'open' : ''}><summary>${esc(t.goal.title)}${t.goal.persona ? ` <span class="small muted">· ${esc(t.goal.persona)}</span>` : ''}</summary>${t.values
              .map((v) => `<div class="talk-one"><div class="small muted">${esc(v.persona)}</div>${v.concern ? `<blockquote>${esc(v.concern)}</blockquote>` : ''}<p><b>${esc(v.title)}.</b> ${esc(v.message)}</p>${v.proof?.length ? `<ul>${v.proof.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${v.land ? `<p class="small"><b>How to land it:</b> ${esc(v.land)}</p>` : ''}</div>`)
              .join('')}${t.useCases.length ? `<div class="talk-one"><b>Use cases:</b> ${t.useCases.map((u) => esc(u.title)).join(' · ')}${t.useCases[0].winThemes?.length ? `<ul>${t.useCases.flatMap((u) => u.winThemes).slice(0, 4).map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</div>` : ''}</details>`)
            .join('')}</div>`;
        })
        .catch(() => {});
    const form = $('#mailForm');
    const fill = (m) => {
      form.template.value = m.template ?? '';
      form.to.value = (m.to ?? []).join(', ');
      form.cc.value = (m.cc ?? []).join(', ');
      form.subject.value = m.subject ?? '';
      form.body.value = m.body ?? '';
      form.attachDeck.checked = m.template === 'completion';
      form.hidden = false;
      form.to.dispatchEvent(new Event('input'));
    };
    const load = async (template) => {
      const m = await attempt(() => api(`/opportunities/${oid()}/email/draft`, { method: 'POST', body: { template } }));
      if (m) fill(m);
    };
    on(main, '[data-template]', (b) => load(b.dataset.template));
    on(main, '[data-outbox]', (li) => fill(d.outbox.find((m) => m.id === li.dataset.outbox)));
    if (wants('discovery')) load('discovery');
    if (wants('completion')) load('completion');
    // From a Follow-up email on the Meetings tab: the weekly status email, drafted.
    if (wants('weekly')) load('weekly');
    const msg = () => formData(form);
    // Send is offered only when every recipient is in the team (Kendra's own email domains); a customer's email is
    // downloaded and sent from the person's own mail.
    const inside = (a) => (d.internalDomains ?? []).includes(String(a).trim().toLowerCase().split('@')[1]);
    const sendable = () => {
      const all = `${form.to.value},${form.cc.value}`.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
      const b = form.querySelector('[data-mail="send"]');
      if (b) b.hidden = !(all.length && all.every(inside));
    };
    form.to.addEventListener('input', sendable);
    form.cc.addEventListener('input', sendable);
    new MutationObserver(sendable).observe(form, { attributes: true, attributeFilter: ['hidden'] });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.querySelector('[data-mail="send"]')?.hidden !== false) return;
      if (!(await ask(`Send "${form.subject.value}" to ${form.to.value}?`, { ok: 'Send' }))) return;
      if (await attempt(() => api(`/opportunities/${oid()}/email/send`, { method: 'POST', body: msg() }), 'Sent')) rerender();
    });
    on(main, '[data-mail="eml"]', () => attempt(() => download(`/opportunities/${oid()}/email/eml`, msg(), 'email.eml')));
    on(main, '[data-mail="mailto"]', () => {
      const m = msg();
      const href = `mailto:${encodeURIComponent(m.to).replace(/%2C/g, ',')}?${new URLSearchParams({ cc: m.cc, subject: m.subject, body: m.body }).toString().replace(/\+/g, '%20')}`;
      if (href.length > 1900) toast('Long emails may be cut off by mailto; Download .eml keeps all of it.');
      location.href = href;
    });
    // Outlook on the web: a new message from the SE's own mailbox (Okta / Microsoft sign-in as usual), filled in.
    on(main, '[data-mail="outlook"]', () => {
      const m = msg();
      const list = (v) => String(v ?? '').split(/[,;]/).map((x) => x.trim()).filter(Boolean).join(';');
      // Microsoft's sign-in refuses long addresses (AADSTS90015), and the address carries the message: a long body goes
      // on the clipboard instead, to paste into the message Outlook opens.
      const link = (body) => `https://outlook.office.com/mail/deeplink/compose?${Object.entries({ to: list(m.to), cc: list(m.cc), subject: m.subject, body }).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
      let href = link(m.body);
      if (href.length > 1500) {
        href = link('');
        navigator.clipboard?.writeText(m.body).then(
          () => toast('The message is on your clipboard: paste it into the email Outlook opens (Ctrl+V).'),
          () => toast('The message is too long for the link: use Copy, then paste it into Outlook.', { bad: true }),
        );
      }
      if (form.attachDeck?.checked) toast('Attach the deck in Outlook: download it from the Results tab.');
      window.open(href, '_blank', 'noopener');
    });
    on(main, '[data-mail="copy"]', () => {
      const m = msg();
      copy(`To: ${m.to}\n${m.cc ? `Cc: ${m.cc}\n` : ''}Subject: ${m.subject}\n\n${m.body}`);
    });
    on(main, '[data-act="add-person"]', () => editPerson(null));
    on(main, '[data-act="add-extra"]', () => editPerson(null, { extra: true }));
    const logoIn = main.querySelector('#logoFile');
    on(main, '[data-act="logo-add"]', () => logoIn?.click());
    logoIn?.addEventListener('change', async () => {
      let f = logoIn.files[0];
      if (!f) return;
      // An SVG becomes a transparent PNG: no box behind it on the slides.
      try {
        f = await pngFromSvg(f);
      } catch (e) {
        logoIn.value = '';
        return toast(e.message, { bad: true });
      }
      const r = await fetch(`/api/opportunities/${oid()}/logo`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': f.type || 'application/octet-stream' }, body: f });
      if (!r.ok) toast((await r.json().catch(() => ({}))).error ?? 'The logo could not be added', { bad: true });
      else toast('Logo saved');
      logoIn.value = '';
      rerender();
    });
    on(main, '[data-act="logo-rm"]', async () => {
      if (!(await ask('Remove the customer logo? The presentations will show the Checkmarx logo only.', { ok: 'Remove', danger: true }))) return;
      if (await attempt(() => api(`/opportunities/${oid()}/logo`, { method: 'DELETE' }), 'Logo removed')) rerender();
    });
    on(main, '[data-team]', (b) => addTeamMember(b.dataset.team));
    on(main, '[data-act="change-se"]', () => editDetails());
    on(main, '[data-act="add-from-tenant"]', () => addFromTenant(d));
    on(main, '[data-edit-person]', (b) => editPerson(d.opportunity.stakeholders.find((x) => x.id === b.dataset.editPerson)));
    on(main, '[data-del-person]', (b) => removeItem('stakeholders', b.dataset.delPerson, 'this stakeholder'));
  },
  report(main) {
    on(main, '[data-act="dl-report"]', () => attempt(() => download(`/opportunities/${oid()}/report?download=1`)));
    on(main, '[data-act="dl-pack"]', () => attempt(() => download(`/opportunities/${oid()}/evidence-pack?download=1`), 'Evidence pack downloaded'));
    on(main, '[data-act="dl-rw"]', () => attempt(() => download(`/opportunities/${oid()}/rw?download=1`)));
    // Screenshots: added (several at once, each named after its file), renamed, moved, removed.
    const shotIn = main.querySelector('#shotFile');
    on(main, '[data-act="shot-add"]', () => shotIn?.click());
    shotIn?.addEventListener('change', async () => {
      for (const f of [...shotIn.files]) {
        const r = await fetch(`/api/opportunities/${oid()}/screenshots?caption=${encodeURIComponent(f.name.replace(/\.(png|jpe?g)$/i, '').replace(/[_-]+/g, ' '))}`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': f.type || 'application/octet-stream' }, body: f });
        if (!r.ok) {
          toast((await r.json().catch(() => ({}))).error ?? `${f.name} could not be added`, { bad: true });
          break;
        }
      }
      shotIn.value = '';
      rerender();
    });
    const shotMove = (id, move) => attempt(() => api(`/opportunities/${oid()}/screenshots/${id}`, { method: 'PUT', body: { move } })).then((r) => r && rerender());
    on(main, '[data-shot-up]', (e) => shotMove(e.target.closest('[data-shot-up]').dataset.shotUp, -1));
    on(main, '[data-shot-down]', (e) => shotMove(e.target.closest('[data-shot-down]').dataset.shotDown, 1));
    on(main, '[data-shot-name]', (e) => {
      const id = e.target.closest('[data-shot-name]').dataset.shotName;
      const x = (current.opportunity.screenshots ?? []).find((y) => y.id === id);
      dialogForm('shotForm', 'Name the screenshot', `<label class="field">Slide title: Checkmarx ONE – …<input name="caption" required value="${esc(x?.caption ?? '')}" placeholder="e.g. Analytics and Dashboard"></label>
        <label class="field">Evidence for <span class="muted small">on that criterion’s slide in the final presentation</span><select name="criterionId"><option value="">No criterion: with the POV screenshots</option>${(current.opportunity.criteria ?? []).filter((c) => c.status !== 'na').map((c) => `<option value="${esc(c.id)}" ${x?.criterionId === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>`, (b) => api(`/opportunities/${oid()}/screenshots/${id}`, { method: 'PUT', body: b }));
    });
    on(main, '[data-shot-del]', async (e) => {
      const id = e.target.closest('[data-shot-del]').dataset.shotDel;
      if (!(await ask('Remove this screenshot from the POV?', { ok: 'Remove', danger: true }))) return;
      if (await attempt(() => api(`/opportunities/${oid()}/screenshots/${id}`, { method: 'DELETE' }), 'Removed')) rerender();
    });
    on(main, '[data-act="dl-results"]', () => attempt(() => download(`/opportunities/${oid()}/results?download=1`), 'Results page downloaded'));
    on(main, '[data-act="dl-final"]', () => attempt(() => download(`/opportunities/${oid()}/results?download=1&final=1`), 'Final results downloaded'));
    on(main, '[data-act="freeze"]', async () => {
      if (await attempt(() => api(`/opportunities/${oid()}/results/freeze`, { method: 'POST' }), 'Final results kept')) rerender();
    });
    on(main, '[data-act="deck"]', () => attempt(() => download(`/opportunities/${oid()}/deck`), 'Presentation downloaded'));
    on(main, '[data-act="close-out"]', () => completePov());
    // The presentation template: the team's choice, or one picked for this POV.
    api('/deck-templates')
      .then((dt) => {
        const sel = $('#deckPick');
        if (!sel) return;
        const o = current.opportunity;
        sel.innerHTML = `<option value="">Team’s choice</option>${dt.templates.map((t) => `<option value="${esc(t.id)}" ${o.deckTemplateId === t.id || (!o.deckTemplateId && o.reportStyle === 'classic' && t.id === 'builtin-classic') ? 'selected' : ''}>${esc(t.name)}${t.design ? ' (team design)' : ''}</option>`).join('')}`;
        sel.addEventListener('change', async () => {
          if (await attempt(() => api(`/opportunities/${oid()}`, { method: 'PATCH', body: { deckTemplateId: sel.value, reportStyle: '' } }), 'Presentation saved')) rerender();
        });
      })
      .catch(() => {});
    on(main, '[data-act="wip"]', () => attempt(() => download(`/opportunities/${oid()}/wip`), 'WIP deck downloaded'));
    on(main, '[data-act="wip-plan"]', () => editPlan());
    on(main, '[data-act="sp-publish"]', () => {
      const last = d.opportunity.sharepointPublished;
      openDialog(
        `<form id="spP" class="dbody"><h2>Publish to SharePoint</h2><p class="small muted">Into the POV’s site, in its documents folder. Today’s date goes in each file’s name, so earlier copies stay.</p>
          <label class="check"><input type="checkbox" name="wip" checked> The WIP deck</label>
          <label class="check"><input type="checkbox" name="deck" checked> The results presentation</label>
          <label class="check"><input type="checkbox" name="results" checked> The results page (HTML)</label>
          <label class="check"><input type="checkbox" name="rw" checked> The RW report: the POV guide (HTML)</label>
          ${last ? `<p class="small muted">Last published ${esc(when(last.at))} by ${esc(last.by)} to ${esc(last.folder)}.</p>` : ''}
          <p class="form-error" id="spErr" role="alert"></p>
          <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Publish</button></div></form>`,
        {
          onOpen(dl) {
            dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
            dl.querySelector('#spP').addEventListener('submit', async (e) => {
              e.preventDefault();
              const f = e.target;
              const btn = f.querySelector('.btn.primary');
              btn.disabled = true;
              btn.textContent = 'Publishing…';
              try {
                const r = await api(`/opportunities/${oid()}/sharepoint`, { method: 'POST', body: { what: ['wip', 'deck', 'results', 'rw'].filter((k) => f[k].checked) } });
                closeDialog();
                toast(`Published ${r.files.length} document${r.files.length === 1 ? '' : 's'} to ${r.folder}`);
                rerender();
              } catch (err) {
                $('#spErr').textContent = err.message;
                btn.disabled = false;
                btn.textContent = 'Publish';
              }
            });
          },
        },
      );
    });
    const apmaIn = $('#apmaFile');
    on(main, '[data-act="apma-up"]', () => apmaIn.click());
    apmaIn?.addEventListener('change', async () => {
      const file = apmaIn.files[0];
      if (!file) return;
      const res = await fetch(`/api/opportunities/${oid()}/apma`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/pdf', 'X-File-Name': encodeURIComponent(file.name) }, body: file });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) return toast(j.error ?? 'That file could not be read', { bad: true });
      toast(j.otherCustomer ? 'Read — but this report looks like it was written for another company. Check it is the right file.' : j.found === 5 ? 'APMA assessment read: all five dimensions' : `APMA assessment read: ${j.found} of 5 dimensions found`, { bad: Boolean(j.otherCustomer) });
      rerender();
    });
    on(main, '[data-act="apma-del"]', async () => {
      if (!(await ask('Remove the APMA assessment from this POV? The WIP deck no longer has its APMA slide.', { ok: 'Remove', danger: true }))) return;
      if (await attempt(() => api(`/opportunities/${oid()}/apma`, { method: 'DELETE' }), 'Removed')) rerender();
    });
  },
};
// The folded tabs wire both of their parts.
{
  const n = WIRES.notes;
  const e = WIRES.email;
  const r = WIRES.report;
  WIRES.notes = (main, d) => (n?.(main, d), WIRES.sessions?.(main, d));
  WIRES.email = (main, d) => (e?.(main, d), WIRES.discovery?.(main, d));
  WIRES.report = (main, d) => r?.(main, d);
}

// ——— Dialogs ———
function dialogForm(id, title, inner, onSubmit, { wide = false, onOpen = null } = {}) {
  return openDialog(`<form id="${id}"><h2>${title}</h2>${inner}<p class="form-error" id="${id}Err" role="alert"></p><div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`, {
    wide,
    onOpen(d) {
      d.querySelector('[data-close]').addEventListener('click', () => closeDialog());
      onOpen?.(d);
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        // Saving shows at once and cannot be pressed twice; a slow server says so instead of looking stuck.
        const btn = e.submitter ?? e.target.querySelector('.dialog-actions .primary, .dialog-actions [type="submit"], .dialog-actions button:not([data-close])');
        if (btn?.dataset.saving) return;
        const label = btn?.textContent;
        if (btn) (btn.dataset.saving = '1'), (btn.disabled = true), (btn.textContent = 'Saving…');
        const err = $(`#${id}Err`);
        if (err) err.textContent = '';
        const slow = setTimeout(() => {
          if (err && !err.textContent) err.innerHTML = '<span class="muted">Kendra is busy: the save is on its way, keep this open.</span>';
        }, 4000);
        try {
          await onSubmit(formData(e.target), e.target);
          clearTimeout(slow);
          closeDialog('ok');
          rerender();
        } catch (error) {
          clearTimeout(slow);
          if (err) err.textContent = error.message;
        } finally {
          if (btn?.isConnected) (btn.disabled = false), (btn.textContent = label), delete btn.dataset.saving;
        }
      });
    },
  });
}

function editDetails() {
  const o = current.opportunity;
  return dialogForm(
    'details',
    'Opportunity details',
    `<div class="row"><label class="field">Customer<input name="customer" value="${esc(o.customer)}" required></label><label class="field">Opportunity name${(o.sfLocked ?? []).includes('name') ? ' <span class="sf-lock small" title="From Salesforce: change it there">SF</span>' : ''}<input name="name" value="${esc(o.name)}"${(o.sfLocked ?? []).includes('name') ? ' disabled' : ''}></label></div>
     <div class="row">${can('opps.reassign') ? `<label class="field">SE (owner)<select name="ownerId">${peopleOptions(o.ownerId)}</select></label>` : ''}<label class="field">Stage<select name="stage">${Object.entries(state.meta.stages).map(([k, l]) => `<option value="${k}" ${o.stage === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
     ${o.salesforce && (o.salesforce.startDate || o.salesforce.endDate || o.salesforce.closeQuarter || o.salesforce.acvNew || o.salesforce.acvUpsell) ? `<p class="small muted" style="margin:0">The POV dates, closing quarter and ACV come from Salesforce (the POV task and the opportunity) and are not changed here: put them right in Salesforce, and the next Get Salesforce data brings them here.</p>` : ''}
     <div class="row"><label class="field">POV start<input type="date" name="startDate" value="${esc(o.startDate)}"${(o.sfLocked ?? []).includes('startDate') ? ' disabled title="From Salesforce: change it there"' : ''}></label><label class="field">POV end<input type="date" name="endDate" value="${esc(o.endDate)}"${(o.sfLocked ?? []).includes('endDate') ? ' disabled title="From Salesforce: change it there"' : ''}></label><label class="field">Salesforce close date${o.salesforce?.closeDate ? ` <span class="small muted">the report says ${esc(day(o.salesforce.closeDate))}</span>` : ''}<input type="date" name="closeDate" value="${esc(o.closeDate ?? '')}"></label></div>
     <label class="field">ACV <span class="muted small">US dollars, for example 120K</span><input name="acv" inputmode="decimal" value="${esc(acvInput(o.acv))}" placeholder="120K"${(o.sfLocked ?? []).includes('acv') ? ' disabled title="From Salesforce: change it there"' : ''}></label>
     <label class="field">Closing quarter <span class="small muted">as in Salesforce</span>${(o.sfLocked ?? []).includes('closeQuarter') ? quarterSelect('closeQuarter', o.closeQuarter ?? '').replace('<select', '<select disabled title="From Salesforce: change it there"') : quarterSelect('closeQuarter', o.closeQuarter ?? '')}</label>
     <label class="field">Salesforce opportunity link<input name="salesforceUrl" type="url" value="${esc(o.salesforceUrl)}"></label>
     <label class="field">SFDC task link${state.session.user.role === 'admin' ? ' <span class="muted">(optional for an Admin)</span>' : ''}<input name="sfTaskUrl" type="url" ${state.session.user.role === 'admin' ? '' : 'required'} value="${esc(o.sfTaskUrl ?? '')}" placeholder="${TASK_HINT}"${(o.sfLocked ?? []).includes('sfTaskUrl') ? ' readonly class="sf-readonly" title="From Salesforce (the POC task)"' : ''}></label>
      ${(o.sfLocked ?? []).includes('sfTaskUrl') ? SF_TASK_NOTE : ''}
     <label class="field">SharePoint site link<input name="sharepointUrl" type="url" value="${esc(o.sharepointUrl)}"></label>
     ${contactFields(o.techContact, (o.stakeholders ?? []).find((p) => p.side === 'partner'))}
     <div class="row">${toBacklogOk() ? '<button type="button" class="btn ghost" id="oppToBacklog">Move back to Trials not in Kendra</button>' : ''}<button type="button" class="btn ghost danger" id="delOpp">Delete this opportunity</button></div>`,
    (b) => api(`/opportunities/${oid()}`, { method: 'PATCH', body: takeContact(b) }),
    { onOpen: wireContact },
  ).then(() => {});
}
async function removeOpportunity() {
  if (!(await ask(`Delete "${current.opportunity.customer}" with all its notes, criteria and stored key? This cannot be undone.`, { ok: 'Delete', danger: true }))) return;
  if (await attempt(() => api(`/opportunities/${oid()}`, { method: 'DELETE' }), 'Deleted')) location.hash = '#/dashboard';
}
// Admins and managers (who bring the trials report in) move a POV that came from it back; the server checks the rest.
function toBacklogOk() {
  const u = state.session.user;
  return Boolean(current?.opportunity?.salesforceUrl || current?.opportunity?.salesforce?.id) && ['team_lead', 'leader', 'vp', 'admin'].includes(u?.role);
}
document.addEventListener('click', async (e) => {
  if (e.target.id !== 'oppToBacklog') return;
  let info;
  try {
    info = await api(`/opportunities/${oid()}/to-backlog`);
  } catch (err) {
    return toast(err.message);
  }
  if (!info.trial) return toast('This opportunity is not in the last trials report, so it cannot go to Trials not in Kendra.');
  if (info.disabled) return toast(`The MEDDIC gate has ${info.disabled} customer user${info.disabled === 1 ? '' : 's'} disabled on this POV: they are enabled again first.`);
  const w = info.work;
  const lines = [
    `Move "${current.opportunity.customer}" back to Trials not in Kendra?`,
    w.completed ? 'This POV is already done (completed, won, lost or closed): its result and report go with it.' : '',
    info.workText ? `${info.owner || 'Its SE'} wrote on it: ${info.workText}. All of it is kept and comes back, as it is, if it is added to Kendra again.` : 'Nothing was written on it yet; it comes back as it is if it is added to Kendra again.',
    'It leaves the Portfolio, its to-dos and reminders until then.',
  ].filter(Boolean);
  const why = await ask(lines[0], { title: 'Back to Trials not in Kendra', detail: lines.slice(1).join(' '), ok: 'Move back', input: '', placeholder: 'Why (optional; its SE is told)' });
  if (why === null) return;
  if (await attempt(() => api(`/opportunities/${oid()}/to-backlog`, { method: 'POST', body: { why: typeof why === 'string' ? why : '' } }), 'Moved back to Trials not in Kendra')) {
    closeDialog();
    location.hash = '#/dashboard';
  }
});
document.addEventListener('click', async (e) => {
  if (e.target.id !== 'delOpp') return;
  if (!(await ask(`Delete "${current.opportunity.customer}" with all its notes, criteria and stored key? This cannot be undone.`, { ok: 'Delete', danger: true }))) return;
  if (await attempt(() => api(`/opportunities/${oid()}`, { method: 'DELETE' }), 'Deleted')) {
    closeDialog();
    location.hash = '#/dashboard';
  }
});

function connectTenant() {
  const o = current.opportunity;
  return dialogForm(
    'tenantForm',
    o.tenant ? 'Replace the API key' : 'Connect the POV tenant',
    `<p class="muted" style="margin:0">Paste the Checkmarx One API key of the POV tenant. The tenant, region and hosts come from the key; it is checked with Checkmarx One and stored encrypted on this server. Read-only use: Kendra never changes anything in the tenant.</p>
     <textarea name="apiKey" class="mono" rows="4" required spellcheck="false" autocomplete="off" placeholder="eyJhbGciOi…"></textarea>
     ${o.tenant ? '<label class="check"><input type="checkbox" name="replaceTenant"> Connect a different tenant</label>' : ''}
     <details><summary class="small muted" style="cursor:pointer">Single-tenant or on-prem addresses</summary><div class="row" style="margin-top:8px"><label class="field">IAM URL<input name="iamUrl"></label><label class="field">API URL<input name="baseUrl"></label><label class="field">Tenant<input name="tenant"></label></div></details>`,
    (b) => api(`/opportunities/${oid()}/tenant`, { method: 'POST', body: { apiKey: b.apiKey, replaceTenant: b.replaceTenant, overrides: { iamUrl: b.iamUrl, baseUrl: b.baseUrl, tenant: b.tenant } } }),
  ).then((v) => v === 'ok' && toast('Connected. Reading the tenant…'));
}

/** Every section of the new-opportunity wizard, on this opportunity: any step, any time, saved from any step. */
/**
 * Opens the POV editor (the wizard). It reads the catalog, templates and libraries first, which a busy server can make
 * slow: the button that opened it says "Opening…" meanwhile, and anything that goes wrong is said, never silent (a page
 * loaded before an update asks to be reloaded).
 */
async function openWizard(opts, savedText) {
  const btn = document.activeElement?.closest?.('button');
  const label = btn?.textContent;
  if (btn?.dataset.opening) return;
  if (btn) (btn.dataset.opening = '1'), (btn.disabled = true), (btn.textContent = 'Opening…');
  const restore = () => {
    if (btn?.isConnected) (btn.disabled = false), (btn.textContent = label), delete btn.dataset.opening;
  };
  let criteriaWizard;
  try {
    ({ criteriaWizard } = await import('./criteria-wizard.js'));
  } catch {
    restore();
    return toast('Kendra was updated since this page opened: reload the page (F5) and press Edit again.', { bad: true });
  }
  try {
    const wizard = criteriaWizard({ ...opts, opp: current.opportunity });
    // The editor is open once its dialog shows: the button is itself again then.
    const shown = setInterval(() => document.querySelector('dialog[open]') && (clearInterval(shown), restore()), 150);
    const saved = await wizard.finally(() => (clearInterval(shown), restore()));
    if (saved) {
      toast(savedText);
      rerender();
    }
  } catch (error) {
    restore();
    toast(`The editor could not open: ${error.message}`, { bad: true });
  }
}
const editAll = (section = '') => openWizard({ mode: 'edit', section }, 'Saved');
const addCapabilities = () => openWizard({ mode: 'add' }, 'Success criteria added');

// ——— Demonstrated by the SE ———
function demoLine(c) {
  const dm = c.demo;
  const button = current.canEdit ? `<button class="btn sm" data-demo="${esc(c.id)}">${dm ? 'Edit the demo' : 'Record a demo'}</button>` : '';
  if (!dm) return current.canEdit && c.status !== 'met' ? `<div class="row" style="margin-top:6px">${button}<span class="small muted">Shown by you instead of in the customer’s tenant?</span></div>` : '';
  return `<div class="demo-box">
    <div class="small"><b class="ok-t">▶ Demonstrated by ${esc(person(dm.by) || 'the SE')}</b> on ${day(dm.date)}${dm.environment ? ` · ${esc(dm.environment)}` : ''}${dm.attendees ? ` · seen by ${esc(dm.attendees)}` : ''}</div>
    ${dm.notes ? `<div class="small notes-box muted">${esc(dm.notes)}</div>` : ''}
    <div class="row center" style="margin-top:6px">${dm.video ? `<button class="btn sm" data-watch="${esc(c.id)}">▶ Watch (${esc(dm.video.name)}, ${dm.video.size < 1048576 ? `${Math.max(1, Math.round(dm.video.size / 1024))} KB` : `${(dm.video.size / 1048576).toFixed(1)} MB`})</button>${current.canEdit ? `<button class="btn sm ghost" data-unvideo="${esc(c.id)}">Remove video</button>` : ''}` : ''}${dm.recordingUrl ? `<a class="btn sm ghost" href="${esc(dm.recordingUrl)}" target="_blank" rel="noopener noreferrer">Session recording ↗</a>` : ''}${button}</div>
    <div class="demo-player"></div>
  </div>`;
}

function recordDemo(c) {
  const dm = c.demo ?? {};
  return openDialog(
    `<form id="demoForm"><h2>Demonstrated by the SE</h2>
      <p class="muted" style="margin:0">For <b>${esc(c.title)}</b>, shown by you (in your own demo environment, or on a screen share) instead of in the customer’s tenant. Reports show it as <b>Demonstrated by the SE</b>, apart from what was completed in the tenant.</p>
      <div class="row"><label class="field">Date<input type="date" name="date" value="${esc(dm.date ?? new Date().toISOString().slice(0, 10))}" required></label><label class="field">Where it was shown<input name="environment" value="${esc(dm.environment ?? '')}" placeholder="e.g. SE demo tenant, screen share"></label></div>
      <label class="field">Who saw it<input name="attendees" value="${esc(dm.attendees ?? '')}" placeholder="e.g. Priya Rao (AppSec lead), Tom Lee"></label>
      <label class="field">What was shown<textarea name="notes" rows="3">${esc(dm.notes ?? '')}</textarea></label>
      <label class="field">Session recording link (Teams, Zoom, SharePoint)<input type="url" name="recordingUrl" value="${esc(dm.recordingUrl ?? '')}"></label>
      <label class="field">A short demo video (MP4 or WebM, up to 25 MB)${dm.video ? ` — replaces ${esc(dm.video.name)}` : ''}<input type="file" name="video" accept="video/mp4,video/webm,video/quicktime"></label>
      <p class="small muted" style="margin:0">The video plays inside the results page (also when it is downloaded or shared); it is not offered as a file to download.</p>
      <label class="check"><input type="checkbox" name="markCompleted" ${c.status === 'met' && c.proofType !== 'demo' ? '' : 'checked'}> Count it as completed successfully (demonstrated)</label>
      <p class="form-error" id="demoErr" role="alert"></p>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div>
    </form>`,
    {
      onOpen(d) {
        d.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        d.querySelector('#demoForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = e.target;
          const file = f.video.files[0];
          const err = $('#demoErr');
          if (file && file.size > 25 * 1048576) return (err.textContent = 'The video is larger than 25 MB: trim it or export it smaller (720p is plenty).');
          const btn = f.querySelector('.btn.primary');
          btn.disabled = true;
          try {
            await api(`/opportunities/${oid()}/criteria/${c.id}/demo`, { method: 'POST', body: { date: f.date.value, environment: f.environment.value, attendees: f.attendees.value, notes: f.notes.value, recordingUrl: f.recordingUrl.value, markCompleted: f.markCompleted.checked } });
            if (file) {
              btn.textContent = 'Uploading the video…';
              const r = await fetch(`/api/opportunities/${oid()}/criteria/${c.id}/demo-video?name=${encodeURIComponent(file.name)}`, { method: 'PUT', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': file.type || 'video/mp4' }, body: file });
              if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Upload failed (${r.status})`);
            }
            closeDialog('ok');
            toast('Demo recorded');
            rerender();
          } catch (error) {
            err.textContent = error.message;
            btn.disabled = false;
            btn.textContent = 'Save';
          }
        });
      },
    },
  );
}

function editCriterion(c) {
  return dialogForm(
    'critForm',
    c ? 'Edit success criterion' : 'Custom success criterion',
    `<label class="field">Criterion<input name="title" value="${esc(c?.title ?? '')}" required placeholder="e.g. Scan 5 core applications in under 30 minutes each"></label>
     <div class="row"><label class="field">Priority<select name="priority"><option value="must">Must have</option><option value="nice" ${c?.priority === 'nice' ? 'selected' : ''}>Nice to have</option></select></label>
     <label class="field">Status<select name="status">${Object.entries(state.meta.criterionStatus).map(([k, l]) => `<option value="${k}" ${c?.status === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
     <label class="field">Due<input type="date" name="due" value="${esc(c?.due ?? '')}"></label></div>
     <div class="row"><label class="field">Engine names that prove it (comma separated)<input name="engines" value="${esc((c?.engines ?? []).join(', '))}" placeholder="e.g. llm-scanner, aibom"></label><label class="field">Scan origins that prove it<input name="origins" value="${esc((c?.origins ?? []).join(', '))}" placeholder="e.g. jenkins, cursor"></label></div>
     <label class="field">Keywords that count as evidence (comma separated)<input name="keywords" value="${esc((c?.keywords ?? []).join(', '))}" placeholder="jira, ticket"></label>
     <label class="field">Test item <span class="muted small">what is done in the POV</span><textarea name="test" rows="2">${esc(c?.test ?? '')}</textarea></label>
     <label class="field">Benefit <span class="muted small">what the customer gains</span><textarea name="benefit" rows="2">${esc(c?.benefit ?? '')}</textarea></label>
     <div class="row"><label class="field">Milestone<select name="milestone"><option value="">—</option>${['M1', 'M2', 'M3', 'M1 / M2'].map((m) => `<option ${c?.milestone === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label><label class="field">Customer tracker references <span class="muted small">e.g. 2, 8, 12</span><input name="refs" value="${esc(c?.refs ?? '')}"></label></div>
     ${c?.priority === 'must' && current.opportunity?.stage === 'pov' ? '<label class="field">If you make it nice to have: why <span class="muted small">it was a must-have when the POV started; the reason is kept on the POV</span><input name="reason" placeholder="e.g. The customer agreed it is out of scope"></label>' : ''}
     <label class="field">Notes<textarea name="notes" rows="4">${esc(c?.notes ?? '')}</textarea></label>
     <label class="field">Evidence link (screenshot, document)<input name="evidenceLink" type="url" value="${esc(c?.evidenceLink ?? '')}"></label>`,
    (b) => api(`/opportunities/${oid()}/criteria${c ? `/${c.id}` : ''}`, { method: 'POST', body: { ...(c ?? { category: 'custom' }), ...b } }),
  );
}

// The meetings to come as calendar invites, sent from the SE's own calendar: one recurring invite for the whole series
// (accepted once, every meeting is in each invitee's calendar), or one file per meeting.
async function invitesDialog() {
  const c = await api(`/opportunities/${oid()}/calendar`);
  const untimed = c.meetings.filter((m) => !m.time).length;
  const len = (m) => (m < 60 ? `${m} min` : `${m / 60} h`);
  openDialog(`<form id="icsForm"><h2>Calendar invites</h2>
    <p class="muted small">Open the file in Outlook or Google Calendar and send it from there. Each meeting is called “${esc(c.meetings[0] ? `${current.opportunity.customer} - Checkmarx POV: …` : '')}”, with its agenda.</p>
    <table class="table"><thead><tr><th>Date</th><th>Meeting</th><th>Starts</th><th>Length</th></tr></thead><tbody>${c.meetings.map((m) => `<tr><td data-sort="${esc(m.date)}">${day(m.date)}</td><td>${esc(m.title || state.meta.sessionTypes[m.type] || 'Meeting')}</td><td>${m.time ? esc(m.time) : '<span class="muted">not set</span>'}</td><td>${len(m.minutes)}</td></tr>`).join('')}</tbody></table>
    ${untimed ? `<div class="row"><label class="field">Meetings without a time start at <span class="muted small">your time</span><input type="time" name="time" value="10:00" required></label><label class="field">and last<select name="minutes">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}" ${m === 60 ? 'selected' : ''}>${len(m)}</option>`).join('')}</select></label></div>` : ''}
    <p class="small"><b>Invited</b> (Customer tab, both sides): ${c.invitees.length ? c.invitees.map((p) => esc(p.name || p.email)).join(', ') : '<span class="muted">nobody yet: add people with an email on the Customer tab</span>'}</p>
    ${c.left.length ? `<p class="small muted">No email, so not invited: ${c.left.map(esc).join(', ')}</p>` : ''}
    <label class="check"><input type="radio" name="series" value="1" checked> One invite for the whole series: accepting it once puts every meeting in the calendar</label>
    <label class="check"><input type="radio" name="series" value="0"> One file per meeting (.zip)</label>
    <p class="form-error" id="icsFormErr" role="alert"></p>
    <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Download</button></div></form>`, {
    onOpen(d) {
      d.querySelector('[data-close]').addEventListener('click', () => closeDialog());
      d.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = formData(e.target);
        try {
          await download(`/opportunities/${oid()}/calendar`, { time: f.time || '10:00', minutes: Number(f.minutes) || 60, series: f.series !== '0' });
          closeDialog('ok');
        } catch (error) {
          d.querySelector('#icsFormErr').textContent = error.message;
        }
      });
    },
  });
}

/** The notes of a meeting as an email, drafted, with the notes PDF attached: sent from here, or opened in the SE's mail. */
async function mailNotes(sessionId) {
  const d = current;
  const m = await attempt(() => api(`/opportunities/${oid()}/sessions/${encodeURIComponent(sessionId)}/mail`, { method: 'POST', body: {} }));
  if (!m) return;
  // Meeting notes go to the customer: never sent by Kendra, always a draft sent from the SE's own mail.
  const canSend = false;
  const pdfHref = `/api/opportunities/${esc(oid())}/sessions/${esc(sessionId)}/pdf`;
  openDialog(
    `<form method="dialog" id="notesMail" class="stack" style="gap:8px"><h3>Email the meeting notes</h3>
      ${m.sentAt ? `<p class="small muted" style="margin:0">Sent before, ${esc(ago(m.sentAt))}.</p>` : ''}
      <label class="field">To<input name="to" value="${esc(m.to)}" placeholder="name@customer.com, …" required></label>
      <label class="field">Cc<input name="cc" value="${esc(m.cc)}"></label>
      <label class="field">Subject<input name="subject" value="${esc(m.subject)}" required></label>
      <label class="field">Message<textarea name="body" rows="14">${esc(m.body)}</textarea></label>
      <div class="small">📎 <a href="${pdfHref}" target="_blank" rel="noopener">${esc(m.pdf)}</a> <span class="muted">attached</span></div>
      <p class="small muted" id="notesErr" role="alert" style="margin:0"></p>
      <div class="row" style="justify-content:flex-end;flex-wrap:wrap">
        <button class="btn ghost" value="" formnovalidate>Cancel</button>
        <button class="btn ghost" type="button" data-n="mark" title="You sent them another way: the reminder stops">Already sent</button>
        <button class="btn ${canSend ? '' : 'primary'}" type="button" data-n="eml" title="Opens in Outlook or your mail app as a draft with the PDF attached: check it and press Send there">Download the draft (.eml)</button>
        ${canSend ? `<button class="btn primary" value="send">${d.mailFromOwn ? 'Send from my mailbox' : 'Send'}</button>` : ''}
      </div>
      <p class="small muted" style="margin:0">Download the draft and open it in Outlook (or your mail app): check it and send it from your own address — the PDF is attached. Kendra does not send emails to customers.</p>
    </form>`,
    {
      wide: true,
      onOpen(dl) {
        const form = dl.querySelector('#notesMail');
        const msg = () => ({ ...Object.fromEntries(new FormData(form)), attachNotes: sessionId, template: 'notes' });
        const err = (e) => (dl.querySelector('#notesErr').textContent = e.message);
        const doneWith = (text) => {
          closeDialog();
          toast(text);
          rerender();
        };
        form.addEventListener('submit', async (e) => {
          if (e.submitter?.value !== 'send') return;
          e.preventDefault();
          if (!(await ask(`Send the notes to ${form.to.value}?`, { ok: 'Send' }))) return;
          try {
            await api(`/opportunities/${oid()}/email/send`, { method: 'POST', body: msg() });
            doneWith('Notes sent');
          } catch (error) {
            err(error);
          }
        });
        dl.querySelector('[data-n="eml"]').addEventListener('click', async () => {
          if (!form.reportValidity()) return;
          try {
            await download(`/opportunities/${oid()}/email/eml`, msg(), 'notes.eml');
            doneWith('Draft downloaded: open it, check it and press Send');
          } catch (error) {
            err(error);
          }
        });
        dl.querySelector('[data-n="mark"]').addEventListener('click', async () => {
          try {
            await api(`/opportunities/${oid()}/sessions/${encodeURIComponent(sessionId)}/sent`, { method: 'POST', body: {} });
            doneWith('Marked as sent');
          } catch (error) {
            err(error);
          }
        });
      },
    },
  );
}

function editSession(x) {
  return dialogForm(
    'sessForm',
    x ? 'Edit session' : 'New session',
    `<div class="row"><label class="field">Date<input type="date" name="date" value="${esc(x?.date ?? new Date().toISOString().slice(0, 10))}" required></label><label class="field">Type<select name="type">${Object.entries(state.meta.sessionTypes).map(([k, l]) => `<option value="${k}" ${x?.type === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
     <label class="field">Title<input name="title" value="${esc(x?.title ?? '')}" placeholder="e.g. Jenkins and GitHub integration session"></label>
     <div class="row"><label class="field">Starts at <span class="muted small">your time</span><input type="time" name="time" value="${esc(x?.time ?? '')}"></label><label class="field">Length<select name="minutes">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}" ${Number(x?.minutes || 60) === m ? 'selected' : ''}>${m < 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? 's' : ''}`}</option>`).join('')}</select></label></div>
     <div class="field">Attendees${namePickHtml()}<input type="hidden" name="attendees" value="${esc(x?.attendees ?? '')}"><span class="small muted">${esc(peopleHint(knownPeople()))}</span></div>
     <label class="field">Status<select name="status"><option value="">By its date (Completed once it has passed)</option><option value="done" ${x?.status === 'done' ? 'selected' : ''}>Completed</option><option value="planned" ${x?.status === 'planned' ? 'selected' : ''}>Planned</option></select></label>
     <label class="field">What we did <span class="muted small">one point per line: the meeting notes slide</span><textarea name="did" rows="5">${esc(x?.did ?? '')}</textarea></label>
     <div class="row"><label class="field">Next steps from the customer<textarea name="theirNext" rows="3">${esc(x?.theirNext ?? '')}</textarea></label><label class="field">From the Checkmarx side<textarea name="ourNext" rows="3">${esc(x?.ourNext ?? '')}</textarea></label></div>
     <label class="field">Other notes<textarea name="notes" rows="4">${esc(x?.notes ?? '')}</textarea></label>
     <label class="field">Follow-ups<textarea name="followUps" rows="2">${esc(x?.followUps ?? '')}</textarea></label>`,
    (b) => api(`/opportunities/${oid()}/sessions${x ? `/${x.id}` : ''}`, { method: 'POST', body: b }),
    {
      wide: true,
      // Attendees picked from the stakeholders, the team and the tenant's people, or typed: kept as one line of names.
      onOpen(dl) {
        const hidden = dl.querySelector('input[name="attendees"]');
        const { flush } = namePicker(dl.querySelector('[data-names]'), knownPeople(), namesOf(x?.attendees), (list) => (hidden.value = list.join(', ')));
        dl.querySelector('form').addEventListener('submit', () => flush());
      },
    },
  );
}

/** The POV's points of contact, picked from the people Checkmarx One knows in the tenant (its IAM and who scanned). */
function addFromTenant(d) {
  const have = new Set((d.opportunity.stakeholders ?? []).map((p) => (p.email || '').toLowerCase()).filter(Boolean));
  const myDomain = (state.session.user.email || '').split('@')[1]?.toLowerCase() ?? '';
  const people = (d.tenant?.people?.users ?? []).filter((p) => p.email).sort((a, b) => Number(have.has(a.email.toLowerCase())) - Number(have.has(b.email.toLowerCase())) || String(b.lastActiveAt ?? '').localeCompare(String(a.lastActiveAt ?? '')));
  const roles = state.meta.povRoles ?? [];
  const nameOf = (p) => p.name || p.email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  openDialog(
    `<form class="dbody" id="tenantPeople"><h2>Points of contact from Checkmarx One</h2>
      <p class="small muted" style="margin-top:0">The people in this POV’s tenant, the most recently active first. Tick the ones to add, with their role in the POV.</p>
      <input type="search" id="tpFind" placeholder="Find a name or email" style="margin-bottom:8px">
      <div class="tp-list">${people.map((p, i) => {
        const on = have.has(p.email.toLowerCase());
        const internal = myDomain && p.email.toLowerCase().endsWith(`@${myDomain}`);
        return `<label class="tp-row${on ? ' muted' : ''}" data-find="${esc(`${nameOf(p)} ${p.email}`.toLowerCase())}"><input type="checkbox" name="pick" value="${i}" ${on ? 'disabled' : ''}>
          <span><b>${esc(nameOf(p))}</b><span class="small muted"> ${esc(p.email)}${on ? ' · already on the POV' : p.lastActiveAt ? ` · active ${ago(p.lastActiveAt)}` : ' · not active yet'}</span></span>
          <select name="role_${i}" aria-label="POV role" ${on ? 'disabled' : ''}><option value="">POV role…</option>${roles.map((r) => `<option>${esc(r)}</option>`).join('')}</select>
          <select name="side_${i}" aria-label="Side" ${on ? 'disabled' : ''}><option value="customer" ${internal ? '' : 'selected'}>Customer</option><option value="partner">Partner</option><option value="internal" ${internal ? 'selected' : ''}>Internal</option></select></label>`;
      }).join('') || '<p class="muted">Nobody yet: the tenant’s people appear once its API key may read them.</p>'}</div>
      <p class="form-error" id="tpErr" role="alert"></p>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Add the people ticked</button></div></form>`,
    {
      wide: true,
      onOpen(dl) {
        dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        dl.querySelector('#tpFind').addEventListener('input', (e) => {
          const q = e.target.value.toLowerCase();
          for (const r of dl.querySelectorAll('.tp-row')) r.hidden = Boolean(q) && !r.dataset.find.includes(q);
        });
        dl.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const f = e.target;
          const picked = [...f.querySelectorAll('[name="pick"]:checked')].map((x) => Number(x.value));
          if (!picked.length) return ($('#tpErr').textContent = 'Tick at least one person.');
          const btn = f.querySelector('.btn.primary');
          btn.disabled = true;
          try {
            for (const i of picked) {
              const p = people[i];
              await api(`/opportunities/${oid()}/stakeholders`, { method: 'POST', body: { name: nameOf(p), email: p.email, title: '', side: f[`side_${i}`].value, povRole: f[`role_${i}`].value, notify: f[`side_${i}`].value !== 'internal' } });
            }
            closeDialog('ok');
            toast(`${picked.length} ${picked.length === 1 ? 'person' : 'people'} added`);
            document.dispatchEvent(new CustomEvent('cc:rerender'));
          } catch (error) {
            $('#tpErr').textContent = error.message;
            btn.disabled = false;
          }
        });
      },
    },
  );
}

/** The POV team: an account manager or another SE, picked from Kendra's people (or, for an account manager, from
 * those already on an opportunity), or typed in. */
async function addTeamMember(kind) {
  if (kind === 'am' && (current.opportunity.sfLocked ?? []).includes('accountManager')) {
    toast(`The account manager comes from Salesforce (the opportunity owner${current.opportunity.salesforce?.owner ? `, ${current.opportunity.salesforce.owner}` : ''}): change the owner in Salesforce.`);
    return;
  }
  await reloadPeople().catch(() => {});
  // Account managers already on any opportunity (or picked in the FTR command center), not on this one yet.
  const here = new Set((current.opportunity.stakeholders ?? []).map((p) => String(p.email || p.name || '').toLowerCase()));
  const knownAms = kind === 'am' ? ((await api('/account-managers').catch(() => ({ accountManagers: [] }))).accountManagers ?? []).filter((x) => !here.has(x.email || x.name.toLowerCase())) : [];
  const role = kind === 'am' ? 'Account manager' : 'Solution engineer';
  // Real people only: not shared or system accounts (admin, admin1, …@….local).
  const system = (u) => /^admin\d*$/i.test(String(u.name ?? '').trim()) || /^administrator$/i.test(String(u.name ?? '').trim()) || /\.local$/i.test(String(u.email ?? ''));
  const users = (state.users ?? []).filter((u) => u.active !== false && u.id !== current.opportunity.ownerId && !system(u));
  const v = await dialogForm(
    kind === 'am' ? 'teamAmForm' : 'teamSeForm',
    kind === 'am' ? 'Add the account manager' : 'Add a solution engineer',
    `${knownAms.length ? `<label class="field">Account managers on other opportunities<select name="pickAm"><option value="">— Someone else —</option>${knownAms.map((x, k) => `<option value="${k}">${esc(x.name)}${x.email ? ` · ${esc(x.email)}` : ''}</option>`).join('')}</select></label>` : ''}
     ${users.length ? `<label class="field">From Kendra<select name="pick"><option value="">— Someone not in Kendra —</option>${users.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}${u.email ? ` · ${esc(u.email)}` : ''}</option>`).join('')}</select></label>` : ''}
     <div class="row"><label class="field">Name<input name="name" required></label><label class="field">Title<input name="title" value="${kind === 'am' ? 'Strategic Account Manager' : 'Solution Engineer'}"></label></div>
     <label class="field">Email<input type="email" name="email"></label>
     <p class="small muted" style="margin:0">In the POV team: on the deck’s cover and copied on POV emails.</p>`,
    (b) => api(`/opportunities/${oid()}/stakeholders`, { method: 'POST', body: { name: b.name, title: b.title, email: b.email, side: 'internal', povRole: role, notify: true } }),
    {
      onOpen: (dl) => {
        const fill = (u) => {
          if (!u) return;
          dl.querySelector('[name="name"]').value = u.name ?? '';
          dl.querySelector('[name="email"]').value = u.email ?? '';
          if (u.title) dl.querySelector('[name="title"]').value = u.title;
        };
        dl.querySelector('[name="pick"]')?.addEventListener('change', (e) => fill(users.find((x) => x.id === e.target.value)));
        dl.querySelector('[name="pickAm"]')?.addEventListener('change', (e) => fill(knownAms[Number(e.target.value)]));
        // Typing 2 letters of a name offers the account managers already on an opportunity (and, for an SE, Kendra's people).
        const pool = kind === 'am' ? knownAms.map((x) => ({ ...x, label: x.name, sub: [x.title, x.email].filter(Boolean).join(' · ') })) : users.map((u) => ({ ...u, label: u.name, sub: u.email ?? '' }));
        if (pool.length) typeahead(dl.querySelector('[name="name"]'), pool, { onPick: fill });
      },
    },
  );
  if (v === 'ok') toast(kind === 'am' ? 'Account manager added' : 'Solution engineer added');
}

function editPerson(p, { extra = false } = {}) {
  // Someone only on invites and notes (a manager on either side): kept out of the slide deck and reports.
  const inDeck = p ? p.inDeck !== false : !extra;
  return dialogForm(
    'personForm',
    p ? 'Edit person' : extra ? 'Someone on invites and notes only' : 'New stakeholder',
    `<div class="row"><label class="field">Name<input name="name" value="${esc(p?.name ?? '')}" required></label><label class="field">Title<input name="title" value="${esc(p?.title ?? '')}"></label></div>
     <div class="row"><label class="field">Email<input type="email" name="email" value="${esc(p?.email ?? '')}"></label><label class="field">Side<select name="side"><option value="customer">Customer (emails go to them)</option><option value="partner" ${p?.side === 'partner' ? 'selected' : ''}>Partner (emails go to them when they are the main technical contact)</option><option value="internal" ${p?.side === 'internal' ? 'selected' : ''}>Internal (copied)</option></select></label></div>
     <label class="field">POV role<select name="povRole"><option value="">—</option>${(state.meta.povRoles ?? []).map((r) => `<option ${p?.povRole === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
     <label class="check"><input type="checkbox" name="notify" ${p?.notify !== false ? 'checked' : ''}> Include in POV emails</label>
     <label class="check"><input type="checkbox" name="invite" ${p?.invite !== false ? 'checked' : ''}> Invite to the POV meetings (calendar file)</label>
     <label class="check"><input type="checkbox" name="inDeck" ${inDeck ? 'checked' : ''}> Show in the slide deck and reports as a POV stakeholder</label>
     ${extra && !p ? '<p class="small muted" style="margin:0">For managers on either side who should get the invites and notes but are not part of the POV team. Their name stays out of the slide deck.</p>' : ''}`,
    (b) => api(`/opportunities/${oid()}/stakeholders${p ? `/${p.id}` : ''}`, { method: 'POST', body: b }),
  );
}

/** Admin: the order of the POV page's tabs, for everyone. Up and down per tab; saved for all; back to the default. */
function arrangeTabs(done) {
  const order = tabsInOrder().map(([k]) => k);
  const label = Object.fromEntries(TABS);
  const draw = () => {
    $('#dialog .tab-order').innerHTML = order.map((k, i) => `<li class="row" style="align-items:center;gap:6px;padding:4px 0"><span class="grow">${esc(label[k])}</span><button type="button" class="btn ghost small" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(label[k])} up">↑</button><button type="button" class="btn ghost small" data-down="${i}" ${i < order.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(label[k])} down">↓</button></li>`).join('');
  };
  openDialog(`<div class="dbody"><h2>Arrange the tabs</h2><p class="muted small" style="margin:0 0 8px">The order every POV page shows its tabs in, for everyone.</p>
    <ol class="tab-order" style="list-style:none;padding:0;margin:0"></ol>
    <div class="dialog-actions"><button type="button" class="btn ghost" data-reset>Default order</button><button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" data-save>Save for everyone</button></div></div>`);
  draw();
  const dlg = $('#dialog');
  const onClick = async (e) => {
    const up = e.target.closest('[data-up]');
    const down = e.target.closest('[data-down]');
    if (up || down) {
      const i = Number(up ? up.dataset.up : down.dataset.down);
      const j = up ? i - 1 : i + 1;
      [order[i], order[j]] = [order[j], order[i]];
      draw();
      return;
    }
    if (e.target.closest('[data-close]')) {
      dlg.removeEventListener('click', onClick);
      closeDialog();
      return;
    }
    const reset = e.target.closest('[data-reset]');
    if (reset || e.target.closest('[data-save]')) {
      const r = await attempt(() => api('/settings/opp-tabs', { method: 'PUT', body: { order: reset ? [] : order } }));
      if (!r) return;
      state.meta.oppTabs = r.order;
      dlg.removeEventListener('click', onClick);
      closeDialog();
      toast(reset ? 'Tabs back in their default order' : 'Tab order saved for everyone');
      done();
    }
  };
  dlg.addEventListener('click', onClick);
}
