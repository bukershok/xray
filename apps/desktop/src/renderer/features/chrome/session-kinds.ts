import type { SessionKind } from '@xray/core';

/** The three ways to record in the Xray browser, in the words shown to people. */
export const SESSION_KINDS: Array<{ value: SessionKind; label: string; help: string }> = [
  {
    value: 'current',
    label: 'My session',
    help: 'Record a tab as it is, with its cookies and logins. Use it when you are already signed in, or when the problem needs your account.',
  },
  {
    value: 'clean',
    label: 'Clean session',
    help: 'Record in a new Incognito window. It starts with no cookies and no site data, and Chrome deletes them when you stop. Extensions run there only if you allowed them in Incognito.',
  },
  {
    value: 'throwaway',
    label: 'Extension under test',
    help: 'Check an extension you do not trust yet. It runs from a folder, in a separate throwaway browser with no accounts. That browser is deleted when you stop.',
  },
];

/**
 * "Record again" starts from an address. A tab of "My session" and an extension folder must be
 * chosen by the person, so those two start from the New recording page.
 */
export function canRecordAgain(kind: SessionKind | undefined): boolean {
  return kind === undefined || kind === 'clean';
}

export function sessionKindLabel(kind: SessionKind | undefined): string {
  return SESSION_KINDS.find((k) => k.value === kind)?.label ?? 'Xray browser';
}
