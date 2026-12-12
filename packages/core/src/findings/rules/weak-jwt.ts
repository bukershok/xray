import { decodeJwt } from '../../decode';
import type { Exchange } from '../../model';
import { hostOf, isOtherSite } from '../../sites';
import type { Story } from '../../story';
import { knownSecrets, type KnownSecret } from '../known-secrets';
import { stepRef } from '../step-ref';
import type { Finding, Rule } from '../types';

const SHARED_SECRET_ALGS = new Set(['HS256', 'HS384', 'HS512']);

type Weakness = 'none' | 'shared-secret';

interface Hit {
  secret: KnownSecret;
  alg: string;
  weakness: Weakness;
  issuer: string;
}

function algOf(token: string): string {
  const alg = decodeJwt(token)?.header['alg'];
  return typeof alg === 'string' ? alg : '';
}

/**
 * The login provider that issued the token, when that is another site (its iss claim), or any
 * provider for an OpenID Connect id_token. Empty for the app's own tokens.
 */
function providerOf(secret: KnownSecret, startUrl: string): string {
  if (secret.issuer && isOtherSite(secret.issuer, startUrl)) return hostOf(secret.issuer);
  return secret.name.toLowerCase() === 'id_token' ? 'the login provider' : '';
}

function check(secret: KnownSecret, startUrl: string): Hit | null {
  if (secret.kind !== 'jwt') return null;
  const alg = algOf(secret.value);
  if (alg.toLowerCase() === 'none') return { secret, alg, weakness: 'none', issuer: '' };
  const issuer = providerOf(secret, startUrl);
  if (!SHARED_SECRET_ALGS.has(alg.toUpperCase()) || !issuer) return null;
  return { secret, alg, weakness: 'shared-secret', issuer };
}

const TEXT: Record<Weakness, { explanation: string; fix: string }> = {
  none: {
    explanation:
      'The token says alg "none": it has no signature, so anyone can write one with any name or rights in it. If the server accepts such tokens, anyone can sign in as anyone.',
    fix: 'Sign tokens with RS256 or ES256, and make the server check the signature with a fixed list of allowed algorithms that does not include "none".',
  },
  'shared-secret': {
    explanation:
      'The token comes from a login provider but is signed with a shared secret (HMAC). The same secret both makes and checks the token, so every app that checks it could also make valid tokens, and a weak secret can be guessed offline from one token.',
    fix: 'Ask the provider to sign tokens with RS256 or ES256 (a private key only the provider holds), and check them with the provider’s public keys.',
  },
};

/** A bearer token is named after its header; call it what people call it. */
function tokenName(secret: KnownSecret): string {
  return secret.name.toLowerCase() === 'authorization' ? 'bearer' : secret.name;
}

function finding(hit: Hit, story: Story, exchanges: Exchange[]): Finding {
  const { secret, alg, weakness, issuer } = hit;
  const name = tokenName(secret);
  const where = secret.exchangeId
    ? stepRef(story, exchanges, secret.exchangeId)
    : 'browser storage';
  const from = issuer ? `, issued by ${issuer}` : '';
  return {
    id: `weak-jwt:${weakness}:${name}`,
    ruleId: 'weak-jwt',
    severity: 'warning',
    title:
      weakness === 'none'
        ? `The ${name} token has no signature (alg "none")`
        : `The ${name} token from ${issuer} is signed with a shared secret (${alg})`,
    explanation: TEXT[weakness].explanation,
    evidence: `The ${name} token, first seen at ${where}${from}, has alg "${alg}" in its header.`,
    fix: TEXT[weakness].fix,
    stepIds: secret.exchangeId ? [secret.exchangeId] : [],
    confidence: weakness === 'none' ? 'certain' : 'likely',
    priority: 26,
  };
}

export const weakJwt: Rule = {
  id: 'weak-jwt',
  checks: 'JWTs with no signature, or provider tokens signed with a shared secret',
  run({ recording, story, exchanges }) {
    const seen = new Set<string>();
    const out: Finding[] = [];
    for (const secret of knownSecrets(recording)) {
      const hit = check(secret, recording.startUrl);
      if (!hit) continue;
      const f = finding(hit, story, exchanges);
      if (seen.has(f.id)) continue;
      seen.add(f.id);
      out.push(f);
    }
    return out;
  },
};
