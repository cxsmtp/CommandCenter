// A deal won with its POV task cancelled, or with none, is flagged until the SE says how or a read brings the task; a POV
// that is over still takes its tasks, comments and new columns; long texts are kept whole; emails for Gmail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { saveWon, wonOpen, wonItem } from '../src/won-no-pov.js';
import { recordsOf } from '../src/salesforce.js';
import { sfWatched } from '../src/opportunities.js';

const NOW = Date.parse('2026-12-20T10:00:00Z');
const won = (sf = {}, over = {}) => ({ stage: 'won', salesforce: { stage: 'Closed Won', closeDate: '2026-12-01', povTasks: 0, ...sf }, ...over });

test('won without a POV: the task cancelled or none at all, only on a deal won of late and not explained', () => {
  assert.equal(wonOpen(won(), NOW), 'none');
  assert.equal(wonOpen(won({ povTasks: 1, taskStatus: 'Cancelled' }), NOW), 'cancelled');
  assert.equal(wonOpen(won({ povTasks: 1, taskStatus: 'Completed' }), NOW), '');
  assert.equal(wonOpen(won({}, { stage: 'pov' }), NOW), 'none', 'won in Salesforce is enough');
  assert.equal(wonOpen(won({ povTasks: undefined }), NOW), '', 'the POV report was never read');
  assert.equal(wonOpen(won({ closeDate: '2026-01-10' }), NOW), '', 'long ago');
  assert.equal(wonOpen(won({ stage: 'Closed Lost' }, { stage: 'lost' }), NOW), '');
  assert.equal(wonOpen(won({}, { stage: 'cancelled' }), NOW), '');
  assert.equal(wonOpen(won({}, { povCancel: { explainedAt: 'x' } }), NOW), '', 'explained in the cancelled POV’s form');
  const o = won();
  assert.throws(() => saveWon(o, { text: 'dunno' }, { id: 'u' }, NOW), /in a sentence/);
  saveWon(o, { text: 'The demo was enough for the customer' }, { id: 'u', name: 'Sam' }, NOW);
  assert.equal(wonItem(o, NOW), null);
});

test('a closed POV is asked about for 90 days, a year while a task is missing, never when lost or cancelled', () => {
  const at = (d) => new Date(NOW - d * 86_400_000).toISOString();
  const full = { subject: 'POC', taskStatus: 'Completed', demoTask: { done: true } };
  const o = (d, sf, stage = 'won') => ({ stage, sfHeldAt: at(d), salesforce: { stage: 'Closed Won', ...sf } });
  assert.ok(sfWatched(o(10, full), NOW));
  assert.ok(!sfWatched(o(100, full), NOW));
  assert.ok(sfWatched(o(100, { ...full, demoTask: null }), NOW));
  assert.ok(!sfWatched(o(400, {}), NOW));
  assert.ok(!sfWatched(o(10, {}, 'cancelled'), NOW));
});

test('long comments and new columns are kept whole; a cancelled demo does not hide a completed one', () => {
  const long = 'word '.repeat(5000).trim();
  const r = recordsOf([['Opp ID', 'Opportunity Name', 'Subject', 'Status', 'Start Date', 'Comments', 'Full Comments', 'Landing Plan'], ['006AB000006LONGYA4', 'Northwind', 'POC', 'In Progress', '12/01/2026', 'word word', long, long], ['006AB000006LONGYA4', 'Northwind', 'Demo', 'Completed', '11/01/2026', '', '', long], ['006AB000006LONGYA4', 'Northwind', 'Demo', 'Cancelled', '12/05/2026', '', '', long]]).records[0];
  assert.equal(r.taskComments, long);
  assert.equal(r.extra['Landing Plan'].v, long);
  assert.equal(r.demoTask.done, true);
});

