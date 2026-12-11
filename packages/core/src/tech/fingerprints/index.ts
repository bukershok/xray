import type { Fingerprint } from '../types';
import { ANALYTICS } from './analytics';
import { CDN_HOSTING } from './cdn-hosting';
import { EXPERIMENTS } from './experiments';
import { FONTS_LIBRARIES } from './fonts-libraries';
import { FRAMEWORKS } from './frameworks';
import { MONITORING } from './monitoring';
import { PAYMENTS } from './payments';
import { PROTOCOLS } from './protocols';
import { SECURITY } from './security';
import { SERVERS } from './servers';
import { SUPPORT } from './support';

/** Every known technology. Add one by adding an entry to its category file. */
export const FINGERPRINTS: readonly Fingerprint[] = [
  ...SERVERS,
  ...PROTOCOLS,
  ...CDN_HOSTING,
  ...FRAMEWORKS,
  ...FONTS_LIBRARIES,
  ...ANALYTICS,
  ...MONITORING,
  ...SECURITY,
  ...PAYMENTS,
  ...SUPPORT,
  ...EXPERIMENTS,
];
