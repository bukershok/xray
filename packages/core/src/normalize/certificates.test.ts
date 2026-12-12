import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { maskRecording } from '../masking';
import type { RawEvent } from '../model';
import { fromShareFile, toShareFile } from '../share';
import { securityReport } from '../security';
import { buildCertificates, CERTIFICATE_CHAIN_EVENT, MAX_CHAIN_CERTIFICATES } from './certificates';

/** The base64 DER the browser gave for the HTTPS lab, from the recorded fixture. */
function labChainEvent(): RawEvent {
  const path = fileURLToPath(
    new URL('../../test/fixtures/tls-secure-page.cdp.json', import.meta.url),
  );
  const { events } = JSON.parse(readFileSync(path, 'utf8')) as { events: RawEvent[] };
  return events.find((e) => e.method === CERTIFICATE_CHAIN_EVENT)!;
}

describe('certificate chain', () => {
  it('reads the chain the browser gave into a short summary, without the certificate', () => {
    const [entry, ...rest] = loadFixture('tls-secure-page').certificates ?? [];
    expect(rest).toEqual([]);
    expect(entry?.origin).toBe('https://secure.acme.test:4443');
    expect(entry?.chain).toHaveLength(1);
    expect(entry?.chain[0]).toMatchObject({
      subjectName: 'secure.acme.test',
      subjectOrg: 'Xray Lab',
      issuerName: 'secure.acme.test',
      keyType: 'ec',
      keyCurve: 'prime256v1',
      selfSigned: true,
    });
    expect(entry?.chain[0]?.sha256).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    const der = (labChainEvent().params as { chain: string[] }).chain[0]!;
    expect(JSON.stringify(entry)).not.toContain(der.slice(0, 40));
  });

  it('shows the chain on the host, top-down, with plain notes', () => {
    const host = securityReport(loadFixture('tls-secure-page')).hosts[0];
    const [server] = host?.chain ?? [];
    expect(server).toMatchObject({ role: 'server', keyText: 'EC P-256' });
    expect(server?.notes[0]?.text).toMatch(/^Self-signed: /);
    expect(server?.daysLeft).toBeGreaterThan(0);
  });

  it('says why a chain is missing: an older recording, or none given', () => {
    const recording = loadFixture('tls-secure-page');
    const older = securityReport({ ...recording, certificates: undefined }).hosts[0];
    expect(older?.chain).toBeUndefined();
    expect(older?.chainMissing).toBe('older-recording');
    expect(securityReport({ ...recording, certificates: [] }).hosts[0]?.chainMissing).toBe(
      'not-given',
    );
  });

  it('keeps the chain in a shared file: certificates are public', () => {
    const recording = loadFixture('tls-secure-page');
    const shared = fromShareFile(toShareFile(recording).text).recording;
    expect(shared.certificates).toEqual(recording.certificates);
    const masked = maskRecording(recording).recording;
    expect(securityReport(masked).hosts[0]?.chain).toHaveLength(1);
  });

  it('drops damaged data, repeated origins and chains past the limit', () => {
    const good = labChainEvent();
    const origin = 'https://other.test';
    const long = Array.from({ length: MAX_CHAIN_CERTIFICATES + 3 }, () => 'bm90IGEgY2VydA==');
    const events: RawEvent[] = [
      good,
      { ...good, params: { origin: (good.params as { origin: string }).origin, chain: [] } },
      { t: 1, method: CERTIFICATE_CHAIN_EVENT, params: { origin, chain: long } },
      { t: 2, method: CERTIFICATE_CHAIN_EVENT, params: { origin: 42 } },
    ];
    const chains = buildCertificates(events);
    expect(chains.map((c) => c.origin)).toEqual([(good.params as { origin: string }).origin]);
  });
});
