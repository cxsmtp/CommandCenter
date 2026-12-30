/**
 * Reads one POV's tenant from Checkmarx One: what the SE wants to know every few minutes.
 *
 *  - projects (count, and the newest ones)
 *  - scans of the last 7 days: who ran them, from where, how they ended (and why a failed one failed)
 *  - scans queued or running right now
 *  - open results by severity on each project's latest completed scan
 *
 * A handful of calls for a POV-sized tenant. Reads only: nothing is ever written to Checkmarx One.
 */
import { CxClient, extractItems, mapWithConcurrency } from './cxone/client.js';

export const SCAN_WINDOW_DAYS = 7;
const MAX_SCANS = Number(process.env.CC_MAX_SCANS) || 500;
const MAX_HISTORY_SCANS = Number(process.env.CC_MAX_HISTORY_SCANS) || 20000;
const MAX_PROJECTS = Number(process.env.CC_MAX_PROJECTS) || 500;
const CHUNK = 50;
// The severity counts are the slowest answer of a read: fewer scans a request, more requests side by side.
const SUMMARY_CHUNK = 15;
const SUMMARIES_AT_ONCE = 6;
// What Checkmarx One says about one finished scan is asked once: its results stay, its risks are asked again after a day.
const RESULTS_KEPT_MS = 30 * 86_400_000;
const RISKS_KEPT_MS = 20 * 3_600_000;
/** Pages of one list asked for at the same time. */
const PAGES_AT_ONCE = 5;
/** Lets the server answer whoever is waiting before going on. */
const breathe = () => new Promise((r) => setImmediate(r));
const DAY = 86_400_000;
export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
// Engine counters in GET /api/scan-summary (package counters would count SCA twice).
const COUNTER_KEYS = ['sastCounters', 'scaCounters', 'kicsCounters', 'containersCounters', 'apiSecCounters', 'microEnginesCounters', 'scsCounters'];

const text = (v, max = 200) => (v === null || v === undefined ? '' : String(v).trim().slice(0, max));
const timeOf = (iso) => {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? t : 0;
};
const chunks = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
/**
 * Integrations a tenant can only show by name: a scan tag (the CLI's --tags, a plugin's own), an IAM client or service
 * account (ServiceNow's Vulnerability Response pulls findings with one; a CI server may scan with one). Only which of
 * these a name mentions is kept, never the name itself.
 */
export const INTEGRATIONS = {
  servicenow: /service[\s_-]*now/i,
  bamboo: /bamboo/i,
  travis: /travis/i,
  codebuild: /code[\s_-]*build/i,
  circleci: /circle[\s_-]*ci/i,
  jenkins: /jenkins/i,
  teamcity: /team[\s_-]*city/i,
  'gitlab-ci': /gitlab/i,
  'bitbucket-pipelines': /bitbucket/i,
  'azure-pipelines': /azure[\s_-]*(devops|pipelines)|\bado\b/i,
  'github-actions': /github[\s_-]*action/i,
  windsurf: /windsurf|codeium/i,
};
/** The integration a scan's tags name ("ci:bamboo", "pipeline=travis"), as "tag <integration>"; '' when none. */
export function toolTag(tags) {
  const pairs = Array.isArray(tags) ? tags.map((t) => [t, '']) : Object.entries(tags && typeof tags === 'object' ? tags : {});
  for (const [k, v] of pairs.slice(0, 30)) {
    const words = `${k} ${typeof v === 'string' ? v : ''}`;
    const hit = Object.entries(INTEGRATIONS).find(([, re]) => re.test(words));
    if (hit) return `tag ${hit[0]}`;
  }
  return '';
}
const SAFE_KEY = (k) => !['__proto__', 'constructor', 'prototype'].includes(k);

export function engineNames(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    let name = text(raw, 40).toLowerCase();
    if (name === 'iac' || name === 'iac-security') name = 'kics';
    if (name === 'container' || name === 'containers-security') name = 'containers';
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

/** Why a scan failed, from its status details ("sast: out of memory"). */
export function failureReason(scan) {
  return (Array.isArray(scan?.statusDetails) ? scan.statusDetails : [])
    .filter((d) => /fail/i.test(String(d?.status ?? '')))
    .map((d) => [text(d?.name, 40), text(d?.details, 240)].filter(Boolean).join(': '))
    .filter(Boolean)
    .join('; ')
    .slice(0, 400);
}

/** Fusion or LAST, from the scan's own AI settings (src/fusion-usage.js in CxMissionZero). */
export function scanTypeOf(scan) {
  const engines = Array.isArray(scan?.engines) ? scan.engines.map((e) => String(e).toLowerCase()) : [];
  if (!engines.includes('ai')) return 'none';
  const configs = Array.isArray(scan?.metadata?.configs) ? scan.metadata.configs : [];
  const ai = configs.find((c) => String(c?.type ?? '').toLowerCase() === 'ai')?.value;
  const yes = (v) => v === true || v === 'true';
  // (The Checkmarx One capability map, Dec 2026: Fusion is configs.ai.fusionEnabled, LLM-based SAST is
  // configs.ai.pansophiaEnabled, both strings.)
  if (yes(ai?.fusionEnabled)) return 'fusion';
  if (yes(ai?.pansophiaEnabled)) return 'last';
  const on = ai?.fusionEnabled;
  return on === false || on === 'false' ? 'last' : 'fusion';
}

/** The engines that finished in a scan (statusDetails Completed), each with how long it took in seconds. */
export function enginesDone(scan) {
  const out = {};
  for (const d of Array.isArray(scan?.statusDetails) ? scan.statusDetails : []) {
    if (!/^completed$/i.test(String(d?.status ?? ''))) continue;
    const name = engineNames([d?.name])[0];
    if (!name) continue;
    const secs = (Date.parse(d?.endDate) - Date.parse(d?.startDate)) / 1000;
    out[name] = Number.isFinite(secs) && secs >= 0 ? Math.round(secs) : null;
  }
  return out;
}
const incrementalOf = (scan) => {
  if (scan?.isIncremental === true || scan?.isIncremental === 'true') return true;
  const sast = (Array.isArray(scan?.metadata?.configs) ? scan.metadata.configs : []).find((c) => String(c?.type ?? '').toLowerCase() === 'sast')?.value;
  return sast?.incremental === true || sast?.incremental === 'true';
};

const ORIGIN_LABELS = [
  [/jenkins/i, 'Jenkins'],
  [/git\s*hub[\s_-]*action|gh[\s_-]*action/i, 'GitHub Actions'],
  [/azure|\bado\b|vsts|\btfs\b/i, 'Azure DevOps'],
  [/git\s*lab/i, 'GitLab CI'],
  [/bit\s*bucket/i, 'Bitbucket Pipelines'],
  [/team\s*city/i, 'TeamCity'],
  [/bamboo/i, 'Bamboo'],
  [/circle\s*ci/i, 'CircleCI'],
  [/travis/i, 'Travis CI'],
  [/code\s*build/i, 'AWS CodeBuild'],
  [/vs\s*code/i, 'VS Code'],
  [/visual\s*studio/i, 'Visual Studio'],
  [/jetbrains|intellij/i, 'JetBrains'],
  [/eclipse/i, 'Eclipse'],
  [/web\s*hook|\bscm\b|pull[\s_-]*request/i, 'Code repository (webhook)'],
  [/git\s*hub/i, 'GitHub'],
  [/web\s*app|web\s*portal|\bportal\b|\bui\b|manual|^web$/i, 'Web portal'],
  [/postman|\bapi\b|\brest\b/i, 'API'],
  [/\bcli\b|ast[\s_-]*cli|cx[\s_-]*cli/i, 'CLI'],
];
/** Where a scan came from, as a readable label (taken from CxMissionZero's src/projections.js). */
export function scanOrigin(scan) {
  const labelOf = (v) => ORIGIN_LABELS.find(([re]) => re.test(v))?.[1] ?? '';
  const said = text(scan?.sourceOrigin, 60);
  if (said) return labelOf(said) || said;
  return labelOf(text(scan?.userAgent, 200)) || labelOf(text(scan?.sourceType, 60)) || '';
}

export function slimScan(s) {
  return {
    id: text(s.id, 80),
    projectId: text(s.projectId, 80),
    projectName: text(s.projectName, 300),
    status: text(s.status, 40) || 'Unknown',
    branch: text(s.branch, 200),
    createdAt: s.createdAt ? new Date(timeOf(s.createdAt)).toISOString() : null,
    updatedAt: s.updatedAt ? new Date(timeOf(s.updatedAt)).toISOString() : null,
    initiator: text(s.initiator, 200),
    origin: scanOrigin(s),
    originRaw: text(s.sourceOrigin, 80),
    userAgent: text(s.userAgent, 200),
    sourceType: text(s.sourceType, 40),
    // A tag naming a CI or IDE tool: a pipeline that runs the CLI can say where it ran (--tags bamboo).
    toolTag: toolTag(s.tags),
    engines: engineNames(s.engines),
    // Each engine that finished, with its time (seconds), and whether SAST ran incrementally.
    done: enginesDone(s),
    incremental: incrementalOf(s),
    scanType: scanTypeOf(s),
    reason: /fail/i.test(String(s.status)) ? failureReason(s) : '',
  };
}

/**
 * What AI Triage and Remediation could act on in one scan summary: SAST and SCA results by state (the engines they
 * support). To verify: to triage, 1 credit each; confirmed (and urgent): to fix, 3 credits each.
 */
export function aiStatesOf(summary) {
  const out = { toVerify: 0, confirmed: 0, urgent: 0, notExploitable: 0, proposedNotExploitable: 0 };
  for (const key of ['sastCounters', 'scaCounters']) {
    for (const c of summary?.[key]?.stateCounters ?? []) {
      const st = String(c?.state ?? '').toUpperCase();
      const v = Number(c?.counter) || 0;
      if (st === 'TO_VERIFY') out.toVerify += v;
      else if (st === 'CONFIRMED') out.confirmed += v;
      else if (st === 'URGENT') out.urgent += v;
      else if (st === 'NOT_EXPLOITABLE') out.notExploitable += v;
      else if (st === 'PROPOSED_NOT_EXPLOITABLE') out.proposedNotExploitable += v;
    }
  }
  return out;
}

/** Results by severity from one scan summary (every engine's counters added up). */
export function severityOf(summary) {
  const sev = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const key of COUNTER_KEYS) {
    const list = summary?.[key]?.severityCounters;
    if (!Array.isArray(list)) continue;
    for (const c of list) {
      const s = String(c?.severity ?? '').toLowerCase();
      if (s in sev) sev[s] += Number(c?.counter) || 0;
    }
  }
  return sev;
}

