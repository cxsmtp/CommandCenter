import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff, summary } from '../src/changes.js';

test('changes: field by field, records matched by id, secrets never shown', () => {
  const before = [{ id: 'a', customer: 'Northwind Media', endDate: '2027-01-01', tenant: { apiKey: 'AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBBBB.CCCC' }, criteria: [{ id: 'c1', title: 'SAST', status: 'not_started' }] }, { id: 'b', customer: 'Gone Ltd' }];
  const after = [{ id: 'a', customer: 'Northwind Media', endDate: '2027-02-01', tenant: { apiKey: 'DDDDDDDDDDDDDDDD.EEEEEEEEEEEEEEEEEEEEEEEE.FFFF' }, criteria: [{ id: 'c1', title: 'SAST', status: 'met' }, { id: 'c2', title: 'SCA' }] }, { id: 'n', customer: 'New Co' }];
  const d = diff(before, after);
  const at = (p) => d.find((c) => c.path === p);
  assert.deepEqual([at('[Northwind Media].endDate').before, at('[Northwind Media].endDate').after], ['2027-01-01', '2027-02-01']);
  assert.equal(at('[Northwind Media].endDate').top.id, 'a');
  assert.equal(at('[Northwind Media].tenant.apiKey').after, '(secret)');
  assert.equal(at('[Northwind Media].criteria[SAST].status').after, 'met');
  assert.match(at('[Northwind Media].criteria[SCA]').after, /^added/);
  assert.match(at('[Gone Ltd]').before, /^removed/);
  assert.match(at('[New Co]').after, /^added/);
  assert.ok(!JSON.stringify(d).includes('DDDDDDDD'), 'no sealed value');
  assert.deepEqual(diff({ a: 1 }, { a: 1 }), []);
  assert.equal(diff({ passwordHash: 'x' }, { passwordHash: 'y' })[0].after, '(secret)');
  assert.match(summary([{ path: 'endDate', before: '2027-01-01', after: '2027-02-01' }, { path: 'x', before: 1, after: 2 }]), /endDate: 2027-01-01 → 2027-02-01 \(\+1 more\)/);
});
