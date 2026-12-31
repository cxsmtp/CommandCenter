// The portfolio: every opportunity the viewer can see, most urgent first, each saying in one line what is going on.
// Three numbers to narrow it, a search, and the rest of the filters in one sheet.
import { helloHtml } from './hello.js';
import { reportCardHtml, wireReportCard } from './report-card.js';
import { trialsBacklog, trialsCount, trialsDrawn } from './trials-backlog.js';
import { oppTitle, oppSub, esc, fmt, api, state, local, openDialog, closeDialog, download, attempt, ago, when, day, KIND, scanTypeBadge, stageBadge, daysBadge, peopleOptions, can, quarterLabel, quarterOf, acvText, acvInput, quarterSelect, nameChip, typeahead, toast } from '../core.js';

// Whole calendar days from today (UTC) to a date: 27 Nov → 18 Dec is 21, whatever the hour.
const daysTo = (date, now = Date.now()) => Math.round((Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) - Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`)) / 86_400_000);

const lastSeen = local.get('cc.lastSeen', 0);
const markSeen = () => local.set('cc.lastSeen', Date.now());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && markSeen());
addEventListener('pagehide', markSeen);

const ui = local.get('cc.dash', {});
// The Portfolio as the person left it (tab, filters, grouping, sorting, columns) is kept with their account too, so
// it is the same after signing out and on another computer. The newer of the two wins.
const KEPT = ['view', 'ptab', 'groupBy', 'sort', 'colFilter', 'cols', 'colsKnown', 'closedGroups', 'focus', 'stage', 'region', 'owner', 'q', 'showColFilters', 'tableV', 'rcOpen', 'at'];
let keepTimer;
const save = () => {
  ui.at = Date.now();
  local.set('cc.dash', ui);
  clearTimeout(keepTimer);
  keepTimer = setTimeout(() => {
    const me = state.session?.user;
    if (!me) return;
    const portfolio = Object.fromEntries(KEPT.filter((k) => ui[k] !== undefined).map((k) => [k, ui[k]]));
    me.prefs = { ...(me.prefs ?? {}), portfolio };
    api(`/users/${encodeURIComponent(me.id)}`, { method: 'PATCH', body: { prefs: { portfolio } } }).catch(() => {});
  }, 1200);
};
function adoptKept() {
  const kept = state.session?.user?.prefs?.portfolio;
  if (kept && (kept.at ?? 0) > (ui.at ?? 0)) {
    for (const k of KEPT) if (kept[k] !== undefined) ui[k] = kept[k];
    local.set('cc.dash', ui);
  }
}
const defaultView = () => state.session.user.prefs?.view || (state.session.user.role === 'associate' ? 'cards' : 'table');

// A redraw that only changes how the Portfolio is shown (a filter, a sort, a group folded) draws from what it has;
// anything else reads the POVs again. Opening the Portfolio shows the last list at once, then the new one.
let reuse = false;
const redraw = () => {
  reuse = true;
  document.dispatchEvent(new CustomEvent('cc:rerender'));
};
/** The Portfolio drawn again from the list it holds (app.js: a live read that changed what it shows). */
export const redrawPortfolio = redraw;
const reread = () => {
  state.overview = null;
  document.dispatchEvent(new CustomEvent('cc:rerender'));
};
const SNAP = 'cc.portfolioSnap';
const snapKey = (owner) => `${state.session?.user?.id ?? ''}|${owner}`;
function snapshot(owner) {
  try {
    const s = local.get(SNAP, null);
    return s?.key === snapKey(owner) && Date.now() - (s.at ?? 0) < 12 * 3_600_000 ? s.data : null;
  } catch {
    return null;
  }
}
function keepSnapshot(owner, data) {
  try {
    if (JSON.stringify(data).length < 1_500_000) local.set(SNAP, { key: snapKey(owner), at: Date.now(), data });
  } catch {}
}
const onPortfolio = () => /^#\/(dashboard)?(\?|$)/.test(location.hash || '#/');

/** The Portfolio narrowed to what was searched for (the search box, Ctrl K on a person). */
export function findInPortfolio(q) {
  ui.q = q;
  ui.focus = '';
  save();
}
export async function renderDashboard(main, { crumbs, open = '' }) {
  adoptKept();
  // A focus kept from an earlier version ("likely to win" became "proven") reads as none.
  if (ui.focus && !FOCUS[ui.focus]) ui.focus = '';
  ui.open = open;
  crumbs('<h2 style="font-size:16px">Portfolio</h2>');
  const owner = ui.owner && state.users.some((u) => u.id === ui.owner) ? ui.owner : '';
  const again = reuse && state.overview && state.overviewKey === owner;
  reuse = false;
  if (!again) {
    const snap = state.overview ? null : snapshot(owner);
    if (snap) {
      state.overview = snap;
      state.overviewKey = owner;
      paint(main, owner);
    }
    const hereAt = location.hash;
    const [fresh, editable] = await Promise.all([api(`/overview${owner ? `?owner=${encodeURIComponent(owner)}` : ''}`), api('/overview/editable').catch(() => ({ ids: [] }))]);
    state.overview = fresh;
    state.overviewKey = owner;
    state.editable = new Set(editable.ids ?? []);
    keepSnapshot(owner, fresh);
    // Gone to another page while the list loaded: it is not drawn over that page.
    if (!main.isConnected || location.hash !== hereAt) return;
  }
  paint(main, owner);
}

function paint(main, owner) {
  const o = state.overview;

  // A manager still has the trials backlog with no POV in Kendra (all moved back to it, or none added yet).
  if (!o.rows.length && !owner && !isManager()) {
    main.innerHTML = `<div class="hero-empty"><h1>Your POVs will live here</h1><p>Add an opportunity: the customer, then the success criteria (a template picks them for you). When the POV starts, paste the tenant's Checkmarx One API key and Kendra follows it by itself.</p>${can('opps.create') ? '<button class="btn primary" data-action="new-opp">New opportunity</button>' : ''}</div>`;
    return;
  }

  const regions = [...new Set(o.rows.map((r) => r.region || 'No sales region'))].sort();
  if (ui.region && !regions.includes(ui.region)) ui.region = '';
  const q = (ui.q ?? '').toLowerCase();
  const isClosed = (r) => ['won', 'lost', 'cancelled'].includes(r.stage);
  const matches = (r) =>
    (!ui.stage || r.stage === ui.stage) &&
    (!ui.region || (r.region || 'No sales region') === ui.region) &&
    (!ui.focus || FOCUS[ui.focus].test(r)) &&
    (!q || [r.customer, r.name, r.owner.name, r.accountManager?.name, r.tenant?.tenant, ...r.managers.map((m) => m.name)].join(' ').toLowerCase().includes(q));
  const everyRow = o.rows.filter(matches).sort(byUrgency);
  const tabs = PTABS.filter(([k]) => (k !== 'gated' || everyRow.some((r) => r.gate)) && (k !== 'hygiene' || everyRow.some((r) => (r.hygiene ?? []).length)));
  const tabCounts = Object.fromEntries(tabs.map(([k, , t]) => [k, everyRow.filter(t).length]));
  // Until a tab is picked: managers (anyone with people under them) start on All, SEs on In progress.
  // Admins and managers also have Trials not in Kendra: the trials report's opportunities no POV holds yet.
  const onTrials = isManager() && ui.ptab === 'trials';
  const ptab = onTrials ? 'trials' : tabs.some(([k]) => k === ui.ptab) ? ui.ptab : isManager() ? 'all' : 'progress';
  const all = onTrials ? [] : sortRows(everyRow.filter(tabs.find(([k]) => k === ptab)[2]));
  const counts = Object.fromEntries(Object.entries(FOCUS).map(([k, f]) => [k, o.rows.filter((r) => !isClosed(r) && f.test(r)).length]));
  const filters = activeFilters(owner, regions);
  const table = (ui.view ?? defaultView()) === 'table';

  main.innerHTML = `
    ${helloHtml({ user: state.session.user, card: o.reportCard, needs: counts.needs, open: o.rows.filter((r) => !isClosed(r)).length, action: can('opps.create') ? '<div class="pf-act desk-only"><button class="btn primary" data-action="new-opp">New opportunity</button></div>' : '' })}
    ${reportCardHtml(o.reportCard, { open: ui.rcOpen })}
    <div class="headline" role="group" aria-label="Show">
      ${Object.entries(FOCUS).map(([k, f]) => `<button data-focus="${k}" aria-pressed="${ui.focus === k}" class="${counts[k] ? f.tone : ''}"><b>${counts[k]}</b><span>${f.label}</span></button>`).join('')}
    </div>
    <div class="ptabs" role="tablist" aria-label="POVs">${tabs.map(([k, l, t]) => { const lateN = everyRow.filter(t).filter(late).length; return `<button role="tab" data-ptab="${k}" aria-selected="${ptab === k}">${esc(l)} <span class="muted">${tabCounts[k]}</span>${lateN && !['done', 'gated', 'hygiene'].includes(k) ? ` <span class="bad-t small" title="End date passed">· ${lateN} late</span>` : ''}</button>`; }).join('')}${isManager() ? `<button role="tab" data-ptab="trials" aria-selected="${onTrials}">Trials not in Kendra <span class="muted" id="trialsCount"></span></button>` : ''}</div>
    ${onTrials ? '' : `<div class="findbar">
      <input type="search" id="fQ" placeholder="Find a customer, SE or tenant" value="${esc(ui.q ?? '')}" aria-label="Find">
      <div class="seg-toggle" role="group" aria-label="View"><button type="button" data-view="cards" aria-pressed="${!table}">List</button><button type="button" data-view="table" aria-pressed="${table}">Table</button></div>
      ${table ? '<button class="btn" data-act="cols">Columns</button><button class="btn" data-act="csv">Export CSV</button>' : ''}
      <label class="small muted fb-pick">Group by <select id="fGroup" aria-label="Group by">${Object.entries(GROUPS).map(([k, l]) => `<option value="${k}" ${groupOf() === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label class="small muted fb-pick">Sort by <select id="fSort" aria-label="Sort by"><option value="">Most urgent first</option>${COLS.map((c) => `<option value="${c.key}" ${ui.sort?.key === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>
      ${ui.sort ? `<button class="btn sm" data-sortdir title="Low to high, or high to low">${ui.sort.dir === 'desc' ? '↓ High to low' : '↑ Low to high'}</button>` : ''}
      <button class="btn" data-act="filters">Filters${filters.length ? ` <span class="count-dot">${filters.length}</span>` : ''}</button>
      <button class="btn ghost" data-act="tools" aria-label="More actions">•••</button>
    </div>`}
    ${!onTrials && filters.length ? `<div class="chips">${filters.map(([k, label]) => `<button class="chip-x" data-clear="${k}" aria-label="Remove filter ${esc(label)}">${esc(label)}</button>`).join('')}</div>` : ''}
    ${onTrials ? `<div id="trialsBacklog">${trialsDrawn()}</div>` : table ? tableHtml(all, everyRow.length) : `<div class="list-scroll">${all.length ? groupedRows(all) : `<div class="panel empty-line" style="padding:16px">${ui.focus || filters.length || q ? 'Nothing matches. <button class="btn sm" data-act="reset">Show everything</button>' : `Nothing ${ptab === 'progress' ? 'in progress' : ptab === 'planned' ? 'planned or on hold' : ptab === 'all' ? 'yet' : ptab === 'gated' ? 'held by the MEDDIC gate: every POV it covers has MEDDIC acceptable' : 'completed or cancelled'}.`}</div>`}</div>`}`;
  wire(main, { owner, regions });
  wireReportCard(main, o.reportCard, { rows: o.rows, onSe: (id, open) => { if (id) ui.owner = id; else ui.rcOpen = open; save(); if (id) redraw(); } });
  if (onTrials) trialsBacklog(main.querySelector('#trialsBacklog'), { always: true });
  else if (table) wireTable(main, all);
  trialsCount(main.querySelector('#trialsCount'));
}

// The three numbers, each a question with a list behind it.
const FOCUS = {
  needs: { label: 'need you', tone: 'bad', test: (r) => (r.hygiene ?? []).length > 0 || healthOf(r) === 'Needs you' },
  ending: { label: 'end within 7 days', tone: 'warn', test: (r) => r.stage === 'pov' && r.daysLeft !== null && r.daysLeft <= 7 },
  proven: { label: 'proven', tone: 'ok', test: (r) => r.status?.key === 'proven' },
};
const isManager = () => ['team_lead', 'leader', 'vp', 'admin'].includes(state.session?.user?.role);
// The Portfolio's tabs: what is running (the default), what is planned or on hold, what is over, and all of them.
const PTABS = [
  ['progress', 'In progress', (r) => r.stage === 'pov'],
  ['planned', 'Planned & on hold', (r) => ['first_call', 'discovery', 'technical', 'on_hold'].includes(r.stage)],
  ['done', 'Completed', (r) => ['completed', 'won', 'lost'].includes(r.stage)],
  ['cancelled', 'Cancelled', (r) => r.stage === 'cancelled'],
  // Once an Admin or a manager turns the MEDDIC gate on: the POVs it holds (MEDDIC not acceptable, customers disabled).
  ['gated', 'MEDDIC gate', (r) => ['block', 'stale', 'override'].includes(r.gate?.state)],
  // Hygiene, for managers to discuss: won or lost, yet the POV is still open or its tenant still active.
  ['hygiene', 'Hygiene & 🔶 concerns', (r) => (r.hygiene ?? []).length > 0],
  // Every opportunity the person can see at their level (their own, their team's, everyone's), whatever its stage.
  ['all', 'All', () => true],
];
const today = () => new Date().toISOString().slice(0, 10);
/** A POV not finished whose end date has passed: planned ones were not started in time, running ones overran. */
const late = (r) => !['completed', 'won', 'lost', 'cancelled'].includes(r.stage) && Boolean(r.endDate) && String(r.endDate).slice(0, 10) < today();
const startLate = (r) => ['first_call', 'discovery', 'technical', 'on_hold'].includes(r.stage) && Boolean(r.startDate) && String(r.startDate).slice(0, 10) < today();
const lateText = (r) => (late(r) ? (r.stage === 'pov' ? `End date passed (${day(r.endDate)}): overran` : `End date passed (${day(r.endDate)}): the POV was not started in time`) : startLate(r) ? `Start date passed (${day(r.startDate)}): not started yet` : '');
// ACV open, by the same rule as Insights: ACV converted (USD) of the POVs not won, lost or cancelled, nor closed in
// Salesforce, nor left out of Insights; once per Salesforce opportunity.
const ACV_OPEN_TIP = 'ACV open: ACV converted (USD) of the POVs not won, lost or cancelled, nor closed in Salesforce, nor left out of Insights; once per Salesforce opportunity (as in Insights)';
const acvOpen = (rows) => {
  const seen = new Set();
  let t = 0;
  for (const r of rows) {
    if (!Number.isFinite(r.acv) || ['won', 'lost', 'cancelled'].includes(r.stage) || r.insightsOff || /closed|^\s*(won|lost)\b/i.test(String(r.sf?.stage ?? ''))) continue;
    if (r.sfId && seen.has(r.sfId)) continue;
    if (r.sfId) seen.add(r.sfId);
    t += r.acv;
  }
  return t;
};
const hygieneLines = (r) => (r.hygiene ?? []).map((h) => `<div class="small ${h.level === 'bad' ? 'bad' : 'warn'}-t late-note" title="${esc(h.action)}"><b>${esc(h.text)}</b></div>`).join('');
const lateBadge = (r) => hygieneLines(r) + (late(r) ? `<div class="small bad-t late-note">${esc(lateText(r))}</div>` : startLate(r) ? `<div class="small warn-t late-note">${esc(lateText(r))}</div>` : '');
const urgency = (r) => (r.muted ? 6 : FOCUS.needs.test(r) ? 0 : r.alerts.some((a) => a.level !== 'info') || (r.gaps ?? []).some((g) => g.level === 'warn') ? 1 : r.stage === 'pov' ? 2 : r.stage === 'completed' ? 3 : 4);
const byUrgency = (a, b) => urgency(a) - urgency(b) || (a.daysLeft ?? 999) - (b.daysLeft ?? 999) || a.customer.localeCompare(b.customer);

function activeFilters(owner, regions) {
  const out = [];
  if (owner) out.push(['owner', state.users.find((u) => u.id === owner)?.name ?? 'One person']);
  if (ui.region && regions.length > 1) out.push(['region', ui.region]);
  if (ui.stage) out.push(['stage', state.meta.stages[ui.stage] ?? ui.stage]);
  return out;
}

/** What is going on, in one sentence: the worst problem, else the pace, else the next step. */
/** Health in a word: before the POV there is nothing to be on track with yet. */
function healthOf(r) {
  const t = why(r)[0];
  if (t === 'bad') return 'Needs you';
  if (t === 'warn') return 'Watch';
  if (['won', 'lost', 'cancelled'].includes(r.stage)) return 'Closed';
  return ['pov', 'completed'].includes(r.stage) ? 'On track' : 'Before the POV';
}
function why(r) {
  const bad = r.alerts.find((a) => a.level === 'bad') ?? null;
  const gapBad = (r.gaps ?? []).find((g) => g.level === 'bad');
  if (r.muted) return ['', 'Muted'];
  if (bad) return ['bad', bad.what];
  if (gapBad) return ['bad', gapBad.text];
  // The status counts too: a must-have not met or a blocked POV needs someone; one behind is watched.
  const st = r.status;
  if (['must-failed', 'blocked'].includes(st?.key)) return ['bad', `${st.label}: ${st.reasons[0] ?? ''}`];
  // Before the POV, a missing detail is not news: the next step is.
  const warn = r.alerts.find((a) => a.level === 'warn') ?? (['pov', 'completed'].includes(r.stage) ? (r.gaps ?? []).find((g) => g.level === 'warn') : null);
  if (warn) return ['warn', warn.what ?? warn.text];
  if (['behind', 'awaiting'].includes(st?.key)) return ['warn', `${st.label}: ${st.reasons[0] ?? ''}`];
  if (r.stage === 'won') return ['', r.povResult === 'successful' ? 'Won · POV successful' : 'Won'];
  if (r.stage === 'lost') return ['', 'Lost'];
  if (r.stage === 'cancelled') return ['', `POV cancelled${r.outcome?.reason ? `: ${r.outcome.reason}` : ''}`];
  if (r.forecast?.criteria?.label && r.stage === 'pov') return ['', r.forecast.criteria.label];
  if (r.next) return ['', `Next: ${r.next}`];
  return ['', { discovery: 'In discovery', technical: 'Technical sessions', completed: 'Waiting for the decision', on_hold: 'On hold' }[r.stage] ?? ''];
}

const wide = () => matchMedia('(min-width: 1100px)').matches;
/** The dates that matter beside a POV in the list: the tenant's licence end and the Salesforce close date. */
const SHORT_FMT = new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const SHORT_FMT_Y = new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDay = (d) => { const t = new Date(`${String(d).slice(0, 10)}T12:00:00Z`); if (Number.isNaN(t.getTime())) return 'Invalid Date'; return (t.getUTCFullYear() !== new Date().getFullYear() ? SHORT_FMT_Y : SHORT_FMT).format(t); };
function datesLine(r) {
  const lic = r.live?.summary?.license;
  const bits = [];
  if (lic?.end) bits.push(`<span title="Tenant licence ${lic.start ? `${day(lic.start)} – ` : 'until '}${day(lic.end)}" class="${r.endDate && lic.end < String(r.endDate).slice(0, 10) ? 'bad-t' : ''}">tenant to ${shortDay(lic.end)}</span>`);
  if (r.closeDate) bits.push(`<span title="${r.closeFrom === 'report' ? 'Salesforce close date, from the report' : 'Salesforce close date, as typed'}" class="${r.stage === 'pov' && r.endDate && r.closeDate < r.endDate ? 'warn-t' : ''}">closes ${shortDay(r.closeDate)}</span>`);
  return bits.length ? bits.join('') : '';
}
function rowsHtml(rows) {
  const stageText = (r) => esc(r.stage === 'pov' ? 'POV' : state.meta.stages[r.stage] ?? r.stage);
  const days = (r) => {
    if (r.stage !== 'pov' || r.daysLeft === null || r.daysLeft === undefined) return '';
    const d = r.daysLeft;
    return `<span class="${d < 0 ? 'bad-t' : d <= 7 ? 'warn-t' : 'muted'}">${d < 0 ? `${-d} d over` : d === 0 ? 'ends today' : `${d} d left`}</span>`;
  };
  return `<div class="povs pv2"><div class="pv-head" aria-hidden="true"><span></span><span>Customer</span><span>Stage</span><span>Criteria</span><span>Dates</span><span>What is going on</span><span class="r">Status</span></div>${rows
    .map((r) => {
      const [tone, text] = why(r);
      const p = r.progress;
      const pct = p.total ? Math.round((100 * p.met) / p.total) : 0;
      return `<a class="pov${ui.open === r.id ? ' selected' : ''}${late(r) ? ' late' : ''}" href="${wide() ? `#/dashboard?open=${esc(r.id)}` : `#/opp/${esc(r.id)}`}">
        <span class="dot ${tone}" aria-hidden="true"></span>
        <span class="who">${oppName(r)}<span>${nameChip(r.owner.name, { note: 'SE', first: true })}${r.accountManager ? ` ${nameChip(r.accountManager.name, { note: 'account manager', first: true })}` : ''}${r.region ? ` <span class="tag" title="Sales region">${esc(r.region)}</span>` : ''}${esc(r.tenant ? ` · ${r.tenant.tenant}` : r.stage === 'pov' ? ' · no tenant yet' : '')}</span>${taskLink(r)}${lateBadge(r)}</span>
        <span class="stg"><span>${stageText(r)}${days(r) ? ` · ${days(r)}` : ''}</span></span>
        <span class="crit">${p.total ? `<span class="meter" title="${p.met} of ${p.total} criteria met"><i style="width:${pct}%"></i></span><span class="n">${p.met}/${p.total}</span>` : '<span class="muted">—</span>'}</span>
        <span class="dts">${datesLine(r) || '<span class="muted">—</span>'}</span>
        <span class="why ${tone}">${esc(text)}</span>
        ${statusPill(r)}
      </a>`;
    })
    .join('')}</div>`;
}
// ——— The table view: a heading for every column, sorted by a click, filtered column by column, exported ———
const n0 = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
/** The Salesforce close date: days to go, amber when the POV ends after it, grey when typed rather than from a report. */
function closeCell(r) {
  if (!r.closeDate) return '—';
  const left = daysTo(r.closeDate, Date.now());
  const open = !['won', 'lost', 'cancelled'].includes(r.stage) && !/closed/i.test(r.sf?.stage ?? '');
  const late = open && r.stage === 'pov' && r.endDate && r.closeDate < r.endDate;
  const title = `${r.closeFrom === 'report' ? 'From the Salesforce report' : 'Typed on the POV'}${late ? ': the POV ends after the deal closes' : ''}`;
  return `<span title="${esc(title)}" class="${late || (open && left < 0) ? 'warn-t' : ''}">${day(r.closeDate)}</span> <span class="small ${late || (open && left < 0) ? 'warn-t' : 'muted'}">${open ? (left < 0 ? 'passed' : `${left}d`) : ''}${late ? ' · before POV end' : ''}${r.closeFrom === 'typed' ? ' · typed' : ''}</span>`;
}
/** The tenant's licence end, with the days left: amber within 14 days, ended in grey. */
function tenantEnd(end, povEnd) {
  if (!end) return '—';
  const left = daysTo(end, Date.now());
  const early = left >= 0 && povEnd && end < String(povEnd).slice(0, 10);
  // Ended while the POV still runs: nothing can be scanned, so it is red.
  const expired = left < 0 && povEnd && String(povEnd).slice(0, 10) >= new Date().toISOString().slice(0, 10);
  if (expired) return `<span class="bad-t" title="The tenant’s licence has ended but the POV is still running: extend it">${day(end)}</span> <span class="small bad-t"><b>expired</b></span>`;
  return `<span${early ? ' class="warn-t" title="The tenant’s licence ends before the POV does: extend it"' : ''}>${day(end)}</span> <span class="small ${left < 0 ? 'muted' : left <= 14 || early ? 'warn-t' : 'muted'}">${left < 0 ? 'ended' : `${left}d`}${early ? ' · before POV end' : ''}</span>`;
}
// The table's default columns are few and each answers a question: which POV (and whose, on which tenant), where
// it stands, how long is left, how far it got, whether the tenant's licence holds, how it is likely to end, and what
// needs doing. The single-value columns stay available under Columns.
// Short dates for the table: "1 Dec 26".
const tableDay = (d) => {
  const t = new Date(`${String(d).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(t.getTime()) ? '' : `${t.getUTCDate()} ${t.toLocaleString('en', { month: 'short', timeZone: 'UTC' })} ${String(t.getUTCFullYear()).slice(2)}`;
};
const span = (a, b) => Math.round((Date.parse(`${String(b).slice(0, 10)}T00:00:00Z`) - Date.parse(`${String(a).slice(0, 10)}T00:00:00Z`)) / 86_400_000);
// The POV's dates, start over end, and its days in a column of their own: how many left (or over), of how many.
// A start, an end and the days between (both counted), as short lines: the POV's and the tenant licence's.
const dateBlock = (start, end, { endClass = '', note = '' } = {}) => {
  if (!start && !end) return '<span class="muted">—</span>';
  const total = start && end ? span(start, end) + 1 : null;
  const tip = `Start ${start ? day(start) : '—'} · end ${end ? day(end) : '—'}${total !== null ? ` · ${total} days` : ''}${note ? ` · ${note}` : ''}`;
  return `<span class="pdates1" title="${esc(tip)}">${start ? shortDay(start) : '—'} – <span class="${endClass}">${end ? shortDay(end) : '—'}</span></span>`;
};
// The end in red when the POV is late, or its status says it is behind, blocked or a must-have failed.
const datesCell = (r) => dateBlock(r.startDate, r.endDate, { endClass: late(r) || ['behind', 'blocked', 'must-failed'].includes(r.status?.key) ? 'bad-t' : '' });
const daysCell = (r) => {
  const live = ['pov', 'technical', 'discovery', 'first_call', 'on_hold'].includes(r.stage);
  const d = r.daysLeft;
  const toStart = r.startDate ? span(today(), r.startDate) : null;
  const top = !live || d == null ? '<span class="muted">—</span>'
    : r.stage !== 'pov' && toStart !== null && toStart > 0 ? `<b>${toStart}</b> <span class="muted">to start</span>`
    : d < 0 ? `<b class="bad-t">${-d}</b> <span class="bad-t">over</span>`
    : d === 0 ? '<b class="warn-t">ends today</b>'
    : `<b class="${d <= 7 ? 'warn-t' : ''}">${d}</b> <span class="muted">left</span>`;
  return `<div class="pdays"><span>${top}</span></div>`;
};
const progressCell = (r) => {
  const p = r.progress;
  if (!p.total) return '<span class="muted small">no criteria</span>';
  const pct = Math.round((100 * p.met) / p.total);
  return `<div class="pt-prog"><span class="pt-bar"><i style="width:${pct}%" class="${pct >= 80 ? 'ok' : pct >= 40 ? 'mid' : 'low'}"></i></span><b>${p.met}/${p.total}</b></div>${p.must && p.must !== p.total ? `<div class="small ${p.mustMet === p.must ? 'ok-t' : 'muted'}">must ${p.mustMet}/${p.must}</div>` : ''}`;
};
const licenceCell = (r) => {
  if (!r.tenant) return r.stage === 'pov' ? '<span class="warn-t small">no tenant connected</span>' : '<span class="muted">—</span>';
  if (r.live?.health === 'failed') return `<span class="bad-t small">${esc({ 'tenant-disabled': 'tenant disabled', 'tenant-gone': 'tenant gone', 'key-invalid': 'API key refused', unreachable: 'unreachable' }[r.live.error?.kind] ?? 'cannot be read')}</span>`;
  const lic = r.live?.summary?.license;
  if (!lic?.end && !lic?.start) return '<span class="muted small">no licence dates</span>';
  // The tenant's licence: its start, its end and its length; red when it ended while the POV runs, amber when it
  // ends before the POV does or within 14 days.
  const end = lic.end ? String(lic.end).slice(0, 10) : '';
  const left = end ? daysTo(end, Date.now()) : null;
  const povEnd = r.endDate ? String(r.endDate).slice(0, 10) : '';
  const expired = left !== null && left < 0 && povEnd && povEnd >= today();
  const early = left !== null && left >= 0 && povEnd && end < povEnd;
  // Only the dates and their length: the end in red when the licence ended while the POV runs or ends before it.
  return dateBlock(lic.start ? String(lic.start).slice(0, 10) : '', end, { endClass: expired || early ? 'bad-t' : '' });
};

/** FTR: F, T, R for Fusion, Triage, Remediation criteria completed; a red ✕ when they were criteria and none was; NA when none was a criterion. */
function ftrCell(r) {
  const f = r.ftr ?? { state: 'na' };
  const asked = f.asked ? `Criteria: ${[...f.asked].map((l) => ({ F: 'Fusion', T: 'Triage', R: 'Remediation' })[l]).join(', ')}` : 'Fusion, Triage and Remediation were not success criteria';
  if (f.state === 'done') return `<b class="ok-t" title="${esc(`${asked}. Completed: ${[...f.letters].map((l) => ({ F: 'Fusion', T: 'Triage', R: 'Remediation' })[l]).join(', ')}`)}">${esc(f.letters)}</b>`;
  if (f.state === 'none') return `<b class="bad-t" title="${esc(`${asked}. None completed yet`)}">✕</b>`;
  return `<span class="muted" title="${esc(asked)}">NA</span>`;
}
/** Credits available / total on the POV's tenant, and the last 30 days' use. */
function povCreditsCell(r) {
  const c = r.creditUse;
  const r1 = (v) => fmt(Math.round(Number(v) * 10) / 10);
  const month = c?.used30d ? `<div class="small muted" title="Credits the tenant used in the last 30 days (Fusion scans, AI Triage, AI Remediation)">${r1(c.used30d)} in 30 d</div>` : '';
  return c?.total && c.available != null ? `<span title="Credits available of the total, as the tenant's Credit Usage page shows them">${r1(c.available)}/${fmt(c.total)}</span>${month}` : c?.used30d ? month : '—';
}
/** Developer Assist on the POV's tenant: developers in the last 30 days of the seats, and their fixes. */
function devAssistCell(r) {
  const a = r.devAssist;
  if (!a || (a.users30d == null && a.seats == null && a.users == null)) return '—';
  const devs = `${fmt(a.users30d ?? 0)}${a.seats != null ? `/${fmt(a.seats)}` : ''}`;
  const tip = `Developer Assist: ${fmt(a.users30d ?? 0)} developer(s) in the last 30 days${a.seats != null ? ` of ${fmt(a.seats)} seats` : ''}; ${fmt(a.fixes30d ?? 0)} fixes and ${fmt(a.detected30d ?? 0)} issues found as they typed in 30 days${a.users != null ? `; ${fmt(a.users)} developer(s) in a year` : ''}`;
  return `<span title="${esc(tip)}">${devs}</span>${a.fixes30d ? `<div class="small muted">${fmt(a.fixes30d)} fixes</div>` : ''}`;
}
/** The credit projection the FTR command center holds for the POV's Salesforce opportunity (its report). */
function projectionCell(r) {
  const p = r.projection;
  if (p?.total != null) return `<b title="${esc(`${p.account}: ${p.how === 'marked' ? 'the report marked primary' : 'the latest report'} in the FTR command center${p.at ? `, made ${day(p.at)}` : ''}${p.sold ? `, ${fmt(p.sold)} sold` : ''}`)}">${fmt(p.total)}</b>${p.sold ? `<div class="small muted">${fmt(p.sold)} sold</div>` : ''}`;
  if (p) return `<span class="small muted" title="${esc(`${p.account} in the FTR command center has no report yet`)}">no report yet</span>`;
  return r.sfId ? '<span class="small muted" title="No opportunity in the FTR command center is on this Salesforce opportunity">—</span>' : '<span class="small muted" title="Add the Salesforce opportunity link to read its projection">—</span>';
}

/** The opportunity's name, opening its Salesforce opportunity in a new tab when it has the link. */
const partnerTag = (r) => (r.partner ? ` <span class="badge" title="${r.partnerSaid ? `The main technical contact is ${esc(r.partnerName || 'a partner')}: the SE follows up with them` : `Partner POV: the POC task in Salesforce says “${esc(r.pocTask ?? '')}”`}">${r.partnerName ? `Via ${esc(r.partnerName)}` : 'Partner'}</span>` : '');
// The opportunity's name (Salesforce's) as the title; the customer under it when the name does not say it.
const oppName = (r) => (r.salesforceUrl ? `<b class="opp-link" role="link" tabindex="0" data-task="${esc(r.salesforceUrl)}" title="Open the opportunity in Salesforce">${esc(oppTitle(r))} <span class="small">↗</span></b>` : `<b>${esc(oppTitle(r))}</b>`) + partnerTag(r) + (oppSub(r) ? `<span class="small muted opp-sub" title="${esc(oppSub(r))}"><span class="opp-dot"> · </span>${esc(oppSub(r))}</span>` : '');
/** The POV's SFDC task link, under the SE's name: opens Salesforce in a new tab (a span, as it sits inside a link). */
const taskLink = (r) => (r.sfTaskUrl ? `<span class="small task-link" role="link" tabindex="0" data-task="${esc(r.sfTaskUrl)}" title="Open the POV's task in Salesforce">task ↗</span>${pen(r, 'task', 'the SFDC task link')}` : ['won', 'lost', 'cancelled'].includes(r.stage) ? '' : state.editable?.has(r.id) ? `<button type="button" class="ie-add" data-ie="task" data-id="${esc(r.id)}" title="No SFDC task link yet: add it here">+ task link</button>` : '<span class="small warn-t" title="No SFDC task link yet">no task link</span>');
/** A pencil beside what can be changed right here, for those who may change the POV. */
// What Salesforce gives a POV is not changed here: a small mark in place of the pencil says where it comes from.
const SF_KIND = { dates: ['startDate', 'endDate'], acv: ['acv'], quarter: ['closeQuarter'], task: ['sfTaskUrl'], am: ['accountManager'] };
const pen = (r, kind, what) => ((SF_KIND[kind] ?? []).some((k) => (r.sfLocked ?? []).includes(k)) ? `<span class="sf-lock" title="${esc(what)} comes from Salesforce: change it there; Get Salesforce data brings it here">SF</span>` : state.editable?.has(r.id) ? `<button type="button" class="ie-pen" data-ie="${kind}" data-id="${esc(r.id)}" title="Change ${esc(what)}" aria-label="Change ${esc(what)}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 3.5l4 4L8 20H4v-4z"/><path d="M14 6l4 4"/></svg></button>` : '');
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-task^="http"]');
  if (!t) return;
  e.preventDefault();
  e.stopPropagation();
  open(t.dataset.task, '_blank', 'noopener');
}, true);
document.addEventListener('keydown', (e) => {
  const t = e.target.closest?.('[data-task^="http"]');
  if (!t || e.key !== 'Enter') return;
  e.preventDefault();
  open(t.dataset.task, '_blank', 'noopener');
});
const COLS = [
  { key: 'pov', label: 'POV', on: true, filter: 'text', v: (r) => `${r.customer} ${r.owner.name} ${r.accountManager?.name ?? ''} ${r.tenant?.tenant ?? ''}`, sortV: (r) => r.customer, html: (r) => `<div class="pt-name">${oppName(r)}${pen(r, 'name', 'the customer and Salesforce link')}</div><div class="small muted pt-sub">${nameChip(r.owner.name, { note: 'SE', first: true })}${r.tenant ? ` · ${esc(r.tenant.tenant)}` : ''}${r.insightsOff ? ' · <span title="Insights does not count it">not in Insights</span>' : ''} ${taskLink(r)}</div>${r.managerOpen ? `<div class="small warn-t" title="Notes from the SE’s manager not done yet">📌 ${r.managerOpen} from the manager</div>` : ""}${lateBadge(r)}` },
  // Where it stands and what it needs come right after its name: they are what the page is opened for.
  { key: 'outlook', label: 'Status', on: true, filter: 'text', v: (r) => r.status?.label ?? '', sortV: (r) => STATUS_ORDER.indexOf(r.status?.key ?? ''), html: (r) => statusPill(r) },
  { key: 'status', label: 'Needs', on: true, filter: 'text', v: (r) => `${healthOf(r)} ${why(r)[1]}`, sortV: (r) => ({ 'Needs you': 0, Watch: 1, 'On track': 2, 'Before the POV': 3, Closed: 4 })[healthOf(r)] ?? 5, html: (r) => { const h = healthOf(r); const [t, x] = why(r); // A finished POV is not something to watch: what is left is said, without the badge.
      const over = ['completed', 'won', 'lost', 'cancelled'].includes(r.stage) && h !== 'Needs you';
      return `${over ? '' : `<span class="badge ${h === 'Needs you' ? 'bad' : h === 'Watch' ? 'warn' : h === 'On track' ? 'ok' : ''}">${h}</span>`}<div class="small ${over ? 'muted' : t ? `${t}-t` : 'muted'} pt-why" title="${esc(x)}">${r.stage === 'won' && !t ? '<span aria-hidden="true">🏆</span> ' : ''}${esc(x)}</div>`; } },
  { key: 'timeline', label: 'POV dates', short: 'Dates', on: true, filter: 'text', v: (r) => `${r.startDate || ''} ${r.endDate || ''}`.trim(), sortV: (r) => r.endDate || null, html: (r) => `${datesCell(r)}${pen(r, 'dates', 'the POV dates')}` },
  { key: 'povdays', label: 'Days', tip: 'Days left (or over) of the POV; planned POVs show the days to their start', on: true, num: true, filter: 'num', v: (r) => (['pov', 'technical', 'discovery', 'first_call', 'on_hold'].includes(r.stage) ? r.daysLeft : null), html: daysCell },
  { key: 'progress', label: 'Criteria', on: true, num: true, filter: 'num', v: (r) => (r.progress.total ? Math.round((100 * r.progress.met) / r.progress.total) : null), html: progressCell },
  { key: 'licence', label: 'Tenant dates', short: 'Tenant', on: true, filter: 'text', v: (r) => r.live?.summary?.license?.end ?? (r.tenant ? '' : 'none'), html: licenceCell },
  { key: 'customer', label: 'Customer', on: false, filter: 'text', v: (r) => r.customer, html: (r) => `<b>${esc(r.customer)}</b>${partnerTag(r)}${r.name && r.name !== r.customer ? `<div class="small muted">${esc(r.name)}</div>` : ''}` },
  { key: 'se', label: 'SE', on: false, filter: 'select', v: (r) => r.owner.name, html: (r) => nameChip(r.owner.name) },
  { key: 'am', label: 'Account manager', short: 'AM', tip: 'Account manager: the opportunity owner in Salesforce; until Salesforce is read, as on the POV team (Customer tab), else as picked in the FTR command center', on: true, filter: 'select', v: (r) => r.accountManager?.name ?? '', html: (r) => `${r.accountManager ? nameChip(r.accountManager.name, { email: r.accountManager.email, note: { salesforce: 'from Salesforce', report: 'from Salesforce', ftr: 'from the FTR command center' }[r.accountManager.from] ?? 'account manager', first: true }) : '<span class="muted">—</span>'}${pen(r, 'am', 'the account manager')}` },
  { key: 'amFrom', label: 'Account manager from', short: 'AM from', tip: 'Where the account manager comes from: Salesforce (the opportunity owner), else the POV team or the FTR command center', on: false, filter: 'select', v: (r) => (r.accountManager ? ({ salesforce: 'Salesforce', report: 'Salesforce', ftr: 'FTR command center', team: 'POV team' })[r.accountManager.from] ?? 'POV team' : '') },
  { key: 'manager', label: 'Manager', on: false, filter: 'select', v: (r) => r.managers?.[0]?.name ?? '', html: (r) => nameChip(r.managers?.[0]?.name ?? '') || '—' },
  { key: 'region', label: 'Sales region', short: 'Region', tip: 'The sales region the SE’s team counts in (as on Insights)', on: true, filter: 'select', v: (r) => r.region || '' },
  { key: 'stage', label: 'Stage', on: false, filter: 'select', v: (r) => state.meta.stages[r.stage] ?? r.stage, html: (r) => stageBadge(r.stage) },
  { key: 'start', label: 'POV start', on: false, filter: 'text', v: (r) => r.startDate || '', html: (r) => (r.startDate ? day(r.startDate) : '—') },
  { key: 'end', label: 'POV end', on: false, filter: 'text', v: (r) => r.endDate || '', html: (r) => (r.endDate ? day(r.endDate) : '—') },
  { key: 'close', label: 'Close date', short: 'Close', on: false, filter: 'text', v: (r) => r.closeDate || '', html: (r) => closeCell(r) },
  { key: 'days', label: 'Days left', on: false, num: true, filter: 'num', v: (r) => (['pov', 'technical', 'discovery', 'first_call'].includes(r.stage) ? r.daysLeft : null), html: (r) => (['pov', 'technical', 'discovery', 'first_call'].includes(r.stage) && r.daysLeft !== null ? `<span class="${r.daysLeft < 0 ? 'bad-t' : r.daysLeft <= 7 ? 'warn-t' : ''}">${r.daysLeft}</span>` : '—') },
  { key: 'criteria', label: 'Criteria met', short: 'Met', on: false, num: true, filter: 'num', v: (r) => (r.progress.total ? Math.round((100 * r.progress.met) / r.progress.total) : null), html: (r) => (r.progress.total ? `${r.progress.met}/${r.progress.total} <span class="small muted">${Math.round((100 * r.progress.met) / r.progress.total)}%</span>` : '—') },
  { key: 'must', label: 'Must-haves', short: 'Must', on: false, num: true, filter: 'num', v: (r) => (r.progress.must ? r.progress.mustMet : null), html: (r) => (r.progress.must ? `<span class="${r.progress.mustMet === r.progress.must ? 'ok-t' : ''}">${r.progress.mustMet}/${r.progress.must}</span>` : '—') },
  { key: 'tStart', label: 'Tenant start', short: 'T. start', on: false, filter: 'text', v: (r) => r.live?.summary?.license?.start ?? '', html: (r) => (r.live?.summary?.license?.start ? day(r.live.summary.license.start) : '—') },
  { key: 'tEnd', label: 'Tenant end', short: 'T. end', on: false, filter: 'text', v: (r) => r.live?.summary?.license?.end ?? '', html: (r) => tenantEnd(r.live?.summary?.license?.end, r.endDate) },
  { key: 'tenant', label: 'Tenant name', short: 'Tenant', on: false, filter: 'text', v: (r) => r.tenant?.tenant ?? '', html: (r) => (r.tenant ? esc(r.tenant.tenant) : r.stage === 'pov' ? '<span class="warn-t">not connected</span>' : '—') },
  { key: 'scans', label: 'Scans 7d', on: false, num: true, filter: 'num', v: (r) => n0(r.live?.summary?.scans7d) },
  { key: 'critical', label: 'Critical', on: false, num: true, filter: 'num', v: (r) => n0(r.live?.summary?.findings?.critical) },
  { key: 'high', label: 'High', on: false, num: true, filter: 'num', v: (r) => n0(r.live?.summary?.findings?.high) },
  { key: 'users', label: 'Users active', short: 'Users', on: false, num: true, filter: 'num', v: (r) => n0(r.live?.summary?.users?.active), html: (r) => (r.live?.summary?.users?.total != null ? `${r.live.summary.users.active}/${r.live.summary.users.total}` : '—') },
  { key: 'credits', label: 'Credits used', on: false, num: true, filter: 'num', v: (r) => n0(r.live?.summary?.credits?.used) },
  { key: 'saved', label: 'AI saved (h)', short: 'AI h', on: false, num: true, filter: 'num', v: (r) => (r.value?.hours ? Math.round(r.value.hours) : null) },
  { key: 'acv', label: 'ACV', tip: 'ACV converted (USD) from Salesforce: new business + upsell (SF marks it). Typed in Edit details only while Salesforce has none', on: true, num: true, filter: 'num', v: (r) => (Number.isFinite(r.acv) ? r.acv : null), sortV: (r) => (Number.isFinite(r.acv) ? r.acv : null), html: (r) => `${Number.isFinite(r.acv) ? `<b class="acv">${esc(acvText(r.acv))}</b>` : '<span class="muted">—</span>'}${pen(r, 'acv', 'the ACV')}` },
  { key: 'quarter', label: 'Closes', tip: 'Closing quarter, as in Salesforce (given by the SE)', on: true, filter: 'select', v: (r) => quarterLabel(r.closeQuarter) || '', sortV: (r) => r.closeQuarter || null, html: (r) => `${r.closeQuarter ? `<span class="${r.closeQuarter < quarterOf() && !['won', 'lost', 'cancelled'].includes(r.stage) ? 'bad-t' : ''}">${esc(quarterLabel(r.closeQuarter))}</span>` : '<span class="muted">—</span>'}${pen(r, 'quarter', 'the closing quarter')}` },
  { key: 'ftr', label: 'FTR', on: true, filter: 'select', v: (r) => (r.ftr?.state === 'done' ? r.ftr.letters : r.ftr?.state === 'none' ? '✕' : 'NA'), sortV: (r) => (r.ftr?.state === 'done' ? r.ftr.letters.length : r.ftr?.state === 'none' ? 0 : -1), html: ftrCell },
  { key: 'povCredits', label: 'Credits', tip: 'POV credits: available / total on the POV tenant, and what the last 30 days used', on: true, num: true, filter: 'num', v: (r) => r.creditUse?.used30d ?? r.creditUse?.used ?? null, html: povCreditsCell },
  { key: 'apma', label: 'APMA', tip: 'APMA report: Yes when one is attached to the POV (Customer tab)', on: true, filter: 'select', v: (r) => (r.apma ? 'Yes' : 'No'), html: (r) => (r.apma ? `<span class="badge ok" title="${esc(`APMA report${r.apma.name ? `: ${r.apma.name}` : ''}${r.apma.at ? `, added ${new Date(r.apma.at).toLocaleDateString()}` : ''}`)}">Yes</span>` : '<span class="muted">No</span>') },
  { key: 'devAssist', label: 'Dev Assist', short: 'Dev', tip: 'Developer Assist on the POV tenant: developers in the last 30 days / seats, and their fixes', on: true, num: true, filter: 'num', v: (r) => (r.devAssist ? r.devAssist.users30d ?? 0 : null), html: devAssistCell },
  { key: 'ftrCredits', label: 'Projection', short: 'Proj.', tip: 'Credit projection read from the FTR command center (its report for the POV’s Salesforce opportunity)', on: true, num: true, filter: 'num', v: (r) => r.projection?.total ?? null, html: projectionCell },
  { key: 'health', label: 'Health', on: false, filter: 'select', v: (r) => healthOf(r), html: (r) => { const h = healthOf(r); return `<span class="badge ${h === 'Needs you' ? 'bad' : h === 'Watch' ? 'warn' : h === 'On track' ? 'ok' : ''}">${h}</span>`; } },
  { key: 'next', label: 'Next step', short: 'Next', tip: 'From the notes of the latest session', on: false, filter: 'text', v: (r) => r.next || '' },
  { key: 'task', label: 'SFDC task link', short: 'Task', tip: 'The POV task in Salesforce, or that none is given yet', on: false, filter: 'select', v: (r) => (r.sfTaskUrl ? 'Given' : 'None'), html: (r) => taskLink(r) || '—' },
  { key: 'sfStage', label: 'Salesforce stage', short: 'SF stage', on: false, filter: 'select', v: (r) => r.sf?.stage ?? '' },
  { key: 'note', label: 'Last note', short: 'Note', on: false, filter: 'text', v: (r) => r.lastNoteAt ?? '', html: (r) => (r.lastNoteAt ? ago(r.lastNoteAt) : '—') },
];
// The table's new layout (1.0.110): everyone starts on it once; their own choice of columns after that is kept.
if (ui.tableV !== 2) {
  ui.cols = null;
  ui.colsKnown = null;
  ui.colFilter = {};
  ui.sort = null;
  ui.tableV = 2;
  local.set('cc.dash', ui);
}
// A column added since someone chose theirs is shown when it is on by default (they can hide it again).
if (ui.cols) {
  const known = new Set(ui.colsKnown ?? ui.cols);
  const added = COLS.filter((c) => c.on && !known.has(c.key)).map((c) => c.key);
  if (added.length || !ui.colsKnown) {
    ui.cols = COLS.map((c) => c.key).filter((k) => ui.cols.includes(k) || added.includes(k));
    ui.colsKnown = COLS.map((c) => c.key);
    local.set('cc.dash', ui);
  }
}
/**
 * The columns in the order the Admin set for everyone (dragging a heading); a column added since keeps its place
 * after the one it follows by default. Which columns are shown stays each person's own choice.
 */
function orderedCols() {
  const want = (state.meta?.portfolioColumns ?? []).filter((k) => COLS.some((c) => c.key === k));
  if (!want.length) return COLS;
  const out = want.map((k) => COLS.find((c) => c.key === k));
  COLS.forEach((c, i) => {
    if (out.includes(c)) return;
    const before = COLS.slice(0, i).reverse().find((x) => out.includes(x));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, c);
  });
  return out;
}
const shownCols = () => orderedCols().filter((c) => (ui.cols ? ui.cols.includes(c.key) : c.on));
/** "> 5", "<10", "=0" or plain text: what a filter box asks for. */
function passes(col, r, want) {
  if (!want) return true;
  const v = col.v(r);
  if (col.filter === 'select') return String(v ?? '') === want;
  if (col.filter === 'num') {
    const m = /^\s*(>=|<=|>|<|=)?\s*(-?\d+(?:\.\d+)?)\s*$/.exec(want);
    if (!m) return String(v ?? '').includes(want);
    if (v === null || v === undefined) return false;
    const x = Number(m[2]);
    return { '>': v > x, '<': v < x, '>=': v >= x, '<=': v <= x, '=': v === x, undefined: v === x }[m[1]];
  }
  // Text matches what is stored or what is shown ("2026-11", "Nov", "Dec 30", "ended" all find a date).
  const w = want.toLowerCase();
  if (String(v ?? '').toLowerCase().includes(w)) return true;
  if (!col.html) return false;
  const shown = String(col.html(r) ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  return shown.includes(w);
}
/** A number filter that is not one (">x", "abc") says so instead of quietly matching nothing. */
const badNum = (col, want) => col.filter === 'num' && want && !/^\s*(>=|<=|>|<|=)?\s*-?\d+(?:\.\d+)?\s*$/.test(want);
/** The rows in the order asked (Sort by, or a column's heading), else the most urgent first. */
function sortRows(rows) {
  const s = ui.sort && COLS.find((c) => c.key === ui.sort.key);
  if (!s) return rows;
  const dir = ui.sort.dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = (s.sortV ?? s.v)(a);
    const y = (s.sortV ?? s.v)(b);
    if (x === y) return 0;
    if (x === null || x === undefined || x === '') return 1;
    if (y === null || y === undefined || y === '') return -1;
    return (s.num ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * dir;
  });
}
function tableRows(rows) {
  const cols = shownCols();
  const f = ui.colFilter ?? {};
  let out = sortRows(rows.filter((r) => cols.every((c) => passes(c, r, f[c.key]))));
  // No column chosen: the most urgent first (needs you, then watch, …), then the soonest to end.
  if (!(ui.sort && COLS.some((c) => c.key === ui.sort.key))) out = [...out].sort((a, b) => (STATUS_RANK[healthOf(a)] ?? 5) - (STATUS_RANK[healthOf(b)] ?? 5) || (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
  return out;
}
const STATUS_RANK = { 'Needs you': 0, Watch: 1, 'On track': 2, 'Before the POV': 3, Closed: 4 };
// The table's groups, in this order: what is running first.
const STAGE_GROUPS = [
  ['running', 'POV running', (r) => r.stage === 'pov'],
  ['before', 'Before the POV', (r) => ['first_call', 'discovery', 'technical'].includes(r.stage)],
  ['done', 'POV completed or on hold', (r) => ['completed', 'on_hold'].includes(r.stage)],
  ['closed', 'Won, lost or cancelled', (r) => ['won', 'lost', 'cancelled'].includes(r.stage)],
];
function tableHtml(rows, everything = rows.length) {
  // A column empty in every row says nothing: left out (it comes back when it has something).
  // The same for a column of nothing but NA (FTR), No (APMA) or no projection.
  // A column that can be filled in place stays, empty or not, for someone who can change those rows.
  const fillable = (c) => ['acv', 'quarter', 'am'].includes(c.key) && rows.some((r) => state.editable?.has(r.id));
  // A column empty in every row is left out of the default set; one a person picked under Columns is always shown.
  const picked = (c) => ui.cols?.includes(c.key) && !COLS.find((x) => x.key === c.key)?.on;
  const cols = shownCols().filter((c) => c.key === 'pov' || picked(c) || c.key === 'customer' || fillable(c) || rows.some((r) => { const v = c.v(r); return v !== null && v !== undefined && v !== '' && v !== 'none' && !(v === 'NA' && c.key === 'ftr') && !(v === 'No' && c.key === 'apma'); }));
  const f = ui.colFilter ?? {};
  const list = tableRows(rows);
  const opts = (c) => [...new Set(rows.map((r) => String(c.v(r) ?? '')).filter(Boolean))].sort();
  const arrow = (c) => (ui.sort?.key === c.key ? (ui.sort.dir === 'desc' ? ' ▼' : ' ▲') : '');
  const any = Object.values(f).some(Boolean);
  return `<div class="panel ptable-wrap"><div class="ptable-meta small muted">${list.length} of ${everything} shown${rows.some((r) => (r.sfLocked ?? []).length) ? ' <span class="pt-from" title="POV dates, account manager, ACV, closing quarter and the task link: changed in Salesforce, then brought here by Get Salesforce data">· ☁️ dates, account manager, ACV and closing quarter come from Salesforce</span>' : ''}${any ? ' · <button class="btn sm ghost" data-act="clear-cols">Clear column filters</button>' : ''}<span class="spacer"></span><button class="btn sm ghost" data-act="colfilters" aria-pressed="${Boolean(ui.showColFilters)}" title="A filter under each column: text, a choice, or a number like >5, <10, =0">${ui.showColFilters ? 'Hide column filters' : 'Filter by column'}</button></div>
    <div class="ptable-scroll"><table class="ptable${can('settings.manage') ? ' can-move' : ''}"><thead><tr>${cols.map((c) => `<th data-col="${c.key}"${can('settings.manage') ? ` draggable="true" title="Drag to move this column for everyone"` : ''} class="${c.num ? 'n' : ''}" aria-sort="${ui.sort?.key === c.key ? (ui.sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}"><button type="button" data-sort="${c.key}" aria-label="Sort by ${esc(c.label)}" title="${esc(c.tip ?? c.label)}">${esc(c.short ?? c.label)}${arrow(c)}</button></th>`).join('')}</tr>
      ${ui.showColFilters || any ? `<tr class="frow">${cols.map((c) => `<th>${c.filter === 'select' ? `<select data-cf="${c.key}" aria-label="Filter ${esc(c.label)}"><option value="">All</option>${opts(c).map((o) => `<option ${f[c.key] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : `<input data-cf="${c.key}" value="${esc(f[c.key] ?? '')}" placeholder="${c.filter === 'num' ? '>0' : 'Filter'}" aria-label="Filter ${esc(c.label)}"${badNum(c, f[c.key]) ? ' aria-invalid="true" title="Use a number, or >, <, = and a number: >5, <10, =0"' : ''}>`}</th>`).join('')}</tr>` : ''}</thead>
      ${groupedBodies(list, cols)}</table></div></div>`;
}
/** The table's rows under a heading row per group (Group by), each with its count; a group can be folded. */
function groupedBodies(list, cols) {
  const row = (r) => `<tr data-row="${esc(r.id)}" class="${ui.open === r.id ? 'selected' : ''}${late(r) ? ' pt-late' : startLate(r) ? ' pt-startlate' : ''}" tabindex="0"${late(r) || startLate(r) ? ` title="${esc(lateText(r))}"` : ''}>${cols.map((c) => `<td class="${c.num ? 'n' : ''} pt-${c.key}">${c.html ? c.html(r) : esc(c.v(r) ?? '—') || '—'}</td>`).join('')}</tr>`;
  if (!list.length) return `<tbody><tr><td colspan="${cols.length}" class="muted">Nothing matches these filters.</td></tr></tbody>`;
  const by = groupOf();
  if (by === 'none') return `<tbody>${list.map(row).join('')}</tbody>`;
  return groupsOf(list, by).map(([name, inGroup]) => {
    const key = `${by}:${name}`;
    const closed = (ui.closedGroups ?? []).includes(key);
    const needs = inGroup.filter((r) => healthOf(r) === 'Needs you').length;
    const lateN = inGroup.filter(late).length;
    return `<tbody class="pt-group"><tr class="pt-ghead"><th colspan="${cols.length}"><button type="button" data-group="${esc(key)}" aria-expanded="${!closed}">${closed ? '▸' : '▾'} ${esc(name)} <span class="muted">${inGroup.length}</span>${needs ? ` <span class="bad-t small">· ${needs} need you</span>` : ''}${lateN ? ` <span class="bad-t small">· ${lateN} late</span>` : ''}${(() => { const v = acvOpen(inGroup); return v ? ` <span class="small" title="${esc(ACV_OPEN_TIP)}">· ACV open ${esc(acvText(v))}</span>` : ''; })()}</button></th></tr>${closed ? '' : inGroup.map(row).join('')}</tbody>`;
  }).join('');
}
function wireTable(main, rows) {
  wireColumnMoves(main);
  wireEdits(main);
  for (const b of main.querySelectorAll('[data-group]'))
    b.addEventListener('click', () => {
      const set = new Set(ui.closedGroups ?? []);
      set.has(b.dataset.group) ? set.delete(b.dataset.group) : set.add(b.dataset.group);
      ui.closedGroups = [...set];
      save();
      redraw();
    });
  main.querySelector('[data-act="colfilters"]')?.addEventListener('click', () => {
    ui.showColFilters = !ui.showColFilters;
    save();
    redraw();
  });
  const rerender = redraw;
  for (const b of main.querySelectorAll('[data-sort]'))
    b.addEventListener('click', () => {
      const k = b.dataset.sort;
      ui.sort = ui.sort?.key === k ? (ui.sort.dir === 'asc' ? { key: k, dir: 'desc' } : null) : { key: k, dir: 'asc' };
      save();
      rerender();
    });
  let timer;
  for (const el of main.querySelectorAll('[data-cf]'))
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        ui.colFilter = { ...(ui.colFilter ?? {}), [el.dataset.cf]: el.value };
        save();
        rerender();
        setTimeout(() => {
          const again = document.querySelector(`[data-cf="${el.dataset.cf}"]`);
          if (again?.tagName === 'INPUT') {
            again.focus();
            again.setSelectionRange(again.value.length, again.value.length);
          }
        });
      }, el.tagName === 'SELECT' ? 0 : 300);
    });
  main.querySelector('[data-act="clear-cols"]')?.addEventListener('click', () => ((ui.colFilter = {}), save(), rerender()));
  const go = (id) => (location.hash = wide() ? `#/dashboard?open=${encodeURIComponent(id)}` : `#/opp/${encodeURIComponent(id)}`);
  for (const tr of main.querySelectorAll('tr[data-row]')) {
    tr.addEventListener('click', (e) => !e.target.closest('a,button,select,input,form,.ie-form') && go(tr.dataset.row));
    tr.addEventListener('keydown', (e) => e.key === 'Enter' && !e.target.closest('form') && go(tr.dataset.row));
  }
  main.querySelector('[data-act="cols"]')?.addEventListener('click', () => {
    const on = new Set(shownCols().map((c) => c.key));
    openDialog(
      `<form class="dbody" id="colsForm"><h2>Columns</h2><p class="small muted">Tick any detail to add it as a column; each one is sorted and filtered like the rest. Your choice is kept on this browser.</p><div class="cols-pick">${orderedCols().map((c) => `<label class="check"><input type="checkbox" name="${c.key}" ${on.has(c.key) ? 'checked' : ''} ${c.key === 'customer' ? 'disabled checked' : ''}> ${esc(c.label)}</label>`).join('')}</div>
        ${can('settings.manage') ? `<p class="small muted">Drag a column’s heading in the table to move it: the order is everyone’s.${state.meta?.portfolioColumns?.length ? ' <button type="button" class="btn sm ghost" data-order-reset>Back to the default order</button>' : ''}</p>` : ''}
        <div class="dialog-actions"><button type="button" class="btn ghost" data-default>Default columns</button><span class="spacer"></span><button class="btn primary">Show</button></div></form>`,
      {
        onOpen(d) {
          const form = d.querySelector('form');
          d.querySelector('[data-default]').addEventListener('click', () => ((ui.cols = null), save(), closeDialog(), rerender()));
          d.querySelector('[data-order-reset]')?.addEventListener('click', async () => {
            closeDialog();
            await saveOrder([]);
          });
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            ui.cols = ['customer', ...COLS.filter((c) => c.key !== 'customer' && form[c.key].checked).map((c) => c.key)];
            ui.colsKnown = COLS.map((c) => c.key);
            save();
            closeDialog();
            rerender();
          });
        },
      },
    );
  });
  main.querySelector('[data-act="csv"]')?.addEventListener('click', () => {
    const cols = shownCols();
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [cols.map((c) => cell(c.label)).join(','), ...tableRows(rows).map((r) => cols.map((c) => cell(c.v(r))).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }));
    a.download = `Kendra portfolio ${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
}

function groupedRows(rows) {
  const by = groupOf();
  if (by === 'none') return rowsHtml(rows);
  return groupsOf(rows, by).map(([name, list]) => `<div class="group-title"><h2>${esc(name)}</h2><span>${list.length}</span></div>${rowsHtml(list)}`).join('');
}

function wire(main, { owner, regions }) {
  const rerender = redraw;
  let timer;
  main.querySelector('#fQ')?.addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      ui.q = e.target.value;
      save();
      rerender();
      setTimeout(() => {
        const el = document.querySelector('#fQ');
        el?.focus();
        el?.setSelectionRange(el.value.length, el.value.length);
      });
    }, 250);
  });
  for (const b of main.querySelectorAll('[data-focus]')) b.addEventListener('click', () => ((ui.focus = ui.focus === b.dataset.focus ? '' : b.dataset.focus), save(), rerender()));
  for (const b of main.querySelectorAll('[data-clear]')) b.addEventListener('click', () => ((ui[b.dataset.clear] = ''), save(), rerender()));
  main.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
    Object.assign(ui, { q: '', focus: '', owner: '', region: '', stage: '' });
    save();
    rerender();
  });
  main.querySelector('.closed-fold')?.addEventListener('toggle', (e) => ((ui.showClosed = e.target.open), save()));
  for (const b of main.querySelectorAll('[data-view]')) b.addEventListener('click', () => ((ui.view = b.dataset.view), save(), rerender()));
  for (const b of main.querySelectorAll('[data-ptab]')) b.addEventListener('click', () => ((ui.ptab = b.dataset.ptab), save(), rerender()));
  main.querySelector('#fGroup')?.addEventListener('change', (e) => ((ui.groupBy = e.target.value), save(), rerender()));
  main.querySelector('#fSort')?.addEventListener('change', (e) => ((ui.sort = e.target.value ? { key: e.target.value, dir: ui.sort?.dir ?? 'asc' } : null), save(), rerender()));
  main.querySelector('[data-sortdir]')?.addEventListener('click', () => ((ui.sort = { ...ui.sort, dir: ui.sort.dir === 'desc' ? 'asc' : 'desc' }), save(), rerender()));
  main.querySelector('[data-act="filters"]')?.addEventListener('click', () => openFilters(owner, regions));
  main.querySelector('[data-act="tools"]')?.addEventListener('click', () => openTools());
  pageDrop();
}

/** Everything that narrows the list, in one sheet. */
function openFilters(owner, regions) {
  const sel = (name, options, value) => `<select name="${name}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  openDialog(
    `<form class="dbody" id="filtersForm"><h2>Filters</h2>
      <label class="field">Whose POVs<select name="owner">${peopleOptions(owner, { any: true, anyLabel: state.session.user.role === 'associate' ? 'Mine' : 'Everyone I can see' })}</select></label>
      ${regions.length > 1 ? `<label class="field">Sales region${sel('region', [['', 'Every sales region'], ...regions.map((x) => [x, x])], ui.region ?? '')}</label>` : ''}
      <label class="field">Stage${sel('stage', [['', 'Every stage'], ...Object.entries(state.meta.stages)], ui.stage ?? '')}</label>
      <label class="field">Group by${sel('groupBy', Object.entries(GROUPS), groupOf())}</label>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-reset>Clear all</button><span class="spacer"></span><button class="btn primary">Show</button></div>
    </form>`,
    {
      onOpen(d) {
        const f = d.querySelector('form');
        d.querySelector('[data-reset]').addEventListener('click', () => {
          Object.assign(ui, { owner: '', region: '', stage: '', groupBy: 'stage' });
          save();
          closeDialog();
          redraw();
        });
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          Object.assign(ui, { owner: f.owner.value, region: f.region?.value ?? '', stage: f.stage.value, groupBy: f.groupBy.value });
          save();
          closeDialog();
          redraw();
        });
      },
    },
  );
}

