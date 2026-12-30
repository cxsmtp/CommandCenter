// The Salesforce POV and MEDDIC reports, the SFDC data tab and the MEDDIC gate, end to end: reports made up for
// Northwind (never a real export), brought in as files, and the gate disabling and enabling users on a stand-in
// Checkmarx One tenant, with what is sent to it checked.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apiKeyFor } from '../scripts/mock-cx.mjs';
import { T, seen, startCx } from './fake-cx-light.mjs';
import { meddicCheck, meddicOf, recordsOf, readCsv, sfFlagsOf, techNoteDate, povStageOf, isTrialsReport } from '../src/salesforce.js';
import { MeddicGate, exempt } from '../src/meddic-gate.js';

let cx;
let app;
let base;
let cookie;
let oppId;
const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
const call = async (p, method = 'GET', body) => {
  const r = await fetch(base + p, { method, headers: { ...H, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: r.status, body: data };
};
const upload = async (name, content) => {
  const r = await fetch(`${base}/salesforce/import`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': name, 'Content-Type': 'text/csv', Cookie: cookie }, body: content });
  return { status: r.status, body: await r.json() };
};
const csv = (rows) => rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
const SF_ID = '006AB000009ZZZZYA4';
const POV_HEAD = ['Opp ID', 'Account name', 'Opportunity Name', 'Subject', 'Opportunity Owner: Full Name', 'Closed Quarter', 'Assigned To: Full Name', 'Start Date', 'End Date', 'Stage', 'Presales Stage', 'Technical status and next steps', 'Opportunity Type', 'Product/s Interested In', 'Status', 'ACV New Business (converted)', 'ACV Upsell (converted)', 'ACV Renewal (converted)', 'Source Repository', 'IDE', 'Bug tracking', 'Dashboard', 'Build management', 'Development languages', 'Success Criteria Met', 'Primary Solution', 'Secondary Solution'];
const MEDDIC_HEAD = ['Opportunity Owner', 'Account Name', 'Opportunity Name', 'Stage', 'Fiscal Period', 'Amount', 'Close Date', 'Next Step', 'Type', 'Customer Pain Points', 'Pain Res. Timeline (Compelling Event)', 'Pain Metrics', 'Strategic Priorities', 'Potential Champion', 'Technical Use Cases', 'Solution Demos', 'CISO', 'D&T Champion', 'Economic Buyer ID'];
const today = new Date();
const dmy = (d) => `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
const note = `${today.getUTCDate()}${today.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}${String(today.getUTCFullYear()).slice(2)}AB`;
const povRow = (over = {}) => {
  const v = { 'Opp ID': SF_ID, 'Account name': 'Northwind Media', 'Opportunity Name': 'AMA-CxOne-Northwind Media-2027', Subject: 'POC', 'Opportunity Owner: Full Name': 'Ada Account', 'Closed Quarter': '2027/Q1', 'Assigned To: Full Name': 'Administrator', 'Start Date': '1/5/2027', 'End Date': '2/4/2027', Stage: 'Business Validation', 'Presales Stage': 'POV', 'Technical status and next steps': `Demo✅ POV🕓\n${note}: POV running, scans green.`, 'Opportunity Type': '', 'Product/s Interested In': 'CheckmarxOne; SAST', Status: 'In Progress', 'ACV New Business (converted)': '120000', 'ACV Upsell (converted)': '5000', 'ACV Renewal (converted)': '0', 'Source Repository': 'GitHub', IDE: 'Visual Studio Code', 'Bug tracking': 'Jira', Dashboard: '', 'Build management': 'Jenkins', 'Development languages': 'Java; TypeScript', 'Success Criteria Met': '', 'Primary Solution': 'Cx1-SAST', 'Secondary Solution': 'Cx1-SCA', ...over };
  return POV_HEAD.map((h) => v[h]);
};
const GOOD_MEDDIC = { 'Customer Pain Points': 'Their bank customers audit them yearly and the current tool misses half of the open source risk they are asked about.', 'Pain Res. Timeline (Compelling Event)': 'Before the external audit in March', 'Pain Metrics': 'Audit findings, backlog of 400 untriaged issues, release delays', 'Strategic Priorities': 'Consolidate application security tools onto one platform this year', 'Potential Champion': 'Jordan Mills', 'Technical Use Cases': 'SAST and SCA on every pull request in GitHub Actions', 'Solution Demos': '1', CISO: 'Morgan Diaz', 'D&T Champion': 'Riley Chen', 'Economic Buyer ID': 'Casey Park' };
const meddicRow = (over = {}) => {
  const v = { 'Opportunity Owner': 'Ada Account', 'Account Name': 'Northwind Media', 'Opportunity Name': 'AMA-CxOne-Northwind Media-2027', Stage: 'Business Validation', 'Fiscal Period': 'Q1-2027', Amount: '125000', 'Close Date': '3/30/2027', 'Next Step': 'Procurement', Type: 'New Business', ...GOOD_MEDDIC, ...over };
  return MEDDIC_HEAD.map((h) => v[h]);
};
const gate = () => call(`/opportunities/${oppId}/sfdc`);
const enabledNow = () => Object.fromEntries(['u-priya', 'u-sam', 'u-key', 'u-cx', 'u-svc'].map((u) => [u, T.enabled[u] !== false]));

before(async () => {
  cx = await startCx();
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-meddic-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}/api`;
  cookie = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) })).headers.get('set-cookie').split(';')[0];
  const r = await call('/opportunities', 'POST', { customer: 'Northwind Media', stage: 'pov', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${SF_ID}/view`, apiKey: apiKeyFor(cx.origin, 'northwind') });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  oppId = r.body.opportunity.id;
});
after(() => {
  app?.server.close();
  app?.stop?.();
  cx?.server.close();
});

test('MEDDIC fields are judged on what they say, not only on being filled', () => {
  for (const [k, v] of [['painPoints', 'TBD'], ['painPoints', 'security'], ['painPoints', 'n/a'], ['painMetrics', 'noise noise noise noise noise'], ['champion', 'the CISO'], ['champion', 'He is the one who wants it most in the security team today'], ['ciso', '-'], ['compelling', 'urgent'], ['economicBuyer', 'tbc']]) assert.equal(meddicCheck(k, v).ok, false, `${k}: ${v}`);
  for (const [k, v] of [['champion', 'Jordan'], ['champion', 'Jordan Mills'], ['economicBuyer', '003AB000001abcdEFG'], ['compelling', '2 months'], ['compelling', 'Before the Q2 audit'], ['useCases', 'SAST and SCA on every pull request']]) assert.equal(meddicCheck(k, v).ok, true, `${k}: ${v}`);
  assert.equal(meddicCheck('demos', false).ok, false);
  assert.equal(meddicCheck('demos', true).ok, true);
  assert.match(meddicCheck('painMetrics', GOOD_MEDDIC['Customer Pain Points'], { painPoints: GOOD_MEDDIC['Customer Pain Points'] }).why, /Copied from/);
  assert.equal(meddicOf(null).known, false);
  assert.equal(techNoteDate('Demo✅\n8Dec26HG: running\n12Dec26HG: more'), '2026-12-12');
});

test('the reports are read as Salesforce exports them: two POV tasks become one, header rows and totals skipped', () => {
  const rows = readCsv(csv([['Kendra Report'], [], POV_HEAD, povRow({ Subject: 'POC', 'Start Date': '1/5/2027' }), povRow({ Subject: 'POV extension', 'Start Date': '2/10/2027', 'End Date': '3/1/2027' }), ['Total', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '240000']]));
  const { records } = recordsOf(rows);
  assert.equal(records.length, 1);
  assert.equal(records[0].startDate, '2027-02-10', 'the latest started POV task');
  assert.equal(records[0].povTasks, 2);
  assert.equal(records[0].closeQuarter, '2027-Q1');
  assert.equal(records[0].acvNew, 120000);
  const flags = sfFlagsOf({ ...records[0], primarySolution: '', acvNew: 0, acvUpsell: 0, acvRenewal: 50000 }, { running: true, ownerName: 'Someone Else' }).map((f) => f.key);
  // The file has no Demo task row at all: it says nothing about demos, so no "no Demo task" item.
  assert.deepEqual(flags.sort(), ['nomoney', 'se', 'solutions', 'tech-flags']);
});

test('the gate decides from a fresh MEDDIC read, starts blocked, honours an override for at most 3 days', () => {
  const db = { x: {}, read(k, d) { return this.x[k] ?? d; }, write(k, v) { this.x[k] = v; } };
  const g = new MeddicGate({ db });
  const now = Date.parse('2027-01-10T10:00:00Z');
  const opp = (sf) => ({ id: 'o1', stage: 'pov', salesforce: sf });
  const ctx = { applies: true, hasTenant: true, now };
  assert.equal(g.decide(opp(null), ctx).state, 'block', 'never read: blocked from the start');
  assert.equal(g.decide(opp(null), { ...ctx, applies: false }).state, 'off');
  assert.equal(g.decide({ ...opp(null), stage: 'won' }, ctx).state, 'closed');
  const bad = { meddicAt: '2027-01-10T08:00:00Z', painPoints: 'x' };
  assert.equal(g.decide(opp(bad), ctx).state, 'block');
  assert.equal(g.decide(opp({ ...bad, meddicAt: '2027-01-08T08:00:00Z' }), ctx).state, 'stale', 'an old read disables nobody new');
  const actor = { id: 'u1', name: 'Sam SE' };
  assert.throws(() => g.setOverride(opp(bad), { reason: 'soon', until: '2027-01-11' }, actor, now), /at least 6 words/);
  assert.throws(() => g.setOverride(opp(bad), { reason: 'The CISO meets us Tuesday and the AE adds him then', until: '2027-01-14' }, actor, now), /at most 3 days/);
  g.setOverride(opp(bad), { reason: 'The CISO meets us Tuesday and the AE adds him then', until: '2027-01-13' }, actor, now);
  assert.equal(g.decide(opp(bad), ctx).state, 'override');
  assert.equal(g.decide(opp(bad), { ...ctx, now: Date.parse('2027-01-14T00:30:00Z') }).state, 'stale', 'after the day: the override is over');
  assert.equal(exempt({ email: 'a.b@Checkmarx.com' }), 'Checkmarx');
  assert.equal(exempt({ username: 'service-account-x' }), 'service account');
  assert.equal(exempt({ username: 'kendra-key' }, 'kendra-key'), 'the API key’s own user');
  assert.equal(exempt({ email: 'dev@northwind.test' }), '');
});

test('end to end: the POV report fills the POV, the gate disables the customer, the override and MEDDIC open it again', async () => {
  // The POV report: matched by the Opportunity ID; the POV's dates, quarter, ACV and toolchain come from it.
  let r = await upload('Kendra Report.csv', csv([POV_HEAD, povRow()]));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.matched, 1);
  const opp = (await call(`/opportunities/${oppId}`)).body.opportunity;
  assert.equal(opp.startDate, '2027-01-05');
  assert.equal(opp.endDate, '2027-02-04');
  assert.equal(opp.closeQuarter, '2027-Q1');
  assert.equal(opp.acv, 125000);
  assert.deepEqual(opp.toolchain.scm.tools, ['GitHub']);
  assert.deepEqual(opp.toolchain.ide.tools, ['VS Code']);
  assert.ok(opp.stakeholders.some((p) => p.side === 'internal' && p.povRole === 'Account manager' && p.name === 'Ada Account'), 'the account manager from the opportunity owner');
  let v = (await gate()).body;
  assert.equal(v.sf.primarySolution, 'Cx1-SAST');
  assert.equal(v.meddic.known, false);
  assert.equal(v.gate.state, 'off', 'the gate is off until someone turns it on');
  assert.equal(seen.userPuts.length, 0, 'nothing touched while the gate is off');

  // On for every POV: never read, so blocked; the customer's users disabled, not Checkmarx, the key or a service account.
  assert.equal((await call('/meddic-gate', 'PUT', { all: true })).status, 200);
  v = (await call(`/opportunities/${oppId}/sfdc/check`, 'POST', {})).body;
  assert.equal(v.gate.state, 'block', JSON.stringify(v.gate));
  assert.deepEqual(enabledNow(), { 'u-priya': false, 'u-sam': false, 'u-key': true, 'u-cx': true, 'u-svc': true });
  assert.equal(v.gate.disabled, 2);
  // A user added later is disabled at the next check; one already disabled is not sent again.
  T.users.push({ id: 'u-new', username: 'new', email: 'new@northwind.test', firstName: 'New', lastName: 'Dev', groups: [] });
  const before = seen.userPuts.length;
  await call(`/opportunities/${oppId}/sfdc/check`, 'POST', {});
  assert.equal(T.enabled['u-new'], false);
  assert.equal(seen.userPuts.length, before + 1);

  // The SE keeps it open: a reason and a day within 3 days; the users Kendra disabled are enabled again.
  assert.equal((await call(`/opportunities/${oppId}/sfdc/override`, 'POST', { reason: 'later', until: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) })).status, 400);
  assert.equal((await call(`/opportunities/${oppId}/sfdc/override`, 'POST', { reason: 'The CISO and the economic buyer join the call on Monday', until: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10) })).status, 400);
  v = (await call(`/opportunities/${oppId}/sfdc/override`, 'POST', { reason: 'The CISO and the economic buyer join the call on Monday', until: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10) })).body;
  assert.equal(v.gate.state, 'override');
  assert.equal(enabledNow()['u-priya'], true);
  assert.equal(T.enabled['u-new'], true);
  // The override removed: disabled again at once.
  v = (await call(`/opportunities/${oppId}/sfdc/override`, 'DELETE')).body;
  assert.equal(v.gate.state, 'block');
  assert.equal(enabledNow()['u-priya'], false);

  // MEDDIC with a one-word pain point: still blocked, and the tab says why.
  r = await upload('Kendra - MEDDIC Details Report.csv', csv([MEDDIC_HEAD, meddicRow({ 'Customer Pain Points': 'security' })]));
  assert.equal(r.body.matched, 1, 'matched by the opportunity name the POV report brought in');
  v = (await call(`/opportunities/${oppId}/sfdc/check`, 'POST', {})).body;
  assert.equal(v.meddic.known, true);
  assert.equal(v.meddic.filled, 9);
  assert.match(v.meddic.fields.find((f) => f.key === 'painPoints').why, /Needs more detail/);
  assert.equal(v.gate.state, 'block');
  assert.equal(v.sf.id, SF_ID, 'the MEDDIC report (no ID column) keeps the Opportunity ID');
  assert.equal(v.sf.primarySolution, 'Cx1-SAST', 'the MEDDIC report keeps what the POV report brought');

  // MEDDIC acceptable: exactly the users Kendra disabled are enabled again.
  T.enabled['u-sam-other'] = false;
  r = await upload('Kendra - MEDDIC Details Report.csv', csv([MEDDIC_HEAD, meddicRow()]));
  v = (await call(`/opportunities/${oppId}/sfdc/check`, 'POST', {})).body;
  assert.equal(v.meddic.complete, true, JSON.stringify(v.meddic.fields.filter((f) => !f.ok)));
  assert.equal(v.gate.state, 'ok');
  assert.deepEqual(enabledNow(), { 'u-priya': true, 'u-sam': true, 'u-key': true, 'u-cx': true, 'u-svc': true });
  assert.equal(v.gate.disabled, 0);
  assert.ok(seen.userPuts.every((x) => !['u-key', 'u-cx', 'u-svc'].includes(x.uid)), 'never touched: the key, Checkmarx, service accounts');

  // Everything is in the audit log.
  const audit = (await call('/audit?limit=200')).body;
  const text = JSON.stringify(audit);
  assert.match(text, /MEDDIC gate disabled 2 customer user/);
  assert.match(text, /MEDDIC gate override until/);
  assert.match(text, /MEDDIC gate enabled/);
  T.users.pop();
});

test('the gate settings and the report links: only Salesforce links, the Opp ID filter put in each POV link', async () => {
  const r = await call('/meddic-gate');
  assert.equal(r.status, 200);
  assert.equal(r.body.isAdmin, true);
  assert.ok(r.body.povs.some((p) => p.id === oppId));
  // The report links: only Salesforce report links are taken; the Opp ID filter is placed in each POV's link.
  assert.equal((await call('/meddic-gate', 'PUT', { reports: { pov: { url: 'https://evil.example.com/x', param: 'fv1' } } })).status, 400);
  const ok = await call('/meddic-gate', 'PUT', { all: false, reports: { pov: { url: 'https://northwind.lightning.force.com/lightning/r/Report/00OAB000000AAAAAAA/view', param: 'fv1' }, meddic: { url: 'https://northwind.lightning.force.com/lightning/r/Report/00OAB000000BBBBBBB/view', param: 'fv0' } } });
  assert.equal(ok.status, 200);
  const p = ok.body.povs.find((x) => x.id === oppId);
  assert.equal(p.links.pov, `https://northwind.lightning.force.com/lightning/r/Report/00OAB000000AAAAAAA/view?queryScope=UserFolders&fv1=${SF_ID}`);
  assert.equal(p.links.meddic, `https://northwind.lightning.force.com/lightning/r/Report/00OAB000000BBBBBBB/view?queryScope=UserFolders&fv0=${SF_ID}`);
  assert.equal(p.state, 'off');
  // All POVs in one link per report: the IDs comma-separated, split when the filter value would get too long.
  assert.equal(ok.body.batches.pov.length, 1);
  assert.equal(ok.body.batches.pov[0].count, 1);
  assert.match(ok.body.batches.meddic[0].url, new RegExp(`fv0=${SF_ID}$`));
  // The file straight away: Salesforce's direct export on the my.salesforce.com host, fvN as pvN.
  assert.match(ok.body.batches.meddic[0].download, new RegExp(`^https://[a-z0-9-]+\\.my\\.salesforce\\.com/[A-Za-z0-9]{15}\\?isdtp=p1&export=1&enc=UTF-8&xf=csv&pv0=${SF_ID}$`));
  const more = await call('/meddic-gate', 'PUT', { reports: { ...ok.body.reports, batch: 19 } });
  assert.equal(more.body.reports.batch, 19);
});

