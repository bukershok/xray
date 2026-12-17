import type { SessionKind } from '@xray/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';
import type { CompareModel, LiveState, RecordingSummary, ReviewModel } from '../../shared/ipc';
import { api, errorText } from '../api';

export type View = 'home' | 'record' | 'review' | 'compare';

export interface Toast {
  id: number;
  tone: 'good' | 'critical' | 'neutral';
  text: string;
}

interface State {
  view: View;
  recordings: RecordingSummary[];
  selectedId?: string;
  review?: ReviewModel;
  reviewLoading: boolean;
  live?: LiveState;
  compare?: CompareModel;
  comparePickerOpen: boolean;
  /** The recording being recorded again: when the new run stops, the two are compared. */
  rerunOf?: string;
  toasts: Toast[];
}

type Action =
  | { type: 'view'; view: View }
  | { type: 'recordings'; recordings: RecordingSummary[] }
  | { type: 'select'; id: string }
  | { type: 'review'; review?: ReviewModel }
  | { type: 'live'; live?: LiveState }
  | { type: 'compare'; compare?: CompareModel }
  | { type: 'picker'; open: boolean }
  | { type: 'rerun'; of?: string }
  | { type: 'openFailed'; id: string }
  | { type: 'toast'; toast: Toast }
  | { type: 'dismiss'; id: number };

/** Toasts shown at once, and how long each stays. */
const MAX_TOASTS = 3;
const TOAST_MS = 5200;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'view':
      return { ...state, view: action.view, comparePickerOpen: false };
    case 'recordings':
      return { ...state, recordings: action.recordings };
    case 'select':
      return {
        ...state,
        selectedId: action.id,
        view: 'review',
        reviewLoading: state.review?.summary.id !== action.id,
      };
    case 'review': {
      // A slow answer for a recording that is no longer selected must not replace the current one.
      if (action.review && action.review.summary.id !== state.selectedId) return state;
      // Opening works the summary out again; keep the list in step with it.
      const fresh = action.review?.summary;
      const recordings = fresh
        ? state.recordings.map((r) => (r.id === fresh.id ? fresh : r))
        : state.recordings;
      return { ...state, review: action.review, reviewLoading: false, recordings };
    }
    case 'openFailed':
      if (action.id !== state.selectedId) return state;
      return {
        ...state,
        review: undefined,
        reviewLoading: false,
        selectedId: undefined,
        view: 'home',
      };
    case 'live':
      return { ...state, live: action.live };
    case 'compare':
      return {
        ...state,
        compare: action.compare,
        view: action.compare ? 'compare' : state.view,
        comparePickerOpen: false,
      };
    case 'rerun':
      return { ...state, rerunOf: action.of };
    case 'picker':
      return { ...state, comparePickerOpen: action.open };
    case 'toast':
      return { ...state, toasts: [...state.toasts.slice(1 - MAX_TOASTS), action.toast] };
    case 'dismiss':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };
  }
}

let toastId = 0;

type ShowToast = (tone: Toast['tone'], text: string) => void;

function useToast(dispatch: React.Dispatch<Action>): ShowToast {
  return useCallback(
    (tone: Toast['tone'], text: string) => {
      const id = ++toastId;
      dispatch({ type: 'toast', toast: { id, tone, text } });
      setTimeout(() => dispatch({ type: 'dismiss', id }), TOAST_MS);
    },
    [dispatch],
  );
}

function useOpen(dispatch: React.Dispatch<Action>, toast: ShowToast) {
  return useCallback(
    async (id: string) => {
      dispatch({ type: 'select', id });
      try {
        dispatch({ type: 'review', review: await api.openRecording(id) });
      } catch (e) {
        dispatch({ type: 'openFailed', id });
        toast('critical', `Could not open the recording. ${errorText(e)}`);
      }
    },
    [dispatch, toast],
  );
}

function useExportCurrent(selectedId: string | undefined, toast: ShowToast) {
  return useCallback(
    async (id = selectedId) => {
      if (!id) return;
      try {
        const result = await api.exportRecording(id);
        if (!result.saved) return;
        const s = result.summary;
        toast(
          'good',
          `Masked copy saved. Hidden: ${s.tokens} tokens, ${s.cookies} cookie values, ${s.passwords} passwords.`,
        );
      } catch (e) {
        toast('critical', `Could not save the copy. ${errorText(e)}`);
      }
    },
    [selectedId, toast],
  );
}

