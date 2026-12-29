// A POV added to Kendra long after its task started: the SE's reason and what happened in place of meetings and tenant,
// filled from the POV task's comments in the POV report, then marked done; or still running and followed as usual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lateOpen, readComments, readWrote, saveLate, wroteOf } from '../src/late-pov.js';
import { compliance } from '../src/effectiveness.js';
import { readTable, recordsOf } from '../src/salesforce.js';

const opp = (over = {}) => ({ stage: 'pov', createdAt: '2026-12-20T10:00:00Z', salesforce: { startDate: '2026-10-01', endDate: '2027-01-30' }, ...over });

test('late: added 14 days or more after its task started, or after it ended, with nothing followed in Kendra', () => {
  assert.ok(lateOpen(opp()));
  assert.ok(lateOpen(opp({ salesforce: { startDate: '2026-12-06' } })));
  assert.ok(!lateOpen(opp({ salesforce: { startDate: '2026-12-07' } })));
  assert.ok(lateOpen(opp({ salesforce: { startDate: '2026-12-10', endDate: '2026-12-19' } })), 'over before it was added');
  for (const over of [{ salesforce: null }, { salesforce: {} }, { tenant: {} }, { notes: [{ text: 'x' }] }, { sessions: [{ status: 'done' }] }, { stage: 'won' }, { stage: 'completed' }, { povCancel: {} }, { late: { track: {} } }, { insightsOff: true }]) assert.ok(!lateOpen(opp(over)), JSON.stringify(over));
  assert.ok(lateOpen(opp({ sessions: [{ status: 'planned', date: '2026-12-30' }] })), 'a meeting only planned is not following it');
});

test('the comments on the task: what they speak of, the reason, the result, and what is missing', () => {
  const full = readComments('Demo given on 3 Oct, then scanned 4 repositories and reviewed the findings with their team.\nThe POV stopped because the customer froze its budget for the year.');
  assert.deepEqual(full.topics, ['Meetings and demos', 'Scans and set-up', 'Results', 'Outcome']);
  assert.equal(full.reason, 'The POV stopped because the customer froze its budget for the year.');
  assert.ok(full.enough);
  assert.equal(full.result, '', 'no result is made up');
  assert.deepEqual(readComments('Scans ran on every repository and the POV was successful, all reviewed with the team').missing, ['the reason']);
  assert.equal(readComments('POV successful, scans reviewed').result, 'successful');
  assert.equal(readComments('The POV was not successful').result, 'unsuccessful');
  assert.equal(readComments('Success criteria to be agreed').result, '');
  assert.deepEqual(readComments('POC').missing, ['what happened', 'the reason']);
  assert.equal(readComments(undefined).inReport, false);
  assert.equal(readComments('').inReport, true);
});

test('no comments on the task: the notes of Technical status, without the status line; Success Criteria Met gives the result', () => {
  for (const t of ['Demo✅ POV✅ APMA N/A\n15Dec26 AB: POC completed, under final negotiation', 'Demo? POV? APMA ? AIT&R?DA? 15Dec26 AB: POC completed, under final negotiation']) assert.deepEqual(wroteOf({ techStatus: t }), { text: '15Dec26 AB: POC completed, under final negotiation', from: 'tech' }, t);
  assert.equal(wroteOf({ techStatus: 'Demo? INF?AI🕓T&R?DA?RFP🕓 AB- 15Dec26- POC completed' }).text, 'AB- 15Dec26- POC completed');
  assert.equal(wroteOf({ techStatus: 'Demo✅ POV🕓' }).text, '', 'marks alone say nothing');
  assert.equal(wroteOf({ taskComments: 'Closed with them', techStatus: 'Something else entirely here' }).from, 'comments');
  const r = readWrote({ techStatus: '15Dec26 AB: POC completed, under final negotiation with their buyer', successMet: 'Yes' });
  assert.deepEqual([r.result, r.missing], ['successful', ['the reason']]);
  assert.equal(readWrote({ successMet: 'No' }).result, 'unsuccessful');
});

test('an .xls export (an HTML table) keeps the status marks and the ampersands', async () => {
  const html = '<table><tr><th>Opp ID</th><th>Technical status and next steps</th></tr><tr><td>006AB000009ZZZZYA4</td><td>AI&#128339;T&amp;R? done &amp;lt;ok</td></tr></table>';
  assert.equal(recordsOf(await readTable(Buffer.from(html), { name: 'r.xls' })).records[0].techStatus, 'AI🕓T&R? done &lt;ok');
});

