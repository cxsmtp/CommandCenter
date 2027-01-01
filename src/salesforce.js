/**
 * Salesforce without its API.
 *
 * In — a Salesforce report (Opportunities, with the Opportunity ID column) brought in three ways, all read the same:
 *   - a file dropped on the Portfolio (Export → .xlsx or .csv);
 *   - the report's subscription email, read from a mailbox (src/sf-mailbox.js): the attached file, or the table in
 *     the email itself when the org does not allow attachments.
 * Each row is matched to a POV by the Opportunity ID in the POV's Salesforce link (15 or 18 characters), else by the
 * opportunity name and account. Only the fields below are kept; Kendra never writes them back.
 *
 * Out — Email to Salesforce: each person's private address (Salesforce → Settings → My Email to Salesforce). Kendra
 * copies it on the POV emails it sends, and sends it short, structured log messages (a task, a note, a stage change,
 * the POV result). Salesforce saves each as an activity on the contacts, leads and opportunities it can match; one it
 * cannot match waits in My Unresolved Items. Salesforce only accepts mail from an address on the person's
 * "My Acceptable Email Addresses" list: Kendra's sending address has to be added there once.
 */
import JSZip from 'jszip';
import { fail } from './db.js';
import { sfToolOf } from './toolchain.js';

/** The fields kept from a report row, with the headers Salesforce uses for them. */
export const SF_FIELDS = {
  id: ['opportunity id', 'opportunity: opportunity id', 'opp id', 'id', 'opportunity id (18)', 'opportunity id (15)', '18 digit opportunity id'],
  name: ['opportunity name', 'opportunity: opportunity name', 'opportunity'],
  account: ['account name', 'account: account name', 'account'],
  stage: ['stage', 'opportunity stage', 'stage name'],
  amount: ['amount', 'amount (converted)'],
  closeDate: ['close date', 'expected close date'],
  probability: ['probability (%)', 'probability'],
  forecast: ['forecast category', 'forecast'],
  nextStep: ['next step', 'next steps'],
  owner: ['opportunity owner', 'opportunity owner: full name', 'owner', 'owner name', 'account executive'],
  // The account manager's address: the weekly emails go to it.
  ownerEmail: ['opportunity owner: email', 'opportunity owner email', 'owner email', 'owner: email', 'account executive email'],
  type: ['type', 'opportunity type'],
  lastActivity: ['last activity', 'last activity date'],
  // The POV report (one row per POV / POC task on the opportunity).
  subject: ['subject', 'task subject'],
  taskId: ['activity id', 'task id', 'activity: activity id', 'task: task id', 'classic url', 'task: classic url', 'activity: classic url'],
  taskStatus: ['status', 'task status'],
  // What the SE wrote on the POV task (Salesforce calls the task's description "Comments"; "Full Comments" is not cut short).
  taskComments: ['full comments', 'comments', 'task comments', 'activity comments', 'task description'],
  se: ['assigned to: full name', 'assigned to', 'solution engineer', 'sales engineer'],
  closeQuarter: ['closed quarter', 'close quarter', 'fiscal period'],
  startDate: ['start date'],
  endDate: ['end date'],
  techStatus: ['technical status and next steps', 'technical status'],
  // ACV only as Salesforce converts it to US dollars: a column in the deal's own currency is never taken.
  acvNew: ['acv new business (converted)'],
  acvUpsell: ['acv upsell (converted)'],
  acvRenewal: ['acv renewal (converted)'],
  scm: ['source repository'],
  ide: ['ide'],
  bugTracking: ['bug tracking'],
  dashboard: ['dashboard'],
  build: ['build management'],
  languages: ['development languages'],
  // Free text beside each of them, for what the main field's list lacks (in the POV or the MEDDIC report).
  otherScm: ['other source repository'],
  otherIde: ['other ide'],
  otherBugTracking: ['other bug tracking'],
  otherBuild: ['other build management'],
  otherLanguages: ['other development languages'],
  successMet: ['success criteria met'],
  primarySolution: ['primary solution'],
  secondarySolution: ['secondary solution'],
  // The MEDDIC report.
  createdDate: ['created date'],
  painPoints: ['customer pain points'],
  compelling: ['pain res. timeline (compelling event)', 'pain res timeline', 'compelling event'],
  painMetrics: ['pain metrics'],
  priorities: ['strategic priorities'],
  champion: ['potential champion'],
  useCases: ['technical use cases'],
  demos: ['solution demos'],
  ciso: ['ciso'],
  dtChampion: ['d&t champion'],
  economicBuyer: ['economic buyer id', 'economic buyer'],
  // The trials report (opportunities with a trial: one row per opportunity).
  trialStatus: ['trial status'],
  ownerRole: ['owner role'],
  leadSource: ['lead source'],
  acv: ['acv (converted)', 'acv (converted) amount'],
};

/** The MEDDIC fields a POV must have in Salesforce, in the order Salesforce shows them. All are required. */
export const MEDDIC = [
  ['painPoints', 'Customer Pain Points'],
  ['compelling', 'Pain Res. Timeline (Compelling Event)'],
  ['painMetrics', 'Pain Metrics'],
  ['priorities', 'Strategic Priorities'],
  ['champion', 'Potential Champion'],
  ['useCases', 'Technical Use Cases'],
  ['demos', 'Solution Demos'],
  ['ciso', 'CISO'],
  ['dtChampion', 'D&T Champion'],
  ['economicBuyer', 'Economic Buyer ID'],
];
export const MEDDIC_KEYS = MEDDIC.map(([k]) => k);
/** The trials report, not a MEDDIC or POV report that also has a Trial Status column: by its name when it has one
 *  (the helper names it "Trials report"), else by its columns (Trial Status, and none of MEDDIC's or a task's). */
export function isTrialsReport(columns, name = '') {
  if (/trial/i.test(name)) return columns.includes('trialStatus');
  if (/meddic|pov report/i.test(name)) return false;
  return columns.includes('trialStatus') && !columns.some((k) => MEDDIC_KEYS.includes(k)) && !columns.some((k) => ['subject', 'taskId', 'taskStatus'].includes(k));
}
const TEXT_KEYS = ['ownerEmail', 'trialStatus', 'ownerRole', 'leadSource', 'stage', 'forecast', 'nextStep', 'owner', 'type', 'subject', 'taskStatus', 'taskComments', 'se', 'techStatus', 'scm', 'ide', 'bugTracking', 'dashboard', 'build', 'languages', 'otherScm', 'otherIde', 'otherBugTracking', 'otherBuild', 'otherLanguages', 'successMet', 'primarySolution', 'secondarySolution', 'painPoints', 'compelling', 'painMetrics', 'priorities', 'champion', 'useCases', 'ciso', 'dtChampion', 'economicBuyer'];

// What each MEDDIC field must hold to count. People: a name (one or more words, letters, not "TBD"); the rest: real
// detail, so a word or two, a placeholder or a copy of another field does not count.
const PLACEHOLDER = /^(n\/?a|na|none|nil|null|tbd|tbc|to be (decided|confirmed|defined|added)|unknown|not known|pending|later|todo|to do|test|testing|xx+|\.+|-+|\?+|same( as)?( above)?|see (above|notes?|next step)|no|yes|ok|asdf\w*|abc|\d+)$/i;
const KIND = { painPoints: 'detail', painMetrics: 'detail', priorities: 'detail', useCases: 'detail', compelling: 'timeline', champion: 'person', ciso: 'person', dtChampion: 'person', economicBuyer: 'person', demos: 'tick' };
const MIN_WORDS = { painPoints: 8, painMetrics: 5, priorities: 6, useCases: 5 };
const words = (v) => String(v ?? '').trim().split(/\s+/).filter((w) => /[A-Za-z\u00C0-\u024F]{2,}/.test(w));

