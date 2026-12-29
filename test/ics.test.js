import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar, meetingTitle, zonedToUtc, invitees } from '../src/ics.js';

const opp = {
  id: 'o1',
  customer: 'Northwind Media',
  startDate: '2027-01-04',
  endDate: '2027-02-01',
  criteria: [{ id: 'c1' }],
  stakeholders: [
    { name: 'Pat Doe', email: 'pat@northwind.example', side: 'customer' },
    { name: 'Morgan Boss', email: 'morgan@northwind.example', side: 'customer', inDeck: false },
    { name: 'No Invite', email: 'no@northwind.example', invite: false },
    { name: 'No Email' },
    { name: 'Sam Se', email: 'se@checkmarx.com', side: 'internal' },
  ],
  sessions: [
    { id: 's1', date: '2027-01-04', time: '09:30', minutes: 90, type: 'launch', title: 'POV launch & setup' },
    { id: 's2', date: '2027-01-11', type: 'checkpoint', title: 'Jenkins pipeline review' },
    { id: 's3', date: '2027-01-25', time: '15:00', minutes: 60, type: 'wrapup', title: '' },
  ],
};
const owner = { name: 'Sam Se', email: 'se@checkmarx.com' };

test('meeting titles: customer, Checkmarx POV, and the meeting', () => {
  assert.equal(meetingTitle('Northwind Media', opp.sessions[0]), 'Northwind Media - Checkmarx POV: Launch');
  assert.equal(meetingTitle('Northwind Media', opp.sessions[1]), 'Northwind Media - Checkmarx POV: Jenkins pipeline review');
});

test('local times become UTC through the time zone, daylight saving included', () => {
  assert.equal(new Date(zonedToUtc('2027-01-04', '09:30', 'America/New_York')).toISOString(), '2027-01-04T14:30:00.000Z');
  assert.equal(new Date(zonedToUtc('2027-07-05', '09:30', 'America/New_York')).toISOString(), '2027-07-05T13:30:00.000Z');
  assert.equal(new Date(zonedToUtc('2027-01-04', '09:30', 'Asia/Kolkata')).toISOString(), '2027-01-04T04:00:00.000Z');
});

test('invitees: invited people with an email, the SE as organiser only', () => {
  assert.deepEqual(invitees(opp, owner).map((p) => p.name), ['Pat Doe', 'Morgan Boss']);
});

test('the series is one recurring invite with every meeting as its own occurrence', () => {
  const { text } = calendar(opp, opp.sessions, { owner, tz: 'UTC', defaultTime: '11:00', defaultMinutes: 45, now: Date.UTC(2026, 11, 14) });
  const unfolded = text.replace(/\r\n /g, '');
  assert.match(text, /^BEGIN:VCALENDAR\r\n/);
  assert.match(text, /METHOD:REQUEST/);
  assert.ok(text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  const events = unfolded.split('BEGIN:VEVENT').slice(1);
  assert.equal(events.length, 4);
  const uids = new Set(events.map((e) => /UID:(.+)/.exec(e)[1].trim()));
  assert.equal(uids.size, 1, 'one series');
  assert.match(events[0], /RRULE:FREQ=DAILY;UNTIL=20270125T093000Z/);
  assert.match(events[0], /EXDATE:20270105T093000Z,/);
  assert.doesNotMatch(events[0], /EXDATE:[^\r\n]*20270111T/);
  assert.match(events[2], /RECURRENCE-ID:20270111T093000Z/);
  assert.match(events[2], /DTSTART:20270111T110000Z/);
  assert.match(events[2], /DTEND:20270111T114500Z/);
  assert.match(events[2], /SUMMARY:Northwind Media - Checkmarx POV: Jenkins pipeline review/);
  assert.match(events[1], /DTEND:20270104T110000Z/);
  assert.match(events[3], /SUMMARY:Northwind Media - Checkmarx POV: Wrap-up/);
  assert.match(unfolded, /ORGANIZER;CN="Sam Se":mailto:se@checkmarx.com/);
  assert.match(unfolded, /ATTENDEE;CN="Morgan Boss"[^\r\n]*mailto:morgan@northwind.example/);
  assert.doesNotMatch(unfolded, /no@northwind|ATTENDEE[^\r\n]*se@checkmarx/);
});

test('one meeting is a plain invite', () => {
  const { text } = calendar(opp, [opp.sessions[2]], { owner, tz: 'UTC', series: false });
  assert.doesNotMatch(text, /RRULE|RECURRENCE-ID/);
  assert.match(text, /UID:s3@kendra.pov/);
});

test('a follow-up email is logged like a meeting but never gets an invite', async () => {
  const { upcoming } = await import('../src/ics.js');
  const { SESSION_TYPES } = await import('../src/opportunities.js');
  assert.equal(SESSION_TYPES.followup_email, 'Follow-up email');
  assert.equal(SESSION_TYPES.checkpoint, 'Follow-up meeting');
  const opp = { customer: 'Northwind', sessions: [{ id: 'a', type: 'checkpoint', date: '2027-01-05', title: 'Follow-up meeting' }, { id: 'b', type: 'followup_email', date: '2027-01-08', title: 'Follow-up email' }] };
  assert.deepEqual(upcoming(opp, '2027-01-01').map((s) => s.id), ['a']);
});

test('converting check-ins: in each week the second empty check-in becomes a follow-up email; one with any details never changes', async () => {
  const { followupSplit } = await import('../src/opportunities.js');
  const c = (id, date, extra = {}) => ({ id, type: 'checkpoint', date, title: 'Check-in call', ...extra });
  // Week of 4 Jan 2027: Tue + Fri; week of 11 Jan: Mon + Thu, the Thu one has notes; week of 18 Jan: one with attendees, one with its own title.
  const sessions = [c('a', '2027-01-05'), c('b', '2027-01-08'), c('c', '2027-01-11'), c('d', '2027-01-14', { notes: 'agenda sent' }), c('e', '2027-01-18', { attendees: 'Ann' }), c('f', '2027-01-21', { title: 'Pipeline review' }), c('g', '2026-12-20')];
  assert.deepEqual(followupSplit(sessions, '2027-01-01'), ['b']);
  assert.deepEqual(followupSplit([...sessions, { id: 'x', type: 'followup_email', date: '2027-01-06' }], '2027-01-01'), [], 'a week that has its follow-up email already is left alone');
});
