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
  const add = (key, field, now, put, why, level = 'bad') => out.push({ key, part: 'criteria', where: 'Kendra', field, now, put, why, level });
  const all = (opp.criteria ?? []).filter((c) => c.status !== 'na');
  if (!all.length) {
    if (!isExcluded(opp, 'criteria')) add('crit-none', 'Success criteria', 'None', 'Agree them with the customer and add them: for each, what is tested, the result that passes it, and by when', 'Without agreed criteria nobody can say whether the POV succeeded', PLANNED.includes(opp.stage) ? 'warn' : 'bad');
    return out;
  }
  const vague = all.filter((c) => !filled(c.test));
  if (vague.length && opp.stage !== 'completed') add('crit-vague', 'Not clearly defined', `No test written on ${names(vague)}`, 'Write how each one is tested and the result that passes it', `${vague.length} of ${all.length} criteria cannot be checked as they are written`);
  const open = all.filter((c) => ['not_started', 'in_progress'].includes(c.status));
  if (opp.stage === 'completed' && open.length) add('crit-result', 'Without a result', names(open), 'Mark each one completed (how it was shown) or not met (why)', `The POV is completed with ${plural(open.length, 'criterion').replace('criterions', 'criteria')} still open`);
  if (opp.stage === 'pov') {
    const late = open.filter((c) => isDay(c.due) && c.due < today);
    if (late.length) add('crit-late', 'Past their date', names(late), 'Complete each one, or agree a new date with the customer', `Planned by ${fmtDay(late.map((c) => c.due).sort()[0])}`);
    const must = open.filter((c) => c.priority !== 'nice' && !late.includes(c));
    const left = isDay(opp.endDate) ? Math.round((Date.parse(opp.endDate) - Date.parse(today)) / DAY) : null;
    if (must.length && left !== null && left <= 14) add('crit-must', 'Must-haves still open', names(must), 'Plan the sessions that complete them before the POV ends', left < 0 ? `The POV ended on ${fmtDay(opp.endDate)}` : `${plural(left, 'day')} left`);
  }
  return out;
}