/** Whether one MEDDIC value counts, and why not. */
export function meddicCheck(key, value, all = {}) {
  const v = String(value ?? '').replace(/\s+/g, ' ').trim();
  const kind = KIND[key];
  if (kind === 'tick') return value === true ? { ok: true } : { ok: false, why: 'Not ticked: show the solution demo and tick it' };
  if (!v) return { ok: false, why: 'Empty' };
  if (PLACEHOLDER.test(v.replace(/[.!]+$/, ''))) return { ok: false, why: `“${v}” is a placeholder, not an answer` };
  if (kind === 'person') {
    // A Salesforce contact ID (003…) is a person too; otherwise a name: letters, at most 6 words, no sentence.
    if (/^003[A-Za-z0-9]{12}([A-Za-z0-9]{3})?$/.test(v)) return { ok: true };
    const w = v.split(' ');
    if (!/^[\p{L}][\p{L}'’.\- ]*$/u.test(v)) return { ok: false, why: 'Should be a person’s name' };
    if (w.length > 6) return { ok: false, why: 'Should be a person’s name, not a description' };
    if (/^(the )?(ciso|cto|cio|manager|team|customer|security team|champion|buyer|economic buyer|it|devops|appsec|head)$/i.test(v)) return { ok: false, why: `“${v}” is a role, not a person: name them` };
    return { ok: true };
  }
  if (kind === 'timeline') {
    // A compelling event needs a when: "2 months", "end of Q1", "by 31 March", "before the audit in June".
    const when = /\d|\b(q[1-4]|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|week|month|quarter|year|end of|before|by|asap|renewal|audit|deadline|fy\d*)/i.test(v);
    return when ? { ok: true } : { ok: false, why: 'Needs a timeline: when must the pain be solved (e.g. “2 months”, “before the Q2 audit”)' };
  }
  const n = words(v).length;
  const min = MIN_WORDS[key] ?? 5;
  if (n < min) return { ok: false, why: 'Needs more detail' };
  const uniq = new Set(words(v).map((w) => w.toLowerCase())).size;
  if (uniq < Math.ceil(min / 2)) return { ok: false, why: 'The same words repeated: give the real detail' };
  for (const [other, label] of MEDDIC) if (other !== key && KIND[other] === 'detail' && String(all[other] ?? '').trim().toLowerCase() === v.toLowerCase()) return { ok: false, why: `Copied from ${label}: each field needs its own answer` };
  return { ok: true };
}

/** What MEDDIC lacks for a POV, from the last MEDDIC report brought in: each field with whether it counts. */
/** Salesforce's opportunity stages in their order (Stage zero, then Qualification → Requirements Definition →
 *  Technical Validation, then beyond). A running POV needs Technical Validation. */
export const SF_STAGE_ORDER = ['stage zero meeting scheduled', 'stage zero sales review', 'qualification', 'requirements definition', 'technical validation', 'business validation', 'negotiation'];
const TECH_VALIDATION = SF_STAGE_ORDER.indexOf('technical validation');
/**
 * Where a running POV's opportunity stands in Salesforce: 'early' (before Technical Validation: not compliant, the
 * MEDDIC gate holds the tenant and the SE has it fixed), 'ok' (Technical Validation) or 'advancing' (Business
 * Validation, Negotiation: fine, shown as a flag) or 'negative' (Closed Lost, Closed Lost Request, Cancelled, Stage
 * zero Disqualified: the SE closes the POV). Null when the POV is not running, the stage is not read, or it is one
 * this order does not hold (Closed Won: the won checks see to it).
 */
export function povStageOf(opp, now = Date.now()) {
  const stage = String(opp?.salesforce?.stage ?? '').trim();
  if (opp?.stage !== 'pov' || !stage) return null;
  const s = stage.toLowerCase().replace(/\s+/g, ' ');
  const at = opp.salesforce.stageAt ?? opp.salesforce.importedAt ?? null;
  const fresh = Boolean(at) && now - Date.parse(at) < 24 * 3_600_000;
  if (/lost|cancel|disqualif/.test(s)) return { stage, state: 'negative', at, fresh };
  const i = SF_STAGE_ORDER.indexOf(s);
  if (i < 0) return null;
  return { stage, state: i < TECH_VALIDATION ? 'early' : i === TECH_VALIDATION ? 'ok' : 'advancing', at, fresh: Boolean(at) && now - Date.parse(at) < 24 * 3_600_000 };
}

export function meddicOf(sf, now = Date.now()) {
  const fields = MEDDIC.map(([k, label]) => ({ key: k, label, value: sf?.[k] ?? (k === 'demos' ? false : ''), ...(sf?.meddicAt ? meddicCheck(k, sf[k], sf) : { ok: false, why: 'Not read from Salesforce yet' }) }));
  if (!sf?.meddicAt) return { known: false, complete: false, fields, missing: MEDDIC.map(([, l]) => l), filled: 0, total: MEDDIC.length, at: null, fresh: false };
  const missing = fields.filter((f) => !f.ok).map((f) => f.label);
  return { known: true, complete: missing.length === 0, fields, missing, filled: MEDDIC.length - missing.length, total: MEDDIC.length, at: sf.meddicAt, fresh: now - Date.parse(sf.meddicAt) < 24 * 3_600_000 };
}

/** The newest dated note in "Technical status and next steps" ("8Dec26HG: …"), as YYYY-MM-DD. */
export function techNoteDate(text) {
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  let best = '';
  for (const m of String(text ?? '').matchAll(/(?<!\d)(\d{1,2})\s?([A-Za-z]{3})[a-z]*\s?(\d{2}(?:\d{2})?)(?!\d)/g)) {
    const mm = MON[m[2].toLowerCase()];
    if (!mm) continue;
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = `${y}-${String(mm).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
    if (d > best) best = d;
  }
  return best;
}

/** The codes every opportunity's status line has (SFDC Technical Status Update process); RFP as the opportunity needs. */
export const TECH_MIN = ['DEMO', 'POV', 'APMA', 'CONF', 'FTR', 'AI', 'DA'];
/** Codes the process no longer has: taken off the status line (Kendra's drafted line leaves them out). */
export const TECH_RETIRED = ['INF'];
const TECH_NAMES = { DEMO: 'Demo', POV: 'POV', APMA: 'APMA', CONF: 'CONF', FTR: 'FTR', AI: 'AI', DA: 'DA', RFP: 'RFP' };
const FLAG_STATE = [
  [/^(✅|✔️?|☑️?|🟢)$/u, 'done'],
  [/^(🕐|🕑|🕒|🕓|🕔|🕕|🕖|🕗|🕘|🕙|🕚|🕛|⏳|⌛|🔄|🟡)$/u, 'progress'],
  [/^(❌|✖️?|⛔|🚫|🔴)$/u, 'no'],
  [/^(🔶|🔸|🟠|🟧|⚠️?)$/u, 'concern'],
  [/^(➖|⚪|N\/A)$/u, 'na'],
];
/**
 * The status flags at the top of "Technical status and next steps" ("Demo✅ APMA✅ T&R✅ AI✅ DA✅ POV🕓"), by name in
 * capitals: done, progress, no or na. Null when the field has no flag line (not every team writes one).
 */
/** The tag line came through an export that lost its emoji (Salesforce's .xls writes ✅ as "?"): not to be checked. */
export const techTagsLost = (text) => (String(text ?? '').split(/\n/).find((l) => l.trim()) ?? '').match(/[A-Za-z&]\s?\?(?=\s|$)/g)?.length >= 2;
export function techFlagsOf(text) {
  const head = String(text ?? '').split(/\n/).map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' ');
  const flags = {};
  for (const m of head.matchAll(/([A-Za-z][A-Za-z&+/]{0,12})\s?(\p{Extended_Pictographic}\uFE0F?|N\/A)/gu)) {
    const state = FLAG_STATE.find(([re]) => re.test(m[2]))?.[1];
    if (state) flags[m[1].toUpperCase()] = state;
  }
  return Object.keys(flags).length >= 2 ? flags : null;
}

/**
 * "Technical status and next steps" checked: updated at least every 2 weeks while the POV runs (by its newest dated
 * note, "8Dec26HG: …"), and, where the team writes the flag line, its flags against the POV: an APMA flag, a POV flag
 * that says what Kendra knows (in progress while running, done once it ended), and APMA done when Kendra has the APMA.
 */
export function techStatusFlags(sf, { stage = '', hasApma = false, now = Date.now() } = {}) {
  if (!sf || !('techStatus' in sf) || ['cancelled', 'won', 'lost'].includes(stage)) return [];
  const out = [];
  const txt = String(sf.techStatus ?? '');
  const fix = 'Put it right in Technical status and next steps in Salesforce';
  if (stage === 'pov') {
    const at = techNoteDate(txt);
    if (!txt.trim()) out.push({ key: 'tech', level: 'bad', text: 'Technical status and next steps is empty in Salesforce', action: 'Write the status and a dated note in Salesforce (Kendra drafts one: SFDC data → Update in Salesforce)', tab: 'sfdc' });
    else if (!at || now - Date.parse(at) > 14 * 86_400_000) out.push({ key: 'tech', level: 'warn', text: `Technical status and next steps not updated${at ? ` since ${at}` : ''} (expected every 2 weeks)`, action: 'Add the one-line update under the status line (25 Dec 26 – AB …) in Salesforce; Kendra drafts one from the meeting notes (SFDC data → Update in Salesforce)', tab: 'sfdc' });
  }
  if (techTagsLost(txt)) return out;
  const f = techFlagsOf(txt);
  // Demo ✅ written, but Salesforce has no Demo task on the opportunity (read from the report's task rows).
  if ('demoTask' in sf && !sf.demoTask && f?.DEMO === 'done') out.push({ key: 'demo-task', level: 'warn', text: 'Demo ✅ in Technical status, but the opportunity has no Demo task in Salesforce', action: 'Create the Demo task on the opportunity in Salesforce (Subject with Demo, assigned to you, Completed, on the day of the demo)', tab: 'sfdc' });
  if (!f) return out;
  const bad = [];
  // The process: the minimum codes on every opportunity, only its codes, the status line first, a ❌'s reason in the
  // one-line update under it, and 🔶 a concern for the manager (theirs to pick up, not the SE's to-do).
  const lines = txt.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const first = techFlagsOf(lines[0] ?? '') ? lines[0] : '';
  if (!first) bad.push('the status line is not the first line');
  const legacy = ['T&R', 'FUSION'].filter((k) => k in f);
  const has = (k) => k in f || (k === 'FTR' && legacy.length);
  const missing = TECH_MIN.filter((k) => !has(k));
  if (missing.length) bad.push(`missing ${missing.map((k) => TECH_NAMES[k]).join(', ')}`);
  if (legacy.length && !('FTR' in f)) bad.push(`FTR replaces ${legacy.map((k) => (k === 'FUSION' ? 'Fusion' : k)).join(' and ')}`);
  const retired = Object.keys(f).filter((k) => TECH_RETIRED.includes(k));
  if (retired.length) bad.push(`${retired.join(', ')} ${retired.length === 1 ? 'is' : 'are'} retired (take ${retired.length === 1 ? 'it' : 'them'} off the status line)`);
  const other = Object.keys(f).filter((k) => !TECH_MIN.includes(k) && !TECH_RETIRED.includes(k) && !['RFP', 'RFI', 'RFP/RFI', 'T&R', 'FUSION'].includes(k));
  if (other.length) bad.push(`not the process’s codes: ${other.join(', ')} (agree new ones with your manager)`);
  // The reason may be in any note under the status line, not only the newest or the first; a code also by its name.
  const notes = lines.filter((l) => !techFlagsOf(l)).join('\n');
  // Or right behind its own flag: “DA❌ (not in scope)”.
  const beside = (k) => new RegExp(`\\b${k.replace(/[&/]/g, '.')}\\s?(?:❌|✖|⛔|🚫|🔴)\\uFE0F?\\s*[(:–-]\\s*\\p{L}{2,}`, 'iu').test(txt);
  const ALSO = { DA: '|dev(?:eloper)?\\s+assist', DEMO: '|demos|demonstrat\\w+', FTR: '|T&R|fusion', CONF: '|confirm\\w*|confiden\\w*' };
  const noWhy = Object.entries(f).filter(([k, v]) => v === 'no' && !new RegExp(`\\b(?:${k.replace(/[&/]/g, '.')}${ALSO[k] ?? ''})\\b`, 'i').test(notes) && !beside(k)).map(([k]) => TECH_NAMES[k] ?? k);
  if (noWhy.length) bad.push(`❌ on ${noWhy.join(', ')} without the reason: add it in a line under the status line (such as “${noWhy[0]}: not in scope for this customer”)`);
  const concern = Object.entries(f).filter(([, v]) => v === 'concern').map(([k]) => TECH_NAMES[k] ?? k);
  if (concern.length) out.push({ key: 'tech-concern', level: 'warn', manager: true, text: `🔶 on ${concern.join(', ')}: the SE wants to discuss it with their manager`, action: 'Talk it through with the SE; the one-line update in Technical status and next steps says what it is about', tab: 'sfdc' });
  if (sf.demoTask?.done && f.DEMO && f.DEMO !== 'done') bad.push('the Demo task is completed in Salesforce but Demo is not ✅');
  const rfp = f.RFP ?? f['RFP/RFI'] ?? f.RFI;
  if (sf.rfpTask && rfp && rfp !== (sf.rfpTask.done ? 'done' : 'progress')) bad.push(`the RFP / RFI task is ${sf.rfpTask.done ? 'completed' : 'open'} in Salesforce but its flag is not ${sf.rfpTask.done ? '✅' : '🕓'}`);
  const ended = ['completed'].includes(stage);
  if (!f.POV) {
    // already named among the missing codes
  } else if (stage === 'pov' && f.POV === 'done') bad.push('POV ✅ (done) while the POV is running');
  else if (stage === 'pov' && !['progress', 'concern'].includes(f.POV)) bad.push('the POV flag is not 🕓 (in progress) while the POV is running');
  else if (ended && f.POV === 'progress') bad.push('POV 🕓 (in progress) though the POV is completed');
  // Demo is done only by a completed Demo task the SE created in Salesforce, never by Solution Demos (MEDDIC report).
  if (sf.demoTask && f.DEMO && f.DEMO !== 'done') bad.push('a Demo task is in Salesforce but Demo is not ✅');
  if (f.APMA === 'done' && !hasApma) bad.push('APMA ✅ but no APMA in Kendra (POV plan & APMA)');
  else if (f.APMA && f.APMA !== 'done' && hasApma) bad.push('Kendra has the APMA but its flag is not ✅');
  if (bad.length) out.push({ key: 'tech-flags', level: 'warn', text: `Technical status flags: ${bad.join('; ')}`, action: fix, tab: 'sfdc', noWhy });
  return out;
}

/** A trial Salesforce has as running ("In Process", "In Progress", "Started", "Active"). */
export const trialRunning = (status) => /^(in\s*process|in\s*progress|started|active|running)/i.test(String(status ?? '').trim());

/** What a POV's Salesforce data says needs attention (POV report and MEDDIC report). */
export function sfFlagsOf(sf, { running = false, ownerName = '', now = Date.now(), tenant = null, stage = null, hasApma = false } = {}) {
  if (!sf) return [];
  const out = [...taskTenantFlags(sf, tenant, { running, now })];
  const has = (k) => k in sf;
  const num = (k) => (Number.isFinite(sf[k]) ? sf[k] : 0);
  if (has('primarySolution') || has('secondarySolution')) {
    const empty = [['primarySolution', 'Primary Solution'], ['secondarySolution', 'Secondary Solution']].filter(([k]) => !String(sf[k] ?? '').trim()).map(([, l]) => l);
    if (empty.length) out.push({ key: 'solutions', level: 'bad', text: `${empty.join(' and ')} empty on the POV task in Salesforce` });
  }
  if (has('acvNew') || has('acvRenewal')) {
    if (num('acvNew') === 0 && num('acvUpsell') === 0 && num('acvRenewal') > 0) out.push({ key: 'nomoney', level: 'bad', text: 'Renewal with no new money: the POV brings no new ACV' });
    const type = String(sf.type ?? '').trim();
    if (!type && num('acvNew') === 0 && num('acvUpsell') > 0) out.push({ key: 'type', level: 'warn', text: 'Opportunity Type is empty (new business) but there is no new-business ACV' });
    else if (/renewal|upsell|existing/i.test(type) && num('acvNew') > 0 && num('acvUpsell') === 0) out.push({ key: 'type', level: 'warn', text: `Opportunity Type is ${type} but the ACV is new business` });
  }
  out.push(...techStatusFlags(sf, { stage: stage ?? (running ? 'pov' : ''), hasApma, now }));
  // The POV report as a manager reads it: each of its fields left empty for this POV (the report has the column).
  const REPORT = [['startDate', 'Start Date'], ['endDate', 'End Date'], ['closeQuarter', 'Closed Quarter'], ['taskStatus', 'Status']];
  if (stage === 'completed') REPORT.push(['successMet', 'Success Criteria Met']);
  const emptyInReport = REPORT.filter(([k]) => has(k) && !String(sf[k] ?? '').trim()).map(([, l]) => l);
  // One item per Salesforce record: what is filled on the opportunity, and what on the POV task.
  const oppGaps = emptyInReport.filter((l) => SF_WHERE_FIELD[l] === 'opportunity');
  const taskGaps = emptyInReport.filter((l) => SF_WHERE_FIELD[l] !== 'opportunity');
  // Where each empty field was read: the file and the read that last had its column for this opportunity.
  const keyOf = Object.fromEntries(REPORT.map(([k, l]) => [l, k]));
  const sourceOf = (labels) => {
    const by = new Map();
    for (const l of labels) {
      const f = sf.from?.[keyOf[l]];
      const at = f?.at ? `${new Date(f.at).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '';
      const where = f?.file ? `“${f.file}”${at ? `, read ${at}` : ''}` : '';
      if (where) by.set(where, [...(by.get(where) ?? []), l]);
    }
    if (!by.size) return '';
    return by.size === 1 ? ` (column empty in ${[...by.keys()][0]})` : ` (${[...by].map(([w, ls]) => `${ls.join(', ')}: column empty in ${w}`).join('; ')})`;
  };
  if (oppGaps.length && !['won', 'lost', 'cancelled'].includes(stage)) out.push({ key: 'report-gaps-opp', where: 'opportunity', level: 'bad', text: `Empty in the Salesforce POV report: ${oppGaps.join(', ')}${sourceOf(oppGaps)}`, action: 'Fill them on the opportunity in Salesforce: the POV report your manager reads shows them', tab: 'sfdc' });
  if (taskGaps.length && !['won', 'lost', 'cancelled'].includes(stage)) out.push({ key: 'report-gaps', level: 'bad', text: `Empty in the Salesforce POV report: ${taskGaps.join(', ')}${sourceOf(taskGaps)}`, action: 'Fill them on the POC task (or the opportunity) in Salesforce: the POV report your manager reads shows them empty' });
  // The toolchain on the POV task: each field empty in Salesforce, its “Other …” field too, is missing there.
  const TOOLS = [['scm', 'Source Repository'], ['ide', 'IDE'], ['bugTracking', 'Bug tracking'], ['build', 'Build management'], ['languages', 'Development languages']];
  const noTools = TOOLS.filter(([k]) => has(k) && !sfToolOf(sf, k).text).map(([, l]) => l);
  if (noTools.length) out.push({ key: 'tools', level: 'warn', text: `Empty in Salesforce (POV task toolchain): ${noTools.join(', ')}` });
  if (sf.se && ownerName && looseName(sf.se) !== looseName(ownerName)) out.push({ key: 'se', level: 'bad', text: `The POV task is assigned to ${sf.se} in Salesforce, but nobody in Kendra has exactly that name, so the POV stays with ${ownerName}: add ${sf.se} in Settings → People, or correct the name` });
  if (running && /^(completed|closed|done)/i.test(String(sf.taskStatus ?? ''))) out.push({ key: 'status', level: 'warn', text: `The POV task is ${sf.taskStatus} in Salesforce while the POV is running here` });
  const md = meddicOf(sf, now);
  if (md.known && !md.complete) out.push({ key: 'meddic', level: 'bad', text: `MEDDIC not acceptable: ${md.missing.length} of ${md.total} fields (${md.missing.join(', ')})` });
  for (const f of out) f.where ??= SF_WHERE_FLAG[f.key] ?? 'other';
  return out;
}

/**
 * Where in Salesforce each thing is put right: on the opportunity, on the POV (POC) task, or elsewhere (Kendra, the
 * manager). The SFDC data tab groups them that way, one list per record.
 */
export const SF_WHERE_FIELD = {
  'Start Date': 'task', 'End Date': 'task', Status: 'task', 'Success Criteria Met': 'task', 'Primary Solution': 'task', 'Secondary Solution': 'task',
  'Source Repository': 'task', IDE: 'task', 'Bug tracking': 'task', Dashboard: 'task', 'Build management': 'task', 'Development languages': 'task',
  'Closed Quarter': 'opportunity', 'Technical status and next steps': 'opportunity',
};
const SF_WHERE_FLAG = {
  tech: 'opportunity', 'tech-flags': 'opportunity', 'demo-task': 'opportunity', type: 'opportunity', meddic: 'opportunity',
  solutions: 'task', tools: 'task', status: 'task', 'report-gaps': 'task', 'task-before-tenant': 'task', 'task-not-started': 'task', se: 'task',
  'tech-concern': 'other', nomoney: 'other',
};
export const sfWhereOfField = (field) => SF_WHERE_FIELD[field] ?? (/^(source repository|ide|bug tracking|dashboard|build management)$/i.test(field) ? 'task' : 'other');
/**
 * The POV task in Salesforce against the POV's tenant (its licence, as the tenant's key shows it):
 *   - the task may not start before the tenant's licence starts, nor end after it ends (the tenant would stop
 *     during the POV): one of the two is wrong and must be put right;
 *   - a task Not Started while the tenant is enabled is a serious problem: the customer has a working tenant and
 *     the POV is not on record as started.
 * @param {{ start?: string, end?: string, answering?: boolean }|null} tenant
 */
export function taskTenantFlags(sf, tenant, { now = Date.now() } = {}) {
  if (!sf) return [];
  const out = [];
  const status = String(sf.taskStatus ?? '').trim();
  const day = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d ?? '') ? d : '');
  const ts = day(sf.startDate);
  const te = day(sf.endDate);
  const ls = day(tenant?.start);
  const le = day(tenant?.end);
  if (ts && ls && ts < ls) out.push({ key: 'task-before-tenant', level: 'bad', text: `The POV task starts on ${ts}, before the tenant’s licence (from ${ls})`, action: 'Correct the POV task’s start date in Salesforce, or have the tenant’s licence start earlier' });
  // A licence ending before the POV task does is fine: the closure call can be held after the tenant is disabled.
  const live = tenant?.answering && (!le || le >= new Date(now).toISOString().slice(0, 10));
  if (/^not\s*started/i.test(status) && live) out.push({ key: 'task-not-started', level: 'bad', text: 'Urgent: the tenant is enabled but the POV task is Not Started in Salesforce', action: 'Set the POV task to In Progress in Salesforce with its real start date, or have the tenant disabled until the POV starts' });
  return out;
}
const looseName = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '');
export const SF_LABELS = { stage: 'Stage', amount: 'Amount', closeDate: 'Close date', probability: 'Probability', forecast: 'Forecast', nextStep: 'Next step', owner: 'Owner', ownerEmail: 'Owner’s email', type: 'Type', lastActivity: 'Last activity', taskStatus: 'POV task status', taskComments: 'POV task comments', se: 'SE', closeQuarter: 'Closed quarter', startDate: 'POV start', endDate: 'POV end', primarySolution: 'Primary solution', secondarySolution: 'Secondary solution', acvNew: 'ACV new business', acvUpsell: 'ACV upsell', acvRenewal: 'ACV renewal', techStatus: 'Technical status', painPoints: 'Customer pain points', compelling: 'Compelling event', painMetrics: 'Pain metrics', priorities: 'Strategic priorities', champion: 'Potential champion', useCases: 'Technical use cases', demos: 'Solution demos', ciso: 'CISO', dtChampion: 'D&T champion', economicBuyer: 'Economic buyer', otherScm: 'Other source repository', otherIde: 'Other IDE', otherBugTracking: 'Other bug tracking', otherBuild: 'Other build management', otherLanguages: 'Other development languages' };
/** Salesforce's own limit for a long text: nothing written there is cut short here. */
const LONG_MAX = 32_768;
const LONG = new Set(['techStatus', 'taskComments', 'painPoints', 'priorities', 'painMetrics', 'useCases', 'nextStep']);