/**
 * Every row of an offset/limit list: the first page says how many there are, the rest are asked for side by side (a
 * few at a time, within the client's own limit). Rows that moved to the next page meanwhile are kept once.
 */
async function allRows(client, path, { query = {}, itemsKey, limit = 100, maxItems = 1000 }) {
  // The most rows any page said there are: the list can grow while it is read.
  let known = null;
  const page = async (offset) => {
    const body = await client.request(path, { query: { ...query, offset, limit }, first: true });
    const said = Number(body?.filteredTotalCount ?? body?.totalCount);
    if (Number.isFinite(said)) known = Math.max(known ?? 0, said);
    return extractItems(body, itemsKey);
  };
  const first = await page(0);
  const total = known;
  const seen = new Set();
  const rows = [];
  const take = (items) => {
    for (const r of items) if (!r?.id || !seen.has(r.id)) (r?.id && seen.add(r.id), rows.push(r));
    return items.length;
  };
  let got = take(first);
  if (got === limit) {
    const offsets = [];
    for (let o = limit; o < Math.min(total ?? 0, maxItems); o += limit) offsets.push(o);
    for (const items of await mapWithConcurrency(offsets, PAGES_AT_ONCE, page)) got = take(items);
    // No total, or rows added meanwhile pushed the last ones further down: read on until they are all here.
    for (let o = (offsets.length + 1) * limit; got === limit && rows.length < Math.min(known ?? maxItems, maxItems); o += limit) got = take(await page(o));
  }
  return { total, rows: rows.slice(0, maxItems) };
}

export async function scansSince(client, since, max = MAX_SCANS) {
  const from = timeOf(since);
  const { rows } = await allRows(client, '/api/scans', { query: { 'from-date': since, sort: '-created_at' }, itemsKey: 'scans', maxItems: max });
  const out = [];
  for (const scan of rows) {
    if (scan?.id && timeOf(scan.createdAt) >= from) out.push(slimScan(scan));
    // Thousands of scans on a first read: others get their turn in between.
    if (out.length % 500 === 499) await breathe();
  }
  return out;
}

/**
 * Answers about finished scans, kept from one read to the next (with the snapshot): { key: { at, v } }. `ask` gives the
 * one kept, or asks and keeps it; an answer that failed (null) is never kept. Only what this read used goes on.
 */
export function keptAnswers(before = null, now = Date.now()) {
  const used = {};
  const ask = async (key, maxAge, fn) => {
    const hit = Object.hasOwn(before ?? {}, key) ? before[key] : null;
    if (hit && now - hit.at < maxAge) {
      used[key] = hit;
      return hit.v;
    }
    const v = await fn();
    if (v !== null && v !== undefined) used[key] = { at: now, v };
    return v;
  };
  return { ask, used };
}

async function activeScans(client) {
  const page = await client.request('/api/scans', { query: { statuses: ['Queued', 'Running'], sort: '-created_at', limit: 100, offset: 0 }, first: true });
  return (Array.isArray(page?.scans) ? page.scans : []).filter((s) => /queued|running/i.test(String(s?.status))).map(slimScan);
}

async function listProjects(client) {
  const { total, rows } = await allRows(client, '/api/projects', { itemsKey: 'projects', maxItems: MAX_PROJECTS });
  const list = rows.map((p) => ({ id: text(p.id, 80), name: text(p.name ?? p.id, 300), createdAt: p.createdAt ?? null, repoUrl: text(p.repoUrl, 500), mainBranch: text(p.mainBranch, 200), groups: Array.isArray(p.groups) ? p.groups.slice(0, 10) : [] }));
  return { total: total ?? list.length, list };
}

/** Open results on each project's latest completed scan: totals and per project. */
async function latestFindings(client, projectIds) {
  const lastScans = Object.create(null);
  await mapWithConcurrency(chunks(projectIds, CHUNK), 4, async (ids) => {
    const answer = await client.request('/api/projects/last-scan', { query: { 'project-ids': ids, 'scan-status': 'Completed' }, first: true });
    for (const [pid, scan] of Object.entries(answer ?? {})) if (SAFE_KEY(pid) && scan?.id) lastScans[pid] = { id: text(scan.id, 80), at: scan.updatedAt ?? scan.createdAt ?? null };
  });
  const byScan = new Map(Object.entries(lastScans).map(([pid, s]) => [s.id, pid]));
  const byProject = Object.create(null);
  await mapWithConcurrency(chunks([...byScan.keys()], SUMMARY_CHUNK), SUMMARIES_AT_ONCE, async (ids) => {
    const answer = await client.request('/api/scan-summary', { query: { 'scan-ids': ids }, first: true });
    for (const summary of Array.isArray(answer?.scansSummaries) ? answer.scansSummaries : []) {
      const pid = byScan.get(text(summary?.scanId, 80));
      if (pid) byProject[pid] = { ...severityOf(summary), ...aiStatesOf(summary), scanId: lastScans[pid].id, scanAt: lastScans[pid].at };
    }
  });
  const totals = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const sev of Object.values(byProject)) for (const s of SEVERITIES) totals[s] += sev[s];
  const ai = { toVerify: 0, confirmed: 0, urgent: 0, notExploitable: 0, proposedNotExploitable: 0 };
  for (const p of Object.values(byProject)) for (const k of Object.keys(ai)) ai[k] += p[k] ?? 0;
  return { ...totals, total: SEVERITIES.reduce((n, s) => n + totals[s], 0), ai, byProject };
}

const quietly = async (fn) => {
  try {
    return await fn();
  } catch (error) {
    if ([400, 401, 403, 404, 405].includes(error.status)) return null;
    throw error;
  }
};
/** The analytics filters, none set: the whole tenant. */
const ANALYTICS_FILTERS = { tags: [], states: [], groups: [], projects: [], applications: [], scanners: [], branchNames: [], environments: [], severities: [] };
/** Credits an AI action takes: as Checkmarx One charges them. */
const CREDIT_EACH = { triage: 1, remediation: 3 };
const n0 = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));

/**
 * The tenant's credits (GET /api/credits/info) and what used them over the last 30 days
 * (GET /api/credits/consumption by project). Null parts when the tenant does not answer (no AI licence, an older
 * tenant, a key without the permission).
 */
