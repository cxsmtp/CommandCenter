import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeProof, scopedProof, originKey } from '../src/proof.js';
import { proofOf } from '../src/evidence.js';

// A large internal tenant: 1,800 projects, hundreds of tool versions in the user agents, and Jenkins only in a few
// scans of projects far down the list. Jenkins must still be proven, with or without muted projects.
const at = (d) => new Date(Date.UTC(2026, 10, 1) + d * 3600e3).toISOString();
const scans = [];
for (let i = 0; i < 6000; i++) {
  scans.push({ id: `s${i}`, projectId: `p${i % 1800}`, projectName: `project-${i % 1800}`, status: 'Completed', createdAt: at(i / 10), updatedAt: at(i / 10), engines: ['sast'], done: { sast: 30 }, origin: 'API', originRaw: 'python-requests', userAgent: `python-requests/2.${i % 400}.${i % 7} custom-build-${i}` });
}
for (let i = 0; i < 16; i++) {
  scans.push({ id: `j${i}`, projectId: `p${1700 + i}`, projectName: `project-${1700 + i}`, status: 'Completed', createdAt: at(600 + i), updatedAt: at(600 + i), engines: ['sast'], done: { sast: 40 }, origin: 'Jenkins', originRaw: 'Jenkins', userAgent: `Jenkins-Plugin/2.0.${i} (Linux)` });
}

test('origins are kept per tool, not per version', () => {
  assert.equal(originKey('Jenkins-Plugin/2.0.13 (Linux)'), 'jenkins-plugin');
  assert.equal(originKey('python-requests/2.31.0'), 'python-requests');
  assert.equal(originKey('ASTCLI/2.3.5'), 'astcli');
  assert.equal(originKey('Push Webhook'), 'push webhook');
});

test('a large tenant still proves Jenkins, whole and with muted projects', () => {
  const proof = mergeProof(null, scans, { tenant: 't' });
  assert.equal(Object.keys(proof.projects).length, 1800, 'every project is kept');
  assert.ok(Object.keys(proof.origins).length < 20, 'one origin per tool');
  const whole = proofOf('jenkins', { proof, since: '2026-11-20' });
  assert.equal(whole.state, 'proven', whole.missing);
  const muted = scopedProof(proof, { exclude: ['p0', 'p1'] });
  const got = proofOf('jenkins', { proof: muted, since: '2026-11-20' });
  assert.equal(got.state, 'proven', got.missing);
  assert.match(got.sentence, /16 scans/);
  assert.match(got.sentence, /project-17/);
  const named = scopedProof(proof, ['p1705']);
  assert.equal(proofOf('jenkins', { proof: named, since: '2026-11-20' }).state, 'proven');
  assert.equal(proofOf('jenkins', { proof: scopedProof(proof, ['p5']), since: '2026-11-20' }).state, 'none');
});
