// Who the main technical contact is: the SE with the customer, or a partner. Kendra points at people in the tenant who do
// not look like the customer's; only the SE's answer changes who the follow-ups are with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contactSigns, contactQuestion, looksLike, nameOfDomain, setContact, setWho, viaName } from '../src/partner.js';
import { compliance } from '../src/effectiveness.js';
import { draft } from '../src/mail.js';
import { notesMail } from '../src/notes-pdf.js';
import { startMock, seedTenant, apiKeyFor } from '../scripts/mock-cx.mjs';

const user = (email, over = {}) => ({ email, username: email, name: '', enabled: true, lastActiveAt: null, ...over });
const catalog = { get: () => null, categories: () => [] };

test('an address that could be the customer’s is taken to be: words, initials, short forms, accents, subdomains', () => {
  for (const [d, n] of [
    ['northwind.com', 'Northwind Traders Ltd'], ['mail.northwind.co.uk', 'Northwind Traders'], ['northwind-group.com', 'Northwind'], ['nwt.com', 'North Wind Trading'],
    ['northwindtraders.de', 'North Wind Traders'], ['nortek.com', 'Nortek Énergie'], ['energie-nord.fr', 'Énergie du Nord'], ['northw.io', 'Northwind'],
  ]) assert.ok(looksLike(d, n), `${d} · ${n}`);
  for (const [d, n] of [['contoso.com', 'Northwind Traders'], ['fabrikam-services.com', 'Northwind Services'], ['group.com', 'Northwind Group'], ['co.uk', 'Northwind Co']]) assert.ok(!looksLike(d, n), `${d} · ${n}`);
  assert.equal(nameOfDomain('mail.contoso-services.co.uk'), 'Contoso Services');
  assert.equal(nameOfDomain('contoso.com'), 'Contoso');
});

test('only people who do not look like the customer’s are asked about, each domain once', () => {
  const opp = { customer: 'Northwind Traders', name: 'Northwind - Contoso - AppSec', stage: 'pov', stakeholders: [{ side: 'customer', name: 'Ola', email: 'ola@nwdigital.example' }] };
  const users = [
    user('ann@northwind.com'), user('bo@contoso.com', { lastActiveAt: '2026-12-20T10:00:00Z' }), user('cy@contoso.com'), user('di@fabrikam.io'), user('sam.blue77@gmail.com'),
    user('eli@nwdigital.example'), user('se@checkmarx.com'), user('peer@vendor.example'), user('service-account-x@contoso.com'), user('gone@tailspin.com', { enabled: false }), user('', { username: 'jenkins' }),
  ];
  const s = contactSigns(opp, users, { inside: ['vendor.example'] });
  assert.deepEqual(s.people.map((p) => [p.key, p.n, p.likely]), [['contoso.com', 2, true], ['fabrikam.io', 1, false], ['sam.blue77@gmail.com', 1, false]]);
  assert.equal(s.people[0].people[0].email, 'bo@contoso.com', 'the one active last comes first');
  assert.match(s.people[0].why, /name has this name in it/);
  assert.ok(s.ask);
  const q = contactQuestion(opp, s);
  assert.equal(q.level, 'info');
  assert.match(q.text, /contoso\.com and fabrikam\.io and 1 more have access/);
  assert.equal(contactQuestion({ ...opp, stage: 'won' }, s), null);
  // Every one said to be the customer's: nothing left to ask.
  for (const p of s.people) setWho(opp, p.key, 'customer');
  assert.equal(contactSigns(opp, users, { inside: ['vendor.example'] }).ask, false);
});

test('nothing points at a partner: nothing is asked; a POV not named yet is not guessed about', () => {
  assert.deepEqual(contactSigns({ customer: 'Northwind', stage: 'pov' }, [user('a@northwind.com')]), { people: [], waiting: 0, name: null, ask: false });
  assert.equal(contactSigns({ customer: 'Opportunity 006AB000009ZZZZYA4', customerFromSf: true, stage: 'pov' }, [user('a@northwind.com')]).ask, false);
});

test('a partner named in the opportunity or the POC task, or known from another POV, is said', () => {
  assert.equal(contactSigns({ customer: 'Northwind', name: 'Northwind via Contoso 2027' }).name.name, 'Contoso');
  assert.match(contactSigns({ customer: 'Northwind', name: 'Northwind', salesforce: { subject: 'POC - Partner led' } }).name.text, /POC task in Salesforce says/);
  assert.equal(contactSigns({ customer: 'Northwind Partners', name: 'Northwind Partners' }).name, null);
  const [p] = contactSigns({ customer: 'Northwind' }, [user('x@contoso.com')], { partners: new Set(['contoso.com']) }).people;
  assert.equal(p.why, 'A partner on another POV');
});

