import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import type { Exchange, Recording } from '../model';
import { detectTech } from '.';

const base = loadFixture('saml-prod-working');
const SECRET = 'PLANTED-SECRET-VALUE';

interface Spec {
  url: string;
  type?: string;
  headers?: Record<string, string>;
  set?: string[];
  sent?: string[];
}

/** A hand-made exchange on top of a real one, so every field the model needs is present. */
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

const page = (headers: Record<string, string>): Spec => ({
  url: 'https://www.example.com/',
  headers,
});
const script = (url: string): Spec => ({ url, type: 'Script' });
const style = (url: string): Spec => ({ url, type: 'Stylesheet' });
const request = (url: string): Spec => ({ url, type: 'Fetch' });

/** [technology id, exchange that shows it, version it states] */
const CASES: [string, Spec, string?][] = [
  ['nginx', page({ server: 'nginx/1.25.3' }), '1.25.3'],
  ['apache', page({ server: 'Apache/2.4.41 (Ubuntu)' }), '2.4.41'],
  ['tomcat', page({ server: 'Apache-Coyote/1.1' })],
  ['iis', page({ server: 'Microsoft-IIS/10.0' }), '10.0'],
  ['litespeed', page({ server: 'LiteSpeed' })],
  ['openresty', page({ server: 'openresty/1.21.4.1' }), '1.21.4.1'],
  ['envoy', page({ 'x-envoy-upstream-service-time': '12' })],
  ['gunicorn', page({ server: 'gunicorn' })],
  ['varnish', page({ via: '1.1 varnish (Varnish/6.0)' })],
  ['http3', page({ 'alt-svc': 'h3=":443"; ma=86400' })],
  ['hsts', page({ 'strict-transport-security': 'max-age=31536000; includeSubDomains' })],
  ['csp', page({ 'content-security-policy': "default-src 'self'" })],
  ['cloudflare', page({ 'cf-ray': SECRET })],
  ['cloudfront', page({ 'x-amz-cf-id': SECRET })],
  ['fastly', page({ 'x-served-by': 'cache-lhr7321-LHR' })],
  ['akamai', page({ 'x-akamai-transformed': '9 - 0 pmb=mRUM,1' })],
  ['vercel', page({ 'x-vercel-id': SECRET })],
  ['netlify', page({ 'x-nf-request-id': SECRET })],
  ['github-pages', request('https://octo.github.io/')],
  ['heroku', page({ via: '1.1 vegur' })],
  ['aws-elb', { url: 'https://www.example.com/', set: ['AWSALB'] }],
  ['aws-s3', request('https://my-bucket.s3.eu-west-1.amazonaws.com/logo.png')],
  ['aws-api-gateway', page({ 'x-amzn-apigw-id': SECRET })],
  ['azure', request('https://shop.azurewebsites.net/')],
  ['google-cloud', request('https://my-app.appspot.com/')],
  ['firebase', request('https://my-app.firebaseapp.com/__/auth/handler')],
  ['php', page({ 'x-powered-by': 'PHP/8.2.1' }), '8.2.1'],
  ['aspnet', page({ 'x-aspnet-version': '4.0.30319' }), '4.0.30319'],
  ['java-servlet', { url: 'https://www.example.com/', set: ['JSESSIONID'] }],
  ['express', page({ 'x-powered-by': 'Express' })],
  ['laravel', { url: 'https://www.example.com/', set: ['laravel_session'] }],
  ['rails', { url: 'https://www.example.com/', set: ['_shop_session'] }],
  ['django', { url: 'https://www.example.com/', sent: ['csrftoken', 'sessionid'] }],
  ['nextjs', script('https://www.example.com/_next/static/chunks/main.js')],
  ['nuxt', script('https://www.example.com/_nuxt/entry.js')],
  ['wordpress', style('https://www.example.com/wp-content/themes/blog/style.css')],
  ['drupal', page({ 'x-generator': 'Drupal 10 (https://www.drupal.org)' }), '10'],
  ['shopify', page({ 'x-shopify-stage': 'production' })],
  ['react', script('https://unpkg.com/react@18.2.0/umd/react.production.min.js'), '18.2.0'],
  ['vue', script('https://cdn.jsdelivr.net/npm/vue@3.4.21/dist/vue.global.prod.js'), '3.4.21'],
  ['angularjs', script('https://ajax.googleapis.com/ajax/libs/angularjs/1.8.2/angular.min.js')],
  ['jquery', script('https://code.jquery.com/jquery-3.7.1.min.js'), '3.7.1'],
  ['bootstrap', style('https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css')],
  ['tailwind', script('https://cdn.tailwindcss.com/')],
  ['jsdelivr', script('https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.min.js')],
  ['unpkg', script('https://unpkg.com/htmx.org@1.9.10')],
  ['htmx', script('https://unpkg.com/htmx.org@1.9.10'), '1.9.10'],
  ['cdnjs', script('https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.21/lodash.min.js')],
  ['google-fonts', style('https://fonts.googleapis.com/css2?family=Inter')],
  ['adobe-fonts', style('https://use.typekit.net/abc1234.css')],
  ['google-tag-manager', script('https://www.googletagmanager.com/gtm.js?id=GTM-ABC123')],
  ['google-analytics', script('https://www.googletagmanager.com/gtag/js?id=G-ABC123')],
  ['google-analytics', { url: 'https://www.example.com/', sent: ['_ga'] }],
  ['segment', script('https://cdn.segment.com/analytics.js/v1/key/analytics.min.js')],
  ['hotjar', script('https://static.hotjar.com/c/hotjar-1.js?sv=6')],
  ['mixpanel', request('https://api-js.mixpanel.com/track/')],
  ['amplitude', request('https://api2.amplitude.com/2/httpapi')],
  ['fullstory', script('https://edge.fullstory.com/s/fs.js')],
  ['meta-pixel', { url: 'https://www.example.com/', sent: ['_fbp'] }],
  ['google-ads', request('https://googleads.g.doubleclick.net/pagead/viewthroughconversion/1')],
  ['sentry', request('https://o12345.ingest.sentry.io/api/1/envelope/')],
  ['datadog', request('https://browser-intake-datadoghq.com/api/v2/rum')],
  ['new-relic', request('https://bam.nr-data.net/1/abc')],
  ['recaptcha', script('https://www.google.com/recaptcha/api.js')],
  ['hcaptcha', script('https://js.hcaptcha.com/1/api.js')],
  ['turnstile', script('https://challenges.cloudflare.com/turnstile/v0/api.js')],
  ['cloudflare-bot-management', { url: 'https://www.example.com/', set: ['__cf_bm'] }],
  ['okta', request('https://acme.okta.com/oauth2/v1/authorize')],
  ['stripe', script('https://js.stripe.com/v3/')],
  ['paypal', script('https://www.paypal.com/sdk/js?client-id=abc')],
  ['intercom', script('https://widget.intercom.io/widget/abc123')],
  ['zendesk', script('https://static.zdassets.com/ekr/snippet.js')],
  ['launchdarkly', request('https://app.launchdarkly.com/sdk/evalx/abc/contexts/xyz')],
  ['optimizely', script('https://cdn.optimizely.com/js/12345.js')],
];

describe('detectTech finds each technology from one small exchange', () => {
  it.each(CASES)('%s', (id, spec, version) => {
    const hit = detectTech(recordingOf(spec)).items.find((h) => h.id === id);
    expect(hit, id).toBeDefined();
    expect(hit?.exchangeIds).toEqual(['x0']);
    expect(hit?.evidence).not.toContain(SECRET);
    if (version) expect(hit?.version).toBe(version);
  });

  it('covers many technologies', () => {
    expect(new Set(CASES.map(([id]) => id)).size).toBeGreaterThanOrEqual(60);
  });
});