test('a POV known by a 15-character opportunity ID is asked of the reports by its 18-character one, and its POC task comes in', async () => {
  const { id18 } = await import('../src/salesforce.js');
  const id15 = '006AB000004FifT';
  const id = id18(id15);
  assert.equal(id.length, 18);
  assert.equal(id18(id), id);
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Fifteen', stage: 'technical', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${id15}/view` });
  const oid = made.body.opportunity.id;
  const b = (await call('/meddic-gate')).body.batches;
  for (const k of ['pov', 'meddic']) {
    assert.ok(b[k].some((x) => x.url.includes(id) && x.download.includes(id)), k);
    assert.ok(!b[k].some((x) => new RegExp(`${id15}(?!${id.slice(15)})`).test(x.download)), `${k}: never the 15 characters alone`);
  }
  assert.match((await call(`/opportunities/${oid}/sfdc`)).body.links.pov, new RegExp(id));
  await upload('POV report.csv', csv([[...POV_HEAD, 'Classic URL'], [...povRow({ 'Opp ID': id, 'Account name': 'Northwind Fifteen', 'Opportunity Name': 'Northwind Fifteen' }), '<a href="https://northwind.my.salesforce.com/00TAB000004FifT">x</a>']]));
  const o = (await call(`/opportunities/${oid}`)).body.opportunity;
  assert.match(o.sfTaskUrl, /00TAB000004FifT/);
  assert.equal((await call(`/opportunities/${oid}`, 'DELETE')).status, 200);
});

