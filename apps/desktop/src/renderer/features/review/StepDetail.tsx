import { useState } from 'react';
import type { DecodedItem, Exchange, Finding, Step } from '@xray/core';
import { Segmented } from '../../components/Segmented';
import { formatOffset } from '../../format';
import { CookieTables } from './CookieTables';
import { BodyText, Decoded, headerRows, Rows, Section } from './DetailParts';
import { initiatorLabel, KIND_LABEL, ROLE_LABEL, SEVERITY_LABEL } from './labels';
import './detail.css';

type Tab = 'overview' | 'cookies' | 'request' | 'response';

export function StepDetail({
  exchange,
  step,
  findings,
  decoded,
  masked,
  stepNumber,
  onShowStep,
}: {
  exchange: Exchange;
  step?: Step;
  findings: Finding[];
  decoded: DecodedItem[];
  masked: boolean;
  stepNumber: (id: string) => number | undefined;
  onShowStep?: (id: string) => void;
}) {
  const [tab, setTab] = useState<Tab>('overview');
  const canReveal = !masked;
  // Match the story: findings decide how serious this step is.
  const level =
    findings.some((f) => f.severity === 'critical') || (step?.problem && findings.length === 0)
      ? 'bad'
      : findings.some((f) => f.severity === 'warning')
        ? 'warn'
        : undefined;
  const status = exchange.response?.status;
  const cookieCount = exchange.cookiesSent.length + exchange.cookiesSet.length;

  return (
    <article className="detail scroll" aria-label="Step detail">
      <header className="detail-head">
        <div className="detail-tags">
          {step && (
            <span className={`detail-n mono ${level ? `detail-n-${level}` : ''}`}>
              {step.index}
            </span>
          )}
          {step && <span className="chip">{KIND_LABEL[step.kind]}</span>}
          {step && <span className="chip">{ROLE_LABEL[step.role]}</span>}
          <span className="detail-when mono">{step ? formatOffset(step.at) : ''}</span>
        </div>
        <h2 className="detail-title">{step?.title ?? `${exchange.method} ${exchange.url}`}</h2>
        <p className="detail-url mono selectable">
          <span className="detail-method">{exchange.method}</span> {exchange.url}
        </p>
      </header>

      <Segmented
        label="Detail"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'cookies', label: 'Cookies', count: cookieCount },
          { value: 'request', label: 'Request' },
          { value: 'response', label: 'Response' },
        ]}
      />

      {tab === 'overview' && (
        <div className="detail-body">
          {findings.map((f) => (
            <div key={f.id} className={`finding-inline finding-inline-${f.severity}`}>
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
                    .filter((id) => id !== exchange.id && stepNumber(id) !== undefined)
                    .map((id) => (
                      <button
                        key={id}
                        className="btn btn-sm btn-ghost"
                        onClick={() => onShowStep(id)}
                      >
                        Step {stepNumber(id)}
                      </button>
                    ))}
                </div>
              )}
            </div>
          ))}
          {step && step.notes.length > 0 && (
            <Section title="What happened">
              <ul className="notes">
                {step.notes.map((n, i) => (
                  <li key={`${i}-${n.text}`} className={`note note-${n.tone}`}>
                    <span
                      className={`mark mark-${n.tone === 'bad' ? 'critical' : n.tone === 'warn' ? 'warning' : n.tone === 'good' ? 'good' : 'neutral'}`}
                    />
                    {n.text}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Summary">
            <Rows
              rows={[
                [
                  'Status',
                  status
                    ? `${status} ${exchange.response?.statusText ?? ''}`
                    : exchange.failure
                      ? `failed: ${exchange.failure.corsError ?? exchange.failure.errorText}`
                      : 'no answer',
                ],
                ['Type', exchange.resourceType],
                [
                  'Started by',
                  initiatorLabel(exchange.initiatorType) +
                    (exchange.initiatorUrl ? ` · ${exchange.initiatorUrl}` : ''),
                ],
                ...(exchange.redirectTo
                  ? ([['Redirects to', exchange.redirectTo]] as Array<[string, string]>)
                  : []),
              ]}
            />
          </Section>
          {decoded.map((d, i) => (
            <Decoded key={`${i}-${d.label}`} item={d} />
          ))}
        </div>
      )}

      {tab === 'cookies' && <CookieTables exchange={exchange} canReveal={canReveal} />}

      {tab === 'request' && (
        <div className="detail-body">
          <Section title="Headers">
            <Rows rows={headerRows(exchange.requestHeaders, canReveal)} />
          </Section>
          {exchange.postData && (
            <Section title="Body">
              <BodyText body={exchange.postData} canReveal={canReveal} />
            </Section>
          )}
        </div>
      )}

      {tab === 'response' && (
        <div className="detail-body">
          {exchange.response ? (
            <Section title={`${exchange.response.status} ${exchange.response.statusText}`}>
              <Rows rows={headerRows(exchange.response.headers, canReveal)} />
            </Section>
          ) : (
            <p className="empty-text">
              {exchange.failure
                ? `The request failed: ${exchange.failure.errorText}.`
                : 'No response was received.'}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
