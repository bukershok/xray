import { describe, expect, it } from 'vitest';
import { MAX_VIDEO_BYTES, saveVideoInput } from './ipc';

const WEBM_HEADER = [0x1a, 0x45, 0xdf, 0xa3];

function webm(size: number): Uint8Array {
  const data = new Uint8Array(size);
  data.set(WEBM_HEADER);
  return data;
}

describe('saveVideoInput', () => {
  it('accepts a WebM video with a name', () => {
    const input = { suggestedName: 'login flow', data: webm(64) };
    expect(saveVideoInput.parse(input)).toEqual(input);
  });

  it('accepts a video of exactly the largest size', () => {
    expect(
      saveVideoInput.safeParse({ suggestedName: 'a', data: webm(MAX_VIDEO_BYTES) }).success,
    ).toBe(true);
  });

  it('rejects a video over the largest size', () => {
    const result = saveVideoInput.safeParse({
      suggestedName: 'a',
      data: webm(MAX_VIDEO_BYTES + 1),
    });
    expect(result.success).toBe(false);
  });

  it('rejects bytes that are not a WebM video', () => {
    const text = new TextEncoder().encode('#!/bin/sh\nrm -rf ~\n');
    expect(saveVideoInput.safeParse({ suggestedName: 'a', data: text }).success).toBe(false);
    expect(saveVideoInput.safeParse({ suggestedName: 'a', data: new Uint8Array(0) }).success).toBe(
      false,
    );
  });

  it('rejects wrong types', () => {
    const bad = [
      { suggestedName: 'a', data: [...WEBM_HEADER] },
      { suggestedName: 'a', data: 'GkXfow==' },
      { suggestedName: 'a', data: webm(8).buffer },
      { suggestedName: 7, data: webm(8) },
      { data: webm(8) },
      { suggestedName: 'a' },
      null,
    ];
    for (const input of bad) expect(saveVideoInput.safeParse(input).success).toBe(false);
  });

  it('rejects an empty or too long name, and never takes a path', () => {
    expect(saveVideoInput.safeParse({ suggestedName: '', data: webm(8) }).success).toBe(false);
    const long = 'x'.repeat(201);
    expect(saveVideoInput.safeParse({ suggestedName: long, data: webm(8) }).success).toBe(false);
    const withPath = { suggestedName: 'a', data: webm(8), path: '/etc/passwd' };
    expect(saveVideoInput.parse(withPath)).not.toHaveProperty('path');
  });
});
