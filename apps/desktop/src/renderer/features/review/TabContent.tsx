import type { ReactNode } from 'react';
import { ApisView, SecurityView, SignInView, TechView } from '../insights';
import type { ReviewModel } from '../../../shared/ipc';
import { FindingsList } from './FindingsList';
import { FlowMap } from './FlowMap';
import { FlowStrip } from './FlowStrip';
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
  severities: Map<string, StepSeverity>;
  stepIndex: Map<string, number>;
  /** Opens a request where it is easiest to read. */
  show: (id: string) => void;
}

function Detail({ ctx }: { ctx: TabContext }) {
  const { recording, analysis, decoded } = ctx.review;
  const exchange = recording.exchanges.find((e) => e.id === ctx.selected);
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

export function TabContent({ ctx }: { ctx: TabContext }) {
  const { review, selected, setSelected, severities } = ctx;
  const { analysis, recording, insights } = review;
  const story = analysis.story;
  const links = { onShow: ctx.show, label: linkLabel(ctx.stepIndex) };
  switch (ctx.tab) {
    case 'story':
      return (
        <>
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
              selectedId={selected}
              onSelect={setSelected}
            />
          </Split>
        </>
      );
    case 'map':
      return (
        <Split ctx={ctx} wide>
          <FlowMap
            story={story}
            severities={severities}
            selectedId={selected}
            onSelect={setSelected}
          />
        </Split>
      );
    case 'signin':
      return <SignInView report={insights.signIn} links={links} />;
    case 'apis':
      return <ApisView report={insights.apis} links={links} />;
    case 'security':
      return <SecurityView report={insights.security} links={links} masked={recording.masked} />;
    case 'tech':
      return <TechView report={insights.tech} links={links} />;
    case 'findings':
      return <FindingsList analysis={analysis} onShowStep={ctx.show} />;
    case 'requests':
      return (
        <Split ctx={ctx}>
          <RequestsTable
            exchanges={recording.exchanges}
            story={story}
            selectedId={selected}
            startedAt={recording.startedAt}
            onSelect={setSelected}
          />
        </Split>
      );
  }
}
