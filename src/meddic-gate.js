/**
 * The MEDDIC gate: a POV whose MEDDIC is not acceptable in Salesforce does not run.
 *
 * When the gate is on for a POV (an Admin turns it on for every POV, a manager for their team's), Kendra checks every
 * few minutes and after each Salesforce import. If the last MEDDIC read (src/salesforce.js meddicOf) is under 24 hours
 * old and not acceptable, every enabled user of the POV's Checkmarx One tenant is disabled with the POV's API key,
 * except Checkmarx people (@checkmarx.com), service accounts and the API key's own user; users added later are
 * disabled at the next check. Exactly the users Kendra disabled are kept, and enabled again as soon as MEDDIC is
 * acceptable, the gate is turned off, the POV closes, or the SE gives an override: a reason and the date the data
 * will be in Salesforce (at most 3 days ahead). When that date passes and MEDDIC is still not acceptable, the users
 * are disabled again. A POV starts blocked: MEDDIC never read from Salesforce counts as not filled in. A read older
 * than 24 hours disables nobody new (the SE may have fixed Salesforce since): it waits for a fresh import.
 *
 * A POV whose task is cancelled in Salesforce with its trial still running (src/pov-cancel.js) is held the same way,
 * whether the gate is on or not, and stays held after the POV is closed.
 *
 * Keycloak admin API on the tenant's IAM host: GET users (first/max), PUT users/{id} { enabled }.
 */
import { CxClient } from './cxone/client.js';
import { meddicOf, povStageOf } from './salesforce.js';
import { fail } from './db.js';

export const EXEMPT_DOMAINS = ['checkmarx.com'];
export const OVERRIDE_DAYS = 3;
const CLOSED = ['won', 'lost', 'cancelled', 'completed'];
const DAY = 86_400_000;
const admin = (c) => `${c.iamUrl}/auth/admin/realms/${encodeURIComponent(c.tenant)}`;
const listOf = (b) => (Array.isArray(b) ? b : Array.isArray(b?.users) ? b.users : []);

/** Never disabled: Checkmarx people, service accounts and the API key's own user. */
export function exempt(u, keyUser = '') {
  const names = [u.email, u.username].map((x) => String(x ?? '').toLowerCase()).filter(Boolean);
  if (names.some((n) => EXEMPT_DOMAINS.some((d) => n.endsWith(`@${d}`)))) return 'Checkmarx';
  if (names.some((n) => n.startsWith('service-account-'))) return 'service account';
  if (keyUser && names.includes(String(keyUser).toLowerCase())) return 'the API key’s own user';
  return '';
}

export class MeddicGate {
  #db;
  #client;
  #busy = new Map(); // oppId → the check under way: a second one waits for it, then looks again

  constructor({ db, clientFor = (c) => new CxClient(c) }) {
    this.#db = db;
    this.#client = clientFor;
  }

