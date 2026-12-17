import { StringDecoder } from 'node:string_decoder';
import { z } from 'zod';
import { MAX_MESSAGE_CHARS } from './limits';

// Chrome's pipe carries JSON messages, each ended by a zero byte.
const SEPARATOR = '\0';

const reply = z.object({
  id: z.number().int(),
  result: z.record(z.string(), z.unknown()).optional(),
  error: z.object({ message: z.string() }).optional(),
});
const event = z.object({
  method: z.string(),
  params: z.record(z.string(), z.unknown()).default({}),
  sessionId: z.string().optional(),
});

export type PipeReply = z.infer<typeof reply>;
export type PipeEvent = z.infer<typeof event>;
export type PipeMessage = { kind: 'reply'; reply: PipeReply } | { kind: 'event'; event: PipeEvent };

/** Reads one message. Anything that is not a reply or an event is dropped. */
export function parseMessage(text: string): PipeMessage | undefined {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  const asReply = reply.safeParse(json);
  if (asReply.success) return { kind: 'reply', reply: asReply.data };
  const asEvent = event.safeParse(json);
  return asEvent.success ? { kind: 'event', event: asEvent.data } : undefined;
}

/**
 * Splits the byte stream from Chrome into messages. A character can be cut in two by a chunk
 * border, so bytes are decoded with a decoder that waits for the rest of it.
 */
export function createSplitter(
  onMessage: (message: PipeMessage) => void,
  onTooLarge: () => void,
): (chunk: Buffer) => void {
  const decoder = new StringDecoder('utf8');
  let pending = '';
  return (chunk) => {
    pending += decoder.write(chunk);
    let end = pending.indexOf(SEPARATOR);
    while (end >= 0) {
      const message = parseMessage(pending.slice(0, end));
      pending = pending.slice(end + 1);
      if (message) onMessage(message);
      end = pending.indexOf(SEPARATOR);
    }
    if (pending.length > MAX_MESSAGE_CHARS) {
      pending = '';
      onTooLarge();
    }
  };
}

export function encodeCommand(
  id: number,
  method: string,
  params: Record<string, unknown>,
  sessionId: string | undefined,
): string {
  return `${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}${SEPARATOR}`;
}
