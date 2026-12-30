// The ideas under each box (public/suggest.js): from the POV's own facts, never invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BANK } from '../src/bank.js';
import { DEFAULT_CATALOG } from '../src/catalog.js';

// The page's helpers listen on the document as they load.
globalThis.document ??= { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
globalThis.MutationObserver ??= class { observe() {} };
globalThis.addEventListener ??= () => {};
const { forUpdate, forAsk, forBlocker, forSession, forShown, forTest, forBenefit, forDiscovery, forHappened, forOutcome, capOf, ideas } = await import('../public/suggest.js');

const now = Date.parse('2026-12-30T10:00:00Z');
const catalog = DEFAULT_CATALOG;
const bank = DEFAULT_BANK;
const text = (l) => l.map((x) => x.t).join('\n');
const pov = (o = {}, row = {}, evidence = {}) => ({ opportunity: { stage: 'pov', tenant: { tenant: 'northwind' }, criteria: [], sessions: [], ...o }, row: { progress: { total: 0, met: 0, must: 0, mustMet: 0 }, daysLeft: 20, ...row }, evidence });

test('with nothing known, an update suggests nothing it cannot know', () => {
  assert.deepEqual(forUpdate(pov(), now), []);
  assert.deepEqual(forDiscovery('goals', pov()), []);
  assert.equal(ideas([], 'text'), '');
});

test('an update and a manager’s question follow the tenant, the criteria and the sessions', () => {
  const d = pov(
    { criteria: [{ id: 'a', title: 'SAST on Java', priority: 'must', status: 'met' }, { id: 'b', title: 'SCA', priority: 'must', status: 'in_progress' }], sessions: [{ id: 's', title: 'Kick-off', date: '2026-12-28', status: 'done', did: '- Connected GitHub.' }, { id: 'n', title: 'Deep dive', date: '2027-01-04' }] },
    { progress: { total: 2, met: 1, must: 2, mustMet: 1 }, daysLeft: 5, live: { summary: { scans7d: 1, projects: 3, lastActivityAt: '2026-12-29T10:00:00Z' } } },
    { b: { proof: { state: 'proven', sentence: 'SCA ran.' } } },
  );
  const t = text(forUpdate(d, now));
  assert.match(t, /1 of 2 criteria met, must-haves 1 of 2\./);
  assert.match(t, /Kick-off held on .*: Connected GitHub\.(\n|$)/);
  assert.match(t, /Seen in the tenant: SCA\./);
  assert.match(t, /1 scan this week on 3 projects\./);
  assert.doesNotMatch(t, /No scans/);
  assert.match(text(forAsk(d, now)), /5 days left and 1 must-have open/);
  assert.doesNotMatch(text(forAsk(d, now)), /book the next session/, 'one is booked');
  const quiet = pov({}, { live: { summary: { scans7d: 0, lastActivityAt: '2026-12-24T10:00:00Z' } } });
  assert.match(text(forUpdate(quiet, now)), /No scans for 6 days/);
  assert.match(text(forAsk(quiet, now)), /agree the success criteria[\s\S]*No scans for 6 days/);
});

test('the test and the benefit come from the bank, by the capability or by the words of the title', () => {
  const sast = bank.find((e) => e.capabilityId === 'sast');
  assert.equal(forTest({ title: 'Anything', capabilityId: 'sast' }, bank, catalog)[0].t, sast.test);
  assert.equal(forBenefit({ title: 'Anything', capabilityId: 'sast' }, bank, catalog)[0].t, sast.benefit);
  assert.equal(capOf({ title: 'Create Jira tickets from findings' }, catalog)?.id, 'jira');
  assert.match(text(forTest({ title: 'Create Jira tickets from findings' }, bank, catalog)), /Jira|ticket/i);
  assert.deepEqual(forTest({ title: 'Be nice' }, bank, catalog), []);
  assert.equal(capOf({ title: '' }, catalog), null);
});

test('a session starts from what was planned last time and what the tenant shows; the next test is the open criterion’s', () => {
  const d = pov(
    { criteria: [{ id: 'a', title: 'Scan the core apps', capabilityId: 'sast', priority: 'must', status: 'in_progress' }, { id: 'b', title: 'SBOM', capabilityId: 'sbom', priority: 'nice', status: 'not_started' }], sessions: [{ id: 's', title: 'Kick-off', date: '2026-12-20', status: 'done', ourNext: 'Show the SCA results\nBring the pricing' }] },
    {},
    { a: { proof: { state: 'proven', sentence: 'SAST ran on 3 projects.' } } },
  );
  const x = forSession(d, null, { bank, catalog, now });
  assert.deepEqual(x.did.slice(0, 3).map((i) => i.t), ['Showed the SCA results', 'Bring the pricing', 'Scan the core apps: SAST ran on 3 projects.']);
  assert.equal(x.type, 'technical');
  assert.equal(x.title[0].t, 'SBOM');
  assert.equal(x.ourNext[0].t, bank.find((e) => e.capabilityId === 'sbom').test);
  assert.match(text(x.theirNext), /Choose the projects for: SBOM/);
  assert.equal(forShown(d, d.opportunity.criteria[0], { bank, catalog, now })[0].t, 'SAST ran on 3 projects.');
});

test('what it waits on, discovery and what happened use what is recorded', () => {
  assert.match(text(forBlocker(pov({ tenant: null }))), /API key/);
  assert.match(text(forBlocker(pov({ toolchain: { feedback: { tools: ['Jira'] } }, criteria: [{ id: 'j', title: 'Tickets in Jira', status: 'not_started' }] }))), /access to Jira/);
  assert.ok(forBlocker(pov()).every((x) => ['customer', 'checkmarx'].includes(x.set.owner)));
  const sf = pov({ salesforce: { painPoints: 'Too many false positives', economicBuyer: 'CFO' } });
  assert.equal(forDiscovery('painPoints', sf)[0].t, 'Too many false positives');
  assert.equal(forDiscovery('decisionProcess', sf)[0].t, 'Economic buyer: CFO');
  assert.match(text(forHappened(pov({ sessions: [{ date: '2026-12-01', status: 'done' }] }), now)), /We held 1 session/);
  assert.doesNotMatch(text(forOutcome('won', pov())), /must-have/, 'only when they are met');
});

test('a session held today is not also the next one', () => {
  const t = text(forUpdate(pov({ sessions: [{ id: 's', title: 'Demo', date: '2026-12-30' }] }), now));
  assert.match(t, /Demo held on/);
  assert.doesNotMatch(t, /Next:/);
});

test('an idea is safe to show, whatever is in it', () => {
  const h = ideas([{ i: '🔎', t: '<img src=x onerror=alert(1)> "quoted"' }], 'text');
  assert.doesNotMatch(h, /<img/);
  assert.match(h, /data-into="text"/);
});
