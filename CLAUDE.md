# Xray — coding rules

Product description, version 1 scope and backlog: see `PRODUCT.md`.
Build only what is listed there. Version 1 is five items; keep it that way.

## Layout

```
packages/core      event model, story builder, rules, masking (no Electron)
apps/desktop       Electron app (main process, preload, React interface)
apps/cli           command-line runner
```

- Apps depend on `core`. `core` never imports Electron or an app.
- Inside a package, code is grouped by feature (`story/`, `findings/`,
  `masking/`, `tokens/`), not by kind (`utils/`, `helpers/`, `types/`).
- Each feature folder exposes one `index.ts`. Other features import only
  from that file, never from files inside the folder.
- No circular imports. The linter checks this.

## Small pieces, no monolith

- A file does one job. Aim for under 300 lines; split when it grows past.
- A function does one thing. Aim for under 50 lines.
- No catch-all files (`utils.ts`, `helpers.ts`, `common.ts`).
- Rules, decoders, vendor fingerprints and connectors are plug-ins: one file
  each, registered in a list. Adding one must not require editing a central
  `switch` or a large shared file.
- Code that touches the outside world (disk, network, clock, keychain) is
  passed in as a parameter, so logic can be tested without it.
- Prefer plain functions and composition. Avoid class inheritance.

## DRY: one source of truth

Each of these is defined in exactly one place and imported everywhere else:

- event and recording types
- masking logic
- site ownership (same site or third party)
- message channels between main process and interface, with their schemas
- design tokens (colours, spacing, type sizes)
- constants and limits (no magic numbers or strings in logic)

Do not abstract too early. Copy once; extract on the third repeat. A wrong
shared abstraction costs more than a little duplication.

## Simple first

- Write the simplest code that solves the current backlog item.
- No options, layers or hooks for needs that do not exist yet.
- Delete unused code. Do not leave commented-out code.

## Types and data

- TypeScript strict mode. No `any`; use `unknown` and check before use.
- Validate all outside data with a schema where it enters: browser events,
  imported files, inter-process messages, AI answers.

## Security (highest priority)

- Web content: sandbox on, context isolation on, no Node.js, no bridge to
  app functions.
- Inter-process messages: a short fixed list of typed, validated actions.
  Never a general "read file" or "run command" action.
- Recorded content is untrusted: render as text, never as HTML, never run it.
- Every export, log line and AI call passes through the masking module.
  One exception, chosen by the owner (2026-12-12): "Copy with real values" for a
  single request (cURL or raw HTTP, for a proxy tool). It needs a confirm each
  time, goes only to the clipboard, and is never logged or saved to a file.
- Never log secrets. Keys live only in the system keychain.
- Few dependencies, locked versions, vulnerability check on every change.

## Tests

- Every rule has two tests from real recordings: one where it fires, one
  where it stays silent.
- Canary test: a planted fake secret must never appear in any export, log or
  AI request.
- Unit tests for `core` (Vitest). A few end-to-end tests for the app
  (Playwright).

## Style

- ESLint and Prettier decide style. Do not argue with them.
- Names say what a thing does. Comments say why, not what.
- Never swallow an error. A message shown to the user says what went wrong
  and what to do.

## Process

- Small changes, each tied to a backlog item in `PRODUCT.md`.
- Merge only when type check, lint, tests and build pass on Mac, Windows
  and Linux.
- Finding text has three parts: what is wrong, the evidence, the fix. Say
  "likely" when not sure.
- Each package has a short README. Record a big design decision in a few
  lines under `docs/decisions/`.
- All user-facing text in simple English: short sentences, terms explained.
