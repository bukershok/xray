# @xray/core

The Xray engine. Plain TypeScript, no Electron, so it can be tested and reused by the desktop app and a future command-line tool.

It turns raw Chrome DevTools Protocol events into a recording, then explains it.

| Folder       | Job                                                                             |
| ------------ | ------------------------------------------------------------------------------- |
| `model/`     | The recording format and its schemas. The one source of truth for event types.  |
| `normalize/` | Raw browser events to exchanges (one per request hop), cookies and storage.     |
| `decode/`    | Cookies, JWTs, forms, SAML messages.                                            |
| `sites/`     | Same site or third party.                                                       |
| `knowledge/` | Plain-language reasons for cookie, CORS and network errors.                     |
| `story/`     | Exchanges to numbered steps people can read, plus loop detection.               |
| `findings/`  | Rules. One file each in `rules/`, listed in `registry.ts`.                      |
| `compare/`   | Lines up two recordings and ranks the differences.                              |
| `masking/`   | Hides secret values. Every export goes through here.                            |
| `share/`     | The `.xray` share file: always masked, validated on import.                     |
| `signin/`    | Which sign-in happened (OAuth, OIDC, SAML, password, passkey) and its stages.   |
| `security/`  | Connections, certificates, headers, cookies, tokens, storage, session clock.    |
| `apis/`      | The API calls a page made, grouped by host and path.                            |
| `tech/`      | Technologies a site likely uses. One fingerprint file each.                     |
| `insights/`  | Puts sign-in, security, APIs and tech together for one recording.               |
| `har/`       | Opens a HAR file from browser developer tools as a recording.                   |
| `report/`    | A Markdown report of a recording. Masks first.                                  |
| `curl/`      | One request as cURL or raw HTTP, masked unless the person confirms real values. |

Import only from `src/index.ts`. The desktop window imports runtime values only from
`src/view.ts`, which must stay free of Node.js modules.

```sh
npx vitest run        # unit tests, from real recordings in test/fixtures
```

To add a rule: create `findings/rules/<name>.ts`, add it to `registry.ts`, and add one case where it fires and one where it stays silent to `findings/rules.test.ts`. The test fails if a rule has no case.

The fixtures were recorded from the login lab (`npm run lab`) with a real Chromium.

The `extension-*` fixtures come from the installed Chrome with the small test extensions in
`lab/extensions/`: `LAB_RUNNING=1 node lab/record-chrome-fixture.mjs <name> <extension-folder> <url>`.
A request is an extension's only when every frame of its call stack is that extension's
(`normalize/extension-source.ts`). Those requests are kept in `extensionExchanges`, apart
from the site's story.

In `extension-wrapper` and `extension-wrapper-top`, two values were replaced by hand after
recording: the lab's unsigned test token (now `lab-token-removed`) and the name of the TLS key
exchange. A secret scanner took both for real secrets. No test reads them.
