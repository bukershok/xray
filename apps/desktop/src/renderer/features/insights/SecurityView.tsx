import type { SecurityReport } from '@xray/core';
import { ConnectionCard } from './ConnectionCard';
import { CookieTable } from './CookieTable';
import { Block, Empty, InsightPage, type Links } from './parts';
import { TokenList } from './TokenList';

const HANDSHAKE_INTRO =
  'Each new connection starts with a TLS handshake. The browser and the server use Diffie-Hellman key agreement to make a shared secret key without ever sending it, and the server proves who it is with its certificate. The secret key never leaves the browser, so no tool can show it; Xray shows how it was made.';

const STORAGE_INTRO =
  "Xray's recording browser keeps cookies and storage in memory only. They are gone when the recording stops; only the encrypted recording on this computer keeps a copy.";

function ConnectionsBlock({ report, links }: { report: SecurityReport; links: Links }) {
  const old = !report.hosts.some((h) => h.tls) && report.hosts.some((h) => h.encrypted);
  return (
    <Block title="Connections and encryption" intro={HANDSHAKE_INTRO}>
      {old && (
        <Empty>
          This recording was made before Xray saved encryption details. Record the site again to see
          them.
        </Empty>
      )}
      <div className="ins-grid">
        {report.hosts.map((h) => (
          <ConnectionCard key={h.host} host={h} links={links} />
        ))}
      </div>
    </Block>
  );
}

function StorageBlock({ storage }: { storage: SecurityReport['storage'] }) {
  return (
    <Block title="Saved in the browser">
      {storage.length ? (
        <ul className="ins-storage">
          {storage.map((s, i) => (
            <li key={`${s.origin}|${s.key}|${i}`}>
              <span className="chip">
                {s.area === 'local' ? 'Local storage' : 'Session storage'}
              </span>
              <span className="mono">{s.key}</span>
              <span className="ins-sub mono">{s.origin}</span>
              {s.holdsToken && <span className="chip chip-warning">token</span>}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>The site saved nothing in local or session storage.</Empty>
      )}
    </Block>
  );
}

export function SecurityView({
  report,
  links,
  masked,
}: {
  report: SecurityReport;
  links: Links;
  masked: boolean;
}) {
  return (
    <InsightPage label="Security">
      <ConnectionsBlock report={report} links={links} />
      <Block title="Cookies" intro={STORAGE_INTRO}>
        {report.cookies.length ? (
          <CookieTable cookies={report.cookies} links={links} />
        ) : (
          <Empty>No cookies in this session.</Empty>
        )}
      </Block>
      <Block
        title="Tokens"
        intro={
          masked
            ? 'This is a shared copy: token values were masked, so the same token may show as several.'
            : 'Each token is followed by a short tag made from its value, so you can see where it went without showing it.'
        }
      >
        {report.tokens.length ? (
          <TokenList tokens={report.tokens} links={links} />
        ) : (
          <Empty>No tokens in this session.</Empty>
        )}
      </Block>
      <StorageBlock storage={report.storage} />
    </InsightPage>
  );
}
