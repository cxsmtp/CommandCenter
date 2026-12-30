// SFDC data, a POV's tab: what the Salesforce reports say about it (the POV task and MEDDIC), each MEDDIC field judged
// (filled with real detail, or not), what needs attention, and the MEDDIC gate: whether the customer's users are
// disabled in the POV tenant, and the SE's override (a reason and the date, at most 3 days ahead).
import { commentsRead } from './late-pov.js';
import { troubleBox, troubleButton, wireTrouble } from './troubleshoot.js';
import { esc, api, toast, attempt, when, day, ask, acvText } from '../core.js';
import { ideas } from '../suggest.js';

export function sfdcTab() {
  return '<div id="sfdcTab"><section class="panel"><div class="body"><p class="muted" style="margin:0">Reading the Salesforce data…</p></div></section></div>';
}

const STATE = {
  block: ['bad-t', 'Customer users disabled'],
  override: ['warn-t', 'Kept open by the SE'],
  stale: ['warn-t', 'Waiting for a fresh import'],
  ok: ['ok-t', 'MEDDIC acceptable'],
  off: ['muted', 'Gate off'],
  closed: ['muted', 'POV closed'],
  held: ['muted', 'Trial over'],
  'no-tenant': ['muted', 'No tenant yet'],
  unknown: ['muted', 'MEDDIC not read'],
};
const POV_FIELDS = [
  ['Opportunity', (s) => s.name],
  ['Account', (s) => s.account],
  ['Opportunity stage', (s) => s.stage],
  ['Opportunity type', (s) => (s.type === '' ? 'New business (empty)' : s.type)],
  ['Account manager', (s) => s.owner],
  ['SE (assigned to)', (s) => s.se],
  ['Closed quarter', (s) => s.closeQuarter],
  ['POC task (the POV)', (s) => [s.subject, s.taskStatus].filter(Boolean).join(' · ') + (/partner/i.test(s.subject ?? '') ? ' · Partner POV' : '') + (s.povTasks > 1 ? ` (${s.povTasks} POC tasks; the latest started is used)` : '')],
  ['Demo task', (s) => (s.demoTask ? `${s.demoTask.subject} · ${s.demoTask.status || '—'}` : 'demoTask' in s ? 'None in Salesforce' : '')],
  ['RFP / RFI task', (s) => (s.rfpTask ? `${s.rfpTask.subject} · ${s.rfpTask.status || '—'}` : '')],
  ['POV dates', (s) => (s.startDate || s.endDate ? `${s.startDate ? day(s.startDate) : '—'} → ${s.endDate ? day(s.endDate) : '—'}` : '')],
  ['Primary solution', (s) => s.primarySolution],
  ['Secondary solution', (s) => s.secondarySolution],
  ['ACV new business', (s) => money(s.acvNew)],
  ['ACV upsell', (s) => money(s.acvUpsell)],
  ['ACV renewal', (s) => money(s.acvRenewal)],
  ['Close date', (s) => (s.closeDate ? day(s.closeDate) : '')],
  ['Next step', (s) => s.nextStep],
  ['Source repository', (s) => s.scm],
  ['IDE', (s) => s.ide],
  ['Bug tracking', (s) => s.bugTracking],
  ['Dashboard', (s) => s.dashboard],
  ['Build management', (s) => s.build],
  ['Development languages', (s) => s.languages],
  ['Success criteria met', (s) => s.successMet],
];
const TOOLS = [['scm', 'Source repository'], ['ide', 'IDE'], ['bugTracking', 'Bug tracking'], ['dashboard', 'Dashboard'], ['build', 'Build management'], ['languages', 'Development languages']];
const TOOL_LABELS = TOOLS.map(([, l]) => l);
const money = (n) => (Number.isFinite(n) ? acvText(n) || '$0' : '');
const para = (v) => esc(String(v ?? '')).replace(/\n/g, '<br>');

