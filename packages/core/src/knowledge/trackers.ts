// Hosts that only collect visitor statistics, ads data or app telemetry. A page never needs
// their answer to work, so a failed call to one of them is not why a page broke.
// The tech module lists some of these too, to name the tools a site uses; this list answers a
// different question (can the page ignore this call?) and also holds telemetry hosts.

/** Matched as the host itself or any host under it. */
const TRACKER_HOST_SUFFIXES = [
  'google-analytics.com',
  'analytics.google.com',
  'googletagmanager.com',
  'doubleclick.net',
  'googleadservices.com',
  'googlesyndication.com',
  'connect.facebook.net',
  'px.ads.linkedin.com',
  'snap.licdn.com',
  'bat.bing.com',
  'clarity.ms',
  'events.data.microsoft.com',
  'browser.events.data.msn.com',
  'applicationinsights.azure.com',
  'dc.services.visualstudio.com',
  'segment.io',
  'mixpanel.com',
  'amplitude.com',
  'heapanalytics.com',
  'hotjar.com',
  'hotjar.io',
  'fullstory.com',
  'scorecardresearch.com',
  'quantserve.com',
  'adnxs.com',
  'criteo.com',
  'taboola.com',
  'outbrain.com',
  'demdex.net',
  'omtrdc.net',
  'newrelic.com',
  'nr-data.net',
];

/** True for a host known to collect analytics, ads or telemetry data. */
export function isTrackerHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return TRACKER_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
}

/**
 * Query names that analytics and telemetry services use for their public ingestion key. The key
 * only says which account the data belongs to; it is meant to be in the page.
 */
const PUBLIC_KEY_PARAMS = new Set(['apikey', 'api_key', 'key', 'ikey', 'instrumentationkey']);

export function isPublicKeyParam(name: string): boolean {
  return PUBLIC_KEY_PARAMS.has(name.toLowerCase());
}
