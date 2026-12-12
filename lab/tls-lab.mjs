// An HTTPS page for recording test fixtures with real TLS details (encryption, certificate).
// Only lab/record-fixture.mjs uses it: the certificate is made fresh for each run, self-signed,
// and thrown away, so nothing secret is kept in the repository.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const TLS_PORT = 4443;
export const TLS_HOST = 'secure.acme.test';

// A fake token, so the fixture shows a token sent to an API and kept in storage.
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const LAB_JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: `https://${TLS_HOST}`, sub: 'lab-user', exp: 4102444800 })}.bGFi`;

const PAGE = `<!doctype html><title>Secure lab</title><h2>Secure lab</h2><script>
localStorage.setItem('access_token', '${LAB_JWT}');
fetch('/api/me', { headers: { Authorization: 'Bearer ${LAB_JWT}' } });
</script>`;

export function makeCertificate() {
  const dir = mkdtempSync(join(tmpdir(), 'xray-tls-lab-'));
  const key = join(dir, 'key.pem');
  const cert = join(dir, 'cert.pem');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:prime256v1',
      '-nodes',
      '-keyout',
      key,
      '-out',
      cert,
      '-days',
      '30',
      '-subj',
      `/CN=${TLS_HOST}/O=Xray Lab`,
      '-addext',
      `subjectAltName=DNS:${TLS_HOST}`,
    ],
    { stdio: 'ignore' },
  );
  const pair = { key: readFileSync(key), cert: readFileSync(cert) };
  rmSync(dir, { recursive: true, force: true });
  return pair;
}

// An older part of the site with two common mistakes: the login cookie has no Secure attribute,
// and the page has no Strict-Transport-Security header.
const LEGACY_PAGE = `<!doctype html><title>Legacy lab</title><h2>Legacy lab</h2>`;

function handler(req, res) {
  if (req.url === '/api/me') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ user: 'lab-user' }));
  }
  if (req.url === '/legacy') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Set-Cookie':
        'legacy_session=lab-legacy-session-0123456789; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600',
    });
    return res.end(LEGACY_PAGE);
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Strict-Transport-Security': 'max-age=31536000',
    'Set-Cookie':
      'secure_session=lab-session-value-0123456789; Path=/; Secure; HttpOnly; SameSite=Lax',
  });
  res.end(PAGE);
}

/** Starts the HTTPS lab on this computer only. Returns a function that stops it. */
export function startTlsLab() {
  const server = https.createServer(makeCertificate(), handler).listen(TLS_PORT, '127.0.0.1');
  return () =>
    new Promise((r) => {
      server.close(r);
      // The browser keeps its connection open; close it so the recorder can quit.
      server.closeAllConnections();
    });
}
