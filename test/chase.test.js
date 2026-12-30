// The manager's weekly emails: what each SE and each account manager is asked, the log, and the reminders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { askedOf, chaseMail, dueFrom, progressSince } from '../src/chase.js';

const today = '2027-01-12';
const now = Date.parse(`${today}T09:00:00Z`);
const base = { id: 'o1', customer: 'Northwind A', stage: 'pov', startDate: '2027-01-04', endDate: '2027-01-20', salesforceUrl: 'https://northwind.lightning.force.com/lightning/r/Opportunity/006AB000001TSKAYA4/view', criteria: [{ id: 'c1', title: 'Finds the known flaws', test: 'Scan the sample app: all 5 found', status: 'in_progress', priority: 'must', due: '2027-01-10' }, { id: 'c2', title: 'Works for our developers', test: '', status: 'not_started', priority: 'must' }], managerNotes: [{ id: 'n1', text: 'Who decides on their side?', byName: 'Tia Lead', at: '2027-01-08T10:00:00Z', done: false, reply: '' }, { id: 'n2', text: 'Answered one', done: false, reply: 'Yes' }] };
const sf = { stage: 'Requirements Definition', owner: 'Ann Owner', povTasks: 1, taskStatus: 'Not Started', startDate: '2027-01-04', endDate: '2027-01-08', primarySolution: '', techStatus: '', closeDate: '2026-12-31', nextStep: '', painPoints: '', champion: 'TBD', meddicAt: '2027-01-12T08:00:00Z', importedAt: '2027-01-12T08:00:00Z' };
const keys = (l) => l.map((i) => i.key);

test('SE: Salesforce tasks, clear success criteria and open notes, never MEDDIC; account manager: MEDDIC and the opportunity', () => {
  const { se, am } = askedOf({ ...base, salesforce: sf }, { seName: 'Sam Engineer', today, now });
  for (const k of ['status', 'end', 'primarySolution', 'crit-vague', 'crit-late', 'crit-must', 'note-n1']) assert.ok(keys(se).includes(k), k);
  assert.ok(!keys(se).includes('note-n2'), 'a note with an answer is not asked again');
  assert.ok(!se.some((i) => i.part === 'meddic' || /medd/i.test(i.field + i.put)));
  for (const k of ['stage', 'close', 'next']) assert.ok(keys(am).includes(k), k);
  assert.ok(am.filter((i) => i.part === 'meddic').length >= 2);
  const mail = chaseMail({ kind: 'am', name: 'Ann Owner', from: 'Tia Lead', povs: [{ id: 'o1', customer: 'Northwind A', stage: 'pov', links: {}, items: am.map((i) => ({ ...i, id: i.key })) }], progress: progressSince([], []), due: '2027-01-15' });
  assert.match(mail.subject, /^Urgent: MEDDIC needed for the POV to proceed, \d+ updates on 1 opportunity/);
  assert.match(mail.text, /MEDDIC details below are incomplete or inconclusive for the POV to proceed/);
  assert.match(mail.text, /we will not be able to continue with the POV without the MEDDIC details\. A short reply/);
  assert.ok(!/If there is a reason/.test(mail.text));
  assert.match(mail.text, /Please describe each one based on your understanding/);
  assert.match(mail.html, /Inconclusive/);
  const st = se.find((i) => i.key === 'status');
  assert.deepEqual([st.now, st.put, st.where], ['Not Started', 'In Progress', 'POC task']);
});

test('no POC task asks for one task, not each of its fields; completed asks for results and Completed; a closed deal only to close', () => {
  const none = askedOf({ ...base, salesforce: { ...sf, povTasks: 0, taskStatus: '' } }, { seName: 'Sam Engineer', today, now }).se;
  assert.ok(keys(none).includes('task') && !keys(none).includes('status') && !keys(none).includes('end'));
  assert.match(none.find((i) => i.key === 'task').put, /Subject “POC” · Assigned to Sam Engineer · Status In Progress · Start 2027-01-04 · End 2027-01-20/);
  const over = askedOf({ ...base, stage: 'completed', salesforce: { ...sf, taskStatus: 'In Progress', successMet: '' } }, { today, now });
  assert.ok(['crit-result', 'status', 'success'].every((k) => keys(over.se).includes(k)));
  assert.match(over.se.find((i) => i.key === 'status').put, /^Completed/);
  assert.ok(!over.am.some((i) => i.part === 'meddic'), 'MEDDIC is not asked once the POV is over');
  const won = askedOf({ ...base, criteria: [{ title: 'x', test: 'y', status: 'met' }], managerNotes: [], salesforce: { ...sf, stage: 'Closed Won' } }, { today, now });
  assert.deepEqual([keys(won.se), won.am], [['close'], []]);
});

