// Light Mission Zero, a POV's workbench: load the findings of chosen projects and branches detected in the last 7,
// 10 or 30 days, AI Triage all of them or AI Remediate all the confirmed ones in one click, follow what comes back,
// the credits and the value, and download a report. Drawn on the POV page and on the customer view (show.html),
// by itself: it reads, draws and refreshes on its own.
import { esc, api, fmt, toast, attempt, ask, when } from '../core.js';

const SEV = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
const SEV_LABEL = { CRITICAL: 'Critical', HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low', INFO: 'Info' };
const STATE = { TO_VERIFY: 'To verify', CONFIRMED: 'Confirmed', URGENT: 'Urgent', NOT_EXPLOITABLE: 'Not exploitable', PROPOSED_NOT_EXPLOITABLE: 'Proposed not exploitable', VULNERABLE: 'Vulnerable', UNCERTAIN: 'Uncertain', RISK_ACCEPTED: 'Risk accepted' };
const label = (s) => STATE[s] ?? String(s ?? '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const money = (v, cur) => (v == null ? '—' : new Intl.NumberFormat('en', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 0 }).format(v));
const r1 = (v) => Math.round(v * 10) / 10;

export function lmzTab() {
  return '<div id="lmzTab" class="lmz"><section class="panel"><div class="body"><p class="muted" style="margin:0">Opening the workbench…</p></div></section></div>';
}

/** Draw the workbench in `box` and keep it current. `present`: on the customer view. */
export async function mountLmz(box, oppId, { present = false } = {}) {
  if (!box) return;
  const base = `/opportunities/${encodeURIComponent(oppId)}/lmz`;
  const ui = { days: 30, picked: new Set(), branchFor: {}, branches: {}, filter: '', severities: new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']), projects: null, projErr: '' };
  let d;
  let timer = null;
  const alive = () => document.body.contains(box);

  async function readProjects(force = false) {
    try {
      ui.projects = (await api(`${base}/projects${force ? '?force=1' : ''}`)).projects;
      ui.projErr = '';
    } catch (e) {
      ui.projects = [];
      ui.projErr = e.message;
    }
  }

  async function start() {
    try {
      d = await api(base);
    } catch (e) {
      box.innerHTML = `<section class="panel"><div class="body"><p class="bad-t" style="margin:0">${esc(e.message)}</p></div></section>`;
      return;
    }
    if (d.scope) {
      ui.days = d.scope.days ?? 30;
      ui.picked = new Set(d.scope.projectIds ?? []);
      ui.branchFor = { ...(d.scope.branchFor ?? {}) };
    }
    if (d.hasTenant) await readProjects();
    draw();
    follow();
  }

  /** While AI is still working, ask again every 20 seconds (only while the page is on screen). */
  function follow() {
    clearTimeout(timer);
    const running = (d?.progress?.triage?.running ?? 0) + (d?.progress?.remediation?.running ?? 0);
    if (!running || !alive()) return;
    timer = setTimeout(async () => {
      if (!alive()) return;
      if (document.visibilityState === 'visible') {
        try {
          d = await api(`${base}/progress`, { method: 'POST', body: {} });
          draw();
        } catch {}
      }
      follow();
    }, 20_000);
  }

  const tile = (v, l, sub = '', cls = '') => `<div class="kpi ${cls}"><b>${v}</b><span>${esc(l)}</span>${sub ? `<small class="muted">${sub}</small>` : ''}</div>`;

  function scopeHtml() {
    if (!d.hasTenant) return '<section class="panel"><div class="body"><p class="muted" style="margin:0">Connect the customer’s Checkmarx One tenant on the Tenant tab first.</p></div></section>';
    const list = (ui.projects ?? []).filter((p) => !ui.filter || p.name.toLowerCase().includes(ui.filter.toLowerCase()));
    return `<section class="panel lmz-scope"><div class="head"><h3>1 · What to load</h3><span class="small muted">findings first detected in the window, on each project’s branch</span></div><div class="body stack">
      <div class="row center wrap" style="gap:12px">
        <div class="seg" role="group" aria-label="Window">${[7, 10, 30].map((n) => `<button type="button" data-days="${n}" aria-pressed="${ui.days === n}">Last ${n} days</button>`).join('')}</div>
        <input type="search" class="lmz-find" placeholder="Find a project" value="${esc(ui.filter)}" aria-label="Find a project">
        <span class="small muted">${fmt(ui.picked.size)} of ${fmt(ui.projects?.length ?? 0)} chosen</span>
        <button type="button" class="btn ghost sm" data-act="all">${ui.picked.size ? 'Clear' : 'Choose all shown'}</button>
        <button type="button" class="btn ghost sm" data-act="reproj" title="Read the tenant’s projects again">↻</button>
      </div>
      ${ui.projErr ? `<p class="bad-t small" style="margin:0">${esc(ui.projErr)}</p>` : ''}
      <div class="lmz-projects" role="list">${list.slice(0, 300).map((p) => {
        const on = ui.picked.has(p.id);
        const br = ui.branchFor[p.id] ?? '';
        const opts = ui.branches[p.id];
        return `<div class="lmz-proj ${on ? 'on' : ''}" role="listitem"><label><input type="checkbox" data-proj="${esc(p.id)}" ${on ? 'checked' : ''}> <span>${esc(p.name)}</span></label>
          ${on ? `<select data-branch="${esc(p.id)}" aria-label="Branch of ${esc(p.name)}"><option value="">${p.mainBranch ? `Primary: ${esc(p.mainBranch)}` : 'Latest scan’s branch'}</option>${(opts ?? (br ? [br] : [])).map((b) => `<option ${b === br ? 'selected' : ''}>${esc(b)}</option>`).join('')}${opts ? '' : '<option value="__more">Other branches…</option>'}</select>` : ''}</div>`;
      }).join('') || `<p class="muted small" style="margin:0">${ui.projects ? 'No project matches.' : 'Reading the projects…'}</p>`}</div>
      <div class="row center"><button class="btn primary" data-act="load" ${ui.picked.size ? '' : 'disabled'}>Load findings</button><span class="small muted" id="lmzLoadNote">${d.summary ? `Last loaded ${esc(when(d.summary.readAt))}${d.live ? '' : ' (summary kept; load again to act on them)'}` : ''}</span></div>
    </div></section>`;
  }

  function resultsHtml() {
    const s = d.summary;
    if (!s) return '';
    const engines = Object.entries(s.byEngine ?? {}).sort((a, b) => b[1].total - a[1].total);
    const urgent = (s.bySeverity?.CRITICAL ?? 0) + (s.bySeverity?.HIGH ?? 0);
    return `<section class="panel"><div class="head"><h3>2 · What was found</h3><span class="small muted">last ${fmt(s.days)} days · ${fmt(s.projects.length)} project${s.projects.length === 1 ? '' : 's'}</span></div><div class="body stack">
      ${s.capped ? `<p class="small warn-t" style="margin:0">Only the first ${fmt(s.max)} findings were loaded: choose fewer projects or a shorter window to see them all.</p>` : ''}<div class="kpis">${tile(fmt(s.total), 'findings', 'first detected in the window')}${tile(fmt(urgent), 'critical and high', '', urgent ? 'bad' : '')}${tile(fmt(s.toTriage), 'for AI Triage', 'SAST and SCA, to verify')}${tile(fmt(s.toFix), 'for AI Remediation', 'confirmed or urgent')}</div>
      <table class="tbl"><thead><tr><th>Engine</th>${SEV.map((x) => `<th class="num">${SEV_LABEL[x]}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
        ${engines.map(([e, c]) => `<tr><td>${esc(e)}</td>${SEV.map((x) => `<td class="num">${fmt(c[x] ?? 0)}</td>`).join('')}<td class="num"><b>${fmt(c.total)}</b></td></tr>`).join('') || `<tr><td colspan="${SEV.length + 2}" class="muted">Nothing first detected in the last ${fmt(s.days)} days.</td></tr>`}
      </tbody></table>
      <details class="fold-panel"><summary class="small"><b>Projects and branches</b> <span class="muted">${s.projects.filter((p) => p.error).length ? `· ${s.projects.filter((p) => p.error).length} with a problem` : ''}</span></summary>
        <table class="tbl"><thead><tr><th>Project</th><th>Branch</th><th>Latest scan</th><th class="num">Findings</th></tr></thead><tbody>${s.projects.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.branch || '—')} <span class="small muted">${p.how === 'primary' ? 'primary' : p.how === 'chosen' ? 'chosen' : 'latest'}</span></td><td>${p.scanAt ? esc(when(p.scanAt)) : `<span class="warn-t small">${esc(p.error || 'none')}</span>`}</td><td class="num">${fmt(p.findings)}</td></tr>`).join('')}</tbody></table></details>
      ${d.findings?.length ? `<details class="fold-panel"><summary class="small"><b>The findings</b> <span class="muted">${fmt(d.findings.length)}${s.total > d.findings.length ? ` most severe of ${fmt(s.total)}` : ''}</span></summary>
        <div class="lmz-scroll"><table class="tbl"><thead><tr><th>Severity</th><th>Finding</th><th>Engine</th><th>Project</th><th>State</th><th>First detected</th></tr></thead><tbody>${d.findings.map((f) => `<tr><td data-v="${SEV.indexOf(f.severity)}"><span class="sev-tag sev-${esc(f.severity.toLowerCase())}">${esc(SEV_LABEL[f.severity] ?? f.severity)}</span></td><td>${esc(f.name)}${f.where ? `<div class="small muted">${esc(f.where)}</div>` : ''}</td><td>${esc(f.engine)}</td><td>${esc(f.projectName)}</td><td>${esc(label(f.state))}</td><td data-v="${esc(f.foundAt)}">${esc(f.foundAt.slice(0, 10))}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    </div></section>`;
  }

  function aiHtml() {
    const s = d.summary;
    if (!s || !d.hasTenant) return '';
    const p = d.pool ?? {};
    return `<section class="panel"><div class="head"><h3>3 · AI on all of them</h3><span class="small muted">planned first: nothing is spent until you confirm</span></div><div class="body stack">
      ${d.canRun ? `<div class="wz-chips">${SEV.slice(0, 4).map((x) => `<button type="button" class="wz-chip ${ui.severities.has(x) ? 'must' : ''}" data-sev="${x}" aria-pressed="${ui.severities.has(x)}">${SEV_LABEL[x]}</button>`).join('')}</div>
      <div class="row wrap" style="gap:10px">
        <button class="btn primary" data-run="triage" ${d.live && s.toTriage ? '' : 'disabled'}>AI Triage all${s.toTriage ? ` (${fmt(s.toTriage)})` : ''}</button>
        <button class="btn" data-run="remediation" ${d.live && s.toFix ? '' : 'disabled'}>AI Remediate all confirmed${s.toFix ? ` (${fmt(s.toFix)})` : ''}</button>
      </div>
      <p class="small muted" style="margin:0">AI Triage costs 1 credit a finding, AI Remediation 3. ${p.size == null ? '<span class="warn-t">No credit pool is set for this POV: a manager sets it on the AI &amp; value tab.</span>' : `The POV’s pool has <b>${fmt(p.left)}</b> of ${fmt(p.size)} credits left.`}${d.live ? '' : ' Load the findings again to run AI on them.'}</p>` : '<p class="small muted" style="margin:0">Your role may not run AI actions on this POV.</p>'}
    </div></section>`;
  }

  function progressHtml() {
    const t = d.progress?.triage ?? {};
    const r = d.progress?.remediation ?? {};
    if (!t.sent && !r.sent) return '';
    const v = d.value ?? {};
    const rates = d.rates ?? {};
    const cur = rates.currency ?? 'USD';
    const spent = (d.ledger ?? []).filter((e) => e.outcome === 'charged').reduce((x, e) => x + (e.credits ?? 0), 0);
    const hours = ((t.done ?? 0) * (rates.triageMinutes ?? 20) + (r.done ?? 0) * (rates.fixMinutes ?? 120)) / 60;
    const verdicts = Object.entries(t.verdicts ?? {}).sort((a, b) => b[1] - a[1]);
    const running = (t.running ?? 0) + (r.running ?? 0);
    return `<section class="panel"><div class="head"><h3>4 · How it is going</h3><span class="small muted">${running ? 'checked every 20 seconds while AI works' : 'all answered'}</span><button class="btn sm ghost" data-act="progress">Check now</button></div><div class="body stack">
      <div class="kpis">
        ${tile(`${fmt(t.done ?? 0)}<small class="muted"> / ${fmt(t.sent)}</small>`, 'triaged by AI', verdicts.map(([k, n]) => `${esc(label(k))} ${fmt(n)}`).join(' · ') || (t.running ? `${fmt(t.running)} running` : ''))}
        ${tile(`${fmt(r.done ?? 0)}<small class="muted"> / ${fmt(r.sent)}</small>`, 'fixes proposed by AI', r.prs ? `${fmt(r.prs)} pull request${r.prs === 1 ? '' : 's'}` : r.running ? `${fmt(r.running)} running` : '')}
        ${tile(fmt(spent), 'credits used from Kendra', v.credits?.ai != null ? `${fmt(r1(v.credits.ai))} by AI in the tenant in 30 days` : '')}
        ${tile(`${fmt(r1(hours))} h`, 'of work saved', rates.hourlyRate ? `worth ${money(hours * rates.hourlyRate, cur)}` : '')}
      </div>
      ${running ? `<div class="bar-track" title="${fmt((t.done ?? 0) + (r.done ?? 0))} of ${fmt((t.sent ?? 0) + (r.sent ?? 0))} answered"><i style="width:${Math.round((((t.done ?? 0) + (t.failed ?? 0) + (r.done ?? 0) + (r.failed ?? 0)) / Math.max(1, (t.sent ?? 0) + (r.sent ?? 0))) * 100)}%"></i></div>` : ''}
      <div class="lmz-scroll"><table class="tbl"><thead><tr><th>Finding</th><th>Project</th><th>AI</th><th>Result</th></tr></thead><tbody>
        ${(d.progress.latest ?? []).slice(0, 60).map((x) => `<tr><td><span class="sev-tag sev-${esc(String(x.severity).toLowerCase())}">${esc(SEV_LABEL[x.severity] ?? x.severity)}</span> ${esc(x.name)}</td><td>${esc(x.projectName)}</td><td>${x.action === 'triage' ? 'Triage' : 'Remediation'}</td><td>${x.status === 'done' ? (x.verdict ? `<b>${esc(label(x.verdict))}</b>` : '<b class="ok-t">Fix proposed</b>') : x.status === 'failed' ? `<span class="bad-t">Failed</span>` : x.status === 'none' ? '<span class="muted">No record</span>' : '<span class="muted">Working…</span>'}${x.summary ? `<div class="small muted">${esc(x.summary.slice(0, 200))}</div>` : ''}${x.note && x.status !== 'done' ? `<div class="small muted">${esc(x.note)}</div>` : ''}${x.pr ? `<div class="small"><a href="${esc(x.pr)}" target="_blank" rel="noopener noreferrer">Pull request ↗</a></div>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
    </div></section>`;
  }

  function draw() {
    if (!alive()) return;
    const keepFind = document.activeElement?.classList?.contains('lmz-find');
    box.innerHTML = `
      <div class="lmz-head">
        <div><h2 class="sec-title" style="margin:0">Light Mission Zero</h2><p class="small muted" style="margin:2px 0 0">Load the findings, let AI triage and fix them, and show the value as it happens.</p></div>
        <div class="row" style="gap:8px">${present ? '' : `<a class="btn" href="/show.html?opp=${encodeURIComponent(oppId)}" target="_blank" rel="noopener" title="Open this POV on its own page to share your screen: no menu, nothing about other customers">Open for the customer ↗</a>`}<a class="btn ${d.summary ? '' : 'disabled'}" href="/api${base}/report?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}" ${d.summary ? '' : 'aria-disabled="true" tabindex="-1"'} download>Download the report</a></div>
      </div>
      ${scopeHtml()}${resultsHtml()}${aiHtml()}${progressHtml()}`;
    wire();
    if (keepFind) {
      const f = box.querySelector('.lmz-find');
      f?.focus();
      f?.setSelectionRange(f.value.length, f.value.length);
    }
  }

  function wire() {
    for (const b of box.querySelectorAll('[data-days]')) b.addEventListener('click', () => ((ui.days = Number(b.dataset.days)), draw()));
    box.querySelector('.lmz-find')?.addEventListener('input', (e) => ((ui.filter = e.target.value), draw()));
    box.querySelector('[data-act="all"]')?.addEventListener('click', () => {
      if (ui.picked.size) ui.picked.clear();
      else for (const p of (ui.projects ?? []).filter((x) => !ui.filter || x.name.toLowerCase().includes(ui.filter.toLowerCase())).slice(0, 50)) ui.picked.add(p.id);
      draw();
    });
    box.querySelector('[data-act="reproj"]')?.addEventListener('click', async () => (await readProjects(true), draw()));
    for (const c of box.querySelectorAll('[data-proj]'))
      c.addEventListener('change', () => {
        if (c.checked) ui.picked.add(c.dataset.proj);
        else ui.picked.delete(c.dataset.proj);
        draw();
      });
    for (const sel of box.querySelectorAll('[data-branch]'))
      sel.addEventListener('change', async () => {
        const pid = sel.dataset.branch;
        if (sel.value === '__more') {
          sel.disabled = true;
          try {
            ui.branches[pid] = (await api(`${base}/branches?project=${encodeURIComponent(pid)}`)).branches;
          } catch (e) {
            toast(e.message, { bad: true });
          }
          draw();
          return;
        }
        ui.branchFor[pid] = sel.value;
        if (!sel.value) delete ui.branchFor[pid];
      });
    box.querySelector('[data-act="load"]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Loading…';
      const note = box.querySelector('#lmzLoadNote');
      if (note) note.textContent = `Reading the latest scan of ${ui.picked.size} project${ui.picked.size === 1 ? '' : 's'}…`;
      try {
        d = await api(`${base}/load`, { method: 'POST', body: { projectIds: [...ui.picked], branchFor: ui.branchFor, days: ui.days } });
        toast(`${fmt(d.summary.total)} finding${d.summary.total === 1 ? '' : 's'} from the last ${ui.days} days`);
      } catch (err) {
        toast(err.message, { bad: true });
      }
      draw();
    });
    for (const b of box.querySelectorAll('[data-sev]'))
      b.addEventListener('click', () => {
        if (ui.severities.has(b.dataset.sev)) ui.severities.delete(b.dataset.sev);
        else ui.severities.add(b.dataset.sev);
        draw();
      });
    for (const b of box.querySelectorAll('[data-run]'))
      b.addEventListener('click', async () => {
        const action = b.dataset.run;
        const severities = [...ui.severities];
        if (!severities.length) return toast('Choose at least one severity.', { bad: true });
        const what = action === 'triage' ? 'AI Triage' : 'AI Remediation';
        b.disabled = true;
        try {
          const { plan } = await api(`${base}/plan`, { method: 'POST', body: { action, severities } });
          if (!plan.findings || plan.blockers?.length) {
            toast(plan.blockers?.[0] ?? 'Nothing to run on with these choices.', { bad: true });
            return;
          }
          const ok = await ask(`${what} on ${fmt(plan.findings)} finding${plan.findings === 1 ? '' : 's'}?`, { detail: `It costs ${fmt(plan.credits)} credits${plan.pool?.size != null ? ` · the POV’s pool has ${fmt(plan.pool.left)} left` : ''}${plan.alreadySent ? ` · ${fmt(plan.alreadySent)} sent before are left out` : ''}${plan.capped ? ' · the first 2,000 only' : ''}`, ok: `Run it: ${fmt(plan.credits)} credits` });
          if (!ok) return;
          const out = await attempt(() => api(`${base}/run`, { method: 'POST', body: { action, severities, confirm: true, credits: plan.credits } }));
          if (out) {
            d = out;
            toast(`${what} sent on ${fmt(out.result.sent)} finding${out.result.sent === 1 ? '' : 's'}: ${fmt(out.result.charged)} credits${out.result.failed ? ` · ${fmt(out.result.failed)} failed: ${out.result.errors[0] ?? ''}` : ''}`, { bad: Boolean(out.result.failed && !out.result.sent) });
            draw();
            follow();
          }
        } catch (err) {
          toast(err.message, { bad: true });
        } finally {
          b.disabled = false;
        }
      });
    box.querySelector('[data-act="progress"]')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      const out = await attempt(() => api(`${base}/progress`, { method: 'POST', body: {} }));
      if (out) d = out;
      draw();
      follow();
    });
  }

  await start();
}
