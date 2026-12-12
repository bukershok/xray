// A long, noisy session for interface tests: many background calls, new cookies, errors, a token
// in addresses, and a chain of redirects. Served by every lab app under /busy.
const CALLS = 30;
const REDIRECTS = 10;

function json(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

const script = `
const get = (p) => fetch(p).catch(() => undefined);
(async () => {
  for (let i = 1; i <= ${CALLS}; i++) await get('/busy/api/item/' + i);
  for (let i = 1; i <= 6; i++) await get('/busy/api/search?api_key=lab-key-' + i + '&q=x');
  for (let i = 1; i <= 4; i++) await get('/busy/api/missing/' + i);
  for (let i = 1; i <= 3; i++) await get('/busy/api/fail/' + i);
  localStorage.setItem('refresh_token', 'lab-refresh-token-value-1234567890');
  location.href = '/busy/r/1';
})();`;

/** Returns true when it handled the request. */
export function busyHandler(req, res, url) {
  const p = url.pathname;
  if (p === '/busy') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Frame-Options': 'DENY',
      'Set-Cookie': [
        'sess_busy=lab-session-value-1234567890; Path=/; Max-Age=31536000',
        'auth_busy=lab-auth-value-1234567890; Path=/; Max-Age=7776000',
      ],
    });
    res.end(`<!doctype html><title>Busy</title><h2>Busy page</h2><script>${script}</script>`);
    return true;
  }
  let m = /^\/busy\/api\/item\/(\d+)$/.exec(p);
  if (m) {
    json(res, 200, { item: m[1] }, { 'Set-Cookie': `pref_${m[1]}=on; Path=/; Max-Age=600` });
    return true;
  }
  if (p === '/busy/api/search') return (json(res, 200, { results: [] }), true);
  if (p.startsWith('/busy/api/missing/')) return (json(res, 404, { error: 'not found' }), true);
  if (p.startsWith('/busy/api/fail/')) return (json(res, 500, { error: 'boom' }), true);
  m = /^\/busy\/r\/(\d+)$/.exec(p);
  if (m) {
    const n = Number(m[1]);
    res.writeHead(302, { Location: n < REDIRECTS ? `/busy/r/${n + 1}` : '/busy/done' });
    res.end();
    return true;
  }
  if (p === '/busy/done') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY' });
    res.end('<!doctype html><title>Done</title><p id="busy-done">Done.</p>');
    return true;
  }
  return false;
}
