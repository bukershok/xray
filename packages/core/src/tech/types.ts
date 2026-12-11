export type TechCategory =
  | 'server'
  | 'cdn'
  | 'hosting'
  | 'framework'
  | 'library'
  | 'analytics'
  | 'monitoring'
  | 'security'
  | 'payments'
  | 'support'
  | 'fonts'
  | 'ads'
  | 'other';

export type TechConfidence = 'certain' | 'likely';

export interface TechHit {
  /** Stable, e.g. 'cloudflare'. */
  id: string;
  /** e.g. 'Cloudflare'. */
  name: string;
  category: TechCategory;
  /** What it does, in a few plain words, e.g. 'Content delivery network and firewall'. */
  what: string;
  /** The first piece of evidence, e.g. 'Header cf-ray on www.example.com'. Never a value. */
  evidence: string;
  /** Only when a header or address states it. */
  version?: string;
  /** Every exchange that showed it. */
  exchangeIds: string[];
  /** Hosts where it was seen. */
  hosts: string[];
  confidence: TechConfidence;
}

/** Sorted by category order, then name. */
export interface TechReport {
  items: TechHit[];
}

/** A signal marked likely can also come from something else; the rest are certain. */
interface SignalBase {
  likely?: boolean;
}

/** A response header is present; when `value` is given it must match too (group 1 = version). */
export interface HeaderSignal extends SignalBase {
  kind: 'header';
  name: string;
  value?: RegExp;
}

/** Any response header whose name starts with `prefix`, e.g. x-akamai-. */
export interface HeaderPrefixSignal extends SignalBase {
  kind: 'headerPrefix';
  prefix: string;
}

/** A cookie set or sent whose name matches. `label` is shown instead of the real name. */
export interface CookieSignal extends SignalBase {
  kind: 'cookie';
  test: RegExp;
  label: string;
}

/** All these cookie names appear together on one exchange, set or sent. */
export interface CookieGroupSignal extends SignalBase {
  kind: 'cookieGroup';
  names: readonly string[];
}

/** The request host is `suffix` or ends with `.suffix`. */
export interface HostSignal extends SignalBase {
  kind: 'host';
  suffix: string;
}

/** The request host matches a pattern, for names with a region in the middle. */
export interface HostPatternSignal extends SignalBase {
  kind: 'hostPattern';
  test: RegExp;
}

/** The address path matches (group 1 = version), optionally only on a host or for some file types. */
export interface PathSignal extends SignalBase {
  kind: 'path';
  test: RegExp;
  host?: string;
  types?: readonly string[];
}

export type Signal =
  | HeaderSignal
  | HeaderPrefixSignal
  | CookieSignal
  | CookieGroupSignal
  | HostSignal
  | HostPatternSignal
  | PathSignal;

/** One technology and the signals that show it. Any one signal is enough. */
export interface Fingerprint {
  id: string;
  name: string;
  category: TechCategory;
  what: string;
  signals: readonly Signal[];
}
