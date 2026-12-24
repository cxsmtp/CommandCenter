/**
 * Light Credit Guard: budgets on a POV tenant's credits, to show a customer during the POV how credit use can be
 * governed by user, group, project or application, and for Fusion on its own. A light version of vCxCreditGuard
 * (cxsmtp/vCxCreditGuard), not a production control: a POV spends a few hundred to a thousand credits over days.
 *
 * Usage is read from the tenant's credit activity log, one row per event with its date, action, credits, user,
 * projects and applications:
 *
 *   GET /api/credits/activity?period=last_30_days&page=1..&size=500&sort_by=date&sort_order=asc
 *
 * and counted over the window each budget names (7, 10 or 30 days: never more). Groups come from IAM
 * (GET {iam}/auth/realms/{t}/users/v2 and /groups) and each project's group ids (GET /api/projects); applications
 * from GET /api/applications. An event counts once in a budget, however many of its targets it touches.
 *
 * A budget is watched by default. When it is used up, a person (or the budget itself, when it is set to restrict
 * by itself) restricts it, and lifts the restriction later:
 *   user / group        the users' AI roles on the ast-app client are removed (Keycloak admin API), the exact roles
 *                       removed are kept and given back on lift:
 *                         AI Triage & Remediation  create-ai-triage, triage-with-ai, create-ai-remediation,
 *                                                  remediate-with-ai
 *                         Fusion                   create-fusion-scan, manage-fusion
 *                       ai-triage-assist (the Auto Triage system user's role) is never touched, nor the API key's
 *                       own account. Roles that come through a group or a composite are not changed.
 *   project / app       Fusion off on each project (scan.config.ai.fusionEnabled, PATCH /api/configuration/project)
 *                       and Auto Triage off (PUT /api/ai-agents-coordinator/projects/{id}/configuration); what each
 *                       was before is kept and written back on lift.
 *   whole tenant        watched only.
 */
import { randomUUID } from 'node:crypto';
import { CxClient, mapWithConcurrency } from './cxone/client.js';
import { fail, text } from './db.js';

export const WINDOWS = [7, 10, 30];
export const SCOPES = ['tenant', 'user', 'group', 'project', 'application'];
export const KINDS = ['all', 'ai', 'fusion'];
export const ROLES = {
  ai: ['create-ai-triage', 'triage-with-ai', 'create-ai-remediation', 'remediate-with-ai'],
  fusion: ['create-fusion-scan', 'manage-fusion'],
};
const NEVER = new Set(['ai-triage-assist']);
const CACHE_MS = 2 * 60_000;
const MAX_PAGES = 40;
const DAY = 86_400_000;
const breathe = () => new Promise((r) => setImmediate(r));
const BOTS = /^(auto[-_ ]?triage|auto[-_ ]?remediation|system)$|\[bot\]/i;

const num = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const r2 = (v) => Math.round(v * 100) / 100;

/** What an activity row's action is: AI triage & remediation, Fusion, or something else. */
export function kindOf(action) {
  const a = String(action ?? '').trim().toLowerCase().replace(/[-\s]+/g, '_');
  if (/^fusion/.test(a)) return 'fusion';
  if (/(^|_)(ai_)?(auto_)?(triage|remediation)$|^ai(triage|remediation)$|^auto(triage|remediation)$/.test(a) || /triage|remediation/.test(a)) return 'ai';
  return 'other';
}
/** A readable name for an action: "Fusion Scan - Opus 5.5" stays as it is; "ai_triage" reads "AI Triage". */
export function actionLabel(action) {
  const s = String(action ?? '').trim();
  if (/[A-Z ]/.test(s)) return s;
  const k = s.toLowerCase();
  if (/auto_?triage/.test(k)) return 'Auto Triage';
  if (/triage/.test(k)) return 'AI Triage';
  if (/remediation/.test(k)) return 'AI Remediation';
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || 'Other';
}