export async function mountSfdc(box, oppId) {
  if (!box) return;
  const base = `/opportunities/${encodeURIComponent(oppId)}/sfdc`;
  let d;
  async function load() {
    try {
      d = await api(base);
      draw();
    } catch (e) {
      box.innerHTML = `<section class="panel"><div class="body"><p class="bad-t">${esc(e.message)}</p></div></section>`;
    }
  }

  // Who the main technical contact is: the SE with the customer, or a partner. Kendra shows what points at a partner
  // (people in the tenant who do not look like the customer's, a partner in the opportunity's name); only the answer counts.
  let picking = false;
  const trouble = {};
  function contactPanel() {
    const c = d.contact;
    if (!c) return '';
    const dis = c.canAnswer ? '' : ' disabled';
    const partner = c.partner || c.people.find((p) => p.is === 'partner')?.name || c.name?.name || '';
    const theirs = c.person ?? c.people.find((p) => p.is === 'partner')?.people[0] ?? null;
    const lead = picking ? 'partner' : c.lead;
    const WHO = [['customer', 'The customer'], ['partner', 'A partner'], ['other', 'Someone else']];
    const state = c.lead === 'partner' ? `<b>${esc(c.partner || 'A partner')}</b>` : c.lead === 'direct' ? '<b>The SE, with the customer</b>' : c.ask ? '<span class="warn-t"><b>Please confirm</b></span>' : '<span class="muted">Not said: the SE, with the customer</span>';
    return `<section class="panel sf-contact"><div class="head"><h3>Main technical contact</h3><span>${state}</span></div><div class="body">
      ${c.people.length ? `<p class="small" style="margin:0 0 8px">These people have access to the tenant, and their address does not say they are ${esc(c.customer)}’s. Who are they?</p>
      <div class="table-wrap"><table><thead><tr><th>Address</th><th>People</th><th>Why Kendra asks</th><th>Who they are</th></tr></thead><tbody>
      ${c.people.map((p) => `<tr><td><b>${esc(p.key)}</b></td><td class="small">${p.people.map((x) => `${esc(x.name || x.email)}${x.lastActiveAt ? ` <span class="muted">active ${esc(when(x.lastActiveAt))}</span>` : ' <span class="muted">not active yet</span>'}`).join('<br>')}${p.n > p.people.length ? `<br><span class="muted">and ${p.n - p.people.length} more</span>` : ''}</td><td class="small${p.likely ? '' : ' muted'}">${esc(p.why)}</td>
        <td data-v="${esc(WHO.find(([k]) => k === p.is)?.[1] ?? 'Not said yet')}"><div class="status-pick" role="group" aria-label="Who ${esc(p.key)} is">${WHO.map(([k, l]) => `<button type="button" data-who="${esc(p.key)}" data-is="${k}" aria-pressed="${p.is === k}"${dis}>${l}</button>`).join('')}</div></td></tr>`).join('')}
      </tbody></table></div>` : ''}
      ${c.name ? `<p class="small" style="margin:8px 0 0">${esc(c.name.text)}.</p>` : ''}
      <p style="margin:12px 0 6px"><b>Who is the main technical contact on this POV?</b></p>
      <div class="status-pick" role="group" aria-label="Main technical contact"><button type="button" data-lead="direct" aria-pressed="${lead === 'direct'}"${dis}>The SE, directly with the customer</button><button type="button" data-lead="partner" aria-pressed="${lead === 'partner'}"${dis}>The partner</button></div>
      ${lead === 'partner' && c.canAnswer ? `<form id="sfContact" class="stack" style="gap:8px;margin-top:10px;max-width:640px"><label class="field">Partner<input name="partner" maxlength="120" value="${esc(partner)}" placeholder="The partner’s company"></label>
        <div class="row"><label class="field">Your contact there <span class="muted">(optional)</span><input name="name" maxlength="120" value="${esc(theirs?.name ?? '')}"></label><label class="field">Their email<input name="email" type="email" value="${esc(theirs?.email ?? '')}"></label></div>
        <div class="row" style="gap:8px"><button class="btn ${c.lead === 'partner' ? '' : 'primary'}">${c.lead === 'partner' ? 'Save' : 'Follow up with the partner'}</button>${picking ? '<button type="button" class="btn ghost" data-lead-cancel>Cancel</button>' : ''}</div></form>` : ''}
      <p class="small muted" style="margin:8px 0 0">${c.lead === 'partner' ? 'Meetings, follow-up emails and to-dos on this POV are with the partner.' : '👉 Meetings, emails and to-dos go to whoever you pick.'}</p>
    </div></section>`;
  }

  function gatePanel() {
    const g = d.gate;
    const [cls, label] = STATE[g.state] ?? ['muted', g.state];
    const ov = g.override;
    const canAsk = d.canOverride && ['block', 'stale', 'override'].includes(g.state);
    return `<section class="panel sf-gate sf-gate-${esc(g.state)}"><div class="head"><h3>${d.cancelled ? 'Tenant users: POV task cancelled' : 'MEDDIC gate'}</h3><span class="${cls}"><b>${esc(label)}</b></span></div><div class="body">
      <p style="margin:0 0 8px">${esc(g.why)}</p>
      ${g.disabled ? `<p class="small" style="margin:0 0 6px"><b>${g.disabled}</b> customer user${g.disabled === 1 ? '' : 's'} disabled by Kendra${g.since ? ` since ${esc(when(g.since))}` : ''}${g.disabledUsers.length ? `: ${esc(g.disabledUsers.join(', '))}` : ''}. Checkmarx people (@checkmarx.com) and the API key’s own user are never disabled.</p>` : ''}
      ${g.error ? `<p class="small bad-t" style="margin:0 0 6px">${esc(g.error)}</p>` : ''}
      ${ov ? `<p class="small" style="margin:0 0 6px">Override by <b>${esc(ov.byName)}</b> until <b>${esc(day(ov.until))}</b>: “${esc(ov.reason)}”. If ${d.cancelled ? 'the POV task is still cancelled' : 'MEDDIC is still not acceptable'} after that day, the users are disabled again.</p>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap">
        ${canAsk && !ov ? '<button class="btn primary" data-act="override">Keep the tenant open…</button>' : ''}
        ${canAsk && ov ? '<button class="btn" data-act="override">Change the override…</button><button class="btn ghost" data-act="clear">Remove the override</button>' : ''}
        ${d.canOverride && (g.applies || d.cancelled) ? '<button class="btn ghost" data-act="check">Check now</button>' : ''}
        ${d.links.meddic ? `<a class="btn ghost" href="${esc(d.links.meddic)}" target="_blank" rel="noopener">Open the MEDDIC report ↗</a>` : ''}
        ${d.links.pov ? `<a class="btn ghost" href="${esc(d.links.pov)}" target="_blank" rel="noopener">Open the POV report ↗</a>` : ''}
        ${d.canTrouble ? troubleButton() : ''}
      </div>
      ${d.canTrouble ? troubleBox(trouble) : ''}
      ${g.lastCheck ? `<p class="small muted" style="margin:8px 0 0">Checked ${esc(when(g.lastCheck))}; every 5 minutes and after each Salesforce import.</p>` : ''}
      ${g.history.length ? `<details style="margin-top:8px"><summary class="small">What the gate did (${g.history.length})</summary><ul class="small">${g.history.map((h) => `<li>${esc(when(h.at))} · ${esc(h.what)} <span class="muted">(${esc(h.by)})</span></li>`).join('')}</ul></details>` : ''}
    </div></section>`;
  }

  // What to write in a field that does not count yet: Kendra's draft from what is there and what it knows (copy it,
  // check it, paste it in Salesforce), and talking points to ask the customer.
  function tipHtml(f) {
    const t = d.meddicTips?.[f.key];
    const head = `<span class="bad-t small">${esc(f.why)}</span>`;
    if (!t) return head;
    return `${head}${t.text ? `<div class="sf-tip"><div style="white-space:pre-wrap">${esc(t.text)}</div><div class="small muted">From ${esc(t.from)} · <button type="button" class="linkish" data-tipcopy="${esc(f.key)}">Copy</button></div></div>` : ''}${t.points?.length ? `<div class="small" style="margin-top:4px"><b>Talking points</b><ul style="margin:2px 0 0;padding-left:18px">${t.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}`;
  }

  function meddicPanel() {
    const md = d.meddic;
    return `<section class="panel"><div class="head"><h3>MEDDIC</h3><span class="${md.complete ? 'ok-t' : md.known ? 'bad-t' : 'muted'}">${md.known ? `<b>${md.filled} of ${md.total}</b> acceptable · read ${esc(when(md.at))}` : 'Not read from Salesforce yet'}</span></div>
      <div class="table-wrap"><table class="sf-meddic"><thead><tr><th>Field</th><th>In Salesforce</th><th>What to write</th></tr></thead><tbody>
      ${md.fields.map((f) => `<tr class="${f.ok ? '' : 'sf-bad'}"><td><b>${esc(f.label)}</b></td><td>${f.key === 'demos' ? (f.value ? 'Ticked' : 'Not ticked') : f.value ? para(f.value) : '<span class="muted">empty</span>'}</td><td data-v="${f.ok ? 'Acceptable' : 'Not acceptable'}">${f.ok ? '<span class="ok-t">✓ Acceptable</span>' : tipHtml(f)}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }

  // What needs doing in Salesforce, one panel per record: everything to put right on the opportunity together, and
  // everything on the POV task together (what is missing, and what Kendra has ready to copy).
  const WHERE_OF = () => [
    ['opportunity', 'Update on the opportunity', 'Open the opportunity in Salesforce', d.oppUrl],
    ['task', 'Update on the POV task', 'Open the POV task in Salesforce', d.taskUrl],
    ['other', 'Also needs attention', '', ''],
  ];
  let WHERE = [];
  function wherePanel(where, title, linkText, url, flags) {
    const fl = flags.filter((f) => (f.where ?? 'other') === where);
    const ups = (d.updates ?? []).map((u, i) => [u, i]).filter(([u]) => (u.where ?? 'other') === where);
    if (!fl.length && !ups.length) return '';
    return `<section class="panel"><div class="head"><h3>${esc(title)}</h3>${url ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">${esc(linkText)}</a>` : ''}</div><div class="body">
      ${fl.length ? `<ul class="sf-flags">${fl.map((f) => `<li class="${f.level === 'bad' ? 'bad-t' : 'warn-t'}">${esc(f.text)}</li>`).join('')}</ul>` : ''}
      ${ups.length ? `<p class="small muted" style="margin:8px 0">Kendra knows more than Salesforce here: copy each value in; the next read checks it.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Salesforce field</th><th>Salesforce says</th><th>Put</th><th>Why</th><th></th></tr></thead><tbody>
      ${ups.map(([u, i]) => `<tr><td><b>${esc(u.field)}</b></td><td class="small" style="white-space:pre-wrap">${esc(u.salesforce || '—')}</td><td class="small" style="white-space:pre-wrap">${esc(u.kendra)}</td><td class="small muted">${esc(u.why)}</td><td><button class="btn" data-copy="${i}">Copy</button></td></tr>`).join('')}
      </tbody></table></div>` : ''}</div></section>`;
  }

  function draw() {
    WHERE = WHERE_OF();
    const s = d.sf;
    if (!s) {
      box.innerHTML = `${d.contact?.ask ? contactPanel() : ''}${gatePanel()}${d.contact?.ask ? '' : contactPanel()}<section class="panel"><div class="body"><p style="margin:0">☁️ Nothing from Salesforce yet</p><p class="small muted">${d.sfId ? `It comes with the next Salesforce read (<code>${esc(d.sfId)}</code>).` : '🔗 Add the Salesforce link first.'}</p></div></section>`;
      wire();
      return;
    }
    const flags = d.flags.filter((f) => f.key !== 'meddic');
    const rows = POV_FIELDS.map(([label, get]) => [label, get(s)]).filter(([l, v]) => !TOOL_LABELS.includes(l) && v !== undefined && v !== null && v !== '');
    // The toolchain always shows, and says why a field is blank: empty on the POV task, or never read.
    const povRead = s.subject !== undefined || s.taskStatus !== undefined || s.startDate !== undefined;
    for (const [key, label] of TOOLS) {
      const v = d.tools?.[key] ?? s[key];
      if (v === 'N/A') rows.push([label, { optional: true, why: 'N/A · not shared by the customer, or none used' }]);
      else if (v) rows.push([label, v]);
      else if (key === 'dashboard') rows.push([label, { optional: true, why: 'Optional: not filled in Salesforce' }]);
      else rows.push([label, { why: key in s ? 'Empty in Salesforce: fill it, or its “Other” field' : povRead ? 'Not in the POV report: add the column to the report' : 'Not read: the POV report has had no row for this opportunity (see Get Salesforce data)' }]);
    }
    // Whatever else the reports bring: by its own name, as Salesforce has it.
    for (const [label, x] of Object.entries(s.extra ?? {}).sort(([a], [b]) => a.localeCompare(b))) rows.push([label, x.v || { optional: true, why: 'Empty in Salesforce' }]);
    box.innerHTML = `${d.contact?.ask ? contactPanel() : ''}${gatePanel()}${d.contact?.ask ? '' : contactPanel()}
      ${WHERE.map(([where, title, linkText, url]) => wherePanel(where, title, linkText, url, flags)).join('')}
      ${meddicPanel()}
      ${s.techStatus !== undefined ? `<section class="panel"><div class="head"><h3>Technical status and next steps</h3><span class="small muted">mandatory in Salesforce</span></div><div class="body">${s.techStatus ? `<p style="margin:0">${para(s.techStatus)}</p>` : '<p class="bad-t" style="margin:0">Empty</p>'}</div></section>` : ''}
      ${s.taskComments !== undefined ? `<section class="panel"><div class="head"><h3>What the SE wrote on the POV task</h3><span class="small muted">Comments in Salesforce</span></div><div class="body">${s.taskComments ? `<p style="margin:0 0 8px">${para(s.taskComments)}</p>${commentsRead(d.comments)}` : '<p class="muted" style="margin:0">Nothing written</p>'}</div></section>` : ''}
      <section class="panel"><div class="head"><h3>From Salesforce</h3><span class="small muted">brought in ${esc(when(s.importedAt))}${s.file ? ` · ${esc(s.file)}` : ''}${d.taskUrl ? ` · <a href="${esc(d.taskUrl)}" target="_blank" rel="noopener">Open the POV task in Salesforce</a>` : ' · <span title="Add the Classic URL column (the POC task’s address) to the POV report">no task link yet</span>'}</span></div>
        <div class="table-wrap"><table><thead><tr><th>Field</th><th>In Salesforce</th></tr></thead><tbody>${rows.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${v?.why ? `<span class="${v.optional ? 'muted' : 'warn-t'}">${esc(v.why)}</span>` : para(v)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small muted" style="margin:8px 12px">Salesforce fills the POV’s dates, closing quarter and ACV (new business + upsell), and the toolchain while the POV has none. Everything it changes is in the POV’s history.</p>
      </section>`;
    wire();
  }

  function wire() {
    wireTrouble(box, `/opportunities/${encodeURIComponent(oppId)}`, trouble);
    const say = (path, body, done) => attempt(async () => {
      d = await api(`${base}/${path}`, { method: 'POST', body });
      picking = false;
      draw();
      if (done) toast(done);
    });
    box.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => say('who', { key: b.dataset.who, is: b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.is })));
    box.querySelectorAll('[data-lead]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.lead === 'direct') return d.contact.lead === 'direct' ? null : say('contact', { lead: 'direct' }, 'Saved: you follow up with the customer directly');
      if (d.contact.lead === 'partner') return null;
      picking = true;
      draw();
      return box.querySelector('#sfContact input')?.focus();
    }));
    box.querySelector('[data-lead-cancel]')?.addEventListener('click', () => {
      picking = false;
      draw();
    });
    box.querySelector('#sfContact')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = (n) => e.target.querySelector(`[name="${n}"]`).value.trim();
      say('contact', { lead: 'partner', partner: v('partner'), contact: { name: v('name'), email: v('email') } }, 'Saved: follow-ups are with the partner');
    });
    box.querySelectorAll('[data-tipcopy]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(d.meddicTips[b.dataset.tipcopy].text);
        toast('Copied: check it, then paste it in Salesforce');
      } catch {
        toast('Copy did not work: select the text and copy it');
      }
    }));
    box.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      const u = d.updates[Number(b.dataset.copy)];
      try {
        await navigator.clipboard.writeText(u.kendra);
        toast(`Copied: paste it into ${u.field} in Salesforce`);
      } catch {
        toast('Copy did not work: select the text and copy it');
      }
    }));
    box.querySelector('[data-act="check"]')?.addEventListener('click', () => attempt(async () => {
      d = await api(`${base}/check`, { method: 'POST', body: {} });
      draw();
    }));
    box.querySelector('[data-act="clear"]')?.addEventListener('click', async () => {
      if (!(await ask('Remove the override? If MEDDIC is not acceptable, the customer’s users are disabled again at once.', { ok: 'Remove it', danger: true }))) return;
      attempt(async () => {
        d = await api(`${base}/override`, { method: 'DELETE' });
        draw();
      });
    });
    box.querySelector('[data-act="override"]')?.addEventListener('click', async () => {
      const latest = new Date(Date.now() + d.overrideDays * 86_400_000).toISOString().slice(0, 10);
      const today = new Date().toISOString().slice(0, 10);
      const reason = await ask(`What is missing, and who fills it in?`, { title: 'Keep the tenant open', ok: 'Next', input: '', type: 'textarea', suggest: ideas([{ i: '👤', t: 'The account manager adds the missing people to Salesforce this week' }, { i: '📅', t: 'We meet the economic buyer this week' }], 'answer') });
      if (!reason) return;
      const until = await ask(`By which day will MEDDIC be acceptable? (${today} to ${latest})`, { title: 'Keep the tenant open', ok: 'Keep it open', input: latest, type: 'date', min: today, max: latest });
      if (!until) return;
      attempt(async () => {
        d = await api(`${base}/override`, { method: 'POST', body: { reason, until } });
        draw();
        toast(`The tenant stays open until ${until}.`);
      });
    });
  }
  await load();
}
