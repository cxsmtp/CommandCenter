// A stand-in Checkmarx One for MZ and CG (test/light.test.js, and a browser check):
// projects, branches, scans, results, AI Triage and Remediation jobs, the credit activity log, IAM users, groups and
// role mappings, project configuration and Auto Triage, with the writes recorded in `seen`.
import http from 'node:http';
import { fakeJwt } from '../scripts/mock-cx.mjs';

const DAY = 86_400_000;
export const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
export const seen = { triage: [], remediate: [], roleDeletes: [], rolePosts: [], configPatches: [], coordinatorPuts: [], userPuts: [] };

// ——— The stand-in tenant ———
export const T = {
  projects: [
    { id: 'p1', name: 'northwind/web', mainBranch: 'main', groups: ['g1'], applicationIds: ['a1'] },
    { id: 'p2', name: 'northwind/api', mainBranch: '', groups: [], applicationIds: [] },
  ],
  scans: [
    { id: 's1-dev', projectId: 'p1', branch: 'dev', status: 'Completed', createdAt: ago(0.5) },
    { id: 's1', projectId: 'p1', branch: 'main', status: 'Completed', createdAt: ago(1) },
    { id: 's2', projectId: 'p2', branch: 'feature/x', status: 'Completed', createdAt: ago(2) },
  ],
  results: {
    s1: [
      { type: 'sast', alternateId: 'alt-1', similarityId: 'sim-1', severity: 'HIGH', state: 'TO_VERIFY', firstFoundAt: ago(2), data: { queryName: 'SQL_Injection', nodes: [{ fileName: 'db.js' }] } },
      { type: 'sast', alternateId: 'alt-2', similarityId: 'sim-2', severity: 'CRITICAL', state: 'TO_VERIFY', firstFoundAt: ago(9), data: { queryName: 'Command_Injection' } },
      { type: 'sast', alternateId: 'alt-old', similarityId: 'sim-old', severity: 'HIGH', state: 'TO_VERIFY', firstFoundAt: ago(45), data: { queryName: 'Old_One' } },
      { type: 'sca', alternateId: 'alt-3', similarityId: 'CVE-1', severity: 'HIGH', state: 'CONFIRMED', firstFoundAt: ago(3), data: { packageIdentifier: 'npm-lodash-4.17.0' } },
      { type: 'kics', alternateId: '', similarityId: 'k-1', severity: 'MEDIUM', state: 'TO_VERIFY', firstFoundAt: ago(4), data: { issueType: 'MissingAttribute', fileName: 'main.tf' } },
    ],
    's1-dev': [{ type: 'sast', alternateId: 'alt-dev', similarityId: 'sim-dev', severity: 'LOW', state: 'TO_VERIFY', firstFoundAt: ago(1), data: { queryName: 'Dev_Only' } }],
    s2: [{ type: 'sast', alternateId: 'alt-4', similarityId: 'sim-4', severity: 'MEDIUM', state: 'TO_VERIFY', firstFoundAt: ago(5), data: { queryName: 'XSS' } }],
  },
  verdictAsks: 0,
  fail: {},
  enabled: {},
  adminOnlyUsers: [{ id: 'u-cx', username: 'se@checkmarx.com', email: 'se@checkmarx.com' }, { id: 'u-svc', username: 'service-account-ast-app', email: '' }],
  activity: [
    { date: ago(1), action: 'triage', creditsUsed: '3', user: 'priya', userEmail: 'priya@northwind.test', projects: ['northwind/web'], projectIds: ['p1'], applicationIds: ['a1'] },
    { date: ago(2), action: 'remediation', creditsUsed: '6', user: 'priya', userEmail: 'priya@northwind.test', projects: ['northwind/web'], projectIds: ['p1'], applicationIds: ['a1'] },
    { date: ago(3), action: 'Fusion Scan - Opus 5.5', creditsUsed: '120.5', user: 'ci-bot', userEmail: '', projects: ['northwind/web'], projectIds: ['p1'], applicationIds: ['a1'] },
    { date: ago(20), action: 'triage', creditsUsed: '40', user: 'sam', userEmail: 'sam@northwind.test', projects: ['northwind/api'], projectIds: ['p2'], applicationIds: [] },
    { date: ago(2), action: 'auto_triage', creditsUsed: '2', user: 'Auto-triage', userEmail: '', projects: ['northwind/api'], projectIds: ['p2'], applicationIds: [] },
  ],
  users: [
    { id: 'u-priya', username: 'priya', email: 'priya@northwind.test', firstName: 'Priya', lastName: 'Rao', groups: ['devs'] },
    { id: 'u-sam', username: 'sam', email: 'sam@northwind.test', firstName: 'Sam', lastName: 'Lee', groups: [] },
    { id: 'u-key', username: 'kendra-key', email: 'kendra-key@northwind.test', firstName: 'Kendra', lastName: 'Key', groups: ['devs'] },
  ],
  roles: {
    'u-priya': [{ id: 'r1', name: 'create-ai-triage' }, { id: 'r2', name: 'triage-with-ai' }, { id: 'r3', name: 'create-ai-remediation' }, { id: 'r4', name: 'create-fusion-scan' }, { id: 'r5', name: 'view-results' }, { id: 'r6', name: 'ai-triage-assist' }],
    'u-sam': [{ id: 'r5', name: 'view-results' }],
    'u-key': [{ id: 'r1', name: 'create-ai-triage' }],
  },
  fusion: { p1: { key: 'scan.config.ai.fusionEnabled', value: 'true', originLevel: 'Tenant', allowOverride: true }, p2: { key: 'scan.config.ai.fusionEnabled', value: 'true', originLevel: 'Tenant', allowOverride: true } },
  coordinator: { p1: [{ feature: 'auto_triage', enabled: true, config: { branches: ['main'] } }, { feature: 'auto_remediation', enabled: false }], p2: [{ feature: 'auto_triage', enabled: false }] },
};

