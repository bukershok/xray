// What the session clock's times mean together, in a few plain lines.
import { CLOCK_KIND_LABEL, clockItemTitle } from './clock-words';
import type { ClockItem } from './types';

const DAY_SECONDS = 24 * 60 * 60;
/** An access token that lives this long or shorter is renewed often. */
export const SHORT_TOKEN_SECONDS = 60 * 60;
/** Tokens that live longer than this stay useful to a thief for long. */
export const LONG_TOKEN_SECONDS = DAY_SECONDS;
/** Login cookies that live longer than this keep you signed in for weeks. */
export const LONG_COOKIE_SECONDS = 30 * DAY_SECONDS;
/** The meaning names at most this many items that ran out. */
const MAX_RAN_OUT = 2;

/** Tokens sent to APIs: access tokens, and tokens whose use is not known. */
export function isApiToken(i: ClockItem): boolean {
  return i.kind === 'access-token' || i.kind === 'token';
}

/**
 * An API token whose full lifetime is known (from its iat claim) and is at most the limit. Without
 * iat, only the time left when first seen is known, which says nothing about a short life.
 */
export function isShortToken(i: ClockItem, limitSeconds: number): boolean {
  const s = i.lifetimeSeconds ?? 0;
  return isApiToken(i) && i.createdFrom === 'claim' && s > 0 && s <= limitSeconds;
}

/** Items that ran out or were removed during the recording, not before it. */
export function ranOutDuring(items: ClockItem[], startedAt: number): ClockItem[] {
  return items.filter(
    (i) => i.status === 'removed' || (i.status === 'expired' && (i.expiresAt ?? 0) >= startedAt),
  );
}

export function isLongLived(i: ClockItem): boolean {
  const s = i.lifetimeSeconds ?? 0;
  if (i.kind === 'login-cookie') return s > LONG_COOKIE_SECONDS;
  return isApiToken(i) && s > LONG_TOKEN_SECONDS;
}

function ranOutText(i: ClockItem, startedAt: number): string {
  const what = clockItemTitle(i);
  if (i.status === 'removed') {
    return `The server removed the login cookie ${i.name}. That likely signed you out on purpose, for example a logout or a new session.`;
  }
  if ((i.expiresAt ?? 0) < startedAt) {
    return `${what} had already run out before the recording started. The server likely refused it.`;
  }
  return `${what} ran out during the recording. If you were signed out, this is the likely cause.`;
}

function refreshText(items: ClockItem[]): string[] {
  const live = items.filter((i) => i.status !== 'removed');
  const token = live
    .filter((i) => isShortToken(i, SHORT_TOKEN_SECONDS))
    .sort((a, b) => (a.lifetimeSeconds ?? 0) - (b.lifetimeSeconds ?? 0))[0];
  const cookie = live.find(
    (i) =>
      i.kind === 'login-cookie' &&
      (i.lifetimeSeconds === null || (i.lifetimeSeconds ?? 0) > (token?.lifetimeSeconds ?? 0)),
  );
  if (!token || !cookie) return [];
  const kind = CLOCK_KIND_LABEL[token.kind].toLowerCase();
  return [
    `The ${kind} lives ${token.lifetime} but the login cookie ${cookie.name} lives ${cookie.lifetime}: the app likely refreshes the token in the background.`,
  ];
}

function samlText(items: ClockItem[]): string[] {
  const saml = items.find((i) => i.kind === 'saml-assertion' && (i.lifetimeSeconds ?? 0) > 0);
  if (!saml) return [];
  return [
    `The SAML assertion is good for ${saml.lifetime}. It is a one-time pass to sign in, not the session itself: after it, a cookie keeps you signed in.`,
  ];
}

function longText(items: ClockItem[]): string[] {
  const long = items.find(isLongLived);
  if (!long) return [];
  const risk =
    long.kind === 'login-cookie'
      ? 'You stay signed in that long, and so would anyone with a copy of it.'
      : 'Anyone with a copy of it could use it that long.';
  return [`${clockItemTitle(long)} lives ${long.lifetime}. ${risk}`];
}

/** A few lines on what the times mean, for the top of the session clock. */
export function clockMeaning(items: ClockItem[], startedAt: number, total: number): string[] {
  if (!items.length) return [];
  const ranOut = items.filter((i) => i.status === 'removed' || i.status === 'expired');
  const lines = ranOut.slice(0, MAX_RAN_OUT).map((i) => ranOutText(i, startedAt));
  if (!ranOut.length) {
    lines.push(
      'Nothing ran out during the recording, so a sign-out here was likely not caused by an expired cookie or token.',
    );
  }
  lines.push(...refreshText(items), ...samlText(items), ...longText(items));
  if (total > items.length)
    lines.push(`Showing ${items.length} of ${total} items, problems first.`);
  return lines;
}
