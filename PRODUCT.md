# Xray (working name) — product description

Last updated: 2026-12-17.
Mockup: https://claude.ai/artifact/2duUHgWfk5rsbcYAKriMgu

## 1. What it is

A desktop app that works like an x-ray for web sessions. It is a browser
that records everything a website does (redirects, API calls, cookies,
tokens), then explains it in plain words and points to what is wrong.

Browser dev tools and proxies show raw data. Xray reads the data for you.

## 2. Purpose

Turn hours of reading raw network data into a diagnosis in minutes.

## 3. Who it is for

| Who                   | What they get                                                    |
| --------------------- | ---------------------------------------------------------------- |
| Developers            | Why a login or API call fails                                    |
| IT and helpdesk       | Fast answers for "SSO does not work" tickets                     |
| Support engineers     | A masked recording from a customer, in place of a risky HAR file |
| Security researchers  | Token and cookie checks, access tests, evidence for reports      |
| QA testers            | Staging compared with production, step by step                   |
| Teachers and students | Real flows, explained one step at a time                         |

## 4. Why people would use it

1. It explains. Other tools only show data.
2. It compares a working run with a broken run and shows the first difference.
3. It shares safely. Secrets are masked by default.
4. Data stays on the user's computer.

## 5. Why a desktop app and not a browser extension

- Clean, separate sessions, including two users side by side.
- It can change and replay requests. Extensions are limited here.
- The tool is safer: it sees only what happens inside it, not daily browsing.
- It reaches outside the browser: files, local AI, build pipelines, sandboxes.

An extension is easier to install. That is why "attach to Chrome" mode exists.

## 6. Version 1 (build this first)

1. **Record**: a built-in browser with a clean profile per recording.
2. **Story**: the session as numbered steps in plain words.
3. **Findings**: about ten automatic checks, each with evidence and a fix.
4. **Compare**: two recordings side by side, first difference marked.
5. **Masked sharing**: export a recording with secrets removed.

Also in version 1, because the mockup shows them and they reuse the same data:
flow strip, step detail, a simple flow map, and Restricted mode (section 9).

The flow map is swim lanes: one column per site, time going down, one arrow per
step. It shows the same steps as the story, so a person sees at a glance which
site sent the browser where. It needs no new library (decision 004).

Version 1 stays these five items.

## 6a. Version 1.1 (asked for while using version 1)

These read the same recording from other angles. They come after version 1
and do not change its five items.

1. **Sign-in tab**: which protocol ran (SAML, OpenID Connect, OAuth 2.0 or a
   password form), which login provider (Auth0, Okta, Entra ID, Google and
   others), and each stage of it, linked to its steps.
2. **APIs tab**: every API the pages called, grouped by server, with the
   direction (which page called which API), endpoints, answers and how each
   call signed in.
3. **Security tab**: for each server, whether the traffic was encrypted, the
   TLS version, the Diffie-Hellman group, the cipher and the certificate chain;
   the security headers of each page; every cookie (who set it, protection,
   lifetime, where it was sent); every token, followed from place to place;
   what was saved in storage.
4. **Tech tab**: the technologies the site uses, each with its evidence.
5. **Security findings**: checks built on the Security tab (password sent
   without encryption, login cookie without Secure, missing HSTS).
6. **Compare the new tabs**: differences in sign-in, cookies, security headers
   and APIs between a working and a broken run.
7. **HAR import**: explain a network recording exported from any browser.
8. **Report export**: a masked Markdown report for a ticket.
9. **Copy as cURL**: a request as a masked command, to repeat it by hand.
10. **Request filter**: find requests by host, address, status or type.
11. **Record again**: record the same address again, then compare the new run
    with the old one, to see if a fix worked.
12. **What you sent**: the fields of a form or JSON body, each with what it
    likely holds (username, password, token), secret values hidden until
    clicked.

## 6b. Version 1.2

1. **Leak finder**: tokens, session cookies and emails that reached another
   site (in an address, the Referer header, a body, or an analytics call).
2. **Passive security check**: what a tester looks at first, from one
   recording, without sending anything: state-changing forms without CSRF
   protection, likely open redirects, pages that can be framed, weak JWT
   signing.
3. **Session clock**: a timeline of when each token and cookie was created and
   when it expires, to explain "why was I logged out".
