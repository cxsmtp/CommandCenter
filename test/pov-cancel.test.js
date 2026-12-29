// The POV task cancelled in Salesforce: the trial looked up, users outside Checkmarx disabled while it runs, the SE's
// explanation, and who may cancel the POV: Kendra once Salesforce closed or omitted the opportunity, else a manager.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apiKeyFor } from '../scripts/mock-cx.mjs';
import { T, startCx } from './fake-cx-light.mjs';
import { cancelStep, caseNeeded, checkCaseUrl, missingOf, sfOver, trialOf } from '../src/pov-cancel.js';
import { recordsOf } from '../src/salesforce.js';

const now = Date.parse('2027-01-20T10:00:00Z');
const CASE = 'https://northwind.lightning.force.com/lightning/r/Case/500AB000001abcdYAA/view';

test('the trial: connected or in the trials report, running, expired, stopped or never created', () => {
  const st = (opp, life, row) => trialOf(opp, life, row, now).state;
  const live = { start: '2026-12-20', end: '2027-02-01', answering: true, gone: false };
  assert.equal(st({ tenant: {} }, live), 'active');
  assert.equal(st({ tenant: {} }, { ...live, end: '2027-01-19' }), 'expired');
  assert.equal(st({ tenant: {} }, { ...live, end: '2027-01-20' }), 'active', 'its last day still counts');
  assert.equal(st({ tenant: {} }, { ...live, answering: false, gone: true }), 'stopped');
  assert.equal(st({ tenant: {} }, { ...live, answering: false }), 'unknown', 'a refused key is not a stopped trial');
  assert.equal(st({}, null, null), 'none');
  for (const [s, want] of [['In Process', 'active'], ['Expired', 'expired'], ['Not Started', 'none'], ['', 'none'], ['Completed', 'stopped'], ['Something new', 'unknown']]) assert.equal(st({}, null, { trialStatus: s }), want, s);
  assert.deepEqual(['active', 'stopped', 'unknown', 'expired', 'none'].map((s) => caseNeeded({ state: s })), [true, true, true, false, false]);
});

test('over in Salesforce: closed, lost, omitted, by the stage or the forecast', () => {
  for (const sf of [{ stage: 'Closed Lost' }, { stage: 'Closed Won' }, { stage: 'Omitted' }, { stage: 'Negotiation', forecast: 'Omitted' }, { stage: 'Stage zero Disqualified' }]) assert.ok(sfOver(sf), JSON.stringify(sf));
  for (const sf of [null, { stage: 'Technical Validation', forecast: 'Pipeline' }, {}]) assert.ok(!sfOver(sf));
});

test('only a fresh read starts it, never on a POV that is over, and not again from before it was revived', () => {
  const sf = { taskStatus: 'Cancelled', importedAt: '2027-01-20T09:00:00Z' };
  assert.equal(cancelStep({ stage: 'pov', salesforce: sf }, now), 'start');
  assert.equal(cancelStep({ stage: 'pov', salesforce: { ...sf, importedAt: '2027-01-18T09:00:00Z' } }, now), '');
  assert.equal(cancelStep({ stage: 'won', salesforce: sf }, now), '');
  assert.equal(cancelStep({ stage: 'pov', salesforce: sf, revivals: [{ revivedAt: '2027-01-20T09:30:00Z' }] }, now), '');
  assert.equal(cancelStep({ stage: 'pov', povCancel: {}, salesforce: { taskStatus: 'In Progress' } }, now), 'back');
  assert.equal(cancelStep({ stage: 'pov', povCancel: {}, salesforce: {} }, now), '', 'no status read says nothing');
});

test('a cancelled POC task does not speak for a POV that has another one', () => {
  const rows = (...s) => recordsOf([['Opp ID', 'Subject', 'Start Date', 'Status'], ...s.map(([d, x]) => ['006AB000009ZZZZYA4', 'POC', d, x])]).records[0].taskStatus;
  assert.equal(rows(['1/5/2027', 'In Progress'], ['1/9/2027', 'Cancelled']), 'In Progress');
  assert.equal(rows(['1/5/2027', 'Cancelled'], ['1/9/2027', 'Cancelled']), 'Cancelled');
});

test('the support case link is a case in Salesforce; the explanation says something', () => {
  assert.equal(checkCaseUrl(CASE), CASE);
  for (const v of ['case 123', 'http://northwind.my.salesforce.com/500AB000001abcd', 'https://salesforce.com.example.org/500AB000001abcd', 'https://northwind.lightning.force.com/lightning/r/Opportunity/006AB000009ZZZZYA4/view']) assert.throws(() => checkCaseUrl(v), v);
  assert.deepEqual(missingOf({}, { state: 'active' }), ['the support case link', 'the timeline', 'what happened']);
  assert.deepEqual(missingOf({ timeline: '2027-01-10 customer paused it', happened: 'The customer froze its budget for the year.' }, { state: 'expired' }), []);
});

