// A POV's troubleshooting: the reports now against what Kendra holds, why they differ, the POV's own log, one file.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';

process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
const { createApp } = await import('../src/server.js');
const { diagnose, readOne } = await import('../src/troubleshoot.js');
const { id18 } = await import('../src/salesforce.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trouble-'));
const app = createApp({ dataDir: dir, startBackground: false });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}/api`;
after(async () => {
  await app.close?.();
  app.server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
const login = async (email, password) => (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email, password }) })).headers.get('set-cookie').split(';')[0];
const admin = await login('admin@meridian.local', 'admin-password-123');
const call = async (p, method = 'GET', body, cookie = admin) => {
  const res = await fetch(base + p, { method, headers: { ...H, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const upload = (name, text) => fetch(`${base}/salesforce/import`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': encodeURIComponent(name), 'Content-Type': 'text/csv', Cookie: admin }, body: text });

const id15 = '006AB000004TrbL';
const id = id18(id15);
const HEAD = 'Opp ID,Account name,Opportunity Name,Subject,Status,Stage,Start Date,End Date,Classic URL,Extra column';
const row = (o = {}) => [o.id ?? id, 'Northwind Trouble', 'Northwind Trouble', o.subject ?? 'POC', o.status ?? 'In Progress', 'Technical Validation', '12/1/2026', '1/20/2027', o.task ?? 'https://northwind.my.salesforce.com/00TAB000004TrbL', 'x'].join(',');
const csv = (...rows) => [HEAD, ...rows].join('\n');
await call('/meddic-gate', 'PUT', { reports: { pov: { url: 'https://northwind.lightning.force.com/lightning/r/Report/00OAB000001PovR/view', param: 'fv1' } } });
const oid = (await call('/opportunities', 'POST', { customer: 'Northwind Trouble', stage: 'technical', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${id15}/view` })).body.opportunity.id;
const say = (r) => r.body.findings.map((f) => f.text).join('\n');
const run = (reports, extra = {}) => call(`/opportunities/${oid}/sf-check`, 'POST', { reports, screen: 'SFDC data\nNothing yet', lines: [{ at: '2026-12-29T10:00:00.000Z', text: 'step one' }], ...extra });

test('the plan asks both reports by the 18-character ID; a report with no link says so', async () => {
  const p = (await call(`/opportunities/${oid}/sf-check`)).body;
  assert.equal(p.sfId, id);
  assert.match(p.reports[0].download, new RegExp(id));
  assert.match(p.reports[1].why, /No link to the MEDDIC report/);
});

test('a POC task in Salesforce that Kendra does not have: said, field by field, and nothing is changed', async () => {
  const r = await run({ pov: { ok: true, text: csv(row()) } });
  assert.equal(r.status, 200);
  assert.match(say(r), /The POC task is in Salesforce \(POC, In Progress\), but Kendra does not have it/);
  assert.equal(r.body.compare.find((c) => c.field === 'POC task').why, 'No report row was ever put on this POV.');
  assert.equal((await call(`/opportunities/${oid}`)).body.opportunity.salesforce ?? null, null, 'it only looks');
  const zip = await JSZip.loadAsync(Buffer.from(r.body.zip, 'base64'));
  assert.deepEqual(Object.keys(zip.files), ['1 Summary.txt', '2 On the screen.txt', '3 What Kendra holds.json', '4 Kendra log.txt', '5 POV report.csv']);
  const sum = await zip.file('1 Summary.txt').async('string');
  assert.match(sum, /new columns, kept by their own name: Extra column/);
  assert.match(sum, /≠ POV report · POC task\n {4}Salesforce: POC\n {4}Kendra: {5}—/);
  assert.match(await zip.file('2 On the screen.txt').async('string'), /Nothing yet/);
  assert.match(await zip.file('4 Kendra log.txt').async('string'), /this read: step one/);
});

test('why a report gives nothing: no row, no POC task, no task column, not the report', async () => {
  assert.match(say(await run({ pov: { ok: true, text: `${HEAD}\n` } })), new RegExp(`asked for ${id} and gave no row`));
  assert.match(say(await run({ pov: { ok: true, text: csv(row({ subject: 'Demo' })) } })), /no POC task on it\. Tasks in the report: Demo \(In Progress\)/);
  assert.match(say(await run({ pov: { ok: true, text: csv(row({ task: '' })) } })), /holds no task ID/);
  assert.match(say(await run({ pov: { ok: true, text: '<html><body>Log in</body></html>' } })), /not with the report/);
  assert.match(say(await run({ pov: { ok: false, why: 'The helper is not here.' } })), /not read now\. The helper is not here/);
  const other = csv(row({ id: id18('006AB000009OthR') }));
  assert.match(say(await run({ pov: { ok: true, text: other } })), /1 row came back, none for this opportunity/);
});

