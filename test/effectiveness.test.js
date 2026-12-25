import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compliance, effectiveness, streak, streakDays, badgesHeld, BADGES } from '../src/effectiveness.js';
import { seMail, summaryMail, nextBadge } from '../src/daily-mail.js';

const NOW = Date.parse('2026-12-15T17:00:00Z');
const base = (o = {}) => ({ id: 'p1', customer: 'Northwind Media', stage: 'pov', startDate: '2026-12-01', endDate: '2027-01-10', salesforceUrl: 'https://northwind.lightning.force.com/lightning/r/Opportunity/006AB000001XyZ1YAK/view', sfTaskUrl: 'https://x.my.salesforce.com/00T000000000001AAA', closeQuarter: '2027-Q1', tenant: { tenant: 't' }, criteria: [{ status: 'met', priority: 'must' }], stakeholders: [{ side: 'customer', email: 'a@b.com' }], notes: [{ at: '2026-12-14T10:00:00Z', text: 'x' }], sessions: [{ id: 's1', date: '2026-12-10', status: 'done', title: 'Kick-off', notes: 'done' }, { id: 's2', date: '2026-12-18', status: 'planned', title: 'Review' }], tasks: [], ...o });

test('compliance: an up-to-date POV has nothing to do; each gap says the action and where', () => {
  assert.deepEqual(compliance(base(), {}, { now: NOW }), []);
  const items = compliance(base({ sfTaskUrl: '', salesforce: { id: '006Ab00000Xyz12' }, closeQuarter: '2026-Q3', endDate: '2026-12-01', notes: [], sessions: [{ id: 's', date: '2026-12-09', title: 'Demo', status: '' }], tenant: null }), {}, { now: NOW });
  const keys = items.map((i) => i.key);
  for (const k of ['task', 'quarter-past', 'overdue', 'tenant', 'notes']) assert.ok(keys.includes(k), k);
  assert.ok(keys.some((k) => k.startsWith('session-notes')));
  assert.equal(items.find((i) => i.key === 'tenant').tab, 'tenant');
  assert.ok(items.every((i) => i.action && i.text));
  assert.ok(compliance(base({ sessions: [] }), {}, { now: NOW }).some((i) => i.key === 'next-meeting'), 'a running POV needs its next meeting');
  assert.ok(!compliance(base({ sfTaskUrl: '' }), {}, { now: NOW }).some((i) => i.key === 'task'), 'not read from Salesforce yet: the read brings the task link');
  assert.deepEqual(compliance(base({ stage: 'won' }), {}, { now: NOW }), [], 'closed POVs ask for nothing');
  assert.ok(compliance(base({ stage: 'technical', startDate: '2026-12-01' }), {}, { now: NOW }).some((i) => i.key === 'start-late'));
});

test('effectiveness: six figures, each a count of POVs of how many, explained POV by POV; no score', () => {
  const good = effectiveness([{ opp: base(), row: { status: { key: 'in-progress', label: 'In progress', reasons: [], blockers: [] } } }], { now: NOW });
  assert.equal(good.score, undefined, 'no total, no weights');
  assert.deepEqual(good.parts.map((p) => p.key), ['schedule', 'held', 'next', 'notes', 'closure', 'records']);
  for (const k of ['schedule', 'held', 'next', 'notes', 'records']) assert.deepEqual([good.parts.find((p) => p.key === k).ok, good.parts.find((p) => p.key === k).n], [1, 1], k);
  assert.ok(good.parts.every((p) => p.how && p.lines.every((l) => l.text)));
  const poor = effectiveness([{ opp: base({ notes: [], sessions: [], endDate: '2026-12-05', sfTaskUrl: '' }), row: { status: { key: 'behind', label: 'Behind', reasons: ['Past its end date (5 Dec 2026)'], blockers: [] } } }], { now: NOW });
  const of = (k) => poor.parts.find((p) => p.key === k);
  assert.deepEqual([of('schedule').ok, of('schedule').n], [0, 1]);
  assert.match(of('schedule').lines[0].text, /end date/);
  assert.equal(of('held').ok + of('next').ok + of('notes').ok + of('records').ok, 0);
  const blocked = effectiveness([{ opp: base(), row: { status: { key: 'blocked', label: 'Blocked', reasons: [], blockers: [{ key: 'tenant-read' }] } } }], { now: NOW });
  assert.equal(blocked.parts.find((p) => p.key === 'schedule').n, 0, 'a tenant that cannot be read is not held against the SE');
  assert.ok(effectiveness([], { now: NOW }).parts.every((p) => p.n === 0), 'nothing to count');
});

