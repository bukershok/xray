import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { fromShareFile, toShareFile, ShareFileError } from './file';

describe('share file', () => {
  it('round-trips a recording as a masked copy', () => {
    const { text } = toShareFile(loadFixture('cors-missing-header'));
    const file = fromShareFile(text);
    expect(file.recording.masked).toBe(true);
    expect(file.recording.exchanges.length).toBeGreaterThan(0);
  });

  it('explains what is wrong with a file that is not a recording', () => {
    expect(() => fromShareFile('not json')).toThrow(ShareFileError);
    expect(() => fromShareFile('{"format":"other"}')).toThrow(/not an Xray recording/);
  });
});