const MAX_ROWS = 20_000;

/** The Salesforce record ID in an opportunity's link, if there is one (006…). */
export function opportunityIdOf(url) {
  const m = /(?:^|[/=])(006[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?)(?=$|[/?&#])/.exec(String(url ?? ''));
  return m ? m[1] : '';
}
/** The three letters Salesforce adds to a 15-character id (its case, in code): an 18-character id must end in them. */
export function sfChecksum(id15) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
  let out = '';
  for (let i = 0; i < 3; i++) {
    let n = 0;
    for (let j = 0; j < 5; j++) if (/[A-Z]/.test(id15[i * 5 + j])) n |= 1 << j;
    out += A[n];
  }
  return out;
}
/** An id as an 18-character one: what a report's Opp ID column holds and is filtered by (15 characters find nothing there). */
export const id18 = (id) => (/^[A-Za-z0-9]{15}$/.test(id ?? '') ? id + sfChecksum(id) : (id ?? ''));
/**
 * A Salesforce opportunity link, as the FTR command center takes it: https on Salesforce (salesforce.com, force.com),
 * with the opportunity's id (006…) in it, whole. '' for none; throws with what to do otherwise.
 */
/**
 * The SFDC task link of a POV: https on Salesforce (salesforce.com, force.com), to a record. '' for none; throws with
 * what to do otherwise.
 */
export function checkTaskUrl(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  let url;
  try {
    url = new URL(v);
  } catch {
    throw fail(400, 'That is not a link: open the POV task in Salesforce and copy its address from the address bar.');
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || !['salesforce.com', 'force.com'].some((h) => host === h || host.endsWith(`.${h}`))) throw fail(400, 'Give the https link of the POV task in Salesforce (salesforce.com or force.com).');
  if (!/[A-Za-z0-9]{15}/.test(url.pathname + url.search)) throw fail(400, 'That link does not open a record: open the POV task itself in Salesforce and copy its link.');
  url.hash = '';
  return url.toString().slice(0, 600);
}

export function checkOpportunityUrl(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  let url;
  try {
    url = new URL(v);
  } catch {
    throw fail(400, 'That is not a link: copy the opportunity’s address from the address bar in Salesforce.');
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || !['salesforce.com', 'force.com'].some((h) => host === h || host.endsWith(`.${h}`))) throw fail(400, 'Give the https link of the opportunity in Salesforce (salesforce.com or force.com).');
  const parts = url.pathname.split('/').filter(Boolean);
  const object = parts.includes('r') ? (parts[parts.indexOf('r') + 1] ?? '').toLowerCase() : '';
  const id = parts.find((p) => /^006[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?$/.test(p)) ?? '';
  if (!id.startsWith('006') || (object && object !== 'opportunity')) throw fail(400, 'That link is not to an opportunity: open the opportunity (its id starts 006) in Salesforce and copy its link from the address bar.');
  if (id.length === 18 && sfChecksum(id.slice(0, 15)) !== id.slice(15)) throw fail(400, `The opportunity id in that link (${id}) is not a whole Salesforce id: copy the link again from the address bar.`);
  url.hash = '';
  return url.toString().slice(0, 600);
}
export const sameId = (a, b) => Boolean(a && b) && a.slice(0, 15) === b.slice(0, 15);

// ——— Reading a report ———

/** Rows (arrays of strings) from a file: .xlsx, .csv, or an HTML page or email with a table. */
export async function readTable(buf, { name = '', type = '' } = {}) {
  const lower = `${name} ${type}`.toLowerCase();
  if (buf.subarray(0, 2).toString('latin1') === 'PK' || /\.xlsx\b|spreadsheetml/.test(lower)) return readXlsx(buf);
  const s = decodeText(buf);
  if (/<table[\s>]/i.test(s) || /\.html?\b|text\/html/.test(lower)) return readHtmlTable(s);
  return readCsv(s);
}

function decodeText(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le');
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString('utf8');
  return buf.toString('utf8');
}

export function readCsv(s) {
  const first = s.split(/\r?\n/, 1)[0] ?? '';
  const sep = [',', ';', '\t'].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (rows.length > MAX_ROWS) break;
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const entities = (s) => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => (Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : m)).replace(/&amp;/g, '&');

/** The table with the most rows in an HTML page (a report subscription email's body). */
export function readHtmlTable(html) {
  const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)].map((m) => m[0]);
  let best = [];
  for (const t of tables) {
    const rows = [...t.matchAll(/<tr[\s\S]*?<\/tr>/gi)]
      .map((r) => [...r[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => entities(c[1].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()))
      .filter((r) => r.some(Boolean));
    if (rows.length > best.length) best = rows;
  }
  return best.slice(0, MAX_ROWS);
}

/** The first sheet of an .xlsx file. */
export async function readXlsx(buf) {
  const zip = await JSZip.loadAsync(buf);
  const shared = [];
  const ss = await zip.file('xl/sharedStrings.xml')?.async('string');
  if (ss) for (const si of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(entities([...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const sheetName = Object.keys(zip.files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f)).sort()[0];
  if (!sheetName) throw Object.assign(new Error('No sheet found in the workbook.'), { status: 400 });
  const xml = await zip.file(sheetName).async('string');
  const rows = [];
  for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1];
      const col = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : row.length;
      const t = /t="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1];
      const inline = /<is>([\s\S]*?)<\/is>/.exec(c[2] ?? '')?.[1];
      let value = '';
      if (t === 's') value = shared[Number(v)] ?? '';
      else if (t === 'inlineStr') value = entities([...(inline ?? '').matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''));
      else value = v === undefined ? '' : entities(v);
      while (row.length < col) row.push('');
      row[col] = value;
    }
    if (row.some((x) => String(x).trim())) rows.push(row);
    if (rows.length > MAX_ROWS) break;
  }
  return rows;
}

// ——— From rows to records ———

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9%()]+/g, ' ').trim();

// ——— Columns nobody told Kendra about: a known field under another name, or a new field ———
/** A name's words, whatever their order, plural or the object in front: "Bug Tracking (Other)" is "Other Bug Tracking". */
const wordsOf = (h) => [...new Set(String(h ?? '').replace(/__c$/i, '').split(':').pop().toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim().split(' ').map((w) => (w.length > 3 ? w.replace(/ies$/, 'y').replace(/(?<!s)s$/, '') : w)).filter((w) => w && !['the', 'of', 'field', 'and'].includes(w)))].sort().join(' ');
/** Never guessed: what a POV is matched by, and money (only what Salesforce converts to US dollars is taken). */
const EXACT = new Set(['id', 'name', 'account', 'amount', 'acv', 'acvNew', 'acvUpsell', 'acvRenewal', 'closeDate', 'startDate', 'endDate', 'taskId']);
/** Known fields whose column was renamed: the same words (two or more) in another order or form. */
function sameWords(heads, cols) {
  const taken = new Set(Object.values(cols));
  for (const [key, list] of Object.entries(SF_FIELDS)) {
    if (cols[key] !== undefined || EXACT.has(key)) continue;
    const want = new Set(list.map(wordsOf).filter((w) => w.includes(' ')));
    const at = heads.findIndex((h, i) => !taken.has(i) && want.has(wordsOf(h)));
    if (at >= 0) {
      cols[key] = at;
      taken.add(at);
    }
  }
}
const KNOWN_NAMES = new Set(Object.values(SF_FIELDS).flat().map(norm));
const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));
const notUsd = (v) => /^\s*[€£¥₹]\s*-?[\d.,]+\s*$|^\s*-?[\d.,]+\s*[€£¥₹]\s*$/.test(v) || (/^\s*([A-Z]{3})\s*-?[\d.,]+\s*$/.test(v) && !/^\s*USD/.test(v) && CURRENCIES.has(v.trim().slice(0, 3)));
/** The columns that are new to Kendra: [{ i, label, date, dayFirst }]. Left out: IDs, a second column of a field it has, and
 *  money in the deal's own currency (every amount in Kendra is in US dollars). */
