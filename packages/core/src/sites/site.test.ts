import { describe, expect, it } from 'vitest';
import { registrableDomain, siteOf } from './site';

describe('sites', () => {
  it('treats country suffixes as public, so two companies are two sites', () => {
    expect(registrableDomain('shop.com.sg')).toBe('shop.com.sg');
    expect(siteOf('https://idp.com.sg/login')).not.toBe(siteOf('https://shop.com.sg/'));
    expect(registrableDomain('accounts.google.co.il')).toBe('google.co.il');
    expect(registrableDomain('app.acme.test')).toBe('acme.test');
  });
});