/** The less frequent things to do from the list. */
function openTools() {
  openDialog(
    `<div class="dbody"><h2>More</h2>
      <nav class="more-list">
        <button type="button" data-t="sf"><span>Bring in a Salesforce report</span><small class="muted">Stage, ACV (in US dollars) and close date beside each POV</small></button>
        <button type="button" data-t="results"><span>Results pages</span><small class="muted">One per POV, to share or download</small></button>
        <button type="button" data-action="refresh-all"><span>Read every POV tenant now</span><small class="muted">Otherwise every ${(state.overview?.intervalMinutes ?? 480) >= 60 ? `${Math.round(((state.overview?.intervalMinutes ?? 480) / 60) * 10) / 10} hours` : `${state.overview?.intervalMinutes} minutes`}, by itself</small></button>
      </nav>
      <div class="dialog-actions"><button class="btn" data-close>Close</button></div></div>`,
    {
      onOpen(d) {
        d.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        d.querySelector('[data-t="sf"]').addEventListener('click', () => (closeDialog(), setTimeout(() => openSfImport(), 50)));
        d.querySelector('[data-t="results"]').addEventListener('click', () => (closeDialog(), setTimeout(() => openResults(), 50)));
        d.querySelector('[data-action="refresh-all"]').addEventListener('click', () => closeDialog());
      },
    },
  );
}

