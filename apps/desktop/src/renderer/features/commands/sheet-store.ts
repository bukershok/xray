import { useSyncExternalStore } from 'react';

/** The command menu or the shortcuts list; at most one is open. */
export type Sheet = 'commands' | 'shortcuts';

let open: Sheet | undefined;
const listeners = new Set<() => void>();

function set(next: Sheet | undefined): void {
  open = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOpenSheet(): Sheet | undefined {
  return useSyncExternalStore(subscribe, () => open);
}

export function openSheet(sheet: Sheet): void {
  set(sheet);
}

export function closeSheet(): void {
  set(undefined);
}

export function openSheetNow(): Sheet | undefined {
  return open;
}
