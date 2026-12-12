// The cookies and tokens on the session clock, with when each was made and when it ends.
import {
  cookieDomain,
  cookieLifetimeSeconds,
  decodeExchange,
  describeLifetime,
  setCookieKey,
} from '../decode';
import { looksLikeSessionCookie } from '../knowledge';
import type { Exchange, Recording, SetCookie } from '../model';
import { hostnameOf, hostOf, pathOf } from '../sites';
import type { ClockItem, ClockKind, ClockStatus, TokenRecord, TokenUse } from './types';

const MS_PER_SECOND = 1000;
/** A token is described by at most this many of the places it was seen. */
const MAX_PLACES = 2;

type ClockFacts = Omit<
  ClockItem,
  'status' | 'statusText' | 'endExchangeId' | 'from' | 'to' | 'clipped'
>;

/** An item before its status and place on the timeline are worked out. */
export interface ClockDraft {
  item: ClockFacts;
  /** When the recording first saw it; differs from createdAt when that comes from a claim. */
  seenAt: number;
  /** Set when the status does not follow from the end time alone. */
  fixed?: { status: ClockStatus; text: string; endExchangeId?: string };
}

interface CookieHistory {
  last: { cookie: SetCookie; ex: Exchange };
  first: Exchange;
  times: number;
}

function seconds(from: number, to: number): number {
  return Math.round((to - from) / MS_PER_SECOND);
}

function cookieDraft({ last, first, times }: CookieHistory): ClockDraft {
  const { cookie, ex } = last;
  const lifetime = cookieLifetimeSeconds(cookie.attributes, ex.startedAt);
  const domain = cookieDomain(cookie.attributes['domain'], hostnameOf(ex.url));
  const where = `Cookie for ${domain}${times > 1 ? `, set ${times} times (the last one counts)` : ''}`;
  const base = {
    name: cookie.name,
    kind: 'login-cookie' as const,
    where,
    createdFrom: 'recording' as const,
  };
  if (isRemoval(cookie, ex)) {
    const text = 'The server removed it at this step.';
    const item = {
      ...base,
      createdAt: first.startedAt,
      expiresAt: ex.startedAt,
      lifetimeSeconds: seconds(first.startedAt, ex.startedAt),
      lifetime: 'removed by the server',
      exchangeId: first.id,
    };
    return {
      item,
      seenAt: first.startedAt,
      fixed: { status: 'removed', text, endExchangeId: ex.id },
    };
  }
  const browserSession = {
    status: 'browser-session' as const,
    text: 'It lasts until the browser closes (a session cookie).',
  };
  const item = {
    ...base,
    createdAt: ex.startedAt,
    expiresAt: lifetime === null ? undefined : ex.startedAt + lifetime * MS_PER_SECOND,
    lifetimeSeconds: lifetime,
    lifetime: describeLifetime(lifetime),
    exchangeId: ex.id,
  };
  return { item, seenAt: ex.startedAt, fixed: lifetime === null ? browserSession : undefined };
}

/** Max-Age=0 or a date in the past: the server deletes the cookie. */
function isRemoval(cookie: SetCookie, ex: Exchange): boolean {
  const lifetime = cookieLifetimeSeconds(cookie.attributes, ex.startedAt);
  return lifetime !== null && lifetime <= 0;
}

/** The first request that sent each cookie, by name and domain. */
function firstSent(recording: Recording): Map<string, Exchange> {
  const sent = new Map<string, Exchange>();
  for (const ex of recording.exchanges) {
    for (const c of ex.cookiesSent) {
      const key = `${c.name}|${cookieDomain(c.domain, '')}`;
      if (!c.blockedReasons.length && !sent.has(key)) sent.set(key, ex);
    }
  }
  return sent;
}

/**
 * Login cookies the browser stored. When one was set again, the last Set-Cookie counts. Removing
 * a cookie the browser never held (not set or sent before) changes nothing, so it is left out.
 */
