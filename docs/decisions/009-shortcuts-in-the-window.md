# 009: App shortcuts are handled by the window, not the app menu

⌘K (command menu), ⌘1 to ⌘9 (review tabs) and "?" (shortcuts list) are read by one key
listener in the window (`features/commands/useShortcuts.ts`), not set as app menu
accelerators. A menu accelerator fires even while the recorded page has focus, so it would
take the key from the site being recorded. Keys typed in the recorded page never reach the
window, so window shortcuts leave it alone. That is why "Compare With…" lost its old ⌘K
accelerator. The menu keeps ⌘N, ⌘O, ⌘E and ⌘. as before.

"?" is ignored while typing in a field. All three rest while a dialog, a menu sheet or the
video recording is open. Dialogs count themselves as open with `useOverlay`
(`components/overlay.ts`). The recorded page, a native view drawn above the window, is
hidden while any overlay is open, so it never covers one.

The open tab, the open Security part and "Play map" are kept in a small store outside the
review (`features/review/nav.ts`), keyed by recording, so the command menu and the shortcuts
can move them. Another recording still opens on its first tab.
