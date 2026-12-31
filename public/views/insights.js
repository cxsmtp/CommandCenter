// Insights: where every POV the viewer can see stands, what moved, who carries what, and what stands in the way.
// Every figure is a count, or a ratio with its n, from the records (criteria, dates, results, meetings, the tenant):
// no points, no weights, no probabilities. Each opens the POVs it is counted from.
import { oppTitle, esc, fmt, api, local, day, openDialog, closeDialog, attempt, acvText } from '../core.js';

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
/** The change in a count since the reading a week ago. */
function delta(now, before, { upGood = true } = {}) {
  if (before === null || before === undefined) return '<span class="kd muted" title="No reading from a week ago to compare with yet">&nbsp;</span>';
  const d = now - before;
  if (!d) return '<span class="kd muted">same as a week ago</span>';
  return `<span class="kd ${d > 0 === upGood ? 'ok-t' : 'bad-t'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)} since a week ago</span>`;
}
const pill = (s) => (s?.label ? `<span class="spill ${esc(s.tone ?? '')}">${esc(s.label)}</span>` : '<span class="muted">—</span>');
const RUN = [['proven', 'Proven', 'ok'], ['in-progress', 'In progress', 'mid'], ['behind', 'Behind', 'warn'], ['blocked', 'Blocked', 'bad'], ['must-failed', 'Must-have not met', 'bad']];
const sbar = (st) => {
  const n = Math.max(1, RUN.reduce((t, [k]) => t + (st[k] ?? 0), 0));
  return `<div class="obar" title="${RUN.map(([k, l]) => `${st[k] ?? 0} ${l.toLowerCase()}`).join(' · ')}">${RUN.map(([k, , t]) => `<span class="${t}" style="flex:${(st[k] ?? 0) / n}"></span>`).join('')}</div>`;
};
const ratio = (ok, n) => (n ? `${ok}/${n}` : '—');

