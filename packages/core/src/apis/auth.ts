import { bearerJwt } from '../decode';
import type { Exchange } from '../model';
import { searchParamsOf } from '../sites';
import type { ApiAuth } from './types';

const BEARER = /^Bearer\s+\S+$/i;
const BASIC = /^Basic\s+\S+$/i;
/** Header names (lower case) that carry an API key. */
const API_KEY_HEADERS = ['x-api-key', 'api-key'];
/** Query parameter names (lower case) that carry an API key. */
const API_KEY_PARAMS = new Set(['key', 'apikey', 'api_key']);

type AuthDetector = (ex: Exchange) => ApiAuth | null;

function fromAuthorizationHeader(ex: Exchange): ApiAuth | null {
  const value = ex.requestHeaders['authorization'];
  if (!value) return null;
  if (bearerJwt(value)) return 'bearer-jwt';
  if (BEARER.test(value)) return 'bearer';
  if (BASIC.test(value)) return 'basic';
  return null;
}

function fromApiKey(ex: Exchange): ApiAuth | null {
  if (API_KEY_HEADERS.some((name) => ex.requestHeaders[name])) return 'api-key';
  const names = [...searchParamsOf(ex.url).keys()];
  return names.some((name) => API_KEY_PARAMS.has(name.toLowerCase())) ? 'api-key' : null;
}

/** Cookies the browser kept back are listed too; only the ones it really sent count. */
function fromCookies(ex: Exchange): ApiAuth | null {
  return ex.cookiesSent.some((c) => c.blockedReasons.length === 0) ? 'cookie' : null;
}

/** Checked in this order, so the result order is the same for every call. */
const DETECTORS: AuthDetector[] = [fromAuthorizationHeader, fromApiKey, fromCookies];

/** Every way one call proved who is asking, or ['none']. */
export function authOf(ex: Exchange): ApiAuth[] {
  const found = DETECTORS.map((detect) => detect(ex)).filter((a): a is ApiAuth => a !== null);
  return found.length > 0 ? found : ['none'];
}
