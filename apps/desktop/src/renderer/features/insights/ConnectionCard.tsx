import type { HostConnection } from '@xray/core';
import { Icon } from '../../components/Icon';
import { plural } from '../../format';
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

/** One host: whether its traffic was encrypted, how the keys were agreed, and its certificate. */
export function ConnectionCard({ host: h, links }: { host: HostConnection; links: Links }) {
  return (
    <article className={h.encrypted ? 'ins-card' : 'ins-card ins-card-plain'}>
      <header className="ins-card-head">
        <Icon name={h.encrypted ? 'lock' : 'alert'} size={16} />
        <h3 className="ins-card-title mono">{h.host}</h3>
        <span className={h.encrypted ? 'chip chip-good' : 'chip'}>
          {h.encrypted ? (h.tls?.protocol ?? 'Encrypted') : 'Not encrypted'}
        </span>
        <span className="ins-card-meta">
          {plural(h.requests, 'request')}
          {h.ip && ` · ${h.ip}${h.port ? `:${h.port}` : ''}`}
          {h.httpVersion && ` · ${h.httpVersion}`}
        </span>
      </header>
      {h.tls && (
        <Facts
          rows={[
            [
              'Key agreement',
              `${h.tls.keyExchangeGroup ?? h.tls.keyExchange} · ${h.keyExchangeText ?? ''}`,
            ],
            ['Encryption', `${h.tls.cipher} · ${h.cipherText ?? ''}`],
            ...(h.signatureText
              ? ([['Server proof', h.signatureText]] as Array<[string, string]>)
              : []),
            ['Handshake', handshakeText(h)],
          ]}
        />
      )}
      {h.certificate && (
        <details className="ins-details">
          <summary>Certificate</summary>
          <Facts rows={certificateRows(h.certificate)} />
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
    </article>
  );
}
