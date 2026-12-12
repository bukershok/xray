import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { AiModelId, AskResult } from '../../shared/ipc';
import { buildRequest, commitTurn, type AskParams, type Conversation } from './conversation';
import { askFailure, refusalFailure } from './errors';
import { MAX_ANSWER_CHARS } from './limits';
import { modelLabel } from './models';

type Message = Anthropic.Beta.Messages.BetaMessage;

/** Sends one request and streams the answer's text. Passed in, so tests never reach the network. */
export type StreamAnswer = (
  params: AskParams,
  onText: (text: string) => void,
  signal: AbortSignal,
) => Promise<Message>;

export interface AskJob {
  conversation: Conversation;
  question: string;
  model: AiModelId;
  stream: StreamAnswer;
  onText: (text: string) => void;
  signal: AbortSignal;
}

/** The answer is untrusted outside data: check its shape where it enters the app. */
const answerSchema = z.string().min(1).max(MAX_ANSWER_CHARS);
const CUT_SHORT =
  '\n\n(The answer was cut short because it was too long. Ask a narrower question.)';
const EMPTY = 'Claude sent an empty answer. Try asking again.';

function answerText(message: Message): string {
  return message.content
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('')
    .trim();
}

function finish(job: AskJob, turn: Parameters<typeof commitTurn>[1], message: Message): AskResult {
  if (message.stop_reason === 'refusal') return refusalFailure(message.stop_details?.category);
  const parsed = answerSchema.safeParse(answerText(message));
  if (!parsed.success) return { ok: false, reason: 'error', message: EMPTY };
  commitTurn(job.conversation, turn, message.content);
  const answer = message.stop_reason === 'max_tokens' ? `${parsed.data}${CUT_SHORT}` : parsed.data;
  // With fallback on, another model may have answered: name the one that did.
  return { ok: true, answer, answeredBy: `Answered by ${modelLabel(message.model)}` };
}

/**
 * Asks one question about a recording. Only finished answers join the conversation: a stopped,
 * declined or failed question leaves it as it was, so the next request starts the same way.
 */
export async function runAsk(job: AskJob): Promise<AskResult> {
  const { params, turn } = buildRequest(job.conversation, job.question, job.model);
  try {
    const message = await job.stream(params, job.onText, job.signal);
    return finish(job, turn, message);
  } catch (e) {
    return askFailure(e);
  }
}
