// Settings → Salesforce & MEDDIC: bring the Salesforce reports in (the POV report and the MEDDIC report, one link per
// POV, opened in your own signed-in browser), and the MEDDIC gate: on for every POV (Admins) or your team (managers),
// with each POV's state. The SFDC data tab of each POV shows the detail and takes the SE's override.
import { esc, api, attempt, toast, when, ask } from '../core.js';

const STATE = {
  block: ['bad', 'Users disabled'],
  override: ['warn', 'Kept open (override)'],
  stale: ['warn', 'Old read: waiting'],
  ok: ['ok', 'Acceptable'],
  off: ['', 'Gate off'],
  closed: ['', 'Closed'],
  'no-tenant': ['', 'No tenant'],
  unknown: ['', 'Not read'],
};

export async function meddicPage(body) {
  let d;
  try {
    d = await api('/meddic-gate');
  } catch (e) {
    body.innerHTML = `<section class="panel"><div class="body"><p style="margin:0">${esc(e.message)}</p></div></section>`;
    return;
  }
  const links = (kind) => (d.batches?.[kind] ?? []).map((b) => b.url);
  const downloads = () => ['pov', 'meddic'].flatMap((k) => (d.batches?.[k] ?? []).map((b) => b.download).filter(Boolean));
  const many = (kind) => {
    const b = d.batches?.[kind] ?? [];
    return b.length ? `${b.length} link${b.length === 1 ? '' : 's'} for ${d.batches.povs} POVs` : 'not set';
  };
  body.innerHTML = `
    <section class="panel"><div class="head"><h3>1 · Bring Salesforce in</h3></div><div class="body stack" style="gap:10px">
      <p class="small" style="margin:0"><b>Sign in to Salesforce first</b> (Okta), in this browser. <b>Download all from Salesforce</b> fetches both reports for <b>all the POVs at once</b> as files, with no Export step (their Opportunity IDs together in each report’s filter; a few files only when there are many POVs). Then drop all the downloaded files here together. If a download shows a Salesforce page in place of a file, use the Open buttons and press <b>Export</b> → <b>Details only</b> there. Kendra matches each row to its POV by the Opportunity ID (the MEDDIC report by the opportunity name).${d.batches?.missing ? ` <span class="warn-t">${d.batches.missing} POV${d.batches.missing === 1 ? ' has' : 's have'} no Salesforce link yet, so ${d.batches.missing === 1 ? 'it is' : 'they are'} left out.</span>` : ''}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="btn primary" data-download ${downloads().length ? '' : 'disabled'}>Download all from Salesforce (${downloads().length} file${downloads().length === 1 ? '' : 's'})</button>
        <button class="btn" data-open="pov" ${links('pov').length ? '' : 'disabled'}>Open the POV report (${many('pov')})</button>
        <button class="btn" data-open="meddic" ${links('meddic').length ? '' : 'disabled'}>Open the MEDDIC report (${many('meddic')})</button>
      </div>
      <label class="drop sf-drop" style="display:block;border:2px dashed var(--line);border-radius:10px;padding:18px;text-align:center;cursor:pointer">
        <input type="file" id="sfFiles" multiple accept=".xlsx,.xls,.csv" hidden>
        <b>Drop the exported reports here</b> <span class="muted small">or click to choose (.xlsx, .xls, .csv; several at once)</span>
      </label>
      <div id="sfResult" class="small"></div>
      ${d.isAdmin ? `<details ${d.reports.pov.url && d.reports.meddic.url ? '' : 'open'}><summary class="small"><b>The two Salesforce reports</b> (Admins)</summary>
        <form id="repForm" class="stack" style="gap:8px;margin-top:8px;max-width:820px">
          <p class="small muted" style="margin:0">The report’s link as Salesforce shows it (…/lightning/r/Report/…/view), and which filter holds the Opportunity ID: <code>fv0</code> is the first filter you added, <code>fv1</code> the second.</p>
          <div class="row" style="gap:8px"><label class="field" style="flex:1">POV report<input name="povUrl" value="${esc(d.reports.pov.url)}" placeholder="https://….lightning.force.com/lightning/r/Report/…/view"></label><label class="field" style="width:90px">Filter<input name="povParam" value="${esc(d.reports.pov.param)}"></label></div>
          <div class="row" style="gap:8px"><label class="field" style="flex:1">MEDDIC report<input name="meddicUrl" value="${esc(d.reports.meddic.url)}" placeholder="https://….lightning.force.com/lightning/r/Report/…/view"></label><label class="field" style="width:90px">Filter<input name="meddicParam" value="${esc(d.reports.meddic.param)}"></label></div>
          <label class="field" style="max-width:360px">Longest filter value Salesforce takes (characters)<input name="batch" type="number" min="19" max="4000" value="${esc(d.reports.batch ?? 250)}"><span class="small muted">Each Opportunity ID takes 19 (18 and a comma): 250 puts 13 POVs in a link. If Salesforce takes more, raise it for fewer links.</span></label>
          <div><button class="btn primary">Save the report links</button></div>
        </form></details>` : ''}
    </div></section>

    <section class="panel"><div class="head"><h3>2 · The MEDDIC gate</h3></div><div class="body stack" style="gap:10px">
      <p class="small" style="margin:0">While MEDDIC is not acceptable in Salesforce (all 10 fields, each with real detail), the customer’s users in the POV tenant are <b>disabled</b> with the POV’s API key: from the start, until the MEDDIC report shows it acceptable. Checkmarx people (@checkmarx.com) and the API key’s own user are never disabled. The SE can keep the tenant open for up to 3 days with a reason (the POV’s SFDC data tab); after that day, the users are disabled again. Kendra checks every 5 minutes and after each import; a MEDDIC read older than 24 hours disables nobody new. Exactly the users Kendra disabled are enabled again.</p>
      ${d.isAdmin ? `<label class="check"><input type="checkbox" id="gAll" ${d.all ? 'checked' : ''}> <b>On for every POV</b></label>` : ''}
      ${d.hasTeam ? `<label class="check"><input type="checkbox" id="gTeam" ${d.team ? 'checked' : ''}> <b>On for my team’s POVs</b>${d.all ? ' <span class="muted small">(an Admin has it on for every POV)</span>' : ''}</label>` : ''}
    </div></section>

    <section class="panel"><div class="head"><h3>POVs</h3><span class="small muted">${d.povs.length} open</span></div>
      <div class="table-wrap"><table id="gateTable"><thead><tr><th>Customer</th><th>SE</th><th>Stage</th><th>MEDDIC</th><th>Gate</th><th>Users disabled</th><th>Reports</th></tr></thead><tbody>
      ${d.povs.map((p) => {
        const [cls, label] = STATE[p.state] ?? ['', p.state];
        return `<tr><td><a href="#/opp/${esc(p.id)}/sfdc">${esc(p.customer)}</a></td><td>${esc(p.owner)}</td><td>${esc(p.stage)}</td>
          <td data-sort="${p.meddic.known ? p.meddic.filled : -1}">${p.meddic.known ? `${p.meddic.filled}/${p.meddic.total}<div class="small muted">${esc(when(p.meddic.at))}</div>` : '<span class="muted">not read</span>'}</td>
          <td data-v="${esc(label)}"><span class="badge ${cls}" title="${esc(p.why)}">${esc(label)}</span>${p.override ? `<div class="small muted">until ${esc(p.override.until)}</div>` : ''}</td>
          <td data-sort="${p.disabled}">${p.disabled || ''}</td>
          <td>${p.links.pov ? `<a href="${esc(p.links.pov)}" target="_blank" rel="noopener">POV ↗</a>` : ''} ${p.links.meddic ? `<a href="${esc(p.links.meddic)}" target="_blank" rel="noopener">MEDDIC ↗</a>` : ''}${p.sfId ? '' : '<span class="muted small">no Opportunity ID</span>'}</td></tr>`;
      }).join('') || '<tr><td colspan="7" class="muted">No open POVs.</td></tr>'}
      </tbody></table></div></section>`;

  body.querySelector('[data-download]')?.addEventListener('click', async () => {
    const list = downloads();
    if (list.length > 1 && !(await ask(`Download ${list.length} report files from Salesforce (the POV and the MEDDIC report for all POVs)? Each opens a tab that downloads its file; if your browser blocks pop-ups, allow them for Kendra once. Then drop the files below.`, { ok: 'Download them' }))) return;
    for (const u of list) window.open(u, '_blank', 'noopener');
  });
  body.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', async () => {
    const list = links(b.dataset.open);
    if (list.length > 1 && !(await ask(`Open ${list.length} Salesforce report tabs, each for a group of POVs? If your browser blocks pop-ups, allow them for Kendra once.`, { ok: 'Open them' }))) return;
    for (const u of list) window.open(u, '_blank', 'noopener');
  }));
  const input = body.querySelector('#sfFiles');
  const drop = body.querySelector('.sf-drop');
  const send = async (files) => {
    const out = [];
    for (const f of files) {
      try {
        const res = await fetch('/api/salesforce/import', { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': encodeURIComponent(f.name), 'Content-Type': f.type || 'application/octet-stream' }, body: f });
        const r = await res.json();
        if (!res.ok) throw new Error(r.error || res.statusText);
        out.push(`<li><b>${esc(f.name)}</b>: ${r.rows} row${r.rows === 1 ? '' : 's'}, ${r.matched} matched to a POV${r.unmatched ? `, <span class="warn-t">${r.unmatched} not matched</span>` : ''}${(r.detail?.matched ?? []).flatMap((m) => m.changes.length ? [`<div class="muted">${esc(m.customer)}: ${esc(m.changes.slice(0, 6).join(' · '))}${m.changes.length > 6 ? ' …' : ''}</div>`] : []).join('')}</li>`);
      } catch (e) {
        out.push(`<li class="bad-t"><b>${esc(f.name)}</b>: ${esc(e.message)}</li>`);
      }
    }
    body.querySelector('#sfResult').innerHTML = `<ul style="margin:0;padding-left:18px">${out.join('')}</ul>`;
    toast('Salesforce brought in');
    setTimeout(() => meddicPage(body).then(() => body.querySelector('#sfResult') && (body.querySelector('#sfResult').innerHTML = `<ul style="margin:0;padding-left:18px">${out.join('')}</ul>`)), 1500);
  };
  input.addEventListener('change', () => input.files.length && send([...input.files]));
  drop.addEventListener('dragover', (e) => e.preventDefault());
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) send([...e.dataTransfer.files]);
  });
  body.querySelector('#repForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    attempt(async () => {
      await api('/meddic-gate', { method: 'PUT', body: { reports: { pov: { url: f.get('povUrl'), param: f.get('povParam') }, meddic: { url: f.get('meddicUrl'), param: f.get('meddicParam') }, batch: f.get('batch') } } });
      await meddicPage(body);
    }, 'Saved');
  });
  const toggle = (el, key) => el?.addEventListener('change', async () => {
    if (el.checked && !(await ask(`Turn the MEDDIC gate on ${key === 'all' ? 'for every POV' : 'for your team’s POVs'}? Customer users in POV tenants whose MEDDIC is not acceptable are disabled within minutes (the SE can keep a tenant open for up to 3 days).`, { ok: 'Turn it on', danger: true }))) {
      el.checked = false;
      return;
    }
    attempt(async () => {
      await api('/meddic-gate', { method: 'PUT', body: { [key]: el.checked } });
      await meddicPage(body);
    }, el.checked ? 'The MEDDIC gate is on' : 'The MEDDIC gate is off');
  });
  toggle(body.querySelector('#gAll'), 'all');
  toggle(body.querySelector('#gTeam'), 'team');
}