function importedText(source: 'share' | 'har', skipped: number): string {
  if (source === 'share')
    return 'Shared recording opened. Its secret values were masked by the sender.';
  const left = skipped ? ` ${skipped} entries were not web requests and were left out.` : '';
  return `HAR file opened. It has no cookie decisions, storage or encryption details.${left}`;
}

function useImportFile(
  open: (id: string) => Promise<void>,
  refresh: () => Promise<void>,
  toast: ShowToast,
) {
  return useCallback(
    async (file?: File) => {
      try {
        const result = file ? await api.importDroppedFile(file) : await api.importRecording();
        if (!result.imported) {
          if (result.error) toast('critical', result.error);
          return;
        }
        await refresh();
        await open(result.id);
        toast('good', importedText(result.source, result.skipped ?? 0));
      } catch (e) {
        toast('critical', `Could not open the file. ${errorText(e)}`);
      }
    },
    [open, refresh, toast],
  );
}

function useCompareActions(dispatch: React.Dispatch<Action>, toast: ShowToast) {
  const runCompare = useCallback(
    async (a: string, b: string) => {
      try {
        dispatch({ type: 'compare', compare: await api.compare(a, b) });
      } catch (e) {
        toast('critical', `Could not compare. ${errorText(e)}`);
      }
    },
    [dispatch, toast],
  );

  const recordAgain = useCallback(
    async (summary: RecordingSummary, sessionKind?: SessionKind) => {
      try {
        // A clean session starts the same way each time, so it can run again in the Xray browser.
        if (sessionKind === 'clean') await api.recordClean({ url: summary.startUrl });
        else await api.startCapture({ url: summary.startUrl, mode: summary.mode });
        dispatch({ type: 'rerun', of: summary.id });
        dispatch({ type: 'view', view: 'record' });
      } catch (e) {
        toast('critical', `Could not start the recording. ${errorText(e)}`);
      }
    },
    [dispatch, toast],
  );
  return { runCompare, recordAgain };
}

function useSaveReport(toast: ShowToast) {
  return useCallback(
    async (id: string) => {
      try {
        const result = await api.saveReport(id);
        if (result.saved) toast('good', 'Report saved. Secret values are hidden in it.');
      } catch (e) {
        toast('critical', `Could not save the report. ${errorText(e)}`);
      }
    },
    [toast],
  );
}

function useActions(dispatch: React.Dispatch<Action>, state: State) {
  const toast = useToast(dispatch);

  const refresh = useCallback(async () => {
    dispatch({ type: 'recordings', recordings: await api.listRecordings() });
  }, [dispatch]);

  const open = useOpen(dispatch, toast);
  const exportCurrent = useExportCurrent(state.selectedId, toast);
  const importFile = useImportFile(open, refresh, toast);
  const saveReport = useSaveReport(toast);
  const live = !!state.live?.active;
  // A recording in progress is the new recording: go back to it instead of starting another.
  const newRecording = useCallback(
    () => dispatch({ type: 'view', view: live ? 'record' : 'home' }),
    [dispatch, live],
  );

  return {
    ...{ toast, refresh, open, exportCurrent, importFile, saveReport, newRecording },
    ...useCompareActions(dispatch, toast),
  };
}

type Ctx = { state: State; dispatch: React.Dispatch<Action> } & ReturnType<typeof useActions>;

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, {
    view: 'home',
    recordings: [],
    reviewLoading: false,
    comparePickerOpen: false,
    toasts: [],
  });
  const actions = useActions(dispatch, state);

  useEffect(() => {
    actions
      .refresh()
      .catch((e: unknown) =>
        actions.toast('critical', `Could not load your recordings. ${errorText(e)}`),
      );
    return api.onCapture((live) => dispatch({ type: 'live', live }));
    // Runs once: subscribe to live capture updates for the life of the app.
  }, []);

  const value = useMemo(() => ({ state, dispatch, ...actions }), [state, actions]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
