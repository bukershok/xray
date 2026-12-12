import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildRecording, type RawEvent, type Recording } from '../src';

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

export type FixtureName = (typeof FIXTURES)[number] | (typeof PRIVACY_FIXTURES)[number];

/** Loads a raw CDP capture recorded from the login lab (see lab/server.mjs). */
export function loadFixture(name: FixtureName): Recording {
  const path = fileURLToPath(new URL(`./fixtures/${name}.cdp.json`, import.meta.url));
  const { events } = JSON.parse(readFileSync(path, 'utf8')) as { events: RawEvent[] };
  const first = events.find((e) => e.method === 'Network.requestWillBeSent');
  const url = (first?.params as { request?: { url?: string } } | undefined)?.request?.url ?? '';
  return buildRecording(
    { events },
    {
      id: name,
      name,
      startUrl: url,
      mode: 'normal',
      startedAt: events[0]?.t ?? 0,
      endedAt: events.at(-1)?.t ?? 0,
      browser: 'Chromium (fixture)',
    },
  );
}
