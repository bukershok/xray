import { cookie, host } from '../signals';
import type { Fingerprint } from '../types';

export const PAYMENTS: readonly Fingerprint[] = [
  {
    id: 'stripe',
    name: 'Stripe',
    category: 'payments',
    what: 'Card payments',
    signals: [
      host('stripe.com'),
      host('stripe.network'),
      cookie('__stripe_mid'),
      cookie('__stripe_sid'),
    ],
  },
  {
    id: 'paypal',
    name: 'PayPal',
    category: 'payments',
    what: 'Online payments',
    signals: [host('paypal.com'), host('paypalobjects.com')],
  },
  {
    id: 'braintree',
    name: 'Braintree',
    category: 'payments',
    what: 'Card payments from PayPal',
    signals: [host('braintreegateway.com'), host('braintree-api.com')],
  },
  {
    id: 'adyen',
    name: 'Adyen',
    category: 'payments',
    what: 'Card payments',
    signals: [host('adyen.com')],
  },
  {
    id: 'square',
    name: 'Square',
    category: 'payments',
    what: 'Card payments',
    signals: [host('squareup.com'), host('squarecdn.com')],
  },
  {
    id: 'klarna',
    name: 'Klarna',
    category: 'payments',
    what: 'Buy now, pay later',
    signals: [host('klarna.com'), host('klarnacdn.net')],
  },
  {
    id: 'google-pay',
    name: 'Google Pay',
    category: 'payments',
    what: 'Payments with a Google account',
    signals: [host('pay.google.com')],
  },
];
