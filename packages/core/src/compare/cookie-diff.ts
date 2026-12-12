import type { CookieRecord } from '../security';
import { cookieKey, cookieSends, sendState, type CookieSends } from './cookie-sends';
import type { InsightEmit, InsightSides } from './insight-sides';
import { NOT_SEEN, yesNo } from './words';

type Pair = [CookieRecord | undefined, CookieRecord | undefined];
type Both = [CookieRecord, CookieRecord];

/** Pairs cookies by name, preferring the partner domain, so staging and production line up. */
function pairCookies(a: CookieRecord[], b: CookieRecord[], sides: InsightSides): Pair[] {
  const left = [...b];
  const take = (match: (c: CookieRecord) => boolean) => {
    const i = left.findIndex(match);
    return i < 0 ? undefined : left.splice(i, 1)[0];
  };
  const pairs: Pair[] = a.map((ca) => [
    ca,
    take((cb) => cb.name === ca.name && sides.mapHostname(cb.domain) === ca.domain),
  ]);
  for (const pair of pairs) pair[1] ??= take((cb) => cb.name === pair[0]!.name);
  return [...pairs, ...left.map((cb): Pair => [undefined, cb])];
}

const linkOf = (c: CookieRecord | undefined) => c?.setExchangeId ?? c?.firstSentExchangeId;

function diffPresence(
  ca: CookieRecord | undefined,
  cb: CookieRecord | undefined,
  emit: InsightEmit,
) {
  const c = (ca ?? cb)!;
  // Other cookies come and go between runs; a login cookie that one run never got matters.
  if (!c.login) return;
  const state = (x?: CookieRecord) =>
    x ? (x.refused ? 'refused by the browser' : 'set') : NOT_SEEN;
  emit({
    group: 'cookies',
    kind: 'cookie-missing',
    weight: 3,
    label: `Login cookie ${c.name}`,
    a: state(ca),
    b: state(cb),
    note: 'This cookie likely keeps you signed in. The run without it likely lost the sign-in.',
    aExchangeId: linkOf(ca),
    bExchangeId: linkOf(cb),
  });
}

/** Settings that decide whether the browser stores and sends a cookie, so they can break a login. */
const DECIDES_SENDING = new Set(['Secure', 'SameSite', 'Domain', 'Path']);

function attributes(c: CookieRecord, domain: string, lifetime: boolean): Array<[string, string]> {
  const list: Array<[string, string]> = [
    ['Secure', yesNo(c.secure)],
    ['HttpOnly', yesNo(c.httpOnly)],
    ['SameSite', c.sameSite],
    ['Domain', domain],
    ['Path', c.path],
  ];
  return lifetime ? [...list, ['Lifetime', c.lifetime]] : list;
}

function diffAttributes([ca, cb]: Both, sides: InsightSides, emit: InsightEmit): void {
  // A cookie made by a script has no known lifetime, so lifetimes are compared only when both were set by an answer.
  const lifetime = !!ca.setExchangeId && !!cb.setExchangeId;
  const listA = attributes(ca, ca.domain, lifetime);
  const listB = attributes(cb, sides.mapHostname(cb.domain), lifetime);
  listA.forEach(([attr, va], i) => {
    const vb = listB[i]![1];
    if (va === vb) return;
    const decides = DECIDES_SENDING.has(attr);
    emit({
      group: 'cookies',
      kind: 'cookie-attribute',
      // A different lifetime or HttpOnly rarely breaks a login within one run.
      weight: ca.login && decides ? 3 : 1,
      label: `Cookie ${ca.name}: ${attr}`,
      a: va,
      // Show the second run's own domain, not its partner's.
      b: attr === 'Domain' ? cb.domain : vb,
      note: decides
        ? 'This setting decides when the browser stores the cookie and sends it back.'
        : 'This setting rarely stops a login, but it shows the cookie is set up differently.',
      aExchangeId: linkOf(ca),
      bExchangeId: linkOf(cb),
    });
  });
}

function diffStored([ca, cb]: Both, emit: InsightEmit): void {
  const stored = (c: CookieRecord) => (c.refused ? `refused: ${c.refused}` : 'stored');
  if (stored(ca) === stored(cb)) return;
  emit({
    group: 'cookies',
    kind: 'cookie-refused',
    weight: ca.login ? 3 : 2,
    label: `Cookie ${ca.name} stored`,
    a: stored(ca),
    b: stored(cb),
    note: 'The browser refused to store this cookie in one run, so it could not send it back later.',
    aExchangeId: ca.setExchangeId,
    bExchangeId: cb.setExchangeId,
  });
}

interface SendMaps {
  a: Map<string, CookieSends>;
  b: Map<string, CookieSends>;
}

function diffSent([ca, cb]: Both, sends: SendMaps, emit: InsightEmit): void {
  const sa = sends.a.get(cookieKey(ca));
  const sb = sends.b.get(cookieKey(cb));
  if (!sa?.keptBack && !sb?.keptBack) return;
  if (sendState(sa) === sendState(sb)) return;
  emit({
    group: 'cookies',
    kind: 'cookie-withheld',
    weight: 3,
    label: `Cookie ${ca.name} sent`,
    a: sendState(sa),
    b: sendState(sb),
    note: 'The browser kept this cookie back in one run, so the server likely did not know who you were.',
    aExchangeId: sa?.keptBack?.exchangeId ?? sa?.sentExchangeId,
    bExchangeId: sb?.keptBack?.exchangeId ?? sb?.sentExchangeId,
  });
}

/** Cookies by name and settings. Only names, settings and counts: never a cookie value. */
export function diffCookies(sides: InsightSides, emit: InsightEmit): void {
  const sends = { a: cookieSends(sides.recA), b: cookieSends(sides.recB) };
  for (const [ca, cb] of pairCookies(sides.a.security.cookies, sides.b.security.cookies, sides)) {
    if (!ca || !cb) {
      diffPresence(ca, cb, emit);
      continue;
    }
    diffStored([ca, cb], emit);
    diffAttributes([ca, cb], sides, emit);
    diffSent([ca, cb], sends, emit);
  }
}
