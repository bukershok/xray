import type { Finding, Story } from '@xray/core';

/**
 * The step to show for a finding. Loop repeats are hidden in the story,
 * so a repeat maps back to the step it repeats.
 */
export function focusStepId(finding: Finding, story: Story): string | undefined {
  const byId = new Map(story.steps.map((s) => [s.id, s]));
  const byIndex = new Map(story.steps.map((s) => [s.index, s]));
  const steps = finding.stepIds.map((id) => byId.get(id)).filter((s) => s !== undefined);
  const original = (s: (typeof steps)[number]) => (s.repeatOf ? (byIndex.get(s.repeatOf) ?? s) : s);
  const pick =
    steps.find((s) => s.problem && !s.repeatOf) ?? steps.find((s) => !s.repeatOf) ?? steps[0];
  return pick ? original(pick).id : undefined;
}