4. **Playback**: play the flow map step by step with captions, and save it as
   a video. Masked, so it is safe for teaching.
5. **Explain with Claude**: ask about a recording with your own API key. Only
   the masked copy is sent. The key lives in the system keychain.
6. **Send to Caido or Burp**: a request as raw HTTP or a HAR file for a proxy
   tool.
7. **Privacy check**: trackers that ran before consent, personal data sent to
   analytics.
8. **Passkey explainer**: WebAuthn sign-ins in the Sign-in tab.
9. **Interface polish**: a command menu (Cmd+K), keyboard shortcuts, and a
   design pass over every screen.

## 6c. Version 1.3: the Xray browser and extensions

Full plan, with the tests behind each choice: `docs/plans/xray-browser-and-extensions.md`.
Decision note: `docs/decisions/010-xray-browser.md`.

1. **Xray browser**: Xray starts the person's installed Chrome with its own profile folder,
   in its own window. Extensions from the Chrome Web Store work there, for example a
   password manager.
2. **Record any time**: browse freely in that window, then press Record on a tab. Xray keeps
   only what happens between Record and Stop, in that tab and the tabs it opens.
3. **My session and Clean session**: record a tab as it is, with its cookies and logins, or
   record in a real Incognito window that starts empty and is deleted at Stop.
4. **Extensions list**: which extensions are in the Xray browser, what each can access, and
   whether it runs in Clean sessions. Read-only.
5. **Extension under test**: an extension from a folder runs alone, in a throwaway browser
   with no accounts, deleted at Stop.
6. **Extension marks**: steps that an extension caused are marked in the story.
7. **Extension finding**: an extension sent page data or a token to another site.

Restricted mode stays in the built-in browser and never uses the Xray browser.

## 7. Backlog

### Next (after version 1 is used by real people)

- Flow map, version 2: hidden-step arrows (tokens and cookies that move with
  no step of their own), zoom, and a picture export.
- Environment labels: staging, production, and a compare between them.
- CORS explainer: pair the check request with the real request.

### Later

