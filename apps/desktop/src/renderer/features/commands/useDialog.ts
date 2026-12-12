import { useEffect, useState } from 'react';
import { useOverlay } from '../../components/overlay';

/**
 * What every sheet here needs: it counts as an open overlay, Esc closes it wherever focus is,
 * and focus goes back to where it was before the sheet opened.
 */
export function useDialog(close: () => void): void {
  useOverlay();
  const [from] = useState(() => document.activeElement);
  useEffect(
    () => () => {
      // Only when focus was lost with the sheet; a dialog opened by a command keeps its focus.
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && from instanceof HTMLElement && from.isConnected) from.focus();
    },
    [from],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
}
