/**
 * The POV task is cancelled in Salesforce: what has to happen before the POV is cancelled in Kendra.
 *
 *   1. Was a trial created? Its tenant (connected here, or in the trials report) says so, and whether it still runs.
 *   2. Still running: every user but Checkmarx's is disabled in it (src/meddic-gate.js, state "block") and stays so after
 *      the POV is closed; the SE gives the link of the support case raised to stop the tenant.
 *      Expired: that is logged by itself, and no case is asked for.
 *   3. The SE says what happened and when, and completes it. The opportunity closed or omitted in Salesforce: the POV is
 *      cancelled there and then (or as soon as Salesforce says so). Else it stays open until a manager has read the
 *      explanation and cancels it, or sends it back.
 *
 * Kept on the POV as `povCancel`; gone (kept in `povCancels`) when the task is taken up again or the POV is revived.
 */
import { fail, text } from './db.js';

const DAY = 86_400_000;
const OVER = ['won', 'lost', 'cancelled', 'completed'];

export const taskCancelled = (status) => /^\s*cancel/i.test(String(status ?? ''));
/** The opportunity is over in Salesforce: closed (won, lost), omitted from the forecast, cancelled or disqualified. */
export const sfOver = (sf) => /closed|^\s*(won|lost)\b|omit|cancel|disqualif/i.test(String(sf?.stage ?? '')) || /omit/i.test(String(sf?.forecast ?? ''));
/** Waiting for the SE's explanation, or for the manager who reads it. */
export const cancelOpen = (opp) => Boolean(opp?.povCancel && !opp.povCancel.done && !OVER.includes(opp.stage));

/**
 * The trial of a POV: 'none' (never created), 'active', 'expired' (its licence ended), 'stopped' (disabled before that)
 * or 'unknown' (created, and Kendra cannot tell: not read yet, or its API key is refused).
 * @param {object|null} life src/monitor.js tenantLife(), when a tenant is connected
 * @param {object|null} row the opportunity's line in the trials report
 */
export function trialOf(opp, life, row, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const said = String(row?.trialStatus ?? '').trim();
  if (opp.tenant) {
    const base = { start: life?.start ?? '', end: life?.end ?? '', connected: true, said };
    if (base.end && base.end < today) return { ...base, state: 'expired' };
    if (life?.gone) return { ...base, state: 'stopped' };
    return { ...base, state: life?.answering ? 'active' : 'unknown' };
  }
  const base = { start: '', end: '', connected: false, said };
  if (!said || /^(-+|none|n\/?a|not\s)/i.test(said)) return { ...base, state: 'none' };
  if (/expire/i.test(said)) return { ...base, state: 'expired' };
  if (/^(in\s*process|in\s*progress|started|active|running)/i.test(said)) return { ...base, state: 'active' };
  return { ...base, state: /stop|disab|terminat|cancel|complet|clos|ended/i.test(said) ? 'stopped' : 'unknown' };
}

/** Whether the support case is asked for: a trial was created and did not simply expire. */
export const caseNeeded = (trial) => ['active', 'stopped', 'unknown'].includes(trial.state);
/** What is still missing before the SE can complete it, in words. */
export function missingOf(c, trial) {
  const out = [];
  if (caseNeeded(trial) && !c.caseUrl) out.push('the support case link');
  if (words(c.timeline) < 3) out.push('the timeline');
  if (words(c.happened) < 6) out.push('what happened');
  return out;
}
const words = (v) => String(v ?? '').split(/\s+/).filter((w) => /[\p{L}\d]{2,}/u.test(w)).length;

/**
 * What the last Salesforce read means for the POV's `povCancel`: 'start', 'back' (the task is taken up again) or ''.
 * Only a read of the last 24 hours starts it, and never one from before the POV was revived.
 */
export function cancelStep(opp, now = Date.now()) {
  const sf = opp.salesforce;
  const status = String(sf?.taskStatus ?? '').trim();
  if (opp.povCancel) return cancelOpen(opp) && status && !taskCancelled(status) ? 'back' : '';
  if (!taskCancelled(status) || OVER.includes(opp.stage)) return '';
  const readAt = Date.parse(sf.from?.taskStatus?.at ?? sf.importedAt ?? '') || 0;
  const revived = Date.parse(opp.revivals?.at(-1)?.revivedAt ?? '') || 0;
  return now - readAt < DAY && readAt > revived ? 'start' : '';
}

