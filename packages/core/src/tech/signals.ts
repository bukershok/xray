import type {
  CookieGroupSignal,
  CookieSignal,
  HeaderPrefixSignal,
  HeaderSignal,
  HostPatternSignal,
  HostSignal,
  PathSignal,
} from './types';

// Short builders so each fingerprint stays a few lines of data.

interface Opts {
  likely?: boolean;
}

/** Resource types of code files, where library names in the address mean something. */
export const CODE_FILES: readonly string[] = ['Script', 'Stylesheet'];

/** A semantic version in an address, e.g. 3.7.1. */
export const VERSION = String.raw`(\d+\.\d+(?:\.\d+)?)`;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const header = (name: string, value?: RegExp, opts: Opts = {}): HeaderSignal => ({
  kind: 'header',
  name,
  ...(value ? { value } : {}),
  ...opts,
});

export const headerPrefix = (prefix: string, opts: Opts = {}): HeaderPrefixSignal => ({
  kind: 'headerPrefix',
  prefix,
  ...opts,
});

export const cookie = (name: string, opts: Opts = {}): CookieSignal => ({
  kind: 'cookie',
  test: new RegExp(`^${escape(name)}$`),
  label: name,
  ...opts,
});

/** Shown as `prefix…`, since the rest of the name may hold a site hash or project key. */
export const cookiePrefix = (prefix: string, opts: Opts = {}): CookieSignal => ({
  kind: 'cookie',
  test: new RegExp(`^${escape(prefix)}`),
  label: `${prefix}…`,
  ...opts,
});

export const cookieMatch = (test: RegExp, label: string, opts: Opts = {}): CookieSignal => ({
  kind: 'cookie',
  test,
  label,
  ...opts,
});

export const cookieGroup = (names: readonly string[], opts: Opts = {}): CookieGroupSignal => ({
  kind: 'cookieGroup',
  names,
  ...opts,
});

export const host = (suffix: string, opts: Opts = {}): HostSignal => ({
  kind: 'host',
  suffix,
  ...opts,
});

export const hostPattern = (test: RegExp, opts: Opts = {}): HostPatternSignal => ({
  kind: 'hostPattern',
  test,
  ...opts,
});

export const path = (
  test: RegExp,
  opts: Opts & { host?: string; types?: readonly string[] } = {},
): PathSignal => ({ kind: 'path', test, ...opts });

/** A library file: `name.js`, `name.min.js`, `name-1.2.3.min.js` or `.css`, from a script or style. */
export const libraryFile = (name: string, ext = 'js'): PathSignal =>
  path(new RegExp(`/${escape(name)}(?:[-.]${VERSION})?(?:\\.slim)?(?:\\.min)?\\.${ext}$`, 'i'), {
    types: CODE_FILES,
    likely: true,
  });

/** A library on a public CDN: `/name@1.2.3/` (npm style) or `/name/1.2.3/` (cdnjs style). */
export const libraryPackage = (name: string): PathSignal =>
  path(new RegExp(`/${escape(name)}[@/]${VERSION}(?:/|$)`, 'i'), { types: CODE_FILES });
