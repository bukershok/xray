import { useSyncExternalStore } from 'react';
import type { SecurityPartView } from '../insights';
import type { ReviewTab } from './tabs';

/** Where the person is inside one open recording. Kept outside the view, so menus can move it. */
interface ReviewNav {
  /** The recording this place belongs to; another recording opens on its first tab. */
  forId?: string;
  tab: ReviewTab;
  security: SecurityPartView;
  /** Set by "Play map"; the map starts playing when it appears and clears it. */
  playMap: boolean;
  /** Set by "Show these requests": the request list opens on the requests of extensions. */
  byExtensions: boolean;
}

const START: ReviewNav = {
  tab: 'story',
  security: 'overview',
  playMap: false,
  byExtensions: false,
};
let nav: ReviewNav = START;
const listeners = new Set<() => void>();

function update(id: string, patch: Partial<ReviewNav>): void {
  const base = nav.forId === id ? nav : { ...START, forId: id };
  nav = { ...base, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The place inside recording `id`: its first tab until something moves it. */
export function useReviewNav(id: string): ReviewNav {
  const current = useSyncExternalStore(subscribe, () => nav);
  return current.forId === id ? current : START;
}

export function showTab(id: string, tab: ReviewTab): void {
  update(id, { tab, byExtensions: false });
}

export function showSecurity(id: string, security: SecurityPartView): void {
  update(id, { tab: 'security', security });
}

export function showExtensionRequests(id: string): void {
  update(id, { tab: 'requests', byExtensions: true });
}

export function playMap(id: string): void {
  update(id, { tab: 'map', playMap: true });
}

export function clearPlayMap(id: string): void {
  update(id, { playMap: false });
}
