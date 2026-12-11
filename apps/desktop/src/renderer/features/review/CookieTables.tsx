import type { Exchange, SentCookie } from '@xray/core';
import { isScopeReason, sendReason, storeReason } from '@xray/core/view';
import { Secret } from '../../components/Secret';
import { Section } from './DetailParts';

function SentResult({ c }: { c: SentCookie }) {
  const reason = c.blockedReasons[0];
  if (!reason) return <span className="chip chip-good">sent</span>;
  // A cookie for another host or path is the browser doing its job, not a problem in itself.
  if (c.blockedReasons.every(isScopeReason)) {
    return <span className="chip">not for this {reason === 'NotOnPath' ? 'path' : 'host'}</span>;
  }
  return (
    <span className="chip chip-critical" title={sendReason(reason).why}>
      kept back: {sendReason(reason).short}
    </span>
  );
}

/** Cookies a request sent and cookies its response set, with what the browser did with each. */
const rank = (c: SentCookie) =>
  !c.blockedReasons.length ? 0 : c.blockedReasons.every(isScopeReason) ? 2 : 1;

export function CookieTables({ exchange, canReveal }: { exchange: Exchange; canReveal: boolean }) {
  // Sent first, then kept back, then cookies that belong to another host or path.
  const sent = [...exchange.cookiesSent].sort((a, b) => rank(a) - rank(b));
  return (
    <div className="detail-body">
      <Section title={`Sent with this request (${exchange.cookiesSent.length})`}>
        {exchange.cookiesSent.length === 0 ? (
          <p className="empty-text">No cookies were attached.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Value</th>
                <th scope="col">SameSite</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {sent.map((c, i) => (
                <tr key={`${c.name}|${c.domain}|${c.path}|${i}`}>
                  <th scope="row" className="mono">
                    {c.name}
                  </th>
                  <td>
                    <Secret value={c.value} canReveal={canReveal} />
                  </td>
                  <td className="mono">{c.sameSite ?? '—'}</td>
                  <td>
                    <SentResult c={c} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
      <Section title={`Set by the response (${exchange.cookiesSet.length})`}>
        {exchange.cookiesSet.length === 0 ? (
          <p className="empty-text">The response did not set any cookies.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Value</th>
                <th scope="col">Attributes</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {exchange.cookiesSet.map((c, i) => (
                <tr key={`${c.name}|${i}`}>
                  <th scope="row" className="mono">
                    {c.name}
                  </th>
                  <td>
                    <Secret value={c.value} canReveal={canReveal} />
                  </td>
                  <td className="mono attrs">
                    {Object.entries(c.attributes)
                      .map(([k, v]) => (v ? `${k}=${v}` : k))
                      .join('; ')}
                  </td>
                  <td>
                    {c.blockedReasons.length ? (
                      <span
                        className="chip chip-critical"
                        title={storeReason(c.blockedReasons[0] ?? '').why}
                      >
                        refused: {storeReason(c.blockedReasons[0] ?? '').short}
                      </span>
                    ) : (
                      <span className="chip chip-good">stored</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  );
}
