import test from 'node:test';
import assert from 'node:assert/strict';
import { criterionTimeline, track } from '../src/opportunities.js';

test('an older criterion: its timeline is read from the POV history and its proof, nothing written', () => {
  const c = { id: 'c1', title: 'Jenkins', status: 'met', autoProof: { at: '2026-03-05T10:00:00Z', sentence: 'A Jenkins scan finished.' } };
  const opp = {
    history: [
      { at: '2026-03-01T09:00:00Z', by: 'u1', what: 'Added success criterion "Jenkins"' },
      { at: '2026-03-02T09:00:00Z', by: 'u1', what: '"Jenkins": Not started → In progress' },
      { at: '2026-03-02T09:30:00Z', by: 'u1', what: '"Jenkins CLI": Not started → In progress' },
      { at: '2026-03-03T09:00:00Z', by: 'u2', what: 'Added a note' },
    ],
  };
  const before = JSON.stringify(c);
  const t = criterionTimeline(c, opp);
  assert.deepEqual(t.map((e) => e.kind), ['added', 'status', 'proven']);
  assert.equal(t[0].what, 'Added to the POV');
  assert.equal(t[1].what, 'Not started → In progress');
  assert.equal(JSON.stringify(c), before, 'the criterion is left as it was');
});

test('a criterion with its own log: history before it, the log after, no proof twice', () => {
  const c = { id: 'c1', title: 'SAST', status: 'met' };
  track(c, 'proven', 'Proven in the tenant: a SAST scan.', '', '2026-04-02T00:00:00Z');
  c.autoProof = { at: '2026-04-02T00:00:00Z', sentence: 'a SAST scan.' };
  const opp = { history: [{ at: '2026-04-01T00:00:00Z', by: 'u1', what: 'Added success criterion "SAST"' }, { at: '2026-04-02T00:00:00Z', by: '', byName: 'Kendra', what: 'Completed in the tenant: SAST — a SAST scan.' }] };
  const t = criterionTimeline(c, opp);
  assert.deepEqual(t.map((e) => e.kind), ['added', 'proven']);
});

test('the evidence pack: emails become names, each proof says what it is', async () => {
  const { noEmails, proofKind } = await import('../src/evidence-pack.js');
  assert.equal(noEmails('scanned by jane.doe@acme.com today'), 'scanned by Jane Doe today');
  assert.equal(proofKind({ status: 'met', statusSource: 'tenant', autoProof: { sentence: 'SAST scan finished' } }).kind, 'tenant');
  assert.equal(proofKind({ status: 'met', statusSource: 'tenant', autoProof: { sentence: 'Bamboo: scan 1 finished; linked by Ana and read from Checkmarx One.' } }).kind, 'linked');
  assert.equal(proofKind({ status: 'met', statusSource: 'manual' }).kind, 'confirmed');
  assert.equal(proofKind({ status: 'met', proofType: 'demo' }).kind, 'demo');
  assert.equal(proofKind({ status: 'in_progress' }), null);
});