const realm = (c) => `${c.iamUrl}/auth/realms/${encodeURIComponent(c.tenant)}`;
const admin = (c) => `${c.iamUrl}/auth/admin/realms/${encodeURIComponent(c.tenant)}`;
const listOf = (body, key) => (Array.isArray(body) ? body : Array.isArray(body?.[key]) ? body[key] : []);

export class CreditGuard {
  #db;
  #client;
  #cache = new Map(); // oppId → { at, data }

  constructor({ db, clientFor = (c) => new CxClient(c) }) {
    this.#db = db;
    this.#client = clientFor;
  }

  // ——— What is kept: budgets and restrictions, per POV ———
  #all() {
    return this.#db.read('creditguard', {});
  }
  state(oppId) {
    const s = this.#all()[oppId] ?? {};
    return { budgets: s.budgets ?? [], restrictions: s.restrictions ?? [] };
  }
  #save(oppId, fn) {
    const all = this.#all();
    const s = { budgets: [], restrictions: [], ...(all[oppId] ?? {}) };
    const out = fn(s);
    s.restrictions = s.restrictions.slice(-500);
    all[oppId] = s;
    this.#db.write('creditguard', all);
    return out;
  }
  forget(oppId) {
    const all = this.#all();
    delete all[oppId];
    this.#db.write('creditguard', all);
    this.#cache.delete(oppId);
  }

  /** Add or change a budget. Checked against what the tenant has (`usage.targets`) when given. */
  saveBudget(oppId, b, actor, targets = null) {
    const scope = SCOPES.includes(b.scope) ? b.scope : null;
    if (!scope) throw fail(400, 'Choose what the budget is for: the whole tenant, a user, a group, a project or an application.');
    const kind = KINDS.includes(b.kind) ? b.kind : 'all';
    const credits = Number(b.credits);
    if (!(Number.isFinite(credits) && credits > 0 && credits <= 1_000_000)) throw fail(400, 'A budget is a number of credits above 0.');
    const days = WINDOWS.includes(Number(b.days)) ? Number(b.days) : 30;
    const warnAt = Number.isFinite(Number(b.warnAt)) && Number(b.warnAt) >= 1 && Number(b.warnAt) <= 100 ? Math.round(Number(b.warnAt)) : 80;
    let target = null;
    if (scope !== 'tenant') {
      const id = text(b.targetId, 200);
      if (!id) throw fail(400, `Choose the ${scope}.`);
      const known = targets?.[`${scope}s`]?.find((t) => t.id === id);
      if (targets && !known) throw fail(400, `That ${scope} is not in the tenant.`);
      target = { id, label: text(known?.label ?? b.targetLabel ?? id, 200) };
    }
    return this.#save(oppId, (s) => {
      const same = s.budgets.find((x) => x.id !== b.id && x.scope === scope && x.kind === kind && (x.target?.id ?? '') === (target?.id ?? ''));
      if (same) throw fail(409, 'There is already a budget for that, of that kind: change it instead.');
      const old = b.id ? s.budgets.find((x) => x.id === b.id) : null;
      if (b.id && !old) throw fail(404, 'That budget is gone.');
      const next = { id: old?.id ?? randomUUID(), scope, target, kind, credits: r2(credits), days, warnAt, enforce: Boolean(b.enforce), by: old?.by ?? actor.name, at: old?.at ?? new Date().toISOString(), changedBy: actor.name, changedAt: new Date().toISOString() };
      if (old) Object.assign(old, next);
      else s.budgets.push(next);
      return next;
    });
  }
  removeBudget(oppId, id) {
    return this.#save(oppId, (s) => {
      const b = s.budgets.find((x) => x.id === id);
      if (!b) throw fail(404, 'That budget is gone.');
      if (s.restrictions.some((r) => r.budgetId === id && !r.liftedAt)) throw fail(409, 'Lift its restriction first: what it removed is given back then.');
      s.budgets = s.budgets.filter((x) => x.id !== id);
      return b;
    });
  }

  // ——— Reading the tenant ———
  /**
   * The last 30 days of credit events, and who and what they can be counted against (kept 2 minutes).
   * `now` is for tests.
   */
  async read(opp, connection, { force = false, now = Date.now() } = {}) {
    const hit = this.#cache.get(opp.id);
    if (hit && !force && now - hit.at < CACHE_MS) return hit.data;
    const client = this.#client(connection);
    const errors = [];
    const soft = async (what, fn, empty) => {
      try {
        return await fn();
      } catch (e) {
        errors.push(`${what}: ${e.status === 403 ? 'the API key may not read it' : e.message}`);
        return empty;
      }
    };
    const events = [];
    let activityOk = true;
    try {
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const body = await client.request('/api/credits/activity', { query: { period: 'last_30_days', page, size: 500, sort_by: 'date', sort_order: 'asc' }, retries: 1 });
        const items = listOf(body, 'items');
        await breathe();
        for (const r of items) {
          const at = Date.parse(r?.date ?? r?.createdAt ?? '');
          if (!Number.isFinite(at)) continue;
          const user = String(r.userEmail || r.user || '').trim();
          events.push({
            at,
            action: text(r.action ?? r.actionType ?? '', 120),
            kind: kindOf(r.action ?? r.actionType),
            credits: num(r.creditsUsed ?? r.credits),
            user: user.toLowerCase(),
            userLabel: text(r.user || r.userEmail || '', 200),
            bot: BOTS.test(String(r.user ?? '')),
            projectIds: (Array.isArray(r.projectIds) ? r.projectIds : []).map(String),
            projects: (Array.isArray(r.projects) ? r.projects : []).map((p) => text(p, 200)),
            applicationIds: (Array.isArray(r.applicationIds) ? r.applicationIds : []).map(String),
          });
        }
        const pages = Number(body?.totalPages);
        if (!items.length || (Number.isFinite(pages) && page >= pages) || (!Number.isFinite(pages) && items.length < 500)) break;
      }
    } catch (e) {
      activityOk = false;
      errors.unshift(e.status === 403 ? 'The API key may not read the credit activity (its role needs to view credits).' : e.status === 404 ? 'This tenant has no credit activity log (no AI licence, or an older Checkmarx One).' : `Credit activity: ${e.message}`);
    }
    const [projectsRaw, appsRaw, usersRaw, groupsRaw, info, identity] = await Promise.all([
      soft('Projects', async () => {
        const out = [];
        for await (const p of client.paginate('/api/projects', { itemsKey: 'projects', limit: 100, maxItems: 2000 })) out.push(p);
        return out;
      }, []),
      soft('Applications', async () => {
        const out = [];
        for await (const a of client.paginate('/api/applications', { itemsKey: 'applications', limit: 100, maxItems: 1000 })) out.push(a);
        return out;
      }, []),
      soft('Users', async () => {
        const out = [];
        const first = await client.request(`${realm(connection)}/users/v2`, { retries: 1 });
        out.push(...listOf(first, 'users'));
        const total = Number(first?.filteredCount);
        while (Number.isFinite(total) && out.length < Math.min(total, 2000)) {
          const more = listOf(await client.request(`${realm(connection)}/users/v2`, { query: { first: out.length, max: 100 }, retries: 1 }), 'users');
          if (!more.length) break;
          out.push(...more);
        }
        return out;
      }, []),
      soft('Groups', async () => client.request(`${realm(connection)}/groups`, { retries: 1 }), []),
      soft('Credits', async () => client.request('/api/credits/info', { retries: 1 }), null),
      client.identity?.() ?? Promise.resolve({ user: '' }),
    ]);
    const groups = [];
    const walk = (list, depth = 0) => {
      for (const g of list ?? []) {
        if (!g?.id) continue;
        groups.push({ id: String(g.id), label: text(g.path || g.name, 200), name: String(g.name ?? '') });
        if (depth < 6) walk(g.subGroups, depth + 1);
      }
    };
    walk(listOf(groupsRaw, 'groups'));
    const groupByName = new Map();
    for (const g of groups) if (!groupByName.has(g.name)) groupByName.set(g.name, g.id);
    const users = usersRaw
      .filter((u) => u?.id)
      .map((u) => ({ id: String(u.id), username: String(u.username ?? ''), email: String(u.email ?? '').toLowerCase(), label: text([u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || u.email, 200), groupIds: (u.groups ?? []).map((n) => groupByName.get(String(n).replace(/^\//, '').split('/').pop()) ?? groupByName.get(String(n))).filter(Boolean) }));
    const projects = projectsRaw.filter((p) => p?.id).map((p) => ({ id: String(p.id), label: text(p.name, 200), groupIds: (p.groups ?? []).map(String), applicationIds: (p.applicationIds ?? p.applicationIDs ?? []).map(String) }));
    const applications = appsRaw.filter((a) => a?.id).map((a) => ({ id: String(a.id), label: text(a.name, 200), projectIds: (a.projectIds ?? a.projects ?? []).map((x) => String(x?.id ?? x)) }));
    const pick = (o, names) => names.map((k) => o?.[k] ?? o?.credits?.[k] ?? o?.data?.[k]).find((v) => v !== undefined && v !== null && v !== '');
    const pool = info ? { total: num(pick(info, ['totalCredits', 'total', 'granted', 'limit'])) || null, available: pick(info, ['availableCredits', 'available', 'remaining', 'balance']) == null ? null : num(pick(info, ['availableCredits', 'available', 'remaining', 'balance'])) } : null;
    const data = { readAt: new Date(now).toISOString(), now, activityOk, events, users, groups, projects, applications, pool, keyUser: String(identity?.user ?? '').toLowerCase(), errors };
    this.#cache.set(opp.id, { at: now, data });
    return data;
  }

  /** The targets a budget can be set on, for the form. */
  targets(data) {
    const by = (l) => l.map(({ id, label }) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
    return { users: by(data.users), groups: by(data.groups), projects: by(data.projects), applications: by(data.applications) };
  }

  /** Does an event count against a budget? */
  #matcher(data, b) {
    if (b.scope === 'tenant') return () => true;
    const id = b.target?.id;
    if (b.scope === 'project') return (e) => e.projectIds.includes(id) || (!e.projectIds.length && e.projects.includes(b.target.label));
    if (b.scope === 'application') {
      const app = data.applications.find((a) => a.id === id);
      const own = new Set([...(app?.projectIds ?? []), ...data.projects.filter((p) => p.applicationIds.includes(id)).map((p) => p.id)]);
      return (e) => e.applicationIds.includes(id) || e.projectIds.some((p) => own.has(p));
    }
    if (b.scope === 'user') {
      const u = data.users.find((x) => x.id === id);
      const keys = new Set([u?.email, u?.username?.toLowerCase()].filter(Boolean));
      return (e) => !e.bot && keys.has(e.user);
    }
    // A group: events by its members, and on its projects (once each).
    const members = new Set(data.users.filter((u) => u.groupIds.includes(id)).flatMap((u) => [u.email, u.username.toLowerCase()]).filter(Boolean));
    const projects = new Set(data.projects.filter((p) => p.groupIds.includes(id)).map((p) => p.id));
    return (e) => (!e.bot && members.has(e.user)) || e.projectIds.some((p) => projects.has(p));
  }

  /** Every budget with what it used in its window, its state, and whether it is restricted now. */
  status(oppId, data) {
    const { budgets, restrictions } = this.state(oppId);
    return budgets.map((b) => {
      const from = data.now - b.days * DAY;
      const match = this.#matcher(data, b);
      const hits = data.events.filter((e) => e.at >= from && (b.kind === 'all' || e.kind === b.kind) && match(e));
      const used = r2(hits.reduce((t, e) => t + e.credits, 0));
      const pct = Math.round((used / b.credits) * 1000) / 10;
      const restricted = restrictions.find((r) => r.budgetId === b.id && !r.liftedAt) ?? null;
      const state = restricted ? 'restricted' : used >= b.credits ? 'over' : pct >= b.warnAt ? 'warn' : 'ok';
      return { ...b, used, left: r2(Math.max(0, b.credits - used)), pct, state, events: hits.length, restriction: restricted ? { id: restricted.id, at: restricted.at, by: restricted.by, targets: restricted.targets.map(({ before, ...t }) => t) } : null, canRestrict: data.activityOk && b.scope !== 'tenant', usageKnown: data.activityOk };
    });
  }

  /** Credits in a window by action, user, project and application, for the overview. */
  breakdown(data, days) {
    const from = data.now - (WINDOWS.includes(days) ? days : 30) * DAY;
    const list = data.events.filter((e) => e.at >= from);
    const sum = (key) => {
      const m = new Map();
      for (const e of list) for (const k of key(e)) {
        const cur = m.get(k) ?? { name: k, credits: 0, count: 0 };
        cur.credits += e.credits;
        cur.count += 1;
        m.set(k, cur);
      }
      return [...m.values()].map((x) => ({ ...x, credits: r2(x.credits) })).sort((a, b) => b.credits - a.credits).slice(0, 50);
    };
    const pname = new Map(data.projects.map((p) => [p.id, p.label]));
    const aname = new Map(data.applications.map((a) => [a.id, a.label]));
    const byKind = { ai: 0, fusion: 0, other: 0 };
    for (const e of list) byKind[e.kind] = r2(byKind[e.kind] + e.credits);
    return {
      days,
      total: r2(list.reduce((t, e) => t + e.credits, 0)),
      events: list.length,
      byKind,
      byAction: sum((e) => [actionLabel(e.action)]),
      byUser: sum((e) => [e.bot ? 'Automation (Auto Triage / Auto Remediation)' : e.userLabel || 'Unknown']),
      byProject: sum((e) => (e.projectIds.length ? e.projectIds.map((id) => pname.get(id) ?? id) : e.projects.length ? e.projects : ['No project'])),
      byApplication: sum((e) => e.applicationIds.map((id) => aname.get(id) ?? id)),
      // Day by day, for a small chart.
      byDay: Array.from({ length: days }, (_, i) => {
        const start = new Date(data.now - (days - 1 - i) * DAY).toISOString().slice(0, 10);
        return { day: start, credits: r2(list.filter((e) => new Date(e.at).toISOString().slice(0, 10) === start).reduce((t, e) => t + e.credits, 0)) };
      }),
    };
  }

  // ——— Restricting and lifting ———
  /** Who and what a restriction of this budget would change. */
  plan(data, b) {
    const roles = b.kind === 'ai' ? ROLES.ai : b.kind === 'fusion' ? ROLES.fusion : [...ROLES.ai, ...ROLES.fusion];
    if (b.scope === 'user' || b.scope === 'group') {
      const users = b.scope === 'user' ? data.users.filter((u) => u.id === b.target.id) : data.users.filter((u) => u.groupIds.includes(b.target.id));
      const skipped = users.filter((u) => data.keyUser && [u.username.toLowerCase(), u.email].includes(data.keyUser)).map((u) => `${u.label}: the API key’s own account is never restricted`);
      return { users: users.filter((u) => !(data.keyUser && [u.username.toLowerCase(), u.email].includes(data.keyUser))), roles, projects: [], skipped };
    }
    if (b.scope === 'project' || b.scope === 'application') {
      const ids = b.scope === 'project' ? [b.target.id] : [...new Set([...(data.applications.find((a) => a.id === b.target.id)?.projectIds ?? []), ...data.projects.filter((p) => p.applicationIds.includes(b.target.id)).map((p) => p.id)])];
      return { users: [], roles: [], projects: ids.map((id) => ({ id, label: data.projects.find((p) => p.id === id)?.label ?? id })), fusion: b.kind !== 'ai', autoTriage: b.kind !== 'fusion', skipped: [] };
    }
    return { users: [], roles: [], projects: [], skipped: ['A budget on the whole tenant is watched only.'] };
  }

  async restrict(opp, connection, budgetId, actor, data, { auto = false } = {}) {
    const b = this.state(opp.id).budgets.find((x) => x.id === budgetId);
    if (!b) throw fail(404, 'That budget is gone.');
    if (this.state(opp.id).restrictions.some((r) => r.budgetId === b.id && !r.liftedAt)) throw fail(409, 'This budget is restricted already.');
    const plan = this.plan(data, b);
    if (!plan.users.length && !plan.projects.length) throw fail(409, plan.skipped[0] ?? `Nothing to restrict: no ${b.scope === 'group' ? 'member of the group' : b.scope} was found in the tenant.`);
    const client = this.#client(connection);
    const targets = [];
    const problems = [...plan.skipped];
    if (plan.users.length) {
      const base = admin(connection);
      let clientUuid;
      try {
        const found = listOf(await client.request(`${base}/clients`, { query: { clientId: 'ast-app', max: 1, search: true }, retries: 1 }), 'clients');
        clientUuid = found.find((c) => c.clientId === 'ast-app')?.id ?? found[0]?.id;
      } catch (e) {
        throw fail(e.status === 403 ? 403 : 502, e.status === 403 ? 'The API key may not manage users’ roles (its account needs IAM rights to manage users).' : `Could not read the tenant’s roles: ${e.message}`);
      }
      if (!clientUuid) throw fail(502, 'The tenant has no ast-app client to take roles from.');
      for (const u of plan.users) {
        try {
          const direct = listOf(await client.request(`${base}/users/${encodeURIComponent(u.id)}/role-mappings/clients/${clientUuid}`, { retries: 1 }), 'roles');
          const remove = direct.filter((r) => plan.roles.includes(r.name) && !NEVER.has(r.name)).map((r) => ({ id: r.id, name: r.name }));
          if (!remove.length) {
            problems.push(`${u.label}: holds none of these roles directly${direct.length ? ' (they may come from a group or a composite role such as ast-admin, which are not changed)' : ''}`);
            continue;
          }
          await client.request(`${base}/users/${encodeURIComponent(u.id)}/role-mappings/clients/${clientUuid}`, { method: 'DELETE', body: remove, retries: 0 });
          targets.push({ type: 'user', id: u.id, label: u.label, clientUuid, before: remove, what: `AI roles removed: ${remove.map((r) => r.name).join(', ')}` });
        } catch (e) {
          problems.push(`${u.label}: ${e.status === 403 ? 'the API key may not change this user’s roles' : e.message}`);
        }
      }
    }
    for (const p of plan.projects) {
      if (plan.fusion) {
        try {
          const list = await client.request('/api/configuration/project', { query: { 'project-id': p.id }, retries: 1 });
          const entry = (Array.isArray(list) ? list : []).find((x) => x?.key === 'scan.config.ai.fusionEnabled');
          if (!entry) problems.push(`${p.label}: has no Fusion setting`);
          else if (String(entry.value) === 'false') problems.push(`${p.label}: Fusion is off already`);
          else {
            const off = typeof entry.value === 'boolean' ? false : 'false';
            await client.request('/api/configuration/project', { method: 'PATCH', query: { 'project-id': p.id }, body: [{ ...entry, value: off, originLevel: 'Project' }], retries: 0 });
            targets.push({ type: 'fusion', id: p.id, label: p.label, before: entry, what: 'Fusion turned off' });
          }
        } catch (e) {
          problems.push(`${p.label}: ${e.status === 403 ? 'the API key may not change its Fusion setting' : `Fusion: ${e.message}`}`);
        }
      }
      if (plan.autoTriage) {
        try {
          const path = `/api/ai-agents-coordinator/projects/${encodeURIComponent(p.id)}/configuration`;
          const cfg = await client.request(path, { retries: 1 });
          const list = Array.isArray(cfg?.configurations) ? cfg.configurations : [];
          const at = list.find((c) => c?.feature === 'auto_triage');
          if (!at?.enabled) problems.push(`${p.label}: Auto Triage is not on`);
          else {
            await client.request(path, { method: 'PUT', body: { configurations: list.map((c) => (c.feature === 'auto_triage' ? { ...c, enabled: false } : c)) }, retries: 0 });
            targets.push({ type: 'autoTriage', id: p.id, label: p.label, before: list, what: 'Auto Triage turned off' });
          }
        } catch (e) {
          problems.push(`${p.label}: ${e.status === 403 ? 'the API key may not change its Auto Triage' : `Auto Triage: ${e.message}`}`);
        }
      }
    }
    if (!targets.length) throw fail(409, `Nothing was changed. ${problems.join(' · ')}`);
    const r = { id: randomUUID(), budgetId: b.id, budget: this.#name(b), at: new Date().toISOString(), by: auto ? 'Light Credit Guard (by itself)' : actor.name, targets, problems };
    this.#save(opp.id, (s) => s.restrictions.push(r));
    return r;
  }

  /** Give back what a restriction changed. `data` (the latest read): what the budget had used when it was lifted. */
  async lift(opp, connection, budgetId, actor, data = null) {
    const r = this.state(opp.id).restrictions.find((x) => x.budgetId === budgetId && !x.liftedAt);
    if (!r) throw fail(404, 'This budget is not restricted.');
    const client = this.#client(connection);
    const base = admin(connection);
    const problems = [];
    await mapWithConcurrency(r.targets, 1, async (t) => {
      try {
        if (t.type === 'user') await client.request(`${base}/users/${encodeURIComponent(t.id)}/role-mappings/clients/${t.clientUuid}`, { method: 'POST', body: t.before, retries: 1 });
        else if (t.type === 'fusion') await client.request('/api/configuration/project', { method: 'PATCH', query: { 'project-id': t.id }, body: [{ ...t.before, originLevel: 'Project' }], retries: 1 });
        else if (t.type === 'autoTriage') await client.request(`/api/ai-agents-coordinator/projects/${encodeURIComponent(t.id)}/configuration`, { method: 'PUT', body: { configurations: t.before }, retries: 1 });
      } catch (e) {
        problems.push(`${t.label}: ${e.message}`);
      }
    });
    if (problems.length === r.targets.length) throw fail(502, `Nothing could be given back: ${problems.join(' · ')}`);
    this.#save(opp.id, (s) => {
      const x = s.restrictions.find((y) => y.id === r.id);
      x.liftedAt = new Date().toISOString();
      x.liftedBy = actor.name;
      x.liftProblems = problems;
      // A budget that restricts by itself waits for new use before it restricts again: lifting it is a choice.
      x.usedAtLift = data ? this.status(opp.id, data).find((b) => b.id === budgetId)?.used ?? null : null;
    });
    return { lifted: r.targets.length - problems.length, problems };
  }

  /** Budgets set to restrict by themselves, used up and not restricted yet: restrict them now. */
  async enforce(opp, connection, data) {
    const done = [];
    for (const b of this.status(opp.id, data)) {
      if (!b.enforce || b.state !== 'over' || !b.canRestrict) continue;
      const lifted = this.state(opp.id).restrictions.filter((r) => r.budgetId === b.id && r.liftedAt).at(-1);
      if (lifted && lifted.usedAtLift !== null && lifted.usedAtLift !== undefined && b.used <= lifted.usedAtLift) continue;
      try {
        done.push(await this.restrict(opp, connection, b.id, { name: 'Light Credit Guard' }, data, { auto: true }));
      } catch {
        // Tried again at the next read.
      }
    }
    return done;
  }

  #name(b) {
    const what = b.kind === 'ai' ? 'AI Triage & Remediation' : b.kind === 'fusion' ? 'Fusion' : 'All credits';
    return `${what} · ${b.scope === 'tenant' ? 'whole tenant' : `${b.scope} ${b.target?.label ?? ''}`} · ${b.credits} credits / ${b.days} days`;
  }
}
