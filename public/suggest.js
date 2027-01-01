// Words to start from, wherever something is written: one tap puts them in the box, to change or to send as they are.
// They come from what Kendra knows of this POV (the tenant, the criteria, the sessions, Salesforce, the criteria bank) or,
// where only the person knows, are the usual answers. Nothing is ever filled in or sent without a tap.
import { esc, day } from './core.js';

/** @typedef {{ i: string, t: string, set?: Record<string, string> }} Idea  icon, text, other fields it sets */
const DAY = 86_400_000;
const plural = (n, w, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;
const lines = (t) => String(t ?? '').split(/\n+/).map((x) => x.replace(/^[\s•\-*]+/, '').trim()).filter(Boolean);
const same = (a, b) => a.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.toLowerCase().replace(/[^a-z0-9]+/g, '');
const todayIs = (now) => new Date(now).toISOString().slice(0, 10);
/** The ideas that say something, each once, the first `n`. */
const some = (list, n = 4) => list.filter((x) => x?.t).filter((x, k, all) => all.findIndex((y) => same(y.t, x.t)) === k).slice(0, n);

const openOf = (o) => (o.criteria ?? []).filter((c) => ['not_started', 'in_progress'].includes(c.status)).sort((a, b) => (a.priority === 'must' ? 0 : 1) - (b.priority === 'must' ? 0 : 1));
const heldOf = (o, now) => (o.sessions ?? []).filter((s) => s.date && s.date <= todayIs(now) && s.status !== 'planned').sort((a, b) => b.date.localeCompare(a.date));
const nextOf = (o, now) => (o.sessions ?? []).filter((s) => s.date && s.status !== 'done' && (s.date > todayIs(now) || (s.status === 'planned' && s.date === todayIs(now)))).sort((a, b) => a.date.localeCompare(b.date))[0];
const proofOf = (d, c) => (d.evidence?.[c.id]?.proof?.state === 'proven' ? d.evidence[c.id].proof.sentence : '');
/** What was planned, said as done: “Show the results” is “Showed the results”. Other words stay as they are. */
const PAST = { show: 'Showed', send: 'Sent', scan: 'Scanned', connect: 'Connected', book: 'Booked', review: 'Reviewed', create: 'Created', run: 'Ran', present: 'Presented', share: 'Shared', check: 'Checked', test: 'Tested', prepare: 'Prepared', install: 'Installed', configure: 'Configured', enable: 'Enabled', add: 'Added', fix: 'Fixed', generate: 'Generated', demo: 'Demoed' };
const done = (t) => t.replace(/^\w+(?=\s)/, (w) => PAST[w.toLowerCase()] ?? w);
const idle = (s, now) => (s ? (s.lastActivityAt ? Math.floor((now - Date.parse(s.lastActivityAt)) / DAY) : null) : undefined);

/** The capability a criterion is about: the one it names, else the one whose words are in its title. */
export function capOf(c, catalog = []) {
  const id = c?.capabilityId || c?.capRef;
  const own = catalog.find((x) => x.id === id);
  if (own) return own;
  const t = ` ${String(c?.title ?? '').toLowerCase()} `;
  if (!t.trim()) return null;
  const hit = (k) => k.length > 2 && new RegExp(`[^a-z0-9]${k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?[^a-z0-9]`).test(t);
  return catalog.map((x) => [x, Math.max(0, ...[...(x.detect?.keywords ?? []), x.name].filter(hit).map((k) => k.length))]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const bankOf = (c, bank, catalog) => {
  const cap = capOf(c, catalog);
  return cap ? (bank ?? []).filter((e) => e.capabilityId === cap.id) : [];
};

/** The test and the benefit of a criterion, from the bank of what was agreed with customers before. */
export const forTest = (c, bank, catalog) => some([...bankOf(c, bank, catalog).map((e) => ({ i: '🧪', t: e.test })), { i: '👀', t: capOf(c, catalog)?.proof }], 3);
export const forBenefit = (c, bank, catalog) => some(bankOf(c, bank, catalog).map((e) => ({ i: '🎁', t: e.benefit })), 3);

/** What an SE could tell their manager today. */
export function forUpdate(d, now = Date.now()) {
  const o = d.opportunity;
  const s = d.row?.live?.summary;
  const p = d.row?.progress ?? {};
  const held = heldOf(o, now)[0];
  const next = nextOf(o, now);
  const quiet = idle(s, now);
  const proven = openOf(o).filter((c) => proofOf(d, c));
  return some([
    p.must && p.mustMet === p.must ? { i: '🎉', t: `All ${plural(p.must, 'must-have')} are met.` } : p.met ? { i: '✅', t: `${p.met} of ${p.total} criteria met${p.must ? `, must-haves ${p.mustMet} of ${p.must}` : ''}.` } : null,
    held && now - Date.parse(held.date) < 8 * DAY ? { i: '🤝', t: `${held.title || 'Session'} held on ${day(held.date)}${lines(held.did)[0] ? `: ${lines(held.did)[0]}` : ''}.`.replace(/\.\.$/, '.') } : null,
    proven.length ? { i: '🔎', t: `Seen in the tenant: ${proven.slice(0, 3).map((c) => c.title).join(', ')}.` } : null,
    s?.scans7d ? { i: '📈', t: `${plural(s.scans7d, 'scan')} this week${s.projects ? ` on ${plural(s.projects, 'project')}` : ''}${s.findings?.critical ? `, ${s.findings.critical} critical findings` : ''}.` } : null,
    quiet > 3 ? { i: '💤', t: `No scans for ${quiet} days: I am checking in with the customer.` } : quiet === null ? { i: '💤', t: 'No scans in the last week: I am checking in with the customer.' } : null,
    next ? { i: '📅', t: `Next: ${next.title || 'session'} on ${day(next.date)}.` } : null,
  ]);
}

/** What a manager could ask, from what the POV is missing. */
export function forAsk(d, now = Date.now()) {
  const o = d.opportunity;
  const s = d.row?.live?.summary;
  const p = d.row?.progress ?? {};
  const left = d.row?.daysLeft;
  const running = o.stage === 'pov';
  const quiet = idle(s, now);
  const must = openOf(o).filter((c) => c.priority === 'must');
  return some([
    running && !p.total ? { i: '🎯', t: 'Can you agree the success criteria with the customer?' } : null,
    running && !o.tenant ? { i: '🔌', t: 'Can you connect the tenant?' } : null,
    running && left !== null && left !== undefined && left <= 7 && must.length ? { i: '⏳', t: `${left < 0 ? 'The end date has passed' : `${plural(left, 'day')} left`} and ${plural(must.length, 'must-have')} open. What is the plan?` } : null,
    running && (quiet > 3 || quiet === null) ? { i: '💤', t: `No scans ${quiet > 3 ? `for ${quiet} days` : 'this week'}. Can you check in with the customer?` } : null,
    running && !nextOf(o, now) ? { i: '📅', t: 'Can you book the next session?' } : null,
    s?.failed24h ? { i: '⚠️', t: `${plural(s.failed24h, 'scan')} failed today. Can you look into it?` } : null,
    { i: '👏', t: 'Great work, thank you!' },
    { i: '📞', t: 'Can we talk about this one today?' },
  ]);
}

/** What came of what a manager asked. */
export function forAnswer(d, now = Date.now()) {
  const next = nextOf(d.opportunity, now);
  return some([next ? { i: '📅', t: `Booked: ${day(next.date)}` } : null, { i: '📨', t: 'Asked the customer' }, { i: '✅', t: 'All sorted' }], 3);
}

/** What a POV can be stuck on. `set` picks who it waits on. */
export function forBlocker(d) {
  const o = d.opportunity;
  const them = { owner: 'customer' };
  const open = openOf(o);
  const tools = Object.values(o.toolchain ?? {}).flatMap((v) => v?.tools ?? []);
  const tool = tools.find((t) => open.some((c) => String(c.title).toLowerCase().includes(String(t).toLowerCase())));
  return some([
    !o.tenant ? { i: '🔑', t: 'Waiting for the tenant’s API key', set: them } : null,
    tool ? { i: '🔌', t: `Waiting for access to ${tool}`, set: them } : null,
    !tool ? { i: '📂', t: 'Waiting for access to the repositories', set: them } : null,
    { i: '📅', t: 'Waiting for a date for the next session', set: them },
    { i: '🛟', t: 'Waiting for an answer on a support case', set: { owner: 'checkmarx' } },
  ]);
}

/** A session: its title, what was done, and what comes next on each side. `did` and the rest go to the customer. */
export function forSession(d, x, { bank = [], catalog = [], now = Date.now() } = {}) {
  const o = d.opportunity;
  const open = openOf(o);
  const last = heldOf(o, now).filter((s) => s.id !== x?.id && (!x?.date || s.date <= x.date))[0];
  const shown = [...open, ...(o.criteria ?? []).filter((c) => c.status === 'met')].filter((c) => proofOf(d, c));
  const todo = open.filter((c) => !proofOf(d, c));
  const test = (c) => bankOf(c, bank, catalog)[0]?.test || c.test;
  return {
    // The type to start from: the first one, the readout once nothing is open, a working session otherwise.
    type: !(o.sessions ?? []).length ? 'first_call' : o.criteria?.length && !open.length ? 'readout' : 'technical',
    title: some([todo[0] ? { i: '🧪', t: todo[0].title } : null, !last ? { i: '👋', t: 'Kick-off' } : { i: '🔁', t: 'Weekly follow-up' }, o.criteria?.length && !open.length ? { i: '🏁', t: 'Readout of the results' } : null], 3),
    did: some([...lines(last?.ourNext).map((t) => ({ i: '✅', t: done(t) })), ...shown.slice(0, 3).map((c) => ({ i: '🔎', t: `${c.title}: ${proofOf(d, c)}` })), { i: '📊', t: 'Reviewed the results together' }], 4),
    theirNext: some([!o.tenant ? { i: '👥', t: 'Send the names of the people who need access' } : null, ...todo.slice(0, 1).map((c) => ({ i: '📂', t: `Choose the projects for: ${c.title}` })), { i: '🗣️', t: 'Try it with the team and tell us what they think' }], 3),
    ourNext: some([...todo.slice(0, 2).map((c) => ({ i: '🧪', t: test(c) || `Show ${c.title}` })), { i: '📅', t: 'Send the invite for the next session' }, !open.length && o.criteria?.length ? { i: '🏁', t: 'Present the results' } : null], 3),
  };
}

/** How a criterion was shown: what the tenant says, else how it is usually shown. */
export function forShown(d, c, { bank = [], catalog = [], now = Date.now() } = {}) {
  const held = heldOf(d.opportunity, now)[0];
  const ev = d.evidence?.[c.id]?.proof;
  return some([
    ev?.sentence ? { i: '🔎', t: ev.sentence } : null,
    held ? { i: '🤝', t: `Shown live in “${held.title || 'our session'}” on ${day(held.date)}` } : null,
    c.demo?.date ? { i: '▶️', t: `Demonstrated on ${day(c.demo.date)}${c.demo.attendees ? ` to ${c.demo.attendees}` : ''}` } : null,
    ...forTest(c, bank, catalog).slice(0, 1).map((x) => ({ i: '🧪', t: x.t })),
  ], 3);
}
export const forMissed = () => [{ i: '⏰', t: 'There was not enough time in the POV' }, { i: '🔒', t: 'The customer could not give access in time' }, { i: '🙅', t: 'The customer no longer needs it' }, { i: '🧩', t: 'Checkmarx One does not do this yet' }];
export const forFelt = () => [{ i: '👍', t: 'The customer liked it' }, { i: '🤔', t: 'They have questions about it' }, { i: '👎', t: 'It did not convince them yet' }];
export const forRemoved = (d, now = Date.now()) => {
  const held = heldOf(d.opportunity, now)[0];
  return [{ i: '🤝', t: `The customer agreed it is out of scope${held ? ` (${held.title || 'session'}, ${day(held.date)})` : ''}` }, { i: '🔁', t: 'Another criterion covers it' }];
};

/** Why a POV ended the way it did. */
export function forOutcome(to, d) {
  const p = d?.row?.progress ?? {};
  if (to === 'won') return some([p.must && p.mustMet === p.must ? { i: '🎉', t: `All ${plural(p.must, 'must-have')} were met` } : null, { i: '🏆', t: 'The team preferred Checkmarx One' }, { i: '🤝', t: 'Good commercial agreement' }], 3);
  if (to === 'lost') return [{ i: '💰', t: 'Price' }, { i: '🏁', t: 'They chose a competitor' }, { i: '🧩', t: 'Something they need is missing' }, { i: '⏸️', t: 'No budget or project stopped' }];
  return [{ i: '⏸️', t: 'The customer paused the project' }, { i: '💰', t: 'No budget' }, { i: '🏁', t: 'They chose another product' }, { i: '🔇', t: 'The customer stopped answering' }, { i: '✍️', t: 'They bought without a POV' }];
}

/** A POV added late or cancelled in Salesforce: the reason, and what happened from what is recorded. */
export const forLate = () => [{ i: '🕰️', t: 'It ran before the team used Kendra' }, { i: '🔒', t: 'The tenant is already closed' }, { i: '⏸️', t: 'The customer paused the project' }, { i: '🏁', t: 'They chose another product' }];
export function forHappened(d, now = Date.now()) {
  const o = d.opportunity;
  const held = heldOf(o, now);
  const met = (o.criteria ?? []).filter((c) => c.status === 'met');
  return some([
    held.length ? { i: '🤝', t: `We held ${plural(held.length, 'session')}, the last on ${day(held[0].date)}.` } : null,
    met.length ? { i: '✅', t: `Shown to the customer: ${met.slice(0, 5).map((c) => c.title).join(', ')}.` } : null,
    { i: '👍', t: 'The scans were done and the results were shown to the customer.' },
    { i: '⏸️', t: 'The customer paused the project before the POV was finished.' },
    { i: '🔇', t: 'The customer stopped answering.' },
  ], 4);
}

/** Discovery, from what Salesforce and the POV already say. */
export function forDiscovery(key, d, now = Date.now()) {
  const o = d.opportunity;
  const sf = o.salesforce ?? {};
  const tools = Object.values(o.toolchain ?? {}).flatMap((v) => v?.tools ?? []);
  const who = [['Economic buyer', sf.economicBuyer], ['CISO', sf.ciso], ['Champion', sf.champion || sf.dtChampion]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  const from = {
    goals: [sf.priorities, sf.useCases],
    painPoints: [sf.painPoints, sf.painMetrics],
    currentTools: [tools.length ? tools.join(', ') : ''],
    languages: [o.toolchain?.languages],
    teamSize: [d.row?.live?.summary?.projects ? `${plural(d.row.live.summary.projects, 'project')} in the tenant` : ''],
    timeline: [sf.compelling, sf.closeDate ? `Closes on ${day(sf.closeDate)}` : ''],
    decisionProcess: [who.join('\n')],
    nextSteps: [lines(heldOf(o, now).find((s) => s.theirNext || s.ourNext)?.ourNext).join('\n')],
  }[key];
  return some((from ?? []).map((t) => ({ i: '☁️', t: typeof t === 'string' ? t.trim() : '' })), 2);
}

/** The first call, before Kendra knows anything: what customers usually say. */
export const forFirstCall = {
  pains: [{ i: '🌊', t: 'Too many false positives' }, { i: '🧰', t: 'Too many separate tools' }, { i: '🤖', t: 'Code written by AI is not checked' }, { i: '📋', t: 'An audit is coming' }, { i: '🐌', t: 'Scans are too slow' }],
  next: [{ i: '🛠️', t: 'Technical deep-dive with the AppSec team' }, { i: '🎯', t: 'Agree the success criteria' }, { i: '🖥️', t: 'Demo of Checkmarx One' }],
};

/** Why a manager takes a to-do off. */
export const forExcluded = () => [{ i: '🙅', t: 'Not needed for this POV' }, { i: '🤝', t: 'Agreed with the customer' }, { i: '✅', t: 'Already done outside Kendra' }, { i: '⏸️', t: 'The POV is waiting' }];

/** How a deal was won with no POV. */
export const forWonNoPov = () => [{ i: '🖥️', t: 'The demo was enough for the customer to decide' }, { i: '🔁', t: 'An existing customer added to what they already use' }, { i: '🤝', t: 'The partner ran the evaluation with the customer' }, { i: '💼', t: 'The customer decided on price and references' }];

/** Why a trial needs no POV here. */
export const forTrial = () => [{ i: '🧪', t: 'NFR licence' }, { i: '👯', t: 'Duplicate' }, { i: '🏠', t: 'Internal test' }, { i: '🤝', t: 'Partner trial' }, { i: '🏁', t: 'The trial is over' }];

/** The row of ideas under a box: `into` is the name of the field they go in. */
export function ideas(list, into) {
  if (!list?.length) return '';
  const short = (t) => (t.length > 120 ? `${t.slice(0, 117).trimEnd()}…` : t);
  return `<div class="ideas" role="group" aria-label="Suggestions: tap to use" data-into="${esc(into)}">${list.map((x) => `<button type="button" class="idea" data-idea="${esc(x.t)}"${x.set ? ` data-set="${esc(JSON.stringify(x.set))}"` : ''} title="${esc(x.t.length > 120 ? x.t : 'Tap to use it')}"><span aria-hidden="true">${x.i}</span> ${esc(short(x.t))}</button>`).join('')}</div>`;
}

/** One listener for every row of ideas, on the pages and in the dialogs. */
export function startIdeas() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.idea');
    if (!b) return;
    e.preventDefault();
    const row = b.parentElement;
    // The nearest place that has the field: the same criterion or update first, then the form.
    let box = row.parentElement;
    let f = null;
    while (box && !(f = box.querySelector(`[name="${CSS.escape(row.dataset.into)}"]`))) box = box.parentElement;
    if (!f || f.disabled || f.readOnly) return;
    const add = b.dataset.idea;
    const had = f.value.trimEnd();
    f.value = !had ? add : f.tagName === 'TEXTAREA' ? `${had}\n${add}` : `${had}; ${add}`;
    for (const [k, v] of Object.entries(JSON.parse(b.dataset.set ?? '{}'))) {
      const o = box.querySelector(`[name="${CSS.escape(k)}"]`) ?? f.form?.elements[k];
      if (o) o.value = v;
    }
    f.dispatchEvent(new Event('input', { bubbles: true }));
    f.focus();
    b.remove();
    if (!row.children.length) row.remove();
  });
}
