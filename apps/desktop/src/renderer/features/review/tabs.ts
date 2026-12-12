import type { SegmentOption } from '../../components/Segmented';
import type { ReviewModel } from '../../../shared/ipc';

export type ReviewTab =
  'story' | 'map' | 'signin' | 'apis' | 'security' | 'tech' | 'findings' | 'requests' | 'ask';

/** The tabs of a review, in reading order: what happened, how, then the raw list. */
export function tabOptions({
  analysis,
  recording,
  insights,
}: ReviewModel): SegmentOption<ReviewTab>[] {
  return [
    { value: 'story', label: 'Story', count: analysis.story.steps.length },
    { value: 'map', label: 'Map' },
    { value: 'signin', label: 'Sign-in', count: insights.signIn.flows.length },
    { value: 'apis', label: 'APIs', count: insights.apis.hosts.length },
    { value: 'security', label: 'Security', count: insights.security.hosts.length },
    { value: 'tech', label: 'Tech', count: insights.tech.items.length },
    {
      value: 'findings',
      label: 'Findings',
      count: analysis.counts.critical + analysis.counts.warning,
    },
    { value: 'requests', label: 'Requests', count: recording.exchanges.length },
    { value: 'ask', label: 'Ask' },
  ];
}
