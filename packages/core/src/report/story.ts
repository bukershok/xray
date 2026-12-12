import type { Analysis, Finding } from '../findings';
import { displayPath } from '../masking';
import type { Step } from '../story';
import { mdCode, mdText } from './escape';
import { sureness } from './summary';

export const MAX_REPORT_STEPS = 80;
export const MAX_REPORT_FINDINGS = 30;

function stepLine(step: Step): string {
  const answer = step.status === undefined ? 'no answer' : String(step.status);
  const problem = step.problem ? ' **(problem)**' : '';
  const repeat = step.repeatOf ? ` (repeats step ${step.repeatOf})` : '';
  const target = mdCode(`${step.method} ${step.host}${displayPath(step.url)}`);
  return `${step.index}. ${mdText(step.title)}: ${target} → ${answer}${problem}${repeat}`;
}

function more(total: number, shown: number, what: string): string[] {
  return total > shown ? ['', `… and ${total - shown} more ${what}.`] : [];
}

export function stepsSection(analysis: Analysis): string {
  const steps = analysis.story.steps;
  if (steps.length === 0) return '## Steps\n\nNo steps were recorded.';
  const shown = steps.slice(0, MAX_REPORT_STEPS);
  const lines = [
    '## Steps',
    '',
    ...shown.map(stepLine),
    ...more(steps.length, shown.length, 'steps'),
  ];
  const loop = analysis.story.loop;
  if (loop) {
    lines.push(
      '',
      `The steps from ${loop.firstIndex} on repeat ${loop.times} times: the session is stuck in a loop.`,
    );
  }
  return lines.join('\n');
}

function findingBlock(f: Finding, stepIndex: Map<string, number>): string {
  const lines = [
    `### ${f.severity === 'critical' ? 'Problem' : 'Warning'}: ${sureness(f)}${mdText(f.title)}`,
    '',
    `- **What is wrong:** ${mdText(f.explanation)}`,
    `- **Evidence:** ${mdText(f.evidence)}`,
  ];
  if (f.fix) lines.push(`- **Fix:** ${mdText(f.fix)}`);
  const steps = f.stepIds.flatMap((id) => stepIndex.get(id) ?? []);
  if (steps.length) lines.push(`- **Steps:** ${steps.join(', ')}`);
  return lines.join('\n');
}

export function findingsSection(analysis: Analysis): string {
  const problems = analysis.findings.filter((f) => f.severity !== 'pass');
  const passed = analysis.findings.filter((f) => f.severity === 'pass');
  const shown = problems.slice(0, MAX_REPORT_FINDINGS);
  const lines = ['## Findings', ''];
  const stepIndex = new Map(analysis.story.steps.map((s) => [s.id, s.index]));
  const blocks = shown.map((f) => findingBlock(f, stepIndex)).join('\n\n');
  lines.push(blocks || 'No problems or warnings.');
  lines.push(...more(problems.length, shown.length, 'findings'));
  if (passed.length) {
    const titles = new Set(passed.map((f) => mdText(f.title)));
    lines.push('', `**Checks that passed:** ${[...titles].join('; ')}`);
  }
  return lines.join('\n');
}
