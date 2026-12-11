import type { ApiAuth, ApiHost, ApiReport } from '@xray/core';
import { plural } from '../../format';
import { Block, Empty, InsightPage, StepLinks, type Links } from './parts';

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

export function ApisView({ report, links }: { report: ApiReport; links: Links }) {
  return (
    <InsightPage label="APIs">
      <Block
        title="APIs this session called"
        intro="Background calls the pages made, grouped by the server that answered. The arrow shows the direction: which page called which API."
        aside={<span className="ins-sub">{plural(report.totalCalls, 'call')}</span>}
      >
        {report.hosts.length ? (
          report.hosts.map((h) => <HostCard key={h.host} host={h} links={links} />)
        ) : (
          <Empty>The pages made no API calls.</Empty>
        )}
      </Block>
    </InsightPage>
  );
}
