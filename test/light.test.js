// Light Mission Zero, Light Credit Guard, the customer view and the Salesforce opportunity ID, end to end: the real
// app and its HTTP client against a stand-in Checkmarx One that answers every call these make (and records the
// writes), so what is sent to the customer's tenant is checked, not only what Kendra shows.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apiKeyFor } from '../scripts/mock-cx.mjs';
import { T, seen, startCx, ago } from './fake-cx-light.mjs';
import { kindOf } from '../src/credit-guard.js';
import { groupIdOf } from '../src/light-mz.js';

let cx;
let app;
let base;
const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
let cookie;
const call = async (p, method = 'GET', body) => {
  const r = await fetch(base + p, { method, headers: { ...H, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: r.status, body: data, headers: r.headers };
};
let oppId;

before(async () => {
  cx = await startCx();
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-light-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}/api`;
  cookie = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) })).headers.get('set-cookie').split(';')[0];
  const r = await call('/opportunities', 'POST', { customer: 'Northwind Media', stage: 'pov', salesforceUrl: 'https://northwind.lightning.force.com/lightning/r/Opportunity/006AB000001XyZ1YAK/view', apiKey: apiKeyFor(cx.origin, 'northwind') });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  oppId = r.body.opportunity.id;
});
after(() => {
  app?.server.close();
  app?.stop?.();
  cx?.server.close();
});

test('helpers: what an action counts as, and the id an AI verdict is kept under', () => {
  assert.equal(kindOf('triage'), 'ai');
  assert.equal(kindOf('auto_triage'), 'ai');
  assert.equal(kindOf('AI Remediation'), 'ai');
  assert.equal(kindOf('Fusion Scan - Opus 5.5'), 'fusion');
  assert.equal(kindOf('fusion_scan_-_opus_5.5'), 'fusion');
  assert.equal(kindOf('dast_correlation'), 'other');
  assert.equal(groupIdOf({ type: 'sast', similarityId: 's' }), 's');
  assert.equal(groupIdOf({ type: 'sca', similarityId: 'CVE-1', packageIdentifier: 'npm-x-1', projectId: 'p1' }), 'CVE-1#-#npm-x-1#-#p1');
  assert.equal(groupIdOf({ type: 'sca', similarityId: 'CVE-1', packageIdentifier: '', projectId: 'p1' }), '', 'no package: no verdict lookup');
});

test('Light Mission Zero: projects, branches, findings in the window, one-click AI, its progress and the report', async () => {
  let r = await call(`/opportunities/${oppId}/lmz`);
  assert.equal(r.status, 200);
  assert.equal(r.body.hasTenant, true);
  assert.equal(r.body.summary, null);

  r = await call(`/opportunities/${oppId}/lmz/projects`);
  assert.deepEqual(r.body.projects.map((p) => [p.name, p.mainBranch]), [['northwind/api', ''], ['northwind/web', 'main']]);
  r = await call(`/opportunities/${oppId}/lmz/branches?project=p1`);
  assert.deepEqual(r.body.branches, ['dev', 'main']);

  // Only 7, 10 or 30 days; at least one project; only the tenant's own.
  assert.equal((await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1'], days: 45 })).status, 400, 'never more than 30 days');
  assert.equal((await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: [], days: 30 })).status, 400);
  assert.equal((await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['nope'], days: 30 })).status, 400);
  assert.equal((await call(`/opportunities/${oppId}/lmz/plan`, 'POST', { action: 'triage' })).status, 409, 'nothing to plan before a load');

  // 7 days: the 9-day-old finding is left out; p1 on its primary branch (main, not the newer dev scan).
  r = await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1', 'p2'], days: 7 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let s = r.body.summary;
  const p1 = s.projects.find((p) => p.projectId === 'p1');
  const p2 = s.projects.find((p) => p.projectId === 'p2');
  assert.equal(p1.branch, 'main');
  assert.equal(p1.how, 'primary');
  assert.equal(p2.how, 'latest', 'no primary branch: the latest scan’s');
  assert.equal(p2.branch, 'feature/x');
  assert.equal(s.total, 4, 'alt-1, alt-3, the KICS one and alt-4: not alt-2 (9 days) nor alt-old (45 days)');
  assert.ok(!r.body.findings.some((f) => f.alternateId === 'alt-dev'), 'the dev branch is not read');

  // 30 days, with dev chosen for p1.
  r = await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1'], branchFor: { p1: 'dev' }, days: 30 });
  assert.deepEqual(r.body.findings.map((f) => f.alternateId), ['alt-dev']);
  assert.equal(r.body.summary.projects[0].how, 'chosen');

  r = await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1', 'p2'], days: 30 });
  s = r.body.summary;
  assert.equal(s.total, 5);
  assert.equal(s.byEngine.SAST.total, 3);
  assert.equal(s.byEngine['IaC (KICS)'].total, 1, 'every engine is shown');
  assert.equal(s.toTriage, 3, 'SAST and SCA to verify with an id: alt-1, alt-2, alt-4 (not KICS)');
  assert.equal(s.toFix, 1);
  assert.equal(r.body.findings[0].severity, 'CRITICAL', 'most severe first');
  assert.deepEqual(r.body.scope, { projectIds: ['p1', 'p2'], branchFor: {}, days: 30 }, 'the scope is kept for next time');

  // No credit pool yet: planned, not run.
  r = await call(`/opportunities/${oppId}/lmz/plan`, 'POST', { action: 'triage', severities: ['CRITICAL', 'HIGH', 'MEDIUM'] });
  assert.equal(r.body.plan.findings, 3);
  assert.equal(r.body.plan.credits, 3);
  assert.ok(r.body.plan.blockers.some((b) => /credit pool/.test(b)));
  assert.equal((await call(`/opportunities/${oppId}/ai/pool`, 'PUT', { size: 50 })).status, 200);
  r = await call(`/opportunities/${oppId}/lmz/plan`, 'POST', { action: 'triage', severities: ['CRITICAL', 'HIGH', 'MEDIUM'] });
  assert.equal(r.body.plan.ok, true);
  assert.equal((await call(`/opportunities/${oppId}/lmz/run`, 'POST', { action: 'triage', severities: ['CRITICAL', 'HIGH', 'MEDIUM'] })).status, 409, 'not without confirming the cost');
  assert.equal(seen.triage.length, 0, 'nothing sent from a plan');

  r = await call(`/opportunities/${oppId}/lmz/run`, 'POST', { action: 'triage', severities: ['CRITICAL', 'HIGH', 'MEDIUM'], confirm: true, credits: 3 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.result.sent, 3);
  assert.equal(r.body.result.charged, 3);
  // One request per scan and engine, with the result ids.
  assert.deepEqual(seen.triage.map((b) => [b.scanID, b.buckets[0].scannerType, b.buckets[0].resultIDs.sort().join(',')]).sort(), [['s1', 'sast', 'alt-1,alt-2'], ['s2', 'sast', 'alt-4']]);
  assert.equal(r.body.progress.triage.sent, 3);
  assert.equal(r.body.progress.triage.running, 3);
  assert.equal(r.body.pool.spent, 3);

  // Never twice.
  r = await call(`/opportunities/${oppId}/lmz/plan`, 'POST', { action: 'triage', severities: ['CRITICAL', 'HIGH', 'MEDIUM'] });
  assert.equal(r.body.plan.findings, 0);
  assert.equal(r.body.plan.alreadySent, 3);

  // Progress: the first asks find no record (still running), the next a verdict.
  r = await call(`/opportunities/${oppId}/lmz/progress`, 'POST', {});
  assert.ok(r.body.progress.triage.running >= 1);
  r = await call(`/opportunities/${oppId}/lmz/progress`, 'POST', {});
  assert.equal(r.body.progress.triage.done, 3);
  assert.equal(r.body.progress.triage.verdicts.NOT_EXPLOITABLE, 3);
  assert.match(r.body.progress.latest.find((x) => x.alternateId === 'alt-1').summary, /sim-1/, 'looked up by the similarity id');

  // AI Remediation on the confirmed SCA finding: 3 credits; its fix and pull request come back.
  r = await call(`/opportunities/${oppId}/lmz/plan`, 'POST', { action: 'remediation' });
  assert.equal(r.body.plan.findings, 1);
  assert.equal(r.body.plan.credits, 3);
  r = await call(`/opportunities/${oppId}/lmz/run`, 'POST', { action: 'remediation', confirm: true, credits: 3 });
  assert.equal(r.status, 200);
  assert.deepEqual(seen.remediate[0], { scanID: 's1', buckets: [{ scannerType: 'sca', resultIDs: ['alt-3'] }] });
  r = await call(`/opportunities/${oppId}/lmz/progress`, 'POST', {});
  assert.equal(r.body.progress.remediation.done, 1);
  assert.equal(r.body.progress.remediation.prs, 1);
  const fix = r.body.progress.latest.find((x) => x.action === 'remediation');
  assert.equal(fix.pr, 'https://github.com/northwind/web/pull/7');
  assert.deepEqual(fix.files, ['package.json']);

  // The report: one page, no script.
  r = await call(`/opportunities/${oppId}/lmz/report`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /Northwind Media - Light Mission Zero/);
  assert.match(r.body, /Northwind Media/);
  assert.match(r.body, /Not exploitable 3/);
  assert.match(r.body, /pull\/7/);
  assert.doesNotMatch(r.body, /<script/i);

  // Every step is in the audit log.
  const audit = await call('/audit?limit=200');
  const lines = JSON.stringify(audit.body);
  assert.match(lines, /Light Mission Zero loaded/);
  assert.match(lines, /Light Mission Zero AI Triage on 3 findings, 3 credits/);
  assert.match(lines, /downloaded the Light Mission Zero report/);
});

test('Light Credit Guard: credits by window, budgets, restrict and lift exactly what was changed', async () => {
  let r = await call(`/opportunities/${oppId}/guard?days=30`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.activityOk, true);
  assert.equal(r.body.breakdown.total, 171.5);
  assert.equal(r.body.breakdown.byKind.fusion, 120.5);
  assert.equal(r.body.breakdown.byKind.ai, 51);
  assert.equal(r.body.pool.available, 800);
  r = await call(`/opportunities/${oppId}/guard?days=7`);
  assert.equal(r.body.breakdown.total, 131.5, 'the 20-day-old triage is outside 7 days');
  assert.equal(r.body.breakdown.byDay.length, 7);
  assert.ok(r.body.breakdown.byUser.some((u) => /Automation/.test(u.name)), 'Auto Triage counts as automation, not a person');
  assert.deepEqual(r.body.targets.groups, [{ id: 'g1', label: '/devs' }]);

  // A budget: Priya, AI Triage & Remediation, 8 credits a week. She used 9: used up.
  r = await call(`/opportunities/${oppId}/guard/budgets?days=7`, 'POST', { scope: 'user', targetId: 'u-priya', kind: 'ai', credits: 8, days: 7 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let b = r.body.budgets[0];
  assert.equal(b.used, 9);
  assert.equal(b.state, 'over');
  assert.equal(b.target.label, 'Priya Rao');
  assert.equal((await call(`/opportunities/${oppId}/guard/budgets`, 'POST', { scope: 'user', targetId: 'u-priya', kind: 'ai', credits: 10, days: 7 })).status, 409, 'one budget per target and kind');
  assert.equal((await call(`/opportunities/${oppId}/guard/budgets`, 'POST', { scope: 'user', targetId: 'nobody', kind: 'ai', credits: 10, days: 7 })).status, 400);
  assert.equal((await call(`/opportunities/${oppId}/guard/budgets`, 'POST', { scope: 'project', targetId: 'p1', kind: 'fusion', credits: 0, days: 7 })).status, 400);

  // Restrict: only her direct AI Triage & Remediation roles go; Fusion, view-results and ai-triage-assist stay.
  r = await call(`/opportunities/${oppId}/guard/restrict/${b.id}`, 'POST', {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(seen.roleDeletes.map((x) => [x.uid, x.roles.map((y) => y.name).sort()]), [['u-priya', ['create-ai-remediation', 'create-ai-triage', 'triage-with-ai']]]);
  assert.deepEqual(T.roles['u-priya'].map((x) => x.name).sort(), ['ai-triage-assist', 'create-fusion-scan', 'view-results']);
  b = r.body.budgets[0];
  assert.equal(b.state, 'restricted');
  assert.equal((await call(`/opportunities/${oppId}/guard/restrict/${b.id}`, 'POST', {})).status, 409, 'not twice');
  assert.equal((await call(`/opportunities/${oppId}/guard/budgets/${b.id}`, 'DELETE')).status, 409, 'not removed while restricted');

  // Lift: exactly those roles are given back.
  r = await call(`/opportunities/${oppId}/guard/lift/${b.id}`, 'POST', {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(seen.rolePosts[0].roles, seen.roleDeletes[0].roles);
  assert.deepEqual(T.roles['u-priya'].map((x) => x.name).sort(), ['ai-triage-assist', 'create-ai-remediation', 'create-ai-triage', 'create-fusion-scan', 'triage-with-ai', 'view-results']);
  assert.equal(r.body.budgets[0].state, 'over', 'still used up, no longer restricted');

  // A group budget: its members, never the API key's own account.
  r = await call(`/opportunities/${oppId}/guard/budgets`, 'POST', { scope: 'group', targetId: 'g1', kind: 'fusion', credits: 100, days: 30 });
  const g = r.body.budgets.find((x) => x.scope === 'group');
  assert.equal(g.used, 120.5, 'Fusion on the group’s project');
  r = await call(`/opportunities/${oppId}/guard/restrict/${g.id}`, 'POST', {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(seen.roleDeletes.slice(1).map((x) => [x.uid, x.roles.map((y) => y.name)]), [['u-priya', ['create-fusion-scan']]], 'only Priya, only Fusion');
  assert.ok(r.body.restricted.problems.some((p) => /API key’s own account/.test(p)));
  await call(`/opportunities/${oppId}/guard/lift/${g.id}`, 'POST', {});
  assert.ok(T.roles['u-priya'].some((x) => x.name === 'create-fusion-scan'));

  // A project budget on all credits: Fusion and Auto Triage off on it, then back as they were.
  r = await call(`/opportunities/${oppId}/guard/budgets`, 'POST', { scope: 'project', targetId: 'p1', kind: 'all', credits: 100, days: 30 });
  const pb = r.body.budgets.find((x) => x.scope === 'project');
  assert.equal(pb.used, 129.5);
  r = await call(`/opportunities/${oppId}/guard/restrict/${pb.id}`, 'POST', {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(seen.configPatches[0], { pid: 'p1', body: [{ key: 'scan.config.ai.fusionEnabled', value: 'false', originLevel: 'Project', allowOverride: true }] });
  assert.equal(T.coordinator.p1.find((c) => c.feature === 'auto_triage').enabled, false);
  assert.deepEqual(Object.keys(seen.coordinatorPuts[0].body), ['configurations'], 'only the configurations are written back');
  await call(`/opportunities/${oppId}/guard/lift/${pb.id}`, 'POST', {});
  assert.equal(T.fusion.p1.value, 'true');
  assert.equal(T.coordinator.p1.find((c) => c.feature === 'auto_triage').enabled, true);

  // An application budget reaches its projects; one that restricts by itself does so when the credits are read.
  r = await call(`/opportunities/${oppId}/guard/budgets`, 'POST', { scope: 'application', targetId: 'a1', kind: 'fusion', credits: 50, days: 30, enforce: true });
  r = await call(`/opportunities/${oppId}/guard?days=30`);
  const ab = r.body.budgets.find((x) => x.scope === 'application');
  assert.equal(ab.state, 'restricted', 'restricted by itself');
  assert.equal(ab.restriction.by, 'Light Credit Guard (by itself)');
  assert.equal(T.fusion.p1.value, 'false');
  r = await call(`/opportunities/${oppId}/guard/lift/${ab.id}`, 'POST', {});
  assert.equal(T.fusion.p1.value, 'true');
  assert.equal(r.body.budgets.find((x) => x.id === ab.id).state, 'over', 'lifted by a person: not restricted again at once');
  // New Fusion use after the lift: it restricts by itself again.
  T.activity.push({ date: ago(0.1), action: 'Fusion Scan - Opus 5.5', creditsUsed: '10', user: 'ci-bot', userEmail: '', projects: ['northwind/web'], projectIds: ['p1'], applicationIds: ['a1'] });
  r = await call(`/opportunities/${oppId}/guard?days=30&force=1`);
  assert.equal(r.body.budgets.find((x) => x.id === ab.id).state, 'restricted', 'more was used: restricted again');
  await call(`/opportunities/${oppId}/guard/lift/${ab.id}`, 'POST', {});

  const audit = JSON.stringify((await call('/audit?limit=300')).body);
  assert.match(audit, /Light Credit Guard restricted/);
  assert.match(audit, /Light Credit Guard lifted/);
  assert.match(audit, /Light Credit Guard budget set/);
});

test('the customer view: its own page, which reads only this POV', async () => {
  const origin = base.replace(/\/api$/, '');
  const page = await fetch(`${origin}/show.html?opp=${oppId}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /views\/show\.js/);
  assert.doesNotMatch(html, /app\.js/, 'not the app: no menu, search, notifications or stream');
  const js = await (await fetch(`${origin}/views/show.js`)).text();
  assert.doesNotMatch(js, /\/overview|\/stream|\/notices|\/users|from '\.\.\/app\.js'/, 'reads nothing beyond this POV');
});