// Results pages: every POV the viewer can see (with the person and stage filters applied), one per line.
async function openResults() {
  const q = new URLSearchParams();
  if (ui.owner) q.set('owner', ui.owner);
  if (ui.stage) q.set('stage', ui.stage);
  const { results } = await api(`/results?${q}`);
  const scope = [ui.owner ? state.users.find((u) => u.id === ui.owner)?.name : 'everyone you can see', ui.stage ? state.meta.stages[ui.stage] ?? 'open' : ''].filter(Boolean).join(' · ');
  await openDialog(
    `<div class="dbody"><h2>Results pages</h2>
      <p class="muted" style="margin:0">One page per POV, opening with the Checkmarx One platform slide, with only its engines and their status. Select any engine for its record. A POV marked successful also has its <b>final</b> copy, kept as it stood then. Showing ${esc(scope)}.</p>
      ${results.length ? `<div class="table-wrap"><table><thead><tr><th>Customer</th><th>SE</th><th>Stage</th><th class="n">Criteria</th><th>Final copy</th><th></th></tr></thead><tbody>${results
        .map((r) => `<tr><td><b>${esc(oppTitle(r))}</b>${oppSub(r) ? `<div class="small muted">${esc(oppSub(r))}</div>` : ''}${r.tenant ? `<div class="small muted">${esc(r.tenant)}</div>` : ''}</td><td>${esc(r.owner)}</td><td>${esc(state.meta.stages[r.stage])}${r.povResult === 'successful' ? ' <span class="badge ok">successful</span>' : ''}</td><td class="n">${r.progress.met}/${r.progress.total}<div class="small muted">${r.progress.percent}%</div></td><td class="small">${r.finalAt ? `${esc(when(r.finalAt))}` : '<span class="muted">—</span>'}</td><td><div class="row" style="flex-wrap:nowrap"><a class="btn sm" href="/api/opportunities/${esc(r.id)}/results" target="_blank" rel="noopener">Open</a>${r.finalAt ? `<a class="btn sm" href="/api/opportunities/${esc(r.id)}/results?final=1" target="_blank" rel="noopener">Final</a>` : ''}<button class="btn sm" data-dl="${esc(r.id)}" data-final="${r.finalAt ? 1 : ''}">Download</button></div></td></tr>`)
        .join('')}</tbody></table></div>` : '<p class="empty">No POV with success criteria yet.</p>'}
      <div class="dialog-actions"><button class="btn ghost" data-close>Close</button>${results.length ? `<button class="btn primary" data-all>Download all (${results.length}) as .zip</button>` : ''}</div></div>`,
    {
      wide: true,
      onOpen(d) {
        d.querySelector('[data-close]').addEventListener('click', () => closeDialog());
        d.querySelector('[data-all]')?.addEventListener('click', () => attempt(() => download(`/results/download?${q}`), 'Downloaded'));
        for (const b of d.querySelectorAll('[data-dl]')) b.addEventListener('click', () => attempt(() => download(`/opportunities/${b.dataset.dl}/results?download=1${b.dataset.final ? '&final=1' : ''}`), 'Downloaded'));
      },
    },
  );
}

