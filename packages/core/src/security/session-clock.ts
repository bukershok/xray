import { describeLifetime } from '../decode';
import type { Exchange, Recording } from '../model';
import { clockMeaning } from './clock-meaning';
import { clockScale, type ClockScale } from './clock-scale';
import { cookieDrafts, samlDrafts, tokenDrafts, type ClockDraft } from './clock-items';
import type { ClockItem, ClockStatus, SessionClock, TokenRecord } from './types';

const MS_PER_SECOND = 1000;
/** Something that ends this soon after the recording is about to sign you out. */
const SOON_MS = 5 * 60 * MS_PER_SECOND;
/** The clock shows at most this many items, problems first. */
export const MAX_CLOCK_ITEMS = 30;

const STATUS_RANK: Record<ClockStatus, number> = {
  removed: 0,
  expired: 0,
  soon: 1,
  valid: 2,
  'browser-session': 3,
  'no-end': 4,
};

function span(ms: number): string {
  return describeLifetime(Math.max(1, Math.round(Math.abs(ms) / MS_PER_SECOND)));
}

type Status = Pick<ClockItem, 'status' | 'statusText' | 'endExchangeId'>;

function statusOf(d: ClockDraft, endedAt: number, exchanges: Exchange[]): Status {
  const { fixed, item } = d;
  if (fixed)
    return { status: fixed.status, statusText: fixed.text, endExchangeId: fixed.endExchangeId };
  const end = item.expiresAt ?? endedAt;
  if (end < d.seenAt) {
    const statusText = `It had already run out when the recording first saw it, ${span(d.seenAt - end)} earlier.`;
    return { status: 'expired', statusText, endExchangeId: item.exchangeId };
  }
  if (end <= endedAt) {
    const statusText = `It ran out during the recording, ${span(endedAt - end)} before the end.`;
    const after = exchanges.find((ex) => ex.startedAt >= end);
    return { status: 'expired', statusText, endExchangeId: after?.id };
  }
  if (end - endedAt <= SOON_MS) {
    return {
      status: 'soon',
      statusText: `It ends ${span(end - endedAt)} after the recording ended.`,
    };
  }
  return {
    status: 'valid',
    statusText: `Still valid when the recording ended. It ends ${span(end - endedAt)} later.`,
  };
}

function bar(
  item: ClockDraft['item'],
  status: ClockStatus,
  scale: ClockScale,
): Pick<ClockItem, 'from' | 'to' | 'clipped'> {
  const from = scale.place(item.createdAt).at;
  if (status === 'browser-session') return { from, to: 1, clipped: true };
  if (item.expiresAt === undefined) return { from, to: from, clipped: false };
  const end = scale.place(item.expiresAt);
  return { from, to: Math.max(from, end.at), clipped: end.clipped };
}

function rank(a: ClockItem, b: ClockItem): number {
  const ends = (i: ClockItem) => i.expiresAt ?? Number.MAX_SAFE_INTEGER;
  return STATUS_RANK[a.status] - STATUS_RANK[b.status] || ends(a) - ends(b);
}

/**
 * When each login cookie, token and SAML assertion was made and when it ends, measured against
 * the end of the recording. Answers "why was I signed out?". Names only, never values.
 */
export function sessionClock(recording: Recording, tokens: TokenRecord[]): SessionClock {
  const { startedAt, endedAt, exchanges } = recording;
  const drafts = [...cookieDrafts(recording), ...tokenDrafts(tokens), ...samlDrafts(recording)];
  const ends = drafts.flatMap((d) => (d.item.expiresAt === undefined ? [] : [d.item.expiresAt]));
  const scale = clockScale(startedAt, endedAt, ends.length ? Math.max(...ends) : undefined);
  const all = drafts
    .map((d): ClockItem => {
      const status = statusOf(d, endedAt, exchanges);
      return { ...d.item, ...status, ...bar(d.item, status.status, scale) };
    })
    .sort(rank);
  const items = all.slice(0, MAX_CLOCK_ITEMS);
  return {
    startedAt,
    endedAt,
    now: scale.now,
    ticks: scale.ticks,
    scaleText: scale.text,
    items,
    meaning: clockMeaning(items, startedAt, all.length),
  };
}
