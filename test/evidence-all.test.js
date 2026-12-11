// Every capability in the catalogue, judged on a tenant shaped like the one mapped in Dec 2026 (Kendra_CxOne_Capability_Map:
// its engines, origins, analytics, AI inventory, audit log, feedback apps), with the POV started on 1 Dec 2026.
// Each verdict is the map's (proven / partial / not available → unseen), except where noted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proofOf } from '../src/evidence.js';
import { mergeProof } from '../src/proof.js';
import { DEFAULT_CATALOG } from '../src/catalog.js';

let n = 0;
const scan = (at, { engines = [], originRaw = '', origin = '', userAgent = '', scanType = 'none', incremental = false, project = 'Juice-shop', sast } = {}) => ({
  id: `scan-${++n}`, projectId: `p-${project}`, projectName: project, status: 'Completed', createdAt: at, updatedAt: at, originRaw, origin, userAgent, engines,
  done: Object.fromEntries(engines.map((e) => [e, e === 'sast' && sast ? sast : 60])), incremental, scanType,
});
const recent = '2026-12-09T10:00:00Z';
const scans = [
  scan(recent, { engines: ['sast', 'sca', 'kics', 'containers', 'apisec', 'microengines', 'aisc'], originRaw: 'webapp', origin: 'Web portal', sast: 140 }),
  scan('2026-12-08T10:00:00Z', { engines: ['sast', 'ai'], scanType: 'fusion', originRaw: 'Push Webhook' }),
  scan('2026-12-07T10:00:00Z', { engines: ['sast', 'ai'], scanType: 'last', originRaw: 'PR Webhook' }),
  scan('2026-12-06T10:00:00Z', { engines: ['sast'], originRaw: 'scheduler', incremental: true, sast: 70 }),
  scan('2026-12-05T10:00:00Z', { engines: ['sast'], originRaw: 'cli', userAgent: 'ASTCLI/2.3' }),
  scan('2026-12-05T11:00:00Z', { engines: ['sast'], userAgent: 'python-requests/2.31' }),
  scan('2026-12-04T10:00:00Z', { engines: ['sca'], originRaw: 'security-mcp' }),
  scan('2026-11-23T10:00:00Z', { engines: ['sast'], originRaw: 'Jenkins' }),
  scan('2026-11-20T10:00:00Z', { engines: ['sast'], originRaw: 'Github Action' }),
  scan('2026-11-25T10:00:00Z', { engines: ['sast'], originRaw: 'Azure DevOps' }),
  scan('2026-11-20T11:00:00Z', { engines: ['sast'], originRaw: 'TeamCity' }),
  scan('2026-12-04T12:00:00Z', { engines: ['sast'], originRaw: 'VS Code' }),
  scan('2026-11-06T10:00:00Z', { engines: ['sast'], originRaw: 'Visual Studio' }),
  // Long before the POV: shown, as before it.
  scan('2023-09-13T10:00:00Z', { engines: ['sast'], originRaw: 'Gitlab' }),
  scan('2025-01-25T10:00:00Z', { engines: ['sast'], originRaw: 'Bitbucket' }),
  scan('2023-06-08T10:00:00Z', { engines: ['sast'], originRaw: 'CircleCI' }),
  scan('2024-09-16T10:00:00Z', { engines: ['sast'], originRaw: 'Jetbrains' }),
  scan('2024-05-08T10:00:00Z', { engines: ['sast'], originRaw: 'Eclipse' }),
];
const proof = mergeProof(null, scans, { tenant: 'checkmarx-global-services-internal' });
const snapshot = {
  analytics: { scans: 120, states: { total: 300 } },
  aspm: {
    supplyChain: { checked: 20, risks: 2 },
    applications: { total: 138, withRules: 40, projects: 300 },
    armScores: { scored: 10, top: 8.9 },
    risks: { total: 8374, viaMcp: 0 },
    cloud: { accounts: 1, lastScanAt: '2026-12-10T00:00:00Z' },
    policies: { made: 139, applied: 60, breakBuild: 18, violations: 127, lastViolated: '2026-12-04T00:00:00Z' },
    dast: { environments: 563, scanned: 302, lastScanAt: '2026-12-07T00:00:00Z', finished: { web: { count: 250, last: '2026-12-07T00:00:00Z', scanId: '8d3de114', risk: 'High' }, mcp: { count: 3, last: '2026-11-03T00:00:00Z', scanId: '3f67567c', risk: 'Medium' } } },
    feedback: { jira: { apps: 33, projects: 38 }, azure: { apps: 19, projects: 22 }, email: { apps: 15, projects: 19 }, slack: { apps: 7, projects: 11 }, teams: { apps: 5, projects: 5 } },
    access: { sso: 1, ssoKinds: ['SAML'], groups: 64 },
    triage: { customStates: 10, customPresets: 66 },
    schedules: { active: 4 },
    contributors: { tools: {} },
  },
  evidence: {
    audit: { byType: { 'api-key.create': { count: 116, last: '2026-12-10T00:00:00Z' }, 'role.assign': { count: 576, last: '2026-12-09T00:00:00Z' }, 'sast-result.update': { count: 3792, last: '2026-12-10T00:00:00Z' } }, reports: { 'improved-scan-report': { count: 157, last: '2026-12-10T00:00:00Z' }, 'application-sbom-cyclonedx-report': { count: 1, last: '2026-12-03T00:00:00Z' } }, mcp: { count: 46, last: '2026-11-27T00:00:00Z' } },
    devAssist: { users: 37, fixes: 1198, byScanner: { ASCA: 681 }, users30d: 14 },
    aiAssist: { triages: 2910, remediations: 518, byOutcome: { 'PR Created': 176, 'PR Merged': 17 } },
    aiAssets: { 'AI Model': 2504, 'AI Agent': 189, 'MCP Server': 69, 'MCP Client': 33, Skill: 16 },
    results: { secrets: { count: 414, scanId: 'scan-1', project: 'Juice-shop', at: recent }, scorecard: { count: 60, scanId: 'scan-1', project: 'Juice-shop', at: recent } },
    scmOrgs: 222,
    presets: { sast: { custom: 66, inUse: 12 }, iac: { custom: 7, inUse: 1 } },
    assistClients: { 'VS Code': 24, 'Claude-cli': 6, Cursor: 3, CLI: 2, Kiro: 1, 'Visual Studio_1.0.0': 1, 'Copilot-cli': 0, 'Eclipse_2.1.17': 0 },
    byAction: { 'Fusion Scan - Opus 5.5': { count: 387 }, Triage: { count: 3305 }, Remediation: { count: 504 }, 'DAST Correlation': { count: 5 } },
  },
};
const projects = [
  { id: 'p-hk', name: 'cxsmtp/hk', repoUrl: 'https://github.com/cxsmtp/hk' },
  { id: 'p-gl', name: 'gl-app', repoUrl: 'https://gitlab.com/x/gl-app' },
  { id: 'p-bb', name: 'bb-app', repoUrl: 'https://bitbucket.org/x/bb-app' },
  { id: 'p-az', name: 'az-app', repoUrl: 'https://dev.azure.com/x/az-app' },
];

