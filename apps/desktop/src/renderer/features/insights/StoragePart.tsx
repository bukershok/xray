import type { StoredItem } from '@xray/core';
import { plural } from '../../format';
import { byParty, Empty, Fold, Help } from './parts';

function StorageList({ items }: { items: StoredItem[] }) {
  return (
    <ul className="ins-storage">
      {items.map((s, i) => (
        <li key={`${s.origin}|${s.key}|${i}`}>
          <span className="chip">{s.area === 'local' ? 'Local storage' : 'Session storage'}</span>
          <span className="mono">{s.key}</span>
          <span className="ins-sub mono">{s.origin}</span>
          {s.holdsToken && <span className="chip chip-warning">token</span>}
        </li>
      ))}
    </ul>
  );
}

/** What the pages saved in the browser: the site's own first, other sites folded away. */
export function StoragePart({ storage }: { storage: StoredItem[] }) {
  if (!storage.length) {
    return <Empty>The site saved nothing in local or session storage.</Empty>;
  }
  const { own, other } = byParty(storage);
  return (
    <>
      <Help>
        Local storage keeps data after the tab closes, and any script on the page can read it.
        Session storage is cleared when the tab closes. Xray&apos;s recording browser keeps both in
        memory only, so they are gone when the recording stops.
      </Help>
      {own.length > 0 && <StorageList items={own} />}
      {other.length > 0 && (
        <Fold label={`${plural(other.length, 'item')} from other sites`}>
          <StorageList items={other} />
        </Fold>
      )}
    </>
  );
}
