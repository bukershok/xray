import { useMemo, useState } from 'react';
import type { Analysis } from '@xray/core';
import { Segmented } from '../../components/Segmented';
import { useStore } from '../../state/store';
import type { ReviewModel } from '../../../shared/ipc';
import { focusStepId } from './focus';
import { stepSeverities } from './severity';
import { TabContent, type TabContext } from './TabContent';
import { tabOptions, type ReviewTab } from './tabs';
import { Verdict } from './Verdict';

function firstFocus({ diagnosis, story }: Analysis): string | undefined {
  return (
    (diagnosis && focusStepId(diagnosis, story)) ??
    story.steps.find((s) => s.problem && !s.repeatOf)?.id ??
    story.steps[0]?.id
  );
}

/** The verdict, the tabs and the open tab of one recording. */
export function ReviewBody({ review }: { review: ReviewModel }) {
  const { toast } = useStore();
  const { analysis } = review;
  const [tab, setTab] = useState<ReviewTab>('story');
  const [selected, setSelected] = useState(() => firstFocus(analysis));
  const severities = useMemo(() => stepSeverities(analysis), [analysis]);
  const stepIndex = useMemo(
    () => new Map(analysis.story.steps.map((s) => [s.id, s.index])),
    [analysis],
  );
  // A request that is a step opens in the story; any other one in the full list.
  const show = (id: string) => {
    setSelected(id);
    setTab(stepIndex.has(id) ? 'story' : 'requests');
  };
  const ctx: TabContext = { review, tab, selected, setSelected, severities, stepIndex, show };

  return (
    <div className="review-scroll scroll">
      <Verdict
        analysis={analysis}
        onShowStep={show}
        onShowFindings={() => setTab('findings')}
        onCopied={(ok) =>
          ok
            ? toast('good', 'Copied the diagnosis and fix.')
            : toast('critical', 'Could not copy. Select the text in Findings and copy it.')
        }
      />
      <div className="review-tabs">
        <Segmented label="View" value={tab} onChange={setTab} options={tabOptions(review)} />
      </div>
      <div className="review-body">
        <TabContent ctx={ctx} />
      </div>
    </div>
  );
}
