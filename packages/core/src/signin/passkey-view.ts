// Puts the steps of one passkey ceremony together, and works out which site the passkey is for.
import type { Exchange } from '../model';
import { hostnameOf, hostOf, isSameSite, registrableDomain } from '../sites';
import type { Draft } from './drafts';
import { sha256Hex } from './passkey-decode';
import type {
  Ceremony,
  PasskeyAnswer,
  PasskeyAnswerSignal,
  PasskeyOptions,
  PasskeyOptionsSignal,
} from './passkey-signals';
import type { Signal } from './signals';

/** Only a plain web origin is shown; app origins (android:apk-key-hash:…) are not. */
const WEB_ORIGIN = /^https?:\/\/[^/\s?#@]+$/i;

export type RpIdSource = 'device' | 'options';

export interface PasskeyView {
  ceremony?: Ceremony;
  /** What the page asked for in its last options request. */
  options?: PasskeyOptions;
  optionsEx: Exchange[];
  answer?: PasskeyAnswer;
  answerEx?: Exchange;
  /** The page's origin, as the browser wrote it into its answer. */
  origin?: string;
  appHost?: string;
  /** The host that ran the ceremony, when it is not the app's own site (a passkey service). */
  providerHost?: string;
  /** The relying party id: the site name the passkey belongs to. */
  rpId?: string;
  rpIdFrom?: RpIdSource;
  /** True when the device signed for a name that is none of the hosts seen. */
  rpIdUnmatched: boolean;
  /** False when the browser's origin is not the rpId or a host under it. */
  originFits?: boolean;
}

function optionSignals(draft: Draft): PasskeyOptionsSignal[] {
  return draft.requests.filter(
    (s: Signal): s is PasskeyOptionsSignal => s.kind === 'passkey-options',
  );
}

function answerSignal(draft: Draft): PasskeyAnswerSignal | undefined {
  return draft.answers.find((s: Signal): s is PasskeyAnswerSignal => s.kind === 'passkey-answer');
}

/** A host name and its parents down to the registrable domain: every rpId it may use. */
function rpIdCandidates(hostname: string): string[] {
  const floor = registrableDomain(hostname);
  const out = [hostname];
  let name = hostname;
  while (name !== floor && name.includes('.')) {
    name = name.slice(name.indexOf('.') + 1);
    out.push(name);
  }
  return out;
}

interface RpCheck {
  rpId?: string;
  rpIdFrom?: RpIdSource;
  rpIdUnmatched: boolean;
}

/**
 * The authenticator signs a SHA-256 hash of the rpId. Hashing each host name seen and comparing
 * tells which site the device signed for, without the server's options.
 */
function checkRpId(hosts: string[], options: PasskeyOptions | undefined, hash?: string): RpCheck {
  if (!hash) {
    const rpId = options?.rpId;
    return rpId ? { rpId, rpIdFrom: 'options', rpIdUnmatched: false } : { rpIdUnmatched: false };
  }
  const names = [...(options?.rpId ? [options.rpId] : []), ...hosts.flatMap(rpIdCandidates)];
  const rpId = [...new Set(names)].find((name) => sha256Hex(name) === hash);
  return rpId ? { rpId, rpIdFrom: 'device', rpIdUnmatched: false } : { rpIdUnmatched: true };
}

function originFits(origin: string | undefined, rpId: string | undefined): boolean | undefined {
  if (!origin || !rpId) return undefined;
  const host = hostnameOf(origin).toLowerCase();
  return host === rpId || host.endsWith(`.${rpId}`);
}

export function passkeyView(draft: Draft): PasskeyView {
  const optionsSignals = optionSignals(draft);
  const answer = answerSignal(draft);
  const options = optionsSignals.at(-1)?.options;
  const raw = answer?.answer.clientData?.origin;
  const origin = raw && WEB_ORIGIN.test(raw) ? raw : undefined;
  const first = answer?.ex ?? optionsSignals[0]?.ex;
  const pageUrl = origin ?? first?.initiatorUrl ?? first?.url ?? '';
  const exchanges = [...optionsSignals.map((s) => s.ex), ...(answer ? [answer.ex] : [])];
  const hosts = [pageUrl, ...exchanges.map((ex) => ex.url)].map(hostnameOf);
  const rp = checkRpId(hosts, options, answer?.answer.authData?.rpIdHash);
  return {
    ceremony:
      answer?.answer.ceremony ?? optionsSignals.map((s) => s.options.ceremony).find(Boolean),
    options,
    optionsEx: optionsSignals.map((s) => s.ex),
    answer: answer?.answer,
    answerEx: answer?.ex,
    origin,
    appHost: pageUrl ? hostOf(pageUrl) : undefined,
    providerHost: first && !isSameSite(pageUrl, first.url) ? hostOf(first.url) : undefined,
    ...rp,
    originFits: originFits(origin, rp.rpId),
  };
}
