import { host } from '../signals';
import type { Fingerprint } from '../types';

export const MONITORING: readonly Fingerprint[] = [
  {
    id: 'sentry',
    name: 'Sentry',
    category: 'monitoring',
    what: 'Reports errors from the page to the developers',
    signals: [host('sentry.io'), host('sentry-cdn.com')],
  },
  {
    id: 'datadog',
    name: 'Datadog',
    category: 'monitoring',
    what: 'Tracks errors and speed of the page',
    signals: [
      host('datadoghq.com'),
      host('datadoghq.eu'),
      host('browser-intake-datadoghq.com'),
      host('datadoghq-browser-agent.com'),
    ],
  },
  {
    id: 'new-relic',
    name: 'New Relic',
    category: 'monitoring',
    what: 'Tracks errors and speed of the page',
    signals: [host('nr-data.net'), host('js-agent.newrelic.com')],
  },
  {
    id: 'logrocket',
    name: 'LogRocket',
    category: 'monitoring',
    what: 'Records sessions to replay errors',
    signals: [host('lr-ingest.io'), host('logrocket.io')],
  },
  {
    id: 'bugsnag',
    name: 'Bugsnag',
    category: 'monitoring',
    what: 'Reports errors from the page to the developers',
    signals: [host('bugsnag.com')],
  },
  {
    id: 'rollbar',
    name: 'Rollbar',
    category: 'monitoring',
    what: 'Reports errors from the page to the developers',
    signals: [host('rollbar.com')],
  },
];
