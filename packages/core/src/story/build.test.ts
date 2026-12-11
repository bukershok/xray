import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../test/fixtures';
import { buildStory } from './build';

describe('buildStory', () => {
  it('tells the failing login as plain steps and finds the loop', () => {
    const story = buildStory(loadFixture('saml-loop-staging'));
    expect(story.steps[0]!.title).toBe('Opened localhost:4100/dashboard');
    expect(story.steps.some((s) => s.kind === 'saml-request' && s.role === 'login')).toBe(true);
    expect(story.steps.some((s) => s.kind === 'sign-in')).toBe(true);
    expect(story.steps.some((s) => s.kind === 'saml-response')).toBe(true);
    expect(story.loop).toBeDefined();
    expect(story.loop!.times).toBeGreaterThanOrEqual(2);
    expect(story.steps.filter((s) => s.repeatOf).length).toBeGreaterThan(0);
    expect(
      story.steps.some((s) => s.notes.some((n) => n.tone === 'bad' && n.text.includes('sid'))),
    ).toBe(true);
  });

  it('finds no loop in the working login', () => {
    const story = buildStory(loadFixture('saml-prod-working'));
    expect(story.loop).toBeUndefined();
    expect(story.steps.at(-1)!.status).toBe(200);
    expect(story.steps.every((s) => !s.problem)).toBe(true);
  });

  it('does not call a typo then the right password a loop', () => {
    const story = buildStory(loadFixture('sso-subdomain-working'));
    const posts = story.steps.filter((s) => s.method === 'POST');
    expect(posts.map((s) => s.status)).toEqual([303, 302]);
    expect(story.loop).toBeUndefined();
    expect(story.steps.every((s) => !s.repeatOf && !s.problem)).toBe(true);
  });

  it('finds the loop when the app never receives the sign-in cookie', () => {
    const story = buildStory(loadFixture('sso-subdomain-broken'));
    expect(story.loop?.times).toBeGreaterThanOrEqual(3);
  });

  it('does not mark cookies for another host or path as a problem on their own', () => {
    const story = buildStory(loadFixture('sso-subdomain-working'));
    const notes = story.steps.flatMap((s) => s.notes.filter((n) => n.tone === 'bad'));
    expect(notes).toEqual([]);
  });

  it('keeps notable background calls and drops the rest', () => {
    const story = buildStory(loadFixture('cors-missing-header'));
    expect(story.steps.map((s) => s.kind)).toEqual(['open', 'call']);
    expect(story.steps[1]!.problem).toBe(true);
  });
});
