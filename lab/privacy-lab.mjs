// A small shop for the leak, passive security and privacy checks. Only lab/record-fixture.mjs uses
// it: one HTTPS port serves several hosts, which the recorder maps to this computer:
//   shop.acme.test            the shop (the site's own)
//   www.google-analytics.com  an analytics service (answers every call with 204; nothing leaves
//                             this computer)
//   cdn.cookielaw.org         a cookie consent banner script
//   widgets.other.test        a third-party script
//   evil.other.test           an outside site, for the open redirect
// Pages:
//   /leak          signs in, then the account page leaks its token and session to other sites
//   /passive       no frame protection, a form post with no CSRF token, an unsigned JWT, an
//                  open redirect
//   /consent-late  analytics runs before the visitor accepts cookies
//   /clean         the same things done right: every check stays silent
import { randomBytes } from 'node:crypto';
import https from 'node:https';
import { makeCertificate } from './tls-lab.mjs';

export const PRIVACY_PORT = 4104;
const SHOP = `https://shop.acme.test:${PRIVACY_PORT}`;
const TRACKER = `https://www.google-analytics.com:${PRIVACY_PORT}`;
const BANNER = `https://cdn.cookielaw.org:${PRIVACY_PORT}`;
const WIDGET = `https://widgets.other.test:${PRIVACY_PORT}`;
const EVIL = `https://evil.other.test:${PRIVACY_PORT}`;
const EMAIL = 'dana@acme.test';

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const FAR_FUTURE = 4102444800;
const UNSIGNED_JWT = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'dana', role: 'admin', exp: FAR_FUTURE })}.`;
const OWN_JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: SHOP, sub: 'dana', exp: FAR_FUTURE })}.bGFi`;

const sessions = new Map(); // account token -> session value
const SAFE = { 'Strict-Transport-Security': 'max-age=31536000', 'X-Frame-Options': 'DENY' };

function html(res, title, body, headers = SAFE) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
  res.end(`<!doctype html><meta charset="utf-8"><title>${title}</title><body>${body}</body>`);
}

function send(res, status, headers = {}, body = '') {
  res.writeHead(status, headers);
  res.end(body);
}

const signInForm = (flow) => `<h2>Sign in</h2><form method="post" action="/signin">
<input type="hidden" name="flow" value="${flow}"><input name="email" value="${EMAIL}">
<input name="password" type="password" value="lab-password"></form>
<script>setTimeout(() => document.forms[0].submit(), 150)</script>`;

function readForm(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(new URLSearchParams(data)));
  });
}

async function signIn(req, res) {
  const form = await readForm(req);
  const session = randomBytes(16).toString('hex');
  const token = randomBytes(16).toString('hex');
  sessions.set(token, session);
  const clean = form.get('flow') === 'clean';
  // The clean shop hands over a one-time code; the leaky one puts a lasting token in the address.
  const next = clean ? `/home?code=${randomBytes(12).toString('hex')}` : `/account?token=${token}`;
  const sameSite = clean ? 'None' : 'Lax';
  send(res, 303, {
    Location: next,
    'Set-Cookie': `shop_session=${session}; Path=/; Secure; HttpOnly; SameSite=${sameSite}`,
  });
}

function account(res, url) {
  const session = sessions.get(url.searchParams.get('token')) ?? '';
  // The bug: the page tells browsers to send its full address to other sites, and reports the
  // session and the email to analytics.
  html(
    res,
    'Account',
    `<h2>Your account</h2><script src="${WIDGET}/widget.js"></script><script>
new Image().src = '${TRACKER}/g/collect?v=2&uid=${session}&user_email=${encodeURIComponent(EMAIL)}&dl=' + encodeURIComponent(location.href);
</script>`,
    { ...SAFE, 'Referrer-Policy': 'unsafe-url' },
  );
}

