import type { Exchange } from '../model';
import type { Story } from '../story';

/**
 * Where a request sits in the story, for evidence text: "step 4" when it is a step of its own,
 * else "a call after step 4" (background calls are not all shown as steps).
 */
export function stepRef(story: Story, exchanges: Exchange[], exchangeId: string): string {
  const indexOf = new Map(story.steps.map((s) => [s.id, s.index]));
  const own = indexOf.get(exchangeId);
  if (own !== undefined) return `step ${own}`;
  const at = exchanges.findIndex((e) => e.id === exchangeId);
  for (let i = at - 1; i >= 0; i--) {
    const index = indexOf.get(exchanges[i]!.id);
    if (index !== undefined) return `a call after step ${index}`;
  }
  return 'a call before the first step';
}
