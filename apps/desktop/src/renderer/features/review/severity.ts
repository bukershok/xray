import type { Analysis } from '@xray/core';

export type StepSeverity = 'critical' | 'warning';

/**
 * How serious each step is, taken from the findings that point at it, so a step and the
 * diagnosis never disagree. A step with a failure but no finding counts as a problem.
 */
export function stepSeverities(analysis: Analysis): Map<string, StepSeverity> {
  const out = new Map<string, StepSeverity>();
  for (const f of analysis.findings) {
    if (f.severity === 'pass') continue;
    for (const id of f.stepIds) {
      if (out.get(id) !== 'critical') out.set(id, f.severity);
    }
  }
  for (const s of analysis.story.steps) {
    if (s.problem && !out.has(s.id)) out.set(s.id, 'critical');
  }
  return out;
}
