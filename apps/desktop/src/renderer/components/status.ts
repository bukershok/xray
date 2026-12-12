import type { RecordingStatus } from '../../shared/ipc';

const STATUS_MARK: Record<RecordingStatus, string> = {
  problem: 'mark-critical',
  warning: 'mark-warning',
  ok: 'mark-good',
};

/** The colour mark of a recording's result: problem, warning or fine. */
export function statusMark(status: RecordingStatus): string {
  return `mark ${STATUS_MARK[status]}`;
}
