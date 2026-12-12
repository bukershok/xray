import type { OverviewLine, SecurityPart } from '@xray/core';
import { StepLinks, TONE_MARK, type Links } from './parts';

export const PART_LABEL: Record<SecurityPart, string> = {
  connections: 'Connections',
  headers: 'Headers',
  cookies: 'Cookies',
  tokens: 'Tokens',
  storage: 'Storage',
  clock: 'Session clock',
};

/** A few short lines that answer the main questions, problems first. */
export function SecurityOverview({
  lines,
  links,
  onOpen,
}: {
  lines: OverviewLine[];
  links: Links;
  onOpen: (part: SecurityPart) => void;
}) {
  if (!lines.length) return <p className="empty-text ins-empty">Nothing to report.</p>;
  return (
    <ul className="ins-overview">
      {lines.map((l, i) => (
        <li key={`${i}|${l.text}`} className={`ins-note ins-note-${l.tone}`}>
          <span className={TONE_MARK[l.tone]} />
          <span className="ins-overview-text">{l.text}</span>
          <span className="ins-links">
            {l.exchangeId && <StepLinks ids={[l.exchangeId]} links={links} />}
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => onOpen(l.part)}>
              See {PART_LABEL[l.part]}
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
