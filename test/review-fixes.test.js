// The data review's fixes: numbers and dates as Salesforce writes them, ACV in US dollars only, one ACV per
// opportunity, every POV on a shared opportunity updated, the most exact column taken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordsOf, numberOf, dayFirstOf, matchRecords, mapColumns } from '../src/salesforce.js';
import { acvOnce, gaps } from '../src/insights.js';

test('numbers: decimal points and commas, thousands, scientific', () => {
  assert.deepEqual(['94041.68', '94,041.68', '94.041,68', '1.234.567', '1,2E7', '12,5', '0.00'].map(numberOf), [94041.68, 94041.68, 94041.68, 1234567, 12000000, 12.5, 0]);
});

test('ACV only in US dollars: a figure marked in another currency is not taken; "(USD …)" is', () => {
  const head = ['Opportunity ID', 'Opportunity Name', 'ACV New Business (converted)', 'ACV Upsell (converted)', 'ACV New Business'];
  const r = recordsOf([head, ['006AB000001AAAAYA4', 'Northwind', 'EUR 90,000 (USD 97,000)', 'JPY 5,000,000', '1000000']]).records[0];
  assert.equal(r.acvNew, 97000);
  assert.equal(r.acvUpsell, 0, 'another currency: not an ACV');
});

test('dates: day first for a whole column when any of its dates says so; month first otherwise', () => {
  assert.equal(dayFirstOf(['05/03/2026', '25/03/2026']), true);
  assert.equal(dayFirstOf(['11/19/2026', '05/03/2026']), false);
  const head = ['Opportunity ID', 'Opportunity Name', 'Start Date', 'End Date'];
  const recs = recordsOf([head, ['006AB000001AAAAYA4', 'A', '05/03/2026', '11/19/2026'], ['006AB000002AAAAYA4', 'B', '25/03/2026', '12/01/2026']]).records;
  assert.equal(recs[0].startDate, '2026-03-05', 'day first: the column has 25/03');
  assert.equal(recs[0].endDate, '2026-11-19', 'month first: the column has 11/19');
  assert.equal(recs[1].endDate, '2026-12-01');
});

test('columns: the most exact name wins, and "Object: Field" headers are read', () => {
  const m = mapColumns([['ID', 'Opportunity Name', 'Opportunity ID', 'Trial: Trial Status']]);
  assert.equal(m.cols.id, 2);
  assert.equal(m.cols.trialStatus, 3);
});

test('two POVs on one opportunity: both get the row, and its ACV counts once', () => {
  const opps = [{ id: 'a', salesforceUrl: 'https://x.lightning.force.com/lightning/r/Opportunity/006AB000001AAAAYA4/view' }, { id: 'b', salesforceUrl: 'https://x.lightning.force.com/lightning/r/Opportunity/006AB000001AAAA/view' }];
  const { matched } = matchRecords([{ id: '006AB000001AAAA', name: 'N' }], opps);
  assert.deepEqual(matched.map((m) => m.opp.id).sort(), ['a', 'b']);
  const rows = acvOnce([{ id: 'a', sfId: '006AB000001AAAA', stage: 'completed', acv: 100 }, { id: 'b', sfId: '006AB000001AAAA', stage: 'pov', acv: 100 }, { id: 'c', sfId: '', stage: 'pov', acv: 50 }]);
  assert.deepEqual(rows.map((r) => r.acv), [null, 100, 50], 'the open one keeps it');
});

test('close date and closing quarter in different quarters is flagged; the account name too', () => {
  const g = gaps({ stage: 'pov', customer: 'Northwind', closeQuarter: '2026-Q4', salesforce: { closeDate: '2027-01-15', account: 'Contoso Ltd', stage: 'Technical Validation' }, stakeholders: [] }, {});
  assert.ok(g.some((x) => x.key === 'close-quarter'), JSON.stringify(g.map((x) => x.key)));
  assert.ok(g.some((x) => x.key === 'sf-account'));
  const ok = gaps({ stage: 'pov', customer: 'Northwind', closeQuarter: '2027-Q1', salesforce: { closeDate: '2027-01-15', account: 'Northwind Inc', stage: 'Technical Validation' }, stakeholders: [] }, {});
  assert.ok(!ok.some((x) => ['close-quarter', 'sf-account'].includes(x.key)));
});

