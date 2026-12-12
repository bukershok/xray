import { isTrackerHost } from '../../knowledge';
import type { Exchange } from '../../model';
import { hostnameOf, hostOf, isOtherSite } from '../../sites';
import type { Story } from '../../story';
import { carriedValues, type Carried } from '../carried-values';
import { digitsOf, personalValues, type PersonalValue } from '../personal-values';
import { stepRef } from '../step-ref';
import type { Finding, Rule } from '../types';

const KIND_WORDS = { email: 'email address', phone: 'phone number' } as const;
/** Evidence lines shown per finding. */
const MAX_LINES = 3;

interface Hit {
  person: PersonalValue;
  ex: Exchange;
  place: 'address' | 'body';
}

function carries(c: Carried, p: PersonalValue): boolean {
  if (p.kind === 'email') return c.value.toLowerCase().includes(p.value.toLowerCase());
  return c.value.includes(p.value) || digitsOf(c.value) === digitsOf(p.value);
}

function hitsIn(ex: Exchange, people: PersonalValue[]): Hit[] {
  const values = carriedValues(ex).filter((c) => c.place === 'address' || c.place === 'body');
  return people.flatMap((person) => {
    const found = values.find((c) => carries(c, person));
    return found && (found.place === 'address' || found.place === 'body')
      ? [{ person, ex, place: found.place }]
      : [];
  });
}

function evidenceLine({ person, ex, place }: Hit, story: Story, exchanges: Exchange[]): string {
  const from = person.exchangeId ? ` (${stepRef(story, exchanges, person.exchangeId)})` : '';
  return `The ${KIND_WORDS[person.kind]} from ${person.source}${from} reached ${hostOf(ex.url)} in its ${place} (${stepRef(story, exchanges, ex.id)}).`;
}

function finding(host: string, hits: Hit[], story: Story, exchanges: Exchange[]): Finding {
  const kinds = [...new Set(hits.map((h) => KIND_WORDS[h.person.kind]))].join(' and ');
  // In a masked copy, emails keep only their domain: two people at one domain look the same.
  const masked = hits.some((h) => h.person.value.includes('•'));
  return {
    id: `personal-data-to-analytics:${host}`,
    ruleId: 'personal-data-to-analytics',
    severity: 'warning',
    title: `The person’s ${kinds} is sent to an analytics service (${host})`,
    explanation: `${host} collects visitor statistics or ads data. It received the ${kinds} of the signed-in person. Privacy laws such as GDPR need a reason and consent for this, and most analytics tools forbid it in their terms.`,
    evidence: hits
      .slice(0, MAX_LINES)
      .map((h) => evidenceLine(h, story, exchanges))
      .join(' '),
    fix: 'Send a random user id to analytics instead of an email or phone number, and remove personal data from page addresses that analytics tools report.',
    stepIds: [...new Set(hits.map((h) => h.ex.id))].slice(0, MAX_LINES),
    confidence: masked ? 'likely' : 'certain',
    priority: 22,
  };
}

export const personalDataToAnalytics: Rule = {
  id: 'personal-data-to-analytics',
  checks: 'Email addresses and phone numbers sent to analytics or ads services',
  run({ recording, story, exchanges }) {
    const people = personalValues(recording);
    if (!people.length) return [];
    const byHost = new Map<string, Hit[]>();
    for (const ex of exchanges) {
      if (!isTrackerHost(hostnameOf(ex.url)) || !isOtherSite(ex.url, recording.startUrl)) continue;
      const hits = hitsIn(ex, people);
      const host = hostOf(ex.url);
      if (hits.length) byHost.set(host, [...(byHost.get(host) ?? []), ...hits]);
    }
    return [...byHost.entries()].map(([host, hits]) =>
      finding(host, firstPerValue(hits), story, exchanges),
    );
  },
};

function firstPerValue(hits: Hit[]): Hit[] {
  const seen = new Set<string>();
  return hits.filter((h) => !seen.has(h.person.value) && seen.add(h.person.value));
}
