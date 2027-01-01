/**
 * Opportunities: one record for the whole life of a deal's technical win, from discovery to the POV's outcome.
 *
 *   discovery → technical → pov → completed → won | lost      (on_hold at any point)
 *
 * A POV is an opportunity with a Checkmarx One tenant attached (its API key, sealed). Everything else (stakeholders,
 * discovery, sessions, notes, tasks, success criteria) lives on the same record, so the dashboard, the emails and the
 * report all read one place. Every change is written to the record's history (who, when, what).
 */
import { todoKey } from './todo-exclude.js';
import { cleanToolchain, cleanPlan, toolchainFromSalesforce, catalogIdsOf, SF_OTHER } from './toolchain.js';
import { cleanApma } from './apma.js';
import { setContact } from './partner.js';
import { randomUUID } from 'node:crypto';
import { fail, text, dateOnly, httpUrl, email as cleanEmail, isoOrNull } from './db.js';
import { deriveConnection } from './cxone/endpoints.js';
import { cleanRates } from './value.js';
import { changesOf, extraChanges, mergeExtra, checkOpportunityUrl, checkTaskUrl, opportunityIdOf, taskUrlOf, MEDDIC_KEYS } from './salesforce.js';

export const STAGES = {
  first_call: 'First call',
  discovery: 'Discovery',
  technical: 'Technical sessions',
  pov: 'POV running',
  completed: 'POV completed',
  won: 'Won',
  lost: 'Lost',
  on_hold: 'On hold',
  cancelled: 'POV cancelled',
};
/**
 * What makes two criteria the same: an engine picked on its own is the same as another pick of it, or as the first
 * business-goal criterion testing that engine; a goal's criterion is itself (by goal and words); the team's own, by words.
 */
export function dupKey(c, all) {
  if (c.capabilityId) {
    const goalOne = all.find((x) => !x.capabilityId && x.capRef === c.capabilityId);
    return goalOne ? `id:${goalOne.id}` : `cap:${c.capabilityId}`;
  }
  if (c.capRef || c.goal) return all.find((x) => !x.capabilityId && x.capRef === c.capRef && x.capRef) === c ? `id:${c.id}` : `goal:${c.goal}|${String(c.title).trim().toLowerCase()}`;
  return `own:${String(c.title).trim().toLowerCase()}`;
}
/** A proof as kept on a criterion (src/evidence.js proofOf), its text and lists bounded. */
export function keepProof(p, seenAt = new Date().toISOString()) {
  return {
    seenAt,
    at: p.at ?? null,
    first: p.first ?? null,
    sentence: text(p.sentence, 400),
    source: text(p.source, 200),
    where: text(p.where, 200),
    refs: (p.refs ?? []).slice(0, 3).map((r) => ({ kind: text(r.kind, 20), id: text(r.id, 80), projectId: text(r.projectId, 80), project: text(r.project, 200), at: r.at ?? null, ...(Number.isFinite(r.findings) ? { findings: r.findings } : {}), ...(r.origin ? { origin: text(r.origin, 60) } : {}) })),
  };
}
/** A criterion's status in words: one the SE demonstrated says so, never passing for the customer's own result. */
/** "Shown to Priya Shah and Tom Lee", or '' when nobody is named. */
export const shownToText = (c) => {
  const n = (c?.shownTo ?? []).filter(Boolean);
  return n.length ? `Shown to ${n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]}` : '';
};
/**
 * A criterion's own record of what happened to it (planned, started, proven, shown, linked…), newest last. Only
 * events from now on are kept here; what came before is read back from the POV's history (criterionTimeline).
 */
export function track(c, kind, what, by = '', at = new Date().toISOString()) {
  (c.log ??= []).push({ at, by: by ?? '', kind, what: text(what, 300) });
  if (c.log.length > 60) c.log = c.log.slice(-60);
}

/**
 * When and how a criterion got where it is: its own log, and for what came before that log, the POV history's
 * lines that name it, the proof kept and the demo. Nothing is written: older criteria are read as they are.
 * Each: { at, by (a person's id, '' for Kendra), kind, what }.
 */
export function criterionTimeline(c, opp) {
  const own = c.log ?? [];
  const first = own.length ? own[0].at : null;
  const out = [];
  const title = String(c.title ?? '');
  if (title) {
    for (const h of opp?.history ?? []) {
      if (first && h.at >= first) continue;
      const w = String(h.what ?? '');
      if (!(w.includes(`"${title}"`) || w.startsWith(`Completed in the tenant: ${title} —`))) continue;
      const kind = /^Added /.test(w) ? 'added' : /^Completed in the tenant/.test(w) ? 'proven' : /linked scan/.test(w) ? 'linked' : /demonstrated by the SE/.test(w) ? 'demo' : /: .+ → /.test(w) ? 'status' : 'changed';
      out.push({ at: h.at, by: h.by ?? '', byName: h.byName, kind, what: w.replace(`"${title}": `, '').replace(`Completed in the tenant: ${title} — `, 'Proven in the tenant: ').replace(`Added success criterion "${title}"`, 'Added to the POV') });
    }
  }
  out.push(...own);
  // What the record holds but no line says (criteria from before either was kept).
  if (c.autoProof?.at && !out.some((e) => e.kind === 'proven' || e.kind === 'linked')) out.push({ at: c.autoProof.at, by: '', kind: 'proven', what: `Proven in the tenant: ${c.autoProof.sentence ?? ''}` });
  if (c.demo?.at && !out.some((e) => e.kind === 'demo')) out.push({ at: c.demo.at, by: '', kind: 'demo', what: `Demonstrated by the SE on ${c.demo.date}${c.demo.attendees ? ` to ${c.demo.attendees}` : ''}` });
  return out.filter((e) => e.at).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

export const statusText = (c) => (c.status === 'met' && c.proofType === 'demo' ? 'Demonstrated by the SE' : CRITERION_STATUS[c.status] ?? '');
/** The demonstration, in a line (when, where, seen by whom, the recording). */
export const demoText = (c) => {
  const d = c.proofType === 'demo' && c.status === 'met' ? c.demo : null;
  if (!d) return '';
  return ['Demonstrated by the SE', d.date && `on ${d.date}`, d.environment && `in ${d.environment}`, d.attendees && `seen by ${d.attendees}`, d.recordingUrl && `recording: ${d.recordingUrl}`].filter(Boolean).join(' ');
};
/** The Checkmarx side's POV team: the account manager, then the opportunity's SE, then any other SEs. */
export function povTeam(opp, owner, accountManager = '') {
  const internal = (opp.stakeholders ?? []).filter((p) => p.side === 'internal' && p.inDeck !== false);
  const same = (p) => owner?.email && p.email && p.email.toLowerCase() === owner.email.toLowerCase();
  // The account manager (as on the Portfolio): the POV team's, else a sponsor, else the one named in the FTR command
  // center (passed in), so the decks and mails name the same person as the Portfolio.
  const am = internal.find((p) => p.povRole === 'Account manager' && !same(p)) ?? internal.find((p) => p.povRole === 'Checkmarx sponsor' && !same(p)) ?? (accountManager ? { name: accountManager, title: 'Account Manager', email: '' } : null);
  const ses = internal.filter((p) => ['Solution engineer', 'Checkmarx technical lead'].includes(p.povRole) && p !== am && !same(p));
  return [am && { name: am.name, title: am.title || 'Account Manager', email: am.email }, owner && { name: owner.name, title: owner.title || 'Solution Engineer', email: owner.email }, ...ses.map((p) => ({ name: p.name, title: p.title || 'Solution Engineer', email: p.email }))].filter(Boolean);
}
export const CRITERION_STATUS = { not_started: 'Not started', in_progress: 'In progress', met: 'Completed successfully', not_met: 'Not met', na: 'Not applicable' };
export const SESSION_TYPES = { first_call: 'First call', discovery: 'Discovery', pre_pov: 'Pre-POV call', technical: 'Technical session', workshop: 'Workshop', launch: 'POV launch & setup', checkpoint: 'Follow-up meeting', followup_email: 'Follow-up email', gate: 'Approval gate', wrapup: 'Wrap-up call', readout: 'Readout' };
const HISTORY = 400;
const looseName = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '');

const strList = (v, n = 40, max = 120) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => text(x, max)).filter(Boolean).slice(0, n);

export class Opportunities {
  #db;
  #users;
  #catalog;

  /** Told of every change to an opportunity (the audit trail): ({ opp, actor, what }) => void. */
  onHistory = null;

  #bank = null;

  constructor(db, { users, catalog, bank = null }) {
    this.#bank = bank;
    this.#db = db;
    this.#users = users;
    this.#catalog = catalog;
  }

