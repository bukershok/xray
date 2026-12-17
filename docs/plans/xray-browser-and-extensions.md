# Plan: the Xray browser (extensions, browse any time, record any time)

Status: plan, checked by an independent review on 2026-12-17. No feature code yet.
Mockup: https://claude.ai/artifact/37t8AzANsHT4jbdAQ6Anhp

## Goal

- Use real browser extensions (first of all a password manager) while recording.
- Browse freely in a browser that Xray manages, and press Record at any moment.
- See what an extension does: its requests, and what it sends to other sites.

## Main decision

Xray starts the person's **installed Google Chrome** with **its own profile folder** (inside
Xray's data folder), and records it over the Chrome DevTools Protocol through a **private
pipe** (`--remote-debugging-pipe`). Edge and Brave come later, after a check.

Why not the other options:

| Option                                                    | Why not                                                                                                                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chrome for Testing                                        | Ad-hoc signed on macOS, no checksums, never updates itself, a permanent "only for automated testing" banner. Google says not to browse with it.                                |
| Extensions inside the Electron view                       | Electron lacks many extension APIs and has no toolbar. The helper library has one maintainer and broke for a whole Electron version. Electron says it is not a web browser.    |
| A recording extension in the everyday Chrome              | Cannot see other extensions' own traffic or certificate details. Shows a "debugging this browser" bar in every window, and one Cancel click stops the recording. Later option. |
| Chrome's permission attach to the running everyday Chrome | A dialog on every connection, an "automated software" banner, the whole everyday profile exposed. Later option.                                                                |
| An open debugging port                                    | Any program on the computer could attach and run code inside an unlocked password manager.                                                                                     |

## How it works

### Browser

- Find installed Chrome at the fixed path of each system. The person can pick another path.
- Launch with the pipe, the Xray profile folder, `--no-first-run` and
  `--no-default-browser-check`. Never `--enable-automation`, never `--use-mock-keychain`.
- Chrome sync sign-in is blocked in this profile, so the everyday profile is never pulled in.
- The window gets a clear Xray identity (profile name and theme colour).
- If Xray quits or crashes, the pipe closes and this browser exits (tested).
- The built-in Electron browser stays as it is, for Restricted mode and for people without
  Chrome.

### Capture

- While the person only browses, Xray keeps the list of tabs and nothing else.
- At Record, Xray attaches to the picked tab and to what that tab opens, and enables capture
  there. No event from outside a recording reaches the storage code.
