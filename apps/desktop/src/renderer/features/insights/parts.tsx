import type { ReactNode } from 'react';
import type { Party } from '@xray/core';
import { Icon } from '../../components/Icon';
import './insights.css';
import './folds.css';

/** How a tab links a request back to the story or the full list. */
export interface Links {
  onShow: (exchangeId: string) => void;
  label: (exchangeId: string) => string;
}

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

/** The severity mark for each tone. */
export const TONE_MARK: Record<Tone, string> = {
  good: 'mark mark-good',
  warn: 'mark mark-warning',
  bad: 'mark mark-critical',
  neutral: 'mark',
};

/** Buttons to the requests that show a fact. Long lists show the first few. */
export function StepLinks({ ids, links, max = 4 }: { ids: string[]; links: Links; max?: number }) {
  if (!ids.length) return null;
  const rest = ids.length - max;
  return (
    <span className="ins-links">
      {ids.slice(0, max).map((id) => (
        <button
          key={id}
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => links.onShow(id)}
        >
          {links.label(id)}
          <Icon name="arrowRight" size={12} />
        </button>
      ))}
      {rest > 0 && <span className="ins-more">and {rest} more</span>}
    </span>
  );
}

export function Notes({ notes }: { notes: Array<{ tone: Tone; text: string }> }) {
  if (!notes.length) return null;
  return (
    <ul className="ins-notes">
      {notes.map((n, i) => (
        <li key={`${i}-${n.text}`} className={`ins-note ins-note-${n.tone}`}>
          <span className={TONE_MARK[n.tone]} />
          {n.text}
        </li>
      ))}
    </ul>
  );
}

export function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="ins-facts">
      {rows.map(([k, v]) => (
        <div key={k} className="ins-fact">
          <dt>{k}</dt>
          <dd className="selectable">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A titled block of a tab, with an optional plain-words introduction. */
export function Block({
  title,
  intro,
  aside,
  children,
}: {
  title: string;
  intro?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ins-block" aria-label={title}>
      <header className="ins-block-head">
        <h2 className="ins-block-title">{title}</h2>
        {aside}
      </header>
      {intro && <p className="ins-intro">{intro}</p>}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty-text ins-empty">{children}</p>;
}

/** The page of one insight tab: scrolls on its own. */
export function InsightPage({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ins-page scroll" aria-label={label}>
      {children}
    </div>
  );
}

/** A longer explanation, closed until the reader asks for it. */
export function Help({ children }: { children: ReactNode }) {
  return (
    <details className="ins-help">
      <summary>What is this?</summary>
      <p className="ins-intro">{children}</p>
    </details>
  );
}

/** Items from other sites, folded away under one line. */
export function Fold({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="ins-fold">
      <summary>{label}</summary>
      <div className="ins-fold-body">{children}</div>
    </details>
  );
}

/** Splits items into the site's own and those of other sites, keeping their order. */
export function byParty<T extends { party: Party }>(items: T[]): { own: T[]; other: T[] } {
  return {
    own: items.filter((i) => i.party === 'first'),
    other: items.filter((i) => i.party === 'third'),
  };
}