// The map's verdict for each capability; '*' marks where Kendra judges differently on purpose (the reason after it).
const EXPECTED = {
  sast: 'proven', fusion: 'proven', last: 'proven *the map says partial (few AI findings); a finished LLM-based SAST scan is what the criterion asks', secrets: 'proven', iac: 'proven', apisec: 'proven', malicious: 'proven', sca: 'proven', containers: 'proven', scorecard: 'proven', sbom: 'proven *an SBOM generated as a report is proof; one exported from a scan leaves no trace (the SE confirms)', aisc: 'proven', 'llm-scanner': 'partial', 'mcp-scanner': 'proven', 'skills-scanner': 'proven *skills found is what the criterion asks; Checkmarx One does not risk-score them yet (said in the line)', 'dast-ai': 'proven *a DAST environment of type MCP that finished a scan proves it (the map had found no record)', dast: 'proven',
  'dev-assist': 'proven', 'ai-triage': 'proven', 'ai-remediation': 'proven', mcp: 'proven', 'risk-orchestration': 'proven', arm: 'proven', 'cloud-insights': 'proven', policy: 'proven', analytics: 'proven',
  github: 'proven', gitlab: 'proven *a project imported from it proves it; the map said partial for few projects', bitbucket: 'proven *as GitLab', 'azure-repos': 'proven', webhook: 'proven', 'scheduled-scans': 'proven',
  jenkins: 'proven', 'github-actions': 'proven', 'gitlab-ci': 'partial', 'azure-pipelines': 'proven', 'bitbucket-pipelines': 'partial', teamcity: 'proven', bamboo: 'none *nothing shows it in this tenant yet; Kendra says how to make it show (--agent or --tags, an OAuth client named for it, a linked scan) instead of calling it unseeable', circleci: 'partial', travis: 'none *nothing shows it in this tenant yet; Kendra says how to make it show (--agent or --tags, an OAuth client named for it, a linked scan) instead of calling it unseeable', codebuild: 'none *nothing shows it in this tenant yet; Kendra says how to make it show (--agent or --tags, an OAuth client named for it, a linked scan) instead of calling it unseeable',
  cli: 'proven', api: 'proven', portal: 'proven', vscode: 'proven', jetbrains: 'partial', 'visual-studio': 'proven', eclipse: 'partial', copilot: 'partial', cursor: 'proven', 'claude-code': 'proven', windsurf: 'none *nothing shows it in this tenant yet; Kendra says how to make it show (--agent or --tags, an OAuth client named for it, a linked scan) instead of calling it unseeable', kiro: 'proven',
  jira: 'partial', 'azure-boards': 'partial', servicenow: 'none *nothing shows it in this tenant yet; Kendra says how to make it show (--agent or --tags, an OAuth client named for it, a linked scan) instead of calling it unseeable', 'email-feedback': 'partial', chat: 'partial', sso: 'partial', rbac: 'proven', 'triage-workflow': 'proven', presets: 'proven', speed: 'proven',
};

