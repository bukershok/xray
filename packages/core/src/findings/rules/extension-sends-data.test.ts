import { describe, expect, it } from 'vitest';
import { exchange, page, recordingOf } from '../../../test/exchanges';
import { loadFixture, type FixtureName } from '../../../test/fixtures';
import type { Recording } from '../../model';
import { analyze } from '../run';

const RULE = 'extension-sends-data';
const found = (rec: Recording) => analyze(rec).findings.filter((f) => f.ruleId === RULE);
const findingsOf = (name: FixtureName) => found(loadFixture(name));

describe('extension-sends-data', () => {
  it('fires when an extension sends the page address and a session cookie to another site', () => {
    const [f, ...rest] = findingsOf('extension-leaky');
    expect(rest).toEqual([]);
    expect(f?.title).toBe('An extension sent page data to another site: stats.other.test:4200');
    expect(f?.confidence).toBe('certain');
    expect(f?.explanation).toContain('The extension "Lab extension: leaky"');
    expect(f?.evidence).toContain('the address of the page');
    // Read by the extension's background with the cookies permission, not by the page.
    expect(f?.evidence).toMatch(/the \w+ cookie/);
  });

  it('stays silent when an extension only talks to the site of the page', () => {
    const rec = loadFixture('extension-quiet');
    expect(rec.extensionExchanges?.length).toBeGreaterThan(0);
    expect(found(rec)).toEqual([]);
  });

  it('keeps what the extension sent out of the requests of the site', () => {
    const rec = loadFixture('extension-leaky');
    expect(rec.exchanges.some((ex) => ex.extension)).toBe(false);
    expect(rec.exchanges.some((ex) => ex.url.includes('stats.other.test'))).toBe(false);
    expect(new Set(rec.extensionExchanges?.map((ex) => ex.extension?.via))).toEqual(
      new Set(['background', 'page']),
    );
  });

  it('leaves a request with the page as the page made it, when an extension only wraps fetch', () => {
    const rec = loadFixture('extension-wrapper');
    expect(rec.extensionExchanges).toBeUndefined();
    expect(rec.exchanges.some((ex) => ex.extension)).toBe(false);
    expect(rec.exchanges.filter((ex) => ex.url.includes('/api/')).length).toBe(2);
    expect(found(rec)).toEqual([]);
  });

  it('finds the same sign-in loop with a leaky extension in the browser', () => {
    const ids = (name: FixtureName) =>
      analyze(loadFixture(name))
        // The lab began to send X-Frame-Options after the older recording was made.
        .findings.filter((f) => f.ruleId !== RULE && f.ruleId !== 'clickjacking')
        .map((f) => f.ruleId);
    expect(ids('extension-leaky-loop')).toEqual(ids('saml-loop-staging'));
    expect(analyze(loadFixture('extension-leaky-loop')).story.loop).toEqual(
      analyze(loadFixture('saml-loop-staging')).story.loop,
    );
  });

  describe('with only the last line of each call stack', () => {
    it('says "likely", and leaves the request among those of the site', () => {
      const rec = loadFixture('extension-leaky-top');
      expect(rec.exchanges.some((ex) => ex.extension?.via === 'page')).toBe(true);
      const [f] = found(rec);
      expect(f?.confidence).toBe('likely');
      expect(f?.title).toMatch(/^An extension likely sent page data to another site/);
    });

    it('pins nothing on an extension that looks like a fetch wrapper', () => {
      const rec = loadFixture('extension-wrapper-top');
      expect(rec.exchanges.some((ex) => ex.extension)).toBe(true);
      expect(found(rec)).toEqual([]);
    });

    it('pins nothing on a wrapper when the page itself reports its address to analytics', () => {
      const APP = 'https://shop.example/cart?step=2';
      const wrapper = { id: 'a'.repeat(32), via: 'page' as const, certain: false };
      const rec = recordingOf(APP, [
        page(APP),
        exchange({ url: 'https://shop.example/api/cart', extension: wrapper }),
        exchange({
          url: 'https://stats.example/collect',
          method: 'POST',
          postData: JSON.stringify({ page: APP }),
          extension: wrapper,
        }),
      ]);
      expect(found(rec)).toEqual([]);
    });
  });
});
