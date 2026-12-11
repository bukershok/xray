import type { Exchange } from '../model';
import {
  bearerJwt,
  cookieLifetimeSeconds,
  decodeJwt,
  decodeSamlResponse,
  describeLifetime,
  parseFormBody,
} from '../decode';
import { withheldReason } from '../knowledge';

/** The comparable facts of one step. Values are short text; random values are left out on purpose. */
export interface StepFacts {
  status: string;
  redirect: string;
  failure: string;
  auth: string;
  cookiesSet: Map<string, Map<string, string>>;
  cookiesRefused: Map<string, string>;
  cookiesSent: Set<string>;
  cookiesWithheld: Map<string, string>;
  loginDetails: string;
}

function cookieAttributes(attrs: Record<string, string>, at: number): Map<string, string> {
  return new Map([
    ['SameSite', attrs['samesite'] || 'not set'],
    ['HttpOnly', 'httponly' in attrs ? 'yes' : 'no'],
    ['Secure', 'secure' in attrs ? 'yes' : 'no'],
    ['Lifetime', describeLifetime(cookieLifetimeSeconds(attrs, at))],
    ['Path', attrs['path'] || '/'],
    ['Domain', attrs['domain'] || 'this host only'],
  ]);
}

function loginDetails(ex: Exchange): string {
  const saml = parseFormBody(ex.postData)?.get('SAMLResponse');
  const facts = saml ? decodeSamlResponse(saml) : null;
  if (facts) return `SAML attributes: ${Object.keys(facts.attributes).sort().join(', ') || 'none'}`;
  const jwt = bearerJwt(ex.requestHeaders['authorization']);
  const decoded = jwt ? decodeJwt(jwt) : null;
  return decoded ? `Token claims: ${Object.keys(decoded.payload).sort().join(', ')}` : '';
}

export function factsOf(ex: Exchange, redirectKey: string): StepFacts {
  return {
    status: ex.response ? String(ex.response.status) : 'no answer',
    redirect: redirectKey,
    failure:
      ex.failure && !ex.failure.canceled ? (ex.failure.corsError ?? ex.failure.errorText) : '',
    auth: ex.requestHeaders['authorization'] ? 'sent' : 'not sent',
    cookiesSet: new Map(
      ex.cookiesSet
        .filter((c) => !c.blockedReasons.length)
        .map((c) => [c.name, cookieAttributes(c.attributes, ex.startedAt)]),
    ),
    cookiesRefused: new Map(
      ex.cookiesSet
        .filter((c) => c.blockedReasons.length)
        .map((c) => [c.name, c.blockedReasons[0] ?? '']),
    ),
    cookiesSent: new Set(ex.cookiesSent.filter((c) => !c.blockedReasons.length).map((c) => c.name)),
    cookiesWithheld: new Map(
      ex.cookiesSent.flatMap((c) => {
        const reason = withheldReason(c);
        return reason ? [[c.name, reason] as const] : [];
      }),
    ),
    loginDetails: loginDetails(ex),
  };
}
