import type { Difference } from '@xray/core';

/** The colour mark for a difference: state is critical, the flow a warning, the rest neutral. */
export function weightMark(weight: Difference['weight']): string {
  return `mark ${weight === 3 ? 'mark-critical' : weight === 2 ? 'mark-warning' : 'mark-neutral'}`;
}
