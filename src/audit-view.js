/**
 * The audit trail as people read it: what was changed, by whom, on which record, field by field in plain words
 * ("End date: 10 Jan 2027 → 20 Jan 2027"), one entry for one action. The trail itself is never rewritten (it is
 * chained): this only shapes what is shown, so older entries read the same way.
 *
 *   readable(record)     { headline, lines: [{ field, before, after }] } with noise (timestamps Kendra keeps for
 *                        itself, the POV's own history copy) left out
 *   merged(records)      an action and the field changes it made in the same request, as one entry
 */
import { STAGES } from './opportunities.js';

/** Fields Kendra keeps for itself, not changed by anyone: never shown as a change. */
const NOISE = /(^|[.\]])(updatedAt|updatedBy|history|lastSignInAt|lastSignInMethod|lastReadAt|readAt|seenAt|version)$/;

const FIELD = {
  customer: 'Customer', name: 'Name', stage: 'Stage', startDate: 'Start date', endDate: 'End date', acv: 'ACV', closeQuarter: 'Closing quarter',
  closeDate: 'Close date', sfTaskUrl: 'SFDC task link', salesforceUrl: 'Salesforce opportunity', ownerId: 'Owner', managerId: 'Manager', role: 'Role',
  email: 'Email', region: 'Region', title: 'Title', status: 'Status', priority: 'Priority', povResult: 'POV result', notes: 'Notes', text: 'Text',
  criteria: 'Success criteria', sessions: 'Meetings', stakeholders: 'Contacts', tasks: 'Tasks', managerNotes: 'Manager’s notes', active: 'Active',
  due: 'Due', done: 'Done', doneAt: 'Done on', tenant: 'Tenant', insightsOff: 'Left out of Insights', todoExcluded: 'Excluded to-dos', reply: 'Reply', date: 'Date', mute: 'Muted',
  password: 'Password', mustChangePassword: 'Must change password', prefs: 'Preferences', roles: 'Roles', orgName: 'Organisation name',
  salesRegions: 'Sales regions', portfolioColumns: 'Portfolio column order', refreshMinutes: 'Tenant read interval (minutes)', did: 'What was done',
  ourNext: 'Our next step', theirNext: 'Their next step', side: 'Side', engine: 'Engine', category: 'Category', description: 'Description',
  '(record)': 'Record',
};
const words = (k) => FIELD[k] ?? k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace(/ ([A-Z])/g, (m, c) => ` ${c.toLowerCase()}`);

