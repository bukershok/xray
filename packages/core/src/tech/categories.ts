import type { TechCategory } from './types';

/** Report order: the site's own stack first, then the services it calls. */
export const TECH_CATEGORY_ORDER: readonly TechCategory[] = [
  'server',
  'cdn',
  'hosting',
  'framework',
  'library',
  'analytics',
  'monitoring',
  'security',
  'payments',
  'support',
  'fonts',
  'ads',
  'other',
];

export const TECH_CATEGORY_LABEL: Record<TechCategory, string> = {
  server: 'Web server',
  cdn: 'CDN',
  hosting: 'Hosting',
  framework: 'Framework',
  library: 'Library',
  analytics: 'Analytics',
  monitoring: 'Error and speed monitoring',
  security: 'Security and login',
  payments: 'Payments',
  support: 'Customer support',
  fonts: 'Fonts and icons',
  ads: 'Advertising',
  other: 'Other',
};
