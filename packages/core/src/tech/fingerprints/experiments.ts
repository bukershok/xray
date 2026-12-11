import { host } from '../signals';
import type { Fingerprint } from '../types';

export const EXPERIMENTS: readonly Fingerprint[] = [
  {
    id: 'launchdarkly',
    name: 'LaunchDarkly',
    category: 'other',
    what: 'Turns features on and off for some users',
    signals: [host('launchdarkly.com')],
  },
  {
    id: 'optimizely',
    name: 'Optimizely',
    category: 'other',
    what: 'Tests different page versions on visitors',
    signals: [host('optimizely.com')],
  },
  {
    id: 'vwo',
    name: 'VWO',
    category: 'other',
    what: 'Tests different page versions on visitors',
    signals: [host('visualwebsiteoptimizer.com')],
  },
  {
    id: 'statsig',
    name: 'Statsig',
    category: 'other',
    what: 'Turns features on and off and runs tests',
    signals: [host('statsig.com')],
  },
];
