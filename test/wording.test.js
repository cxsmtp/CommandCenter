import test from 'node:test';
import assert from 'node:assert/strict';
import { evidenceWording, wordingSuggestions } from '../src/wording.js';
import { DEFAULT_CATALOG } from '../src/catalog.js';

const catalog = { get: (id) => DEFAULT_CATALOG.find((c) => c.id === id) };

test('what is tested, in the words of the evidence', () => {
  assert.match(evidenceWording(catalog.get('sast')), /Proven when Checkmarx One shows a completed SAST scan of the POV’s projects during the POV\.$/);
  assert.match(evidenceWording(catalog.get('jira')), /a Jira feedback app set up/);
  const kept = evidenceWording(catalog.get('sast'), 'Scan two of their apps');
  assert.match(kept, /^Scan two of their apps\. Proven when Checkmarx One shows/, 'the criterion’s own words stay first');
  assert.equal(evidenceWording(catalog.get('sast'), kept), kept, 'matched once, the same again');
  const manual = DEFAULT_CATALOG.find((c) => !Object.values(c.detect).some((v) => Array.isArray(v) && v.length && v !== c.detect.keywords));
  if (manual) assert.match(evidenceWording(manual), /cannot show this: it is shown by the SE and confirmed/);
});

test('only criteria tied to a capability, and not those that already match', () => {
  const opp = { criteria: [
    { id: 'a', title: 'SAST', capabilityId: 'sast', status: 'not_started', test: 'Scan two apps' },
    { id: 'b', title: 'Our own', capabilityId: '', status: 'not_started', test: '' },
    { id: 'c', title: 'Jira', capabilityId: 'jira', status: 'met', test: evidenceWording(catalog.get('jira')) },
    { id: 'd', title: 'SCA', capabilityId: 'sca', status: 'na', test: '' },
  ] };
  const s = wordingSuggestions(opp, catalog);
  assert.deepEqual(s.map((x) => x.id), ['a']);
  assert.equal(s[0].current, 'Scan two apps');
  assert.equal(s[0].provable, true);
});