  #all() {
    return this.#db.read('meddicgate', { all: false, managers: {}, povs: {} });
  }
  #save(x) {
    this.#db.write('meddicgate', x);
  }
  settings() {
    const s = this.#all();
    return { all: Boolean(s.all), managers: s.managers ?? {}, stage: s.stageOff !== true, by: s.by ?? '', at: s.at ?? null };
  }
  /** Turn the gate on or off: for every POV (Admins) or for one manager's team. */
  setScope({ all, managerId, on, stage }, actor) {
    const s = this.#all();
    if (all !== undefined) s.all = Boolean(all);
    if (stage !== undefined) s.stageOff = !stage;
    if (managerId) {
      s.managers = { ...(s.managers ?? {}) };
      if (on) s.managers[managerId] = { by: actor.name, at: new Date().toISOString() };
      else delete s.managers[managerId];
    }
    s.by = actor.name;
    s.at = new Date().toISOString();
    this.#save(s);
    return this.settings();
  }
  pov(oppId) {
    return this.#all().povs?.[oppId] ?? { disabled: [], history: [] };
  }
  #setPov(oppId, fn) {
    const s = this.#all();
    s.povs ??= {};
    const p = s.povs[oppId] ?? { disabled: [], history: [] };
    fn(p);
    p.history = (p.history ?? []).slice(-40);
    s.povs[oppId] = p;
    this.#save(s);
    return p;
  }
  forget(oppId) {
    const s = this.#all();
    if (s.povs?.[oppId]) {
      delete s.povs[oppId];
      this.#save(s);
    }
  }

  /**
   * What the gate says for a POV, without touching the tenant.
   * @returns {{ state: 'off'|'closed'|'no-tenant'|'unknown'|'stale'|'ok'|'override'|'block', why: string, meddic: object, override: object|null }}
   */
  decide(opp, { applies, hasTenant, now = Date.now(), hold = null }) {
    const meddic = meddicOf(opp.salesforce, now);
    const p = this.pov(opp.id);
    const ov = p.override && Date.parse(`${p.override.until}T23:59:59Z`) >= now ? p.override : null;
    const base = { meddic, override: ov, disabled: p.disabled ?? [] };
    // Its POV task is cancelled: before anything else, and whatever its stage. An override from before does not count.
    if (hold && hasTenant) {
      const held = { ...base, cancelled: true, override: ov && ov.at > hold.at ? ov : null };
      if (hold.stopped) return { ...held, state: 'held', why: 'The POV task is cancelled in Salesforce and the trial no longer runs: its users are left as they are.' };
      if (held.override) return { ...held, state: 'override', why: `${ov.byName} keeps the tenant open until ${ov.until}: ${ov.reason}` };
      return { ...held, state: 'block', why: 'The POV task is cancelled in Salesforce and the trial still runs: every user outside Checkmarx is disabled until the task is taken up again.' };
    }
    if (!applies) return { ...base, state: 'off', why: 'The MEDDIC gate is off for this POV.' };
    if (CLOSED.includes(opp.stage)) return { ...base, state: 'closed', why: 'The POV is closed.' };
    if (!hasTenant) return { ...base, state: 'no-tenant', why: 'No Checkmarx One tenant is connected yet.' };
    // A running POV whose opportunity is not yet in Technical Validation in Salesforce does not run either.
    const st = povStageOf(opp, now);
    if (st?.state === 'early' && !ov && this.settings().stage) {
      if (!st.fresh) return { ...base, stage: st, state: 'stale', why: `The opportunity was "${st.stage}" in Salesforce at the last read, more than 24 hours ago: nobody is disabled until a fresh import.` };
      return { ...base, stage: st, state: 'block', why: `The POV is running but the opportunity is "${st.stage}" in Salesforce, not Technical Validation: the customer’s users are disabled until it is.` };
    }
    if (meddic.known && meddic.complete) return { ...base, state: 'ok', why: 'MEDDIC is acceptable.' };
    if (ov) return { ...base, state: 'override', why: `${ov.byName} keeps the tenant open until ${ov.until}: ${ov.reason}` };
    if (!meddic.known) return { ...base, state: 'block', why: 'MEDDIC has not been read from Salesforce yet: the customer’s users stay disabled until it is in and acceptable, or the SE gives an override.' };
    if (!meddic.fresh) return { ...base, state: 'stale', why: `MEDDIC was last read ${meddic.at?.slice(0, 16).replace('T', ' ')} UTC, more than 24 hours ago: nobody is disabled until a fresh import.` };
    return { ...base, state: 'block', why: `MEDDIC is not acceptable (${meddic.missing.join(', ')}): the customer’s users are disabled until it is.` };
  }

  /** Bring the tenant in line with the decision: disable (block), enable what Kendra disabled (ok, off, closed, override). */
  async enforce(opp, connection, decision, actor = null) {
    while (this.#busy.has(opp.id)) await this.#busy.get(opp.id).catch(() => {});
    const run = this.#enforce(opp, connection, decision, actor);
    this.#busy.set(opp.id, run);
    try {
      return await run;
    } finally {
      this.#busy.delete(opp.id);
    }
  }

  async #enforce(opp, connection, decision, actor) {
    const now = new Date().toISOString();
    const p = this.pov(opp.id);
    if (decision.state === 'block' && connection) return this.#block(opp, connection, p, now, actor, Boolean(decision.cancelled));
    if (['ok', 'off', 'closed', 'override'].includes(decision.state) && (p.disabled ?? []).length && connection) return this.#release(opp, connection, p, now, actor, decision.state);
    this.#setPov(opp.id, (x) => {
      x.lastCheck = now;
      x.state = decision.state;
    });
    return { disabled: [], enabled: [] };
  }

  async #users(client, connection) {
    const out = [];
    for (let first = 0; first < 5000; first += 100) {
      const page = listOf(await client.request(`${admin(connection)}/users`, { query: { first, max: 100, briefRepresentation: true }, retries: 1 }));
      out.push(...page);
      if (page.length < 100) break;
    }
    return out;
  }

  async #block(opp, connection, p, now, actor, cancelled = false) {
    const client = this.#client(connection);
    let users;
    let keyUser = '';
    try {
      [users, keyUser] = await Promise.all([this.#users(client, connection), client.identity?.().then((i) => i.user).catch(() => '') ?? '']);
    } catch (e) {
      const error = e.status === 403 || e.status === 401 ? 'The API key may not read or change users in this tenant (it needs IAM user management).' : `Could not read the tenant’s users: ${String(e.message).slice(0, 200)}`;
      this.#setPov(opp.id, (x) => Object.assign(x, { lastCheck: now, state: 'block', error }));
      return { error, disabled: [] };
    }
    const kept = new Set((p.disabled ?? []).map((d) => d.id));
    const targets = users.filter((u) => u.enabled !== false && !exempt(u, keyUser));
    const done = [];
    const problems = [];
    for (const u of targets) {
      try {
        await client.request(`${admin(connection)}/users/${encodeURIComponent(u.id)}`, { method: 'PUT', body: { enabled: false }, retries: 0 });
        done.push({ id: u.id, username: u.username ?? '', email: u.email ?? '', at: now });
      } catch (e) {
        problems.push(`${u.email || u.username}: ${e.status === 403 ? 'not allowed' : String(e.message).slice(0, 120)}`);
      }
    }
    const fresh = done.filter((d) => !kept.has(d.id));
    this.#setPov(opp.id, (x) => {
      x.disabled = [...(x.disabled ?? []).filter((d) => !done.some((n) => n.id === d.id)), ...done];
      x.lastCheck = now;
      x.state = 'block';
      x.cancelled = cancelled;
      x.since ??= now;
      x.error = problems.length ? `${problems.length} user(s) could not be disabled: ${problems.slice(0, 3).join('; ')}` : '';
      if (fresh.length) x.history.push({ at: now, what: `Disabled ${fresh.length} customer user(s): ${fresh.map((d) => d.email || d.username).join(', ')}`, by: actor?.name ?? 'MEDDIC gate' });
    });
    return { disabled: fresh, problems };
  }

  async #release(opp, connection, p, now, actor, why) {
    const client = this.#client(connection);
    const back = [];
    const left = [];
    for (const d of p.disabled ?? []) {
      try {
        await client.request(`${admin(connection)}/users/${encodeURIComponent(d.id)}`, { method: 'PUT', body: { enabled: true }, retries: 1 });
        back.push(d);
      } catch (e) {
        // A user deleted from the tenant meanwhile: nothing to give back.
        if (e.status === 404) back.push(d);
        else left.push(d);
      }
    }
    const reason = { ok: 'MEDDIC is acceptable', off: 'the gate was turned off', closed: 'the POV closed', override: 'the SE gave an override' }[p.cancelled && why !== 'override' ? 'back' : why] ?? 'the POV task is no longer cancelled';
    this.#setPov(opp.id, (x) => {
      x.disabled = left;
      x.lastCheck = now;
      x.state = why;
      x.error = left.length ? `${left.length} user(s) could not be enabled again: retried at the next check` : '';
      if (!left.length) {
        x.since = null;
        x.cancelled = false;
      }
      if (back.length) x.history.push({ at: now, what: `Enabled ${back.length} customer user(s) again (${reason})`, by: actor?.name ?? 'MEDDIC gate' });
    });
    return { enabled: back, left, reason };
  }

  /** The SE keeps the tenant open: why, and the date MEDDIC will be in Salesforce (at most 3 days ahead). */
  setOverride(opp, { reason, until }, actor, now = Date.now()) {
    const why = String(reason ?? '').replace(/\s+/g, ' ').trim();
    if (why.split(' ').filter((w) => /\p{L}{2,}/u.test(w)).length < 6) throw fail(400, 'Explain why in a sentence or two (at least 6 words): what is missing and who will fill it in.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(until ?? ''))) throw fail(400, 'Give the date MEDDIC will be filled in Salesforce.');
    const today = new Date(now).toISOString().slice(0, 10);
    const latest = new Date(now + OVERRIDE_DAYS * DAY).toISOString().slice(0, 10);
    if (until < today) throw fail(400, 'That date has passed.');
    if (until > latest) throw fail(400, `An override lasts at most ${OVERRIDE_DAYS} days (until ${latest}).`);
    const at = new Date(now).toISOString();
    return this.#setPov(opp.id, (x) => {
      x.override = { reason: why.slice(0, 1000), until, by: actor.id, byName: actor.name, at };
      x.history.push({ at, what: `Override until ${until}: ${why.slice(0, 300)}`, by: actor.name });
    });
  }
  clearOverride(opp, actor) {
    const at = new Date().toISOString();
    return this.#setPov(opp.id, (x) => {
      if (!x.override) return;
      x.history.push({ at, what: `Override (until ${x.override.until}) removed`, by: actor.name });
      x.override = null;
    });
  }
}
