# Xray

**An x-ray for web sessions.** Xray is a desktop app with a safe built-in browser. It records everything a website does (redirects, API calls, cookies, tokens), explains it as plain numbered steps, and points to what went wrong, with evidence and a fix.

Browser dev tools and proxies show you raw data. Xray reads the data for you.

> **Status:** early and in active development (version 0.1). There are no packaged downloads yet: you run it from source.

## Why

A login that fails, an SSO ticket that says "it does not work", an API call that answers 401. Finding out why usually means hours of reading HAR files and network tabs. Xray turns that into a diagnosis in minutes, and lets you share it without leaking anyone's session.

It is for developers, IT and helpdesk, support engineers, security researchers, QA testers, and anyone teaching or learning how the web really works.

## What it does

1. **Record:** browse a site in a built-in browser, with a clean, separate session for every recording.
2. **Story:** the session as numbered steps in plain words, plus a flow map (one column per site, one arrow per step).
3. **Findings:** automatic checks, each with the steps that prove it and how to fix it.
4. **Compare:** put a working run next to a broken one and see the first difference.
5. **Share safely:** export a copy, a Markdown report or a cURL command with the secrets masked.

The same recording is also shown from other angles:

| Tab          | What you see                                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sign-in**  | Which protocol ran (SAML, OpenID Connect, OAuth 2.0, passkeys or a password form), which login provider (Auth0, Okta, Entra ID, Google and others), each stage |
| **APIs**     | Every API the pages called, grouped by server: endpoints, answers, and how each call signed in                                                                 |
| **Security** | TLS version, cipher and certificate chain per server; security headers; every cookie and token, followed from place to place; what was kept in storage         |
| **Tech**     | The technologies the site uses, each with its evidence                                                                                                         |

### The checks

- **Why it broke:** redirect loops, error answers, cookies the browser refused to store or never sent back, calls blocked by CORS, expired tokens, SAML responses with problems.
- **Security:** passwords sent without encryption, login cookies without `Secure` or readable by scripts, missing HSTS, tokens in web addresses or in browser storage, weak JWT signing, likely open redirects, forms without CSRF protection, pages that can be framed (clickjacking), sessions that last too long.
- **Leaks and privacy:** tokens, session cookies and emails that reach another site; trackers that ran before cookie consent; personal data sent to analytics.

All checks are passive. Xray reads what the recording already holds and sends nothing extra to the site.

### More

- **Session clock:** when each token and cookie was created and when it expires, to explain "why was I logged out".
- **Playback:** play the flow step by step with captions, and save it as a video (masked, safe for teaching).
- **HAR import:** explain a network recording exported from any browser.
- **Record again:** record the same address after a fix and compare with the old run.
- **Send to Caido or Burp:** copy a request as raw HTTP or HAR for your proxy tool.
- **Ask Claude (optional):** ask questions about a recording with your own Anthropic API key.
- **Keyboard first:** a command menu (⌘K, or Ctrl+K on Windows and Linux) and a shortcut for everything (press `?`).

## Privacy and security

Recordings hold live sessions, so Xray treats them like secrets.

- **Your data stays on your computer.** There is no Xray server and no account.
- **Recordings are encrypted** (AES-256-GCM). The key is protected by your system keychain (Keychain on macOS, DPAPI on Windows, a keyring on Linux). Xray will not run without one rather than store recordings weakly.
- **The recorded page is isolated.** It runs sandboxed in its own in-memory session, with no bridge to the app, every permission denied, downloads stopped, and `file:` addresses blocked. Its data is cleared when the recording stops.
- **The Xray browser is different.** It is your installed Chrome with a profile only Xray uses, so extensions such as a password manager work. It is a normal Chrome, not the locked sandbox: permissions and downloads work as in Chrome, and Chrome protects that profile, not Xray. Xray talks to it over a private pipe, never an open port, and looks into a tab only between Record and Stop. Requests made by extensions are marked. Use the built-in browser for links you do not trust.
- **Restricted mode** also blocks this computer and the local network, for opening links you do not trust.
- **Sharing is masked.** Tokens, passwords and session cookies are removed from every export, report and log. The one exception is copying a single request with its real values for a proxy tool: it asks you to confirm each time, goes only to the clipboard, and is never saved.
- **Ask Claude sends only the masked copy**, and only when you ask. Your API key is kept in the system keychain and never reaches the app window.

See [`apps/desktop/README.md`](apps/desktop/README.md#security) for the full list and its known limits.

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
git clone https://github.com/bukershok/xray.git
cd xray
npm install
npm run lab      # terminal 1: a test lab with broken and working logins
npm run dev      # terminal 2: the app
```

Then try it:

1. Start a recording of `http://localhost:4100/dashboard`, press **Sign in**, then **Stop and review**. This is the broken login.
2. Record `http://localhost:4101/dashboard` the same way. This is the working one.
3. Open the **More** menu (⋯) and choose **Compare** to see where they part.

## The test lab

`npm run lab` serves broken and working flows on this computer only, so you can try every feature without touching a real site.

| Address                                                    | What it is                                                                  |
| ---------------------------------------------------------- | --------------------------------------------------------------------------- |
| `http://localhost:4100`                                    | "Staging": a broken login                                                   |
| `http://localhost:4101`                                    | "Production": a working login                                               |
| `http://localhost:4102`                                    | A login with a bad SAML response                                            |
| `http://app.localhost:4103/portal-ok` and `/portal-broken` | Two hostnames of one site; the broken one sets the cookie on the wrong host |
| `/busy` on any of them                                     | A long, noisy session                                                       |
| `http://127.0.0.1:4200`                                    | The lab's identity provider                                                 |

## Development

```sh
npm test                    # unit tests: the engine and the app
npm run e2e                 # build, then drive the real app against the lab (Playwright)
npm run typecheck
npm run lint
npm run format              # Prettier
npm run build
```

Rule tests run on events recorded from a real browser, not on hand-written ones. To record a new test fixture from the lab, see [decision 002](docs/decisions/002-fixtures-from-real-chromium.md).

### Project layout

| Folder                             | What it holds                                                                                            |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [`packages/core`](packages/core)   | The engine, in plain TypeScript with no Electron: event model, story, checks, compare, masking, decoders |
| [`apps/desktop`](apps/desktop)     | The Electron app: recorded browser, encrypted storage, React interface                                   |
| [`lab`](lab)                       | The local test lab and the fixture recorder                                                              |
| [`docs/decisions`](docs/decisions) | Short records of design decisions and why they were made                                                 |

Built with TypeScript, Electron, React and Vite; Vitest and Playwright for tests. The engine does not depend on Electron, so it can also power a command-line runner later.

More reading: [`PRODUCT.md`](PRODUCT.md) for the product scope and roadmap, and [`CLAUDE.md`](CLAUDE.md) for the coding rules.

## License

[MIT](LICENSE)
