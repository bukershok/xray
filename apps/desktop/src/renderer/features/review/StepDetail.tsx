import { useState } from 'react';
import type { DecodedItem, Exchange, Finding, Step } from '@xray/core';
import { Segmented } from '../../components/Segmented';
import { formatOffset } from '../../format';
import { CookieTables } from './CookieTables';
import { CopyRequest } from './CopyRequest';
import { DetailOverview, type StepLinking } from './DetailOverview';
import { BodyText, headerRows, Rows, Section } from './DetailParts';
import { SentFields, sentFields } from './SentFields';
import { KIND_LABEL, ROLE_LABEL } from './labels';
import './detail.css';

type Tab = 'overview' | 'cookies' | 'request' | 'response';

type Level = 'bad' | 'warn' | undefined;

// Match the story: findings decide how serious this step is.
function levelOf(findings: Finding[], step: Step | undefined): Level {
  return findings.some((f) => f.severity === 'critical') || (step?.problem && findings.length === 0)
    ? 'bad'
    : findings.some((f) => f.severity === 'warning')
      ? 'warn'
      : undefined;
}

function DetailHead({ exchange, step, level }: { exchange: Exchange; step?: Step; level: Level }) {
  return (
    <header className="detail-head">
      <div className="detail-tags">
        {step && (
          <span className={`detail-n mono ${level ? `detail-n-${level}` : ''}`}>{step.index}</span>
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
  );
}

function RequestTab({ exchange, canReveal }: { exchange: Exchange; canReveal: boolean }) {
  const fields = sentFields(exchange);
  return (
    <div className="detail-body">
      <CopyRequest exchangeId={exchange.id} canReveal={canReveal} />
      {fields && fields.length > 0 && (
        <Section title="What you sent">
          <SentFields fields={fields} canReveal={canReveal} />
        </Section>
      )}
      <Section title="Headers">
        <Rows rows={headerRows(exchange.requestHeaders, canReveal)} />
      </Section>
      {exchange.postData && (
        <Section title="Body">
          <BodyText body={exchange.postData} canReveal={canReveal} />
        </Section>
      )}
    </div>
  );
}

function ResponseTab({ exchange, canReveal }: { exchange: Exchange; canReveal: boolean }) {
  return (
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
  );
}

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
} & StepLinking) {
  const [tab, setTab] = useState<Tab>('overview');
  const canReveal = !masked;
  const cookieCount = exchange.cookiesSent.length + exchange.cookiesSet.length;

  return (
    <article className="detail scroll" aria-label="Step detail">
      <DetailHead exchange={exchange} step={step} level={levelOf(findings, step)} />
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
        <DetailOverview
          exchange={exchange}
          step={step}
          findings={findings}
          decoded={decoded}
          stepNumber={stepNumber}
          onShowStep={onShowStep}
        />
      )}
      {tab === 'cookies' && <CookieTables exchange={exchange} canReveal={canReveal} />}
      {tab === 'request' && <RequestTab exchange={exchange} canReveal={canReveal} />}
      {tab === 'response' && <ResponseTab exchange={exchange} canReveal={canReveal} />}
    </article>
  );
}
