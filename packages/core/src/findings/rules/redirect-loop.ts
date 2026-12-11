import { displayPath } from '../../masking';
import type { Rule } from '../types';

/** Paths in the evidence are shortened so a whole round fits on one line. */
const EVIDENCE_PATH_LENGTH = 40;

export const redirectLoop: Rule = {
  id: 'redirect-loop',
  checks: 'Pages that send the browser round in a circle',
  run({ story }) {
    const loop = story.loop;
    if (!loop || loop.times < 2) return [];
    const cycle = story.steps.slice(loop.firstIndex - 1, loop.firstIndex - 1 + loop.length);
    if (!cycle.some((s) => s.kind !== 'call')) return [];
    const last = loop.firstIndex + loop.length - 1;
    return [
      {
        id: 'redirect-loop',
        ruleId: 'redirect-loop',
        severity: 'critical',
        title: 'The browser goes round in a loop',
        explanation: `Steps ${loop.firstIndex} to ${last} ran ${loop.times} times. Each round ends where it started, so the page never gets where it was going.`,
        evidence: cycle
          .map((s) => `${s.method} ${s.host}${displayPath(s.url, EVIDENCE_PATH_LENGTH)}`)
          .join(' → '),
        fix: 'Find what the first step of the loop expects and does not receive. A cookie that is not sent back is the most common cause.',
        stepIds: cycle.map((s) => s.id),
        confidence: 'certain',
        priority: 50,
      },
    ];
  },
};