  #all() {
    return this.#db.read('opportunities', []);
  }

  #save(list) {
    this.#db.write('opportunities', list);
  }

  /** Every opportunity, raw (the server's own use: polling, scheduling). */
  raw() {
    return this.#all();
  }

  canView(user, opp) {
    return Boolean(user && opp && this.#users.visibleIds(user).has(opp.ownerId));
  }

  canEdit(user, opp, settings) {
    if (!user || !opp) return false;
    if (user.role === 'admin' || opp.ownerId === user.id) return true;
    return this.#users.can(user, 'opps.edit.team', settings) && this.#users.isBelow(user, opp.ownerId);
  }

  visible(user) {
    const ids = this.#users.visibleIds(user);
    return this.#all().filter((o) => ids.has(o.ownerId));
  }

  get(id) {
    return this.#all().find((o) => o.id === id) ?? null;
  }

  /** The tenant connection (with the API key): server side only. */
  connection(id) {
    const opp = this.get(id);
    if (!opp?.tenant) throw fail(404, 'This opportunity has no Checkmarx One tenant.');
    return deriveConnection(this.#db.open(opp.tenant.apiKey), opp.tenant.overrides ?? {});
  }

  create(actor, body, settings) {
    if (!this.#users.can(actor, 'opps.create', settings)) throw fail(403, 'Your role may not create opportunities.');
    const ownerId = body.ownerId && body.ownerId !== actor.id ? body.ownerId : actor.id;
    if (ownerId !== actor.id && !(this.#users.can(actor, 'opps.reassign', settings) && this.#users.isBelow(actor, ownerId))) throw fail(403, 'You can only give an opportunity to someone in your team.');
    const now = new Date().toISOString();
    const opp = {
      id: randomUUID(),
      ownerId,
      name: '',
      customer: '',
      stage: 'discovery',
      createdAt: now,
      updatedAt: now,
      createdBy: actor.id,
      salesforceUrl: '',
      sharepointUrl: '',
      amount: '',
      startDate: '',
      endDate: '',
      // The Salesforce close date as typed by the SE, for when no Salesforce report brings it in.
      closeDate: '',
      stakeholders: [],
      discovery: {},
      sessions: [],
      notes: [],
      tasks: [],
      criteria: [],
      tenant: null,
      mute: { until: null, projects: [], reason: '' },
      outcome: null,
      history: [],
    };
    applyFields(opp, body);
    // No customer typed: the opportunity stands in for it until the next Salesforce read puts in its account's name.
    if (!opp.customer && opportunityIdOf(opp.salesforceUrl)) {
      opp.customer = `Opportunity ${opportunityIdOf(opp.salesforceUrl)}`;
      opp.customerFromSf = true;
    }
    if (!opp.customer) throw fail(400, 'Give the customer name.');
    opp.name ||= opp.customer;
    log(opp, actor, `Created the opportunity (${STAGES[opp.stage]})`, this.onHistory);
    // The business goals the SE chose come first: a capability's criterion joins one of them, never adds another.
    for (const g of Array.isArray(body.goalIds) ? body.goalIds.slice(0, 12) : []) this.#ensureGoal(opp, text(g, 60));
    for (const id of strList(body.capabilities, 200, 60)) this.#addCriterion(opp, { capabilityId: id }, actor);
    // From the wizard: each capability with its own priority, and criteria in the team's own words.
    for (const it of Array.isArray(body.criteria) ? body.criteria.slice(0, 200) : []) if (it?.capabilityId && this.#catalog.get(it.capabilityId)) this.#addCriterion(opp, { capabilityId: text(it.capabilityId, 60), priority: it.priority === 'nice' ? 'nice' : 'must' }, actor);
    for (const c of Array.isArray(body.custom) ? body.custom.slice(0, 50) : []) if (text(c?.title)) this.#addCriterion(opp, { title: c.title, category: 'custom', priority: c.priority === 'must' ? 'must' : 'nice' }, actor);
    if (opp.stage === 'pov') lockAtStart(opp);
    if (body.__draft) return opp;
    const all = this.#all();
    sameSalesforce(opp, all);
    all.push(opp);
    this.#save(all);
    return opp;
  }

  /** An opportunity built as `create` would, and not kept: the demo POV of presentation previews. */
  draft(actor, body, settings) {
    // Nothing of it is recorded anywhere either: its history goes nowhere while it is made.
    const sink = this.onHistory;
    this.onHistory = null;
    try {
      return this.create(actor, { ...body, __draft: true }, settings);
    } finally {
      this.onHistory = sink;
    }
  }

  /** Change an opportunity with `fn(opp)`; checked, stamped and logged. */
  mutate(actor, id, settings, fn) {
    const all = this.#all();
    const opp = all.find((o) => o.id === id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    if (!this.canEdit(actor, opp, settings)) throw fail(403, 'You can view this opportunity but not change it.');
    const result = fn(opp);
    opp.updatedAt = new Date().toISOString();
    opp.updatedBy = actor.id;
    this.#save(all);
    return result ?? opp;
  }

  // ——— Notes from the SE's manager: an action for the SE, done by the SE (with a reply), kept on the POV ———
  /** Whether someone may write a manager's note on a POV: an Admin, or anyone the POV's SE reports to (at any level). */
  canDirect(actor, opp) {
    return Boolean(actor && opp && actor.id !== opp.ownerId && (actor.role === 'admin' || this.#users.isBelow(actor, opp.ownerId)));
  }

  // ——— Updates: the one place people write about a POV. What the SE writes, their manager reviews. ———
  /** Who reviews what is written on a POV: the SE's manager (the nearest one still active). */
  reviewerOf(opp) {
    return this.#users.chain(opp?.ownerId).find((u) => u.active !== false) ?? null;
  }

  /** The updates on a POV its manager has not looked at yet, oldest first. */
  toReview(opp) {
    const open = (kind) => (x) => (x.review?.open ? [{ id: x.id, kind, at: kind === 'ask' ? x.doneAt ?? x.at : x.at, by: kind === 'ask' ? x.doneBy : x.by, text: kind === 'ask' ? `${x.reply || 'Done'} (you asked: “${x.text.slice(0, 80)}”)` : x.text }] : []);
    return [...(opp.notes ?? []).flatMap(open('note')), ...(opp.managerNotes ?? []).flatMap(open('ask'))].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }

  /** The manager (or anyone above) has read an update: it leaves their to-do. */
  reviewUpdate(actor, id, itemId, settings) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    if (!this.canDirect(actor, opp)) throw fail(403, 'Only the SE’s manager (or someone above them) reviews an update.');
    const find = (o) => [...(o.notes ?? []), ...(o.managerNotes ?? [])].find((x) => x.id === itemId);
    if (!find(opp)) throw fail(404, 'No such update.');
    if (!find(opp).review?.open) return find(opp);
    return this.mutate({ ...actor, role: 'admin' }, id, settings, (o) => {
      const x = find(o);
      x.review = { at: new Date().toISOString(), by: actor.id, byName: actor.name ?? '' };
      log(o, actor, `Read the update “${String(x.reply || x.text).slice(0, 120)}”`, this.onHistory);
      return x;
    });
  }

  addManagerNote(actor, id, body, settings) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    if (!this.canDirect(actor, opp)) throw fail(403, 'Only the SE’s manager (or someone above them) writes a manager’s note.');
    const t = text(body.text, 4000);
    if (!t) throw fail(400, 'Write what the SE should do.');
    const due = dateOnly(body.due) || '';
    return this.mutate({ ...actor, role: 'admin' }, id, settings, (o) => {
      const note = { id: randomUUID(), text: t, due, at: new Date().toISOString(), by: actor.id, byName: actor.name ?? '', done: false, doneAt: null, doneBy: '', reply: '' };
      (o.managerNotes ??= []).push(note);
      log(o, actor, `Manager’s note for the SE: “${t.slice(0, 120)}”${due ? ` (by ${due})` : ''}`, this.onHistory);
      return note;
    });
  }

  /** The SE marks a note done (or not) and replies; the writer may change its words or date. */
  /**
   * The SE says a to-do is done where Kendra cannot see it yet: in Salesforce (gone until the next Salesforce read
   * checks it again) or a support case raised for the tenant (gone for a week, while support disables it).
   */
  markTodoDone(actor, id, { key, kind, text: what = '' }, settings) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    if (actor.id !== opp.ownerId && !this.canDirect(actor, opp)) throw fail(403, 'Only the SE or their manager marks this done.');
    const k = text(key, 80);
    if (!k || !['sf', 'case'].includes(kind)) throw fail(400, 'Which to-do, and done where?');
    return this.mutate({ ...actor, role: 'admin' }, id, settings, (o) => {
      o.todoDone = { ...(o.todoDone ?? {}), [k]: { at: new Date().toISOString(), by: actor.id, kind } };
      log(o, actor, `Marked done ${kind === 'sf' ? 'in Salesforce (checked again at the next Salesforce read)' : '(support case raised to disable the tenant)'}: ${text(what, 200) || k}`, this.onHistory);
    });
  }
  /** A manager takes a to-do off the POV, saying why (it stays off until put back), or puts it back. */
  excludeTodo(actor, id, { key, reason, text: what = '' }, settings, { back = false } = {}) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    if (!this.canDirect(actor, opp)) throw fail(403, 'Only the SE’s manager (or someone above them) excludes a to-do.');
    const k = todoKey(text(key, 120));
    if (!/^[\w:. -]+$/.test(k) || ['__proto__', 'constructor', 'prototype'].includes(k)) throw fail(400, 'Which to-do?');
    const was = opp.todoExcluded?.[k];
    if (back && !was) return opp;
    const why = text(reason, 500);
    if (!back && !why) throw fail(400, 'Give a reason: the SE sees it.');
    return this.mutate({ ...actor, role: 'admin' }, id, settings, (o) => {
      const all = { ...(o.todoExcluded ?? {}) };
      if (back) delete all[k];
      else all[k] = { at: new Date().toISOString(), by: actor.id, byName: actor.name ?? '', reason: why, text: text(what, 300) || k };
      if (Object.keys(all).length) o.todoExcluded = all;
      else delete o.todoExcluded;
      log(o, actor, back ? `Put the to-do back: ${was.text}` : `Excluded the to-do “${all[k].text}”: ${why}`, this.onHistory);
      return o;
    });
  }
  /** The one reason a closed POV's tenant goes on: it becomes the customer's production tenant. */
  setTenantProduction(actor, id, on, settings) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    if (actor.id !== opp.ownerId && !this.canDirect(actor, opp)) throw fail(403, 'Only the SE or their manager says this.');
    return this.mutate({ ...actor, role: 'admin' }, id, settings, (o) => {
      if (on) o.tenantProduction = { at: new Date().toISOString(), by: actor.id, byName: actor.name ?? '' };
      else delete o.tenantProduction;
      log(o, actor, on ? 'The tenant stays on after the POV: it becomes the customer’s production tenant' : 'The tenant is no longer kept for production: it is to be disabled', this.onHistory);
    });
  }
  answerManagerNote(actor, id, noteId, body, settings) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    const note = (opp.managerNotes ?? []).find((n) => n.id === noteId);
    if (!note) throw fail(404, 'No such note.');
    const isSe = actor.id === opp.ownerId;
    const isWriter = this.canDirect(actor, opp);
    if (!isSe && !isWriter) throw fail(403, 'Only the SE or their manager changes this note.');
    return this.mutate({ ...actor, role: 'admin' }, id, settings, (o) => {
      const n = o.managerNotes.find((x) => x.id === noteId);
      if ('reply' in body) n.reply = text(body.reply, 4000);
      if ('done' in body && Boolean(body.done) !== n.done) {
        n.done = Boolean(body.done);
        n.doneAt = n.done ? new Date().toISOString() : null;
        n.doneBy = n.done ? actor.id : '';
        // Done by the SE: their manager sees what came of it. Reopened: nothing left to look at.
        if (n.done && isSe && this.reviewerOf(o)) n.review = { open: true };
        else delete n.review;
        log(o, actor, `${n.done ? 'Done' : 'Reopened'}: the manager’s note “${n.text.slice(0, 120)}”${n.reply ? ` — ${n.reply.slice(0, 160)}` : ''}`, this.onHistory);
      } else if ('reply' in body) log(o, actor, `Replied to the manager’s note “${n.text.slice(0, 80)}”: ${n.reply.slice(0, 160)}`, this.onHistory);
      if (isWriter && 'text' in body) {
        const t = text(body.text, 4000);
        if (!t) throw fail(400, 'Write what the SE should do.');
        n.text = t;
      }
      if (isWriter && 'due' in body) n.due = dateOnly(body.due) || '';
      return n;
    });
  }

  removeManagerNote(actor, id, noteId, settings) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    const note = (opp.managerNotes ?? []).find((n) => n.id === noteId);
    if (!note) throw fail(404, 'No such note.');
    if (!(actor.role === 'admin' || (note.by === actor.id && this.canDirect(actor, opp)))) throw fail(403, 'Only who wrote it (or an Admin) removes a manager’s note.');
    return this.mutate({ ...actor, role: 'admin' }, id, settings, (o) => {
      o.managerNotes = o.managerNotes.filter((n) => n.id !== noteId);
      log(o, actor, `Removed the manager’s note “${note.text.slice(0, 120)}”`, this.onHistory);
      return note;
    });
  }

  update(actor, id, body, settings) {
    return this.mutate(actor, id, settings, (opp) => {
      const before = { stage: opp.stage, ownerId: opp.ownerId, endDate: opp.endDate ?? '' };
      if (body.ownerId && body.ownerId !== opp.ownerId && this.sfSeOf(opp)) throw fail(409, `The SE comes from Salesforce (the POV task is assigned to ${this.sfSeOf(opp).name}): assign the task to someone else in Salesforce, and the next Get Salesforce data brings it here.`);
      if (body.ownerId && body.ownerId !== opp.ownerId) {
        if (!(this.#users.can(actor, 'opps.reassign', settings) && this.#users.isBelow(actor, body.ownerId, { self: true }))) throw fail(403, 'You can only give an opportunity to someone in your team.');
        opp.ownerId = body.ownerId;
        log(opp, actor, `Handed over to ${this.#users.get(body.ownerId)?.name ?? 'someone else'}`, this.onHistory);
      }
      const sfBefore = opp.salesforceUrl ?? '';
      const changed = applyFields(opp, body);
      if ((opp.salesforceUrl ?? '') !== sfBefore) sameSalesforce(opp, this.#all());
      if (opp.stage !== before.stage) {
        log(opp, actor, `Stage: ${STAGES[before.stage]} → ${STAGES[opp.stage]}`, this.onHistory);
        if (opp.stage === 'pov' && !opp.startDate) opp.startDate = new Date().toISOString().slice(0, 10);
        if (['won', 'lost', 'cancelled'].includes(opp.stage)) opp.outcome = { result: opp.stage, reason: text(body.outcomeReason, 1000), closedAt: new Date().toISOString() };
        // Revived after it was cancelled: the cancellation is kept in its record, and it runs on its new dates.
        if (before.stage === 'cancelled' && opp.stage !== 'cancelled') {
          opp.revivals = [...(opp.revivals ?? []), { cancelledAt: opp.outcome?.closedAt ?? null, reason: opp.outcome?.reason ?? '', revivedAt: new Date().toISOString(), by: actor.id, startDate: opp.startDate, endDate: opp.endDate }].slice(-20);
          opp.outcome = null;
          if (opp.povCancel) {
            opp.povCancels = [...(opp.povCancels ?? []), opp.povCancel].slice(-10);
            delete opp.povCancel;
          }
          log(opp, actor, `Revived the POV${opp.startDate || opp.endDate ? ` (${opp.startDate || '…'} to ${opp.endDate || '…'})` : ''}`, this.onHistory);
        }
      }
      if (opp.stage === 'pov' && before.stage !== 'pov') {
        // The POV starts: what it is judged on is locked from here — its must-haves and its end date as agreed.
        lockAtStart(opp);
      } else if (opp.stage === 'pov' && (opp.endDate ?? '') !== before.endDate) {
        moveEnd(opp, actor, before.endDate, body.endReason, this.onHistory);
      }
      if (changed.includes('povResult')) log(opp, actor, opp.povResult ? `Marked the POV ${opp.povResult}` : 'Cleared the POV result', this.onHistory);
      const rest = changed.filter((k) => k !== 'povResult');
      if (rest.length) log(opp, actor, `Changed ${rest.join(', ')}`, this.onHistory);
    });
  }

  /**
   * Salesforce report rows for opportunities (from a dropped file or the report mailbox), all saved at once.
   * @param {Array<{ id: string, rec: object }>} list
   * @returns {Map<string, string[]>} what changed on each
   */
  /** The Kendra person Salesforce names as the POV's SE (the POV task's Assigned To), or null. */
  sfSeOf(opp) {
    const name = String(opp?.salesforce?.se ?? '').trim();
    if (!name) return null;
    const hits = this.#users.list().filter((u) => u.active !== false && looseName(u.name) === looseName(name));
    return hits.length === 1 ? hits[0] : null;
  }

  setSalesforce(list, meta, byName) {
    const all = this.#all();
    const out = new Map();
    const now = new Date().toISOString();
    for (let { id, rec } of list) {
      const opp = all.find((o) => o.id === id);
      if (!opp) continue;
      // A POV that is over (completed, won, lost or cancelled) takes one Salesforce read after it closed, then is left
      // as it is; back in action (an active stage again in Kendra), it is read as any other.
      if (sfHolds(opp, rec.stage)) {
        if (sfHeld(opp)) {
          // Left as it is, but for its name and owner: what it is called is Salesforce's everywhere, closed or not
          // (a POV closed before Kendra took the name gets it once).
          const ch = [];
          // Its POV and Demo tasks, what is written on them, its stage and the report's own extra columns too: a task added
          // in Salesforce after the deal closed changes what is asked at once. Nothing set in Kendra is touched.
          ch.push(...heldUpdate(opp, rec, meta, now));
          const nm = text(rec.name ?? '', 200).trim();
          if (nm && nm !== opp.name) {
            ch.push(`Opportunity name: ${opp.name || '—'} → ${nm}`);
            opp.name = nm;
          }
          const owner = text(rec.owner ?? '', 120).trim();
          if (nm || owner) opp.salesforce = { ...(opp.salesforce ?? {}), ...(nm ? { name: nm } : {}), ...(owner ? { owner } : {}) };
          opp.sfNamedAt = now;
          if (ch.length) {
            const what = text(`Salesforce: ${ch.join(' · ')} (from Salesforce)`, 400);
            (opp.history ??= []).push({ at: now, by: '', byName, what });
            this.onHistory?.({ opp, actor: null, what });
            if (opp.history.length > HISTORY) opp.history = opp.history.slice(-HISTORY);
          }
          out.set(id, ch);
          continue;
        }
        opp.sfHeldAt = now;
      } else if (opp.sfHeldAt) delete opp.sfHeldAt;
      const before = opp.salesforce ?? null;
      // A report changes only the columns it has: a narrower report keeps what an earlier one brought in.
      const merged = { ...rec };
      if (before && meta.columns) for (const k of Object.keys(before)) if (!meta.columns.includes(k) && !(k in merged) && !['reportAt', 'importedAt', 'source', 'file', 'from'].includes(k)) merged[k] = before[k];
      if (!merged.id && before?.id) merged.id = before.id;
      // Two reports with the same field (Opportunity Type in the POV report, Type in the MEDDIC report): an empty cell
      // in one never wipes out what the other brought in, or each read would flip it back and forth.
      const kindOf = (cols) => (cols?.some((k) => MEDDIC_KEYS.includes(k)) ? 'meddic' : cols?.includes('trialStatus') ? 'trials' : cols?.some((k) => ['subject', 'taskStatus', 'taskId'].includes(k)) ? 'pov' : 'report');
      const kind = kindOf(meta.columns);
      const kept = [];
      if (before) for (const k of Object.keys(merged)) {
        const empty = merged[k] === '' || merged[k] === null || merged[k] === undefined;
        const had = before[k] !== '' && before[k] !== null && before[k] !== undefined && !(typeof before[k] === 'object' && !Array.isArray(before[k]) && !Object.keys(before[k]).length);
        const src = before.from?.[k];
        if (empty && had && src?.kind && src.kind !== kind) {
          merged[k] = before[k];
          kept.push(k);
        }
      }
      const given = rec.extra;
      rec = merged;
      const extra = mergeExtra(before?.extra, given, kind);
      if (Object.keys(extra).length) rec.extra = extra;
      else delete rec.extra;
      const changes = [...changesOf(before, rec), ...extraChanges(before?.extra, rec.extra)];
      // When MEDDIC was last read: the MEDDIC gate acts only on a fresh read.
      const meddicAt = meta.columns?.some((k) => MEDDIC_KEYS.includes(k)) ? now : (before?.meddicAt ?? rec.meddicAt ?? null);
      // When the stage was last read: the MEDDIC gate holds a running POV whose opportunity is not far enough only on a fresh read.
      const stageAt = meta.columns?.includes('stage') ? now : (before?.stageAt ?? null);
      // Which file and which read each field came from: what Kendra says about a field can name its source.
      const from = { ...(before?.from ?? {}) };
      for (const k of meta.columns ?? []) if (!kept.includes(k)) from[k] = { file: text(meta.name ?? '', 200), at: now, kind };
      delete rec.from;
      opp.salesforce = { ...rec, meddicAt, ...(stageAt ? { stageAt } : {}), reportAt: meta.at ?? now, importedAt: now, source: meta.source, file: text(meta.name, 200), from };
      // Salesforce's own values fill Kendra's fields: the POV dates from the POV task, the closing quarter, the ACV.
      const kendra = [];
      const put = (k, v, label) => {
        if (v === undefined || v === null || v === '' || opp[k] === v) return;
        kendra.push(`${label}: ${opp[k] ?? '—'} → ${v}`);
        opp[k] = v;
      };
      put('startDate', /^\d{4}-\d{2}-\d{2}$/.test(rec.startDate ?? '') ? rec.startDate : '', 'Start');
      put('endDate', /^\d{4}-\d{2}-\d{2}$/.test(rec.endDate ?? '') ? rec.endDate : '', 'End');
      put('closeQuarter', /^\d{4}-Q[1-4]$/.test(rec.closeQuarter ?? '') ? rec.closeQuarter : '', 'Closing quarter');
      // Emptied in Salesforce: emptied in Kendra too, when what Kendra had came from Salesforce (never a typed value).
      for (const [k, label] of [['startDate', 'Start'], ['endDate', 'End'], ['closeQuarter', 'Closing quarter']]) {
        if (meta.columns?.includes(k) && !rec[k] && before?.[k] && opp[k] === before[k]) {
          kendra.push(`${label}: ${opp[k]} → — (emptied in Salesforce)`);
          opp[k] = '';
        }
      }
      if ('acvNew' in rec || 'acvUpsell' in rec) {
        const acv = Math.round((rec.acvNew || 0) + (rec.acvUpsell || 0));
        // Down to 0 too, when the ACV Kendra had came from Salesforce (so the POV page and Salesforce never disagree).
        const hadSf = Math.round((before?.acvNew || 0) + (before?.acvUpsell || 0));
        if (acv > 0 || (hadSf > 0 && opp.acv === hadSf)) put('acv', acv, 'ACV (USD)');
      }
      // The account manager always comes from Salesforce: the opportunity's owner. A different name replaces the one
      // on the POV team (its email too, as it was the other person's); the SE does not change it in Kendra.
      const am = String(rec.owner ?? '').trim();
      if (am) {
        // Only the account manager: a Checkmarx sponsor is another person, never renamed to the owner.
        const ex = (opp.stakeholders ?? []).find((p) => p.side === 'internal' && p.povRole === 'Account manager');
        if (!ex) {
          (opp.stakeholders ??= []).push({ id: randomUUID(), ...CLEANERS.stakeholders({ name: am, side: 'internal', povRole: 'Account manager', title: 'Account Manager', notify: false, invite: false }), fromSf: true });
          kendra.push(`Account manager: ${am}`);
        } else {
          if (looseName(ex.name) !== looseName(am)) {
            kendra.push(`Account manager: ${ex.name || '—'} → ${am}`);
            ex.name = text(am, 120);
            ex.email = '';
          }
          ex.fromSf = true;
        }
      }
      // The SE always comes from Salesforce: the POV task's Assigned To, when exactly one active person in Kendra has
      // that name. Nobody (or two people) by that name: the POV stays with its SE and the SFDC data tab says so.
      const se = this.sfSeOf(opp);
      if (se && se.id !== opp.ownerId) {
        kendra.push(`SE: ${this.#users.get(opp.ownerId)?.name ?? '—'} → ${se.name}`);
        opp.ownerId = se.id;
      }
      // The customer, when none was typed in New POV: the opportunity's account in Salesforce.
      if (opp.customerFromSf && String(rec.account ?? '').trim()) {
        kendra.push(`Customer: ${opp.customer} → ${text(rec.account, 160)}`);
        opp.customer = text(rec.account, 160);
        delete opp.customerFromSf;
      }
      // The opportunity's name: what the SE typed in New POV until Salesforce gives it, then Salesforce's.
      const sfName = text(rec.name ?? '', 200).trim();
      if (sfName && sfName !== opp.name) {
        kendra.push(`Opportunity name: ${opp.name || '—'} → ${sfName}`);
        opp.name = sfName;
      }
      // The POC task's link, from the report's Classic URL (or Activity ID): Salesforce's, in place of one typed.
      const taskLink = taskUrlOf(opp.salesforceUrl, rec.taskId);
      if (taskLink && taskLink !== opp.sfTaskUrl) {
        kendra.push(opp.sfTaskUrl ? 'SFDC task link: replaced by the POC task’s link from Salesforce' : 'SFDC task link: from Salesforce');
        opp.sfTaskUrl = taskLink;
      }
      // The POV task In Progress in Salesforce: the POV is running (a planned or on-hold POV moves to POV).
      if (/^in\s*progress/i.test(String(rec.taskStatus ?? '')) && ['first_call', 'discovery', 'technical', 'on_hold'].includes(opp.stage)) {
        kendra.push(`Stage: ${STAGES[opp.stage]} → ${STAGES.pov} (the POV task is In Progress)`);
        opp.stage = 'pov';
        if (!opp.startDate) opp.startDate = now.slice(0, 10);
      }
      // The toolchain, only while the POV has none: what the SE set stays as it is.
      const hasTools = opp.toolchain && (Object.values(opp.toolchain).some((v) => v?.tools?.length) || opp.toolchain.languages);
      const tc = hasTools ? null : toolchainFromSalesforce(rec);
      if (tc) {
        opp.toolchain = cleanToolchain(tc);
        kendra.push(`Toolchain: ${[...Object.values(tc).flatMap((v) => v?.tools ?? []), tc.languages].filter(Boolean).join(', ')}`);
      }
      // A newly filled “Other …” field: only where the POV has nothing for that part of its toolchain.
      else if (hasTools) {
        const more = toolchainFromSalesforce(rec) ?? {};
        for (const [key, field] of [['scm', 'scm'], ['ide', 'ide'], ['feedback', 'bugTracking'], ['cicd', 'build'], ['languages', 'languages']]) {
          const other = SF_OTHER[field];
          if (!rec[other] || rec[other] === before?.[other]) continue;
          const now = key === 'languages' ? more.languages : more[key]?.tools?.join(', ');
          const has = key === 'languages' ? opp.toolchain.languages : opp.toolchain[key]?.tools?.length;
          if (!now || has) continue;
          opp.toolchain[key] = key === 'languages' ? now : { ...opp.toolchain[key], tools: more[key].tools };
          kendra.push(`Toolchain: ${now}`);
        }
      }
      // Success criteria from Salesforce's technical details, on a POV not finished: the primary solution's engines as
      // must have, the secondary's as nice to have, and an integration for each tool of the customer's toolchain as
      // nice to have. Each once per POV: one the SE took out is not added back by a later read.
      if (!['completed', 'won', 'lost', 'cancelled'].includes(opp.stage)) {
        const added = this.#criteriaFromSalesforce(opp, rec);
        if (added.length) kendra.push(`Success criteria: ${added.join(', ')}`);
      }
      if (kendra.length) changes.push(...kendra.map((k) => `${k} (from Salesforce)`));
      const what = before ? (changes.length ? `Salesforce: ${changes.join(' · ')}` : '') : `Salesforce report linked${rec.stage ? ` (stage ${rec.stage})` : ''}${kendra.length ? ` · ${kendra.join(' · ')}` : ''}`;
      if (what) {
        (opp.history ??= []).push({ at: now, by: '', byName, what: text(what, 400) });
        this.onHistory?.({ opp, actor: null, what: text(what, 400) });
        if (opp.history.length > HISTORY) opp.history = opp.history.slice(-HISTORY);
      }
      if (sfName) opp.sfNamedAt = now;
      out.set(id, changes);
    }
    this.#save(all);
    return out;
  }

  /**
   * Criteria the tenant proves (completed scans with the engine, the pipeline, the AI actions…) are marked completed by
   * themselves, unless a person has set their status. Returns what was completed.
   * @param {Array<{ criterionId: string, evidence: string[] }>} found
   */
  autoComplete(id, found) {
    if (!found.length) return [];
    const all = this.#all();
    const opp = all.find((o) => o.id === id);
    if (!opp || ['won', 'lost', 'cancelled'].includes(opp.stage)) return [];
    const now = new Date().toISOString();
    const done = [];
    for (const { criterionId, evidence, proof = null } of found) {
      const c = (opp.criteria ?? []).find((x) => x.id === criterionId);
      if (!c || c.statusSource === 'manual' || !['not_started', 'in_progress'].includes(c.status)) continue;
      // What proved it, kept as it was seen: when, the line for the customer, the scans behind it, the API call, where.
      Object.assign(c, { status: 'met', statusSource: 'tenant', proofType: 'tenant', confirmedBy: '', confirmedAt: now, autoEvidence: evidence.slice(0, 5), autoProof: proof ? keepProof(proof, now) : null });
      track(c, 'proven', `Proven in the tenant: ${proof?.sentence || evidence[0] || 'seen in Checkmarx One'}`, '', now);
      (opp.history ??= []).push({ at: now, by: '', byName: 'Kendra', what: text(`Completed in the tenant: ${c.title} — ${evidence[0] ?? ''}`, 400) });
      this.onHistory?.({ opp, actor: null, what: text(`Completed in the tenant: ${c.title} — ${evidence[0] ?? ''}`, 400) });
      done.push(c.title);
    }
    if (!done.length) return [];
    if (opp.history.length > HISTORY) opp.history = opp.history.slice(-HISTORY);
    opp.updatedAt = now;
    this.#save(all);
    return done;
  }

  /**
   * Criteria the tenant completed before their proof was kept (before 1.0.107) get it now, from the next read that
   * proves them. Their status never changes here.
   */
  attachProofs(id, list) {
    if (!list.length) return 0;
    const all = this.#all();
    const opp = all.find((o) => o.id === id);
    if (!opp) return 0;
    let n = 0;
    const now = new Date().toISOString();
    for (const { criterionId, proof } of list) {
      const c = (opp.criteria ?? []).find((x) => x.id === criterionId);
      if (!c || c.status !== 'met' || c.statusSource !== 'tenant' || c.autoProof || !proof) continue;
      c.autoProof = keepProof(proof, now);
      n += 1;
    }
    if (n) this.#save(all);
    return n;
  }

  remove(actor, id, settings) {
    const opp = this.get(id);
    if (!opp || !this.canView(actor, opp)) throw fail(404, 'No such opportunity.');
    if (!this.canEdit(actor, opp, settings)) throw fail(403, 'You may not remove this opportunity.');
    this.#save(this.#all().filter((o) => o.id !== id));
    return opp;
  }

  /** Out of the live list, whole (back to the trials backlog): what the SE wrote goes with it, to come back. */
  takeOut(id) {
    const opp = this.get(id);
    if (opp) this.#save(this.#all().filter((o) => o.id !== id));
    return opp;
  }

  /** Back into the live list, as it was taken out. */
  putBack(opp) {
    if (!opp?.id || this.get(opp.id)) return null;
    this.#save([...this.#all(), opp]);
    return opp;
  }

  // ——— Tenant ———
  /** Another live opportunity already on this tenant, if any. */
  clash(connection, exceptId = null) {
    return this.#all().find((o) => o.id !== exceptId && o.tenant && o.tenant.tenant === connection.tenant && o.tenant.iamUrl === connection.iamUrl && !['won', 'lost', 'cancelled'].includes(o.stage)) ?? null;
  }

  setTenant(actor, id, { apiKey, overrides }, settings) {
    const connection = deriveConnection(apiKey, cleanOverrides(overrides));
    const clash = this.clash(connection, id);
    if (clash) throw fail(409, `Tenant "${connection.tenant}" is already on another opportunity${this.canView(actor, clash) ? ` ("${clash.name}")` : ''}.`);
    return this.mutate(actor, id, settings, (opp) => {
      const same = opp.tenant?.tenant === connection.tenant;
      opp.tenant = {
        tenant: connection.tenant,
        region: connection.region,
        regionLabel: connection.regionLabel,
        iamUrl: connection.iamUrl,
        baseUrl: connection.baseUrl,
        keyExpiresAt: connection.expiresAt,
        overrides: cleanOverrides(overrides),
        apiKey: this.#db.seal(connection.apiKey),
        addedAt: new Date().toISOString(),
        addedBy: actor.id,
      };
      if (['discovery', 'technical'].includes(opp.stage)) {
        log(opp, actor, `Stage: ${STAGES[opp.stage]} → ${STAGES.pov}`, this.onHistory);
        opp.stage = 'pov';
        opp.startDate ||= new Date().toISOString().slice(0, 10);
      }
      log(opp, actor, same ? 'Replaced the Checkmarx One API key' : `Connected Checkmarx One tenant "${connection.tenant}" (${connection.regionLabel})`, this.onHistory);
    });
  }

  removeTenant(actor, id, settings) {
    return this.mutate(actor, id, settings, (opp) => {
      if (!opp.tenant) return;
      log(opp, actor, `Disconnected tenant "${opp.tenant.tenant}" (its key deleted)`, this.onHistory);
      opp.tenant = null;
    });
  }

  setMute(actor, id, { until, projects, reason }, settings) {
    return this.mutate(actor, id, settings, (opp) => {
      opp.mute = { until: until === 'forever' ? 'forever' : isoOrNull(until), projects: strList(projects, 500, 80), reason: text(reason, 300) };
      log(opp, actor, opp.mute.until ? `Muted alerts ${opp.mute.until === 'forever' ? 'until unmuted' : `until ${opp.mute.until.slice(0, 16).replace('T', ' ')}`}` : opp.mute.projects.length ? `Muted ${opp.mute.projects.length} project(s)` : 'Unmuted alerts', this.onHistory);
    });
  }

  // ——— Lists on the record: stakeholders, sessions, notes, tasks, criteria ———
  upsertItem(actor, id, kind, item, settings) {
    const clean = CLEANERS[kind];
    if (!clean) throw fail(404, 'Unknown item.');
    return this.mutate(actor, id, settings, (opp) => {
      const list = (opp[kind] ??= []);
      const existing = item.id ? list.find((x) => x.id === item.id) : null;
      if (kind === 'stakeholders' && existing?.fromSf && opp.salesforce?.owner && 'name' in item && looseName(item.name) !== looseName(existing.name)) throw fail(409, 'The account manager comes from Salesforce (the opportunity owner): change the owner in Salesforce, and the next Get Salesforce data brings it here.');
      // Salesforce gives the one account manager (the opportunity's owner): no second one added beside it, and the one
      // from Salesforce keeps its role.
      const AMR = ['Account manager', 'Checkmarx sponsor'];
      if (kind === 'stakeholders' && opp.salesforce?.owner && !existing && (item.side ?? 'internal') === 'internal' && AMR.includes(item.povRole)) throw fail(409, `The account manager comes from Salesforce (the opportunity owner, ${opp.salesforce.owner}): change the owner in Salesforce.`);
      if (kind === 'stakeholders' && existing?.fromSf && opp.salesforce?.owner && 'povRole' in item && !AMR.includes(item.povRole)) throw fail(409, 'The account manager comes from Salesforce (the opportunity owner): its role stays Account manager.');
      if (kind === 'criteria' && !existing) return this.#addCriterion(opp, item, actor);
      const next = clean({ ...(existing ?? {}), ...item }, actor, existing);
      const what = describe(kind, next, existing);
      if (kind === 'criteria' && existing && existing.priority === 'must' && next.priority !== 'must') dropMust(opp, actor, existing, 'made nice to have', item.reason, this.onHistory);
      if (kind === 'criteria' && existing) trackChange(existing, next, actor);
      if (existing) Object.assign(existing, next);
      else list.push({ id: randomUUID(), ...next, ...(kind === 'notes' && actor.id && !this.canDirect(actor, opp) && this.reviewerOf(opp) ? { review: { open: true } } : {}) });
      log(opp, actor, what, this.onHistory);
      return existing ?? list[list.length - 1];
    });
  }

  /**
   * Success criteria from the customer, each with its business goal: one the POV has, one from the bank, or a new one
   * in the customer's words (`newGoals`: [{ key, title }]). Added like criteria typed in: not tied to a capability, so
   * the SE decides on the criteria page whether Kendra tracks each one automatically.
   */
  importCriteria(actor, id, items, newGoals, settings) {
    return this.mutate(actor, id, settings, (opp) => {
      opp.goals ??= [];
      for (const g of newGoals ?? []) {
        const title = text(g.title, 120);
        if (!title || opp.goals.some((x) => x.key === g.key || String(x.title).toLowerCase() === title.toLowerCase())) continue;
        opp.goals.push({ key: text(g.key, 60), title, statement: text(g.statement, 400), persona: '', driver: '', measures: [], own: true });
        log(opp, actor, `Added the business goal "${title}" (from the customer)`, this.onHistory);
      }
      const keyOf = (k) => (opp.goals.some((g) => g.key === k) ? k : '');
      const added = [];
      let skipped = 0;
      for (const it of (items ?? []).slice(0, 200)) {
        const before = opp.criteria.length;
        const c = this.#addCriterion(opp, { title: it.title, statement: it.statement, priority: it.priority, goal: keyOf(it.goal), category: 'custom', fromCustomer: true }, null);
        if (opp.criteria.length === before) {
          skipped += 1;
          continue;
        }
        track(c, 'added', `Imported from the customer's success criteria${c.goal ? ` (business goal ${c.goal})` : ''}`, actor.id);
        added.push(c);
      }
      if (added.length) log(opp, actor, `Imported ${added.length} success criteri${added.length === 1 ? 'on' : 'a'} from the customer`, this.onHistory);
      return { added: added.length, skipped, ids: added.map((c) => c.id) };
    });
  }

  removeItem(actor, id, kind, itemId, settings, { reason = '' } = {}) {
    if (!CLEANERS[kind]) throw fail(404, 'Unknown item.');
    return this.mutate(actor, id, settings, (opp) => {
      const item = (opp[kind] ?? []).find((x) => x.id === itemId);
      if (kind === 'stakeholders' && item?.fromSf && opp.salesforce?.owner) throw fail(409, 'The account manager comes from Salesforce (the opportunity owner): it stays on the POV team. Change the owner in Salesforce.');
      if (kind === 'criteria' && item?.priority === 'must') dropMust(opp, actor, item, 'removed', reason, this.onHistory);
      opp[kind] = (opp[kind] ?? []).filter((x) => x.id !== itemId);
      if (item) log(opp, actor, `Removed ${KIND_LABEL[kind]} "${item.title || item.name || item.text?.slice(0, 40) || ''}"`, this.onHistory);
    });
  }

  /**
   * What the POV is waiting on, as the SE records it: { owner: 'customer' | 'checkmarx', text, since, by }. While it is
   * set the POV is Blocked, saying who it waits on; a POV waiting on the customer is left out of the SE's "On schedule".
   * An empty text clears it (kept in the history, with how long it lasted).
   */
  setBlocker(actor, id, body, settings) {
    return this.mutate(actor, id, settings, (opp) => {
      const what = text(body?.text, 300);
      const was = opp.blocker ?? null;
      if (!what) {
        if (!was) return null;
        opp.blocker = null;
        opp.blockers = [...(opp.blockers ?? []), { ...was, cleared: new Date().toISOString().slice(0, 10), clearedBy: actor.id }].slice(-50);
        log(opp, actor, `No longer waiting on ${BLOCK_OWNER[was.owner]}: “${was.text}” (since ${was.since})`, this.onHistory);
        return null;
      }
      const owner = BLOCK_OWNER[body?.owner] ? body.owner : null;
      if (!owner) throw fail(400, 'Say who it waits on: the customer or Checkmarx.');
      const since = dateOnly(body?.since) || was?.since || new Date().toISOString().slice(0, 10);
      opp.blocker = { owner, text: what, since, by: actor.id };
      log(opp, actor, `Waiting on ${BLOCK_OWNER[owner]} since ${since}: “${what}”`, this.onHistory);
      return opp.blocker;
    });
  }

  /**
   * Criteria that are the same thing twice (one engine picked on its own and through a business goal, or the same
   * words twice) become one: the one furthest along is kept, with the goal, words, notes and demo of the others.
   */
  mergeDuplicates(actor, id, settings) {
    return this.mutate(actor, id, settings, (opp) => {
      const RANK = { met: 5, in_progress: 4, not_met: 3, na: 2, not_started: 1 };
      const groups = new Map();
      for (const c of opp.criteria ?? []) groups.set(dupKey(c, opp.criteria), [...(groups.get(dupKey(c, opp.criteria)) ?? []), c]);
      const gone = new Set();
      let merged = 0;
      for (const list of groups.values()) {
        if (list.length < 2) continue;
        const keep = [...list].sort((a, b) => (RANK[b.status] ?? 0) - (RANK[a.status] ?? 0) || Number(Boolean(b.demo)) - Number(Boolean(a.demo)) || Number(Boolean(b.capabilityId)) - Number(Boolean(a.capabilityId)))[0];
        for (const c of list) {
          if (c === keep) continue;
          if (!keep.capabilityId && c.capabilityId) keep.capabilityId = c.capabilityId;
          for (const k of ['goal', 'statement', 'test', 'benefit', 'milestone', 'refs', 'evidenceLink', 'due']) if (!keep[k] && c[k]) keep[k] = c[k];
          if (c.notes && !String(keep.notes ?? '').includes(c.notes)) keep.notes = [keep.notes, c.notes].filter(Boolean).join('\n');
          if (!keep.demo && c.demo) Object.assign(keep, { demo: c.demo, proofType: c.proofType });
          if (c.priority === 'must') keep.priority = 'must';
          gone.add(c.id);
          merged += 1;
        }
      }
      if (!merged) return { merged: 0 };
      opp.criteria = opp.criteria.filter((c) => !gone.has(c.id));
      log(opp, actor, `Merged ${merged} duplicate success criteri${merged === 1 ? 'on' : 'a'}`, this.onHistory);
      return { merged };
    });
  }

  /** A criterion as stored, from a request (the demo route uses it). */
  cleanCriterion(c, actor, existing) {
    return CLEANERS.criteria(c, actor, existing);
  }

  #addCriterion(opp, item, actor = null) {
    // A business goal's criterion keeps its own words; the capability that proves it in the tenant is its capRef.
    if (item.goal && item.fromGoal) {
      const ref = item.capabilityId ? this.#catalog.get(item.capabilityId) : null;
      const same = opp.criteria.find((c) => c.goal === item.goal && c.title === item.title);
      if (same) return same;
      // The engine is already a criterion (picked on its own, or by another goal): that one serves this goal too,
      // with the goal's words where it has none. One criterion per engine, never two.
      // (Only an engine picked on its own: a goal may test one engine in two ways, criteria 1.1 and 1.2.)
      const twin = ref ? opp.criteria.find((c) => c.capabilityId === ref.id) : null;
      if (twin) {
        if (!twin.goal && item.goal) {
          twin.goal = text(item.goal, 60);
          this.#ensureGoal(opp, twin.goal);
        }
        for (const k of ['statement', 'test', 'benefit', 'milestone', 'refs']) if (!twin[k] && item[k]) twin[k] = text(item[k], k === 'test' ? 1000 : k === 'benefit' ? 600 : 200);
        if (item.priority === 'must') twin.priority = 'must';
        return twin;
      }
      const crit = { id: randomUUID(), ...CLEANERS.criteria({ category: ref?.category ?? 'custom', ...item, capabilityId: '', capRef: ref?.id ?? '' }, actor) };
      this.#ensureGoal(opp, crit.goal);
      track(crit, 'added', `Added to the POV${crit.goal ? ` (business goal ${crit.goal})` : ''}`, actor?.id);
      opp.criteria.push(crit);
      if (actor) log(opp, actor, `Added success criterion "${crit.title}"`, this.onHistory);
      return crit;
    }
    const cap = item.capabilityId ? this.#catalog.get(item.capabilityId) : null;
    // Already there, as itself or as a business goal's criterion (capRef): no second one.
    const there = cap ? opp.criteria.find((c) => (c.capabilityId || c.capRef) === cap.id) : null;
    if (there) {
      if (item.priority === 'must') there.priority = 'must';
      return there;
    }
    // A criterion in the team's own words, the same words twice: once.
    if (!cap && item.title) {
      const t = text(item.title, 300).toLowerCase();
      const dup = opp.criteria.find((c) => !c.capabilityId && !c.capRef && String(c.title).toLowerCase() === t);
      if (dup) return dup;
    }
    // From the bank: the business goal it serves, the criterion in the customer's words, the test and the benefit.
    const b = cap && this.#bank ? this.#bank.forCapability(cap.id) : null;
    // Its goal only when the POV has that goal: picking an engine never adds a business goal nobody chose.
    const filled = b ? { goal: (opp.goals ?? []).some((g) => g.key === b.goal) ? b.goal : '', statement: b.title, test: b.test, benefit: b.benefit } : {};
    const crit = { id: randomUUID(), ...CLEANERS.criteria({ title: cap?.name, category: cap?.category ?? 'custom', ...filled, ...Object.fromEntries(Object.entries(item).filter(([, v]) => v !== '' && v !== undefined)), capabilityId: cap?.id ?? '' }, actor) };
    if (crit.goal) this.#ensureGoal(opp, crit.goal);
    if (!crit.title) throw fail(400, 'Give the success criterion a title.');
    track(crit, 'added', 'Added to the POV', actor?.id);
    opp.criteria.push(crit);
    if (actor) log(opp, actor, `Added success criterion "${crit.title}"`, this.onHistory);
    return crit;
  }

  /** The catalogue's capabilities a Salesforce solution names ("Cx1-SAST", "CxOne SCA; API Security"). */
  #capsOfSolution(value) {
    const caps = this.#catalog?.list?.() ?? [];
    const out = [];
    for (const part of String(value ?? '').split(/[;,/+]|\band\b/i)) {
      const w = part.toLowerCase().replace(/\b(cx ?1|cx ?one|checkmarx( one)?)\b[\s:-]*/g, '').replace(/[-_]+/g, ' ').trim();
      if (!w) continue;
      const hit = caps.find((c) => String(c.name ?? '').toLowerCase() === w) ?? caps.find((c) => (c.keywords ?? []).some((k) => String(k).toLowerCase() === w));
      if (hit && !out.includes(hit.id)) out.push(hit.id);
    }
    return out;
  }

  /** Adds the success criteria Salesforce's technical details call for (see setSalesforce); their titles. */
  #criteriaFromSalesforce(opp, rec) {
    opp.criteria ??= [];
    const done = new Set(opp.sfCriteria ?? []);
    const want = [
      ...this.#capsOfSolution(rec.primarySolution).map((id) => [id, 'must']),
      ...this.#capsOfSolution(rec.secondarySolution).map((id) => [id, 'nice']),
      ...catalogIdsOf(toolchainFromSalesforce(rec) ?? {}).map((id) => [id, 'nice']),
    ];
    const titles = [];
    for (const [capabilityId, priority] of want) {
      if (done.has(capabilityId) || !this.#catalog?.get?.(capabilityId)) continue;
      done.add(capabilityId);
      if (opp.criteria.some((c) => (c.capabilityId || c.capRef) === capabilityId)) continue;
      try {
        const crit = this.#addCriterion(opp, { capabilityId, priority }, null);
        titles.push(`${crit.title} (${priority === 'must' ? 'must have' : 'nice to have'})`);
      } catch {}
    }
    opp.sfCriteria = [...done];
    return titles;
  }

  /** The POV's business goal by its key, added from the bank when it is not there yet. */
  #ensureGoal(opp, key) {
    opp.goals ??= [];
    if (opp.goals.some((g) => g.key === key)) return;
    const g = this.#bank?.goal(key);
    if (g) opp.goals.push({ key: g.key, title: g.title, statement: g.statement ?? '', persona: g.persona ?? '', driver: g.driver ?? '', measures: g.measures ?? [] });
  }
}

/** A person's change to a criterion, in its own log: status, how it was shown and to whom, the evidence link. */
function trackChange(before, next, actor) {
  const by = actor?.id ?? '';
  if (before.status !== next.status) {
    const how = next.status === 'met' && next.confirmNote ? `: ${next.confirmNote}` : '';
    track(before, next.status === 'met' ? 'confirmed' : 'status', `${CRITERION_STATUS[before.status] ?? before.status} → ${CRITERION_STATUS[next.status] ?? next.status}${how}`, by);
  } else if (next.status === 'met' && (next.confirmNote ?? '') !== (before.confirmNote ?? '') && next.confirmNote) track(before, 'confirmed', `How it was shown: ${next.confirmNote}`, by);
  if (next.status === 'met' && String(before.shownTo ?? []) !== String(next.shownTo ?? []) && next.shownTo?.length) track(before, 'shown', shownToText(next), by);
  if (next.evidenceLink && next.evidenceLink !== before.evidenceLink) track(before, 'changed', `Evidence link: ${next.evidenceLink}`, by);
  if (next.title !== before.title && before.title) track(before, 'changed', `Renamed from “${before.title}”`, by);
  if ((next.capRef || '') !== (before.capRef || '') || (next.tracking || '') !== (before.tracking || '')) {
    if (next.capRef && next.tracking === 'auto') track(before, 'changed', `Tracked automatically: proven by ${next.capRef} in the tenant`, by);
    else if (next.tracking === 'manual') track(before, 'changed', 'Kept manual: completed by hand once shown', by);
  }
}

const KIND_LABEL = { stakeholders: 'stakeholder', sessions: 'session', notes: 'update', tasks: 'task', criteria: 'success criterion' };
function describe(kind, next, existing) {
  if (kind === 'criteria' && existing && existing.status !== next.status) return `"${next.title}": ${CRITERION_STATUS[existing.status]} → ${CRITERION_STATUS[next.status]}${next.shownTo?.length ? `, ${shownToText(next).replace(/^Shown/, 'shown')}` : ''}`;
  if (kind === 'criteria' && existing && String(existing.shownTo ?? []) !== String(next.shownTo ?? [])) return `"${next.title}": ${next.shownTo?.length ? shownToText(next) : 'no one named as shown to'}`;
  if (kind === 'tasks' && existing && !existing.done && next.done) return `Completed task "${next.title}"`;
  if (kind === 'notes') return `${existing ? 'Changed an update' : 'Wrote an update'}: “${next.text.slice(0, 120)}”`;
  const name = next.title || next.name || '';
  return `${existing ? 'Updated' : 'Added'} ${KIND_LABEL[kind]}${name ? ` "${name}"` : ''}`;
}

export const BLOCK_OWNER = { customer: 'the customer', checkmarx: 'Checkmarx' };

/** The POV starts: its must-haves and its end date as they are now are what it is measured against. */
function lockAtStart(opp) {
  opp.mustAtStart = (opp.criteria ?? []).filter((c) => c.priority === 'must').map((c) => c.id);
  opp.originalEndDate = opp.endDate || '';
  opp.endMoves = [];
  opp.lockedAt = new Date().toISOString();
}

/**
 * A running POV's end date changed. Setting the first one is not a move. On a POV that ran before this was kept, the
 * date it had when first moved is taken as the original (and said so: `originalEndSeen`).
 */
function moveEnd(opp, actor, from, reason, onHistory) {
  const to = opp.endDate ?? '';
  if (!from) {
    if (!opp.originalEndDate) opp.originalEndDate = to;
    return;
  }
  if (!opp.originalEndDate) {
    opp.originalEndDate = from;
    opp.originalEndSeen = true;
  }
  const why = text(reason, 300);
  opp.endMoves = [...(opp.endMoves ?? []), { at: new Date().toISOString(), by: actor.id, from, to, reason: why }].slice(-50);
  log(opp, actor, `Moved the end date ${from} → ${to || 'none'} (move ${opp.endMoves.length})${why ? `: ${why}` : ''}`, onHistory);
}

/**
 * A must-have of a running POV is dropped (made nice to have, or removed): only with the reason, kept on the POV and in
 * its history. A POV that ran before the must-haves were locked takes the ones it has now as its baseline.
 */
function dropMust(opp, actor, crit, how, reason, onHistory = null) {
  if (opp.stage !== 'pov') return;
  opp.mustAtStart ??= (opp.criteria ?? []).filter((c) => c.priority === 'must').map((c) => c.id);
  const why = text(reason, 300);
  if (why.length < 3) throw fail(409, `“${crit.title}” is a must-have of a running POV: say why it is ${how} (the customer agreed, it cannot be tested…).`);
  opp.mustChanges = [...(opp.mustChanges ?? []), { at: new Date().toISOString(), by: actor.id, criterionId: crit.id, title: crit.title, change: how, reason: why }].slice(-100);
  log(opp, actor, `Must-have “${crit.title}” ${how}: ${why}`, onHistory);
}

export const CLEANERS = {
  stakeholders: (s) => ({ name: text(s.name, 120), email: cleanEmail(s.email), title: text(s.title, 120), side: ['internal', 'partner'].includes(s.side) ? s.side : 'customer', povRole: text(s.povRole, 60), notify: s.notify !== false, inDeck: s.inDeck !== false, invite: s.invite !== false }),
  sessions: (s) => ({ date: dateOnly(s.date) || new Date().toISOString().slice(0, 10), type: SESSION_TYPES[s.type] ? s.type : 'technical', title: text(s.title, 200) || SESSION_TYPES[s.type] || 'Session', attendees: text(s.attendees, 1000), notes: text(s.notes, 20000), followUps: text(s.followUps, 4000), did: text(s.did, 8000), theirNext: text(s.theirNext, 4000), ourNext: text(s.ourNext, 4000), status: ['done', 'planned'].includes(s.status) ? s.status : '', time: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s.time ?? '')) ? s.time : '', minutes: [15, 30, 45, 60, 90, 120, 180].includes(Number(s.minutes)) ? Number(s.minutes) : 60 }),
  notes: (n, actor, existing) => ({ text: text(n.text, 20000), at: existing?.at ?? new Date().toISOString(), by: existing?.by ?? actor?.id ?? '', pinned: Boolean(n.pinned) }),
  tasks: (t, actor, existing) => ({ title: text(t.title, 300), due: dateOnly(t.due), done: Boolean(t.done), doneAt: t.done ? existing?.doneAt ?? new Date().toISOString() : null, assignee: text(t.assignee, 80) }),
  criteria: (c, actor, existing) => {
    const status = CRITERION_STATUS[c.status] ? c.status : 'not_started';
    const confirmed = status === 'met' && existing?.status !== 'met';
    return {
      capabilityId: text(c.capabilityId, 60),
      title: text(c.title, 300),
      category: text(c.category, 40) || 'custom',
      priority: c.priority === 'nice' ? 'nice' : 'must',
      status,
      notes: text(c.notes, 4000),
      evidenceLink: httpUrl(c.evidenceLink),
      keywords: strList(c.keywords, 20, 60).map((k) => k.toLowerCase()),
      engines: strList(c.engines, 20, 60).map((k) => k.toLowerCase()),
      origins: strList(c.origins, 20, 60).map((k) => k.toLowerCase()),
      due: dateOnly(c.due),
      // The story for the report: the business goal it serves, the criterion in the customer's words, what is
      // tested, what they gain, the milestone, and the customer's own tracker references.
      goal: text(c.goal, 60),
      statement: text(c.statement, 200),
      test: text(c.test, 1000),
      benefit: text(c.benefit, 600),
      milestone: text(c.milestone, 30),
      refs: text(c.refs, 120),
      capRef: text(c.capRef, 60),
      // Whether Kendra tracks it from the tenant: 'auto' (the SE accepted the capability Kendra read in its words),
      // 'manual' (the SE marks it completed by hand), '' (not decided, or picked from the catalogue).
      tracking: ['auto', 'manual'].includes(c.tracking) ? c.tracking : '',
      // Sent by the customer (imported), not picked from the catalogue.
      fromCustomer: Boolean(c.fromCustomer ?? existing?.fromCustomer),
      confirmedBy: confirmed ? actor?.id ?? '' : status === 'met' ? existing?.confirmedBy ?? '' : '',
      confirmedAt: confirmed ? new Date().toISOString() : status === 'met' ? existing?.confirmedAt ?? null : null,
      // How it was completed: in the customer's tenant, or demonstrated by the SE (their own environment).
      proofType: status === 'met' && (c.proofType ?? existing?.proofType) === 'demo' ? 'demo' : 'tenant',
      demo: cleanDemo(c.demo ?? existing?.demo ?? null, existing?.demo ?? null),
      // Who set the status: 'tenant' (completed by itself from the tenant's evidence) or 'manual' (a person). Once a
      // person sets it, Kendra never changes it again.
      // (Only autoComplete() sets 'tenant'; whatever a request sends for these fields is ignored.)
      statusSource: existing && status !== existing.status ? 'manual' : existing?.statusSource ?? '',
      autoEvidence: existing?.statusSource === 'tenant' && status === existing.status ? existing.autoEvidence ?? [] : [],
      autoProof: existing?.statusSource === 'tenant' && status === existing.status ? existing.autoProof ?? null : null,
      // Confirmed by the SE: how it was shown, when the tenant cannot prove it (a ticket created, an SSO sign-in…).
      confirmNote: status === 'met' ? text(c.confirmNote ?? existing?.confirmNote ?? '', 300) : '',
      // Who it was shown to (the customer's people, picked or typed): kept while it stays completed.
      shownTo: status === 'met' ? [...new Set((Array.isArray(c.shownTo) ? c.shownTo : existing?.shownTo ?? []).map((n) => text(n, 120)).filter(Boolean))].slice(0, 30) : [],
      // Not completed: why, what was shown instead, the alternative or the feedback for the product teams, and the
      // Salesforce support case. In the final presentation's appendix.
      notMet: status === 'not_met' ? cleanNotMet(c.notMet ?? existing?.notMet) : null,
    };
  },
};

