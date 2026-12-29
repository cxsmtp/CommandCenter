/**
 * SE effectiveness and the daily check that every POV is kept up to date.
 *
 *   compliance(opp, row)   what an SE has to put right on one POV today, each with the action and where to do it
 *   effectiveness(list)    an SE's work as ratios ("k of n POVs"), each with the POVs behind it: on schedule, met
 *                          in the last 14 days, next meeting planned, note in the last 7 days, closed by the end
 *                          date, records up to date. No total and no weights.
 *   streak(state, ok, day) days in a row with every POV up to date, and the badges reached on the way
 */
import { lateDone, lateItem, lateOpen } from './late-pov.js';
import { STAGES, sfLockedKeys } from './opportunities.js';
import { opportunityIdOf } from './salesforce.js';
import { isVia, viaName, partnerPeople } from './partner.js';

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

/** Meetings from this day on are reminded of when their notes are not sent (1.0.157). */
export const NOTES_MAIL_FROM = '2026-12-17';

/** The latest time the SE wrote down where a POV is: a note, or the notes of a meeting. */
function lastWritten(opp) {
  const at = [
    ...(opp.notes ?? []).map((n) => n.at),
    ...(opp.sessions ?? []).filter((s) => s.notes || s.did || s.ourNext).map((s) => `${s.date}T12:00:00Z`),
  ].filter(Boolean).sort();
  return at.pop() ?? null;
}

const held = (s, today) => s.date <= today && (s.status === 'done' || Boolean(s.notes || s.did));

/** What the SE's manager asked for on a POV, not done yet. */
function managerItems(opp, today) {
  return (opp.managerNotes ?? []).filter((x) => !x.done).map((n) => {
    const late = n.due && n.due < today;
    return { level: late || !n.due || n.due <= today ? 'bad' : 'warn', key: `manager-${n.id}`, text: `${n.byName || 'Your manager'} asked${n.due ? ` (by ${n.due}${late ? ', overdue' : ''})` : ''}: “${n.text.slice(0, 160)}”`, action: 'Do what your manager asked, then mark it done', tab: 'overview' };
  });
}

/**
 * What the SE has to put right on one POV today: [{ key, text, action, tab, level }], most serious first.
 * `tab` is where on the POV page it is done (overview · criteria · tenant · notes · email · report).
 */
