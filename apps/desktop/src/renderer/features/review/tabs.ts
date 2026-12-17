import type { SegmentOption } from '../../components/Segmented';
import type { ReviewModel } from '../../../shared/ipc';

export type ReviewTab =
  'story' | 'map' | 'signin' | 'apis' | 'security' | 'tech' | 'findings' | 'requests' | 'ask';

/** The tabs of a review, in reading order: what happened, how, then the raw list. */
export const TAB_LABEL: Record<ReviewTab, string> = {
  story: 'Story',
  map: 'Map',
  signin: 'Sign-in',
  apis: 'APIs',
  security: 'Security',
  tech: 'Tech',
  findings: 'Findings',
  requests: 'Requests',
  ask: 'Ask',
};

/** In the order shown; ⌘1 to ⌘9 open them in this order. */
export const TABS = Object.keys(TAB_LABEL) as ReviewTab[];

function tabCount(tab: ReviewTab, { analysis, recording, insights }: ReviewModel) {
  switch (tab) {
    case 'story':
      return analysis.story.steps.length;
    case 'signin':
      return insights.signIn.flows.length;
    case 'apis':
      return insights.apis.hosts.length;
    case 'security':
      return insights.security.hosts.length;
    case 'tech':
      return insights.tech.items.length;
    case 'findings':
      return analysis.counts.critical + analysis.counts.warning;
    case 'requests':
      return recording.exchanges.length + (recording.extensionExchanges?.length ?? 0);
    default:
      return undefined;
  }
}

export function tabOptions(review: ReviewModel): SegmentOption<ReviewTab>[] {
  return TABS.map((value) => ({ value, label: TAB_LABEL[value], count: tabCount(value, review) }));
}