function cleanNotMet(n) {
  if (!n || typeof n !== 'object') return null;
  const out = { reason: text(n.reason, 1000), shown: text(n.shown, 1000), alternative: text(n.alternative, 1000), caseUrl: httpUrl(n.caseUrl) };
  return Object.values(out).some(Boolean) ? out : null;
}
/** Criteria still open: neither completed, nor not met, nor not applicable. A POV is completed once there are none. */
export const openCriteria = (opp) => (opp.criteria ?? []).filter((c) => ['not_started', 'in_progress'].includes(c.status));

/** A demo session recorded against a criterion: when, where, who saw it, a recording link, an uploaded video. */
function cleanDemo(d, before) {
  if (!d) return null;
  return {
    date: dateOnly(d.date) || new Date().toISOString().slice(0, 10),
    environment: text(d.environment, 200),
    attendees: text(d.attendees, 1000),
    recordingUrl: httpUrl(d.recordingUrl),
    notes: text(d.notes, 4000),
    by: text(d.by ?? before?.by, 80),
    at: d.at ?? before?.at ?? new Date().toISOString(),
    // The video is set only by its upload (src/server.js), never from a request body.
    video: before?.video ?? null,
  };
}

const DISCOVERY_TEXT = ['goals', 'callDate', 'attendees', 'aiAssistants', 'currentTools', 'painPoints', 'languages', 'teamSize', 'timeline', 'decisionProcess', 'competition', 'environment', 'notes', 'nextSteps'];
const DISCOVERY_LISTS = ['scm', 'ci', 'tracking', 'ide', 'requested'];