function newColumns(rows, header, cols) {
  const taken = new Set(Object.values(cols));
  const body = rows.slice(header + 1);
  const seen = new Set();
  return rows[header].flatMap((h, i) => {
    const label = String(h ?? '').replace(/\s+/g, ' ').replace(/__c$/i, '').trim().slice(0, 80);
    const k = norm(label);
    if (!k || taken.has(i) || seen.has(k) || KNOWN_NAMES.has(k) || (/^(opportunity|account|activity|task|trial)\b.*:/i.test(label) && KNOWN_NAMES.has(norm(label.split(':').pop()))) || ['__proto__', 'constructor', 'prototype'].includes(label)) return [];
    seen.add(k);
    const vals = body.map((r) => String(r[i] ?? '').trim()).filter(Boolean);
    if (vals.length && vals.every((v) => /^(?=.*\d)[A-Za-z0-9]{15}(?:[A-Za-z0-9]{3})?$/.test(v))) return [];
    // Its currency in a column of its own (“Expected Revenue Currency”).
    const cur = rows[header].findIndex((x) => norm(x) === `${k} currency`);
    if (cur >= 0 && body.some((r) => /^[A-Z]{3}$/.test(String(r[cur] ?? '').trim()) && String(r[cur]).trim() !== 'USD')) return [];
    if (vals.some(notUsd) || (/currency$/i.test(label) && vals.every((v) => /^[A-Z]{3}$/.test(v)))) return [];
    const date = vals.length > 0 && vals.every((v) => DMY.test(v) || /^\d{4}-\d{2}-\d{2}/.test(v));
    return [{ i, label, date, dayFirst: date && dayFirstOf(vals) }];
  }).slice(0, 40);
}

