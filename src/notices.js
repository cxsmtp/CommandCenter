/**
 * Notifications for the people who run a POV: a criterion proven in the tenant, a POV gone quiet, the end date near or
 * past, the API key about to expire. Each is said once (its key is kept), lands in the person's list in Kendra (the bell),
 * and by email too when they asked for that in their profile.
 * Kept in the data folder (db 'notices'), so a new version reads them as they were.
 */
import { lateOpen } from './late-pov.js';
import { randomUUID } from 'node:crypto';

const PER_USER = 200;
const KEEP_KEYS_DAYS = 120;

export class Notices {
  #db;
  #onAdd;

  /** @param {object} db  @param {(userId, notice) => void} onAdd  told of each new notice (live updates, email) */
  constructor(db, onAdd = () => {}) {
    this.#db = db;
    this.#onAdd = onAdd;
  }

  #state() {
    const st = this.#db.read('notices', null) ?? {};
    return { users: st.users ?? {}, sent: st.sent ?? {} };
  }

  /**
   * A notice for a person, once per `key` (the same key again is ignored). Returns the notice, or null when it was
   * already given.
   */
  add(userId, { oppId = null, kind, text, key }, now = new Date()) {
    if (!userId || !text) return null;
    const st = this.#state();
    const k = key ? `${userId}|${key}` : null;
    if (k && st.sent[k]) return null;
    const n = { id: randomUUID(), at: now.toISOString(), oppId, kind, text: String(text).slice(0, 300), read: false };
    st.users[userId] = [n, ...(st.users[userId] ?? [])].slice(0, PER_USER);
    if (k) st.sent[k] = now.toISOString();
    // Keys older than a few months go (their moment has passed); the notices themselves stay up to PER_USER.
    const cut = new Date(now.getTime() - KEEP_KEYS_DAYS * 86_400_000).toISOString();
    for (const [x, at] of Object.entries(st.sent)) if (at < cut) delete st.sent[x];
    this.#db.write('notices', st);
    this.#onAdd(userId, n);
    return n;
  }

  list(userId) {
    const items = this.#state().users[userId] ?? [];
    return { items, unread: items.filter((n) => !n.read).length };
  }

  unread(userId) {
    return (this.#state().users[userId] ?? []).filter((n) => !n.read).length;
  }

  /** Marks the given ones read, or all of them. Returns how many changed. */
  markRead(userId, ids = null) {
    const st = this.#state();
    const want = ids ? new Set(ids) : null;
    let n = 0;
    for (const x of st.users[userId] ?? []) {
      if (!x.read && (!want || want.has(x.id))) {
        x.read = true;
        n += 1;
      }
    }
    if (n) this.#db.write('notices', st);
    return n;
  }
}

const DAY = 86_400_000;
const dayOf = (d) => String(d ?? '').slice(0, 10);
const daysTo = (date, now) => Math.round((Date.parse(`${dayOf(date)}T00:00:00Z`) - Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`)) / DAY);

/**
 * What a POV should tell its SE now: [{ kind, text, key }]. Each key names its moment (the quiet spell, the end date,
 * the key's expiry), so it is said once per moment, and again when that moment changes (a new end date).
 * @param {object} opp
 * @param {object} live   the tenant's summary ({ lastActivityAt }) or null
 */
export function dueNotices(opp, live, now = Date.now()) {
  const out = [];
  if (opp.stage !== 'pov' || lateOpen(opp)) return out;
  const name = opp.customer;
  const s = live?.summary;
  if (opp.tenant && s) {
    const last = Date.parse(s.lastActivityAt ?? '');
    const started = Date.parse(`${dayOf(opp.startDate)}T00:00:00Z`);
    // Quiet for three days, counted from the last scan (or from the start, when nothing ran yet).
    const from = Number.isFinite(last) ? last : Number.isFinite(started) ? started : NaN;
    if (Number.isFinite(from) && now - from > 3 * DAY) out.push({ kind: 'quiet', text: `${name}: no scans for ${Math.floor((now - from) / DAY)} days${Number.isFinite(last) ? '' : ' (none yet)'}`, key: `quiet|${opp.id}|${new Date(from).toISOString().slice(0, 10)}` });
  }
  if (opp.endDate) {
    const left = daysTo(opp.endDate, now);
    const total = (opp.criteria ?? []).filter((c) => c.status !== 'na').length;
    const met = (opp.criteria ?? []).filter((c) => c.status === 'met').length;
    const togo = total - met;
    if (left < 0) out.push({ kind: 'end', text: `${name}: the POV end date (${dayOf(opp.endDate)}) has passed${togo ? `, ${togo} criteri${togo === 1 ? 'on' : 'a'} still open` : ''}`, key: `end-passed|${opp.id}|${dayOf(opp.endDate)}` });
    else if (left <= 1) out.push({ kind: 'end', text: `${name}: the POV ends ${left === 0 ? 'today' : 'tomorrow'}${togo ? ` with ${togo} criteri${togo === 1 ? 'on' : 'a'} to go` : ''}`, key: `end-1|${opp.id}|${dayOf(opp.endDate)}` });
    else if (left <= 7) out.push({ kind: 'end', text: `${name}: ${left} days left${togo ? `, ${togo} criteri${togo === 1 ? 'on' : 'a'} to go` : ', every criterion completed'}`, key: `end-7|${opp.id}|${dayOf(opp.endDate)}` });
  }
  if (opp.tenant?.keyExpiresAt) {
    const left = Math.ceil((Date.parse(opp.tenant.keyExpiresAt) - now) / DAY);
    if (left < 0) out.push({ kind: 'key', text: `${name}: the tenant’s API key has expired; Kendra cannot read it until a new one is given`, key: `key-gone|${opp.id}|${dayOf(opp.tenant.keyExpiresAt)}` });
    else if (left <= 14) out.push({ kind: 'key', text: `${name}: the tenant’s API key expires in ${left} day${left === 1 ? '' : 's'}`, key: `key-14|${opp.id}|${dayOf(opp.tenant.keyExpiresAt)}` });
  }
  return out;
}
