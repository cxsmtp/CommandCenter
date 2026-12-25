// Which tenants are read on the clock (in flight and planned), and how the rest are paced.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Monitor } from '../src/monitor.js';
import { tenantCloseItem } from '../src/effectiveness.js';

const HOUR = 3_600_000;
function setup({ stages, fail = {} }) {
  const reads = [];
  const source = {
    ids: () => Object.keys(stages),
    polled: (id) => ['pov', 'first_call', 'discovery', 'technical'].includes(stages[id]),
    stage: (id) => stages[id],
    closed: (id) => ['completed', 'won', 'lost', 'cancelled'].includes(stages[id]),
    connection: (id) => ({ tenant: id, apiKey: 'k', baseUrl: 'https://x', iamUrl: 'https://x' }),
  };
  const collectFn = async (c) => {
    reads.push(c.tenant);
    if (fail[c.tenant] === 'disabled') throw Object.assign(new Error('disabled'), { status: 400, kind: 'tenant-disabled' });
    if (fail[c.tenant]) throw Object.assign(new Error('refused'), { status: 401, kind: 'key-invalid' });
    const soon = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    return { at: new Date().toISOString(), scans: [], identity: { license: { end: c.tenant === 'ended' ? '2020-01-01' : c.tenant.startsWith('near') ? soon : '2099-01-01' } } };
  };
  const m = new Monitor({ source, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'rs-')), intervalMinutes: 15, collectFn });
  return { m, reads };
}

test('tenants: in flight and planned on the clock; on hold and cancelled every 3 days; finished only near the licence end; disabled ones no more', async () => {
  const { m, reads } = setup({ stages: { run: 'pov', plan: 'discovery', key: 'pov', ended: 'pov', done: 'completed', near: 'won', gone: 'cancelled', hold: 'on_hold', holdOff: 'on_hold', doneOff: 'lost' }, fail: { key: true, holdOff: 'disabled', doneOff: 'disabled' } });
  for (const id of ['run', 'plan', 'key', 'ended', 'done', 'near', 'gone', 'hold', 'holdOff', 'doneOff']) await m.refresh(id, { force: true });
  const next = (id) => (Date.parse(m.live(id).nextAt) - Date.now()) / HOUR;
  assert.ok(next('run') <= 0.26, 'a running POV: every interval');
  assert.ok(next('plan') <= 0.26, 'a planned POV: every interval too');
  assert.equal(m.live('run').daily, '');
  assert.equal(m.live('plan').daily, '');
  for (const id of ['key', 'ended']) assert.ok(next(id) > 23 && next(id) < 25, `${id}: once a day`);
  assert.equal(m.live('key').daily, 'key refused');
  assert.equal(m.live('ended').daily, 'licence ended');
  for (const id of ['gone', 'hold']) assert.ok(next(id) > 71 && next(id) < 73, `${id}: every 3 days`);
  assert.equal(m.live('hold').daily, 'On hold: read every 3 days');
  assert.match(m.live('done').daily, /near the licence end \(2099-01-01\)/);
  assert.ok(next('done') > 24 * 300, 'finished, licence far off: not read until near its end');
  assert.match(m.live('near').daily, /read daily until the tenant is disabled/);
  assert.ok(next('near') > 23 && next('near') < 25);
  for (const id of ['holdOff', 'doneOff']) assert.ok(next(id) > 24 * 300, `${id}: tenant disabled, not read again`);
  assert.match(m.live('doneOff').daily, /tenant disabled/);
  // The clock does not read them before their time; Refresh on the POV does.
  reads.length = 0;
  await m.refresh('done');
  await m.refresh('key');
  await m.refresh('holdOff');
  assert.deepEqual(reads, [], 'not before their time');
  await m.refresh('done', { force: true });
  assert.deepEqual(reads, ['done']);
  m.stop();
});

test('a closed POV whose tenant still works: a support case, or kept only for production', () => {
  const now = Date.parse('2027-03-10T09:00:00Z');
  const opp = (stage, more = {}) => ({ stage, tenant: { name: 'northwind' }, ...more });
  assert.equal(tenantCloseItem(opp('pov'), { end: '2027-03-11', answering: true }, { now }), null, 'still running: a licence ending during the POV is fine');
  assert.equal(tenantCloseItem(opp('won'), { end: '2027-03-11', answering: false }, { now }), null, 'already disabled');
  const far = tenantCloseItem(opp('completed'), { end: '2027-06-20', answering: true }, { now });
  assert.equal(far.level, 'bad', 'closed: the tenant does not go on, however far off its licence ends');
  assert.match(far.text, /closed but the tenant northwind is still active \(licence to 2027-06-20\)/);
  assert.match(far.action, /support case/);
  assert.ok(far.production);
  assert.equal(tenantCloseItem(opp('cancelled', { tenantProduction: { at: '2027-03-01' } }), { end: '2027-06-20', answering: true }, { now }), null, 'kept for production');
});