/** The header row (the first with an opportunity column in the first 15 rows) and which column holds what. */
export function mapColumns(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i += 1) {
    const heads = rows[i].map(norm);
    // A header with its object in front ("Trial: Trial Status", "Opportunity: Stage") is also read by its last part,
    // after the exact names ("Opportunity Owner: Full Name" stays what it is).
    const tails = rows[i].map((h) => (String(h ?? '').includes(':') ? norm(String(h).split(':').pop()) : null));
    const cols = {};
    for (const [key, names] of Object.entries(SF_FIELDS)) {
      const want = names.map(norm);
      // The most exact name first ("Opportunity ID" before a bare "ID"), whatever the column order.
      let idx = -1;
      for (const w of want) if ((idx = heads.indexOf(w)) >= 0) break;
      if (idx < 0) idx = tails.findIndex((h, j) => h && want.includes(h) && !Object.values(cols).includes(j));
      if (idx >= 0) cols[key] = idx;
    }
    if (cols.id !== undefined || cols.name !== undefined) {
      sameWords(rows[i], cols);
      return { header: i, cols, extra: newColumns(rows, i, cols) };
    }
  }
  return null;
}

/** An Excel date serial (days since 1899-12-30) or a written date, as YYYY-MM-DD. */
const DMY = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
/** Whether a column writes the day first (any of its dates starts with a number above 12): decided per column, so
 *  05/03/2026 is read the same way as the 25/03/2026 under it. Month first otherwise (Salesforce's US format). */
