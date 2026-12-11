import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { analyze } from '../findings';

describe('imported files with odd data', () => {
  it('explains a page whose address cannot be read, without failing', () => {
    const rec = loadFixture('saml-prod-working');
    const first = { ...rec.exchanges[0]!, url: 'not a url' };
    const analysis = analyze({ ...rec, exchanges: [first, ...rec.exchanges.slice(1)] });
    expect(analysis.story.steps[0]?.title).toBeTruthy();
  });
});
