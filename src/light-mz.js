/**
 * Light Mission Zero: the workbench of CxMissionZero (cxsmtp/CxDetectionDateBaseReminder), light, for a POV.
 * Load the findings of chosen projects and branches detected in the last 7, 10 or 30 days (never more), then AI
 * Triage all of them, or AI Remediate all the confirmed ones, in one click, and watch it work: the verdicts, the
 * fixes, the credits AI used and the value. A report of it all downloads as one page.
 *
 *   projects        GET /api/projects (id, name, mainBranch)
 *   branches        GET /api/projects/branches?project-id=  (else the branches of its recent scans)
 *   latest scan     GET /api/scans?project-id=&statuses=Completed&sort=-created_at&limit=50&branch=   (each scan's own
 *                   branch is checked: some tenants ignore the branch parameter)
 *   findings        GET /api/results/?scan-id=&include-nodes=false&offset=<page>&limit=500   (offset is a page number;
 *                   every engine; firstFoundAt is when it was first detected)
 *   AI Triage       POST /api/ai-triage/triage  and  GET /api/ai-triage/triage/{projectId}/{groupId}  (the verdict)
 *   AI Remediation  POST /api/remediation/remediate  and  GET /api/remediation/remediation-details/{scanId}/{id}
 *
 * The runs themselves go through AiActions (src/ai-actions.js): planned first, the POV's credit pool and the
 * tenant's credits checked, never twice, and every request in the POV's ledger.
 */
import { CxClient, mapWithConcurrency } from './cxone/client.js';
import { fail, text } from './db.js';

export const WINDOWS = [7, 10, 30];
const DAY = 86_400_000;
const PAGE = 500;
const MAX_PAGES = 40;
const MAX_PROJECTS = 50;
// A load never holds more than this in memory: enough for any POV, and the server stays light.
export const MAX_FINDINGS = 20_000;
// Long loops give way to other requests every so often, so a big load never blocks the server.
const breathe = () => new Promise((r) => setImmediate(r));
const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
const ENGINE = { sast: 'SAST', sca: 'SCA', kics: 'IaC (KICS)', iac: 'IaC (KICS)', 'sca-container': 'Containers', containers: 'Containers', 'secret-detection': 'Secrets', secrets: 'Secrets', apisec: 'API security', 'api-security': 'API security', sscs: 'Supply chain' };
const SETTLED = new Set(['VULNERABLE', 'PROPOSED_NOT_EXPLOITABLE', 'NOT_EXPLOITABLE', 'UNCERTAIN', 'CONFIRMED', 'URGENT', 'RISK_ACCEPTED', 'FAILED']);
const PROJECT_CACHE_MS = 5 * 60_000;

