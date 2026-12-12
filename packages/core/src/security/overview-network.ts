// Overview lines about connections and page headers.
import { sentInTheClear } from './connections';
import { SECURITY_HEADERS } from './headers';
import { isOldProtocol, isPostQuantum } from './tls-words';
import type { HostConnection, OverviewLine, PageHeaders, SecurityHeaderId } from './types';

/** Summary lines name at most this many missing headers. */
const MAX_HEADER_NAMES = 3;

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function countBy<T, K extends string>(
  items: T[],
  key: (item: T) => K | undefined,
): Array<[K, number]> {
  const counts = new Map<K, number>();
  for (const item of items) {
    const k = key(item);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function protocolText(withTls: HostConnection[], allEncrypted: number): string {
  const counts = countBy(withTls, (h) => h.tls?.protocol);
  const [first] = counts;
  if (counts.length === 1 && first) {
    if (allEncrypted === 1) return `The encrypted server used ${first[0]}.`;
    const all = first[1] === allEncrypted ? 'All ' : '';
    return `${all}${first[1]} servers used ${first[0]}.`;
  }
  return `${counts.map(([p, n]) => `${plural(n, 'server')} used ${p}`).join(', ')}.`;
}

function postQuantumText(withTls: HostConnection[]): string {
  const pq = withTls.filter((h) => isPostQuantum(h.tls?.keyExchangeGroup));
  if (!pq.length) return 'None agreed the key with post-quantum Diffie-Hellman.';
  const [group] = countBy(pq, (h) => h.tls?.keyExchangeGroup);
  const who = withTls.length === 1 ? 'It' : pq.length === withTls.length ? 'All' : `${pq.length}`;
  return `${who} agreed the key with post-quantum Diffie-Hellman (${group?.[0] ?? ''}).`;
}

function tlsSummary(hosts: HostConnection[]): OverviewLine | undefined {
  const encrypted = hosts.filter((h) => h.encrypted);
  const withTls = encrypted.filter((h) => h.tls);
  const part = 'connections';
  if (withTls.length) {
    const text = `${protocolText(withTls, encrypted.length)} ${postQuantumText(withTls)}`;
    return { tone: 'good', text, part };
  }
  if (encrypted.length) {
    const text =
      'This recording was made before Xray saved encryption details. Record the site again to see them.';
    return { tone: 'neutral', text, part };
  }
  if (!hosts.some(sentInTheClear) && hosts.length) {
    return { tone: 'neutral', text: 'All traffic stayed on this computer.', part };
  }
  return undefined;
}

function connectionProblems(hosts: HostConnection[]): OverviewLine[] {
  const lines: OverviewLine[] = [];
  const part = 'connections';
  const plain = hosts.filter(sentInTheClear);
  if (plain.length) {
    const text = `${plural(plain.length, 'server')} got data without encryption (plain HTTP). Anyone on the network could read it.`;
    lines.push({ tone: 'bad', text, part, exchangeId: plain[0]?.exchangeIds[0] });
  }
  const old = hosts.filter((h) => h.tls && isOldProtocol(h.tls.protocol));
  if (old.length) {
    const text = `${plural(old.length, 'server')} used an out-of-date TLS version.`;
    lines.push({ tone: 'bad', text, part, exchangeId: old[0]?.exchangeIds[0] });
  }
  const cert = hosts.filter((h) => h.certificate && h.notes.some((n) => n.tone === 'warn'));
  const expired = hosts.filter((h) => (h.certificate?.daysLeft ?? 0) < 0);
  if (expired.length) {
    const text = `${plural(expired.length, 'server')} had an expired certificate.`;
    lines.push({ tone: 'bad', text, part, exchangeId: expired[0]?.exchangeIds[0] });
  } else if (cert.length) {
    const text = `${plural(cert.length, 'server')} had a certificate warning.`;
    lines.push({ tone: 'warn', text, part, exchangeId: cert[0]?.exchangeIds[0] });
  }
  return lines;
}

/** Problems with the connections first, then how the rest were protected. */
export function connectionLines(hosts: HostConnection[]): OverviewLine[] {
  const summary = tlsSummary(hosts);
  return [...connectionProblems(hosts), ...(summary ? [summary] : [])];
}

function shortName(id: SecurityHeaderId): string {
  return SECURITY_HEADERS.find((h) => h.id === id)?.short ?? id;
}

/** Which security headers the site's own pages left out, the most often missed first. */
export function headerLines(pages: PageHeaders[]): OverviewLine[] {
  if (!pages.length) return [];
  const lacking = pages.filter((p) => p.missing.length);
  const part = 'headers';
  if (!lacking.length) {
    const text = `${pages.length === 1 ? 'The page' : `All ${pages.length} pages`} sent the security headers Xray checks.`;
    return [{ tone: 'good', text, part }];
  }
  const names = countBy(
    lacking.flatMap((p) => p.missing),
    (id) => id,
  )
    .slice(0, MAX_HEADER_NAMES)
    .map(([id]) => shortName(id));
  const who = lacking.length === 1 ? '1 page lacks' : `${lacking.length} pages lack`;
  const text = `${who} security headers, such as ${names.join(', ')}.`;
  return [{ tone: 'warn', text, part, exchangeId: lacking[0]?.exchangeId }];
}
