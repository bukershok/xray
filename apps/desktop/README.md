# Xray desktop

The Electron app.

```sh
npm run dev           # from the repo root: start the app with live reload
npm run lab           # in another terminal: the login lab with broken and working logins
npm test -w @xray/desktop      # unit tests (private address checks)
npm run e2e -w @xray/desktop   # build, then drive the real app against the lab
```

Try it: start a recording of `http://localhost:4100/dashboard`, press **Sign in**, then **Stop and review**. Record `http://localhost:4101/dashboard` the same way, then choose **Compare** in the **More** menu (⋯). Press ⌘K (Ctrl+K on Windows and Linux) for the command menu, and ? for every shortcut.

## Layout

| Folder              | Job                                                                                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `src/main/capture/` | The recorded browser: an isolated view, the debugger connection, Restricted mode.                                          |
| `src/main/chrome/`  | The Xray browser: the installed Chrome with its own profile, driven over a private pipe. Tabs, clean sessions, extensions. |
| `src/main/store/`   | Recordings on disk, encrypted (AES-256-GCM) with a random key. The key file is itself encrypted by the system keychain.    |
| `src/main/ipc/`     | The fixed list of actions the interface may ask for. Every input is validated.                                             |
| `src/preload/`      | Exposes those actions as `window.xray`. Nothing else.                                                                      |
| `src/shared/`       | Channel names, schemas and types shared by main and interface.                                                             |
| `src/renderer/`     | The React interface, one folder per screen in `features/`. Design tokens in `styles/tokens.css`.                           |

## Security

- The recorded page runs in its own in-memory session, sandboxed, with no preload and no bridge to the app. Its data is cleared when the recording stops.
- All permissions are denied. Downloads are stopped and listed. Links to other apps are blocked.
- Restricted mode also blocks this computer and the local network: by name (`localhost`, `.local`, private IP ranges) and by the addresses a name resolves to. Limit: a name that changes its answer between the check and the connection (DNS rebinding) is not fully covered.
- `file:` addresses are blocked in every mode.
- The app window cannot navigate or open windows. Its content security policy allows only the app's own files.
- Recorded content is shown as text, never as HTML.

The Xray browser (`src/main/chrome/`) follows other rules, because it must run real extensions:

- It is the installed Chrome with a profile folder inside Xray's data folder. Chrome protects that profile, not Xray. Permissions and downloads work as in Chrome.
- Xray connects with `--remote-debugging-pipe`. No debugging port is opened, so no other program can attach.
- While the person only browses, Xray keeps the list of tabs and nothing else. Between Record and Stop it attaches to the recorded tab and the windows that tab opens. Other tabs are let go at once, with nothing switched on.
- A Clean session is a real Incognito window. An extension from a folder runs in a second Chrome with a throwaway profile, deleted at Stop (and at the next start after a crash).
- The window never sends a path or a command. It sends a tab id, an address, or "open the folder dialog". The Chrome program is found in fixed places only.
- Chrome's browser sign-in is switched off in the profile before each start, so no everyday account syncs in.
- Limits: a managed Chrome applies its organization's policies here too. The background traffic of a Web Store extension is not recorded. Not yet tried on Windows or Linux.
- Tests with a real Chrome run only when asked: `XRAY_CHROME_TESTS=1` (add `XRAY_CHROME_TESTS_WINDOWS=1` for the ones that open a window).

- Test runs use `XRAY_USER_DATA` and `XRAY_TEST_KEYS=1` for a throwaway folder and a fixed key. Both are ignored in a packaged build.
