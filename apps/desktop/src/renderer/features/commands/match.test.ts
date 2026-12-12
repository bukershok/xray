import { describe, expect, it } from 'vitest';
import { matchScore } from './match';

describe('matchScore', () => {
  it('matches everything when the search is empty', () => {
    expect(matchScore('  ', 'Story')).toBe(0);
  });

  it('ranks a start above a word start above letters in order', () => {
    const start = matchScore('sec', 'Security')!;
    const word = matchScore('clock', 'Security: Session clock')!;
    const loose = matchScore('scl', 'Security: Session clock')!;
    expect(start).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(loose);
  });

  it('finds every searched word at a word start', () => {
    expect(matchScore('sec cl', 'Security: Session clock')).not.toBeNull();
    expect(matchScore('copy tick', 'Copy for a ticket')).not.toBeNull();
  });

  it('ignores case', () => {
    expect(matchScore('APIS', 'Go to APIs')).not.toBeNull();
  });

  it('refuses letters out of order', () => {
    expect(matchScore('kcol', 'Session clock')).toBeNull();
    expect(matchScore('zzz', 'Story')).toBeNull();
  });
});