export const dayFirstOf = (values) => values.some((v) => Number(DMY.exec(String(v ?? '').trim())?.[1]) > 12);
function isoDate(v, dayFirst = false) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Number(s) * 86_400_000).toISOString().slice(0, 10);
  const dmy = DMY.exec(s);
  if (dmy) {
    const [a, b, y] = [Number(dmy[1]), Number(dmy[2]), dmy[3]];
    const [mm, dd] = a > 12 || (dayFirst && b <= 12) ? [b, a] : [a, b];
    return `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  }
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : s.slice(0, 20);
}

/** A written number: 94041.68, 94,041.68, 94.041,68, 1.234.567, 1,2E7. */
export function numberOf(raw) {
  let t = String(raw ?? '').replace(/[^0-9.,eE+-]/g, '');
  if (!/\d/.test(t)) return NaN;
  const sci = /[eE][+-]?\d+$/.exec(t)?.[0] ?? '';
  t = t.slice(0, t.length - sci.length).replace(/[eE+]/g, '');
  const lastDot = t.lastIndexOf('.');
  const lastComma = t.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) t = lastComma > lastDot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (lastComma >= 0) t = /,\d{3}$/.test(t) && !/,\d{1,2}$/.test(t) ? t.replace(/,/g, '') : t.replace(/,(?=.*,)/g, '').replace(',', '.');
  else if ((t.match(/\./g) ?? []).length > 1) t = t.replace(/\./g, '');
  return Number(t + sci.replace(/^([eE])\+?/, '$1'));
}
function amountOf(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  // A cell with both ("EUR 100,000 (USD 108,000)"): the US dollar figure.
  const usd = /\(\s*(?:USD|US\$|\$)\s*([0-9.,eE+-]+)\s*\)/.exec(s);
  if (usd && Number.isFinite(numberOf(usd[1]))) return { value: numberOf(usd[1]), currency: 'USD' };
  const currency = /^[A-Z]{3}\b/.exec(s)?.[0] ?? (s.includes('€') ? 'EUR' : s.includes('£') ? 'GBP' : s.includes('$') ? 'USD' : '');
  const n = numberOf(s.replace(/^[A-Z]{3}\b/, ''));
  return Number.isFinite(n) ? { value: n, currency } : null;
}
/** An ACV (converted) cell: US dollars only. A figure marked in another currency is not an ACV Kendra takes. */
const usdOf = (v) => {
  const a = amountOf(v);
  return a && (!a.currency || a.currency === 'USD') ? a.value : 0;
};

export function recordsOf(rows) {
  const m = mapColumns(rows);
  if (!m) throw Object.assign(new Error('This does not look like an opportunities report: no Opportunity ID or Opportunity Name column in the first rows.'), { status: 400 });
  const out = [];
  const dayFirst = Object.fromEntries(['closeDate', 'lastActivity', 'startDate', 'endDate', 'createdDate'].map((k) => [k, m.cols[k] !== undefined && dayFirstOf(rows.slice(m.header + 1).map((r) => r[m.cols[k]]))]));
  for (const r of rows.slice(m.header + 1)) {
    const get = (k) => (m.cols[k] === undefined ? '' : String(r[m.cols[k]] ?? '').replace(/_x000D_/g, '').replace(/\r/g, '').trim().slice(0, LONG.has(k) ? LONG_MAX : 4000));
    const rawId = get('id');
    const rec = { id: rawId.replace(/[^A-Za-z0-9]/g, ''), name: get('name'), account: get('account') };
    // Salesforce's own footer under an export ("Copyright…", "Generated By…", the report's name): text in the ID
    // column that is no Salesforce ID, and nothing else on the row.
    if (rec.id && !/^[A-Za-z0-9]{15}(?:[A-Za-z0-9]{3})?$/.test(rawId) && !rec.name && !rec.account) continue;
    if (!rec.id && !rec.name) continue;
    if (/^(total|subtotal|grand total|count)\b/i.test(rec.name || rec.id)) continue;
    // A column the report has is kept even when empty: an emptied field in Salesforce empties it here.
    for (const k of TEXT_KEYS) if (m.cols[k] !== undefined) rec[k] = get(k);
    // A date column the report has but left empty is kept empty: the POV report shows it empty, and Kendra says so.
    for (const k of ['closeDate', 'lastActivity', 'startDate', 'endDate', 'createdDate']) if (get(k)) rec[k] = isoDate(get(k), dayFirst[k]);
    else if (m.cols[k] !== undefined && ['startDate', 'endDate'].includes(k)) rec[k] = '';
    if (get('amount')) rec.amount = amountOf(get('amount'));
    if (m.cols.acv !== undefined) rec.acv = usdOf(get('acv'));
    for (const k of ['acvNew', 'acvUpsell', 'acvRenewal']) if (m.cols[k] !== undefined) rec[k] = usdOf(get(k));
    if (m.cols.demos !== undefined) rec.demos = /^(1|true|yes|checked|x|✓|✔)$/i.test(get('demos'));
    if (get('closeQuarter')) rec.closeQuarter = quarterOf(get('closeQuarter'));
    else if (m.cols.closeQuarter !== undefined) rec.closeQuarter = '';
    // The POV task's own ID (an "Activity ID" column): kept only when it is a Salesforce task ID.
    // Or out of its "Classic URL" (https://<org>.my.salesforce.com/00T…, sometimes wrapped in a link).
    const taskId = /(?:^|[^A-Za-z0-9])(00T[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?)(?![A-Za-z0-9])/.exec(get('taskId'))?.[1];
    if (taskId) rec.taskId = taskId;
    // What the report has and Kendra has no field for: kept by its own name, as Salesforce says it.
    rec.extra = Object.fromEntries(m.extra.map(({ i, label, date, dayFirst: d }) => {
      const v = String(r[i] ?? '').replace(/_x000D_/g, '').replace(/\r/g, '').trim().slice(0, LONG_MAX);
      return [label, { v: /^[-–—]$/.test(v) ? '' : date && v ? isoDate(v, d) : v }];
    }));
    if (get('probability')) rec.probability = Number(get('probability').replace(/[^0-9.]/g, '')) || 0;
    out.push(rec);
  }
  return { records: onePerOpportunity(out), columns: Object.keys(m.cols), extra: m.extra.map((x) => x.label) };
}

/** "2026/Q4", "Q4-2026" or "2026-Q4" as "2026-Q4". */
function quarterOf(v) {
  const s = String(v ?? '');
  const a = /(\d{4})\D*Q([1-4])/i.exec(s);
  if (a) return `${a[1]}-Q${a[2]}`;
  const b = /Q([1-4])\D*(\d{4})/i.exec(s);
  return b ? `${b[2]}-Q${b[1]}` : '';
}

/** What an activity task is, by its subject: the POV / POC task, a demo, an RFP / RFI, or something else. */
export const taskKindOf = (subject) => {
  const t = String(subject ?? '');
  if (/\bpo[cv]s?\b|proof\s+of/i.test(t)) return 'poc';
  if (/\bdemo/i.test(t)) return 'demo';
  if (/\brf[ipq]\b|\brfp\s*\/\s*rfi\b/i.test(t)) return 'rfp';
  return 'other';
};
/** A task Salesforce has as done. */
export const taskDone = (status) => /^(completed?|done|closed)/i.test(String(status ?? '').trim());
const TASK_FIELDS = ['subject', 'taskId', 'taskStatus', 'taskComments', 'startDate', 'endDate'];

/**
 * The POV report has one row per activity task, so an opportunity can come several times: its POV / POC task (subject
 * with POC or POV, the latest started) gives the task and the POV dates; its Demo and RFP / RFI tasks are kept as
 * demoTask and rfpTask (the latest, done or not). An opportunity with no POC task has no task fields at all: a demo's
 * dates are never taken for the POV's.
 */
function onePerOpportunity(records) {
  const groups = new Map();
  const out = [];
  for (const r of records) {
    const key = r.id || `name:${r.name}|${r.account}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      out.push(key);
    }
    groups.get(key).push(r);
  }
  const anySubject = records.some((r) => 'subject' in r);
  // A file with no Demo (or RFP) task row at all is likely filtered to POC tasks: it says nothing about demos, so the
  // Demo task is left as last known instead of read as missing.
  const anyDemo = records.some((r) => taskKindOf(r.subject) === 'demo');
  const anyRfp = records.some((r) => taskKindOf(r.subject) === 'rfp');
  // A new column that differs between the tasks of one opportunity is the task's, not the opportunity's.
  const ofTask = new Set();
  for (const rows of groups.values()) for (const [l, x] of Object.entries(rows[0].extra ?? {})) if (rows.some((r) => r.extra?.[l]?.v !== x.v)) ofTask.add(l);
  if (ofTask.size) for (const r of records) r.extra = Object.fromEntries(Object.entries(r.extra ?? {}).map(([l, x]) => [l, ofTask.has(l) ? { ...x, task: true } : x]));
  const latest = (rows) => rows.slice().sort((a, b) => String(b.startDate ?? '').localeCompare(String(a.startDate ?? '')))[0];
  // As with the POC task: a cancelled one never speaks for the opportunity while another is not.
  const live = (rows) => latest(rows.filter((r) => !/^\s*cancel/i.test(String(r.taskStatus ?? '')))) ?? latest(rows);
  const brief = (r) => (r ? { subject: r.subject ?? '', status: r.taskStatus ?? '', done: taskDone(r.taskStatus), id: r.taskId ?? '', start: r.startDate ?? '', end: r.endDate ?? '' } : null);
  return out.map((key) => {
    const rows = groups.get(key);
    // Without a Subject column (an older report), the rows are taken as they come, as before.
    if (!anySubject) return rows.length === 1 ? rows[0] : { ...latest(rows), povTasks: rows.length };
    const of = (k) => rows.filter((r) => taskKindOf(r.subject) === k);
    const poc = of('poc');
    // A cancelled POC task never speaks for the POV while another one is not cancelled.
    const kept = poc.filter((r) => !/^\s*cancel/i.test(String(r.taskStatus ?? '')));
    const rec = { ...(poc.length ? latest(kept.length ? kept : poc) : rows[0]) };
    if (!poc.length) {
      for (const k of TASK_FIELDS) delete rec[k];
      if (rec.extra) rec.extra = Object.fromEntries(Object.entries(rec.extra).filter(([, x]) => !x.task));
    }
    rec.povTasks = poc.length;
    if (anyDemo) rec.demoTask = brief(live(of('demo')));
    if (anyRfp) rec.rfpTask = brief(live(of('rfp')));
    return rec;
  });
}

