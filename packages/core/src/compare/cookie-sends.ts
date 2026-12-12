import { cookieDomain } from '../decode';
import { sendReason, withheldReason } from '../knowledge';
import type { Recording } from '../model';
import type { CookieRecord } from '../security';

/** Where a cookie was first sent, and where and why the browser first kept it back. */
export interface CookieSends {
  sentExchangeId?: string;
  keptBack?: { reason: string; exchangeId: string };
}

export function cookieKey(c: Pick<CookieRecord, 'name' | 'domain'>): string {
  return `${c.name}|${c.domain}`;
}

/** Every cookie the browser sent or kept back, by name and domain. Values are never read. */
export function cookieSends(recording: Recording): Map<string, CookieSends> {
  const out = new Map<string, CookieSends>();
  for (const ex of recording.exchanges) {
    for (const c of ex.cookiesSent) {
      const key = cookieKey({ name: c.name, domain: cookieDomain(c.domain, '') });
      const sends = out.get(key) ?? {};
      out.set(key, sends);
      const reason = withheldReason(c);
      if (!c.blockedReasons.length) sends.sentExchangeId ??= ex.id;
      else if (reason && !sends.keptBack) {
        sends.keptBack = { reason: sendReason(reason).short, exchangeId: ex.id };
      }
    }
  }
  return out;
}

/** What the browser did with the cookie on requests that it was meant for, in plain words. */
export function sendState(sends: CookieSends | undefined): string {
  if (sends?.keptBack) return `kept back: ${sends.keptBack.reason}`;
  return sends?.sentExchangeId ? 'sent' : 'not sent';
}
