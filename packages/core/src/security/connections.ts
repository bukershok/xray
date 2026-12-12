import type { Exchange, Recording, TlsDetails } from '../model';
import { hostOf, isLoopback } from '../sites';
import {
  cipherWords,
  isOldProtocol,
  isPostQuantum,
  keyExchangeWords,
  signatureWords,
} from './tls-words';
import { partyOf, partyRank } from '../sites';
import { CERT_WARN_DAYS, describeChain } from './certificates';
import type { HostConnection, SecurityNote } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

function isEncrypted(url: string): boolean {
  return /^(https|wss):/i.test(url);
}

function tlsNotes(tls: TlsDetails, daysLeft: number, selfSigned: boolean): SecurityNote[] {
  const notes: SecurityNote[] = [];
  if (isOldProtocol(tls.protocol)) {
    notes.push({ tone: 'bad', text: `${tls.protocol} is out of date. Use TLS 1.2 or 1.3.` });
  }
  if (isPostQuantum(tls.keyExchangeGroup)) {
    notes.push({
      tone: 'good',
      text: 'The key exchange is post-quantum hybrid, so recorded traffic stays safe even from future quantum computers.',
    });
  }
  if (selfSigned) {
    notes.push({
      tone: 'warn',
      text: 'The certificate signed itself, so no authority vouches for it. Fine for a test server only.',
    });
  }
  if (daysLeft < 0) notes.push({ tone: 'bad', text: 'The certificate had expired.' });
  else if (daysLeft < CERT_WARN_DAYS) {
    notes.push({ tone: 'warn', text: `The certificate ends in ${daysLeft} days.` });
  }
  if (tls.certificate.transparency === 'not-compliant') {
    notes.push({
      tone: 'warn',
      text: 'The certificate is not in the public Certificate Transparency logs.',
    });
  }
  if (tls.encryptedClientHello) {
    notes.push({
      tone: 'good',
      text: 'Encrypted Client Hello hid the site name from the network.',
    });
  }
  return notes;
}

function describeTls(entry: HostConnection, tls: TlsDetails, at: number): void {
  const cert = tls.certificate;
  const daysLeft = Math.floor((cert.validTo - at) / DAY_MS);
  const selfSigned = cert.subject === cert.issuer;
  entry.tls = tls;
  entry.keyExchangeText = keyExchangeWords(tls.keyExchangeGroup, tls.keyExchange);
  entry.cipherText = cipherWords(tls.cipher);
  entry.signatureText = signatureWords(tls.serverSignatureAlgorithm);
  entry.certificate = { ...cert, selfSigned, daysLeft };
  entry.notes.push(...tlsNotes(tls, daysLeft, selfSigned));
}

function newEntry(ex: Exchange, startUrl: string): HostConnection {
  const host = hostOf(ex.url);
  const encrypted = isEncrypted(ex.url);
  const notes: SecurityNote[] = [];
  if (!encrypted && !isLoopback(ex.url)) {
    notes.push({
      tone: 'bad',
      text: 'Plain HTTP: not encrypted. Anyone on the network could read or change this traffic.',
    });
  }
  return {
    host,
    party: partyOf(host, startUrl),
    encrypted,
    handshakes: [],
    connections: 0,
    requests: 0,
    exchangeIds: [],
    notes,
  };
}

/** Plain HTTP to another computer: anyone on the network could read it. */
export function sentInTheClear(h: HostConnection): boolean {
  return !h.encrypted && !isLoopback(`http://${h.host}`);
}

/** Adds the certificate chain to each encrypted host, or why there is none. */
function addChains(byHost: Map<string, HostConnection>, recording: Recording): void {
  const chains = new Map((recording.certificates ?? []).map((c) => [hostOf(c.origin), c.chain]));
  for (const entry of byHost.values()) {
    if (!entry.tls) continue;
    const chain = chains.get(entry.host);
    if (chain) entry.chain = describeChain(chain, recording.endedAt);
    else entry.chainMissing = recording.certificates ? 'not-given' : 'older-recording';
  }
}

/** Groups every request by host and tells how each connection was protected. The site's own hosts come first. */
export function listConnections(recording: Recording): HostConnection[] {
  const byHost = new Map<string, HostConnection>();
  const connectionIds = new Map<string, Set<string>>();
  for (const ex of recording.exchanges) {
    if (!/^(https?|wss?):/i.test(ex.url)) continue;
    const entry = byHost.get(hostOf(ex.url)) ?? newEntry(ex, recording.startUrl);
    byHost.set(entry.host, entry);
    entry.requests++;
    entry.exchangeIds.push(ex.id);
    const c = ex.connection;
    if (!c) continue;
    entry.ip ??= c.remoteIp;
    entry.port ??= c.remotePort;
    entry.httpVersion ??= c.httpVersion;
    if (c.id) connectionIds.set(entry.host, (connectionIds.get(entry.host) ?? new Set()).add(c.id));
    if (c.reused === false && entry.encrypted) {
      entry.handshakes.push({ exchangeId: ex.id, ms: c.tlsMs });
    }
    if (c.tls && !entry.tls) describeTls(entry, c.tls, ex.startedAt);
  }
  for (const entry of byHost.values()) entry.connections = connectionIds.get(entry.host)?.size ?? 0;
  addChains(byHost, recording);
  return [...byHost.values()].sort((a, b) => partyRank(a.party) - partyRank(b.party));
}
