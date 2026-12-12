import { analyze } from '../findings';
import { insightsOf } from '../insights';
import { maskRecording } from '../masking';
import type { Recording } from '../model';
import { apisSection, signInSection } from './insights';
import { securitySection } from './security';
import { findingsSection, stepsSection } from './story';
import { headerSection, verdictSection } from './summary';

/**
 * A Markdown report for a ticket. It masks the recording first and builds every part from the
 * masked copy, because finding and step text made from a raw recording can quote full addresses.
 * Recorded text is escaped, so a hostile host, path or header cannot add links, images or HTML.
 */
export function markdownReport(recording: Recording): string {
  const masked = maskRecording(recording).recording;
  const analysis = analyze(masked);
  const insights = insightsOf(masked, analysis.story);
  const sections = [
    headerSection(masked, analysis),
    verdictSection(analysis),
    stepsSection(analysis),
    findingsSection(analysis),
    signInSection(insights),
    apisSection(insights),
    securitySection(masked, insights),
  ];
  return `${sections.join('\n\n')}\n`;
}
