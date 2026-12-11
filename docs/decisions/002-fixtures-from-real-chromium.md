# 002: Test fixtures come from a real browser

Rule tests run on CDP event logs recorded from Electron's Chromium against the login lab (`lab/server.mjs`), not on hand-written events.

Why: the browser's real behaviour surprised us more than once (redirect hops share one request id, extra-info events arrive out of order, Strict cookies are stored but then withheld). Hand-written events would have encoded our wrong guesses.

How: `node_modules/.bin/electron lab/record-fixture.mjs <name> <start address> <wait ms>` starts the lab, records the session and writes `packages/core/test/fixtures/<name>.cdp.json`.

The two-host sign-in flows (`sso-subdomain-*`) use `app.acme.test` and `auth.acme.test`, mapped to this computer by the recorder. Chromium reports DomainMismatch only between real sibling hosts of one site, and `*.localhost` does not count as one.