- "My session" offers "reload the page on Record", so the first document is captured.
- Browser-internal targets (`browser_ui`, `chrome://`, Chrome's own built-in extensions) are
  filtered out.
- Response bodies are not stored, the same as today.

### Three kinds of recording

| Kind                 | Where                                                                                          | What it is for                                              |
| -------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| My session           | A tab already open in the Xray profile, with its cookies and logins                            | "Why does this break for me now"                            |
| Clean session        | A real Incognito window of the Xray profile: no site cookies, no site storage, deleted at Stop | A first-time visitor, with trusted extensions still working |
| Extension under test | A second, throwaway profile with no accounts and no other extensions, deleted at Stop          | An extension from a folder that is not trusted yet          |

A Clean session uses Chrome's own Incognito window, opened by asking the running browser
with `--incognito`. It does not use a private context made over the protocol
(`Target.createBrowserContext`): in step 0 a password manager could not fill fields there,
but it worked in a real Incognito window. Chrome shares one Incognito session between all
Incognito windows, so there is one Clean session at a time, and Xray closes every Incognito
window at Stop so Chrome deletes the data.

A Clean session is not the locked sandbox. Permissions and downloads work as in Chrome, and
a trusted extension that is allowed in Incognito keeps its own state (for example an
unlocked password manager). The locked sandbox is the built-in browser.

### Extensions

- The person installs extensions from the Chrome Web Store inside the Xray browser. They
  update there.
- The Extensions screen in Xray is a read-only list: name, version, what the extension can
  access, and whether it is allowed in Clean sessions.
- An extension under test is a folder picked in a main-process dialog. It is loaded with
  `Extensions.loadUnpacked` into the throwaway profile only (PRODUCT.md section 9).

### What is stored about extensions

- What an extension does on the recorded page (requests from its content scripts) is stored
  and marked. The mark says "likely" where the link is inferred.
- A Web Store extension's own background traffic is counted, not stored. A background worker
  is shared by all tabs, and a password manager's sync is private.
- For the extension under test, background traffic is stored in full.

### Analysis

- Steps caused by an extension are marked in the story.
- New finding: an extension sent page data or a token to another site. Three parts: what is
  wrong, the evidence, the fix. Two tests: one where it fires, one where it stays silent.
- With and without: record again without the extension, then Compare.

## Changes to the core engine

These come before any interface work, with fixtures from real Chromium (decision 002).

- `buildExchanges` keys by requestId alone and assumes one target. It must key by session
  plus requestId.
- `startUrl` must be defined for a recording that starts in the middle of a page. About 30
  call sites decide "same site or third party" from it.
- Storage captured in My session is partial and must be marked so.
- `chrome-extension:` exchanges must be left out or labelled before any rule runs.
- `initiator.stack` is dropped today and must be kept, to mark content-script requests.
- `RawEvent` gets optional `sessionId` and `source`. `Recording` gets optional `browserKind`,
  `sessionKind` and `extensions[]`. Optional, so old recordings still open.
- Masking spreads unknown fields through unmasked today. Each new field needs explicit
  handling, and the canary test must cover extension traffic.

## Security rules for this browser

- It is a normal Chrome profile. Chrome protects it the way it protects any profile (cookies
  encrypted with the system keychain, extension data as each extension stores it). Xray adds
  no encryption of its own to the profile. Recordings stay encrypted by Xray.
- Inter-process actions stay a short fixed list: open browser, close browser, list tabs,
  start, stop, list extensions, pick an extension folder, delete the browser profile.
- Restricted mode never uses this browser.

## Status

Built on 2026-12-17 (steps 1 to 7). What changed from this plan while building is listed
at the end of `docs/decisions/010-xray-browser.md`. Still open: Windows and Linux runs, a look
on screen that the browser sign-in is off, and a recording with a real password manager.

## Known limits

- With the pipe, Chrome tells websites it is automated (`navigator.webdriver` is true).
  Step 0 result: Google refuses the sign-in ("This browser or app may not be secure"). With
  the flag `--disable-blink-features=AutomationControlled` the sign-in works, and Chrome
  shows a warning bar at every start ("unsupported command-line flag"). Decision: a setting
  in Xray, off by default, named for what it does ("For sites that block automated
  browsers"), with a note that explains the bar.
- Chrome still offers "Sign in to Chrome" in the Xray profile with `--disable-sync`. A
  stronger block is needed before release, so sync never pulls an everyday account in.
- A password manager installed by an organization's policy did not show as a target the
  recorder can attach to. Likely Chrome hides policy-installed extensions. Not confirmed.
- A password manager's link to its desktop app may not work, because Chrome looks for the
  helper inside the profile folder. Signing in inside the extension should work.
- On a computer where Chrome is managed by an organization, the same policies apply to the
  Xray profile: extensions can be installed by force, private windows or remote debugging can
  be switched off, and the organization may receive reports about this browser. Xray must
  detect a managed Chrome, say so before the first use, and give a clear message when a
  policy blocks a feature. (Seen in step 0: a cloud-managed Chrome installed a password
  manager into the new profile by itself.)
- The page is in a separate window, not inside Xray.
- Closing Xray closes this browser.
- Chrome only at first.

## Steps

0. Checks with the owner (script in `scratch/step0/`, not committed; done on 2026-12-17
   except the Windows pipe test and a larger request id sample): a Web Store password
   manager with a test account, a real site sign-in, Google sign-in, a Clean session with
   the extension allowed in Incognito, a raw event dump from several targets, a managed
   Chrome, and the pipe from Electron's main process (Windows too).
1. Docs: a PRODUCT.md section, decision note 010, the README security section.
2. Core engine changes (above).
3. Browser finder, launcher, pipe client, tab list.
4. Interface: open browser, tab picker, Record and Stop, My session.
5. Clean sessions and the Extensions list.
6. Extension under test in a throwaway profile.
7. Analysis: marks, the new finding, Compare.

Tests to add along the way: an event before Record or from another tab is never stored; the
canary secret never appears in an export when it travels in extension traffic; the "delete
browser profile" action.

## What each claim rests on

| Claim                                                                                                                  | Evidence                                                            |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Electron cannot load extensions into an in-memory session, lacks many extension APIs, has no toolbar                   | Tested (Electron 45.7)                                              |
| Installed Chrome 159 attaches over the pipe with its own profile folder                                                | Tested                                                              |
| Chrome is signed by Google; Chrome for Testing is ad-hoc signed                                                        | Tested                                                              |
| `Extensions.loadUnpacked` works on installed Chrome over the pipe, with no extra flag, and is not kept after a restart | Tested                                                              |
| A Web Store password manager fills fields in a real Incognito window of the profile, and the recorder sees that window | Tested in step 0                                                    |
| The same password manager does not fill fields in a `Target.createBrowserContext` window (its toolbar popup works)     | Tested in step 0                                                    |
| Extension worker requests, content-script requests and popups are captured from the first request                      | Tested on Chrome for Testing 159 (same engine)                      |
| The browser exits when the recorder dies                                                                               | Tested                                                              |
| Pipe gives `navigator.webdriver` true; the blink flag gives false                                                      | Tested with a visible window                                        |
| The blink flag shows a warning bar                                                                                     | Seen in step 0                                                      |
| Chrome 136 and later block remote debugging only on the default profile                                                | Chrome developer blog, and the test above                           |
| A password manager works in this profile and fills a login                                                             | Tested in step 0                                                    |
| Google sign-in is refused without the blink flag and works with it                                                     | Tested in step 0                                                    |
| Request ids are not shared between targets                                                                             | First sign only (9 requests in step 0); test again in the core step |
| The pipe works from Electron's main process on Windows                                                                 | Not verified: step 0                                                |
| A managed Chrome applies its policies to the Xray profile (forced extensions)                                          | Tested in step 0                                                    |
| Edge and Brave behave the same                                                                                         | Not verified: later                                                 |
