import type { Analysis, Finding } from '../findings';
import type { Recording } from '../model';
import { mdCode, mdText } from './escape';

const MS_PER_SECOND = 1000;
/** "2026-12-01T10:00:00.000Z" → "2026-12-01 10:00". */
const DATE_AND_MINUTES = 16;
export const NOT_IN_HAR = 'not available in an imported file';

/** "1 call", "3 calls". */
export function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function isImported(recording: Recording): boolean {
  return recording.source === 'har';
}

function when(recording: Recording): string {
  const start = new Date(recording.startedAt).toISOString().slice(0, DATE_AND_MINUTES);
  const seconds = Math.max(
    0,
    Math.round((recording.endedAt - recording.startedAt) / MS_PER_SECOND),
  );
  return `${start.replace('T', ' ')} UTC, ${count(seconds, 'second')}`;
}

export function headerSection(recording: Recording, analysis: Analysis): string {
  const lines = [
    `# Xray report: ${mdText(recording.name)}`,
    '',
    `- **When:** ${when(recording)}`,
    `- **Start address:** ${mdCode(recording.startUrl)}`,
    `- **Recorded with:** ${mdText(recording.browser)}`,
    `- **Requests:** ${analysis.story.totalRequests}, shown as ${analysis.story.steps.length} steps`,
    '- **Secrets:** hidden. Cookie, token and password values are masked in this report.',
  ];
  if (isImported(recording)) {
    lines.push(
      `- **Imported from a HAR file:** cookie block reasons, browser storage and encryption details are ${NOT_IN_HAR}.`,
    );
  }
  return lines.join('\n');
}

export function sureness(f: Finding): string {
  return f.confidence === 'likely' ? 'Likely: ' : '';
}

export function verdictSection(analysis: Analysis): string {
  const top = analysis.diagnosis;
  const lines = ['## Verdict', ''];
  if (top) {
    lines.push(`**Most likely cause:** ${sureness(top)}${mdText(top.title)}`, '');
    lines.push(mdText(top.explanation));
    if (top.fix) lines.push('', `**Fix:** ${mdText(top.fix)}`);
  } else if (analysis.counts.warning > 0) {
    lines.push(
      `No blocking problem found. See the ${count(analysis.counts.warning, 'warning')} below.`,
    );
  } else {
    lines.push('No problem found by the automatic checks.');
  }
  return lines.join('\n');
}
