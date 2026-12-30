// "Technical status and next steps" as the SFDC Technical Status Update process wants it: the status line first
// (Demo POV APMA CONF FTR AI DA, RFP as needed; ✅ 🕓 🔶 ❌), then a one-line update "25 Dec 26 – AB …".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sfUpdatesOf, techTagLine, techStamp } from '../src/sf-updates.js';
import { techStatusFlags, techFlagsOf } from '../src/salesforce.js';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const tech = (opp) => sfUpdatesOf(opp, { ownerName: 'Ada Bee', now: NOW }).find((u) => u.key === 'tech');
const crit = (capabilityId, status, title = capabilityId) => ({ id: capabilityId, capabilityId, status, title });

test('the default status line starts every suggestion; the one-line update is "25 Dec 26 – AB …"', () => {
  assert.equal(techStamp('2026-12-08', 'Jordan Mills'), '8 Dec 26 – JM');
  assert.equal(techTagLine({ stage: 'pov', salesforce: { techStatus: '' } }), 'Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓');
  const u = tech({ stage: 'pov', sessions: [{ date: '2026-12-20', did: 'Scanned the repos', title: 'Session 2' }], tasks: [], salesforce: { techStatus: '1 Dec 26 – AB kickoff' } });
  assert.deepEqual(u.kendra.split('\n'), ['Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓', '20 Dec 26 – AB Scanned the repos', '1 Dec 26 – AB kickoff']);
});

test('POV, Demo and APMA turn green from Kendra and Salesforce; T&R and Fusion become FTR; the SE’s own codes stay', () => {
  const opp = { stage: 'completed', apma: { overall: 3 }, sessions: [], salesforce: { demoTask: { subject: 'Demo', status: 'Completed', done: true }, techStatus: 'Demo🕓POV🕓APMA🕓 CONF✅ T&R ✅AI🕓 DA 🕓Fusion✅ SCA✅\n1 Dec 26 – AB kickoff' } };
  assert.equal(techTagLine(opp), 'Demo✅ POV✅ APMA✅ CONF✅ FTR✅ AI🕓 DA🕓 SCA✅');
  const u = tech(opp);
  assert.deepEqual(u.kendra.split('\n'), ['Demo✅ POV✅ APMA✅ CONF✅ FTR✅ AI🕓 DA🕓 SCA✅', '25 Dec 26 – AB POV completed; demo done; APMA done.', '1 Dec 26 – AB kickoff']);
});

test('the same codes written with other spacing ask for nothing', () => {
  assert.equal(tech({ stage: 'pov', sessions: [], salesforce: { techStatus: 'Demo🕓POV🕓APMA🕓 CONF✅ FTR 🕓AI🕓 DA 🕓\n24 Dec 26 – AB x' } }), undefined);
});

test('FTR, AI and DA turn green once proven in the POV; ❌ with its reason when the POV ended without', () => {
  const base = { stage: 'pov', salesforce: { techStatus: '' } };
  assert.match(techTagLine({ ...base, criteria: [crit('ai-triage', 'met'), crit('ai-remediation', 'in_progress'), crit('fusion', 'met')] }), /FTR🕓/);
  assert.match(techTagLine({ ...base, criteria: [crit('ai-triage', 'met'), crit('fusion', 'met'), crit('llm-scanner', 'met'), crit('dev-assist', 'met')] }), /FTR✅ AI✅ DA✅/);
  const over = { stage: 'completed', sessions: [], criteria: [crit('fusion', 'not_met', 'Fusion finds the injected flaws')], salesforce: { techStatus: 'Demo✅ POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓\n1 Dec 26 – AB x' } };
  const u = tech(over);
  assert.equal(u.kendra.split('\n')[0], 'Demo✅ POV✅ APMA🕓 CONF✅ FTR❌ AI🕓 DA🕓');
  assert.match(u.kendra.split('\n')[1], /^25 Dec 26 – AB POV completed\. FTR: Fusion finds the injected flaws not met\.$/);
});

test('what the SE judged stays: 🔶 and ❌ are not turned back to 🕓', () => {
  assert.equal(techTagLine({ stage: 'pov', salesforce: { techStatus: 'Demo❌ POV🔶 APMA🕓 CONF🔶 FTR🕓 AI🕓 DA🕓' } }), 'Demo❌ POV🔶 APMA🕓 CONF🔶 FTR🕓 AI🕓 DA🕓');
  assert.deepEqual(techFlagsOf('Demo✅ POV🔶'), { DEMO: 'done', POV: 'concern' });
});

