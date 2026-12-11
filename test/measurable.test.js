// A criterion with a condition (a number, a share, "every") is not proven by the tenant alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measurable } from '../src/measurable.js';

test('conditions are found in the criterion’s own words; Kendra’s evidence sentence is not one', () => {
  for (const [t, w] of [['Scan 20 repositories with SAST', '20 repositories'], ['False positive rate under 10%', '10%'], ['Every pipeline runs SCA', 'Every pipeline'], ['Developers see results within 15 minutes', '15 minutes'], ['Scan at least 5 apps', '5 apps'], ['Reduce mean time to fix by 30%', '30%']]) assert.equal(measurable({ title: t }), w, t);
  for (const t of ['SAST scan of the main app', 'Jira tickets created for critical findings', 'OWASP Top 10 coverage', 'Integrate with GitHub Actions']) assert.equal(measurable({ title: t }), '', t);
  assert.equal(measurable({ title: 'SCA', test: 'Open-source risk is found. Proven when Checkmarx One shows an SCA scan that finished in 2 projects during the POV.' }), '', 'the added sentence is not the customer’s condition');
  assert.equal(measurable({ title: 'SCA', statement: 'All repositories are covered' }), 'All repositories');
});
