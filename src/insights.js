/**
 * Insights for managers and executives: where each POV is heading, why, and what is missing — worked out from
 * what is already known (the opportunity, its criteria, its tenant's last read), so it is always current.
 *
 *   status       each POV's status from facts (src/pov-status.js): no points and no probability
 *   gaps         what is missing or going wrong right now, most serious first, each with what fixes it
 *   roll-ups     by region, team and SE: running POVs by status, results recorded in 12 months (k of n)
 */
import { lateDone, lateItem, lateOpen } from './late-pov.js';
import { isVia, viaName, partnerPeople } from './partner.js';
import { progressOf, STAGES } from './opportunities.js';
import { RUNNING_STATUSES, STATUS_VERSION, range95 } from './pov-status.js';

// Whole calendar days from today (UTC) to a date: 27 Nov → 18 Dec is 21, whatever the hour.
const daysTo = (date, now = Date.now()) => Math.round((Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) - Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`)) / 86_400_000);

const DAY = 86_400_000;


/** What is missing or going wrong now, most serious first. */
export function gaps(opp, row, { facts = null, people = null, catalog = null, now = Date.now() } = {}) {
  const out = [];
  const add = (level, key, text, fix) => out.push({ level, key, text, fix });
  const p = progressOf(opp);
  const live = !['won', 'lost', 'cancelled'].includes(opp.stage);
  if (!live) return out;
  // Added to Kendra too late to follow: only what happened is asked for (src/late-pov.js).
  if (lateOpen(opp)) {
    const i = lateItem(opp);
    add(i.level, i.key, i.text, i.action);
    return out;
  }
  if (lateDone(opp)) return out;
  const pov = opp.stage === 'pov';
  if (pov && !opp.tenant) add('bad', 'tenant', 'The POV is running without a Checkmarx One tenant connected', 'Connect the tenant’s API key');
  // The connection, by its cause: each has its own fix. (Every POV with a tenant, not only running ones.)
  if (row.live?.health === 'failed') {
    const e = row.live.error ?? {};
    const since = e.since ? ` since ${String(e.since).slice(0, 10)}` : '';
    const how = {
      'tenant-disabled': ['tenant-disabled', `The Checkmarx One tenant is disabled${since} (Realm not enabled): nothing can be read`, 'Ask for the tenant to be enabled again; Kendra retries every hour'],
      'tenant-gone': ['tenant-gone', `The Checkmarx One tenant no longer exists${since}`, 'Connect the POV’s current tenant with a new API key'],
      'key-invalid': ['key-invalid', `Checkmarx One refuses the API key${since}: revoked, expired, or for another tenant`, 'Paste a new API key (Tenant → •••); Kendra retries every hour'],
      unreachable: ['unreachable', `Checkmarx One cannot be reached${since}: ${e.message ?? ''}`.trim(), 'Check the network from this server; Kendra retries every 15 minutes'],
    }[e.kind] ?? ['read', `The tenant cannot be read${since}: ${e.message ?? ''}`.trim(), 'Replace the API key or check the network'];
    if (pov || !['won', 'lost', 'cancelled'].includes(opp.stage)) add(pov ? 'bad' : 'warn', how[0], how[1], how[2]);
  }
  if (['pov', 'completed'].includes(opp.stage) && !p.total) add('bad', 'criteria', 'No success criteria agreed', 'Add them from the capabilities');
  if (pov && !opp.endDate) add('warn', 'end', 'No POV end date', 'Set the end date');
  // The tenant's licence: one ending while the POV runs is fine: the closure call can be held after the tenant is disabled. What is not
  // fine is a tenant still working after the POV closed (the SE's to-do, tenant-close).
  if (pov && row.daysLeft !== null && row.daysLeft < 0) add('bad', 'overdue', `The end date passed ${-row.daysLeft} day${row.daysLeft === -1 ? '' : 's'} ago and the POV is still running`, 'Complete the POV or move the end date');
  const open = (opp.criteria ?? []).filter((c) => c.status === 'not_started' && c.priority === 'must');
  if (pov && open.length && row.daysLeft !== null && row.daysLeft <= 7) add('bad', 'must-open', `${open.length} must-have${open.length > 1 ? 's' : ''} not started, ${Math.max(0, row.daysLeft)} days left: ${open.slice(0, 3).map((c) => c.title).join(', ')}${open.length > 3 ? '…' : ''}`, 'Plan a session for them, or record a demo');
  // Asked for in discovery, never made a criterion.
  const caps = new Set((opp.criteria ?? []).map((c) => c.capabilityId || c.capRef).filter(Boolean));
  const asked = (opp.discovery?.requested ?? []).filter((id) => !caps.has(id));
  if (asked.length && ['technical', 'pov'].includes(opp.stage)) add('warn', 'asked', `Asked for in discovery but not a success criterion: ${asked.slice(0, 4).map((id) => catalog?.get(id)?.name?.split(' (')[0].split(' — ')[0] ?? id).join(', ')}${asked.length > 4 ? '…' : ''}`, 'Make them success criteria, or agree they are out of scope');
  // The customer's tools, never seen in the tenant and not covered by a criterion.
  if (facts && pov) {
    const said = [...(opp.discovery?.ci ?? []), ...(opp.discovery?.scm ?? [])].filter((id) => !caps.has(id));
    const unseen = said.filter((id) => {
      const cap = catalog?.get(id);
      if (!cap) return false;
      const o = cap.detect?.origins ?? [];
      const h = cap.detect?.repoHosts ?? [];
      return !o.some((x) => facts.origins.some((y) => y.includes(x))) && !h.some((x) => facts.repoHosts.some((y) => y.includes(x)));
    });
    if (unseen.length) add('warn', 'tools', `Their ${unseen.map((id) => catalog.get(id).name.split(' (')[0]).slice(0, 3).join(', ')} not used in the tenant yet`, 'Run a scan from them, or agree they are out of scope');
  }
  // Selected engines that never ran.
  if (facts && pov && row.daysLeft !== null && row.daysLeft <= 10) {
    const engines = (opp.criteria ?? []).filter((c) => c.status !== 'met' && c.capabilityId && catalog?.get(c.capabilityId)?.detect?.engines?.length && !catalog.get(c.capabilityId).detect.engines.some((e) => facts.engines.has(e)));
    if (engines.length) add('warn', 'engines', `${engines.length} selected engine${engines.length > 1 ? 's have' : ' has'} not run in the tenant: ${engines.slice(0, 3).map((c) => c.title).join(', ')}`, 'Run a scan with them, or record a demo');
  }
  const s = row.live?.summary;
  if (pov && s && (!s.lastActivityAt || now - Date.parse(s.lastActivityAt) > 3 * DAY)) add('warn', 'quiet', s.lastActivityAt ? `No scans for ${Math.floor((now - Date.parse(s.lastActivityAt)) / DAY)} days` : 'No scans in the tenant yet', 'Check in with the customer');
  if (pov && people?.iamRead) {
    const never = people.users.filter((u) => u.inIam && u.status === 'never').length;
    if (people.total && !(people.active + people.quiet)) add('warn', 'people', 'No customer user active in the tenant this week', 'Check in with the champion');
    else if (never >= 3) add('warn', 'people', `${never} customer users have never signed in`, 'Send them the sign-in steps');
  }
  if (opp.tenant?.keyExpiresAt) {
    const left = Math.ceil((Date.parse(opp.tenant.keyExpiresAt) - now) / DAY);
    if (left < 0) add('bad', 'key', 'The API key has expired', 'Replace the key');
    else if (left <= 14 && pov) add('warn', 'key', `The API key expires in ${left} day${left === 1 ? '' : 's'}`, 'Replace the key before then');
  }
  if (isVia(opp) ? !partnerPeople(opp).some((x) => x.email) : !(opp.stakeholders ?? []).some((x) => x.side === 'customer' && x.email)) add('warn', 'stakeholders', isVia(opp) ? `No contact at ${viaName(opp)} with an email` : 'No customer stakeholder with an email', isVia(opp) ? 'Add the partner’s technical contact' : 'Add the champion and decision makers');
  const sf = opp.salesforce;
  if (!opp.salesforceUrl && !sf) add('info', 'salesforce', 'No Salesforce link', 'Add the opportunity’s link');
  if (sf) {
    // Salesforce (from the latest report) and the POV should tell the same story.
    // Won or lost in Salesforce with the POV still open is the hygiene item (once, for managers): here only a completed
    // POV whose deal is won, still to be marked won.
    if (/closed\s*won|^\s*won\b/i.test(sf.stage ?? '') && opp.stage === 'completed') add('info', 'sf-won', `Salesforce says “${sf.stage}”`, 'Mark the opportunity won');
    // The customer as Kendra names it and the account in Salesforce: told when they are not the same company.
    const co = (x) => String(x ?? '').toLowerCase().normalize('NFKD').replace(/\b(inc|ltd|llc|plc|gmbh|ag|sa|corp|corporation|limited|the|co|company|group)\b/g, '').replace(/[^a-z0-9]/g, '');
    if (sf.account && opp.customer && co(sf.account) !== co(opp.customer) && !co(sf.account).includes(co(opp.customer)) && !co(opp.customer).includes(co(sf.account))) add('info', 'sf-account', `Salesforce’s account is “${sf.account}”; the POV says “${opp.customer}”`, 'Check the opportunity link, or rename the customer (Edit details)');
    // The close date and the closing quarter are two facts: they should fall in the same quarter.
    const cd = String(sf.closeDate || opp.closeDate || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(cd) && /^\d{4}-Q[1-4]$/.test(opp.closeQuarter ?? '') && !['won', 'lost', 'cancelled'].includes(opp.stage)) {
      const q = `${cd.slice(0, 4)}-Q${Math.ceil(Number(cd.slice(5, 7)) / 3)}`;
      if (q !== opp.closeQuarter) add('warn', 'close-quarter', `Close date ${cd} is in ${q.replace(/^(\d{4})-(Q\d)$/, '$2 $1')}, but the closing quarter is ${opp.closeQuarter.replace(/^(\d{4})-(Q\d)$/, '$2 $1')}`, 'Put the close date or the Closed Quarter right in Salesforce');
    }
    if (sf.reportAt && now - Date.parse(sf.reportAt) > 14 * DAY) add('info', 'sf-stale', `The Salesforce figures are ${Math.floor((now - Date.parse(sf.reportAt)) / DAY)} days old`, 'Bring in a newer report');
  }
  // The close date, from the Salesforce report or as typed on the POV: the POV must finish before the deal closes.
  const closeDate = sf?.closeDate || opp.closeDate || '';
  if (closeDate && !/closed/i.test(sf?.stage ?? '') && !['won', 'lost', 'cancelled'].includes(opp.stage)) {
    if (Date.parse(`${closeDate}T23:59:59Z`) < now) add('warn', 'sf-past', `The Salesforce close date (${closeDate}) has passed`, 'Ask the account executive to update it');
    else if (pov && opp.endDate && closeDate < opp.endDate) add('warn', 'sf-close', `Salesforce closes on ${closeDate}, before the POV ends on ${opp.endDate}`, 'Align the close date and the POV plan');
  }
  if (!opp.sharepointUrl && ['pov', 'completed'].includes(opp.stage)) add('info', 'sharepoint', 'No SharePoint site linked', 'Add the site’s link');
  const overdue = (opp.tasks ?? []).filter((t) => !t.done && t.due && Date.parse(`${t.due}T23:59:59Z`) < now);
  if (overdue.length) add('warn', 'tasks', `${overdue.length} overdue task${overdue.length > 1 ? 's' : ''}: ${overdue.slice(0, 2).map((t) => t.title).join(', ')}`, 'Close or re-date them');
  if (opp.stage === 'completed' && !opp.povResult) add('warn', 'result', 'The POV is complete but not marked successful or not', 'Record the result');
  if (row.creditPool && row.value?.backlog?.toTriage && row.creditPool.size === null && pov) add('info', 'pool', `${row.value.backlog.toTriage} findings could be triaged by AI, but no credit pool is set`, 'A manager sets the POV’s credit pool');
  const order = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}


/**
 * Roll-ups for the Insights page, from the rows the viewer can see (each row carrying its status and gaps). Every
 * figure is a count, or a ratio with its n; "running" is the stage POV running everywhere.
 * `teamOf(ownerId)` names the team (the SE's team lead), `regionOf(ownerId)` the person's sales region.
 */
const YEAR = 365 * DAY;
const recent = (r, now) => r.status?.since && now - Date.parse(r.status.since) <= YEAR;

/**
 * One ACV per Salesforce opportunity: when several POVs share one (a POV and its second phase), only one (the running
 * one, else a completed one, else the first) keeps its ACV in the sums; the others' are left out (acv null), so no total counts it twice.
 */
export function acvOnce(rows, idOf = (r) => r.sfId) {
  const keep = new Map();
  // The running one first, then a completed one, then a closed one; the first of equals.
  const rank = (r) => (['won', 'lost', 'cancelled'].includes(r.stage) ? 0 : r.stage === 'completed' ? 1 : 2);
  for (const r of rows) {
    const k = idOf(r);
    if (!k) continue;
    const had = keep.get(k);
    if (!had || rank(r) > rank(had)) keep.set(k, r);
  }
  return rows.map((r) => (idOf(r) && keep.get(idOf(r)) !== r && Number.isFinite(r.acv) ? { ...r, acv: null, acvShared: true } : r));
}

// A deal Salesforce has closed (won or lost) is not open pipeline, whatever stage its POV still has in Kendra.
const sfClosed = (r) => /closed|^\s*(won|lost)\b/i.test(String(r.sf?.stage ?? ''));

export function rollups(rows, { teamOf, regionOf, now = Date.now() } = {}) {
  const live = rows.filter((r) => !['won', 'lost', 'cancelled'].includes(r.stage));
  const running = live.filter((r) => r.stage === 'pov');
  const count = (list) => Object.fromEntries(RUNNING_STATUSES.map((k) => [k, list.filter((r) => r.status?.key === k).length]));
  const group = (keyOf) => {
    const m = new Map();
    for (const r of rows) {
      const k = keyOf(r) || '—';
      if (!m.has(k)) m.set(k, { name: k, running: 0, status: Object.fromEntries(RUNNING_STATUSES.map((s) => [s, 0])), awaiting: 0, successful: 0, decided: 0, won: 0, lost: 0, blockedPovs: 0, pipeline: 0 });
      const g = m.get(k);
      if (r.stage === 'pov') {
        g.running += 1;
        if (r.status?.key in g.status) g.status[r.status.key] += 1;
      }
      if (r.status?.key === 'awaiting') g.awaiting += 1;
      // Results recorded in the last 12 months, by the day they were recorded.
      if (['successful', 'unsuccessful'].includes(r.status?.key) && recent(r, now)) {
        g.decided += 1;
        if (r.status.key === 'successful') g.successful += 1;
      }
      if (r.stage === 'won') g.won += 1;
      if (r.stage === 'lost') g.lost += 1;
      if (Number.isFinite(r.acv) && r.acv > 0 && !['won', 'lost', 'cancelled'].includes(r.stage) && !sfClosed(r)) g.pipeline += r.acv;
    }
    return [...m.values()].filter((g) => g.running || g.awaiting || g.decided || g.won || g.lost).sort((a, b) => b.running - a.running || a.name.localeCompare(b.name));
  };
  const ending30 = running.filter((r) => r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 30);
  // Money is the ACV, in US dollars as Salesforce converts it (ACV converted), never the Amount, which is in each deal's
  // own currency. Never weighted by anything Kendra works out.
  const withAcv = live.filter((r) => Number.isFinite(r.acv) && r.acv > 0 && !sfClosed(r));
  const revenue = {
    currency: 'USD',
    pipeline: Math.round(withAcv.reduce((t, r) => t + r.acv, 0)),
    povs: withAcv.length,
    linked: rows.filter((r) => r.sf).length,
    reportAt: rows.map((r) => r.sf?.reportAt).filter(Boolean).sort().pop() ?? null,
  };
  // Each gap once per POV, with the POVs that have it.
  const gapCounts = new Map();
  for (const r of live)
    for (const g of r.gaps ?? []) {
      if (g.level === 'info') continue;
      const was = gapCounts.get(g.key);
      if (was?.povs.some((p) => p.id === r.id)) continue;
      gapCounts.set(g.key, { key: g.key, text: g.text.split(':')[0], count: (was?.count ?? 0) + 1, level: g.level, povs: [...(was?.povs ?? []), { id: r.id, customer: r.customer, name: r.name ?? '', owner: r.owner.name }].slice(0, 30) });
    }
  const ATTENTION = ['must-failed', 'blocked', 'behind', 'awaiting'];
  const attention = live
    .filter((r) => ATTENTION.includes(r.status?.key) || (r.status?.key === 'proven' && r.status.reasons.some((x) => /not recorded/.test(x))))
    .sort((a, b) => ATTENTION.indexOf(a.status.key) - ATTENTION.indexOf(b.status.key) || (a.daysLeft ?? 999) - (b.daysLeft ?? 999))
    .slice(0, 40)
    .map((r) => ({ id: r.id, customer: r.customer, name: r.name ?? '', owner: r.owner.name, status: r.status.key, label: r.status.label, tone: r.status.tone, daysLeft: r.daysLeft, why: r.status.reasons.slice(0, 2) }));
  return {
    totals: {
      open: live.length,
      running: running.length,
      status: count(running),
      awaiting: live.filter((r) => r.status?.key === 'awaiting').length,
      ending30: ending30.length,
      won: rows.filter((r) => r.stage === 'won').length,
      lost: rows.filter((r) => r.stage === 'lost').length,
    },
    revenue,
    byRegion: group((r) => regionOf(r.owner.id) || 'No sales region set'),
    byTeam: group((r) => teamOf(r.owner.id)),
    bySe: group((r) => r.owner.name),
    commonGaps: [...gapCounts.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    attention,
  };
}

/** One day's reading of every open POV's status, kept to show what moved: { _v, id: { st } }. */
export function dayReading(rows) {
  const out = { _v: STATUS_VERSION };
  for (const r of rows) if (['pov', 'completed', 'on_hold'].includes(r.stage) && r.status?.key) out[r.id] = { st: r.status.key };
  return out;
}

/** The time from the POV's start to its close, from the stage changes in its history (days), or null. */
function lengthOf(opp) {
  const h = opp?.history ?? [];
  const start = h.find((x) => (x.what ?? '').endsWith(`→ ${STAGES.pov}`))?.at;
  const end = h.find((x) => [STAGES.completed, STAGES.won, STAGES.lost].some((n) => (x.what ?? '').endsWith(`→ ${n}`)))?.at;
  if (!start || !end) return null;
  const d = (Date.parse(end) - Date.parse(start)) / DAY;
  return d > 0 && d < 365 ? d : null;
}

/**
 * @param {object[]} rows      the viewer's rows (with status and gaps)
 * @param {object} o
 * @param {(id) => object} o.oppOf      the opportunity behind a row (criteria, history)
 * @param {object} o.catalog
 * @param {object} o.history   { 'YYYY-MM-DD': dayReading } kept by the server
 */
export function insightsMore(rows, { oppOf, catalog, history = {}, now = Date.now() } = {}) {
  const live = rows.filter((r) => !['won', 'lost', 'cancelled'].includes(r.stage));
  const running = live.filter((r) => r.stage === 'pov');
  // The ACV in US dollars (ACV converted in Salesforce), never the Amount in the deal's own currency.
  const amount = (r) => (Number.isFinite(r.acv) ? r.acv : 0);

  // Outcomes over the last 12 months, by the day each result was recorded.
  const decided = rows.filter((r) => ['successful', 'unsuccessful'].includes(r.status?.key) && recent(r, now));
  const k = decided.filter((r) => r.status.key === 'successful').length;
  const noResult = rows.filter((r) => (r.stage === 'completed' || ['won', 'lost'].includes(r.stage)) && !r.povResult);
  const afterSuccess = rows.filter((r) => r.povResult === 'successful' && ['won', 'lost'].includes(r.stage));
  const lengths = rows.map((r) => lengthOf(oppOf(r.id))).filter((d) => d !== null);
  const outcomes = {
    successful: k,
    decided: decided.length,
    rate: decided.length ? Math.round((100 * k) / decided.length) : null,
    range: range95(k, decided.length),
    noResult: noResult.length,
    wonAfter: afterSuccess.filter((r) => r.stage === 'won').length,
    closedAfter: afterSuccess.length,
    avgDays: lengths.length ? Math.round(lengths.reduce((t, d) => t + d, 0) / lengths.length) : null,
    lengthN: lengths.length,
  };

  // What each SE carries now: plain counts.
  const se = new Map();
  for (const r of live) {
    const key = r.owner.id;
    if (!se.has(key)) se.set(key, { id: key, name: r.owner.name, running: 0, endingSoon: 0, openMust: 0, behind: 0, blocked: 0, awaiting: 0 });
    const g = se.get(key);
    if (r.stage === 'pov') {
      g.running += 1;
      if (r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 14) g.endingSoon += 1;
      g.openMust += Math.max(0, (r.progress?.must ?? 0) - (r.progress?.mustMet ?? 0));
    }
    if (r.status?.key === 'behind') g.behind += 1;
    if (r.status?.key === 'blocked') g.blocked += 1;
    if (r.status?.key === 'awaiting') g.awaiting += 1;
  }
  const workload = [...se.values()].filter((g) => g.running || g.awaiting).sort((a, b) => b.running - a.running || a.name.localeCompare(b.name));

  // Capabilities from the catalogue, on POVs that are finished: met of (met + not met), with n. Open criteria and
  // criteria not tied to a catalogue capability are not counted; few results are not ranked.
  const caps = new Map();
  for (const r of rows.filter((x) => ['completed', 'won', 'lost'].includes(x.stage) || x.povResult)) {
    for (const c of oppOf(r.id)?.criteria ?? []) {
      const id = c.capabilityId;
      if (!id || !catalog?.get(id) || !['met', 'not_met'].includes(c.status)) continue;
      if (!caps.has(id)) caps.set(id, { id, name: catalog.get(id).name.replace(/\s*\(.*\)$/, ''), povs: new Set(), met: 0, missed: 0 });
      const g = caps.get(id);
      g.povs.add(r.id);
      if (c.status === 'met') g.met += 1;
      else g.missed += 1;
    }
  }
  const capabilities = [...caps.values()]
    .map((g) => ({ id: g.id, name: g.name, povs: g.povs.size, met: g.met, missed: g.missed, n: g.met + g.missed, rate: Math.round((100 * g.met) / (g.met + g.missed)) }))
    .sort((a, b) => b.povs - a.povs || a.name.localeCompare(b.name))
    .slice(0, 14);

  const brief = (r) => ({ id: r.id, customer: r.customer, name: r.name ?? '', owner: r.owner.name, status: r.status?.key ?? '', label: r.status?.label ?? '', tone: r.status?.tone ?? '', amount: amount(r), met: r.progress?.met ?? 0, total: r.progress?.total ?? 0 });
  const ending = running
    .filter((r) => r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 30)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .map((r) => ({ ...brief(r), daysLeft: r.daysLeft, endDate: r.endDate, closeDate: r.closeDate || r.sf?.closeDate || '' }));
  const closing = live
    .map((r) => ({ r, close: r.closeDate || r.sf?.closeDate || '' }))
    .filter(({ r, close }) => close && !/closed/i.test(r.sf?.stage ?? '') && Date.parse(`${close}T23:59:59Z`) >= now && Date.parse(`${close}T23:59:59Z`) - now <= 30 * DAY)
    .sort((a, b) => a.close.localeCompare(b.close))
    .map(({ r, close }) => ({ ...brief(r), closeDate: close, daysToClose: daysTo(close, now), endDate: r.endDate, povAfterClose: Boolean(r.stage === 'pov' && r.endDate && close < r.endDate) }));

  // What moved since a week ago, on the readings taken with these rules: the POVs in both readings whose status
  // changed, and the POVs that started or closed in between.
  const days = Object.keys(history).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && history[d]?._v === STATUS_VERSION).sort();
  const seen = new Set(rows.map((r) => r.id));
  const counts = (reading) => {
    const vals = Object.entries(reading ?? {}).filter(([id, v]) => id !== '_v' && seen.has(id) && v?.st).map(([, v]) => v.st);
    return Object.fromEntries(RUNNING_STATUSES.map((s) => [s, vals.filter((x) => x === s).length]));
  };
  const weekAgo = new Date(now - 7 * DAY).toISOString().slice(0, 10);
  const today = new Date(now).toISOString().slice(0, 10);
  const beforeDay = [...days].reverse().find((d) => d <= weekAgo) ?? (days[0] && days[0] !== today ? days[0] : null);
  const series = days.slice(-30).map((d) => ({ day: d, ...counts(history[d]) }));
  const movers = [];
  let started = 0;
  const closed = [];
  if (beforeDay) {
    const was = history[beforeDay];
    for (const r of rows) {
      const before = was[r.id]?.st;
      const nowSt = r.status?.key;
      const runningNow = ['pov', 'completed', 'on_hold'].includes(r.stage);
      if (!before && runningNow && r.stage === 'pov') started += 1;
      if (before && !runningNow) closed.push({ id: r.id, customer: r.customer, name: r.name ?? '', owner: r.owner.name, label: r.status?.label ?? r.stage });
      if (before && runningNow && before !== nowSt) movers.push({ id: r.id, customer: r.customer, name: r.name ?? '', owner: r.owner.name, from: before, to: nowSt, toLabel: r.status?.label ?? '', tone: r.status?.tone ?? '', why: r.status?.reasons?.[0] ?? '' });
    }
  }
  const order = (s) => ['must-failed', 'blocked', 'behind', 'awaiting', 'in-progress', 'proven'].indexOf(s);
  movers.sort((a, b) => order(a.to) - order(b.to));
  return { outcomes, workload, capabilities, ending, closing, trend: { since: beforeDay, firstDay: days[0] ?? null, before: beforeDay ? counts(history[beforeDay]) : null, series, started, closed }, movers: movers.slice(0, 20) };
}
