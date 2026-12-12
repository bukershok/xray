import type { Insights } from '../insights';
import type { Recording } from '../model';
import type { InsightDifference } from './types';

/** Both runs, with what each shows beyond its steps. */
export interface InsightSides {
  a: Insights;
  b: Insights;
  recA: Recording;
  recB: Recording;
  /** A host of the second run, named as its partner in the first run (staging = production). */
  mapHost: (host: string) => string;
  /** The same for host names without a port, such as a cookie domain. */
  mapHostname: (name: string) => string;
  /** Replaces every host of the second run in a text, such as an address or a flow title. */
  mapText: (text: string) => string;
}

/** A difference as a differ finds it: linked to exchanges, not yet to aligned rows. */
export type InsightFinding = Omit<InsightDifference, 'id' | 'row' | 'aStepId' | 'bStepId'> & {
  aExchangeId?: string;
  bExchangeId?: string;
};

export type InsightEmit = (finding: InsightFinding) => void;

/** One part of the insights to compare. Differs are listed in insight-diff.ts. */
export type InsightDiffer = (sides: InsightSides, emit: InsightEmit) => void;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function withoutPort(host: string): string {
  return host.replace(/:\d+$/, '');
}

/** Mapping helpers from the host pairs, second run to first. */
export function hostMappers(
  bToA: Map<string, string>,
): Pick<InsightSides, 'mapHost' | 'mapHostname' | 'mapText'> {
  const names = new Map([...bToA].map(([b, a]) => [withoutPort(b), withoutPort(a)]));
  const changed = [...bToA.keys()].filter((b) => bToA.get(b) !== b);
  // Longest first, so a host is not cut short by a shorter host it starts with.
  const pattern = changed.length
    ? new RegExp(
        changed
          .sort((x, y) => y.length - x.length)
          .map(escapeRegExp)
          .join('|'),
        'g',
      )
    : undefined;
  return {
    mapHost: (host) => bToA.get(host) ?? host,
    mapHostname: (name) => names.get(name.replace(/^\./, '')) ?? name,
    mapText: (text) => (pattern ? text.replace(pattern, (h) => bToA.get(h) ?? h) : text),
  };
}
