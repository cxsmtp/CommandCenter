// Insights: where every POV the viewer can see is heading, what moved, who carries what, and what stands in the way.
// One screen, after the best revenue and presales tools: the figures with their week's change at the top; then
// what needs attention, the forecast and what ends soon, and the team (workload, roll-ups, capabilities). The lists
// scroll inside their own panel, so the page itself does not.
import { esc, fmt, api, local, day, openDialog, closeDialog, attempt, acvText } from '../core.js';

const ui = local.get('cc.insights', {});
const save = () => local.set('cc.insights', ui);
const rerender = () => document.dispatchEvent(new CustomEvent('cc:rerender'));

/** A small line of the last 30 days. */
function spark(values, tone = '') {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length < 2) return '';
  const min = Math.min(...v);
  const max = Math.max(...v);
  const pts = v.map((x, i) => `${((i / (v.length - 1)) * 100).toFixed(1)},${(28 - ((x - min) / (max - min || 1)) * 24 - 2).toFixed(1)}`).join(' ');
  return `<svg class="spark ${tone}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
/** The change since last week, coloured by whether up is good. */
function delta(now, before, { upGood = true, money = null } = {}) {
  if (before === null || before === undefined || now === null || now === undefined) return '<span class="kd muted">no week to compare yet</span>';
  const d = Math.round((now - before) * 10) / 10;
  if (!d) return '<span class="kd muted">same as last week</span>';
  const good = d > 0 === upGood;
  return `<span class="kd ${good ? 'ok-t' : 'bad-t'}">${d > 0 ? '▲' : '▼'} ${money ? money(Math.abs(d)) : fmt(Math.abs(d))} since last week</span>`;
}

export async function renderInsights(main, { crumbs }) {
  crumbs('<h2 style="font-size:16px">Insights</h2>');
  const q = new URLSearchParams();
  if (ui.region) q.set('region', ui.region);
  const d = await api(`/insights?${q}`);
  const t = d.totals;
  const m = d.more;
  const rv = d.revenue;
  const before = m.trend.before;
  const series = m.trend.series;
  const cur = (n) => `${rv.currency === 'USD' ? '$' : `${rv.currency} `}${n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : fmt(Math.round(n))}`;
  const regions = [...new Set([...d.regions, ...d.tenantRegions])];
  // Each POV opens its score, line by line, in place; the POV itself is one click on from there.
  const go = (id) => `#/opp/${encodeURIComponent(id)}" data-pov="${esc(id)}`;
  const pill = (s) => (s === null || s === undefined ? '<span class="muted">—</span>' : `<span class="sc ${s >= 70 ? 'ok' : s >= 40 ? 'warn' : 'bad'}">${s}</span>`);

  // ——— The figures ———
  const kpis = [
    { label: 'Likely to succeed', hint: 'Running POVs Kendra scores 70 or more: on pace, must-haves moving, the tenant in use', value: t.likely, tone: 'ok', d: delta(t.likely, before?.likely), sp: spark(series.map((x) => x.likely), 'ok') },
    { label: 'At risk', hint: 'Running POVs Kendra scores 40 to 69: could go either way', value: t.atRisk, tone: 'warn', d: delta(t.atRisk, before?.atRisk, { upGood: false }), sp: spark(series.map((x) => x.atRisk), 'warn') },
    { label: 'Expected successes', hint: 'The sum of every running POV’s chance of success, as Kendra scores it', value: fmt(t.expectedWins), tone: '', d: delta(t.expectedWins, before?.expected), sp: spark(series.map((x) => x.expected)) },
    rv.linked
      ? { label: 'Amount at stake', hint: `The opportunity amounts from the Salesforce report imported ${rv.reportAt ? day(rv.reportAt) : ''}, each weighted by its POV’s chance of success. Kendra does not read Salesforce: these are only as current as that report.`, value: cur(rv.weighted), tone: '', d: `<span class="kd muted">from the report imported ${rv.reportAt ? esc(day(rv.reportAt)) : ''}</span>`, sp: '' }
      : { label: 'Ending in 30 days', hint: 'Running POVs that end within a month', value: t.ending30, tone: '', d: `<span class="kd muted">${fmt(t.ending30Expected)} should succeed</span>`, sp: '' },
    { label: 'Technical win rate', hint: 'POVs marked successful, of those decided', value: m.outcomes.techWinRate === null ? '—' : `${m.outcomes.techWinRate}%`, tone: m.outcomes.techWinRate >= 70 ? 'ok' : m.outcomes.techWinRate === null ? '' : 'warn', d: `<span class="kd muted">${m.outcomes.decided} decided${m.outcomes.winAfterSuccess !== null ? ` · ${m.outcomes.winAfterSuccess}% won after` : ''}${m.outcomes.avgDays ? ` · ${m.outcomes.avgDays} d a POV` : ''}</span>`, sp: '' },
    ...(d.effectiveness.length ? [{ label: 'SEs up to date', hint: 'SEs with every POV up to date today: task link, closing quarter, dates, notes, next meeting, tenant', value: `${d.effectiveness.filter((e) => e.ok).length}/${d.effectiveness.length}`, tone: d.effectiveness.every((e) => e.ok) ? 'ok' : 'warn', d: `<span class="kd muted">${d.effectiveness.reduce((t, e) => t + e.items, 0)} things to update</span>`, sp: '' }] : []),
    { label: 'Critical gaps', hint: 'Problems that need someone now', value: t.critical, tone: t.critical ? 'bad' : 'ok', d: delta(t.critical, before?.critical, { upGood: false }), sp: spark(series.map((x) => x.critical), t.critical ? 'bad' : 'ok') },
  ];

  // ——— Needs attention ———
  const leftTab = ['risk', 'movers', 'gaps'].includes(ui.left) ? ui.left : 'risk';
  const atRiskHtml = d.atRisk.map((r) => `<a class="irow" href="${go(r.id)}">${pill(r.score)}<span class="grow"><b>${esc(r.customer)}</b><span class="small muted">${esc(r.owner)}${r.daysLeft !== null ? ` · ${r.daysLeft < 0 ? `${-r.daysLeft} d over` : `${r.daysLeft} d left`}` : ''}</span><span class="small why">${r.why.map(esc).join(' · ')}</span></span></a>`).join('') || '<p class="ok-t pad">Nothing at risk.</p>';
  const moversHtml = m.movers.map((x) => `<a class="irow" href="${go(x.id)}"><span class="mv ${x.delta > 0 ? 'ok-t' : 'bad-t'}">${x.delta > 0 ? '▲' : '▼'}${Math.abs(x.delta)}</span><span class="grow"><b>${esc(x.customer)}</b><span class="small muted">${esc(x.owner)} · ${x.from} → ${x.to}</span>${x.why ? `<span class="small why">${esc(x.why)}</span>` : ''}</span></a>`).join('') || `<p class="muted pad">${m.trend.since ? 'No POV moved by 5 points or more since last week.' : 'Movers show once a week of readings is kept (one is taken every day).'}</p>`;
  const gapsHtml = d.commonGaps.map((g) => `<details class="igap"><summary class="irow"><span class="dot ${g.level}"></span><span class="grow">${esc(g.text)}</span><b class="num">${g.count}</b></summary>${(g.povs ?? []).map((p) => `<a class="irow sub" href="${go(p.id)}"><span class="grow">${esc(p.customer)}</span><span class="small muted">${esc(p.owner)}</span></a>`).join('')}</details>`).join('') || '<p class="ok-t pad">No gaps right now.</p>';

  // ——— Forecast ———
  const c = m.categories;
  const n = Math.max(1, c.commit.count + c.best.count + c.pipeline.count);
  const catRow = (k, label, tone, x) => `<div class="cat"><span class="cl"><i class="${tone}"></i>${label}</span><b>${x.count}</b><span class="muted small">${rv.linked && x.amount ? cur(x.amount) : ''}</span></div>`;
  const midTab = ['closing', 'quarter'].includes(ui.mid) ? ui.mid : 'ending';
  const ql = (q) => (q ? `${q.slice(5)} ${q.slice(0, 4)}` : 'No closing quarter');
  const quarterHtml = d.byQuarter.length ? `<table class="itable"><thead><tr><th>Closes</th><th class="n">POVs</th><th class="n" title="The sum of each POV’s chance of success">Exp.</th><th class="n" title="The ACV the SEs gave, and below it weighted by each POV’s chance of success">ACV</th>${rv.linked ? '<th class="n">Amount</th>' : ''}</tr></thead><tbody>${d.byQuarter.map((g) => `<tr><td><details class="qd"><summary><b class="${g.quarter ? '' : 'warn-t'}">${esc(ql(g.quarter))}</b>${g.late ? ` <span class="small bad-t">${g.late} late</span>` : ''}</summary>${g.list.map((x) => `<a class="irow sub" href="${go(x.id)}"><span class="grow">${esc(x.customer)}</span><span class="small muted">${esc(x.owner)}</span>${pill(x.score)}</a>`).join('')}</details></td><td class="n">${g.povs}</td><td class="n">${fmt(g.expected)}</td><td class="n">${g.acv ? `<b>${acvText(g.acv)}</b><div class="small muted" title="Weighted by each POV’s chance of success">${acvText(Math.round(g.acvWeighted / 1000) * 1000)} wtd</div>` : '—'}</td>${rv.linked ? `<td class="n">${g.amount ? cur(g.amount) : '—'}</td>` : ''}</tr>`).join('')}</tbody></table>` : '<p class="muted pad">No open POV yet.</p>';
  const closingHtml = (m.closing ?? []).map((e) => `<a class="irow" href="${go(e.id)}"><span class="when"><b>${e.daysToClose}</b><span>d</span></span><span class="grow"><b>${esc(e.customer)}</b><span class="small muted">${esc(e.owner)} · closes ${esc(day(e.closeDate))}${e.endDate ? ` · <span class="${e.povAfterClose ? 'warn-t' : ''}">POV ${e.povAfterClose ? 'ends after, on' : 'ends'} ${esc(day(e.endDate))}</span>` : ''}${rv.linked && e.amount ? ` · ${cur(e.amount)}` : ''}</span></span>${pill(e.score)}</a>`).join('') || '<p class="muted pad">No open deal closes in Salesforce in the next 30 days. Close dates come from Salesforce reports, or as typed on a POV.</p>';
  const endingHtml = m.ending.map((e) => `<a class="irow" href="${go(e.id)}"><span class="when"><b>${e.daysLeft}</b><span>d</span></span><span class="grow"><b>${esc(e.customer)}</b><span class="small muted">${esc(e.owner)} · ${esc(day(e.endDate))}${e.closeDate ? ` · <span class="${e.closeDate < e.endDate ? 'warn-t' : ''}" title="${e.closeDate < e.endDate ? 'Salesforce closes before the POV ends' : 'Salesforce close date'}">closes ${esc(day(e.closeDate))}</span>` : ''} · ${e.met}/${e.total} criteria${rv.linked && e.amount ? ` · ${cur(e.amount)}` : ''}</span></span>${pill(e.score)}</a>`).join('') || '<p class="muted pad">No POV ends in the next 30 days.</p>';

  // ——— Team ———
  const rightTab = ['eff', 'load', 'rollup', 'caps'].includes(ui.right) ? ui.right : 'eff';
  const effHtml = d.effectiveness.length
    ? `<table class="itable"><thead><tr><th>SE</th><th class="n" title="Effectiveness, 0–100: open for what makes it up">Score</th><th style="min-width:96px" title="${esc(d.effectivenessParts.map((p) => `${p.label} (${p.weight}%)`).join(' · '))}">Made of</th><th class="n" title="Every POV up to date today">Today</th><th class="n" title="Days in a row with every POV up to date">Streak</th></tr></thead><tbody>${d.effectiveness
        .map(
          (e) => `<tr class="click" data-se="${esc(e.id)}" tabindex="0"><td><b>${esc(e.name)}</b>${e.badges.length ? ` <span class="bdg" title="${esc(e.badges.map((b) => `${b.label}${b.times > 1 ? ` ×${b.times}` : ''}`).join(', '))}">${e.badges.map((b) => b.icon).join('')}</span>` : ''}<div class="small muted">${e.running} running${e.late ? ` · <span class="bad-t">${e.late} late</span>` : ''}</div></td><td class="n">${pill(e.score)}${spark(e.trend)}</td><td><div class="effbar">${e.parts.map((p) => `<i class="${p.score === null ? 'na' : p.score >= 70 ? 'ok' : p.score >= 40 ? 'warn' : 'bad'}" style="flex:${p.weight}" title="${esc(p.label)}: ${p.score ?? 'nothing to judge'}"></i>`).join('')}</div></td><td class="n">${e.ok ? '<span class="ok-t">✓</span>' : `<span class="bad-t" title="Things to update today">${e.items}</span>`}</td><td class="n">${e.streak ? `${e.streak} d` : '—'}</td></tr>`,
        )
        .join('')}</tbody></table><p class="small muted pad">Open an SE for what makes up their score, POV by POV. Every POV up to date for 2 weeks, 4 weeks, a quarter, 6 and 9 months and a year earns a badge.</p>`
    : '<p class="muted pad">Nobody you see carries a POV yet.</p>';
  const LOAD = { stretched: ['bad', 'Stretched'], busy: ['warn', 'Busy'], room: ['ok', 'Has room'] };
  const loadHtml = `<table class="itable"><thead><tr><th>SE</th><th class="n" title="POVs running">Running</th><th class="n" title="Ending within 14 days">≤14 d</th><th class="n" title="Must-haves still open">Musts</th><th class="n" title="Average score of their running POVs">Score</th><th></th></tr></thead><tbody>${m.workload.map((w) => `<tr><td><b>${esc(w.name)}</b>${w.critical ? `<span class="crit" title="Critical gaps in their POVs">${w.critical}</span>` : ''}</td><td class="n">${w.running}</td><td class="n">${w.endingSoon}</td><td class="n">${w.openMust}</td><td class="n">${pill(w.avgScore)}</td><td><span class="badge ${LOAD[w.load][0]}">${LOAD[w.load][1]}</span></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nobody carries a POV.</td></tr>'}</tbody></table>`;
  const BY = [['region', 'Region'], ['team', 'Team'], ['se', 'SE'], ['tenant', 'Tenant region']];
  const by = BY.some(([k]) => k === ui.by) ? ui.by : 'region';
  const rows = { region: d.byRegion, team: d.byTeam, se: d.bySe, tenant: d.byTenantRegion }[by];
  const obar = (g) => {
    const s = Math.max(1, g.likely + g.atRisk + g.unlikely);
    return `<div class="obar" title="${g.likely} likely · ${g.atRisk} at risk · ${g.unlikely} unlikely"><span class="ok" style="flex:${g.likely / s}"></span><span class="warn" style="flex:${g.atRisk / s}"></span><span class="bad" style="flex:${g.unlikely / s}"></span></div>`;
  };
  const rollHtml = `<div class="seg mini" role="group" aria-label="Group by">${BY.map(([k, l]) => `<button data-by="${k}" aria-pressed="${by === k}">${l}</button>`).join('')}</div>
    <table class="itable"><thead><tr><th></th><th class="n">POVs</th><th style="min-width:110px">Outlook</th><th class="n" title="The sum of each POV’s chance of success">Exp. successes</th>${rv.linked ? '<th class="n" title="From the imported Salesforce report">Amount (report)</th>' : ''}<th class="n">Won/lost</th><th class="n">Critical</th></tr></thead><tbody>${rows.map((g) => `<tr><td><b>${esc(g.name)}</b></td><td class="n">${g.povs}</td><td>${obar(g)}</td><td class="n">${fmt(g.expected)}</td>${rv.linked ? `<td class="n">${g.pipeline ? cur(g.pipeline) : '—'}</td>` : ''}<td class="n">${g.won}/${g.lost}</td><td class="n ${g.critical ? 'bad-t' : ''}">${g.critical}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nothing yet.</td></tr>'}</tbody></table>`;
  const capsHtml = m.capabilities.map((x) => `<div class="caprow" title="${x.met} met of ${x.tested} tested in ${x.povs} POV${x.povs === 1 ? '' : 's'}${x.missed ? `, ${x.missed} not met` : ''}"><span class="grow">${esc(x.name)}<span class="small muted"> · ${x.povs} POV${x.povs === 1 ? '' : 's'}</span></span><span class="capbar"><i class="${x.rate >= 70 ? 'ok' : x.rate >= 40 ? 'warn' : 'bad'}" style="width:${Math.max(3, x.rate)}%"></i></span><b class="num">${x.rate}%</b></div>`).join('') || '<p class="muted pad">No success criteria tested yet.</p>';

  main.innerHTML = `<div class="ins2">
    <div class="ins2-bar"><span class="muted small">Kendra scores each POV’s chance of technical success from its pace against its end date, its must-haves, the tenant’s activity, customer engagement and its gaps, and says why. It is not a sales forecast.${rv.linked ? ` Amounts are from the Salesforce report imported ${rv.reportAt ? esc(day(rv.reportAt)) : ''}; Kendra does not read Salesforce.` : ''}${m.trend.since ? ` Changes are since ${esc(day(m.trend.since))}.` : ''}</span><button class="btn sm" id="iHow" type="button">How the score works</button><span class="spacer"></span>
      <select id="iRegion" aria-label="Region"><option value="">Every region</option>${regions.map((r) => `<option ${ui.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
    <div class="kpis">${kpis.map((k) => `<div class="kpi ${k.tone}" title="${esc(k.hint)}"><span class="kl">${k.label}</span><b class="kv">${k.value}</b>${k.d}${k.sp}</div>`).join('')}</div>
    <div class="ins2-grid">
      <section class="panel ipanel"><div class="head"><h3>Needs attention</h3></div>
        <div class="itabs" role="tablist">${[['risk', `At risk or unlikely <span>${d.atRisk.length}</span>`], ['movers', `Movers <span>${m.movers.length}</span>`], ['gaps', `Gaps <span>${d.commonGaps.length}</span>`]].map(([k, l]) => `<button role="tab" data-left="${k}" aria-selected="${leftTab === k}">${l}</button>`).join('')}</div>
        <div class="ibody">${{ risk: atRiskHtml, movers: moversHtml, gaps: gapsHtml }[leftTab]}</div></section>
      <section class="panel ipanel"><div class="head"><h3 title="Kendra’s own score of each POV, not a sales forecast">Where the POVs are heading</h3><span class="small muted">${n === 1 && !c.commit.count && !c.best.count && !c.pipeline.count ? '' : `${c.commit.count + c.best.count + c.pipeline.count} POVs scored`}</span></div>
        <div class="fbar" role="img" aria-label="${c.commit.count} likely to succeed, ${c.best.count} at risk, ${c.pipeline.count} unlikely"><span class="ok" style="flex:${c.commit.count / n}"></span><span class="warn" style="flex:${c.best.count / n}"></span><span class="bad" style="flex:${c.pipeline.count / n}"></span></div>
        <div class="cats">${catRow('commit', 'Likely to succeed', 'ok', c.commit)}${catRow('best', 'At risk', 'warn', c.best)}${catRow('pipeline', 'Unlikely', 'bad', c.pipeline)}</div>
        <div class="itabs" role="tablist">${[['ending', `Ending ≤30 d <span>${m.ending.length}</span>`], ['closing', `Closing ≤30 d <span>${(m.closing ?? []).length}</span>`], ['quarter', 'By quarter']].map(([k, l]) => `<button role="tab" data-mid="${k}" aria-selected="${midTab === k}">${l}</button>`).join('')}</div>
        <div class="ibody">${{ closing: closingHtml, quarter: quarterHtml, ending: endingHtml }[midTab]}</div></section>
      <section class="panel ipanel"><div class="head"><h3>Team</h3></div>
        <div class="itabs" role="tablist">${[['eff', 'SE effectiveness'], ['load', 'Workload'], ['rollup', 'Roll-up'], ['caps', 'Capabilities']].map(([k, l]) => `<button role="tab" data-right="${k}" aria-selected="${rightTab === k}">${l}</button>`).join('')}</div>
        <div class="ibody">${{ eff: effHtml, load: loadHtml, rollup: rollHtml, caps: `<p class="small muted pad" style="padding-bottom:4px">How often each capability is proven where it is tested: the lowest stall POVs.</p>${capsHtml}` }[rightTab]}</div></section>
    </div></div>`;
  for (const b of main.querySelectorAll('[data-mid]')) b.addEventListener('click', () => ((ui.mid = b.dataset.mid), save(), rerender()));
  for (const b of main.querySelectorAll('[data-left]')) b.addEventListener('click', () => ((ui.left = b.dataset.left), save(), rerender()));
  for (const b of main.querySelectorAll('[data-right]')) b.addEventListener('click', () => ((ui.right = b.dataset.right), save(), rerender()));
  for (const b of main.querySelectorAll('[data-by]')) b.addEventListener('click', () => ((ui.by = b.dataset.by), save(), rerender()));
  main.querySelector('#iHow').addEventListener('click', () => howScore(d.scoreRules, d.effectivenessParts, d.badges));
  main.addEventListener('click', (e) => {
    const a = e.target.closest('[data-pov]');
    if (a && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      povDrill(a.dataset.pov);
    }
    const se = e.target.closest('[data-se]');
    if (se) seDrill(se.dataset.se);
  });
  main.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.dataset?.se && seDrill(e.target.dataset.se));
  main.querySelector('#iRegion').addEventListener('change', (e) => ((ui.region = e.target.value), save(), rerender()));
}

const tone = (s) => (s === null || s === undefined ? '' : s >= 70 ? 'ok' : s >= 40 ? 'warn' : 'bad');
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** How a POV's score and an SE's effectiveness are made, rule by rule. */
function howScore(rules, parts, badges) {
  openDialog(`<div class="dbody"><h2>How the scores work</h2>
    <h3 class="dh">A POV’s chance of technical success</h3>
    <p class="muted small">Every running POV starts at <b>50</b>. Each rule below adds or takes points; the result is kept between 0 and 100. Open any POV in Insights to see its own lines.</p>
    <div class="rules">${rules.map((r) => `<div><b>${esc(r.factor)}</b><ul>${r.rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
    <h3 class="dh">An SE’s effectiveness</h3>
    <p class="muted small">Five parts, each 0–100 and averaged over the SE’s POVs, then weighed. A part with nothing to judge is left out and the others weigh more.</p>
    <table class="itable"><thead><tr><th>Part</th><th class="n">Weight</th><th>How it is scored</th></tr></thead><tbody>${parts.map((p) => `<tr><td><b>${esc(p.label)}</b></td><td class="n">${p.weight}%</td><td class="small">${esc(p.how)}</td></tr>`).join('')}</tbody></table>
    <h3 class="dh">Streaks and badges</h3>
    <p class="muted small">Each working day at the end of the day, Kendra checks that every open POV of each SE is up to date. Days in a row up to date make a streak: ${badges.map((b) => `${b.icon} ${esc(b.label)} (${b.days} days)`).join(' · ')}.</p>
    <div class="dialog-actions"><button class="btn primary" data-close>Close</button></div></div>`, { wide: true });
  document.querySelector('#dialog [data-close]').addEventListener('click', closeDialog);
}

/** One POV's score, line by line: from 50, each thing that moved it, to the score; and what stands in its way. */
async function povDrill(id) {
  const p = await attempt(() => api(`/insights/pov/${encodeURIComponent(id)}`));
  if (!p) return;
  const pr = p.prediction ?? {};
  const ex = pr.explain;
  const lines = ex
    ? `<table class="itable waterfall"><thead><tr><th>What Kendra looked at</th><th class="n">Points</th></tr></thead><tbody>
      <tr><td class="muted">Every running POV starts at</td><td class="n"><b>50</b></td></tr>
      ${ex.lines.map((l) => `<tr><td>${l.factor ? `<span class="small muted">${esc(l.factor)} · </span>` : ''}${esc(l.text)}</td><td class="n ${l.effect > 0 ? 'ok-t' : l.effect < 0 ? 'bad-t' : 'muted'}">${l.effect ? signed(l.effect) : 'no change'}</td></tr>`).join('')}
      ${ex.capped ? `<tr><td class="muted">Kept between 0 and 100 (the lines add up to ${ex.raw})</td><td class="n"></td></tr>` : ''}
      <tr class="total"><td><b>Score</b> · ${esc(pr.label)}</td><td class="n"><span class="sc ${tone(pr.score)}">${pr.score}</span></td></tr></tbody></table>`
    : `<p>${esc(pr.label ?? '')}${pr.drivers?.[0] ? ` — ${esc(pr.drivers[0].text)}` : ''}</p>`;
  const gaps = (p.gaps ?? []).filter((g) => g.level !== 'info');
  openDialog(`<div class="dbody"><h2>${esc(p.customer)} <span class="muted small">${esc(p.owner)}</span></h2>
    ${lines}
    ${p.compliance.length ? `<h3 class="dh">To update today (${p.compliance.length})</h3><ul class="todo">${p.compliance.map((c) => `<li><span class="dot ${c.level}"></span><b>${esc(c.action)}</b> <span class="small muted">— ${esc(c.text)}</span> <a href="#/opp/${esc(p.id)}/${esc(c.tab)}" data-close>Open</a></li>`).join('')}</ul>` : '<p class="ok-t small">Everything on this POV is up to date today.</p>'}
    ${gaps.length ? `<h3 class="dh">In its way</h3><ul class="todo">${gaps.map((g) => `<li><span class="dot ${g.level}"></span>${esc(g.text)} <span class="small muted">— ${esc(g.fix)}</span></li>`).join('')}</ul>` : ''}
    <div class="dialog-actions"><button class="btn" data-close>Close</button><a class="btn primary" href="#/opp/${esc(p.id)}" data-close>Open the POV</a></div></div>`, { wide: true });
  for (const b of document.querySelectorAll('#dialog [data-close]')) b.addEventListener('click', closeDialog);
}

/** One SE's effectiveness, part by part and POV by POV, with their streak, badges and the email they get. */
async function seDrill(id) {
  const s = await attempt(() => api(`/insights/se/${encodeURIComponent(id)}`));
  if (!s) return;
  const held = new Map(s.badges.map((b) => [b.key, b]));
  openDialog(`<div class="dbody"><h2>${esc(s.name)} <span class="sc ${tone(s.score)}">${s.score ?? '—'}</span></h2>
    <p class="muted small">Effectiveness from five parts, each averaged over their POVs and weighed. ${s.ok ? '<span class="ok-t">Every POV up to date today.</span>' : `<span class="bad-t">${s.povs.reduce((t, p) => t + p.items.length, 0)} thing${s.povs.reduce((t, p) => t + p.items.length, 0) === 1 ? '' : 's'} to update today.</span>`}</p>
    <div class="badges">${s.allBadges.map((b) => `<span class="bd ${held.has(b.key) ? 'on' : ''}" title="${esc(b.label)}: ${b.days} days in a row up to date${held.get(b.key)?.times > 1 ? ` (×${held.get(b.key).times})` : ''}">${b.icon}<small>${esc(b.label.replace(' streak', ''))}</small></span>`).join('')}<span class="small muted" style="align-self:center">Streak ${s.streak} d · best ${s.best} d</span></div>
    ${s.parts.map((p) => `<details class="effpart" ${p.score !== null && p.score < 70 ? 'open' : ''}><summary><span class="grow"><b>${esc(p.label)}</b> <span class="small muted">${p.weight}%</span></span><span class="sc ${tone(p.score)}">${p.score ?? '—'}</span></summary><p class="small muted">${esc(p.how)}</p>${p.lines.length ? `<table class="itable"><tbody>${p.lines.map((l) => `<tr><td><a href="#/opp/${esc(l.id)}" data-close>${esc(l.customer)}</a><div class="small muted">${esc(l.text)}</div></td><td class="n"><span class="sc ${tone(l.points)}">${l.points}</span></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Nothing to judge yet.</p>'}</details>`).join('')}
    <div class="dialog-actions"><button class="btn" data-close>Close</button><button class="btn" id="seMailPrev">${s.mailOn ? 'Preview today’s email' : 'Preview the email (off for this team)'}</button></div></div>`, { wide: true });
  for (const b of document.querySelectorAll('#dialog [data-close]')) b.addEventListener('click', closeDialog);
  document.querySelector('#seMailPrev').addEventListener('click', () => mailPreview(`kind=se&id=${encodeURIComponent(s.id)}`));
}

/** An email as it will be sent. */
export async function mailPreview(query) {
  const m = await attempt(() => api(`/daily-mail/preview?${query}`));
  if (!m) return;
  openDialog(`<div class="dbody"><h2>${esc(m.subject)}</h2><iframe class="mailprev" sandbox="" title="The email"></iframe><div class="dialog-actions"><button class="btn primary" data-close>Close</button></div></div>`, { wide: true });
  document.querySelector('#dialog .mailprev').srcdoc = m.html;
  document.querySelector('#dialog [data-close]').addEventListener('click', closeDialog);
}
