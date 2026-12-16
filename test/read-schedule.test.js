// Which tenants are read on the clock, and which once a day.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Monitor } from '../src/monitor.js';

const HOUR = 3_600_000;
function setup({ stages, fail = {} }) {
  const reads = [];
  const source = {
    ids: () => Object.keys(stages),
    polled: (id) => stages[id] === 'pov',
    closed: (id) => ['completed', 'won', 'lost', 'cancelled'].includes(stages[id]),
    connection: (id) => ({ tenant: id, apiKey: 'k', baseUrl: 'https://x', iamUrl: 'https://x' }),
  };
  const collectFn = async (c) => {
    reads.push(c.tenant);
    if (fail[c.tenant]) throw Object.assign(new Error('refused'), { status: 401, kind: 'key-invalid' });
    return { at: new Date().toISOString(), scans: [], identity: { license: { end: c.tenant === 'ended' ? '2020-01-01' : '2099-01-01' } } };
  };
  const m = new Monitor({ source, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'rs-')), intervalMinutes: 15, collectFn });
  return { m, reads };
}

test('tenants: running ones on the clock; a refused key, an ended licence or a finished POV once a day; Refresh reads at once', async () => {
  const { m, reads } = setup({ stages: { run: 'pov', key: 'pov', ended: 'pov', done: 'completed', gone: 'cancelled' }, fail: { key: true } });
  for (const id of ['run', 'key', 'ended', 'done', 'gone']) await m.refresh(id, { force: true });
  const next = (id) => (Date.parse(m.live(id).nextAt) - Date.now()) / HOUR;
  assert.ok(next('run') <= 0.75, 'a running POV: every 15 minutes (45 when quiet)');
  for (const id of ['key', 'ended', 'done', 'gone']) assert.ok(next(id) > 23, `${id}: once a day`);
  assert.equal(m.live('key').daily, 'key refused');
  assert.equal(m.live('ended').daily, 'licence ended');
  assert.equal(m.live('done').daily, 'POV finished');
  assert.equal(m.live('run').daily, '');
  // The clock does not read them again before the day is out; Refresh on the POV does.
  reads.length = 0;
  await m.refresh('done');
  await m.refresh('key');
  assert.deepEqual(reads, [], 'not before their time');
  await m.refresh('done', { force: true });
  assert.deepEqual(reads, ['done']);
  assert.equal(m.load().daily, 4);
  m.stop();
});
