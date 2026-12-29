/**
 * A POV's status from facts only: no points, no weights, no probability. Each status says the facts it rests on,
 * and each fact can be checked on the POV (its criteria, dates, tenant and history).
 *
 * First match wins:
 *   won · lost · successful · unsuccessful · cancelled      the result, as recorded (with the day it was recorded)
 *   not-started                                            before the POV (first call, discovery, technical)
 *   on-hold                                                on hold, since the day it was put on hold
 *   must-failed      "Must-have not met: X"                a must-have criterion marked not met
 *   proven           every must-have met (with no must-haves: every criterion met); when the POV is completed or
 *                    past its end date and no result is recorded, it says so
 *   awaiting         POV completed, no result recorded yet (and for how many days)
 *   blocked          running with: what the SE recorded it waits on (the customer or Checkmarx), no tenant connected, the tenant unreadable for more than a day, its licence
 *                    ended, no success criteria, or no end date
 *   behind           running past its end date, or a criterion's planned date passed without it being met
 *   in-progress      running, none of the above: the facts, and no verdict
 *
 * "Running" is the stage POV running, everywhere it is counted.
 */
import { lateOpen } from './late-pov.js';
import { STAGES } from './opportunities.js';

export const STATUS_VERSION = 2;
const DAY = 86_400_000;
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${String(b).slice(0, 10)}T00:00:00Z`) - Date.parse(`${String(a).slice(0, 10)}T00:00:00Z`)) / DAY);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (d) => (d ? `${Number(String(d).slice(8, 10))} ${MONTHS[Number(String(d).slice(5, 7)) - 1]}` : '');

/** The statuses, in the order they are shown, with their words and tone. */
export const STATUSES = [
  ['proven', 'Proven', 'ok'],
  ['in-progress', 'In progress', ''],
  ['behind', 'Behind', 'warn'],
  ['blocked', 'Blocked', 'bad'],
  ['must-failed', 'Must-have not met', 'bad'],
  ['awaiting', 'Awaiting result', 'warn'],
  ['on-hold', 'On hold', ''],
  ['not-started', 'Not started', ''],
  ['successful', 'Successful', 'ok'],
  ['unsuccessful', 'Not successful', 'bad'],
  ['won', 'Won', 'ok'],
  ['lost', 'Lost', 'bad'],
  ['cancelled', 'Cancelled', ''],
];
const WORD = Object.fromEntries(STATUSES.map(([k, l, t]) => [k, { label: l, tone: t }]));
/** Statuses of a running POV, for the counts and bars. */
export const RUNNING_STATUSES = ['proven', 'in-progress', 'behind', 'blocked', 'must-failed'];

/** When the POV's history last recorded `what` (a regular expression on its words), or null. */
export function historyAt(opp, re) {
  const h = (opp.history ?? []).filter((x) => re.test(x.what ?? ''));
  return h.length ? h[h.length - 1].at : null;
}
/** The day the POV's result was recorded (from its history), or null. */
export const resultAt = (opp) => historyAt(opp, /^Marked the POV (successful|unsuccessful)/);

/** The facts about a POV's criteria. */
export function criteriaFacts(opp, today) {
  const all = opp.criteria ?? [];
  const counted = all.filter((c) => c.status !== 'na');
  const met = counted.filter((c) => c.status === 'met');
  const must = counted.filter((c) => c.priority === 'must');
  return {
    total: counted.length,
    na: all.length - counted.length,
    met: met.length,
    inTenant: met.filter((c) => c.proofType !== 'demo').length,
    byDemo: met.filter((c) => c.proofType === 'demo').length,
    byKendra: met.filter((c) => c.statusSource === 'tenant').length,
    notMet: counted.filter((c) => c.status === 'not_met'),
    must: must.length,
    mustMet: must.filter((c) => c.status === 'met').length,
    mustFailed: must.filter((c) => c.status === 'not_met'),
    overdue: counted.filter((c) => c.due && c.due < today && !['met', 'not_met'].includes(c.status)).sort((a, b) => a.due.localeCompare(b.due)),
    planned: counted.filter((c) => c.due).length,
  };
}

/**
 * The status of one POV. `row` is its Portfolio row (live tenant summary, days left). Returns
 * { key, label, tone, since, reasons: [text], facts: [text], blockers: [{ key, text }] }.
 */
export function povStatus(opp, row = {}, { now = Date.now() } = {}) {
  const today = dayOf(now);
  const c = criteriaFacts(opp, today);
  const s = row.live?.summary;
  const facts = [];
  if (['pov', 'completed', 'on_hold', 'won', 'lost'].includes(opp.stage) || opp.povResult) {
    if (c.total || c.na) {
      if (c.must) facts.push(`${c.mustMet}/${c.must} must-haves met`);
      facts.push(`${c.met}/${c.total} criteria met${c.met ? ` (${[c.inTenant ? `${c.inTenant} in the tenant` : '', c.byDemo ? `${c.byDemo} by demo` : '', c.byKendra ? `${c.byKendra} found by Kendra` : ''].filter(Boolean).join(', ')})` : ''}`);
      if (c.na) facts.push(`${c.na} N/A`);
    } else facts.push('No success criteria');
    if (opp.startDate && opp.endDate) {
      const len = daysBetween(opp.startDate, opp.endDate) + 1;
      const d = daysBetween(opp.startDate, today) + 1;
      if (opp.stage === 'pov') facts.push(d < 1 ? `starts ${short(opp.startDate)}` : d > len ? `${d - len} days past its end (${short(opp.endDate)})` : `day ${d} of ${len}`);
    }
    // Measured against what was agreed at the start: the end date as it was, and the must-haves locked then.
    const moves = (opp.endMoves ?? []).length;
    if (opp.stage === 'pov' && moves) facts.push(`end date moved ${moves === 1 ? 'once' : `${moves} times`} (first ${short(opp.originalEndDate)})`);
    const dropped = (opp.mustChanges ?? []).length;
    if (dropped) facts.push(`${dropped} must-have${dropped === 1 ? '' : 's'} dropped since the start, each with its reason`);
    if (opp.stage === 'pov' && s) facts.push(s.lastActivityAt ? `last scan ${short(dayOf(s.lastActivityAt))}` : 'no scan yet');
    if (opp.stage === 'pov') {
      const sessions = opp.sessions ?? [];
      const last = sessions.filter((x) => x.date <= today && (x.status === 'done' || x.notes || x.did)).map((x) => x.date).sort().pop();
      const next = sessions.filter((x) => x.date >= today && x.status !== 'done').map((x) => x.date).sort()[0];
      facts.push(`${last ? `last meeting ${short(last)}` : 'no meeting held'}${next ? `, next ${short(next)}` : ', none planned'}`);
    }
  }
  const out = (key, reasons = [], extra = {}) => ({ key, ...WORD[key], reasons, facts, blockers: [], ...extra });

  if (opp.stage === 'won') return out('won', [], { since: historyAt(opp, /→ Won$/) });
  if (opp.stage === 'lost') return out('lost', [], { since: historyAt(opp, /→ Lost$/) });
  if (opp.povResult === 'successful') return out('successful', [], { since: resultAt(opp) });
  if (opp.povResult === 'unsuccessful') return out('unsuccessful', [], { since: resultAt(opp) });
  if (opp.stage === 'cancelled') return out('cancelled', [], { since: historyAt(opp, new RegExp(`→ ${STAGES.cancelled}$`)) });
  if (['first_call', 'discovery', 'technical'].includes(opp.stage)) return out('not-started', opp.startDate ? [`Planned to start ${short(opp.startDate)}`] : []);
  if (opp.stage === 'on_hold') {
    const since = historyAt(opp, new RegExp(`→ ${STAGES.on_hold}$`));
    return out('on-hold', [since ? `On hold since ${short(dayOf(since))}` : 'On hold'], { since });
  }
  if (c.mustFailed.length) return out('must-failed', [`Must-have not met: ${c.mustFailed.map((x) => x.title).slice(0, 2).join(', ')}${c.mustFailed.length > 2 ? ` (+${c.mustFailed.length - 2})` : ''}`]);
  const allMust = c.must ? c.mustMet === c.must : c.total > 0 && c.met === c.total;
  const pastEnd = opp.endDate && opp.endDate < today;
  if (allMust) {
    const owed = opp.stage === 'completed' || pastEnd;
    return out('proven', [c.must ? `Every must-have met (${c.must})` : `Every criterion met (${c.total})`, ...(owed ? ['The result is not recorded yet'] : [])]);
  }
  if (opp.stage === 'completed') {
    const at = historyAt(opp, new RegExp(`→ ${STAGES.completed}$`));
    return out('awaiting', [`Completed${at ? ` ${daysBetween(at, today)} days ago` : ''}; the result is not recorded yet`], { since: at });
  }
  // Running.
  if (lateOpen(opp)) return out('blocked', ['Added to Kendra late: the SE says what happened'], { blockers: [{ key: 'late', text: 'Added to Kendra late: the SE says what happened' }] });
  const blockers = [];
  // What the SE recorded the POV is waiting on, and on whom.
  if (opp.blocker?.text) blockers.push({ key: opp.blocker.owner === 'customer' ? 'customer' : 'checkmarx', text: `Waiting on ${opp.blocker.owner === 'customer' ? 'the customer' : 'Checkmarx'} since ${short(opp.blocker.since)}: ${opp.blocker.text}` });
  if (!opp.tenant) blockers.push({ key: 'tenant', text: 'No Checkmarx One tenant connected' });
  else if (row.live?.health === 'failed') {
    const since = row.live?.error?.since;
    // A read that fails for an hour and works again does not move the POV: only one failing for more than a day.
    if (!since || now - Date.parse(since) > DAY) blockers.push({ key: 'tenant-read', text: `The tenant cannot be read${since ? ` since ${short(dayOf(since))}` : ''}` });
  }
  const lic = s?.license?.end ? String(s.license.end).slice(0, 10) : '';
  if (lic && lic < today) blockers.push({ key: 'licence', text: `The tenant’s licence ended on ${short(lic)}` });
  if (!c.total) blockers.push({ key: 'criteria', text: 'No success criteria agreed' });
  if (!opp.endDate) blockers.push({ key: 'end', text: 'No end date' });
  if (blockers.length) return out('blocked', blockers.map((b) => b.text), { blockers });
  const behind = [];
  if (pastEnd) behind.push(`Running ${daysBetween(opp.endDate, today)} days past its end date (${short(opp.endDate)})`);
  for (const x of c.overdue.slice(0, 2)) behind.push(`“${x.title}” was planned for ${short(x.due)}, not met`);
  if (c.overdue.length > 2) behind.push(`${c.overdue.length - 2} more criteria past their planned date`);
  if (behind.length) return out('behind', behind);
  return out('in-progress', c.planned ? [`${c.planned} of ${c.total} criteria have a planned date; none has passed unmet`] : ['No criterion has a planned date: no verdict on pace']);
}

/** The 95% range of a rate of k in n (Wilson), in whole percent: [low, high], or null with n = 0. */
export function range95(k, n) {
  if (!n) return null;
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, Math.round(100 * (mid - half))), Math.min(100, Math.round(100 * (mid + half)))];
}