/** Plain fields from a request body; returns what changed. */
/**
 * The Salesforce opportunity ID (in its link) is a POV's key: a new POV, or a link changed to one, may not take an
 * ID another POV has. POVs that already share one are left as they are.
 */
function sameSalesforce(opp, all) {
  const id = opportunityIdOf(opp.salesforceUrl).slice(0, 15);
  if (!id) return;
  const other = all.find((o) => o.id !== opp.id && opportunityIdOf(o.salesforceUrl).slice(0, 15) === id);
  if (other) throw fail(409, `Another POV has this Salesforce opportunity (${id}): ${other.customer}. Each opportunity ID belongs to one POV: open that one instead.`);
}

function applyFields(opp, b) {
  const changed = [];
  const locked = sfLockedKeys(opp);
  const set = (k, v) => {
    if (v !== undefined && opp[k] !== v && locked.includes(k)) throw fail(409, `${SF_LOCK_LABELS[k]} comes from Salesforce (${['acv', 'closeQuarter', 'closeDate', 'name'].includes(k) ? 'the opportunity' : 'the POV task'}): change it in Salesforce, and the next Get Salesforce data brings it here.`);
    if (v !== undefined && opp[k] !== v) {
      opp[k] = v;
      changed.push(k);
    }
  };
  if ('name' in b) set('name', text(b.name, 160));
  if ('customer' in b && text(b.customer, 160) && text(b.customer, 160) !== opp.customer) {
    set('customer', text(b.customer, 160));
    delete opp.customerFromSf;
  }
  if ('stage' in b && STAGES[b.stage]) {
    // Completed once every criterion has its evidence, or says why it was not completed.
    const open = b.stage === 'completed' && opp.stage !== 'completed' ? openCriteria(opp) : [];
    if (open.length) throw fail(409, `${open.length} success criteri${open.length === 1 ? 'on is' : 'a are'} still open (${open.slice(0, 3).map((c) => `“${c.title}”`).join(', ')}${open.length > 3 ? '…' : ''}): give each its evidence, or say why it was not completed, then mark the POV completed.`);
    set('stage', b.stage);
  }
  // A new or changed link is checked as the FTR command center checks it; one saved before stays as it is.
  if ('salesforceUrl' in b && String(b.salesforceUrl ?? '').trim() !== (opp.salesforceUrl ?? '')) set('salesforceUrl', checkOpportunityUrl(b.salesforceUrl));
  if ('sfTaskUrl' in b && String(b.sfTaskUrl ?? '').trim() !== (opp.sfTaskUrl ?? '')) set('sfTaskUrl', checkTaskUrl(b.sfTaskUrl));
  if ('sharepointUrl' in b) set('sharepointUrl', httpUrl(b.sharepointUrl));
  if ('startDate' in b) set('startDate', dateOnly(b.startDate));
  if ('endDate' in b) set('endDate', dateOnly(b.endDate));
  if ('closeDate' in b) set('closeDate', dateOnly(b.closeDate));
  // The quarter the deal is expected to close in, as Salesforce has it (given by the SE): "2027-Q1".
  // ACV in US dollars, as the SE gives it: 120000, "120K", "$1.2M" or "120,000". Empty clears it.
  if ('acv' in b) set('acv', acvOf(b.acv));
  // Who the SE's main technical contact is: the customer directly, or a partner (src/partner.js).
  if (b.techContact && typeof b.techContact === 'object') {
    const said = setContact(opp, b.techContact);
    if (said) changed.push(`main technical contact (${opp.techContact?.lead === 'partner' ? `partner: ${opp.techContact.partner || 'not named'}` : opp.techContact?.lead ? 'the SE, with the customer' : 'not said'})`);
  }
  if ('closeQuarter' in b) set('closeQuarter', /^\d{4}-Q[1-4]$/.test(String(b.closeQuarter ?? '')) ? String(b.closeQuarter) : '');
  if ('summary' in b && text(b.summary, 4000) !== opp.summary) {
    set('summary', text(b.summary, 4000));
    opp.summaryAt = new Date().toISOString();
  }
  if (b.valueRates && typeof b.valueRates === 'object') {
    opp.valueRates = cleanRates(b.valueRates);
    changed.push('value rates');
  }
  if ('reportStyle' in b && ['', 'classic', 'team'].includes(b.reportStyle)) set('reportStyle', b.reportStyle);
  if ('deckTemplateId' in b) set('deckTemplateId', text(b.deckTemplateId, 80));
  if ('povResult' in b && ['', 'successful', 'unsuccessful'].includes(b.povResult)) set('povResult', b.povResult);
  // Left out of Insights (a test, an internal or a demo POV): it stays on the Portfolio, nothing in Insights counts it.
  if ('insightsOff' in b) set('insightsOff', b.insightsOff === true);
  if (Array.isArray(b.goals)) {
    opp.goals = b.goals
      .slice(0, 12)
      .map((g) => ({ key: text(g.key, 60) || text(g.title, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: text(g.title, 160), statement: text(g.statement, 400), persona: text(g.persona, 160), driver: text(g.driver, 40), measures: (Array.isArray(g.measures) ? g.measures : []).slice(0, 12).map((m) => text(m, 400)).filter(Boolean) }))
      .filter((g) => g.title);
    changed.push('business goals');
  }
  if (b.toolchain && typeof b.toolchain === 'object') {
    opp.toolchain = cleanToolchain(b.toolchain);
    changed.push('toolchain');
  }
  if (b.plan && typeof b.plan === 'object') {
    opp.plan = cleanPlan({ ...(opp.plan ?? {}), ...b.plan });
    changed.push('POV plan');
  }
  if ('apma' in b) {
    opp.apma = b.apma ? cleanApma({ ...b.apma, file: b.apma.file ?? opp.apma?.file }) : null;
    changed.push('APMA assessment');
  }
  if (b.discovery && typeof b.discovery === 'object') {
    const d = { ...(opp.discovery ?? {}) };
    for (const k of DISCOVERY_TEXT) if (k in b.discovery) d[k] = text(b.discovery[k], 20000);
    for (const k of DISCOVERY_LISTS) if (k in b.discovery) d[k] = strList(b.discovery[k], 100, 80);
    opp.discovery = d;
    changed.push('discovery');
  }
  return changed.filter((k) => !['stage'].includes(k));
}

function cleanOverrides(o) {
  const out = {};
  for (const k of ['baseUrl', 'iamUrl', 'tenant']) if (o?.[k]) out[k] = text(o[k], 300);
  return out;
}

/** An annual contract value in whole US dollars, from what people type ("120K", "$1.2M", "120,000"), or null. */
export function acvOf(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v < 1e10 ? Math.round(v) : null;
  const m = String(v).trim().replace(/[$,\s]|usd/gi, '').match(/^(\d+(?:\.\d+)?)([kKmM]?)$/);
  if (!m) throw fail(400, 'Give the ACV in US dollars, for example 120K, 1.2M or 120000.');
  const n = Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] ?? 1);
  if (n >= 1e10) throw fail(400, 'That ACV is too large.');
  return Math.round(n);
}

