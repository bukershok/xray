import { describe, expect, it } from 'vitest';
import { FIXTURES, loadFixture } from '../../test/fixtures';
import type { Exchange, Recording } from '../model';
import { detectTech, TECH_CATEGORY_LABEL, type TechCategory } from '.';

const base = loadFixture('saml-prod-working');
const SECRET = 'PLANTED-SECRET-VALUE';

interface Spec {
  url: string;
  type?: string;
  headers?: Record<string, string>;
  set?: string[];
  sent?: string[];
}

function exchangeOf(spec: Spec, i: number): Exchange {
  return {
    ...base.exchanges[0]!,
    id: `x${i}`,
    requestId: `x${i}`,
    url: spec.url,
    resourceType: spec.type ?? 'Document',
    response: { status: 200, statusText: 'OK', headers: spec.headers ?? {} },
    cookiesSet: (spec.set ?? []).map((name) => ({
      name,
      value: SECRET,
      attributes: {},
      blockedReasons: [],
    })),
    cookiesSent: (spec.sent ?? []).map((name) => ({
      name,
      value: SECRET,
      domain: 'example.com',
      path: '/',
      httpOnly: false,
      secure: true,
      blockedReasons: [],
    })),
  };
}

const recordingOf = (...specs: Spec[]): Recording => ({
  ...base,
  exchanges: specs.map(exchangeOf),
});

const idsOf = (rec: Recording) => detectTech(rec).items.map((h) => h.id);

describe('detectTech on the lab recordings', () => {
  // The lab is a plain Node.js server on local hosts: only the HTTPS page sends HSTS.
  const EXPECTED: Partial<Record<(typeof FIXTURES)[number], string[]>> = {
    'tls-secure-page': ['hsts'],
  };

  it.each(FIXTURES)('%s finds nothing false', (name) => {
    expect(idsOf(loadFixture(name))).toEqual(EXPECTED[name] ?? []);
  });
});

describe('detectTech does not guess', () => {
  it('reads server: nginx as nginx only, not Apache or OpenResty', () => {
    expect(idsOf(recordingOf({ url: 'https://a.example/', headers: { server: 'nginx' } }))).toEqual(
      ['nginx'],
    );
  });

  it('reads Apache-Coyote as Tomcat, not the Apache web server', () => {
    const rec = recordingOf({
      url: 'https://a.example/',
      headers: { server: 'Apache-Coyote/1.1' },
    });
    expect(idsOf(rec)).toEqual(['tomcat']);
  });

  it.each([
    'https://notstripe.example/v3/',
    'https://stripe.com.evil.example/',
    'https://mystripe.com/',
  ])('does not see Stripe in %s', (url) => {
    expect(idsOf(recordingOf({ url, type: 'Script' }))).not.toContain('stripe');
  });

  it.each([
    ['react', 'https://a.example/js/preact.min.js'],
    ['vue', 'https://a.example/js/revenue.js'],
    ['angularjs', 'https://a.example/js/triangular.js'],
    ['jquery', 'https://a.example/js/myjquery.js'],
  ])('does not see %s in %s', (id, url) => {
    expect(idsOf(recordingOf({ url, type: 'Script' }))).not.toContain(id);
  });

  it('needs a script or style file for a library name in the address', () => {
    expect(
      idsOf(recordingOf({ url: 'https://a.example/blog/jquery.min.js', type: 'Document' })),
    ).toEqual([]);
  });

  it('does not call a lone sessionid cookie Django', () => {
    expect(idsOf(recordingOf({ url: 'https://a.example/', sent: ['sessionid'] }))).toEqual([]);
  });

  it('tells gtag.js (Google Analytics) apart from Google Tag Manager', () => {
    const rec = recordingOf({
      url: 'https://www.googletagmanager.com/gtag/js?id=G-1',
      type: 'Script',
    });
    expect(idsOf(rec)).toEqual(['google-analytics']);
  });

  it('skips addresses without a host', () => {
    const rec = recordingOf(
      { url: 'data:text/plain,hello', headers: { server: 'nginx' } },
      { url: 'about:blank', headers: { 'cf-ray': '1' } },
    );
    expect(detectTech(rec).items).toEqual([]);
  });
});

describe('detectTech report', () => {
  it('joins every exchange and host that showed a technology, keeping the first evidence', () => {
    const rec = recordingOf(
      { url: 'https://www.example.com/', headers: { 'cf-ray': SECRET } },
      { url: 'https://api.example.com:8443/x', headers: { 'cf-ray': SECRET } },
      { url: 'https://api.example.com:8443/y', headers: { 'cf-ray': SECRET } },
    );
    const [hit] = detectTech(rec).items;
    expect(hit).toMatchObject({
      id: 'cloudflare',
      name: 'Cloudflare',
      category: 'cdn',
      evidence: 'Header cf-ray on www.example.com',
      exchangeIds: ['x0', 'x1', 'x2'],
      hosts: ['www.example.com', 'api.example.com:8443'],
      confidence: 'certain',
    });
    expect(hit?.version).toBeUndefined();
  });

  it('is certain once any certain signal is seen', () => {
    const weak: Spec = { url: 'https://a.example/', headers: { 'x-served-by': 'cache-lhr1-LHR' } };
    const strong: Spec = { url: 'https://a.example/', headers: { 'x-fastly-request-id': '1' } };
    expect(detectTech(recordingOf(weak)).items[0]?.confidence).toBe('likely');
    expect(detectTech(recordingOf(weak, strong)).items[0]?.confidence).toBe('certain');
  });

  it('shows cookie names, never values, and hides the variable part of a name', () => {
    const rec = recordingOf(
      { url: 'https://blog.example/', set: ['wordpress_logged_in_5f2a9c'] },
      { url: 'https://blog.example/', sent: ['PHPSESSID'] },
    );
    const evidence = detectTech(rec).items.map((h) => h.evidence);
    expect(evidence).toEqual([
      'Cookie PHPSESSID sent to blog.example',
      'Cookie wordpress_… set by blog.example',
    ]);
    expect(evidence.join(' ')).not.toContain(SECRET);
  });

  it('shows only the matched part of a file address, not ids or tokens around it', () => {
    const rec = recordingOf(
      { url: 'https://unpkg.com/react@18.2.0/umd/react.production.min.js', type: 'Script' },
      { url: `https://www.example.com/_next/static/${SECRET}/main.js`, type: 'Script' },
    );
    const evidence = Object.fromEntries(detectTech(rec).items.map((h) => [h.id, h.evidence]));
    expect(evidence['react']).toBe('Script /react@18.2.0/ on unpkg.com');
    expect(evidence['nextjs']).toBe('Script /_next/ on www.example.com');
  });

  it('sorts by category order, then by name', () => {
    const rec = recordingOf(
      { url: 'https://js.stripe.com/v3/', type: 'Script' },
      { url: 'https://a.example/', headers: { server: 'nginx', 'cf-ray': '1' } },
      { url: 'https://fonts.googleapis.com/css', type: 'Stylesheet' },
      { url: 'https://a.example/', headers: { 'x-varnish': '1', 'x-amz-cf-id': '1' } },
    );
    expect(idsOf(rec)).toEqual([
      'nginx',
      'varnish',
      'cloudfront',
      'cloudflare',
      'stripe',
      'google-fonts',
    ]);
  });

  it('has a label for every category', () => {
    const categories: TechCategory[] = ['server', 'cdn', 'hosting', 'framework', 'library'];
    for (const c of categories) expect(TECH_CATEGORY_LABEL[c]).toBeTruthy();
    expect(Object.keys(TECH_CATEGORY_LABEL)).toHaveLength(13);
  });
});
