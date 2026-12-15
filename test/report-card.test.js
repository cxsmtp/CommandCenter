import test from 'node:test';
import assert from 'node:assert/strict';
import { figures, reportCard, targetOf, cleanTarget, quarterSpan } from '../src/report-card.js';

const now = Date.parse('2026-12-15T10:00:00Z');
const opp = (o) => ({ id: o.id, customer: o.id, ownerId: 'a', stage: 'pov', history: [], sessions: [], ...o });
const pair = (o) => ({ opp: opp(o), row: {} });

test('the quarter: its days and which day today is', () => {
  const s = quarterSpan(now);
  assert.equal(s.quarter, '2026-Q4');
  assert.equal(s.start, '2026-10-01');
  assert.equal(s.end, '2026-12-31');
  assert.equal(s.days, 92);
  assert.equal(s.day, 76);
});

test('report card figures are counted from the records', () => {
  const list = [
    pair({ id: 'w1', stage: 'won', acv: 100000, endDate: '2026-11-20', history: [{ at: '2026-11-22T09:00:00Z', what: 'Stage: POV completed → Won' }] }),
    pair({ id: 'w-old', stage: 'won', acv: 50000, endDate: '2026-05-01', history: [{ at: '2026-05-01T09:00:00Z', what: 'Stage: POV completed → Won' }] }),
    pair({ id: 'l1', stage: 'lost', endDate: '2026-10-10', history: [{ at: '2026-10-20T09:00:00Z', what: 'Stage: POV running → Lost' }] }),
    pair({ id: 'p1', stage: 'pov', acv: 200000, closeQuarter: '2026-Q4', endDate: '2027-01-10', sessions: [{ date: '2026-12-01', status: 'done' }, { date: '2026-12-20', status: 'planned' }] }),
    pair({ id: 'off', stage: 'won', acv: 900000, insightsOff: true, endDate: '2026-12-01' }),
  ];
  const f = figures(list, { wins: 4, acv: 400000 }, { now });
  assert.equal(f.won.count, 1, 'won this quarter only; left-out POVs do not count');
  assert.equal(f.won.acv, 100000);
  assert.equal(f.pace.wins, 3.3);
  assert.equal(f.winRate.won, 2);
  assert.equal(f.winRate.decided, 3);
  assert.equal(f.winRate.pct, 67);
  assert.equal(f.onTime.total, 2);
  assert.equal(f.onTime.ok, 1, 'closed 2 days after its end is on time; 10 days is late');
  assert.equal(f.onTime.list.find((x) => x.id === 'l1').late, 10);
  assert.equal(f.pipeline.count, 1);
  assert.equal(f.pipeline.left, 300000);
  assert.equal(f.pipeline.coverage, 67);
  assert.equal(f.meetings.count, 1);
  assert.equal(f.upToDate.total, 1);
});

test('targets: the person’s own, else the one for every SE; a team’s is the sum', () => {
  const targets = { '2026-Q4': { wins: 3, acv: 300000, people: { b: { wins: 5, acv: null } } } };
  assert.deepEqual(targetOf(targets, 'a', '2026-Q4'), { wins: 3, acv: 300000 });
  assert.deepEqual(targetOf(targets, 'b', '2026-Q4'), { wins: 5, acv: 300000 });
  assert.deepEqual(targetOf(targets, 'a', '2027-Q1'), { wins: null, acv: null });
  const card = reportCard([pair({ id: 'x', ownerId: 'a' }), pair({ id: 'y', ownerId: 'b' })], [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], targets, { now });
  assert.deepEqual(card.team.target, { wins: 8, acv: 600000 });
  assert.equal(card.people.length, 2);
  assert.equal(cleanTarget('500K', { money: true }), 500000);
  assert.equal(cleanTarget('$1.2M', { money: true }), 1200000);
  assert.equal(cleanTarget(''), null);
  assert.throws(() => cleanTarget('2.5'));
  assert.throws(() => cleanTarget('lots', { money: true }));
});
