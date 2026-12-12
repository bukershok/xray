import { useMemo, useState } from 'react';
import type { Analysis } from '@xray/core';
import { Segmented } from '../../components/Segmented';
import { shortcut } from '../../format';
import { useStore } from '../../state/store';
import type { ReviewModel } from '../../../shared/ipc';
import { focusStepId } from './focus';
import { showSecurity, showTab, useReviewNav } from './nav';
import { stepSeverities } from './severity';
import { TabContent, type TabContext } from './TabContent';
import { tabOptions, type ReviewTab } from './tabs';
import { copyTicket } from './ticket';
import { Verdict } from './Verdict';

function firstFocus({ diagnosis, story }: Analysis): string | undefined {
  return (
    (diagnosis && focusStepId(diagnosis, story)) ??
    story.steps.find((s) => s.problem && !s.repeatOf)?.id ??
    story.steps[0]?.id
  );
}

/** The tabs, each with its shortcut in the tooltip (⌘1 is the first tab). */
function tabsWithKeys(review: ReviewModel) {
  return tabOptions(review).map((o, i) => ({ ...o, title: shortcut(String(i + 1)) }));
}

/** The verdict, the tabs and the open tab of one recording. */
export function ReviewBody({ review }: { review: ReviewModel }) {
  const { toast } = useStore();
  const { analysis } = review;
  const id = review.summary.id;
  const { tab, security } = useReviewNav(id);
  const setTab = (t: ReviewTab) => showTab(id, t);
  const [selected, setSelected] = useState(() => firstFocus(analysis));
  const severities = useMemo(() => stepSeverities(analysis), [analysis]);
  const stepIndex = useMemo(
    () => new Map(analysis.story.steps.map((s) => [s.id, s.index])),
    [analysis],
  );
  // A request that is a step opens in the story; any other one in the full list.
  const show = (stepId: string) => {
    setSelected(stepId);
    setTab(stepIndex.has(stepId) ? 'story' : 'requests');
  };
  const ctx: TabContext = {
    ...{ review, tab, selected, setSelected, severities, stepIndex, show, security },
    setSecurity: (view) => showSecurity(id, view),
  };

  return (
    <div className="review-scroll scroll">
      <Verdict
        analysis={analysis}
        onShowStep={show}
        onShowFindings={() => setTab('findings')}
        onCopy={() => analysis.diagnosis && void copyTicket(analysis.diagnosis, toast)}
      />
      <div className="review-tabs">
        <Segmented label="View" value={tab} onChange={setTab} options={tabsWithKeys(review)} />
      </div>
      <div className="review-body">
        <TabContent ctx={ctx} />
      </div>
    </div>
  );
}