/** A partner POV: someone wrote "partner" in the POC task's subject in Salesforce. */
export const isPartnerPov = (sf) => /partner/i.test(String(sf?.subject ?? ''));

/** The POV task's page in Salesforce (Lightning), on the org of the POV's opportunity link. */
export function taskUrlOf(salesforceUrl, taskId) {
  if (!taskId) return null;
  try {
    const h = new URL(salesforceUrl).hostname.toLowerCase();
    const org = /^([a-z0-9-]+)(?:\.[a-z0-9-]+)*?\.(?:my\.salesforce\.com|lightning\.force\.com)$/.exec(h)?.[1];
    return org ? `https://${org}.lightning.force.com/lightning/r/Task/${taskId}/view` : null;
  } catch {
    return null;
  }
}

/** Which POV each record belongs to: by ID first, else by opportunity name with the customer. */
export function matchRecords(records, opps) {
  const byId = opps.map((o) => ({ o, id: opportunityIdOf(o.salesforceUrl) }));
  const loose = (s) => norm(s).replace(/\b(inc|ltd|llc|plc|gmbh|ag|sa|corp|corporation|limited|the)\b/g, '').replace(/\s+/g, ' ').trim();
  const matched = [];
  const unmatched = [];
  for (const rec of records) {
    // Every POV on that opportunity (a POV and its second phase can share one): each gets the row.
    const all = rec.id ? byId.filter((x) => sameId(x.id, rec.id)).map((x) => x.o) : [];
    for (const o of all.slice(1)) matched.push({ opp: o, rec, how: 'id' });
    let hit = all[0] ?? null;
    let how = hit ? 'id' : '';
    if (!hit && rec.name && !rec.id) {
      // A report without the ID column (the MEDDIC report): by the opportunity name an earlier report brought in, or the POV's own.
      const c = opps.filter((o) => [o.salesforce?.name, o.name].some((n) => n && loose(n) === loose(rec.name)) && (!rec.account || [o.salesforce?.account, o.customer].some((a) => a && loose(a) === loose(rec.account))));
      if (c.length === 1) [hit, how] = [c[0], 'name'];
    } else if (!hit && rec.name) {
      const c = opps.filter((o) => !opportunityIdOf(o.salesforceUrl) && loose(o.name) === loose(rec.name) && (!rec.account || loose(o.customer) === loose(rec.account)));
      if (c.length === 1) [hit, how] = [c[0], 'name'];
    }
    if (hit) matched.push({ opp: hit, rec, how });
    else unmatched.push(rec);
  }
  return { matched, unmatched };
}

