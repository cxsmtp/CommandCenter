// Insights' money is the ACV in US dollars (ACV converted in Salesforce), never Salesforce's Amount, which is in each
// deal's own currency (an INR amount shown as dollars made a $100k deal read $29M).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollups, insightsMore } from '../src/insights.js';

test('Insights money is ACV in US dollars, never the Amount in the deal currency', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  const row = { id: 'a', customer: 'Northwind Life', stage: 'pov', owner: { id: 'u', name: 'Ada' }, status: { key: 'on_track' }, acv: 102155, closeDate: '2026-12-28', endDate: '2026-12-31', daysLeft: 6, managers: [], sf: { amount: { value: 28992464, currency: '' }, closeDate: '2026-12-28' } };
  const r = rollups([row], { teamOf: () => 'T', regionOf: () => 'AMA', now });
  assert.equal(r.revenue.currency, 'USD');
  assert.equal(r.revenue.pipeline, 102155);
  const m = insightsMore([row], { oppOf: () => ({}), catalog: { list: () => [] }, now });
  const closing = m.closing.find((x) => x.id === 'a');
  assert.ok(closing, 'closes within 30 days');
  assert.equal(closing.amount, 102155);
});
