import type { Recording } from '../model';
import { buildStory, type Story } from '../story';
import { RULES } from './registry';
import type { Finding, Rule, Severity } from './types';

const ORDER: Record<Severity, number> = { critical: 0, warning: 1, pass: 2 };

export function runRules(
  recording: Recording,
  story: Story,
  rules: readonly Rule[] = RULES,
): Finding[] {
  const ctx = {
    recording,
    story,
    exchanges: recording.exchanges,
    extensionExchanges: recording.extensionExchanges ?? [],
  };
  return rules
    .flatMap((rule) => rule.run(ctx))
    .sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.priority - a.priority);
}

export interface Analysis {
  story: Story;
  findings: Finding[];
  /** The most likely root cause, if any finding is critical. */
  diagnosis?: Finding;
  counts: Record<Severity, number>;
}

export function analyze(recording: Recording): Analysis {
  const story = buildStory(recording);
  const findings = runRules(recording, story);
  const counts = { critical: 0, warning: 0, pass: 0 };
  for (const f of findings) counts[f.severity]++;
  return { story, findings, diagnosis: findings.find((f) => f.severity === 'critical'), counts };
}
