import type { Recording } from '../model';
import type { Story } from '../story';
import { hostOf } from '../sites';
import { groupSignals, type Draft } from './drafts';
import { times } from './labels';
import { oauthFlow } from './oauth-flow';
import { addProviderPages } from './pages';
import { passkeyFlow } from './passkey-flow';
import { passwordFlow } from './password-flow';
import { samlFlow } from './saml-flow';
import { scanSignals } from './signals';
import type { SignInFlow, SignInNote, SignInReport, SignInVendor } from './types';
import { scanVendors, type VendorHit } from './vendor-scan';

function draftExchangeIds(draft: Draft): string[] {
  return [
    ...draft.requests.map((s) => s.ex.id),
    ...draft.signIns.map((ex) => ex.id),
    ...draft.answers.map((s) => s.ex.id),
    ...draft.tokens.map((s) => s.ex.id),
  ];
}

/** The vendor that ran the flow: first one seen on the provider's host, else anywhere in it. */
function vendorOf(draft: Draft, hits: VendorHit[]): SignInVendor | undefined {
  const all = draftExchangeIds(draft);
  const onProvider = [...draft.requests, ...draft.answers, ...draft.tokens]
    .map((s) => s.ex)
    .concat(draft.signIns)
    .filter((ex) => hostOf(ex.url) === draft.providerHost)
    .map((ex) => ex.id);
  const hit =
    hits.find((h) => onProvider.some((id) => h.exchangeIds.has(id))) ??
    hits.find((h) => all.some((id) => h.exchangeIds.has(id)));
  return hit ? { id: hit.id, name: hit.name, evidence: hit.evidence } : undefined;
}

/** The story spots redirect loops; a sign-in caught in one never really finishes. */
function loopNote(draft: Draft, story: Story): SignInNote | null {
  const loop = story.loop;
  if (!loop) return null;
  const start = loop.firstIndex - 1;
  const inLoop = new Set(
    story.steps.slice(start, start + loop.length * loop.times).map((step) => step.id),
  );
  if (!draftExchangeIds(draft).some((id) => inLoop.has(id))) return null;
  return {
    tone: 'bad',
    text: `The sign-in went round in a loop (${times(loop.times)}, as in the story). After each answer the app sent you back to sign in again, so it likely did not keep the session it got.`,
  };
}

function describeDraft(draft: Draft): SignInFlow {
  switch (draft.family) {
    case 'oauth':
      return oauthFlow(draft);
    case 'saml':
      return samlFlow(draft);
    case 'password':
      return passwordFlow(draft);
    case 'passkey':
      return passkeyFlow(draft);
  }
}

/** Explains how the person signed in during this recording, and which login vendors ran it. */
export function detectSignIn(recording: Recording, story: Story): SignInReport {
  const drafts = groupSignals(scanSignals(recording), recording.exchanges);
  addProviderPages(drafts, recording.exchanges);
  drafts.sort((a, b) => Math.min(...a.positions) - Math.min(...b.positions));
  const hits = scanVendors(recording.exchanges);
  const flows = drafts.map((draft) => {
    const flow = describeDraft(draft);
    const vendor = vendorOf(draft, hits);
    const loop = loopNote(draft, story);
    return {
      ...flow,
      ...(vendor ? { vendor } : {}),
      notes: loop ? [loop, ...flow.notes] : flow.notes,
    };
  });
  const vendors = hits.map(({ id, name, evidence, hosts }) => ({ id, name, evidence, hosts }));
  return { flows, vendors };
}
