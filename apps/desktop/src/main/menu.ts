import { app, Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import { EVENTS } from '../shared/channels';
import type { MenuCommand } from '../shared/ipc';

export function buildMenu(win: () => BrowserWindow | undefined, dev: boolean): void {
  const send = (command: MenuCommand) => win()?.webContents.send(EVENTS.menu, command);
  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Recording', accelerator: 'CmdOrCtrl+N', click: () => send('new') },
        { label: 'Stop Recording', accelerator: 'CmdOrCtrl+.', click: () => send('stop') },
        { type: 'separator' },
        {
          label: 'Open Shared Recording…',
          accelerator: 'CmdOrCtrl+O',
          click: () => send('import'),
        },
        { label: 'Share Masked Copy…', accelerator: 'CmdOrCtrl+E', click: () => send('export') },
        // No shortcut: ⌘K opens the command menu, handled by the window itself so that it never
        // takes the key from the recorded page.
        { label: 'Compare With…', click: () => send('compare') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        ...(dev
          ? [
              { role: 'reload' as const },
              { role: 'toggleDevTools' as const },
              { type: 'separator' as const },
            ]
          : []),
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  app.setName('Xray');
}
