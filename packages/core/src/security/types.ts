import type { Certificate, TlsDetails } from '../model';

export type NoteTone = 'good' | 'warn' | 'bad' | 'neutral';
export interface SecurityNote {
  tone: NoteTone;
  text: string;
}

/** Every connection the browser made to one host, and how it was protected. */
export interface HostConnection {
  host: string;
  /** False for plain http:// and ws:// traffic: anyone on the network could read it. */
  encrypted: boolean;
  ip?: string;
  port?: number;
  httpVersion?: string;
  tls?: TlsDetails;
  keyExchangeText?: string;
  cipherText?: string;
  signatureText?: string;
  certificate?: Certificate & { selfSigned: boolean; daysLeft: number };
  /** Requests that opened a new connection with a full handshake, and how long it took. */
  handshakes: Array<{ exchangeId: string; ms?: number }>;
  /** Network connections the browser opened to this host. */
  connections: number;
  requests: number;
  exchangeIds: string[];
  notes: SecurityNote[];
}

/** One cookie in the browser's jar: where it came from and where it went. */
export interface CookieRecord {
  name: string;
  domain: string;
  path: string;
  /** Host whose answer set it; undefined when a script on the page made it. */
  setByHost?: string;
  setExchangeId?: string;
  /** First request that sent it, for cookies made by scripts. */
  firstSentExchangeId?: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: string;
  lifetime: string;
  /** Why the browser refused to store it, in plain words. */
  refused?: string;
  sentCount: number;
  keptBackCount: number;
  /** The hosts it was sent to. */
  sentTo: string[];
  login: boolean;
}

export type TokenPlace = 'address' | 'header' | 'body' | 'storage' | 'cookie';

/** One token (the same value), and every place it was seen. */
export interface TokenRecord {
  /** A short tag made from a hash, so the same token can be followed without showing it. */
  tag: string;
  kind: 'jwt' | 'opaque';
  /** For a JWT: who made it, for whom, and when it ends. */
  issuer?: string;
  audience?: string;
  expiresAt?: number;
  seen: Array<{ place: TokenPlace; name: string; where: string; exchangeId?: string; at: number }>;
}

/** What the browser kept for a site during the recording, outside cookies. */
export interface StoredItem {
  area: 'local' | 'session';
  origin: string;
  key: string;
  holdsToken: boolean;
  at: number;
}

export interface SecurityReport {
  hosts: HostConnection[];
  cookies: CookieRecord[];
  tokens: TokenRecord[];
  storage: StoredItem[];
}