test('after the import: all the same, and the POV’s own log says what each read did', async () => {
  assert.equal((await upload('POV report.csv', csv(row()))).status, 200);
  assert.match(say(await run({ pov: { ok: true, text: csv(row()) } })), /everything Kendra reads from it is the same/);
  const r = await run({ pov: { ok: true, text: csv(row({ status: 'Completed' })) } });
  assert.match(r.body.compare.find((c) => c.field === 'POC task status').why, /Kendra read it .* from POV report\.csv; Salesforce says something else now/);
  await call('/salesforce/log', 'POST', { noRow: [{ kind: 'pov', ids: [oid, 'nope'] }], lines: [] });
  const zip = await JSZip.loadAsync(Buffer.from((await run({})).body.zip, 'base64'));
  const text = await zip.file('4 Kendra log.txt').async('string');
  assert.match(text, new RegExp(`POV report\\.csv \\(.*\\): row found by ID ${id}; POC task: POC · In Progress; `));
  assert.match(text, new RegExp(`asked for ${id}, no row came back`));
});

test('a Demo task made after the last read is said plainly; what the other report fills is no difference', async () => {
  const head = `${HEAD},Opportunity Type`;
  const file = (...rows) => [head, ...rows.map((r) => `${r},`)].join('\n');
  const demo = row({ subject: 'Demo', status: 'Completed', task: 'https://northwind.my.salesforce.com/00TAB000004DemO' });
  // Read in a batch where only another opportunity has a Demo task: none on this one.
  await upload('POV report.csv', file(row(), row({ id: id18('006AB000009OthR'), subject: 'Demo' })));
  await upload('MEDDIC report.csv', 'Opportunity ID,Account Name,Opportunity Name,Type,Next Step,Customer Pain Points\n' + `${id},Northwind Trouble,Northwind Trouble,New Business,Go on,Slow scans`);
  let r = await run({ pov: { ok: true, text: file(row(), demo) } });
  assert.match(say(r), /The Demo task is in Salesforce now \(Demo · Completed\), but it was not in the last read .*Get Salesforce data brings it in/);
  const type = r.body.compare.find((c) => c.field === 'Type' && c.report === 'POV report');
  assert.equal(type.kendra, 'New Business');
  assert.equal(type.same, true);
  assert.match(type.why, /Kendra keeps what MEDDIC report\.csv had/);
  await upload('POV report.csv', file(row(), demo));
  r = await run({ pov: { ok: true, text: file(row(), demo) } });
  assert.match(say(r), /everything Kendra reads from it is the same/);
  const zip = await JSZip.loadAsync(Buffer.from(r.body.zip, 'base64'));
  const log = await zip.file('4 Kendra log.txt').async('string');
  assert.match(log, /Demo task: none in the report/);
  assert.match(log, /Demo task: Demo · Completed/);
});

test('a POV that is over says it is no longer updated', async () => {
  const opp = { id: 'x', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${id15}/view`, stage: 'completed' };
  const d = diagnose(opp, [await readOne('pov', { ok: true, text: csv(row()) }, opp)], { held: true });
  assert.ok(d.compare.some((c) => /The POV is over/.test(c.why)));
});

test('only who can edit the POV; no API key in the file', async () => {
  const made = await call('/users', 'POST', { name: 'Vera View', email: 'vera@checkmarx.com', role: 'associate', password: 'a-long-password-1' });
  assert.ok(made.status < 300, JSON.stringify(made.body));
  const vera = await login('vera@checkmarx.com', 'a-long-password-1');
  assert.ok([403, 404].includes((await call(`/opportunities/${oid}/sf-check`, 'GET', undefined, vera)).status));
  const zip = await JSZip.loadAsync(Buffer.from((await run({})).body.zip, 'base64'));
  assert.doesNotMatch(await zip.file('3 What Kendra holds.json').async('string'), /apiKey/);
});