function log(opp, actor, what, sink = null) {
  (opp.history ??= []).push({ at: new Date().toISOString(), by: actor?.id ?? '', what: text(what, 400) });
  sink?.({ opp, actor, what: text(what, 400) });
  if (opp.history.length > HISTORY) opp.history = opp.history.slice(-HISTORY);
}

/** Every word the opportunity holds (for keyword evidence). */
export function wordsOf(opp) {
  const d = opp.discovery ?? {};
  return [
    ...Object.values(d).flat(),
    ...(opp.sessions ?? []).flatMap((s) => [s.title, s.notes, s.followUps]),
    ...(opp.notes ?? []).map((n) => n.text),
    ...(opp.criteria ?? []).map((c) => c.notes),
  ].join('\n');
}

/** Success-criteria progress: met of those that count (not "not applicable"), must-haves apart. */
export function progressOf(opp) {
  const counted = (opp.criteria ?? []).filter((c) => c.status !== 'na');
  const met = counted.filter((c) => c.status === 'met').length;
  const must = counted.filter((c) => c.priority === 'must');
  const mustMet = must.filter((c) => c.status === 'met').length;
  const demonstrated = counted.filter((c) => c.status === 'met' && c.proofType === 'demo').length;
  return { demonstrated, inTenant: met - demonstrated, total: counted.length, met, percent: counted.length ? Math.round((100 * met) / counted.length) : 0, must: must.length, mustMet, notMet: counted.filter((c) => c.status === 'not_met').length, inProgress: counted.filter((c) => c.status === 'in_progress').length };
}

