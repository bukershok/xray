// Overview lines about the session clock: what ran out, and lifetimes that are very short or long.
import { isLongLived, isShortToken, ranOutDuring } from './clock-meaning';
import { CLOCK_KIND_LABEL, clockItemTitle } from './clock-words';
import type { ClockItem, OverviewLine, SessionClock } from './types';

/** A token that lives this short must be renewed all the time. */
const VERY_SHORT_TOKEN_SECONDS = 5 * 60;

function ranOutLine(items: ClockItem[]): OverviewLine | undefined {
  const [first, ...rest] = items;
  if (!first) return undefined;
  const event =
    first.status === 'removed'
      ? `The server removed the login cookie ${first.name} during the recording.`
      : `${clockItemTitle(first)} ran out during the recording.`;
  const more = rest.length ? ` ${rest.length} more also ran out.` : '';
  return {
    tone: 'warn',
    text: `${event}${more} This likely explains a sign-out.`,
    part: 'clock',
    exchangeId: first.endExchangeId ?? first.exchangeId,
  };
}

function shortLine(items: ClockItem[]): OverviewLine | undefined {
  const short = items.find((i) => isShortToken(i, VERY_SHORT_TOKEN_SECONDS));
  if (!short) return undefined;
  const kind = CLOCK_KIND_LABEL[short.kind].toLowerCase();
  const text = `The ${kind} ${short.name} lives only ${short.lifetime}, so the app must renew it often.`;
  return { tone: 'neutral', text, part: 'clock', exchangeId: short.exchangeId };
}

function longLine(items: ClockItem[]): OverviewLine | undefined {
  const long = items.find(isLongLived);
  if (!long) return undefined;
  const text = `${clockItemTitle(long)} lives ${long.lifetime}. A copy that leaks would work that long.`;
  return { tone: 'warn', text, part: 'clock', exchangeId: long.exchangeId };
}

/**
 * One line for the overview, the most important first: something that ran out during the
 * session, else a cookie or token that lives very long, else a token that lives very short.
 */
export function clockLines(clock: SessionClock): OverviewLine[] {
  const line =
    ranOutLine(ranOutDuring(clock.items, clock.startedAt)) ??
    longLine(clock.items) ??
    shortLine(clock.items);
  return line ? [line] : [];
}
