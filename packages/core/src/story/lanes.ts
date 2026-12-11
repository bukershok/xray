import { siteOf } from '../sites';
import type { SiteRole, Step, StepKind, Story } from './types';

/** One column of the flow map: a host the browser talked to. */
export interface Lane {
  host: string;
  site: string;
  role: SiteRole;
}

/** One arrow of the flow map: a step, from where the browser was to where the step went. */
export interface Hop {
  stepId: string;
  index: number;
  /** Lane indexes. Equal for the first page, or a call to the page's own host. */
  from: number;
  to: number;
  kind: StepKind;
  method: string;
  status?: number;
  problem: boolean;
  repeatOf?: number;
}

export interface FlowLanes {
  lanes: Lane[];
  hops: Hop[];
}

/**
 * The story as swim lanes: one lane per host, in the order the browser first reached it.
 * A page step comes from the page before it (a redirect, a link or a form). A background call
 * comes from the page that was open when it ran.
 */
export function buildLanes(story: Story): FlowLanes {
  const lanes: Lane[] = [];
  const laneOf = (step: Step): number => {
    const i = lanes.findIndex((l) => l.host === step.host);
    if (i >= 0) return i;
    lanes.push({ host: step.host, site: siteOf(step.url), role: step.role });
    return lanes.length - 1;
  };

  let page: number | undefined;
  const hops = story.steps.map((step): Hop => {
    const from = page ?? laneOf(step);
    const to = laneOf(step);
    if (step.kind !== 'call') page = to;
    return {
      stepId: step.id,
      index: step.index,
      from,
      to,
      kind: step.kind,
      method: step.method,
      status: step.status,
      problem: step.problem,
      repeatOf: step.repeatOf,
    };
  });
  return { lanes, hops };
}
