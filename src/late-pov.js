/**
 * A POV that came into Kendra late: its trial was created and its POV task started well before it was added here, so its
 * meetings, notes, criteria and tenant can no longer be asked for. In their place the SE gives the reason and says what
 * happened on the POV task, then marks it done (the POV is completed with its result), or says it is still running and
 * it is followed as any other. What the SE wrote on the POV task in Salesforce (the POV report's Comments column) is read
 * first, so nothing is typed twice.
 */
import { fail, text } from './db.js';
import { checkCaseUrl } from './pov-cancel.js';

/** Added this many days after its POV task started: too late to follow it as it went. */
export const LATE_DAYS = 14;
const OPEN = ['first_call', 'discovery', 'technical', 'on_hold', 'pov'];
const DAY = 86_400_000;
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '');

/** The SE is asked for the reason and what happened, in place of everything else. */
export function lateOpen(opp) {
  if (!opp || !OPEN.includes(opp.stage) || opp.late?.track || opp.late?.done || opp.tenant || opp.povCancel || opp.insightsOff) return false;
  // Followed in Kendra already: a note or a meeting with something written.
  if ((opp.notes ?? []).length || (opp.sessions ?? []).some((s) => s.status === 'done' || s.notes || s.did)) return false;
  const added = String(opp.createdAt ?? '').slice(0, 10);
  const { startDate: start, endDate: end } = opp.salesforce ?? {};
  if (!isDay(added)) return false;
  return (isDay(start) && (Date.parse(added) - Date.parse(start)) / DAY >= LATE_DAYS) || (isDay(end) && end < added);
}
/** Marked done from the SE's explanation: its missing criteria and details are not asked for either. */
export const lateDone = (opp) => Boolean(opp?.late?.done && opp.stage === 'completed');

const TOPICS = [
  ['Meetings and demos', /\b(demo\w*|meetings?|met with|calls?|sessions?|workshops?|kick-?off|present(ed|ation)|walk-?through)\b/i],
  ['Scans and set-up', /\b(scan\w*|onboard\w*|repos?|repositor\w+|pipelines?|integrat\w+|installed|configured|set ?up)\b/i],
  ['Results', /\b(findings?|vulnerabilit\w+|results?|false positives?|criteria|remediat\w+)\b/i],
  ['Outcome', /\b((un)?success\w*|complet\w+|failed|lost|won|stopped|cancel\w*|expired|on hold|paused|closed|ended|chose|decided)\b/i],
  ['Next step', /\b(next steps?|follow(ing)?[- ]?up|waiting|pending|to be scheduled)\b/i],
];
const REASON = /\b(because|due to|reasons?|budget\w*|priorit\w+|delay\w*|postpon\w+|no (response|reply|answer|resources?|time)|not (respond\w*|repl\w+|available|interested|ready)|unresponsive|went silent|competitor\w*|chose|instead of|busy|left the company|reorgani[sz]\w+|on hold|paused|blocked|froze|frozen|missing|lack(ed|ing)?|before (kendra|it was added)|already (finished|over|completed|expired))\b/i;
const words = (v) => String(v ?? '').split(/\s+/).filter((w) => /[\p{L}\d]{2,}/u.test(w)).length;

/**
 * What the SE wrote on the POV task, as far as it can be told from its words: what it speaks of, the sentence that gives
 * the reason, the result it says, and what is missing.
 * @param {string|undefined} comments undefined when the POV report has no Comments column
 */
