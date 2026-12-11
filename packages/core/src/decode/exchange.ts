import type { Exchange } from '../model';
import { decodeJwt, looksLikeJwt, bearerJwt } from './jwt';
import { decodeSamlRequest, decodeSamlResponse } from './saml';
import { parseFormBody } from './form';
import { searchParamsOf } from '../sites';

export type DecodedItem =
  | { kind: 'jwt'; label: string; header: Record<string, unknown>; claims: Record<string, unknown> }
  | {
      kind: 'saml-response';
      label: string;
      facts: NonNullable<ReturnType<typeof decodeSamlResponse>>;
    }
  | {
      kind: 'saml-request';
      label: string;
      facts: NonNullable<ReturnType<typeof decodeSamlRequest>>;
    };

/** Decodes the tokens and SAML messages a request carried, for display. */
export function decodeExchange(ex: Exchange): DecodedItem[] {
  const items: DecodedItem[] = [];
  const addJwt = (label: string, token: string) => {
    const d = decodeJwt(token);
    if (d) items.push({ kind: 'jwt', label, header: d.header, claims: d.payload });
  };
  const bearer = bearerJwt(ex.requestHeaders['authorization']);
  if (bearer) addJwt('Bearer token (Authorization header)', bearer);

  for (const [k, v] of searchParamsOf(ex.url)) {
    if (k === 'SAMLRequest') {
      const facts = decodeSamlRequest(v);
      if (facts) items.push({ kind: 'saml-request', label: 'SAML request (address)', facts });
    } else if (looksLikeJwt(v)) addJwt(`Token in address (${k})`, v);
  }
  for (const [k, v] of parseFormBody(ex.postData) ?? []) {
    if (k === 'SAMLResponse') {
      const facts = decodeSamlResponse(v);
      if (facts) items.push({ kind: 'saml-response', label: 'SAML response (form)', facts });
    } else if (k === 'SAMLRequest') {
      const facts = decodeSamlRequest(v);
      if (facts) items.push({ kind: 'saml-request', label: 'SAML request (form)', facts });
    } else if (looksLikeJwt(v)) addJwt(`Token in form (${k})`, v);
  }
  return items;
}
