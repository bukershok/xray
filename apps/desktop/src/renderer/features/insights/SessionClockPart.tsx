import type { CSSProperties } from 'react';
import type { ClockItem, ClockStatus, SessionClock } from '@xray/core';
import { CLOCK_KIND_LABEL } from '@xray/core/view';
import { formatDateTime } from '../../format';
import { Empty, Help, Notes, StepLinks, type Links } from './parts';
import './clock.css';

/** A bar narrower than this (a share of the width) is drawn as a dot, so it stays visible. */
const MIN_BAR = 0.008;
const PERCENT = 100;

const STATUS_CLASS: Record<ClockStatus, string> = {
  expired: 'clk-bad',
  removed: 'clk-bad',
  soon: 'clk-warn',
  valid: '',
  'browser-session': 'clk-open',
  'no-end': 'clk-unknown',
};

const pct = (share: number) => `${(share * PERCENT).toFixed(2)}%`;

function madeText(i: ClockItem): string {
  const from = i.createdFrom === 'claim' ? ' (from the token’s own iat claim)' : '';
  return `Made ${formatDateTime(i.createdAt)}${from}.`;
}

function endText(i: ClockItem): string {
  if (i.expiresAt === undefined) return '';
  return ` ${i.status === 'removed' ? 'Removed' : 'Ends'} ${formatDateTime(i.expiresAt)}.`;
}

/** The row's facts in words. The bar above it says the same for those who can see it. */
function RowSummary({ item: i, links }: { item: ClockItem; links: Links }) {
  return (
    <p className="clk-summary">
      <span className="selectable">
        {i.where}. {madeText(i)}
        {endText(i)} Lifetime: {i.lifetime}. {i.statusText}
      </span>
      {i.exchangeId && <StepLinks ids={[i.exchangeId]} links={links} />}
      {i.endExchangeId && i.endExchangeId !== i.exchangeId && (
        <>
          <span className="clk-link-label">
            {i.status === 'removed' ? 'Removed at' : 'Ran out by'}
          </span>
          <StepLinks ids={[i.endExchangeId]} links={links} />
        </>
      )}
    </p>
  );
}

function Bar({ item: i }: { item: ClockItem }) {
  const width = Math.max(i.to - i.from, MIN_BAR);
  const style: CSSProperties = { left: pct(Math.min(i.from, 1 - width)), width: pct(width) };
  return (
    <span
      className={`clk-bar ${STATUS_CLASS[i.status]} ${i.clipped ? 'clk-clipped' : ''}`}
      style={style}
    />
  );
}

function Track({ item, now }: { item: ClockItem; now: number }) {
  return (
    <div className="clk-track" aria-hidden="true">
      <span className="clk-now" style={{ left: pct(now) }} />
      <Bar item={item} />
    </div>
  );
}

/** Labels at the edges and at the end line sit beside their mark, so neighbours do not overlap. */
function tickClass(at: number, now: number): string {
  if (at <= 0) return 'clk-tick-start';
  return at >= 1 || at === now ? 'clk-tick-end' : '';
}

function Axis({ clock }: { clock: SessionClock }) {
  return (
    <div className="clk-grid" aria-hidden="true">
      <span />
      <div className="clk-axis">
        {clock.ticks.map((t) => (
          <span
            key={t.label}
            className={`clk-tick ${tickClass(t.at, clock.now)}`}
            style={{ left: pct(t.at) }}
          >
            {t.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ClockRow({ item: i, now, links }: { item: ClockItem; now: number; links: Links }) {
  return (
    <li className="clk-row clk-grid">
      <div className="clk-label">
        <span className="chip">{CLOCK_KIND_LABEL[i.kind]}</span>
        <span className="mono clk-name" title={i.name}>
          {i.name}
        </span>
      </div>
      <Track item={i} now={now} />
      <RowSummary item={i} links={links} />
    </li>
  );
}

const CLOCK_HELP =
  'Each row is a login cookie, a token or a SAML assertion (the pass an identity provider gives to sign in). The bar runs from when it was made to when it ends. The line marks the end of the recording. Red means it ran out or the server removed it; amber means it ends within 5 minutes after the recording. Only names are shown, never values.';

/** When each login cookie and token was made and when it ends: why a sign-out happened. */
export function SessionClockPart({ clock, links }: { clock: SessionClock; links: Links }) {
  if (!clock.items.length) {
    return (
      <Empty>
        No login cookies or tokens with a known lifetime in this session. Record a sign-in to see
        when its session ends.
      </Empty>
    );
  }
  return (
    <>
      <Help>{CLOCK_HELP}</Help>
      <Notes notes={clock.meaning.map((text) => ({ tone: 'neutral' as const, text }))} />
      <p className="ins-intro">{clock.scaleText}</p>
      <div className="clk">
        <Axis clock={clock} />
        <ol className="clk-rows" aria-label="Cookies and tokens, problems first">
          {clock.items.map((i, n) => (
            <ClockRow key={`${n}-${i.kind}-${i.name}`} item={i} now={clock.now} links={links} />
          ))}
        </ol>
      </div>
    </>
  );
}
