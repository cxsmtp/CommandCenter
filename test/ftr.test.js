import test from 'node:test';
import assert from 'node:assert/strict';
import { ftrOf, sfOppIdOf } from '../src/opportunities.js';
import { checkOpportunityUrl, sfChecksum } from '../src/salesforce.js';

test('FTR status: F, T, R for what was completed; ✕ when none was; NA when none was a criterion', () => {
  const c = (capabilityId, status) => ({ capabilityId, status });
  assert.deepEqual(ftrOf({ criteria: [c('sast', 'met')] }), { state: 'na', letters: '', asked: '' });
  assert.deepEqual(ftrOf({ criteria: [c('fusion', 'in_progress'), c('ai-triage', 'not_started')] }), { state: 'none', letters: '', asked: 'FT' });
  assert.deepEqual(ftrOf({ criteria: [c('ai-remediation', 'met'), c('fusion', 'met'), c('ai-triage', 'not_met')] }), { state: 'done', letters: 'FR', asked: 'FTR' });
  assert.equal(ftrOf({ criteria: [{ capRef: 'ai-triage', status: 'met' }] }).letters, 'T', 'a criterion from the bank counts too');
  assert.equal(ftrOf({ criteria: [c('fusion', 'na')] }).state, 'na', 'not applicable is not a criterion');
});

test('the Salesforce opportunity link: checked as the FTR command center checks it', () => {
  const id = '006Hs00001AbCdE';
  const whole = `https://acme.lightning.force.com/lightning/r/Opportunity/${id}${sfChecksum(id)}/view`;
  assert.equal(checkOpportunityUrl(whole), whole);
  assert.equal(checkOpportunityUrl(''), '');
  assert.throws(() => checkOpportunityUrl(`https://acme.lightning.force.com/lightning/r/Opportunity/${id}AAA/view`), /not a whole Salesforce id/);
  assert.throws(() => checkOpportunityUrl('https://acme.lightning.force.com/lightning/r/Account/0013z00002NbBI1AAN/view'), /not to an opportunity/);
  assert.throws(() => checkOpportunityUrl('https://evil.example/006AB0000000001'), /Salesforce/);
  assert.throws(() => checkOpportunityUrl('http://acme.my.salesforce.com/006AB0000000001'), /https/);
  assert.equal(sfOppIdOf({ salesforceUrl: whole }), id, 'matched by its first 15 characters');
});
