// Login lab: a fake app and a fake identity provider for development and tests.
// Staging (port 4100) has the SameSite=Strict login-loop bug; prod (4101) works.
// The identity provider runs on 127.0.0.1, so it is a different site from localhost.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { busyHandler } from './busy-lab.mjs';
import { SSO_PORT, ssoHandler } from './sso-lab.mjs';

const IDP = { host: '127.0.0.1', port: 4200 };
const APPS = [
  { name: 'acme-staging', port: 4100, sameSite: 'Strict', maxAge: 2592000 },
  { name: 'acme-prod', port: 4101, sameSite: 'Lax', maxAge: 28800 },
  // acme-dev logs in, but its identity provider sends an expired, mis-addressed SAML response.
  { name: 'acme-dev', port: 4102, sameSite: 'Lax', maxAge: 28800 },
];
const MAX_ATTEMPTS = 4;

const b64url = (s) => Buffer.from(s).toString('base64url');
const jwt = (payload) =>
  `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify(payload))}.${b64url('lab-signature')}`;
const nowSec = () => Math.floor(Date.now() / 1000);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = v.join('=');
  }
  return out;
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(new URLSearchParams(data)));
  });
}

function page(res, title, body, status = 200, headers = {}) {
  // Every lab page refuses to be framed, so only the bugs each demo is about show up as findings.
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Frame-Options': 'DENY',
    ...headers,
  });
  res.end(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:system-ui;background:#f4f6f9;color:#1b2430;display:grid;place-items:center;min-height:90vh;margin:0}
main{background:#fff;padding:32px 40px;border-radius:14px;box-shadow:0 2px 12px #0001;max-width:420px}
input,button{font:inherit;padding:8px 10px;margin:4px 0;width:100%;box-sizing:border-box}
button{background:#2b4a7a;color:#fff;border:0;border-radius:8px;cursor:pointer}a{display:block;margin:6px 0}</style>
</head><body><main>${body}</main></body></html>`);
}

function redirect(res, location, headers = {}) {
  res.writeHead(302, { Location: location, ...headers });
  res.end();
}

function autoPost(res, action, fields, extraHeaders = {}) {
  const inputs = Object.entries(fields)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join('');
  page(
    res,
    'Redirecting',
    `<p>Signing you in…</p><form method="post" action="${esc(action)}">${inputs}</form>
<script>document.forms[0].submit()</script>`,
    200,
    extraHeaders,
  );
}

function samlResponse(acs, audience, email) {
  const broken = audience === 'acme-dev';
  const now = new Date();
  const later = new Date(now.getTime() + (broken ? -10 : 5) * 60 * 1000);
  const destination = broken ? acs.replace('/saml/acs', '/saml/old-acs') : acs;
  const id = `_${randomBytes(8).toString('hex')}`;
  const xml = `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${id}" Version="2.0" IssueInstant="${now.toISOString()}" Destination="${destination}">
<saml:Issuer>http://${IDP.host}:${IDP.port}/metadata</saml:Issuer>
<samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>
<saml:Assertion ID="${id}a" Version="2.0" IssueInstant="${now.toISOString()}">
<saml:Issuer>http://${IDP.host}:${IDP.port}/metadata</saml:Issuer>
<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:SignatureValue>bGFi</ds:SignatureValue></ds:Signature>
<saml:Subject><saml:NameID>${email}</saml:NameID>
<saml:SubjectConfirmation><saml:SubjectConfirmationData NotOnOrAfter="${later.toISOString()}" Recipient="${acs}"/></saml:SubjectConfirmation></saml:Subject>
<saml:Conditions NotBefore="${now.toISOString()}" NotOnOrAfter="${later.toISOString()}"><saml:AudienceRestriction><saml:Audience>${audience}</saml:Audience></saml:AudienceRestriction></saml:Conditions>
<saml:AttributeStatement><saml:Attribute Name="groups"><saml:AttributeValue>engineering</saml:AttributeValue></saml:Attribute></saml:AttributeStatement>
</saml:Assertion></samlp:Response>`;
  return Buffer.from(xml).toString('base64');
}

// ---------- identity provider ----------
const idpSessions = new Set();

async function idpHandler(req, res) {
  const url = new URL(req.url, `http://${IDP.host}:${IDP.port}`);
  const cookies = parseCookies(req);

  if (url.pathname === '/sso' && req.method === 'GET') {
    const samlRequest = url.searchParams.get('SAMLRequest') ?? '';
    const relay = url.searchParams.get('RelayState') ?? '';
    const xml = inflateRawSync(Buffer.from(samlRequest, 'base64')).toString();
    const acs = /AssertionConsumerServiceURL="([^"]+)"/.exec(xml)?.[1] ?? '';
    const audience = /<saml:Issuer>([^<]+)</.exec(xml)?.[1] ?? '';
    if (idpSessions.has(cookies.idp_session)) {
      return autoPost(res, acs, {
        SAMLResponse: samlResponse(acs, audience, 'dana@acme.test'),
        RelayState: relay,
      });
    }
    return page(
      res,
      'Sign in · Lab IdP',
      `<h2>Lab identity provider</h2><form method="post" action="/login">
<input type="hidden" name="SAMLRequest" value="${esc(samlRequest)}"><input type="hidden" name="RelayState" value="${esc(relay)}">
<label>Email<input name="email" value="dana@acme.test"></label>
<label>Password<input name="password" type="password" value="lab-password"></label>
<button id="signin" type="submit">Sign in</button></form>`,
    );
  }

  if (url.pathname === '/login' && req.method === 'POST') {
    const body = await readBody(req);
    const xml = inflateRawSync(Buffer.from(body.get('SAMLRequest') ?? '', 'base64')).toString();
    const acs = /AssertionConsumerServiceURL="([^"]+)"/.exec(xml)?.[1] ?? '';
    const audience = /<saml:Issuer>([^<]+)</.exec(xml)?.[1] ?? '';
    const sid = randomBytes(12).toString('hex');
    idpSessions.add(sid);
    return autoPost(
      res,
      acs,
      {
        SAMLResponse: samlResponse(acs, audience, body.get('email') ?? ''),
        RelayState: body.get('RelayState') ?? '',
      },
      { 'Set-Cookie': `idp_session=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800` },
    );
  }

  if (url.pathname === '/api/public') {
    // Deliberately no Access-Control-Allow-Origin header: a CORS failure for the lab.
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }

  res.writeHead(404);
  res.end('not found');
}

