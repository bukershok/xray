// Test support: builds small synthetic sessions on top of a real recording.
import { deflateRawSync } from 'node:zlib';
import { loadFixture } from '../../test/fixtures';
import type { Exchange, Recording } from '../model';
import { buildStory } from '../story';
import { detectSignIn } from './detect';
import type { SignInReport } from './types';

export interface FakeStep {
  url: string;
  method?: string;
  resourceType?: string;
  postData?: string;
  status?: number;
  redirectTo?: string;
  /** The Location header, when it differs from redirectTo (it keeps the "#" part). */
  location?: string;
  /** Names of cookies the answer set. */
  sets?: string[];
  /** Names of cookies the request sent. */
  sends?: string[];
  /** Same chain as the step before: a redirect hop. */
  hop?: boolean;
}

const REDIRECT_STATUS = 302;
const OK_STATUS = 200;

function toExchange(step: FakeStep, i: number, prev: Exchange | undefined, at: number): Exchange {
  const chained = step.hop && prev;
  const requestId = chained ? prev.requestId : `req-${i}`;
  const hop = chained ? prev.hop + 1 : 0;
  return {
    id: `${requestId}:${hop}`,
    requestId,
    hop,
    url: step.url,
    method: step.method ?? (step.postData ? 'POST' : 'GET'),
    resourceType: step.resourceType ?? 'Document',
    initiatorType: 'other',
    startedAt: at + i,
    requestHeaders: {},
    postData: step.postData,
    cookiesSent: (step.sends ?? []).map((name) => ({
      name,
      value: 'cookie-value',
      domain: '',
      path: '/',
      httpOnly: true,
      secure: true,
      blockedReasons: [],
    })),
    response: {
      status: step.status ?? (step.redirectTo ? REDIRECT_STATUS : OK_STATUS),
      statusText: '',
      headers: step.redirectTo ? { location: step.location ?? step.redirectTo } : {},
    },
    cookiesSet: (step.sets ?? []).map((name) => ({
      name,
      value: 'cookie-value',
      attributes: {},
      blockedReasons: [],
    })),
    redirectTo: step.redirectTo,
  };
}

/** A copy of a real recording with its exchanges replaced by these steps. */
export function fakeRecording(steps: FakeStep[]): Recording {
  const base = loadFixture('server-error');
  const exchanges: Exchange[] = [];
  steps.forEach((step, i) => exchanges.push(toExchange(step, i, exchanges.at(-1), base.startedAt)));
  return { ...base, startUrl: steps[0]?.url ?? '', exchanges };
}

export function reportFor(recording: Recording): SignInReport {
  return detectSignIn(recording, buildStory(recording));
}

/** A SAML request as the redirect binding sends it: deflated, base64, then URL-encoded. */
export function samlRequestParam(issuer: string, acs: string): string {
  const xml = `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" AssertionConsumerServiceURL="${acs}"><saml:Issuer>${issuer}</saml:Issuer></samlp:AuthnRequest>`;
  return encodeURIComponent(deflateRawSync(Buffer.from(xml)).toString('base64'));
}

export interface FakeSamlResponse {
  issuer: string;
  destination: string;
  audience: string;
  notOnOrAfter: string;
  subject: string;
}

/** A signed-looking SAML response, base64 and URL-encoded for a form body. */
export function samlResponseParam(r: FakeSamlResponse): string {
  const xml = `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" Destination="${r.destination}"><saml:Issuer>${r.issuer}</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status><saml:Assertion><saml:Issuer>${r.issuer}</saml:Issuer><ds:Signature>sig</ds:Signature><saml:Subject><saml:NameID>${r.subject}</saml:NameID></saml:Subject><saml:Conditions NotOnOrAfter="${r.notOnOrAfter}"><saml:AudienceRestriction><saml:Audience>${r.audience}</saml:Audience></saml:AudienceRestriction></saml:Conditions></saml:Assertion></samlp:Response>`;
  return encodeURIComponent(Buffer.from(xml).toString('base64'));
}

/** An unsigned JWT-shaped token: enough to look like a real one. */
export function fakeJwt(payload: Record<string, unknown>): string {
  const part = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${part({ alg: 'RS256', typ: 'JWT' })}.${part(payload)}.c2lnbmF0dXJlLXZhbHVl`;
}