/**
 * The new fields after a read: this report's own as it has them now (a column taken out of it goes), the other reports'
 * as they were. The same column in two reports: an empty cell in one never wipes what the other brought in.
 */
export function mergeExtra(before, now, kind) {
  if (!now) return before ?? {};
  const out = Object.fromEntries(Object.entries(before ?? {}).filter(([, x]) => x.kind !== kind));
  for (const [l, x] of Object.entries(now)) if (x.v || !out[l]?.v) out[l] = { ...x, kind };
  return out;
}
/** What changed in the new fields, in the words of the history. A field seen for the first time is no change. */
export const extraChanges = (before, after) => Object.entries(after ?? {}).filter(([l, x]) => before?.[l] && before[l].v !== x.v).map(([l, x]) => (Math.max(x.v.length, before[l].v.length) > 80 ? `${l} ${x.v ? (before[l].v ? 'updated' : 'filled in') : 'emptied'}` : `${l}: ${before[l].v || '—'} → ${x.v || '—'}`));

/** What changed since the last import, for the history ("Stage: Proposal → Negotiation"). */
export function changesOf(before, after) {
  if (!before) return [];
  const show = (k, v) => (['acvNew', 'acvUpsell', 'acvRenewal'].includes(k) ? (Number.isFinite(v) ? `$${Math.round(v).toLocaleString('en')}` : '—') : k === 'amount' ? (v ? `${v.currency ? `${v.currency} ` : ''}${Math.round(v.value).toLocaleString('en')}` : '—') : k === 'demos' ? (v ? 'yes' : 'no') : v === '' || v === undefined || v === null ? '—' : v);
  // Salesforce's Amount (the deal's own currency) is not money Kendra shows: not in the history either.
  return Object.keys(SF_LABELS)
    .filter((k) => k !== 'amount' && k in after && JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null) && !((before[k] ?? '') === '' && after[k] === ''))
    .map((k) => (LONG.has(k) ? `${SF_LABELS[k]} ${after[k] ? (before[k] ? 'updated' : 'filled in') : 'emptied'}` : `${SF_LABELS[k]}: ${show(k, before[k])} → ${show(k, after[k])}`));
}

// ——— Out: Email to Salesforce ———

/** A structured message Salesforce saves as an activity. */
export function logMessage(opp, { kind, title, lines = [], due = '', by = '', link = '' }) {
  const subject = `${opp.customer} — ${kind}: ${title}`.slice(0, 250);
  const body = [
    `${kind}: ${title}`,
    due ? `Due: ${due}` : '',
    ...lines,
    '',
    `Customer: ${opp.customer}${opp.name && opp.name !== opp.customer ? ` · ${opp.name}` : ''}`,
    opp.salesforceUrl ? `Salesforce: ${opp.salesforceUrl}` : '',
    by ? `By: ${by}` : '',
    link ? `In Kendra: ${link}` : '',
    '',
    '— Logged from Kendra',
  ].filter((l, i, a) => l !== '' || (a[i - 1] !== '' && i > 0));
  return { subject, body: body.join('\n') };
}