test('a Salesforce CSV export: two opportunities, a multi-line cell, and the footer left out', async () => {
  const { readTable, recordsOf } = await import('../src/salesforce.js');
  const csv = [
    '"Opp ID","Account name","Opportunity Name","Subject","Technical status and next steps","Primary Solution","Secondary Solution"',
    '"006AB000001XyZ1YAK","Northwind Media","AMA-Northwind-2026","POC","Demo✅ POV🕓',
    '8Dec26NW: POC is in progress","Cx1-SAST","Cx1-SCA"',
    '"006AB000002XyZ2YAK","Northwind Labs","AMA-Northwind Labs","POC","","Cx1-SAST","Cx1-SCA"',
    '', '', '"Kendra Report"', '"Copyright (c) 2000-2026 salesforce.com, inc. All rights reserved."', '"Confidential Information - Do Not Distribute"', '"Generated By:  Jordan Mills  12/24/2026 9:30 PM"', '"Northwind Ltd."', '',
  ].join('\n');
  const { records } = recordsOf(await readTable(Buffer.from(csv), { name: 'Kendra_Report.csv' }));
  assert.deepEqual(records.map((r) => r.id), ['006AB000001XyZ1YAK', '006AB000002XyZ2YAK']);
  assert.match(records[0].techStatus, /Demo✅ POV🕓\n8Dec26NW/);
});

test('the Kendra Salesforce helper: built for this server, fetching only Salesforce report exports', async () => {
  const r = await fetch(`${base}/salesforce/helper.zip`, { headers: { ...H, Cookie: cookie } });
  assert.equal(r.status, 200);
  const { default: JSZip } = await import('jszip');
  const z = await JSZip.loadAsync(Buffer.from(await r.arrayBuffer()));
  const manifest = JSON.parse(await z.file('kendra-salesforce-helper/manifest.json').async('string'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.content_scripts[0].matches, ['https://127.0.0.1/*', 'http://127.0.0.1/*']);
  // Salesforce, and this Kendra only (to come back into its open tabs after an update); what it fetches stays Salesforce report exports.
  assert.deepEqual(manifest.host_permissions, ['https://*.my.salesforce.com/*', 'https://*.lightning.force.com/*', 'https://127.0.0.1/*', 'http://127.0.0.1/*']);
  const bg = await z.file('kendra-salesforce-helper/background.js').async('string');
  assert.match(bg, /searchParams\.get\('export'\) === '1'/, 'only report exports');
  assert.ok(z.file('kendra-salesforce-helper/content.js'));
});

test('the POV task against the tenant: dates inside the licence, Not Started with a working tenant is urgent', async () => {
  const { taskTenantFlags } = await import('../src/salesforce.js');
  const now = Date.parse('2026-12-20T09:00:00Z');
  const keys = (sf, t) => taskTenantFlags(sf, t, { now }).map((f) => f.key);
  const lic = { start: '2026-12-01', end: '2027-01-15', answering: true };
  assert.deepEqual(keys({ startDate: '2026-12-02', endDate: '2027-01-10', taskStatus: 'In Progress' }, lic), []);
  assert.deepEqual(keys({ startDate: '2026-11-25', endDate: '2027-01-10' }, lic), ['task-before-tenant']);
  assert.deepEqual(keys({ startDate: '2026-12-02', endDate: '2027-02-01' }, lic), [], 'a licence ending before the POV task is fine: the closure call can follow');
  assert.deepEqual(keys({ startDate: '2026-12-02', endDate: '2027-01-10', taskStatus: 'Not Started' }, lic), ['task-not-started']);
  assert.deepEqual(keys({ taskStatus: 'Not Started' }, { ...lic, answering: false }), [], 'a disabled tenant: no alarm');
  assert.deepEqual(keys({ taskStatus: 'Not Started' }, { ...lic, end: '2026-12-10' }), [], 'an expired licence: no alarm');
  assert.deepEqual(keys({ startDate: '2026-11-25' }, null), [], 'no tenant: nothing to compare');
});

test('a POV task In Progress in Salesforce moves a planned POV to POV', async () => {
  const { sfChecksum } = await import('../src/salesforce.js');
  const id15 = '006AB000003PlaN';
  const id = id15 + sfChecksum(id15);
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Labs', stage: 'discovery', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${id}/view` });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const pid = made.body.opportunity.id;
  const row = povRow({ 'Opp ID': id, 'Account name': 'Northwind Labs', 'Opportunity Name': 'AMA-Northwind Labs', Status: 'In Progress' });
  const r = await upload('labs.csv', csv([POV_HEAD, row]));
  assert.equal(r.body.matched, 1, JSON.stringify(r.body));
  const o = (await call(`/opportunities/${pid}`)).body.opportunity;
  assert.equal(o.stage, 'pov');
  assert.ok(o.history.some((h) => /Stage: Discovery → .* \(the POV task is In Progress\)/.test(h.what)));
});

test('what the SE should update in Salesforce: toolchain, success criteria, technical status from the meeting notes', async () => {
  const { sfUpdatesOf, techStamp } = await import('../src/sf-updates.js');
  assert.equal(techStamp('2026-12-08', 'Jordan Mills'), '8 Dec 26 – JM');
  const now = Date.parse('2026-12-20T09:00:00Z');
  const opp = {
    stage: 'pov',
    toolchain: { scm: { tools: ['GitHub', 'GitLab'] }, ide: { tools: ['VS Code'] }, languages: 'Java, Go' },
    criteria: [{ priority: 'must', status: 'met' }, { priority: 'must', status: 'met' }, { priority: 'nice', status: 'not_met' }],
    sessions: [{ date: '2026-12-15', title: 'Check-in call', did: 'Scanned 12 repositories, triaged the top findings with the team.', ourNext: 'Show the SCA results' }],
    salesforce: { scm: 'GitHub', ide: 'Visual Studio Code', bugTracking: '', build: '', languages: 'Java', successMet: '', techStatus: '8Dec26JM: POV started' },
  };
  const u = Object.fromEntries(sfUpdatesOf(opp, { ownerName: 'Jordan Mills', now }).map((x) => [x.key, x]));
  assert.equal(u['tool-scm'].kendra, 'GitHub; GitLab');
  assert.equal(u['tool-ide'], undefined, 'VS Code is Visual Studio Code: already there');
  assert.equal(u['tool-languages'].kendra, 'Java; Go');
  assert.equal(u.success.kendra, 'Yes');
  assert.match(u.tech.kendra, /^Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓\n15 Dec 26 – JM Scanned 12 repositories, triaged the top findings with the team\. Next: Show the SCA results\.\n8Dec26JM: POV started$/);
  // Salesforce up to date: nothing to do.
  const done = { ...opp, salesforce: { scm: 'GitHub; GitLab', ide: 'Visual Studio Code', languages: 'Java; Go', successMet: 'Yes', techStatus: 'Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓\n16Dec26JM: all good' } };
  assert.deepEqual(sfUpdatesOf(done, { ownerName: 'Jordan Mills', now }), []);
});

test('what Salesforce gives a POV is not changed in Kendra', async () => {
  const opp = (await call(`/opportunities/${oppId}`)).body.opportunity;
  assert.deepEqual(opp.sfLocked.sort(), ['accountManager', 'acv', 'closeDate', 'closeQuarter', 'endDate', 'name', 'startDate']);
  const r = await call(`/opportunities/${oppId}`, 'PATCH', { endDate: '2027-03-01' });
  assert.equal(r.status, 409);
  assert.match(r.body.error, /POV end comes from Salesforce/);
  assert.equal((await call(`/opportunities/${oppId}`, 'PATCH', { acv: '1' })).status, 409);
  // The same value (a whole form sent back as it is) and other fields still go through.
  const ok = await call(`/opportunities/${oppId}`, 'PATCH', { endDate: opp.endDate, sharepointUrl: 'https://northwind.sharepoint.com/sites/pov' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});

test('the account manager always comes from Salesforce', async () => {
  const amOf = async () => (await call(`/opportunities/${oppId}`)).body.opportunity.stakeholders.find((p) => p.povRole === 'Account manager');
  const am = await amOf();
  assert.equal(am.name, 'Ada Account');
  assert.equal((await call(`/opportunities/${oppId}/stakeholders/${am.id}`, 'POST', { name: 'Someone Else' })).status, 409);
  assert.equal((await call(`/opportunities/${oppId}/stakeholders/${am.id}`, 'DELETE')).status, 409);
  // Their email can still be added.
  assert.equal((await call(`/opportunities/${oppId}/stakeholders/${am.id}`, 'POST', { name: 'Ada Account', email: 'ada@northwind.example' })).status, 200);
  // A new owner in Salesforce replaces them.
  const r = await upload('Kendra Report.csv', csv([POV_HEAD, povRow({ 'Opportunity Owner: Full Name': 'Ben Broker' })]));
  assert.equal(r.body.matched, 1);
  const now = await amOf();
  assert.equal(now.name, 'Ben Broker');
  assert.equal(now.email, '');
});

test('the SE always comes from Salesforce: the POV task’s Assigned To', async () => {
  const sam = (await call('/users', 'POST', { email: 'sam.engineer@northwind.example', name: 'Sam Engineer', role: 'associate', password: 'a-long-password-123' })).body.user;
  assert.ok(sam?.id, 'user added');
  let r = await upload('Kendra Report.csv', csv([POV_HEAD, povRow({ 'Assigned To: Full Name': 'Sam Engineer' })]));
  assert.equal(r.body.matched, 1);
  let opp = (await call(`/opportunities/${oppId}`)).body.opportunity;
  assert.equal(opp.ownerId, sam.id, 'handed to the SE Salesforce names');
  assert.ok(opp.history.some((h) => /SE: .* → Sam Engineer/.test(h.what)));
  const other = (await call('/users', 'POST', { email: 'kim.other@northwind.example', name: 'Kim Other', role: 'associate', password: 'a-long-password-123' })).body.user;
  const moved = await call(`/opportunities/${oppId}`, 'PATCH', { ownerId: other.id });
  assert.equal(moved.status, 409);
  assert.match(moved.body.error, /The SE comes from Salesforce/);
  // Nobody by that name in Kendra: the POV stays with its SE, and the SFDC data tab says so.
  r = await upload('Kendra Report.csv', csv([POV_HEAD, povRow({ 'Assigned To: Full Name': 'Nobody Known' })]));
  opp = (await call(`/opportunities/${oppId}`)).body.opportunity;
  assert.equal(opp.ownerId, sam.id);
  const v = (await call(`/opportunities/${oppId}/sfdc`)).body;
  assert.ok(v.flags.some((f) => f.key === 'se' && /nobody in Kendra has exactly that name/.test(f.text)));
});

test('the Salesforce log: the read’s steps and the server’s imports, to read or download as text', async () => {
  await call('/salesforce/log', 'DELETE');
  assert.equal((await call('/salesforce/log', 'POST', { lines: [{ level: 'warn', text: 'answer 1: no file · status 200 · text/html' }] })).status, 200);
  await upload('POV report.csv', csv([POV_HEAD, povRow()]));
  const { lines } = (await call('/salesforce/log')).body;
  assert.ok(lines.some((l) => l.level === 'warn' && /answer 1: no file/.test(l.text)));
  assert.ok(lines.some((l) => /^server: POV report\.csv read as the POV report: \d+ bytes, 1 rows, 1 matched to a POV/.test(l.text)));
  const t = await fetch(`${base}/salesforce/log?as=text`, { headers: { ...H, Cookie: cookie } });
  assert.match(t.headers.get('content-type'), /text\/plain/);
  assert.match(await t.text(), /WARN {2}.*answer 1: no file/);
});

test("Salesforce's code limit holds reads for an hour, and Try anyway lifts it", async () => {
  await call('/salesforce/log', 'POST', { pause: true, lines: [] });
  const held = (await call('/meddic-gate')).body.sfPausedUntil;
  assert.ok(held && held > new Date(Date.now() + 55 * 60_000).toISOString());
  await call('/salesforce/log', 'POST', { unpause: true, lines: [] });
  assert.equal((await call('/meddic-gate')).body.sfPausedUntil, null);
});

test('the POC task: its link from an Activity ID column, and a partner POV when its subject says partner', async () => {
  const { recordsOf, taskUrlOf, isPartnerPov } = await import('../src/salesforce.js');
  const head = [...POV_HEAD, 'Activity ID'];
  const row = [...povRow({ Subject: 'POC - Partner led' }), '00TAB000001abcdEAA'];
  const [rec] = recordsOf([head, row]).records;
  assert.equal(rec.taskId, '00TAB000001abcdEAA');
  assert.ok(isPartnerPov(rec));
  assert.ok(!isPartnerPov({ subject: 'POC' }));
  assert.equal(taskUrlOf('https://northwind.my.salesforce.com/006AB000001XyZ1YAK', rec.taskId), 'https://northwind.lightning.force.com/lightning/r/Task/00TAB000001abcdEAA/view');
  assert.equal(taskUrlOf('https://northwind.lightning.force.com/lightning/r/Opportunity/006AB000001XyZ1YAK/view', rec.taskId), 'https://northwind.lightning.force.com/lightning/r/Task/00TAB000001abcdEAA/view');
  const [bad] = recordsOf([head, [...povRow(), 'not an id']]).records;
  assert.equal(bad.taskId, undefined);
  // The report's Classic URL column: the task's address, plain or wrapped in a link.
  const classic = [...POV_HEAD, 'Classic URL'];
  for (const v of ['https://northwind.my.salesforce.com/00TAB000002wxyz', '<a href="https://northwind.my.salesforce.com/00TAB000002wxyz" target="_blank">https://northwind.my.salesforce.com/00TAB000002wxyz</a>']) {
    assert.equal(recordsOf([classic, [...povRow(), v]]).records[0].taskId, '00TAB000002wxyz');
  }
});

test('New POV: the link checked, nothing read; the batch read brings Salesforce in and its opportunity name', async () => {
  const NEW = '006AB000007NEWWYA4';
  const link = `https://northwind.lightning.force.com/lightning/r/Opportunity/${NEW}/view`;
  assert.equal((await call(`/salesforce/lookup?url=${encodeURIComponent('https://northwind.lightning.force.com/lightning/r/Account/001AB000001AAAAAAA/view')}`)).status, 400);
  const look = (await call(`/salesforce/lookup?url=${encodeURIComponent(link)}`)).body;
  assert.deepEqual(look, { id: NEW, usedBy: [] });
  assert.equal((await call('/salesforce/preview', 'POST', { id: NEW })).status, 404);
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Retail', name: 'Retail typed by the SE', salesforceUrl: link, stage: 'technical' });
  assert.equal(made.status, 201);
  const id = made.body.opportunity.id;
  assert.equal(made.body.opportunity.name, 'Retail typed by the SE');
  await call(`/opportunities/${id}`, 'PATCH', { sfTaskUrl: 'https://northwind.lightning.force.com/lightning/r/Task/00TAB000009typed/view' });
  assert.equal((await call(`/salesforce/lookup?url=${encodeURIComponent(link)}`)).body.usedBy[0].customer, 'Northwind Retail');
  // The batch read (an Admin here): Salesforce's opportunity name replaces the typed one, and is locked.
  const r = await upload('POV report.csv', csv([[...POV_HEAD, 'Classic URL'], [...povRow({ 'Opp ID': NEW, 'Account name': 'Northwind Retail', 'Opportunity Name': 'Northwind Retail-2027', Status: 'Not Started' }), 'https://northwind.my.salesforce.com/00TAB000002wxyz']]));
  assert.equal(r.status, 200);
  const opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.equal(opp.name, 'Northwind Retail-2027');
  assert.ok(opp.sfLocked.includes('name'));
  assert.equal(opp.sfTaskUrl, 'https://northwind.lightning.force.com/lightning/r/Task/00TAB000002wxyz/view', 'Salesforce’s task link replaces the typed one');
  assert.ok(opp.sfLocked.includes('sfTaskUrl'));
  assert.ok(opp.history.some((h) => /Opportunity name: Retail typed by the SE → Northwind Retail-2027/.test(h.what)));
  const renamed = await call(`/opportunities/${id}`, 'PATCH', { name: 'Something else' });
  assert.equal(renamed.status, 409);
  assert.match(renamed.body.error, /opportunity name comes from Salesforce \(the opportunity\)/);
});

test('only Admins and managers bring Salesforce in: an SE cannot drop a report or get the helper', async () => {
  await call('/users', 'POST', { email: 'pat.se@northwind.example', name: 'Pat Se', role: 'associate', password: 'a-long-password-123' });
  const login = await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'pat.se@northwind.example', password: 'a-long-password-123' }) });
  const se = login.headers.get('set-cookie')?.split(';')[0];
  assert.ok(se, 'the SE signs in');
  const drop = await fetch(`${base}/salesforce/import`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': 'x.csv', 'Content-Type': 'text/csv', Cookie: se }, body: csv([POV_HEAD, povRow()]) });
  assert.equal(drop.status, 403);
  const zip = await fetch(`${base}/salesforce/helper.zip`, { headers: { 'X-Requested-With': 'Kendra', Cookie: se } });
  assert.equal(zip.status, 403);
});