async function credits(client, projectNames) {
  const usagePage = (page) => quietly(() => client.request('/api/credits/consumption', { query: { viewBy: 'project', period: 'last_30_days', page, size: 100, sort_by: 'creditsUsed', sort_order: 'desc' }, retries: 1 }));
  const itemsOf = (body) => (Array.isArray(body?.items) ? body.items : Array.isArray(body) ? body : []);
  const [info, first] = await Promise.all([quietly(() => client.request('/api/credits/info', { retries: 1 })), usagePage(1)]);
  const rows = [...itemsOf(first)];
  const pages = Number(first?.totalPages);
  if (rows.length && Number.isFinite(pages)) {
    const rest = Array.from({ length: Math.max(0, Math.min(pages, 20) - 1) }, (_, i) => i + 2);
    for (const body of await mapWithConcurrency(rest, PAGES_AT_ONCE, usagePage)) rows.push(...itemsOf(body));
  } else if (rows.length === 100) {
    for (let page = 2; page <= 20; page += 1) {
      const items = itemsOf(await usagePage(page));
      rows.push(...items);
      if (items.length < 100) break;
    }
  }
  // Each project's credits over 30 days, split by what used them: AI Triage (1 credit each), AI Remediation (3 each)
  // and the rest, its Fusion scans' (the other actions it counts are those scans). The FTR command center reads it alike.
  const actions = { triage: 0, remediation: 0, other: 0 };
  const types = new Map();
  const byProject = [];
  for (const item of rows) {
    const used = n0(item?.creditsUsed ?? item?.credits) ?? 0;
    const own = { triage: 0, remediation: 0, other: 0 };
    for (const a of Array.isArray(item?.actionsPerformed?.actions) ? item.actionsPerformed.actions : []) {
      const raw = text(a?.actionType, 60);
      const type = raw.toLowerCase().replace(/[\s-]+/g, '_');
      const count = n0(a?.transactionCount) ?? 0;
      const key = /triage/.test(type) ? 'triage' : /remediation/.test(type) ? 'remediation' : 'other';
      own[key] += count;
      actions[key] += count;
      if (raw) types.set(raw, (types.get(raw) ?? 0) + count);
    }
    const fusionCredits = Math.max(0, Math.round((used - own.triage * CREDIT_EACH.triage - own.remediation * CREDIT_EACH.remediation) * 100) / 100);
    const id = text(item?.projectId ?? item?.id, 80);
    byProject.push({ projectId: id, name: text(item?.name ?? item?.projectName, 300) || projectNames.get(id) || id, credits: used, ...own, fusionCredits });
  }
  if (!info && !rows.length) return null;
  // As the tenant's own Credit Usage page shows it: paid actions by name (each Fusion model on its own), the burn rate,
  // the top consumers by user, and what AI Triage concluded (confirmed or proposed not exploitable). Each part on its
  // own: one this tenant lacks is null and the rest stand.
  const soft = (fn) => quietly(fn).catch(() => null);
  const outcome = (projects) => soft(() => client.request('/api/data_analytics/aiTriage', { method: 'POST', body: { kpi: 'triages', format: 'category', filters: { ...ANALYTICS_FILTERS, projects }, range: { definedRange: '30d' }, step: '1d' }, retries: 1 }));
  const remOutcome = soft(() => client.request('/api/data_analytics/aiTriage', { method: 'POST', body: { kpi: 'remediations', format: 'category', filters: ANALYTICS_FILTERS, range: { definedRange: '30d' }, step: '1d' }, retries: 1 }));
  const triaged = byProject.filter((r) => r.triage > 0 && r.projectId).sort((a, b) => b.triage - a.triage).slice(0, 10);
  const [actionBody, burnBody, usersBody, tenantOutcome, remBody, ...projectOutcomes] = await Promise.all([
    soft(() => client.request('/api/credits/consumption/by-action', { query: { period: 'last_30_days' }, retries: 1 })),
    soft(() => client.request('/api/credits/burnrate', { retries: 1 })),
    soft(() => client.request('/api/credits/consumption/top-consumers', { query: { groupBy: 'user', period: 'last_30_days' }, retries: 1 })),
    outcome([]),
    remOutcome,
    ...triaged.map((r) => outcome([r.projectId])),
  ]);
  const total = n0(info?.total);
  const available = n0(info?.available);
  const used30d = Math.round(byProject.reduce((n, r) => n + r.credits, 0) * 100) / 100;
  const said = [info?.used, info?.consumed, info?.usedCredits, info?.creditsUsed].map(n0).find((v) => v !== null && v !== undefined) ?? null;
  const used = total !== null && available !== null ? Math.round(Math.max(0, total - available) * 100) / 100 : said;
  const split = {
    triage: actions.triage * CREDIT_EACH.triage,
    remediation: actions.remediation * CREDIT_EACH.remediation,
    fusion: Math.round(byProject.reduce((n, r) => n + r.fusionCredits, 0) * 100) / 100,
  };
  // Paid actions by name, as the tenant names them ("Triage", "Remediation", "Fusion Scan - Opus 4.7"…).
  let byAction = null;
  const actionRows = arrayIn(actionBody, ['data', 'items', 'actions', 'results', 'consumption']);
  if (actionRows?.length) {
    const m = new Map();
    for (const r of actionRows) {
      const name = text(r?.action ?? r?.actionName ?? r?.name ?? r?.actionType ?? r?.type, 80);
      if (!name) continue;
      const count = n0(r?.count ?? r?.actions ?? r?.actionsCount ?? r?.totalActions ?? r?.transactionCount ?? r?.actionsPerformed) ?? 0;
      const cred = n0(r?.credits ?? r?.creditsUsed ?? r?.totalCredits) ?? 0;
      const cur = m.get(name) ?? { name, count: 0, credits: 0 };
      cur.count += count;
      cur.credits = Math.round((cur.credits + cred) * 100) / 100;
      m.set(name, cur);
    }
    byAction = [...m.values()].sort((a, b) => b.credits - a.credits);
  }
  if (!byAction?.length) {
    byAction = [
      { name: 'Fusion scans', count: actions.other, credits: split.fusion },
      { name: 'Triage', count: actions.triage, credits: split.triage },
      { name: 'Remediation', count: actions.remediation, credits: split.remediation },
    ].filter((a) => a.count || a.credits);
  }
  const totalActions = byAction.reduce((n, a) => n + a.count, 0);
  // Burn rate, credits a month: the tenant's own when it says, else the last 30 days'.
  const burnSaid = n0(typeof burnBody === 'object' && burnBody ? burnBody.burnRate ?? burnBody.burnrate ?? burnBody.creditsPerMonth ?? burnBody.monthly ?? burnBody.value ?? burnBody.rate ?? burnBody.data?.burnRate : burnBody);
  const burn = burnSaid ?? (used30d || null);
  const depletionAt = available !== null && burn ? new Date(Date.now() + (available / burn) * 30 * 86400000).toISOString() : null;
  const userRows = arrayIn(usersBody, ['data', 'items', 'consumers', 'results', 'topConsumers']);
  const topUsers = userRows?.length
    ? userRows
        .map((r) => ({ name: text(r?.name ?? r?.userName ?? r?.username ?? r?.consumer ?? r?.displayName ?? r?.id, 120), credits: n0(r?.creditsUsed ?? r?.credits ?? r?.totalCredits ?? r?.value) ?? 0 }))
        .filter((r) => r.name)
        .sort((a, b) => b.credits - a.credits)
        .slice(0, 10)
    : null;
  // AI Triage's conclusions: confirmed, or proposed not exploitable.
  const verdicts = (body) => {
    const list = arrayIn(body, ['data', 'items', 'results']);
    if (!list) return null;
    const v = { confirmed: 0, notExploitable: 0, other: 0 };
    for (const x of list) {
      const cat = String(x?.category ?? x?.name ?? x?.state ?? '');
      const n = n0(x?.value ?? x?.count) ?? 0;
      if (/not.?exploit|^pne$/i.test(cat)) v.notExploitable += n;
      else if (/confirm/i.test(cat)) v.confirmed += n;
      else v.other += n;
    }
    return v;
  };
  const triageOutcome = verdicts(tenantOutcome);
  const per = triaged.map((r, i) => [r, verdicts(projectOutcomes[i])]);
  // A tenant that ignores the project filter answers every project with its own total: then say nothing per project.
  const sum = per.reduce((n, [, v]) => n + (v ? v.confirmed + v.notExploitable : 0), 0);
  const filtered = triageOutcome && per.length > 1 ? sum <= triageOutcome.confirmed + triageOutcome.notExploitable + triageOutcome.other : true;
  if (filtered) for (const [r, v] of per) if (v) r.verdicts = v;
  const rem = (() => {
    const list = arrayIn(remBody, ['data', 'items', 'results']);
    if (!list) return null;
    const out = {};
    for (const x of list) if (x?.category) out[text(x.category, 40)] = n0(x.value ?? x.count) ?? 0;
    return out;
  })();
  return {
    available,
    total,
    used,
    state: text(info?.enforcement?.state, 30),
    used30d,
    actions,
    split,
    byAction,
    totalActions,
    burn: burn === null ? null : Math.round(burn * 10) / 10,
    burnFromTenant: burnSaid !== null,
    depletionAt,
    topUsers,
    triageOutcome,
    remediationOutcome: rem,
    types: [...types].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([type, count]) => ({ type, count })),
    byProject: byProject.sort((a, b) => b.credits - a.credits).slice(0, 100),
    consumptionKnown: rows.length > 0 || Boolean(info),
  };
}

/**
 * What the tenant shows of ASPM, read the way the Checkmarx One portal reads it (from a browser recording of the ASPM
 * pages). Each part is null when the tenant does not answer it (not licensed, an older release, no permission):
 *   applications  GET /api/applications: applications, with their criticality, rules and projects
 *   armScores     GET /api/risk-management/summary: Application Risk Management, a risk score per application
 *   risks         GET /api/risks: Risk Orchestration, the unified list of risks across engines
 *   cloud         GET /api/cnas/accounts: Cloud Insights, the cloud accounts connected and when they were last scanned
 *   dast          GET /api/dast/scans/environments: DAST environments and their last scans (DAST scans are not always
 *                 in /api/scans). Its answer carries each environment's login settings: never kept, only counts and dates.
 *   policies      GET /api/policy_management_service_uri/policies/v3: the policies made (not the default one), on how
 *                 many projects or tags, how many break the build; .../incidents/total: violations raised
 *   feedback      GET /api/feedback-app/v2/apps and /v3/profiles: the feedback apps set up (Jira, Azure Boards,
 *                 ServiceNow, email, Slack, Teams) and how many projects a profile sends to each
 *   access        the IAM (Keycloak admin API, as the portal's Identity & Access pages read it): identity providers
 *                 for single sign-on (identity-provider/instances), LDAP directories (components), and the groups in
 *                 GET /api/access-management/groups. Kinds and counts only; null where the key may not read them.
 *   contributors  GET /api/contributors/insights: developers counted per tool they use Checkmarx from (IDE plugins,
 *                 AI agents, CLI), which proves the IDE and coding-agent criteria
 *   aiInventory   GET /api/ai-sc/global-inventory/results: the AI assets (models, agents, MCP servers) found
 *   schedules     GET /api/projects/schedules: scans scheduled to run by themselves (daily, weekly…)
 *   triage        GET /api/custom-states: the customer's own triage states (the list holds no built-in ones);
 *                 GET /api/queries/presets: presets made by the customer (built-in ones have small ids, theirs large)
 * No names are kept: only counts, scores and dates.
 */
