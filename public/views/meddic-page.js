// Get Salesforce data: bring the Salesforce reports in (the POV report and the MEDDIC report, one link per
// POV, opened in your own signed-in browser), and the MEDDIC gate: on for every POV (Admins) or your team (managers),
// with each POV's state. The SFDC data tab of each POV shows the detail and takes the SE's override.
import { oppTitle, esc, api, attempt, toast, when, ask, local } from '../core.js';

const STATE = {
  block: ['bad', 'Users disabled'],
  override: ['warn', 'Kept open (override)'],
  stale: ['warn', 'Old read: waiting'],
  ok: ['ok', 'Acceptable'],
  off: ['', 'Gate off'],
  held: ['', 'POV task cancelled'],
  closed: ['', 'Closed'],
  'no-tenant': ['', 'No tenant'],
  unknown: ['', 'Not read'],
};

const LAST_READ = 'cc.sfLastRead';
/** What the last read brought in, file by file, and the POVs it did not find: kept until the next read. */
function lastReadHtml() {
  const l = local.get(LAST_READ, null);
  if (!l?.html) return '';
  return `<div class="muted" style="margin:6px 0 4px">What the read of ${esc(new Date(l.at).toLocaleString())} brought in (kept until the next read):</div>${l.html}`;
}

export async function meddicPage(body) {
  let d;
  try {
    d = await api('/meddic-gate');
  } catch (e) {
    body.innerHTML = `<section class="panel"><div class="body"><p style="margin:0">${esc(e.message)}</p></div></section>`;
    return;
  }
  const links = (kind) => (d.batches?.[kind] ?? []).map((b) => b.url);
  const downloads = () => ['trials', 'pov', 'meddic'].flatMap((k) => (d.batches?.[k] ?? []).map((b) => b.download).filter(Boolean));
  const many = (kind) => {
    const b = d.batches?.[kind] ?? [];
    return b.length ? `${b.length} link${b.length === 1 ? '' : 's'} for ${d.batches.povs} POVs` : 'not set';
  };
  const gateOn = d.all || d.team;
  const gated = d.povs.filter((p) => ['block', 'stale', 'override'].includes(p.state));
  const mainHtml = `
    <section class="panel"><div class="head"><h3>1 · Bring Salesforce in</h3></div><div class="body stack" style="gap:10px">
      ${d.reads ? `      <p class="small" style="margin:0"><b>Read everything from Salesforce</b> brings in the trials report, then the POV and the MEDDIC report for <b>${d.isAdmin ? 'all the POVs' : 'your team’s POVs'} at once</b>, straight from Salesforce, with your own Salesforce sign-in. If Salesforce wants you to sign in (Okta) or to enter the verification code it sends, a Salesforce tab opens for it: enter it there and Kendra carries on by itself.${d.batches?.missing ? ` <span class="warn-t">${d.batches.missing} POV${d.batches.missing === 1 ? ' has' : 's have'} no Salesforce opportunity link, so ${d.batches.missing === 1 ? 'it is' : 'they are'} skipped; ${d.batches.missing === 1 ? 'its SE has' : 'their SEs have'} an urgent to-do to add it.</span>` : ''}</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
        <button class="btn primary" data-read ${downloads().length && !d.sfPausedUntil ? '' : 'disabled'}>Read everything from Salesforce</button>
        ${d.sfPausedUntil ? `<span class="small warn-t" id="sfPaused">Salesforce stopped sending verification codes (too many in an hour): reads are held until ${esc(new Date(d.sfPausedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}, so no more codes are used up. <a href="#" data-unpause>Try anyway</a></span>` : ''}
        <span class="small muted" id="sfLast">${d.lastRead ? `Last read ${esc(new Date(d.lastRead).toLocaleString())}` : ''}</span>
      </div>
      <div id="sfHelper"></div>
      ${d.helperStore ? `<p class="small muted" id="sfStoreHint" hidden style="margin:0">For automatic updates, <a href="${esc(d.helperStore)}" target="_blank" rel="noopener">add the helper from the Chrome Web Store</a> once, then remove the one loaded from a zip in <code>chrome://extensions</code>.</p>` : ''}
` : `<p class="small muted" style="margin:0">An Admin reads Salesforce for all POVs (Read everything from Salesforce). You can still bring in an exported report under Other ways.</p>`}
      <div id="sfResult" class="small">${lastReadHtml()}</div>
      ${d.reads ? `<details id="sfLogBox"><summary class="small"><b>Salesforce log</b> <span class="muted">what each read asked Salesforce, what came back, and any problem: copy or download it to share</span></summary>
        <div class="row" style="gap:8px;margin:8px 0"><button class="btn" data-log="copy">Copy</button><a class="btn" href="/api/salesforce/log?as=text" download>Download as text</a><button class="btn ghost" data-log="clear">Clear</button></div>
        <pre id="sfLog" class="small" style="max-height:340px;overflow:auto;white-space:pre-wrap;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px;margin:0">Open to load…</pre></details>` : ''}
      <details><summary class="small muted">Other ways (no helper)</summary><div class="stack" style="gap:8px;margin-top:8px">
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn" data-download ${downloads().length ? '' : 'disabled'}>Download the files (${downloads().length})</button>
          <button class="btn" data-open="pov" ${links('pov').length ? '' : 'disabled'}>Open the POV report (${many('pov')})</button>
          <button class="btn" data-open="meddic" ${links('meddic').length ? '' : 'disabled'}>Open the MEDDIC report (${many('meddic')})</button>
        </div>
        ${d.reads ? `<p class="small muted" style="margin:0">The Kendra Salesforce helper, newest ${esc(d.helperLatest || '')}: <a href="/api/salesforce/helper.zip" download>download it</a> (optional while yours works: from 1.9.0 it takes its rules from Kendra with every read).</p>` : ''}
        <label class="drop sf-drop" style="display:block;border:2px dashed var(--line);border-radius:10px;padding:14px;text-align:center;cursor:pointer">
          <input type="file" id="sfFiles" multiple accept=".xlsx,.xls,.csv" hidden>
          <b>Drop exported reports here</b> <span class="muted small">or click to choose (.xlsx, .xls, .csv)</span>
        </label>
      </div></details>
      ${d.isAdmin ? `<details><summary class="small"><b>The helper in the Chrome Web Store</b> (Admins) ${d.helperStore ? '<span class="ok-t">published</span>' : '<span class="muted">not yet</span>'}</summary>
        <div class="stack" style="gap:8px;margin-top:8px;max-width:820px">
          <p class="small" style="margin:0">Published once in the Chrome Web Store (unlisted: only people with the link find it), the helper updates itself for everyone, without a download or a browser restart: Chrome takes a new version in the background, and the helper switches to it between reads.</p>
          <ol class="small" style="margin:0;padding-left:18px">
            <li><a class="btn sm" href="/api/salesforce/helper-store.zip" download>Download the package for the store</a> (helper ${esc(d.helperLatest || '')}, built for this Kendra’s address).</li>
            <li>In the <a href="https://chrome.google.com/webstore/devconsole" target="_blank" rel="noopener">Chrome Web Store developer dashboard</a> (a one-time developer registration), add a new item and upload the package.</li>
            <li>Store listing: copy the texts below; Visibility: <b>Unlisted</b>; submit for review.</li>
            <li>When it is published, paste its store link here. Everyone is then offered the store helper instead of the zip.</li>
            <li class="muted">A new helper version later: download the package again and upload it to the same item (Package → Upload new package). Chrome updates everyone by itself.</li>
          </ol>
          <details><summary class="small">Texts for the store listing</summary><pre class="small" style="white-space:pre-wrap;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px;margin:6px 0 0">Single purpose: Lets the Kendra POV command center read Salesforce report exports with the user's own Salesforce sign-in, so POV data in Kendra matches Salesforce.

Description: The Kendra Salesforce helper fetches Salesforce report exports (export=1 links on *.my.salesforce.com and *.lightning.force.com) when the user presses "Read everything from Salesforce" in Kendra, and hands the files to that Kendra page. It reads nothing else. Sign-ins and verification codes are entered only on Salesforce's own page; the helper never sees or stores them.

Permission "scripting": reads the title and text of the Salesforce tab the helper opened, to tell whether Salesforce is asking for a sign-in or a verification code; and puts the helper back into open Kendra tabs after an update.
Permission "downloads": cancels the copy of the report Salesforce downloads in that tab, so no copy is left in the Downloads folder.
Host permissions: Salesforce (the report exports) and this Kendra's own address (the page that asks).
Remote code: none. Data: report files go only to the Kendra page that asked; nothing is collected, sold or shared.</pre></details>
          <form id="storeForm" class="row" style="gap:8px;align-items:end"><label class="field" style="flex:1">The helper’s store link<input name="store" value="${esc(d.helperStore || '')}" placeholder="https://chromewebstore.google.com/detail/…"></label><button class="btn primary">Save</button></form>
        </div></details>` : ''}
      ${d.isAdmin ? `<details ${d.reports.pov.url && d.reports.meddic.url ? '' : 'open'}><summary class="small"><b>The Salesforce reports</b> (Admins)</summary>
        <form id="repForm" class="stack" style="gap:8px;margin-top:8px;max-width:820px">
          <p class="small muted" style="margin:0">The report’s link as Salesforce shows it (…/lightning/r/Report/…/view), and which filter holds the Opportunity ID: <code>fv0</code> is the first filter you added, <code>fv1</code> the second.</p>
          <div class="row" style="gap:8px"><label class="field" style="flex:1">POV report<input name="povUrl" value="${esc(d.reports.pov.url)}" placeholder="https://….lightning.force.com/lightning/r/Report/…/view"></label><label class="field" style="width:90px">Filter<input name="povParam" value="${esc(d.reports.pov.param)}"></label></div>
          <div class="row" style="gap:8px"><label class="field" style="flex:1">MEDDIC report<input name="meddicUrl" value="${esc(d.reports.meddic.url)}" placeholder="https://….lightning.force.com/lightning/r/Report/…/view"></label><label class="field" style="width:90px">Filter<input name="meddicParam" value="${esc(d.reports.meddic.param)}"></label></div>
          <label class="field">Trials report <span class="muted">(opportunities with a trial: Opportunity ID, Sales Engineer, Trial Status…; no filter needed)</span><input name="trialsUrl" value="${esc(d.reports.trials?.url ?? '')}" placeholder="https://….lightning.force.com/lightning/r/Report/…/view"></label>
          <label class="field" style="max-width:360px">Longest filter value Salesforce takes (characters)<input name="batch" type="number" min="19" max="4000" value="${esc(d.reports.batch ?? 250)}"><span class="small muted">Each Opportunity ID takes 19 (18 and a comma): 250 puts 13 POVs in a link. If Salesforce takes more, raise it for fewer links.</span></label>
          <div><button class="btn primary">Save the report links</button></div>
        </form></details>` : ''}
    </div></section>

    <section class="panel"><div class="head"><h3>2 · The MEDDIC gate</h3></div><div class="body stack" style="gap:10px">
      <p class="small" style="margin:0">While MEDDIC is not acceptable in Salesforce (all 10 fields, each with real detail), the customer’s users in the POV tenant are <b>disabled</b> with the POV’s API key: from the start, until the MEDDIC report shows it acceptable. Checkmarx people (@checkmarx.com) and the API key’s own user are never disabled. The SE can keep the tenant open for up to 3 days with a reason (the POV’s SFDC data tab); after that day, the users are disabled again. Kendra checks every 5 minutes and after each import; a MEDDIC read older than 24 hours disables nobody new. Exactly the users Kendra disabled are enabled again.</p>
      ${d.isAdmin ? `<label class="check"><input type="checkbox" id="gAll" ${d.all ? 'checked' : ''}> <b>On for every POV</b></label>` : ''}
      ${d.hasTeam ? `<label class="check"><input type="checkbox" id="gTeam" ${d.team ? 'checked' : ''}> <b>On for my team’s POVs</b>${d.all ? ' <span class="muted small">(an Admin has it on for every POV)</span>' : ''}</label>` : ''}
      <div style="border-top:1px solid var(--line);padding-top:10px">
        <p class="small" style="margin:0 0 6px"><b>The opportunity's stage.</b> A POV runs with its opportunity in <b>Technical Validation</b> (Qualification → Requirements Definition → Technical Validation). Where the gate is on, a running POV whose opportunity is still before it (Stage zero, Qualification, Requirements Definition) has the customer’s users disabled too, until a Salesforce read shows Technical Validation; its SE has it as a critical to-do, with the account manager’s name. Business Validation and Negotiation are fine (shown as advancing). Lost, cancelled or disqualified: the SE has a to-do to close the POV.</p>
        ${d.isAdmin ? `<label class="check"><input type="checkbox" id="gStage" ${d.stage !== false ? 'checked' : ''}> <b>Also hold a POV whose opportunity is before Technical Validation</b></label>` : `<p class="small muted" style="margin:0">${d.stage !== false ? 'On' : 'Off'} (an Admin sets it).</p>`}
      </div>
    </div></section>

`;
  body.innerHTML = `${mainHtml}${gateOn ? `<p class="small" style="margin:0">The POVs the gate holds are on the Portfolio, in its <a href="#/dashboard">MEDDIC gate</a> tab (${gated.length} now).</p>` : ''}`;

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
  const send = async (files, { quiet = false } = {}) => {
    const out = [];
    const results = [];
    for (const f of files) {
      try {
        const res = await fetch('/api/salesforce/import', { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': encodeURIComponent(f.name), 'Content-Type': f.type || 'application/octet-stream' }, body: f });
        const r = await res.json();
        if (!res.ok) throw new Error(r.error || res.statusText);
        results.push({ name: f.name, r });
        if (r.trials) {
          out.push(`<li><b>${esc(f.name)}</b>: ${r.trials.rows} opportunit${r.trials.rows === 1 ? 'y' : 'ies'} with a trial${r.trials.missing ? `, <span class="warn-t">${r.trials.missing} not in Kendra</span> (Portfolio → Trials not in Kendra)` : ', all in Kendra'}</li>`);
          continue;
        }
        out.push(`<li><b>${esc(f.name)}</b>: ${r.rows} row${r.rows === 1 ? '' : 's'}, ${r.matched} matched to a POV${r.trialChecks ? `, ${r.trialChecks} trial${r.trialChecks === 1 ? '' : 's'} not in Kendra checked for a POC task` : ''}${r.unmatched ? `, <span class="warn-t" title="Rows whose opportunity no POV in Kendra (that you can edit) holds: they are skipped">${r.unmatched} not matched</span>` : ''}${(r.detail?.matched ?? []).flatMap((m) => m.changes.length ? [`<div class="muted">${esc(m.customer)}: ${esc(m.changes.slice(0, 6).join(' · '))}${m.changes.length > 6 ? ' …' : ''}</div>`] : []).join('')}</li>`);
      } catch (e) {
        out.push(`<li class="bad-t"><b>${esc(f.name)}</b>: ${esc(e.message)}</li>`);
      }
    }
    if (quiet) return results;
    toast('Salesforce brought in');
    // Kept (in this browser) until the next read, so the page's redraws never take it away.
    local.set(LAST_READ, { at: new Date().toISOString(), html: `<ul style="margin:0;padding-left:18px">${out.join('')}</ul>${missedHtml(results, files)}` });
    body.querySelector('#sfResult').innerHTML = lastReadHtml();
    // Drawn again only while the page is still open (never over another page someone went to meanwhile).
    const here = location.hash;
    setTimeout(() => location.hash === here && document.body.contains(body) && meddicPage(body), 1500);
    return results;
  };
  // After a read: the POVs Kendra asked for that Salesforce did not return, and those it could not ask for.
  const missedHtml = (results, files) => {
    const povFiles = results.filter((x) => /^POV report/i.test(x.name));
    if (!povFiles.length) return '';
    const found = new Set(povFiles.flatMap((x) => (x.r.detail?.matched ?? []).map((m) => m.id)));
    const asked = d.povs.filter((p) => p.sfId && !p.held);
    const missed = asked.filter((p) => !found.has(p.id));
    const unlinked = d.batches?.unlinked ?? [];
    const li = (p) => `<li><a href="#/opp/${esc(p.id)}">${esc(oppTitle(p))}</a> <span class="muted">· ${esc(p.owner)}${p.stage ? ` · ${esc(p.stage)}` : ''}${p.sfId ? ` · ${esc(p.sfId)}` : ''}</span></li>`;
    return `<div class="panel" style="margin-top:10px;padding:12px;border:1px solid var(--line);border-radius:10px">
      <b>${found.size} of ${asked.length} POVs found in the POV report</b>
      ${missed.length ? `<p class="small" style="margin:6px 0 2px"><b class="warn-t">Not in the POV report (${missed.length})</b>: Kendra asked Salesforce for their opportunity, and the report had no row for it. Usually the report’s own filters leave it out (the POV task’s Subject is not POC, the task’s dates or status are outside the report’s filters, or the report shows only some people’s opportunities), or the opportunity link on the POV is for another opportunity. Open the POV report in Salesforce with that Opportunity ID to see.</p><ul class="small" style="margin:0;padding-left:18px">${missed.map(li).join('')}</ul>` : ''}
      ${unlinked.length ? `<p class="small" style="margin:6px 0 2px"><b class="bad-t">Not asked: no valid Salesforce opportunity link (${unlinked.length})</b>; their SEs have an urgent to-do to add it.</p><ul class="small" style="margin:0;padding-left:18px">${unlinked.map(li).join('')}</ul>` : ''}
    </div>`;
  };
  const logText = (lines) => lines.map((l) => `${l.at} ${l.level.toUpperCase().padEnd(5)} ${l.text}`).join('\n');
  const showLog = async () => {
    const pre = body.querySelector('#sfLog');
    if (!pre) return;
    try {
      const { lines } = await api('/salesforce/log');
      pre.textContent = lines.length ? logText(lines.slice(-400)) : 'Nothing yet: the next Read everything from Salesforce writes here.';
      pre.scrollTop = pre.scrollHeight;
    } catch (e) {
      pre.textContent = e.message;
    }
  };
  const hv = body.querySelector('#sfLast');
  if (hv) setTimeout(() => (hv.textContent = [hv.textContent, helper() ? `Helper ${helper()}${older(helper(), NEED) ? ` (${NEED} needed)` : fromStore() ? ' · updates itself (Chrome Web Store)' : ''}` : 'Helper not added'].filter(Boolean).join(' · ')), 300);
  setTimeout(() => { const h = body.querySelector('#sfStoreHint'); if (h && helper() && !fromStore()) h.hidden = false; }, 300);
  body.querySelector('#sfLogBox')?.addEventListener('toggle', (e) => e.target.open && showLog());
  body.querySelector('[data-log="copy"]')?.addEventListener('click', async () => {
    try {
      const { lines } = await api('/salesforce/log');
      await navigator.clipboard.writeText(logText(lines));
      toast('The Salesforce log is copied');
    } catch {
      toast('Copy did not work: use Download as text');
    }
  });
  body.querySelector('[data-log="clear"]')?.addEventListener('click', async () => {
    if (!(await ask('Clear the Salesforce log?', { ok: 'Clear it' }))) return;
    await api('/salesforce/log', { method: 'DELETE' });
    showLog();
  });
  // The helper from the Chrome Web Store (Chrome keeps it up to date by itself) is used when it is there, even with an
  // older copy loaded from a zip alongside it.
  const fromStore = () => Boolean(document.documentElement.dataset.kendraSfHelperStore);
  const helper = () => document.documentElement.dataset.kendraSfHelperStore || document.documentElement.dataset.kendraSfHelper;
  // Versions compared as numbers (1.10.0 is after 1.9.0). A read is stopped only for a helper older than the oldest
  // that works (helperNeed); a newer download is mentioned once, quietly, never asked for.
  const NEED = d.helperNeed || '1.8.0';
  const LATEST = d.helperLatest || NEED;
  const older = (a, b) => {
    const x = String(a).split('.').map(Number);
    const y = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
    return false;
  };
  const installHtml = () => d.helperStore ? `<div class="panel" style="padding:12px;border:1px solid var(--line);border-radius:10px">
      <b>Add the Kendra Salesforce helper, once</b>
      <p class="small" style="margin:6px 0">A web page cannot read another site with your sign-in; this small helper for Chrome or Edge does it for Kendra. It reads only Salesforce report exports, and only for this Kendra. Chrome keeps it up to date by itself: no download, no restart.</p>
      <div class="row" style="gap:8px;align-items:center"><a class="btn primary" href="${esc(d.helperStore)}" target="_blank" rel="noopener">Add it from the Chrome Web Store</a><span class="small muted">then reload this page</span></div></div>` : `<div class="panel" style="padding:12px;border:1px solid var(--line);border-radius:10px">
      <b>Add the Kendra Salesforce helper, once</b>
      <p class="small" style="margin:6px 0">A web page cannot read another site with your sign-in; this small helper for Chrome or Edge does it for Kendra. It reads only Salesforce report exports, and only for this Kendra.</p>
      <ol class="small" style="margin:0 0 8px;padding-left:18px">
        <li><a class="btn" href="/api/salesforce/helper.zip" download>Download the helper</a> and unzip it.</li>
        <li>Open <code>chrome://extensions</code> (Edge: <code>edge://extensions</code>) and turn on <b>Developer mode</b>.</li>
        <li><b>Load unpacked</b> → choose the <code>kendra-salesforce-helper</code> folder.</li>
        <li>Reload this page and press <b>Read everything from Salesforce</b>.</li>
        <li class="muted">A newer helper: download it again, unzip it over the old folder, and press the reload arrow on the helper in the extensions page.</li>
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
    window.postMessage({ kendraSf: fromStore() ? 'fetch-store' : 'fetch', id, urls, rules: d.helperRules ?? null }, window.location.origin);
  });
  body.querySelector('[data-unpause]')?.addEventListener('click', async (e) => {
    e.preventDefault();
    await api('/salesforce/log', { method: 'POST', body: { unpause: true, lines: [{ level: 'warn', text: 'tried anyway while Salesforce held its codes' }] } });
    body.querySelector('#sfPaused')?.remove();
    const b = body.querySelector('[data-read]');
    if (b) b.disabled = !downloads().length;
  });
  body.querySelector('[data-read]')?.addEventListener('click', async (ev) => {
    const box = body.querySelector('#sfHelper');
    if (!helper()) {
      box.innerHTML = installHtml();
      return;
    }
    if (older(helper(), NEED)) {
      box.innerHTML = `<p class="small bad-t" style="margin:0"><b>Your Kendra Salesforce helper is ${esc(helper())}; ${esc(NEED)} is needed</b> (an older helper cannot read Salesforce safely): <a href="/api/salesforce/helper.zip" download>download it</a>, unzip it over the old folder, press the reload arrow on it in <code>chrome://extensions</code>, then reload this page.</p>`;
      api('/salesforce/log', { method: 'POST', body: { lines: [{ level: 'error', text: `read not started: the helper is ${helper()}, ${NEED} is needed` }] } }).catch(() => {});
      return;
    }
    const btn = ev.currentTarget;
    btn.disabled = true;
    const planOf = () => ['pov', 'meddic'].flatMap((k) => (d.batches?.[k] ?? []).filter((b) => b.download).map((b, i, all) => ({ url: b.download, name: `${k === 'pov' ? 'POV' : 'MEDDIC'} report${all.length > 1 ? ` ${i + 1}` : ''}.csv` })));
    let plan = planOf();
    box.innerHTML = '<span class="small muted">Reading Salesforce…</span>';
    // Each line goes to the Salesforce log as it happens (every 3 seconds at most), so a read that is stuck shows why.
    let pending = [];
    let timer = null;
    const flush = async () => {
      timer = null;
      const lines = pending;
      pending = [];
      if (lines.length) await api('/salesforce/log', { method: 'POST', body: { lines } }).catch(() => {});
      if (body.querySelector('#sfLogBox')?.open) showLog();
    };
    const note = (text, level = 'info') => {
      pending.push({ at: new Date().toISOString(), level, text });
      timer ??= setTimeout(flush, 3000);
    };
    note(`read started · helper ${helper()} · ${navigator.userAgent.match(/(Edg|Chrome)\/[\d.]+/)?.[0] ?? 'browser'} · ${d.batches?.povs ?? 0} POVs with a link, ${d.batches?.missing ?? 0} without`);
    // First the trials report (no filter: every trial in your reach), so the POV report is asked for the trials not in
    // Kendra too (whether each has its POC task).
    const trialsUrl = d.batches?.trials?.[0]?.download;
    if (trialsUrl) {
      note(`asking the trials report: ${trialsUrl}`);
      const [t] = await viaHelper([trialsUrl], (m) => m.log && note(m.log, /no file|gave up|could not|needed|stopped|redirects/.test(m.log) ? 'warn' : 'info'));
      if (t?.ok) {
        const [res] = await send([new File([t.text], 'Trials report.csv', { type: 'text/csv' })], { quiet: true });
        note(res?.r?.trials ? `trials report: ${res.r.trials.rows} opportunities with a trial, ${res.r.trials.missing} not in Kendra` : 'trials report: not brought in', res?.r?.trials ? 'info' : 'warn');
        d = await api('/meddic-gate').catch(() => d);
        plan = planOf();
      } else note(`trials report not brought in: ${t?.why ?? 'no answer'}`, 'warn');
      if (t?.limit) {
        await api('/salesforce/log', { method: 'POST', body: { pause: true, lines: [] } }).catch(() => {});
        box.innerHTML = '<span class="small bad-t"><b>Salesforce cannot send a verification code now</b>: reads are held for an hour.</span>';
        clearTimeout(timer);
        await flush();
        return;
      }
    }
    plan.forEach((p, i) => note(`asking ${i + 1}/${plan.length} ${p.name}: ${p.url}`));
    const got = await viaHelper(plan.map((p) => p.url), (m) => {
      if (m.log) note(m.log, /no file|gave up|could not|needed|stopped|redirects/.test(m.log) ? 'warn' : 'info');
      if (m.tabState === 'denied') box.innerHTML = '<span class="small bad-t"><b>Your Salesforce user cannot open this report</b>: share the report’s folder with the people who read it (a folder they can view).</span>';
      else if (m.tabState === 'limit') box.innerHTML = '<span class="small bad-t"><b>Salesforce cannot send a verification code now</b> (too many in the last hour): the read stops, and Kendra holds reads for an hour so no more are used up.</span>';
      else if (m.tabState === 'code') box.innerHTML = '<span class="small warn-t"><b>Salesforce has sent its verification code</b>: enter it in the Salesforce tab (never into Kendra). Kendra carries on by itself as soon as Salesforce lets you in.</span>';
      else if (m.tabState === 'signin') box.innerHTML = '<span class="small warn-t"><b>Salesforce wants you to sign in</b>: do it in the Salesforce tab. Kendra carries on by itself afterwards.</span>';
      else if (m.tabState) {
        /* another page: keep the message */
      } else if (m.login && m.again) box.innerHTML = `<span class="small warn-t"><b>Salesforce asked for a code again</b> (file ${m.file}): enter it in the Salesforce tab; this is the last one this read asks for.</span>`;
      else if (m.login) box.innerHTML = '<span class="small warn-t"><b>Salesforce wants you to sign in or to enter its verification code</b>: do it in the Salesforce tab that opened (never type the code into Kendra). Stay on this page: Kendra carries on by itself (no need to refresh or press Read again). Kendra carries on by itself as soon as Salesforce lets you in, and waits up to 10 minutes.</span>';
      else if (m.login === false || m.progress) box.innerHTML = `<span class="small muted">Reading Salesforce… ${m.progress ? `${m.progress.done} of ${m.progress.total}` : ''}</span>`;
    });
    const files = [];
    const failed = [];
    got.forEach((g, i) => (g.ok ? files.push(new File([g.text], plan[i].name, { type: 'text/csv' })) : failed.push(`${plan[i].name}: ${g.why}`)));
    for (const f of failed) note(`not brought in: ${f}`, 'error');
    if (got.some((g) => g.limit)) {
      await api('/salesforce/log', { method: 'POST', body: { pause: true, lines: [] } }).catch(() => {});
      btn.insertAdjacentHTML('afterend', '<span class="small warn-t" id="sfPaused"> Reads held for an hour: Salesforce stopped sending codes.</span>');
    }
    box.innerHTML = failed.length ? `<div class="small bad-t">${failed.map(esc).join('<br>')}</div><p class="small muted" style="margin:4px 0 0">The Salesforce log below has each step: copy it or download it to share.</p>` : '';
    btn.disabled = got.some((g) => g.limit);
    let results = [];
    if (files.length) results = await send(files);
    const asked = d.povs.filter((p) => p.sfId && !p.held);
    const found = new Set(results.filter((x) => /^POV report/i.test(x.name)).flatMap((x) => (x.r.detail?.matched ?? []).map((m) => m.id)));
    if (results.some((x) => /^POV report/i.test(x.name))) {
      const missed = asked.filter((p) => !found.has(p.id));
      note(`POV report: ${found.size} of ${asked.length} POVs found${missed.length ? `; not in it: ${missed.map((p) => `${p.customer} (${p.sfId})`).join(', ')}` : ''}`, missed.length ? 'warn' : 'info');
    }
    for (const u of d.batches?.unlinked ?? []) note(`not asked (no valid opportunity link): ${u.customer} · ${u.owner}`, 'warn');
    note(`read finished: ${files.length} of ${plan.length} files brought in`);
    clearTimeout(timer);
    await flush();
  });
  input?.addEventListener('change', () => input.files.length && send([...input.files]));
  drop?.addEventListener('dragover', (e) => e.preventDefault());
  drop?.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length) send([...e.dataTransfer.files]);
  });
  body.querySelector('#storeForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const store = new FormData(e.target).get('store');
    attempt(async () => {
      await api('/meddic-gate', { method: 'PUT', body: { helperStore: store } });
      await meddicPage(body);
    }, 'Saved');
  });
  body.querySelector('#repForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    attempt(async () => {
      await api('/meddic-gate', { method: 'PUT', body: { reports: { pov: { url: f.get('povUrl'), param: f.get('povParam') }, meddic: { url: f.get('meddicUrl'), param: f.get('meddicParam') }, trials: { url: f.get('trialsUrl') }, batch: f.get('batch') } } });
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
  body.querySelector('#gStage')?.addEventListener('change', (e) =>
    attempt(async () => {
      await api('/meddic-gate', { method: 'PUT', body: { stage: e.target.checked } });
      await meddicPage(body);
    }, e.target.checked ? 'The gate also checks the opportunity stage' : 'The gate no longer checks the opportunity stage'),
  );
}
