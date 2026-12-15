/**
 * SE effectiveness and the daily check that every POV is kept up to date.
 *
 *   compliance(opp, row)   what an SE has to put right on one POV today, each with the action and where to do it
 *   effectiveness(list)    an SE's score (0–100) from five parts, each explained POV by POV:
 *                            progress  30  where each POV stands against its end date (criteria pace, the result)
 *                            meetings  20  a meeting held in the last 14 days and the next one planned
 *                            notes     20  how recently the SE wrote down where each POV is
 *                            closure   20  POVs finished by their end date, none running past it
 *                            hygiene   10  the POV records complete (task link, closing quarter, tenant, …)
 *                          A part with nothing to judge is left out and the others weigh more; never a black box.
 *   streak(state, ok, day) days in a row with every POV up to date, and the badges reached on the way
 */
import { progressOf, STAGES } from './opportunities.js';

const DAY = 86_400_000;
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${String(b).slice(0, 10)}T00:00:00Z`) - Date.parse(`${String(a).slice(0, 10)}T00:00:00Z`)) / DAY);
const OPEN = ['first_call', 'discovery', 'technical', 'on_hold', 'pov', 'completed'];
const PLANNED = ['first_call', 'discovery', 'technical', 'on_hold'];
const quarterOf = (t) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
};
const quarterLabel = (q) => `${q.slice(5)} ${q.slice(0, 4)}`;

/** The streak badges: days in a row with every POV up to date. */
export const BADGES = [
  { days: 14, key: '2w', label: '2-week streak', icon: '🥉' },
  { days: 28, key: '4w', label: '4-week streak', icon: '🥈' },
  { days: 91, key: 'q', label: 'Quarter streak', icon: '🥇' },
  { days: 182, key: '6m', label: '6-month streak', icon: '🏅' },
  { days: 273, key: '9m', label: '9-month streak', icon: '🎖️' },
  { days: 365, key: '1y', label: 'Year streak', icon: '🏆' },
];

/** The latest time the SE wrote down where a POV is: a note, or the notes of a meeting. */
function lastWritten(opp) {
  const at = [
    ...(opp.notes ?? []).map((n) => n.at),
    ...(opp.sessions ?? []).filter((s) => s.notes || s.did || s.ourNext).map((s) => `${s.date}T12:00:00Z`),
  ].filter(Boolean).sort();
  return at.pop() ?? null;
}

const held = (s, today) => s.date <= today && (s.status === 'done' || Boolean(s.notes || s.did));

/**
 * What the SE has to put right on one POV today: [{ key, text, action, tab, level }], most serious first.
 * `tab` is where on the POV page it is done (overview · criteria · tenant · notes · email · report).
 */
export function compliance(opp, row = {}, { now = Date.now() } = {}) {
  if (!OPEN.includes(opp.stage) || opp.insightsOff) return [];
  const out = [];
  const add = (level, key, text, action, tab = 'overview') => out.push({ level, key, text, action, tab });
  const today = dayOf(now);
  const pov = opp.stage === 'pov';
  if (!opp.sfTaskUrl) add('bad', 'task', 'No SFDC task link', 'Add the SFDC task link (Edit details)');
  if (!opp.closeQuarter) add('bad', 'quarter', 'No closing quarter', 'Set the closing quarter as in Salesforce (Edit details)');
  else if (opp.closeQuarter < quarterOf(now)) add('bad', 'quarter-past', `The closing quarter (${quarterLabel(opp.closeQuarter)}) has passed`, 'Update the closing quarter to match Salesforce (Edit details)');
  if (PLANNED.includes(opp.stage) && opp.startDate && opp.startDate < today) add('bad', 'start-late', `Planned to start on ${opp.startDate}, not started`, 'Start the POV, or move its dates');
  if (pov && opp.endDate && opp.endDate < today) add('bad', 'overdue', `The end date (${opp.endDate}) passed ${daysBetween(opp.endDate, today)} days ago and the POV is still running`, 'Complete the POV, or move its end date with the reason');
  if (pov && !opp.endDate) add('bad', 'end', 'No POV end date', 'Set the end date (Edit details)');
  if (pov && !opp.tenant) add('bad', 'tenant', 'No Checkmarx One tenant connected', 'Connect the tenant’s API key', 'tenant');
  if (['pov', 'completed'].includes(opp.stage) && !(opp.criteria ?? []).length) add('bad', 'criteria', 'No success criteria agreed', 'Add the success criteria', 'criteria');
  if (pov) {
    const last = lastWritten(opp);
    const started = opp.startDate && opp.startDate <= today ? opp.startDate : null;
    const since = last ? daysBetween(last, today) : started ? daysBetween(started, today) : 0;
    if (since > 7) add('warn', 'notes', last ? `No note for ${since} days` : `No note since the POV started ${since} days ago`, 'Write a short note on where the POV is', 'notes');
    const sessions = opp.sessions ?? [];
    const unwritten = sessions.filter((s) => s.date < today && s.status !== 'done' && !s.notes && !s.did && daysBetween(s.date, today) <= 30);
    for (const s of unwritten.slice(0, 3)) add('warn', `session-notes-${s.id ?? s.date}`, `“${s.title}” on ${s.date} has no notes`, 'Write what was done and what is next, or mark it held', 'notes');
    const ahead = sessions.some((s) => s.date >= today && s.status !== 'done');
    const recent = sessions.some((s) => held(s, today) && daysBetween(s.date, today) <= 7);
    if (!ahead && !(opp.endDate && opp.endDate <= today)) add('warn', 'next-meeting', recent ? 'No next meeting planned with the customer' : 'No meeting held this week and none planned', 'Plan the next meeting with the customer', 'notes');
    if (!(opp.stakeholders ?? []).some((x) => x.side === 'customer' && x.email)) add('warn', 'stakeholder', 'No customer contact with an email', 'Add the champion and decision makers', 'email');
  }
  // What the SE's manager asked for on this POV, not done yet.
  for (const n of (opp.managerNotes ?? []).filter((x) => !x.done)) {
    const late = n.due && n.due < today;
    add(late || !n.due || n.due <= today ? 'bad' : 'warn', `manager-${n.id}`, `${n.byName || 'Your manager'} asked${n.due ? ` (by ${n.due}${late ? ', overdue' : ''})` : ''}: “${n.text.slice(0, 160)}”`, 'Do what your manager asked, then mark it done', 'overview');
  }
  const overdueTasks = (opp.tasks ?? []).filter((t) => !t.done && t.due && t.due < today);
  if (overdueTasks.length) add('warn', 'tasks', `${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''}: ${overdueTasks.slice(0, 2).map((t) => t.title).join(', ')}`, 'Close them or give them a new date', 'notes');
  if (opp.stage === 'completed' && !opp.povResult) add('bad', 'result', 'The POV is complete but its result is not recorded', 'Record whether the POV was successful', 'report');
  const order = { bad: 0, warn: 1 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** When a POV reached a closed stage (completed, won, lost), from its history. */
function closedAt(opp) {
  const names = [STAGES.completed, STAGES.won, STAGES.lost].filter(Boolean);
  const h = (opp.history ?? []).filter((x) => /^Stage: /.test(x.what ?? '') && names.some((n) => x.what.endsWith(`→ ${n}`)));
  return h.length ? h[0].at : null;
}

const PARTS = [
  { key: 'progress', label: 'POV progress', weight: 30, how: 'Where each running or completed POV stands against its end date: completed or on pace scores high, behind or late low; a POV marked successful scores 100, unsuccessful 30.' },
  { key: 'meetings', label: 'Meetings', weight: 20, how: 'For each running POV: a meeting held in the last 14 days (half) and the next one planned (half). Meetings that went by without notes take points off.' },
  { key: 'notes', label: 'Notes', weight: 20, how: 'For each running POV, how recently the SE wrote where it is (a note, or a meeting’s notes): within 3 days 100, 7 days 75, 14 days 40, longer 0.' },
  { key: 'closure', label: 'Time to closure', weight: 20, how: 'Running POVs within their end date score 100, losing 10 a day past it; POVs closed in the last 6 months score 100 if done by their end date, 50 if late.' },
  { key: 'hygiene', label: 'Records up to date', weight: 10, how: 'Each open POV loses 20 for each thing out of date today (task link, closing quarter, tenant, notes, next meeting, …).' },
];
export const EFFECTIVENESS_PARTS = PARTS.map(({ key, label, weight, how }) => ({ key, label, weight, how }));

const PACE = { done: [100, 'every criterion completed'], 'on-track': [90, 'on pace'], 'at-risk': [55, 'a little behind'], 'no-pace': [40, 'no pace yet'], late: [15, 'behind its end date'] };

/**
 * One SE's effectiveness from their POVs: [{ opp, row }] (rows as the Portfolio has them).
 * Returns { score, parts: [{ key, label, weight, score, lines: [{ id, customer, points, text }] }], counted }.
 */
export function effectiveness(list, { now = Date.now() } = {}) {
  const today = dayOf(now);
  const parts = Object.fromEntries(PARTS.map((p) => [p.key, []]));
  const line = (part, opp, points, text) => parts[part].push({ id: opp.id, customer: opp.customer, points: Math.max(0, Math.min(100, Math.round(points))), text });
  for (const { opp, row } of list) {
    if (opp.insightsOff) continue;
    const pov = opp.stage === 'pov';
    // Progress
    if (opp.povResult === 'successful') line('progress', opp, 100, 'Marked successful');
    else if (opp.povResult === 'unsuccessful') line('progress', opp, 30, 'Marked unsuccessful');
    else if (['pov', 'completed'].includes(opp.stage)) {
      const p = progressOf(opp);
      const f = row?.forecast?.criteria;
      if (!p.total) line('progress', opp, 0, 'No success criteria agreed');
      else {
        const [pts, word] = PACE[f?.state] ?? [Math.round((100 * p.met) / p.total), 'criteria completed'];
        line('progress', opp, pts, `${p.met} of ${p.total} criteria completed, ${word}${p.must ? ` · ${p.mustMet}/${p.must} must-haves` : ''}`);
      }
    }
    if (pov) {
      const sessions = opp.sessions ?? [];
      // Meetings
      const recent = sessions.filter((s) => held(s, today) && daysBetween(s.date, today) <= 14);
      const ahead = sessions.filter((s) => s.date >= today && s.status !== 'done').sort((a, b) => a.date.localeCompare(b.date));
      const unwritten = sessions.filter((s) => s.date < today && s.status !== 'done' && !s.notes && !s.did && daysBetween(s.date, today) <= 30);
      line('meetings', opp, (recent.length ? 50 : 0) + (ahead.length ? 50 : 0) - unwritten.length * 15, [recent.length ? `${recent.length} held in 14 days` : 'none held in 14 days', ahead.length ? `next on ${ahead[0].date}` : 'none planned', unwritten.length ? `${unwritten.length} without notes` : ''].filter(Boolean).join(' · '));
      // Notes
      const last = lastWritten(opp);
      const since = last ? daysBetween(last, today) : null;
      line('notes', opp, since === null ? 0 : since <= 3 ? 100 : since <= 7 ? 75 : since <= 14 ? 40 : 0, since === null ? 'Nothing written yet' : since === 0 ? 'Written today' : `Last written ${since} day${since === 1 ? '' : 's'} ago`);
      // Closure
      if (opp.endDate) {
        const over = daysBetween(opp.endDate, today);
        line('closure', opp, over > 0 ? 100 - 10 * over : 100, over > 0 ? `${over} days past its end date` : `${-over} days to its end date`);
      }
    }
    if (['completed', 'won', 'lost'].includes(opp.stage) && opp.endDate) {
      const at = closedAt(opp);
      if (at && now - Date.parse(at) <= 182 * DAY) {
        const late = daysBetween(opp.endDate, at);
        line('closure', opp, late > 2 ? 50 : 100, late > 2 ? `Closed ${late} days after its end date` : 'Closed by its end date');
      }
    }
    // Hygiene
    if (OPEN.includes(opp.stage)) {
      const items = compliance(opp, row, { now });
      line('hygiene', opp, 100 - 20 * items.length, items.length ? items.map((i) => i.text).slice(0, 3).join(' · ') + (items.length > 3 ? ` (+${items.length - 3})` : '') : 'Everything up to date');
    }
  }
  const out = PARTS.map((p) => {
    const lines = parts[p.key];
    return { key: p.key, label: p.label, weight: p.weight, how: p.how, score: lines.length ? Math.round(lines.reduce((t, l) => t + l.points, 0) / lines.length) : null, lines };
  });
  const judged = out.filter((p) => p.score !== null);
  const weight = judged.reduce((t, p) => t + p.weight, 0);
  return { score: weight ? Math.round(judged.reduce((t, p) => t + p.score * p.weight, 0) / weight) : null, parts: out, counted: list.filter(({ opp }) => !opp.insightsOff).length };
}

/**
 * One day's check of an SE's streak: state { start, last, best, badges: [{ key, at }] }. `ok` is whether every POV
 * was up to date on `day`. Returns { state, earned: [badge] } — the badges reached today.
 */
export function streak(state, ok, day) {
  const s = { start: null, last: null, best: 0, badges: [], ...(state ?? {}) };
  s.badges = [...(s.badges ?? [])];
  if (s.last === day) return { state: s, earned: [] };
  s.last = day;
  if (!ok) {
    s.start = null;
    return { state: s, earned: [] };
  }
  s.start ??= day;
  const days = daysBetween(s.start, day) + 1;
  s.best = Math.max(s.best ?? 0, days);
  const earned = [];
  for (const b of BADGES) {
    // A badge each time the streak reaches it; the same badge again only after a streak broke and was rebuilt.
    if (days >= b.days && !s.badges.some((x) => x.key === b.key && x.start === s.start)) {
      s.badges.push({ key: b.key, at: day, start: s.start });
      earned.push(b);
    }
  }
  return { state: s, earned };
}

/** How long the current streak is on a day (0 if none). */
export const streakDays = (state, day) => (state?.start ? daysBetween(state.start, day) + 1 : 0);
/** The badges held, the highest first, each counted. */
export function badgesHeld(state) {
  const n = new Map();
  for (const b of state?.badges ?? []) n.set(b.key, (n.get(b.key) ?? 0) + 1);
  return BADGES.filter((b) => n.has(b.key)).reverse().map((b) => ({ ...b, times: n.get(b.key) }));
}
