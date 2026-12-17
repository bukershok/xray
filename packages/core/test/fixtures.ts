import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildRecording,
  type RawEvent,
  type RawSession,
  type RecordedExtension,
  type Recording,
} from '../src';

export const FIXTURES = [
  'saml-loop-staging',
  'saml-prod-working',
  'saml-bad-response',
  'cors-missing-header',
  'storage-demo',
  'expired-token',
  'token-in-url',
  'server-error',
  'sso-subdomain-working',
  'sso-subdomain-broken',
  'tls-secure-page',
  'tls-legacy-page',
] as const;

/**
 * Recorded from lab/privacy-lab.mjs, for the leak, passive security and privacy checks. Kept
 * apart from FIXTURES for now: the tech detector's test expects nothing in FIXTURES, and these
 * correctly show HSTS and Google Analytics.
 */
export const PRIVACY_FIXTURES = [
  'leak-demo',
  'passive-check-demo',
  'consent-late',
  'clean-shop',
] as const;

/** Recorded from the installed Chrome with one lab extension (lab/record-chrome-fixture.mjs). */
export const EXTENSION_FIXTURES = [
  'extension-leaky',
  'extension-quiet',
  'extension-wrapper',
  'extension-leaky-loop',
  // The next two have only the last line of each call stack, as in the everyday Xray browser.
  'extension-leaky-top',
  'extension-wrapper-top',
] as const;

export type FixtureName =
  | (typeof FIXTURES)[number]
  | (typeof PRIVACY_FIXTURES)[number]
  | (typeof EXTENSION_FIXTURES)[number];

/** Loads a raw CDP capture recorded from the login lab (see lab/server.mjs). */
export function loadFixture(name: FixtureName): Recording {
  const path = fileURLToPath(new URL(`./fixtures/${name}.cdp.json`, import.meta.url));
  const { events, sessions, extensions } = JSON.parse(readFileSync(path, 'utf8')) as {
    events: RawEvent[];
    sessions?: Record<string, RawSession>;
    extensions?: RecordedExtension[];
  };
  const first = events.find((e) => e.method === 'Network.requestWillBeSent');
  const url = (first?.params as { request?: { url?: string } } | undefined)?.request?.url ?? '';
  return buildRecording(
    { events, sessions },
    {
      id: name,
      name,
      startUrl: url,
      mode: 'normal',
      startedAt: events[0]?.t ?? 0,
      endedAt: events.at(-1)?.t ?? 0,
      browser: 'Chromium (fixture)',
      ...(extensions ? { extensions, browserKind: 'chrome', sessionKind: 'throwaway' } : {}),
    },
  );
}
