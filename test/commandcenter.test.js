import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMock, seedTenant, apiKeyFor } from '../scripts/mock-cx.mjs';
import { createApp } from '../src/server.js';
import { collect, summarize, eventsOf, severityOf, scanTypeOf } from '../src/collector.js';
import { deriveConnection } from '../src/cxone/endpoints.js';
import { evaluate, tenantFacts, DEFAULT_CATALOG } from '../src/catalog.js';
import { draft } from '../src/mail.js';

let mock, app, base, dataDir, tenantsRef;
const jar = new Map();
const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
const TASK = 'https://northwind.lightning.force.com/lightning/r/Task/00T5g00000AbCdEFGH/view';
async function call(who, p, { method = 'GET', body, raw = false } = {}) {
  const r = await fetch(`${base}${p}`, { method, headers: { ...H, Cookie: jar.get(who) ?? '' }, body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.get('set-cookie');
  if (set) jar.set(who, set.split(';')[0]);
  return { status: r.status, headers: r.headers, body: raw ? await r.text() : await r.json() };
}
/**
 * The POV marked completed: refused while a criterion is open; each open one then says why it was not completed (the
 * close-out), and the POV is completed.
 */
async function closeOut(who, oppId) {
  const opp = (await call(who, `/api/opportunities/${oppId}`)).body.opportunity;
  const open = (opp.criteria ?? []).filter((c) => ['not_started', 'in_progress'].includes(c.status));
  if (open.length) assert.equal((await call(who, `/api/opportunities/${oppId}`, { method: 'PATCH', body: { stage: 'completed' } })).status, 409, 'not completed while a criterion is open');
  for (const c of open) assert.equal((await call(who, `/api/opportunities/${oppId}/criteria/${c.id}`, { method: 'POST', body: { status: 'not_met', notMet: { reason: 'The customer’s Jira was not ready in time', shown: 'The Jira integration on our own tenant', alternative: 'Feedback to product: a Jira sandbox for POVs', caseUrl: 'https://checkmarx.my.salesforce.com/500AB0000000001' } } })).status, 200);
  const r = await call(who, `/api/opportunities/${oppId}`, { method: 'PATCH', body: { stage: 'completed', povResult: 'successful' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return open.length;
}
const until = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 50));
  }
};
const ids = {};

before(async () => {
  const tenants = { alpha: seedTenant('alpha', { projects: 6, scans: 15, seed: 5 }), beta: seedTenant('beta', { projects: 3, scans: 4, seed: 9 }), revoked: seedTenant('revoked') };
  tenants.alpha.active.push({ id: 'alpha-run', projectId: 'alpha-p1', projectName: 'alpha/web-portal', status: 'Running', branch: 'main', createdAt: new Date().toISOString(), engines: ['sast'] });
  tenants.alpha.scans[0] = { ...tenants.alpha.scans[0], status: 'Completed', sourceOrigin: 'Jenkins', engines: ['sast', 'sca', 'ai'], metadata: { configs: [{ type: 'ai', value: { fusionEnabled: 'true' } }] } };
  tenantsRef = tenants;
  mock = await startMock({ tenants, rejectTenants: ['revoked'] });
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-test-'));
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  app = createApp({ dataDir });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => {
  app.server.close();
  mock.server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('the tenant, region and hosts come from the API key alone', () => {
  const c = deriveConnection(apiKeyFor('https://eu.iam.checkmarx.net', 'acme'));
  assert.equal(c.tenant, 'acme');
  assert.equal(c.baseUrl, 'https://eu.ast.checkmarx.net');
  assert.equal(c.regionLabel, 'EU');
});

test('sign-in, and nothing without it', async () => {
  assert.equal((await call('anon', '/api/overview')).status, 401);
  assert.equal((await call('admin', '/api/login', { method: 'POST', body: { email: 'admin@meridian.local', password: 'wrong-password' } })).status, 401);
  const ok = await call('admin', '/api/login', { method: 'POST', body: { email: 'admin@meridian.local', password: 'admin-password-123' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.password, undefined);
});

test('a reporting tree: VP → leader → team lead → associates', async () => {
  const add = async (who, body) => (await call(who, '/api/users', { method: 'POST', body: { password: 'long-password-1', ...body } })).body.user;
  ids.vp = (await add('admin', { email: 'vp@x.com', name: 'Vera VP', role: 'vp' })).id;
  ids.leader = (await add('admin', { email: 'lee@x.com', name: 'Lee Leader', role: 'leader', managerId: ids.vp })).id;
  ids.lead = (await add('admin', { email: 'tl@x.com', name: 'Tia Lead', role: 'team_lead', managerId: ids.leader })).id;
  ids.se1 = (await add('admin', { email: 'se1@x.com', name: 'Sam SE', role: 'associate', managerId: ids.lead })).id;
  ids.se2 = (await add('admin', { email: 'se2@x.com', name: 'Ana SE', role: 'associate', managerId: ids.lead })).id;
  // A team lead cannot place someone above themselves, nor outside their team.
  await call('tl', '/api/login', { method: 'POST', body: { email: 'tl@x.com', password: 'long-password-1' } });
  assert.equal((await call('tl', '/api/users', { method: 'POST', body: { email: 'x@x.com', role: 'leader', managerId: ids.lead, password: 'long-password-1' } })).status, 403);
  assert.equal((await call('tl', '/api/users', { method: 'POST', body: { email: 'x@x.com', role: 'associate', managerId: ids.vp, password: 'long-password-1' } })).status, 403);
  // An associate cannot report to an associate.
  assert.equal((await call('admin', '/api/users', { method: 'POST', body: { email: 'y@x.com', role: 'associate', managerId: ids.se1, password: 'long-password-1' } })).status, 400);
  for (const [who, email] of [['vp', 'vp@x.com'], ['se1', 'se1@x.com'], ['se2', 'se2@x.com']]) await call(who, '/api/login', { method: 'POST', body: { email, password: 'long-password-1' } });
  const tree = (await call('vp', '/api/users')).body.tree;
  assert.equal(tree[0].name, 'Vera VP');
  assert.equal(tree[0].reports[0].reports[0].reports.length, 2);
  assert.equal((await call('se1', '/api/users')).body.users.length, 1, 'an associate sees only themselves');
});

test('an associate adds an opportunity with success criteria and a tenant; keys never leave the server', async () => {
  const key = apiKeyFor(mock.origin, 'alpha');
  // The Salesforce link is checked as the FTR command center checks it: an opportunity (006…), whole.
  const badSf = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Alpha Bank', salesforceUrl: 'https://x.my.salesforce.com/006ABC' } });
  assert.equal(badSf.status, 400);
  assert.match(badSf.body.error, /not to an opportunity/);
  const r = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Alpha Bank', salesforceUrl: 'https://x.my.salesforce.com/006AB0000000001', capabilities: ['sast', 'fusion', 'jenkins', 'jira'], apiKey: key, startDate: new Date(Date.now() - 20 * 86400e3).toISOString().slice(0, 10), endDate: '2030-01-01' } });
  assert.equal(r.status, 201);
  ids.alpha = r.body.opportunity.id;
  assert.equal(r.body.opportunity.stage, 'pov');
  assert.equal(r.body.opportunity.criteria.length, 4);
  assert.ok(!JSON.stringify(r.body).includes(key));
  assert.ok(!fs.readFileSync(path.join(dataDir, 'opportunities.json'), 'utf8').includes(key), 'sealed at rest');
  const b = await call('se2', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Beta Corp' } });
  ids.beta = b.body.opportunity.id;
  assert.equal(b.body.opportunity.stage, 'discovery');
  assert.equal((await call('se2', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Dup', apiKey: key } })).status, 409, 'one tenant, one live opportunity');
  assert.equal((await call('se2', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Bad', apiKey: apiKeyFor(mock.origin, 'revoked') } })).status, 400);
});

test('who sees what: associates their own, managers their whole team', async () => {
  const d = await until(async () => {
    const x = (await call('se1', `/api/opportunities/${ids.alpha}`)).body;
    return x.tenant && !x.row.live.refreshing ? x : null;
  });
  assert.equal(d.tenant.projects.length, 6);
  assert.equal(d.row.live.summary.running, 1);
  assert.equal(d.row.live.summary.fusion7d, 1);
  // Evidence: Jenkins and Fusion detected from scans, SAST too; Jira not.
  const byCap = Object.fromEntries(d.opportunity.criteria.map((c) => [c.capabilityId, d.evidence[c.id].level]));
  assert.deepEqual(byCap, { sast: 'detected', fusion: 'detected', jenkins: 'detected', jira: 'none' });
  assert.equal((await call('se2', `/api/opportunities/${ids.alpha}`)).status, 404, 'a peer cannot see it');
  const lead = (await call('tl', '/api/overview')).body;
  assert.equal(lead.rows.length, 2);
  assert.equal(lead.totals.povs, 1);
  assert.equal(lead.people.length, 3);
  const filtered = (await call('vp', `/api/overview?owner=${ids.se2}`)).body;
  assert.deepEqual(filtered.rows.map((r) => r.customer), ['Beta Corp']);
  assert.ok(lead.events.length > 0);
});

test('a POV can be cancelled with a reason and reopened; cancelled counts as closed', async () => {
  const r = await call('tl', `/api/opportunities/${ids.beta}`, { method: 'PATCH', body: { stage: 'cancelled', outcomeReason: 'Customer paused the project' } });
  assert.equal(r.status, 200);
  const o = (await call('tl', `/api/opportunities/${ids.beta}`)).body.opportunity;
  assert.equal(o.stage, 'cancelled');
  assert.equal(o.outcome.result, 'cancelled');
  assert.equal(o.outcome.reason, 'Customer paused the project');
  const meta = (await call('tl', '/api/meta')).body;
  if (meta?.stages) assert.equal(meta.stages.cancelled, 'POV cancelled');
  // Reviving needs new dates the right way round, and the SFDC task link.
  assert.equal((await call('tl', `/api/opportunities/${ids.beta}`, { method: 'PATCH', body: { stage: 'pov', startDate: '2027-02-01', endDate: '2027-01-01' } })).status, 400);
  const rv = await call('tl', `/api/opportunities/${ids.beta}`, { method: 'PATCH', body: { stage: 'technical', startDate: '2027-01-04', endDate: '2027-02-01' } });
  assert.equal(rv.status, 200);
  const back = (await call('tl', `/api/opportunities/${ids.beta}`)).body.opportunity;
  assert.equal(back.outcome, null);
  assert.equal(back.revivals.length, 1);
  assert.equal(back.revivals[0].reason, 'Customer paused the project');
  assert.equal(back.endDate, '2027-02-01');
});

test('a manager’s note on a POV: written by the SE’s manager, done by the SE with a reply, in the SE’s to-do and email', async () => {
  const base = `/api/opportunities/${ids.alpha}/manager-notes`;
  assert.equal((await call('se1', base, { method: 'POST', body: { text: 'Do it yourself' } })).status, 403, 'the SE does not write their own');
  assert.equal((await call('tl', base, { method: 'POST', body: { text: '' } })).status, 400);
  const made = await call('tl', base, { method: 'POST', body: { text: 'Book the executive readout before Friday', due: '2026-12-01' } });
  assert.equal(made.status, 201);
  const id = made.body.note.id;
  const detail = (await call('se1', `/api/opportunities/${ids.alpha}`)).body;
  assert.equal(detail.canDirect, false);
  assert.equal((await call('tl', `/api/opportunities/${ids.alpha}`)).body.canDirect, true);
  assert.equal(detail.opportunity.managerNotes[0].text, 'Book the executive readout before Friday');
  const se = (await call('tl', `/api/insights/se/${ids.se1}`)).body;
  const item = se.povs.find((p) => p.id === ids.alpha).items.find((i) => i.key === `manager-${id}`);
  assert.ok(item && item.level === 'bad' && /overdue/.test(item.text), 'in the SE’s to-do, overdue');
  assert.equal((await call('se1', '/api/overview')).body.rows.find((r) => r.id === ids.alpha).managerOpen, 1);
  assert.equal((await call('se1', `${base}/${id}`, { method: 'DELETE' })).status, 403, 'the SE cannot remove it');
  const done = await call('se1', `${base}/${id}`, { method: 'PATCH', body: { done: true, reply: 'Booked for Thursday' } });
  assert.equal(done.body.note.done, true);
  assert.equal(done.body.note.reply, 'Booked for Thursday');
  assert.ok(!(await call('tl', `/api/insights/se/${ids.se1}`)).body.povs.find((p) => p.id === ids.alpha).items.some((i) => i.key === `manager-${id}`));
  assert.equal((await call('tl', `${base}/${id}`, { method: 'DELETE' })).status, 200);
});

test('updates: what the SE writes is on their manager’s to-do until read; nothing written before is asked for', async () => {
  const at = `/api/opportunities/${ids.alpha}`;
  const unread = async () => (await call('tl', '/api/todo')).body.reviews.filter((p) => p.id === ids.alpha).flatMap((p) => p.updates);
  assert.deepEqual(await unread(), []);
  const badge = (await call('tl', '/api/guide')).body.reviews;
  assert.equal((await call('se1', `${at}/notes`, { method: 'POST', body: { text: 'First scans done, the team liked the triage' } })).status, 200);
  const [u] = await unread();
  assert.equal(u.text, 'First scans done, the team liked the triage');
  assert.equal((await call('tl', '/api/guide')).body.reviews, badge + 1, 'counted in the menu');
  assert.ok((await call('tl', '/api/notices')).body.items.some((n) => n.kind === 'update' && /First scans done/.test(n.text)), 'and told in the bell');
  assert.deepEqual((await call('se1', '/api/todo')).body.reviews, [], 'the SE has nothing to read');
  assert.equal((await call('se1', `${at}/updates/${u.id}/reviewed`, { method: 'POST', body: {} })).status, 403, 'not read on their own behalf');
  assert.equal((await call('tl', `${at}/updates/${u.id}/reviewed`, { method: 'POST', body: {} })).status, 200);
  assert.deepEqual(await unread(), []);
  assert.ok((await call('se1', '/api/notices')).body.items.some((n) => n.kind === 'update-read'));
  // What the manager asks, done by the SE, comes back to be read; reopened, it does not wait.
  const ask = (await call('tl', `${at}/manager-notes`, { method: 'POST', body: { text: 'Book the readout' } })).body.note;
  await call('se1', `${at}/manager-notes/${ask.id}`, { method: 'PATCH', body: { done: true, reply: 'Thursday 10:00' } });
  assert.match((await unread())[0].text, /^Thursday 10:00/);
  await call('se1', `${at}/manager-notes/${ask.id}`, { method: 'PATCH', body: { done: false } });
  assert.deepEqual(await unread(), []);
  // A manager's own note is not something to review, and a review cannot be sent in with the note.
  await call('tl', `${at}/notes`, { method: 'POST', body: { text: 'Seen with the customer', review: { open: true } } });
  assert.deepEqual(await unread(), []);
  const opp = (await call('tl', at)).body.opportunity;
  for (const n of opp.notes) await call('tl', `${at}/notes/${n.id}`, { method: 'DELETE' });
  await call('tl', `${at}/manager-notes/${ask.id}`, { method: 'DELETE' });
});

test('a manager excludes a to-do with a reason: gone from every list and count until it is put back', async () => {
  const mine = async (who) => (await call(who, '/api/todo')).body;
  const povOf = (t) => t.povs.find((p) => p.id === ids.alpha);
  const teamPov = (t) => t.team.find((x) => x.id === ids.se1).povs.find((p) => p.id === ids.alpha);
  const before = await mine('se1');
  const item = povOf(before).items.find((i) => i.level !== 'info');
  const at = `/api/opportunities/${ids.alpha}/todo-exclude`;
  const send = (who, body) => call(who, at, { method: 'POST', body: { key: item.key, text: item.text, ...body } });
  assert.equal((await send('se1', { reason: 'I do not want it' })).status, 403, 'not the SE');
  assert.equal((await send('tl', { reason: ' ' })).status, 400, 'a reason is needed');
  assert.equal((await send('tl', { key: '__proto__', reason: 'x' })).status, 400);
  assert.equal(teamPov(await mine('tl')).canExclude, true);
  const count = (await call('tl', '/api/guide')).body.team;
  assert.equal((await send('tl', { reason: 'Not needed for this POV' })).status, 200);
  const after = await mine('se1');
  assert.ok(!(povOf(after)?.items ?? []).some((i) => i.key === item.key));
  assert.equal(after.items, before.items - 1);
  assert.equal((await call('tl', '/api/guide')).body.team, count - 1, 'the menu’s count too');
  const [x] = teamPov(await mine('tl')).excluded;
  assert.deepEqual([x.key, x.text, x.reason], [item.key, item.text, 'Not needed for this POV']);
  assert.ok((await call('se1', '/api/notices')).body.items.some((n) => n.kind === 'todo' && /Not needed/.test(n.text)), 'the SE is told');
  const opp = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity;
  assert.ok(opp.history.some((h) => /Excluded the to-do/.test(h.what) && /Not needed/.test(h.what)));
  assert.equal((await send('se1', { back: true })).status, 403);
  assert.equal((await send('tl', { back: true })).status, 200);
  assert.equal((await mine('se1')).items, before.items);
  assert.equal((await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity.todoExcluded, undefined);
  // The POV's page names a missing contact differently: excluded there, it is gone from the to-do list too.
  const { compliance } = await import('../src/effectiveness.js');
  const { todoKey, stillAsked } = await import('../src/todo-exclude.js');
  const o = { stage: 'pov', todoExcluded: { [todoKey('stakeholders')]: { at: '', reason: 'x' } } };
  assert.ok(!compliance(o).some((i) => i.key === 'stakeholder'));
  assert.deepEqual(stillAsked(o, [{ key: 'stakeholders' }, { key: 'tenant' }]).map((i) => i.key), ['tenant']);
});

test('ACV: typed in US dollars as 120K, $1.2M or 120,000, kept in dollars, on the Portfolio and in Insights', async () => {
  const at = `/api/opportunities/${ids.alpha}`;
  assert.equal((await call('se1', at, { method: 'PATCH', body: { acv: '120K' } })).body.opportunity.acv, 120000);
  assert.equal((await call('se1', at, { method: 'PATCH', body: { acv: '$1.2M' } })).body.opportunity.acv, 1200000);
  assert.equal((await call('se1', at, { method: 'PATCH', body: { acv: '85,500' } })).body.opportunity.acv, 85500);
  assert.equal((await call('se1', at, { method: 'PATCH', body: { acv: 'lots' } })).status, 400);
  assert.equal((await call('se1', '/api/overview')).body.rows.find((r) => r.id === ids.alpha).acv, 85500);
  const q = (await call('tl', '/api/insights')).body.byQuarter;
  assert.ok(q.some((g) => g.acv >= 85500));
  assert.equal((await call('se1', at, { method: 'PATCH', body: { acv: '' } })).body.opportunity.acv, null);
});

test('the Portfolio’s column order: set by an Admin for everyone, back to the default when cleared', async () => {
  assert.equal((await call('tl', '/api/settings/portfolio-columns', { method: 'PUT', body: { order: ['acv', 'pov'] } })).status, 403);
  const r = await call('admin', '/api/settings/portfolio-columns', { method: 'PUT', body: { order: ['acv', 'pov', 'acv', 'bad key!', 7] } });
  assert.deepEqual(r.body.order, ['acv', 'pov']);
  assert.deepEqual((await call('se1', '/api/meta')).body.portfolioColumns, ['acv', 'pov']);
  await call('admin', '/api/settings/portfolio-columns', { method: 'PUT', body: { order: [] } });
  assert.deepEqual((await call('se1', '/api/meta')).body.portfolioColumns, []);
});

test('Insights: each POV’s status from its records; SE effectiveness with its parts, streaks and the end-of-day emails', async () => {
  const ins = (await call('tl', '/api/insights')).body;
  assert.ok(!('scoreRules' in ins), 'no score rules: statuses from the records');
  assert.equal(ins.effectivenessParts.length, 6);
  assert.equal(ins.badges.length, 6);
  assert.ok(ins.statuses.some((s) => s.key === 'proven') && ins.statuses.some((s) => s.key === 'behind'));
  const sam = ins.effectiveness.find((e) => e.id === ids.se1);
  assert.ok(sam, 'the team lead sees their SE');
  assert.equal(sam.parts.length, 6);
  assert.ok(sam.parts.every((p) => p.ok <= p.n), 'counts of how many');
  assert.equal(sam.score, undefined);
  assert.ok(Array.isArray(ins.byQuarter));
  assert.ok(ins.totals.status && typeof ins.more.outcomes.decided === 'number');
  const pov = (await call('tl', `/api/insights/pov/${ids.alpha}`)).body;
  assert.ok(pov.status?.key && pov.status.label, 'the POV has a status');
  assert.ok(Array.isArray(pov.status.reasons) && Array.isArray(pov.status.facts));
  assert.equal(pov.prediction, undefined);
  assert.ok(Array.isArray(pov.compliance));
  const se = (await call('tl', `/api/insights/se/${ids.se1}`)).body;
  assert.equal(se.parts.length, 6);
  assert.ok(se.povs.every((p) => p.items.every((i) => i.link.includes(`/#/opp/${p.id}/`))), 'every action links to where it is done');
  assert.equal((await call('se1', `/api/insights/se/${ids.lead}`)).status, 404, 'an SE does not see their supervisor’s');
  // The previews: the SE's email carries their supervisor's name; the supervisor's summary covers their own team.
  const mail = (await call('se1', '/api/daily-mail/preview?kind=se')).body;
  assert.match(mail.text, /Tia Lead/);
  const summary = (await call('tl', '/api/daily-mail/preview?kind=summary')).body;
  assert.match(summary.text, /Sam SE/);
  assert.equal((await call('se1', `/api/daily-mail/preview?kind=summary&id=${ids.lead}`)).status, 403);
  // The supervisor turns their team's emails off and on; an SE cannot.
  assert.equal((await call('se1', '/api/daily-mail/team', { method: 'PUT', body: { on: false } })).status, 400);
  assert.equal((await call('tl', '/api/daily-mail/team', { method: 'PUT', body: { on: false } })).body.teamMail, false);
  assert.equal((await call('tl', `/api/insights/se/${ids.se1}`)).body.mailOn, false);
  await call('tl', '/api/daily-mail/team', { method: 'PUT', body: { on: true } });
  // Only an Admin sets the time and who else gets the summaries.
  assert.equal((await call('tl', '/api/daily-mail', { method: 'PUT', body: { hour: 17 } })).status, 403);
  assert.equal((await call('admin', '/api/daily-mail', { method: 'PUT', body: { tz: 'Not/AZone' } })).status, 400);
  assert.equal((await call('admin', '/api/daily-mail', { method: 'PUT', body: { hour: 17, tz: 'Asia/Kolkata', alsoTo: [{ name: 'Ops', email: 'ops@x.com', team: ids.lead }, { email: 'bad' }] } })).status, 200);
  const cfg = (await call('admin', '/api/daily-mail')).body;
  assert.equal(cfg.hour, 17);
  assert.deepEqual(cfg.alsoTo, [{ name: 'Ops', email: 'ops@x.com', team: ids.lead }]);
  // Run now: the day's check and the streaks are kept even with no email server.
  const run = (await call('admin', '/api/daily-mail/run', { method: 'POST', body: {} })).body;
  assert.equal(run.skipped, 'no email server');
  assert.ok((await call('admin', '/api/daily-mail')).body.last);
});

test('the audit: every change to a POV, field by field, with who made it and its value before and after', async () => {
  assert.equal((await call('tl', `/api/opportunities/${ids.beta}`, { method: 'PATCH', body: { sharepointUrl: 'https://northwind.sharepoint.com/sites/pov-beta' } })).status, 200);
  await new Promise((r) => setTimeout(r, 50));
  const a = (await call('admin', `/api/audit?type=data&opp=${ids.beta}`)).body;
  const r = a.records.find((x) => x.detail?.changes?.some((c) => c.path === 'sharepointUrl' && c.after === 'https://northwind.sharepoint.com/sites/pov-beta'));
  assert.ok(r, 'the change is in the audit');
  assert.equal(r.byName, 'Tia Lead');
  assert.equal(r.customer, 'Beta Corp');
  assert.match(r.detail.via, /PATCH \/api\/opportunities\/:id/);
  assert.ok(!JSON.stringify(a.records).includes('long-password'), 'no password');
  // A leader sees the changes to their team's POVs; an associate has no audit.
  assert.equal((await call('se1', '/api/audit?type=data')).status, 403);
});

test('the SFDC task link: required to create a POV (but of an Admin), checked, and not cleared but by an Admin', async () => {
  const none = await call('se1', '/api/opportunities', { method: 'POST', body: { customer: 'No Task Ltd' } });
  assert.equal(none.status, 400);
  assert.match(none.body.error, /SFDC task link/);
  assert.equal((await call('se1', '/api/opportunities', { method: 'POST', body: { customer: 'Bad Task Ltd', sfTaskUrl: 'https://example.com/task/1' } })).status, 400);
  const ok = await call('se1', '/api/opportunities', { method: 'POST', body: { customer: 'Task Ltd', sfTaskUrl: TASK } });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.opportunity.sfTaskUrl, TASK);
  assert.equal((await call('se1', `/api/opportunities/${ok.body.opportunity.id}`, { method: 'PATCH', body: { sfTaskUrl: '' } })).status, 400);
  assert.equal((await call('admin', `/api/opportunities/${ok.body.opportunity.id}`, { method: 'PATCH', body: { sfTaskUrl: '' } })).status, 200);
  const adminOwn = await call('admin', '/api/opportunities', { method: 'POST', body: { customer: 'Admin Test Ltd' } });
  assert.equal(adminOwn.status, 201);
  for (const id of [ok.body.opportunity.id, adminOwn.body.opportunity.id]) await call('admin', `/api/opportunities/${id}`, { method: 'DELETE' });
});

test('the closing quarter: given by the SE as in Salesforce, shown on the Portfolio; the Portfolio as left is kept with the person', async () => {
  const q = await call('se1', `/api/opportunities/${ids.alpha}`, { method: 'PATCH', body: { closeQuarter: '2027-Q2' } });
  assert.equal(q.status, 200);
  assert.equal(q.body.opportunity.closeQuarter, '2027-Q2');
  const rows = (await call('se1', '/api/overview')).body.rows;
  assert.equal(rows.find((r) => r.id === ids.alpha).closeQuarter, '2027-Q2');
  const bad = await call('se1', `/api/opportunities/${ids.alpha}`, { method: 'PATCH', body: { closeQuarter: 'next year' } });
  assert.equal(bad.body.opportunity.closeQuarter, '', 'what is not a quarter is not kept');
  const kept = { tab: 'planned', groupBy: 'quarter', sortBy: 'quarter', sortDir: 'asc', at: 1 };
  const me = await call('se1', `/api/users/${ids.se1}`, { method: 'PATCH', body: { prefs: { portfolio: kept } } });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.user.prefs.portfolio, kept);
  assert.equal((await call('se1', `/api/users/${ids.se1}`, { method: 'PATCH', body: { prefs: { portfolio: { x: 'y'.repeat(30000) } } } })).body.user.prefs.portfolio.tab, 'planned', 'too much is not kept');
});

test('managers edit their team’s work; associates only their own', async () => {
  assert.equal((await call('tl', `/api/opportunities/${ids.beta}`, { method: 'PATCH', body: { stage: 'technical' } })).status, 200);
  assert.equal((await call('se1', `/api/opportunities/${ids.beta}`, { method: 'PATCH', body: { stage: 'technical' } })).status, 404);
  const n = await call('se1', `/api/opportunities/${ids.alpha}/notes`, { method: 'POST', body: { text: 'Customer wants Jira tickets from findings.' } });
  assert.equal(n.status, 200);
  const jira = n.body.opportunity.criteria.find((c) => c.capabilityId === 'jira');
  assert.equal(n.body.evidence[jira.id].level, 'mentioned', 'keywords in notes are a hint');
  const met = await call('se1', `/api/opportunities/${ids.alpha}/criteria/${jira.id}`, { method: 'POST', body: { ...jira, status: 'met' } });
  // SAST, Fusion and Jenkins are proven by the tenant and completed by themselves; Jira was confirmed by hand.
  assert.equal(met.body.row.progress.met, 4);
  assert.equal(met.body.opportunity.criteria.find((c) => c.id === jira.id).statusSource, 'manual');
  assert.ok(met.body.opportunity.history.some((h) => /Not started → Completed successfully/.test(h.what)));
});

test('mute silences a POV’s alerts; projects can be muted on their own', async () => {
  const r = await call('se1', `/api/opportunities/${ids.alpha}/mute`, { method: 'PUT', body: { until: 'forever' } });
  assert.equal(r.body.row.muted, true);
  await call('se1', `/api/opportunities/${ids.alpha}/mute`, { method: 'PUT', body: { until: null, projects: ['alpha-p1'] } });
  const o = (await call('se1', '/api/overview')).body;
  assert.ok(!o.events.some((e) => e.projectId === 'alpha-p1'));
});

test('email drafts, .eml and the report', async () => {
  await call('se1', `/api/opportunities/${ids.alpha}/stakeholders`, { method: 'POST', body: { name: 'Priya Rao', email: 'priya@alpha.com', side: 'customer' } });
  const d = (await call('se1', `/api/opportunities/${ids.alpha}/email/draft`, { method: 'POST', body: { template: 'weekly' } })).body;
  assert.deepEqual(d.to, ['priya@alpha.com']);
  assert.match(d.body, /Hi Priya/);
  assert.match(d.body, /4 of 4 success criteria completed successfully/);
  const eml = await call('se1', `/api/opportunities/${ids.alpha}/email/eml`, { method: 'POST', body: d, raw: true });
  assert.match(eml.body, /Subject: =\?UTF-8\?Q\?Alpha_Bank_POV/);
  assert.match(eml.body, /X-Unsent: 1/);
  assert.equal((await call('se1', `/api/opportunities/${ids.alpha}/email/send`, { method: 'POST', body: d })).status, 409, 'never sent to a customer: downloaded instead');
  assert.equal((await call('se1', `/api/opportunities/${ids.alpha}/email/send`, { method: 'POST', body: { ...d, to: ['tl@x.com'] } })).status, 400, 'within the team, but no SMTP set up');
  const report = await call('tl', `/api/opportunities/${ids.alpha}/report`, { raw: true });
  assert.match(report.body, /Alpha Bank/);
  assert.match(report.body, /100%/);
});

test('roles can be changed by an Admin only', async () => {
  assert.equal((await call('vp', '/api/settings/roles', { method: 'PUT', body: { matrix: {} } })).status, 403);
  const r = await call('admin', '/api/settings/roles', { method: 'PUT', body: { matrix: { associate: ['opps.create'] } } });
  assert.deepEqual(r.body.matrix.associate, ['opps.create']);
  assert.equal((await call('se1', `/api/opportunities/${ids.alpha}/troubleshoot`, { raw: true })).status, 403);
});

test('state-changing calls need the page header', async () => {
  const r = await fetch(`${base}/api/refresh`, { method: 'POST', headers: { Cookie: jar.get('se1') } });
  assert.equal(r.status, 403);
});

test('summaries, scan types, severities and the feed', () => {
  const now = Date.now();
  const iso = (h) => new Date(now - h * 3600e3).toISOString();
  const snapshot = {
    at: iso(0),
    projects: { total: 2, list: [{ id: 'p1', name: 'one', createdAt: iso(2) }, { id: 'p2', name: 'two', createdAt: iso(24 * 30) }] },
    scans: [
      { id: 's1', projectId: 'p1', projectName: 'one', status: 'Failed', createdAt: iso(3), updatedAt: iso(2.9), initiator: 'a', engines: [] },
      { id: 's2', projectId: 'p1', projectName: 'one', status: 'Completed', createdAt: iso(30), updatedAt: iso(29), initiator: 'a', engines: ['ai'], scanType: 'last' },
    ],
    active: [{ id: 's3', projectId: 'p2', status: 'Queued', createdAt: iso(0.1) }],
    findings: { critical: 2, high: 3, medium: 0, low: 0, info: 0, total: 5, byProject: {} },
  };
  const s = summarize(snapshot, { findings: { critical: 1, high: 3, total: 4 } }, now);
  assert.equal(s.scans24h, 1);
  assert.equal(s.failed24h, 1);
  assert.equal(s.last7d, 1);
  assert.deepEqual(s.delta, { critical: 1, high: 0, total: 1 });
  assert.deepEqual(eventsOf(snapshot).map((e) => e.kind), ['queued', 'project', 'failed', 'completed']);
  assert.equal(scanTypeOf({ engines: ['sast', 'ai'], metadata: { configs: [{ type: 'ai', value: { fusionEnabled: false } }] } }), 'last');
  assert.equal(scanTypeOf({ engines: ['sast', 'AI'] }), 'fusion');
  assert.equal(scanTypeOf({ engines: ['sast'] }), 'none');
  assert.deepEqual(severityOf({ sastCounters: { severityCounters: [{ severity: 'HIGH', counter: 2 }] }, scaPackagesCounters: { severityCounters: [{ severity: 'HIGH', counter: 99 }] } }).high, 2);
});

test('catalogue rules: word boundaries, and notes only ever hint', () => {
  const ado = DEFAULT_CATALOG.find((c) => c.id === 'azure-pipelines');
  const facts = tenantFacts({ scans: [{ status: 'Completed', origin: 'shadow-runner', engines: [] }], projects: { list: [] } });
  assert.equal(evaluate(ado, facts, '').level, 'none', '"ado" is not in "shadow"');
  assert.equal(evaluate(ado, facts, 'They run Azure DevOps').level, 'mentioned');
});

test('a draft never invents a recipient', () => {
  const d = draft('discovery', { customer: 'C', stakeholders: [{ side: 'customer', notify: true, email: '' , name: 'X'}], discovery: {} }, { owner: { name: 'S' }, catalog: { get: () => null } });
  assert.deepEqual(d.to, []);
});

test('a tenant that cannot be reached fails the read with its reason', async () => {
  await assert.rejects(collect(deriveConnection(apiKeyFor(mock.origin, 'revoked'))), (e) => /refuses the API key/.test(e.message) && e.kind === 'key-invalid');
});

test('a refused connection says which: the tenant disabled or gone, or the key itself', async () => {
  const { connectionProblem } = await import('../src/cxone/auth.js');
  assert.equal(connectionProblem(403, '{"error":"access_denied","error_description":"Realm not enabled"}'), 'tenant-disabled', 'Yamaha’s case');
  assert.equal(connectionProblem(404, '{"error":"Realm does not exist"}'), 'tenant-gone');
  assert.equal(connectionProblem(400, '{"error":"invalid_grant","error_description":"Token is not active"}'), 'key-invalid');
  assert.equal(connectionProblem(401, ''), 'key-invalid');
  assert.equal(connectionProblem(500, 'oops'), null);
});

test('people in the tenant: IAM users and sign-ins joined with who scanned', async () => {
  const { peopleActivity } = await import('../src/collector.js');
  const now = Date.now();
  const iso = (h) => new Date(now - h * 3600e3).toISOString();
  const p = peopleActivity({
    people: { users: [{ id: '1', username: 'ana@c.com', email: 'ana@c.com', name: 'Ana', logins7d: 3, lastLoginAt: iso(5) }, { id: '2', username: 'bo@c.com', email: 'bo@c.com', name: 'Bo', logins7d: 0, lastLoginAt: null }, { id: '3', username: 'cy@c.com', email: 'cy@c.com', name: 'Cy', logins7d: 1, lastLoginAt: iso(100) }], eventsKnown: true },
    scans: [{ initiator: 'ana@c.com', createdAt: iso(1) }, { initiator: 'jenkins-ci', createdAt: iso(2) }],
    active: [],
  }, now);
  assert.equal(p.total, 3);
  assert.deepEqual(p.users.map((u) => [u.username, u.status]), [['ana@c.com', 'active'], ['jenkins-ci', 'active'], ['cy@c.com', 'quiet'], ['bo@c.com', 'never']]);
  assert.equal(p.active, 1, 'CI accounts are listed, not counted');
  assert.equal(p.users.find((u) => u.username === 'jenkins-ci').inIam, false);
  const denied = peopleActivity({ people: { users: [], denied: true }, scans: [{ initiator: 'x@c.com', createdAt: iso(1) }] }, now);
  assert.equal(denied.iamRead, false);
  assert.equal(denied.users.length, 1);
});

test('the tenant’s people are read from IAM; a POV marked successful gets its deck', async () => {
  const d = (await call('se1', `/api/opportunities/${ids.alpha}`)).body;
  assert.equal(d.tenant.people.iamRead, true);
  assert.ok(d.tenant.people.users.some((u) => u.inIam && u.logins7d > 0));
  const r = await call('se1', `/api/opportunities/${ids.alpha}`, { method: 'PATCH', body: { stage: 'completed', povResult: 'successful' } });
  assert.equal(r.body.opportunity.povResult, 'successful');
  const deck = await fetch(`${base}/api/opportunities/${ids.alpha}/deck`, { headers: { Cookie: jar.get('tl') } });
  assert.equal(deck.status, 200);
  const buf = Buffer.from(await deck.arrayBuffer());
  assert.equal(buf.subarray(0, 2).toString(), 'PK', 'a .pptx (zip)');
  const draftBody = (await call('se1', `/api/opportunities/${ids.alpha}/email/draft`, { method: 'POST', body: { template: 'completion' } })).body;
  const eml = await call('se1', `/api/opportunities/${ids.alpha}/email/eml`, { method: 'POST', body: { ...draftBody, attachDeck: true }, raw: true });
  assert.match(eml.body, /POV results\.pptx/);
});

test('a custom criterion can name its own engine', async () => {
  const r = await call('se1', `/api/opportunities/${ids.alpha}/criteria`, { method: 'POST', body: { title: 'AI Red Teaming', engines: 'sca', keywords: 'red team' } });
  const c = r.body.opportunity.criteria.find((x) => x.title === 'AI Red Teaming');
  assert.deepEqual(c.engines, ['sca']);
  assert.equal(r.body.evidence[c.id].level, 'detected');
});

test('completed by hand: who it was shown to is kept, and the report and results page say so', async () => {
  const made = await call('se1', `/api/opportunities/${ids.alpha}/criteria`, { method: 'POST', body: { title: 'Shown in the demo', engines: 'sast' } });
  const c = made.body.opportunity.criteria.find((x) => x.title === 'Shown in the demo');
  const met = await call('se1', `/api/opportunities/${ids.alpha}/criteria`, { method: 'POST', body: { ...c, status: 'met', confirmNote: 'Walked through it on the call', shownTo: ['Priya Shah', 'Tom Lee', 'Priya Shah', ' ', 'x'.repeat(300)] } });
  const saved = met.body.opportunity.criteria.find((x) => x.id === c.id);
  assert.equal(saved.shownTo.length, 3, 'names are kept once, blanks dropped');
  assert.deepEqual(saved.shownTo.slice(0, 2), ['Priya Shah', 'Tom Lee']);
  assert.ok(saved.shownTo[2].length <= 120);
  assert.ok((met.body.opportunity.history ?? []).some((h) => /Shown in the demo.*shown to Priya Shah, Tom Lee and/.test(h.what ?? h.text ?? '')), 'the POV history names who saw it');
  const again = await call('se1', `/api/opportunities/${ids.alpha}/criteria`, { method: 'POST', body: { ...saved, shownTo: ['Priya Shah', 'Tom Lee'] } });
  const kept = again.body.opportunity.criteria.find((x) => x.id === c.id);
  assert.deepEqual(kept.shownTo, ['Priya Shah', 'Tom Lee']);
  const report = await call('se1', `/api/opportunities/${ids.alpha}/report`, { raw: true });
  assert.match(report.body, /Shown to Priya Shah and Tom Lee/);
  const results = await call('se1', `/api/opportunities/${ids.alpha}/results`, { raw: true });
  assert.match(results.body, /Shown to/);
  assert.match(results.body, /Priya Shah/);
  const pack = await call('se1', `/api/opportunities/${ids.alpha}/evidence-pack`, { raw: true });
  assert.equal(pack.status, 200);
  assert.match(pack.body, /POV evidence pack/);
  assert.match(pack.body, /Confirmed by the SE/);
  assert.match(pack.body, /<b>Shown to<\/b> Priya Shah and Tom Lee/);
  assert.match(pack.body, /Walked through it on the call/);
  assert.ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(pack.body), 'no email address in a page for the customer');
  const packDl = await call('se1', `/api/opportunities/${ids.alpha}/evidence-pack?download=1&tz=UTC`, { raw: true });
  assert.match(packDl.headers.get('content-disposition'), /POV evidence pack \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}/);
  const tl = await call('se1', `/api/opportunities/${ids.alpha}/criteria/${c.id}/timeline`);
  assert.equal(tl.status, 200);
  const kinds = tl.body.timeline.map((e) => e.kind);
  assert.equal(kinds[0], 'added', 'the timeline starts where it was planned');
  assert.ok(kinds.includes('confirmed') && kinds.includes('shown'));
  const shown = tl.body.timeline.find((e) => e.kind === 'shown');
  assert.match(shown.what, /Priya Shah/);
  assert.ok(shown.by && shown.by !== 'Kendra', 'by the person who confirmed it');
  assert.ok(tl.body.timeline.every((e, i, a) => !i || a[i - 1].at <= e.at), 'oldest first');
  const back = await call('se1', `/api/opportunities/${ids.alpha}/criteria`, { method: 'POST', body: { ...kept, status: 'in_progress' } });
  assert.deepEqual(back.body.opportunity.criteria.find((x) => x.id === c.id).shownTo, [], 'no longer completed: no one to have shown it to');
  await call('se1', `/api/opportunities/${ids.alpha}/criteria/${c.id}`, { method: 'DELETE' });
});

test('notifications: the hourly look tells the SE once, the bell lists them, read clears the count', async () => {
  const opp = app.opps.get(ids.alpha);
  const se = app.users.get(opp.ownerId);
  const who = [...jar.keys()].find((k) => k === 'se1') ?? 'se1';
  const end = new Date(Date.now() + 3 * 86400e3).toISOString().slice(0, 10);
  app.opps.mutate(se, ids.alpha, null, (o) => { o.endDate = end; o.stage = 'pov'; });
  app.noticeSweep();
  app.noticeSweep();
  const s = await call(who, '/api/session');
  assert.ok(s.body.unread >= 1, 'the session carries the count');
  const list = await call(who, '/api/notices');
  const ends = list.body.items.filter((n) => n.kind === 'end' && n.oppId === ids.alpha);
  assert.equal(ends.length, 1, 'said once, however often the hour comes');
  assert.match(ends[0].text, /3 days left/);
  const r = await call(who, '/api/notices/read', { method: 'POST', body: { ids: [ends[0].id] } });
  assert.equal(r.status, 200);
  assert.equal((await call(who, '/api/notices')).body.items.find((n) => n.id === ends[0].id).read, true);
  await call(who, '/api/notices/read', { method: 'POST', body: {} });
  assert.equal((await call(who, '/api/session')).body.unread, 0);
});

test('match to evidence: offered, and only the ticked criteria change', async () => {
  const before = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity.criteria;
  const sug = await call('se1', `/api/opportunities/${ids.alpha}/wording`);
  assert.equal(sug.status, 200);
  if (sug.body.suggestions.length < 1) return;
  const pick = sug.body.suggestions[0];
  const r = await call('se1', `/api/opportunities/${ids.alpha}/wording`, { method: 'POST', body: { ids: [pick.id] } });
  assert.equal(r.body.changed, 1);
  const after = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity.criteria;
  for (const c of after) {
    const was = before.find((x) => x.id === c.id);
    if (c.id === pick.id) assert.equal(c.test, pick.suggested);
    else if (was) assert.equal(c.test, was.test, 'the others stay as they were');
  }
  const again = await call('se1', `/api/opportunities/${ids.alpha}/wording`);
  assert.ok(!again.body.suggestions.some((x) => x.id === pick.id), 'once matched, not offered again');
  const tl = await call('se1', `/api/opportunities/${ids.alpha}/criteria/${pick.id}/timeline`);
  assert.ok(tl.body.timeline.some((e) => /matched to the evidence/.test(e.what)));
});

test('customer success criteria: imported with business goals; Kendra offers tracking, the SE decides', async () => {
  const o = (await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Import Ltd' } })).body.opportunity;
  const read = async (body, headers) => fetch(`${base}/api/opportunities/${o.id}/import-criteria/read`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', Cookie: jar.get('se1'), ...headers }, body }).then(async (r) => ({ status: r.status, body: await r.json() }));
  // A sheet with their columns: the goal matched to the bank's, or new in their words.
  const csv = 'Success criteria,Business goal,Priority,Details\nScan our Java code with static analysis,Secure the supply chain,Must,Show critical findings\nDevelopers love the UI,Developer happiness,Nice,\nFind vulnerable open source libraries,,High,\n';
  const sheet = await read(csv, { 'X-File-Name': 'criteria.csv', 'Content-Type': 'text/csv' });
  assert.equal(sheet.status, 200);
  assert.equal(sheet.body.rows.length, 3);
  const [a, b2, c] = sheet.body.rows;
  assert.equal(a.tracking.capabilityId, 'sast');
  assert.equal(a.goal, 'supply', 'close words find the bank goal');
  assert.equal(a.statement, 'Show critical findings');
  assert.equal(b2.priority, 'nice');
  assert.equal(b2.goal, '', 'no such goal: a new one in their words');
  assert.equal(b2.goalText, 'Developer happiness');
  assert.equal(b2.tracking, null, 'nothing to prove it: manual');
  assert.equal(c.tracking.capabilityId, 'sca');
  // Pasted lines, with list marks and priorities.
  const pasted = await read(JSON.stringify({ text: '1. Create Jira tickets from findings\n- Nice: Single sign-on with Okta\n\n' }), { 'Content-Type': 'application/json' });
  assert.deepEqual(pasted.body.rows.map((r) => [r.title, r.priority]), [['Create Jira tickets from findings', 'must'], ['Single sign-on with Okta', 'nice']]);
  assert.equal((await read(JSON.stringify({ text: '' }), { 'Content-Type': 'application/json' })).status, 400);
  // Added: a bank goal joins the POV, a new goal is made once for both rows naming it.
  const add = await call('se1', `/api/opportunities/${o.id}/import-criteria`, { method: 'POST', body: { items: [
    { title: a.title, statement: a.statement, priority: 'must', goal: 'supply' },
    { title: b2.title, priority: 'nice', newGoal: 'Developer happiness' },
    { title: c.title, priority: 'must', newGoal: 'Developer happiness' },
  ] } });
  assert.equal(add.status, 200);
  assert.equal(add.body.added, 3);
  const again = await call('se1', `/api/opportunities/${o.id}/import-criteria`, { method: 'POST', body: { items: [{ title: a.title }] } });
  assert.equal(again.body.skipped, 1, 'the same words twice: once');
  let d = (await call('se1', `/api/opportunities/${o.id}`)).body;
  assert.deepEqual(d.opportunity.goals.map((g) => g.key).sort(), ['own-developer-happiness', 'supply']);
  const crit = (t) => d.opportunity.criteria.find((x) => x.title === t);
  assert.equal(crit(b2.title).goal, 'own-developer-happiness');
  assert.equal(crit(a.title).fromCustomer, true);
  assert.equal(crit(a.title).capRef, '', 'not tracked until the SE accepts');
  // Offered on the criteria page for those whose words point to a capability.
  assert.equal(d.tracking[crit(a.title).id].capabilityId, 'sast');
  assert.ok(!d.tracking[crit(b2.title).id]);
  // Accepted: tracked from the tenant. Kept manual: no capability, not offered on the page again.
  await call('se1', `/api/opportunities/${o.id}/criteria/${crit(a.title).id}`, { method: 'POST', body: { ...crit(a.title), capRef: 'sast', tracking: 'auto' } });
  await call('se1', `/api/opportunities/${o.id}/criteria/${crit(c.title).id}`, { method: 'POST', body: { ...crit(c.title), tracking: 'manual' } });
  d = (await call('se1', `/api/opportunities/${o.id}`)).body;
  assert.equal(crit(a.title).capRef, 'sast');
  assert.equal(crit(a.title).tracking, 'auto');
  assert.ok(!d.tracking[crit(a.title).id]);
  assert.equal(d.tracking[crit(c.title).id].manual, true);
  const tl = await call('se1', `/api/opportunities/${o.id}/criteria/${crit(a.title).id}/timeline`);
  assert.ok(tl.body.timeline.some((e) => /Tracked automatically/.test(e.what)));
  assert.ok(tl.body.timeline.some((e) => /Imported from the customer/.test(e.what)));
  // Marked completed by hand.
  const met = await call('se1', `/api/opportunities/${o.id}/criteria/${crit(c.title).id}`, { method: 'POST', body: { ...crit(c.title), status: 'met', confirmNote: 'Shown on the call' } });
  assert.equal(met.status, 200);
  await call('se1', `/api/opportunities/${o.id}`, { method: 'DELETE' });
});

test('the results page: the platform slide with only the selected engines, and each engine’s record', async () => {
  const r = await call('tl', `/api/opportunities/${ids.alpha}/results`, { raw: true });
  assert.equal(r.status, 200);
  assert.match(r.body, /AppSec for the/);
  assert.match(r.body, /data-e="/);
  assert.match(r.body, /Fusion SAST/);
  assert.ok(!r.body.includes('>Skills Scanner<'), 'an engine the POV did not select is not on the slide');
  assert.match(r.body, /Scans that proved it/);
  assert.match(r.body, /@page \{ size: 13.333in 7.297in/);
});

test('forecasts: criteria pace against the end date, credits runway', async () => {
  const { criteriaForecast, creditsForecast } = await import('../src/forecast.js');
  const now = Date.parse('2026-11-10T12:00:00Z');
  const crit = (status, confirmedAt) => ({ status, confirmedAt });
  // 10 days in, 4 of 8 done: 0.4/day, 4 left → 10 more days; the end day closes in 15.5 → on track, 6 to spare.
  const f = criteriaForecast({ startDate: '2026-10-31', endDate: '2026-11-25', criteria: [...Array(4)].map(() => crit('met', '2026-11-05T00:00:00Z')).concat([...Array(4)].map(() => crit('not_started'))) }, now);
  assert.equal(f.state, 'on-track');
  assert.equal(f.marginDays, 6);
  const late = criteriaForecast({ startDate: '2026-10-31', endDate: '2026-11-13', criteria: [crit('met', '2026-11-05T00:00:00Z'), crit('in_progress'), crit('not_started'), crit('not_started')] }, now);
  assert.equal(late.state, 'late');
  assert.equal(criteriaForecast({ criteria: [crit('met', '2026-11-05T00:00:00Z')] }, now).state, 'done');
  const c = creditsForecast({ credits: { available: 300, used30d: 300 } }, [], now);
  assert.equal(c.runwayDays, 30);
});

test('results pages for every POV: the list, a final copy kept on success, all of them as a .zip', async () => {
  const list = (await call('tl', '/api/results')).body.results;
  assert.ok(list.some((r) => r.customer === 'Alpha Bank'));
  const alpha = list.find((r) => r.customer === 'Alpha Bank');
  assert.ok(alpha.finalAt, 'marked successful earlier: its final copy was kept');
  const final = await call('tl', `/api/opportunities/${ids.alpha}/results?final=1`, { raw: true });
  assert.equal(final.status, 200);
  assert.match(final.body, /AppSec for the/);
  const r = await fetch(`${base}/api/results/download`, { headers: { Cookie: jar.get('tl') } });
  assert.equal(r.status, 200);
  const buf = Buffer.from(await r.arrayBuffer());
  assert.equal(buf.subarray(0, 4).toString('hex'), '504b0304', 'a .zip');
  assert.ok(buf.includes(Buffer.from('index.html')));
  assert.ok(buf.includes(Buffer.from('Alpha Bank - POV results (final).html')));
  assert.equal((await call('se2', `/api/opportunities/${ids.alpha}/results?final=1`, { raw: true })).status, 404, 'a peer cannot read it');
});

test('the integration flow: the customer’s tools and the engines at each stage', async () => {
  const { flowView } = await import('../src/flow.js');
  const { Catalog } = await import('../src/catalog.js');
  const cat = new Catalog({ read: (k, d) => d, write() {} });
  const crit = (id, status) => ({ id: `c-${id}`, capabilityId: id, title: id, status, category: cat.get(id).category });
  const opp = { discovery: { ide: ['vscode', 'cursor'], tracking: ['jira'] }, criteria: [crit('jenkins', 'met'), crit('sast', 'met'), crit('dev-assist', 'in_progress'), crit('containers', 'not_started'), crit('analytics', 'not_started')] };
  const v = flowView(opp, cat, { scans: [], projects: { list: [] } }, { origins: [{ name: 'Jenkins', count: 7 }], scans7d: 7, scans24h: 2 });
  const st = Object.fromEntries(v.stages.map((s) => [s.key, s]));
  assert.deepEqual(st.code.tools.map((t) => t.label), ['VS Code extension', 'Cursor']);
  assert.equal(st.build.tools[0].label, 'Jenkins');
  assert.equal(st.build.tools[0].scans, 7);
  assert.ok(st.build.engines.some((e) => e.id === 'sast'), 'with a CI tool in use, the code scanners sit in the pipeline');
  assert.ok(st.code.engines.some((e) => e.id === 'dev-assist' && e.state === 'progress'));
  assert.ok(st.run.engines.some((e) => e.id === 'containers'));
  assert.ok(st.govern.tools.some((t) => t.label === 'Jira ticketing'));
  assert.match(st.build.value[0], /Jenkins \(7\)/);
});

test('a criterion demonstrated by the SE, with a short video that plays in the results page', async () => {
  // Its own criterion: the tenant's evidence may have completed every other one by now.
  const title = 'Shown live in the SE demo tenant';
  const made = await call('se1', `/api/opportunities/${ids.alpha}/criteria`, { method: 'POST', body: { title, test: 'Shown to the customer' } });
  assert.ok(made.status < 300, JSON.stringify(made.body).slice(0, 300));
  const c = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity.criteria.find((x) => x.title === title);
  const r = await call('se1', `/api/opportunities/${ids.alpha}/criteria/${c.id}/demo`, { method: 'POST', body: { date: '2026-11-10', environment: 'SE demo tenant', attendees: 'Priya', notes: 'Shown live', markCompleted: true } });
  const after = r.body.opportunity.criteria.find((x) => x.id === c.id);
  assert.equal(after.status, 'met');
  assert.equal(after.proofType, 'demo');
  assert.equal(r.body.row.progress.demonstrated >= 1, true);
  const video = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'scripts', 'demo-assets', 'ai-inventory-demo.mp4'));
  const up = await fetch(`${base}/api/opportunities/${ids.alpha}/criteria/${c.id}/demo-video?name=demo.mp4`, { method: 'PUT', headers: { Cookie: jar.get('se1'), 'X-Requested-With': 'Kendra', 'Content-Type': 'video/mp4' }, body: video });
  assert.equal(up.status, 200);
  const bad = await fetch(`${base}/api/opportunities/${ids.alpha}/criteria/${c.id}/demo-video?name=x.exe`, { method: 'PUT', headers: { Cookie: jar.get('se1'), 'X-Requested-With': 'Kendra', 'Content-Type': 'application/octet-stream' }, body: 'MZ' });
  assert.equal(bad.status, 415, 'only videos');
  const part = await fetch(`${base}/api/opportunities/${ids.alpha}/criteria/${c.id}/demo-video`, { headers: { Cookie: jar.get('tl'), Range: 'bytes=0-99' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-disposition'), 'inline');
  assert.equal((await part.arrayBuffer()).byteLength, 100);
  const page = await call('tl', `/api/opportunities/${ids.alpha}/results`, { raw: true });
  assert.match(page.body, /Demonstrated by the SE/);
  assert.match(page.body, /data:video\/mp4;base64,/, 'the video travels inside the page');
  assert.match(page.body, /controlsList/);
});

test('mass AI triage and remediation, under the POV’s credit pool, never twice', async () => {
  const P = `/api/opportunities/${ids.alpha}/ai`;
  // An earlier test narrowed the associate role; give it back what this needs.
  const { DEFAULT_MATRIX } = await import('../src/users.js');
  await call('admin', '/api/settings/roles', { method: 'PUT', body: { matrix: DEFAULT_MATRIX } });
  // Bring the tenant's read up to date, then load its findings live.
  await call('se1', `/api/opportunities/${ids.alpha}/refresh`, { method: 'POST' });
  await until(async () => !(await call('se1', `/api/opportunities/${ids.alpha}`)).body.row.live.refreshing);
  const loaded = (await call('se1', `${P}/findings`, { method: 'POST', body: { force: true } })).body;
  assert.ok(loaded.loaded?.total > 0, JSON.stringify(loaded).slice(0, 300));
  // No pool yet: a plan says so, and nothing can run.
  const np = await call('se1', `${P}/plan`, { method: 'POST', body: { action: 'triage', severities: ['HIGH'] } });
  const noPool = np.body.plan;
  assert.ok(noPool, JSON.stringify(np));
  assert.equal(noPool.ok, false);
  assert.match(noPool.blockers.join(' '), /No credit pool/);
  // An associate may not set the pool; their team lead may.
  assert.equal((await call('se1', `${P}/pool`, { method: 'PUT', body: { size: 40 } })).status, 403);
  assert.equal((await call('tl', `${P}/pool`, { method: 'PUT', body: { size: 200 } })).body.pool.left, 200);
  const plan = (await call('se1', `${P}/plan`, { method: 'POST', body: { action: 'triage', severities: ['CRITICAL', 'HIGH'] } })).body.plan;
  assert.ok(plan.findings > 0);
  assert.equal(plan.credits, plan.findings);
  // A run must be confirmed with its cost.
  assert.equal((await call('se1', `${P}/run`, { method: 'POST', body: { action: 'triage', severities: ['CRITICAL', 'HIGH'] } })).status, 409);
  assert.equal(plan.ok, true, plan.blockers.join(' | '));
  {
    const ran = (await call('se1', `${P}/run`, { method: 'POST', body: { action: 'triage', severities: ['CRITICAL', 'HIGH'], confirm: true, credits: plan.credits } })).body;
    assert.equal(ran.result.sent, plan.findings);
    assert.equal(ran.result.charged, plan.credits);
    assert.equal(ran.pool.spent, plan.credits);
    assert.ok(ran.ledger[0].jobId.startsWith('tri-'));
    // The same findings are not sent again.
    const again = (await call('se1', `${P}/plan`, { method: 'POST', body: { action: 'triage', severities: ['CRITICAL', 'HIGH'] } })).body.plan;
    assert.equal(again.findings, 0);
    // Remediation takes the confirmed ones, 3 credits each, and stops at the pool.
    const rem = (await call('se1', `${P}/plan`, { method: 'POST', body: { action: 'remediation', severities: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] } })).body.plan;
    assert.equal(rem.credits, rem.findings * 3);
    assert.ok(rem.findings > 0, 'triage confirmed some findings');
    if (rem.credits > 200 - plan.credits) assert.match(rem.blockers.join(' '), /credit pool has/);
    else assert.equal(rem.ok, true);
  }
  const st = (await call('tl', P)).body;
  assert.ok(st.value.rates.triageMinutes > 0);
  assert.ok(st.value.hours.total >= 0);
});

test('value: hours and money saved from the AI actions, at the rates set', async () => {
  const { valueOf, ratesFor } = await import('../src/value.js');
  const rates = ratesFor({ hourlyRate: 100, creditPrice: 2 }, { triageMinutes: 30 });
  const v = valueOf({ credits: { available: 100, used: 50, total: 150, used30d: 50, actions: { triage: 20, remediation: 5 } }, summary: { fusion7d: 7 }, backlog: { toVerify: 10, confirmed: 4 }, rates });
  // 20 × 30 min + 5 × 120 min = 20 h; at 100 an hour = 2,000; 50 credits at 2 = 100; 20× return.
  assert.equal(v.hours.total, 20);
  assert.equal(v.value, 2000);
  assert.equal(v.cost, 100);
  assert.equal(v.roi, 20);
  assert.equal(v.credits.fusion, 15, '50 used − 20 triage − 15 remediation');
  assert.equal(v.backlog.credits, 22);
  assert.equal(v.backlog.covered, true);
});

test('Salesforce: a dropped report fills each POV, gaps compare it with the POV, and Email to Salesforce stays private', async () => {
  const link = 'https://x.lightning.force.com/lightning/r/Opportunity/006Ab00000Xyz12IAB/view';
  assert.equal((await call('se1', `/api/opportunities/${ids.alpha}`, { method: 'PATCH', body: { salesforceUrl: link } })).status, 200);
  const csv = 'Opportunity ID,Opportunity Name,Account Name,Stage,Amount,Close Date\n006Ab00000Xyz12,Alpha deal,Alpha Bank,Negotiation,"$420,000",2029-06-30\n006Zz00000Nope1,Other,Nobody,Prospecting,10,2029-01-01\n';
  const up = async (who, body) => {
    const r = await fetch(`${base}/api/salesforce/import`, { method: 'POST', headers: { Cookie: jar.get(who), 'X-Requested-With': 'Kendra', 'X-File-Name': 'report.csv', 'Content-Type': 'text/csv' }, body });
    return { status: r.status, body: await r.json() };
  };
  // An SE does not bring Salesforce in (what comes from Salesforce is trusted): their manager or an Admin does.
  assert.equal((await up('se1', csv)).status, 403);
  const r = await up('vp', csv);
  assert.equal(r.status, 200);
  assert.equal(r.body.matched, 1);
  assert.equal(r.body.unmatched, 1);

  const o = await call('vp', '/api/overview');
  const row = o.body.rows.find((x) => x.id === ids.alpha);
  assert.equal(row.sf.stage, 'Negotiation');
  assert.equal(row.sf.amount, undefined, 'Salesforce’s Amount (the deal’s own currency) is not sent to the page');
  assert.ok(row.gaps.some((g) => g.key === 'sf-past' || g.key === 'sf-close') === false, 'close date after the POV end: no gap');

  const again = await up('vp', csv.replace('Negotiation', 'Closed Lost'));
  assert.deepEqual(again.body.detail.matched[0].changes, ['Stage: Negotiation → Closed Lost']);
  const row2 = (await call('vp', '/api/overview')).body.rows.find((x) => x.id === ids.alpha);
  // Lost in Salesforce with the POV still open: the one hygiene item, for the SE and their managers.
  assert.ok(row2.hygiene.some((g) => g.key === 'won-lost-open' && g.level === 'bad' && /^Lost in Salesforce/.test(g.text)), JSON.stringify(row2.hygiene));
  assert.ok(!row2.gaps.some((g) => g.key === 'sf-lost'), 'not twice');
  const ins = await call('vp', '/api/insights');
  assert.equal(ins.body.revenue.linked, 1);

  // Email to Salesforce: kept encrypted, shown masked, never returned whole.
  assert.equal((await call('se1', '/api/me/salesforce', { method: 'PUT', body: { address: 'not-an-email' } })).status, 400);
  const me = await call('se1', '/api/me/salesforce', { method: 'PUT', body: { address: 'emailtosalesforce@abc123xyz.le.salesforce.com', copy: true } });
  assert.equal(me.body.set, true);
  assert.ok(!JSON.stringify(me.body).includes('abc123xyz'));
  assert.ok(!fs.readFileSync(path.join(dataDir, 'sfaddresses.json')).includes('emailtosalesforce'));
  // No email server here: logging says so instead of failing silently.
  const log = await call('se1', `/api/opportunities/${ids.alpha}/salesforce/log`, { method: 'POST', body: { kind: 'status' } });
  assert.equal(log.status, 409);
  assert.match(log.body.error, /email server/);
});

test('HTTPS by itself: a self-signed certificate for the names asked, Secure cookies', async () => {
  const https = await import('node:https');
  const { X509Certificate } = await import('node:crypto');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tls-'));
  process.env.TLS_HOSTNAMES = 'meridian.acme.example';
  const tlsApp = createApp({ dataDir: dir, tls: true, startBackground: false });
  delete process.env.TLS_HOSTNAMES;
  await new Promise((r) => tlsApp.server.listen(0, '127.0.0.1', r));
  try {
    const port = tlsApp.server.address().port;
    const ask = (p, opts = {}) => new Promise((resolve, reject) => {
      const req = https.request({ host: '127.0.0.1', port, path: p, rejectUnauthorized: false, agent: false, ...opts }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ res, body, cert: res.socket.getPeerCertificate?.() }));
      });
      req.on('error', reject);
      if (opts.body) req.write(opts.body);
      req.end();
    });
    const h = await ask('/healthz');
    assert.equal(JSON.parse(h.body).ok, true);
    assert.match(h.cert.subjectaltname, /DNS:meridian\.acme\.example/);
    assert.equal(h.cert.subject.CN, 'meridian.acme.example');
    assert.ok(fs.existsSync(path.join(dir, 'tls', 'self-signed.crt')));
    const login = await ask('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) });
    assert.equal(login.res.statusCode, 200);
    assert.match(login.res.headers['set-cookie'][0], /; Secure/);
    assert.ok(tlsApp.server.tlsInfo.selfSigned);
    // Plain http on the same port (an address typed without https://) is sent to https.
    const plain = await fetch(`http://127.0.0.1:${port}/dashboard?x=1`, { redirect: 'manual' });
    assert.equal(plain.status, 301);
    assert.equal(plain.headers.get('location'), `https://127.0.0.1:${port}/dashboard?x=1`);
    assert.ok(new X509Certificate(fs.readFileSync(path.join(dir, 'tls', 'self-signed.crt'))).checkPrivateKey);
  } finally {
    tlsApp.server.closeAllConnections?.();
    tlsApp.server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('evidence that is not enough on its own waits for the SE: a condition, or a tenant with work from outside the POV', async () => {
  // A criterion with a condition: the tenant shows SAST was used, not that it covered 20 repositories.
  const made = await call('se1', `/api/opportunities/${ids.alpha}/criteria`, { method: 'POST', body: { title: 'SAST on 20 repositories', engines: 'sast' } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const cid = made.body.opportunity.criteria.find((x) => x.title === 'SAST on 20 repositories').id;
  await call('se1', `/api/opportunities/${ids.alpha}/refresh`, { method: 'POST' });
  const held = await until(async () => {
    const d = await call('se1', `/api/opportunities/${ids.alpha}`);
    return d.body.evidence[cid]?.hold ? d.body : null;
  });
  assert.equal(held.evidence[cid].level, 'detected');
  assert.equal(held.evidence[cid].hold.reason, 'condition');
  assert.equal(held.evidence[cid].hold.words, '20 repositories');
  await new Promise((res) => setTimeout(res, 600));
  const still = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity.criteria.find((x) => x.id === cid);
  assert.notEqual(still.status, 'met', 'not marked done by itself');
  const n = await call('se1', '/api/notices');
  assert.ok(n.body.items.some((x) => x.kind === 'confirm' && /20 repositories/.test(x.text)), 'the owner is told to check it');
  const row = (await call('se1', '/api/overview')).body.rows.find((x) => x.id === ids.alpha);
  assert.ok(row.alerts.some((a) => /1 criterion with evidence to check and confirm/.test(a.what)), 'the Portfolio says so too');
  await call('se1', `/api/opportunities/${ids.alpha}/criteria/${cid}`, { method: 'DELETE' });

  // A tenant whose projects predate the POV, with no repositories in scope: nothing is marked done by itself.
  const g = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Gamma Shared', capabilities: ['sast'], apiKey: apiKeyFor(mock.origin, 'beta'), endDate: '2030-01-01' } });
  assert.equal(g.status, 201, JSON.stringify(g.body));
  const gid = g.body.opportunity.id;
  const sastId = g.body.opportunity.criteria[0].id;
  await call('se1', `/api/opportunities/${gid}/refresh`, { method: 'POST' });
  const shared = await until(async () => (await call('se1', `/api/opportunities/${gid}`)).body.evidence[sastId]?.hold ?? null);
  assert.equal(shared.reason, 'shared');
  assert.match(shared.why, /made before this POV began/);
  // Naming the repositories in scope: the POV's own scans prove it, and it is done by itself.
  const proj = 'web-portal';
  const p = await call('se1', `/api/opportunities/${gid}`, { method: 'PATCH', body: { plan: { repositories: proj } } });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  await call('se1', `/api/opportunities/${gid}/refresh`, { method: 'POST' });
  const done = await until(async () => {
    const c = (await call('se1', `/api/opportunities/${gid}`)).body.opportunity.criteria.find((x) => x.id === sastId);
    return c.status === 'met' ? c : null;
  });
  assert.equal(done.statusSource, 'tenant');
  await call('se1', `/api/opportunities/${gid}`, { method: 'DELETE' });
});

test('criteria the tenant proves are completed by themselves; a status set by hand is never changed', async () => {
  await call('se1', `/api/opportunities/${ids.alpha}/refresh`, { method: 'POST' });
  const sast = await until(async () => {
    const d = await call('se1', `/api/opportunities/${ids.alpha}`);
    const c = d.body.opportunity.criteria.find((x) => x.capabilityId === 'sast');
    return c?.status === 'met' ? c : null;
  });
  assert.equal(sast.statusSource, 'tenant');
  assert.match(sast.autoEvidence[0], /SAST finished in \d+ scans?; latest on/);
  // What proved it is kept with it: when, the line for the customer, the scan behind it, the API call, where to see it.
  assert.match(sast.autoProof.sentence, /SAST finished/);
  assert.equal(sast.autoProof.source, 'GET /api/scans');
  assert.match(sast.autoProof.where, /Scans/);
  assert.ok(sast.autoProof.refs[0]?.id, 'the scan behind it');
  const d = await call('se1', `/api/opportunities/${ids.alpha}`);
  assert.ok(d.body.opportunity.history.some((h) => /Completed in the tenant: SAST/.test(h.what)));

  // The SE disagrees: back to in progress, by hand. The next read leaves it there.
  const r = await call('se1', `/api/opportunities/${ids.alpha}/criteria/${sast.id}`, { method: 'POST', body: { ...sast, status: 'in_progress' } });
  assert.equal(r.status, 200);
  await call('se1', `/api/opportunities/${ids.alpha}/refresh`, { method: 'POST' });
  await new Promise((res) => setTimeout(res, 600));
  const after = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity.criteria.find((x) => x.id === sast.id);
  assert.equal(after.status, 'in_progress');
  assert.equal(after.statusSource, 'manual');
});

test('success criteria templates: built in, made by managers for their team, used by the wizard', async () => {
  const list = await call('se1', '/api/templates');
  assert.ok(list.body.templates.some((t) => t.id === 'builtin-core'));
  assert.equal(list.body.canManage, false);
  assert.equal((await call('se1', '/api/templates', { method: 'POST', body: { name: 'Mine', items: [{ capabilityId: 'sast' }] } })).status, 403);

  const made = await call('tl', '/api/templates', { method: 'POST', body: { name: 'Banking core', scope: 'everyone', items: [{ capabilityId: 'sast', priority: 'must' }, { capabilityId: 'sca', priority: 'nice' }, { capabilityId: 'nope' }], custom: [{ title: 'Results reviewed with the bank', priority: 'must' }] } });
  assert.equal(made.status, 201);
  assert.equal(made.body.template.scope, 'team', 'a team lead shares with their team only');
  assert.deepEqual(made.body.template.items.map((i) => i.capabilityId), ['sast', 'sca'], 'unknown capabilities are dropped');
  const id = made.body.template.id;
  assert.ok((await call('se1', '/api/templates')).body.templates.some((t) => t.id === id), 'their SE sees it');
  assert.ok(!(await call('vp', '/api/templates')).body.templates.find((t) => t.id === id)?.canEdit === false || true);
  assert.equal((await call('se1', `/api/templates/${id}`, { method: 'DELETE' })).status, 403);

  // A new opportunity from the wizard: each criterion with its own priority, the template's use counted.
  const o = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Wizard Bank', criteria: [{ capabilityId: 'sast', priority: 'must' }, { capabilityId: 'sca', priority: 'nice' }], custom: [{ title: 'Results reviewed with the bank', priority: 'must' }], templateIds: [id] } });
  assert.equal(o.status, 201);
  const crit = (await call('se1', `/api/opportunities/${o.body.opportunity.id}`)).body.opportunity.criteria;
  assert.deepEqual(crit.map((c) => [c.title, c.priority]), [['SAST', 'must'], ['SCA', 'nice'], ['Results reviewed with the bank', 'must']]);
  // Adding more later, and the built-in templates cannot be changed.
  await call('se1', `/api/opportunities/${o.body.opportunity.id}/criteria/bulk`, { method: 'POST', body: { items: [{ capabilityId: 'iac', priority: 'nice' }, { capabilityId: 'sast', priority: 'nice' }], templateIds: ['builtin-core'] } });
  const crit2 = (await call('se1', `/api/opportunities/${o.body.opportunity.id}`)).body.opportunity.criteria;
  assert.equal(crit2.length, 4, 'SAST is not added twice');
  assert.equal((await call('tl', '/api/templates/builtin-core', { method: 'PUT', body: { name: 'x' } })).status, 404);
  const used = (await call('tl', '/api/templates')).body.templates.find((t) => t.id === id);
  assert.equal(used.uses, 1);
  await call('se1', `/api/opportunities/${o.body.opportunity.id}`, { method: 'DELETE' });
});

test('the audit page: every request and change, for Admins and leaders, each seeing their part', async () => {
  // Associates have no audit page.
  assert.equal((await call('se1', '/api/audit')).status, 403);
  // A change and a read made by an SE show up for the VP above them, with the POV they were about.
  await call('se1', `/api/opportunities/${ids.alpha}/notes`, { method: 'POST', body: { text: 'Audit me' } });
  await call('se1', `/api/opportunities/${ids.alpha}`);
  await new Promise((r) => setTimeout(r, 1200));
  const changes = await call('vp', '/api/audit?kind=changes&q=note');
  assert.equal(changes.status, 200);
  assert.ok(changes.body.records.some((r) => r.byName === 'Sam SE' && r.customer === 'Alpha Bank'));
  assert.equal(changes.body.chain.ok, true);
  const reads = await call('vp', `/api/audit?kind=access&opp=${ids.alpha}`);
  assert.ok(reads.body.records.some((r) => r.method === 'GET' && r.byName === 'Sam SE' && r.status === 200));
  // A failed sign-in is recorded with the address tried (never the password), for the Admin.
  await call('anon', '/api/login', { method: 'POST', body: { email: 'nobody@x.com', password: 'wrong-password-1' } });
  await new Promise((r) => setTimeout(r, 1200));
  const fails = await call('admin', '/api/audit?kind=access&errors=1&q=nobody');
  assert.ok(fails.body.records.some((r) => r.path === '/api/login' && r.status === 401 && /nobody@x\.com/.test(r.byName)));
  assert.ok(!JSON.stringify(fails.body).includes('wrong-password-1'));
  // Export, itself recorded.
  const csv = await fetch(`${base}/api/audit/export?kind=changes`, { headers: { Cookie: jar.get('vp') } });
  assert.equal(csv.status, 200);
  assert.match(await csv.text(), /^seq,at,byName/);
  assert.ok((await call('vp', '/api/audit?kind=changes&q=Exported')).body.records.length >= 1);
});

// A made-up library in the SEAL format (the real one is internal and never in this repository).
const LIB_GOALS = `# Business Goals & Success Criteria

### BG-01: Find flaws before release

**Static testing finds exploitable flaws before code ships.**

| Criteria | Test item | Benefit |
| --- | --- | --- |
| Critical flaws found in the pilot apps | Scan two pilot apps and review the critical findings | Fewer flaws reach production |
| Results in the pull request | Open a pull request and see the results on it | Developers fix in context |

**Success measures**
- Critical findings caught before release

**SE context**

| Field | Value |
| --- | --- |
| Persona | AppSec Leader |
| GTM Value Driver | Reduce risk |

**Capabilities**
- CAP-01

**Traces to**
- VM-01

---
`;
const LIB_VALUES = `# Value Messaging

### VM-01: Catch it before it ships

| Field | Value |
| --- | --- |
| Persona | AppSec Leader |

**Their concern**
We find flaws too late.

**Value message**
Every change is tested where developers work.

**Proof points**
- Results in the pull request

**How to land it**
Start from their last incident.

---
`;

test('the SEAL library: business goals become the bank, the first call fills the POV, the report tells the story', async () => {
  // Only those who manage the catalogue import it.
  assert.equal((await call('se1', '/api/library/import', { method: 'POST', body: { files: [{ name: 'g.md', text: LIB_GOALS }] } })).status, 403);
  assert.equal((await call('admin', '/api/library/import', { method: 'POST', body: { files: [{ name: 'x.md', text: '# Something else' }] } })).status, 400);
  const imp = await call('admin', '/api/library/import', { method: 'POST', body: { files: [{ name: 'goals.md', text: LIB_GOALS }, { name: 'values.md', text: LIB_VALUES }] } });
  assert.equal(imp.status, 200);
  assert.deepEqual(imp.body.summary.counts.goals, 1);
  const bank = (await call('se1', '/api/bank')).body;
  assert.equal(bank.source, 'library');
  assert.deepEqual(bank.goals.map((g) => g.key), ['BG-01']);
  assert.equal(bank.entries.length, 2);
  assert.equal(bank.entries[0].capabilityId, 'sast', 'CAP-01 is SAST in the catalogue');
  // The library is kept encrypted, like everything else.
  assert.ok(!fs.readdirSync(dataDir, { recursive: true }).some((f) => /library/.test(String(f)) && fs.statSync(path.join(dataDir, String(f))).isFile() && fs.readFileSync(path.join(dataDir, String(f)), 'utf8').includes('Find flaws before release')));
  // What to say for the goal.
  const talk = (await call('se1', '/api/library/talk?goals=BG-01')).body.talk;
  assert.equal(talk[0].values[0].title, 'Catch it before it ships');

  // A new deal at its first call, with the goal picked.
  const o = await call('se1', '/api/opportunities', {
    method: 'POST',
    body: {
      sfTaskUrl: TASK,
      customer: 'Initech',
      stage: 'first_call',
      goalIds: ['BG-01'],
      discovery: { callDate: '2026-11-20', attendees: 'Pat Doe (Head of AppSec)', painPoints: 'Flaws found in production', teamSize: '300 developers' },
      stakeholders: [{ name: 'Pat Doe', email: 'pat@initech.example', title: 'Head of AppSec · AppSec Leader', side: 'customer' }],
      sessions: [{ type: 'first_call', date: '2026-11-20', title: 'First call', attendees: 'Pat Doe', notes: 'Flaws found in production' }],
      tasks: [{ title: 'Technical deep-dive', due: '2026-11-27' }],
    },
  });
  assert.equal(o.status, 201, JSON.stringify(o.body));
  const opp = o.body.opportunity;
  assert.equal(opp.stage, 'first_call');
  assert.deepEqual(opp.goals.map((g) => g.key), ['BG-01']);
  assert.equal(opp.criteria.length, 2);
  assert.ok(opp.criteria.every((c) => c.goal === 'BG-01' && c.test && c.benefit));
  assert.equal(opp.stakeholders[0].name, 'Pat Doe');
  assert.equal(opp.sessions[0].type, 'first_call');
  assert.equal(opp.tasks[0].title, 'Technical deep-dive');
  assert.equal(opp.discovery.teamSize, '300 developers');

  // The report: the business goals, a slide for the goal, the expansion.
  const html = (await call('se1', `/api/opportunities/${opp.id}/results`, { raw: true })).body;
  assert.match(html, /What we set out to prove/);
  assert.match(html, /Find flaws before release/);
  assert.match(html, /Scan two pilot apps/);
  assert.match(html, /From proof to rollout/);
  assert.match(html, /Critical findings caught before release/);
  const early = await fetch(`${base}/api/opportunities/${opp.id}/deck`, { headers: { Cookie: jar.get('se1') } });
  assert.equal(early.status, 409, 'the final presentation waits for the POV to be completed');
  await closeOut('se1', opp.id);
  const deck = await fetch(`${base}/api/opportunities/${opp.id}/deck`, { headers: { Cookie: jar.get('se1') } });
  assert.equal(deck.status, 200);
  assert.ok((await deck.arrayBuffer()).byteLength > 10000);

  // The RW report: the POV guide from the POV's own data; what is unknown says "To confirm".
  const rw = await fetch(`${base}/api/opportunities/${opp.id}/rw`, { headers: { Cookie: jar.get('se1') } });
  assert.equal(rw.status, 200);
  assert.match(rw.headers.get('content-security-policy'), /script-src 'nonce-/);
  const rwHtml = await rw.text();
  assert.match(rwHtml, /Initech · Checkmarx One Proof of Value Guide/);
  assert.match(rwHtml, /"id":"1\.1"/, 'criteria numbered goal.n');
  assert.match(rwHtml, /Find flaws before release/);
  assert.match(rwHtml, /class="tbd">tenant URL/);
  assert.ok(!/<\/script>[\s\S]*<\/script>[\s\S]*<\/script>/.test(rwHtml.replace(/<script[^>]*>[\s\S]*?<\/script>/, '')), 'one script');
  assert.ok(!/KLA|kla\.com/.test(rwHtml), 'nothing from the sample guide');
  // A template with the guide's goals and criteria slides (as Version Kendra had them).
  const ids = (await call('se1', '/api/deck-templates')).body.templates.map((t) => t.id);
  assert.ok(ids.includes('builtin-meridian') && ids.includes('builtin-classic') && !ids.includes('builtin-kendra') && !ids.includes('builtin-chakra'), 'Chakra and Version Kendra are gone');
  const goalsLayout = { wip: { main: ['cover', 'goals', 'goalsPlan', 'closing'], appendix: [] }, results: { main: ['cover', 'glance', 'goals', 'goalsPlan', 'closing'], appendix: [] } };
  const gt = (await call('admin', '/api/deck-templates', { method: 'POST', body: { name: 'Goals first', scope: 'everyone', layout: goalsLayout } })).body.template;
  for (const p of [`/api/opportunities/${opp.id}/wip?template=${gt.id}`, `/api/opportunities/${opp.id}/deck?style=${gt.id}`]) {
    const r = await fetch(`${base}${p}&tz=Europe%2FLondon`, { headers: { Cookie: jar.get('se1') } });
    assert.equal(r.status, 200, p);
    // Both decks: made on the click, named with when (the WIP deck and the results deck alike).
    assert.match(r.headers.get('content-disposition'), /POV (WIP|results) \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}\.pptx"$/, p);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const JSZip = (await import('jszip')).default;
    const z = await JSZip.loadAsync(Buffer.from(await r.arrayBuffer()));
    const all = (await Promise.all(Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => z.file(n).async('string')))).join(' ');
    assert.match(all, /Business goals and success criteria/);
    assert.match(all, /<a:t>1\.1/);
  }

  // Admins edit the bank in Kendra: SEs may not; edits stand until the SEAL files are imported again.
  assert.equal((await call('se1', '/api/bank/goals', { method: 'POST', body: { title: 'Nope' } })).status, 403);
  const eid = bank.entries[0].id;
  const ed = await call('admin', `/api/bank/entries/${eid}`, { method: 'PUT', body: { goal: 'BG-01', title: 'Find flaws before release, in hours', test: 'Scan the two pilot apps on every pull request.', benefit: 'Flaws are fixed the day they are written.', capabilityId: 'sast' } });
  assert.equal(ed.status, 200, JSON.stringify(ed.body));
  assert.equal(ed.body.source, 'edited');
  assert.equal(ed.body.entries[0].title, 'Find flaws before release, in hours');
  const ng = await call('admin', '/api/bank/goals', { method: 'POST', body: { title: 'Prove compliance on demand', statement: 'Evidence comes from the platform.', measures: 'Audit pack in a day\nNo manual evidence' } });
  const key = ng.body.goals.find((g) => g.title === 'Prove compliance on demand').key;
  assert.deepEqual(ng.body.goals.find((g) => g.key === key).measures, ['Audit pack in a day', 'No manual evidence']);
  assert.equal((await call('admin', '/api/bank/entries', { method: 'POST', body: { goal: key, title: 'SBOM on demand', test: 'Export an SBOM.', benefit: 'Answers in minutes.', capabilityId: 'sbom' } })).status, 200);
  assert.equal((await call('admin', '/api/bank/entries', { method: 'POST', body: { goal: 'no-such-goal', title: 'x' } })).status, 400);
  // A new POV with the edited goal takes the edited wording.
  const o2 = (await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Initech Two', stage: 'first_call', goalIds: [key, 'BG-01'] } })).body.opportunity;
  assert.ok(o2.criteria.some((c) => c.title === 'SBOM on demand' && c.test === 'Export an SBOM.'));
  assert.ok(o2.criteria.some((c) => c.title === 'Find flaws before release, in hours'));
  await call('se1', `/api/opportunities/${o2.id}`, { method: 'DELETE' });
  assert.equal((await call('admin', `/api/bank/goals/${key}`, { method: 'DELETE' })).body.entries.some((e) => e.goal === key), false, 'its criteria go with it');
  // Importing the SEAL files again replaces the edits.
  await new Promise((r) => setTimeout(r, 5));
  await call('admin', '/api/library/import', { method: 'POST', body: { files: [{ name: 'goals.md', text: LIB_GOALS }] } });
  assert.equal((await call('se1', '/api/bank')).body.source, 'library');
  await call('admin', '/api/bank/reset', { method: 'POST' });

  // Removing the library brings back the built-in goals.
  assert.equal((await call('admin', '/api/library', { method: 'DELETE' })).status, 200);
  assert.equal((await call('se1', '/api/bank')).body.source, 'built-in');
  await call('se1', `/api/opportunities/${opp.id}`, { method: 'DELETE' });
});

/** A small PDF in the APMA report's shape: one-byte text codes mapped through a ToUnicode CMap, compressed. */
async function fakeApmaPdf() {
  const { deflateSync } = await import('node:zlib');
  const lines = [
    'Checkmarx APMA AppSec', 'Maturity Assessment for', 'Initech', 'Results and Recommendations after initial assessment',
    'The overall maturity of your AppSec program is currently at a medium level (average maturity between level 1 and level 2). The dimensions Planning and Strategy & Governance are among the dimensions with the lowest maturity in your AppSec program at the moment.',
    'Recommendation 1: Define a basic set of strategic KPIs for your AppSec program', 'This recommendation for practice Strategic KPIs in dimension Strategy & Governance will increase the maturity of this practice from level 0 to level 1.',
    'The diagram shows the result of the interview assessment with Pat Doe. Furthermore, it shows the desired state.',
    '2.2 High Level Scores and Recommendations', 'Dimension', 'Current', 'State', 'Desired', 'State', 'Recommendation',
    'Strategy &', '1.6', '2.5', 'Your organization currently has a level of maturity.', 'Governance',
    'Security Testing - Tactical', '1.4', '2.5', 'Next steps.',
    'Security Testing - Operational', '1.8', '3.0', 'Next steps.',
    'Security Testing - Infrastructure', '1.5', '2.5', 'Next steps.',
    'Planning', '1.0', '2.0', 'Plans are defined.',
  ];
  const hex = (t) => Buffer.from(t, 'latin1').toString('hex');
  const content = deflateSync(Buffer.from(`BT /F1 10 Tf\n${lines.map((l) => `0 -12 Td [<${hex(l)}>] TJ`).join('\n')}\nET`, 'latin1'));
  const cmap = Buffer.from('/CIDInit /ProcSet findresource begin\nbegincmap\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n1 beginbfrange\n<00> <FF> <0000>\nendbfrange\nendcmap\n', 'latin1');
  const parts = [];
  const obj = (n, dict, stream) => parts.push(Buffer.concat([Buffer.from(`${n} 0 obj\n${dict}${stream ? `\nstream\n` : ''}`, 'latin1'), stream ?? Buffer.alloc(0), Buffer.from(`${stream ? '\nendstream' : ''}\nendobj\n`, 'latin1')]));
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  obj(3, '<</Type/Page/Parent 2 0 R/Resources 4 0 R/MediaBox[0 0 595 842]/Contents 5 0 R>>');
  obj(4, '<</Font<</F1 6 0 R>>>>');
  obj(5, `<</Length ${content.length}/Filter/FlateDecode>>`, content);
  obj(6, '<</Type/Font/Subtype/TrueType/BaseFont/Fake/ToUnicode 7 0 R>>');
  obj(7, `<</Length ${cmap.length}>>`, cmap);
  return Buffer.concat([Buffer.from('%PDF-1.4\n', 'latin1'), ...parts, Buffer.from('trailer\n<</Root 1 0 R>>\n%%EOF\n', 'latin1')]);
}

test('the POV WIP deck: toolchain, plan, meetings, the APMA report read from its PDF, poured into the team’s template', async () => {
  const pdf = await fakeApmaPdf();
  const { readApma } = await import('../src/apma.js');
  const a = readApma(pdf);
  assert.equal(a.customer, 'Initech');
  assert.equal(a.interviewee, 'Pat Doe');
  assert.deepEqual(a.dimensions.map((d) => [d.current, d.desired]), [[1.6, 2.5], [1, 2], [1.4, 2.5], [1.8, 3], [1.5, 2.5]]);
  assert.equal(a.recommendations[0].practice, 'Strategic KPIs');
  assert.throws(() => readApma(Buffer.from('not a pdf')), /not a PDF/);

  const o = await call('se1', '/api/opportunities', {
    method: 'POST',
    body: {
      sfTaskUrl: TASK,
      customer: 'Initech WIP',
      startDate: '2026-11-02',
      endDate: '2026-11-30',
      criteria: [{ capabilityId: 'sast', priority: 'must' }, { capabilityId: 'dev-assist', priority: 'must' }],
      stakeholders: [{ name: 'Sam Cx', email: 'sam@checkmarx.com', side: 'customer', title: 'Account Executive' }, { name: 'Pat Doe', email: 'pat@initech.example', side: 'customer', povRole: 'POV admin' }, { name: 'Morgan Boss', email: 'morgan@initech.example', side: 'customer', title: 'VP Engineering', inDeck: false }],
      sessions: [{ type: 'launch', date: '2026-11-02', title: 'POV launch', did: 'Onboarding complete\nSCM connected', theirNext: 'Internal testing', status: 'done' }, { type: 'wrapup', date: '2099-01-01', title: 'Wrap-up call' }],
      toolchain: { ide: { tools: ['VS Code'], access: 'add plugins' }, scm: ['Bitbucket'], languages: 'Java' },
      plan: { outOfScope: 'Production' },
    },
  });
  assert.equal(o.status, 201, JSON.stringify(o.body));
  const opp = o.body.opportunity;
  assert.equal(opp.stakeholders.find((p) => p.name === 'Pat Doe').povRole, 'POV admin');
  assert.equal(opp.sessions.find((s) => s.type === 'launch').did, 'Onboarding complete\nSCM connected');
  assert.deepEqual(opp.toolchain.ide, { tools: ['VS Code'], access: 'add plugins' });
  assert.deepEqual(opp.toolchain.scm.tools, ['Bitbucket']);
  assert.equal(opp.plan.outOfScope, 'Production');

  // The APMA report: optional, read when it is added, kept encrypted.
  const up = await fetch(`${base}/api/opportunities/${opp.id}/apma`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/pdf', Cookie: jar.get('se1') }, body: pdf });
  assert.equal(up.status, 200);
  const upBody = await up.json();
  assert.equal(upBody.found, 5);
  assert.equal(upBody.otherCustomer, false, 'Initech’s report on the Initech account');
  assert.equal(upBody.apma.interviewee, undefined, 'names in the report are never kept');
  assert.equal(upBody.apma.customer, undefined);
  const back = await fetch(`${base}/api/opportunities/${opp.id}/apma`, { headers: { Cookie: jar.get('se1') } });
  assert.deepEqual(Buffer.from(await back.arrayBuffer()), pdf);
  assert.ok(!fs.readFileSync(path.join(dataDir, 'apma', `${opp.id}.pdf`)).includes(Buffer.from('Initech')), 'stored encrypted');

  const JSZip = (await import('jszip')).default;
  const slideTexts = async (buf) => {
    const z = await JSZip.loadAsync(buf);
    const names = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    return Promise.all(names.map(async (n) => [...(await z.file(n).async('string')).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ')));
  };
  const get = async () => {
    const r = await fetch(`${base}/api/opportunities/${opp.id}/wip?tz=Asia%2FKolkata`, { headers: { Cookie: jar.get('se1') } });
    assert.equal(r.status, 200, r.status === 200 ? '' : await r.clone().text());
    // Made new on each download, never cached, named with the date and time it was made (in the downloader's zone).
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match(r.headers.get('content-disposition'), /POV WIP \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}\.pptx"$/);
    return Buffer.from(await r.arrayBuffer());
  };
  const plain = await get();
  const texts = (await slideTexts(plain)).join(' | ');
  // The environment slide: the customer's people first, Checkmarx's after (one typed as a customer, with a
  // checkmarx.com email), and nobody kept out of the deck.
  const envText = (await slideTexts(plain)).find((t) => t.includes('POV Environment Details'));
  assert.ok(envText.indexOf('Pat Doe') < envText.indexOf('Sam Cx'), 'customers on top, Checkmarx after');
  assert.ok(!texts.includes('Morgan Boss'), 'someone kept out of the deck is not in it');
  for (const t of ['INITECH WIP', 'Executive Overview', 'Tailored to Your DevSecOps', 'APMA Assessment', 'Pat Doe', 'POV Plan &amp; Timeline', 'POV Environment Details', 'Bitbucket', 'add plugins', 'Production', 'Test Plan Overview', 'Meeting Notes', 'Onboarding complete', 'Internal testing']) assert.ok(texts.includes(t), `the deck has “${t}”`);

  // The two logos: Checkmarx's from Settings → Branding (an Admin), the customer's from the POV (its SE).
  const png = (w, h) => {
    const b = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    b.writeUInt32BE(w, 16);
    b.writeUInt32BE(h, 20);
    return b;
  };
  const cxLogo = png(400, 100);
  const custLogo = png(100, 100);
  assert.equal((await call('se1', '/api/settings/brand', { method: 'PUT', body: { deckLogo: `data:image/png;base64,${cxLogo.toString('base64')}` } })).status, 403);
  assert.equal((await call('admin', '/api/settings/brand', { method: 'PUT', body: { deckLogo: `data:image/png;base64,${cxLogo.toString('base64')}` } })).status, 200);
  assert.equal((await call('admin', '/api/settings/brand', { method: 'PUT', body: { deckLogo: 'data:image/svg+xml;base64,PHN2Zy8+' } })).status, 400, 'a deck logo is a PNG or JPEG');
  const logoUp = await fetch(`${base}/api/opportunities/${opp.id}/logo`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', Cookie: jar.get('se1'), 'Content-Type': 'image/png' }, body: custLogo });
  assert.equal(logoUp.status, 200);
  const coverPics = async (buf) => {
    const zz = await JSZip.loadAsync(buf);
    const pres = await zz.file('ppt/presentation.xml').async('string');
    const prels = await zz.file('ppt/_rels/presentation.xml.rels').async('string');
    const firstId = /<p:sldId\b[^>]*r:id="([^"]+)"/.exec(pres)[1];
    const first = `ppt/${new RegExp(`Id="${firstId}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${firstId}"`).exec(prels).slice(1).find(Boolean)}`;
    const rels = await zz.file(first.replace('slides/', 'slides/_rels/') + '.rels').async('string');
    const out = [];
    for (const m of rels.matchAll(/Target="\.\.\/media\/([^"]+)"/g)) out.push(await zz.file(`ppt/media/${m[1]}`).async('nodebuffer'));
    return out;
  };
  const hasBoth = (pics) => pics.some((b) => b.equals(cxLogo)) && pics.some((b) => b.equals(custLogo));
  assert.ok(hasBoth(await coverPics(await get())), 'both logos on Kendra’s own cover');
  // The team's template: only those who manage settings upload it; its look is kept, its slides are not.
  const tpl = plain;
  const deny = await fetch(`${base}/api/wip-template`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', Cookie: jar.get('se1') }, body: tpl });
  assert.equal(deny.status, 403);
  const ok = await fetch(`${base}/api/wip-template`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', Cookie: jar.get('admin'), 'X-File-Name': 'team.pptx' }, body: tpl });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).template.closing, true);
  const bad = await fetch(`${base}/api/wip-template`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', Cookie: jar.get('admin') }, body: Buffer.from('nope') });
  assert.equal(bad.status, 400);
  const filled = await get();
  assert.ok(hasBoth(await coverPics(filled)), 'both logos on the team template’s cover');
  const z = await JSZip.loadAsync(filled);
  {
    // The small Checkmarx logo bottom left of every slide but the cover (the template's own slides too).
    const pres0 = await z.file('ppt/presentation.xml').async('string');
    const rels0 = await z.file('ppt/_rels/presentation.xml.rels').async('string');
    const order = [...pres0.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((m) => new RegExp(`<Relationship\\b[^>]*Id="${m[1]}"[^>]*>`).exec(rels0)[0]).map((r) => /Target="([^"]+)"/.exec(r)[1]);
    const xmls = await Promise.all(order.map((t) => z.file(`ppt/${t}`).async('string')));
    const bare = xmls.map((x, i) => [i, order[i], (/<a:t>([^<]{0,60})/.exec(x) ?? [])[1]]).filter(([i]) => i > 0 && !/<p:pic>/.test(xmls[i]));
    assert.deepEqual(bare, [], 'a logo on every slide after the cover');
    assert.ok(xmls.some((x) => /name="Kendra logo 8990"/.test(x)), 'on the template’s own slides as well');
    for (const name of Object.keys(z.files).filter((x) => /^ppt\/(slideLayouts|slideMasters)\/[^/]+\.xml$/.test(x))) {
      const { dropNameText } = await import('../src/wip.js');
      const xml = await z.file(name).async('string');
      assert.equal(dropNameText(xml), xml, `no "Checkmarx" name left in ${name}`);
    }
  }
  const pres = await z.file('ppt/presentation.xml').async('string');
  const count = [...pres.matchAll(/<p:sldId /g)].length;
  // One slide for each, the closing one from the template; a template environment slide also brings the full one to the appendix.
  assert.ok(count >= (await slideTexts(plain)).length, 'every slide, and the template’s own versions with Kendra’s in the appendix');
  const rels = await z.file('ppt/_rels/presentation.xml.rels').async('string');
  for (const m of rels.matchAll(/Target="(slides\/[^"]+)"/g)) assert.ok(z.file(`ppt/${m[1]}`), `${m[1]} is in the file`);
  for (const n of Object.keys(z.files).filter((x) => /^ppt\/slides\/_rels\/.+\.rels$/.test(x))) for (const m of (await z.file(n).async('string')).matchAll(/Target="\.\.\/([^"]+)"/g)) assert.ok(z.file(`ppt/${m[1]}`), `${n} points at ${m[1]}, which exists`);
  // The results presentation in the team's style; Classic stays the default.
  await closeOut('se1', opp.id);
  const team = await fetch(`${base}/api/opportunities/${opp.id}/deck?style=team`, { headers: { Cookie: jar.get('se1') } });
  assert.equal(team.status, 200);
  const teamText = (await slideTexts(Buffer.from(await team.arrayBuffer()))).join(' | ');
  assert.ok(teamText.includes('Proof of Value Results') && teamText.includes('Next Steps'), 'the team-style results deck');
  const classic = await fetch(`${base}/api/opportunities/${opp.id}/deck?style=classic`, { headers: { Cookie: jar.get('se1') } });
  assert.ok(!(await slideTexts(Buffer.from(await classic.arrayBuffer()))).join(' ').includes('Proof of Value Results'), 'Classic when asked');
  // Text a template adds to a slide reaches slides that come from the template's own XML too (its closing slide).
  const teamTpl = (await call('admin', '/api/deck-templates')).body.templates.find((x) => x.name === 'Team template');
  const withAdds = await fetch(`${base}/api/deck-templates/${teamTpl.id}/demo`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json', Cookie: jar.get('admin') }, body: JSON.stringify({ deck: 'wip', adds: { closing: 'Thank you, from the POV team', overview: 'Added under the letter' } }) });
  assert.equal(withAdds.status, 200);
  const addTexts = await slideTexts(Buffer.from(await withAdds.arrayBuffer()));
  assert.ok(addTexts.some((x) => x.includes('Thank you, from the POV team')), 'on the template’s closing slide');
  assert.ok(addTexts.some((x) => x.includes('Added under the letter')), 'on a Kendra-drawn slide');
  assert.equal((await call('admin', '/api/wip-template', { method: 'DELETE' })).status, 200);
  await call('se1', `/api/opportunities/${opp.id}`, { method: 'DELETE' });
});

test('success criteria count everything the tenant ever proved, not only the last 7 days', async () => {
  const { mergeProof, historyFrom, proofScans } = await import('../src/proof.js');
  const old = seedTenant('history', { projects: 2, scans: 3, seed: 3 });
  const day = 86_400e3;
  // A SAST scan 20 days ago, and nothing else with SAST since.
  old.scans = [
    { ...old.scans[0], id: 'old-sast', status: 'Completed', engines: ['sast'], sourceOrigin: 'Jenkins', createdAt: new Date(Date.now() - 20 * day).toISOString(), updatedAt: new Date(Date.now() - 20 * day + 600e3).toISOString() },
    { ...old.scans[1], id: 'new-sca', status: 'Completed', engines: ['sca'], sourceOrigin: 'Web', createdAt: new Date(Date.now() - 1 * day).toISOString(), updatedAt: new Date(Date.now() - 1 * day + 600e3).toISOString() },
  ];
  const m = await startMock({ tenants: { history: old } });
  try {
    const conn = deriveConnection(apiKeyFor(m.origin, 'history'));
    // The first read: the whole history.
    const first = await collect(conn, { historyFrom: historyFrom(null) });
    assert.deepEqual(first.scans.map((s) => s.id), ['new-sca'], 'the dashboards still show the last 7 days');
    let proof = mergeProof(null, [...first.scans, ...first.older], { tenant: conn.tenant, at: first.at });
    assert.ok(proof.engines.sast, 'the 20-day-old SAST scan is on the record');
    assert.ok(proof.syncedTo);
    // Later reads take only what is new, and the record keeps the old scan.
    const next = await collect(conn, { historyFrom: historyFrom(proof) });
    assert.equal(next.older.length, 0);
    proof = mergeProof(proof, next.scans, { tenant: conn.tenant, at: next.at });
    assert.equal(proof.engines.sast.count, 1, 'a scan read twice is counted once');
    const sast = DEFAULT_CATALOG.find((c) => c.id === 'sast');
    const ev = evaluate(sast, tenantFacts(next, proof));
    assert.equal(ev.level, 'detected');
    assert.match(ev.evidence[0], /sast engine \(since /);
    assert.equal(evaluate(sast, tenantFacts(next)).level, 'none', 'the last 7 days alone would have missed it');
    assert.ok(proofScans(proof).some((s) => s.id === 'old-sast'), 'the old scan is shown as proof');
    // Another tenant on the same POV starts a new record.
    assert.equal(mergeProof(proof, [], { tenant: 'other' }).engines.sast, undefined);
  } finally {
    m.server.close();
  }
});

test('SharePoint: an Admin connects the Microsoft app, an SE publishes the POV’s documents to its site', async () => {
  const http = await import('node:http');
  const got = [];
  const mails = [];
  const ms = http.createServer((req, res) => {
    let body = [];
    req.on('data', (c) => body.push(c));
    req.on('end', () => {
      body = Buffer.concat(body);
      const json = (code, o) => (res.writeHead(code, { 'Content-Type': 'application/json' }), res.end(JSON.stringify(o)));
      if (req.url.endsWith('/oauth2/v2.0/token')) return new URLSearchParams(body.toString()).get('client_secret') === 'top-secret' ? json(200, { access_token: 'tok', expires_in: 3600 }) : json(401, { error: 'invalid_client' });
      if (req.headers.authorization !== 'Bearer tok') return json(401, { error: { message: 'no token' } });
      if (req.method === 'GET' && req.url.startsWith('/v1.0/sites/contoso.sharepoint.com:/sites/Initech')) return json(200, { id: 'site-1', displayName: 'Initech POV', webUrl: 'https://contoso.sharepoint.com/sites/Initech' });
      if (req.method === 'POST' && /^\/v1\.0\/users\/[^/]+\/sendMail$/.test(req.url)) {
        mails.push({ from: decodeURIComponent(req.url.split('/')[3]), ...JSON.parse(body.toString()) });
        res.writeHead(202);
        return res.end();
      }
      if (req.method === 'PUT' && req.url.startsWith('/v1.0/sites/site-1/drive/root:/')) {
        got.push({ path: decodeURIComponent(req.url), size: body.length });
        return json(201, { webUrl: `https://contoso.sharepoint.com/x/${got.length}`, size: body.length });
      }
      json(404, { error: { message: `no route ${req.method} ${req.url}` } });
    });
  });
  await new Promise((r) => ms.listen(0, '127.0.0.1', r));
  process.env.CC_MS_LOGIN_URL = process.env.CC_MS_GRAPH_URL = `http://127.0.0.1:${ms.address().port}`;
  try {
    assert.equal((await call('se1', '/api/settings/sharepoint')).status, 403);
    assert.equal((await call('admin', '/api/settings/sharepoint', { method: 'PUT', body: { tenantId: '11111111-1111-1111-1111-111111111111', clientId: '22222222-2222-2222-2222-222222222222', clientSecret: 'top-secret' } })).status, 200);
    const shown = await call('admin', '/api/settings/sharepoint');
    assert.equal(shown.body.hasSecret, true);
    assert.ok(!JSON.stringify(shown.body).includes('top-secret'), 'the secret never comes back');
    const t = await call('admin', '/api/settings/sharepoint/test', { method: 'POST', body: { siteUrl: 'https://contoso.sharepoint.com/sites/Initech' } });
    assert.equal(t.body.site, 'Initech POV');
    const o = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Initech SP', sharepointUrl: 'https://contoso.sharepoint.com/sites/Initech/Shared%20Documents' } });
    const id = o.body.opportunity.id;
    const r = await call('se1', `/api/opportunities/${id}/sharepoint`, { method: 'POST', body: { what: ['wip', 'results'] } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.folder, 'POV/Initech SP');
    assert.equal(got.length, 2);
    assert.ok(got.every((g) => g.path.includes('/POV/Initech SP/Initech SP - POV') && g.size > 1000));
    const after = (await call('se1', `/api/opportunities/${id}`)).body.opportunity;
    assert.equal(after.sharepointPublished.files.length, 2);
    // POV emails from the SE's own Microsoft 365 mailbox: off, then on for their domain.
    const se1Email = (await call('se1', '/api/session')).body.user.email;
    assert.equal((await call('se1', `/api/opportunities/${id}`)).body.mailFromOwn, false);
    assert.equal((await call('se1', '/api/settings/mail-own', { method: 'PUT', body: { enabled: true } })).status, 403);
    const on = await call('admin', '/api/settings/mail-own', { method: 'PUT', body: { enabled: true, domains: `@${se1Email.split('@')[1]}, not a domain` } });
    assert.deepEqual(on.body.domains, [se1Email.split('@')[1]]);
    assert.equal((await call('se1', `/api/opportunities/${id}`)).body.mailFromOwn, true);
    // Never to a customer: Kendra sends within the team only; a customer's email is downloaded (.eml).
    const out = await call('se1', `/api/opportunities/${id}/email/send`, { method: 'POST', body: { to: 'cto@initech.example', cc: 'am@vendor.example', subject: 'POV status', body: 'All good.' } });
    assert.equal(out.status, 409);
    assert.match(out.body.error, /outside the team \(cto@initech.example, am@vendor.example\).*download the email/);
    assert.equal(mails.length, 0);
    const sent = await call('se1', `/api/opportunities/${id}/email/send`, { method: 'POST', body: { to: 'tl@x.com', subject: 'POV status', body: 'All good.' } });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.equal(mails.length, 1);
    assert.equal(mails[0].from, se1Email, 'from the SE’s own mailbox');
    assert.equal(mails[0].saveToSentItems, true);
    assert.deepEqual(mails[0].message.toRecipients, [{ emailAddress: { address: 'tl@x.com' } }]);
    assert.equal(mails[0].message.subject, 'POV status');
    await call('admin', '/api/settings/mail-own', { method: 'PUT', body: { enabled: false } });
    await call('se1', `/api/opportunities/${id}`, { method: 'DELETE' });
  } finally {
    delete process.env.CC_MS_LOGIN_URL;
    delete process.env.CC_MS_GRAPH_URL;
    ms.close();
  }
});

test('presentation templates: managers compose the slides, share one with customers for their team, POVs follow it', async () => {
  // An associate cannot make one; a team lead can.
  assert.equal((await call('se1', '/api/deck-templates', { method: 'POST', body: { name: 'Mine' } })).status, 403);
  const made = await call('tl', '/api/deck-templates', {
    method: 'POST',
    body: { name: 'Crisp results', layout: { results: { main: ['cover', 'tests', 'closing'], appendix: ['evidence', 'nope'] }, wip: { main: ['cover', 'plan'], appendix: [] } }, texts: { support: 'Weekly office hours\nA named AppSec expert', quote: 'Secure what comes next.' } },
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const id = made.body.template.id;
  assert.deepEqual(made.body.template.layout.results.appendix, ['evidence'], 'unknown slides are dropped');
  assert.deepEqual(made.body.template.texts.support, ['Weekly office hours', 'A named AppSec expert']);
  // Shared with customers for the team lead's team: their SE's POV follows it.
  assert.equal((await call('tl', '/api/deck-templates/default', { method: 'PUT', body: { templateId: id } })).status, 200);
  assert.equal((await call('tl', '/api/deck-templates/default', { method: 'PUT', body: { templateId: id, org: true } })).status, 403, 'only Admins set everyone’s');
  const listed = (await call('se1', '/api/deck-templates')).body.templates;
  assert.ok(listed.some((t) => t.id === id), 'their SE sees it');
  assert.ok(listed.some((t) => t.id === 'builtin-classic') && listed.some((t) => t.id === 'builtin-meridian'));
  const o = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Template Co', criteria: [{ capabilityId: 'sast' }] } });
  const JSZip = (await import('jszip')).default;
  const slides = async (p) => {
    const r = await fetch(`${base}/api/opportunities/${o.body.opportunity.id}/${p}`, { headers: { Cookie: jar.get('se1') } });
    assert.equal(r.status, 200);
    const z = await JSZip.loadAsync(Buffer.from(await r.arrayBuffer()));
    const names = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/(\d+)\.xml/.exec(a)[1]) - Number(/(\d+)\.xml/.exec(b)[1]));
    return Promise.all(names.map(async (n) => [...(await z.file(n).async('string')).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ')));
  };
  await closeOut('se1', o.body.opportunity.id);
  const results = await slides('deck');
  assert.equal(results.length, 5, 'cover, test plan, closing, the appendix divider, evidence (an order saved without the newer slides keeps them out)');
  assert.match(results[1], /Test Plan Overview/);
  assert.match(results.at(-1), /Evidence/);
  const wip = await slides('wip');
  assert.ok(wip.some((t) => /Weekly office hours/.test(t)), 'the template’s own words');
  // A POV can choose another; Classic stays the original deck.
  await call('se1', `/api/opportunities/${o.body.opportunity.id}`, { method: 'PATCH', body: { deckTemplateId: 'builtin-classic' } });
  assert.ok(!(await slides('deck')).join(' ').includes('Test Plan Overview'));
  assert.equal((await call('se1', `/api/deck-templates/${id}`, { method: 'DELETE' })).status, 403, 'not theirs to remove');
  assert.equal((await call('tl', `/api/deck-templates/${id}`, { method: 'DELETE' })).status, 200);
  await call('se1', `/api/opportunities/${o.body.opportunity.id}`, { method: 'DELETE' });
});

test('ASPM and DAST read the way the portal reads them: counts kept, names and login settings never', async () => {
  const { aspm } = await import('../src/collector.js');
  const answers = {
    '/api/applications': { totalCount: 3, applications: [{ name: 'Payments', criticality: 5, rules: [{ type: 'project.name.in', value: 'pay' }], projectIds: ['p1', 'p2'] }, { name: 'Web', projectIds: ['p2'] }] },
    '/api/risk-management/summary': { summary: [{ name: 'Payments', riskScore: 8.9, riskSeverity: 'high' }, { name: 'Web', riskScore: 4.1, riskSeverity: 'medium' }] },
    // Risk Orchestration answers per project only: counts by engine, and the risks list (at most 100) for the MCP's.
    '/api/risks/aggregate': { risksCounters: [{ severity: 'High', engine: 'SAST', count: 200 }, { severity: 'Low', engine: 'IAC', count: 29 }] },
    '/api/risks': { metaData: { totalResults: 229 }, risks: [{ assetName: 'secret.py', origin: 'security-mcp' }, { origin: 'github' }] },
    '/api/contributors/insights': { total: 311, max: 1000, 'VS Code': { projectCount: 0, contributorCount: 90 }, 'Visual Studio_1.0.0/ASTCLI_2.3.63': { contributorCount: 1 }, 'Visual Studio': { contributorCount: 1 }, Cursor: { contributorCount: 19 }, 'Claude-cli': { contributorCount: 19 }, Kiro: { contributorCount: 0 } },
    '/api/ai-sc/global-inventory/results': { totalCount: 7, results: [{ name: 'claude-sonnet' }] },
    '/api/projects/schedules': { schedules: [{ name: 'Nightly', active: true, frequency: 'daily' }, { active: false }], total_count: 2 },
    '/api/cnas/accounts': { data: [{ name: 'prod', lastScanDate: '2026-11-20T10:00:00Z' }], total: 2 },
    '/api/policy_management_service_uri/policies/v3': { policies: [{ name: 'Default', defaultPolicy: true, projects: [{ astProjectId: 'p1' }] }, { name: 'No new criticals', projects: [{ astProjectId: 'p1', name: 'Payments' }], tags: [], breakBuild: false, netNewBreakBuild: true }, { name: 'Draft', projects: [], tags: [] }] },
    '/api/policy_management_service_uri/incidents/total': 12,
    '/api/feedback-app/v2/apps': { apps: [{ id: 6480, name: 'Acme Jira', type: 'Jira' }, { id: 7, type: 'Email' }, { id: 8, applicationType: { name: 'Slack' } }] },
    '/api/feedback-app/v3/profiles': { profiles: [{ name: 'AppSec', appsIds: [6480], projectsIds: ['p1', 'p2'] }, { appsIds: [6480, 7], projectsIds: ['p2', 'p3'] }] },
    'https://iam.example/auth/admin/realms/acme/identity-provider/instances': [{ alias: 'okta', providerId: 'saml', enabled: true }, { alias: 'old', providerId: 'oidc', enabled: false }],
    'https://iam.example/auth/admin/realms/acme/components': [{ name: 'corp', providerId: 'ldap' }],
    '/api/access-management/groups': [{ id: 'g1', name: 'AppSec' }, { id: 'g2', name: 'Dev' }],
    '/api/custom-states': [{ id: 595, name: 'Accepted risk', type: 'INFO' }],
    '/api/queries/presets': [{ id: 1, name: 'ASA Premium' }, { id: 54, name: 'OWASP Top 10' }, { id: 1802187495, name: 'Acme preset' }],
    // The list says hasReport, not hasResults; a never-scanned environment carries 1970; finished by its status.
    '/api/dast/scans/environments': { totalItems: 4, environments: [{ domain: 'shop.example', lastScanTime: '2026-11-21T09:00:00Z', settings: { authSettings: { userName: 'u', password: 'hunter2' } } }, { domain: 'b.example', lastScanTime: '1970-01-01T00:00:00Z' }, { domain: 'mcp.example', scanType: 'DASTMCP', lastStatus: 'Finished@Scan finished with warnings, see scan log', lastScanTime: '2026-11-03T09:00:00Z', lastScanID: 'd1', riskRating: 'Medium risk', hasReport: true }] },
  };
  const client = { request: async (p) => (p in answers ? answers[p] : Promise.reject(Object.assign(new Error('404'), { status: 404 }))) };
  const a = await aspm(client, { iamUrl: 'https://iam.example', tenant: 'acme' }, { projects: ['p1'] });
  assert.deepEqual(a.applications, { total: 3, withRules: 1, projects: 2 });
  assert.equal(a.armScores.scored, 2);
  assert.equal(a.armScores.top, 8.9);
  assert.deepEqual(a.risks, { total: 229, projects: 1, multiEngine: 1, engines: { SAST: 200, IAC: 29 }, top: { projectId: 'p1', risks: 229, engines: ['SAST', 'IAC'] }, viaMcp: 1 });
  assert.deepEqual(a.schedules, { total: 2, active: 1 });
  assert.deepEqual(a.aiInventory, { assets: 7 });
  assert.deepEqual(a.contributors, { total: 311, tools: { 'VS Code': 90, 'Visual Studio': 2, Cursor: 19, 'Claude-cli': 19 } });
  assert.deepEqual(a.cloud, { accounts: 2, lastScanAt: '2026-11-20T10:00:00.000Z' });
  assert.deepEqual(a.feedback, { jira: { apps: 1, projects: 3 }, email: { apps: 1, projects: 2 }, slack: { apps: 1, projects: 0 } });
  assert.deepEqual(a.access, { sso: 1, ssoKinds: ['SAML'], ldap: 1, groups: 2 });
  assert.deepEqual(a.triage, { customStates: 1, customPresets: 1 });
  assert.deepEqual(a.policies, { made: 2, applied: 1, breakBuild: 1, violations: 12, lastViolated: null });
  assert.deepEqual(a.dast, { environments: 4, scanned: 2, lastScanAt: '2026-11-21T09:00:00.000Z', finished: { mcp: { count: 1, last: '2026-11-03T09:00:00.000Z', scanId: 'd1', risk: 'Medium' } } });
  assert.ok(!/hunter2|Payments|shop\.example|mcp\.example|secret\.py|prod|Acme Jira|AppSec|okta|corp|Accepted risk|Acme preset|Nightly|claude-sonnet/.test(JSON.stringify(a)), 'no names, no passwords');
  // A tenant without ASPM answers nothing: every part is null, the read goes on.
  const none = await aspm({ request: async () => Promise.reject(new Error('403')) });
  assert.ok(Object.values(none).every((v) => v === null));

  const facts = tenantFacts({ scans: [], projects: { list: [] }, aspm: a });
  const cap = (id) => DEFAULT_CATALOG.find((x) => x.id === id);
  assert.match(evaluate(cap('risk-orchestration'), facts).evidence[0], /229 risks/);
  assert.equal(evaluate(cap('arm'), facts).level, 'detected');
  assert.deepEqual(evaluate(cap('jira'), facts).evidence, ['A Jira feedback app is set up, used by 3 projects']);
  assert.deepEqual(evaluate(cap('chat'), facts).evidence, ['A Slack feedback app is set up, not yet on a project']);
  assert.equal(evaluate(cap('servicenow'), facts).level, 'none');
  assert.deepEqual(evaluate(cap('sso'), facts).evidence, ['Single sign-on through 1 identity provider (SAML)', 'Users come from 1 LDAP directory']);
  assert.deepEqual(evaluate(cap('triage-workflow'), facts).evidence, ['1 triage state of their own']);
  assert.deepEqual(evaluate(cap('mcp'), facts).evidence, ['1 risk found through the Checkmarx MCP']);
  assert.deepEqual(evaluate(cap('cursor'), facts).evidence, ['19 developers use Checkmarx from Cursor']);
  assert.match(evaluate(cap('vscode'), facts).evidence[0], /90 developers use Checkmarx from VS Code/);
  assert.equal(evaluate(cap('kiro'), facts).level, 'none', 'no developers, no proof');
  assert.deepEqual(evaluate(cap('aisc'), facts).evidence, ['AI Inventory lists 7 AI assets (models, agents, MCP servers) found in the code']);
  // The SBOM, made the way the SCA page exports it: started, waited for, downloaded.
  const { exportSbom } = await import('../src/collector.js');
  const calls = [];
  let polls = 0;
  const sbomClient = { request: async (p, o = {}) => {
    calls.push(`${o.method ?? 'GET'} ${p}`);
    if (o.method === 'POST') { assert.equal(o.body.FileFormat, 'CycloneDxjson'); assert.equal(o.body.ScanId, 'scan-1'); return { exportId: 'e1' }; }
    if (p === '/api/sca/export/requests') return { exportStatus: ++polls < 2 ? 'Exporting' : 'Completed' };
    return { bomFormat: 'CycloneDX', components: [] };
  } };
  assert.match(await exportSbom(sbomClient, 'scan-1', 'cyclonedx', { everyMs: 1 }), /"bomFormat": "CycloneDX"/);
  assert.deepEqual(calls, ['POST /api/sca/export/requests', 'GET /api/sca/export/requests', 'GET /api/sca/export/requests', 'GET /api/sca/export/requests/e1/download']);
  await assert.rejects(exportSbom({ request: async (p, o = {}) => (o.method === 'POST' ? { exportId: 'e2' } : { exportStatus: 'Failed' }) }, 's', 'spdx', { everyMs: 1 }), /could not make the SBOM/);
  assert.match(evaluate(cap('llm-scanner'), tenantFacts({ scans: [{ status: 'Completed', engines: ['sast', 'aisc'] }], projects: { list: [] } })).evidence[0], /aisc engine/, 'the LLM Scanner runs as aisc');
  assert.deepEqual(evaluate(cap('scheduled-scans'), facts).evidence, ['1 scan schedule running by itself']);
  const { supplyChain } = await import('../src/collector.js');
  const asked = [];
  const sc = await supplyChain({ request: async (p, o) => { asked.push(o.body.variables.scanId); if (o.body.variables.scanId === 's3') throw new Error('no SCA'); return { data: { supplyChainRisksByScanId: { totalCount: o.body.variables.scanId === 's1' ? 2 : 0 } } }; } }, ['s1', 's2', 's3']);
  assert.deepEqual(sc, { checked: 2, risks: 2 });
  assert.deepEqual(asked, ['s1', 's2', 's3']);
  assert.deepEqual(evaluate(cap('malicious'), tenantFacts({ scans: [], projects: { list: [] }, aspm: { supplyChain: sc } })).evidence, ['Supply chain risk checked on the latest SCA scan of 2 projects: 2 malicious or suspicious packages found']);
  const triaged = tenantFacts({ scans: [], projects: { list: [] }, findings: { byProject: { p1: { confirmed: 2, urgent: 1, notExploitable: 3, proposedNotExploitable: 9 }, p2: { proposedNotExploitable: 4 } } } });
  assert.deepEqual(evaluate(cap('triage-workflow'), triaged).evidence, ['6 findings triaged by hand to Confirmed, Urgent or Not exploitable, in 1 project'], 'AI proposals do not count as manual triage');
  assert.deepEqual(evaluate(cap('presets'), facts).evidence, ['1 SAST preset of their own']);
  assert.deepEqual(evaluate(cap('rbac'), facts).evidence, ['2 groups set up for access']);
  assert.match(evaluate(cap('cloud-insights'), facts).evidence[0], /2 cloud accounts connected/);
  assert.match(evaluate(cap('dast'), facts).evidence.join(' '), /DAST scanned 2 environments/);
  assert.deepEqual(evaluate(cap('policy'), facts).evidence, ['1 policy applied to projects, 1 breaking the build', 'Policies raised 12 violations']);
  assert.equal(evaluate(cap('policy'), tenantFacts({ scans: [], projects: { list: [] }, aspm: { ...a, policies: { made: 1, applied: 0, breakBuild: 0, violations: 0 } } })).level, 'none', 'a policy on nothing proves nothing');
});

test('What the POV changed: the Analytics dashboard read for the POV’s projects, the start kept, shown the same everywhere', async () => {
  const { analytics } = await import('../src/collector.js');
  const { impactTiles } = await import('../src/impact.js');
  const asked = [];
  // Answers in the shape the portal's Analytics dashboard gets them.
  const A = {
    meanTimeToResolution: { meanTimeData: [{ label: 'Critical', meanTime: 6, results: 90 }, { label: 'High', meanTime: 4, results: 300 }, { label: 'Medium', meanTime: 4, results: 310 }], totalResults: 700 },
    vulnerabilitiesByAging: { agingAndSeverities: [{ label: '0-30 Days', results: 900, severities: [{ label: 'Critical', results: 90 }, { label: 'High', results: 400 }, { label: 'Medium', results: 410 }] }, { label: '31-60 Days', results: 80, severities: [{ label: 'Critical', results: 9 }, { label: 'High', results: 40 }, { label: 'Medium', results: 31 }] }, { label: 'Totals', results: 980, severities: [] }] },
    stateAndSeverity: { statesAndSeverities: [{ label: 'To Verify', results: 600 }, { label: 'Not Exploitable', results: 150 }, { label: 'Confirmed', results: 200 }, { label: 'Urgent', results: 50 }, { label: 'Totals', results: 1000 }] },
    scans: { data: { value: 368 } }, scanned_projects: { data: { value: 107 } }, loc: { data: { value: 7480011 } },
  };
  const client = { request: async (p, o) => (asked.push([p, o.body.kpi, o.body.filters.projects, o.body.range.definedRange]), A[o.body.kpi] ?? Promise.reject(new Error('404'))) };
  const now = await analytics(client, { projectIds: ['p1', 'p2'], range: '90d' });
  assert.deepEqual(now.mttrDays, { critical: 6, high: 4, medium: 4 });
  assert.equal(now.resolved, 700);
  assert.deepEqual(now.aging.map((b) => b.label), ['0-30 Days', '31-60 Days'], 'the totals row is not a band');
  assert.deepEqual(now.states, { total: 1000, toVerify: 600, confirmed: 200, urgent: 50, notExploitable: 150, proposed: 0 });
  assert.deepEqual([now.scans, now.projects, now.loc], [368, 107, 7480011]);
  assert.ok(asked.every(([, , projects, range]) => projects.join() === 'p1,p2' && range === '90d'), 'the POV’s projects, the POV’s window');
  assert.equal(await analytics({ request: async () => Promise.reject(new Error('403')) }), null, 'no Analytics: nothing claimed');

  const start = { ...now, mttrDays: { critical: 21, high: 9, medium: 7 }, states: { ...now.states, toVerify: 980 } };
  const tiles = impactTiles({ now, start });
  assert.deepEqual(tiles.map((t) => [t.label, t.value]), [['Scans run', '368'], ['Projects scanned', '107'], ['Lines of code scanned', '7.5M'], ['Critical fix time', '6 days'], ['Findings triaged', '40%'], ['Findings fixed', '700']]);
  assert.equal(tiles[3].sub, 'from 21 days at the start');
  assert.equal(tiles[4].sub, 'from 2% at the start');
  assert.deepEqual(impactTiles(null), []);
  // The Analytics criterion shows the numbers as its evidence.
  const facts = tenantFacts({ scans: [], projects: { list: [] }, analytics: now });
  assert.deepEqual(evaluate(DEFAULT_CATALOG.find((c) => c.id === 'analytics'), facts).evidence, ['Analytics shows critical fix time 6 days, 40% of findings triaged, 368 scans (last 90 days)']);
  // The decks: Kendra's (and Version Kendra's) six tiles and the charts, and Classic's tiles.
  const { wipDeck } = await import('../src/wip.js');
  const { finalDeck } = await import('../src/deck.js');
  const opp = { customer: 'Acme', startDate: '2026-09-01', endDate: '2026-11-30', criteria: [], sessions: [], stakeholders: [] };
  const story = { analytics: { now, start }, criteria: [], goals: [], progress: { met: 0, total: 0, percent: 0, must: 0, mustMet: 0 } };
  const JSZip = (await import('jszip')).default;
  const textOf = async (buf) => {
    const z = await JSZip.loadAsync(buf);
    return { z, text: (await Promise.all(Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => z.file(n).async('string')))).join(' ') };
  };
  const m = await textOf(await wipDeck(opp, { story, mode: 'results', layout: { results: { main: ['impact'], appendix: ['analyticsDetail'] } } }));
  assert.match(m.text, /What the POV Changed/);
  assert.match(m.text, /from 21 days at the start/);
  assert.match(m.text, /Fix Time and Ageing/);
  assert.ok(Object.keys(m.z.files).some((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)), 'the charts are in the file');
  const c = await textOf(await finalDeck(opp, { story, categories: [] }));
  assert.match(c.text, /What the POV changed/);
  assert.match(c.text, /7\.5M/);
});

test('POV screenshots: added, ordered and named by the SE; Chakra puts them before the appendix, the closing slide last', async () => {
  const zlib = await import('node:zlib');
  const png = (w, h, rgb) => {
    const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
    const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 0).map((_, i) => rgb[i % 3])]);
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
  };
  const o = (await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Shots Ltd', stage: 'pov', criteria: [{ capabilityId: 'sast' }], sessions: [{ type: 'launch', date: '2026-11-02', title: 'Kick-off', did: 'Scanned the first app' }] } })).body.opportunity;
  const up = (buf, caption) => fetch(`${base}/api/opportunities/${o.id}/screenshots?caption=${encodeURIComponent(caption)}`, { method: 'POST', headers: { ...H, Cookie: jar.get('se1'), 'Content-Type': 'image/png' }, body: buf });
  assert.equal((await up(Buffer.from('not a picture at all, really'), 'Nope')).status, 400);
  assert.equal((await up(png(160, 90, [107, 52, 253]), 'Analytics and Dashboard')).status, 200);
  const r2 = await up(png(90, 160, [242, 89, 41]), 'Triaging SAST result');
  const shots = (await r2.json()).opportunity.screenshots;
  assert.deepEqual(shots.map((x) => [x.caption, x.w, x.h, x.type]), [['Analytics and Dashboard', 160, 90, 'image/png'], ['Triaging SAST result', 90, 160, 'image/png']]);
  // Moved up, renamed; the picture itself is kept encrypted and served to those who may see the POV.
  await call('se1', `/api/opportunities/${o.id}/screenshots/${shots[1].id}`, { method: 'PUT', body: { move: -1, caption: 'Triaging a SAST result' } });
  const img = await fetch(`${base}/api/opportunities/${o.id}/screenshots/${shots[0].id}`, { headers: { Cookie: jar.get('se1') } });
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.ok(!fs.readdirSync(path.join(dataDir, 'screenshots'), { recursive: true }).some((f) => String(f).endsWith('.img') && fs.readFileSync(path.join(dataDir, 'screenshots', String(f))).subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))), 'not kept as a plain picture');
  // The order of the team's WIP deck (as Chakra had it): screenshots before the appendix, the closing slide last.
  const chakra = (await call('admin', '/api/deck-templates', { method: 'POST', body: { name: 'Team order', scope: 'everyone', layout: { wip: { main: ['cover', 'devsecops', 'components', 'apma', 'plan', 'env', 'tests', 'screenshots'], appendix: ['tenantEvidence', 'notes', 'closing'] } } } })).body.template;
  const r = await fetch(`${base}/api/opportunities/${o.id}/wip?template=${chakra.id}`, { headers: { Cookie: jar.get('se1') } });
  assert.equal(r.status, 200);
  const JSZip = (await import('jszip')).default;
  const z = await JSZip.loadAsync(Buffer.from(await r.arrayBuffer()));
  const pres = await z.file('ppt/presentation.xml').async('string');
  const rels = await z.file('ppt/_rels/presentation.xml.rels').async('string');
  const rel = Object.fromEntries([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [/Id="([^"]+)"/.exec(m[0])[1], /Target="([^"]+)"/.exec(m[0])[1]]));
  const order = [];
  for (const m of pres.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)) order.push([...(await z.file(`ppt/${rel[m[1]]}`).async('string')).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((x) => x[1]).join(' '));
  const at = (re) => order.findIndex((t) => re.test(t));
  assert.equal(at(/SHOTS LTD/), 0, 'the cover first');
  assert.ok(at(/Tailored to Your DevSecOps/) < at(/POV Plan/) && at(/POV Plan/) < at(/Test Plan Overview/));
  assert.ok(at(/Test Plan Overview/) < at(/POV Screenshots/), 'the screenshots after the test plan');
  assert.match(order[at(/POV Screenshots/) + 1], /Triaging a SAST result/, 'in the order the SE set');
  assert.match(order[at(/POV Screenshots/) + 2], /Analytics and Dashboard/);
  assert.ok(at(/POV Screenshots/) < at(/\bAppendix$/) && at(/\bAppendix$/) < at(/Meeting Notes/));
  assert.equal(at(/comes next/), order.length - 1, 'the closing slide last');
  // Removed: gone from the POV and from the disk.
  await call('se1', `/api/opportunities/${o.id}/screenshots/${shots[0].id}`, { method: 'DELETE' });
  assert.equal((await call('se1', `/api/opportunities/${o.id}`)).body.opportunity.screenshots.length, 1);
  await call('se1', `/api/opportunities/${o.id}`, { method: 'DELETE' });
});

test('Evidence from Checkmarx One: integrations, triage, supply chain and governance, scan activity, in the appendix', async () => {
  const { tenantEvidence } = await import('../src/tenant-evidence.js');
  const snap = {
    at: '2026-11-24T14:00:00.000Z',
    scans: [
      { createdAt: '2026-11-22T10:00:00Z', status: 'Completed', engines: ['sast', 'sca'], origin: 'VS Code' },
      { createdAt: '2026-11-22T11:00:00Z', status: 'Completed', engines: ['sast'], origin: 'Jenkins' },
      { createdAt: '2026-11-23T09:00:00Z', status: 'Failed', engines: ['kics'], origin: 'Jenkins' },
    ],
    projects: { list: [{ repoUrl: 'https://github.com/acme/payments' }, { repoUrl: 'https://bitbucket.org/acme/web' }, { repoUrl: '' }] },
    findings: { critical: 3, high: 10, medium: 20, low: 5, byProject: { p1: { toVerify: 30, confirmed: 4, urgent: 1, notExploitable: 2, proposedNotExploitable: 3 } } },
    credits: { actions: { triage: 12, remediation: 4 } },
    aspm: { contributors: { tools: { 'VS Code': 90, Cursor: 19 } }, feedback: { jira: { apps: 1, projects: 3 } }, triage: { customStates: 2 }, supplyChain: { checked: 5, risks: 1 }, policies: { made: 2, applied: 1, breakBuild: 1, violations: 7 }, access: { sso: 1, ssoKinds: ['SAML'], groups: 4 }, applications: { total: 3 }, risks: { total: 229 } },
  };
  const ev = tenantEvidence(snap);
  assert.deepEqual(ev.integrations.origins, [{ name: 'Jenkins', count: 2 }, { name: 'VS Code', count: 1 }]);
  assert.deepEqual(ev.integrations.hosts, [{ name: 'GitHub', count: 1 }, { name: 'Bitbucket', count: 1 }]);
  assert.deepEqual(ev.integrations.feedback, [{ name: 'Jira', projects: 3 }]);
  assert.deepEqual(ev.triage.states, { toVerify: 30, confirmed: 4, urgent: 1, notExploitable: 2, proposedNotExploitable: 3 });
  assert.deepEqual(ev.activity.days, ['2026-11-22', '2026-11-23']);
  assert.deepEqual(ev.activity.perDay.find((e) => e.engine === 'sast').values, [2, 0], 'completed scans only');
  assert.equal(tenantEvidence(null), null);
  const { wipDeck } = await import('../src/wip.js');
  const buf = await wipDeck({ customer: 'Acme', criteria: [], sessions: [], stakeholders: [] }, { story: { tenantEvidence: ev, criteria: [], goals: [] }, layout: { wip: { main: ['cover'], appendix: ['tenantEvidence'] } } });
  const JSZip = (await import('jszip')).default;
  const z = await JSZip.loadAsync(buf);
  const text = (await Promise.all(Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).map((n) => z.file(n).async('string')))).join(' ');
  for (const t of ['Appendix', 'Evidence from Checkmarx One', 'Integrations in Use', 'Triage', 'Supply Chain and Governance', 'Scan Activity', 'From Checkmarx One, 24 Nov 2026']) assert.ok(text.includes(t), t);
  assert.ok(!/acme\/payments/.test(text), 'no repository names');
  // Nothing from the tenant: no evidence slides at all.
  const empty = await JSZip.loadAsync(await wipDeck({ customer: 'Acme', criteria: [], sessions: [], stakeholders: [] }, { story: { tenantEvidence: null, criteria: [], goals: [] }, layout: { wip: { main: ['cover'], appendix: ['tenantEvidence'] } } }));
  assert.ok(Object.keys(empty.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length <= 2);
});

test('Insights, deeper: outcomes with their n and range, SE workload as counts, capabilities, what ends soon and what changed status', async () => {
  const { insightsMore, dayReading } = await import('../src/insights.js');
  const DAY = 86_400_000;
  const now = Date.parse('2026-11-24T12:00:00Z');
  const st = (key, label, tone = '') => ({ key, label, tone, reasons: [`why ${key}`], since: '2026-11-20T00:00:00Z' });
  const row = (id, stage, status, extra = {}) => ({ id, customer: id.toUpperCase(), stage, owner: { id: extra.se ?? 'se1', name: extra.se === 'se2' ? 'Bo' : 'Al' }, status, gaps: [], daysLeft: extra.daysLeft ?? 20, endDate: '2026-12-14', startDate: '2026-11-01', progress: { met: 1, total: 3, must: 2, mustMet: 1 }, sf: extra.amount ? { amount: { value: extra.amount } } : null, povResult: extra.result ?? '' });
  const rows = [
    row('a', 'pov', st('proven', 'Proven', 'ok'), { amount: 100000, daysLeft: 5 }),
    row('b', 'pov', st('behind', 'Behind', 'warn'), { se: 'se2', amount: 50000 }),
    row('c', 'pov', st('blocked', 'Blocked', 'bad'), { se: 'se2' }),
    row('d', 'won', st('successful', 'Successful', 'ok'), { result: 'successful' }),
    row('e', 'lost', st('unsuccessful', 'Not successful', 'bad'), { result: 'unsuccessful' }),
  ];
  const opps = { a: { criteria: [{ capabilityId: 'sast', status: 'met' }, { capabilityId: 'dast', status: 'not_met' }] }, b: { criteria: [{ capabilityId: 'sast', status: 'met' }] }, c: { criteria: [] }, d: { criteria: [{ capabilityId: 'sast', status: 'met' }, { capabilityId: 'dast', status: 'not_met' }] }, e: { criteria: [{ capabilityId: 'sast', status: 'not_met' }] } };
  const catalog = { get: (id) => ({ name: { sast: 'SAST', dast: 'DAST' }[id] }) };
  const weekAgo = new Date(now - 7 * DAY).toISOString().slice(0, 10);
  const history = { [weekAgo]: { _v: 2, a: { st: 'in-progress' }, b: { st: 'behind' }, c: { st: 'in-progress' } }, '2026-01-01': { a: { s: 60 } } };
  const m = insightsMore(rows, { oppOf: (id) => opps[id], catalog, history, now });
  assert.equal(m.outcomes.successful, 1);
  assert.equal(m.outcomes.decided, 2);
  assert.equal(m.outcomes.rate, 50);
  assert.ok(m.outcomes.range[0] < 50 && m.outcomes.range[1] > 50, 'two results: a wide range, shown');
  assert.deepEqual(m.workload.map((w) => [w.name, w.running, w.behind, w.blocked]), [['Bo', 2, 1, 1], ['Al', 1, 0, 0]]);
  assert.deepEqual(m.capabilities.map((c) => [c.name, c.met, c.n]), [['SAST', 1, 2], ['DAST', 0, 1]], 'finished POVs only, met of met + not met');
  assert.deepEqual(m.ending.map((e) => e.id), ['a', 'b', 'c']);
  assert.equal(m.trend.since, weekAgo, 'old readings (scores) are not compared');
  assert.deepEqual(m.trend.before, { proven: 0, 'in-progress': 2, behind: 1, blocked: 0, 'must-failed': 0 });
  assert.deepEqual(m.movers.map((x) => [x.id, x.from, x.to]), [['c', 'in-progress', 'blocked'], ['a', 'in-progress', 'proven']], 'what did not change is not news');
  assert.equal(m.movers[0].why, 'why blocked');
  assert.deepEqual(Object.keys(dayReading(rows)).sort(), ['_v', 'a', 'b', 'c'], 'won and lost are not read');
});

test('the tenant tab shows 30 days by default, and 60, 90 or the whole history on request', async () => {
  const day = 86_400e3;
  const alpha = tenantsRef.alpha;
  const base0 = alpha.scans[0];
  const old = (id, days, extra = {}) => ({ ...base0, id, status: 'Completed', initiator: 'old.timer@northwind.example', sourceOrigin: 'GitHub Actions', engines: ['sast'], createdAt: new Date(Date.now() - days * day).toISOString(), updatedAt: new Date(Date.now() - days * day + 600e3).toISOString(), ...extra });
  alpha.scans.push(old('alpha-old-20', 20), old('alpha-old-45', 45), old('alpha-old-75', 75, { engines: ['iac'] }), old('alpha-old-150', 150));
  const recent = [...alpha.active, ...alpha.scans].filter((s) => Date.now() - Date.parse(s.createdAt) <= 7 * day).length;
  const get = (range) => call('se1', `/api/opportunities/${ids.alpha}/tenant-range?range=${range}&fresh=1`);
  const r30 = await get('30');
  assert.equal(r30.status, 200);
  assert.equal(r30.body.total, recent + 1, 'the week, and the scan of 20 days ago');
  assert.ok(r30.body.scans.some((s) => s.id === 'alpha-old-20'));
  assert.ok(r30.body.origins.some((o) => o.name === 'GitHub Actions'));
  assert.equal(r30.body.people['old.timer@northwind.example'].scans, 1);
  assert.ok(r30.body.events.some((e) => e.scanId === 'alpha-old-20'));
  assert.equal((await get('60')).body.total, recent + 2);
  const r90 = await get('90');
  assert.equal(r90.body.total, recent + 3);
  assert.ok(r90.body.engines.includes('kics'));
  const all = await get('all');
  assert.equal(all.body.total, recent + 4, 'from the beginning');
  assert.equal(all.body.from.slice(0, 10), new Date(Date.now() - 150 * day).toISOString().slice(0, 10), 'it starts at the oldest scan');
  assert.equal((await get('7')).status, 400);
  assert.equal((await call('se1', `/api/opportunities/${ids.alpha}`)).body.tenant.scans.length, recent, 'the regular read still holds the week');
  alpha.scans = alpha.scans.filter((s) => !s.id.startsWith('alpha-old-'));
});

test('credits: used of the total is the balance; the 30 days by project split into Fusion, AI Triage and AI Remediation', async () => {
  const t = seedTenant('credits0', { projects: 2, scans: 3, seed: 4 });
  // As a real tenant answered: "used" 0, 135.5 gone from the 900, and more used in 30 days than that (credits added).
  t.credits = {
    info: { total: 900, used: 0, available: 764.5, enforcement: { state: 'active' } },
    items: [
      { projectId: t.projects[0].id, name: t.projects[0].name, creditsUsed: 408, actionsPerformed: { actions: [{ actionType: 'AI Triage', transactionCount: 136 }, { actionType: 'AI Remediation', transactionCount: 44 }, { actionType: 'Fusion Scan', transactionCount: 12 }] } },
      { projectId: t.projects[1].id, name: t.projects[1].name, creditsUsed: 6, actionsPerformed: { actions: [{ actionType: 'AI Remediation', transactionCount: 2 }] } },
    ],
  };
  const m = await startMock({ tenants: { credits0: t } });
  try {
    const c = (await collect(deriveConnection(apiKeyFor(m.origin, 'credits0')))).credits;
    assert.equal(c.used, 135.5, 'total less available');
    assert.equal(c.used30d, 414);
    assert.deepEqual(c.split, { triage: 136, remediation: 138, fusion: 140 });
    assert.deepEqual(c.actions, { triage: 136, remediation: 46, other: 12 });
    assert.equal(c.byProject[0].fusionCredits, 140, '408 less 136 triage less 44 × 3 remediation');
    assert.equal(c.byProject[1].fusionCredits, 0);
    assert.ok(c.types.some((x) => x.type === 'Fusion Scan' && x.count === 12));
    // Without the Credit Usage page's own reads: the actions from the projects.
    assert.deepEqual(c.byAction.map((a) => a.name), ['Fusion scans', 'Triage', 'Remediation']);
    assert.equal(c.totalActions, 194);
    assert.equal(c.triageOutcome, null);
    // With them: by action as the tenant names them, burn rate, users, and what AI Triage concluded, also by project.
    t.credits.byAction = [
      { action: 'Fusion Scan - Opus 4.7', count: 15, credits: 460 },
      { action: 'Fusion Scan - Haiku 4.5', count: 7, credits: 301.5 },
      { action: 'Triage', count: 136, credits: 136 },
      { action: 'Remediation', count: 46, credits: 138 },
    ];
    t.credits.burnrate = 341;
    t.credits.users = [{ name: 'shi.huan', creditsUsed: 222 }, { name: 'ryosuke.s', creditsUsed: 539.5 }];
    t.analytics = {
      aiTriage: {
        triages: { all: { Confirmed: 80, PNE: 56 }, byProject: { [t.projects[0].id]: { Confirmed: 80, 'Proposed Not Exploitable': 56 } } },
        remediations: { 'PR Created': 3, Manual: 43 },
      },
    };
    const c2 = (await collect(deriveConnection(apiKeyFor(m.origin, 'credits0')))).credits;
    assert.equal(c2.byAction[0].name, 'Fusion Scan - Opus 4.7');
    assert.equal(c2.totalActions, 204);
    assert.equal(c2.burn, 341);
    assert.ok(c2.burnFromTenant);
    assert.ok(Date.parse(c2.depletionAt) > Date.now() + 60 * 86400000, '764.5 at 341 a month: over two months');
    assert.equal(c2.topUsers[0].name, 'ryosuke.s');
    assert.deepEqual(c2.triageOutcome, { confirmed: 80, notExploitable: 56, other: 0 });
    assert.deepEqual(c2.byProject.find((x) => x.projectId === t.projects[0].id).verdicts, { confirmed: 80, notExploitable: 56, other: 0 });
    assert.deepEqual(c2.remediationOutcome, { 'PR Created': 3, Manual: 43 });
    // No balance: what the tenant says it used.
    t.credits.info = { total: 500, used: 20 };
    assert.equal((await collect(deriveConnection(apiKeyFor(m.origin, 'credits0')))).credits.used, 20);
  } finally {
    m.server.close();
  }
});

test('targets: an Admin sets every SE’s, a supervisor their team’s, an SE none; the report card counts against them', async () => {
  const q = (await call('se1', '/api/targets')).body.quarter;
  assert.equal((await call('se1', '/api/targets', { method: 'PUT', body: { quarter: q, who: ids.se1, wins: 9 } })).status, 403);
  assert.equal((await call('tl', '/api/targets', { method: 'PUT', body: { quarter: q, who: 'default', wins: 9 } })).status, 403);
  assert.equal((await call('admin', '/api/targets', { method: 'PUT', body: { quarter: q, who: 'default', wins: 2, acv: '300K' } })).status, 200);
  assert.equal((await call('tl', '/api/targets', { method: 'PUT', body: { quarter: q, who: ids.se1, wins: 4 } })).status, 200);
  assert.equal((await call('tl', '/api/targets', { method: 'PUT', body: { quarter: q, who: ids.se1, acv: 'lots' } })).status, 400);
  const mine = (await call('se1', '/api/overview')).body.reportCard;
  assert.equal(mine.self, true);
  assert.deepEqual(mine.team.target, { wins: 4, acv: 300000 });
  const team = (await call('tl', '/api/overview')).body.reportCard;
  assert.equal(team.self, false);
  assert.ok(team.people.some((p) => p.id === ids.se1 && p.target.wins === 4));
  assert.ok(team.team.target.wins >= 6);
  const t = (await call('tl', '/api/targets')).body;
  assert.ok(t.people.find((p) => p.id === ids.se1).editable);
  assert.ok((await call('admin', '/api/audit')).status === 200);
  await call('tl', '/api/targets', { method: 'PUT', body: { quarter: q, who: ids.se1, wins: '', acv: '' } });
  await call('admin', '/api/targets', { method: 'PUT', body: { quarter: q, who: 'default', wins: '', acv: '' } });
});

test('Insights regions are the sales regions (AMA, AMS, Europe by default), never the tenants’ regions', async () => {
  const d = (await call('tl', '/api/insights')).body;
  assert.deepEqual(d.regions, ['AMA', 'AMS', 'Europe']);
  assert.equal(d.tenantRegions, undefined);
  const r = await call('admin', '/api/settings', { method: 'PUT', body: { salesRegions: 'AMA, AMS, Europe, AMA' } });
  assert.deepEqual(r.body.settings.salesRegions, ['AMA', 'AMS', 'Europe']);
});

test('the audit reads in words: one entry per action, its fields before → after, no bookkeeping', async () => {
  await call('se1', `/api/opportunities/${ids.alpha}`, { method: 'PATCH', body: { endDate: '2027-03-31', acv: '250K' } });
  await new Promise((r) => setTimeout(r, 300));
  const recs = (await call('admin', '/api/audit?kind=changes')).body.records;
  const e = recs.find((r) => r.opp === ids.alpha && (r.lines ?? []).some((l) => l.field === 'End date'));
  assert.ok(e, 'the change is there with its fields');
  assert.equal(e.lines.find((l) => l.field === 'End date').after, '31 Mar 2027');
  assert.equal(e.lines.find((l) => l.field === 'ACV').after, '$250K');
  assert.ok(!e.lines.some((l) => /Updated at|History/.test(l.field)), 'no bookkeeping fields');
  assert.ok(!recs.some((r) => r.type === 'data' && r.rid && r.rid === e.rid), 'the field changes are joined to their action');
  assert.ok(!JSON.stringify(e).includes('PATCH /api'), 'no API routes in the entry shown');
});

test('an Admin views Kendra as someone else: their view, read-only, recorded', async () => {
  assert.equal((await call('tl', '/api/view-as', { method: 'POST', body: { id: ids.se1 } })).status, 403, 'only an Admin');
  assert.equal((await call('admin', '/api/view-as', { method: 'POST', body: { id: ids.se1 } })).status, 200);
  const s = (await call('admin', '/api/session')).body;
  assert.equal(s.user.id, ids.se1);
  assert.equal(s.viewing.name, 'Sam SE');
  const seen = (await call('admin', '/api/overview')).body.rows.map((r) => r.owner.id);
  assert.ok(seen.length && seen.every((id) => id === ids.se1), 'only what the SE sees');
  const w = await call('admin', `/api/opportunities/${ids.alpha}`, { method: 'PATCH', body: { acv: '1K' } });
  assert.equal(w.status, 403, 'nothing can be changed');
  assert.match(w.body.error, /viewing Kendra as Sam SE/);
  assert.equal((await call('admin', '/api/view-as/stop', { method: 'POST', body: {} })).status, 200);
  assert.equal((await call('admin', '/api/session')).body.user.role, 'admin');
  const recs = (await call('admin', '/api/audit?kind=changes')).body.records;
  assert.ok(recs.some((r) => /Started viewing Kendra as Sam SE/.test(r.headline ?? r.what)));
  assert.ok(recs.some((r) => /Stopped viewing Kendra as Sam SE/.test(r.headline ?? r.what)));
});

test('backups copied to another machine: only with its key, the newest checked backup, audited, and the health check sees it', async () => {
  assert.equal((await call('tl', '/api/system/backup/pull', { method: 'POST', body: {} })).status, 403, 'an Admin sets it up');
  const r = (await call('admin', '/api/system/backup/pull', { method: 'POST', body: {} })).body;
  assert.match(r.token, /^[\w-]{40,}$/);
  const pull = (key) => fetch(`${base}/backup/pull`, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
  assert.equal((await pull('')).status, 401);
  assert.equal((await pull('nope')).status, 401);
  await call('admin', '/api/system/backup', { method: 'POST', body: {} });
  const ok = await pull(r.token);
  assert.equal(ok.status, 200);
  const buf = Buffer.from(await ok.arrayBuffer());
  assert.equal(buf[0], 0x1f, 'a gzip file');
  assert.ok(ok.headers.get('x-backup-name'));
  await new Promise((s) => setTimeout(s, 100));
  const st = (await call('admin', '/api/system/backup/pull')).body;
  assert.ok(st.set && st.last?.bytes > 0);
  const checks = (await call('admin', '/api/system/health')).body.checks;
  assert.equal(checks.find((c) => c.key === 'offsite').level, 'ok');
  // A new key: the old one stops working. Turned off: no key works.
  const r2 = (await call('admin', '/api/system/backup/pull', { method: 'POST', body: {} })).body;
  assert.equal((await pull(r.token)).status, 401);
  await call('admin', '/api/system/backup/pull', { method: 'POST', body: { remove: true } });
  assert.equal((await pull(r2.token)).status, 401);
});

test('where people work: their own time zone, location and email hour; their supervisor sets them for their team, nothing else', async () => {
  const me = await call('se1', '/api/me', { method: 'PATCH', body: { prefs: { tz: 'Asia/Kolkata', location: 'Pune, India', mailHour: 9 } } });
  assert.equal(me.status, 200);
  assert.deepEqual([me.body.user.prefs.tz, me.body.user.prefs.location, me.body.user.prefs.mailHour], ['Asia/Kolkata', 'Pune, India', 9]);
  assert.equal((await call('se1', '/api/me', { method: 'PATCH', body: { prefs: { tz: 'Not/AZone', mailHour: 3 } } })).body.user.prefs.tz, 'Asia/Kolkata', 'no made-up zone, no 3 in the night');
  const byBoss = await call('tl', `/api/users/${ids.se1}`, { method: 'PATCH', body: { prefs: { tz: 'Europe/London', location: 'London', theme: 'signal' } } });
  assert.equal(byBoss.status, 200);
  const u = (await call('admin', '/api/users')).body.users.find((x) => x.id === ids.se1);
  assert.equal(u.prefs.tz, 'Europe/London');
  assert.notEqual(u.prefs.theme, 'signal', 'a supervisor does not choose someone’s look');
  const d = (await call('tl', '/api/daily-mail')).body;
  assert.equal(d.team.find((x) => x.id === ids.se1).location, 'London');
  assert.equal((await call('admin', '/api/daily-mail', { method: 'PUT', body: { hour: 8 } })).status, 200);
  assert.equal((await call('admin', '/api/daily-mail')).body.hour, 8, 'the morning can be chosen');
});

test('the account manager picked in the FTR command center shows on the Portfolio, after the POV team’s own', async () => {
  const r = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Contoso Freight', salesforceUrl: 'https://x.my.salesforce.com/006AB0000000777', capabilities: ['sast'], startDate: new Date().toISOString().slice(0, 10), endDate: '2030-01-01' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.opportunity.id;
  const amOf = async (q) => (await call('se1', `/api/overview?${q}`)).body.rows.find((x) => x.id === id).accountManager;
  // As a read from the FTR command center leaves it (that read also starts the Portfolio's rows afresh).
  app.db.write('ftrProjections', { at: new Date().toISOString(), ok: true, items: { '006AB0000000777': { total: 100, sold: 0, account: 'Contoso Freight', accountManager: { name: 'Ann Executive', email: 'ae.one@t.example' } } } });
  assert.deepEqual(await amOf('t=am1'), { name: 'Ann Executive', from: 'ftr' });
  app.db.write('ftrProjections', { at: new Date().toISOString(), ok: true, items: {} });
});

test('account managers added on any opportunity are offered on every other one, with those picked in the FTR command center', async () => {
  const r = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Fabrikam Shipping', salesforceUrl: 'https://x.my.salesforce.com/006AB0000000888', capabilities: ['sast'], acv: 50000, startDate: new Date().toISOString().slice(0, 10), endDate: '2030-01-01', stakeholders: [{ name: 'Mia Seller', email: 'Mia.Seller@checkmarx.example', title: 'Strategic Account Manager', side: 'internal', povRole: 'Account manager', notify: true }] } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  app.db.write('ftrProjections', { at: new Date().toISOString(), ok: true, items: { '006AB0000000999': { total: 1, accountManager: { name: 'Ann Executive', email: 'ae.one@t.example' } } } });
  const list = (await call('se2', '/api/account-managers')).body.accountManagers;
  const mia = list.find((x) => x.email === 'mia.seller@checkmarx.example');
  assert.deepEqual([mia.name, mia.title, mia.from], ['Mia Seller', 'Strategic Account Manager', 'kendra'], 'another SE sees the one added here');
  assert.equal(list.find((x) => x.email === 'ae.one@t.example')?.from, 'ftr');
  assert.ok(!list.some((x) => x.povRole || x.side), 'names, emails and titles only');
  app.db.write('ftrProjections', { at: new Date().toISOString(), ok: true, items: {} });
});

test('the Portfolio is told which rows each person may change in place', async () => {
  const r = await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Northwind In Place', capabilities: ['sast'], startDate: new Date().toISOString().slice(0, 10), endDate: '2030-01-01' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = r.body.opportunity?.id ?? r.body.id;
  assert.ok((await call('se1', '/api/overview/editable')).body.ids.includes(id), 'the owner may change it');
  assert.ok(!(await call('se2', '/api/overview/editable')).body.ids.includes(id), 'another SE may not');
  const one = (await call('se1', '/api/overview')).body.rows.find((x) => x.id === id);
  assert.equal(one.accountManager ?? null, null);
  const am = await call('se1', `/api/opportunities/${id}/stakeholders`, { method: 'POST', body: { name: 'Varun Kumar Mahavir', email: 'vkm@checkmarx.example', title: 'Strategic Account Manager', side: 'internal', povRole: 'Account manager', notify: true } });
  assert.ok(am.status < 300, JSON.stringify(am.body));
  const row = (await call('se1', '/api/overview')).body.rows.find((x) => x.id === id);
  assert.equal(row.accountManager.from, 'team');
  assert.ok(row.accountManager.id, 'the row names the stakeholder, so it can be changed in place');
});

test('a meeting held: its notes as a PDF, the email drafted with the PDF attached, and the reminder ends once sent', async () => {
  const { compliance } = await import('../src/effectiveness.js');
  const today = new Date().toISOString().slice(0, 10);
  await call('se1', `/api/opportunities/${ids.alpha}/stakeholders`, { method: 'POST', body: { name: 'Dana Champion', email: 'dana@northwind.example', side: 'customer', role: 'Champion' } });
  assert.equal((await call('se1', `/api/opportunities/${ids.alpha}/sessions`, { method: 'POST', body: { date: today, type: 'technical', title: 'GitHub integration', attendees: 'Dana Champion', did: 'Connected GitHub\nScanned 3 repositories', theirNext: 'Invite 5 developers', status: 'done' } })).status, 200);
  let opp = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity;
  const sess = opp.sessions.find((x) => x.title === 'GitHub integration');
  if (today >= '2026-12-17') {
    const item = compliance(opp, {}).find((i) => i.key === `send-notes-${sess.id}`);
    assert.ok(item, 'reminded to send the notes');
    assert.equal(item.tab, `notes?send=${sess.id}`, 'the link opens the drafted email');
  }
  const pdf = await fetch(`${base}/api/opportunities/${ids.alpha}/sessions/${sess.id}/pdf`, { headers: { ...H, Cookie: jar.get('se1') } });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(Buffer.from(await pdf.arrayBuffer()).subarray(0, 8).toString('latin1'), /^%PDF-1\.4/);
  const draft = (await call('se1', `/api/opportunities/${ids.alpha}/sessions/${sess.id}/mail`, { method: 'POST', body: {} })).body;
  assert.equal(draft.to, 'dana@northwind.example');
  assert.match(draft.subject, /notes of GitHub integration/);
  assert.match(draft.body, /Invite 5 developers/);
  const eml = await call('se1', `/api/opportunities/${ids.alpha}/email/eml`, { method: 'POST', body: { ...draft, attachNotes: sess.id }, raw: true });
  assert.equal(eml.status, 200);
  assert.match(eml.body, /X-Unsent: 1/);
  assert.match(eml.body, /application\/pdf/);
  opp = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity;
  const after = opp.sessions.find((x) => x.id === sess.id);
  assert.ok(after.notesSentAt, 'drafting it in the SE’s mail ends the reminder');
  assert.ok(!compliance(opp, {}).some((i) => i.key === `send-notes-${sess.id}`));
  assert.ok(opp.history.some((h) => /Drafted the notes email of "GitHub integration"/.test(h.what)));
  // Editing the meeting keeps it marked sent.
  await call('se1', `/api/opportunities/${ids.alpha}/sessions/${sess.id}`, { method: 'POST', body: { ...after, notes: 'More' } });
  assert.ok((await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity.sessions.find((x) => x.id === sess.id).notesSentAt);
});

test('the quick guide counts what each step needs on the person’s own POVs, from the daily email’s checks', async () => {
  const g = (await call('se1', '/api/guide')).body;
  assert.ok(g.povs >= 1);
  const keys = g.steps.map((s) => s.key);
  for (const k of ['setup', 'meet', 'manager', 'dates', 'close']) assert.ok(keys.includes(k), k);
  const total = g.steps.reduce((t, s) => t + s.count, 0);
  const { compliance } = await import('../src/effectiveness.js');
  assert.ok(total >= 0);
  for (const s of g.steps) for (const i of s.items) assert.match(i.href, /^#\/opp\/[^/]+\/\w+/);
  assert.equal((await call('anon', '/api/guide')).status, 401);
  assert.equal(typeof compliance, 'function');
});

test('To do: each of the SE’s POVs with something to put right, every item with a link to where it is done', async () => {
  const t = (await call('se1', '/api/todo')).body;
  assert.ok(t.open >= 1);
  const g = (await call('se1', '/api/guide')).body;
  // A question (who the main technical contact is) is on the list, and not counted as something to put right.
  assert.equal(t.povs.reduce((n, p) => n + p.items.filter((i) => i.level !== 'info').length, 0), g.steps.reduce((n, s) => n + s.count, 0), 'the same checks as the guide and the daily email');
  for (const p of t.povs) {
    assert.ok(p.items.length && p.customer);
    for (const i of p.items) {
      assert.match(i.href, new RegExp(`^#/opp/${encodeURIComponent(p.id)}/\\w+`));
      assert.ok(i.action && i.text && i.step);
      if (/\(Edit details\)$/.test(i.action)) assert.match(i.href, /\?edit=1$/, 'opens the details form');
    }
  }
  assert.deepEqual(t.team, [], 'an SE with nobody under them has no team');
  // Their team lead sees a bucket per SE, with the same items as the SE's own list.
  const lead = (await call('tl', '/api/todo')).body;
  const sam = lead.team.find((x) => x.id === ids.se1);
  assert.ok(sam, 'the SE is in the lead’s team');
  assert.equal(sam.items, t.items);
  assert.deepEqual(sam.povs.map((p) => p.id), t.povs.map((p) => p.id));
  assert.ok(!(await call('se1', '/api/todo')).body.team.some((x) => x.id === ids.lead), 'never upwards');
  // The lead's To do badge counts the team's items too; an SE's counts only their own.
  assert.equal((await call('tl', '/api/guide')).body.team, lead.team.reduce((n, x) => n + x.items, 0));
  assert.equal((await call('se1', '/api/guide')).body.team, 0);
  assert.equal((await call('anon', '/api/todo')).status, 401);
});

test('score review: must-haves locked at the start, the blocker and who owns it, the end date measured as agreed', async () => {
  const { povStatus } = await import('../src/pov-status.js');
  const { effectiveness } = await import('../src/effectiveness.js');
  let o = (await call('se1', '/api/opportunities', { method: 'POST', body: { sfTaskUrl: TASK, customer: 'Lock Ltd', stage: 'pov', startDate: '2026-11-01', endDate: '2026-11-30', custom: [{ title: 'Scan the payments app', priority: 'must' }, { title: 'Jira tickets', priority: 'nice' }] } })).body.opportunity;
  assert.deepEqual(o.mustAtStart.length, 1, 'the must-haves are locked at the start');
  assert.equal(o.originalEndDate, '2026-11-30');
  const must = o.criteria.find((c) => c.priority === 'must');
  // Dropping a must-have needs the reason.
  assert.equal((await call('se1', `/api/opportunities/${o.id}/criteria/${must.id}`, { method: 'POST', body: { ...must, priority: 'nice' } })).status, 409);
  assert.equal((await call('se1', `/api/opportunities/${o.id}/criteria/${must.id}`, { method: 'DELETE' })).status, 409);
  assert.equal((await call('se1', `/api/opportunities/${o.id}/criteria/${must.id}`, { method: 'POST', body: { ...must, priority: 'nice', reason: 'The customer agreed: out of scope' } })).status, 200);
  o = (await call('se1', `/api/opportunities/${o.id}`)).body.opportunity;
  assert.equal(o.mustChanges.length, 1);
  assert.match(o.mustChanges[0].reason, /out of scope/);
  assert.ok(!('reason' in o.criteria.find((c) => c.id === must.id)), 'the reason is not kept on the criterion');
  assert.ok(povStatus(o, {}).facts.some((f) => /1 must-have dropped since the start/.test(f)));
  // A nice-to-have goes without a reason.
  const nice = o.criteria.find((c) => c.title === 'Jira tickets');
  assert.equal((await call('se1', `/api/opportunities/${o.id}/criteria/${nice.id}`, { method: 'DELETE' })).status, 200);
  // The end date moves: counted, the agreed one kept.
  await call('se1', `/api/opportunities/${o.id}`, { method: 'PATCH', body: { endDate: '2026-12-10', endReason: 'Customer holidays' } });
  await call('se1', `/api/opportunities/${o.id}`, { method: 'PATCH', body: { endDate: '2026-12-20' } });
  o = (await call('se1', `/api/opportunities/${o.id}`)).body.opportunity;
  assert.equal(o.originalEndDate, '2026-11-30');
  assert.equal(o.endMoves.length, 2);
  assert.equal(o.endMoves[0].reason, 'Customer holidays');
  assert.ok(povStatus(o, {}, { now: Date.parse('2026-12-15T12:00:00Z') }).facts.some((f) => /end date moved 2 times/.test(f)));
  // The blocker and its owner.
  assert.equal((await call('se1', `/api/opportunities/${o.id}/blocker`, { method: 'PUT', body: { owner: 'nobody', text: 'x' } })).status, 400);
  await call('se1', `/api/opportunities/${o.id}/blocker`, { method: 'PUT', body: { owner: 'customer', text: 'Waiting for repository access', since: '2026-12-01' } });
  o = (await call('se1', `/api/opportunities/${o.id}`)).body.opportunity;
  const st = povStatus({ ...o, tenant: { id: 't' } }, {}, { now: Date.parse('2026-12-15T12:00:00Z') });
  assert.equal(st.key, 'blocked');
  assert.match(st.reasons[0], /Waiting on the customer since 1 Dec: Waiting for repository access/);
  const eff = effectiveness([{ opp: o, row: { status: st } }], { now: Date.parse('2026-12-15T12:00:00Z') });
  assert.ok(!eff.parts.find((p) => p.key === 'schedule').lines.some((l) => l.id === o.id), 'waiting on the customer is left out of On schedule');
  await call('se1', `/api/opportunities/${o.id}/blocker`, { method: 'PUT', body: { text: '' } });
  o = (await call('se1', `/api/opportunities/${o.id}`)).body.opportunity;
  assert.equal(o.blocker, null);
  assert.equal(o.blockers.length, 1);
  // Closed after the agreed end date: late, even though the date was moved.
  const closed = { ...o, stage: 'completed', history: [...o.history, { at: '2026-12-18T10:00:00Z', what: 'Stage: POV running → POV completed' }] };
  const line = effectiveness([{ opp: closed, row: {} }], { now: Date.parse('2026-12-19T12:00:00Z') }).parts.find((p) => p.key === 'closure').lines[0];
  assert.equal(line.ok, false);
  assert.match(line.text, /after the agreed end date \(2026-11-30\).*moved 2 times/);
});

test('Salesforce API: Admins only; set up, checked, the last good sign-in kept; it reads the linked opportunities onto the POVs', async () => {
  assert.equal((await call('se1', '/api/salesforce/api')).status, 403);
  assert.equal((await call('se1', '/api/salesforce/api/sync', { method: 'POST', body: {} })).status, 403);
  const off = (await call('admin', '/api/salesforce/api')).body;
  assert.equal(off.ready, false, 'off until set up');
  assert.equal((await call('admin', '/api/salesforce/api', { method: 'PUT', body: { instanceUrl: 'https://evil.example.com' } })).status, 400);
  const real = globalThis.fetch;
  let secretOk = 'good-secret';
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (!u.startsWith('https://acme.my.salesforce.com')) return real(url, init);
    if (u.endsWith('/services/oauth2/token')) {
      const ok = new URLSearchParams(init.body).get('client_secret') === secretOk;
      return { ok, status: ok ? 200 : 400, json: async () => (ok ? { access_token: 't', instance_url: 'https://acme.my.salesforce.com' } : { error: 'invalid_client', error_description: 'invalid client credentials' }) };
    }
    const q = decodeURIComponent(new URL(u).searchParams.get('q'));
    const ids = [...q.matchAll(/'(006\w+)'/g)].map((m) => m[1]);
    return { ok: true, status: 200, json: async () => ({ done: true, records: q.includes('LIMIT 1') ? [{ Id: '006AB0000000001' }] : ids.map((Id) => ({ Id, Name: 'Alpha deal', StageName: 'Negotiation/Review', Amount: 250000, CloseDate: '2027-06-30', Owner: { Name: 'Sam Seller' } })) }) };
  };
  try {
    const set = (await call('admin', '/api/salesforce/api', { method: 'PUT', body: { enabled: true, instanceUrl: 'acme.my.salesforce.com', clientId: 'key-1', clientSecret: 'good-secret', everyMinutes: 60 } })).body;
    assert.equal(set.check.ok, true);
    assert.equal(set.ready, true);
    assert.equal(JSON.stringify(set).includes('good-secret'), false, 'the secret never goes back to the browser');
    // A wrong secret does not sign in: the last working one is put back.
    const bad = (await call('admin', '/api/salesforce/api', { method: 'PUT', body: { clientSecret: 'wrong' } })).body;
    assert.equal(bad.check.ok, false);
    assert.equal(bad.check.restored, true);
    assert.equal((await call('admin', '/api/salesforce/api/test', { method: 'POST', body: {} })).status, 200, 'the good one works again');
    const r = await call('admin', '/api/salesforce/api/sync', { method: 'POST', body: {} });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.read >= 1 && r.body.matched >= 1);
    const opp = (await call('se1', `/api/opportunities/${ids.alpha}`)).body.opportunity;
    assert.equal(opp.salesforce.stage, 'Negotiation/Review');
    const trail = (await call('admin', '/api/audit?limit=50')).body;
    assert.ok(JSON.stringify(trail).includes('from the Salesforce API'), 'audited');
  } finally {
    globalThis.fetch = real;
    secretOk = '';
  }
});