test('what a manager excluded, or the SE marked done, is not asked', () => {
  const { se, am } = askedOf({ ...base, salesforce: sf }, { today, now, skip: (k) => ['overdue', 'meddic', 'manager-n1'].includes(k) });
  assert.ok(!keys(se).includes('end') && !keys(se).includes('note-n1') && !am.some((i) => i.part === 'meddic'));
});

test('due: Friday early in the week, else three working days on', () => {
  assert.deepEqual(['2027-01-11', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16'].map(dueFrom), ['2027-01-15', '2027-01-15', '2027-01-19', '2027-01-20', '2027-01-20']);
});

test('a reminder: only what is open, how often it was asked, thanks for what is done, and says when Salesforce was not read', () => {
  const open = [{ id: 'o1|end', opp: 'o1', key: 'end', part: 'sfdc', where: 'POC task', field: 'End Date', now: 'Empty', put: '2027-01-20', why: '', level: 'bad' }, { id: 'o1|status', opp: 'o1', key: 'status', part: 'sfdc', where: 'POC task', field: 'Status', now: '<b>x</b>', put: 'In Progress', why: '', level: 'bad' }];
  const old = (at, ...k) => ({ at, due: at.slice(0, 10), items: k.map((x) => ({ id: `o1|${x}`, opp: 'o1', customer: 'Northwind A', field: x })) });
  const sent = [old('2027-01-08T09:00:00Z', 'end', 'Next Step'), old('2027-01-01T09:00:00Z', 'end')];
  const p = progressSince(sent, open, () => '2027-01-07T09:00:00Z');
  assert.deepEqual([p.still, p.fresh, p.reminder, p.done.length, p.unread, p.asked['o1|end']], [1, 1, 2, 1, 1, { n: 2, first: '2027-01-01T09:00:00Z' }]);
  assert.equal(progressSince(sent, open, () => '2027-01-09T09:00:00Z').unread, 0);
  const x = chaseMail({ kind: 'se', name: 'Sam Engineer', from: 'Tia Lead', povs: [{ id: 'o1', customer: 'Northwind A', stage: 'pov', links: {}, items: open }], progress: p, due: '2027-01-15', note: 'See <me>' });
  assert.match(x.subject, /^Urgent, reminder 2: 2 updates on 1 POV, by Fri,? 15 Jan$/);
  assert.match(x.text, /Asked 2 times since/);
  assert.match(x.text, /Done since .*thank you: Northwind A: Next Step/);
  assert.ok(!x.html.includes('<b>x</b>') && x.html.includes('See &lt;me&gt;'));
});

test('the email in plain words: each record linked once, its fields under it with exactly what to put', () => {
  const links = { opp: base.salesforceUrl, task: 'https://northwind.lightning.force.com/lightning/r/Task/00TAB000001TSKA/view', kendra: 'https://kendra.example/#/opp/o1' };
  const mail = (opp, o = {}) => {
    const items = askedOf(opp, { seName: 'Sam Engineer', today, now, hasApma: true, ...o }).se.map((i) => ({ ...i, id: i.key }));
    return chaseMail({ kind: 'se', name: 'Sam Engineer', from: 'Tia Lead', povs: [{ id: 'o1', customer: 'Northwind A', name: 'AMA Northwind A CxOne', stage: opp.stage, links, items }], progress: progressSince([], []), due: '2027-01-15' });
  };
  const run = mail({ ...base, salesforce: sf });
  assert.match(run.text, /1\. AMA Northwind A CxOne \(running\)\nPOC task: https:\S+00TAB000001TSKA\/view\n {2}\* Status: set it to In Progress\n {4}\(Now: Not Started\. The POV is running\.\)/);
  assert.match(run.html, /href="[^"]+00TAB000001TSKA\/view">open the task in Salesforce</);
  assert.match(run.html, /href="[^"]+006AB000001TSKAYA4\/view">open it in Salesforce</);
  assert.match(run.html, /href="[^"]+#\/opp\/o1\/criteria">open them in Kendra</);
  assert.ok(!/☁️|🎯|<table|What to put/.test(run.html));
  // A completed POV: every open criterion by name, however many.
  const many = Array.from({ length: 9 }, (_, i) => ({ title: `Criterion ${i + 1}`, test: 'x', status: 'not_started' }));
  const over = mail({ ...base, stage: 'completed', managerNotes: [], criteria: many, salesforce: { ...sf, taskStatus: 'Completed' } });
  assert.match(over.text, /Without a result: set each one to Completed successfully \(say how it was shown\) or Not met \(say why\):(\n {6}- Criterion \d){9}/);
  // A ❌ without its reason: the very line to add. One whose reason is in the notes by its meaning is not asked.
  const tech = (t) => mail({ ...base, stage: 'technical', managerNotes: [], salesforce: { ...sf, techStatus: t } }).text;
  assert.match(tech('Demo✅ POV🕓 APMA✅ CONF✅ FTR✅ AI✅ DA❌\n10 Jan 27 – SE Kick-off held'), /add this line right under the status line \(\[brackets\] are for you to complete\):\n {6}12 Jan 27 – SE DA: \[why it is ❌\]/);
  assert.ok(!/Technical status/.test(tech('Demo✅POV🕓APMA✅ CONF❌ FTR ✅AI✅DA✅\n10 Jan Sam- still waiting for the CISO’s confirmation on the POV')));
});

test('the account manager sees what the SE noted as inputs, never a sentence with blanks nor what Salesforce already says', async () => {
  const { meddicSuggestions } = await import('../src/meddic-suggest.js');
  const opp = { ...base, discovery: { teamSize: '40' }, toolchain: { scm: { tools: ['GitHub'] } }, salesforce: { ...sf, painMetrics: 'Slow triage' } };
  const tips = meddicSuggestions(opp);
  assert.match(tips.painMetrics.text, /…/, 'the SE’s own draft keeps its blanks');
  const { am } = askedOf(opp, { today, now, tips });
  const pm = am.find((i) => i.field === 'Pain Metrics');
  assert.deepEqual([pm.how, pm.put], ['input', '40 developers; repositories in GitHub']);
  const ce = am.find((i) => /Compelling/.test(i.field));
  assert.ok(!ce.how, 'the close date is Salesforce’s, not an input from the SE');
  const { text } = chaseMail({ kind: 'am', name: 'Ann Owner', from: 'Tia Lead', povs: [{ id: 'o1', customer: 'Northwind A', stage: 'pov', links: {}, items: am.map((i) => ({ ...i, id: i.key })) }], progress: progressSince([], []), due: '2027-01-15' });
  assert.match(text, /Pain Metrics: inputs from SE on the details:\n {6}40 developers; repositories in GitHub\n {4}\(Inconclusive: now “Slow triage”/);
});

test('on the server: managers only, their own team, the file, the log and what the next one asks', async () => {
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-chase-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${app.server.address().port}/api`;
  const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
  const ck = {};
  const raw = (w, p, method = 'GET', body) => fetch(url + p, { method, headers: { ...H, Cookie: ck[w] ?? '' }, body: body && JSON.stringify(body) });
  const call = async (...a) => (await raw(...a)).json();
  const login = async (w, email, password) => (ck[w] = (await raw(w, '/login', 'POST', { email, password })).headers.get('set-cookie').split(';')[0]);
  try {
    await login('admin', 'admin@meridian.local', 'admin-password-123');
    const add = async (w, name, role, managerId) => {
      const email = `${w}@northwind.example`;
      const { user } = await call('admin', '/users', 'POST', { email, name, role, password: 'long-password-1', ...(managerId ? { managerId } : {}) });
      await login(w, email, 'long-password-1');
      await call(w, '/me/password', 'POST', { current: 'long-password-1', next: 'long-password-2' });
      await login(w, email, 'long-password-2');
      return user.id;
    };
    const boss = await add('boss', 'Tia Lead', 'team_lead');
    await add('se', 'Sam Engineer', 'associate', boss);
    const other = await add('other', 'Olu Lead', 'team_lead');
    await add('se2', 'Kim Engineer', 'associate', other);
    const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const { opportunity: o } = await call('se', '/opportunities', 'POST', { customer: 'Northwind A', stage: 'pov', startDate: day(-5), endDate: day(20), salesforceUrl: base.salesforceUrl });
    await call('se2', '/opportunities', 'POST', { customer: 'Northwind Z', stage: 'pov' });
    const set = (patch, at) => app.db.write('opportunities', app.db.read('opportunities', []).map((x) => (x.id === o.id ? { ...x, salesforce: { ...sf, id: '006AB000001TSKAYA4', ...patch, importedAt: at } } : x)));
    set({}, new Date().toISOString());

    assert.equal((await raw('se', '/chase')).status, 403);
    let d = await call('boss', '/chase');
    assert.deepEqual(d.people.map((p) => [p.kind, p.name, p.state]).sort(), [['am', 'Ann Owner', 'new'], ['se', 'Sam Engineer', 'new']]);
    assert.ok(!JSON.stringify(d).includes('Northwind Z'), 'another manager’s team is not shown');
    const se = d.people.find((p) => p.kind === 'se').key;
    const am = d.people.find((p) => p.kind === 'am');
    assert.equal(am.email, '');
    assert.equal(am.guess, 'ann.owner@northwind.example');
    // The account manager has no address: asked once, then kept.
    assert.equal((await raw('boss', '/chase/eml', 'POST', { who: [am.key] })).status, 400);
    assert.equal((await raw('boss', '/chase/sent', 'POST', { who: [se] })).status, 400, 'nothing downloaded yet');
    await call('boss', '/chase/address', 'POST', { who: [am.key], email: am.guess });
    const one = await raw('boss', '/chase/eml', 'POST', { who: [am.key], due: day(3) });
    const eml = await one.text();
    assert.equal(one.status, 200);
    for (const h of [/^To: ann\.owner@northwind\.example/m, /^Cc: se@northwind\.example/m, /^X-Unsent: 1/m, /^Importance: high/im, /text\/html/, /text\/plain/]) assert.match(eml, h);
    const zip = await raw('boss', '/chase/eml', 'POST', { who: [am.key, se] });
    assert.equal(zip.headers.get('content-type'), 'application/zip');
    assert.equal((await call('boss', '/chase/sent', 'POST', { who: [se, am.key] })).sent, 2);
    d = await call('boss', '/chase');
    assert.deepEqual(d.people.map((p) => p.state), ['sent', 'sent']);
    assert.match((await call('boss', `/chase/sent/${d.log[0].id}`)).html, /Northwind A/);
    assert.equal((await raw('other', `/chase/sent/${d.log[0].id}`)).status, 404);

    // The status is put right in Salesforce, the rest is not, and the date passes: a reminder with what is left.
    set({ taskStatus: 'In Progress' }, new Date(Date.now() + 1000).toISOString());
    const st = app.db.read('chase', {});
    app.db.write('chase', { ...st, log: st.log.map((x) => ({ ...x, at: new Date(Date.now() - 5 * 86_400_000).toISOString(), due: day(-2) })) });
    d = await call('boss', '/chase');
    const p = d.people.find((x) => x.kind === 'se');
    assert.deepEqual([p.state, p.done, p.unread], ['remind', 1, 0]);
    const mail = await call('boss', '/chase/preview', 'POST', { who: [se] });
    assert.match(mail.subject, /^Urgent, reminder 1: /);
    assert.match(mail.html, /thank you: Northwind A: Status/);
    // Told in Kendra on working days; not told twice.
    const wed = new Date(Date.now() + ((3 - new Date().getUTCDay() + 7) % 7) * 86_400_000).setUTCHours(12, 0, 0, 0);
    app.chaseNotices(wed);
    app.chaseNotices(wed);
    assert.equal((await call('boss', '/notices')).items.filter((n) => n.kind === 'chase').length, 1);
    // Taken back by who logged it only.
    const id = d.log.find((x) => x.kind === 'se').id;
    assert.equal((await raw('admin', `/chase/sent/${id}`, 'DELETE')).status, 404);
    assert.equal((await raw('boss', `/chase/sent/${id}`, 'DELETE')).status, 200);
    assert.equal((await call('boss', '/chase')).people.find((x) => x.kind === 'se').state, 'new');
  } finally {
    app.server.close();
    app.stop?.();
  }
});
