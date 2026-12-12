import { useSyncExternalStore } from 'react';
import type { AiSettings, AskResult } from '../../../shared/ipc';
import { api, errorText } from '../../api';

export type TurnStatus = 'streaming' | 'done' | 'refused' | 'stopped' | 'error';

export interface Turn {
  id: number;
  question: string;
  answer: string;
  status: TurnStatus;
  /** Who answered, or what went wrong and what to do. */
  note?: string;
}

interface AskState {
  settings?: AiSettings;
  settingsError?: string;
  settingsOpen: boolean;
  /** Questions and answers per recording, for this session only, like the main process. */
  conversations: Record<string, Turn[]>;
  /** The recording whose question is being answered. One question at a time. */
  busy?: string;
}

// Kept outside React so an answer keeps streaming when the person opens a step in another tab.
let state: AskState = { settingsOpen: false, conversations: {} };
const listeners = new Set<() => void>();
let nextTurnId = 0;
let deltaListening = false;

function update(patch: Partial<AskState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAskState(): AskState {
  return useSyncExternalStore(subscribe, () => state);
}

function updateTurn(recordingId: string, id: number, change: (t: Turn) => Partial<Turn>): void {
  const turns = state.conversations[recordingId] ?? [];
  const next = turns.map((t) => (t.id === id ? { ...t, ...change(t) } : t));
  update({ conversations: { ...state.conversations, [recordingId]: next } });
}

/** Streamed text belongs to the last question of the recording being answered. */
function listenForDeltas(): void {
  if (deltaListening) return;
  deltaListening = true;
  api.onAiDelta(({ recordingId, text }) => {
    const last = state.conversations[recordingId]?.at(-1);
    if (last?.status === 'streaming') {
      updateTurn(recordingId, last.id, (t) => ({ answer: t.answer + text }));
    }
  });
}

export async function loadSettings(): Promise<void> {
  try {
    update({ settings: await api.getAiSettings(), settingsError: undefined });
  } catch (e) {
    update({ settingsError: `Could not read the Claude settings. ${errorText(e)}` });
  }
}

export function setSettings(settings: AiSettings): void {
  update({ settings });
}

export function openSettings(): void {
  update({ settingsOpen: true });
}

export function closeSettings(): void {
  update({ settingsOpen: false });
}

function resultChange(result: AskResult): (t: Turn) => Partial<Turn> {
  if (result.ok) return () => ({ status: 'done', answer: result.answer, note: result.answeredBy });
  // A stopped answer stays on screen as far as it got; a declined or failed one is cleared.
  return (t) => ({
    status: result.reason,
    note: result.message,
    answer: result.reason === 'stopped' ? t.answer : '',
  });
}

/** Asks Claude. Called only from a click or Enter: no question is ever sent by itself. */
export async function askClaude(recordingId: string, question: string): Promise<void> {
  if (state.busy) return;
  listenForDeltas();
  const id = ++nextTurnId;
  const turns = state.conversations[recordingId] ?? [];
  const turn: Turn = { id, question, answer: '', status: 'streaming' };
  update({
    busy: recordingId,
    conversations: { ...state.conversations, [recordingId]: [...turns, turn] },
  });
  try {
    updateTurn(recordingId, id, resultChange(await api.ask({ recordingId, question })));
  } catch (e) {
    updateTurn(recordingId, id, () => ({
      status: 'error',
      answer: '',
      note: `Could not ask Claude. ${errorText(e)}`,
    }));
  } finally {
    update({ busy: undefined });
  }
}

export function stopAnswer(): void {
  const recordingId = state.busy;
  api.cancelAsk().catch((e: unknown) => {
    const last = recordingId ? state.conversations[recordingId]?.at(-1) : undefined;
    if (recordingId && last) {
      updateTurn(recordingId, last.id, () => ({
        note: `Could not stop the answer. ${errorText(e)}`,
      }));
    }
  });
}
