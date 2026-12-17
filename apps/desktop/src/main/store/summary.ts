import { analyze, hostOf, type Analysis, type Recording } from '@xray/core';
import type { RecordingSummary } from '../../shared/ipc';

export function summarize(
  recording: Recording,
  analysis: Analysis = analyze(recording),
): RecordingSummary {
  const { counts, diagnosis } = analysis;
  const firstWarning = analysis.findings.find((f) => f.severity === 'warning');
  return {
    id: recording.id,
    name: recording.name,
    startUrl: recording.startUrl,
    host: hostOf(recording.startUrl),
    mode: recording.mode,
    startedAt: recording.startedAt,
    durationMs: Math.max(0, recording.endedAt - recording.startedAt),
    stepCount: analysis.story.steps.length,
    requestCount: recording.exchanges.length + (recording.extensionExchanges?.length ?? 0),
    status: counts.critical ? 'problem' : counts.warning ? 'warning' : 'ok',
    headline: diagnosis?.title ?? firstWarning?.title ?? 'No problems found',
    imported: recording.masked,
  };
}