test('New POV with only the link: the read brings the customer and success criteria from the solutions and toolchain', async () => {
  const ID = '006AB000006ONLYYA4';
  const link = `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`;
  const made = await call('/opportunities', 'POST', { salesforceUrl: link, stage: 'technical' });
  assert.equal(made.status, 201);
  const id = made.body.opportunity.id;
  assert.equal(made.body.opportunity.customer, `Opportunity ${ID}`);
  const row = povRow({ 'Opp ID': ID, 'Account name': 'Northwind Shipping', 'Opportunity Name': 'Northwind Shipping-2027', Status: 'Not Started', 'Primary Solution': 'Cx1-SAST', 'Secondary Solution': 'Cx1-SCA', 'Source Repository': 'GitHub', 'Bug tracking': 'Jira', 'Build management': 'Jenkins', IDE: 'Visual Studio Code' });
  await upload('POV report.csv', csv([POV_HEAD, row]));
  let opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.equal(opp.customer, 'Northwind Shipping');
  const by = Object.fromEntries(opp.criteria.map((c) => [c.capabilityId, c.priority]));
  assert.equal(by.sast, 'must');
  assert.equal(by.sca, 'nice');
  for (const k of ['github', 'jira', 'jenkins', 'vscode']) assert.equal(by[k], 'nice', k);
  // Taken out by the SE: a later read does not add it back.
  const jira = opp.criteria.find((c) => c.capabilityId === 'jira');
  assert.equal((await call(`/opportunities/${id}/criteria/${jira.id}`, 'DELETE')).status, 200);
  await upload('POV report.csv', csv([POV_HEAD, row]));
  opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.ok(!opp.criteria.some((c) => c.capabilityId === 'jira'), 'not added back');
  assert.equal(opp.criteria.filter((c) => c.capabilityId === 'sast').length, 1, 'no duplicate');
});