export async function renderInsights(main, { crumbs }) {
  crumbs('<h2 style="font-size:16px">Insights</h2>');
  const q = new URLSearchParams();
  if (ui.region) q.set('region', ui.region);
  const hereAt = location.hash;
  const d = await api(`/insights?${q}`);
  // Gone to another page while this one loaded: it is not drawn over that page.
  if (location.hash !== hereAt) return;
  const t = d.totals;
  const m = d.more;
  const rv = d.revenue;
  // The ACV column shows whenever a POV has an ACV (the same rule as the quarter table), Salesforce or not.
  const showAcv = rv.povs > 0;
  const before = m.trend.before;
  const series = m.trend.series;
  const cur = (n) => acvText(n) || '$0';
  const regions = d.regions ?? [];
  const go = (id) => `#/opp/${encodeURIComponent(id)}" data-pov="${esc(id)}`;
  const o = m.outcomes;

  // ——— The figures: counts of running POVs by status, and results recorded ———
  const kpi = (key, label, hint, tone, upGood) => ({ label, hint, value: t.status[key], tone: t.status[key] ? tone : '', d: delta(t.status[key], before?.[key], { upGood }), sp: spark(series.map((x) => x[key]), tone) });
  const kpis = [
    kpi('proven', 'Proven', 'Running POVs with every must-have met (with no must-haves: every criterion)', 'ok', true),
    kpi('in-progress', 'In progress', 'Running POVs not proven, with nothing past its date: no verdict', '', true),
    kpi('behind', 'Behind', 'Running past the end date, or a criterion past its planned date unmet', 'warn', false),
    kpi('blocked', 'Blocked', 'No tenant connected, the tenant unreadable for over a day, its licence ended, no criteria or no end date', 'bad', false),
    kpi('must-failed', 'Must-have not met', 'Running POVs with a must-have marked not met', 'bad', false),
    { label: 'Awaiting result', hint: 'POVs completed with no result recorded yet', value: t.awaiting, tone: t.awaiting ? 'warn' : '', d: '<span class="kd muted">completed, not marked</span>', sp: '' },
    { label: 'Technical success', hint: 'POVs marked successful of those whose result was recorded in the last 12 months, by the day it was recorded. The range is where the true rate lies 95 times in 100, given how few results there are.', value: o.decided ? `${o.successful}/${o.decided}` : '—', tone: '', d: `<span class="kd muted">${o.decided ? `${o.rate}% · range ${o.range[0]}–${o.range[1]}%` : 'no result in 12 months'}${o.noResult ? ` · ${o.noResult} with no result` : ''}</span>`, sp: '' },
  ];

  // ——— Needs attention ———
  const leftTab = ['attention', 'movers', 'gaps'].includes(ui.left) ? ui.left : 'attention';
  const attentionHtml = d.attention.map((r) => `<a class="irow" href="${go(r.id)}">${pill(r)}<span class="grow"><b>${esc(oppTitle(r))}</b><span class="small muted">${esc(r.owner)}${r.daysLeft !== null && r.daysLeft !== undefined ? ` · ${r.daysLeft < 0 ? `${-r.daysLeft} d over` : `${r.daysLeft} d left`}` : ''}</span><span class="small why">${r.why.map(esc).join(' · ')}</span></span></a>`).join('') || '<p class="ok-t pad">Nothing blocked, behind or waiting for a result.</p>';
  const trendNote = m.trend.since ? `<p class="small muted pad" style="padding-bottom:0">Since ${esc(day(m.trend.since))}: ${m.trend.started} started · ${m.trend.closed.length} closed${m.trend.closed.length ? ` (${m.trend.closed.map((c) => `${esc(c.customer)}: ${esc(c.label)}`).join(', ')})` : ''}.</p>` : '';
  const moversHtml = `${trendNote}${m.movers.map((x) => `<a class="irow" href="${go(x.id)}">${pill({ label: x.toLabel, tone: x.tone })}<span class="grow"><b>${esc(oppTitle(x))}</b><span class="small muted">${esc(x.owner)} · was ${esc((d.statuses.find((s) => s.key === x.from) ?? {}).label ?? x.from)}</span>${x.why ? `<span class="small why">${esc(x.why)}</span>` : ''}</span></a>`).join('') || `<p class="muted pad">${m.trend.since ? 'No POV changed status since then.' : `Changes show once a week of readings is kept (one is taken every day${m.trend.firstDay ? `, from ${esc(day(m.trend.firstDay))}` : ''}).`}</p>`}`;
  const gapsHtml = d.commonGaps.map((g) => `<details class="igap"><summary class="irow"><span class="dot ${g.level}"></span><span class="grow">${esc(g.text)}</span><b class="num" title="POVs">${g.count}</b></summary>${(g.povs ?? []).map((p) => `<a class="irow sub" href="${go(p.id)}"><span class="grow">${esc(oppTitle(p))}</span><span class="small muted">${esc(p.owner)}</span></a>`).join('')}</details>`).join('') || '<p class="ok-t pad">No gaps right now.</p>';

  // ——— Where the running POVs stand ———
  const midTab = ['closing', 'quarter'].includes(ui.mid) ? ui.mid : 'ending';
  const ql = (x) => (x ? `${x.slice(5)} ${x.slice(0, 4)}` : 'No closing quarter');
  const quarterHtml = d.byQuarter.length ? `<table class="itable"><thead><tr><th>Closes</th><th class="n">POVs</th><th class="n" title="Proven or successful">Proven</th><th class="n" title="Behind, blocked or a must-have not met">Off track</th><th class="n" title="ACV open: ACV converted (USD) from Salesforce; below it, the ACV of the proven or successful ones">ACV open</th>${rv.linked ? '' : ''}</tr></thead><tbody>${d.byQuarter.map((g) => `<tr><td><details class="qd"><summary><b class="${g.quarter ? '' : 'warn-t'}">${esc(ql(g.quarter))}</b>${g.late ? ` <span class="small bad-t">${g.late} late</span>` : ''}</summary>${g.list.map((x) => `<a class="irow sub" href="${go(x.id)}"><span class="grow">${esc(oppTitle(x))}</span><span class="small muted">${esc(x.owner)}</span>${pill(x)}</a>`).join('')}</details></td><td class="n">${g.povs}</td><td class="n">${(g.status.proven ?? 0) + (g.status.successful ?? 0)}</td><td class="n">${(g.status.behind ?? 0) + (g.status.blocked ?? 0) + (g.status['must-failed'] ?? 0)}</td><td class="n">${g.acv ? `<b>${acvText(g.acv)}</b><div class="small muted" title="ACV of the proven or successful POVs">${acvText(g.acvProven) || '$0'} proven</div>` : '—'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted pad">No open POV yet.</p>';
  const closingHtml = (m.closing ?? []).map((e) => `<a class="irow" href="${go(e.id)}"><span class="when"><b>${e.daysToClose}</b><span>d</span></span><span class="grow"><b>${esc(oppTitle(e))}</b><span class="small muted">${esc(e.owner)} · closes ${esc(day(e.closeDate))}${e.endDate ? ` · <span class="${e.povAfterClose ? 'warn-t' : ''}">POV ${e.povAfterClose ? 'ends after, on' : 'ends'} ${esc(day(e.endDate))}</span>` : ''}${rv.linked && e.amount ? ` · ${cur(e.amount)}` : ''}</span></span>${pill(e)}</a>`).join('') || '<p class="muted pad">No open deal closes in Salesforce in the next 30 days. Close dates come from Salesforce reports, or as typed on a POV.</p>';
  const endingHtml = m.ending.map((e) => `<a class="irow" href="${go(e.id)}"><span class="when"><b>${e.daysLeft}</b><span>d</span></span><span class="grow"><b>${esc(oppTitle(e))}</b><span class="small muted">${esc(e.owner)} · ${esc(day(e.endDate))} · ${e.met}/${e.total} criteria${rv.linked && e.amount ? ` · ${cur(e.amount)}` : ''}</span></span>${pill(e)}</a>`).join('') || '<p class="muted pad">No POV ends in the next 30 days.</p>';
  const runN = RUN.reduce((x, [k]) => x + (t.status[k] ?? 0), 0);

  // ——— Team ———
  const rightTab = ['eff', 'load', 'rollup', 'caps', 'focus'].includes(ui.right) ? ui.right : 'eff';
  const parts = d.effectivenessParts;
  const effHtml = d.effectiveness.length
    ? `<div class="table-wrap"><table class="itable"><thead><tr><th>SE</th>${parts.map((p) => `<th class="n" title="${esc(p.how)}">${esc(p.label)}</th>`).join('')}<th class="n" title="Days in a row with every POV up to date">Streak</th></tr></thead><tbody>${d.effectiveness
        .map((e) => `<tr class="click" data-se="${esc(e.id)}" tabindex="0"><td><b>${esc(e.name)}</b><div class="small muted">${e.running} running</div></td>${e.parts.map((p) => `<td class="n">${ratio(p.ok, p.n)}</td>`).join('')}<td class="n">${e.streak ? `${e.streak} d` : '—'}</td></tr>`)
        .join('')}</tbody></table></div><p class="small muted pad">Each figure is how many of the SE’s POVs, of how many: never a score, so nobody is ranked on a number they cannot check. Open an SE for the POVs behind each.</p>`
    : '<p class="muted pad">Nobody you see carries a POV yet.</p>';
  const loadHtml = `<table class="itable"><thead><tr><th>SE</th><th class="n" title="POVs running">Running</th><th class="n" title="Ending within 14 days">≤14 d</th><th class="n" title="Must-haves not met yet, in their running POVs">Musts open</th><th class="n">Behind</th><th class="n">Blocked</th><th class="n" title="Completed, no result recorded">Awaiting</th></tr></thead><tbody>${m.workload.map((w) => `<tr><td><b>${esc(w.name)}</b></td><td class="n">${w.running}</td><td class="n">${w.endingSoon}</td><td class="n">${w.openMust}</td><td class="n ${w.behind ? 'warn-t' : ''}">${w.behind}</td><td class="n ${w.blocked ? 'bad-t' : ''}">${w.blocked}</td><td class="n">${w.awaiting}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nobody carries a POV.</td></tr>'}</tbody></table>`;
  // Sales region: the one each person's team counts in (from the FTR command center, or as an Admin gave it in Settings →
  // Linked apps). Team: who they report to.
  const BY = [['region', 'Sales region'], ['team', 'Team'], ['se', 'SE']];
  const by = BY.some(([k]) => k === ui.by) ? ui.by : 'region';
  const rows = { region: d.byRegion, team: d.byTeam, se: d.bySe }[by];
  const rollHtml = `<div class="seg mini" role="group" aria-label="Group by">${BY.map(([k, l]) => `<button data-by="${k}" aria-pressed="${by === k}">${l}</button>`).join('')}</div>
    <table class="itable"><thead><tr><th></th><th class="n">Running</th><th style="min-width:110px">Status</th><th class="n" title="Successful of the results recorded in the last 12 months">Successful</th>${showAcv ? '<th class="n" title="ACV open: ACV converted (USD) of the POVs not won, lost or cancelled, nor closed in Salesforce">ACV open</th>' : ''}<th class="n">Won/lost</th></tr></thead><tbody>${rows.map((g) => `<tr><td><b>${esc(g.name)}</b></td><td class="n">${g.running}</td><td>${g.running ? sbar(g.status) : '<span class="muted small">—</span>'}</td><td class="n">${ratio(g.successful, g.decided)}</td>${showAcv ? `<td class="n">${g.pipeline ? cur(g.pipeline) : '—'}</td>` : ''}<td class="n">${g.won}/${g.lost}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nothing yet.</td></tr>'}</tbody></table>`;
  const capsHtml = m.capabilities.length
    ? `<p class="small muted pad" style="padding-bottom:4px">Capabilities from the catalogue, on finished POVs: met of met + not met. Open criteria are not counted; with fewer than 5 results a rate says little.</p>${m.capabilities.map((x) => `<div class="caprow" title="${x.met} met, ${x.missed} not met, in ${x.povs} POV${x.povs === 1 ? '' : 's'}"><span class="grow">${esc(x.name)}<span class="small muted"> · ${x.povs} POV${x.povs === 1 ? '' : 's'}</span></span><span class="capbar"><i class="${x.n < 5 ? 'na' : x.rate >= 70 ? 'ok' : x.rate >= 40 ? 'warn' : 'bad'}" style="width:${Math.max(3, x.rate)}%"></i></span><b class="num">${x.met}/${x.n}</b></div>`).join('')}`
    : '<p class="muted pad">No finished POV with criteria from the catalogue yet.</p>';

  // ——— POV focus: by the primary solution on the POV task in Salesforce ———
  const k$ = (n) => acvText(n || 0);
  const rate = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '—');
  const focusRows = d.byFocus ?? [];
  const focusHtml = focusRows.some((g) => g.solution)
    ? `<p class="small muted pad" style="padding-bottom:4px">The POVs by the <b>Primary Solution</b> on their POV task in Salesforce (Get Salesforce data brings it in). Proven: proven, successful or won, of the POVs finished. Won: won of won + lost. With fewer than 5 finished a rate says little.</p>
      <div class="table-wrap"><table class="itable"><thead><tr><th>Primary solution</th><th class="n">POVs</th><th class="n" title="Proven, successful or won, of the finished POVs">Proven</th><th class="n" title="Won of won + lost">Won</th><th class="n" title="ACV open: ACV converted (USD) of the POVs not won, lost or cancelled, nor closed in Salesforce">ACV open</th></tr></thead><tbody>
      ${focusRows.map((g) => `<tr><td><details><summary><b>${esc(g.solution || 'Not in Salesforce yet')}</b></summary><div class="small muted" style="margin:4px 0">${g.running} running · ACV won ${k$(g.acvWon)}${g.pairs.length ? ` · paired with ${g.pairs.slice(0, 3).map((p) => `${esc(p.name)} (${p.n})`).join(', ')}` : ''}</div>${g.list.map((x) => `<a class="irow" href="${go(x.id)}">${pill({ label: x.label || x.stage, tone: x.tone })}<span class="grow"><b>${esc(oppTitle(x))}</b><span class="small muted">${esc(x.owner)}${x.secondary ? ` · with ${esc(x.secondary)}` : ''}${x.acv ? ` · ${k$(x.acv)}` : ''}</span></span></a>`).join('')}</details></td>
        <td class="n">${g.povs}</td><td class="n" data-sort="${g.finished ? g.proven / g.finished : -1}" title="${g.proven} of ${g.finished}">${rate(g.proven, g.finished)}</td><td class="n" data-sort="${g.won + g.lost ? g.won / (g.won + g.lost) : -1}" title="${g.won} of ${g.won + g.lost}">${rate(g.won, g.won + g.lost)}</td><td class="n" data-sort="${g.acv}">${k$(g.acv)}</td></tr>`).join('')}
      </tbody></table></div>`
    : '<p class="muted pad">No POV has a primary solution yet: it comes from the POV report in Salesforce (Get Salesforce data).</p>';

  main.innerHTML = `<div class="ins2">
    <div class="ins2-bar"><span class="muted small">Each POV’s status comes from its records: criteria met and their planned dates, its end date, its tenant and its result. Nothing here is a guess or a score.${d.leftOut ? ` ${d.leftOut} POV${d.leftOut === 1 ? ' is' : 's are'} left out of Insights (marked on the POV).` : ''} Money is the ACV in US dollars, as Salesforce converts it (ACV converted).</span><button class="btn sm" id="iHow" type="button">How it is counted</button><span class="spacer"></span>
      <select id="iRegion" aria-label="Sales region"><option value="">Every sales region</option>${regions.map((r) => `<option ${ui.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
    ${regionNote(d)}
    <div class="kpis">${kpis.map((k) => `<div class="kpi ${k.tone}" title="${esc(k.hint)}"><span class="kl">${k.label}</span><b class="kv">${k.value}</b>${k.d}${k.sp}</div>`).join('')}</div>
    <div class="ins2-grid">
      <section class="panel ipanel"><div class="head"><h3>Needs attention</h3></div>
        <div class="itabs" role="tablist">${[['attention', `Off track <span>${d.attention.length}</span>`], ['movers', `Changed <span>${m.movers.length}</span>`], ['gaps', `Gaps <span>${d.commonGaps.length}</span>`]].map(([k, l]) => `<button role="tab" data-left="${k}" aria-selected="${leftTab === k}">${l}</button>`).join('')}</div>
        <div class="ibody">${{ attention: attentionHtml, movers: moversHtml, gaps: gapsHtml }[leftTab]}</div></section>
      <section class="panel ipanel"><div class="head"><h3>Where the running POVs stand</h3><span class="small muted">${runN} running</span></div>
        ${runN ? sbar(t.status).replace('class="obar"', 'class="fbar"') : ''}
        <div class="cats">${RUN.map(([k, l, tn]) => `<div class="cat"><span class="cl"><i class="${tn}"></i>${l}</span><b>${t.status[k] ?? 0}</b></div>`).join('')}</div>
        <div class="itabs" role="tablist">${[['ending', `Ending ≤30 d <span>${m.ending.length}</span>`], ['closing', `Closing ≤30 d <span>${(m.closing ?? []).length}</span>`], ['quarter', 'By quarter']].map(([k, l]) => `<button role="tab" data-mid="${k}" aria-selected="${midTab === k}">${l}</button>`).join('')}</div>
        <div class="ibody">${{ closing: closingHtml, quarter: quarterHtml, ending: endingHtml }[midTab]}</div></section>
      <section class="panel ipanel"><div class="head"><h3>Team</h3></div>
        <div class="itabs" role="tablist">${[['eff', 'SE work'], ['load', 'Workload'], ['rollup', 'Roll-up'], ['caps', 'Capabilities'], ['focus', 'POV focus']].map(([k, l]) => `<button role="tab" data-right="${k}" aria-selected="${rightTab === k}">${l}</button>`).join('')}</div>
        <div class="ibody">${{ eff: effHtml, load: loadHtml, rollup: rollHtml, caps: capsHtml, focus: focusHtml }[rightTab]}</div></section>
    </div></div>`;
  for (const b of main.querySelectorAll('[data-mid]')) b.addEventListener('click', () => ((ui.mid = b.dataset.mid), save(), rerender()));
  for (const b of main.querySelectorAll('[data-left]')) b.addEventListener('click', () => ((ui.left = b.dataset.left), save(), rerender()));
  for (const b of main.querySelectorAll('[data-right]')) b.addEventListener('click', () => ((ui.right = b.dataset.right), save(), rerender()));
  for (const b of main.querySelectorAll('[data-by]')) b.addEventListener('click', () => ((ui.by = b.dataset.by), save(), rerender()));
  main.querySelector('#iHow').addEventListener('click', () => howItWorks(d.effectivenessParts, d.badges));
  // The same two functions every time: the page drawn again adds no second listener.
  main.addEventListener('click', onClick);
  main.addEventListener('keydown', onKey);
  main.querySelector('#iRegion').addEventListener('change', (e) => ((ui.region = e.target.value), save(), rerender()));
}

function onClick(e) {
  if (!e.target.closest('.ins2')) return;
  const a = e.target.closest('[data-pov]');
  if (a && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    povDrill(a.dataset.pov);
  }
  const se = e.target.closest('[data-se]');
  if (se) seDrill(se.dataset.se);
}
const onKey = (e) => e.key === 'Enter' && e.target.closest?.('.ins2') && e.target.dataset?.se && seDrill(e.target.dataset.se);

/** POVs whose SE has no sales region, or one that is not among them, cannot be counted in a region: say which. */
function regionNote(d) {
  const out = (d.regionsSeen ?? []).filter((g) => !g.inSales);
  if (!out.length) return '';
  const n = out.reduce((t, g) => t + g.povs, 0);
  return `<details class="notice-box small fold-note"><summary><b>${n} open POV${n === 1 ? '' : 's'} ${n === 1 ? 'is' : 'are'} in no sales region</b>, so ${n === 1 ? 'it shows' : 'they show'} only under Every sales region</summary><p>A POV is in the sales region of its SE’s team: ${out.map((g) => `${g.region ? `“${esc(g.region)}”` : 'no sales region'} (${g.povs}: ${esc(g.people.join(', '))})`).join(' · ')}. Give their FTR command center team one of ${esc((d.regions ?? []).join(', '))} in Settings → Linked apps (Teams and their sales regions), set the person’s region on People, or add the sales region in Settings → General.</p></details>`;
}

/** How each status and figure is counted. */
function howItWorks(parts, badges) {
  const rows = [
    ['Successful · Not successful · Won · Lost · Cancelled', 'The result, as recorded on the POV, with the day it was recorded.'],
    ['Not started · On hold', 'Before the POV (first call, discovery, technical), or put on hold (since the day it was).'],
    ['Must-have not met', 'A must-have criterion is marked not met.'],
    ['Proven', 'Every must-have is met (with no must-haves: every criterion). When the POV is completed or past its end date with no result recorded, it says so.'],
    ['Awaiting result', 'The POV is completed and its result is not recorded yet.'],
    ['Blocked', 'Running with no tenant connected, the tenant unreadable for more than a day, its licence ended, no success criteria, or no end date.'],
    ['Behind', 'Running past its end date, or a criterion’s planned date has passed and it is not met. Give criteria a planned date to see this.'],
    ['In progress', 'Running, none of the above. No verdict on pace: criteria are not met at an even rate.'],
  ];
  openDialog(`<div class="dbody"><h2>How Insights is counted</h2>
    <p class="muted small">Every figure is a count of POVs, or a ratio with its n, from the records. Nothing is scored, weighted or guessed. “Running” is the stage POV running everywhere. N/A criteria are not counted, and shown on each POV.</p>
    <h3 class="dh">A POV’s status (the first that applies)</h3>
    <table class="itable"><thead><tr><th>Status</th><th>When</th></tr></thead><tbody>${rows.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td class="small">${esc(b)}</td></tr>`).join('')}</tbody></table>
    <h3 class="dh">Technical success</h3>
    <p class="muted small">Successful of the results recorded in the last 12 months (by the day each was recorded), with the 95% range for so many results (Wilson). POVs completed, won or lost without a result recorded are counted apart.</p>
    <h3 class="dh">An SE’s work</h3>
    <table class="itable"><thead><tr><th>Figure</th><th>How it is counted</th></tr></thead><tbody>${parts.map((p) => `<tr><td><b>${esc(p.label)}</b></td><td class="small">${esc(p.how)}</td></tr>`).join('')}</tbody></table>
    <h3 class="dh">Streaks and badges</h3>
    <p class="muted small">Records kept up to date, not performance: each working day Kendra checks that every open POV of each SE is up to date. Days in a row make a streak: ${badges.map((b) => `${b.icon} ${esc(b.label)} (${b.days} days)`).join(' · ')}.</p>
    <div class="dialog-actions"><button class="btn primary" data-close>Close</button></div></div>`, { wide: true });
  document.querySelector('#dialog [data-close]').addEventListener('click', closeDialog);
}

/** One POV: its status, the reasons and the facts it rests on, what to update and what is in its way. */
async function povDrill(id) {
  const p = await attempt(() => api(`/insights/pov/${encodeURIComponent(id)}`));
  if (!p) return;
  const s = p.status ?? {};
  const gaps = (p.gaps ?? []).filter((g) => g.level !== 'info');
  openDialog(`<div class="dbody"><h2>${esc(oppTitle(p))} <span class="muted small">${esc(p.owner)}</span> ${pill(s)}</h2>
    ${s.reasons?.length ? `<ul class="todo">${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
    ${s.facts?.length ? `<h3 class="dh">The facts</h3><ul class="todo">${s.facts.map((f) => `<li class="small">${esc(f)}</li>`).join('')}</ul>` : ''}
    ${p.compliance.length ? `<h3 class="dh">To update today (${p.compliance.length})</h3><ul class="todo">${p.compliance.map((c) => `<li><span class="dot ${c.level}"></span><b>${esc(c.action)}</b> <span class="small muted">— ${esc(c.text)}</span> <a href="#/opp/${esc(p.id)}/${esc(c.tab)}" data-close>Open</a></li>`).join('')}</ul>` : '<p class="ok-t small">Everything on this POV is up to date today.</p>'}
    ${gaps.length ? `<h3 class="dh">In its way</h3><ul class="todo">${gaps.map((g) => `<li><span class="dot ${g.level}"></span>${esc(g.text)} <span class="small muted">— ${esc(g.fix)}</span></li>`).join('')}</ul>` : ''}
    <div class="dialog-actions"><button class="btn" data-close>Close</button><a class="btn primary" href="#/opp/${esc(p.id)}" data-close>Open the POV</a></div></div>`, { wide: true });
  for (const b of document.querySelectorAll('#dialog [data-close]')) b.addEventListener('click', closeDialog);
}

/** One SE's work, figure by figure and POV by POV, with their streak, badges and the email they get. */
async function seDrill(id) {
  const s = await attempt(() => api(`/insights/se/${encodeURIComponent(id)}`));
  if (!s) return;
  const held = new Map(s.badges.map((b) => [b.key, b]));
  openDialog(`<div class="dbody"><h2>${esc(s.name)}</h2>
    <p class="muted small">Each figure: how many of their POVs, of how many. ${s.ok ? '<span class="ok-t">Every POV up to date today.</span>' : `<span class="bad-t">${s.povs.reduce((t, p) => t + p.items.length, 0)} thing${s.povs.reduce((t, p) => t + p.items.length, 0) === 1 ? '' : 's'} to update today.</span>`}</p>
    <div class="badges">${s.allBadges.map((b) => `<span class="bd ${held.has(b.key) ? 'on' : ''}" title="${esc(b.label)}: ${b.days} days in a row up to date${held.get(b.key)?.times > 1 ? ` (×${held.get(b.key).times})` : ''}">${b.icon}<small>${esc(b.label.replace(' streak', ''))}</small></span>`).join('')}<span class="small muted" style="align-self:center">Streak ${s.streak} d · best ${s.best} d</span></div>
    ${s.parts.map((p) => `<details class="effpart" ${p.n && p.ok < p.n ? 'open' : ''}><summary><span class="grow"><b>${esc(p.label)}</b></span><b class="num">${ratio(p.ok, p.n)}</b></summary><p class="small muted">${esc(p.how)}</p>${p.lines.length ? `<table class="itable"><tbody>${p.lines.map((l) => `<tr><td><a href="#/opp/${esc(l.id)}" data-close>${esc(l.customer)}</a><div class="small muted">${esc(l.text)}</div></td><td class="n">${l.ok ? '<span class="ok-t">✓</span>' : '<span class="bad-t">✕</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Nothing to count yet.</p>'}</details>`).join('')}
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