export async function aspm(client, connection = null, { projects = [], inventory = () => aiInventory(client) } = {}) {
  // Each part on its own: a page this tenant lacks, or one that fails, leaves the others standing.
  const soft = (fn) => fn().catch(() => null);
  const iam = connection?.iamUrl && connection?.tenant ? `${connection.iamUrl}/auth/admin/realms/${encodeURIComponent(connection.tenant)}` : null;
  const [apps, arm, risks, cloud, dast, pol, incidents, fbApps, fbProfiles, idps, dirs, groups, states, presets, schedules, contributors, aiInv, integrationClients] = await Promise.all([
    soft(() => client.request('/api/applications', { query: { limit: 100, offset: 0 }, retries: 1 })),
    soft(() => client.request('/api/risk-management/summary', { retries: 1 })),
    risksOf(client, projects),
    soft(() => client.request('/api/cnas/accounts', { query: { limit: 100, offset: 0 }, retries: 1 })),
    soft(() => dastEnvironments(client)),
    soft(() => client.request('/api/policy_management_service_uri/policies/v3', { query: { limit: 100, page: 1 }, retries: 1 })),
    soft(() => client.request('/api/policy_management_service_uri/incidents/total', { retries: 1 })),
    soft(() => client.request('/api/feedback-app/v2/apps', { query: { limit: 100, page: 1 }, retries: 1 })),
    soft(() => client.request('/api/feedback-app/v3/profiles', { query: { limit: 100, page: 1, includeProjects: true }, retries: 1 })),
    iam ? soft(() => client.request(`${iam}/identity-provider/instances`, { retries: 1 })) : null,
    iam ? soft(() => client.request(`${iam}/components`, { query: { type: 'org.keycloak.storage.UserStorageProvider' }, retries: 1 })) : null,
    soft(() => client.request('/api/access-management/groups', { query: { limit: 500, offset: 0 }, retries: 1 })),
    soft(() => client.request('/api/custom-states', { retries: 1 })),
    soft(() => client.request('/api/queries/presets', { retries: 1 })),
    soft(() => client.request('/api/projects/schedules', { query: { offset: 0, limit: 100 }, retries: 1 })),
    soft(() => client.request('/api/contributors/insights', { retries: 1 })),
    soft(inventory),
    iam ? soft(() => clientsOf(client, iam)) : null,
  ]);
  // AI Inventory: the AI models, agents and MCP servers found in the code (counted whatever the list's wrapper).
  const aiList = arrayIn(aiInv, ['results', 'items', 'data', 'assets', 'inventory']);
  const aiCount = aiList ? n0(aiInv?.totalCount ?? aiInv?.total ?? aiInv?.totalResults) ?? aiList.length : null;
  // Developers by the tool they use Checkmarx from ("VS Code", "Cursor", "Claude-cli", "Kiro"…), versions folded.
  const tools = {};
  for (const [k, v] of Object.entries(contributors && typeof contributors === 'object' ? contributors : {})) {
    const count = n0(v?.contributorCount);
    if (!count) continue;
    const name = text(k.split('/')[0].replace(/_[\d.]+$/, '').replace(/^-/, ''), 40);
    if (name) tools[name] = (tools[name] ?? 0) + count;
  }
  const scheduleList = arrayIn(schedules, ['schedules', 'data', 'items']);
  const sso = Array.isArray(idps) ? idps.filter((x) => x && x.enabled !== false) : null;
  const groupList = arrayIn(groups, ['groups', 'data', 'items']);
  // The list's wrapper differs between releases ({ policies }, { data }, a bare array): the first array of policies.
  const policies = Array.isArray(pol) ? pol : [pol?.policies, pol?.data, pol?.items, pol?.results].find(Array.isArray) ?? null;
  const made = policies?.filter((x) => x && !x.defaultPolicy) ?? [];
  const feedback = feedbackOf(fbApps, fbProfiles);
  const violations = n0(typeof incidents === 'object' && incidents ? incidents.total ?? incidents.count ?? incidents.totalCount : incidents);
  const envs = Array.isArray(dast?.environments) ? dast.environments : null;
  // An environment never scanned carries the date 1970-01-01: not a scan.
  const dastScans = envs?.map((e) => Date.parse(e?.lastScanTime)).filter((t) => Number.isFinite(t) && t > Date.UTC(2015, 0, 1)).sort((a, b) => b - a) ?? [];
  const list = Array.isArray(apps?.applications) ? apps.applications : Array.isArray(apps) ? apps : null;
  const scored = Array.isArray(arm?.summary) ? arm.summary.filter((a) => Number.isFinite(Number(a?.riskScore))) : null;
  const accounts = Array.isArray(cloud?.data) ? cloud.data : null;
  const last = accounts?.map((a) => Date.parse(a?.lastScanDate)).filter(Number.isFinite).sort((a, b) => b - a)[0];
  return {
    applications: list ? { total: n0(apps?.totalCount) ?? list.length, withRules: list.filter((a) => a?.rules?.length).length, projects: new Set(list.flatMap((a) => a?.projectIds ?? [])).size } : null,
    armScores: scored ? { scored: scored.length, top: scored.length ? Math.max(...scored.map((a) => Number(a.riskScore))) : null, highOrAbove: scored.filter((a) => /critical|high/i.test(a?.riskSeverity ?? '')).length } : null,
    // Risks found through the Checkmarx MCP (origin "security-mcp") show the MCP in use even when no scan started.
    risks,
    feedback,
    // IAM clients and service accounts named after an integration: { servicenow: { clients, lastSeen } }.
    integrations: integrationClients,
    access: sso || Array.isArray(dirs) || groupList
      ? {
          sso: sso ? sso.length : null,
          ssoKinds: sso ? [...new Set(sso.map((x) => (/saml/i.test(x.providerId ?? '') ? 'SAML' : /oidc|openid|microsoft|google|azure|okta/i.test(x.providerId ?? '') ? 'OIDC' : text(x.providerId, 30))).filter(Boolean))] : [],
          ldap: Array.isArray(dirs) ? dirs.filter((x) => /ldap|kerberos/i.test(x?.providerId ?? '')).length : null,
          groups: groupList ? n0(groups?.total) ?? groupList.length : null,
        }
      : null,
    triage: Array.isArray(states) || Array.isArray(presets)
      ? { customStates: Array.isArray(states) ? states.filter((x) => x && !x.deleted).length : null, customPresets: Array.isArray(presets) ? presets.filter((x) => Number(x?.id) > CUSTOM_PRESET_ID).length : null }
      : null,
    aiInventory: aiCount == null ? null : { assets: aiCount },
    contributors: contributors && typeof contributors === 'object' ? { total: n0(contributors.total), tools } : null,
    schedules: scheduleList ? { total: n0(schedules?.total_count) ?? scheduleList.length, active: scheduleList.filter((x) => x?.active !== false).length } : null,
    policies: policies ? { made: made.length, applied: made.filter((x) => x.projects?.length || x.tags?.length).length, breakBuild: made.filter((x) => x.breakBuild || x.netNewBreakBuild).length, violations, lastViolated: made.map((x) => Date.parse(x?.lastViolated)).filter(Number.isFinite).sort((a, b) => b - a).map((t) => new Date(t).toISOString())[0] ?? null } : null,
    dast: envs ? { environments: n0(dast?.totalItems) ?? envs.length, scanned: dastScans.length, lastScanAt: dastScans[0] ? new Date(dastScans[0]).toISOString() : null, finished: dastFinished(envs) } : null,
    cloud: accounts ? { accounts: n0(cloud?.total) ?? accounts.length, lastScanAt: last ? new Date(last).toISOString() : null } : null,
  };
}

const MICRO_RESULTS = [['secrets', 'sscs-secret-detection'], ['scorecard', 'sscs-scorecard']];

/**
 * What proves the POV's success criteria beyond the scans (from the Checkmarx One capability map, Dec 2026), read with
 * the slow parts. Counts, names of reports and dates only; nothing about people, no code, no findings' content.
 *   audit       GET /api/audit-events (the latest 1,000): reports asked for (report.request, by report name, SBOMs
 *               among them), API keys made, roles given, triage changes, the Checkmarx MCP's own actions ("MCP: …")
 *   devAssist   POST /api/data_analytics/devAssist: developers using Developer Assist and the fixes, by scanner (1 year)
 *   aiAssist    POST /api/data_analytics/aiTriage: AI triages and remediations, pull requests opened and merged (1 year)
 *   aiAssets    GET /api/ai-sc/global-inventory/results/aggregate?group-by=assetType: AI models, agents, MCP servers
 *               and clients, skills found in the code, by type
 *   llmRisk     the LLM Scanner's risk evaluation of each AI model found (llmRisks below)
 *   results     GET /api/results?scan-id=…: secrets (sscs-secret-detection) and Repository Health (sscs-scorecard)
 *               findings on the latest scans that ran the micro-engines
 *   scmOrgs     GET /api/repos-manager/organizations/count: code-host organizations connected
 *   presets     GET /api/preset-manager/{sast,iac}/presets: the tenant's own presets, and how many are in use
 *   assistClients GET /api/contributors/insights_details: developers using Developer Assist from each client (VS Code,
 *               Claude-cli, Cursor, Kiro, Copilot-cli, Eclipse…); no dates, the licence's current count
 *   byAction    GET /api/credits/consumption/by-action?period=last_90_days: paid AI actions by kind (Fusion scans,
 *               Triage, Remediation, DAST Correlation)
 * Each part on its own: one this tenant lacks, or one that fails, is null and the others stand.
 */
export async function evidenceSources(client, { scans = [], kept = keptAnswers(), inventory: models = () => aiInventory(client) } = {}) {
  const soft = (fn) => fn().catch(() => null);
  const filters = { tags: [], states: [], groups: [], projects: [], applications: [], scanners: [], branchNames: [], environments: [], severities: [] };
  const kpi = (area, k, range = '1y') => soft(() => client.request(`/api/data_analytics/${area}`, { method: 'POST', body: { kpi: k, format: 'category', filters, range: { definedRange: range }, step: '1d' }, retries: 1 }));
  const total = (r) => n0(r?.total ?? r?.data?.total ?? r?.value ?? r?.data?.value) ?? (Array.isArray(r?.data) ? r.data.reduce((t, x) => t + (n0(x?.value) ?? 0), 0) : null);
  const byCategory = (r) => (Array.isArray(r?.data) ? Object.fromEntries(r.data.filter((x) => x?.category).map((x) => [text(x.category, 40), n0(x.value) ?? 0])) : null);
  // The AI models' risks: asked along with the rest, not after it.
  const llmAsked = llmRisks(client, { kept, inventory: models }).catch(() => null);
  // The micro-engines' results on the latest scans that ran them (at most 3 scans): secrets and Repository Health.
  const micro = scans.filter((x) => x.done?.microengines !== undefined || (x.engines ?? []).includes('microengines')).filter((x) => /completed|partial/i.test(x.status)).slice(0, 3);
  const [audit, users1y, fixed1y, users30d, fixed30d, realtime30d, suggested30d, triages, remediations, remBy, inventory, orgs, sastPresets, iacPresets, details, byActionBody, ...microResults] = await Promise.all([
    soft(() => client.request('/api/audit-events', { query: { limit: 1000, offset: 0 }, retries: 1 })),
    kpi('devAssist', 'unique_users'),
    kpi('devAssist', 'fixed_by_scanner'),
    kpi('devAssist', 'unique_users', '30d'),
    kpi('devAssist', 'fixed_by_scanner', '30d'),
    kpi('devAssist', 'real_time_detection', '30d'),
    kpi('devAssist', 'suggested_and_fixed_usage_scanner', '30d'),
    kpi('aiTriage', 'total_triages'),
    kpi('aiTriage', 'total_remediations'),
    kpi('aiTriage', 'remediations'),
    soft(() => client.request('/api/ai-sc/global-inventory/results/aggregate', { query: { 'group-by': 'assetType' }, retries: 1 })),
    soft(() => client.request('/api/repos-manager/organizations/count', { retries: 1 })),
    soft(() => client.request('/api/preset-manager/sast/presets', { query: { limit: 100, offset: 0, 'include-details': true }, retries: 1 })),
    soft(() => client.request('/api/preset-manager/iac/presets', { query: { limit: 100, offset: 0 }, retries: 1 })),
    soft(() => client.request('/api/contributors/insights_details', { retries: 1 })),
    soft(() => client.request('/api/credits/consumption/by-action', { query: { period: 'last_90_days' }, retries: 1 })),
    // Megabytes for two counts that never change once the scan is finished: asked once per scan.
    ...micro.map((x) =>
      soft(() =>
        kept.ask(`results:${x.id}`, RESULTS_KEPT_MS, async () => {
          const list = arrayIn(await client.request('/api/results', { query: { 'scan-id': x.id, limit: 1000, offset: 0 }, retries: 1 }), ['results', 'data', 'items']);
          return list && Object.fromEntries(MICRO_RESULTS.map(([key, type]) => [key, list.filter((r) => r?.type === type).length]));
        }),
      ),
    ),
  ]);
  // The audit log, by event: how many and the latest; reports by name; the MCP's own actions.
  let auditOut = null;
  const events = arrayIn(audit, ['events', 'auditEvents', 'data', 'items', 'results']);
  if (events) {
    const byType = {};
    const reports = {};
    let mcp = null;
    let oldest = null;
    const mentions = {};
    for (const e of events) {
      const type = text(e?.eventType ?? e?.type ?? e?.actionType, 60);
      const at = e?.eventDate ?? e?.date ?? e?.createdAt ?? e?.timestamp ?? null;
      if (!type) continue;
      const t = Date.parse(at);
      const later = (cur) => (Number.isFinite(t) && (!cur || t > Date.parse(cur)) ? new Date(t).toISOString() : cur);
      byType[type] = { count: (byType[type]?.count ?? 0) + 1, last: later(byType[type]?.last ?? null) };
      if (Number.isFinite(t) && (!oldest || t < Date.parse(oldest))) oldest = new Date(t).toISOString();
      const data = e?.data && typeof e.data === 'object' ? e.data : e?.details && typeof e.details === 'object' ? e.details : {};
      if (type === 'report.request') {
        const name = text(data.reportName ?? data.reportType ?? e?.reportName ?? '', 80) || 'report';
        reports[name] = { count: (reports[name]?.count ?? 0) + 1, last: later(reports[name]?.last ?? null) };
      }
      if (/^mcp:/i.test(String(e?.message ?? data.message ?? ''))) mcp = { count: (mcp?.count ?? 0) + 1, last: later(mcp?.last ?? null) };
      // An event naming an integration (an API key or client made for ServiceNow, a Bamboo service account…).
      const said = `${e?.message ?? ''} ${JSON.stringify(data).slice(0, 2000)}`;
      for (const [key, re] of Object.entries(INTEGRATIONS)) if (re.test(said)) mentions[key] = { count: (mentions[key]?.count ?? 0) + 1, last: later(mentions[key]?.last ?? null) };
    }
    auditOut = { events: events.length, from: oldest, byType, reports, mcp, mentions };
  }
  const groups = arrayIn(inventory, ['groupsCounter', 'groups', 'data', 'items']);
  const aiAssets = groups ? Object.fromEntries(groups.filter((g) => g?.assetTypeName || g?.name).map((g) => [text(g.assetTypeName ?? g.name, 40), n0(g.count) ?? 0])) : null;
  const custom = (body) => {
    const list = arrayIn(body, ['presets', 'data', 'items', 'results']);
    if (!list) return null;
    const mine = list.filter((p) => p?.custom === true || p?.custom === 'true');
    return { custom: mine.length, inUse: mine.filter((p) => (n0(p?.associatedProjects) ?? (Array.isArray(p?.associatedProjects) ? p.associatedProjects.length : 0)) > 0).length };
  };
  const results = {};
  micro.forEach((scan, i) => {
    const counts = microResults[i];
    if (!counts) return;
    for (const [key] of MICRO_RESULTS) {
      const count = counts[key];
      if (count && !results[key]) results[key] = { count, scanId: scan.id, projectId: scan.projectId, project: scan.projectName, at: scan.updatedAt ?? scan.createdAt };
    }
  });
  // Developer Assist users by client: items[type=DeveloperAssist].insights[] = { sourceName, contributorCount }.
  let assistClients = null;
  const items = arrayIn(details, ['items', 'data', 'results']);
  if (items) {
    assistClients = {};
    for (const it of items.filter((x) => /developer\s*assist/i.test(String(x?.type ?? '')))) {
      for (const i of Array.isArray(it?.insights) ? it.insights : []) {
        const name = text(i?.sourceName, 60);
        if (name) assistClients[name] = (assistClients[name] ?? 0) + (n0(i?.contributorCount) ?? 0);
      }
    }
  }
  // Paid AI actions in the last 90 days, by kind: { "Triage": { count, credits }, "DAST Correlation": … }.
  let byAction = null;
  const rows = arrayIn(byActionBody, ['data', 'items', 'actions', 'results', 'consumption']);
  if (rows) {
    byAction = {};
    for (const r of rows) {
      const name = text(r?.action ?? r?.actionName ?? r?.name ?? r?.type, 80);
      if (!name) continue;
      const count = n0(r?.count ?? r?.actions ?? r?.actionsCount ?? r?.totalActions) ?? 0;
      const credits = n0(r?.credits ?? r?.creditsUsed ?? r?.totalCredits) ?? 0;
      byAction[name] = { count: (byAction[name]?.count ?? 0) + count, credits: (byAction[name]?.credits ?? 0) + credits };
    }
  }
  return {
    assistClients,
    byAction,
    audit: auditOut,
    devAssist: [users1y, fixed1y, users30d, fixed30d, realtime30d].some(Boolean)
      ? { users: total(users1y), fixes: total(fixed1y), byScanner: byCategory(fixed1y), users30d: total(users30d), fixes30d: total(fixed30d), byScanner30d: byCategory(fixed30d), detected30d: total(realtime30d), detectedByScanner30d: byCategory(realtime30d), suggested30d: total(suggested30d) }
      : null,
    aiAssist: [triages, remediations, remBy].some(Boolean) ? { triages: total(triages), remediations: total(remediations), byOutcome: byCategory(remBy) } : null,
    aiAssets,
    llmRisk: aiAssets?.['AI Model'] ? await llmAsked : null,
    results: micro.length ? results : null,
    scmOrgs: orgs == null ? null : n0(orgs?.count ?? orgs?.total ?? orgs),
    presets: sastPresets || iacPresets ? { sast: custom(sastPresets), iac: custom(iacPresets) } : null,
  };
}