test('the answer decides who the to-dos and the emails are with; no answer is the same as before', () => {
  const now = Date.parse('2027-01-20T10:00:00Z');
  const opp = {
    customer: 'Northwind', stage: 'pov', startDate: '2027-01-01', endDate: '2027-02-10', salesforceUrl: 'https://northwind.lightning.force.com/lightning/r/Opportunity/006AB000009ZZZZYA4/view',
    criteria: [], sessions: [{ id: 's1', type: 'checkpoint', title: 'Follow-up meeting', date: '2027-01-19', status: 'done', did: 'Scans' }], tasks: [], notes: [],
    stakeholders: [{ id: 'c', name: 'Ann Lee', email: 'ann@northwind.com', side: 'customer', notify: true }, { id: 'b', name: 'Bo Kim', email: 'bo@contoso.com', side: 'customer', notify: true }],
  };
  const items = () => Object.fromEntries(compliance(opp, {}, { now }).map((i) => [i.key, `${i.text} | ${i.action}`]));
  const before = items();
  assert.match(before['next-meeting'], /with the customer/);
  assert.match(before['send-notes-s1'], /to the customer yet/);
  assert.deepEqual(draft('weekly', opp, { catalog }).to, ['ann@northwind.com', 'bo@contoso.com']);
  setContact(opp, { lead: 'direct' });
  assert.deepEqual(items(), before);

  setContact(opp, { lead: 'partner', partner: 'Contoso', contact: { email: 'BO@contoso.com' } });
  assert.equal(viaName(opp), 'Contoso');
  assert.equal(opp.stakeholders.length, 2, 'the person already there is moved to the partner’s side, not added twice');
  assert.equal(opp.stakeholders[1].side, 'partner');
  assert.match(items()['next-meeting'], /Plan the next meeting with Contoso/);
  assert.match(items()['send-notes-s1'], /to Contoso yet/);
  assert.ok(!items().stakeholder);
  for (const t of ['discovery', 'kickoff', 'weekly', 'completion']) {
    const m = draft(t, opp, { catalog });
    assert.deepEqual(m.to, ['bo@contoso.com'], t);
    assert.match(m.body, /^Hi Bo,/);
    assert.match(m.body, /Northwind/);
    assert.ok(!/undefined|What you want|Your environment\n/.test(m.body), t);
  }
  assert.match(draft('weekly', opp, { catalog }).body, /Could you share this with Northwind/);
  assert.equal(notesMail(opp, opp.sessions[0]).to, 'bo@contoso.com');
  assert.equal(notesMail(opp, { ...opp.sessions[0], attendees: 'Ann Lee, Bo Kim' }).to, 'ann@northwind.com, bo@contoso.com', 'who was in the meeting gets its notes');
  opp.stakeholders.pop();
  assert.match(items().stakeholder, /No contact at Contoso/);
  assert.equal(setContact(opp, { lead: 'partner', partner: 'Contoso' }), '', 'the same answer again changes nothing');
});

test('end to end: Kendra asks on the SFDC data tab and My to do, the answer is recorded, and the POV follows it', async (t) => {
  const mock = await startMock({ tenants: { northwind: seedTenant('northwind', { projects: 2, scans: 4 }) } });
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-partner-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => {
    app.server.close();
    app.stop?.();
    mock.server.close();
  });
  const base = `http://127.0.0.1:${app.server.address().port}/api`;
  const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
  const cookie = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) })).headers.get('set-cookie').split(';')[0];
  const call = async (p, method = 'GET', body) => {
    const r = await fetch(base + p, { method, headers: { ...H, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const made = await call('/opportunities', 'POST', { customer: 'Northwind', stage: 'pov', apiKey: apiKeyFor(mock.origin, 'northwind'), salesforceUrl: 'https://northwind.lightning.force.com/lightning/r/Opportunity/006AB000009ZZZZYA4/view' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const id = made.body.opportunity.id;
  await app.monitor.refresh(id, { force: true });
  const tab = async () => (await call(`/opportunities/${id}/sfdc`)).body.contact;
  const todo = async () => (await call('/todo')).body;
  let c = await tab();
  assert.deepEqual(c.people.map((p) => p.key), ['customer.com']);
  assert.equal(c.lead, '');
  let q = await todo();
  assert.ok(q.povs[0].items.some((i) => i.key === 'tech-contact' && i.href.endsWith('/sfdc')));
  assert.equal(q.items, q.povs[0].items.length - 1, 'a question is not counted as something to put right');

  assert.equal((await call(`/opportunities/${id}/sfdc/who`, 'POST', { key: 'customer.com', is: 'nobody' })).status, 400);
  c = (await call(`/opportunities/${id}/sfdc/who`, 'POST', { key: 'customer.com', is: 'partner' })).body.contact;
  assert.equal(c.people[0].is, 'partner');
  assert.equal(c.lead, '', 'a partner with access changes nothing by itself');
  assert.ok(c.ask, 'who the main contact is, is still asked');
  c = (await call(`/opportunities/${id}/sfdc/contact`, 'POST', { lead: 'partner', partner: 'Contoso', contact: { name: 'Bo Kim', email: 'bo@contoso.com' } })).body.contact;
  assert.equal(c.partner, 'Contoso');
  assert.equal(c.ask, false);
  q = await todo();
  assert.equal(q.povs[0].via, 'Contoso');
  assert.ok(!q.povs[0].items.some((i) => i.key === 'tech-contact'));
  assert.ok(q.povs[0].items.some((i) => /with Contoso/.test(i.action)));
  const row = (await call('/overview')).body;
  assert.match(JSON.stringify(row), /"partnerName":"Contoso"/);
  assert.match(JSON.stringify((await call('/audit')).body), /follow-ups go through them/);
  // The wizard and Edit details give the same answer in the same way; the rest of the POV is untouched.
  const p = await call(`/opportunities/${id}`, 'PATCH', { techContact: { lead: 'direct' } });
  assert.equal(p.body.opportunity.techContact.lead, 'direct');
  assert.equal((await tab()).ask, false);
  assert.ok((await call(`/opportunities/${id}`)).body.opportunity.stakeholders.some((x) => x.side === 'partner' && x.email === 'bo@contoso.com'));
});
