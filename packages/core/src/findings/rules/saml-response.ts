import { decodeSamlResponse, parseFormBody, type SamlResponseFacts } from '../../decode';
import type { Exchange } from '../../model';
import { hostOf } from '../../sites';
import { formatUtc } from '../../time';
import type { Finding, Rule } from '../types';

const SUCCESS = 'urn:oasis:names:tc:SAML:2.0:status:Success';

interface Problems {
  problems: string[];
  fixes: string[];
}

function problemsOf(ex: Exchange, facts: SamlResponseFacts): Problems {
  const problems: string[] = [];
  const fixes: string[] = [];
  const postedTo = ex.url.split('?')[0];
  if (facts.statusCode && facts.statusCode !== SUCCESS) {
    problems.push(`The login provider reported ${facts.statusCode.split(':').pop()}.`);
    fixes.push('Check the login provider’s log for this sign-in.');
  }
  if (facts.destination && facts.destination !== postedTo) {
    problems.push(`It is addressed to ${facts.destination}, but it was posted to ${postedTo}.`);
    fixes.push('Make the reply address (ACS URL) in the login provider match the app.');
  }
  const end = facts.notOnOrAfter ? Date.parse(facts.notOnOrAfter) : NaN;
  if (!Number.isNaN(end) && end <= ex.startedAt) {
    problems.push(`It expired at ${formatUtc(end)}, before it arrived.`);
    fixes.push(
      'Check the clocks of both servers, and the response lifetime set in the login provider.',
    );
  }
  if (!facts.hasSignature) {
    problems.push('It has no signature.');
    fixes.push('Turn on response or assertion signing in the login provider.');
  }
  return { problems, fixes };
}

function findingOf(ex: Exchange, facts: SamlResponseFacts, { problems, fixes }: Problems): Finding {
  const base = {
    ruleId: 'saml-response',
    stepIds: [ex.id],
    confidence: 'certain' as const,
  };
  return problems.length === 0
    ? {
        ...base,
        id: `saml-response:${ex.id}`,
        severity: 'pass',
        title: 'The SAML response looks valid',
        explanation:
          'Status is Success, it is addressed to this app, it had not expired, and it contains a signature.',
        evidence: `From ${facts.issuer ?? 'the login provider'} for ${facts.audience ?? 'this app'}. The signature is present but not verified.`,
        priority: 0,
      }
    : {
        ...base,
        id: `saml-response:${ex.id}`,
        severity: 'critical',
        title: `The SAML response sent to ${hostOf(ex.url)} has problems`,
        explanation: problems.join(' '),
        evidence: `Issuer ${facts.issuer ?? 'unknown'}, audience ${facts.audience ?? 'none'}.`,
        fix: fixes.join(' '),
        priority: 70,
      };
}

export const samlResponse: Rule = {
  id: 'saml-response',
  checks: 'SAML responses: status, address, lifetime and signature',
  run({ exchanges }) {
    const out: Finding[] = [];
    for (const ex of exchanges) {
      const raw = parseFormBody(ex.postData)?.get('SAMLResponse');
      const facts = raw ? decodeSamlResponse(raw) : null;
      if (facts) out.push(findingOf(ex, facts, problemsOf(ex, facts)));
    }
    return out;
  },
};
