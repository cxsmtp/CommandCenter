// Each capability's proof from what Checkmarx One's API records (the capability map, Dec 2026): proven when really
// used during the POV, partial when set up only or used long before it, unseen when the API cannot show it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proofOf } from '../src/evidence.js';
import { mergeProof } from '../src/proof.js';
import { enginesDone, scanTypeOf } from '../src/collector.js';

const scan = (o) => ({ id: o.id, projectName: o.project ?? 'Juice-shop', status: 'Completed', createdAt: o.at, updatedAt: o.at, origin: o.origin ?? '', originRaw: o.originRaw ?? '', userAgent: o.userAgent ?? '', engines: o.engines ?? [], done: o.done ?? Object.fromEntries((o.engines ?? []).map((e) => [e, 60])), incremental: o.incremental ?? false, scanType: o.scanType ?? 'none' });

test('scans: engines that finished, their times, Fusion vs LLM-based SAST from the scan’s own settings', () => {
  const raw = { engines: ['sast', 'sca', 'ai'], statusDetails: [{ name: 'sast', status: 'Completed', startDate: '2026-12-09T10:00:00Z', endDate: '2026-12-09T10:01:12Z' }, { name: 'sca', status: 'Failed' }], metadata: { configs: [{ type: 'ai', value: { fusionEnabled: 'false', pansophiaEnabled: 'true' } }] } };
  assert.deepEqual(enginesDone(raw), { sast: 72 });
  assert.equal(scanTypeOf(raw), 'last');
  assert.equal(scanTypeOf({ ...raw, metadata: { configs: [{ type: 'ai', value: { fusionEnabled: 'true' } }] } }), 'fusion');
});

test('proven during the POV, partial long before it, with when, what and where', () => {
  const proof = mergeProof(null, [
    scan({ id: '34a7b9ea-1', at: '2026-12-09T10:00:00Z', engines: ['sast', 'sca', 'kics'], originRaw: 'Push Webhook', origin: 'Code repository (webhook)' }),
    scan({ id: 'old-1', at: '2026-01-05T10:00:00Z', engines: ['containers'], originRaw: 'Jenkins', origin: 'Jenkins' }),
  ], { tenant: 't' });
  const sca = proofOf('sca', { proof, since: '2026-12-01' });
  assert.equal(sca.state, 'proven');
  assert.match(sca.sentence, /SCA finished in 1 scan; latest on 9 Dec 2026 \(Juice-shop, scan 34a7b9ea\)/);
  assert.equal(sca.source, 'GET /api/scans');
  assert.match(sca.where, /SCA/);
  assert.equal(sca.refs[0].id, '34a7b9ea-1');
  const containers = proofOf('containers', { proof, since: '2026-12-01' });
  assert.equal(containers.state, 'partial', 'months before the POV: shown, not counted');
  assert.match(containers.missing, /before the POV started/);
  assert.equal(proofOf('webhook', { proof, since: '2026-12-01' }).state, 'proven');
  assert.equal(proofOf('apisec', { proof, since: '2026-12-01' }).state, 'none');
});

