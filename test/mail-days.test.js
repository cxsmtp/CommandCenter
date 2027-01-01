// The days each person's Kendra emails come: theirs to pick, at least as many as their supervisor asks for.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
const { createApp } = await import('../src/server.js');
const { mailPlan, daysWords } = await import('../src/mail-days.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maildays-'));
const app = createApp({ dataDir: dir, startBackground: false });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}/api`;
after(async () => {
  await app.close?.();
  app.server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
const ck = {};
const login = async (w, email, password) => (ck[w] = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email, password }) })).headers.get('set-cookie').split(';')[0]);
const call = async (w, p, method = 'GET', body) => {
  const res = await fetch(base + p, { method, headers: { ...H, Cookie: ck[w] }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
};
await login('admin', 'admin@meridian.local', 'admin-password-123');
const add = async (w, email, name, role, managerId) => {
  const id = (await call('admin', '/users', 'POST', { email, name, role, password: 'long-password-1', managerId })).body.user.id;
  await login(w, email, 'long-password-1');
  await call(w, '/me/password', 'POST', { current: 'long-password-1', next: 'long-password-2' });
  await login(w, email, 'long-password-2');
  return id;
};
const tia = await add('tia', 'tia@checkmarx.com', 'Tia Lead', 'team_lead');
const sam = await add('sam', 'sam@checkmarx.com', 'Sam Engineer', 'associate', tia);
const ana = await add('ana', 'ana@checkmarx.com', 'Ana Engineer', 'associate', tia);
for (const [w, n] of [['sam', 1], ['ana', 2]]) {
  const r = await call(w, '/opportunities', 'POST', { customer: `Northwind ${w}`, stage: 'technical', salesforceUrl: `https://northwind.my.salesforce.com/006AB000000MD0${n}`, sfTaskUrl: `https://northwind.my.salesforce.com/00TAB000000MD0${n}` });
  assert.equal(r.status, 201, JSON.stringify(r.body));
}
await call('admin', '/daily-mail', 'PUT', { hour: 8, tz: 'UTC', weeklyOn: 4 });
const plan = async (w) => (await call(w, '/me/mail-days')).body;

test('the plan: every working day until picked; the person’s minimum before the team’s; topped up when it goes up', () => {
  const boss = { prefs: { teamMailMin: 2 } };
  assert.deepEqual(mailPlan({ prefs: {} }, { prefs: {} }), { days: [1, 2, 3, 4, 5], min: 5, minFrom: '', own: null });
  assert.deepEqual(mailPlan({ prefs: { mailDays: [4, 2] } }, boss).days, [2, 4]);
  assert.deepEqual(mailPlan({ prefs: { mailDays: [2], mailMin: 3 } }, boss).days, [1, 2, 3]);
  assert.equal(mailPlan({ prefs: { mailDays: [2] } }).min, 1, 'with no supervisor, their own to choose');
  assert.equal(daysWords([1, 3, 5]), 'each Mon, Wed and Fri');
  assert.equal(daysWords([1, 2, 3, 4, 5]), 'each working day');
});

