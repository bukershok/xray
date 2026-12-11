import type { Exchange, Recording } from '../model';
import { hostOf } from '../sites';
import type { Step, Story } from '../story';

export type PageHostOf = (ex: Exchange) => string | null;

/** Story steps for page loads. Every other step is a background call. */
function pageSteps(story: Story): Step[] {
  return story.steps.filter((step) => step.kind !== 'call');
}

/** The host of a page address, or null when it has none (about:blank, a broken address). */
function pageHost(url: string): string | null {
  const host = hostOf(url);
  return host && host !== url ? host : null;
}

/**
 * Finds the page that made a call: the initiator address when the browser gave one, else the
 * last page loaded before the call.
 */
export function pageHostFinder(recording: Recording, story: Story): PageHostOf {
  const pages = pageSteps(story);
  return (ex) => {
    const fromInitiator = ex.initiatorUrl ? pageHost(ex.initiatorUrl) : null;
    if (fromInitiator) return fromInitiator;
    const at = ex.startedAt - recording.startedAt;
    const page = pages.findLast((step) => step.at <= at);
    return page ? page.host : null;
  };
}
