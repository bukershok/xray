// Overview lines about cookies, tokens and what the browser saved.
import { plural } from './overview-network';
import type { CookieRecord, OverviewLine, StoredItem, TokenRecord } from './types';

/** The overview names at most this many login cookies with weak protection. */
const MAX_WEAK_LOGIN_COOKIES = 2;

function missingFlags(c: CookieRecord): string[] {
  return [...(c.secure ? [] : ['Secure']), ...(c.httpOnly ? [] : ['HttpOnly'])];
}

function weakLoginLine(c: CookieRecord): OverviewLine {
  const sent = c.sentTo.length ? `was sent to ${plural(c.sentTo.length, 'host')}` : 'was not sent';
  return {
    tone: 'warn',
    text: `Login cookie ${c.name} ${sent}. It is missing ${missingFlags(c).join(' and ')}.`,
    part: 'cookies',
    exchangeId: c.setExchangeId ?? c.firstSentExchangeId,
  };
}

function loginLines(cookies: CookieRecord[]): OverviewLine[] {
  const login = cookies.filter((c) => c.login);
  const weak = login.filter((c) => missingFlags(c).length);
  const lines = weak.slice(0, MAX_WEAK_LOGIN_COOKIES).map(weakLoginLine);
  const rest = weak.length - lines.length;
  if (rest > 0) {
    const text = `${plural(rest, 'other login cookie')} also lack protection.`;
    lines.push({ tone: 'warn', text, part: 'cookies' });
  }
  const strong = login.filter((c) => !missingFlags(c).length);
  const [first] = strong;
  if (first && !weak.length) {
    const who =
      strong.length === 1
        ? `Login cookie ${first.name} is`
        : `All ${strong.length} login cookies are`;
    lines.push({ tone: 'good', text: `${who} HttpOnly and Secure.`, part: 'cookies' });
  }
  return lines;
}

/** Login cookies with weak protection, cookies the browser refused, else a plain count. */
export function cookieLines(cookies: CookieRecord[]): OverviewLine[] {
  if (!cookies.length) return [];
  const lines = loginLines(cookies);
  const refused = cookies.filter((c) => c.refused);
  if (refused.length) {
    const text = `The browser refused ${plural(refused.length, 'cookie')}.`;
    lines.push({ tone: 'warn', text, part: 'cookies', exchangeId: refused[0]?.setExchangeId });
  }
  if (!lines.length) {
    const text = `${plural(cookies.length, 'cookie')} in this session. None looked like a login cookie.`;
    lines.push({ tone: 'neutral', text, part: 'cookies' });
  }
  return lines;
}

/** Tokens in web addresses or in local storage, where they are easy to leak. */
export function tokenLines(tokens: TokenRecord[], storage: StoredItem[]): OverviewLine[] {
  const lines: OverviewLine[] = [];
  const inAddress = tokens.filter((t) => t.seen.some((s) => s.place === 'address'));
  if (inAddress.length) {
    const first = inAddress[0]?.seen.find((s) => s.place === 'address');
    const [was, it] = inAddress.length === 1 ? ['was', 'it'] : ['were', 'them'];
    const text = `${plural(inAddress.length, 'token')} ${was} sent in a web address. Browser history and server logs can keep ${it}.`;
    lines.push({ tone: 'bad', text, part: 'tokens', exchangeId: first?.exchangeId });
  }
  const saved = storage.filter((s) => s.holdsToken && s.area === 'local');
  if (saved.length) {
    const [was, it] = saved.length === 1 ? ['was', 'it'] : ['were', 'them'];
    const text = `${plural(saved.length, 'token')} ${was} saved in local storage. Any script on the page can read ${it} there.`;
    lines.push({ tone: 'warn', text, part: 'storage' });
  }
  if (!lines.length && tokens.length) {
    const text = `${plural(tokens.length, 'token')} seen. None was sent in a web address or saved in local storage.`;
    lines.push({ tone: 'good', text, part: 'tokens' });
  }
  return lines;
}
