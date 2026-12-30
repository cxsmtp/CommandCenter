// A column added to a Salesforce report needs nobody to tell Kendra: a known field under another name is read as that
// field, a new one is kept by its own name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { recordsOf, mergeExtra, extraChanges } from '../src/salesforce.js';

const ID = '006AB000001TSKAYA4';
const one = (head, ...rows) => recordsOf([['Opportunity ID', ...head], ...rows.map((r) => [ID, ...r])]);

test('a renamed column is the field it was: other order, plural, the object or __c around it', () => {
  const { records: [r], extra } = one(['Bug Tracking (Other)', 'Repository Source', 'Task: IDE - Other', 'Champion (Potential)', 'Solution: Primary_Solution__c'], ['Jira Cloud', 'GitHub', 'Cursor', 'Ann Buyer', 'SAST']);
  assert.deepEqual([r.otherBugTracking, r.scm, r.otherIde, r.champion, r.primarySolution], ['Jira Cloud', 'GitHub', 'Cursor', 'Ann Buyer', 'SAST']);
  assert.deepEqual(extra, []);
});

test('a new column is kept by its name, dates as dates; IDs, doubles and money not in US dollars are not', () => {
  const { records: [r], extra } = one(['Stage', 'Opportunity Stage', 'Number of Developers', 'Renewal Review Date', 'Contact ID', 'Deal Value', 'Certificate', 'Competitor', 'ACV New Business', '__proto__'], ['Negotiation', 'Negotiation', '250', '25/03/2027', '003AB000001TSKAYA4', 'EUR 100,000', 'SOC 2', '-', '€ 5,000', 'x']);
  assert.deepEqual(extra, ['Number of Developers', 'Renewal Review Date', 'Certificate', 'Competitor']);
  assert.deepEqual(r.extra, { 'Number of Developers': { v: '250' }, 'Renewal Review Date': { v: '2027-03-25' }, Certificate: { v: 'SOC 2' }, Competitor: { v: '' } });
});

test('an amount whose currency is in a column of its own: kept in US dollars only, the currency column never', () => {
  assert.deepEqual(one(['Expected Revenue Currency', 'Expected Revenue'], ['USD', '1200']).extra, ['Expected Revenue']);
  assert.deepEqual(one(['Expected Revenue Currency', 'Expected Revenue'], ['EUR', '1200']).extra, []);
});

test('a new column of the task is never taken from a Demo task when there is no POC task', () => {
  const rows = [['Opportunity ID', 'Subject', 'Task Region', 'Segment'], [ID, 'POC', 'EMEA', 'Large'], [ID, 'Demo', 'APAC', 'Large'], ['006AB000002TSKBYA4', 'Demo', 'APAC', 'Small']];
  const [a, b] = recordsOf(rows).records;
  assert.deepEqual(a.extra, { 'Task Region': { v: 'EMEA', task: true }, Segment: { v: 'Large' } });
  assert.deepEqual(b.extra, { Segment: { v: 'Small' } });
});

test('two reports: each keeps its own, an empty one never wipes the other, one taken out of its report goes', () => {
  const a = mergeExtra(undefined, { Segment: { v: 'Large' }, Users: { v: '10' } }, 'pov');
  const b = mergeExtra(a, { Segment: { v: '' }, Region: { v: 'EMEA' } }, 'meddic');
  assert.deepEqual(Object.fromEntries(Object.entries(b).map(([k, x]) => [k, x.v])), { Segment: 'Large', Users: '10', Region: 'EMEA' });
  assert.deepEqual(Object.keys(mergeExtra(b, { Segment: { v: 'Large' } }, 'pov')).sort(), ['Region', 'Segment']);
  assert.equal(mergeExtra(b, undefined, 'pov'), b, 'the Salesforce API brings no such fields: nothing lost');
  assert.deepEqual(extraChanges(a, mergeExtra(a, { Segment: { v: 'Small' }, Users: { v: '10' }, New: { v: '1' } }, 'pov')), ['Segment: Large → Small']);
});

test('on the server: on the POV by itself, told once, and asked for in the weekly emails with one tap', async () => {
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-fields-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${app.server.address().port}/api`;
  const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
  try {
    H.Cookie = (await fetch(`${url}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) })).headers.get('set-cookie').split(';')[0];
    const call = async (p, method = 'GET', body) => (await fetch(url + p, { method, headers: H, body: body && JSON.stringify(body) })).json();
    const { opportunity: o } = await call('/opportunities', 'POST', { customer: 'Northwind A', stage: 'pov', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view` });
    const bring = (...rows) => fetch(`${url}/salesforce/import`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/octet-stream', 'X-File-Name': 'POV report.csv' }, body: rows.join('\n') }).then((r) => r.json());
    const head = 'Opportunity ID,Opportunity Name,Opportunity Owner,Opportunity Owner: Email,Subject,Status,Partner Tier,Budget Approved,Next Step';
    await bring(head, `${ID},Northwind A,Ann Owner,ann@northwind.example,POC,In Progress,Gold,,`);
    await bring(head, `${ID},Northwind A,Ann Owner,ann@northwind.example,POC,In Progress,Silver,,`);
    const { sf } = await call(`/opportunities/${o.id}/sfdc`);
    assert.deepEqual([sf.extra['Partner Tier'].v, sf.extra['Budget Approved'].v, sf.ownerEmail], ['Silver', '', 'ann@northwind.example']);
    assert.match(JSON.stringify(await call(`/opportunities/${o.id}`)), /Partner Tier: Gold → Silver/);
    assert.equal((await call('/notices')).items.filter((n) => /Partner Tier, Budget Approved/.test(n.text)).length, 1);
    let d = await call('/chase');
    const am = () => d.people.find((p) => p.kind === 'am');
    assert.equal(am().email, 'ann@northwind.example', 'the address comes from the report');
    assert.deepEqual(d.fields.map((f) => [f.label, f.filled, f.on, f.ask]), [['Budget Approved', 0, 1, ''], ['Partner Tier', 1, 1, '']]);
    assert.ok(!JSON.stringify(am()).includes('Budget Approved'), 'not asked until someone says so');
    await call('/chase/field', 'POST', { label: 'Budget Approved', ask: 'am' });
    d = await call('/chase');
    assert.ok(am().povs[0].items.some((i) => i.field === 'Budget Approved'));
    assert.ok((await call('/chase/field', 'POST', { label: 'constructor', ask: 'am' })).error);
  } finally {
    app.server.close();
    app.stop?.();
  }
});
