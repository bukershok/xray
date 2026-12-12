import { useEffect, useSyncExternalStore } from 'react';

// How many dialogs, menus or full-window views are open now. While any is open, the recorded
// page (a native view drawn above the window) is hidden so it cannot cover them, and the
// app-wide shortcuts rest.
let open = 0;
const listeners = new Set<() => void>();

function change(by: number): void {
  open += by;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Counts the calling component as an open overlay while it is mounted and `active` is true. */
export function useOverlay(active = true): void {
  useEffect(() => {
    if (!active) return;
    change(1);
    return () => change(-1);
  }, [active]);
}

export function useOverlayOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open > 0);
}

/** For event handlers outside React's render. */
export function isOverlayOpen(): boolean {
  return open > 0;
}