const GROUPS = { stage: 'Stage', quarter: 'Closing quarter', owner: 'SE', team: 'Team (manager)', region: 'Sales region', health: 'Health', outlook: 'Status', endMonth: 'End month', apma: 'APMA report', task: 'SFDC task link', none: 'No grouping' };
const groupOf = () => Object.keys(GROUPS).find((k) => k === ui.groupBy) ?? 'stage';
const STAGE_ORDER = ['pov', 'first_call', 'discovery', 'technical', 'on_hold', 'completed', 'won', 'lost', 'cancelled'];
// A POV's status from facts (no score): its word, and on hover the reasons and the facts it rests on.
const STATUS_ORDER = ['must-failed', 'blocked', 'behind', 'awaiting', 'in-progress', 'proven', 'on-hold', 'not-started', 'successful', 'unsuccessful', 'won', 'lost', 'cancelled'];
const statusPill = (r) => (r.status ? `<span class="spill ${esc(r.status.tone)}" title="${esc([...r.status.reasons, ...r.status.facts].join('\n'))}">${esc(r.status.label)}</span>` : '<span></span>');
const groupKey = (by, r) =>
  by === 'owner' ? r.owner.name
  : by === 'team' ? r.managers[0]?.name ?? r.owner.name
  : by === 'region' ? r.region || 'No sales region'
  : by === 'stage' ? state.meta.stages[r.stage] ?? r.stage
  : by === 'outlook' ? r.status?.label ?? 'No status'
  : by === 'health' ? healthOf(r)
  : by === 'endMonth' ? (r.endDate ? new Date(`${String(r.endDate).slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : 'No end date')
  : by === 'quarter' ? (quarterLabel(r.closeQuarter) || 'No closing quarter')
  : by === 'apma' ? (r.apma ? 'APMA report attached' : 'No APMA report')
  : by === 'task' ? (r.sfTaskUrl ? 'SFDC task link given' : 'No SFDC task link')
  : '';
/** The rows in their groups, the groups in a sensible order (stages as the work goes, months by date, else A–Z). */
function groupsOf(rows, by) {
  const groups = new Map();
  for (const r of rows) {
    const k = groupKey(by, r);
    if (!groups.has(k)) groups.set(k, { list: [], order: by === 'stage' ? STAGE_ORDER.indexOf(r.stage) : by === 'endMonth' ? String(r.endDate || '9999').slice(0, 7) : by === 'quarter' ? r.closeQuarter || '9999' : by === 'health' ? STATUS_RANK[k] ?? 9 : k });
    groups.get(k).list.push(r);
  }
  return [...groups].sort((a, b) => (typeof a[1].order === 'number' ? a[1].order - b[1].order : String(a[1].order).localeCompare(String(b[1].order)))).map(([k, g]) => [k, g.list]);
}

export function feed(events, rows, { showOpp = true } = {}) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const filters = [['all', 'All'], ['failed', 'Failed'], ['running', 'Running'], ['completed', 'Completed'], ['fusion', 'Fusion'], ['last', 'LAST'], ['project', 'Projects']];
  const f = ui.feed || 'all';
  const match = (e) => f === 'all' || e.kind === f || (f === 'running' && e.kind === 'queued') || (f === 'failed' && ['partial', 'canceled'].includes(e.kind)) || ((f === 'fusion' || f === 'last') && e.scanType === f);
  const list = events.filter(match).slice(0, 150);
  const fresh = (e) => lastSeen && Date.parse(e.at) > lastSeen;
  const n = events.filter(fresh).length;
  return `<div class="filters">${filters.map(([k, l]) => `<button class="filter" data-feed="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}${n ? `<span class="small muted" style="margin-left:auto">${n} new since your last visit</span>` : ''}</div>
    <ul class="feed">${
      list.length
        ? list
            .map((e) => {
              const [icon, label] = KIND[e.kind] ?? KIND.other;
              const r = byId.get(e.povId);
              const meta = [showOpp && r ? r.customer : '', e.branch, e.initiator, e.origin, (e.engines ?? []).join(', ')].filter(Boolean).join(' · ');
              return `<li class="${fresh(e) ? 'fresh' : ''}" ${showOpp ? `data-go="#/opp/${esc(e.povId)}/tenant"` : ''}>
                <span class="icon k-${e.kind}">${icon}</span>
                <div><div class="t">${esc(label)} · <b>${esc(e.project || e.projectId)}</b> ${scanTypeBadge(e.scanType)}</div><div class="m">${esc(meta)}</div>${e.reason ? `<div class="m bad-t">${esc(e.reason)}</div>` : ''}</div>
                <span class="when" title="${esc(when(e.at))}">${ago(e.at)}</span></li>`;
            })
            .join('')
        : '<li style="display:block" class="empty">Nothing here yet.</li>'
    }</ul>`;
}

// ——— Salesforce report: a file dropped here (or chosen) is matched to the POVs by their Opportunity ID ———

async function uploadReport(file) {
  if (!/\.(xlsx|csv|html?)$/i.test(file.name)) throw new Error('Use the report exported from Salesforce as .xlsx or .csv.');
  const res = await fetch('/api/salesforce/import', { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `The report was not taken (${res.status}).`);
  return body;
}

function importResult(r) {
  const d = r.detail;
  return `<div class="stack" style="gap:10px">
    <div class="row center"><span class="badge ok">${r.matched} matched</span>${r.unmatched ? `<span class="badge warn">${r.unmatched} not matched</span>` : ''}<span class="small muted">${r.rows} rows · columns: ${esc(d.columns.join(', '))}</span></div>
    ${d.matched.length ? `<div class="table-wrap"><table><thead><tr><th>POV</th><th>Salesforce stage</th><th>What changed</th></tr></thead><tbody>${d.matched.map((m) => `<tr><td><a href="#/dashboard?open=${esc(m.id)}" data-close>${esc(m.customer)}</a>${m.how === 'name' ? ' <span class="small muted">(by name)</span>' : ''}</td><td>${esc(m.stage)}</td><td class="small">${m.changes.length ? esc(m.changes.join(' · ')) : '<span class="muted">nothing new</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${d.unmatched.length ? `<details><summary class="small">Not matched to a POV (${d.unmatched.length})</summary><p class="small muted">Rows for opportunities without a POV here, or whose POV has no Salesforce link. Add the opportunity’s Salesforce link (it holds the 006… ID) to the POV and bring the report in again.</p><div class="small">${d.unmatched.slice(0, 60).map((u) => esc([u.account, u.name].filter(Boolean).join(' — '))).join('<br>')}</div></details>` : ''}
  </div>`;
}

async function openSfImport(file = null) {
  const { imports } = await api('/salesforce/imports');
  await openDialog(
    `<div class="dbody stack"><h2>Salesforce report</h2>
      <p class="muted" style="margin:0">Bring Salesforce’s stage, ACV (in US dollars), close date and next step in beside each POV — no API needed. In Salesforce, run an <b>Opportunities</b> report with the columns <b>Opportunity ID</b>, Opportunity Name, Account Name, Stage, ACV New Business (converted), ACV Upsell (converted), Close Date, Probability and Next Step, then <b>Export → Details only → .xlsx</b>. Rows match a POV by the ID in its Salesforce link. Nothing is written back to Salesforce.</p>
      <label class="drop" id="sfDrop"><input type="file" id="sfFile" accept=".xlsx,.csv" hidden><b>Drop the report here</b> or click to choose it<div class="small">.xlsx or .csv · up to 15 MB · you can also drop it anywhere on the Portfolio</div></label>
      <div id="sfOut"></div>
      ${imports.length ? `<details><summary class="small">Earlier reports (${imports.length})</summary><div class="small stack" style="gap:4px;margin-top:6px">${imports.slice(0, 10).map((x) => `<div>${esc(when(x.at))} · ${esc(x.source === 'mailbox' ? 'from the report mailbox' : x.by)} · ${x.rows} rows, ${x.matched.length} of your POVs</div>`).join('')}</div></details>` : ''}
      <div class="dialog-actions"><span class="small muted">Admins can have this happen by itself: Settings → Salesforce.</span><span class="spacer"></span><button class="btn" data-close>Close</button></div></div>`,
    {
      wide: true,
      onOpen(dlg) {
        const out = dlg.querySelector('#sfOut');
        const go = async (f) => {
          out.innerHTML = '<div class="muted">Reading the report…</div>';
          try {
            const r = await uploadReport(f);
            out.innerHTML = importResult(r);
            reread();
          } catch (error) {
            out.innerHTML = `<p class="form-error">${esc(error.message)}</p>`;
          }
          for (const a of out.querySelectorAll('[data-close]')) a.addEventListener('click', () => closeDialog());
        };
        for (const b of dlg.querySelectorAll('button[data-close]')) b.addEventListener('click', () => closeDialog());
        const drop = dlg.querySelector('#sfDrop');
        dlg.querySelector('#sfFile').addEventListener('change', (e) => e.target.files[0] && go(e.target.files[0]));
        drop.addEventListener('dragover', (e) => (e.preventDefault(), drop.classList.add('over')));
        drop.addEventListener('dragleave', () => drop.classList.remove('over'));
        drop.addEventListener('drop', (e) => {
          e.preventDefault();
          e.stopPropagation();
          drop.classList.remove('over');
          if (e.dataTransfer.files[0]) go(e.dataTransfer.files[0]);
        });
        if (file) go(file);
      },
    },
  );
}

/** A report dropped anywhere on the Portfolio opens the dialog with it. */
let dropWired = false;
function pageDrop() {
  if (dropWired) return;
  dropWired = true;
  const onPortfolio = () => /^#\/(dashboard)?(\?|$)/.test(location.hash || '#/') && !document.querySelector('#dialog')?.open;
  const hasFile = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  let depth = 0;
  document.addEventListener('dragenter', (e) => {
    if (!onPortfolio() || !hasFile(e)) return;
    depth += 1;
    document.body.classList.add('sf-dragging');
  });
  document.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (!depth) document.body.classList.remove('sf-dragging');
  });
  document.addEventListener('dragover', (e) => onPortfolio() && hasFile(e) && e.preventDefault());
  document.addEventListener('drop', (e) => {
    depth = 0;
    document.body.classList.remove('sf-dragging');
    if (!onPortfolio() || !e.dataTransfer?.files?.[0]) return;
    e.preventDefault();
    openSfImport(e.dataTransfer.files[0]);
  });
}

/** The Admin's order of the Portfolio's columns, for everyone: saved, then shown. */
async function saveOrder(keys) {
  const r = await attempt(() => api('/settings/portfolio-columns', { method: 'PUT', body: { order: keys } }), keys.length ? 'Column moved for everyone' : 'Columns back in their default order');
  if (!r) return;
  state.meta.portfolioColumns = r.order;
  redraw();
}
/** Dragging a heading onto another moves it there (before it, or after it when dropped on its right half). */
function wireColumnMoves(main) {
  if (!can('settings.manage')) return;
  let dragged = null;
  for (const th of main.querySelectorAll('thead th[data-col][draggable]')) {
    th.addEventListener('dragstart', (e) => {
      dragged = th.dataset.col;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragged);
      th.classList.add('col-dragging');
    });
    th.addEventListener('dragend', () => {
      th.classList.remove('col-dragging');
      for (const x of main.querySelectorAll('.col-drop-before, .col-drop-after')) x.classList.remove('col-drop-before', 'col-drop-after');
    });
    th.addEventListener('dragover', (e) => {
      if (!dragged || dragged === th.dataset.col) return;
      e.preventDefault();
      const after = e.offsetX > th.offsetWidth / 2;
      th.classList.toggle('col-drop-after', after);
      th.classList.toggle('col-drop-before', !after);
    });
    th.addEventListener('dragleave', () => th.classList.remove('col-drop-before', 'col-drop-after'));
    th.addEventListener('drop', (e) => {
      e.preventDefault();
      const after = th.classList.contains('col-drop-after');
      th.classList.remove('col-drop-before', 'col-drop-after');
      if (!dragged || dragged === th.dataset.col) return;
      const keys = orderedCols().map((c) => c.key).filter((k) => k !== dragged);
      keys.splice(keys.indexOf(th.dataset.col) + (after ? 1 : 0), 0, dragged);
      dragged = null;
      saveOrder(keys);
    });
  }
}

// ——— Changing a POV right in the table: the pencil beside a value opens a small form in its cell ———
const EDITS = {
  name: { what: 'Customer and Salesforce link', form: (r) => `<input name="customer" value="${esc(r.customer)}" required maxlength="160" aria-label="Customer"><input name="salesforceUrl" type="url" value="${esc(r.salesforceUrl ?? '')}" placeholder="Salesforce opportunity link" aria-label="Salesforce opportunity link">`, body: (f) => ({ customer: f.customer.value.trim(), salesforceUrl: f.salesforceUrl.value.trim() }), check: (b) => (!b.customer ? 'Give the customer name.' : b.salesforceUrl && !/^https:\/\//i.test(b.salesforceUrl) ? 'Paste the whole Salesforce link, starting with https://' : '') },
  task: { what: 'SFDC task link', form: (r) => `<input name="sfTaskUrl" type="url" value="${esc(r.sfTaskUrl ?? '')}" placeholder="https://….lightning.force.com/…/Task/00T…" aria-label="SFDC task link">`, body: (f) => ({ sfTaskUrl: f.sfTaskUrl.value.trim() }), check: (b) => (b.sfTaskUrl && !/^https:\/\/([^/]+\.)?(salesforce|force)\.com\//i.test(b.sfTaskUrl) ? 'Paste the https link of the POV task in Salesforce.' : '') },
  dates: { what: 'POV dates', form: (r) => `<input type="date" name="startDate" value="${esc(String(r.startDate ?? '').slice(0, 10))}" aria-label="POV start"><input type="date" name="endDate" value="${esc(String(r.endDate ?? '').slice(0, 10))}" aria-label="POV end">`, body: (f) => ({ startDate: f.startDate.value, endDate: f.endDate.value }), check: (b) => (b.startDate && b.endDate && b.endDate < b.startDate ? 'The POV ends before it starts.' : '') },
  acv: { what: 'ACV', form: (r) => `<input name="acv" inputmode="decimal" value="${esc(acvInput(r.acv))}" placeholder="120K" aria-label="ACV in US dollars">`, body: (f) => ({ acv: f.acv.value.trim() }), check: () => '' },
  quarter: { what: 'Closing quarter', form: (r) => quarterSelect('closeQuarter', r.closeQuarter ?? ''), body: (f) => ({ closeQuarter: f.closeQuarter.value }), check: () => '' },
  am: { what: 'Account manager', form: (r) => `<input name="am_name" value="${esc(r.accountManager?.from === 'team' ? r.accountManager.name : '')}" placeholder="Type 2 letters of a name" aria-label="Account manager"><input name="am_email" type="email" value="${esc(r.accountManager?.from === 'team' ? r.accountManager.email ?? '' : '')}" placeholder="Email" aria-label="Email"><input name="am_title" type="hidden" value="${esc(r.accountManager?.from === 'team' ? r.accountManager.title ?? '' : 'Strategic Account Manager')}">`, body: (f) => ({ name: f.am_name.value.trim(), email: f.am_email.value.trim(), title: f.am_title.value.trim() }), check: (b) => (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) ? 'This email address is not complete.' : '') },
};
let amCache = null;
async function knownAms() {
  if (!amCache || Date.now() - amCache.at > 60_000) amCache = { at: Date.now(), list: (await api('/account-managers').catch(() => ({ accountManagers: [] }))).accountManagers ?? [] };
  return amCache.list;
}
async function saveEdit(kind, r, b) {
  if (kind !== 'am') return api(`/opportunities/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: b });
  const team = r.accountManager?.from === 'team' && r.accountManager.id;
  if (!b.name) return team ? api(`/opportunities/${encodeURIComponent(r.id)}/stakeholders/${encodeURIComponent(team)}`, { method: 'DELETE' }) : null;
  const item = { name: b.name, email: b.email, title: b.title || 'Strategic Account Manager', ...(team ? {} : { side: 'internal', povRole: 'Account manager', notify: true }) };
  return api(`/opportunities/${encodeURIComponent(r.id)}/stakeholders${team ? `/${encodeURIComponent(team)}` : ''}`, { method: 'POST', body: item });
}
function wireEdits(main) {
  if (main.dataset.ieWired) return;
  main.dataset.ieWired = '1';
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ie]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const r = state.overview?.rows.find((x) => x.id === b.dataset.id);
    const kind = b.dataset.ie;
    const ed = EDITS[kind];
    const td = b.closest('td, .pov');
    if (!r || !ed || !td || td.querySelector('.ie-form')) return;
    const before = td.innerHTML;
    td.innerHTML = `<form class="ie-form" data-kind="${kind}"><span class="ie-what small muted">${esc(ed.what)}</span><div class="ie-fields">${ed.form(r)}</div><div class="ie-acts"><button class="btn sm primary">Save</button><button type="button" class="btn sm ghost" data-ie-cancel>Cancel</button></div><div class="ie-err small bad-t" role="alert"></div></form>`;
    const f = td.querySelector('form');
    const cancel = () => (td.innerHTML = before);
    f.querySelector('[data-ie-cancel]').addEventListener('click', (x) => (x.stopPropagation(), cancel()));
    f.addEventListener('keydown', (x) => x.key === 'Escape' && (x.stopPropagation(), cancel()));
    if (kind === 'am') {
      const list = await knownAms();
      typeahead(f.am_name, () => list.map((a) => ({ label: a.name, sub: [a.title, a.email].filter(Boolean).join(' · '), a })), {
        onPick: ({ a }) => {
          f.am_name.value = a.name;
          f.am_email.value = a.email ?? '';
          if (a.title) f.am_title.value = a.title;
        },
      });
    }
    f.querySelector('input, select')?.focus();
    f.addEventListener('submit', async (x) => {
      x.preventDefault();
      const body = ed.body(f);
      const bad = ed.check(body);
      const err = f.querySelector('.ie-err');
      if (bad) return void (err.textContent = bad);
      const btn = f.querySelector('.primary');
      btn.disabled = true;
      try {
        await saveEdit(kind, r, body);
        toast(`${ed.what} saved`);
        amCache = kind === 'am' ? null : amCache;
        reread();
      } catch (error) {
        err.textContent = error.message;
        btn.disabled = false;
      }
    });
  });
}