test('beyond the scans: Developer Assist, AI triage and remediation, AI inventory, reports, roles, feedback apps', () => {
  const snapshot = {
    aspm: { feedback: { jira: { apps: 33, projects: 38 } }, access: { sso: 1, ssoKinds: ['SAML'], groups: 64 }, triage: { customStates: 10 } },
    evidence: {
      devAssist: { users: 37, fixes: 1198, byScanner: { ASCA: 681, 'Open Source Security': 431 }, users30d: 14 },
      aiAssist: { triages: 2910, remediations: 518, byOutcome: { 'PR Created': 176, 'PR Merged': 17 } },
      aiAssets: { 'AI Model': 955, 'MCP Server': 35, 'MCP Client': 20, Skill: 9 },
      // (the second map: Developer Assist users by client, and paid AI actions by kind)
      assistClients: { 'VS Code': 24, 'Claude-cli': 6, Cursor: 3, Kiro: 1, 'Copilot-cli': 0, Eclipse_2: 0 },
      byAction: { 'DAST Correlation': { count: 5, credits: 700 }, Triage: { count: 3305, credits: 3305 } },
      audit: { byType: { 'role.assign': { count: 576, last: '2026-12-10T09:00:00Z' }, 'sast-result.update': { count: 3792, last: '2026-12-10T08:00:00Z' } }, reports: { 'improved-scan-report': { count: 157, last: '2026-12-10T07:00:00Z' }, 'application-sbom-cyclonedx-report': { count: 1, last: '2026-12-05T07:00:00Z' } }, mcp: null },
    },
  };
  const of = (id) => proofOf(id, { snapshot, since: '2026-12-01' });
  assert.equal(of('dev-assist').state, 'proven');
  assert.match(of('dev-assist').sentence, /37 developers in the last year \(1,198 fixes/);
  assert.match(of('ai-remediation').sentence, /176 pull requests opened, 17 merged/);
  assert.equal(of('mcp-scanner').state, 'proven');
  assert.equal(of('skills-scanner').state, 'proven');
  assert.equal(of('analytics').state, 'proven');
  assert.match(of('analytics').sentence, /157 report/);
  assert.equal(of('sbom').state, 'proven');
  assert.equal(of('rbac').state, 'proven');
  assert.equal(of('triage-workflow').state, 'proven');
  const jira = of('jira');
  assert.equal(jira.state, 'partial', 'set up and attached, but its tickets cannot be seen');
  assert.match(jira.missing, /not visible through the API/);
  assert.equal(of('sso').state, 'partial');
  assert.equal(of('claude-code').state, 'proven');
  assert.match(of('claude-code').sentence, /6 developers use Checkmarx Developer Assist from Claude Code/);
  assert.equal(of('kiro').state, 'proven');
  assert.equal(of('copilot').state, 'partial', 'listed as a client, nobody counted now');
  assert.equal(of('windsurf').state, 'none', 'not a Developer Assist client, no scans: says how to make it show');
  assert.match(of('windsurf').missing, /Open VSX/);
  assert.match(of('risk-orchestration').sentence, /DAST correlation ran 5 times/);
  assert.equal(of('llm-scanner').state, 'partial', 'AI models found; their LLM risk review is confirmed by the SE');
  assert.match(of('skills-scanner').sentence, /does not risk-score skills/);
  assert.equal(of('servicenow').state, 'none', 'no ServiceNow client yet: says how to make it show');
});

test('LLM risk: proven when the LLM Scanner evaluated a model; hosted models are said to be beyond its reach', () => {
  const at = (llmRisk) => proofOf('llm-scanner', { snapshot: { evidence: { aiAssets: { 'AI Model': 4 }, llmRisk } } });
  const done = at({ models: 4, evaluated: 1, risks: 3, bySeverity: { high: 1, medium: 2 }, notScannable: 3, unread: 0, examples: ['O1'] });
  assert.equal(done.state, 'proven');
  assert.match(done.sentence, /evaluated the risk of 1 AI model of the 4 found: 3 risks found \(1 high, 2 medium\)/);
  const clean = at({ models: 1, evaluated: 1, risks: 0, bySeverity: {}, notScannable: 0, unread: 0, examples: [] });
  assert.equal(clean.state, 'proven', 'a model evaluated with no risk is still evaluated');
  const hosted = at({ models: 4, evaluated: 0, risks: 0, bySeverity: {}, notScannable: 4, unread: 0, examples: ['O1', 'Claude Opus 5.5'] });
  assert.equal(hosted.state, 'partial');
  assert.match(hosted.sentence, /4 AI models found in the code \(O1, Claude Opus 5.5…\)/);
  assert.match(hosted.missing, /All of them are hosted models: Checkmarx One evaluates the risk of open models only/);
  assert.equal(at(null).state, 'partial', 'not read yet: as before');
});
