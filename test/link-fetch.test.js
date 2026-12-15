// A linked app behind a self-signed certificate: refused until an Admin trusts that one certificate, then read.
import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { selfSignedCertificate } from '../src/tls.js';
import { linkGet, peerCertificate, isCertError } from '../src/link-fetch.js';

test('linked app with a self-signed certificate: refused, then read once its fingerprint is trusted, and refused if it changes', async () => {
  const made = selfSignedCertificate(['ftr.internal']);
  const server = https.createServer({ key: made.key, cert: made.cert }, (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ people: [1, 2], pass: req.headers['x-link-pass'] }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `https://127.0.0.1:${server.address().port}`;
  try {
    const err = await linkGet(`${url}/x`).then(() => null, (e) => e);
    assert.ok(err && isCertError(err), 'an unknown self-signed certificate is refused');
    const seen = await peerCertificate(url);
    assert.match(seen.fingerprint, /^[0-9A-F:]{95}$/);
    assert.equal(seen.trustedAnyway, false);
    const r = await linkGet(`${url}/x`, { headers: { 'X-Link-Pass': 'p' }, pin: seen.fingerprint });
    assert.equal(r.ok, true);
    assert.deepEqual(r.body, { people: [1, 2], pass: 'p' });
    const wrong = await linkGet(`${url}/x`, { pin: seen.fingerprint.replace(/^../, seen.fingerprint.startsWith('00') ? '11' : '00') }).then(() => null, (e) => e);
    assert.equal(wrong?.code, 'CERT_PIN_MISMATCH');
  } finally {
    server.close();
  }
});
