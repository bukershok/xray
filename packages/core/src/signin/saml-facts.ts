import { readableTime } from '../time';
import type { Draft } from './drafts';
import { shortStatus, yesNo } from './labels';
import { isWebAddress, where } from './params';
import { samlRequests, samlResponses } from './signals';
import type { SignInFact } from './types';

type Facts = SignInFact[];

function add(facts: Facts, label: string, value: string | undefined): void {
  if (value) facts.push({ label, value });
}

function requestFacts(facts: Facts, draft: Draft): void {
  const request = samlRequests(draft.requests)[0];
  if (!request) return;
  add(facts, 'SAML issuer (the app)', request.facts?.issuer);
  const acs = request.facts?.assertionConsumerServiceUrl;
  add(facts, 'ACS address', isWebAddress(acs) ? where(acs) : acs);
  add(facts, 'Request binding', request.binding);
  // With the redirect binding the signature travels as its own parameter; with POST it sits
  // inside the XML, which the decoder does not report.
  if (request.binding === 'redirect') {
    add(facts, 'Request signed', yesNo(request.params.has('Signature')));
  }
  add(facts, 'RelayState present', yesNo(request.params.has('RelayState')));
}

function responseFacts(facts: Facts, draft: Draft): void {
  const response = samlResponses(draft.answers)[0];
  if (!response) return;
  const f = response.facts;
  add(facts, 'Identity provider (issuer)', f?.issuer);
  add(facts, 'Response binding', response.binding);
  add(facts, 'Response status', shortStatus(f?.statusCode));
  if (f) add(facts, 'Response signed', yesNo(f.hasSignature));
  add(facts, 'Audience', f?.audience);
  const destination = f?.destination;
  add(facts, 'Response addressed to', isWebAddress(destination) ? where(destination) : undefined);
  add(facts, 'Valid until', f?.notOnOrAfter && readableTime(f.notOnOrAfter));
  if (!f) add(facts, 'Response readable', 'no: it could not be decoded');
}

export function samlFacts(draft: Draft): SignInFact[] {
  const facts: Facts = [];
  requestFacts(facts, draft);
  responseFacts(facts, draft);
  return facts;
}