const aiInventory = (client) => client.request('/api/ai-sc/global-inventory/results', { query: { limit: 100, offset: 0 }, retries: 1 });

/**
 * The LLM Scanner's risk evaluation of each AI model found, as the scan's AI Supply Chain view reads it:
 * GET /api/ai-sc/global-inventory/results (the models and the scan each was found in), then
 * GET /api/ai-sc/reader/scans/{scanId}/assets/{assetId}/risks for each (at most 25). Hosted models (OpenAI, Anthropic,
 * Google…) cannot be evaluated: Checkmarx One answers why (NON_SCANNABLE_URL), and they are counted as such.
 * Returns { models, evaluated, risks, bySeverity, notScannable, examples: [model names not evaluated] }; counts only.
 */
async function llmRisks(client, { kept, inventory }) {
  const inv = await inventory();
  const seen = new Set();
  const models = (arrayIn(inv, ['data', 'results', 'items']) ?? [])
    .filter((x) => /ai model/i.test(x?.asset?.asset_type?.display_format ?? '') && x?.project?.scan_id && x?.asset?.asset_identifier)
    .filter((x) => !seen.has(`${x.project.scan_id}|${x.asset.asset_identifier}`) && seen.add(`${x.project.scan_id}|${x.asset.asset_identifier}`))
    .slice(0, 25);
  if (!models.length) return null;
  const asked = async (x) => {
    const r = await client.request(`/api/ai-sc/reader/scans/${encodeURIComponent(x.project.scan_id)}/assets/${encodeURIComponent(x.asset.asset_identifier)}/risks`, { retries: 1 });
    // Only what is counted below is kept.
    return r && { failureReason: r.failureReason ? text(r.failureReason, 60) : null, totalRisks: r.totalRisks ?? null, riskCountBySeverity: r.riskCountBySeverity ?? null };
  };
  const answers = await Promise.all(models.map((x) => kept.ask(`llm:${x.project.scan_id}|${text(x.asset.asset_identifier, 200)}`, RISKS_KEPT_MS, () => asked(x)).then((r) => ({ x, r }), () => ({ x, r: null }))));
  const out = { models: answers.length, evaluated: 0, risks: 0, bySeverity: {}, notScannable: 0, unread: 0, examples: [] };
  for (const { x, r } of answers) {
    if (!r) out.unread += 1;
    else if (r.failureReason) {
      out.notScannable += 1;
      if (out.examples.length < 3 && !out.examples.includes(text(x.asset.asset_name, 60))) out.examples.push(text(x.asset.asset_name, 60));
    } else {
      out.evaluated += 1;
      out.risks += n0(r.totalRisks) ?? 0;
      for (const [k, v] of Object.entries(r.riskCountBySeverity ?? {})) out.bySeverity[text(k, 20).toLowerCase()] = (out.bySeverity[text(k, 20).toLowerCase()] ?? 0) + (n0(v) ?? 0);
    }
  }
  return out;
}

/** DAST environments with a finished scan that has results, by kind (web DAST, API, MCP): how many and the latest. */
/**
 * Risk Orchestration, as its page reads it: GET /api/risks/aggregate?projectId&groupBy=engine for the projects scanned
 * last (it answers per project only), and GET /api/risks?projectId (at most 100) on the first, for risks found through
 * the Checkmarx MCP. Counts by engine only. Null when the tenant answers none of them.
 */
async function risksOf(client, projects) {
  const ids = [...new Set((projects ?? []).filter(Boolean))].slice(0, 8);
  if (!ids.length) return null;
  const rows = await Promise.all(ids.map((id) => client.request('/api/risks/aggregate', { query: { projectId: id, groupBy: 'engine' }, retries: 1 }).then((r) => ({ id, r }), () => null)));
  let total = 0;
  let answered = 0;
  const engines = {};
  let top = null;
  let multiEngine = 0;
  for (const row of rows) {
    const counters = Array.isArray(row?.r?.risksCounters) ? row.r.risksCounters : null;
    if (!counters) continue;
    answered += 1;
    const byEngine = {};
    for (const c of counters) {
      const e = text(c?.engine, 40);
      const n = n0(c?.count) ?? 0;
      if (!e || !n) continue;
      byEngine[e] = (byEngine[e] ?? 0) + n;
      engines[e] = (engines[e] ?? 0) + n;
    }
    const sum = Object.values(byEngine).reduce((a, b) => a + b, 0);
    total += sum;
    if (Object.keys(byEngine).length >= 2) multiEngine += 1;
    if (!top || Object.keys(byEngine).length > top.engines.length || (Object.keys(byEngine).length === top.engines.length && sum > top.risks)) top = { projectId: row.id, risks: sum, engines: Object.keys(byEngine) };
  }
  if (!answered) return null;
  const list = await client.request('/api/risks', { query: { projectId: ids[0], limit: 100, offset: 0 }, retries: 1 }).catch(() => null);
  return { total, projects: answered, multiEngine, engines, top, viaMcp: (list?.risks ?? []).filter((r) => /mcp/i.test(r?.origin ?? '')).length };
}

/**
 * The IAM clients (OAuth clients, service accounts) named after an integration, and when each last connected (its
 * sessions' lastAccess): ServiceNow's Vulnerability Response, a CI server's own account. Needs a key that may view
 * the realm's clients; null otherwise.
 */
async function clientsOf(client, iam) {
  const list = await client.request(`${iam}/clients`, { query: { first: 0, max: 500 }, retries: 1 });
  if (!Array.isArray(list)) return null;
  const out = {};
  const named = [];
  for (const c of list) {
    const words = `${c?.clientId ?? ''} ${c?.name ?? ''} ${c?.description ?? ''}`;
    for (const [key, re] of Object.entries(INTEGRATIONS)) if (re.test(words)) named.push({ key, id: c.id });
  }
  await mapWithConcurrency(named.slice(0, 12), 4, async ({ key, id }) => {
    const sessions = await Promise.all(['user-sessions', 'offline-sessions'].map((k) => client.request(`${iam}/clients/${encodeURIComponent(id)}/${k}`, { query: { first: 0, max: 50 }, retries: 1 }).catch(() => [])));
    const last = sessions.flat().map((x) => Number(x?.lastAccess)).filter(Number.isFinite).sort((a, b) => b - a)[0];
    const cur = (out[key] ??= { clients: 0, lastSeen: null });
    cur.clients += 1;
    if (last && (!cur.lastSeen || last > Date.parse(cur.lastSeen))) cur.lastSeen = new Date(last).toISOString();
  });
  return out;
}

