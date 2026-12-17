# 010: The Xray browser is the installed Chrome with its own profile, over a private pipe

To use real extensions (a password manager first of all) and to record at any moment, Xray
starts the person's installed Google Chrome with a profile folder of its own and records it
through `--remote-debugging-pipe`. The built-in Electron browser stays for Restricted mode.

Why not the alternatives (each one was tested or read in source, see
`docs/plans/xray-browser-and-extensions.md`):

- Electron's own extension support: no in-memory sessions, many missing APIs, no toolbar.
- Chrome for Testing: ad-hoc signed, never updates, Google says not to browse with it.
- A recording extension or the permission attach in the everyday Chrome: less data, a
  warning bar, the whole everyday profile exposed. Possible later.
- An open debugging port: any local program could attach to an unlocked password manager.

What follows from it:

- Xray attaches to a tab only between Record and Stop. While the person only browses, Xray
  keeps the list of tabs and nothing else.
- A Clean session is Chrome's real Incognito window. A private context made over the
  protocol (`Target.createBrowserContext`) was tried first: a password manager's popup
  worked there, but it could not fill fields.
- An extension from a folder is untrusted, so it runs alone in a throwaway profile.
- The background traffic of a Web Store extension is not recorded. Its worker is shared by
  all tabs, and a password manager's sync is private. What it does on the recorded page is
  recorded and marked.
- This browser is a normal Chrome profile, not the locked sandbox: permissions and downloads
  work as in Chrome, and Chrome protects the profile on disk, not Xray. Recordings stay
  encrypted by Xray.
- With the pipe, Chrome tells sites it is automated, and Google refuses the sign-in. The
  flag that hides this makes Chrome show a warning bar, so it is a setting, off by default.
- A Chrome managed by an organization applies its policies to this profile too. Xray says so.

Found while building (2026-12-17):

- Attaching when a tab appears is too late: the first request of a window opened by the page
  was missed in 4 of 4 runs. So between Record and Stop, Xray asks Chrome to pause every new
  tab (`Target.setAutoAttach` on the browser). Tabs that the recorded tab did not open are
  resumed and let go at once, with nothing switched on. Before Record and after Stop this is
  off.
- Chrome gives only the last line of a call stack unless `Runtime.enable` is on. Xray turns
  it on only for "Extension under test", in the throwaway profile. In the everyday profile a
  request is "likely" an extension's when that one line is the extension's. It then stays in
  the site's list with a mark. An extension that also shows on requests to the page's own
  site likely wraps the page's functions, and is not blamed.
- Only requests that are an extension's for certain are kept apart from the site's story.
- Chrome starts the first load of a new window before Xray can listen. A clean session
  therefore opens an empty Incognito window, and Xray then sends it to the address.
- On a managed Chrome, the organization's extensions are also added to the throwaway
  profile. Xray says so on the start page.
- A shared (masked) copy keeps the extension marks, but the extension finding can vanish,
  because the values it compares are masked.
- Not yet tried: Windows and Linux. Not yet seen on screen: that "Sign in to Chrome" is gone.
