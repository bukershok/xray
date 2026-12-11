import { describe, expect, it } from 'vitest';
import { TECH_CATEGORY_LABEL } from '../categories';
import type { Signal } from '../types';
import { FINGERPRINTS } from '.';

const MIN_FINGERPRINTS = 60;

const regexesOf = (s: Signal): RegExp[] => {
  if (s.kind === 'header') return s.value ? [s.value] : [];
  if (s.kind === 'cookie' || s.kind === 'hostPattern' || s.kind === 'path') return [s.test];
  return [];
};

/** Header names and hosts, which are compared to lower-case text. */
const namesOf = (s: Signal): string[] => {
  if (s.kind === 'header') return [s.name];
  if (s.kind === 'headerPrefix') return [s.prefix];
  if (s.kind === 'host') return [s.suffix];
  if (s.kind === 'path' && s.host) return [s.host];
  return [];
};

describe('fingerprint data', () => {
  it(`has at least ${MIN_FINGERPRINTS} technologies with unique ids`, () => {
    const ids = FINGERPRINTS.map((f) => f.id);
    expect(ids.length).toBeGreaterThanOrEqual(MIN_FINGERPRINTS);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every technology a known category, a name, a description and a signal', () => {
    for (const fp of FINGERPRINTS) {
      expect(TECH_CATEGORY_LABEL[fp.category], fp.id).toBeTruthy();
      expect(fp.name.trim(), fp.id).not.toBe('');
      expect(fp.what.trim(), fp.id).not.toBe('');
      expect(fp.signals.length, fp.id).toBeGreaterThan(0);
    }
  });

  it('writes header names and hosts in lower case, as the recording stores them', () => {
    for (const fp of FINGERPRINTS) {
      for (const text of fp.signals.flatMap(namesOf)) {
        expect(text, fp.id).toBe(text.toLowerCase());
        expect(text.startsWith('.'), fp.id).toBe(false);
      }
    }
  });

  it('uses no global or sticky patterns, which would keep state between calls', () => {
    for (const fp of FINGERPRINTS) {
      for (const re of fp.signals.flatMap(regexesOf)) {
        expect(re.global || re.sticky, fp.id).toBe(false);
      }
    }
  });
});
