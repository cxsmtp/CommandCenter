/**
 * Every change to Kendra's data, field by field: each time a store is saved (db.js), what it held before is compared
 * with what it holds now, and each changed field goes to the audit trail with its value before and after. Secrets
 * (keys, passwords, tokens, sealed values) are never written out: only that they changed. Stores that hold only what
 * is worked out again (caches, sessions, the audit trail itself) are left out.
 */

/** Stores not recorded field by field: sign-in sessions, notifications and alerts, caches and the trail itself. */
export const SKIP = new Set(['sessions', 'audit', 'insightsHistory', 'notices', 'alerts', 'ftrProjections', 'outbox', 'drill', 'seDaily']);

const SECRET_KEY = /pass(word)?|secret|token|api_?key|apikey|salt|hash|private|credential|totp|otp|cookie/i;
const SEALED = /^[A-Za-z0-9+/]{16}\.[A-Za-z0-9+/=]{20,}\.[A-Za-z0-9+/=]*$/;
const MAX_CHANGES = 200;
/** Fields that change by themselves as people use Kendra, not by anyone changing anything: the time of the last
 * sign-in (each sign-in is in the trail already) and how a person left their own Portfolio (tab, filters, sorting). */
const NOT_A_CHANGE = /(^|\.)(lastSignInAt|lastSignInMethod|prefs\.portfolio|updatedAt|updatedBy|history)$/;
const MAX_VALUE = 400;

/** A value as the audit shows it: short, and never a secret. */
function shown(value, key = '') {
  if (value === undefined) return null;
  if (SECRET_KEY.test(key) || (typeof value === 'string' && SEALED.test(value))) return value === null || value === '' ? value : '(secret)';
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.length > MAX_VALUE ? `${value.slice(0, MAX_VALUE)}…` : value;
  const s = JSON.stringify(value, (k, v) => (k && (SECRET_KEY.test(k) || (typeof v === 'string' && SEALED.test(v))) && v ? '(secret)' : v));
  return s.length > MAX_VALUE ? `${s.slice(0, MAX_VALUE)}…` : s;
}

/** How an item in a list is named: its title, name or id. */
const label = (x) => (x && typeof x === 'object' ? String(x.customer || x.title || x.name || x.email || x.label || (typeof x.text === 'string' ? x.text.slice(0, 60) : '') || x.id || '').slice(0, 80) : '');
const keyed = (list) => Array.isArray(list) && list.length > 0 && list.every((x) => x && typeof x === 'object' && !Array.isArray(x) && (typeof x.id === 'string' || typeof x.id === 'number'));

/**
 * The changed fields between two values: [{ path, before, after, top }]. Lists of records with an id are matched by
 * id (added, removed, changed); other lists are compared whole. `top` is the record of the store's own list a change
 * is in (its id and name), so a POV's changes can be found by POV.
 */
export function diff(before, after, { max = MAX_CHANGES } = {}) {
  const out = [];
  const walk = (a, b, path, key, top) => {
    if (out.length >= max) return;
    if (a === b) return;
    if (NOT_A_CHANGE.test(path.replace(/\[[^\]]*\]/g, ''))) return;
    if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
      if (Array.isArray(a)) {
        if (keyed(a) || keyed(b)) {
          const ia = new Map(a.map((x) => [x?.id, x]));
          const ib = new Map(b.map((x) => [x?.id, x]));
          for (const [id, x] of ib) {
            const here = top ?? (/[.[]/.test(path) ? null : { id: String(id), name: label(x) });
            const p = `${path}[${label(x) || id}]`;
            if (!ia.has(id)) out.length < max && out.push({ path: p, before: null, after: label(x) ? `added: ${label(x)}` : `added: ${shown(x, key)}`, top: here });
            else walk(ia.get(id), x, p, key, here);
          }
          for (const [id, x] of ia) if (!ib.has(id) && out.length < max) out.push({ path: `${path}[${label(x) || id}]`, before: label(x) ? `removed: ${label(x)}` : `removed: ${shown(x, key)}`, after: null, top: top ?? (/[.[]/.test(path) ? null : { id: String(id), name: label(x) }) });
          return;
        }
        if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path: path || '(all)', before: shown(a, key), after: shown(b, key), top });
        return;
      }
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], path ? `${path}.${k}` : k, k, top);
      return;
    }
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    out.push({ path: path || '(all)', before: shown(a, key), after: shown(b, key), top });
  };
  // A store saved for the first time is compared with an empty one of its kind, so each record shows as added.
  walk(before ?? (Array.isArray(after) ? [] : after && typeof after === 'object' ? {} : before), after, '', '', null);
  return out;
}

/** One line for a set of changes: "endDate: 2027-01-01 → 2027-02-01 (+2 more)". */
export function summary(changes) {
  const one = (c) => (c.path === '(record)' ? String(c.after ?? c.before ?? '').slice(0, 80) : `${c.path}: ${c.before === null ? '—' : String(c.before).slice(0, 60)} → ${c.after === null ? '—' : String(c.after).slice(0, 60)}`);
  return `${one(changes[0])}${changes.length > 1 ? ` (+${changes.length - 1} more)` : ''}`;
}
