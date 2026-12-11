import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { compareRecordings } from './compare';
import { align } from './align';

describe('align', () => {
  it('matches common steps and marks gaps', () => {
    expect(align(['a', 'b', 'c'], ['a', 'c'])).toEqual([
      [0, 0],
      [1, undefined],
      [2, 1],
    ]);
  });
});

describe('compareRecordings', () => {
  const staging = loadFixture('saml-loop-staging');
  const prod = loadFixture('saml-prod-working');
  const result = compareRecordings(staging, prod);

  it('pairs the two app hosts and the shared login provider', () => {
    expect(result.hosts).toEqual(
      expect.arrayContaining([
        { a: 'localhost:4100', b: 'localhost:4101' },
        { a: '127.0.0.1:4200', b: '127.0.0.1:4200' },
      ]),
    );
  });

  it('finds the SameSite setting as the first difference', () => {
    expect(result.first?.label).toBe('Cookie sid: SameSite');
    expect(result.first?.a).toBe('Strict');
    expect(result.first?.b).toBe('Lax');
  });

  it('ranks cookie state above flow differences and reports the loop once', () => {
    expect(result.differences[0]!.weight).toBe(3);
    expect(result.differences.filter((d) => d.kind === 'loop')).toHaveLength(1);
    expect(result.differences.some((d) => d.label === 'Cookie sid sent' && d.b === 'sent')).toBe(
      true,
    );
  });

  it('finds nothing when a recording is compared with itself', () => {
    const same = compareRecordings(prod, prod);
    expect(same.differences).toEqual([]);
  });
});
