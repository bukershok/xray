import type { Exchange } from '../model';
import { isDocument } from '../story';
import { hostOf, pathOf } from '../sites';
import type { Draft } from './drafts';

/** Where the provider's pages for this draft can start: its request, or just after the flow before it. */
function spanStart(draft: Draft, drafts: Draft[], first: number): number {
  if (draft.requests.length) return first;
  const before = drafts
    .filter((d) => d !== draft)
    .flatMap((d) => d.positions)
    .filter((p) => p < first);
  return before.length ? Math.max(...before) + 1 : 0;
}

/**
 * A provider page belongs to the sign-in. Before a bare password form (no request to start it),
 * only the login page itself counts: other pages and forms of the site are ordinary browsing.
 */
function belongs(draft: Draft, ex: Exchange, position: number, first: number): boolean {
  if (!isDocument(ex) || hostOf(ex.url) !== draft.providerHost) return false;
  if (draft.requests.length || position > first) return true;
  return draft.passwords.some((p) => pathOf(p.url) === pathOf(ex.url));
}

/**
 * Adds the provider's own pages (login page, consent page, "resume" redirects) to the sign-in
 * stage of each draft, so the stage links to every page the person saw there.
 */
export function addProviderPages(drafts: Draft[], exchanges: Exchange[]): void {
  const claimed = new Set<number>(drafts.flatMap((d) => d.positions));
  for (const draft of drafts) {
    if (!draft.providerHost || !draft.positions.length) continue;
    const first = Math.min(...draft.positions);
    const end = Math.max(...draft.positions);
    for (let i = spanStart(draft, drafts, first); i <= end; i++) {
      const ex = exchanges[i];
      if (!ex || claimed.has(i) || !belongs(draft, ex, i, first)) continue;
      claimed.add(i);
      draft.positions.push(i);
      draft.signIns.push(ex);
    }
    draft.signIns.sort((a, b) => a.startedAt - b.startedAt);
  }
}
