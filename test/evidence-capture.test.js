import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolTag, slimScan } from '../src/collector.js';
import { mergeProof } from '../src/proof.js';
import { proofOf, scanFits } from '../src/evidence.js';

// Tools whose scans do not name them (a pipeline running the CLI), ServiceNow (pulls findings with its own client)
// and single sign-on (used, not only set up): each now has a record Kendra reads.
const since = '2026-12-01';
const scan = (id, extra) => slimScan({ id, projectId: 'p1', projectName: 'app', status: 'Completed', createdAt: '2026-12-05T10:00:00Z', updatedAt: '2026-12-05T10:05:00Z', engines: ['sast'], sourceOrigin: 'cli', userAgent: 'ASTCLI/2.3.5', ...extra });

test('a scan tag naming the pipeline proves it, whatever started the scan', () => {
  assert.equal(toolTag({ ci: 'bamboo' }), 'tag bamboo');
  assert.equal(toolTag({ pipeline: 'AWS CodeBuild' }), 'tag codebuild');
  assert.equal(toolTag(['travis']), 'tag travis');
  assert.equal(toolTag({ team: 'payments' }), '', 'a tag naming no tool is not kept');
  const proof = mergeProof(null, [scan('s1', { tags: { ci: 'bamboo' } }), scan('s2', { tags: { build: 'travis-ci' } }), scan('s3', { sourceOrigin: 'AWS CodeBuild' })], { tenant: 't' });
  for (const id of ['bamboo', 'travis', 'codebuild']) assert.equal(proofOf(id, { proof, since }).state, 'proven', id);
  assert.equal(proofOf('cli', { proof, since }).state, 'proven', 'the CLI ran them');
});

test('nothing yet: what to do, not "cannot be seen"', () => {
  const proof = mergeProof(null, [scan('s1')], { tenant: 't' });
  for (const id of ['bamboo', 'travis', 'codebuild', 'windsurf', 'servicenow']) {
    const got = proofOf(id, { proof, since, snapshot: { aspm: {}, evidence: {} } });
    assert.equal(got.state, 'none', id);
    assert.match(got.missing, /--agent|--tags|Open VSX|OAuth client/, id);
  }
});

test('an integration account or key: set up (partial); ServiceNow connecting in the POV: proven', () => {
  const snapshot = { aspm: { integrations: { bamboo: { clients: 1, lastSeen: '2026-12-04T08:00:00Z' }, servicenow: { clients: 1, lastSeen: '2026-12-06T08:00:00Z' } } }, evidence: { audit: { mentions: { travis: { count: 1, last: '2026-12-02T08:00:00Z' } } } } };
  const proof = mergeProof(null, [], { tenant: 't' });
  assert.equal(proofOf('bamboo', { proof, since, snapshot }).state, 'partial');
  assert.equal(proofOf('travis', { proof, since, snapshot }).state, 'partial');
  const sn = proofOf('servicenow', { proof, since, snapshot });
  assert.equal(sn.state, 'proven');
  assert.match(sn.sentence, /last connected on 6 Dec 2026/);
});

test('single sign-on used: sign-ins through the identity provider prove it', () => {
  const snapshot = { aspm: { access: { sso: 1, ssoKinds: ['SAML'] } }, people: { sso: { logins: 12, users: 4, last: '2026-12-09T08:00:00Z' } }, evidence: {} };
  const got = proofOf('sso', { proof: null, since, snapshot });
  assert.equal(got.state, 'proven');
  assert.match(got.sentence, /12 sign-ins by 4 people/);
  assert.equal(proofOf('sso', { proof: null, since, snapshot: { ...snapshot, people: { sso: { logins: 0, users: 0 } } } }).state, 'partial');
});

test('Windsurf as a Developer Assist client (or Codeium)', () => {
  assert.equal(proofOf('windsurf', { proof: null, since, snapshot: { aspm: {}, evidence: { assistClients: { Windsurf: 2 } } } }).state, 'proven');
  assert.equal(proofOf('windsurf', { proof: null, since, snapshot: { aspm: {}, evidence: { assistClients: { 'Codeium_1.2': 1 } } } }).state, 'proven');
});

test('a linked scan: the CLI or the tool itself; never another tool, the portal or a webhook', () => {
  assert.deepEqual(scanFits('bamboo', scan('a')), { ok: true, named: false, from: 'the Checkmarx One CLI' });
  assert.equal(scanFits('bamboo', scan('b', { tags: { ci: 'bamboo' } })).named, true);
  assert.match(scanFits('bamboo', scan('c', { sourceOrigin: 'Jenkins', userAgent: 'Jenkins-Plugin/2.0' })).reason, /Jenkins, not Bamboo/);
  assert.equal(scanFits('travis', scan('d', { sourceOrigin: 'webapp', userAgent: 'Mozilla/5.0' })).ok, false);
  assert.equal(scanFits('sast', scan('e')).ok, false, 'engines are read by themselves');
});