export function readComments(comments) {
  const v = String(comments ?? '').trim();
  const base = { inReport: comments !== undefined, written: Boolean(v), topics: [], reason: '', result: '', missing: [], enough: false };
  if (!v) return { ...base, missing: ['what happened', 'the reason'] };
  const topics = TOPICS.filter(([, re]) => re.test(v)).map(([l]) => l);
  const said = v.split(/\n+|(?<=[.!?;])\s+/).map((s) => s.trim()).filter(Boolean);
  const reason = said.filter((s) => words(s) >= 3 && REASON.test(s)).slice(0, 2).join(' ').slice(0, 600);
  const result = /\b(unsuccessful|(not|wasn.t) (a )?success\w*|failed|(poc|pov|deal|opportunity|we) (was |is )?lost)\b/i.test(v) ? 'unsuccessful' : /\b(successful(ly)?|success)\b/i.test(v) && !/success criteria/i.test(v) ? 'successful' : '';
  const happened = words(v) >= 8 && topics.some((t) => t !== 'Next step');
  const missing = [...(happened ? [] : ['what happened']), ...(reason ? [] : ['the reason'])];
  return { ...base, topics, reason, result, missing, enough: !missing.length };
}

// The status line many teams start "Technical status" with (Demo✅ POV🕓 …; an .xls export turns the marks into "?").
const TAG_LINE = /^(?:\s*[A-Za-z&+/]{2,8}\s*(?:\p{Extended_Pictographic}\uFE0F?|N\/A|\?)+)+\s*/u;
/**
 * What the SE wrote on the POV in Salesforce: the POV task's comments, else the notes of "Technical status and next
 * steps", without their status line.
 */
export function wroteOf(sf) {
  const comments = String(sf?.taskComments ?? '').trim();
  if (comments) return { text: comments, from: 'comments' };
  const tech = String(sf?.techStatus ?? '').replace(TAG_LINE, '').trim();
  return words(tech) >= 3 ? { text: tech, from: 'tech' } : { text: '', from: '' };
}
/** The same, read; the result from Salesforce's own Success Criteria Met when the words do not say it. */
export function readWrote(sf) {
  const w = wroteOf(sf);
  const met = /^\s*yes\b/i.test(sf?.successMet ?? '') ? 'successful' : /^\s*no\b/i.test(sf?.successMet ?? '') ? 'unsuccessful' : '';
  const r = readComments(w.text || sf?.taskComments);
  return { ...r, from: w.from, inReport: sf?.taskComments !== undefined, result: r.result || met };
}

/** The one item on the SE's list for it. */
export function lateItem(opp) {
  const c = readWrote(opp.salesforce);
  const lead = `Added to Kendra after its POV task had started${isDay(opp.salesforce?.startDate) ? ` (${opp.salesforce.startDate})` : ''}`;
  return c.enough
    ? { level: 'warn', key: 'late-pov', text: `${lead}: Kendra read what you wrote in Salesforce`, action: 'Check it and mark it as done (Overview)', tab: 'overview' }
    : { level: 'warn', key: 'late-pov', text: `${lead}: its meetings and tenant are not asked for`, action: `${c.written ? `What you wrote in Salesforce does not say ${c.missing.join(' or ')}: add it` : 'Give the reason and say what happened on the POV task'}, then mark it as done (Overview)`, tab: 'overview' };
}

/** The SE's part, saved as it stands or (`complete`) marked done. Returns what to record, in words. */
export function saveLate(opp, b, actor) {
  const l = (opp.late = { ...(opp.late ?? {}) });
  if ('reason' in b) l.reason = text(b.reason, 2000);
  if ('happened' in b) l.happened = text(b.happened, 32_000);
  if ('caseUrl' in b) l.caseUrl = checkCaseUrl(b.caseUrl);
  if ('result' in b) l.result = ['successful', 'unsuccessful'].includes(b.result) ? b.result : '';
  if (!b.complete) return 'Saved what happened on the POV task, not marked done yet';
  const missing = [...(words(l.reason) < 3 ? ['the reason'] : []), ...(words(l.happened) < 6 ? ['what happened, in a sentence or two'] : []), ...(l.result ? [] : ['whether the POV was successful'])];
  if (missing.length) throw fail(400, `Still needed: ${missing.join(', ')}.`);
  l.done = { at: new Date().toISOString(), by: actor.id, byName: actor.name ?? '' };
  return `Marked done, added late: ${l.happened.slice(0, 200)} (reason: ${l.reason.slice(0, 150)})`;
}
