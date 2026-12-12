import { useState } from 'react';
import type { HostConnection, SecurityReport } from '@xray/core';
import { Icon } from '../../components/Icon';
import { plural } from '../../format';
import { ConnectionDetails } from './ConnectionDetails';
import { byParty, Empty, Fold, Help, StepLinks, type Links } from './parts';

const COLUMNS = 5;

const HANDSHAKE_HELP =
  'Each new connection starts with a TLS handshake. The browser and the server use Diffie-Hellman key agreement to make a shared secret key without ever sending it, and the server proves who it is with its certificate. The secret key never leaves the browser, so no tool can show it; Xray shows how it was made.';

function tlsChip(h: HostConnection) {
  // Plain HTTP on this computer is not a problem, so only traffic to other computers is red.
  if (!h.encrypted) {
    const bad = h.notes.some((n) => n.tone === 'bad');
    return <span className={bad ? 'chip chip-critical' : 'chip'}>Not encrypted</span>;
  }
  return <span className="chip chip-good">{h.tls?.protocol ?? 'Encrypted'}</span>;
}

/** One server as a table row. Click it to see the certificate and handshake. */
function ConnectionRow({ host: h, links }: { host: HostConnection; links: Links }) {
  const [open, setOpen] = useState(false);
  const handshake = h.handshakes[0]?.exchangeId;
  return (
    <>
      <tr className={h.notes.some((n) => n.tone === 'bad') ? 'ins-row-bad' : undefined}>
        <td>
          <button
            type="button"
            className="ins-row-toggle mono"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Icon name="chevronDown" size={12} />
            <Icon name={h.encrypted ? 'lock' : 'alert'} size={14} />
            {h.host}
          </button>
        </td>
        <td>{tlsChip(h)}</td>
        <td className="mono">{h.tls ? (h.tls.keyExchangeGroup ?? h.tls.keyExchange) : '—'}</td>
        <td className="mono">{h.tls?.cipher ?? '—'}</td>
        <td>{handshake ? <StepLinks ids={[handshake]} links={links} /> : '—'}</td>
      </tr>
      {open && (
        <tr className="ins-expand">
          <td colSpan={COLUMNS}>
            <ConnectionDetails host={h} links={links} />
          </td>
        </tr>
      )}
    </>
  );
}

function ConnectionTable({ hosts, links }: { hosts: HostConnection[]; links: Links }) {
  return (
    <div className="ins-table-wrap">
      <table className="table ins-table">
        <thead>
          <tr>
            <th>Server</th>
            <th>TLS</th>
            <th>Key agreement</th>
            <th>Cipher</th>
            <th>First handshake</th>
          </tr>
        </thead>
        <tbody>
          {hosts.map((h) => (
            <ConnectionRow key={h.host} host={h} links={links} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every server the browser talked to: the site's own first, other sites folded away. */
export function ConnectionsPart({ report, links }: { report: SecurityReport; links: Links }) {
  const { own, other } = byParty(report.hosts);
  const old = !report.hosts.some((h) => h.tls) && report.hosts.some((h) => h.encrypted);
  if (!report.hosts.length) return <Empty>The browser made no web requests.</Empty>;
  return (
    <>
      <Help>{HANDSHAKE_HELP}</Help>
      {old && (
        <Empty>
          This recording was made before Xray saved encryption details. Record the site again to see
          them.
        </Empty>
      )}
      {own.length > 0 && <ConnectionTable hosts={own} links={links} />}
      {other.length > 0 && (
        <Fold label={plural(other.length, 'server on other sites', 'servers on other sites')}>
          <ConnectionTable hosts={other} links={links} />
        </Fold>
      )}
    </>
  );
}