/** An opportunity as the page gets it: never the API key. */
/**
 * FTR status: which of Fusion, Triage and Remediation were success criteria, and which of those were completed.
 *   letters  'F', 'T', 'R' for each completed, in that order ('FT', 'FTR', …)
 *   state    'done' some completed · 'none' criteria but none completed (a red ✕) · 'na' none of the three a criterion
 */
const FTR = [['F', 'fusion'], ['T', 'ai-triage'], ['R', 'ai-remediation']];
export function ftrOf(opp) {
  const crit = (opp.criteria ?? []).filter((c) => c.status !== 'na');
  const of = (cap) => crit.filter((c) => c.capabilityId === cap || c.capRef === cap);
  const asked = FTR.filter(([, cap]) => of(cap).length);
  if (!asked.length) return { state: 'na', letters: '', asked: '' };
  const letters = asked.filter(([, cap]) => of(cap).some((c) => c.status === 'met')).map(([l]) => l).join('');
  return { state: letters ? 'done' : 'none', letters, asked: asked.map(([l]) => l).join('') };
}
/** The opportunity's Salesforce id (its first 15 characters), from its link: '' for none. */
export const sfOppIdOf = (opp) => opportunityIdOf(opp?.salesforceUrl).slice(0, 15);

export function publicOpp(opp) {
  if (!opp) return null;
  const { tenant, ...rest } = opp;
  const sfLocked = sfLockedKeys(opp);
  if (!tenant) return { ...rest, sfLocked, tenant: null };
  const { apiKey, overrides, ...t } = tenant;
  return { ...rest, sfLocked, tenant: t };
}
/**
 * The fields Salesforce gives a POV (from the last Get Salesforce data): kept as Salesforce has them and not edited
 * in Kendra, as the next read would bring Salesforce's value back. Changed in Salesforce.
 */
