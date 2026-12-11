import type { Exchange, Recording } from '../model';
import { hostnameOf, hostOf, pathOf } from '../sites';
import { TECH_CATEGORY_ORDER } from './categories';
import { FINGERPRINTS } from './fingerprints';
import { matchSignal, type ExchangeView, type SignalMatch } from './match';
import type { Fingerprint, TechHit, TechReport } from './types';

/** Only addresses with a real host can show a technology; data: and about: cannot. */
const WEB_ADDRESS = /^(?:https?|wss?):\/\//i;

/** Names sort the same on every operating system. */
const SORT_LOCALE = 'en';

function viewOf(exchange: Exchange): ExchangeView | null {
  if (!WEB_ADDRESS.test(exchange.url)) return null;
  // The address helpers return the address itself when they cannot read it.
  const hostname = hostnameOf(exchange.url).toLowerCase();
  if (!hostname || hostname === exchange.url.toLowerCase()) return null;
  return {
    exchange,
    hostname,
    host: hostOf(exchange.url).toLowerCase(),
    path: pathOf(exchange.url),
    headers: exchange.response?.headers ?? {},
    cookiesSet: exchange.cookiesSet.map((c) => c.name),
    cookiesSent: exchange.cookiesSent.map((c) => c.name),
  };
}

interface FingerprintMatch {
  match: SignalMatch;
  certain: boolean;
}

/**
 * Evidence from the first certain signal (else the first likely one), and a version from any
 * signal, since a weaker signal such as a file name may be the only one that states it.
 */
function matchFingerprint(fp: Fingerprint, view: ExchangeView): FingerprintMatch | null {
  let best: FingerprintMatch | null = null;
  let version: string | undefined;
  for (const signal of fp.signals) {
    const match = matchSignal(signal, view);
    if (!match) continue;
    version ??= match.version;
    if (!best || (!best.certain && !signal.likely)) best = { match, certain: !signal.likely };
  }
  if (!best) return null;
  return version ? { ...best, match: { ...best.match, version } } : best;
}

function addMatch(
  hits: Map<string, TechHit>,
  fp: Fingerprint,
  view: ExchangeView,
  m: FingerprintMatch,
) {
  const existing = hits.get(fp.id);
  if (!existing) {
    hits.set(fp.id, {
      id: fp.id,
      name: fp.name,
      category: fp.category,
      what: fp.what,
      evidence: m.match.evidence,
      ...(m.match.version ? { version: m.match.version } : {}),
      exchangeIds: [view.exchange.id],
      hosts: [view.host],
      confidence: m.certain ? 'certain' : 'likely',
    });
    return;
  }
  if (!existing.exchangeIds.includes(view.exchange.id)) existing.exchangeIds.push(view.exchange.id);
  if (!existing.hosts.includes(view.host)) existing.hosts.push(view.host);
  if (!existing.version && m.match.version) existing.version = m.match.version;
  if (m.certain) existing.confidence = 'certain';
}

function byCategoryThenName(a: TechHit, b: TechHit): number {
  const order = TECH_CATEGORY_ORDER.indexOf(a.category) - TECH_CATEGORY_ORDER.indexOf(b.category);
  return order !== 0 ? order : a.name.localeCompare(b.name, SORT_LOCALE);
}

/** Lists the technologies the recorded site uses, each with the evidence that shows it. */
export function detectTech(recording: Recording): TechReport {
  const hits = new Map<string, TechHit>();
  for (const exchange of recording.exchanges) {
    const view = viewOf(exchange);
    if (!view) continue;
    for (const fp of FINGERPRINTS) {
      const m = matchFingerprint(fp, view);
      if (m) addMatch(hits, fp, view, m);
    }
  }
  return { items: [...hits.values()].sort(byCategoryThenName) };
}