/** Every DAST environment (the list answers 100 at a time; a tenant may have hundreds). */
async function dastEnvironments(client) {
  const first = await client.request('/api/dast/scans/environments', { query: { from: 1, to: 100 }, retries: 1 });
  const envs = Array.isArray(first?.environments) ? [...first.environments] : [];
  const total = Math.min(n0(first?.totalItems) ?? envs.length, 1000);
  const starts = [];
  if (envs.length === 100) for (let from = 101; from <= total; from += 100) starts.push(from);
  for (const page of await mapWithConcurrency(starts, PAGES_AT_ONCE, (from) => client.request('/api/dast/scans/environments', { query: { from, to: from + 99 }, retries: 1 }).catch(() => null))) envs.push(...(Array.isArray(page?.environments) ? page.environments : []));
  return { ...first, environments: envs };
}

function dastFinished(envs) {
  const out = {};
  for (const e of envs) {
    // "Finished@Scan finished successfully", "Finished@… with warnings", "Partial@…": the scan ran to the end.
    if (!/^(finished|partial)/i.test(String(e?.lastStatus ?? ''))) continue;
    const kind = /mcp/i.test(e?.scanType ?? '') ? 'mcp' : /api/i.test(e?.scanType ?? '') ? 'api' : 'web';
    const at = Date.parse(e?.lastScanTime);
    const cur = out[kind];
    const row = { count: (cur?.count ?? 0) + 1, last: cur?.last ?? null, scanId: cur?.scanId ?? '', risk: cur?.risk ?? '' };
    if (Number.isFinite(at) && (!row.last || at > Date.parse(row.last))) Object.assign(row, { last: new Date(at).toISOString(), scanId: text(e?.lastScanID ?? e?.lastScanId, 80), risk: text(e?.riskRating, 30).replace(/\s*risk$/i, '').replace(/^no$/i, '') });
    out[kind] = row;
  }
  return out;
}

/** Built-in SAST presets have small ids; those a tenant makes get large generated ones. */
const CUSTOM_PRESET_ID = 100_000;
const arrayIn = (body, keys) => (Array.isArray(body) ? body : keys.map((k) => body?.[k]).find(Array.isArray) ?? null);
/** A feedback app's kind from whatever its type field is called: jira, azure, servicenow, email, slack, teams. */
export function feedbackKind(app) {
  const t = [app?.type, app?.applicationType, app?.appType, app?.applicationTypeName, app?.typeName, app?.applicationType?.name].filter((x) => typeof x === 'string').join(' ').toLowerCase();
  return [['jira', /jira/], ['azure', /azure|ado|boards/], ['servicenow', /servicenow|snow/], ['email', /e-?mail|smtp/], ['slack', /slack/], ['teams', /teams/]].find(([, re]) => re.test(t))?.[0] ?? null;
}
/** { jira: { apps, projects }, … } from the apps and the profiles that send projects to them. Null when unreadable. */
function feedbackOf(appsBody, profilesBody) {
  const apps = arrayIn(appsBody, ['apps', 'applications', 'data', 'items', 'results', 'feedbackApps']);
  if (!apps) return null;
  const kindOf = new Map(apps.map((a) => [String(a?.id), feedbackKind(a)]));
  const out = {};
  for (const k of kindOf.values()) if (k) out[k] = { apps: (out[k]?.apps ?? 0) + 1, projects: 0 };
  const seen = {};
  for (const p of arrayIn(profilesBody, ['profiles', 'data', 'items', 'results']) ?? []) {
    const projects = (p?.projectsIds ?? p?.projectIds ?? p?.projects ?? []).map((x) => (typeof x === 'string' ? x : x?.id ?? x?.projectId)).filter(Boolean);
    for (const id of p?.appsIds ?? p?.appIds ?? (p?.apps ?? []).map((a) => a?.id)) {
      const k = kindOf.get(String(id));
      if (!k) continue;
      seen[k] ??= new Set();
      projects.forEach((x) => seen[k].add(x));
    }
  }
  for (const [k, set] of Object.entries(seen)) out[k].projects = set.size;
  return out;
}

const SUPPLY_CHAIN_QUERY = 'query ($scanId: UUID!, $where: SupplyChainExtendedDtoFilterInput) { supplyChainRisksByScanId (scanId: $scanId, where: $where) { totalCount, risksLevelCounts { critical, high, medium, low } } }';
/**
 * Malicious and suspicious packages (SCA's supply chain risks), as the SCA results page asks for them: POST
 * /api/sca/graphql/graphql, one question per project's latest scan (at most 20). Null when nothing answers.
 */
export async function supplyChain(client, scanIds, { kept = keptAnswers() } = {}) {
  let checked = 0;
  let risks = 0;
  await mapWithConcurrency(scanIds.slice(0, 20), PAGES_AT_ONCE, async (scanId) => {
    const found = await kept.ask(`supply:${scanId}`, RISKS_KEPT_MS, async () => {
      const r = await client.request('/api/sca/graphql/graphql', { method: 'POST', body: { query: SUPPLY_CHAIN_QUERY, variables: { scanId, where: { and: [{ and: [{ isIgnore: { eq: false } }] }] } } }, retries: 1 });
      if (!r?.data || r.errors) return null;
      // A scan without SCA has none: known too, and not asked again.
      const d = r.data.supplyChainRisksByScanId;
      return { risks: d ? n0(d.totalCount) ?? 0 : null };
    }).catch(() => null);
    if (!found || found.risks === null) return;
    checked += 1;
    risks += found.risks;
  });
  return checked ? { checked, risks } : null;
}

/**
 * An SBOM of one scan, made the way the SCA results page exports it: POST /api/sca/export/requests, then GET
 * ...?exportId= until it is Completed, then .../{exportId}/download. CycloneDX or SPDX, JSON.
 */
export const SBOM_FORMATS = { cyclonedx: 'CycloneDxjson', spdx: 'Spdxjson' };
export async function exportSbom(client, scanId, format = 'cyclonedx', { waitMs = 90_000, everyMs = 2000 } = {}) {
  const FileFormat = SBOM_FORMATS[format] ?? SBOM_FORMATS.cyclonedx;
  const started = await client.request('/api/sca/export/requests', { method: 'POST', body: { ScanId: scanId, FileFormat, ExportParameters: { hidePrivatePackages: false, hideDevAndTestDependencies: false, showOnlyEffectiveLicenses: true, includeVex: format !== 'spdx' } }, retries: 1 });
  const exportId = text(started?.exportId ?? started?.id, 80);
  if (!exportId) throw Object.assign(new Error('Checkmarx One did not start the SBOM export.'), { status: 502 });
  for (const until = Date.now() + waitMs; Date.now() < until; ) {
    const st = await client.request('/api/sca/export/requests', { query: { exportId }, retries: 1 });
    const status = String(st?.exportStatus ?? st?.status ?? '').toLowerCase();
    if (status === 'completed') {
      const body = await client.request(`/api/sca/export/requests/${encodeURIComponent(exportId)}/download`, { accept: 'application/json, */*', retries: 1 });
      return typeof body === 'string' ? body : JSON.stringify(body, null, 2);
    }
    if (status === 'failed') throw Object.assign(new Error(`Checkmarx One could not make the SBOM${st?.errorMessage ? `: ${text(st.errorMessage, 200)}` : ''}.`), { status: 502 });
    await new Promise((r) => setTimeout(r, everyMs));
  }
  throw Object.assign(new Error('The SBOM is taking long: try again in a minute.'), { status: 504 });
}

/**
 * What the Analytics dashboard shows (POST /api/data_analytics/kpi/query/…, as the portal asks): mean time to
 * resolution by severity, open findings by age, findings by state, and the scan activity (scans, projects scanned,
 * lines of code), over the last 30 or 90 days, for the POV's projects (`projectIds`; empty = all). Numbers only;
 * null when the tenant does not answer (no Analytics licence, an older release).
 */
export async function analytics(client, { projectIds = [], range = '30d' } = {}) {
  const filters = { tags: [], states: [], groups: [], projects: projectIds, applications: [], scanners: [], branchNames: [], environments: [], severities: ['critical', 'high', 'medium'] };
  const ask = (area, kpi, format = 'category') => client.request(`/api/data_analytics/kpi/query/${area}`, { method: 'POST', body: { kpi, format, filters, range: { definedRange: range }, step: '1d' }, retries: 1 }).catch(() => null);
  const [mttr, aging, states, scans, scanned, loc] = await Promise.all([ask('vulnerability', 'meanTimeToResolution'), ask('vulnerability', 'vulnerabilitiesByAging'), ask('vulnerability', 'stateAndSeverity'), ask('scan', 'scans', 'point'), ask('scan', 'scanned_projects', 'point'), ask('scan', 'loc', 'point')]);
  if (![mttr, aging, states, scans].some(Boolean)) return null;
  const sevKey = (l) => String(l ?? '').toLowerCase();
  const point = (r) => n0(r?.data?.value);
  const byState = Object.fromEntries((states?.statesAndSeverities ?? []).map((x) => [sevKey(x.label).replace(/\s+/g, '_'), n0(x.results) ?? 0]));
  const open = byState.totals ?? Object.entries(byState).reduce((t, [, v]) => t + v, 0);
  return {
    range,
    mttrDays: mttr?.meanTimeData ? Object.fromEntries(mttr.meanTimeData.map((x) => [sevKey(x.label), n0(x.meanTime)])) : null,
    resolved: mttr?.meanTimeData ? mttr.meanTimeData.reduce((t, x) => t + (n0(x.results) ?? 0), 0) : null,
    aging: aging?.agingAndSeverities ? aging.agingAndSeverities.filter((x) => !/total/i.test(x.label)).map((x) => ({ label: text(x.label, 20), ...Object.fromEntries((x.severities ?? []).map((v) => [sevKey(v.label), n0(v.results) ?? 0])) })) : null,
    states: states?.statesAndSeverities ? { total: open, toVerify: byState.to_verify ?? 0, confirmed: byState.confirmed ?? 0, urgent: byState.urgent ?? 0, notExploitable: byState.not_exploitable ?? 0, proposed: byState.proposed_not_exploitable ?? 0 } : null,
    scans: point(scans),
    projects: point(scanned),
    loc: point(loc),
  };
}

