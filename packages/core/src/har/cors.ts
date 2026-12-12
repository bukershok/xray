import type { Exchange } from '../model';

const PREFLIGHT_TYPE = 'Preflight';
const ALLOW_ORIGIN = 'access-control-allow-origin';
const SUCCESS_CLASS = 2;
const STATUS_CLASS_SIZE = 100;
/** The browser's own codes, so the findings explain them like a browser recording. */
const BAD_PREFLIGHT_STATUS = 'PreflightInvalidStatus';
const PREFLIGHT_NO_ALLOW_ORIGIN = 'PreflightMissingAllowOriginHeader';

/** What the check request's answer proves, or undefined when it proves nothing. */
function preflightProblem(preflight: Exchange): string | undefined {
  const r = preflight.response;
  if (!r) return undefined;
  if (Math.floor(r.status / STATUS_CLASS_SIZE) !== SUCCESS_CLASS) return BAD_PREFLIGHT_STATUS;
  return r.headers[ALLOW_ORIGIN] ? undefined : PREFLIGHT_NO_ALLOW_ORIGIN;
}

/**
 * A HAR file does not say why the browser blocked a call. Only one case is proven by the file:
 * the check request (OPTIONS) before the call got an error, or an answer without
 * Access-Control-Allow-Origin. Then the browser must block the call. Other failures stay
 * plain failures. Exchanges must be in time order; they are changed in place.
 */
export function markCorsFailures(exchanges: Exchange[]): void {
  const lastPreflight = new Map<string, Exchange>();
  for (const ex of exchanges) {
    if (ex.resourceType === PREFLIGHT_TYPE) {
      lastPreflight.set(ex.url, ex);
      continue;
    }
    const preflight = lastPreflight.get(ex.url);
    // A check request clears the way for the one call after it, so it explains only that call.
    lastPreflight.delete(ex.url);
    if (!ex.failure || ex.response || ex.failure.canceled || !preflight) continue;
    const problem = preflightProblem(preflight);
    if (problem) ex.failure.corsError = problem;
  }
}
