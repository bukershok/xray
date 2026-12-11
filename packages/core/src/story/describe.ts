import type { Exchange } from '../model';
import { bearerJwt, decodeJwt, jwtExpiry, parseFormBody } from '../decode';
import {
  PASSWORD_FIELDS,
  corsReason,
  netErrorText,
  sendReason,
  storeReason,
  withheldReason,
} from '../knowledge';
import { displayPath } from '../masking';
import { hostOf, originOf, searchParamsOf } from '../sites';
import type { SiteRole, StepKind, StepNote } from './types';

const ROLE_NAME: Record<SiteRole, string> = {
  app: 'The app',
  login: 'The login provider',
  other: 'Another site',
};

function where(url: string): string {
  const path = displayPath(url);
  return path === '/' ? hostOf(url) : `${hostOf(url)}${path}`;
}

function kindOf(ex: Exchange, isDoc: boolean): StepKind {
  if (!isDoc) return 'call';
  const q = searchParamsOf(ex.url);
  const form = parseFormBody(ex.postData);
  if (ex.method === 'POST' && form?.has('SAMLResponse')) return 'saml-response';
  if (ex.method === 'POST' && form && [...form.keys()].some((k) => PASSWORD_FIELDS.test(k))) {
    return 'sign-in';
  }
  if (ex.method === 'POST') return 'form';
  if (q.has('SAMLRequest')) return 'saml-request';
  if (q.has('client_id') && q.has('response_type')) return 'oauth-request';
  if (q.has('code') || q.has('access_token') || q.has('id_token')) return 'login-result';
  return ex.hop > 0 ? 'redirect' : 'open';
}

function title(kind: StepKind, ex: Exchange, fromRole: SiteRole | undefined): string {
  const host = hostOf(ex.url);
  switch (kind) {
    case 'saml-response':
      return `${ROLE_NAME[fromRole ?? 'login']} posted the SAML response to ${where(ex.url)}`;
    case 'sign-in':
      return `You sent your password to ${host}`;
    case 'form':
      return `A form was sent to ${where(ex.url)}`;
    case 'saml-request':
      return `The app sent a SAML login request to ${host}`;
    case 'oauth-request':
      return `The app started an OAuth login at ${host}`;
    case 'login-result':
      return `${host} received the login result`;
    case 'redirect':
      return `Redirected to ${where(ex.url)}`;
    case 'open':
      return `Opened ${where(ex.url)}`;
    case 'call':
      return ex.method === 'GET'
        ? `The page called ${where(ex.url)}`
        : `The page sent ${ex.method} to ${where(ex.url)}`;
  }
}

const MAX_NAMES_IN_NOTE = 6;

function sentText(names: string[]): string {
  if (names.length === 1) return `Sent cookie ${names[0]}`;
  const shown = names.slice(0, MAX_NAMES_IN_NOTE).join(', ');
  const rest = names.length - MAX_NAMES_IN_NOTE;
  return `Sent ${names.length} cookies: ${shown}${rest > 0 ? ` and ${rest} more` : ''}`;
}

function notes(ex: Exchange): StepNote[] {
  const out: StepNote[] = [];
  for (const c of ex.cookiesSent) {
    const reason = withheldReason(c);
    if (reason) {
      out.push({ tone: 'bad', text: `Did not send cookie ${c.name}: ${sendReason(reason).short}` });
    }
  }
  const sent = ex.cookiesSent.filter((c) => !c.blockedReasons.length).map((c) => c.name);
  if (sent.length) out.push({ tone: 'neutral', text: sentText(sent) });

  const jwt = bearerJwt(ex.requestHeaders['authorization']);
  if (jwt) {
    const exp = jwtExpiry(decodeJwt(jwt) ?? { header: {}, payload: {} });
    const expired = exp !== null && exp < ex.startedAt;
    out.push({
      tone: expired ? 'bad' : 'neutral',
      text: expired ? 'Sent an expired token' : 'Sent a token',
    });
  } else if (ex.requestHeaders['authorization']) {
    out.push({ tone: 'neutral', text: 'Sent an Authorization header' });
  }

  if (ex.failure && !ex.failure.canceled) {
    const text = ex.failure.corsError
      ? `Blocked by CORS: ${corsReason(ex.failure.corsError, originOf(ex.initiatorUrl ?? ex.url)).short}`
      : netErrorText(ex.failure.errorText);
    out.push({ tone: 'bad', text });
  }

  const status = ex.response?.status;
  if (status !== undefined) {
    if (status >= 300 && status < 400 && ex.redirectTo) {
      out.push({
        tone: 'neutral',
        text: `Answered ${status}, sending you to ${where(ex.redirectTo)}`,
      });
    } else if (status >= 400) {
      out.push({
        tone: 'bad',
        text: `Answered ${status}${ex.response?.statusText ? ` ${ex.response.statusText}` : ''}`,
      });
    }
  }

  for (const c of ex.cookiesSet) {
    out.push(
      c.blockedReasons.length
        ? {
            tone: 'bad',
            text: `Browser refused cookie ${c.name}: ${storeReason(c.blockedReasons[0] ?? '').short}`,
          }
        : { tone: 'neutral', text: `Set cookie ${c.name}` },
    );
  }
  return out;
}

export interface Description {
  kind: StepKind;
  title: string;
  notes: StepNote[];
}

export function describe(
  ex: Exchange,
  isDoc: boolean,
  fromRole: SiteRole | undefined,
): Description {
  const kind = kindOf(ex, isDoc);
  return { kind, title: title(kind, ex, fromRole), notes: notes(ex) };
}
