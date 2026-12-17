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

test('a server presenting another certificate never receives the request or its link pass', async () => {
  const trusted = selfSignedCertificate(['ftr.internal']);
  const impostor = selfSignedCertificate(['ftr.internal']);
  let received = 0;
  const server = https.createServer({ key: impostor.key, cert: impostor.cert }, (req, res) => {
    received += 1;
    res.end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `https://127.0.0.1:${server.address().port}`;
  // The trusted fingerprint: that of another certificate, as an Admin pinned it.
  const other = https.createServer({ key: trusted.key, cert: trusted.cert }, (req, res) => res.end('{}'));
  await new Promise((r) => other.listen(0, '127.0.0.1', r));
  try {
    const pin = (await peerCertificate(`https://127.0.0.1:${other.address().port}`)).fingerprint;
    assert.notEqual(pin, (await peerCertificate(url)).fingerprint);
    const err = await linkGet(`${url}/x`, { headers: { 'X-Link-Pass': 'secret-pass' }, pin }).then(() => null, (e) => e);
    assert.equal(err?.code, 'CERT_PIN_MISMATCH');
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(received, 0, 'the impostor got no request, so never saw the pass');
  } finally {
    server.close();
    other.close();
  }
});