/**
 * What is asked on one POV. `updates`: the values Kendra has ready (sfUpdatesOf); `tips`: MEDDIC drafts
 * (meddicSuggestions); `skip(key)`: a to-do its manager excluded, or marked done and not checked by a read since;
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
  const ask = (list, part) => (src, key, where, field, was, put, why = '', level = 'bad') => {
    if ([src].flat().some((k) => skip(k)) || list.some((x) => x.key === key)) return;
    list.push({ key, part, where, field, now: filled(was) ? cut(was, 260) : 'Empty', put: cut(put, 1200), why: cut(why, 400), level });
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
  if (sf.povTasks === 0) s(['task', 'trial-no-task'], 'task', 'POC task', 'POC task', 'No POC task on the opportunity', `Create it: Subject “POC” · Assigned to ${seName || 'you'} · Status ${wantStatus} · Start ${isDay(opp.startDate) ? opp.startDate : 'the day the POV starts'} · End ${isDay(opp.endDate) ? opp.endDate : 'the agreed end date'}`, 'The POV is not on record in Salesforce without it');
  else if (sf.povTasks > 0) {
    const status = filled(sf.taskStatus);
    const right = over ? /^(completed|closed|done)/i.test(status) : running ? /^in\s*progress/i.test(status) : Boolean(status);
    if (!right) s(['status', 'task-not-started', 'report-gaps'], 'status', 'POC task', 'Status', status, running && /^(completed|closed|done)/i.test(status) ? 'In Progress, or complete the POV if it is over' : over ? 'Completed, or tell me if the POV is still running' : wantStatus, over ? 'The POV is completed in Kendra' : running ? 'The POV is running' : '');
    const began = !running && !over && isDay(sf.startDate) && sf.startDate < today;
    if (!isDay(sf.startDate)) s('report-gaps', 'start', 'POC task', 'Start Date', '', isDay(opp.startDate) ? opp.startDate : 'The day the POV starts');
    else if (flags['task-before-tenant']) s('task-before-tenant', 'start', 'POC task', 'Start Date', sf.startDate, isDay(tenant?.start) ? tenant.start : 'The day the tenant’s licence starts', flags['task-before-tenant'].text);
    else if (began) s('start-late', 'start', 'POC task', 'Start Date', sf.startDate, 'The new start date agreed with the customer, or start the POV', 'The planned start has passed');
    if (!isDay(sf.endDate)) s(['report-gaps', 'end'], 'end', 'POC task', 'End Date', '', isDay(opp.endDate) ? opp.endDate : 'The end date agreed with the customer');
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
    s(['sf-update'], u.key, 'POC task', u.field, u.salesforce, u.kendra, u.why, 'warn');
  }
  if (!over && sf.povTasks !== 0) for (const [k, key, label] of [['scm', 'tool-scm', 'Source Repository'], ['ide', 'tool-ide', 'IDE'], ['bugTracking', 'tool-feedback', 'Bug tracking'], ['build', 'tool-cicd', 'Build management'], ['languages', 'tool-languages', 'Development languages']]) if (k in sf && !sfToolOf(sf, k).text) s('tools', key, 'POC task', label, '', 'What the customer uses, here or in its “Other” field; N/A if they did not share it or use none', '', 'warn');
  if (over && 'successMet' in sf && !filled(sf.successMet)) s('report-gaps', 'success', 'POC task', 'Success Criteria Met', '', 'Yes or No, as agreed with the customer');
  if (flags['demo-task']) s('demo-task', 'demo-task', 'Demo task', 'Demo task', 'Demo ✅ in Technical status, but no Demo task', `Create it: Subject “Demo” · Assigned to ${seName || 'you'} · Status Completed · on the day of the demo`, '', 'warn');
  const tech = updates.find((u) => u.key === 'tech');
  const techWhy = [flags.tech, flags['tech-flags']].filter((f) => f && !skip(f.key)).map((f) => f.text.replace(/^Technical status flags: /, ''));
  // Which marks were simply not there yet says nothing; what changed does.
  const changed = String(tech?.why ?? '').split(' · ').filter((x) => x && !/missing from the line/.test(x)).join(' · ');
  const draft = tech ? newLines(tech.kendra, sf.techStatus) : '';
  if ((tech && !skip('sf-update')) || techWhy.length) s([], 'tech', 'Opportunity', 'Technical status and next steps', cut(sf.techStatus, 160), tech ? `${draft}${draft.includes('\n') ? '' : '\nThen a dated line: where the POV is and what is next'}${filled(sf.techStatus) ? '\n(keep your earlier notes under it)' : ''}` : 'The status line (Demo POV APMA CONF FTR AI DA), then a dated line on where the POV is and what is next', techWhy.join('; ') || changed, flags.tech?.level === 'bad' ? 'bad' : 'warn');

  // ——— Account manager: the opportunity ———
  const a = ask(am, 'opp');
  const st = povStageOf(opp, now);
  if (st?.state === 'early') a('sf-stage', 'stage', 'Opportunity', 'Stage', st.stage, 'Technical Validation', 'A POV runs only with its opportunity in Technical Validation: this one is not compliant');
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
      let tip = tips[keyOf[f.label]];
      // A date that has passed is no draft for what comes.
      if ((tip?.text?.match(/\d{4}-\d{2}-\d{2}/g) ?? []).some((d) => d < today)) tip = { points: tip.points };
      m('meddic', `md-${f.key}`, 'MEDDIC', f.label, f.key === 'demos' ? 'Not ticked' : f.value, f.key === 'demos' ? 'Tick it once the solution demo was held' : tip?.text ? `${tip.text}\n(a draft from what the SE noted: check it first)` : tip?.points?.[0] ?? 'The customer’s own answer', f.why === 'Empty' || f.key === 'demos' ? '' : f.why);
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
const PARTS = { sfdc: '☁️ Salesforce: tasks and details', criteria: '🎯 Success criteria', notes: '📣 Notes not answered yet', opp: '☁️ Opportunity', meddic: '🩺 MEDDIC' };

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
      : `Your POVs below are not compliant yet: Salesforce details, success criteria or answers are missing. Please complete them by ${by}. Salesforce is the source of truth, so update it there first; Kendra only reads it and helps with what to put.`;
  const reply = 'Once completed, please reply to this email to confirm. If there is a reason any of these cannot be completed, let me know that as well.';
  const foot = am ? 'The SE named on each POV, in copy, can help with the technical answers.' : '';
  const thanks = progress.done.length ? `Done since ${fmtDay(progress.last.at)}, thank you: ${progress.done.slice(0, 8).map((i) => `${i.customer}: ${i.field}`).join('; ')}${progress.done.length > 8 ? ` and ${progress.done.length - 8} more` : ''}.` : '';
  const askedText = (i) => { const x = progress.asked[i.id]; return x ? `Asked ${x.n === 1 ? 'on' : `${x.n} times since`} ${fmtDay(x.first)}` : ''; };
  const urgent = items.filter((i) => i.level === 'bad').length;

  const F = 'font-family:Segoe UI,Arial,sans-serif;';
  const cell = `${F}font-size:13px;line-height:1.45;color:#1f2937;padding:8px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top;text-align:left;`;
  const th = `${F}font-size:11px;color:#6b7280;padding:6px 10px;border-bottom:1px solid #d1d5db;text-align:left;`;
  const link = (href, t) => (href ? `<a href="${esc(href)}" style="color:#1d4ed8;">${esc(t)}</a>` : '');
  const groups = GROUPS.map(([g, label]) => [label, povs.filter((p) => groupOf(p.stage) === g)]).filter(([, l]) => l.length);
  const htmlPov = (p) => {
    const parts = Object.keys(PARTS).map((k) => [k, p.items.filter((i) => i.part === k)]).filter(([, l]) => l.length);
    const links = [link(p.links.opp, 'Opportunity'), am ? '' : link(p.links.task, 'POC task'), am ? '' : link(p.links.kendra, 'POV in Kendra')].filter(Boolean).join(' &nbsp;·&nbsp; ');
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #d1d5db;margin:0 0 16px;">
<tr><td colspan="3" style="${F}background:#f3f4f6;padding:10px;font-size:15px;color:#111827;"><b>${esc(p.customer)}</b>${p.name && p.name !== p.customer ? ` <span style="font-size:12px;color:#4b5563;">${esc(p.name)}</span>` : ''}<br><span style="font-size:12px;color:#4b5563;">${am && p.se ? `SE: ${esc(p.se)}${links ? ' &nbsp;·&nbsp; ' : ''}` : ''}${links}</span></td></tr>
${parts.map(([k, list]) => `<tr><td colspan="3" style="${F}font-size:13px;color:#111827;padding:10px 10px 4px;"><b>${PARTS[k]}</b></td></tr>
<tr><th style="${th}" width="24%">Field</th><th style="${th}" width="28%">Now</th><th style="${th}" width="48%">What to put</th></tr>
${list.map((i) => `<tr><td style="${cell}"><span style="color:${i.level === 'bad' ? '#b91c1c' : '#b45309'};">&#9679;</span> <b>${esc(i.field)}</b><br><span style="font-size:11px;color:#6b7280;">${esc(i.where)}</span>${askedText(i) ? `<br><span style="font-size:11px;color:#b91c1c;">${esc(askedText(i))}</span>` : ''}</td><td style="${cell}color:#6b7280;">${br(i.now)}</td><td style="${cell}">${br(i.put)}${i.why ? `<br><span style="font-size:12px;color:#6b7280;">${br(i.why)}</span>` : ''}</td></tr>`).join('\n')}`).join('\n')}
</table>`;
  };
  const p = (t, extra = '') => `<p style="${F}font-size:14px;line-height:1.5;color:#1f2937;margin:0 0 12px;${extra}">${t}</p>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:16px;background:#ffffff;"><div style="max-width:820px;">
${p(`Hi ${esc(first)},`)}
${note ? p(br(note)) : ''}
${p(esc(lead))}
${p(`<b>${n}</b> to complete · <span style="color:#b91c1c;">&#9679;</span> <b>${urgent}</b> urgent · due <b>${esc(by)}</b>`, 'background:#fef2f2;border-left:4px solid #b91c1c;padding:8px 12px;')}
${groups.map(([label, list]) => `<p style="${F}font-size:12px;letter-spacing:.04em;color:#6b7280;margin:16px 0 6px;"><b>${esc(label.toUpperCase())}</b></p>\n${list.map(htmlPov).join('\n')}`).join('\n')}
${thanks ? p(`✅ ${esc(thanks)}`) : ''}
${p(`↩️ <b>${esc(reply)}</b>`, 'background:#eff6ff;border-left:4px solid #1d4ed8;padding:8px 12px;')}
${foot ? p(esc(foot)) : ''}
${p(`Regards,<br>${esc(from)}`)}
</div></body></html>`;

  const text = [
    `Hi ${first},`, note, lead, `${n} to complete, ${urgent} urgent, due ${by}`,
    ...groups.flatMap(([label, list]) => [`=== ${label.toUpperCase()} ===`, ...list.map((x) => [
      `${x.customer}${x.name && x.name !== x.customer ? ` (${x.name})` : ''}${am && x.se ? ` · SE: ${x.se}` : ''}`,
      ...[['Opportunity', x.links.opp], ...(am ? [] : [['POC task', x.links.task], ['POV in Kendra', x.links.kendra]])].filter(([, u]) => u).map(([l, u]) => `${l}: ${u}`),
      ...Object.keys(PARTS).flatMap((k) => { const l = x.items.filter((i) => i.part === k); return l.length ? [`-- ${PARTS[k].replace(/^\S+ /, '')}`, ...l.map((i) => `${i.level === 'bad' ? '[!]' : '[ ]'} ${i.field} (${i.where})${askedText(i) ? ` · ${askedText(i)}` : ''}\n    Now: ${i.now.replace(/\n/g, ' ')}\n    Put: ${i.put.replace(/\n/g, '\n         ')}${i.why ? `\n    Why: ${i.why}` : ''}`)] : []; }),
    ].join('\n'))]),
    thanks, reply, foot, `Regards,\n${from}`,
  ].filter(Boolean).join('\n\n');
  return { subject, html, text };
}
