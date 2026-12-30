/**
 * The weekly emails a manager sends: to each SE what to complete on their POVs (clearly defined success criteria, and
 * Salesforce hygiene: the POC and Demo tasks and what the SE writes; and the manager's notes not answered), to each account manager what to complete on
 * their opportunities (all of MEDDIC, and the opportunity's own fields).
 *
 *   askedOf(opp, …)      what is asked on one POV, each with what is there now and what to put: { se: [], am: [] }
 *   progressOf(…)        what was asked in the emails sent before: still open (asked how often), done since, new
 *   chaseMail(…)         the email: subject, HTML and plain text
 *
 * Pure: the server gives the facts and keeps the log. Kendra never sends these; the manager downloads and sends them.
 */
import { MEDDIC, meddicOf, povStageOf, sfFlagsOf } from './salesforce.js';
import { sfToolOf } from './toolchain.js';
import { isExcluded } from './todo-exclude.js';
import { techStamp } from './sf-updates.js';

const DAY = 86_400_000;
const PLANNED = ['first_call', 'discovery', 'technical', 'on_hold'];
/** The POVs these emails are about, in the order they are listed. */
export const GROUPS = [['pov', 'Running'], ['completed', 'Completed'], ['planned', 'Planned']];
export const groupOf = (stage) => (PLANNED.includes(stage) ? 'planned' : ['pov', 'completed'].includes(stage) ? stage : '');
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '');
export const fmtDay = (d) => (isDay(String(d).slice(0, 10)) ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '');
const cut = (s, n) => { const t = String(s ?? '').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const plural = (n, w) => `${n} ${n === 1 ? w : `${w}s`}`;
const filled = (v) => String(v ?? '').trim();

/** When it is to be done by: Friday when there are 2 days or more to it, else 3 working days on. */
export function dueFrom(today) {
  const wd = (t) => new Date(t).getUTCDay();
  let t = Date.parse(`${today}T12:00:00Z`);
  if (wd(t) >= 1 && wd(t) <= 3) t += (5 - wd(t)) * DAY;
  else for (let n = 0; n < 3; ) {
    t += DAY;
    if (![0, 6].includes(wd(t))) n += 1;
  }
  return new Date(t).toISOString().slice(0, 10);
}

/** Only what is new in a Technical status draft: the status line and the update; what is there already stays under it. */
function newLines(draft, there) {
  const old = new Set(String(there ?? '').split(/\n/).map((l) => l.trim()).filter(Boolean));
  const out = [];
  for (const l of String(draft ?? '').split(/\n/)) {
    if (out.length && old.has(l.trim())) break;
    if (l.trim()) out.push(l.trim());
  }
  return out.slice(0, 4).join('\n');
}

const names = (list, n = 6) => list.slice(0, n).map((c) => `“${cut(c.title, 80)}”`).join(', ') + (list.length > n ? ` and ${list.length - n} more` : '');

/** The success criteria: agreed, each clearly defined, on time, and with a result once the POV is over. */
function criteriaAsks(opp, today) {
  const out = [];
  const add = (key, field, now, put, why, level = 'bad', of = []) => out.push({ key, part: 'criteria', where: 'Kendra', field, now, put, why, level, ...(of.length ? { list: of.map((c) => cut(c.title, 120)) } : {}) });
  const all = (opp.criteria ?? []).filter((c) => c.status !== 'na');
  if (!all.length) {
    if (!isExcluded(opp, 'criteria')) add('crit-none', 'Success criteria', 'None', 'Agree them with the customer and add them: for each, what is tested, the result that passes it, and by when', 'Without agreed criteria nobody can say whether the POV succeeded', PLANNED.includes(opp.stage) ? 'warn' : 'bad');
    return out;
  }
  const vague = all.filter((c) => !filled(c.test));
  if (vague.length && opp.stage !== 'completed') add('crit-vague', 'Not clearly defined', `No test written on ${names(vague)}`, 'Write how each one is tested and the result that passes it', `${vague.length} of ${all.length} criteria cannot be checked as they are written`, 'bad', vague);
  const open = all.filter((c) => ['not_started', 'in_progress'].includes(c.status));
  if (opp.stage === 'completed' && open.length) add('crit-result', 'Without a result', names(open), 'Set each one to Completed successfully (say how it was shown) or Not met (say why)', `The POV is completed with ${plural(open.length, 'criterion').replace('criterions', 'criteria')} still open`, 'bad', open);
  if (opp.stage === 'pov') {
    const late = open.filter((c) => isDay(c.due) && c.due < today);
    if (late.length) add('crit-late', 'Past their date', names(late), 'Complete each one, or agree a new date with the customer', `Planned by ${fmtDay(late.map((c) => c.due).sort()[0])}`, 'bad', late);
    const must = open.filter((c) => c.priority !== 'nice' && !late.includes(c));
    const left = isDay(opp.endDate) ? Math.round((Date.parse(opp.endDate) - Date.parse(today)) / DAY) : null;
    if (must.length && left !== null && left <= 14) add('crit-must', 'Must-haves still open', names(must), 'Plan the sessions that complete them before the POV ends', left < 0 ? `The POV ended on ${fmtDay(opp.endDate)}` : `${plural(left, 'day')} left`, 'bad', must);
  }
  return out;
}

/**
 * What is asked on one POV. `updates`: the values Kendra has ready (sfUpdatesOf); `tips`: MEDDIC drafts
 * (meddicSuggestions); `skip(key)`: a to-do its manager excluded, or marked done and not checked by a read since;
 * Each says how it is to be filled: `how` 'value' (put is the exact value), 'paste' (put is the text for the field; what is in
 * [brackets] is for them to complete) or 'create' (a record, its fields in `list`); else put is what to do.
 * `late`: added to Kendra too late to follow, so its criteria are not asked, its Salesforce fields are.
 */
export function askedOf(opp, { seName = '', today, now = Date.now(), tenant = null, hasApma = false, late = false, asks = [], updates = [], tips = {}, skip = () => false } = {}) {
  const se = late ? [] : criteriaAsks(opp, today);
  // What a manager wrote on the POV and nobody answered yet.
  for (const n of (opp.managerNotes ?? []).filter((x) => !x.done && !x.reply && !skip(`manager-${x.id}`))) {
    const late = isDay(n.due) && n.due < today;
    se.push({ key: `note-${n.id}`, part: 'notes', where: 'Kendra', field: `${n.byName || 'Your manager'}${n.at ? `, ${fmtDay(n.at)}` : ''}`, now: `“${cut(n.text, 600)}”`, put: 'Answer it on the POV in Kendra; what it changes goes into Salesforce', why: n.due ? `Was due ${fmtDay(n.due)}`.replace('Was due', late ? 'Was due' : 'Due') : '', level: late || !n.due ? 'bad' : 'warn' });
  }
  const am = [];
  const sf = opp.salesforce;
  const running = opp.stage === 'pov';
  const over = opp.stage === 'completed';
  const ask = (list, part) => (src, key, where, field, was, put, why = '', level = 'bad', more = {}) => {
    if ([src].flat().some((k) => skip(k)) || list.some((x) => x.key === key)) return;
    list.push({ key, part, where, field, now: filled(was) ? cut(was, 260) : 'Empty', put: cut(put, 1200), why: cut(why, 400), level, ...more });
  };
  const s = ask(se, 'sfdc');
  if (!opp.salesforceUrl) s('sf-link', 'sf-link', 'Kendra', 'Salesforce opportunity link', '', 'Copy the opportunity’s address from Salesforce and add it on the POV (Edit details)', 'Without it nothing on the POV can be checked against Salesforce');
  // Never read, or the deal is closed there: only closing the POV is left to ask.
  if (!sf) return { se, am };
  const closed = /closed|^\s*(won|lost)\b|cancel|disqualif/i.test(sf.stage ?? '');
  if (closed) {
    if (!over) s(['won-lost-open', 'sf-stage-closed'], 'close', 'Kendra', 'POV stage', `Opportunity is ${sf.stage} in Salesforce, the POV is still open`, 'Close the POV with its result, or tell me why it stays open');
    return { se, am };
  }

  // ——— SE: the POC task ———
  const flags = Object.fromEntries(sfFlagsOf(sf, { running, ownerName: seName, now, tenant, stage: opp.stage, hasApma }).map((f) => [f.key, f]));
  const wantStatus = over ? 'Completed' : running ? 'In Progress' : 'Not Started';
  if (sf.povTasks === 0) s(['task', 'trial-no-task'], 'task', 'POC task', 'POC task', 'No POC task on the opportunity', `Create it: Subject “POC” · Assigned to ${seName || 'you'} · Status ${wantStatus} · Start ${isDay(opp.startDate) ? opp.startDate : 'the day the POV starts'} · End ${isDay(opp.endDate) ? opp.endDate : 'the agreed end date'}`, 'The POV is not on record in Salesforce without it', 'bad', { how: 'create', list: ['Subject: POC', `Assigned to: ${seName || 'you'}`, `Status: ${wantStatus}`, `Start Date: ${isDay(opp.startDate) ? opp.startDate : 'the day the POV starts'}`, `End Date: ${isDay(opp.endDate) ? opp.endDate : 'the agreed end date'}`] });
  else if (sf.povTasks > 0) {
    const status = filled(sf.taskStatus);
    const right = over ? /^(completed|closed|done)/i.test(status) : running ? /^in\s*progress/i.test(status) : Boolean(status);
    if (!right) s(['status', 'task-not-started', 'report-gaps'], 'status', 'POC task', 'Status', status, running && /^(completed|closed|done)/i.test(status) ? 'In Progress, or complete the POV if it is over' : over ? 'Completed, or tell me if the POV is still running' : wantStatus, over ? 'The POV is completed in Kendra' : running ? 'The POV is running' : '', 'bad', !over && !(running && /^(completed|closed|done)/i.test(status)) ? { how: 'value' } : {});
    const began = !running && !over && isDay(sf.startDate) && sf.startDate < today;
    if (!isDay(sf.startDate)) s('report-gaps', 'start', 'POC task', 'Start Date', '', isDay(opp.startDate) ? opp.startDate : 'The day the POV starts', '', 'bad', isDay(opp.startDate) ? { how: 'value' } : {});
    else if (flags['task-before-tenant']) s('task-before-tenant', 'start', 'POC task', 'Start Date', sf.startDate, isDay(tenant?.start) ? tenant.start : 'The day the tenant’s licence starts', flags['task-before-tenant'].text, 'bad', isDay(tenant?.start) ? { how: 'value' } : {});
    else if (began) s('start-late', 'start', 'POC task', 'Start Date', sf.startDate, 'The new start date agreed with the customer, or start the POV', 'The planned start has passed');
    if (!isDay(sf.endDate)) s(['report-gaps', 'end'], 'end', 'POC task', 'End Date', '', isDay(opp.endDate) ? opp.endDate : 'The end date agreed with the customer', '', 'bad', isDay(opp.endDate) ? { how: 'value' } : {});
    else if (running && sf.endDate < today) s('overdue', 'end', 'POC task', 'End Date', sf.endDate, 'The new end date agreed with the customer, or complete the POV if it is over', 'The end date has passed and the POV is still running');
    const engines = { sast: 'SAST', sca: 'SCA', iac: 'IaC', dast: 'DAST', containers: 'Containers', api: 'API Security', secrets: 'Secrets' };
    const picked = [...new Set((opp.criteria ?? []).map((c) => engines[c.capabilityId || c.capRef]).filter(Boolean))];
    for (const [k, label] of [['primarySolution', 'Primary Solution'], ['secondarySolution', 'Secondary Solution']]) if (k in sf && !filled(sf[k])) s('solutions', k, 'POC task', label, '', `The ${k === 'primarySolution' ? 'main' : 'second'} product under evaluation${picked.length ? ` (the success criteria name ${picked.join(', ')})` : ''}`);
  }
  // New fields of the reports a manager asks for, each from the one who fills it.
  const own = (who) => asks.filter((x) => x.ask === who && sf.extra?.[x.label] && !filled(sf.extra[x.label].v));
  for (const { label } of own('se')) s([], `x-${label}`, sf.extra[label].task ? 'POC task' : 'Opportunity', label, '', 'Fill it in Salesforce, or N/A when it does not apply');
  // The values Kendra has ready, field by field.
  for (const u of updates) {
    if (u.key === 'tech') continue;
    s(['sf-update'], u.key, 'POC task', u.field, u.salesforce, u.kendra, u.why, 'warn', { how: 'value' });
  }
  if (!over && sf.povTasks !== 0) for (const [k, key, label] of [['scm', 'tool-scm', 'Source Repository'], ['ide', 'tool-ide', 'IDE'], ['bugTracking', 'tool-feedback', 'Bug tracking'], ['build', 'tool-cicd', 'Build management'], ['languages', 'tool-languages', 'Development languages']]) if (k in sf && !sfToolOf(sf, k).text) s('tools', key, 'POC task', label, '', 'What the customer uses, here or in its “Other” field; N/A if they did not share it or use none', '', 'warn');
  if (over && 'successMet' in sf && !filled(sf.successMet)) s('report-gaps', 'success', 'POC task', 'Success Criteria Met', '', 'Yes or No, as agreed with the customer');
  if (flags['demo-task']) s('demo-task', 'demo-task', 'Demo task', 'Demo task', 'Demo ✅ in Technical status, but no Demo task', `Create it: Subject “Demo” · Assigned to ${seName || 'you'} · Status Completed · on the day of the demo`, '', 'warn', { how: 'create', list: ['Subject: Demo', `Assigned to: ${seName || 'you'}`, 'Status: Completed', 'Date: the day of the demo'] });
  const tech = updates.find((u) => u.key === 'tech');
  const techWhy = [flags.tech, flags['tech-flags']].filter((f) => f && !skip(f.key)).map((f) => f.text.replace(/^Technical status flags: /, '').replace(/: add it in a line under the status line \(such as “[^”]*”\)/, ''));
  // Which marks were simply not there yet says nothing; what changed does.
  const changed = String(tech?.why ?? '').split(' · ').filter((x) => x && !/missing from the line/.test(x)).join(' · ');
  if ((tech && !skip('sf-update')) || techWhy.length) {
    // The text itself: the status line where it changes, the dated line, and the reason of each ❌ that has none.
    const noWhy = skip('tech-flags') ? [] : flags['tech-flags']?.noWhy ?? [];
    const draft = tech && !skip('sf-update') ? newLines(tech.kendra, sf.techStatus).split('\n').filter(Boolean) : [];
    const reasons = noWhy.filter((k) => !draft.slice(1).some((l) => l.includes(`${k}:`)) && (!draft.length || new RegExp(`\\b${k}\\s?❌`).test(draft[0]))).map((k) => `${k}: [why it is ❌]`);
    const status = draft.length > 1 || (reasons.length && !(flags.tech && !skip('tech'))) ? '' : ' [where the POV is now]. Next: [what is next and when].';
    if (draft.length > 1) draft[draft.length - 1] = [draft.at(-1), ...reasons].join(' ');
    else if (draft.length || reasons.length || (flags.tech && !skip('tech'))) draft.push(`${techStamp(today, seName)}${status}${reasons.length ? ` ${reasons.join('; ')}` : ''}`);
    s([], 'tech', 'Opportunity', 'Technical status and next steps', cut(sf.techStatus, 160), draft.join('\n') || 'Put the status line right', techWhy.join('; ') || changed, flags.tech?.level === 'bad' ? 'bad' : 'warn', draft.length ? { how: 'paste', under: filled(sf.techStatus) ? (tech && !skip('sf-update') ? 'line' : 'under') : '' } : {});
  }

  // ——— Account manager: the opportunity ———
  const a = ask(am, 'opp');
  const st = povStageOf(opp, now);
  if (st?.state === 'early') a('sf-stage', 'stage', 'Opportunity', 'Stage', st.stage, 'Technical Validation', 'A POV runs only with its opportunity in Technical Validation: this one is not compliant', 'bad', { how: 'value' });
  const quarterNow = `${today.slice(0, 4)}-Q${Math.ceil(Number(today.slice(5, 7)) / 3)}`;
  if (isDay(sf.closeDate) ? sf.closeDate < today : (sf.closeQuarter && sf.closeQuarter < quarterNow)) a(['quarter-past'], 'close', 'Opportunity', 'Close Date', sf.closeDate || sf.closeQuarter, 'The date the deal is expected to close now', 'It has passed and the opportunity is still open');
  else if (!sf.closeDate && 'closeQuarter' in sf && !filled(sf.closeQuarter)) a(['quarter', 'report-gaps-opp'], 'close', 'Opportunity', 'Close Date', '', 'The date the deal is expected to close');
  if ('nextStep' in sf && !filled(sf.nextStep)) a([], 'next', 'Opportunity', 'Next Step', '', 'What happens next, who does it and by when', '', 'warn');
  if (flags.type) a('type', 'type', 'Opportunity', 'Type', sf.type, 'The type that matches the ACV (New Business, Upsell or Renewal)', flags.type.text, 'warn');
  if (!PLANNED.includes(opp.stage) && 'acvNew' in sf && ![sf.acvNew, sf.acvUpsell, sf.acvRenewal].some((n) => n > 0)) a([], 'acv', 'Opportunity', 'ACV', 'No ACV', 'The expected new business (or upsell) ACV', 'A POV is spent on this opportunity');
  else if (flags.nomoney) a('nomoney', 'acv', 'Opportunity', 'ACV New Business / Upsell', '0', 'The new ACV the POV is for, or tell me there is none', 'Only renewal ACV on it');
  for (const { label } of own('am')) a([], `x-${label}`, 'Opportunity', label, '', 'Fill it in Salesforce, or N/A when it does not apply');
  // All of MEDDIC is the account manager's.
  const md = meddicOf(sf, now);
  if (md.known && !over) {
    const m = ask(am, 'meddic');
    const keyOf = Object.fromEntries(MEDDIC.map(([k, l]) => [l, k]));
    for (const f of md.fields.filter((x) => !x.ok)) {
      const tip = tips[keyOf[f.label]];
      // What the SE noted, to help; a date that has passed is no help for what comes.
      const input = (tip?.input?.match(/\d{4}-\d{2}-\d{2}/g) ?? []).some((d) => d < today) ? '' : tip?.input ?? '';
      m('meddic', `md-${f.key}`, 'MEDDIC', f.label, f.key === 'demos' ? 'Not ticked' : f.value, f.key === 'demos' ? 'Tick it once the solution demo was held' : input || tip?.points?.[0] || 'The customer’s own answer', f.why === 'Empty' || f.key === 'demos' ? '' : f.why, 'bad', f.key !== 'demos' && input ? { how: 'input' } : {});
      const it = am.find((x) => x.key === `md-${f.key}`);
      // Nothing there, or something that does not say it.
      if (it) it.where = f.value && f.key !== 'demos' ? 'Inconclusive' : 'Incomplete';
    }
  }
  return { se, am };
}

/** An item's identity across the emails. */
export const itemId = (oppId, i) => `${oppId}|${i.key}`;
/**
 * What the emails sent before asked, against what is open now. `sent`: those to this person, newest first, each
 * { at, due, items: [{ id, opp, field }] }; `readAt(oppId)`: when Salesforce was last read for a POV.
 */
export function progressSince(sent, open, readAt = () => '') {
  const last = sent[0] ?? null;
  const asked = {};
  for (const i of open) {
    let n = 0;
    let first = '';
    for (const x of sent) {
      if (!x.items.some((y) => y.id === i.id)) break;
      n += 1;
      first = x.at;
    }
    if (n) asked[i.id] = { n, first };
  }
  const ids = new Set(open.map((i) => i.id));
  const still = open.filter((i) => asked[i.id]);
  return {
    last, asked,
    still: still.length,
    fresh: open.length - still.length,
    done: (last?.items ?? []).filter((i) => !ids.has(i.id)),
    // Asked, and Salesforce not read since: it may be done already.
    unread: last ? still.filter((i) => i.where !== 'Kendra' && !(String(readAt(i.opp)) > last.at)).length : 0,
    reminder: still.length ? Math.max(...still.map((i) => asked[i.id].n)) : 0,
  };
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const br = (v) => esc(v).replace(/\n/g, '<br>');
/** A day as people read it, wherever it stands in a text. */
const days = (v) => String(v ?? '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }));
const STAGE = { pov: 'running', completed: 'completed', planned: 'planned' };
/** Where each thing is filled, with its own link: the POC task, the opportunity, its MEDDIC fields, Kendra. */
function places(p) {
  const { opp = '', task = '', kendra = '' } = p.links ?? {};
  const at = (i) => (i.part === 'meddic' ? 'meddic' : i.where === 'POC task' && i.how !== 'create' ? 'task' : i.part === 'criteria' ? 'criteria' : i.where === 'Kendra' ? 'kendra' : 'opp');
  return [
    ['task', 'POC task', task || opp, task ? 'open the task in Salesforce' : 'open the opportunity in Salesforce, the task is on it'],
    ['opp', 'Opportunity', opp, 'open it in Salesforce'],
    ['meddic', 'MEDDIC', opp, 'open the opportunity in Salesforce', 'Please describe each one based on your understanding. Where the SE has shared inputs, they are there to help.'],
    ['criteria', 'Success criteria', kendra && `${kendra}/criteria`, 'open them in Kendra'],
    ['kendra', 'POV in Kendra', kendra, 'open it in Kendra'],
  ].map(([k, label, href, say, intro = '']) => ({ k, label, href, say, intro, items: p.items.filter((i) => at(i) === k).sort((a, b) => (a.level === 'bad' ? 0 : 1) - (b.level === 'bad' ? 0 : 1)) })).filter((x) => x.items.length);
}
/** What to do, starting with what the hand does: enter, set, answer. */
function doing(i) {
  const t = days(i.put);
  const low = t.charAt(0).toLowerCase() + t.slice(1);
  if (i.part === 'meddic' && /^Who is /.test(t)) return 'their name, as in Salesforce’s contacts';
  if (i.part === 'meddic' && t.includes('?')) return t;
  if (/^(Completed|In Progress), /.test(t)) return `set it to ${t}`;
  return /^(The|What|Yes or No)\b/.test(t) ? `enter ${/^Yes/.test(t) ? t : low}` : low;
}
/** One thing to do, in words: { field, say, value, paste, list, small }. */
function wording(i, asked) {
  const empty = i.now === 'Empty';
  const small = [i.list && i.part === 'criteria' ? '' : i.how === 'create' || i.part === 'notes' ? '' : i.part === 'meddic' ? `${i.where}: ${empty ? 'now empty' : `now “${days(i.now)}”`}` : empty ? 'Now empty' : i.how === 'paste' ? '' : `Now: ${days(i.now).replace(/\s*\n\s*/g, ' / ')}`, / is empty in Salesforce$/.test(i.why) ? '' : days(i.why), asked].filter(Boolean).map((x) => x.replace(/\.$/, '')).join('. ');
  const out = { field: i.field, say: '', value: '', paste: '', list: (i.list ?? []).map(days), small: small && `${small}.` };
  if (i.how === 'input') return { ...out, say: 'inputs from SE on the details', paste: days(i.put) };
  if (i.how === 'value') return { ...out, say: 'set it to', value: days(i.put) };
  if (i.how === 'paste') return { ...out, say: `${i.under === 'under' ? 'add this line right under the status line' : i.under === 'line' ? 'replace the status line with this and keep your earlier notes under it' : 'enter this'}${i.put.includes('[') ? ' ([brackets] are for you to complete)' : ''}`, paste: i.put };
  if (i.how === 'create') return { ...out, say: 'create it on this opportunity with' };
  if (i.part === 'notes') return { ...out, say: `${i.now} ${i.put}` };
  return { ...out, say: doing(i) };
}

/**
 * The email. `povs`: [{ id, customer, name, stage, se, links: { task, opp, kendra }, items }] with only what is open.
 * `progress` from progressSince; `note`: the manager's own words, on top.
 */
export function chaseMail({ kind, name, from, povs, progress, due, note = '' }) {
  const am = kind === 'am';
  const items = povs.flatMap((p) => p.items);
  const n = items.length;
  const r = progress.reminder;
  const first = String(name).trim().split(/\s+/)[0] || 'there';
  const by = fmtDay(due);
  const what = am ? 'opportunity' : 'POV';
  const pl = (k) => (k === 1 ? what : am ? 'opportunities' : 'POVs');
  const subject = `${r ? `Urgent, reminder ${r}: ` : 'Urgent: '}${am && items.some((i) => i.part === 'meddic') ? 'MEDDIC needed for the POV to proceed, ' : ''}${plural(n, 'update')} on ${povs.length} ${pl(povs.length)}, by ${by}`;
  // An account manager's email is about MEDDIC first: without it the POV cannot go on.
  const md = items.filter((i) => i.part === 'meddic');
  const mdPovs = povs.filter((x) => x.items.some((i) => i.part === 'meddic')).length;
  const vague = md.filter((i) => i.where === 'Inconclusive').length;
  const proceed = md.length ? `The MEDDIC details below are ${vague === md.length ? 'inconclusive' : vague ? 'incomplete or inconclusive' : 'incomplete'} for the ${mdPovs === 1 ? 'POV' : 'POVs'} to proceed.` : '';
  const lead = r
    ? `${proceed ? `${proceed} ` : ''}${progress.still} of the updates I asked for on ${fmtDay(progress.last.at)} ${progress.still === 1 ? 'is' : 'are'} still open${r >= 3 ? `, some for the ${r + 1}th time` : ''}. Please complete them by ${by}.${progress.unread ? ' Updated in the last days already? Then thank you: Salesforce was not read again since.' : ''}`
    : am
      ? proceed
        ? `${proceed} Please complete them${items.length > md.length ? ', and the opportunity’s other details,' : ''} in Salesforce by ${by}.`
        : `A POV is planned, running or completed on your ${povs.length === 1 ? 'opportunity' : 'opportunities'} below, and the opportunity’s details are not complete. Please complete them in Salesforce by ${by}.`
      : `Please complete the updates below by ${by}.${items.some((i) => i.where !== 'Kendra') ? ' Salesforce is our source of truth, so please update it there; the links open the right record.' : ''}`;
  const reply = !am
    ? 'Once completed, please reply to this email to confirm. If there is a reason any of these cannot be completed, let me know that as well.'
    : `${md.length ? `Please note that we will not be able to continue with the ${mdPovs === 1 ? 'POV' : 'POVs'} without the MEDDIC details. ` : ''}A short reply once they are updated would be appreciated, and if you need anything from us to complete them, we are happy to help.`;
  const foot = am ? 'The SE named on each POV is in copy for any technical question.' : '';
  const thanks = progress.done.length ? `Done since ${fmtDay(progress.last.at)}, thank you: ${progress.done.slice(0, 8).map((i) => `${i.customer}: ${i.field}`).join('; ')}${progress.done.length > 8 ? ` and ${progress.done.length - 8} more` : ''}.` : '';
  const askedText = (i) => { const x = progress.asked[i.id]; return x ? `Asked ${x.n === 1 ? 'on' : `${x.n} times since`} ${fmtDay(x.first)}` : ''; };

  const list = GROUPS.flatMap(([g]) => povs.filter((x) => groupOf(x.stage) === g));
  const title = (x) => (String(x.name ?? '').toLowerCase().includes(String(x.customer).toLowerCase()) ? x.name : [x.customer, x.name].filter(Boolean).join(' – '));
  const about = (x) => [STAGE[groupOf(x.stage)] ?? '', am && x.se ? `SE: ${x.se}` : ''].filter(Boolean).join(', ');
  const F = 'font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:15px;line-height:1.45;color:#000000;';
  const p = (t, extra = '') => `<p style="${F}margin:0 0 12px;${extra}">${t}</p>`;
  const li = (i) => {
    const w = wording(i, askedText(i));
    const colon = w.paste || w.list.length ? ':' : '';
    return `<li style="${F}margin:0 0 8px;"><b>${esc(w.field)}</b>: ${br(w.say)}${w.value ? ` <b>${br(w.value)}</b>` : ''}${colon}${w.paste ? `<br><span style="background:#f3f3f3;">${br(w.paste)}</span>` : ''}${w.list.length ? w.list.map((x) => `<br>&nbsp;&nbsp;- ${esc(x)}`).join('') : ''}${w.small ? `<br><span style="font-size:13px;color:#595959;">${esc(w.small)}</span>` : ''}</li>`;
  };
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:12px;background:#ffffff;"><div style="max-width:760px;">
${p(`Hi ${esc(first)},`)}
${note ? p(br(note)) : ''}
${p(esc(lead))}
${list.map((x, n) => `${p(`<b>${n + 1}. ${esc(title(x))}</b>${about(x) ? ` (${esc(about(x))})` : ''}`, 'margin:18px 0 4px;')}
${places(x).map((g) => `${p(`${esc(g.label)}${g.href ? ` – <a href="${esc(g.href)}">${esc(g.say)}</a>` : ''}${g.intro ? `<br>${esc(g.intro)}` : ''}`, 'margin:6px 0 2px;')}\n<ul style="margin:0 0 8px;padding-left:24px;">\n${g.items.map(li).join('\n')}\n</ul>`).join('\n')}`).join('\n')}
${thanks ? p(esc(thanks), 'margin-top:18px;') : ''}
${p(esc(reply), 'margin-top:18px;')}
${foot ? p(esc(foot)) : ''}
${p(`Regards,<br>${esc(from)}`)}
</div></body></html>`;

  const text = [
    `Hi ${first},`, note, lead,
    ...list.map((x, n) => [
      `${n + 1}. ${title(x)}${about(x) ? ` (${about(x)})` : ''}`,
      ...places(x).flatMap((g) => [`${g.label}${g.href ? `: ${g.href}` : ''}${g.intro ? `\n${g.intro}` : ''}`, ...g.items.map((i) => {
        const w = wording(i, askedText(i));
        const more = [...w.paste.split('\n').filter(Boolean), ...w.list.map((y) => `- ${y}`)].map((y) => `\n      ${y}`).join('');
        return `  * ${w.field}: ${w.say}${w.value ? ` ${w.value}` : ''}${more ? `:${more}` : ''}${w.small ? `\n    (${w.small})` : ''}`;
      })]),
    ].join('\n')),
    thanks, reply, foot, `Regards,\n${from}`,
  ].filter(Boolean).join('\n\n');
  return { subject, html, text };
}
