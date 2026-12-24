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

let view = 'sf';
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
  const gateOn = d.all || d.team;
  const gated = d.povs.filter((p) => ['block', 'stale', 'override'].includes(p.state));
  if (!gateOn) view = 'sf';
  const mainHtml = `
    <section class="panel"><div class="head"><h3>1 · Bring Salesforce in</h3></div><div class="body stack" style="gap:10px">
      ${d.isAdmin ? `      <p class="small" style="margin:0"><b>Read everything from Salesforce</b> brings in the POV and the MEDDIC report for <b>all the POVs at once</b>, straight from Salesforce, with your own Salesforce sign-in. If you are not signed in, a Salesforce tab opens: sign in (Okta) and Kendra carries on by itself.${d.batches?.missing ? ` <span class="warn-t">${d.batches.missing} POV${d.batches.missing === 1 ? ' has' : 's have'} no Salesforce opportunity link, so ${d.batches.missing === 1 ? 'it is' : 'they are'} skipped; ${d.batches.missing === 1 ? 'its SE has' : 'their SEs have'} an urgent to-do to add it.</span>` : ''}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
        <button class="btn primary" data-read ${downloads().length ? '' : 'disabled'}>Read everything from Salesforce</button>
        <span class="small muted" id="sfLast">${d.lastRead ? `Last read ${esc(new Date(d.lastRead).toLocaleString())}` : ''}</span>
      </div>
      <div id="sfHelper"></div>
