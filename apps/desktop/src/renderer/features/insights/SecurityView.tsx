import './security.css';
import type { SecurityPart, SecurityReport } from '@xray/core';
import { ConnectionsPart } from './ConnectionsPart';
import { CookiesPart } from './CookieTable';
import { HeadersPart } from './HeadersPart';
import { InsightPage, type Links } from './parts';
import { PART_LABEL, SecurityOverview } from './SecurityOverview';
import { SessionClockPart } from './SessionClockPart';
import { StoragePart } from './StoragePart';
import { SubTabs, type SubTab } from './SubTabs';
import { TokensPart } from './TokenList';

export type SecurityPartView = 'overview' | SecurityPart;
type View = SecurityPartView;

const COUNT: Record<SecurityPart, (r: SecurityReport) => number> = {
  connections: (r) => r.hosts.length,
  headers: (r) => r.headers.length,
  cookies: (r) => r.cookies.length,
  tokens: (r) => r.tokens.length,
  storage: (r) => r.storage.length,
  clock: (r) => r.clock.items.length,
};

const PARTS = Object.keys(COUNT) as SecurityPart[];

function subTabs(report: SecurityReport): SubTab<View>[] {
  const problems = new Set(
    report.overview.filter((l) => l.tone === 'bad' || l.tone === 'warn').map((l) => l.part),
  );
  return [
    { value: 'overview', label: 'Overview' },
    ...PARTS.map((p) => ({
      value: p,
      label: PART_LABEL[p],
      count: COUNT[p](report),
      problem: problems.has(p),
    })),
  ];
}

function PartView({ view, ...props }: Props & { view: View; onOpen: (v: View) => void }) {
  const { report, links, masked } = props;
  switch (view) {
    case 'overview':
      return <SecurityOverview lines={report.overview} links={links} onOpen={props.onOpen} />;
    case 'connections':
      return <ConnectionsPart report={report} links={links} />;
    case 'headers':
      return <HeadersPart pages={report.headers} links={links} />;
    case 'cookies':
      return <CookiesPart cookies={report.cookies} links={links} />;
    case 'tokens':
      return <TokensPart tokens={report.tokens} links={links} masked={masked} />;
    case 'storage':
      return <StoragePart storage={report.storage} />;
    case 'clock':
      return <SessionClockPart clock={report.clock} links={links} />;
  }
}

interface Props {
  report: SecurityReport;
  links: Links;
  masked: boolean;
}

interface Place {
  /** The open part; kept by the review, so menus and shortcuts can open a part too. */
  view: View;
  onView: (view: View) => void;
}

/** How the session was protected, split into parts. Opens on a short overview. */
export function SecurityView({ view, onView: setView, ...props }: Props & Place) {
  return (
    <InsightPage label="Security">
      <SubTabs
        label="Security parts"
        tabs={subTabs(props.report)}
        value={view}
        onChange={setView}
      />
      <section
        className="ins-block"
        aria-label={view === 'overview' ? 'Overview' : PART_LABEL[view]}
      >
        <PartView {...props} view={view} onOpen={setView} />
      </section>
    </InsightPage>
  );
}
