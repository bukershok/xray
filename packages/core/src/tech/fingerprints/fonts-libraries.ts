import { CODE_FILES, host, libraryFile, libraryPackage, path, VERSION } from '../signals';
import type { Fingerprint } from '../types';

export const FONTS_LIBRARIES: readonly Fingerprint[] = [
  {
    id: 'jquery',
    name: 'jQuery',
    category: 'library',
    what: 'Older helper library for web pages',
    signals: [libraryPackage('jquery'), libraryFile('jquery'), host('code.jquery.com')],
  },
  {
    id: 'bootstrap',
    name: 'Bootstrap',
    category: 'library',
    what: 'Ready-made page styles and parts',
    signals: [
      libraryPackage('bootstrap'),
      libraryFile('bootstrap'),
      libraryFile('bootstrap.bundle'),
      libraryFile('bootstrap', 'css'),
    ],
  },
  {
    id: 'tailwind',
    name: 'Tailwind CSS',
    category: 'library',
    what: 'Page style toolkit',
    signals: [
      host('cdn.tailwindcss.com'),
      libraryPackage('tailwindcss'),
      libraryFile('tailwind', 'css'),
    ],
  },
  {
    id: 'lodash',
    name: 'Lodash',
    category: 'library',
    what: 'Helper library for JavaScript',
    signals: [libraryPackage('lodash'), libraryFile('lodash')],
  },
  {
    id: 'htmx',
    name: 'htmx',
    category: 'library',
    what: 'Library that updates pages from the server',
    signals: [libraryPackage('htmx.org'), libraryFile('htmx')],
  },
  {
    id: 'alpinejs',
    name: 'Alpine.js',
    category: 'library',
    what: 'Small library for page behaviour',
    signals: [libraryPackage('alpinejs')],
  },
  {
    id: 'google-fonts',
    name: 'Google Fonts',
    category: 'fonts',
    what: 'Free web fonts from Google',
    signals: [host('fonts.googleapis.com'), host('fonts.gstatic.com')],
  },
  {
    id: 'adobe-fonts',
    name: 'Adobe Fonts (Typekit)',
    category: 'fonts',
    what: 'Web fonts from Adobe',
    signals: [host('use.typekit.net'), host('p.typekit.net')],
  },
  {
    id: 'font-awesome',
    name: 'Font Awesome',
    category: 'fonts',
    what: 'Icon set',
    signals: [
      host('use.fontawesome.com'),
      host('kit.fontawesome.com'),
      path(new RegExp(`/font-awesome/${VERSION}/`, 'i'), { types: CODE_FILES }),
      path(/\/@fortawesome\//i, { types: CODE_FILES }),
    ],
  },
];
