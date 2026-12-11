import type { RawEvent, StorageItem } from '../model';
import { domStorageItem, domStorageRemoved } from './cdp-events';

/** Replays DOM storage events into the final state of local and session storage. */
export function buildStorage(events: RawEvent[]): StorageItem[] {
  const items = new Map<string, StorageItem>();
  for (const event of events) {
    if (
      event.method === 'DOMStorage.domStorageItemAdded' ||
      event.method === 'DOMStorage.domStorageItemUpdated'
    ) {
      const p = domStorageItem.safeParse(event.params);
      if (!p.success) continue;
      const area = p.data.storageId.isLocalStorage ? 'local' : 'session';
      const origin = p.data.storageId.securityOrigin ?? '';
      items.set(`${area}|${origin}|${p.data.key}`, {
        area,
        origin,
        key: p.data.key,
        value: p.data.newValue,
        writtenAt: event.t,
      });
    } else if (event.method === 'DOMStorage.domStorageItemRemoved') {
      const p = domStorageRemoved.safeParse(event.params);
      if (!p.success) continue;
      const area = p.data.storageId.isLocalStorage ? 'local' : 'session';
      items.delete(`${area}|${p.data.storageId.securityOrigin ?? ''}|${p.data.key}`);
    }
  }
  return [...items.values()];
}