// ——— End to end: an SE, their manager and a stand-in tenant ———
let cx;
let app;
let base;
let first;
const cookies = {};
const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
const call = async (who, p, method = 'GET', body) => {
  const r = await fetch(base + p, { method, headers: { ...H, Cookie: cookies[who] }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const login = async (who, email, password) => (cookies[who] = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email, password }) })).headers.get('set-cookie').split(';')[0]);
const HEAD = ['Opp ID', 'Account name', 'Opportunity Name', 'Subject', 'Start Date', 'End Date', 'Stage', 'Status'];
const read = async (id, status, stage = 'Technical Validation') => {
  const content = [HEAD, [id, 'Northwind', 'Northwind 2027', 'POC', '1/5/2027', '2/4/2027', stage, status]].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
  const r = await fetch(`${base}/salesforce/import`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': 'POV report.csv', 'Content-Type': 'text/csv', Cookie: cookies.admin }, body: content });
  assert.equal(r.status, 200);
};
const until = async (fn, what) => {
  for (let i = 0; i < 200; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail(`never: ${what}`);
};
const pov = async (who, id) => (await call(who, `/opportunities/${id}`)).body;
const make = async (n, more = {}) => {
  const sf = `006AB00000${n}CANXYA4`;
  const r = await call('se', '/opportunities', 'POST', { customer: `Northwind ${n}`, stage: 'pov', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${sf}/view`, sfTaskUrl: 'https://northwind.lightning.force.com/lightning/r/Task/00TAB000001abcdYAA/view', ...more });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.opportunity.id, sf };
};
const off = () => ['u-priya', 'u-sam', 'u-key', 'u-cx', 'u-svc'].filter((u) => T.enabled[u] === false);
const SAID = { timeline: '2027-01-05 the POV started\n2027-01-12 the customer paused it', happened: 'The customer froze its budget and stopped the evaluation.' };

before(async () => {
  cx = await startCx();
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-povcancel-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}/api`;
  await login('admin', 'admin@meridian.local', 'admin-password-123');
  const add = async (who, email, name, role, managerId) => {
    const r = await call('admin', '/users', 'POST', { email, name, role, password: 'long-password-1', ...(managerId ? { managerId } : {}) });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    await login(who, email, 'long-password-1');
    await call(who, '/me/password', 'POST', { current: 'long-password-1', next: 'long-password-2' });
    await login(who, email, 'long-password-2');
    return r.body.user.id;
  };
  const boss = await add('boss', 'tia@checkmarx.com', 'Tia Lead', 'team_lead');
  await add('se', 'sam@checkmarx.com', 'Sam Engineer', 'associate', boss);
});
after(() => {
  app?.server.close();
  app?.stop?.();
  cx?.server.close();
});

test('trial running: users outside Checkmarx disabled with the gate off, the case asked for, and only the manager cancels it', async () => {
  const { id, sf } = await make(1, { apiKey: apiKeyFor(cx.origin, 'northwind') });
  first = id;
  await app.monitor.refresh(id, { force: true });
  await read(sf, 'In Progress');
  assert.equal((await pov('se', id)).cancel, null);
  assert.deepEqual(off(), []);
  await read(sf, 'Cancelled');
  await until(() => off().length === 2, 'the customer’s users disabled');
  assert.deepEqual(off(), ['u-priya', 'u-sam'], 'not Checkmarx’s, not the service account, not the key’s own');
  let d = await pov('se', id);
  assert.ok(d.cancel.open && d.cancel.caseNeeded && d.cancel.canExplain && !d.cancel.canCancel);
  assert.equal(d.cancel.trial.state, 'active');
  const items = (await call('se', '/todo')).body.povs.find((p) => p.id === id).items;
  assert.deepEqual(items.map((i) => i.key), ['pov-cancel'], 'nothing else is asked of it');
  assert.match(items[0].text, /still active/);

  // Not around it: no close, no override, by the SE.
  for (const stage of ['cancelled', 'lost', 'completed']) assert.equal((await call('se', `/opportunities/${id}`, 'PATCH', { stage })).status, 409, stage);
  assert.equal((await call('se', `/opportunities/${id}/sfdc/override`, 'POST', { reason: 'They still need it for a few days', until: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) })).status, 403);
  const path_ = `/opportunities/${id}/pov-cancel`;
  const short = await call('se', path_, 'POST', { ...SAID, complete: true });
  assert.equal(short.status, 400);
  assert.match(short.body.error, /support case link/);
  assert.equal((await pov('se', id)).cancel.happened, undefined, 'what is refused is not half saved');
  assert.equal((await call('boss', `${path_}/approve`, 'POST', { read: 'x' })).status, 409, 'nothing to read yet');
  assert.equal((await call('se', path_, 'POST', { ...SAID, caseUrl: CASE, complete: true })).status, 200);
  d = await pov('boss', id);
  assert.equal(d.opportunity.stage, 'pov', 'the opportunity is open in Salesforce: the POV stays open');
  assert.ok(d.cancel.canCancel);
  assert.equal((await call('se', `${path_}/approve`, 'POST', { read: d.cancel.explainedAt })).status, 403);
  // Sent back, explained again, read, cancelled.
  assert.equal((await call('boss', `${path_}/return`, 'POST', { note: 'Who at the customer decided?' })).status, 200);
  assert.match((await call('se', '/todo')).body.povs.find((p) => p.id === id).items[0].text, /Sent back by Tia Lead/);
  assert.equal((await call('se', path_, 'POST', { happened: 'Their CISO froze the budget and stopped the evaluation.', complete: true })).status, 200);
  assert.equal((await call('boss', `${path_}/approve`, 'POST', { read: d.cancel.explainedAt })).status, 409, 'the earlier explanation is not the one to approve');
  d = await pov('boss', id);
  assert.equal((await call('boss', `${path_}/approve`, 'POST', { read: d.cancel.explainedAt })).status, 200);
  d = await pov('se', id);
  assert.equal(d.opportunity.stage, 'cancelled');
  assert.match(d.opportunity.outcome.reason, /CISO froze the budget/);
  // Closed, and the tenant stays closed at the next check.
  await read(sf, 'Cancelled');
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(off(), ['u-priya', 'u-sam']);
  const log = JSON.stringify((await call('admin', '/audit')).body);
  for (const w of [/disabled 2 customer user\(s\)/, /sent the cancelled POV’s explanation back/, /POV cancelled \(the SE’s explanation read\)/]) assert.match(log, w);
  // Revived: its users are enabled again, and the same old read does not start it over.
  const back = await call('se', `/opportunities/${id}`, 'PATCH', { stage: 'pov' });
  assert.equal(back.status, 200, JSON.stringify(back.body));
  await until(() => off().length === 0, 'users enabled again');
  assert.equal((await pov('se', id)).cancel, null);
});

test('the task taken up again in Salesforce: the POV goes on, its users are enabled', async () => {
  // The stand-in is one tenant: the first POV gives it up.
  assert.equal((await call('admin', `/opportunities/${first}/tenant`, 'DELETE')).status, 200);
  const { id, sf } = await make(2, { apiKey: apiKeyFor(cx.origin, 'northwind') });
  await app.monitor.refresh(id, { force: true });
  await read(sf, 'Cancelled');
  await until(() => off().length === 2, 'disabled');
  await read(sf, 'In Progress');
  await until(() => off().length === 0, 'enabled');
  const d = await pov('se', id);
  assert.equal(d.cancel, null);
  assert.equal(d.opportunity.stage, 'pov');
});

test('no trial: no case asked for; closed in Salesforce before or after the explanation, Kendra cancels the POV', async () => {
  const a = await make(3);
  await read(a.sf, 'Cancelled', 'Closed Lost');
  await until(async () => (await pov('se', a.id)).cancel, 'seen');
  let d = await pov('se', a.id);
  assert.equal(d.opportunity.stage, 'pov', 'not before the SE explained it');
  assert.equal(d.cancel.trial.state, 'none');
  assert.equal(d.cancel.caseNeeded, false);
  const r = await call('se', `/opportunities/${a.id}/pov-cancel`, 'POST', { ...SAID, complete: true });
  assert.equal(r.body.opportunity.stage, 'cancelled');

  const b = await make(4);
  await read(b.sf, 'Cancelled');
  await until(async () => (await pov('se', b.id)).cancel, 'seen');
  await call('se', `/opportunities/${b.id}/pov-cancel`, 'POST', { ...SAID, complete: true });
  assert.equal((await pov('se', b.id)).opportunity.stage, 'pov');
  await read(b.sf, 'Cancelled', 'Omitted');
  await until(async () => (await pov('se', b.id)).opportunity.stage === 'cancelled', 'cancelled by Kendra');
  assert.equal((await pov('se', b.id)).cancel.done.how, 'salesforce');
});

test('the trial expired: logged by itself, no case asked for, the SE explains', async () => {
  const { id, sf } = await make(5);
  const content = [['Trial Status', 'Opportunity ID', 'Account Name', 'Opportunity Name', 'Stage'], ['Expired', sf, 'Northwind 5', 'Northwind 2027', 'Technical Validation']].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
  const up = await fetch(`${base}/salesforce/import`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': 'Trials report.csv', 'Content-Type': 'text/csv', Cookie: cookies.admin }, body: content });
  assert.equal(up.status, 200, await up.text());
  await read(sf, 'Cancelled');
  await until(async () => (await pov('se', id)).cancel?.expiredSeen, 'the expiry logged');
  const d = await pov('se', id);
  assert.equal(d.cancel.trial.state, 'expired');
  assert.equal(d.cancel.caseNeeded, false);
  assert.ok(d.opportunity.history.some((h) => /The trial expired/.test(h.what)));
  assert.match((await call('se', '/todo')).body.povs.find((p) => p.id === id).items[0].text, /the trial expired/);
});
