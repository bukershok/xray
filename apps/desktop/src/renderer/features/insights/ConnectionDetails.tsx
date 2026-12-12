import type { HostConnection } from '@xray/core';
import { plural } from '../../format';
import { CertificateChain } from './CertificateChain';
import { Facts, Notes, StepLinks, type Links } from './parts';

function certificateRows(c: NonNullable<HostConnection['certificate']>): Array<[string, string]> {
  return [
    ['Issued to', c.subject],
    ['Issued by', c.selfSigned ? `${c.issuer} (itself)` : c.issuer],
    [
      'Valid',
      `${new Date(c.validFrom).toLocaleDateString()} to ${new Date(c.validTo).toLocaleDateString()}`,
    ],
    [
      'Covers',
      c.sanList.length
        ? c.sanList.slice(0, 6).join(', ') +
          (c.sanList.length > 6 ? ` and ${c.sanList.length - 6} more` : '')
        : 'not listed',
    ],
    [
      'Public log',
      c.transparency === 'compliant'
        ? `Yes, ${plural(c.signedTimestamps, 'proof')}`
        : c.transparency === 'not-compliant'
          ? 'No'
          : 'Not checked',
    ],
  ];
}

function handshakeText(h: HostConnection): string {
  const first = h.handshakes[0];
  if (!first) return 'Not seen. The connection was opened before the recording or reused.';
  const ms = first.ms === undefined ? '' : ` It took ${first.ms} ms.`;
  return `${plural(h.handshakes.length, 'handshake')} on ${plural(h.connections, 'connection')}.${ms}`;
}

function factRows(h: HostConnection): Array<[string, string]> {
  const rows: Array<[string, string]> = [
    ['Requests', `${h.requests}${h.httpVersion ? ` over ${h.httpVersion}` : ''}`],
  ];
  if (h.ip) rows.push(['Address', `${h.ip}${h.port ? `:${h.port}` : ''}`]);
  if (!h.tls) return rows;
  rows.push(
    [
      'Key agreement',
      `${h.tls.keyExchangeGroup ?? h.tls.keyExchange} · ${h.keyExchangeText ?? ''}`,
    ],
    ['Encryption', `${h.tls.cipher} · ${h.cipherText ?? ''}`],
  );
  if (h.signatureText) rows.push(['Server proof', h.signatureText]);
  rows.push(['Handshake', handshakeText(h)]);
  return rows;
}

/** One host in full: how the keys were agreed, its certificate, and what to look at. */
export function ConnectionDetails({ host: h, links }: { host: HostConnection; links: Links }) {
  return (
    <div className="ins-expand-body">
      <Facts rows={factRows(h)} />
      {h.certificate && (
        <details className="ins-details">
          <summary>Certificate</summary>
          <Facts rows={certificateRows(h.certificate)} />
        </details>
      )}
      {h.tls && (
        <details className="ins-details">
          <summary>
            Certificate chain{h.chain ? ` (${plural(h.chain.length, 'certificate')})` : ''}
          </summary>
          <CertificateChain host={h} />
        </details>
      )}
      <Notes notes={h.notes} />
      <StepLinks
        ids={
          h.handshakes.length ? h.handshakes.map((x) => x.exchangeId) : h.exchangeIds.slice(0, 1)
        }
        links={links}
        max={2}
      />
    </div>
  );
}
