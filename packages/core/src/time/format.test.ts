import { describe, expect, it } from 'vitest';
import { formatUtc, readableTime } from './format';

describe('formatUtc', () => {
  it('writes a moment for people, in UTC', () => {
    expect(formatUtc(Date.parse('2026-12-12T08:51:27.484Z'))).toBe('Dec 12, 2026, 08:51:27 UTC');
  });

  it('pads single digits and keeps midnight', () => {
    expect(formatUtc(Date.parse('2027-01-05T00:03:09Z'))).toBe('Jan 5, 2027, 00:03:09 UTC');
  });

  it('says so when the time is not a time', () => {
    expect(formatUtc(Number.NaN)).toBe('an unknown time');
  });

  it('makes a time inside a message readable, and leaves other text alone', () => {
    expect(readableTime('2026-12-12T08:51:27Z')).toBe('Dec 12, 2026, 08:51:27 UTC');
    expect(readableTime('soon')).toBe('soon');
  });
});