export function cookieDrafts(recording: Recording): ClockDraft[] {
  const history = new Map<string, CookieHistory>();
  const sent = firstSent(recording);
  for (const ex of recording.exchanges) {
    for (const cookie of ex.cookiesSet) {
      if (cookie.blockedReasons.length || !looksLikeSessionCookie(cookie.name)) continue;
      const key = setCookieKey(cookie.name, cookie.attributes['domain'], ex.url);
      const seen = history.get(key);
      const sentBefore = sent.get(key);
      const held =
        seen !== undefined || (sentBefore !== undefined && sentBefore.startedAt < ex.startedAt);
      if (!held && isRemoval(cookie, ex)) continue;
      history.set(key, {
        last: { cookie, ex },
        first: seen?.first ?? (held ? sentBefore : undefined) ?? ex,
        times: (seen?.times ?? 0) + 1,
      });
    }
  }
  return [...history.values()].map(cookieDraft);
}

const USE_KIND: Record<TokenUse, ClockKind> = {
  access: 'access-token',
  id: 'id-token',
  refresh: 'refresh-token',
};

function tokenName(t: TokenRecord): string {
  const first = t.seen[0]?.name ?? 'token';
  return `${first === 'authorization' ? 'Bearer token' : first} #${t.tag}`;
}

function noEndText(t: TokenRecord): string {
  return t.kind === 'jwt'
    ? 'It has no end time (no exp claim). It works until the server stops accepting it.'
    : 'No end time is known: the value is not a JWT, so only the server knows when it ends.';
}

/** Without an iat claim, only the time left when the recording first saw it is known. */
function tokenLifetime(lifetime: number | undefined, fromClaim: boolean): string {
  if (lifetime === undefined) return 'not known';
  return fromClaim || lifetime <= 0
    ? describeLifetime(lifetime)
    : `at least ${describeLifetime(lifetime)}`;
}

function tokenDraft(t: TokenRecord): ClockDraft {
  const seenAt = t.seen[0]?.at ?? 0;
  const createdAt = t.issuedAt ?? seenAt;
  const lifetime = t.expiresAt === undefined ? undefined : seconds(createdAt, t.expiresAt);
  const places = [...new Set(t.seen.map((s) => s.where))].slice(0, MAX_PLACES);
  const item: ClockFacts = {
    name: tokenName(t),
    kind: t.use ? USE_KIND[t.use] : 'token',
    where: places.join('; '),
    createdAt,
    createdFrom: t.issuedAt === undefined ? 'recording' : 'claim',
    expiresAt: t.expiresAt,
    lifetimeSeconds: lifetime,
    lifetime: tokenLifetime(lifetime, t.issuedAt !== undefined),
    exchangeId: t.seen.find((s) => s.exchangeId)?.exchangeId,
  };
  const fixed =
    t.expiresAt === undefined ? { status: 'no-end' as const, text: noEndText(t) } : undefined;
  return { item, seenAt, fixed };
}

/** JWTs with a time claim, and any token the page saved in storage. */
export function tokenDrafts(tokens: TokenRecord[]): ClockDraft[] {
  return tokens
    .filter((t) =>
      t.kind === 'jwt'
        ? t.expiresAt !== undefined ||
          t.issuedAt !== undefined ||
          t.seen.some((s) => s.place === 'storage')
        : t.seen.some((s) => s.place === 'storage'),
    )
    .map(tokenDraft);
}

function samlDraft(ex: Exchange, notOnOrAfter: string, issuer?: string): ClockDraft | undefined {
  const expiresAt = Date.parse(notOnOrAfter);
  if (Number.isNaN(expiresAt)) return undefined;
  const lifetime = seconds(ex.startedAt, expiresAt);
  const item: ClockFacts = {
    name: issuer ? `from ${issuer}` : '',
    kind: 'saml-assertion',
    where: `Posted to ${hostOf(ex.url)}${pathOf(ex.url)}`,
    createdAt: ex.startedAt,
    createdFrom: 'recording',
    expiresAt,
    lifetimeSeconds: lifetime,
    lifetime: describeLifetime(lifetime),
    exchangeId: ex.id,
  };
  return { item, seenAt: ex.startedAt };
}

/** Each SAML answer posted to the app, valid until its NotOnOrAfter time. */
export function samlDrafts(recording: Recording): ClockDraft[] {
  return recording.exchanges.flatMap((ex) =>
    decodeExchange(ex).flatMap((item) => {
      if (item.kind !== 'saml-response' || !item.facts.notOnOrAfter) return [];
      const draft = samlDraft(ex, item.facts.notOnOrAfter, item.facts.issuer);
      return draft ? [draft] : [];
    }),
  );
}
