import type { Story } from '../story';

/**
 * Pairs hosts of two recordings by role (app, login provider, other) and order of first appearance,
 * so staging and production can be compared even though their addresses differ.
 */
export function pairHosts(
  a: Story,
  b: Story,
): { pairs: { a: string; b: string }[]; bToA: Map<string, string> } {
  const ordered = (s: Story) => {
    const seen = new Map<string, string>();
    for (const step of s.steps) if (!seen.has(step.host)) seen.set(step.host, step.role);
    return [...seen.entries()];
  };
  const aHosts = ordered(a);
  const bHosts = ordered(b);
  const bToA = new Map<string, string>();
  const used = new Set<string>();
  for (const [host] of bHosts) {
    if (aHosts.some(([h]) => h === host)) {
      bToA.set(host, host);
      used.add(host);
    }
  }
  for (const role of ['app', 'login', 'other']) {
    const aFree = aHosts.filter(([h, r]) => r === role && !used.has(h)).map(([h]) => h);
    const bFree = bHosts.filter(([h, r]) => r === role && !bToA.has(h)).map(([h]) => h);
    bFree.forEach((h, i) => {
      const match = aFree[i];
      if (match) {
        bToA.set(h, match);
        used.add(match);
      }
    });
  }
  const pairs = [...bToA.entries()].map(([b, a]) => ({ a, b }));
  return { pairs, bToA };
}
