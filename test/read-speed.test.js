// A tenant read asks for the pages of a list side by side: nothing is lost or repeated, whatever the tenant answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scansSince } from '../src/collector.js';
import { mergeProof, mergeProofGently } from '../src/proof.js';

const T0 = Date.parse('2026-12-01T00:00:00Z');
const scan = (i) => ({ id: `s${i}`, projectId: `p${i % 7}`, projectName: `Northwind ${i % 7}`, status: 'Completed', createdAt: new Date(T0 + i * 60_000).toISOString(), updatedAt: new Date(T0 + i * 60_000 + 30_000).toISOString(), engines: ['sast'] });
/** A client over a list of `n` scans, newest first; `grow` scans start after the first page was answered. */
function fake(n, { grow = 0, total = true } = {}) {
  let list = Array.from({ length: n }, (_, i) => scan(i)).reverse();
  const c = { calls: 0, active: 0, peak: 0 };
  c.request = async (_path, { query }) => {
    c.calls += 1;
    c.active += 1;
    c.peak = Math.max(c.peak, c.active);
    const scans = list.slice(query.offset, query.offset + query.limit);
    const count = list.length;
    if (query.offset === 0) list = [...Array.from({ length: grow }, (_, i) => scan(n + i)).reverse(), ...list];
    await new Promise((r) => setTimeout(r, 2));
    c.active -= 1;
    return { scans, ...(total ? { filteredTotalCount: count } : {}) };
  };
  return c;
}
const ids = (rows) => rows.map((r) => r.id);
const want = (n) => Array.from({ length: n }, (_, i) => `s${n - 1 - i}`);

test('every page is read once, in order, several at a time', async () => {
  for (const n of [0, 1, 99, 100, 101, 300, 1234]) {
    const c = fake(n);
    assert.deepEqual(ids(await scansSince(c, '2026-01-01T00:00:00Z', 5000)), want(n), String(n));
    assert.equal(c.calls, Math.max(1, Math.ceil(n / 100)), `${n}: no page asked for twice or for nothing`);
    assert.ok(c.peak <= 5);
  }
});

test('scans that start while the list is read push nothing out of it; without a total, pages are read until one is not full', async () => {
  for (const [n, grow] of [[950, 60], [1000, 60], [950, 230]]) {
    const got = ids(await scansSince(fake(n, { grow }), '2026-01-01T00:00:00Z', 5000));
    assert.equal(new Set(got).size, got.length, 'none twice');
    // Some of the new ones may already be in; the next read brings the rest. All that were there are.
    assert.deepEqual(got.filter((id) => Number(id.slice(1)) < n), want(n), `${n}+${grow}`);
  }
  assert.deepEqual(ids(await scansSince(fake(730, { total: false }), '2026-01-01T00:00:00Z', 5000)), want(730));
  assert.equal((await scansSince(fake(1234), '2026-01-01T00:00:00Z', 500)).length, 500);
});

test('the proof record counts a scan once, also when the day of overlap is read again after a long first read', async () => {
  const all = await scansSince(fake(5000), '2026-01-01T00:00:00Z', 20_000);
  const first = await mergeProofGently(null, all, { tenant: 'northwind', at: '2026-12-05T00:00:00Z' });
  assert.deepEqual(first, mergeProof(null, all, { tenant: 'northwind', at: '2026-12-05T00:00:00Z' }));
  assert.equal(first.scans, 5000);
  const next = await mergeProofGently(first, all.slice(0, 1400), { tenant: 'northwind' });
  assert.equal(next.scans, 5000);
  assert.equal(next.engines.sast.count, 5000);
});
