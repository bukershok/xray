import type { Certificate, Recording, TlsDetails } from '../model';
import type { Party } from '../sites';

export type { Party } from '../sites';

export type NoteTone = 'good' | 'warn' | 'bad' | 'neutral';
export interface SecurityNote {
  tone: NoteTone;
  text: string;
}

/** One certificate of a recorded chain, as the model keeps it. */
export type ChainCertificate = NonNullable<Recording['certificates']>[number]['chain'][number];

/** server: the site's own certificate. root: an authority that signed itself. */
export type ChainRole = 'server' | 'intermediate' | 'root';

/** One certificate of a chain, with plain notes about it. */
export interface ChainLink extends ChainCertificate {
  role: ChainRole;
  /** Whole days from the end of the recording to its end date. Negative once it has expired. */
  daysLeft: number;
  /** The key in words, e.g. "EC P-256" or "RSA 2048-bit". */
  keyText: string;
  notes: SecurityNote[];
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
  /** The full chain the server sent, its own certificate first. */
  chain?: ChainLink[];
  /** Why there is no chain for an encrypted host: an older recording, or the browser gave none. */
  chainMissing?: 'older-recording' | 'not-given';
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

/** access: sent to APIs. id: tells the app who signed in. refresh: gets new access tokens. */
export type TokenUse = 'access' | 'id' | 'refresh';

/** One token (the same value), and every place it was seen. */
export interface TokenRecord {
  /** A short tag made from a hash, so the same token can be followed without showing it. */
  tag: string;
  kind: 'jwt' | 'opaque';
  /** For a JWT: who made it, for whom, and when it ends. */
  issuer?: string;
  audience?: string;
  expiresAt?: number;
  /** For a JWT: when it was made (iat) and when it starts to count (nbf), in milliseconds. */
  issuedAt?: number;
  notBefore?: number;
  /** What the token is for, from its claims and the names it was seen under. */
  use?: TokenUse;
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
export type SecurityPart = 'connections' | 'headers' | 'cookies' | 'tokens' | 'storage' | 'clock';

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
  /** When each login cookie and token was made and when it ends. */
  clock: SessionClock;
}

export type ClockKind =
  'login-cookie' | 'access-token' | 'id-token' | 'refresh-token' | 'token' | 'saml-assertion';

/**
 * Where an item stands when the recording ended. removed: the server deleted the cookie.
 * browser-session: a cookie with no end date. no-end: nothing tells when it ends.
 */
export type ClockStatus = 'expired' | 'removed' | 'soon' | 'valid' | 'browser-session' | 'no-end';

/** One cookie or token on the session clock. Names only, never values. */
export interface ClockItem {
  name: string;
  kind: ClockKind;
  /** Where it lives, in words. */
  where: string;
  createdAt: number;
  /** 'claim' when the time comes from the token's own iat claim, not from the recording. */
  createdFrom: 'recording' | 'claim';
  expiresAt?: number;
  /** In seconds; null for a cookie that ends with the browser; undefined when not known. */
  lifetimeSeconds?: number | null;
  /** In plain words, e.g. "8 hours". */
  lifetime: string;
  status: ClockStatus;
  statusText: string;
  /** The step that made it. */
  exchangeId?: string;
  /** The step that removed it, or the first step after it ran out. */
  endExchangeId?: string;
  /** Where its bar starts and ends on the timeline, from 0 to 1. */
  from: number;
  to: number;
  /** The bar goes past the right edge: it lasts longer than the timeline shows. */
  clipped: boolean;
}

export interface ClockTick {
  /** From 0 to 1. */
  at: number;
  label: string;
}

/** A timeline of the session's cookies and tokens, to explain a sign-out. */
export interface SessionClock {
  startedAt: number;
  endedAt: number;
  /** Where the end of the recording sits on the timeline, from 0 to 1. */
  now: number;
  ticks: ClockTick[];
  /** How the timeline's time scale works, in one line. */
  scaleText: string;
  items: ClockItem[];
  /** What the times mean together, e.g. "the app likely refreshes the token in the background". */
  meaning: string[];
}