test('the Salesforce opportunity ID: shown under the link, one POV each', async () => {
  const rows = (await call('/overview')).body.rows;
  const row = rows.find((x) => x.id === oppId);
  assert.equal(row.sfIdFull, '006AB000001XyZ1YAK');
  assert.equal(row.sfId, '006AB000001XyZ1');
  // Another POV with the same opportunity (its 15-character form) is refused, on create and on change.
  let r = await call('/opportunities', 'POST', { customer: 'Copy', salesforceUrl: 'https://northwind.my.salesforce.com/006AB000001XyZ1' });
  assert.equal(r.status, 409);
  assert.match(r.body.error, /Northwind Media/);
  r = await call('/opportunities', 'POST', { customer: 'Other deal', salesforceUrl: 'https://northwind.my.salesforce.com/006AB000009ZZZZ' });
  assert.equal(r.status, 201);
  assert.equal((await call(`/opportunities/${r.body.opportunity.id}`, 'PATCH', { salesforceUrl: 'https://northwind.my.salesforce.com/006AB000001XyZ1YAK' })).status, 409);
});

test('when Checkmarx One refuses: no credits, no rights, no activity log, a failed fix', async () => {
  // A new finding to triage; Checkmarx One answers 402 (no credits): nothing charged, the reason said, not retried.
  T.results.s1.push({ type: 'sast', alternateId: 'alt-5', similarityId: 'sim-5', severity: 'HIGH', state: 'TO_VERIFY', firstFoundAt: ago(1), data: { queryName: 'Path_Traversal' } });
  T.results.s2.push({ type: 'sast', alternateId: 'alt-6', similarityId: 'sim-6', severity: 'HIGH', state: 'TO_VERIFY', firstFoundAt: ago(1), data: { queryName: 'SSRF' } });
  await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1', 'p2'], days: 10 });
  T.fail.triage = 402;
  let r = await call(`/opportunities/${oppId}/lmz/run`, 'POST', { action: 'triage', severities: ['HIGH'], confirm: true, credits: 2 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.result.charged, 0);
  assert.equal(r.body.result.sent, 0);
  assert.match(r.body.result.errors[0], /no credits left/);
  assert.equal(r.body.result.refused, 1, 'after the first refusal, the second scan is not sent');
  assert.equal(r.body.progress.triage.sent, 3, 'nothing new followed');
  T.fail.triage = 403;
  r = await call(`/opportunities/${oppId}/lmz/run`, 'POST', { action: 'triage', severities: ['HIGH'], confirm: true, credits: 2 });
  assert.match(r.body.result.errors[0], /AI Triage \/ AI Remediation rights/);
  delete T.fail.triage;
  // Costs more than the pool has left: refused before anything is sent.
  assert.equal((await call(`/opportunities/${oppId}/ai/pool`, 'PUT', { size: 7 })).status, 200);
  r = await call(`/opportunities/${oppId}/lmz/plan`, 'POST', { action: 'triage', severities: ['HIGH'] });
  assert.ok(r.body.plan.blockers.some((b) => /pool has 1 left/.test(b)), JSON.stringify(r.body.plan.blockers));
  assert.equal((await call(`/opportunities/${oppId}/lmz/run`, 'POST', { action: 'triage', severities: ['HIGH'], confirm: true, credits: 2 })).status, 409);

  // A failed fix is shown as failed, with Checkmarx One's reason.
  T.fail.remediation = true;
  T.results.s1.push({ type: 'sca', alternateId: 'alt-7', similarityId: 'CVE-2', severity: 'CRITICAL', state: 'CONFIRMED', firstFoundAt: ago(1), data: { packageIdentifier: 'npm-axios-0.1' } });
  await call(`/opportunities/${oppId}/ai/pool`, 'PUT', { size: 100 });
  await call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1'], days: 10 });
  r = await call(`/opportunities/${oppId}/lmz/run`, 'POST', { action: 'remediation', severities: ['CRITICAL'], confirm: true, credits: 3 });
  assert.equal(r.body.result.sent, 1);
  r = await call(`/opportunities/${oppId}/lmz/progress`, 'POST', {});
  const failed = r.body.progress.latest.find((x) => x.alternateId === 'alt-7');
  assert.equal(failed.status, 'failed');
  assert.equal(failed.note, 'Could not build a fix');
  delete T.fail.remediation;

  // The key may not change roles: the restriction says so and records nothing.
  r = await call(`/opportunities/${oppId}/guard/budgets`, 'POST', { scope: 'user', targetId: 'u-sam', kind: 'all', credits: 5, days: 30 });
  const sam = r.body.budgets.find((x) => x.target?.id === 'u-sam');
  assert.equal(sam.state, 'over');
  r = await call(`/opportunities/${oppId}/guard/restrict/${sam.id}`, 'POST', {});
  assert.equal(r.status, 409, 'Sam holds no AI role directly: nothing to change');
  assert.match(r.body.error, /holds none of these roles directly/);
  T.fail.roles = 403;
  const pr = (await call(`/opportunities/${oppId}/guard`)).body.budgets.find((x) => x.target?.id === 'u-priya');
  r = await call(`/opportunities/${oppId}/guard/restrict/${pr.id}`, 'POST', {});
  assert.equal(r.status, 409);
  assert.match(r.body.error, /may not change this user’s roles/);
  assert.equal((await call(`/opportunities/${oppId}/guard`)).body.budgets.find((x) => x.id === pr.id).state, 'over', 'not shown as restricted');
  delete T.fail.roles;

  // No credit activity log on the tenant: said plainly; budgets are not restricted on unknown usage.
  T.fail.activity = 404;
  r = await call(`/opportunities/${oppId}/guard?days=30&force=1`);
  assert.equal(r.status, 200);
  assert.equal(r.body.activityOk, false);
  assert.match(r.body.errors[0], /no credit activity log/);
  assert.ok(r.body.budgets.every((b) => !b.canRestrict && b.used === 0));
  delete T.fail.activity;
});

test('the light features never stop the server: one load at a time, a cap on what is held, and other requests still answered', async () => {
  // Two loads at once on the same POV: the second is refused, not run twice.
  T.delayMs = 300;
  const [a, b] = await Promise.all([call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1'], days: 30 }), call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p1'], days: 30 })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.match((a.status === 409 ? a : b).body.error, /already under way/);
  T.delayMs = 0;

  // A huge scan: only the first 20,000 findings are held, and it says so; meanwhile the server answers others.
  const { MAX_FINDINGS } = await import('../src/light-mz.js');
  T.results['s-big'] = Array.from({ length: MAX_FINDINGS + 600 }, (_, i) => ({ type: 'sast', alternateId: `big-${i}`, similarityId: `bs-${i}`, severity: 'LOW', state: 'TO_VERIFY', firstFoundAt: ago(1), data: { queryName: 'Big' } }));
  T.projects.push({ id: 'p-big', name: 'northwind/monorepo', mainBranch: 'main', groups: [], applicationIds: [] });
  T.scans.push({ id: 's-big', projectId: 'p-big', branch: 'main', status: 'Completed', createdAt: ago(1) });
  await call(`/opportunities/${oppId}/lmz/projects?force=1`);
  const started = Date.now();
  const loading = call(`/opportunities/${oppId}/lmz/load`, 'POST', { projectIds: ['p-big'], days: 30 });
  const health = await fetch(base.replace(/\/api$/, '/healthz'));
  assert.equal(health.status, 200, 'the server answers while the load runs');
  const r = await loading;
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  assert.equal(r.body.summary.total, MAX_FINDINGS);
  assert.equal(r.body.summary.capped, true);
  assert.equal(r.body.findings.length, 300, 'the page gets the 300 most severe, not all of them');
  assert.ok(Date.now() - started < 30_000);
  T.projects.pop();
});