export function compliance(opp, row = {}, { now = Date.now(), sharedWith = [] } = {}) {
  if (!OPEN.includes(opp.stage) || opp.insightsOff) return [];
  // Added to Kendra too late to follow (src/late-pov.js): only what happened, and what the manager asked.
  const late = lateOpen(opp);
  if (late || lateDone(opp)) return [...(late ? [lateItem(opp)] : []), ...managerItems(opp, dayOf(now))];
  const out = [];
  const add = (level, key, text, action, tab = 'overview') => out.push({ level, key, text, action, tab });
  const today = dayOf(now);
  const pov = opp.stage === 'pov';
  // Without the opportunity's Salesforce link Kendra cannot read its POV task or its MEDDIC: urgent.
  const sfWhy = 'without it Kendra cannot read its POV task or its MEDDIC, and the MEDDIC gate keeps the tenant closed';
  if (!opp.salesforceUrl) add('bad', 'sf-link', 'Urgent: no Salesforce opportunity link', `Add the opportunity’s Salesforce link (Edit details): ${sfWhy}`);
  else if (!opportunityIdOf(opp.salesforceUrl)) add('bad', 'sf-link', 'Urgent: the Salesforce opportunity link is not valid (no opportunity ID 006… in it)', `Put the opportunity’s own link from Salesforce (Edit details): ${sfWhy}`);
  else if (sharedWith.length) add('bad', 'sf-link', `Urgent: ${sharedWith.join(', ')} has the same Salesforce opportunity`, 'Each opportunity belongs to one POV: put this POV’s own opportunity link (Edit details), or ask an Admin which POV keeps it');
  // The task link comes with the next Salesforce read (the POV report's Classic URL): asked of the SE only when a read
  // found the opportunity without it, or when there is no opportunity link to read by.
  if (!opp.sfTaskUrl && (!opportunityIdOf(opp.salesforceUrl) || opp.salesforce)) add(opp.salesforce ? 'warn' : 'bad', 'task', 'No SFDC task link', opp.salesforce ? 'Salesforce gave no POC task link: check the POC task is on the opportunity in Salesforce (Subject with POC), or add its link (Edit details)' : 'Add the SFDC task link (Edit details)');
  // A field Salesforce gives is put right in Salesforce: the action says so.
  const locked = sfLockedKeys(opp);
  const inSf = (k, kendra, sf) => (locked.includes(k) ? sf : kendra);
  if (!opp.closeQuarter) add('bad', 'quarter', 'No closing quarter', 'Set the closing quarter as in Salesforce (Edit details)');
  else if (opp.closeQuarter < quarterOf(now)) add('bad', 'quarter-past', `The closing quarter (${quarterLabel(opp.closeQuarter)}) has passed`, inSf('closeQuarter', 'Update the closing quarter to match Salesforce (Edit details)', 'Update the closing quarter on the opportunity in Salesforce; Get Salesforce data brings it here'));
  if (PLANNED.includes(opp.stage) && opp.startDate && opp.startDate < today) add('bad', 'start-late', `Planned to start on ${opp.startDate}, not started`, inSf('startDate', 'Start the POV, or move its dates', 'Start the POV, or move the POV task’s dates in Salesforce'));
  if (pov && opp.endDate && opp.endDate < today) add('bad', 'overdue', `The end date (${opp.endDate}) passed ${daysBetween(opp.endDate, today)} days ago and the POV is still running`, inSf('endDate', 'Complete the POV, or move its end date with the reason', 'Complete the POV, or move the POV task’s end date in Salesforce'));
  if (pov && !opp.endDate) add('bad', 'end', 'No POV end date', 'Set the end date (Edit details)');
  if (pov && !opp.tenant) add('bad', 'tenant', 'No Checkmarx One tenant connected', 'Connect the tenant’s API key', 'tenant');
  if (['pov', 'completed'].includes(opp.stage) && !(opp.criteria ?? []).length) add('bad', 'criteria', 'No success criteria agreed', 'Add the success criteria', 'criteria');
  if (pov) {
    // Who the SE follows up with: the customer, or the partner who is the main technical contact (src/partner.js).
    const via = isVia(opp);
    const them = viaName(opp);
    const last = lastWritten(opp);
    const started = opp.startDate && opp.startDate <= today ? opp.startDate : null;
    const since = last ? daysBetween(last, today) : started ? daysBetween(started, today) : 0;
    if (since > 7) add('warn', 'notes', last ? `No note for ${since} days` : `No note since the POV started ${since} days ago`, via ? `Ask ${them} where the POV is, and write a short note` : 'Write a short note on where the POV is', 'notes');
    const sessions = opp.sessions ?? [];
    const unwritten = sessions.filter((s) => s.date < today && s.status !== 'done' && !s.notes && !s.did && daysBetween(s.date, today) <= 30);
    for (const s of unwritten.slice(0, 3)) add('warn', `session-notes-${s.id ?? s.date}`, `“${s.title}” on ${s.date} has no notes`, 'Write what was done and what is next, or mark it held', 'notes');
    // A meeting held (on or after the day this reminder came in, so older meetings are not raised again) whose notes
    // were written but not yet sent: the link opens the drafted email with the notes PDF attached.
    const unsent = sessions.filter((s) => s.type !== 'followup_email' && s.date >= NOTES_MAIL_FROM && s.date <= today && daysBetween(s.date, today) <= 3 && s.status !== 'planned' && (s.did || s.notes) && !s.notesSentAt);
    for (const s of unsent.slice(0, 3)) add('warn', `send-notes-${s.id ?? s.date}`, `The notes of “${s.title}” (${s.date}) are not sent to ${them} yet`, 'Send the meeting notes (the email is drafted, with the PDF attached)', `notes?send=${encodeURIComponent(s.id ?? '')}`);
    const ahead = sessions.some((s) => s.type !== 'followup_email' && s.date >= today && s.status !== 'done');
    const recent = sessions.some((s) => s.type !== 'followup_email' && held(s, today) && daysBetween(s.date, today) <= 7);
    if (!ahead && !(opp.endDate && opp.endDate <= today)) add('warn', 'next-meeting', recent ? `No next meeting planned with ${them}` : 'No meeting held this week and none planned', `Plan the next meeting with ${them}`, 'notes');
    if (via) {
      if (!partnerPeople(opp).some((x) => x.email)) add('warn', 'stakeholder', `No contact at ${them} with an email`, `Add your technical contact at ${them} (side: Partner)`, 'email');
    } else if (!(opp.stakeholders ?? []).some((x) => x.side === 'customer' && x.email)) add('warn', 'stakeholder', 'No customer contact with an email', 'Add the champion and decision makers', 'email');
  }
  // What the SE's manager asked for on this POV, not done yet.
  out.push(...managerItems(opp, today));
  const overdueTasks = (opp.tasks ?? []).filter((t) => !t.done && t.due && t.due < today);
  if (overdueTasks.length) add('warn', 'tasks', `${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''}: ${overdueTasks.slice(0, 2).map((t) => t.title).join(', ')}`, 'Close them or give them a new date', 'notes');
  if (opp.stage === 'completed' && !opp.povResult) add('bad', 'result', 'The POV is complete but its result is not recorded', 'Record whether the POV was successful', 'report');
  const order = { bad: 0, warn: 1 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** The end date agreed when the POV started (or as first seen on one that ran before it was kept), else the current one. */
export const agreedEnd = (opp) => opp.originalEndDate || opp.endDate || '';

/** When a POV reached a closed stage (completed, won, lost), from its history. */
function closedAt(opp) {
  const names = [STAGES.completed, STAGES.won, STAGES.lost].filter(Boolean);
  const h = (opp.history ?? []).filter((x) => /^Stage: /.test(x.what ?? '') && names.some((n) => x.what.endsWith(`→ ${n}`)));
  return h.length ? h[0].at : null;
}

/**
 * An SE's work as plain ratios, each "k of n POVs" with the POVs behind it — no total, no weights, no bands: a
 * person is never ranked on a number nobody can check. Each leaves out what the SE does not control (a tenant that
 * cannot be read, a licence that ended, the customer's verdict).
 */
const PARTS = [
  { key: 'schedule', label: 'On schedule', how: 'Running POVs not behind: not past their end date, and no criterion past its planned date unmet. POVs blocked by the tenant, its licence, or waiting on the customer (as the SE recorded it) are left out.' },
  { key: 'held', label: 'Met in the last 14 days', how: 'Running POVs with a customer meeting held (marked held, or with its notes) in the last 14 days.' },
  { key: 'next', label: 'Next meeting planned', how: 'Running POVs with a customer meeting planned from today on.' },
  { key: 'notes', label: 'Note in the last 7 days', how: 'Running POVs with a note, or a meeting’s notes, written in the last 7 days.' },
  { key: 'closure', label: 'Closed by the end date', how: 'POVs completed, won or lost in the last 6 months, closed no more than 2 days after the end date agreed when the POV started (each move of it is counted and shown).' },
  { key: 'records', label: 'Records up to date today', how: 'Open POVs with nothing for the SE to update today: task link, closing quarter, dates, criteria, notes, next meeting, the manager’s notes, the result.' },
];
export const EFFECTIVENESS_PARTS = PARTS.map(({ key, label, how }) => ({ key, label, how }));
const NOT_THE_SE = new Set(['tenant-read', 'licence', 'customer']);
const TENANT_ITEMS = new Set(['tenant']);

/**
 * One SE's figures from their POVs: [{ opp, row }] (rows as the Portfolio has them, with their status).
 * Returns { parts: [{ key, label, how, ok, n, lines: [{ id, customer, ok, text }] }], counted }.
 */
export function effectiveness(list, { now = Date.now() } = {}) {
  const today = dayOf(now);
  const parts = Object.fromEntries(PARTS.map((p) => [p.key, []]));
  const line = (part, opp, ok, text) => parts[part].push({ id: opp.id, customer: opp.customer, name: opp.name ?? '', ok: Boolean(ok), text });
  for (const { opp, row } of list) {
    if (opp.insightsOff) continue;
    // Added too late to follow: its meetings, notes and dates say nothing of the SE's work.
    const late = lateOpen(opp) || Boolean(opp.late?.done);
    if (opp.stage === 'pov' && !late) {
      const st = row?.status;
      const notMine = (st?.blockers ?? []).some((b) => NOT_THE_SE.has(b.key));
      if (!notMine) line('schedule', opp, st?.key !== 'behind', st?.key === 'behind' ? st.reasons[0] : st?.label ?? '');
      const sessions = opp.sessions ?? [];
      const recent = sessions.filter((s) => held(s, today) && daysBetween(s.date, today) <= 14).map((s) => s.date).sort().pop();
      line('held', opp, recent, recent ? `Held on ${recent}` : 'None held in 14 days');
      const ahead = sessions.filter((s) => s.date >= today && s.status !== 'done').map((s) => s.date).sort()[0];
      line('next', opp, ahead, ahead ? `Next on ${ahead}` : 'None planned');
      const last = lastWritten(opp);
      const since = last ? daysBetween(last, today) : null;
      line('notes', opp, since !== null && since <= 7, since === null ? 'Nothing written yet' : since === 0 ? 'Written today' : `Last written ${since} day${since === 1 ? '' : 's'} ago`);
    }
    if (['completed', 'won', 'lost'].includes(opp.stage) && opp.endDate && !late) {
      const at = closedAt(opp);
      if (at && now - Date.parse(at) <= 182 * DAY) {
        const end = agreedEnd(opp);
        const late = daysBetween(end, at);
        const moves = (opp.endMoves ?? []).length;
        const moved = moves ? ` · end date moved ${moves === 1 ? 'once' : `${moves} times`}, to ${opp.endDate}` : '';
        line('closure', opp, late <= 2, `${late > 2 ? `Closed ${late} days after the agreed end date (${end})` : 'Closed by the agreed end date'}${moved}`);
      }
    }
    if (OPEN.includes(opp.stage)) {
      const items = compliance(opp, row, { now }).filter((i) => !TENANT_ITEMS.has(i.key));
      line('records', opp, !items.length, items.length ? items.map((i) => i.text).slice(0, 3).join(' · ') + (items.length > 3 ? ` (+${items.length - 3})` : '') : 'Everything up to date');
    }
  }
  return {
    parts: PARTS.map((p) => ({ key: p.key, label: p.label, how: p.how, ok: parts[p.key].filter((l) => l.ok).length, n: parts[p.key].length, lines: parts[p.key] })),
    counted: list.filter(({ opp }) => !opp.insightsOff).length,
  };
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

/**
 * The SE's quick guide: the steps of a POV, each with how to do it in Kendra. Every check `compliance()` makes belongs
 * to one step, so the guide counts exactly what the daily email lists; a check added later shows under "Anything else"
 * until it is given a step.
 */
export const GUIDE = [
  { key: 'setup', title: 'Set up each POV', how: 'SFDC task link, closing quarter, end date, the tenant’s API key and the success criteria. Change them with the pencil beside each on the Portfolio.', keys: ['tech-contact', 'sf-link', 'sf-stage', 'task-before-tenant', 'task', 'quarter', 'quarter-past', 'end', 'tenant', 'criteria', 'stakeholder'] },
  { key: 'salesforce', title: 'Keep Salesforce up to date', how: 'Copy what Kendra has ready (SFDC data → Update in Salesforce) and fill the empty fields in Salesforce, then press Done in Salesforce: the item goes, and the next Salesforce read checks it.', keys: ['sf-update', 'tech', 'tech-flags', 'tools', 'meddic', 'report-gaps', 'demo-task', 'nomoney', 'solutions', 'status', 'type', 'task-not-started', 'trial-no-task'] },
  { key: 'meet', title: 'After each meeting', how: 'Write its notes (Notes & tasks), send them with Email the notes — the PDF is attached — and plan the next meeting.', keys: ['notes', 'next-meeting'], prefixes: ['session-notes-', 'send-notes-'] },
  { key: 'manager', title: 'What your manager asked', how: 'On the POV’s Overview: do it, then mark it done.', prefixes: ['manager-'] },
  { key: 'dates', title: 'Keep the dates true', how: 'Start a planned POV on its day; complete a running one by its end date, or move the date with the reason.', keys: ['start-late', 'overdue'] },
  { key: 'tasks', title: 'Your tasks', how: 'Close them, or give them a new date (Notes & tasks).', keys: ['tasks'] },
  { key: 'close', title: 'At the end', how: 'Complete the POV, record its result and share the results (Results). Then raise a support case to have the tenant disabled: it does not go on after the POV closes, unless it becomes the customer’s production tenant (say so on the to-do). A licence ending during the POV is fine: hold the closure call after.', keys: ['late-pov', 'pov-cancel', 'pov-cancel-wait', 'result', 'tenant-close', 'won-lost-open', 'won-lost-tenant', 'trial-closed', 'sf-stage-closed'] },
];
export const guideStepOf = (key) => GUIDE.find((s) => s.keys?.includes(key) || s.prefixes?.some((p) => key.startsWith(p)))?.key ?? 'other';

/**
 * A finished POV (completed, won, lost or cancelled) whose tenant still works: after the POV closes the tenant does not
 * go on (a licence ending during the POV is fine: the closure call can be held after it stops). The SE raises a
 * support case to have it disabled. The one reason to keep it: it becomes the customer's production tenant
 * (opp.tenantProduction). Gone once the tenant no longer answers.
 * @param {{ end: string, answering: boolean }} life what the monitor last saw (src/monitor.js tenantLife)
 */
export function tenantCloseItem(opp, life, { now = Date.now() } = {}) {
  if (!['completed', 'won', 'lost', 'cancelled'].includes(opp.stage) || !opp.tenant || !life?.answering || opp.tenantProduction) return null;
  const tenant = opp.tenant?.name ?? opp.tenant?.tenant ?? (typeof opp.tenant === 'string' ? opp.tenant : '');
  return { level: 'bad', key: 'tenant-close', text: `The POV is closed but the tenant${tenant ? ` ${tenant}` : ''} is still active${life.end ? ` (licence to ${life.end})` : ''}`, action: 'Raise a support case to disable the tenant', how: 'A tenant does not go on after its POV closes. The only reason to keep it is that it becomes the customer’s production tenant.', tab: 'tenant', production: true };
}
