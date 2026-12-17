import type { DecodedItem, Exchange, Finding, Step } from '@xray/core';
import { Decoded, Rows, Section } from './DetailParts';
import { initiatorLabel, SEVERITY_LABEL } from './labels';

/** Lets a finding link to the other steps it is about. */
export interface StepLinking {
  stepNumber: (id: string) => number | undefined;
  onShowStep?: (id: string) => void;
}

function InlineFinding({
  f,
  exchangeId,
  stepNumber,
  onShowStep,
}: { f: Finding; exchangeId: string } & StepLinking) {
  return (
    <div className={`finding-inline finding-inline-${f.severity}`}>
      <p className="finding-inline-head">
        <span className={`mark mark-${f.severity}`} />
        {SEVERITY_LABEL[f.severity]}
        {f.confidence === 'likely' && <span className="chip">likely</span>}
      </p>
      <p className="finding-inline-title">{f.title}</p>
      <p className="finding-inline-text">{f.explanation}</p>
      {f.fix && (
        <p className="finding-inline-fix">
          <b>Fix.</b> {f.fix}
        </p>
      )}
      {onShowStep && f.stepIds.length > 1 && (
        <div className="finding-inline-steps">
          {f.stepIds
            .filter((id) => id !== exchangeId && stepNumber(id) !== undefined)
            .map((id) => (
              <button key={id} className="btn btn-sm btn-ghost" onClick={() => onShowStep(id)}>
                Step {stepNumber(id)}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function StepNotes({ notes }: { notes: Step['notes'] }) {
  return (
    <Section title="What happened">
      <ul className="notes">
        {notes.map((n, i) => (
          <li key={`${i}-${n.text}`} className={`note note-${n.tone}`}>
            <span
              className={`mark mark-${n.tone === 'bad' ? 'critical' : n.tone === 'warn' ? 'warning' : n.tone === 'good' ? 'good' : 'neutral'}`}
            />
            {n.text}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function statusText(exchange: Exchange): string {
  const status = exchange.response?.status;
  return status
    ? `${status} ${exchange.response?.statusText ?? ''}`
    : exchange.failure
      ? `failed: ${exchange.failure.corsError ?? exchange.failure.errorText}`
      : 'no answer';
}

function startedBy(exchange: Exchange): string {
  const mark = exchange.extension;
  if (mark?.certain) {
    return mark.via === 'background'
      ? `A browser extension, from its own background (${mark.id})`
      : `A browser extension, from a script it put on the page (${mark.id})`;
  }
  const page =
    initiatorLabel(exchange.initiatorType) +
    (exchange.initiatorUrl ? ` · ${exchange.initiatorUrl}` : '');
  return mark ? `${page}. Likely a browser extension (${mark.id})` : page;
}

function SummarySection({ exchange }: { exchange: Exchange }) {
  return (
    <Section title="Summary">
      <Rows
        rows={[
          ['Status', statusText(exchange)],
          ['Type', exchange.resourceType],
          ['Started by', startedBy(exchange)],
          ...(exchange.redirectTo
            ? ([['Redirects to', exchange.redirectTo]] as Array<[string, string]>)
            : []),
        ]}
      />
    </Section>
  );
}

/** The overview tab: findings, notes, a summary and decoded tokens for one step. */
export function DetailOverview({
  exchange,
  step,
  findings,
  decoded,
  ...linking
}: {
  exchange: Exchange;
  step?: Step;
  findings: Finding[];
  decoded: DecodedItem[];
} & StepLinking) {
  return (
    <div className="detail-body">
      {findings.map((f) => (
        <InlineFinding key={f.id} f={f} exchangeId={exchange.id} {...linking} />
      ))}
      {step && step.notes.length > 0 && <StepNotes notes={step.notes} />}
      <SummarySection exchange={exchange} />
      {decoded.map((d, i) => (
        <Decoded key={`${i}-${d.label}`} item={d} />
      ))}
    </div>
  );
}