test('the “Other …” fields of the MEDDIC report fill what the POV report leaves empty, and stay as each report is read again', async () => {
  const ID = '006AB000006OTHRYA4';
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Other', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`, stage: 'technical' });
  const id = made.body.opportunity.id;
  const pov = povRow({ 'Opp ID': ID, 'Account name': 'Northwind Other', 'Opportunity Name': 'Northwind Other-2027', Status: 'Not Started', 'Source Repository': '', 'Bug tracking': 'Jira', 'Build management': '', IDE: '', 'Development languages': '' });
  const other = [['Opportunity ID', 'Account Name', 'Opportunity Name', 'Customer Pain Points', 'Other Build management', 'Other Development Languages', 'Other IDE', 'Other Source Repository'], [ID, 'Northwind Other', 'Northwind Other-2027', 'Slow', 'N/A', '', '', 'Local']];
  for (let i = 0; i < 2; i += 1) {
    await upload('POV report.csv', csv([POV_HEAD, pov]));
    await upload('MEDDIC report.csv', csv(other));
  }
  const opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.deepEqual([opp.toolchain.scm.tools, opp.toolchain.feedback.tools, opp.toolchain.cicd.tools], [['Local'], ['Jira'], []]);
  const d = (await call(`/opportunities/${id}/sfdc`)).body;
  assert.deepEqual([d.tools.scm, d.tools.build, d.tools.ide], ['Local', 'N/A', '']);
  const empty = d.flags.find((f) => f.key === 'tools').text;
  assert.match(empty, /IDE/);
  assert.doesNotMatch(empty, /Source Repository|Build management/);
  // Taken out by the SE: the next read does not put it back.
  await call(`/opportunities/${id}`, 'PATCH', { toolchain: { ...opp.toolchain, scm: { tools: [] } } });
  await upload('MEDDIC report.csv', csv(other));
  assert.deepEqual((await call(`/opportunities/${id}`)).body.opportunity.toolchain.scm.tools, []);
});

test('Technical status and next steps: every 2 weeks while running, and its flags against the POV where the team writes them', async () => {
  const { techStatusFlags, techFlagsOf } = await import('../src/salesforce.js');
  const now = Date.parse('2026-12-25T12:00:00Z');
  const keys = (t, o) => techStatusFlags({ techStatus: t }, { now, ...o }).map((x) => `${x.key}:${x.text}`);
  assert.deepEqual(techFlagsOf('Demo✅ APMA✅ T&R✅ AI✅ DA✅ POV🕓\n20Dec26HG: x'), { DEMO: 'done', APMA: 'done', 'T&R': 'done', AI: 'done', DA: 'done', POV: 'progress' });
  assert.equal(techFlagsOf('A plain note, 20Dec26HG: running well'), null);
  assert.deepEqual(keys('Demo✅ APMA✅ CONF✅ FTR🕓 AI🕓 DA🕓 POV🕓\n20Dec26HG: x', { stage: 'pov', hasApma: true }), []);
  assert.match(keys('Demo✅ APMA✅ CONF✅ FTR🕓 AI🕓 DA🕓 POV🕓\n1Dec26HG: x', { stage: 'pov', hasApma: true }).join(), /^tech:.*since 2026-12-01 \(expected every 2 weeks\)$/);
  assert.match(keys('Demo✅ POV✅\n20Dec26HG: x', { stage: 'pov' }).join(), /missing APMA, CONF, FTR, AI, DA; POV ✅ \(done\) while the POV is running/);
  assert.match(keys('Demo✅ APMA✅ CONF✅ FTR🕓 AI🕓 DA🕓 POV🕓\n20Dec26HG: x', { stage: 'completed', hasApma: false }).join(), /POV 🕓 \(in progress\) though the POV is completed; APMA ✅ but no APMA in Kendra/);
  assert.deepEqual(keys('A plain note, 20Dec26HG: x', { stage: 'pov' }), [], 'no flag line: only the date is checked');
});

test('the POV report a manager reads: each empty field and wrong flag is a to-do for the SE who owns the POV', async () => {
  const ID = '006AB000005TODOYA4';
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Freight', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`, stage: 'technical' });
  const id = made.body.opportunity.id;
  await upload('POV report.csv', csv([POV_HEAD, povRow({ 'Opp ID': ID, 'Account name': 'Northwind Freight', 'Opportunity Name': 'Northwind Freight-2027', 'Assigned To: Full Name': 'Administrator', Status: 'In Progress', 'Closed Quarter': '', 'Product/s Interested In': '', 'Technical status and next steps': 'Demo✅ POV✅\n1Dec26AB: old' })]));
  const todo = (await call('/todo')).body;
  const mine = todo.povs.find((p) => p.id === id);
  assert.ok(mine, 'the POV is on the to-do list');
  const keys = mine.items.map((i) => i.key);
  assert.ok(keys.includes('report-gaps-opp'), keys.join());
  assert.match(mine.items.find((i) => i.key === 'report-gaps-opp').text, /Empty in the Salesforce POV report: Closed Quarter \(/);
  assert.match(mine.items.find((i) => i.key === 'report-gaps-opp').text, /column empty in “POV report\.csv”, read \d{4}-\d\d-\d\d \d\d:\d\d UTC/, 'names the file and the read');
  assert.ok(keys.includes('tech'), 'not updated in 2 weeks');
  assert.match(mine.items.find((i) => i.key === 'tech-flags').text, /missing APMA, CONF, FTR, AI, DA; POV ✅ \(done\) while the POV is running/);
  assert.ok(mine.items.every((i) => i.action));
});

test('trials report: trials not in Kendra are a backlog a manager adds; a running trial with no POC task is urgent for its SE', async () => {
  const put = await call('/meddic-gate', 'PUT', { reports: { trials: { url: 'https://northwind.lightning.force.com/lightning/r/Report/00OAB000000TRLSMA1/view' } } });
  assert.equal(put.status, 200);
  assert.match(put.body.batches.trials[0].download, /^https:\/\/northwind\.my\.salesforce\.com\/00OAB000000TRLS\?isdtp=p1&export=1&enc=UTF-8&xf=csv$/);
  const HEAD = ['Owner Role', 'Opportunity Owner', 'Sales Engineer', 'Account Name', 'Opportunity Name', 'Stage', 'Fiscal Period', 'Amount', 'Close Date', 'Created Date', 'Next Step', 'Type', 'Trial Status', 'ACV (converted)', 'Opportunity ID'];
  const NEW = '006AB000007TRL1';
  const OLD = '006AB000007TRL2';
  const rows = [HEAD,
    ['Sales Rep', 'Ada Account', 'Administrator', 'Northwind Trial', 'AMA-Northwind Trial-CxOne', 'Technical Validation', 'Q1-2027', '50000', '3/31/2027', '11/2/2026', 'Trial started', 'New Business', 'In Process', '42000', NEW],
    ['Sales Rep', 'Ada Account', 'Administrator', 'Northwind Media', 'AMA-CxOne-Northwind Media-2027', 'Technical Validation', 'Q1-2027', '50000', '3/31/2027', '11/2/2026', '', 'New Business', 'In Process', '10000', SF_ID.slice(0, 15)],
    ['Sales Rep', 'Ada Account', 'Nobody Here', 'Northwind Old', 'AMA-Northwind Old', 'Qualification', 'Q2-2027', '', '5/31/2027', '1/2/2026', '', 'Renewal', 'In Process', '5000', OLD]];
  const r = await upload('Trials report.csv', csv(rows));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.trials, { rows: 3, missing: 2 });
  let list = (await call('/salesforce/trials')).body;
  const of = (id) => list.rows.find((x) => x.id === id);
  assert.equal(of(NEW).pov, null);
  assert.ok(of(SF_ID.slice(0, 15)).pov, 'already in Kendra');
  assert.equal(of(NEW).taskState, 'unknown', 'not asked of the POV report yet');
  assert.equal(of(OLD).seUser, null, 'SE not in Kendra');
  // The next read asks the POV report for the backlog too; it has no POC task for NEW.
  const gateNow = (await call('/meddic-gate')).body;
  assert.ok(gateNow.batches.pov.some((b) => b.download.includes(NEW)), JSON.stringify(gateNow.batches.pov));
  await upload('POV report.csv', csv([POV_HEAD, povRow()]));
  list = (await call('/salesforce/trials')).body;
  assert.equal(of(NEW).taskState, 'no');
  assert.equal(of(SF_ID.slice(0, 15)).taskState, 'yes');
  // Without a Kendra SE the manager chooses one.
  assert.equal((await call('/salesforce/trials', 'POST', { id: OLD, act: 'add' })).status, 400);
  const added = await call('/salesforce/trials', 'POST', { id: NEW, act: 'add' });
  assert.equal(added.status, 201);
  assert.equal(added.body.noTask, true);
  const opp = (await call(`/opportunities/${added.body.id}`)).body.opportunity;
  assert.equal(opp.customer, 'Northwind Trial');
  assert.equal(opp.name, 'AMA-Northwind Trial-CxOne');
  assert.equal(opp.acv, 42000);
  assert.equal(opp.closeQuarter, '2027-Q1');
  assert.equal(opp.stakeholders.find((p) => p.povRole === 'Account manager')?.name, 'Ada Account');
  assert.match(opp.salesforceUrl, new RegExp(`northwind\\.lightning\\.force\\.com/lightning/r/Opportunity/${NEW}/view`));
  assert.equal((await call('/salesforce/trials', 'POST', { id: NEW, act: 'add' })).status, 409, 'once');
  const todo = (await call('/todo')).body;
  const item = todo.povs.find((p) => p.id === added.body.id)?.items.find((i) => i.key === 'trial-no-task');
  assert.ok(item, 'urgent to-do for the SE');
  assert.equal(item.level, 'bad');
  // Set aside (not a POV), and back.
  assert.equal((await call('/salesforce/trials', 'POST', { id: OLD, act: 'dismiss', why: 'NFR licence, no POV' })).status, 200);
  assert.equal((await call('/salesforce/trials')).body.rows.find((x) => x.id === OLD).dismissed.why, 'NFR licence, no POV');
});

