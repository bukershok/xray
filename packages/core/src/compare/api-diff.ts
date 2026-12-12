import type { ApiEndpoint } from '../apis';
import type { Recording } from '../model';
import type { InsightEmit, InsightSides } from './insight-sides';
import { AUTH_WORDS } from './words';

/** Answers from this status on are errors. */
const FIRST_ERROR_STATUS = 400;

function statusText(statuses: Record<string, number>): string {
  return Object.entries(statuses)
    .map(([s, n]) => (n > 1 ? `${s} ×${n}` : s))
    .join(', ');
}

function outcome(e: ApiEndpoint | undefined): string {
  if (!e) return 'not called';
  const word = e.failed ? (e.failed === e.calls ? 'failed' : 'failed in part') : 'worked';
  return `${word} (${statusText(e.statuses)})`;
}

const authText = (e: ApiEndpoint) => e.auth.map((a) => AUTH_WORDS[a]).join(', ') || AUTH_WORDS.none;

/** The first call that failed, else the first call: the step to look at. */
function linkOf(e: ApiEndpoint | undefined, recording: Recording): string | undefined {
  if (!e) return undefined;
  const failed = recording.exchanges.find(
    (ex) =>
      e.exchangeIds.includes(ex.id) &&
      ((ex.response?.status ?? 0) >= FIRST_ERROR_STATUS || (!!ex.failure && !ex.failure.canceled)),
  );
  return failed?.id ?? e.exchangeIds[0];
}

/** Every endpoint of a run, keyed by method, host and path, with hosts of the second run mapped. */
function endpoints(sides: InsightSides, side: 'a' | 'b'): Map<string, ApiEndpoint> {
  const map = side === 'a' ? (h: string) => h : sides.mapHost;
  const out = new Map<string, ApiEndpoint>();
  for (const h of sides[side].apis.hosts) {
    for (const e of h.endpoints) out.set(`${e.method} ${map(h.host)}${e.pathTemplate}`, e);
  }
  return out;
}

function outcomeNote(ea?: ApiEndpoint, eb?: ApiEndpoint): { weight: 1 | 2; note: string } {
  if (ea && eb) return { weight: 2, note: 'This call worked in one run and failed in the other.' };
  if ((ea ?? eb)!.failed) {
    return { weight: 2, note: 'This call failed in one run and was not made in the other.' };
  }
  return {
    weight: 1,
    note: 'This call was made in one run only. That is likely a result of an earlier difference.',
  };
}

type Pair = { key: string; ea?: ApiEndpoint; eb?: ApiEndpoint };

function diffOutcome({ key, ea, eb }: Pair, sides: InsightSides, emit: InsightEmit): void {
  if (ea && eb && !!ea.failed === !!eb.failed) return;
  emit({
    group: 'apis',
    kind: ea && eb ? 'api-failed' : 'api-missing',
    ...outcomeNote(ea, eb),
    label: `API ${key}`,
    a: outcome(ea),
    b: outcome(eb),
    aExchangeId: linkOf(ea, sides.recA),
    bExchangeId: linkOf(eb, sides.recB),
  });
}

function diffAuth({ key, ea, eb }: Pair, sides: InsightSides, emit: InsightEmit): void {
  if (!ea || !eb || authText(ea) === authText(eb)) return;
  emit({
    group: 'apis',
    kind: 'api-auth',
    weight: 2,
    label: `Sign-in sent to API ${key}`,
    a: authText(ea),
    b: authText(eb),
    note: 'The call proved who you are in a different way. A missing or changed sign-in often makes an API refuse the call.',
    aExchangeId: linkOf(ea, sides.recA),
    bExchangeId: linkOf(eb, sides.recB),
  });
}

/** API calls: one that failed in one run only, appears in one run only, or changed how it signs in. */
export function diffApis(sides: InsightSides, emit: InsightEmit): void {
  const a = endpoints(sides, 'a');
  const b = endpoints(sides, 'b');
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const pair = { key, ea: a.get(key), eb: b.get(key) };
    diffOutcome(pair, sides, emit);
    diffAuth(pair, sides, emit);
  }
}
