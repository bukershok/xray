import { useState } from 'react';
import type { Analysis, Finding, Severity } from '@xray/core';
import { Icon } from '../../components/Icon';
import './findings.css';

/** Findings with the same title are one row: e.g. the same check passing on four responses. */
interface Row {
  key: string;
  first: Finding;
  times: number;
  stepIds: string[];
}

function rowsOf(findings: Finding[]): Row[] {
  const rows = new Map<string, Row>();
  for (const f of findings) {
    const key = `${f.severity}|${f.title}`;
    const row = rows.get(key);
    if (row) {
      row.times++;
      row.stepIds.push(...f.stepIds.filter((id) => !row.stepIds.includes(id)));
    } else {
      rows.set(key, { key, first: f, times: 1, stepIds: [...f.stepIds] });
    }
  }
  return [...rows.values()];
}

const GROUPS: Array<[Severity, string]> = [
  ['critical', 'Problems'],
  ['warning', 'Warnings'],
  ['pass', 'Passed checks'],
];

type StepIndex = (id: string) => number | undefined;

function FindingBody({
  f,
  steps,
  onShowStep,
}: {
  f: Finding;
  steps: ReadonlyArray<readonly [string, number]>;
  onShowStep: (id: string) => void;
}) {
  return (
    <div className="frow-body">
      <p className="frow-text">{f.explanation}</p>
      <p className="frow-evidence mono selectable">{f.evidence}</p>
      {f.fix && (
        <p className="frow-fix">
          <span className="frow-fix-label">Fix</span>
          <span>{f.fix}</span>
        </p>
      )}
      {steps.length > 1 && (
        <div className="frow-steps">
          {steps.map(([id, n]) => (
            <button key={id} className="btn btn-sm" onClick={() => onShowStep(id)}>
              Step {n}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FindingRow({
  row,
  open,
  onToggle,
  stepIndex,
  onShowStep,
}: {
  row: Row;
  open: boolean;
  onToggle: () => void;
  stepIndex: StepIndex;
  onShowStep: (id: string) => void;
}) {
  const f = row.first;
  const steps = row.stepIds
    .map((id) => [id, stepIndex(id)] as const)
    .filter((x): x is readonly [string, number] => x[1] !== undefined);
  const first = steps[0];
  return (
    <li className={open ? 'frow frow-open' : 'frow'}>
      <div className="frow-line">
        <button className="frow-toggle" aria-expanded={open} onClick={onToggle}>
          <Icon name="chevronDown" size={14} className="frow-chevron" />
          <span className={`mark mark-${f.severity}`} />
          <span className="frow-title" title={f.title}>
            {f.title}
          </span>
          {row.times > 1 && <span className="frow-times mono">×{row.times}</span>}
          {f.confidence === 'likely' && f.severity !== 'pass' && (
            <span className="chip frow-chip">likely</span>
          )}
        </button>
        {first && (
          <button className="btn btn-sm btn-ghost frow-step" onClick={() => onShowStep(first[0])}>
            Step {first[1]}
            <Icon name="arrowRight" size={13} />
          </button>
        )}
      </div>
      {open && <FindingBody f={f} steps={steps} onShowStep={onShowStep} />}
    </li>
  );
}

function FindingGroup({
  severity,
  title,
  rows,
  showPassed,
  onShowPassed,
  isOpen,
  onToggle,
  stepIndex,
  onShowStep,
}: {
  severity: Severity;
  title: string;
  rows: Row[];
  showPassed: boolean;
  onShowPassed: (show: boolean) => void;
  isOpen: (key: string) => boolean;
  onToggle: (key: string) => void;
  stepIndex: StepIndex;
  onShowStep: (id: string) => void;
}) {
  const hidden = severity === 'pass' && !showPassed;
  return (
    <section className="fgroup">
      <h2 className="fgroup-title">
        <span className="eyebrow">{title}</span>
        <span className="fgroup-count mono">{rows.length}</span>
        {severity === 'pass' && (
          <button className="btn btn-sm btn-ghost" onClick={() => onShowPassed(hidden)}>
            {hidden ? 'Show' : 'Hide'}
          </button>
        )}
      </h2>
      {!hidden && (
        <ul className="flist">
          {rows.map((row) => (
            <FindingRow
              key={row.key}
              row={row}
              open={isOpen(row.key)}
              onToggle={() => onToggle(row.key)}
              stepIndex={stepIndex}
              onShowStep={onShowStep}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function useOpenRows(findings: Finding[]) {
  const problemKeys = rowsOf(findings.filter((f) => f.severity === 'critical')).map((r) => r.key);
  // The worst problem starts open; everything else is one line until asked for.
  const [open, setOpen] = useState<Set<string>>(() => new Set(problemKeys.slice(0, 1)));
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return { isOpen: (key: string) => open.has(key), toggle };
}

export function FindingsList({
  analysis,
  onShowStep,
}: {
  analysis: Analysis;
  onShowStep: (id: string) => void;
}) {
  const { isOpen, toggle } = useOpenRows(analysis.findings);
  const [showPassed, setShowPassed] = useState(false);
  // Loop repeats are hidden in the story, so link only to steps people can see.
  const stepIndex = (id: string) => {
    const step = analysis.story.steps.find((s) => s.id === id);
    return step && !step.repeatOf ? step.index : undefined;
  };

  return (
    <div className="findings scroll" aria-label="Findings">
      {GROUPS.map(([severity, title]) => {
        const rows = rowsOf(analysis.findings.filter((f) => f.severity === severity));
        if (!rows.length) return null;
        return (
          <FindingGroup
            key={severity}
            severity={severity}
            title={title}
            rows={rows}
            showPassed={showPassed}
            onShowPassed={setShowPassed}
            isOpen={isOpen}
            onToggle={toggle}
            stepIndex={stepIndex}
            onShowStep={onShowStep}
          />
        );
      })}
      {analysis.findings.length === 0 && (
        <p className="empty-text">No checks applied to this session.</p>
      )}
    </div>
  );
}