/** The tenant's AI settings (GET /api/configuration/tenant): Fusion on, LLM-based scanning on, the model. */
async function tenantAi(client) {
  const body = await quietly(() => client.request('/api/configuration/tenant', { retries: 1 }));
  if (!body) return null;
  const entries = Array.isArray(body) ? body : Array.isArray(body?.configEntries) ? body.configEntries : [];
  const entry = (k) => entries.find((e) => e?.key === k);
  const flag = (v) => (v === true || v === 'true' ? true : v === false || v === 'false' ? false : null);
  return {
    fusionEnabled: flag(entry('scan.config.ai.fusionEnabled')?.value),
    llmBased: flag(entry('scan.config.sast.extendedAnalysis')?.value),
    model: text(entry('scan.config.ai.llmModel')?.value, 60),
  };
}

/**
 * The tenant's people, from its IAM (the Keycloak admin API behind Checkmarx One, as CxMissionZero's
 * src/cxone/directory.js reads it): every user, and, where the realm keeps login events and the key may read
 * them, each user's sign-ins over the last 7 days. Joined with who started scans, this says who is active in the
 * POV. Null when the key has no IAM read access (an ordinary outcome: the page then says so).
 */
async function iamPeople(client, connection, now) {
  if (!connection?.iamUrl || !connection?.tenant) return null;
  const base = `${connection.iamUrl}/auth/admin/realms/${encodeURIComponent(connection.tenant)}`;
  const users = [];
  // Sign-ins: only when the realm stores login events and the key may view them. Asked for along with the people.
  const from = new Date(now - SCAN_WINDOW_DAYS * DAY).toISOString().slice(0, 10);
  const eventsAsked = quietly(() => client.request(`${base}/events`, { query: { type: 'LOGIN', dateFrom: from, max: 2000 }, retries: 1 }));
  eventsAsked.catch(() => {}); // waited for below; people that cannot be read end this first
  const usersPage = (first) => quietly(() => client.request(`${base}/users`, { query: { first, max: 200, briefRepresentation: false }, retries: 1 }));
  // The list does not say how long it is: after a full first page, three pages at a time.
  let ahead = [];
  for (let first = 0; first < 2000; first += 200) {
    if (!ahead.length) ahead = first === 0 ? [await usersPage(0)] : await Promise.all([first, first + 200, first + 400].filter((x) => x < 2000).map(usersPage));
    const page = ahead.shift();
    if (!page) return first === 0 ? { users: [], denied: true, eventsKnown: false } : { users, denied: false, eventsKnown: false };
    const batch = Array.isArray(page) ? page : [];
    for (const u of batch) {
      users.push({
        id: text(u.id, 80),
        username: text(u.username, 200).toLowerCase(),
        email: text(u.email, 254).toLowerCase(),
        name: [text(u.firstName, 80), text(u.lastName, 80)].filter(Boolean).join(' '),
        enabled: u.enabled !== false,
        createdAt: Number.isFinite(Number(u.createdTimestamp)) ? new Date(Number(u.createdTimestamp)).toISOString() : null,
      });
    }
    if (batch.length < 200) break;
  }
  const events = await eventsAsked;
  const logins = new Map();
  // Sign-ins through single sign-on: the event names the identity provider used (counts and the latest only).
  let sso = Array.isArray(events) ? { logins: 0, users: 0, last: null } : null;
  const ssoUsers = new Set();
  if (Array.isArray(events)) {
    for (const e of events) {
      const id = text(e?.userId, 80);
      if (!id) continue;
      const at = Number(e.time);
      if (e?.details?.identity_provider) {
        sso.logins += 1;
        ssoUsers.add(id);
        if (Number.isFinite(at) && (!sso.last || at > Date.parse(sso.last))) sso.last = new Date(at).toISOString();
      }
      const cur = logins.get(id) ?? { count: 0, last: 0 };
      cur.count += 1;
      if (Number.isFinite(at) && at > cur.last) cur.last = at;
      logins.set(id, cur);
    }
  }
  for (const u of users) {
    const l = logins.get(u.id);
    u.logins7d = Array.isArray(events) ? l?.count ?? 0 : null;
    u.lastLoginAt = l?.last ? new Date(l.last).toISOString() : null;
  }
  if (sso) sso.users = ssoUsers.size;
  return { users, denied: false, eventsKnown: Array.isArray(events), sso };
}

/**
 * Each person's activity in the POV: their IAM account (when readable) joined with the scans they started.
 * Someone who only appears as a scan initiator (a service account, a CI user) is listed too.
 * status: active (signed in or scanned in the last 2 days) · quiet (in the last 7) · inactive · never (no sign-in, no scan)
 */
export function peopleActivity(snapshot, now = Date.now()) {
  const iam = snapshot?.people;
  const byKey = new Map();
  const keyOf = (v) => String(v ?? '').trim().toLowerCase();
  for (const u of iam?.users ?? []) {
    const row = { ...u, scans7d: 0, lastScanAt: null, inIam: true };
    for (const k of [u.username, u.email]) if (k) byKey.set(keyOf(k), row);
  }
  const rows = new Set(byKey.values());
  for (const s of [...(snapshot?.scans ?? []), ...(snapshot?.active ?? [])]) {
    const k = keyOf(s.initiator);
    if (!k) continue;
    let row = byKey.get(k);
    if (!row) {
      row = { id: '', username: k, email: k.includes('@') ? k : '', name: '', enabled: true, createdAt: null, logins7d: null, lastLoginAt: null, scans7d: 0, lastScanAt: null, inIam: false };
      byKey.set(k, row);
      rows.add(row);
    }
    row.scans7d += 1;
    if (!row.lastScanAt || Date.parse(s.createdAt) > Date.parse(row.lastScanAt)) row.lastScanAt = s.createdAt;
  }
  const list = [...rows].map((r) => {
    const last = Math.max(Date.parse(r.lastLoginAt ?? '') || 0, Date.parse(r.lastScanAt ?? '') || 0);
    const status = !last ? (r.logins7d === null && !r.scans7d ? 'unknown' : 'never') : now - last <= 2 * DAY ? 'active' : now - last <= 7 * DAY ? 'quiet' : 'inactive';
    return { ...r, lastActiveAt: last ? new Date(last).toISOString() : null, status };
  });
  const rank = { active: 0, quiet: 1, inactive: 2, unknown: 3, never: 4 };
  list.sort((a, b) => rank[a.status] - rank[b.status] || (b.scans7d + (b.logins7d ?? 0)) - (a.scans7d + (a.logins7d ?? 0)));
  const iamRead = Boolean(iam && !iam.denied);
  // The figures count people: IAM accounts when IAM is readable (CI and service accounts are listed, not counted).
  const counted = iamRead ? list.filter((r) => r.inIam) : list;
  return {
    iamRead,
    eventsKnown: Boolean(iam?.eventsKnown),
    users: list,
    total: iamRead ? iam.users.length : null,
    active: counted.filter((r) => r.status === 'active').length,
    quiet: counted.filter((r) => r.status === 'quiet').length,
    inactive: counted.filter((r) => ['inactive', 'never'].includes(r.status)).length,
  };
}

/**
 * A scan's log for one engine (GET /api/logs/{scanId}/{engine}): Checkmarx One answers with the text, or with a
 * redirect to a signed address, which fetch follows (the access token is not sent on to another host by fetch).
 */
export async function scanLog(connection, scanId, engine, { client = new CxClient(connection) } = {}) {
  const safeId = encodeURIComponent(text(scanId, 80));
  const safeEngine = encodeURIComponent(text(engine, 40).toLowerCase());
  const body = await client.request(`/api/logs/${safeId}/${safeEngine}`, { accept: 'text/plain, application/json, */*', retries: 1 });
  return typeof body === 'string' ? body : JSON.stringify(body, null, 2);
}

/**
 * One full read of a POV's tenant. Each part fails on its own: a tenant without, say, the scan-summary service still
 * shows its scans. `errors` lists what could not be read.
 */
export async function collect(connection, { client = new CxClient(connection), now = Date.now(), previous = null, slow = true, historyFrom = null, scope = null } = {}) {
  const started = Date.now();
  const since = new Date(now - SCAN_WINDOW_DAYS * DAY).toISOString();
  const errors = [];
  const part = async (name, fn, fallback) => {
    try {
      return await fn();
    } catch (error) {
      errors.push({ part: name, message: text(error.message, 300), status: error.status ?? error.httpStatus ?? 0, ...(error.kind ? { kind: error.kind } : {}) });
      return fallback;
    }
  };
  // Authentication first: a rejected key fails the whole read, with Checkmarx One's reason.
  const identity = await client.identity();
  // Each part starts as soon as what it needs is there, instead of waiting for the slowest of the step before.
  const projectsRead = part('projects', () => listProjects(client), { total: null, list: [] });
  // Back to `historyFrom` when asked (the tenant's whole history the first time): the POV's proof record needs it.
  const scansRead = part('scans', () => (historyFrom && historyFrom < since ? scansSince(client, historyFrom, MAX_HISTORY_SCANS) : scansSince(client, since)), []);
  const activeRead = part('running', () => activeScans(client), []);
  const findingsRead = projectsRead.then((p) => (p.list.length ? part('findings', () => latestFindings(client, p.list.map((x) => x.id)), null) : { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: 0, byProject: {} }));
  // The slow parts (credits, AI settings, IAM people, ASPM) every hour; in between, the last read's are kept.
  const keep = !slow && previous;
  // Answers about scans already asked about, and the AI models found (needed twice, asked once).
  const kept = keptAnswers(previous?.kept, now);
  let models = null;
  const inventory = () => (models ??= aiInventory(client));
  // The Analytics dashboard for the POV's projects: every project but those muted on the POV (demos, tests).
  const muted = new Set(scope?.exclude ?? []);
  const analyticsScope = (p) => ({ projectIds: muted.size ? p.list.map((x) => x.id).filter((pid) => !muted.has(pid)) : [], range: scope?.range ?? '30d' });
  const newestFirst = (list) => [...list].sort((a, b) => timeOf(b.updatedAt ?? b.createdAt) - timeOf(a.updatedAt ?? a.createdAt));
  const slowRead = keep
    ? [previous.credits ?? null, previous.ai ?? null, previous.people ?? null, previous.aspm ?? null, previous.analytics ?? null, previous.evidence ?? null]
    : [
        projectsRead.then((p) => part('credits', () => credits(client, new Map(p.list.map((x) => [x.id, x.name]))), null)),
        part('ai', () => tenantAi(client), null),
        part('people', () => iamPeople(client, connection, now), null),
        scansRead.then((list) => part('aspm', () => aspm(client, connection, { projects: newestFirst(list).map((x) => x.projectId), inventory }), null)),
        projectsRead.then((p) => part('analytics', () => analytics(client, analyticsScope(p)), null)),
        scansRead.then((list) => part('evidence', () => evidenceSources(client, { scans: list, kept, inventory }), null)),
      ];
  // Malicious packages: asked of the latest scans with the slow parts, kept in between.
  const supplyRead = keep
    ? (previous.aspm?.supplyChain ?? null)
    : findingsRead.then((f) => {
        const latest = Object.values(f?.byProject ?? {}).filter((p) => p.scanId).sort((a, b) => timeOf(b.scanAt) - timeOf(a.scanAt)).map((p) => p.scanId);
        return latest.length ? part('supplyChain', () => supplyChain(client, latest, { kept }), null) : null;
      });
  const [projects, scans, active, findings, supply, ...slowParts] = await Promise.all([projectsRead, scansRead, activeRead, findingsRead, supplyRead, ...slowRead]);
  const [creditInfo, ai, people, aspmInfo, analyticsInfo, evidenceInfo] = slowParts;
  if (aspmInfo && findings?.byProject) aspmInfo.supplyChain = supply;
  // Nothing at all could be read (a rejected key, an unreachable tenant): the read failed.
  if (['projects', 'scans', 'running'].every((name) => errors.some((e) => e.part === name))) {
    const first = errors.find((e) => ['projects', 'scans', 'running'].includes(e.part));
    throw Object.assign(new Error(first.message), { status: first.status, errors, kind: errors.find((e) => e.kind)?.kind ?? (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timed out|could not reach/i.test(first.message) ? 'unreachable' : undefined) });
  }
  const recent = scans.filter((s) => timeOf(s.createdAt) >= timeOf(since)).slice(0, MAX_SCANS);
  const older = scans.length > recent.length ? scans.filter((s) => timeOf(s.createdAt) < timeOf(since)) : [];
  return { at: new Date(now).toISOString(), ms: Date.now() - started, identity, projects, scans: recent, older, active, findings, credits: creditInfo, ai, people, aspm: aspmInfo, analytics: analyticsInfo, evidence: evidenceInfo, kept: keep ? previous.kept ?? {} : kept.used, errors };
}

