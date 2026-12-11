import type { Difference } from './types';
import type { StepFacts } from './facts';

export type Emit = (d: Omit<Difference, 'id' | 'row' | 'aStepId' | 'bStepId'>) => void;

/** Lists how two aligned steps differ. */
export function diffFacts(a: StepFacts, b: StepFacts, emit: Emit): void {
  diffCookiesSet(a, b, emit);
  diffCookiesRefused(a, b, emit);
  diffCookiesSent(a, b, emit);
  diffRequest(a, b, emit);
}

function diffCookiesSet(a: StepFacts, b: StepFacts, emit: Emit): void {
  const names = new Set([...a.cookiesSet.keys(), ...b.cookiesSet.keys()]);
  for (const name of names) {
    const ca = a.cookiesSet.get(name);
    const cb = b.cookiesSet.get(name);
    if (!ca || !cb) {
      emit({
        kind: 'cookie-missing',
        weight: 3,
        label: `Cookie ${name} set`,
        a: ca ? 'yes' : 'no',
        b: cb ? 'yes' : 'no',
      });
      continue;
    }
    for (const [attr, va] of ca) {
      const vb = cb.get(attr) ?? '';
      if (va !== vb)
        emit({
          kind: 'cookie-attribute',
          weight: 3,
          label: `Cookie ${name}: ${attr}`,
          a: va,
          b: vb,
        });
    }
  }
}

function diffCookiesRefused(a: StepFacts, b: StepFacts, emit: Emit): void {
  for (const name of new Set([...a.cookiesRefused.keys(), ...b.cookiesRefused.keys()])) {
    const ra = a.cookiesRefused.get(name) ?? 'stored';
    const rb = b.cookiesRefused.get(name) ?? 'stored';
    if (ra !== rb)
      emit({ kind: 'cookie-refused', weight: 3, label: `Cookie ${name} stored`, a: ra, b: rb });
  }
}

function diffCookiesSent(a: StepFacts, b: StepFacts, emit: Emit): void {
  for (const name of new Set([
    ...a.cookiesWithheld.keys(),
    ...b.cookiesWithheld.keys(),
    ...a.cookiesSent,
    ...b.cookiesSent,
  ])) {
    const sa = a.cookiesWithheld.get(name) ?? (a.cookiesSent.has(name) ? 'sent' : 'not present');
    const sb = b.cookiesWithheld.get(name) ?? (b.cookiesSent.has(name) ? 'sent' : 'not present');
    if (sa !== sb) {
      const withheld = a.cookiesWithheld.has(name) || b.cookiesWithheld.has(name);
      emit({
        kind: withheld ? 'cookie-withheld' : 'cookie-missing',
        weight: 3,
        label: `Cookie ${name} sent`,
        a: sa,
        b: sb,
      });
    }
  }
}

function diffRequest(a: StepFacts, b: StepFacts, emit: Emit): void {
  if (a.loginDetails !== b.loginDetails) {
    emit({
      kind: 'login-details',
      weight: 3,
      label: 'Login details',
      a: a.loginDetails || 'none',
      b: b.loginDetails || 'none',
    });
  }
  if (a.auth !== b.auth)
    emit({ kind: 'auth', weight: 2, label: 'Authorization header', a: a.auth, b: b.auth });
  if (a.failure !== b.failure)
    emit({
      kind: 'failure',
      weight: 2,
      label: 'Failure',
      a: a.failure || 'none',
      b: b.failure || 'none',
    });
  if (a.status !== b.status)
    emit({ kind: 'status', weight: 2, label: 'Status', a: a.status, b: b.status });
  if (a.redirect !== b.redirect)
    emit({
      kind: 'redirect',
      weight: 2,
      label: 'Redirects to',
      a: a.redirect || 'none',
      b: b.redirect || 'none',
    });
}
