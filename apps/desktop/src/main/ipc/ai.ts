import { join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { AI_EVENTS } from '../../shared/channels';
import type { AiContextPreview, AiDelta, AiSettings, AskResult } from '../../shared/ipc';
import {
  buildAiContext,
  claudeStream,
  fileKeyStore,
  fileModelStore,
  keychainBox,
  memoryKeyStore,
  memoryModelStore,
  MODEL_OPTIONS,
  newConversation,
  runAsk,
  KEY_FILE,
  SETTINGS_FILE,
  type Conversation,
  type KeyStore,
  type ModelStore,
} from '../ai';
import type { RecordingsStore } from '../store/recordings-store';
import { handle } from './register';

interface AiStores {
  keys: KeyStore;
  models: ModelStore;
}

/** Tests run with XRAY_TEST_KEYS=1 and never touch the real keychain. */
function aiStores(): AiStores {
  if (!app.isPackaged && process.env.XRAY_TEST_KEYS === '1') {
    return { keys: memoryKeyStore(), models: memoryModelStore() };
  }
  const dir = app.getPath('userData');
  return {
    keys: fileKeyStore(join(dir, KEY_FILE), keychainBox()),
    models: fileModelStore(join(dir, SETTINGS_FILE)),
  };
}

async function settingsOf(stores: AiStores): Promise<AiSettings> {
  const [hasKey, model] = await Promise.all([stores.keys.has(), stores.models.get()]);
  return { hasKey, model, models: MODEL_OPTIONS };
}

const BUSY: AskResult = {
  ok: false,
  reason: 'error',
  message: 'Claude is still answering. Wait for the answer, or press Stop.',
};
const NO_KEY: AskResult = {
  ok: false,
  reason: 'error',
  message: 'Add your Claude API key in Settings first.',
};

interface AiSession {
  ask(recordingId: string, question: string): Promise<AskResult>;
  cancel(): void;
  preview(recordingId: string): Promise<AiContextPreview>;
}

/**
 * Conversations live in memory for this session only. Each one starts from a masked copy, built
 * once, so the preview shows exactly what is sent and every request starts with the same bytes.
 */
function aiSession(
  stores: AiStores,
  store: RecordingsStore,
  sendDelta: (delta: AiDelta) => void,
): AiSession {
  // Promises, so the preview and a quick first question share one conversation.
  const conversations = new Map<string, Promise<Conversation>>();
  let running: AbortController | undefined;

  const conversationFor = (recordingId: string): Promise<Conversation> => {
    const known = conversations.get(recordingId);
    if (known) return known;
    const created = store.load(recordingId).then((r) => newConversation(buildAiContext(r)));
    conversations.set(recordingId, created);
    // A failed load is not kept, so the next try loads again. Callers still get the error.
    created.catch(() => conversations.delete(recordingId));
    return created;
  };

  const ask = async (recordingId: string, question: string): Promise<AskResult> => {
    if (running) return BUSY;
    // Claimed before any wait, so Stop works from the first moment and asks cannot overlap.
    const controller = new AbortController();
    running = controller;
    try {
      const key = await stores.keys.get();
      if (!key) return NO_KEY;
      const conversation = await conversationFor(recordingId);
      return await runAsk({
        conversation,
        question,
        model: await stores.models.get(),
        stream: claudeStream(key),
        onText: (text) => sendDelta({ recordingId, text }),
        signal: controller.signal,
      });
    } finally {
      running = undefined;
    }
  };

  return {
    ask,
    cancel: () => running?.abort(),
    preview: async (recordingId) => (await conversationFor(recordingId)).context,
  };
}

/** Asking Claude about a recording, with the person's own key. No call happens without a question. */
export function registerAiHandlers(
  win: () => BrowserWindow | undefined,
  store: RecordingsStore,
): void {
  const stores = aiStores();
  const session = aiSession(stores, store, (delta) => {
    const w = win();
    if (w && !w.isDestroyed()) w.webContents.send(AI_EVENTS.delta, delta);
  });

  handle(win, 'ai:settings-get', () => settingsOf(stores));
  handle(win, 'ai:settings-set', async ({ key, model }) => {
    if (key) await stores.keys.set(key);
    if (model) await stores.models.set(model);
    return settingsOf(stores);
  });
  handle(win, 'ai:remove-key', async () => {
    await stores.keys.remove();
    return settingsOf(stores);
  });
  handle(win, 'ai:ask', ({ recordingId, question }) => session.ask(recordingId, question));
  handle(win, 'ai:cancel', () => session.cancel());
  handle(win, 'ai:context-preview', ({ recordingId }) => session.preview(recordingId));
}