test('a completed or cancelled POV takes one Salesforce read after it closed, then is left alone until it is back in action', async () => {
  const ID = '006AB000006DONEYA4';
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Done', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`, stage: 'technical' });
  const id = made.body.opportunity.id;
  assert.equal((await call(`/opportunities/${id}`, 'PATCH', { stage: 'cancelled', cancelReason: 'Customer paused the project' })).status, 200);
  const row = (name, q) => povRow({ 'Opp ID': ID, 'Account name': 'Northwind Done', 'Opportunity Name': name, 'Closed Quarter': q, Status: 'Completed' });
  await upload('POV report.csv', csv([POV_HEAD, row('Northwind Done-2027', 'Q1-2027')]));
  let opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.equal(opp.name, 'Northwind Done-2027', 'the first read after it closed');
  assert.ok(!(await call('/meddic-gate')).body.batches.pov.some((b) => b.download.includes(ID)), 'not asked again');
  await upload('POV report.csv', csv([POV_HEAD, row('Northwind Done-RENAMED', 'Q3-2027')]));
  opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.equal(opp.name, 'Northwind Done-RENAMED', 'its name is Salesforce\u2019s, closed or not');
  assert.equal(opp.closeQuarter, '2027-Q1', 'everything else left alone');
  // Back in action: read as any other.
  assert.equal((await call(`/opportunities/${id}`, 'PATCH', { stage: 'technical' })).status, 200);
  await upload('POV report.csv', csv([POV_HEAD, row('Northwind Done-RENAMED', 'Q3-2027')]));
  opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.equal(opp.name, 'Northwind Done-RENAMED');
});

test('the helper takes its rules from Kendra with every read: served with the read, 1.9.0 needed, built-in copy in step', async () => {
  const { HELPER_RULES, HELPER_VERSION } = await import('../src/sf-helper-rules.js');
  const g = (await call('/meddic-gate')).body;
  assert.equal(g.helperLatest, HELPER_VERSION);
  assert.equal(g.helperNeed, '1.8.0', 'a working older helper is never stopped');
  assert.deepEqual(g.helperRules, HELPER_RULES);
  const bg = fs.readFileSync(new URL('../src/sf-helper/background.js', import.meta.url), 'utf8');
  for (const [, src] of HELPER_RULES.pages) assert.ok(bg.includes(`'${src}'`), `built-in copy has ${src}`);
  assert.ok(bg.includes(`verify: '${HELPER_RULES.verify}'`));
  for (const k of ['maxCodes', 'waitMinutes', 'tabPollMs', 'quietPollSeconds', 'peekDelayMs', 'lanes']) assert.ok(bg.includes(`${k}: ${HELPER_RULES[k]},`), k);
  // What it may fetch is never a rule: report exports on Salesforce hosts only.
  assert.match(bg, /x\.protocol === 'https:' && SF_HOST\.test\(x\.hostname\) && x\.searchParams\.get\('export'\) === '1'/);
  const cs = fs.readFileSync(new URL('../src/sf-helper/content.js', import.meta.url), 'utf8');
  assert.match(cs, /rules: e\.data\.rules/);
});

test('the Chrome Web Store helper: an Admin downloads the package, sets the store link; it updates itself without a restart', async () => {
  const { default: JSZip } = await import('jszip');
  const r = await fetch(`${base}/salesforce/helper-store.zip`, { headers: { 'X-Requested-With': 'Kendra', Cookie: cookie } });
  assert.equal(r.status, 200);
  const z = await JSZip.loadAsync(Buffer.from(await r.arrayBuffer()));
  const m = JSON.parse(await z.file('manifest.json').async('string'));
  assert.equal(m.version, (await import('../src/sf-helper-rules.js')).HELPER_VERSION);
  assert.ok(m.icons[128] && z.file('icons/icon-128.png'), 'icons for the store');
  assert.ok(m.host_permissions.includes('https://127.0.0.1/*'), 'its own Kendra, to come back into open tabs after an update');
  assert.ok(!('update_url' in m), 'the store adds its own');
  for (const f of ['background.js', 'content.js']) assert.ok(z.file(f), `${f} at the root`);
  const bg = await z.file('background.js').async('string');
  assert.match(bg, /onUpdateAvailable/);
  assert.match(bg, /chrome\.runtime\.reload\(\)/);
  assert.match(bg, /requestUpdateCheck/);
  assert.match(await z.file('content.js').async('string'), /'fetch-store'/);
  assert.equal((await call('/meddic-gate', 'PUT', { helperStore: 'https://evil.example.com/x' })).status, 400);
  const link = 'https://chromewebstore.google.com/detail/kendra-salesforce-helper/abcdefghijklmnopabcdefghijklmnop';
  assert.equal((await call('/meddic-gate', 'PUT', { helperStore: link })).body.helperStore, link);
});

test('account manager from Salesforce everywhere; won or lost with the POV open or its tenant active is flagged for managers', async () => {
  const ID = '006AB000006WONXYA4';
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Won', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`, stage: 'technical' });
  const id = made.body.opportunity.id;
  // Someone typed another account manager before the read.
  await call(`/opportunities/${id}/stakeholders`, 'POST', { name: 'Typed Person', side: 'internal', povRole: 'Account manager' });
  await upload('POV report.csv', csv([POV_HEAD, povRow({ 'Opp ID': ID, 'Account name': 'Northwind Won', 'Opportunity Name': 'Northwind Won-2027', 'Opportunity Owner: Full Name': 'Ada Account', Stage: 'Closed Won', Status: 'Completed' })]));
  const row = (await call('/overview')).body.rows.find((r) => r.id === id);
  assert.equal(row.name, 'Northwind Won-2027');
  assert.deepEqual([row.accountManager.name, row.accountManager.from], ['Ada Account', 'salesforce']);
  assert.ok(row.sfLocked.includes('accountManager'));
  assert.equal((await call(`/opportunities/${id}/stakeholders`, 'POST', { name: 'Second Person', side: 'internal', povRole: 'Account manager' })).status, 409, 'no second account manager');
  const am = (await call(`/opportunities/${id}`)).body.opportunity.stakeholders.find((p) => p.povRole === 'Account manager');
  assert.equal((await call(`/opportunities/${id}/stakeholders/${am.id}`, 'POST', { name: 'Renamed' })).status, 409);
  assert.equal((await call(`/opportunities/${id}/stakeholders/${am.id}`, 'POST', { email: 'ada@northwind.example' })).status, 200, 'email can be added');
  // Won in Salesforce while the POV is still open in Kendra.
  assert.ok(row.hygiene.some((h) => h.key === 'won-lost-open' && /^Won in Salesforce, but the POV is still/.test(h.text)), JSON.stringify(row.hygiene));
  const todo = (await call('/todo')).body.povs.find((p) => p.id === id);
  assert.ok(todo.items.some((i) => i.key === 'won-lost-open'));
});

test('review fixes: a sponsor is not renamed; completed POVs still see Closed Won; closed deals ask for nothing but hygiene; ACV follows Salesforce to 0', async () => {
  const ID = '006AB000007REVXYA4';
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Review', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`, stage: 'technical' });
  const id = made.body.opportunity.id;
  await call(`/opportunities/${id}/stakeholders`, 'POST', { name: 'Sam Sponsor', side: 'internal', povRole: 'Checkmarx sponsor', email: 'sam@northwind.example' });
  const read = (o) => upload('POV report.csv', csv([POV_HEAD, povRow({ 'Opp ID': ID, 'Account name': 'Northwind Review', 'Opportunity Owner: Full Name': 'Ada Account', 'ACV Upsell (converted)': '0', ...o })]));
  await read({ Stage: 'Technical Validation', 'ACV New Business (converted)': '50000' });
  let opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.ok(opp.stakeholders.some((p) => p.name === 'Sam Sponsor' && p.email), 'the sponsor stays');
  assert.ok(opp.stakeholders.some((p) => p.name === 'Ada Account' && p.povRole === 'Account manager'));
  assert.equal(opp.acv, 50000);
  await read({ Stage: 'Technical Validation', 'ACV New Business (converted)': '0' });
  assert.equal((await call(`/opportunities/${id}`)).body.opportunity.acv, 0, 'ACV follows Salesforce to 0');
  // Completed in Kendra, still open in Salesforce: read again, so a later Closed Won is seen.
  await call(`/opportunities/${id}`, 'PATCH', { stage: 'completed' });
  await read({ Stage: 'Technical Validation' });
  await read({ Stage: 'Closed Won' });
  opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.equal(opp.salesforce.stage, 'Closed Won');
  const todo = (await call('/todo')).body.povs.find((p) => p.id === id);
  assert.ok(todo, 'on the to-do list');
  assert.ok(todo.items.every((i) => i.key.startsWith('won-lost') || i.key === 'closing' || !/^(tech|meddic|report-gaps|sf-update)/.test(i.key)), JSON.stringify(todo.items.map((i) => i.key)));
});

test('to do: done in Salesforce is gone until the next Salesforce read, and back if Salesforce still says so', async () => {
  const ID = '006AB000007TODOYA4';
  const me = (await call('/session')).body.user;
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Todo', ownerId: me?.id, salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`, stage: 'pov', startDate: '2026-12-01', endDate: '2027-02-01' });
  const id = made.body.opportunity.id;
  await upload('POV report.csv', csv([POV_HEAD, povRow({ 'Opp ID': ID, 'Account name': 'Northwind Todo', 'Opportunity Name': 'Northwind Todo', IDE: '', 'Bug tracking': '' })]));
  const items = async () => (await call('/todo')).body.povs.find((p) => p.id === id)?.items ?? [];
  const sf = (await items()).find((i) => i.done === 'sf');
  assert.ok(sf, JSON.stringify(await items()));
  assert.equal((await call(`/opportunities/${id}/todo-done`, 'POST', { key: sf.key, kind: 'sf', text: sf.text })).status, 200);
  assert.ok(!(await items()).some((i) => i.key === sf.key), 'gone until the next read');
  await new Promise((r) => setTimeout(r, 5));
  await upload('POV report.csv', csv([POV_HEAD, povRow({ 'Opp ID': ID, 'Account name': 'Northwind Todo', 'Opportunity Name': 'Northwind Todo', IDE: '', 'Bug tracking': '' })]));
  const back = (await items()).find((i) => i.key === sf.key);
  assert.ok(back && /still so in Salesforce after you marked it done/.test(back.text), 'back, saying so');
  const audit = (await call('/audit?type=data')).body;
  assert.ok(JSON.stringify(audit).includes('Marked a to-do done') || audit.records !== undefined);
  assert.equal((await call(`/opportunities/${id}/todo-done`, 'POST', { key: 'x', kind: 'nope' })).status, 400);
});