test('nobody goes under the minimum; only a supervisor or an Admin sets it', async () => {
  assert.equal((await call('sam', '/me/mail-days', 'PUT', { days: [1, 3, 5] })).status, 400, 'every working day until the supervisor lowers it');
  assert.equal((await call('sam', '/daily-mail/minimum', 'PUT', { min: 1 })).status, 400);
  assert.equal((await call('sam', '/daily-mail/minimum', 'PUT', { id: sam, min: 1 })).status, 403);
  assert.equal((await call('sam', '/daily-mail/minimum', 'PUT', { id: ana, min: 1 })).status, 403);
  await call('sam', '/me', 'PATCH', { prefs: { mailMin: 1, teamMailMin: 1, mailDays: [1] } });
  assert.equal((await plan('sam')).min, 5, 'not through the profile either');
  assert.equal((await call('tia', '/daily-mail/minimum', 'PUT', { min: 9 })).status, 400);
  const r = await call('tia', '/daily-mail/minimum', 'PUT', { min: 3 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.people.map((p) => [p.name, p.min, p.picked]), [['Ana Engineer', 3, false], ['Sam Engineer', 3, false]]);
  assert.ok((await call('sam', '/notices')).body.items.some((n) => /at least 3 a week: pick your days/.test(n.text)), 'told');
  assert.equal((await call('sam', '/me/mail-days', 'PUT', { days: [1, 3] })).status, 400);
  assert.deepEqual((await call('sam', '/me/mail-days', 'PUT', { days: [5, 3, 1] })).body.days, [1, 3, 5]);
  await call('tia', '/daily-mail/minimum', 'PUT', { id: ana, min: 1 });
  assert.deepEqual((await call('ana', '/me/mail-days', 'PUT', { days: [2] })).body.days, [2]);
  assert.equal((await call('tia', '/daily-mail')).body.people.find((p) => p.id === ana).own, 1);
  assert.equal((await call('admin', '/daily-mail/minimum', 'PUT', { managerId: tia, min: 2 })).status, 200);
  assert.equal((await plan('sam')).min, 2);
});

test('each gets the emails on their days only; the daily check and the weekly summary keep going', async () => {
  const sent = [];
  Object.defineProperty(app.mailer, 'configured', { get: () => true, configurable: true });
  app.mailer.send = async (m) => sent.push(m);
  await call('tia', '/me/mail-days', 'PUT', { days: [1, 2, 3, 4, 5] });
  const perDay = {};
  for (const [name, day] of [['Mon', '2027-01-04'], ['Tue', '2027-01-05'], ['Wed', '2027-01-06'], ['Thu', '2027-01-07'], ['Fri', '2027-01-08'], ['Sat', '2027-01-09']]) {
    sent.length = 0;
    await app.dailyMails({ now: Date.parse(`${day}T09:00:00Z`) });
    await app.dailyMails({ now: Date.parse(`${day}T09:10:00Z`) });
    perDay[name] = sent.map((m) => m.to[0].split('@')[0]).sort().join(' ');
    if (name === 'Mon') assert.match(sent.find((m) => m.to[0].startsWith('sam')).body + sent.find((m) => m.to[0].startsWith('sam')).html, /of Mon, Wed and Fri by/);
  }
  assert.deepEqual(perDay, { Mon: 'sam tia', Tue: 'ana tia', Wed: 'sam tia', Thu: 'tia tia', Fri: 'sam tia', Sat: '' });
  assert.deepEqual(Object.keys(app.db.read('seDaily', {}).days).filter((d) => d.startsWith('2027-01')).length, 5, 'checked every working day');
});

test('a supervisor with their own days still gets the week’s summary on its day', async () => {
  const sent = [];
  app.mailer.send = async (m) => sent.push(m);
  app.users.setMail(tia, { mailDays: [1] });
  await app.dailyMails({ now: Date.parse('2027-01-14T09:00:00Z') });
  const mine = sent.filter((m) => m.to[0].startsWith('tia'));
  assert.equal(mine.length, 1);
  assert.match(mine[0].subject, /week/);
  sent.length = 0;
  await app.dailyMails({ now: Date.parse('2027-01-15T09:00:00Z') });
  assert.ok(!sent.some((m) => m.to[0].startsWith('tia')));
});

test('falling behind: one urgent thing standing 5 working days is told once, again a week later, and never for a long list that moves', async () => {
  const { behindStep, waitedOf } = await import('../src/behind.js');
  const pov = (...keys) => [{ id: 'p', customer: 'Northwind', items: keys.map((key) => ({ key, text: key, level: key === 'soft' ? 'warn' : 'bad' })) }];
  const days = ['2027-02-01', '2027-02-02', '2027-02-03', '2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12'];
  let st;
  const told = days.filter((d) => {
    const r = behindStep(st, pov('end', 'soft'), d);
    st = r.state;
    return r.tell.length;
  });
  assert.deepEqual(told, ['2027-02-05', '2027-02-12']);
  assert.deepEqual(waitedOf(st, pov('end', 'soft')).map((w) => [w.id, w.days]), [['p|end', 10]]);
  assert.deepEqual(behindStep(st, pov('soft'), '2027-02-15').state, { items: {} }, 'done: forgotten');
  st = undefined;
  for (const d of days) {
    const r = behindStep(st, pov(d, `${d}x`), d);
    st = r.state;
    assert.equal(r.tell.length, 0, 'new things every day are not falling behind');
  }

  // Through the daily check: Sam's own supervisor is told under the bell, and sees it on Team to do.
  const bell = async () => (await call('tia', '/notices')).body.items.filter((n) => n.kind === 'behind' && /^Sam Engineer may need a hand/.test(n.text));
  const before = (await bell()).length;
  for (const d of days.slice(0, 5)) await app.dailyMails({ now: Date.parse(`${d}T09:00:00Z`) });
  const got = await bell();
  assert.ok(got.length > before || before > 0, 'told');
  assert.match(got[0].text, /urgent things? waiting 5 working days or more/);
  assert.ok((await call('tia', '/todo')).body.team.find((x) => x.name === 'Sam Engineer').waited[0].days >= 5);
  // Turned off by the supervisor: nothing more.
  assert.equal((await call('tia', '/me', 'PATCH', { prefs: { teamBehind: false } })).status, 200);
  assert.equal((await call('tia', '/daily-mail')).body.teamBehind, false);
  const n = (await bell()).length;
  for (const d of days.slice(5)) await app.dailyMails({ now: Date.parse(`${d}T09:00:00Z`) });
  for (const d of ['2027-02-15', '2027-02-16']) await app.dailyMails({ now: Date.parse(`${d}T09:00:00Z`) });
  assert.equal((await bell()).length, n);
});
