# Xray

An x-ray for web sessions. Xray records what a website does in a safe built-in browser, explains it as plain steps, finds what went wrong with evidence and a fix, compares a working run with a failing one, and shares a copy with the secrets removed.

- Product and scope: [`PRODUCT.md`](PRODUCT.md)
- Coding rules: [`CLAUDE.md`](CLAUDE.md)
- Engine: [`packages/core`](packages/core)
- App: [`apps/desktop`](apps/desktop)

```sh
npm install
npm run lab      # a login lab with a broken and a working login
npm run dev      # the app
npm test         # engine unit tests
npm run typecheck && npm run lint
```

The lab serves several broken and working flows on this computer only:
`localhost:4100` (staging, broken login), `:4101` (production, working),
`:4102` (bad SAML), `app.localhost:4103/portal-ok` and `/portal-broken`
(two hosts, one site) and `/busy` on any of them (a long, noisy session).
To record a new test fixture from it, see `docs/decisions/002`.