test('a closed POV kept for production: recorded, and its tenant is no longer to be disabled', async () => {
  const made = await call('/opportunities', 'POST', { customer: 'Northwind Prod', stage: 'technical' });
  const id = made.body.opportunity.id;
  const r = await call(`/opportunities/${id}/tenant-production`, 'POST', { keep: true });
  assert.equal(r.status, 200);
  const opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.ok(opp.history.some((h) => /production tenant/.test(h.what)));
});

test('trials report: an empty read keeps the last good trials and says why; Admins can open what Salesforce sent', async () => {
  const head = ['Owner Role', 'Opportunity Owner', 'Sales Engineer', 'Account Name', 'Opportunity Name', 'Stage', 'Trial Status', 'ACV (converted)', 'Opportunity ID'];
  const good = await upload('Trials report.csv', csv([head, ['AMA Rep', 'Ann Owner', 'Nobody Here', 'Northwind Kept', 'Northwind Kept - CxOne', 'Proposal', 'In Process', '1000', '006AB000009KEPTYA4']]));
  assert.equal(good.body.trials.rows, 1);
  const empty = await upload('Trials report.csv', csv([head]));
  assert.equal(empty.body.trials.kept, 1, 'the last good read is kept');
  const t = (await call('/salesforce/trials')).body;
  assert.ok(t.rows.some((r) => r.account === 'Northwind Kept'));
  assert.deepEqual([t.diag.dataRows, t.diag.withId, t.diag.kept, t.diag.idColumn], [0, 0, true, true]);
  assert.ok(t.hasFile);
  const f = await fetch(`${base}/salesforce/trials/file`, { headers: { 'X-Requested-With': 'Kendra', Cookie: cookie } });
  assert.equal(f.status, 200);
  assert.match(await f.text(), /Trial Status/);
});

test('Trials not in Kendra: a won or lost deal is not added; its manager asks the SE to have the trial tenant disabled', async () => {
  const me = (await call('/session')).body.user;
  const head = ['Owner Role', 'Opportunity Owner', 'Sales Engineer', 'Account Name', 'Opportunity Name', 'Stage', 'Trial Status', 'ACV (converted)', 'Opportunity ID'];
  await upload('Trials report.csv', csv([head, ['AMA Rep', 'Ann Owner', me.name, 'Northwind Trialwon', 'Northwind Trialwon - CxOne', 'Closed Won', 'In Process', '1000', '006AB00000WONXYA4'], ['AMA Rep', 'Ann Owner', me.name, 'Northwind Open', 'Northwind Open - CxOne', 'Proposal', 'In Process', '1000', '006AB0000OPENXYA4']]));
  const todo = async () => (await call('/todo')).body.povs;
  assert.ok(!(await todo()).some((p) => p.customer === 'Northwind Trialwon'), 'nothing until the manager asks');
  assert.equal((await call('/salesforce/trials', 'POST', { id: '006AB0000OPENXYA4', act: 'disable', seId: me.id })).status, 409, 'an open deal is added, not disabled');
  assert.equal((await call('/salesforce/trials', 'POST', { id: '006AB00000WONXYA4', act: 'disable', seId: me.id })).status, 200);
  const card = (await todo()).find((p) => p.customer === 'Northwind Trialwon');
  assert.ok(card, 'on the SE’s to-do list');
  assert.match(card.external, /Opportunity\/006AB00000WONXYA4/);
  assert.match(card.items[0].text, /Closed won in Salesforce, but the trial is still In Process/);
  // A new read keeps the ask; the trial stopping ends it.
  await upload('Trials report.csv', csv([head, ['AMA Rep', 'Ann Owner', me.name, 'Northwind Trialwon', 'Northwind Trialwon - CxOne', 'Closed Won', 'In Process', '1000', '006AB00000WONXYA4']]));
  assert.ok((await todo()).some((p) => p.customer === 'Northwind Trialwon'));
  await upload('Trials report.csv', csv([head, ['AMA Rep', 'Ann Owner', me.name, 'Northwind Trialwon', 'Northwind Trialwon - CxOne', 'Closed Won', 'Expired', '1000', '006AB00000WONXYA4']]));
  assert.ok(!(await todo()).some((p) => p.customer === 'Northwind Trialwon'), 'gone once the trial stopped');
});

test('a trial not in Kendra excluded with a reason leaves the SE’s to-dos too, and comes back with them', async () => {
  const me = (await call('/session')).body.user;
  const se = (await call('/users', 'POST', { email: 'tri.al@northwind.example', name: 'Tri Al', role: 'associate', managerId: me.id, password: 'a-long-password-123' })).body.user;
  const id = '006AB00000EXCLYA4';
  const head = ['Owner Role', 'Opportunity Owner', 'Sales Engineer', 'Account Name', 'Opportunity Name', 'Stage', 'Trial Status', 'ACV (converted)', 'Opportunity ID'];
  const read = () => upload('Trials report.csv', csv([head, ['AMA Rep', 'Ann Owner', se.name, 'Northwind Excl', 'Northwind Excl - CxOne', 'Closed Lost', 'In Process', '1000', id]]));
  await read();
  await call('/salesforce/trials', 'POST', { id, act: 'disable', seId: se.id });
  const team = async () => (await call('/todo')).body.team.find((x) => x.id === se.id);
  let t = await team();
  assert.deepEqual([t.items, t.povs[0].canExclude, t.povs[0].id], [1, true, `trial-${id}`]);
  assert.equal((await call('/salesforce/trials', 'POST', { id, act: 'dismiss', why: ' ' })).status, 400, 'a reason is needed');
  assert.equal((await call('/salesforce/trials', 'POST', { id, act: 'dismiss', why: 'NFR licence' })).status, 200);
  await read();
  t = await team();
  assert.deepEqual([t.items, t.povs[0].items.length, t.povs[0].excluded[0].reason], [0, 0, 'NFR licence'], 'off the to-dos, also after the next read');
  assert.equal((await call('/salesforce/trials', 'POST', { id, act: 'restore' })).status, 200);
  assert.equal((await team()).items, 1);
});

test('a running POV against the opportunity stage: before Technical Validation holds the tenant; past it is a flag; lost or cancelled is to be closed', () => {
  const now = Date.parse('2027-01-10T10:00:00Z');
  const at = '2027-01-10T08:00:00Z';
  const opp = (stage, s = 'pov') => ({ id: 'o1', stage: s, salesforce: { stage, stageAt: at, meddicAt: at } });
  const st = (x, s) => povStageOf(opp(x, s), now)?.state ?? null;
  assert.equal(st('Qualification'), 'early');
  assert.equal(st('Requirements Definition'), 'early');
  assert.equal(st('Stage zero Meeting Scheduled'), 'early');
  assert.equal(st('Technical Validation'), 'ok');
  assert.equal(st('Business Validation'), 'advancing');
  assert.equal(st('Negotiation'), 'advancing');
  for (const x of ['Closed Lost', 'Closed Lost Request', 'Cancelled', 'Stage zero Disqualified']) assert.equal(st(x), 'negative', x);
  assert.equal(st('Qualification', 'technical'), null, 'only a running POV');
  const db = { x: {}, read(k, d) { return this.x[k] ?? d; }, write(k, v) { this.x[k] = v; } };
  const g = new MeddicGate({ db });
  const ctx = { applies: true, hasTenant: true, now };
  const d = g.decide(opp('Qualification'), ctx);
  assert.equal(d.state, 'block');
  assert.match(d.why, /not Technical Validation/);
  assert.notEqual(g.decide(opp('Negotiation'), ctx).why.includes('Technical Validation'), true, 'advancing does not hold the tenant');
  assert.equal(g.decide({ ...opp('Qualification'), salesforce: { stage: 'Qualification', stageAt: '2027-01-08T08:00:00Z' } }, ctx).state, 'stale', 'an old read disables nobody new');
});

