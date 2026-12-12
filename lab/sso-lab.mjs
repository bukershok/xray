// Two hostnames of one site, served on one port:
//   app.<domain>:4103   the app
//   auth.<domain>:4103  its sign-in service
// <domain> is LAB_SSO_DOMAIN, default localhost. The fixture recorder uses acme.test and maps it to
// this computer, because Chromium only reports cookies of sibling hosts when they share a site.
// /portal-ok works: auth sets its own host-only cookies, the app gets a code and sets its own session.
// /portal-broken has a real bug: the app expects the sign-in cookie, but auth set it without a
// Domain attribute, so the browser never sends it to the app host and the login loops.
// The sign-in form fills itself in: a wrong password first, then the right one (a common retry).
import { randomBytes } from 'node:crypto';

export const SSO_PORT = 4103;
const DOMAIN = process.env.LAB_SSO_DOMAIN ?? 'localhost';
const APP = `http://app.${DOMAIN}:${SSO_PORT}`;
const AUTH = `http://auth.${DOMAIN}:${SSO_PORT}`;
const MAX_ROUNDS = 4;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function cookiesOf(req) {
  const out = {};
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) out[k] = v.join('=');
  }
  return out;
}

function body(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(new URLSearchParams(data)));
  });
}

function html(res, title, inner, status = 200, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Frame-Options': 'DENY',
    ...headers,
  });
  res.end(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title>
<body style="font-family:system-ui;max-width:420px;margin:60px auto">${inner}</body>`);
}

function go(res, location, headers = {}) {
  res.writeHead(302, { Location: location, ...headers });
  res.end();
}

const authSessions = new Set();
const appSessions = new Set();
const codes = new Set();

async function auth(req, res, url) {
  const c = cookiesOf(req);
  const next = url.searchParams.get('next') ?? `${APP}/portal-ok`;
  if (url.pathname === '/login' && req.method === 'GET') {
    if (authSessions.has(c.auth_session)) return finish(res, next);
    const retry = url.searchParams.has('error');
    return html(
      res,
      'Sign in',
      `<h2>Acme sign-in</h2>${retry ? '<p id="error">Wrong password. Trying again…</p>' : ''}
<form method="post" action="/login"><input type="hidden" name="next" value="${esc(next)}">
<input name="username" value="dana"><input name="password" type="password" value="${retry ? 'right-password' : 'typo'}">
<button>Sign in</button></form><script>setTimeout(() => document.forms[0].submit(), 150)</script>`,
    );
  }
  if (url.pathname === '/login' && req.method === 'POST') {
    const form = await body(req);
    const back = form.get('next') ?? next;
    if (form.get('password') !== 'right-password') {
      // Post, redirect, get: the error page is a fresh GET of the sign-in page.
      res.writeHead(303, { Location: `/login?error=1&next=${encodeURIComponent(back)}` });
      return res.end();
    }
    const sid = randomBytes(16).toString('hex');
    authSessions.add(sid);
    // Host-only on purpose (no Domain): only the auth host receives it. The second-factor
    // cookie is limited to /mfa, so other auth pages do not receive it either.
    return finish(res, back, [
      `auth_session=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600`,
      `mfa_step=done; Path=/mfa; HttpOnly; SameSite=Lax; Max-Age=600`,
    ]);
  }
  res.writeHead(404);
  res.end('not found');
}

function finish(res, next, setCookies) {
  const code = randomBytes(12).toString('hex');
  codes.add(code);
  const target = new URL(next);
  target.searchParams.set('code', code);
  return go(res, target.toString(), setCookies ? { 'Set-Cookie': setCookies } : {});
}

function app(req, res, url) {
  const c = cookiesOf(req);
  const round = Number(url.searchParams.get('round') ?? '0');
  switch (url.pathname) {
    case '/':
      return html(
        res,
        'Acme portal',
        `<h2>Acme portal</h2><a href="/portal-ok">Working sign-in</a><a href="/portal-broken">Broken sign-in</a>`,
      );
    case '/portal-ok': {
      const code = url.searchParams.get('code');
      if (code && codes.delete(code)) {
        const sid = randomBytes(16).toString('hex');
        appSessions.add(sid);
        return go(res, '/portal-ok', {
          'Set-Cookie': `app_session=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800`,
        });
      }
      if (appSessions.has(c.app_session)) {
        return html(
          res,
          'Portal',
          `<h2>Welcome, dana</h2><p id="welcome">Signed in.</p>
<script>fetch('/api/me').then((r) => r.json()).then((j) => (document.title = 'Portal ' + j.user))</script>`,
        );
      }
      return go(res, `${AUTH}/login?next=${encodeURIComponent(`${APP}/portal-ok`)}`);
    }
    case '/portal-broken': {
      // The bug: this page reads auth_session, which only the auth host ever receives.
      if (authSessions.has(c.auth_session)) return html(res, 'Portal', `<h2>Welcome</h2>`);
      if (round >= MAX_ROUNDS) {
        return html(
          res,
          'Not signed in',
          `<h2>We could not sign you in</h2><p id="gave-up">Try again later.</p>`,
          401,
        );
      }
      const back = `${APP}/portal-broken?round=${round + 1}`;
      return go(res, `${AUTH}/login?next=${encodeURIComponent(back)}`);
    }
    case '/api/me':
      res.writeHead(appSessions.has(c.app_session) ? 200 : 401, {
        'Content-Type': 'application/json',
      });
      return res.end(JSON.stringify({ user: 'dana' }));
    default:
      res.writeHead(404);
      return res.end('not found');
  }
}

/** One handler for both hostnames; the Host header says which one was asked for. */
export function ssoHandler(req, res) {
  const host = (req.headers.host ?? '').split(':')[0];
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  if (host === `auth.${DOMAIN}`) return auth(req, res, url);
  return app(req, res, url);
}