export function startCx() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const q = (k) => url.searchParams.get(k);
    let body = '';
    for await (const c of req) body += c;
    const json = body && /json/.test(req.headers['content-type'] ?? '') ? JSON.parse(body) : null;
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(data === undefined ? '' : JSON.stringify(data));
    };
    if (p.endsWith('/protocol/openid-connect/token')) return send(200, { access_token: fakeJwt({ preferred_username: 'kendra-key', sub: 'u-key' }), expires_in: 600 });
    if (p === '/api/projects') return send(200, { totalCount: T.projects.length, filteredTotalCount: T.projects.length, projects: T.projects.slice(Number(q('offset') ?? 0), Number(q('offset') ?? 0) + Number(q('limit') ?? 100)) });
    if (p === '/api/projects/branches') return send(200, q('project-id') === 'p1' ? ['main', 'dev'] : []);
    if (p === '/api/scans') {
      const list = T.scans.filter((s) => s.projectId === q('project-id') && (!q('branch') || s.branch === q('branch')));
      return send(200, { scans: list, totalCount: list.length });
    }
    if (p === '/api/results/' || p === '/api/results') {
      if (T.delayMs) await new Promise((r) => setTimeout(r, T.delayMs));
      const all = T.results[q('scan-id')] ?? [];
      const page = Number(q('offset') ?? 0);
      const limit = Number(q('limit') ?? 100);
      return send(200, { results: all.slice(page * limit, page * limit + limit), totalCount: all.length });
    }
    if (T.fail.triage && p === '/api/ai-triage/triage') return send(T.fail.triage, { message: 'refused' });
    if (T.fail.activity && p === '/api/credits/activity') return send(T.fail.activity, { message: 'nope' });
    if (T.fail.roles && /role-mappings/.test(p) && req.method === 'DELETE') return send(T.fail.roles, { error: 'forbidden' });
    if (T.fail.remediation && /remediation-details/.test(p)) return send(200, { results: [{ jobStatus: 'FAILED', data: { error: 'Could not build a fix' } }] });
    if (p === '/api/ai-triage/triage' && req.method === 'POST') {
      seen.triage.push(json);
      return send(202, { status: 'accepted', published: true, triageID: `job-${seen.triage.length}` });
    }
    if (p === '/api/remediation/remediate' && req.method === 'POST') {
      seen.remediate.push(json);
      return send(202, { published: true, remediationJobId: `rjob-${seen.remediate.length}` });
    }
    let m;
    if ((m = /^\/api\/ai-triage\/triage\/([^/]+)\/([^/]+)$/.exec(p))) {
      T.verdictAsks += 1;
      // The first ask has no record yet (still running); afterwards, a verdict.
      if (T.verdictAsks <= 2) return send(404, { message: 'not found' });
      return send(200, { triageStatus: 'NOT_EXPLOITABLE', summary: `Input is sanitised before ${decodeURIComponent(m[2])} reaches the sink.`, analysis: { confidence: { score: 0.91 } } });
    }
    if ((m = /^\/api\/remediation\/remediation-details\/([^/]+)\/([^/]+)$/.exec(p))) return send(200, { results: [{ jobStatus: 'COMPLETED', finishedAt: ago(0), data: { summary: 'Upgrade lodash to 4.17.21', file_changes: [{ file_path: 'package.json', diff: '...' }] }, autoPr: { url: 'https://github.com/northwind/web/pull/7', status: 'OPEN' } }] });
    if (p === '/api/credits/info') return send(200, { total: 1000, used: 200, available: 800 });
    if (p === '/api/credits/activity') {
      const items = T.activity;
      return send(200, { items, totalItems: items.length, totalPages: 1, currentPage: 1 });
    }
    if (p === '/api/applications') return send(200, { totalCount: 1, applications: [{ id: 'a1', name: 'Northwind Storefront', projectIds: ['p1'] }] });
    if (p === '/auth/realms/northwind/users/v2') return send(200, { users: T.users, filteredCount: T.users.length });
    if (p === '/auth/realms/northwind/groups') return send(200, [{ id: 'g1', name: 'devs', path: '/devs', subGroups: [] }]);
    // The IAM admin users (the MEDDIC gate): every tenant user with whether it is enabled; PUT changes it.
    if (p === '/auth/admin/realms/northwind/users' && req.method === 'GET') {
      const all = [...T.users, ...T.adminOnlyUsers].map((u) => ({ id: u.id, username: u.username, email: u.email, enabled: T.enabled[u.id] !== false }));
      const first = Number(q('first') ?? 0);
      const max = Number(q('max') ?? 100);
      return send(200, all.slice(first, first + max));
    }
    if ((m = /^\/auth\/admin\/realms\/northwind\/users\/([^/]+)$/.exec(p)) && req.method === 'PUT') {
      if (T.fail.users) return send(T.fail.users, { error: 'forbidden' });
      const uid = decodeURIComponent(m[1]);
      seen.userPuts.push({ uid, body: json });
      if (typeof json?.enabled === 'boolean') T.enabled[uid] = json.enabled;
      return send(204);
    }
    if (p === '/auth/admin/realms/northwind/clients') return send(200, [{ id: 'client-uuid', clientId: 'ast-app' }]);
    if ((m = /^\/auth\/admin\/realms\/northwind\/users\/([^/]+)\/role-mappings\/clients\/client-uuid$/.exec(p))) {
      const uid = decodeURIComponent(m[1]);
      if (req.method === 'GET') return send(200, T.roles[uid] ?? []);
      if (req.method === 'DELETE') {
        seen.roleDeletes.push({ uid, roles: json });
        T.roles[uid] = (T.roles[uid] ?? []).filter((r) => !json.some((x) => x.id === r.id));
        return send(204);
      }
      if (req.method === 'POST') {
        seen.rolePosts.push({ uid, roles: json });
        for (const r of json) if (!T.roles[uid].some((x) => x.id === r.id)) T.roles[uid].push(r);
        return send(204);
      }
    }
    if (p === '/api/configuration/project') {
      const pid = q('project-id');
      if (req.method === 'GET') return send(200, [T.fusion[pid], { key: 'scan.config.sast.presetName', value: 'Default' }]);
      if (req.method === 'PATCH') {
        seen.configPatches.push({ pid, body: json });
        T.fusion[pid] = { ...json[0] };
        return send(204);
      }
    }
    if ((m = /^\/api\/ai-agents-coordinator\/projects\/([^/]+)\/configuration$/.exec(p))) {
      const pid = m[1];
      if (req.method === 'GET') return send(200, { projectId: pid, scope: 'project', allowAiUsage: true, configurations: T.coordinator[pid] });
      if (req.method === 'PUT') {
        seen.coordinatorPuts.push({ pid, body: json });
        T.coordinator[pid] = json.configurations;
        return send(204);
      }
    }
    return send(404, { message: 'not here' });
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}

