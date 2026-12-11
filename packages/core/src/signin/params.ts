import { z } from 'zod';
import { parseFormBody } from '../decode';
import { PASSWORD_FIELDS } from '../knowledge';
import { displayPath } from '../masking';
import { hostOf, originOf, pathOf } from '../sites';
import type { Exchange } from '../model';

const jsonObject = z.record(z.string(), z.unknown());

/** Top-level text values of a JSON body, as parameters. Null when the body is not a JSON object. */
function jsonParams(body: string): URLSearchParams | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  const result = jsonObject.safeParse(parsed);
  if (!result.success) return null;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(result.data)) {
    if (typeof value === 'string') params.set(key, value);
  }
  return params;
}

/** The fields of a form or JSON body. Null when there is no body or it is another type. */
export function bodyParams(ex: Exchange): URLSearchParams | null {
  const body = ex.postData;
  if (!body) return null;
  return body.trimStart().startsWith('{') ? jsonParams(body) : parseFormBody(body);
}

/** Parameters after the "#" of an address. Browsers never send this part to a server. */
export function fragmentParams(url: string | undefined): URLSearchParams {
  const at = url?.indexOf('#') ?? -1;
  return at < 0 || !url ? new URLSearchParams() : new URLSearchParams(url.slice(at + 1));
}

export function hasPasswordField(params: URLSearchParams | null): boolean {
  return !!params && [...params.keys()].some((k) => PASSWORD_FIELDS.test(k));
}

/** True for a full web address; redirect and ACS values can be anything. */
export function isWebAddress(value: string | null | undefined): value is string {
  return !!value && /^https?:\/\/[^/]/i.test(value);
}

/** Origin plus path: what a redirect address or ACS address is compared on. */
export function originPath(url: string): string {
  return `${originOf(url)}${pathOf(url)}`;
}

/** Host and path for text people read; token-like parts of the path are hidden. */
export function where(url: string): string {
  const path = displayPath(url);
  return path === '/' ? hostOf(url) : `${hostOf(url)}${path}`;
}

/** The words of response_type, e.g. ["code"] or ["id_token", "token"]. */
export function responseTypes(params: URLSearchParams | undefined): string[] {
  return (params?.get('response_type') ?? '').split(/\s+/).filter(Boolean);
}

export function isBackgroundCall(ex: Exchange): boolean {
  return ex.resourceType === 'XHR' || ex.resourceType === 'Fetch';
}
