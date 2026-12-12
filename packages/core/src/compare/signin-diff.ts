import type { SignInFlow } from '../signin';
import type { InsightEmit, InsightSides } from './insight-sides';
import { NOT_SEEN, PROTOCOL_WORDS, times } from './words';

/**
 * Sign-in facts worth comparing, by the labels the sign-in module gives them. Addresses come first:
 * a changed address is a common cause of a broken sign-in. Other facts, such as the audience or
 * the time a response is valid until, differ between any two runs or environments.
 */
const ADDRESS_FACTS = [
  'ACS address',
  'Response addressed to',
  'Redirect address',
  'Answer sent to',
  'Login address',
  'Token endpoint',
];
const STATUS_FACT = 'Response status';

const firstExchange = (flow: SignInFlow) => flow.stages[0]?.exchangeIds[0];
/** The last stage is where the answer comes back, which is where addresses and status show. */
const lastExchange = (flow: SignInFlow) => flow.stages.at(-1)?.exchangeIds[0];

function links(fa: SignInFlow, fb: SignInFlow, pick = firstExchange) {
  return { aExchangeId: pick(fa), bExchangeId: pick(fb) };
}

function diffKind(fa: SignInFlow, fb: SignInFlow, sides: InsightSides, emit: InsightEmit): void {
  const base = { group: 'sign-in', kind: 'sign-in', weight: 2, ...links(fa, fb) } as const;
  if (fa.protocol !== fb.protocol) {
    emit({
      ...base,
      label: 'Sign-in protocol',
      a: PROTOCOL_WORDS[fa.protocol],
      b: PROTOCOL_WORDS[fb.protocol],
      note: 'The two runs signed in in different ways, so the app or the provider is likely set up differently.',
    });
  } else if (fa.title !== sides.mapText(fb.title)) {
    emit({
      ...base,
      label: 'Sign-in flow',
      a: fa.title,
      b: fb.title,
      note: 'The same kind of sign-in took a different path.',
    });
  }
}

function diffProvider(fa: SignInFlow, fb: SignInFlow, sides: InsightSides, emit: InsightEmit) {
  const base = { group: 'sign-in', kind: 'sign-in', weight: 2, ...links(fa, fb) } as const;
  const va = fa.vendor?.name ?? 'not named';
  const vb = fb.vendor?.name ?? 'not named';
  if (va !== vb) {
    emit({
      ...base,
      label: 'Login provider',
      a: va,
      b: vb,
      note: 'Each run used a different login provider.',
    });
  }
  const ha = fa.providerHost ?? NOT_SEEN;
  const hb = fb.providerHost ? sides.mapHost(fb.providerHost) : NOT_SEEN;
  if (ha !== hb) {
    emit({
      ...base,
      label: 'Login provider address',
      a: ha,
      b: fb.providerHost ?? NOT_SEEN,
      note: 'Each run went to a different login provider address.',
    });
  }
}

function stageCounts(flow: SignInFlow): Map<string, number> {
  const counts = new Map<string, number>();
  for (const s of flow.stages)
    counts.set(s.label, (counts.get(s.label) ?? 0) + s.exchangeIds.length);
  return counts;
}

function stageExchange(flow: SignInFlow, label: string): string | undefined {
  return flow.stages.find((s) => s.label === label)?.exchangeIds[0];
}

/** A stage that happened in one run only, or ran more often in one: the sign-in went round. */
function diffStages(fa: SignInFlow, fb: SignInFlow, emit: InsightEmit): void {
  const ca = stageCounts(fa);
  const cb = stageCounts(fb);
  for (const label of new Set([...ca.keys(), ...cb.keys()])) {
    const na = ca.get(label) ?? 0;
    const nb = cb.get(label) ?? 0;
    if (na === nb) continue;
    const ran = (n: number) => (n ? `ran ${times(n)}` : 'did not happen');
    emit({
      group: 'sign-in',
      kind: 'sign-in-stage',
      weight: 2,
      label: `Sign-in stage: ${label}`,
      a: ran(na),
      b: ran(nb),
      note:
        na && nb
          ? 'This part of the sign-in ran more often in one run. The sign-in likely went round in a loop there.'
          : 'This part of the sign-in happened in one run only.',
      aExchangeId: stageExchange(fa, label),
      bExchangeId: stageExchange(fb, label),
    });
  }
}

function factOf(flow: SignInFlow, label: string): string | undefined {
  return flow.facts.find((f) => f.label === label)?.value;
}

function diffFacts(fa: SignInFlow, fb: SignInFlow, sides: InsightSides, emit: InsightEmit): void {
  for (const label of [...ADDRESS_FACTS, STATUS_FACT]) {
    const va = factOf(fa, label);
    const vb = factOf(fb, label);
    if ((va ?? '') === sides.mapText(vb ?? '')) continue;
    const address = label !== STATUS_FACT;
    emit({
      group: 'sign-in',
      kind: address ? 'sign-in-address' : 'sign-in',
      weight: 2,
      label,
      a: va ?? NOT_SEEN,
      b: vb ?? NOT_SEEN,
      note: address
        ? 'A sign-in address changed. If it is wrong, the answer likely goes to the wrong place and the app rejects it.'
        : 'The login provider answered differently.',
      ...links(fa, fb, lastExchange),
    });
  }
}

function diffOneSided(fa: SignInFlow | undefined, fb: SignInFlow | undefined, emit: InsightEmit) {
  emit({
    group: 'sign-in',
    kind: 'sign-in',
    weight: 2,
    label: 'Sign-in',
    a: fa?.title ?? NOT_SEEN,
    b: fb?.title ?? NOT_SEEN,
    note: 'Xray saw a sign-in in one run only.',
    aExchangeId: fa && firstExchange(fa),
    bExchangeId: fb && firstExchange(fb),
  });
}

/** How each run signed in: protocol, flow, provider, stages and addresses. */
export function diffSignIn(sides: InsightSides, emit: InsightEmit): void {
  const flowsA = sides.a.signIn.flows;
  const flowsB = sides.b.signIn.flows;
  for (let i = 0; i < Math.max(flowsA.length, flowsB.length); i++) {
    const fa = flowsA[i];
    const fb = flowsB[i];
    if (!fa || !fb) {
      diffOneSided(fa, fb, emit);
      continue;
    }
    diffKind(fa, fb, sides, emit);
    diffProvider(fa, fb, sides, emit);
    diffStages(fa, fb, emit);
    diffFacts(fa, fb, sides, emit);
  }
}
