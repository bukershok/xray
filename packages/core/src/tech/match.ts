import type { Exchange } from '../model';
import type {
  CookieGroupSignal,
  CookieSignal,
  HeaderPrefixSignal,
  HeaderSignal,
  HostPatternSignal,
  HostSignal,
  PathSignal,
  Signal,
} from './types';

/** One exchange, read once, in the shape the signal checks need. */
export interface ExchangeView {
  exchange: Exchange;
  /** Host name without port, lower case, for matching. */
  hostname: string;
  /** Host with port, as the story shows it, for evidence and the hosts list. */
  host: string;
  path: string;
  headers: Record<string, string>;
  cookiesSet: readonly string[];
  cookiesSent: readonly string[];
}

export interface SignalMatch {
  /** Plain words; names only, never a value. */
  evidence: string;
  version?: string;
}

type Matcher<S extends Signal> = (signal: S, view: ExchangeView) => SignalMatch | null;

/** The request host is the suffix itself or ends with it on a dot boundary. */
export function hostEndsWith(hostname: string, suffix: string): boolean {
  return hostname === suffix || hostname.endsWith(`.${suffix}`);
}

const withVersion = (evidence: string, found: RegExpExecArray | null): SignalMatch =>
  found?.[1] ? { evidence, version: found[1] } : { evidence };

const matchHeader: Matcher<HeaderSignal> = (signal, view) => {
  const value = view.headers[signal.name];
  if (value === undefined) return null;
  const evidence = `Header ${signal.name} on ${view.host}`;
  if (!signal.value) return { evidence };
  const found = signal.value.exec(value.trim());
  return found ? withVersion(evidence, found) : null;
};

const matchHeaderPrefix: Matcher<HeaderPrefixSignal> = (signal, view) => {
  const name = Object.keys(view.headers).find((key) => key.startsWith(signal.prefix));
  return name ? { evidence: `Header ${name} on ${view.host}` } : null;
};

const matchCookie: Matcher<CookieSignal> = (signal, view) => {
  if (view.cookiesSet.some((name) => signal.test.test(name))) {
    return { evidence: `Cookie ${signal.label} set by ${view.host}` };
  }
  if (view.cookiesSent.some((name) => signal.test.test(name))) {
    return { evidence: `Cookie ${signal.label} sent to ${view.host}` };
  }
  return null;
};

const matchCookieGroup: Matcher<CookieGroupSignal> = (signal, view) => {
  const names = new Set([...view.cookiesSet, ...view.cookiesSent]);
  if (!signal.names.every((name) => names.has(name))) return null;
  return { evidence: `Cookies ${signal.names.join(' and ')} together on ${view.host}` };
};

const matchHost: Matcher<HostSignal> = (signal, view) =>
  hostEndsWith(view.hostname, signal.suffix) ? { evidence: `Request to ${view.host}` } : null;

const matchHostPattern: Matcher<HostPatternSignal> = (signal, view) =>
  signal.test.test(view.hostname) ? { evidence: `Request to ${view.host}` } : null;

const FILE_WORD: Record<string, string> = { Script: 'Script', Stylesheet: 'Style sheet' };

// Shows only the part the pattern matched (a library name, folder or version), never the rest of
// the path, which may hold an id or a token.
const matchPath: Matcher<PathSignal> = (signal, view) => {
  const { resourceType } = view.exchange;
  if (signal.types && !signal.types.includes(resourceType)) return null;
  if (signal.host && !hostEndsWith(view.hostname, signal.host)) return null;
  const found = signal.test.exec(view.path);
  if (!found) return null;
  const word = FILE_WORD[resourceType] ?? 'Address';
  return withVersion(`${word} ${found[0]} on ${view.host}`, found);
};

const MATCHERS: { [K in Signal['kind']]: Matcher<Extract<Signal, { kind: K }>> } = {
  header: matchHeader,
  headerPrefix: matchHeaderPrefix,
  cookie: matchCookie,
  cookieGroup: matchCookieGroup,
  host: matchHost,
  hostPattern: matchHostPattern,
  path: matchPath,
};

export function matchSignal(signal: Signal, view: ExchangeView): SignalMatch | null {
  const matcher = MATCHERS[signal.kind] as Matcher<Signal>;
  return matcher(signal, view);
}
