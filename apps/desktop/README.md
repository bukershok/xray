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

| Folder              | Job                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/main/capture/` | The recorded browser: an isolated view, the debugger connection, Restricted mode.                                       |
| `src/main/store/`   | Recordings on disk, encrypted (AES-256-GCM) with a random key. The key file is itself encrypted by the system keychain. |
| `src/main/ipc/`     | The fixed list of actions the interface may ask for. Every input is validated.                                          |
| `src/preload/`      | Exposes those actions as `window.xray`. Nothing else.                                                                   |
| `src/shared/`       | Channel names, schemas and types shared by main and interface.                                                          |
| `src/renderer/`     | The React interface, one folder per screen in `features/`. Design tokens in `styles/tokens.css`.                        |

## Security

- The recorded page runs in its own in-memory session, sandboxed, with no preload and no bridge to the app. Its data is cleared when the recording stops.
- All permissions are denied. Downloads are stopped and listed. Links to other apps are blocked.
- Restricted mode also blocks this computer and the local network: by name (`localhost`, `.local`, private IP ranges) and by the addresses a name resolves to. Limit: a name that changes its answer between the check and the connection (DNS rebinding) is not fully covered.
- `file:` addresses are blocked in every mode.
- The app window cannot navigate or open windows. Its content security policy allows only the app's own files.
- Recorded content is shown as text, never as HTML.
- Test runs use `XRAY_USER_DATA` and `XRAY_TEST_KEYS=1` for a throwaway folder and a fixed key. Both are ignored in a packaged build.