// ---------- app ----------
function appHandler(app) {
  const origin = `http://localhost:${app.port}`;
  const sessions = new Set();

  return async (req, res) => {
    const url = new URL(req.url, origin);
    const cookies = parseCookies(req);
    if (busyHandler(req, res, url)) return;

    switch (url.pathname) {
      case '/':
        return page(
          res,
          app.name,
          `<h2>${app.name}</h2><a id="login" href="/dashboard">Open the dashboard (SAML login)</a>
<a href="/cors-demo">CORS demo</a><a href="/token-url-demo">Token in address demo</a>
<a href="/expired-demo">Expired token demo</a><a href="/storage-demo">Storage demo</a>
<a href="/broken">Server error demo</a><a href="/busy">Long busy session</a>`,
        );

      case '/dashboard': {
        if (sessions.has(cookies.sid)) {
          return page(
            res,
            'Dashboard',
            `<h2>Acme Console</h2><p id="welcome">Welcome back, dana@acme.test</p>`,
          );
        }
        const attempt = Number(url.searchParams.get('attempt') ?? '0');
        if (attempt >= MAX_ATTEMPTS) {
          return page(
            res,
            'Login failed',
            `<h2>Acme Console</h2><p id="gave-up">We could not sign you in. Please try again later.</p>`,
          );
        }
        return redirect(res, `/saml/login?attempt=${attempt + 1}`);
      }

      case '/saml/login': {
        const attempt = url.searchParams.get('attempt') ?? '1';
        const xml = `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_${randomBytes(8).toString('hex')}" Version="2.0" IssueInstant="${new Date().toISOString()}" AssertionConsumerServiceURL="${origin}/saml/acs"><saml:Issuer>${app.name}</saml:Issuer></samlp:AuthnRequest>`;
        const encoded = deflateRawSync(Buffer.from(xml)).toString('base64');
        return redirect(
          res,
          `http://${IDP.host}:${IDP.port}/sso?SAMLRequest=${encodeURIComponent(encoded)}&RelayState=${attempt}`,
        );
      }

      case '/saml/acs': {
        const body = await readBody(req);
        const sid = randomBytes(16).toString('hex');
        sessions.add(sid);
        return redirect(res, `/dashboard?attempt=${body.get('RelayState') ?? '1'}`, {
          'Set-Cookie': `sid=${sid}; Path=/; HttpOnly; SameSite=${app.sameSite}; Max-Age=${app.maxAge}`,
        });
      }

      case '/cors-demo':
        return page(
          res,
          'CORS demo',
          `<h2>CORS demo</h2><p id="result">Calling the profile API…</p>
<script>fetch('http://${IDP.host}:${IDP.port}/api/public').then(()=>result.textContent='ok').catch(()=>result.textContent='blocked')</script>`,
        );

      case '/token-url-demo':
        return redirect(
          res,
          `/callback?access_token=${jwt({ sub: 'dana', exp: nowSec() + 3600 })}&state=lab`,
        );

      case '/callback':
        return page(res, 'Callback', `<h2>Signed in</h2><p id="done">Token received.</p>`);

      case '/expired-demo':
        return page(
          res,
          'Expired token demo',
          `<h2>Expired token demo</h2><p id="result">Calling /api/me…</p>
<script>fetch('/api/me',{headers:{Authorization:'Bearer ${jwt({ sub: 'dana', aud: 'acme-api', exp: nowSec() - 3600 })}'}}).then(r=>result.textContent='status '+r.status)</script>`,
        );

      case '/api/me': {
        const auth = req.headers.authorization ?? '';
        const payload = JSON.parse(
          Buffer.from(auth.split('.')[1] ?? 'e30', 'base64url').toString() || '{}',
        );
        const expired = !payload.exp || payload.exp < nowSec();
        res.writeHead(expired ? 401 : 200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(expired ? { error: 'token_expired' } : { sub: payload.sub }));
      }

      case '/storage-demo':
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Frame-Options': 'DENY',
          'Set-Cookie': [
            `auth_hint=${randomBytes(8).toString('hex')}; Path=/; Max-Age=3600`,
            `tracker=1; Path=/; SameSite=None`,
          ],
        });
        return res.end(`<!doctype html><title>Storage demo</title><h2>Storage demo</h2><p id="done">Stored.</p>
<script>localStorage.setItem('access_token','${jwt({ sub: 'dana', exp: nowSec() + 86400 * 90 })}');localStorage.setItem('theme','dark')</script>`);

      case '/broken':
        return page(res, 'Error', `<h2>Something went wrong</h2>`, 500);

      default:
        res.writeHead(404);
        return res.end('not found');
    }
  };
}

export function startLab() {
  const servers = [
    http.createServer(idpHandler).listen(IDP.port, IDP.host),
    ...APPS.map((app) => http.createServer(appHandler(app)).listen(app.port, 'localhost')),
    http.createServer(ssoHandler).listen(SSO_PORT, '127.0.0.1'),
  ];
  return () => Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startLab();
  console.log('Lab running:');
  console.log('  staging (broken)  http://localhost:4100');
  console.log('  prod (working)    http://localhost:4101');
  console.log('  dev (bad SAML)    http://localhost:4102');
  console.log(`  identity provider http://${IDP.host}:${IDP.port}`);
  console.log(
    `  two hostnames     http://app.localhost:${SSO_PORT}/portal-ok (works), /portal-broken (cookie on the wrong host)`,
  );
}
