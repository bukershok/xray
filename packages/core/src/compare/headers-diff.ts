import { SECURITY_HEADERS, type PageHeaders, type SecurityHeaderId } from '../security';
import type { InsightEmit, InsightSides } from './insight-sides';

interface HeaderSeen {
  /** Some page of the site's own sent it. */
  sent: boolean;
  /** Some page needed it: HSTS is not needed on a plain http page. */
  needed: boolean;
  /** The first page that sent it, else the first page without it. */
  exchangeId?: string;
}

function seen(pages: PageHeaders[], id: SecurityHeaderId): HeaderSeen {
  const checks = pages.flatMap((p) =>
    p.checks.filter((c) => c.id === id).map((c) => ({ state: c.state, exchangeId: p.exchangeId })),
  );
  const sent = checks.find((c) => c.state === 'present');
  const without = checks.find((c) => c.state === 'missing');
  return {
    sent: !!sent,
    needed: !!sent || !!without,
    exchangeId: sent?.exchangeId ?? without?.exchangeId,
  };
}

/** A security header that the site's own pages sent in one run and not in the other. */
export function diffHeaders(sides: InsightSides, emit: InsightEmit): void {
  for (const header of SECURITY_HEADERS) {
    const a = seen(sides.a.security.headers, header.id);
    const b = seen(sides.b.security.headers, header.id);
    if (!a.needed || !b.needed || a.sent === b.sent) continue;
    const word = (h: HeaderSeen) => (h.sent ? 'sent' : 'not sent');
    emit({
      group: 'security',
      kind: 'header',
      weight: 1,
      label: `Header ${header.name}`,
      a: word(a),
      b: word(b),
      note: `${header.what} It rarely breaks a page, but a new policy can likely block a script or a login window.`,
      aExchangeId: a.exchangeId,
      bExchangeId: b.exchangeId,
    });
  }
}