test('end to end: flagged, cleared by the next read or by the explanation; the closed POV keeps its own fields; Gmail', async (t) => {
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-won-')), startBackground: false });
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
  const today = new Date().toISOString().slice(0, 10).replace(/^(\d+)-(\d+)-(\d+)$/, '$2/$3/$1');
  const SF = '006AB000006WONAYA4';
  const read = async (tasks, head = []) => {
    const rows = [['Opp ID', 'Account name', 'Opportunity Name', 'Subject', 'Status', 'Stage', 'Close Date', 'Closed Quarter', 'Classic URL', ...head.map(([h]) => h)], ...tasks.map(([subject, status, id = '']) => [SF, 'Northwind', 'Northwind Won', subject, status, 'Closed Won', today, 'Q3-2027', id, ...head.map(([, v]) => v)])];
    const r = await fetch(`${base}/salesforce/import`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': 'POV report.csv', 'Content-Type': 'text/csv', Cookie: cookie }, body: rows.map((x) => x.map((c) => `"${c}"`).join(',')).join('\n') });
    assert.equal(r.status, 200);
  };
  const id = (await call('/opportunities', 'POST', { customer: 'Northwind', stage: 'technical', closeQuarter: '2026-Q4', salesforceUrl: `https://northwind.lightning.force.com/lightning/r/Opportunity/${SF}/view` })).body.opportunity.id;
  assert.equal((await call(`/opportunities/${id}`, 'PATCH', { stage: 'won' })).status, 200);
  const keys = async () => ((await call('/todo')).body.povs.find((p) => p.id === id)?.items ?? []).map((i) => i.key);
  const get = async () => (await call(`/opportunities/${id}`)).body;
  await read([['POC', 'Cancelled']]);
  assert.ok((await keys()).includes('won-no-pov'));
  let d = await get();
  assert.ok(d.won.open && d.won.why === 'cancelled');
  assert.ok(d.row.hygiene.some((h) => h.key === 'won-no-pov'), 'on the Portfolio');
  assert.ok((await call('/meddic-gate')).body.povs.find((p) => p.id === id).held === false, 'still asked about');
  // A second read, the POV being over: the tasks are there now, and a column nobody had before.
  await call(`/opportunities/${id}`, 'PATCH', { closeQuarter: '2026-Q4' });
  const quarter = (await get()).opportunity.closeQuarter;
  await read([['POC', 'Completed', 'https://northwind.my.salesforce.com/00TAB0000012345'], ['Demo', 'Completed']], [['Landing Plan', 'Two teams first']]);
  assert.ok(!(await keys()).includes('won-no-pov'), 'gone the moment the task is read');
  d = await get();
  assert.equal(d.won, null);
  assert.equal(d.opportunity.closeQuarter, quarter, 'nothing set in Kendra changes');
  assert.equal(d.opportunity.salesforce.demoTask.done, true);
  assert.equal(d.opportunity.salesforce.extra['Landing Plan'].v, 'Two teams first');
  assert.match(d.opportunity.sfTaskUrl, /00TAB0000012345/);
  assert.match(JSON.stringify(d.opportunity.history), /Demo task: Completed/);
  await read([['POC', 'Completed']], [['Landing Plan', 'Three teams first']]);
  assert.equal((await get()).opportunity.salesforce.extra['Landing Plan'].v, 'Three teams first', 'kept up to date');
  // The task gone again: flagged again, and explained.
  await read([['Demo', 'Completed']]);
  assert.ok((await keys()).includes('won-no-pov'));
  assert.equal((await call(`/opportunities/${id}/won-no-pov`, 'POST', { text: 'no' })).status, 400);
  assert.equal((await call(`/opportunities/${id}/won-no-pov`, 'POST', { text: 'The demo was enough for the customer' })).status, 200);
  assert.ok(!(await keys()).includes('won-no-pov'));
  assert.match(JSON.stringify((await call('/audit')).body), /Won without a POV \(no POV task in Salesforce\)/);

  const g = await call(`/opportunities/${id}/email/eml`, 'POST', { to: 'ann@northwind.example', subject: 'Hello', body: 'Hi Ann', as: 'gmail' });
  assert.deepEqual([g.body.to, g.body.subject, g.body.files], [['ann@northwind.example'], 'Hello', []]);
  const me = await call('/me', 'PATCH', { prefs: { mailApp: 'gmail' } });
  assert.equal(me.body.user.prefs.mailApp, 'gmail');
  assert.equal((await call('/me', 'PATCH', { prefs: { mailApp: 'auto' } })).body.user.prefs.mailApp, undefined);
  assert.equal((await call('/settings', 'PUT', { mailApp: 'gmail', lateCases: false })).body.settings.lateCases, false);
});
