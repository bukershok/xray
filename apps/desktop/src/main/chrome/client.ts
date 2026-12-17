import { COMMAND_TIMEOUT_MS } from './limits';
import { createSplitter, encodeCommand, type PipeEvent, type PipeMessage } from './messages';

export type Params = Record<string, unknown>;

/** A connection to one Chrome over its private pipe. */
export interface ChromeClient {
  /** Sends one command. Rejects when Chrome answers with an error, is too slow, or is gone. */
  send(method: string, params?: Params, sessionId?: string): Promise<Params>;
  /** Calls the listener for every event. Returns a function that stops it. */
  onEvent(listener: (event: PipeEvent) => void): () => void;
  /** Ends the connection: every command still waiting is rejected. */
  close(reason: string): void;
  readonly closed: boolean;
}

/** The two ends of the pipe, as the launcher hands them over. */
export interface PipeEnds {
  write(text: string): void;
  onData(listener: (chunk: Buffer) => void): void;
}

interface Waiting {
  resolve(result: Params): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
}

/** Writes one command and keeps its promise until the answer, a timeout or the end. */
function sender(
  pipe: PipeEnds,
  waiting: Map<number, Waiting>,
  settle: (id: number) => Waiting | undefined,
  timeoutMs: number,
  closedBecause: () => string | undefined,
) {
  let nextId = 0;
  return (method: string, params: Params, sessionId: string | undefined): Promise<Params> => {
    const reason = closedBecause();
    if (reason !== undefined) return Promise.reject(new Error(reason));
    const id = ++nextId;
    return new Promise<Params>((resolve, reject) => {
      const timer = setTimeout(() => {
        settle(id)?.reject(new Error(`Chrome did not answer in time (${method}).`));
      }, timeoutMs);
      waiting.set(id, { resolve, reject, timer });
      try {
        pipe.write(encodeCommand(id, method, params, sessionId));
      } catch {
        settle(id)?.reject(new Error('The connection to Chrome is closed.'));
      }
    });
  };
}

export function createClient(pipe: PipeEnds, timeoutMs = COMMAND_TIMEOUT_MS): ChromeClient {
  const waiting = new Map<number, Waiting>();
  const listeners = new Set<(event: PipeEvent) => void>();
  let closedBecause: string | undefined;

  const settle = (id: number): Waiting | undefined => {
    const w = waiting.get(id);
    if (!w) return undefined;
    waiting.delete(id);
    clearTimeout(w.timer);
    return w;
  };

  const close = (reason: string): void => {
    if (closedBecause !== undefined) return;
    closedBecause = reason;
    for (const id of [...waiting.keys()]) settle(id)?.reject(new Error(reason));
    listeners.clear();
  };

  const onMessage = (message: PipeMessage): void => {
    if (message.kind === 'event') {
      for (const listener of listeners) listener(message.event);
      return;
    }
    const { id, error, result } = message.reply;
    const w = settle(id);
    if (error) w?.reject(new Error(`Chrome refused a command: ${error.message}`));
    else w?.resolve(result ?? {});
  };
  pipe.onData(
    createSplitter(onMessage, () =>
      close('Chrome sent a message that is too large. The connection was closed.'),
    ),
  );
  const send = sender(pipe, waiting, settle, timeoutMs, () => closedBecause);

  return {
    send: (method, params = {}, sessionId) => send(method, params, sessionId),
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close,
    get closed() {
      return closedBecause !== undefined;
    },
  };
}
