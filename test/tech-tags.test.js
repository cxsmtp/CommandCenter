// "Technical status and next steps" suggestions start with the team's tag line, put right from what Kendra knows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sfUpdatesOf, techTagLine } from '../src/sf-updates.js';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const tech = (opp) => sfUpdatesOf(opp, { ownerName: 'Ada Bee', now: NOW }).find((u) => u.key === 'tech');

test('the default tag line starts every suggestion', () => {
  assert.equal(techTagLine({ stage: 'pov', salesforce: { techStatus: '' } }), 'Demo🕓 POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓');
  const u = tech({ stage: 'pov', sessions: [{ date: '2026-12-20', did: 'Scanned the repos', title: 'Session 2' }], tasks: [], salesforce: { techStatus: '1Dec26AB: kickoff' } });
  assert.equal(u.kendra.split('\n')[0], 'Demo🕓 POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓');
  assert.equal(u.kendra.split('\n')[1], '20Dec26AB: Scanned the repos');
  assert.equal(u.kendra.split('\n')[2], '1Dec26AB: kickoff');
});

test('POV, Demo and APMA turn green from Kendra and Salesforce; the SE’s own tags are kept', () => {
  const opp = { stage: 'completed', apma: { overall: 3 }, sessions: [], salesforce: { demos: true, techStatus: 'Demo🕓POV🕓APMA🕓 CONF✅ T&R ✅AI🕓 DA 🕓Fusion🕓 SCA✅\n1Dec26AB: kickoff' } };
  assert.equal(techTagLine(opp), 'Demo✅ POV✅ APMA✅ CONF✅ T&R✅ AI🕓 DA🕓 Fusion🕓 SCA✅');
  const u = tech(opp);
  assert.equal(u.kendra, 'Demo✅ POV✅ APMA✅ CONF✅ T&R✅ AI🕓 DA🕓 Fusion🕓 SCA✅\n1Dec26AB: kickoff');
});

test('the same tags written with other spacing ask for nothing', () => {
  assert.equal(tech({ stage: 'pov', sessions: [], salesforce: { techStatus: 'Demo🕓POV🕓APMA🕓 CONF✅ T&R 🕓AI🕓 DA 🕓Fusion🕓\n24Dec26AB: x' } }), undefined);
});

test('T&R and Fusion turn green once proven in the POV (their criteria met)', () => {
  const base = { stage: 'pov', salesforce: { techStatus: '' } };
  const crit = (capabilityId, status) => ({ id: capabilityId, capabilityId, status });
  assert.match(techTagLine({ ...base, criteria: [crit('ai-triage', 'met'), crit('ai-remediation', 'in_progress'), crit('fusion', 'met')] }), /T&R🕓 .*Fusion✅/);
  assert.match(techTagLine({ ...base, criteria: [crit('ai-triage', 'met'), crit('ai-remediation', 'met')] }), /T&R✅ .*Fusion🕓/);
});