/** What Kendra knows of the timeline, for the SE to complete: [{ day, what }], oldest first. */
export function knownTimeline(opp, trial, { disabledAt = '', lastActivityAt = '' } = {}) {
  const d = (v) => String(v ?? '').slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  return [
    [d(opp.salesforce?.startDate || opp.startDate), 'POV task start date'],
    [trial.start, 'Trial licence started'],
    [d(lastActivityAt), 'Last scan in the tenant'],
    [trial.end, trial.end && trial.end < today ? 'Trial expired' : 'Trial licence end date'],
    [d(opp.povCancel?.at), 'POV task seen as Cancelled in Salesforce'],
    [d(disabledAt), 'Users outside Checkmarx disabled in the tenant'],
  ]
    .filter(([day]) => /^\d{4}-\d{2}-\d{2}$/.test(day ?? ''))
    .map(([day, what]) => ({ day, what }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** The SE's part, saved as it stands or (`complete`) completed. Returns what to record, in words. */
export function saveExplanation(opp, b, trial, actor) {
  const c = opp.povCancel;
  const hadCase = c.caseUrl ?? '';
  if ('caseUrl' in b) c.caseUrl = checkCaseUrl(b.caseUrl);
  if ('timeline' in b) c.timeline = text(b.timeline, 4000);
  if ('happened' in b) c.happened = text(b.happened, 32_000);
  const said = c.caseUrl && c.caseUrl !== hadCase ? `Support case to stop the tenant: ${c.caseUrl}` : '';
  if (!b.complete) return said || 'Saved the cancelled POV’s explanation, not completed yet';
  const missing = missingOf(c, trial);
  if (missing.length) throw fail(400, `Still needed: ${missing.join(', ')}.${missing.includes('what happened') ? ' Say what happened in a sentence or two.' : ''}`);
  Object.assign(c, { explainedAt: new Date().toISOString(), by: actor.id, byName: actor.name ?? '', returned: null });
  return `Explained why the POV was cancelled: ${c.happened.slice(0, 200)}${said ? `. ${said}` : ''}`;
}

/** A Salesforce support case's link (its id starts 500), or ''. */
export function checkCaseUrl(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  let url;
  try {
    url = new URL(v);
  } catch {
    throw fail(400, 'That is not a link: open the support case in Salesforce and copy its address from the address bar.');
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || !['salesforce.com', 'force.com'].some((h) => host === h || host.endsWith(`.${h}`))) throw fail(400, 'Give the https link of the support case in Salesforce (salesforce.com or force.com).');
  if (!url.pathname.split('/').some((p) => /^500[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?$/.test(p))) throw fail(400, 'That link is not to a support case: open the case itself in Salesforce (its id starts 500) and copy its link.');
  url.hash = '';
  return url.toString().slice(0, 600);
}

/** The item on the SE's list (`todo`), or, once explained, the line saying it waits for the manager (`waiting`). */
export function cancelTodo(opp, trial, disabled = 0) {
  if (!cancelOpen(opp)) return null;
  const c = opp.povCancel;
  if (c.explainedAt) return { waiting: { level: 'info', key: 'pov-cancel-wait', text: `The POV task is cancelled in Salesforce and ${c.byName || 'the SE'} explained it`, action: 'A manager reads it and cancels the POV (Overview)', how: 'The opportunity is still open in Salesforce, so the POV stays open until then.', tab: 'overview' } };
  const users = disabled ? `, ${disabled} user${disabled === 1 ? '' : 's'} disabled in it` : '';
  const what = { active: `the trial is still active${users}`, expired: `the trial expired${trial.end ? ` on ${trial.end}` : ''}`, stopped: 'its trial was stopped', unknown: 'Kendra cannot tell whether its trial still runs', none: 'no trial was created' }[trial.state];
  const link = caseNeeded(trial) && !c.caseUrl;
  return { todo: { level: 'bad', key: 'pov-cancel', text: `The POV task is Cancelled in Salesforce: ${what}${c.returned ? `. Sent back by ${c.returned.byName}: “${c.returned.note.slice(0, 160)}”` : ''}`, action: `${link ? 'Give the support case link and say what happened' : 'Say what happened, with the timeline'} (Overview)`, tab: 'overview' } };
}
