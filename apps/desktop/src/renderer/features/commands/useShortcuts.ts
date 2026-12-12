import { useEffect } from 'react';
import { api } from '../../api';
import { isOverlayOpen } from '../../components/overlay';
import { isTyping } from '../../components/typing';
import { useStore } from '../../state/store';
import { showTab, TABS } from '../review';
import { closeSheet, openSheet, openSheetNow } from './sheet-store';

/** ⌘ on a Mac, Ctrl elsewhere, with no other modifier. */
function withCommandKey(e: KeyboardEvent): boolean {
  const mac = api.platform === 'darwin';
  const command = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return command && !e.altKey && !e.shiftKey;
}

// The physical key as a fallback, so the shortcuts also work with a non-Latin keyboard layout.
const isK = (e: KeyboardEvent) => e.key.toLowerCase() === 'k' || e.code === 'KeyK';
const digitOf = (e: KeyboardEvent) =>
  Number(/^[1-9]$/.test(e.key) ? e.key : /^Digit([1-9])$/.exec(e.code)?.[1]);

/** ⌘K opens or closes the command menu; from the shortcuts list it switches to it. */
function toggleCommands(): void {
  const open = openSheetNow();
  if (open === 'commands') return closeSheet();
  // Another dialog (settings, compare) keeps the keys until it closes.
  if (!open && isOverlayOpen()) return;
  openSheet('commands');
}

/**
 * App-wide keys, handled by the window, so they never reach (or take keys from) the recorded page:
 * ⌘K for the command menu, ⌘1 to ⌘9 for the review tabs, and "?" for the shortcuts list.
 */
export function useShortcuts(): void {
  const { state } = useStore();
  const reviewId =
    state.view === 'review' && !state.reviewLoading ? state.review?.summary.id : undefined;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const command = withCommandKey(e);
      if (command && isK(e)) {
        e.preventDefault();
        return toggleCommands();
      }
      if (isOverlayOpen()) return;
      const tab = command && reviewId ? TABS[digitOf(e) - 1] : undefined;
      if (tab && reviewId) {
        e.preventDefault();
        return showTab(reviewId, tab);
      }
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target)) {
        e.preventDefault();
        openSheet('shortcuts');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reviewId]);
}
