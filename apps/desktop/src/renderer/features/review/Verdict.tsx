import type { Analysis, Finding } from '@xray/core';
import { Icon, type IconName } from '../../components/Icon';
import { plural } from '../../format';
import { focusStepId } from './focus';
import './verdict.css';

type Tone = 'critical' | 'warning' | 'good';

const TONE_ICON: Record<Tone, IconName> = { critical: 'alert', warning: 'alert', good: 'check' };

function ticketText(f: Finding): string {
  return `${f.title}\n\n${f.explanation}\n\nEvidence: ${f.evidence}\n\nFix: ${f.fix ?? ''}`;
}

interface VerdictText {
  tone: Tone;
  eyebrow: string;
  title: string;
  body: string;
}

function verdictText({ diagnosis, counts, findings }: Analysis): VerdictText {
  const topWarning = findings
    .filter((f) => f.severity === 'warning')
    .sort((a, b) => b.priority - a.priority)[0];
  const tone: Tone = diagnosis ? 'critical' : counts.warning ? 'warning' : 'good';
  const eyebrow = diagnosis
    ? diagnosis.confidence === 'likely'
      ? 'Likely cause'
      : 'Cause'
    : counts.warning
      ? 'Nothing is blocking this session'
      : 'Looks healthy';
  const title = diagnosis
    ? diagnosis.title
    : counts.warning
      ? `${plural(counts.warning, 'setting')} worth a look`
      : 'No problems found';
  const body = diagnosis
    ? diagnosis.explanation
    : topWarning
      ? `Every step finished. First to look at: ${topWarning.title}.`
      : `Every step finished and ${plural(counts.pass, 'check')} passed.`;
  return { tone, eyebrow, title, body };
}

interface VerdictProps {
  analysis: Analysis;
  onShowStep: (id: string) => void;
  onShowFindings: () => void;
  /** Told whether the clipboard accepted the text. */
  onCopied: (ok: boolean) => void;
}

function VerdictActions({ analysis, onShowStep, onShowFindings, onCopied }: VerdictProps) {
  const { diagnosis, counts, story } = analysis;
  const focusId = diagnosis && focusStepId(diagnosis, story);
  const focusIndex = story.steps.find((s) => s.id === focusId)?.index;
  return (
    <div className="verdict-actions">
      {focusId && focusIndex !== undefined && (
        <button className="btn btn-sm verdict-primary" onClick={() => onShowStep(focusId)}>
          Show step {focusIndex}
          <Icon name="arrowRight" size={14} />
        </button>
      )}
      {diagnosis && (
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => {
            navigator.clipboard.writeText(ticketText(diagnosis)).then(
              () => onCopied(true),
              () => onCopied(false),
            );
          }}
        >
          <Icon name="copy" size={14} />
          Copy for a ticket
        </button>
      )}
      {!diagnosis && counts.warning > 0 && (
        <button className="btn btn-sm" onClick={onShowFindings}>
          Review warnings
          <Icon name="arrowRight" size={14} />
        </button>
      )}
    </div>
  );
}

function VerdictCounts({
  analysis,
  onShowFindings,
}: Pick<VerdictProps, 'analysis' | 'onShowFindings'>) {
  const { diagnosis, counts } = analysis;
  const moreProblems = counts.critical - (diagnosis ? 1 : 0);
  return (
    <button className="verdict-counts" onClick={onShowFindings} aria-label="Open findings">
      {moreProblems > 0 && (
        <span className="verdict-count">
          <span className="mark mark-critical" />
          {moreProblems} more {moreProblems === 1 ? 'problem' : 'problems'}
        </span>
      )}
      {counts.warning > 0 && (
        <span className="verdict-count">
          <span className="mark mark-warning" />
          {plural(counts.warning, 'warning')}
        </span>
      )}
      {counts.pass > 0 && (
        <span className="verdict-count">
          <span className="mark mark-pass" />
          {counts.pass} passed
        </span>
      )}
    </button>
  );
}

/** The answer first: what went wrong (or that nothing did), the fix, and where to look. */
export function Verdict(props: VerdictProps) {
  const { diagnosis } = props.analysis;
  const { tone, eyebrow, title, body } = verdictText(props.analysis);

  return (
    <section className={`verdict verdict-${tone}`} aria-label="Diagnosis">
      <span className="verdict-icon" aria-hidden="true">
        <Icon name={TONE_ICON[tone]} size={18} />
      </span>
      <div className="verdict-main">
        <p className="verdict-eyebrow">{eyebrow}</p>
        <h2 className="verdict-title">{title}</h2>
        <p className="verdict-body">{body}</p>
        {diagnosis?.fix && (
          <p className="verdict-fix">
            <span className="verdict-fix-label">Fix</span>
            <span>{diagnosis.fix}</span>
          </p>
        )}
      </div>
      <div className="verdict-side">
        <VerdictActions {...props} />
        <VerdictCounts analysis={props.analysis} onShowFindings={props.onShowFindings} />
      </div>
    </section>
  );
}
