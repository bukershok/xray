import { isTrackerHost } from '../knowledge';
import type { Exchange } from '../model';
import { hostnameOf, pathOf } from '../sites';

/** Resource types the browser uses for beacons and tracking pixels. */
const BEACON_TYPES = new Set(['Ping', 'Image']);
const PIXEL_FILE = /\.(gif|png|jpe?g|webp|svg|ico)$/i;

/**
 * A call that looks like a tracking pixel, a beacon or a call to an analytics host. The page
 * does not read the answer of such a call, so its failure does not break the page.
 */
export function looksLikeTrackerCall(ex: Exchange): boolean {
  return (
    BEACON_TYPES.has(ex.resourceType) ||
    PIXEL_FILE.test(pathOf(ex.url)) ||
    isTrackerHost(hostnameOf(ex.url))
  );
}
