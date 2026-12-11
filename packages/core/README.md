# @xray/core

The Xray engine. Plain TypeScript, no Electron, so it can be tested and reused by the desktop app and a future command-line tool.

It turns raw Chrome DevTools Protocol events into a recording, then explains it.

| Folder       | Job                                                                            |
| ------------ | ------------------------------------------------------------------------------ |
| `model/`     | The recording format and its schemas. The one source of truth for event types. |
| `normalize/` | Raw browser events to exchanges (one per request hop), cookies and storage.    |
| `decode/`    | Cookies, JWTs, forms, SAML messages.                                           |
| `sites/`     | Same site or third party.                                                      |
| `knowledge/` | Plain-language reasons for cookie, CORS and network errors.                    |
| `story/`     | Exchanges to numbered steps people can read, plus loop detection.              |
| `findings/`  | Rules. One file each in `rules/`, listed in `registry.ts`.                     |
| `compare/`   | Lines up two recordings and ranks the differences.                             |
| `masking/`   | Hides secret values. Every export goes through here.                           |
| `share/`     | The `.xray` share file: always masked, validated on import.                    |

Import only from `src/index.ts`.

```sh
npx vitest run        # unit tests, from real recordings in test/fixtures
```

To add a rule: create `findings/rules/<name>.ts`, add it to `registry.ts`, and add one case where it fires and one where it stays silent to `findings/rules.test.ts`. The test fails if a rule has no case.

The fixtures were recorded from the login lab (`npm run lab`) with a real Chromium.
