import type { ChainLink, ChainRole, HostConnection } from '@xray/core';
import { Facts, Notes } from './parts';

const ROLE_LABEL: Record<ChainRole, string> = {
  server: 'Server certificate',
  intermediate: 'Intermediate authority',
  root: 'Root authority',
};

const MISSING_TEXT: Record<NonNullable<HostConnection['chainMissing']>, string> = {
  'older-recording': 'Not recorded (older recording). Record the site again to see the chain.',
  'not-given': 'Not recorded. The browser did not give the chain for this server.',
};

function who(name: string | undefined, org: string | undefined): string {
  const parts = [name, org && org !== name ? org : undefined].filter(Boolean);
  return parts.length ? parts.join(', ') : 'not named';
}

function validText(c: ChainLink): string {
  const until = new Date(c.validTo).toLocaleDateString();
  if (c.daysLeft < 0) return `${until} (had expired ${-c.daysLeft} days before the recording)`;
  return `${until} (${c.daysLeft} days after the recording)`;
}

function linkRows(c: ChainLink): Array<[string, string]> {
  return [
    ['Issued to', who(c.subjectName, c.subjectOrg)],
    [
      'Issued by',
      c.selfSigned ? `${who(c.issuerName, c.issuerOrg)} (itself)` : who(c.issuerName, c.issuerOrg),
    ],
    ['Valid until', validText(c)],
    ['Key', c.keyText],
    ['Signature', c.signatureAlgorithm ?? 'not known'],
    ['Authority', c.isCA ? 'Yes, it may sign other certificates' : 'No'],
    ['SHA-256', c.sha256],
  ];
}

/** The chain the server sent, from its own certificate up to the authority that vouches for it. */
export function CertificateChain({ host: h }: { host: HostConnection }) {
  if (!h.chain) {
    return (
      <p className="ins-intro">{h.chainMissing ? MISSING_TEXT[h.chainMissing] : 'Not recorded.'}</p>
    );
  }
  return (
    <ol className="ins-chain" aria-label="Certificate chain, server first">
      {h.chain.map((c, i) => (
        <li key={`${i}-${c.sha256}`} className="ins-card">
          <h3 className="ins-card-title">
            {i + 1}. {ROLE_LABEL[c.role]}
          </h3>
          <Facts rows={linkRows(c)} />
          <Notes notes={c.notes} />
        </li>
      ))}
    </ol>
  );
}
