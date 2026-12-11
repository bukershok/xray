import { describe, expect, it } from 'vitest';
import { describeLifetime } from './cookies';

describe('describeLifetime', () => {
  it('reads like a person would say it', () => {
    expect(describeLifetime(20 * 60)).toBe('20 minutes');
    expect(describeLifetime(3600)).toBe('1 hour');
    expect(describeLifetime(86400)).toBe('1 day');
    expect(describeLifetime(400 * 86400)).toBe('1 year');
    expect(describeLifetime(-100_000)).toBe('already expired');
    expect(describeLifetime(null)).toBe('until the browser closes');
  });
});