const HELD_KEYS = ['stage', 'closeDate', 'techStatus', 'taskComments'];
const HELD_TASK = ['subject', 'taskId', 'taskStatus', 'taskComments', 'startDate', 'endDate', 'povTasks', 'demoTask', 'rfpTask'];
/** A read of a POV that is over: what Salesforce says of its tasks and its new columns, on `salesforce` only. */
function heldUpdate(opp, rec, meta, now) {
  const before = opp.salesforce ?? {};
  const cols = meta.columns ?? [];
  const sf = { ...before };
  const pov = cols.includes('subject');
  // Demo and RFP tasks are in the record only when the file has such rows at all (src/salesforce.js).
  if (pov) {
    for (const k of HELD_TASK) {
      if (k in rec) sf[k] = rec[k];
      else if (cols.includes(k)) delete sf[k];
    }
  }
  for (const k of HELD_KEYS) if (rec[k] && cols.includes(k)) sf[k] = rec[k];
  const kind = pov ? 'pov' : cols.some((k) => MEDDIC_KEYS.includes(k)) ? 'meddic' : cols.includes('trialStatus') ? 'trials' : 'report';
  const extra = mergeExtra(before.extra, rec.extra, kind);
  if (Object.keys(extra).length) sf.extra = extra;
  else delete sf.extra;
  const from = { ...(before.from ?? {}) };
  for (const k of [...(pov ? HELD_TASK : []), ...HELD_KEYS]) if (cols.includes(k) && (k in rec || pov)) from[k] = { file: text(meta.name ?? '', 200), at: now, kind };
  opp.salesforce = { ...sf, from, importedAt: now };
  const out = [...changesOf(before, sf), ...extraChanges(before.extra, sf.extra)];
  const task = taskUrlOf(opp.salesforceUrl, sf.taskId);
  if (task && task !== opp.sfTaskUrl) {
    opp.sfTaskUrl = task;
    out.push('SFDC task link: from Salesforce');
  }
  if (pov && 'demoTask' in sf && Boolean(before.demoTask) !== Boolean(sf.demoTask)) out.push(`Demo task: ${sf.demoTask ? sf.demoTask.status || 'added' : 'gone'}`);
  return out;
}
/** The stages of a POV that is over: Salesforce reads it once after it closed, then leaves it be. */
export const SF_CLOSED = ['completed', 'won', 'lost', 'cancelled'];
/** Salesforce's stage says the deal is closed (Closed Won, Closed Lost, Won, Lost). */
export const sfStageClosed = (stage) => /closed|^\s*(won|lost)\b/i.test(String(stage ?? ''));
/** Whether a POV is left as it is by Salesforce reads: won, lost or cancelled; a completed one only once Salesforce has
 *  closed its deal too (until then its stage is still read, so a later Closed Won or Lost is seen). */
