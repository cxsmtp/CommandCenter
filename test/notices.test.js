import test from 'node:test';
import assert from 'node:assert/strict';
import { Notices, dueNotices } from '../src/notices.js';

const memDb = () => {
  const m = new Map();
  return { read: (k, f) => (m.has(k) ? structuredClone(m.get(k)) : f), write: (k, v) => m.set(k, structuredClone(v)) };
};

test('a notice is given once per key, counted unread until read', () => {
  const told = [];
  const n = new Notices(memDb(), (u, x) => told.push([u, x.text]));
  assert.ok(n.add('u1', { kind: 'end', text: 'Acme: 5 days left', key: 'end-7|o1|2026-12-20' }));
  assert.equal(n.add('u1', { kind: 'end', text: 'Acme: 4 days left', key: 'end-7|o1|2026-12-20' }), null, 'the same moment, not twice');
  assert.ok(n.add('u2', { kind: 'end', text: 'Acme: 5 days left', key: 'end-7|o1|2026-12-20' }), 'another person is told too');
  assert.equal(n.unread('u1'), 1);
  assert.deepEqual(told.map((x) => x[0]), ['u1', 'u2']);
  assert.equal(n.markRead('u1'), 1);
  assert.equal(n.unread('u1'), 0);
});

test('what a POV says when: quiet, the end near or past, the key about to expire', () => {
  const now = Date.parse('2026-12-11T10:00:00Z');
  const opp = { id: 'o1', customer: 'Northwind Media', stage: 'pov', startDate: '2026-11-20', endDate: '2026-12-15', tenant: { keyExpiresAt: '2026-12-20T00:00:00Z' }, criteria: [{ status: 'met' }, { status: 'in_progress' }, { status: 'na' }] };
  const due = dueNotices(opp, { summary: { lastActivityAt: '2026-12-05T09:00:00Z' } }, now);
  const by = Object.fromEntries(due.map((d) => [d.kind, d]));
  assert.match(by.quiet.text, /no scans for 6 days/);
  assert.match(by.end.text, /4 days left, 1 criterion to go/);
  assert.match(by.key.text, /expires in 9 days/);
  assert.equal(dueNotices({ ...opp, stage: 'won' }, null, now).length, 0, 'only running POVs');
  const moved = dueNotices({ ...opp, endDate: '2026-12-31' }, { summary: { lastActivityAt: '2026-12-11T09:00:00Z' } }, now);
  assert.ok(!moved.some((d) => d.kind === 'end' || d.kind === 'quiet'), 'a later end date and a scan today: nothing to say');
  assert.match(dueNotices({ ...opp, endDate: '2026-12-10' }, null, now).find((d) => d.kind === 'end').text, /has passed, 1 criterion still open/);
});
