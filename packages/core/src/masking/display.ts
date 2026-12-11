import { pathOf } from '../sites';
import { emptySummary } from './secrets';
import { maskPath } from './values';

const MAX_PATH = 64;

/**
 * A path for text people read or copy (step titles, finding evidence): token-like parts hidden and
 * long paths shortened in the middle. The full address stays in the step detail.
 */
export function displayPath(url: string, max = MAX_PATH): string {
  const path = maskPath(pathOf(url), emptySummary());
  if (path.length <= max) return path;
  const tail = Math.floor(max / 3);
  return `${path.slice(0, max - tail - 1)}…${path.slice(-tail)}`;
}