test('the checks of the process: minimum codes, only its codes, first line, a ❌ with its reason, 🔶 for the manager', () => {
  const flags = (techStatus) => techStatusFlags({ techStatus: `${techStatus}`, demoTask: null }, { stage: 'technical' });
  const text = (t) => flags(t).find((f) => f.key === 'tech-flags')?.text ?? '';
  assert.equal(text('Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓\n25 Dec 26 – AB x'), '');
  assert.match(text('Demo🕓 POV🕓 CONF✅\n25 Dec 26 – AB x'), /missing APMA, FTR, AI, DA/);
  assert.match(text('Demo🕓 POV🕓 APMA🕓 CONF✅ T&R🕓 Fusion🕓 AI🕓 DA🕓\nx'), /FTR replaces T&R and Fusion/);
  assert.doesNotMatch(text('Demo🕓 POV🕓 APMA🕓 CONF✅ T&R🕓 Fusion🕓 AI🕓 DA🕓\nx'), /missing/);
  assert.match(text('Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓 XYZ✅\nx'), /not the process’s codes: XYZ/);
  assert.match(text('25 Dec 26 – AB x\nDemo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓'), /not the first line/);
  assert.match(text('Demo🕓 POV🕓 APMA🕓 CONF✅ FTR❌ AI🕓 DA🕓\n25 Dec 26 – AB moving on'), /❌ on FTR without the reason/);
  assert.equal(text('Demo🕓 POV🕓 APMA🕓 CONF✅ FTR❌ AI🕓 DA🕓\n25 Dec 26 – AB FTR: customer has no Jira'), '');
  const c = flags('Demo🕓 POV🕓 APMA🕓 CONF🔶 FTR🕓 AI🕓 DA🕓\n25 Dec 26 – AB CONF: no access to the CISO').find((f) => f.key === 'tech-concern');
  assert.ok(c?.manager);
  assert.match(c.text, /🔶 on CONF/);
});

test('the Why of a status line suggestion names each tag that changes and the fact behind it', () => {
  const tech = (sf, extra = {}) => sfUpdatesOf({ stage: 'pov', endDate: '2027-01-14', sessions: [], criteria: [], ...extra, salesforce: sf }, { ownerName: 'Ann Zed' }).find((u) => u.key === 'tech');
  const off = tech({ techStatus: 'Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓\n20 Dec 26 – AZ kickoff', demoTask: null });
  assert.equal(off.why, 'Demo 🕓 → ❌: the POV report has Demo tasks, but none on this opportunity');
  const on = tech({ techStatus: 'Demo🕓 POV🕓 APMA🕓 CONF🕓 FTR🕓 AI🕓 DA🕓', demoTask: { subject: 'Demo', status: 'Completed', done: true } });
  assert.match(on.why, /^Demo 🕓 → ✅: a Demo task is in Salesforce \(“Demo”, Completed\)$/);
  const missing = tech({ techStatus: 'Demo✅ POV🕓\nx', demoTask: { subject: 'Demo', status: 'Open' } });
  assert.match(missing.why, /APMA 🕓: missing from the line, added as not started yet/);
  assert.doesNotMatch(missing.why, /the tag line should read/);
});

test('the reason for a ❌ counts in any note under the status line, by the code or its name', () => {
  const sf = (t) => ({ techStatus: `Demo✅ POV✅ APMA✅ CONF✅ FTR❌ AI✅ DA❌\n${t}`, demoTask: { done: true } });
  const flags = (t) => techStatusFlags(sf(t), { stage: 'completed', hasApma: true }).map((f) => f.text).join(' ');
  assert.match(flags('29Dec26SE: Order received\n30Dec26SE: FTR is planned as an upsell'), /❌ on DA without the reason/);
  assert.doesNotMatch(flags('29Dec26SE: Order received\n30Dec26SE: FTR is planned as an upsell\n30Dec26SE: Developer Assist not in scope'), /without the reason/);
  const beside = { techStatus: 'Demo✅ POV✅ APMA✅ CONF✅ FTR❌ (upsell later) AI✅ DA❌: no budget\n29Dec26SE: Order received', demoTask: { done: true } };
  assert.doesNotMatch(techStatusFlags(beside, { stage: 'completed', hasApma: true }).map((f) => f.text).join(' '), /without the reason/);
});
