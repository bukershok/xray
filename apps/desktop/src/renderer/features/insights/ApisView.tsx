import type { ApiAuth, ApiHost, ApiReport } from '@xray/core';
import { plural } from '../../format';
import { Block, byParty, Empty, Fold, InsightPage, StepLinks, type Links } from './parts';

/** The fold names this many other sites before "…". */
const NAMED_SITES = 3;

const AUTH: Record<ApiAuth, string> = {
  'bearer-jwt': 'Bearer JWT',
  bearer: 'Bearer token',
  cookie: 'Cookies',
  'api-key': 'API key',
  basic: 'Password (Basic)',
  none: 'None',
};

function statusText(statuses: Record<string, number>): string {
  return Object.entries(statuses)
    .map(([s, n]) => (n > 1 ? `${s} ×${n}` : s))
    .join(', ');
}

function EndpointTable({ endpoints, links }: { endpoints: ApiHost['endpoints']; links: Links }) {
  return (
    <div className="ins-table-wrap">
      <table className="table ins-table">
        <thead>
          <tr>
            <th>Endpoint</th>
            <th>Calls</th>
            <th>Answers</th>
            <th>Sign-in used</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {endpoints.map((e) => (
            <tr
              key={`${e.method} ${e.pathTemplate}`}
              className={e.failed ? 'ins-row-bad' : undefined}
            >
              <td className="mono">
                {e.method} {e.pathTemplate}
                {e.sendsData && <span className="chip ins-login">sends data</span>}
              </td>
              <td>{e.calls}</td>
              <td className="mono">{statusText(e.statuses)}</td>
              <td>{e.auth.map((a) => AUTH[a]).join(', ')}</td>
              <td>
                <StepLinks ids={e.exchangeIds} links={links} max={1} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HostCard({ host: h, links }: { host: ApiHost; links: Links }) {
  return (
    <article className="ins-card">
      <header className="ins-card-head">
        <h3 className="ins-card-title mono">{h.host}</h3>
        <span className={h.party === 'first' ? 'chip chip-accent' : 'chip'}>
          {h.party === 'first' ? 'Same site' : 'Third party'}
        </span>
        <span className="ins-card-meta">
          {plural(h.calls, 'call')}
          {h.failed > 0 && ` · ${h.failed} failed`}
          {h.corsErrors > 0 && ` · ${h.corsErrors} blocked by CORS`}
        </span>
      </header>
      <p className="ins-direction mono">
        {h.calledFrom.length ? h.calledFrom.join(', ') : 'the page'} → {h.host}
      </p>
      <EndpointTable endpoints={h.endpoints} links={links} />
    </article>
  );
}

function siteName(site: string): string {
  return site.replace(/^[a-z]+:\/\//i, '');
}

function sitesOf(hosts: ApiHost[]): string[] {
  return [...new Set(hosts.map((h) => siteName(h.site)))];
}

function callsOf(hosts: ApiHost[]): number {
  return hosts.reduce((n, h) => n + h.calls, 0);
}

/** e.g. "44 calls to this site's own APIs, 60 calls to 18 other sites, 1 failed." */
function summary(own: ApiHost[], other: ApiHost[]): string {
  const parts: string[] = [];
  if (own.length) parts.push(`${plural(callsOf(own), 'call')} to this site's own APIs`);
  if (other.length) {
    parts.push(
      `${plural(callsOf(other), 'call')} to ${plural(sitesOf(other).length, 'other site')}`,
    );
  }
  const failed = [...own, ...other].reduce((n, h) => n + h.failed, 0);
  if (failed) parts.push(`${failed} failed`);
  return `${parts.join(', ')}.`;
}

function otherLabel(other: ApiHost[]): string {
  const sites = sitesOf(other);
  const named = sites.slice(0, NAMED_SITES).join(', ');
  return `${plural(sites.length, 'other site')} (${named}${sites.length > NAMED_SITES ? ', …' : ''})`;
}

export function ApisView({ report, links }: { report: ApiReport; links: Links }) {
  const { own, other } = byParty(report.hosts);
  return (
    <InsightPage label="APIs">
      <Block
        title="APIs this session called"
        intro="Background calls the pages made, grouped by the server that answered. The arrow shows the direction: which page called which API."
        aside={<span className="ins-sub">{plural(report.totalCalls, 'call')}</span>}
      >
        {report.hosts.length ? (
          <p className="ins-summary">{summary(own, other)}</p>
        ) : (
          <Empty>
            The pages made no API calls. If you expected some, record again and open the part of the
            app that loads data.
          </Empty>
        )}
        {own.map((h) => (
          <HostCard key={h.host} host={h} links={links} />
        ))}
        {other.length > 0 && (
          <Fold label={otherLabel(other)}>
            {other.map((h) => (
              <HostCard key={h.host} host={h} links={links} />
            ))}
          </Fold>
        )}
      </Block>
    </InsightPage>
  );
}