test('a closed POV, read no more, still takes its name and owner from Salesforce, and nothing else', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { Opportunities } = await import('../src/opportunities.js');
  const { Db } = await import('../src/db.js');
  const db = new Db(fs.mkdtempSync(path.join(os.tmpdir(), 'k-nm-')));
  const at = new Date().toISOString();
  db.write('opportunities', [{ id: 'p1', customer: 'Northwind', name: 'Typed name', stage: 'cancelled', closeQuarter: '2026-Q1', sfHeldAt: at, salesforce: { id: '006AB000001AAAA', stage: 'Closed Lost' }, history: [] }]);
  const opps = new Opportunities(db, { users: { get: () => null }, catalog: {} });
  opps.setSalesforce([{ id: 'p1', rec: { id: '006AB000001AAAA', name: 'Northwind - CxOne 2026', owner: 'Ann Owner', stage: 'Closed Lost', closeQuarter: '2026-Q4' } }], { columns: ['id', 'name', 'owner', 'stage', 'closeQuarter'] }, 'Admin');
  const after = db.read('opportunities', []).find((x) => x.id === 'p1');
  assert.equal(after.name, 'Northwind - CxOne 2026');
  assert.equal(after.salesforce.owner, 'Ann Owner');
  assert.ok(after.sfNamedAt);
  assert.equal(after.closeQuarter, '2026-Q1', 'nothing else');
});

test('MEDDIC: a field that does not count gets a draft from discovery, the toolchain and the criteria, and talking points', async () => {
  const { meddicSuggestions } = await import('../src/meddic-suggest.js');
  const opp = {
    discovery: { painPoints: 'Findings sit in Jira for weeks', goals: 'Pass the PCI audit', teamSize: '120', timeline: 'before the Q2 audit', aiAssistants: 'GitHub Copilot' },
    toolchain: { scm: { tools: ['GitHub'] }, cicd: { tools: ['Jenkins'] }, feedback: { tools: ['Jira'] }, languages: 'Java, Go' },
    criteria: [{ title: 'Scan 20 Java services', priority: 'must', status: 'met' }],
    stakeholders: [{ side: 'customer', name: 'Ann Lee', povRole: 'Champion', title: 'AppSec lead' }, { side: 'customer', name: 'Raj Patel', title: 'CISO' }],
    salesforce: { meddicAt: '2026-12-20T00:00:00Z', painPoints: 'slow triage', champion: '', ciso: 'TBD', useCases: '', closeQuarter: '2027-Q2' },
  };
  const t = meddicSuggestions(opp);
  assert.match(t.painPoints.text, /^slow triage\. Findings sit in Jira for weeks\. Pass the PCI audit$/);
  assert.equal(t.painPoints.from, 'discovery notes');
  assert.ok(t.painPoints.points.length);
  assert.equal(t.champion.text, 'Ann Lee');
  assert.equal(t.ciso.text, 'Raj Patel');
  assert.match(t.useCases.text, /Scan 20 Java services; Scan GitHub in Jenkins pipelines with findings sent to Jira/);
  assert.match(t.compelling.text, /before the Q2 audit/);
  assert.match(t.priorities.text, /GitHub Copilot/);
  assert.match(t.painMetrics.text, /120 developers/);
  const empty = meddicSuggestions({ salesforce: { meddicAt: '2026-12-20T00:00:00Z' } });
  assert.equal(empty.painPoints.text, '', 'nothing known: no draft, only talking points');
  assert.ok(empty.painPoints.points.length >= 2);
});

test('MEDDIC drafts leave a placeholder out', async () => {
  const { meddicSuggestions } = await import('../src/meddic-suggest.js');
  const t = meddicSuggestions({ discovery: { teamSize: '120' }, salesforce: { meddicAt: '2026-12-20T00:00:00Z', painMetrics: 'n/a' } });
  assert.match(t.painMetrics.text, /^120 developers/);
});
