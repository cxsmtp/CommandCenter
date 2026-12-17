// Server-to-server calls to a linked app (the FTR Credits Command Center). A linked app inside the company network
// often has a self-signed certificate: the browser lets a person accept it, Node does not. An Admin can trust that
// one certificate (pinned by its SHA-256 fingerprint): the call then goes through only to a server presenting exactly
// that certificate, without a restart and without trusting anything else.
import https from 'node:https';
import tls from 'node:tls';

const CERT_CODES = /CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS|HOSTNAME|ALTNAME/i;
export const isCertError = (e) => CERT_CODES.test(`${e?.cause?.code ?? ''} ${e?.code ?? ''} ${e?.cause?.message ?? ''}`);

/** The certificate a server presents (not checked): to show an Admin before they trust it. */
export function peerCertificate(address, { timeout = 10_000 } = {}) {
  const u = new URL(address);
  if (u.protocol !== 'https:') return Promise.reject(new Error('The address is not https: there is no certificate to trust.'));
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host: u.hostname, port: Number(u.port) || 443, servername: /^[\d.]+$|:/.test(u.hostname) ? undefined : u.hostname, rejectUnauthorized: false, timeout }, () => {
      const c = s.getPeerCertificate();
      const ok = s.authorized;
      s.end();
      if (!c?.fingerprint256) return reject(new Error('The server presented no certificate.'));
      resolve({ fingerprint: c.fingerprint256, subject: Object.entries(c.subject ?? {}).map(([k, v]) => `${k}=${v}`).join(', '), issuer: Object.entries(c.issuer ?? {}).map(([k, v]) => `${k}=${v}`).join(', '), validTo: new Date(c.valid_to).toISOString(), selfSigned: JSON.stringify(c.subject) === JSON.stringify(c.issuer), trustedAnyway: ok, error: ok ? '' : String(s.authorizationError ?? '') });
    });
    s.on('timeout', () => s.destroy(new Error('No answer in 10 seconds.')));
    s.on('error', reject);
  });
}

/** GET a JSON answer. With `pin`, an https server must present the certificate with that fingerprint. */
export function linkGet(address, { headers = {}, pin = '', timeout = 20_000 } = {}) {
  if (!pin || !address.startsWith('https:')) {
    return fetch(address, { headers, signal: AbortSignal.timeout(timeout) }).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) }));
  }
  const u = new URL(address);
  // The certificate is checked as soon as the TLS handshake ends, before a byte of the request (its headers, the
  // link pass among them) is written: a server presenting any other certificate never sees the request.
  const pinned = (opts, done) => {
    const socket = tls.connect({ host: u.hostname, port: Number(u.port) || 443, servername: /^[\d.]+$|:/.test(u.hostname) ? undefined : u.hostname, rejectUnauthorized: false, timeout });
    socket.once('secureConnect', () => {
      const got = socket.getPeerCertificate?.()?.fingerprint256;
      if (got === pin) return done(null, socket);
      socket.destroy();
      done(Object.assign(new Error(`The server presented another certificate (${String(got ?? 'none').slice(0, 23)}…) than the one trusted: trust it again under Linked apps if it was renewed.`), { code: 'CERT_PIN_MISMATCH' }));
    });
    socket.once('timeout', () => socket.destroy(new Error('No answer in 20 seconds.')));
    socket.once('error', (e) => done(e));
  };
  return new Promise((resolve, reject) => {
    // A one-off agent whose only way to connect is the pinned one (no pooling: each call checks the certificate).
    const agent = new https.Agent({ keepAlive: false });
    agent.createConnection = pinned;
    const req = https.get(address, { headers, timeout, agent }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let body = {};
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {}
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, body });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('No answer in 20 seconds.')));
    req.on('error', reject);
  });
}
