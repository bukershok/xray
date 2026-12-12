import Anthropic from '@anthropic-ai/sdk';
import type { AskResult } from '../../shared/ipc';

type Failure = Extract<AskResult, { ok: false }>;

const fail = (message: string): Failure => ({ ok: false, reason: 'error', message });

/**
 * Turns an error from the Claude SDK into a fixed sentence for people. The error's own text is
 * never passed on: it is not written for people, and a fixed sentence cannot carry the key or
 * recorded content. Most specific classes first, because they all extend APIError.
 */
export function askFailure(e: unknown): Failure {
  if (e instanceof Anthropic.APIUserAbortError)
    return { ok: false, reason: 'stopped', message: 'You stopped the answer.' };
  if (e instanceof Anthropic.AuthenticationError)
    return fail('Your API key was refused. Check it in Settings.');
  if (e instanceof Anthropic.PermissionDeniedError)
    return fail(
      'Your API key may not use this model. Check your Anthropic account or the model in Settings.',
    );
  if (e instanceof Anthropic.RateLimitError)
    return fail(
      'Claude is getting too many requests from your key. Wait a minute, then ask again.',
    );
  if (e instanceof Anthropic.BadRequestError)
    return fail(
      'Claude could not accept this question. Try a shorter question, or check the model in Settings.',
    );
  if (e instanceof Anthropic.APIConnectionError)
    return fail('Could not reach Claude. Check your connection.');
  if (e instanceof Anthropic.APIError)
    return fail(`Claude had a problem (error ${e.status ?? 'unknown'}). Try again in a moment.`);
  // Only the error's kind is logged: its message could quote the answer or the recording.
  console.error('Asking Claude failed:', e instanceof Error ? e.name : typeof e);
  return fail('Something went wrong while asking Claude. Try again.');
}

const REFUSAL_REASONS: Record<string, string> = {
  cyber: 'it looked like it could help a cyber attack',
  bio: 'it touched on biological risks',
  reasoning_extraction: 'it asked Claude to show its internal reasoning',
};

/** Claude declined the question. Says why when Claude gave a known reason. */
export function refusalFailure(category: string | null | undefined): Failure {
  const why = category ? REFUSAL_REASONS[category] : undefined;
  const reason = why ? ` Claude's safety check stopped it because ${why}.` : '';
  return {
    ok: false,
    reason: 'refused',
    message: `Claude declined to answer this question.${reason} Try asking it another way.`,
  };
}
