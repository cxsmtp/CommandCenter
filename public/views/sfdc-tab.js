// SFDC data, a POV's tab: what the Salesforce reports say about it (the POV task and MEDDIC), each MEDDIC field judged
// (filled with real detail, or not), what needs attention, and the MEDDIC gate: whether the customer's users are
// disabled in the POV tenant, and the SE's override (a reason and the date, at most 3 days ahead).
import { esc, api, toast, attempt, when, day, ask, acvText } from '../core.js';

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

  function gatePanel() {
    const g = d.gate;
    const [cls, label] = STATE[g.state] ?? ['muted', g.state];
    const ov = g.override;
    const canAsk = d.canOverride && ['block', 'stale', 'override'].includes(g.state);
    return `<section class="panel sf-gate sf-gate-${esc(g.state)}"><div class="head"><h3>MEDDIC gate</h3><span class="${cls}"><b>${esc(label)}</b></span></div><div class="body">
      <p style="margin:0 0 8px">${esc(g.why)}</p>
      ${g.disabled ? `<p class="small" style="margin:0 0 6px"><b>${g.disabled}</b> customer user${g.disabled === 1 ? '' : 's'} disabled by Kendra${g.since ? ` since ${esc(when(g.since))}` : ''}${g.disabledUsers.length ? `: ${esc(g.disabledUsers.join(', '))}` : ''}. Checkmarx people (@checkmarx.com) and the API key’s own user are never disabled.</p>` : ''}
      ${g.error ? `<p class="small bad-t" style="margin:0 0 6px">${esc(g.error)}</p>` : ''}
      ${ov ? `<p class="small" style="margin:0 0 6px">Override by <b>${esc(ov.byName)}</b> until <b>${esc(day(ov.until))}</b>: “${esc(ov.reason)}”. If MEDDIC is still not acceptable after that day, the users are disabled again.</p>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap">
        ${canAsk && !ov ? '<button class="btn primary" data-act="override">Keep the tenant open…</button>' : ''}
        ${canAsk && ov ? '<button class="btn" data-act="override">Change the override…</button><button class="btn ghost" data-act="clear">Remove the override</button>' : ''}
        ${d.canOverride && g.applies ? '<button class="btn ghost" data-act="check">Check now</button>' : ''}
        ${d.links.meddic ? `<a class="btn ghost" href="${esc(d.links.meddic)}" target="_blank" rel="noopener">Open the MEDDIC report ↗</a>` : ''}
        ${d.links.pov ? `<a class="btn ghost" href="${esc(d.links.pov)}" target="_blank" rel="noopener">Open the POV report ↗</a>` : ''}
      </div>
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
      box.innerHTML = `${gatePanel()}<section class="panel"><div class="body"><p style="margin:0">Nothing from Salesforce yet for this POV.</p><p class="small muted">An Admin brings the POV report and the MEDDIC report in (Get Salesforce data): they are matched to this POV by its Opportunity ID${d.sfId ? ` <code>${esc(d.sfId)}</code>` : ' (add the Salesforce link first)'}.</p></div></section>`;
      wire();
      return;
    }
    const flags = d.flags.filter((f) => f.key !== 'meddic');
    const rows = POV_FIELDS.map(([label, get]) => [label, get(s)]).filter(([l, v]) => !TOOL_LABELS.includes(l) && v !== undefined && v !== null && v !== '');
    // The toolchain always shows, and says why a field is blank: empty on the POV task, or never read.
    const povRead = s.subject !== undefined || s.taskStatus !== undefined || s.startDate !== undefined;
    for (const [key, label] of TOOLS) {
      const v = s[key];
      if (v) rows.push([label, v]);
      else if (key === 'dashboard') rows.push([label, { optional: true, why: 'Optional: not filled in Salesforce' }]);
      else rows.push([label, { why: key in s ? 'Empty in Salesforce: fill it on the POV task' : povRead ? 'Not in the POV report: add the column to the report' : 'Not read: the POV report has had no row for this opportunity (see Get Salesforce data)' }]);
    }
    box.innerHTML = `${gatePanel()}
      ${WHERE.map(([where, title, linkText, url]) => wherePanel(where, title, linkText, url, flags)).join('')}
      ${meddicPanel()}
      ${s.techStatus !== undefined ? `<section class="panel"><div class="head"><h3>Technical status and next steps</h3><span class="small muted">mandatory in Salesforce</span></div><div class="body">${s.techStatus ? `<p style="margin:0">${para(s.techStatus)}</p>` : '<p class="bad-t" style="margin:0">Empty</p>'}</div></section>` : ''}
      <section class="panel"><div class="head"><h3>From Salesforce</h3><span class="small muted">brought in ${esc(when(s.importedAt))}${s.file ? ` · ${esc(s.file)}` : ''}${d.taskUrl ? ` · <a href="${esc(d.taskUrl)}" target="_blank" rel="noopener">Open the POV task in Salesforce</a>` : ' · <span title="Add the Classic URL column (the POC task’s address) to the POV report">no task link yet</span>'}</span></div>
        <div class="table-wrap"><table><thead><tr><th>Field</th><th>In Salesforce</th></tr></thead><tbody>${rows.map(([l, v]) => `<tr><td>${esc(l)}</td><td>${v?.why ? `<span class="${v.optional ? 'muted' : 'warn-t'}">${esc(v.why)}</span>` : para(v)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small muted" style="margin:8px 12px">Salesforce fills the POV’s dates, closing quarter and ACV (new business + upsell), and the toolchain while the POV has none. Everything it changes is in the POV’s history.</p>
      </section>`;
    wire();
  }

  function wire() {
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
      const reason = await ask(`Keep the customer’s users enabled until MEDDIC is in Salesforce. Say what is missing, who fills it in, and pick the day (at most ${d.overrideDays} days ahead).`, { title: 'Keep the tenant open', ok: 'Next', input: '', type: 'textarea', placeholder: 'e.g. CISO and Economic Buyer meet us on Tuesday; the AE adds them to Salesforce that day.' });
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