test('every capability in the catalogue has a check, judged as the map judges it', () => {
  const ids = DEFAULT_CATALOG.map((c) => c.id);
  assert.equal(ids.length, 64, 'the catalogue’s 64 capabilities');
  const wrong = [];
  for (const id of ids) {
    assert.ok(id in EXPECTED, `${id} has an expected verdict`);
    const want = EXPECTED[id].split(' ')[0];
    const got = proofOf(id, { proof, snapshot, projects, since: '2026-12-01' });
    assert.ok(got, `${id} has a check`);
    if (got.state !== want) wrong.push(`${id}: ${got.state} (expected ${want}) ${got.sentence || got.missing}`);
    // Every result says something: proven and partial say what was seen; partial, none and unseen what is missing.
    if (['proven', 'partial'].includes(got.state)) assert.ok(got.sentence, `${id} says what was seen`);
    if (got.state !== 'proven') assert.ok(got.missing, `${id} says what is missing`);
    if (got.state === 'proven') assert.ok(got.source, `${id} says where it was read from`);
  }
  assert.deepEqual(wrong, []);
});

test('only the POV’s own projects count when its plan names them', async () => {
  const { scopedProof } = await import('../src/proof.js');
  const only = scopedProof(proof, ['p-Juice-shop']);
  assert.equal(proofOf('jenkins', { proof: only, snapshot, projects, since: '2026-12-01' }).state, 'proven', 'Jenkins scanned Juice-shop');
  const other = scopedProof(proof, ['p-elsewhere']);
  assert.equal(proofOf('sast', { proof: other, snapshot, projects, since: '2026-12-01' }).state, 'none', 'nothing scanned in the POV’s project');
});