const passiveScript = `(async () => {
  await fetch('/api/profile', { method: 'POST', body: new URLSearchParams({ display_name: 'Dana' }) });
  await fetch('/api/me', { headers: { Authorization: 'Bearer ${UNSIGNED_JWT}' } });
  location.href = '/go?next=' + encodeURIComponent('${EVIL}/landing');
})();`;

function passive(res) {
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Strict-Transport-Security': 'max-age=31536000',
    'Set-Cookie': `shop_session=${randomBytes(16).toString('hex')}; Path=/; Secure; HttpOnly; SameSite=None`,
  });
  res.end(`<!doctype html><title>Profile</title><h2>Profile</h2><script>${passiveScript}</script>`);
}

const hit = (event) => `new Image().src = '${TRACKER}/g/collect?v=2&en=${event}&cid=555.777';`;

function consentLate(res) {
  html(
    res,
    'Welcome',
    `<h2>Welcome</h2><script src="${BANNER}/scripttemplates/otSDKStub.js"></script><script>
${hit('page_view')}
setTimeout(async () => { await fetch('/consent', { method: 'POST' }); ${hit('consent_given')} }, 600);
</script>`,
  );
}

const CSRF = "{ 'X-CSRF-Token': 'lab-csrf-0123456789abcdef' }";
const homeScript = `(async () => {
  await fetch('/consent', { method: 'POST', headers: ${CSRF} });
  ${hit('page_view')}
  await fetch('/api/profile', { method: 'POST', headers: ${CSRF}, body: new URLSearchParams({ display_name: 'Dana' }) });
  await fetch('/api/me', { headers: { Authorization: 'Bearer ${OWN_JWT}' } });
  location.href = '/go?next=' + encodeURIComponent('${SHOP}/done');
})();`;

function shop(req, res, url) {
  switch (url.pathname) {
    case '/leak':
      return html(res, 'Sign in', signInForm('leak'));
    case '/clean':
      return html(res, 'Sign in', signInForm('clean'));
    case '/signin':
      return signIn(req, res);
    case '/account':
      return account(res, url);
    case '/home':
      return html(
        res,
        'Home',
        `<h2>Home</h2><script src="${BANNER}/scripttemplates/otSDKStub.js"></script><script src="${WIDGET}/widget.js"></script><script>${homeScript}</script>`,
      );
    case '/passive':
      return passive(res);
    case '/consent-late':
      return consentLate(res);
    case '/consent':
      return send(res, 204, {
        'Set-Cookie': `OptanonAlertBoxClosed=${new Date().toISOString()}; Path=/; Secure; SameSite=Lax; Max-Age=31536000`,
      });
    case '/api/profile':
    case '/api/me':
      return send(res, 200, { 'Content-Type': 'application/json' }, '{"ok":true}');
    case '/go':
      return send(res, 302, { Location: url.searchParams.get('next') ?? '/' });
    case '/done':
      return html(res, 'Done', '<p id="done">Done.</p>');
    default:
      return send(res, 404);
  }
}

function handler(req, res) {
  const host = (req.headers.host ?? '').split(':')[0];
  const url = new URL(req.url ?? '/', `https://${req.headers.host}`);
  if (host === 'shop.acme.test') return shop(req, res, url);
  if (host === 'www.google-analytics.com') return send(res, 204);
  if (host === 'cdn.cookielaw.org' || host === 'widgets.other.test') {
    return send(res, 200, { 'Content-Type': 'text/javascript' }, '/* lab script */');
  }
  if (host === 'evil.other.test') return html(res, 'Elsewhere', '<p id="landed">Another site.</p>');
  return send(res, 404);
}

/** Starts the privacy lab on this computer only. Returns a function that stops it. */
export function startPrivacyLab() {
  const server = https.createServer(makeCertificate(), handler).listen(PRIVACY_PORT, '127.0.0.1');
  return () =>
    new Promise((r) => {
      server.close(r);
      server.closeAllConnections();
    });
}
