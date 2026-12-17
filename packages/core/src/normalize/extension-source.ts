import type { ExchangeExtension, RawSession } from '../model';
import type { RequestWillBeSent } from './cdp-events';

const EXTENSION_URL = /^chrome-extension:\/\/([a-p]{32})\//;

/** A file of the extension itself (its scripts, pages, icons). Not network traffic. */
export function isExtensionFile(url: string): boolean {
  return url.startsWith('chrome-extension:');
}

/** The one extension that owns every line of the stack, if there is one. */
function soleExtension(stack: NonNullable<RequestWillBeSent['initiator']['stack']>) {
  const frames = stack.callFrames.length ? stack.callFrames : (stack.parent?.callFrames ?? []);
  const ids = frames.map((frame) => EXTENSION_URL.exec(frame.url)?.[1]);
  const first = ids[0];
  return first && ids.every((id) => id === first) ? first : undefined;
}

/**
 * Says which extension made a request, when one did. A session that belongs to an extension is
 * its background. On a page, the call stack tells: the request is the extension's only when
 * every line of the stack is. A page that calls a function the extension wrapped (many
 * extensions wrap fetch) has the page's own lines below, so it stays the page's request.
 * Without whole stacks only the last line is known, and the answer is not certain.
 */
export function extensionOf(
  event: RequestWillBeSent,
  session: RawSession | undefined,
): ExchangeExtension | undefined {
  if (session?.extensionId) return { id: session.extensionId, via: 'background', certain: true };
  const id = event.initiator.stack && soleExtension(event.initiator.stack);
  return id ? { id, via: 'page', certain: session?.fullStacks === true } : undefined;
}
