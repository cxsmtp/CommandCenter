/**
 * The Light Mission Zero report: one self-contained page (no script, no outside files) for the customer, made from
 * what the workbench loaded, what AI was asked to do and what came back, the credits and the value, and the Light
 * Credit Guard budgets when there are any.
 */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n = (v) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('en'));
const money = (v, cur) => (v == null ? '—' : new Intl.NumberFormat('en', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: 0 }).format(v));
const SEV = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
const STATE = { TO_VERIFY: 'To verify', CONFIRMED: 'Confirmed', URGENT: 'Urgent', NOT_EXPLOITABLE: 'Not exploitable', PROPOSED_NOT_EXPLOITABLE: 'Proposed not exploitable', VULNERABLE: 'Vulnerable', UNCERTAIN: 'Uncertain', RISK_ACCEPTED: 'Risk accepted' };
const label = (s) => STATE[s] ?? String(s ?? '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export function lightReport({ opp, orgName, summary, findings = [], progress, ledger = [], value, rates, pool, creditGuard, by, now = new Date() }) {
  const cur = rates?.currency ?? 'USD';
  const s = summary;
  const t = progress?.triage ?? {};
  const r = progress?.remediation ?? {};
  const spent = ledger.filter((e) => e.outcome === 'charged').reduce((x, e) => x + (e.credits ?? 0), 0);
  const triaged = t.done ?? 0;
  const fixed = r.done ?? 0;
  const hours = (triaged * (rates?.triageMinutes ?? 20) + fixed * (rates?.fixMinutes ?? 120)) / 60;
  const tile = (v, l, sub = '') => `<div class="tile"><b>${v}</b><span>${esc(l)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  const engines = Object.entries(s?.byEngine ?? {}).sort((a, b) => b[1].total - a[1].total);
  const verdicts = Object.entries(t.verdicts ?? {}).sort((a, b) => b[1] - a[1]);
  const cg = creditGuard;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(opp.customer)} · Light Mission Zero</title>
<style>
  :root { --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --accent:#2563eb; --ok:#15803d; --warn:#b45309; --bad:#b91c1c; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 14px/1.5 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: var(--ink); background: #fff; }
  main { max-width: 1040px; margin: 0 auto; padding: 32px 24px 64px; }
  h1 { font-size: 26px; margin: 0 0 4px; } h2 { font-size: 17px; margin: 32px 0 12px; } p { margin: 0 0 8px; }
  .muted { color: var(--muted); } .small { font-size: 12px; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
  .tile { border: 1px solid var(--line); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 2px; }
  .tile b { font-size: 24px; } .tile span { font-weight: 600; } .tile small { color: var(--muted); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
  td.r, th.r { text-align: right; }
  .sev { display: inline-block; min-width: 64px; font-size: 11px; font-weight: 700; }
  .CRITICAL { color: #7f1d1d; } .HIGH { color: var(--bad); } .MEDIUM { color: var(--warn); } .LOW { color: #1d4ed8; } .INFO { color: var(--muted); }
  .ok { color: var(--ok); } .warn { color: var(--warn); } .bad { color: var(--bad); }
  .bar { height: 8px; background: #f1f5f9; border-radius: 4px; overflow: hidden; } .bar i { display: block; height: 100%; background: var(--accent); }
  footer { margin-top: 40px; color: var(--muted); font-size: 12px; border-top: 1px solid var(--line); padding-top: 12px; }
  @media print { main { padding: 0; } h2 { break-after: avoid; } tr { break-inside: avoid; } }
</style></head><body><main>
  <p class="muted small">${esc(orgName)} · Light Mission Zero</p>
  <h1>${esc(opp.customer)}</h1>
  <p class="muted">${s ? `Findings first detected in the last ${n(s.days)} days, read ${esc(new Date(s.readAt).toUTCString())}, from ${n(s.projects.length)} project${s.projects.length === 1 ? '' : 's'}.` : 'No findings were loaded yet.'}</p>

  <h2>At a glance</h2>
  <div class="tiles">
    ${tile(n(s?.total ?? 0), 'findings in the window')}
    ${tile(n(t.sent ?? 0), 'sent to AI Triage', `${n(triaged)} with a verdict`)}
    ${tile(n(r.sent ?? 0), 'sent to AI Remediation', `${n(fixed)} fixes proposed${r.prs ? `, ${n(r.prs)} pull requests` : ''}`)}
    ${tile(n(spent), 'credits used from Kendra', pool?.size != null ? `${n(pool.left)} left of the POV’s ${n(pool.size)}` : '')}
    ${tile(`${n(Math.round(hours * 10) / 10)} h`, 'of work saved', rates?.hourlyRate ? `worth ${money(hours * rates.hourlyRate, cur)}` : `at ${n(rates?.triageMinutes ?? 20)} min a triage, ${n(rates?.fixMinutes ?? 120)} min a fix`)}
  </div>

  ${s ? `<h2>Findings by engine and severity</h2>
  <table><thead><tr><th>Engine</th>${SEV.map((x) => `<th class="r">${x[0]}${x.slice(1).toLowerCase()}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody>
    ${engines.map(([e, c]) => `<tr><td>${esc(e)}</td>${SEV.map((x) => `<td class="r">${n(c[x] ?? 0)}</td>`).join('')}<td class="r"><b>${n(c.total)}</b></td></tr>`).join('') || `<tr><td colspan="${SEV.length + 2}" class="muted">None in the window.</td></tr>`}
  </tbody></table>
  <p class="small muted" style="margin-top:8px">By state: ${Object.entries(s.byState ?? {}).map(([k, v]) => `${esc(label(k))} ${n(v)}`).join(' · ') || '—'}. AI can take on SAST and SCA findings: ${n(s.toTriage)} to triage, ${n(s.toFix)} confirmed to fix.</p>

  <h2>Projects and branches</h2>
  <table><thead><tr><th>Project</th><th>Branch</th><th>Latest scan</th><th class="r">Findings</th></tr></thead><tbody>
    ${s.projects.map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.branch || '—')}${p.how === 'primary' ? ' <span class="muted small">(primary)</span>' : ''}</td><td>${p.scanAt ? esc(new Date(p.scanAt).toISOString().slice(0, 10)) : `<span class="warn">${esc(p.error || 'none')}</span>`}</td><td class="r">${n(p.findings)}</td></tr>`).join('')}
  </tbody></table>` : ''}

  ${t.sent || r.sent ? `<h2>What AI did</h2>
  <table><thead><tr><th>Action</th><th class="r">Sent</th><th class="r">Done</th><th class="r">Running</th><th class="r">Failed</th><th>Outcome</th></tr></thead><tbody>
    <tr><td>AI Triage</td><td class="r">${n(t.sent)}</td><td class="r">${n(t.done)}</td><td class="r">${n(t.running)}</td><td class="r">${n(t.failed)}</td><td>${verdicts.map(([k, v]) => `${esc(label(k))} ${n(v)}`).join(' · ') || '—'}</td></tr>
    <tr><td>AI Remediation</td><td class="r">${n(r.sent)}</td><td class="r">${n(r.done)}</td><td class="r">${n(r.running)}</td><td class="r">${n(r.failed)}</td><td>${r.prs ? `${n(r.prs)} pull request${r.prs === 1 ? '' : 's'} opened` : '—'}</td></tr>
  </tbody></table>
  <table style="margin-top:12px"><thead><tr><th>Finding</th><th>Project</th><th>AI</th><th>Result</th></tr></thead><tbody>
    ${(progress?.latest ?? []).slice(0, 60).map((x) => `<tr><td><span class="sev ${esc(x.severity)}">${esc(x.severity)}</span> ${esc(x.name)}</td><td>${esc(x.projectName)}</td><td>${x.action === 'triage' ? 'Triage' : 'Remediation'}</td><td>${x.status === 'done' ? (x.verdict ? `<b>${esc(label(x.verdict))}</b>` : '<b class="ok">Fix proposed</b>') : x.status === 'failed' ? '<span class="bad">Failed</span>' : x.status === 'none' ? '<span class="muted">No record</span>' : '<span class="muted">Running…</span>'}${x.summary ? `<div class="small muted">${esc(x.summary.slice(0, 240))}</div>` : ''}${x.pr ? `<div class="small"><a href="${esc(x.pr)}">Pull request</a></div>` : ''}</td></tr>`).join('')}
  </tbody></table>` : ''}

  ${findings.length ? `<h2>Findings (${n(Math.min(findings.length, 100))}${s && s.total > 100 ? ` of ${n(s.total)}` : ''}, most severe first)</h2>
  <table><thead><tr><th>Severity</th><th>Finding</th><th>Engine</th><th>Project</th><th>State</th><th>First detected</th></tr></thead><tbody>
    ${findings.slice(0, 100).map((f) => `<tr><td><span class="sev ${esc(f.severity)}">${esc(f.severity)}</span></td><td>${esc(f.name)}${f.where ? `<div class="small muted">${esc(f.where)}</div>` : ''}</td><td>${esc(f.engine)}</td><td>${esc(f.projectName)}</td><td>${esc(label(f.state))}</td><td>${esc(f.foundAt.slice(0, 10))}</td></tr>`).join('')}
  </tbody></table>` : ''}

  ${cg ? `<h2>Credits in the last ${n(cg.breakdown.days)} days</h2>
  <div class="tiles">
    ${tile(n(cg.breakdown.total), 'credits used', `${n(cg.breakdown.events)} actions`)}
    ${tile(n(cg.breakdown.byKind.ai), 'by AI Triage & Remediation')}
    ${tile(n(cg.breakdown.byKind.fusion), 'by Fusion')}
    ${cg.pool?.available != null ? tile(n(cg.pool.available), 'left in the tenant', cg.pool.total ? `of ${n(cg.pool.total)}` : '') : ''}
  </div>
  ${cg.budgets.length ? `<h2>Budgets (Light Credit Guard)</h2>
  <table><thead><tr><th>Budget</th><th>On</th><th class="r">Used</th><th class="r">Budget</th><th style="width:22%">Used</th><th>State</th></tr></thead><tbody>
    ${cg.budgets.map((b) => `<tr><td>${b.kind === 'ai' ? 'AI Triage &amp; Remediation' : b.kind === 'fusion' ? 'Fusion' : 'All credits'} · ${n(b.days)} days</td><td>${b.scope === 'tenant' ? 'Whole tenant' : `${esc(b.scope[0].toUpperCase() + b.scope.slice(1))}: ${esc(b.target?.label)}`}</td><td class="r">${n(b.used)}</td><td class="r">${n(b.credits)}</td><td><div class="bar"><i style="width:${Math.min(100, b.pct)}%"></i></div></td><td class="${b.state === 'ok' ? 'ok' : b.state === 'warn' ? 'warn' : 'bad'}">${{ ok: 'Within budget', warn: 'Near the budget', over: 'Used up', restricted: 'Restricted' }[b.state]}</td></tr>`).join('')}
  </tbody></table>` : ''}` : ''}

  <footer>Made by ${esc(by)} in ${esc(orgName)} on ${esc(now.toUTCString())}. Figures come from the customer’s Checkmarx One tenant; hours saved use ${n(rates?.triageMinutes ?? 20)} minutes per finding triaged and ${n(rates?.fixMinutes ?? 120)} minutes per fix.</footer>
</main></body></html>`;
}
