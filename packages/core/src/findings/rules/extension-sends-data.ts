import type { Exchange, Recording } from '../../model';
import { hostOf, isOtherSite } from '../../sites';
import { carriedValues, type Place } from '../carried-values';
import { isStranger, knownSecrets, MIN_SECRET_LENGTH, type KnownSecret } from '../known-secrets';
import { nameList } from '../session-cookies';
import { stepRef } from '../step-ref';
import type { Finding, Rule, RuleContext } from '../types';

const PLACE_WORDS: Record<Place, string> = {
  address: 'in its address',
  referer: 'in its Referer header',
  body: 'in its body',
  header: 'in a header',
};
/** Evidence lines shown per finding. */
const MAX_LINES = 3;

interface Hit {
  ex: Exchange;
  place: Place;
  /** What was sent, in words, e.g. "the sid cookie". */
  what: string;
  /** The value, to count each one once. */
  value: string;
  /** The request that showed the value first. */
  fromId?: string;
}

function withoutFragment(url: string): string {
  return url.split('#')[0] ?? url;
}

/** The addresses of the pages shown in the session, with the request that opened each. */
function pageAddresses(exchanges: Exchange[]): Map<string, Exchange> {
  const pages = new Map<string, Exchange>();
  for (const ex of exchanges) {
    if (ex.resourceType !== 'Document' || !/^https?:/.test(ex.url)) continue;
    if (!pages.has(ex.url)) pages.set(withoutFragment(ex.url), ex);
  }
  return pages;
}

function secretLabel(s: KnownSecret): string {
  if (s.kind === 'cookie') return `the ${s.name} cookie`;
  return s.kind === 'jwt' ? `the ${s.name} token (a JWT)` : `the ${s.name} value`;
}

function hitsIn(ex: Exchange, secrets: KnownSecret[], pages: Map<string, Exchange>): Hit[] {
  const hits: Hit[] = [];
  // The browser writes the Referer header, not the extension.
  const values = carriedValues(ex).filter((c) => c.place !== 'referer');
  for (const c of values) {
    const page = pages.get(withoutFragment(c.value));
    if (page && page.startedAt <= ex.startedAt && isOtherSite(ex.url, page.url)) {
      hits.push({
        ex,
        place: c.place,
        what: 'the address of the page',
        value: c.value,
        fromId: page.id,
      });
    }
    for (const s of secrets) {
      const carries =
        c.value === s.value || (s.value.length >= MIN_SECRET_LENGTH && c.value.includes(s.value));
      if (carries && s.at <= ex.startedAt && isStranger(s, ex.url)) {
        hits.push({
          ex,
          place: c.place,
          what: secretLabel(s),
          value: s.value,
          fromId: s.exchangeId,
        });
      }
    }
  }
  return hits;
}

/** One line per value and place: the same cookie in fifty calls is one fact. */
function dedupe(hits: Hit[]): Hit[] {
  const seen = new Set<string>();
  return hits.filter((h) => {
    const key = `${h.value}|${h.place}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extensionName(recording: Recording, id: string): string {
  const name = recording.extensions?.find((e) => e.id === id)?.name;
  return name ? `The extension "${name}"` : `An extension (id ${id})`;
}

/**
 * Extensions seen only on the last line of a call stack that also sit on requests to the page's
 * own site. That is what an extension that wraps fetch looks like: the requests are the page's,
 * so nothing is pinned on such an extension.
 */
function wrapperLike(ctx: RuleContext): Set<string> {
  const ids = new Set<string>();
  for (const ex of ctx.exchanges) {
    if (ex.extension && !isOtherSite(ex.url, ctx.recording.startUrl)) ids.add(ex.extension.id);
  }
  return ids;
}

/** Requests of extensions: the certain ones, then the likely ones still among the site's. */
function extensionRequests(ctx: RuleContext): Exchange[] {
  const wrappers = wrapperLike(ctx);
  const likely = ctx.exchanges.filter((ex) => ex.extension && !wrappers.has(ex.extension.id));
  return [...ctx.extensionExchanges, ...likely];
}

function finding(ctx: RuleContext, id: string, host: string, hits: Hit[]): Finding {
  const { recording, story, exchanges } = ctx;
  const who = extensionName(recording, id);
  const certain = hits.every((h) => h.ex.extension?.certain);
  const kinds = nameList([...new Set(hits.map((h) => h.what))]);
  const secret = hits.some((h) => h.what !== 'the address of the page');
  const from = (h: Hit) => (h.fromId ? stepRef(story, exchanges, h.fromId) : 'browser storage');
  return {
    id: `extension-sends-data:${id}:${host}`,
    ruleId: 'extension-sends-data',
    severity: 'warning',
    title: `An extension ${certain ? '' : 'likely '}sent page data to another site: ${host}`,
    explanation: `${who} ${certain ? '' : 'likely '}sent ${kinds} to ${host}, a site that is not the one you were using. ${
      certain
        ? ''
        : 'Likely, not certain: Xray saw only the last line of the call stack, and the page may have made the request through a function that the extension changed. Record with "Extension under test" to be sure. '
    }${
      secret
        ? 'Whoever runs that site can read the login secret, and may use it to act as the signed-in person.'
        : 'Whoever runs that site can see which pages you open, and anything the page address holds, such as a sign-in code.'
    }`,
    evidence: hits
      .slice(0, MAX_LINES)
      .map(
        (h) =>
          `It sent ${h.what} (from ${from(h)}) to ${hostOf(h.ex.url)} ${PLACE_WORDS[h.place]}.`,
      )
      .join(' '),
    fix: "If you do not need this extension, remove it, or limit the sites it may read in the browser's extension settings. If it is your extension, send only what the feature needs, and say so in its privacy text.",
    // The steps that showed the data first: the extension's own requests are not story steps.
    stepIds: [...new Set(hits.flatMap((h) => (h.fromId ? [h.fromId] : [])))].slice(0, MAX_LINES),
    confidence: certain ? 'certain' : 'likely',
    priority: 12,
  };
}

export const extensionSendsData: Rule = {
  id: 'extension-sends-data',
  checks: 'Browser extensions that sent a page address or a login secret to another site',
  run(ctx) {
    const requests = extensionRequests(ctx);
    if (!requests.length) return [];
    const secrets = knownSecrets(ctx.recording);
    const pages = pageAddresses(ctx.exchanges);
    const groups = new Map<string, { id: string; host: string; hits: Hit[] }>();
    for (const ex of requests) {
      const id = ex.extension?.id;
      const hits = id ? hitsIn(ex, secrets, pages) : [];
      if (!id || !hits.length) continue;
      const key = `${id}|${hostOf(ex.url)}`;
      const group = groups.get(key) ?? { id, host: hostOf(ex.url), hits: [] };
      group.hits.push(...hits);
      groups.set(key, group);
    }
    return [...groups.values()].map((g) => finding(ctx, g.id, g.host, dedupe(g.hits)));
  },
};
