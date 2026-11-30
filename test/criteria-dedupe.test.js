// One success criterion per thing proven: an engine picked on its own and through a business goal is one criterion,
// the same words twice are one, and a POV that already has duplicates can merge them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('no duplicate criteria from goals, picks and the team’s own words; existing duplicates merge', async () => {
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-dedupe-'));
  const app = createApp({ dataDir, startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}/api`;
  const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
  try {
    const cookie = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) })).headers.get('set-cookie').split(';')[0];
    const A = { ...H, Cookie: cookie };
    const call = async (p, method = 'GET', body) => (await fetch(base + p, { method, headers: A, body: body ? JSON.stringify(body) : undefined })).json();
    const bank = await call('/bank');
    const entry = bank.entries.find((e) => e.capabilityId === 'scorecard');
    assert.ok(entry, 'the bank has a goal criterion for Repository Health');

    // The wizard's create: the goal, the same engine picked on its own, and the same words twice.
    const { opportunity: o } = await call('/opportunities', 'POST', { customer: 'Dedupe Co', stage: 'pov', goalIds: [entry.goal], criteria: [{ capabilityId: 'scorecard', priority: 'must' }, { capabilityId: 'sast', priority: 'must' }], custom: [{ title: 'Results reviewed with the AppSec team', priority: 'nice' }, { title: 'results reviewed with the AppSec team ', priority: 'nice' }] });
    const id = o.id;
    let opp = (await call(`/opportunities/${id}`)).opportunity;
    // The goal's criteria came in after the create (as the wizard sends them).
    await call(`/opportunities/${id}/criteria/bulk`, 'POST', { items: [{ capabilityId: 'scorecard', priority: 'must' }], custom: [{ title: 'Results reviewed with the AppSec team', priority: 'nice' }], goalIds: [] });
    opp = (await call(`/opportunities/${id}`)).opportunity;
    const forScorecard = opp.criteria.filter((c) => (c.capabilityId || c.capRef) === 'scorecard');
    assert.equal(forScorecard.length, 1, 'Repository Health once, though picked and in a goal');
    assert.equal(forScorecard[0].goal, entry.goal, 'it serves the goal');
    assert.equal(opp.criteria.filter((c) => /results reviewed with the appsec team/i.test(c.title)).length, 1, 'the same words once');
    assert.equal(opp.criteria.filter((c) => c.capabilityId === 'sast').length, 1);

    // Nothing left to merge after guarded adds (the merge itself is checked below on old-style data).
    assert.equal((await call(`/opportunities/${id}/criteria/merge`, 'POST', {})).merged, 0);
  } finally {
    app.server.close();
    app.stop?.();
  }
});

test('merging: an engine picked on its own folds into the goal criterion testing it; two tests of one engine in a goal stay', async () => {
  const { dupKey } = await import('../src/opportunities.js');
  const all = [
    { id: 'g1', capRef: 'sast', goal: 'BG-01', title: 'Find flaws before release' },
    { id: 'g2', capRef: 'sast', goal: 'BG-01', title: 'Scan two pilot apps on every pull request' },
    { id: 'p1', capabilityId: 'sast', title: 'SAST' },
    { id: 'c1', title: 'Reviewed with AppSec' },
    { id: 'c2', title: 'reviewed with appsec ' },
  ];
  const keys = Object.fromEntries(all.map((c) => [c.id, dupKey(c, all)]));
  assert.equal(keys.p1, keys.g1, 'the pick folds into the goal’s first SAST criterion');
  assert.notEqual(keys.g1, keys.g2, 'the goal’s two SAST tests stay two');
  assert.equal(keys.c1, keys.c2, 'the same words, once');
});

test('merging old duplicates keeps the one furthest along, with the others’ goal, notes and priority', async () => {
  const { Opportunities } = await import('../src/opportunities.js');
  const store = {};
  const db = { read: (k, d) => store[k] ?? d, write: (k, v) => (store[k] = v) };
  const users = { get: () => ({ id: 'a', role: 'admin' }), can: () => true, isBelow: () => true, chain: () => [], visibleIds: () => new Set(['a']), all: () => [{ id: 'a', role: 'admin' }] };
  const catalog = { get: (id) => ({ id, name: id.toUpperCase(), category: 'code' }) };
  const opps = new Opportunities(db, { users, catalog });
  store.opportunities = [{ id: 'o1', customer: 'Old Co', ownerId: 'a', stage: 'pov', criteria: [
    { id: 'g1', capRef: 'scorecard', goal: 'supply', title: 'Repository health', status: 'not_started', priority: 'must', notes: 'from the goal' },
    { id: 'p1', capabilityId: 'scorecard', title: 'Repository Health', status: 'met', priority: 'nice', notes: 'shown on Tuesday' },
  ] }];
  const r = opps.mergeDuplicates({ id: 'a', role: 'admin' }, 'o1', {});
  assert.equal(r.merged, 1);
  const [c] = store.opportunities[0].criteria;
  assert.equal(c.status, 'met', 'the one completed is kept');
  assert.equal(c.goal, 'supply', 'with the goal');
  assert.equal(c.priority, 'must');
  assert.match(c.notes, /shown on Tuesday/);
  assert.match(c.notes, /from the goal/);
});