export const sfHolds = (opp, sfStage = opp?.salesforce?.stage) => ['won', 'lost', 'cancelled'].includes(opp?.stage) || (opp?.stage === 'completed' && sfStageClosed(sfStage));
export const sfHeld = (opp) => Boolean(opp?.sfHeldAt) && sfHolds(opp);
/** A POV that is over but still asked about at every read: 90 days after it closed, and a year while its POV or Demo task
 *  is missing (or cancelled) in Salesforce. One that was cancelled or lost has nothing to wait for. */
export function sfWatched(opp, now = Date.now()) {
  if (!sfHeld(opp) || !['won', 'completed'].includes(opp.stage)) return false;
  const days = (now - Date.parse(opp.sfHeldAt)) / 86_400_000;
  const sf = opp.salesforce ?? {};
  return days < 90 || (days < 365 && (!sf.subject || /^\s*cancel/i.test(sf.taskStatus ?? '') || !sf.demoTask));
}
export const SF_LOCK_LABELS = { closeDate: 'The close date', accountManager: 'The account manager', name: 'The opportunity name', sfTaskUrl: 'The SFDC task link', startDate: 'POV start', endDate: 'POV end', closeQuarter: 'Closing quarter', acv: 'ACV' };
export function sfLockedKeys(opp) {
  const sf = opp?.salesforce;
  if (!sf) return [];
  const out = [];
  if (String(sf.name ?? '').trim()) out.push('name');
  if (/^00T[A-Za-z0-9]{12}/.test(sf.taskId ?? '')) out.push('sfTaskUrl');
  if (/^\d{4}-\d{2}-\d{2}$/.test(sf.startDate ?? '')) out.push('startDate');
  if (/^\d{4}-\d{2}-\d{2}$/.test(sf.endDate ?? '')) out.push('endDate');
  if (/^\d{4}-Q[1-4]$/.test(sf.closeQuarter ?? '')) out.push('closeQuarter');
  // The close date shown everywhere is Salesforce's once it has one: a typed one would only be hidden by it.
  if (/^\d{4}-\d{2}-\d{2}$/.test(sf.closeDate ?? '')) out.push('closeDate');
  if ((sf.acvNew || 0) + (sf.acvUpsell || 0) > 0) out.push('acv');
  // The account manager: the opportunity's owner (on the POV team, not a field of the POV).
  if (String(sf.owner ?? '').trim()) out.push('accountManager');
  return out;
}

export function isMuted(opp, now = Date.now()) {
  const u = opp?.mute?.until;
  return u === 'forever' || (u && Date.parse(u) > now);
}

/**
 * The check-ins still to come of a POV planned before 1.0.244 (two "Check-in call" meetings a week), as a follow-up
 * meeting and a follow-up email each week: in each week the first stays a meeting, the next ones become follow-up
 * emails. Only check-ins in the future with no details at all are touched (hasDetails). Returns the ones that change.
 */
// A check-in with anything written on it (notes, what was done, next steps, follow-ups, attendees, its own title, notes
// sent) is the SE's and is never converted.
const GENERIC_CHECKIN = /^(check-in call|checkpoint|check-in|follow-up meeting)?$/i;
export const hasDetails = (x) => Boolean(x.did || x.notes || x.theirNext || x.ourNext || x.followUps || x.attendees || x.notesSentAt || !GENERIC_CHECKIN.test(String(x.title ?? '').trim()));

export function followupSplit(sessions, today = new Date().toISOString().slice(0, 10)) {
  const weekOf = (d) => {
    const t = new Date(`${d}T12:00:00Z`);
    const monday = new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 86_400_000);
    return monday.toISOString().slice(0, 10);
  };
  const open = (sessions ?? [])
    .filter((x) => x.type === 'checkpoint' && x.date >= today && x.status !== 'done' && !hasDetails(x))
    .sort((a, b) => a.date.localeCompare(b.date));
  const byWeek = new Map();
  for (const x of open) byWeek.set(weekOf(x.date), [...(byWeek.get(weekOf(x.date)) ?? []), x]);
  // A week that already has a follow-up email keeps all its check-ins as meetings.
  const hasEmail = new Set((sessions ?? []).filter((x) => x.type === 'followup_email').map((x) => weekOf(x.date)));
  const out = [];
  for (const [week, list] of byWeek) {
    if (list.length < 2 || hasEmail.has(week)) continue;
    for (const x of list.slice(1)) out.push(x.id);
  }
  return out;
}

/**
 * What comes next on a POV, for the emails, the decks and the report: the next steps agreed at the latest meeting held,
 * line by line (the customer's, then ours). Empty when none were written.
 */
export function nextStepsOf(opp, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const last = (opp.sessions ?? []).filter((s) => s.date && s.date <= today && (s.theirNext || s.ourNext)).sort((a, b) => b.date.localeCompare(a.date))[0];
  return last ? [last.theirNext, last.ourNext].flatMap((t) => String(t ?? '').split(/\n+/)).map((t) => t.replace(/^[\s•\-*]+/, '').trim()).filter(Boolean) : [];
}
