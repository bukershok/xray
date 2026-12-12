import { describe, expect, it } from 'vitest';
import { FIXTURES, loadFixture } from '../../test/fixtures';
import type { Recording } from '../model';
import { searchParamsOf } from '../sites';
import { reportFor } from './fake-session';
import { bodyParams, fragmentParams } from './params';
import { EDGE_SCENARIOS } from './edge-scenarios';
import { PASSKEY_SCENARIOS } from './passkey-scenarios';
import { SCENARIOS } from './scenarios';

/** Parameters whose values must never reach the report: it may only say they are present. */
const SECRET_NAMES = [
  'code',
  'state',
  'nonce',
  'code_challenge',
  'code_verifier',
  'RelayState',
  'login_hint',
  'id_token',
  'access_token',
  'refresh_token',
  'client_secret',
  'password',
  'SAMLRequest',
  'SAMLResponse',
  'username',
  'email',
];
/** Shorter values ("lab", "typo") also occur in ordinary words, so they prove nothing. */
const MIN_LENGTH = 6;
/** People named inside the SAML responses. */
const PEOPLE = ['dana@acme.test', 'planted-person@example.com', 'dana@example.com'];

function secretValues(recording: Recording): string[] {
  const values: string[] = [];
  for (const ex of recording.exchanges) {
    const sources = [
      searchParamsOf(ex.url),
      fragmentParams(ex.response?.headers['location']),
      bodyParams(ex),
    ];
    for (const params of sources) {
      for (const name of SECRET_NAMES) {
        const value = params?.get(name);
        if (value && value.length >= MIN_LENGTH) values.push(value);
      }
    }
  }
  return values;
}

const RECORDINGS: Array<[string, () => Recording]> = [
  ...FIXTURES.map((name): [string, () => Recording] => [name, () => loadFixture(name)]),
  ...Object.entries(SCENARIOS),
  ...Object.entries(EDGE_SCENARIOS),
  ...Object.entries(PASSKEY_SCENARIOS),
];

describe('sign-in report canary', () => {
  it.each(RECORDINGS)('%s: no secret value or person appears in the report', (_name, make) => {
    const recording = make();
    const text = JSON.stringify(reportFor(recording));
    const leaked = [...secretValues(recording), ...PEOPLE].filter((v) => text.includes(v));
    expect(leaked).toEqual([]);
  });

  it('the canary finds the planted secrets in the sessions it checks', () => {
    const planted = Object.values(SCENARIOS).flatMap((make) => secretValues(make()));
    expect(planted.filter((v) => v.includes('planted')).length).toBeGreaterThan(10);
  });
});