/** "criteria[SAST].status" → "Success criteria “SAST” › Status". */
export function fieldName(path) {
  return String(path)
    .split(/\.(?![^[]*\])/)
    .map((seg) => {
      const m = /^([^[]*)(?:\[(.*)\])?$/.exec(seg);
      const key = m?.[1] ?? seg;
      const item = m?.[2];
      return `${key ? words(key) : ''}${item ? `${key ? ' ' : ''}“${item}”` : ''}`;
    })
    .filter(Boolean)
    .join(' › ');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A value in words: dates, stages, people by name, ACV in dollars, yes/no. */
export function valueText(v, path, { nameOf = () => '' } = {}) {
  if (v === null || v === undefined || v === '') return '—';
  const key = String(path).split(/[.[\]]/).filter(Boolean).pop() ?? '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') return key === 'acv' ? (v >= 1e6 ? `$${+(v / 1e6).toFixed(2)}M` : `$${Math.round(v / 1e3)}K`) : String(v);
  const s = String(v);
  if (/^\[.*\]$/.test(s)) {
    try {
      const list = JSON.parse(s);
      if (Array.isArray(list) && list.every((x) => x === null || typeof x !== 'object')) return list.length ? list.map((x) => valueText(x, path, { nameOf })).join(', ') : 'none';
    } catch {}
  }
  if (/^added: /.test(s)) return 'added';
  if (/^removed: /.test(s)) return 'removed';
  if (key === 'stage' && STAGES[s]) return STAGES[s];
  if (ID.test(s)) return nameOf(s) || 'someone no longer in Kendra';
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (d) return `${Number(d[3])} ${MONTHS[Number(d[2]) - 1]} ${d[1]}`;
  if (/^\d{4}-Q[1-4]$/.test(s)) return `${s.slice(5)} ${s.slice(0, 4)}`;
  const t = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
  if (t) return `${Number(t[3])} ${MONTHS[Number(t[2]) - 1]} ${t[1]} ${t[4]}:${t[5]}`;
  return s.replace(/^(added|removed): [0-9a-f-]{36}$/i, '$1');
}

const STORE = { opportunities: 'POV', users: 'Person', settings: 'Settings', catalog: 'Capability', templates: 'Template', bank: 'Criteria bank', library: 'SEAL library', deckTemplates: 'Deck template', teams: 'Team', targets: 'Targets' };

/** One record in words. */
export function readable(r, ctx = {}) {
  const changes = (r.detail?.changes ?? []).filter((c) => !NOISE.test(String(c.path).replace(/\[[^\]]*\]/g, '')));
  const lines = changes.map((c) => ({ field: fieldName(c.path), before: valueText(c.before, c.path, ctx), after: valueText(c.after, c.path, ctx) }));
  let headline = r.what ?? '';
  if (r.type === 'data') {
    const store = STORE[r.detail?.store] ?? r.detail?.store ?? 'Record';
    const rec = r.customer || r.detail?.record || '';
    const first = lines[0];
    const one = first ? (first.field === 'Record' ? `${first.after !== '—' ? first.after : first.before}` : `${first.field}: ${first.before} → ${first.after}`) : '';
    headline = `${store}${rec ? ` “${rec}”` : ''}: ${one}${lines.length > 1 ? ` (+${lines.length - 1} more)` : ''}`;
  } else {
    // "Changed endDate, acv" (as the POV's history words it) in plain words.
    headline = headline.replace(/^(Changed [a-z ]+settings): ([A-Za-z]+(?:, [A-Za-z]+)*)$/, (m, lead, list) => `${lead}: ${list.split(', ').map((k) => words(k).toLowerCase()).join(', ')}`);
    headline = headline.replace(/^Changed ([A-Za-z]+(?:, [A-Za-z]+)*)$/, (m, list) => `Changed ${list.split(', ').map((k) => words(k).toLowerCase().replace(/^acv$/, 'ACV').replace(/^sfdc/, 'SFDC')).join(', ')}`);
  }
  return { headline, lines, empty: r.type === 'data' && !lines.length };
}

/**
 * Records as shown: each in words; the field changes a request made joined to the action it was (same request id),
 * and changes to nothing but Kendra's own bookkeeping left out.
 */
export function merged(records, ctx = {}) {
  const out = [];
  const actionOf = new Map();
  for (const r of records) if (r.rid && r.type !== 'data' && !actionOf.has(r.rid)) actionOf.set(r.rid, r);
  const shaped = new Map(records.map((r) => [r, { ...r, ...readable(r, ctx) }]));
  for (const r of records) {
    const s = shaped.get(r);
    // Several actions of one request (a stage change and the fields with it) read as one entry.
    if (r.type !== 'data' && r.rid && actionOf.get(r.rid) !== r) {
      const a = shaped.get(actionOf.get(r.rid));
      if (!a.headline.includes(s.headline)) a.headline = `${s.headline} · ${a.headline}`;
      a.joined = [...(a.joined ?? []), r.seq];
      continue;
    }
    if (r.type === 'data' && r.rid && actionOf.has(r.rid)) {
      const a = shaped.get(actionOf.get(r.rid));
      a.lines = [...(a.lines ?? []), ...s.lines.filter((l) => l.field !== 'Record')];
      a.joined = [...(a.joined ?? []), r.seq];
      continue;
    }
    if (s.empty) continue;
    out.push(s);
  }
  return out;
}