/**
 * What a POV card shows, from its latest snapshot (and the one before, for what changed).
 */
export function summarize(snapshot, previous = null, now = Date.now()) {
  if (!snapshot) return null;
  const in24 = (iso) => now - timeOf(iso) <= DAY;
  const scans = snapshot.scans ?? [];
  const recent = scans.filter((s) => in24(s.createdAt));
  const finished = (re) => scans.filter((s) => re.test(s.status) && in24(s.updatedAt ?? s.createdAt)).length;
  const lastActivity = Math.max(0, ...scans.map((s) => Math.max(timeOf(s.createdAt), timeOf(s.updatedAt))), ...(snapshot.active ?? []).map((s) => timeOf(s.createdAt)));
  const f = snapshot.findings;
  const pf = previous?.findings;
  const delta = f && pf ? { critical: f.critical - pf.critical, high: f.high - pf.high, total: f.total - pf.total } : null;
  const initiators = new Map();
  for (const s of scans) if (s.initiator) initiators.set(s.initiator, (initiators.get(s.initiator) ?? 0) + 1);
  return {
    at: snapshot.at,
    projects: snapshot.projects?.total ?? null,
    newProjects7d: (snapshot.projects?.list ?? []).filter((p) => now - timeOf(p.createdAt) <= SCAN_WINDOW_DAYS * DAY).length,
    scans24h: recent.length,
    scans7d: scans.length,
    completed24h: finished(/^completed$/i),
    failed24h: finished(/^failed$/i),
    partial24h: finished(/^partial$/i),
    running: (snapshot.active ?? []).filter((s) => /running/i.test(s.status)).length,
    queued: (snapshot.active ?? []).filter((s) => /queued/i.test(s.status)).length,
    lastActivityAt: lastActivity ? new Date(lastActivity).toISOString() : null,
    findings: f ? { critical: f.critical, high: f.high, medium: f.medium, low: f.low, info: f.info, total: f.total } : null,
    delta,
    fusion7d: scans.filter((x) => x.scanType === 'fusion').length,
    last7d: scans.filter((x) => x.scanType === 'last').length,
    origins: [...scans.reduce((m, x) => (x.origin ? m.set(x.origin, (m.get(x.origin) ?? 0) + 1) : m), new Map())].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    engines: [...new Set(scans.filter((x) => /completed|partial/i.test(x.status)).flatMap((x) => x.engines))],
    credits: snapshot.credits ? { available: snapshot.credits.available, total: snapshot.credits.total, used: snapshot.credits.used, used30d: snapshot.credits.used30d, split: snapshot.credits.split ?? null, actions: snapshot.credits.actions, state: snapshot.credits.state, burn: snapshot.credits.burn ?? null, triageOutcome: snapshot.credits.triageOutcome ?? null } : null,
    ai: snapshot.ai ?? null,
    aspm: snapshot.aspm ?? null,
    // The tenant's licence dates (from the access token): when it started and when it ends.
    license: snapshot.identity?.license ?? null,
    devAssist: snapshot.evidence?.devAssist || snapshot.identity?.license?.daSeats != null ? { users30d: snapshot.evidence?.devAssist?.users30d ?? null, fixes30d: snapshot.evidence?.devAssist?.fixes30d ?? null, detected30d: snapshot.evidence?.devAssist?.detected30d ?? null, users: snapshot.evidence?.devAssist?.users ?? null, seats: snapshot.identity?.license?.daSeats ?? null } : null,
    users: (() => {
      const p = peopleActivity(snapshot, now);
      return { iamRead: p.iamRead, eventsKnown: p.eventsKnown, total: p.total, active: p.active, quiet: p.quiet, inactive: p.inactive, top: p.users.slice(0, 3).map((u) => ({ name: u.name || u.email || u.username, status: u.status })) };
    })(),
    people: [...initiators.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, scans]) => ({ name, scans })),
    partialRead: (snapshot.errors ?? []).length > 0,
    errors: snapshot.errors ?? [],
  };
}

/** healthy | attention | idle | failed | loading: one word for a POV's card. */
export function healthOf(summary, error, now = Date.now()) {
  if (error && (!summary || timeOf(error.at) > timeOf(summary.at))) return 'failed';
  if (!summary) return 'loading';
  if (summary.failed24h > 0) return 'attention';
  const last = timeOf(summary.lastActivityAt);
  if (summary.running + summary.queued > 0) return 'healthy';
  if (!last || now - last > 3 * DAY) return 'idle';
  return 'healthy';
}

/**
 * The activity feed: scans started, finished, failed and projects created, newest first. Built from the snapshot
 * itself, so it is right from the first read; `since` marks what is new since a given time.
 */
export function eventsOf(snapshot, { povId = '', since = 0, from = null } = {}) {
  const events = [];
  for (const s of [...(snapshot?.active ?? []), ...(snapshot?.scans ?? [])]) {
    const running = /queued|running/i.test(s.status);
    const at = running ? s.createdAt : s.updatedAt ?? s.createdAt;
    const kind = running ? (/queued/i.test(s.status) ? 'queued' : 'running') : /^completed$/i.test(s.status) ? 'completed' : /fail/i.test(s.status) ? 'failed' : /cancel/i.test(s.status) ? 'canceled' : /partial/i.test(s.status) ? 'partial' : 'other';
    events.push({ id: `scan:${s.id}:${kind}`, povId, kind, at, scanId: s.id, projectId: s.projectId, project: s.projectName, branch: s.branch, initiator: s.initiator, origin: s.origin, engines: s.engines, scanType: s.scanType, reason: s.reason });
  }
  for (const p of snapshot?.projects?.list ?? []) {
    if (from ? timeOf(p.createdAt) >= timeOf(from) : Date.parse(snapshot.at) - timeOf(p.createdAt) <= SCAN_WINDOW_DAYS * DAY) events.push({ id: `project:${p.id}`, povId, kind: 'project', at: p.createdAt, projectId: p.id, project: p.name });
  }
  const seen = new Set();
  return events
    .filter((e) => e.at && !seen.has(e.id) && seen.add(e.id))
    .map((e) => ({ ...e, fresh: since > 0 && timeOf(e.at) > since }))
    .sort((a, b) => timeOf(b.at) - timeOf(a.at));
}

/** The ranges the tenant tab offers: days back, or the tenant's whole history. */
export const RANGES = { 30: 30, 60: 60, 90: 90, all: null };
export const BEGINNING = '2000-01-01T00:00:00.000Z';

/** Where a range starts: `days` back from now, or the beginning of the tenant. */
export function rangeFrom(range, now = Date.now()) {
  const days = RANGES[range];
  return days ? new Date(now - days * DAY).toISOString() : BEGINNING;
}

/**
 * What the tenant tab shows for a longer range than the latest read's week: the scans of the range (read from the
 * tenant), with their count, where they came from, the engines used, the activity, each person's scans and each
 * project's last scan. The rest (projects, findings, credits, sign-ins) stays the latest read's.
 */
export function rangeView(snapshot, scans, { range = '30', from = rangeFrom(range), povId = '', now = Date.now(), capped = false, shown = 200 } = {}) {
  const list = [...scans].filter((s) => timeOf(s.createdAt) >= timeOf(from)).sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt));
  const at = snapshot?.at ?? new Date(now).toISOString();
  const view = { ...(snapshot ?? {}), at, scans: list };
  const lastScan = {};
  for (const s of list) if (s.projectId && !lastScan[s.projectId]) lastScan[s.projectId] = { status: s.status, scanType: s.scanType, createdAt: s.createdAt, updatedAt: s.updatedAt ?? null };
  const people = peopleActivity(view, now);
  const oldest = list.length ? list[list.length - 1].createdAt : null;
  return {
    range: String(range),
    from: range === 'all' ? oldest : from,
    total: list.length,
    capped,
    fusion: list.filter((x) => x.scanType === 'fusion').length,
    last: list.filter((x) => x.scanType === 'last').length,
    failed: list.filter((x) => /^failed$/i.test(x.status)).length,
    origins: [...list.reduce((m, x) => (x.origin ? m.set(x.origin, (m.get(x.origin) ?? 0) + 1) : m), new Map())].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    engines: [...new Set(list.filter((x) => /completed|partial/i.test(x.status)).flatMap((x) => x.engines ?? []))],
    scans: list.slice(0, shown),
    events: eventsOf(view, { povId, from: range === 'all' ? BEGINNING : from }).slice(0, 1000),
    people: Object.fromEntries(people.users.map((u) => [String(u.email || u.username || '').toLowerCase(), { scans: u.scans7d, lastScanAt: u.lastScanAt }]).filter(([k]) => k)),
    lastScan,
  };
}