` : `<p class="small muted" style="margin:0">An Admin reads Salesforce for all POVs (Read everything from Salesforce). You can still bring in an exported report under Other ways.</p>`}
      <div id="sfResult" class="small"></div>
      <details><summary class="small muted">Other ways (no helper)</summary><div class="stack" style="gap:8px;margin-top:8px">
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn" data-download ${downloads().length ? '' : 'disabled'}>Download the files (${downloads().length})</button>
          <button class="btn" data-open="pov" ${links('pov').length ? '' : 'disabled'}>Open the POV report (${many('pov')})</button>
          <button class="btn" data-open="meddic" ${links('meddic').length ? '' : 'disabled'}>Open the MEDDIC report (${many('meddic')})</button>
        </div>
        <label class="drop sf-drop" style="display:block;border:2px dashed var(--line);border-radius:10px;padding:14px;text-align:center;cursor:pointer">
          <input type="file" id="sfFiles" multiple accept=".xlsx,.xls,.csv" hidden>
          <b>Drop exported reports here</b> <span class="muted small">or click to choose (.xlsx, .xls, .csv)</span>
        </label>
      </div></details>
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

`;
  const gatedHtml = `    <section class="panel"><div class="head"><h3>POVs held by the MEDDIC gate</h3><span class="small muted">${gated.length} of ${d.povs.length}</span></div><p class="small muted" style="margin:0;padding:0 16px 8px">The POVs whose MEDDIC is not acceptable: their customers’ users in the Checkmarx One tenant are disabled (or are kept open for a few days by the SE). Open one for what is missing.</p>
      <div class="table-wrap"><table id="gateTable"><thead><tr><th>Customer</th><th>SE</th><th>Stage</th><th>MEDDIC</th><th>Gate</th><th>Users disabled</th><th>Reports</th></tr></thead><tbody>
      ${gated.map((p) => {
        const [cls, label] = STATE[p.state] ?? ['', p.state];
        return `<tr><td><a href="#/opp/${esc(p.id)}/sfdc">${esc(p.customer)}</a></td><td>${esc(p.owner)}</td><td>${esc(p.stage)}</td>
          <td data-sort="${p.meddic.known ? p.meddic.filled : -1}">${p.meddic.known ? `${p.meddic.filled}/${p.meddic.total}<div class="small muted">${esc(when(p.meddic.at))}</div>` : '<span class="muted">not read</span>'}</td>
          <td data-v="${esc(label)}"><span class="badge ${cls}" title="${esc(p.why)}">${esc(label)}</span>${p.override ? `<div class="small muted">until ${esc(p.override.until)}</div>` : ''}</td>
          <td data-sort="${p.disabled}">${p.disabled || ''}</td>
          <td>${p.links.pov ? `<a href="${esc(p.links.pov)}" target="_blank" rel="noopener">POV ↗</a>` : ''} ${p.links.meddic ? `<a href="${esc(p.links.meddic)}" target="_blank" rel="noopener">MEDDIC ↗</a>` : ''}${p.sfId ? '' : '<span class="muted small">no Opportunity ID</span>'}</td></tr>`;
      }).join('') || '<tr><td colspan="7" class="muted">No POV is held: every POV the gate covers has MEDDIC acceptable.</td></tr>'}
      </tbody></table></div></section>`;
  body.innerHTML = `${gateOn ? `<div class="tabs" role="tablist" style="margin-bottom:12px"><button role="tab" data-view="sf" aria-selected="${view === 'sf'}">Salesforce &amp; the gate</button><button role="tab" data-view="gated" aria-selected="${view === 'gated'}">Gated POVs <span class="badge ${gated.length ? 'bad' : ''}">${gated.length}</span></button></div>` : ''}${view === 'gated' ? gatedHtml : mainHtml}`;
  body.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => ((view = b.dataset.view), meddicPage(body))));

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
  const helper = () => document.documentElement.dataset.kendraSfHelper;
  const installHtml = () => `<div class="panel" style="padding:12px;border:1px solid var(--line);border-radius:10px">
      <b>Add the Kendra Salesforce helper, once</b>
      <p class="small" style="margin:6px 0">A web page cannot read another site with your sign-in; this small helper for Chrome or Edge does it for Kendra. It reads only Salesforce report exports, and only for this Kendra.</p>
      <ol class="small" style="margin:0 0 8px;padding-left:18px">
        <li><a class="btn" href="/api/salesforce/helper.zip" download>Download the helper</a> and unzip it.</li>
        <li>Open <code>chrome://extensions</code> (Edge: <code>edge://extensions</code>) and turn on <b>Developer mode</b>.</li>
        <li><b>Load unpacked</b> → choose the <code>kendra-salesforce-helper</code> folder.</li>
        <li>Reload this page and press <b>Read everything from Salesforce</b>.</li>
      </ol>
      <span class="small muted">If your company blocks extensions, ask IT to allow this one, or use the other ways below.</span></div>`;
  const viaHelper = (urls, onMsg) => new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2);
    const on = (e) => {
      if (e.source !== window || e.data?.kendraSf !== 'reply' || e.data.id !== id) return;
      onMsg(e.data);
      if (e.data.done) {
        window.removeEventListener('message', on);
        resolve(e.data.done);
      }
    };
    window.addEventListener('message', on);
    window.postMessage({ kendraSf: 'fetch', id, urls }, window.location.origin);
  });
  body.querySelector('[data-read]')?.addEventListener('click', async (ev) => {
    const box = body.querySelector('#sfHelper');
    if (!helper()) {
      box.innerHTML = installHtml();
      return;
    }
    const btn = ev.currentTarget;
    btn.disabled = true;
    const plan = ['pov', 'meddic'].flatMap((k) => (d.batches?.[k] ?? []).filter((b) => b.download).map((b, i, all) => ({ url: b.download, name: `${k === 'pov' ? 'POV' : 'MEDDIC'} report${all.length > 1 ? ` ${i + 1}` : ''}.csv` })));
    box.innerHTML = '<span class="small muted">Reading Salesforce…</span>';
    const got = await viaHelper(plan.map((p) => p.url), (m) => {
      if (m.login) box.innerHTML = '<span class="small warn-t"><b>Sign in to Salesforce</b> in the tab that opened. Kendra carries on by itself once you are in (it waits up to 5 minutes).</span>';
      else if (m.login === false || m.progress) box.innerHTML = `<span class="small muted">Reading Salesforce… ${m.progress ? `${m.progress.done} of ${m.progress.total}` : ''}</span>`;
    });
    const files = [];
    const failed = [];
    got.forEach((g, i) => (g.ok ? files.push(new File([g.text], plan[i].name, { type: 'text/csv' })) : failed.push(`${plan[i].name}: ${g.why}`)));
    box.innerHTML = failed.length ? `<div class="small bad-t">${failed.map(esc).join('<br>')}</div>` : '';
    btn.disabled = false;
    if (files.length) await send(files);
  });
  input?.addEventListener('change', () => input.files.length && send([...input.files]));
  drop?.addEventListener('dragover', (e) => e.preventDefault());
  drop?.addEventListener('drop', (e) => {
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
