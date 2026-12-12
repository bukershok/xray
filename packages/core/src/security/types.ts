import type { Certificate, TlsDetails } from '../model';
import type { Party } from '../sites';

export type { Party } from '../sites';

export type NoteTone = 'good' | 'warn' | 'bad' | 'neutral';
export interface SecurityNote {
  tone: NoteTone;
  text: string;
}

/** Every connection the browser made to one host, and how it was protected. */
export interface HostConnection {
  host: string;
  party: Party;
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
  /** By the cookie's domain. */
  party: Party;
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
  /** 'first' when any place it was seen belongs to the site the recording started on. */
  party: Party;
  seen: Array<{ place: TokenPlace; name: string; where: string; exchangeId?: string; at: number }>;
}

/** What the browser kept for a site during the recording, outside cookies. */
export interface StoredItem {
  area: 'local' | 'session';
  origin: string;
  key: string;
  holdsToken: boolean;
  at: number;
  /** By the origin that saved it. */
  party: Party;
}

/** The security headers Xray checks on each page. */
export type SecurityHeaderId =
  'hsts' | 'csp' | 'frame' | 'nosniff' | 'referrer' | 'permissions' | 'coop';

/** 'not-needed' is HSTS on a plain HTTP page: browsers ignore it there. */
export type HeaderState = 'present' | 'missing' | 'not-needed';

export interface HeaderCheck {
  id: SecurityHeaderId;
  state: HeaderState;
  /** Only for CSP and HSTS, cut short. Server settings, not secrets. */
  value?: string;
}

/** One page of the site's own that the browser loaded, and the security headers it sent. */
export interface PageHeaders {
  exchangeId: string;
  /** Host and path only: the query can hold tokens. */
  page: string;
  encrypted: boolean;
  checks: HeaderCheck[];
  missing: SecurityHeaderId[];
}

/** The parts of the security report, as the window shows them. */
export type SecurityPart = 'connections' | 'headers' | 'cookies' | 'tokens' | 'storage';

/** One short line of the overview: a problem or a plain fact, and where to read more. */
export interface OverviewLine {
  tone: NoteTone;
  text: string;
  part: SecurityPart;
  exchangeId?: string;
}

export interface SecurityReport {
  /** Problems first. */
  overview: OverviewLine[];
  /** The site's own hosts first. */
  hosts: HostConnection[];
  /** The site's own first, login cookies on top. */
  cookies: CookieRecord[];
  tokens: TokenRecord[];
  storage: StoredItem[];
  headers: PageHeaders[];
}