- Attach to Chrome mode (record the user's real browser).
- Identity provider connectors: Descope, Okta, Entra ID, Auth0 (logs and
  settings, read-only). Needs a check of what each provider exposes.
- Ticket integrations: Jira, Linear, GitHub, Zendesk, ServiceNow.
- Baseline and drift: compare later runs with a known-good recording.
- Command-line runner for build pipelines; scheduled checks with alerts.
- Ask Claude levels 2 and 3: what-if replay and driving the browser, always
  behind user approval.
- Two-user access test (replay user A's requests as user B).
- Extension analysis, part 2: what an extension added to or changed on the page (version 1.3
  covers what it sent).
- Suspicious activity checks: form data sent to unknown sites, tokens leaked
  to third parties, hidden frames, scripts watching password fields.
- Detonate mode: remote sandbox for suspicious links (section 9).
- Teaching mode: step-through playback, practice labs, exports for slides
  and video.
- MCP server, so AI coding agents can read a diagnosis and fix the code.
- MCP session recording (a new source): sit between an AI agent and its MCP
  servers, record the messages, and give the same story, findings, compare
  and masking. Joins the browser login of an MCP server with its tool
  traffic in one story. Security checks: hidden instructions in tool
  descriptions, tool definitions that change after approval, secrets in
  arguments or results, over-broad permissions. Check existing tools and
  the current MCP specification before building.

### Ideas (not yet judged)

- Custom rules written by the company ("every cookie must be Secure").
- Audit evidence report (cookie settings, session lifetime, second factor).
- Vendor review sheet for a new SaaS product.
- Permission review for "Sign in with Google or Microsoft" consent screens.
- Third-party script watch.
- Decoders for WebSocket, GraphQL and gRPC-web traffic.
- API description built from recorded traffic.
- Mobile attach (phone browser, in-app web views).
- Local virtual machine sandbox for companies that forbid cloud use.
- Team workspace for shared recordings (needs a server; conflicts with the
  local-only promise, so optional).
- Explanations in other languages, Hebrew first.
- Open-source core, paid team features.

## 8. Technology

Electron is the shell, not the whole product. The core logic must run
without Electron, so the same code works in a command-line runner.

| Part             | Choice                                                                    | Why                                                                        |
| ---------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Language         | TypeScript everywhere                                                     | One language for app, core and runner                                      |
| Shell            | Electron                                                                  | Ships Chromium on Mac, Windows and Linux, and gives full control of it     |
| Built-in browser | Electron `WebContentsView` with a separate session per recording          | Isolation between recordings                                               |
| Capture          | Chrome DevTools Protocol (CDP)                                            | Same protocol for the built-in browser, attached Chrome and remote sandbox |
| App interface    | React + Vite                                                              | Common, fast to build                                                      |
| Flow map         | Swim lanes in plain CSS grid, no library                                  | One arrow per step needs no graph layout; no new dependency                |
| Storage          | SQLite for the index, compressed files for bodies                         | Local, fast, simple                                                        |
| Encryption       | App-level encryption, key in the system keychain (Electron `safeStorage`) | Recordings hold live sessions                                              |
| Core engine      | Plain TypeScript package: event model, story builder, rules, masking      | Runs in the app and in the runner                                          |
| Decoders         | Libraries for JWT, SAML (XML and compression), HAR, and domain ownership  | Do not hand-write parsers                                                  |
| AI               | Official Anthropic SDK, called from the main process, with tool use       | The key never reaches web content                                          |
| Packaging        | electron-builder, signed builds, auto update                              | Needed for trust on Mac and Windows                                        |
| Tests            | Vitest for the core, Playwright for the app                               | Record real flows against test sites                                       |
| Remote sandbox   | Headless Chromium in a disposable cloud micro virtual machine, over CDP   | Reuses the capture layer                                                   |

Why not Tauri or another lighter shell: they use the system's web view,
which differs per system and does not give the same CDP control.

Planned repository layout:

```
packages/core      event model, story, rules, masking (no Electron)
apps/desktop       Electron app
apps/cli           command-line runner for pipelines
```

## 9. Restricted mode and Detonate mode

Every recording has a trust level. The level is chosen before the session
starts and can never be lowered during it.

| Level      | Use                                 | Where the browser runs        |
| ---------- | ----------------------------------- | ----------------------------- |
| Normal     | Your own apps and test accounts     | Built-in browser              |
| Restricted | Unknown sites, untrusted extensions | Built-in browser, locked down |
| Detonate   | Links believed to be hostile        | Remote disposable machine     |

### What Restricted mode does

- Profile kept in memory only and destroyed at the end.
- Downloads are captured and fingerprinted, never saved or opened.
- Every permission is denied: camera, microphone, location, clipboard,
  notifications, USB and the rest.
- Links that open other apps are blocked.
- No access to the local network or to localhost.
- Real credentials are blocked: no autofill, a warning on typing a password,
  bait credentials offered in their place.
- Claude is read-only. No replay and no actions, because a hostile page can
  contain text that tries to trick the model. Page text is passed as
  untrusted data.
- Connectors and stored keys are switched off.
- Attach to Chrome is switched off. Suspicious content never runs in the
  user's real profile.
- A visible coloured frame shows the mode at all times.
- Reports write dangerous addresses in a non-clickable form.

### Extensions under test

An untrusted extension runs only in a throwaway browser with no real
accounts. Electron supports only part of Chrome's extension system, so the
app starts the installed Chrome with a throwaway profile for this and records
it over CDP (version 1.3, item 5).

### Limit to state clearly in the product

Restricted mode protects against ordinary hostile pages. It does not protect
against an attack on the browser engine itself. For content believed to be
truly hostile, the app must push the user to Detonate mode.

### Baseline hardening for every mode

- Chromium sandbox on, context isolation on, no Node.js in web content.
- Web content gets no bridge to the app's own functions.
- Electron kept on the latest release, because it follows Chrome's fixes
  with a delay.

## 10. Known limits

- Server-to-server steps are invisible without a connector.
- Chromium only. Bugs specific to Safari or Firefox will not reproduce.
- Some providers block built-in browsers (Google sign-in is the known case).
- Passkeys and hardware keys may not work in the built-in browser (unchecked).
- It is not an antivirus and not a full vulnerability scanner.
- The scope is large. Version 1 must stay at the five items in section 6.

## 11. Open questions

- Product name.
- Which identity provider connector first, and what its interface exposes.
- Which cloud service runs Detonate mode, and who pays for it.
- Open source or closed.
- Pricing: free for one person, paid for teams?
