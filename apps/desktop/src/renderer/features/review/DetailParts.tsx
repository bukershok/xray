import { useState, type ReactNode } from 'react';
import type { DecodedItem } from '@xray/core';
import { readableTime } from '@xray/core/view';
import { Secret } from '../../components/Secret';

const SECRET_HEADERS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-api-key',
  'x-auth-token',
  'x-csrf-token',
]);

export function Rows({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="kv">
      {rows.map(([k, v]) => (
        <div key={k} className="kv-row">
          <dt className="kv-k">{k}</dt>
          <dd className="kv-v mono selectable">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="detail-section">
      <div className="detail-section-head">
        <h3 className="eyebrow">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function valueText(v: unknown): string {
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}

type JwtItem = Extract<DecodedItem, { kind: 'jwt' }>;
type SamlResponseItem = Extract<DecodedItem, { kind: 'saml-response' }>;

function DecodedJwt({ item }: { item: JwtItem }) {
  const exp =
    typeof item.claims['exp'] === 'number' ? new Date(item.claims['exp'] * 1000) : undefined;
  return (
    <Section
      title={item.label}
      aside={
        exp && (
          <span className={exp.getTime() < Date.now() ? 'chip chip-critical' : 'chip'}>
            expires {exp.toLocaleString()}
          </span>
        )
      }
    >
      <Rows rows={Object.entries(item.claims).map(([k, v]) => [k, valueText(v)])} />
    </Section>
  );
}

function DecodedSamlResponse({ item }: { item: SamlResponseItem }) {
  const f = item.facts;
  return (
    <Section title={item.label}>
      <Rows
        rows={[
          ['Issuer', f.issuer ?? '—'],
          ['Destination', f.destination ?? '—'],
          ['Audience', f.audience ?? '—'],
          ['Subject', f.subject ?? '—'],
          ['Status', f.statusCode?.split(':').pop() ?? '—'],
          ['Valid until', f.notOnOrAfter ? readableTime(f.notOnOrAfter) : '—'],
          ['Signature', f.hasSignature ? 'present (not verified)' : 'missing'],
          ...Object.entries(f.attributes).map(([k, v]): [string, string] => [
            `Attribute ${k}`,
            v.join(', '),
          ]),
        ]}
      />
    </Section>
  );
}

export function Decoded({ item }: { item: DecodedItem }) {
  if (item.kind === 'jwt') return <DecodedJwt item={item} />;
  if (item.kind === 'saml-response') return <DecodedSamlResponse item={item} />;
  return (
    <Section title={item.label}>
      <Rows
        rows={[
          ['Issuer (app)', item.facts.issuer ?? '—'],
          ['Reply address', item.facts.assertionConsumerServiceUrl ?? '—'],
        ]}
      />
    </Section>
  );
}

export function headerRows(
  headers: Record<string, string>,
  canReveal: boolean,
): Array<[string, ReactNode]> {
  return Object.entries(headers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => [k, SECRET_HEADERS.has(k) ? <Secret value={v} canReveal={canReveal} /> : v]);
}

/**
 * A request body of your own recording, hidden on screen until you ask, since it can hold a
 * password. A shared copy is already masked by the engine, so it is shown as is.
 */
export function BodyText({ body, canReveal }: { body: string; canReveal: boolean }) {
  const [shown, setShown] = useState(false);
  if (!canReveal || shown) return <pre className="code selectable">{body}</pre>;
  return (
    <div className="body-hidden">
      <p className="empty-text">Hidden on screen, because a body can hold a password.</p>
      <button type="button" className="btn btn-sm" onClick={() => setShown(true)}>
        Show body
      </button>
    </div>
  );
}