test('streaks: days in a row up to date; a badge at 2 and 4 weeks, again only after a new streak', () => {
  let s = null;
  const earned = [];
  const day = (n) => new Date(Date.parse('2026-01-01T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
  for (let i = 0; i < 28; i += 1) {
    const r = streak(s, true, day(i));
    s = r.state;
    earned.push(...r.earned.map((b) => b.key));
  }
  assert.deepEqual(earned, ['2w', '4w']);
  assert.equal(streakDays(s, day(27)), 28);
  assert.equal(streak(s, true, day(27)).earned.length, 0, 'the same day twice changes nothing');
  s = streak(s, false, day(28)).state;
  assert.equal(streakDays(s, day(28)), 0);
  assert.equal(s.best, 28);
  for (let i = 29; i < 43; i += 1) s = streak(s, true, day(i)).state;
  assert.deepEqual(badgesHeld(s).map((b) => [b.key, b.times]), [['4w', 1], ['2w', 2]]);
  assert.equal(BADGES.length, 6);
  assert.equal(nextBadge(20).key, '4w');
});

test('the emails: specific actions with direct links, a thank-you when all is done, and the supervisor’s summary', () => {
  const povs = [{ id: 'p1', customer: 'Northwind Media', link: 'https://k/#/opp/p1', items: [{ text: 'No SFDC task link', action: 'Add the SFDC task link (Edit details)', link: 'https://k/#/opp/p1/overview' }] }];
  const m = seMail({ se: { name: 'Sam SE' }, from: 'Tia Lead', org: 'Kendra', povs });
  assert.match(m.subject, /1 thing to update on Northwind Media/);
  assert.match(m.text, /Add the SFDC task link[\s\S]*https:\/\/k\/#\/opp\/p1\/overview/);
  assert.match(m.text, /Tia Lead$/);
  assert.match(m.html, /href="https:\/\/k\/#\/opp\/p1\/overview"/);
  const ok = seMail({ se: { name: 'Sam SE' }, from: 'Tia Lead', org: 'Kendra', povs: [{ ...povs[0], items: [] }], streak: { days: 14, best: 14 }, earned: [BADGES[0]] });
  assert.ok(ok.ok);
  assert.match(ok.subject, /2-week streak/);
  assert.match(ok.text, /Thank you/);
  const row = { name: 'Sam SE', ok: false, items: 1, schedule: { ok: 1, n: 2 }, streak: 0, badges: [], running: 1, late: 0, povs, days: 5, okDays: 3, earned: [] };
  const sum = summaryMail({ to: { name: 'Tia Lead' }, org: 'Kendra', ses: [row], day: '2026-12-15', insightsLink: 'https://k/#/insights' });
  assert.match(sum.subject, /0 of 1 SEs up to date/);
  assert.match(sum.text, /Sam SE: 1 thing to update · on schedule 1\/2/);
  assert.doesNotMatch(sum.text, /score/i);
  const week = summaryMail({ to: { name: 'Tia Lead' }, org: 'Kendra', ses: [row], weekly: true, day: '2026-12-18', weekFrom: '2026-12-14' });
  assert.match(week.text, /3\/5 days up to date/);
});

test('the emails read as the morning or the evening they are sent in', () => {
  const povs = [{ id: 'p1', customer: 'Northwind Media', link: 'https://k/#/opp/p1', items: [{ text: 'No SFDC task link', action: 'Add the SFDC task link', link: 'https://k/#/opp/p1/overview' }] }];
  const am = seMail({ se: { name: 'Sam SE' }, from: 'Tia Lead', org: 'Kendra', povs, when: 'morning' });
  assert.match(am.subject, /^Today: 1 thing to update on Northwind Media$/);
  assert.match(am.text, /To start your day, please update/);
  assert.match(am.html, /at the start of each working day/);
  const pm = seMail({ se: { name: 'Sam SE' }, from: 'Tia Lead', org: 'Kendra', povs });
  assert.match(pm.text, /Before you finish today/);
  const row = { name: 'Sam SE', ok: false, items: 1, schedule: { ok: 1, n: 2 }, streak: 0, badges: [], running: 1, late: 0, povs, days: 1, okDays: 0, earned: [] };
  const sum = summaryMail({ to: { name: 'Tia Lead' }, org: 'Kendra', ses: [row], day: '2026-12-16', when: 'morning' });
  assert.match(sum.subject, /this morning/);
  assert.match(sum.text, /as 2026-12-16 starts/);
});

test('compliance: the Salesforce opportunity link is urgent when missing, not valid, or shared with another POV', () => {
  const NOW2 = Date.parse('2026-12-15T09:00:00Z');
  const keyOf = (o, opt = {}) => compliance(base(o), {}, { now: NOW2, ...opt }).filter((i) => i.key === 'sf-link');
  assert.deepEqual(keyOf({}), []);
  assert.match(keyOf({ salesforceUrl: '' })[0].text, /Urgent: no Salesforce opportunity link/);
  assert.match(keyOf({ salesforceUrl: 'https://northwind.lightning.force.com/lightning/r/Account/001AB000001XyZ1/view' })[0].text, /not valid/);
  const shared = keyOf({}, { sharedWith: ['Northwind Labs'] })[0];
  assert.equal(shared.level, 'bad');
  assert.match(shared.text, /Northwind Labs has the same Salesforce opportunity/);
});