test('the POV report’s Comments column: the POC task’s, never another task’s; the full one first', () => {
  const head = ['Opp ID', 'Subject', 'Start Date', 'Status', 'Comments', 'Full Comments'];
  const id = '006AB000009ZZZZYA4';
  assert.equal(recordsOf([head, [id, 'POC', '10/1/2026', 'Completed', 'Short…', 'Short and the rest'], [id, 'Demo', '11/1/2026', 'Completed', 'Demo words', 'Demo words']]).records[0].taskComments, 'Short and the rest');
  assert.ok(!('taskComments' in recordsOf([head, [id, 'Demo', '11/1/2026', 'Completed', 'Demo words', 'Demo words']]).records[0]));
});

test('only that is asked of it, with what the manager asked; done needs the reason, what happened and the result', () => {
  const o = opp({ customer: 'Northwind', managerNotes: [{ id: 'n', text: 'Call them', done: false }] });
  assert.deepEqual(compliance(o).map((i) => i.key).sort(), ['late-pov', 'manager-n']);
  assert.throws(() => saveLate(structuredClone(o), { complete: true, reason: 'budget' }, { id: 'u' }), /the reason, what happened.*successful/);
  saveLate(o, { complete: true, reason: 'It ended before Kendra', happened: 'Scanned four repositories and reviewed the findings.', result: 'successful' }, { id: 'u', name: 'Sam' });
  assert.deepEqual(compliance({ ...o, stage: 'completed', managerNotes: [] }), []);
});

test('end to end: read from Salesforce, marked done, the manager told; another still running is followed as usual', async (t) => {
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-late-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => {
    app.server.close();
    app.stop?.();
  });
  const base = `http://127.0.0.1:${app.server.address().port}/api`;
  const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
  const cookie = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) })).headers.get('set-cookie').split(';')[0];
  const call = async (p, method = 'GET', body) => {
    const r = await fetch(base + p, { method, headers: { ...H, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10).replace(/^(\d+)-(\d+)-(\d+)$/, '$2/$3/$1');
  const make = async (n, comments) => {
    const sf = `006AB00000${n}LATEYA4`;
    const id = (await call('/opportunities', 'POST', { customer: `Northwind ${n}`, stage: 'pov', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${sf}/view` })).body.opportunity.id;
    const csv = [['Opp ID', 'Account name', 'Opportunity Name', 'Subject', 'Start Date', 'End Date', 'Stage', 'Status', 'Full Comments'], [sf, 'Northwind', `Northwind ${n}`, 'POC', day(-60), day(-20), 'Technical Validation', 'Completed', comments]].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    assert.equal((await fetch(`${base}/salesforce/import`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': 'POV report.csv', 'Content-Type': 'text/csv', Cookie: cookie }, body: csv })).status, 200);
    return id;
  };
  const items = async (id) => (await call('/todo')).body.povs.find((p) => p.id === id)?.items ?? [];
  const words = 'Scanned four repositories and reviewed the findings. It stopped because the customer had no budget.';
  const a = await make(1, words);
  assert.deepEqual((await items(a)).map((i) => i.key), ['late-pov']);
  assert.match((await items(a))[0].text, /Kendra read what you wrote in Salesforce/);
  let d = (await call(`/opportunities/${a}`)).body;
  assert.ok(d.late.open && d.late.read.enough);
  assert.equal(d.late.comments, words);
  assert.equal((await call(`/opportunities/${a}/late`, 'POST', { happened: words, reason: d.late.read.reason, complete: true })).status, 400, 'the result is asked for');
  assert.equal((await call(`/opportunities/${a}`)).body.late.happened, undefined, 'what is refused is not half saved');
  assert.equal((await call(`/opportunities/${a}/late`, 'POST', { happened: words, reason: d.late.read.reason, result: 'unsuccessful', complete: true })).status, 200);
  d = (await call(`/opportunities/${a}`)).body;
  assert.deepEqual([d.opportunity.stage, d.opportunity.povResult, d.late.open], ['completed', 'unsuccessful', false]);
  assert.deepEqual(await items(a), [], 'nothing more is asked of it');
  assert.match(JSON.stringify((await call('/audit')).body), /Marked done, added late/);

  const b = await make(2, '');
  assert.match((await items(b))[0].action, /Give the reason and say what happened/);
  assert.equal((await call(`/opportunities/${b}/late`, 'POST', { track: true })).status, 200);
  assert.ok((await items(b)).some((i) => i.key === 'tenant'));
  assert.equal((await call(`/opportunities/${b}`)).body.late, null);
});