export const engineOf = (type) => ENGINE[String(type ?? '').toLowerCase()] ?? (String(type ?? '').toUpperCase() || 'Other');
const branchOf = (s) => String(s?.branch ?? s?.branchName ?? s?.metadata?.Handler?.GitHandler?.branch ?? '').replace(/^refs\/heads\//, '');
const timeOf = (v) => {
  if (v === null || v === undefined || v === '') return NaN;
  const n = typeof v === 'number' || /^\d+$/.test(String(v)) ? Number(v) : NaN;
  return Number.isFinite(n) ? (n < 1e11 ? n * 1000 : n) : Date.parse(String(v));
};
/** The id Checkmarx One keeps an AI Triage verdict under: SAST its similarity id; SCA with the package and project. */
export function groupIdOf(r) {
  if (r.type === 'sca') return r.packageIdentifier ? `${r.similarityId}#-#${r.packageIdentifier}#-#${r.projectId}` : '';
  return r.similarityId || '';
}

export class LightMissionZero {
  #db;
  #client;
  #projects = new Map(); // oppId → { at, list }
  #loads = new Map(); // oppId → the last load, with its findings

  constructor({ db, clientFor = (c) => new CxClient(c) }) {
    this.#db = db;
    this.#client = clientFor;
  }

  // ——— What is kept: the scope, the last load's summary, and the findings sent to AI with what came back ———
  #all() {
    return this.#db.read('lightmz', {});
  }
  saved(oppId) {
    const s = this.#all()[oppId] ?? {};
    return { scope: s.scope ?? null, summary: s.summary ?? null, tracked: s.tracked ?? {} };
  }
  #save(oppId, fn) {
    const all = this.#all();
    const s = { tracked: {}, ...(all[oppId] ?? {}) };
    fn(s);
    // Only the newest 3000 findings sent are followed.
    const keys = Object.keys(s.tracked);
    if (keys.length > 3000) for (const k of keys.sort((a, b) => (s.tracked[a].sentAt < s.tracked[b].sentAt ? -1 : 1)).slice(0, keys.length - 3000)) delete s.tracked[k];
    all[oppId] = s;
    this.#db.write('lightmz', all);
  }
  forget(oppId) {
    const all = this.#all();
    delete all[oppId];
    this.#db.write('lightmz', all);
    this.#loads.delete(oppId);
    this.#projects.delete(oppId);
  }
  /** The last load with its findings (in memory; handed over to the next version like the rest). */
  loaded(oppId) {
    return this.#loads.get(oppId) ?? null;
  }
  handoff() {
    return { loads: [...this.#loads] };
  }
  adopt(state) {
    for (const [k, v] of state?.loads ?? []) this.#loads.set(k, v);
  }

  /** The tenant's projects, with their primary branch (kept 5 minutes). */
  async projects(opp, connection, { force = false } = {}) {
    const hit = this.#projects.get(opp.id);
    if (hit && !force && Date.now() - hit.at < PROJECT_CACHE_MS) return hit.list;
    const client = this.#client(connection);
    const list = [];
    for await (const p of client.paginate('/api/projects', { itemsKey: 'projects', limit: 100, maxItems: 2000 })) {
      if (p?.id) list.push({ id: String(p.id), name: text(p.name, 200), mainBranch: text(p.mainBranch ?? '', 200) });
    }
    list.sort((a, b) => a.name.localeCompare(b.name));
    this.#projects.set(opp.id, { at: Date.now(), list });
    return list;
  }

  /** A project's branches: its own list, else the branches of its recent scans. */
  async branches(connection, projectId) {
    const client = this.#client(connection);
    const names = new Set();
    try {
      const body = await client.request('/api/projects/branches', { query: { 'project-id': projectId, limit: 500, offset: 0 }, retries: 1 });
      for (const b of Array.isArray(body) ? body : Array.isArray(body?.branches) ? body.branches : []) names.add(text(typeof b === 'string' ? b : b?.name ?? b?.branch ?? '', 200));
    } catch {
      // Older tenants: the scans say.
    }
    if (!names.size) {
      const body = await client.request('/api/scans', { query: { 'project-id': projectId, statuses: 'Completed', sort: '-created_at', limit: 200, offset: 0 }, retries: 1 });
      for (const s of Array.isArray(body?.scans) ? body.scans : []) names.add(branchOf(s));
    }
    names.delete('');
    return [...names].sort();
  }

  /** The latest completed scan of a project on a branch (any branch when none is given). */
  async #latestScan(client, projectId, branch) {
    const body = await client.request('/api/scans', { query: { 'project-id': projectId, statuses: 'Completed', sort: '-created_at', limit: 50, offset: 0, ...(branch ? { branch } : {}) }, retries: 1 });
    const scans = Array.isArray(body?.scans) ? body.scans : Array.isArray(body) ? body : [];
    const s = scans.find((x) => x?.id && (!branch || branchOf(x) === branch));
    return s ? { id: String(s.id), branch: branchOf(s), at: s.updatedAt ?? s.createdAt ?? null } : null;
  }

  /**
   * Load the findings of the chosen projects (on their chosen branch, else their primary branch, else their latest
   * scan's) first detected in the last `days` days. `now` is for tests.
   */
  async load(opp, connection, { projectIds = [], branchFor = {}, days = 30, now = Date.now() } = {}) {
    if (!WINDOWS.includes(Number(days))) throw fail(400, 'Choose 7, 10 or 30 days.');
    const ids = [...new Set((Array.isArray(projectIds) ? projectIds : []).map(String))].filter(Boolean);
    if (!ids.length) throw fail(400, 'Choose at least one project.');
    if (ids.length > MAX_PROJECTS) throw fail(400, `Choose up to ${MAX_PROJECTS} projects at a time.`);
    const known = new Map((await this.projects(opp, connection)).map((p) => [p.id, p]));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length) throw fail(400, 'A chosen project is not in the tenant any more: read the projects again.');
    const client = this.#client(connection);
    const from = now - Number(days) * DAY;
    const findings = [];
    const projects = [];
    let capped = false;
    await mapWithConcurrency(ids, 4, async (pid) => {
      const p = known.get(pid);
      const chosen = text(branchFor?.[pid] ?? '', 200);
      const row = { projectId: pid, name: p.name, branch: chosen || p.mainBranch || '', how: chosen ? 'chosen' : p.mainBranch ? 'primary' : 'latest', scanId: null, scanAt: null, findings: 0, error: '' };
      try {
        let scan = await this.#latestScan(client, pid, row.branch);
        if (!scan && !chosen && row.branch) {
          scan = await this.#latestScan(client, pid, '');
          row.how = 'latest';
        }
        if (!scan) {
          row.error = row.branch ? `No completed scan on ${row.branch}.` : 'No completed scan yet.';
          projects.push(row);
          return;
        }
        Object.assign(row, { scanId: scan.id, scanAt: scan.at, branch: scan.branch || row.branch });
        // GET /api/results numbers pages, not rows: page 0, 1, 2… until a short page.
        for (let page = 0; page < MAX_PAGES; page += 1) {
          if (findings.length >= MAX_FINDINGS) {
            capped = true;
            break;
          }
          const body = await client.request('/api/results/', { query: { 'scan-id': scan.id, 'include-nodes': false, offset: page, limit: PAGE }, retries: 1 });
          const list = Array.isArray(body?.results) ? body.results : [];
          await breathe();
          for (const r of list) {
            if (findings.length >= MAX_FINDINGS) {
              capped = true;
              break;
            }
            const found = timeOf(r.firstFoundAt ?? r.firstDetectionDate ?? r.foundAt ?? r.created);
            if (!Number.isFinite(found) || found < from) continue;
            const type = String(r.type ?? '').toLowerCase();
            const f = {
              projectId: pid,
              projectName: p.name,
              branch: row.branch,
              scanId: scan.id,
              type,
              engine: engineOf(type),
              alternateId: String(r.alternateId ?? ''),
              similarityId: String(r.similarityId ?? ''),
              packageIdentifier: String(r.data?.packageIdentifier ?? ''),
              severity: String(r.severity ?? '').toUpperCase(),
              state: String(r.state ?? '').toUpperCase() || 'TO_VERIFY',
              name: text(r.data?.queryName ?? r.data?.packageIdentifier ?? r.data?.issueType ?? r.vulnerabilityDetails?.cveName ?? r.id, 160),
              where: text(r.data?.nodes?.[0]?.fileName ?? r.data?.fileName ?? r.data?.filename ?? r.data?.packageIdentifier ?? '', 200),
              foundAt: new Date(found).toISOString(),
            };
            f.groupId = groupIdOf(f);
            findings.push(f);
            row.findings += 1;
          }
          if (list.length < PAGE) break;
          // Still full on the last page read: there were more.
          if (page === MAX_PAGES - 1) capped = true;
        }
      } catch (e) {
        row.error = e.status === 403 ? 'The API key may not read this project’s results.' : e.message;
      }
      projects.push(row);
    });
    projects.sort((a, b) => a.name.localeCompare(b.name));
    const load = { oppId: opp.id, at: now, readAt: new Date(now).toISOString(), days: Number(days), projects, findings, capped };
    this.#loads.set(opp.id, load);
    const summary = this.summarise(load);
    this.#save(opp.id, (s) => {
      s.scope = { projectIds: ids, branchFor: Object.fromEntries(Object.entries(branchFor ?? {}).filter(([k, v]) => ids.includes(k) && v).map(([k, v]) => [k, text(v, 200)])), days: Number(days) };
      s.summary = summary;
    });
    return load;
  }

  /** Counts for the page and the report: by engine, severity and state; what AI can take on. */
  summarise(load, tracked = null) {
    const sent = new Set(Object.keys(tracked ?? this.saved(load.oppId ?? '').tracked ?? {}));
    const byEngine = {};
    const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
    const byState = {};
    const byDay = {};
    let toTriage = 0;
    let toFix = 0;
    for (const f of load.findings) {
      const e = (byEngine[f.engine] ??= { total: 0, ...Object.fromEntries(SEVERITIES.map((s) => [s, 0])) });
      e.total += 1;
      if (f.severity in e) e[f.severity] += 1;
      if (f.severity in bySeverity) bySeverity[f.severity] += 1;
      byState[f.state] = (byState[f.state] ?? 0) + 1;
      const d = f.foundAt.slice(0, 10);
      byDay[d] = (byDay[d] ?? 0) + 1;
      if (['sast', 'sca'].includes(f.type) && f.alternateId) {
        // Findings already sent to AI from here are not counted again.
        if (f.state === 'TO_VERIFY' && !sent.has(`triage|${f.alternateId}`)) toTriage += 1;
        if ((f.state === 'CONFIRMED' || f.state === 'URGENT') && !sent.has(`remediation|${f.alternateId}`)) toFix += 1;
      }
    }
    return { readAt: load.readAt, days: load.days, total: load.findings.length, capped: Boolean(load.capped), max: MAX_FINDINGS, projects: load.projects.map(({ projectId, name, branch, how, scanId, scanAt, findings, error }) => ({ projectId, name, branch, how, scanId, scanAt, findings, error })), byEngine, bySeverity, byState, byDay, toTriage, toFix };
  }

  /** The loaded findings in the shape AiActions plans from. */
  forAi(oppId) {
    const load = this.#loads.get(oppId);
    if (!load) throw fail(409, 'Load the findings first.');
    return { readAt: load.readAt, findings: load.findings.filter((f) => ['sast', 'sca'].includes(f.type) && f.alternateId).map((f) => ({ ...f, state: f.state === 'URGENT' ? 'CONFIRMED' : f.state })) };
  }

  /** After a run: follow what was sent, to show its verdicts and fixes. */
  track(oppId, action, rows) {
    const at = new Date().toISOString();
    this.#save(oppId, (s) => {
      for (const r of rows) {
        const k = `${action}|${r.alternateId}`;
        s.tracked[k] = { action, alternateId: r.alternateId, projectId: r.projectId, projectName: r.projectName, scanId: r.scanId, type: r.type, groupId: r.groupId ?? groupIdOf(r), severity: r.severity, name: r.name, sentAt: at, status: 'sent' };
      }
    });
  }

  /**
   * Ask Checkmarx One how the findings sent are doing: the triage verdicts and the remediation fixes. Up to `max`
   * of the ones not settled yet, newest first; settled ones are not asked again.
   */
  async progress(opp, connection, { max = 60 } = {}) {
    const { tracked } = this.saved(opp.id);
    const open = Object.entries(tracked).filter(([, t]) => !['done', 'failed', 'none'].includes(t.status)).sort((a, b) => (a[1].sentAt < b[1].sentAt ? 1 : -1)).slice(0, max);
    if (!open.length) return this.progressOf(opp.id);
    const client = this.#client(connection);
    const updates = {};
    await mapWithConcurrency(open, 4, async ([k, t]) => {
      try {
        if (t.action === 'triage') {
          if (!t.groupId) return void (updates[k] = { status: 'none', note: 'Checkmarx One gave no group id to look the verdict up by.' });
          const b = await client.request(`/api/ai-triage/triage/${encodeURIComponent(t.projectId)}/${encodeURIComponent(t.groupId)}`, { retries: 0 });
          const verdict = String(b?.triageStatus ?? '').toUpperCase();
          const job = String(b?.jobStatus ?? '').toUpperCase();
          if (job === 'FAILED' || verdict === 'FAILED') updates[k] = { status: 'failed', note: text(b?.error ?? b?.message ?? 'AI Triage failed', 300) };
          else if (verdict && SETTLED.has(verdict)) updates[k] = { status: 'done', verdict, summary: text(b?.summary ?? b?.analysis?.summary ?? '', 600), confidence: b?.analysis?.confidence?.score ?? null, reachability: text(b?.reachabilityStatus ?? b?.analysis?.reachability?.status ?? '', 40), exploitability: text(b?.exploitabilityStatus ?? b?.analysis?.exploitability?.status ?? '', 40) };
          else updates[k] = { status: 'running' };
        } else {
          const b = await client.request(`/api/remediation/remediation-details/${encodeURIComponent(t.scanId)}/${encodeURIComponent(t.alternateId)}`, { retries: 0 });
          const r = Array.isArray(b?.results) ? b.results[0] : b;
          const job = String(r?.jobStatus ?? r?.status ?? '').toUpperCase();
          if (job === 'FAILED' || r?.data?.error) updates[k] = { status: 'failed', note: text(r?.data?.error ?? 'AI Remediation failed', 300) };
          else if (r?.finishedAt || r?.data?.summary || (r?.data?.file_changes ?? []).length) updates[k] = { status: 'done', summary: text(r?.data?.summary ?? r?.data?.analysis?.what ?? '', 600), files: (r?.data?.file_changes ?? []).map((c) => text(c?.file_path, 200)).filter(Boolean).slice(0, 20), pr: /^https:\/\//.test(String(r?.autoPr?.url ?? '')) ? text(r.autoPr.url, 500) : '' };
          else updates[k] = { status: 'running' };
        }
      } catch (e) {
        // No record yet: still running, until 6 minutes (triage) or 40 minutes (remediation) have passed.
        if (e.status === 404) {
          const waited = Date.now() - Date.parse(t.sentAt);
          updates[k] = waited > (t.action === 'triage' ? 20 : 40) * 60_000 ? { status: 'none', note: 'Checkmarx One has no record of it.' } : { status: 'running' };
        } else updates[k] = { status: t.status, note: e.status === 403 ? 'The API key may not read AI results.' : text(e.message, 200) };
      }
    });
    this.#save(opp.id, (s) => {
      for (const [k, u] of Object.entries(updates)) if (s.tracked[k]) Object.assign(s.tracked[k], u, { checkedAt: new Date().toISOString() });
    });
    return this.progressOf(opp.id);
  }

  /** What the findings sent have come to, counted, and the latest of them. */
  progressOf(oppId) {
    const list = Object.values(this.saved(oppId).tracked);
    const count = (action) => {
      const l = list.filter((t) => t.action === action);
      const c = { sent: l.length, running: 0, done: 0, failed: 0, none: 0, verdicts: {} };
      for (const t of l) {
        c[t.status === 'sent' ? 'running' : t.status] = (c[t.status === 'sent' ? 'running' : t.status] ?? 0) + 1;
        if (t.verdict) c.verdicts[t.verdict] = (c.verdicts[t.verdict] ?? 0) + 1;
      }
      c.prs = l.filter((t) => t.pr).length;
      return c;
    };
    return { triage: count('triage'), remediation: count('remediation'), latest: list.sort((a, b) => ((b.checkedAt ?? b.sentAt) < (a.checkedAt ?? a.sentAt) ? -1 : 1)).slice(0, 100) };
  }
}
