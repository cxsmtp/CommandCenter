/**
 * A deal won without a POV: it is Closed Won (in Salesforce or in Kendra), but its POV task is Cancelled, or Salesforce
 * has no POV task for it at all. Something is not complete: the SE adds the task in Salesforce, or says how the deal was
 * won without one. Worked out from the last Salesforce read each time it is asked, so it goes by itself the moment a read
 * brings a POV task that is not cancelled. Only the explanation is kept (`wonNoPov` on the POV).
 */
import { fail, text } from './db.js';
import { lateDone, lateOpen } from './late-pov.js';
import { cancelOpen, taskCancelled } from './pov-cancel.js';

const DAY = 86_400_000;
/** Deals won longer ago than this are not asked about. */
export const WON_DAYS = 180;
const words = (v) => String(v ?? '').split(/\s+/).filter((w) => /[\p{L}\d]{2,}/u.test(w)).length;

export const isWon = (opp) => opp?.stage === 'won' || /closed\s*won|^\s*won\b/i.test(String(opp?.salesforce?.stage ?? ''));

/** 'cancelled' (the POV task is), 'none' (Salesforce has no POV task), or '' (there was a POV, or nothing says so). */
export function wonWithout(opp, now = Date.now()) {
  const sf = opp?.salesforce;
  if (!sf || opp.insightsOff || opp.stage === 'cancelled' || !isWon(opp)) return '';
  // Explained already, in the cancelled POV's own form or as a POV added late; or being asked there now.
  if (cancelOpen(opp) || opp.povCancel?.explainedAt || lateOpen(opp) || lateDone(opp)) return '';
  const at = Date.parse(sf.closeDate || opp.outcome?.closedAt || '');
  if (Number.isFinite(at) && now - at > WON_DAYS * DAY) return '';
  // Only a POV report with its Subject column says there is no task.
  if (sf.povTasks === 0) return 'none';
  return taskCancelled(sf.taskStatus) ? 'cancelled' : '';
}
export const wonOpen = (opp, now = Date.now()) => (opp?.wonNoPov?.at ? '' : wonWithout(opp, now));

/** The one item for it, on the SE's list, the manager's and the Portfolio's hygiene; null when nothing is asked. */
export function wonItem(opp, now = Date.now()) {
  const why = wonOpen(opp, now);
  if (!why) return null;
  return { level: 'bad', key: 'won-no-pov', text: why === 'cancelled' ? 'Won without a POV: its POV task is Cancelled in Salesforce' : 'Won without a POV: Salesforce has no POV task', action: 'Say how it was won, or put the POV task right in Salesforce (Overview)', tab: 'overview' };
}

/** The SE's explanation, kept on the POV. Returns what to record, in words. */
export function saveWon(opp, b, actor, now = Date.now()) {
  const why = wonWithout(opp, now);
  if (!why) throw fail(409, 'This POV is not waiting for an explanation.');
  const said = text(b.text, 4000);
  if (words(said) < 4) throw fail(400, 'Say in a sentence how the deal was won without a POV.');
  opp.wonNoPov = { why, text: said, at: new Date(now).toISOString(), by: actor.id, byName: actor.name ?? '' };
  return `Won without a POV (${why === 'cancelled' ? 'its task is cancelled in Salesforce' : 'no POV task in Salesforce'}): ${said.slice(0, 250)}`;
}