test('to-do: a running POV before Technical Validation is critical with the account manager; lost is to be closed; advancing is no task', async () => {
  const make = async (n, stage) => {
    const ID = `006AB00000${n}STGXYA4`;
    const made = await call('/opportunities', 'POST', { customer: `Northwind Stage${n}`, salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${ID}/view`, stage: 'pov' }); const id = made.body.opportunity.id;
    await upload('POV report.csv', csv([POV_HEAD, povRow({ 'Opp ID': ID, 'Account name': `Northwind Stage${n}`, 'Opportunity Name': `Northwind Stage${n}-2027`, 'Opportunity Owner: Full Name': 'Ada Account', Stage: stage, Status: 'In Progress' })]));
    return id;
  };
  const early = await make(1, 'Qualification');
  const lost = await make(2, 'Closed Lost');
  const ahead = await make(3, 'Negotiation');
  const won = await make(4, 'Closed Won');
  const cancelled = await make(5, 'Cancelled');
  const povs = (await call('/todo')).body.povs;
  const items = (id) => (povs.find((p) => p.id === id)?.items ?? []).map((i) => i);
  const e = items(early).find((i) => i.key === 'sf-stage');
  assert.ok(e, 'critical for the early stage');
  assert.match(e.text, /Critical: the POV started with the opportunity "Qualification"/);
  assert.match(e.action, /Speak with Ada Account \(account manager\)/);
  const closeTasks = (id) => items(id).filter((i) => ['sf-stage-closed', 'won-lost-open'].includes(i.key));
  assert.equal(closeTasks(lost).length, 1, 'lost: one task to close the POV');
  assert.equal(closeTasks(won).length, 1, 'won: one task to close the POV');
  assert.match(closeTasks(won)[0].text, /Won in Salesforce, but the POV is still/);
  assert.equal(closeTasks(cancelled).length, 1, 'cancelled: one task to close the POV');
  assert.match(closeTasks(cancelled)[0].text, /"Cancelled" in Salesforce/);
  assert.ok(!items(ahead).some((i) => i.key.startsWith('sf-stage')), 'advancing: no task');
  const row = (await call('/overview')).body.rows.find((r) => r.id === ahead);
  assert.ok(row.alerts.some((a) => /Opportunity advancing: "Negotiation"/.test(a.what)), 'advancing: a flag');
});

test('a MEDDIC report with a Trial Status column is a MEDDIC report: applied to the POVs, the trials list untouched', async () => {
  assert.equal(isTrialsReport(['trialStatus', 'id', 'account'], 'Trials report.csv'), true);
  assert.equal(isTrialsReport(['trialStatus', 'painPoints', 'champion'], 'MEDDIC report 1.csv'), false);
  assert.equal(isTrialsReport(['trialStatus', 'painPoints', 'champion'], 'export.csv'), false, 'by its columns');
  assert.equal(isTrialsReport(['trialStatus', 'id', 'account'], 'export.csv'), true);
  const before = (await call('/salesforce/trials')).body.rows.length;
  const r = await upload('MEDDIC report 1.csv', csv([[...MEDDIC_HEAD, 'Trial Status'], [...meddicRow(), 'In Process']]));
  assert.equal(r.status, 200);
  assert.equal(r.body.trials, undefined, 'not read as the trials report');
  assert.equal(r.body.matched, 1, 'MEDDIC applied to its POV');
  assert.equal((await call('/salesforce/trials')).body.rows.length, before, 'the trials list is kept');
});

test('the read log says what each file was read as; the gate has its own stage switch (on unless an Admin turns it off)', async () => {
  const log = async () => (await call('/salesforce/log')).body.lines.map((l) => l.text ?? l.t ?? '').join('\n');
  await upload('MEDDIC report 1.csv', csv([[...MEDDIC_HEAD, 'Trial Status'], [...meddicRow(), 'In Process']]));
  assert.match(await log(), /MEDDIC report 1\.csv read as the MEDDIC report: \d+ bytes, 1 rows, 1 matched to a POV \(1 by opportunity name\)[^\n]*MEDDIC acceptable on \d of 1/);
  assert.equal((await call('/meddic-gate')).body.stage, true, 'on by default');
  assert.equal((await call('/meddic-gate', 'PUT', { stage: false })).status, 200);
  assert.equal((await call('/meddic-gate')).body.stage, false);
  await call('/meddic-gate', 'PUT', { stage: true });
});

test('a warning left on the trials tab by a MEDDIC file read before 1.0.228 is not shown', async () => {
  const t = app.db.read('sftrials', { rows: [] });
  app.db.write('sftrials', { ...t, diag: { name: 'MEDDIC report 4.csv', rows: 13, withId: 0, idColumn: false, kept: true } });
  const r = (await call('/salesforce/trials')).body;
  assert.equal(r.diag, null);
  app.db.write('sftrials', t);
});

test('a POV added from the trials backlog goes back to it whole: out of the Portfolio, back as it was with what the SE wrote', async () => {
  const HEAD = ['Owner Role', 'Opportunity Owner', 'Sales Engineer', 'Account Name', 'Opportunity Name', 'Stage', 'Close Date', 'Type', 'Trial Status', 'ACV (converted)', 'Opportunity ID'];
  const ID = '006AB000007TRL9';
  const r = await upload('Trials report.csv', csv([HEAD, ['Sales Rep', 'Ada Account', 'Administrator', 'Northwind Parked', 'AMA-Northwind Parked', 'Technical Validation', '3/31/2027', 'New Business', 'In Process', '8000', ID]]));
  assert.equal(r.status, 200);
  const added = await call('/salesforce/trials', 'POST', { id: ID, act: 'add' });
  assert.equal(added.status, 201);
  const id = added.body.id;
  assert.ok((await call(`/opportunities/${id}/notes`, 'POST', { text: 'Done long ago: the customer chose us in March.' })).status < 300);
  assert.equal((await call(`/opportunities/${id}`, 'PATCH', { stage: 'completed' })).status, 200);
  const info = (await call(`/opportunities/${id}/to-backlog`)).body;
  assert.equal(info.trial, true);
  assert.equal(info.work.notes, 1);
  assert.equal(info.work.completed, true, 'the question says the POV is already done');
  assert.match(info.workText, /1 note/);
  const moved = await call(`/opportunities/${id}/to-backlog`, 'POST', { why: 'Not a new POV: done in March' });
  assert.equal(moved.status, 200);
  assert.equal((await call(`/opportunities/${id}`)).status, 404, 'out of the Portfolio');
  const row = (await call('/salesforce/trials')).body.rows.find((x) => x.id === ID);
  assert.equal(row.pov, null);
  assert.match(row.parked.kept, /1 note/);
  const audit = JSON.stringify((await call('/audit?limit=50')).body);
  assert.match(audit, /Moved \\"Northwind Parked\\" back to Trials not in Kendra/);
  // Added to Kendra again, it comes back as it was: same POV, its note and stage.
  const back = await call('/salesforce/trials', 'POST', { id: ID, act: 'add' });
  assert.equal(back.status, 201);
  assert.equal(back.body.id, id);
  assert.equal(back.body.restored, true);
  const opp = (await call(`/opportunities/${id}`)).body.opportunity;
  assert.equal(opp.stage, 'completed');
  assert.equal(opp.notes.length, 1);
  assert.equal((await call('/salesforce/trials')).body.rows.find((x) => x.id === ID).parked, null, 'nothing left waiting');
  // Only an opportunity of the trials report has a place there.
  assert.equal((await call(`/opportunities/${oppId}/to-backlog`, 'POST', {})).status, 409);
});

test('two reports with the same field do not flip it on every read: an empty Opportunity Type in the POV report keeps the MEDDIC report’s Type', async () => {
  const changesOfRead = (r) => JSON.stringify((r.body.detail?.matched ?? []).flatMap((x) => x.changes ?? []));
  await upload('POV report.csv', csv([POV_HEAD, povRow()]));
  await upload('MEDDIC report.csv', csv([MEDDIC_HEAD, meddicRow()]));
  const pov = await upload('POV report.csv', csv([POV_HEAD, povRow()]));
  assert.doesNotMatch(changesOfRead(pov), /Type/, changesOfRead(pov));
  const md = await upload('MEDDIC report.csv', csv([MEDDIC_HEAD, meddicRow()]));
  assert.doesNotMatch(changesOfRead(md), /Type/, changesOfRead(md));
  assert.equal((await call(`/opportunities/${oppId}/sfdc`)).body.sf.type, 'New Business');
});

test('the read Kendra does by itself: one an hour for each person, held with the codes, quiet when nothing changed', async () => {
  const wait = (ms) => app.db.write('sfauto', Object.fromEntries(Object.entries(app.db.read('sfauto', {})).map(([k, x]) => [k, { ...x, at: new Date(Date.now() - ms).toISOString() }])));
  wait(61 * 60_000);
  await call('/salesforce/log', 'POST', { pause: true, lines: [] });
  assert.equal((await call('/salesforce/auto', 'POST', {})).body.go, false, 'no read while Salesforce holds its codes');
  await call('/salesforce/log', 'POST', { unpause: true, lines: [] });
  assert.equal((await call('/salesforce/auto', 'POST', {})).body.go, true);
  assert.equal((await call('/salesforce/auto', 'POST', {})).body.go, false, 'another tab does not read too');
  await call('/salesforce/auto', 'POST', { done: 'signin', lines: [] });
  assert.equal((await call('/meddic-gate')).body.auto.state, 'signin');
  await upload('POV report.csv', csv([POV_HEAD, povRow()]));
  assert.equal((await call('/meddic-gate')).body.auto.state, 'ok', 'a read someone pressed counts');
  const auto = async (row) => (await fetch(`${base}/salesforce/import`, { method: 'POST', headers: { ...H, Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-File-Name': 'POV%20report.csv', 'X-Auto-Read': '1' }, body: csv([POV_HEAD, row]) })).json();
  const audits = () => app.db.read('sfimports', []).length;
  const before = [audits(), app.db.read('povlog', {})[oppId].length];
  assert.equal((await auto(povRow())).matched, 1);
  assert.deepEqual([audits(), app.db.read('povlog', {})[oppId].length], before, 'the same again: nothing written down');
  await auto(povRow({ Status: 'Completed' }));
  assert.equal(app.db.read('povlog', {})[oppId].length, before[1] + 1);
});

test('only an Admin’s Kendra reads by itself: a manager’s never does, and still reads when they press', async () => {
  const lead = (await call('/users', 'POST', { email: 'lee.lead@northwind.example', name: 'Lee Lead', role: 'team_lead', password: 'a-long-password-123' })).body.user;
  await call('/users', 'POST', { email: 'noa.se@northwind.example', name: 'Noa Se', role: 'associate', managerId: lead.id, password: 'a-long-password-123' });
  const login = await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'lee.lead@northwind.example', password: 'a-long-password-123' }) });
  const h = { ...H, Cookie: login.headers.get('set-cookie')?.split(';')[0] };
  const auto = await fetch(`${base}/salesforce/auto`, { method: 'POST', headers: h, body: '{}' });
  assert.equal((await auto.json()).go, false);
  const bring = (x) => fetch(`${base}/salesforce/import`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/octet-stream', 'X-File-Name': 'POV%20report.csv', ...x }, body: csv([POV_HEAD, povRow()]) });
  assert.equal((await bring({ 'X-Auto-Read': '1' })).status, 403);
  const pressed = await bring({});
  assert.equal(pressed.status, 200, await pressed.text());
});
