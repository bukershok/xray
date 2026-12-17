import type { ReactNode } from 'react';
import { everyExchange } from '@xray/core/view';
import { ApisView, SecurityView, SignInView, TechView, type SecurityPartView } from '../insights';
import { AskPanel } from '../ask';
import type { ReviewModel } from '../../../shared/ipc';
import { FindingsList } from './FindingsList';
import { FlowMap } from './FlowMap';
import { FlowStrip } from './FlowStrip';
import { ExtensionMark } from './ExtensionMark';
import { ExtensionStrip } from './ExtensionStrip';
import { clearPlayMap, showExtensionRequests, useReviewNav } from './nav';
import { RequestsTable } from './RequestsTable';
import type { StepSeverity } from './severity';
import { StepDetail } from './StepDetail';
import { StoryList } from './StoryList';
import type { ReviewTab } from './tabs';

export interface TabContext {
  review: ReviewModel;
  tab: ReviewTab;
  selected?: string;
  setSelected: (id: string) => void;
  security: SecurityPartView;
  setSecurity: (view: SecurityPartView) => void;
  severities: Map<string, StepSeverity>;
  stepIndex: Map<string, number>;
  /** Opens a request where it is easiest to read. */
  show: (id: string) => void;
}

function Detail({ ctx }: { ctx: TabContext }) {
  const { recording, analysis, decoded } = ctx.review;
  const exchange = everyExchange(recording).find((e) => e.id === ctx.selected);
  if (!exchange)
    return <p className="empty-text detail-empty">Select a step to see what happened.</p>;
  return (
    <StepDetail
      key={exchange.id}
      exchange={exchange}
      step={analysis.story.steps.find((s) => s.id === exchange.id)}
      findings={analysis.findings.filter(
        (f) => f.stepIds.includes(exchange.id) && f.severity !== 'pass',
      )}
      decoded={decoded[exchange.id] ?? []}
      masked={recording.masked}
      stepNumber={(id) => ctx.stepIndex.get(id)}
      onShowStep={ctx.show}
    />
  );
}

function Split({ ctx, wide, children }: { ctx: TabContext; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'split split-wide' : 'split'}>
      <div className="split-left">{children}</div>
      <div className="split-right">
        <Detail ctx={ctx} />
      </div>
    </div>
  );
}

/** Labels a request by its step number, or as a background request. */
function linkLabel(stepIndex: Map<string, number>) {
  return (id: string) => {
    const n = stepIndex.get(id);
    return n === undefined ? 'Request' : `Step ${n}`;
  };
}

function StoryTab({ ctx }: { ctx: TabContext }) {
  const { review, selected, setSelected, severities } = ctx;
  const story = review.analysis.story;
  const { recording, summary } = review;
  const names = new Map((recording.extensions ?? []).map((x) => [x.id, x.name]));
  // A step that an extension likely caused carries the same mark as in the request list.
  const marks = new Map(
    recording.exchanges
      .filter((e) => e.extension)
      .map((e) => [e.id, <ExtensionMark key={e.id} e={e} name={names.get(e.extension!.id)} />]),
  );
  return (
    <>
      <ExtensionStrip
        recording={recording}
        onShowRequests={() => showExtensionRequests(summary.id)}
      />
      <FlowStrip
        story={story}
        severities={severities}
        selectedId={selected}
        onSelect={setSelected}
      />
      <Split ctx={ctx}>
        <StoryList
          story={story}
          severities={severities}
          marks={marks}
          selectedId={selected}
          onSelect={setSelected}
        />
      </Split>
    </>
  );
}

function MapTab({ ctx }: { ctx: TabContext }) {
  const id = ctx.review.summary.id;
  const { playMap } = useReviewNav(id);
  return (
    <Split ctx={ctx} wide>
      <FlowMap
        autoplay={playMap}
        onAutoplayed={() => clearPlayMap(id)}
        story={ctx.review.analysis.story}
        severities={ctx.severities}
        selectedId={ctx.selected}
        onSelect={ctx.setSelected}
      />
    </Split>
  );
}

function RequestsTab({ ctx }: { ctx: TabContext }) {
  const { recording, analysis, summary } = ctx.review;
  const { byExtensions } = useReviewNav(summary.id);
  return (
    <Split ctx={ctx}>
      <RequestsTable
        exchanges={everyExchange(recording)}
        key={String(byExtensions)}
        startWithExtensions={byExtensions}
        extensions={recording.extensions ?? []}
        story={analysis.story}
        selectedId={ctx.selected}
        startedAt={recording.startedAt}
        onSelect={ctx.setSelected}
      />
    </Split>
  );
}

export function TabContent({ ctx }: { ctx: TabContext }) {
  const { analysis, recording, insights } = ctx.review;
  const links = { onShow: ctx.show, label: linkLabel(ctx.stepIndex) };
  switch (ctx.tab) {
    case 'story':
      return <StoryTab ctx={ctx} />;
    case 'map':
      return <MapTab ctx={ctx} />;
    case 'signin':
      return <SignInView report={insights.signIn} links={links} />;
    case 'apis':
      return <ApisView report={insights.apis} links={links} />;
    case 'security':
      return (
        <SecurityView
          report={insights.security}
          links={links}
          masked={recording.masked}
          view={ctx.security}
          onView={ctx.setSecurity}
        />
      );
    case 'tech':
      return <TechView report={insights.tech} links={links} />;
    case 'findings':
      return <FindingsList analysis={analysis} onShowStep={ctx.show} />;
    case 'requests':
      return <RequestsTab ctx={ctx} />;
    case 'ask':
      return <AskPanel review={ctx.review} onShowStep={ctx.show} />;
  }
}
