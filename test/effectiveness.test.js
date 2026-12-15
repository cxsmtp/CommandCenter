import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compliance, effectiveness, streak, streakDays, badgesHeld, BADGES } from '../src/effectiveness.js';
import { seMail, summaryMail, nextBadge } from '../src/daily-mail.js';

const NOW = Date.parse('2026-12-15T17:00:00Z');
const base = (o = {}) => ({ id: 'p1', customer: 'Northwind Media', stage: 'pov', startDate: '2026-12-01', endDate: '2027-01-10', sfTaskUrl: 'https://x.my.salesforce.com/00T000000000001AAA', closeQuarter: '2027-Q1', tenant: { tenant: 't' }, criteria: [{ status: 'met', priority: 'must' }], stakeholders: [{ side: 'customer', email: 'a@b.com' }], notes: [{ at: '2026-12-14T10:00:00Z', text: 'x' }], sessions: [{ id: 's1', date: '2026-12-10', status: 'done', title: 'Kick-off', notes: 'done' }, { id: 's2', date: '2026-12-18', status: 'planned', title: 'Review' }], tasks: [], ...o });

test('compliance: an up-to-date POV has nothing to do; each gap says the action and where', () => {
  assert.deepEqual(compliance(base(), {}, { now: NOW }), []);
  const items = compliance(base({ sfTaskUrl: '', closeQuarter: '2026-Q3', endDate: '2026-12-01', notes: [], sessions: [{ id: 's', date: '2026-12-09', title: 'Demo', status: '' }], tenant: null }), {}, { now: NOW });
  const keys = items.map((i) => i.key);
  for (const k of ['task', 'quarter-past', 'overdue', 'tenant', 'notes']) assert.ok(keys.includes(k), k);
  assert.ok(keys.some((k) => k.startsWith('session-notes')));
  assert.equal(items.find((i) => i.key === 'tenant').tab, 'tenant');
  assert.ok(items.every((i) => i.action && i.text));
  assert.ok(compliance(base({ sessions: [] }), {}, { now: NOW }).some((i) => i.key === 'next-meeting'), 'a running POV needs its next meeting');
  assert.deepEqual(compliance(base({ stage: 'won' }), {}, { now: NOW }), [], 'closed POVs ask for nothing');
  assert.ok(compliance(base({ stage: 'technical', startDate: '2026-12-01' }), {}, { now: NOW }).some((i) => i.key === 'start-late'));
});

test('effectiveness: five parts, each explained POV by POV, weighed into one score', () => {
  const good = effectiveness([{ opp: base(), row: { forecast: { criteria: { state: 'on-track' } } } }], { now: NOW });
  assert.ok(good.score >= 85, `score ${good.score}`);
  assert.equal(good.parts.length, 5);
  assert.ok(good.parts.every((p) => p.lines.length === 1 && p.lines[0].text));
  const poor = effectiveness([{ opp: base({ notes: [], sessions: [], endDate: '2026-12-05', sfTaskUrl: '' }), row: { forecast: { criteria: { state: 'late' } } } }], { now: NOW });
  assert.ok(poor.score < 40, `score ${poor.score}`);
  assert.equal(effectiveness([], { now: NOW }).score, null, 'nothing to judge, no score');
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
  const row = { name: 'Sam SE', ok: false, items: 1, score: 62, scoreBefore: 60, streak: 0, badges: [], running: 1, late: 0, povs, days: 5, okDays: 3, earned: [] };
  const sum = summaryMail({ to: { name: 'Tia Lead' }, org: 'Kendra', ses: [row], day: '2026-12-15', insightsLink: 'https://k/#/insights' });
  assert.match(sum.subject, /0 of 1 SEs up to date/);
  assert.match(sum.text, /Sam SE: 1 thing to update · score 62 \(\+2\)/);
  const week = summaryMail({ to: { name: 'Tia Lead' }, org: 'Kendra', ses: [row], weekly: true, day: '2026-12-18', weekFrom: '2026-12-14' });
  assert.match(week.text, /3\/5 days up to date/);
});
