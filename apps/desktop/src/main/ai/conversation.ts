import type Anthropic from '@anthropic-ai/sdk';
import type { AiModelId } from '../../shared/ipc';
import type { AiContext } from './context';
import { ANSWER_EFFORT, FALLBACK_BETA, MAX_ANSWER_TOKENS } from './limits';
import { SYSTEM_PROMPT } from './prompt';

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type ContentBlock = Anthropic.Beta.Messages.BetaContentBlock;
export type AskParams = Parameters<Anthropic['beta']['messages']['stream']>[0];

/**
 * One recording's questions and answers, kept in memory for this session only. The context is
 * built once, so every request starts with the same bytes and Claude can reuse its cache.
 */
export interface Conversation {
  context: AiContext;
  turns: MessageParam[];
}

const CACHE = { type: 'ephemeral' } as const;

export function newConversation(context: AiContext): Conversation {
  return { context, turns: [] };
}

/** The first question carries the recording, marked for caching; later ones only the question. */
function userTurn(conversation: Conversation, question: string): MessageParam {
  const asked = { type: 'text' as const, text: question };
  if (conversation.turns.length > 0) return { role: 'user', content: [asked] };
  const recording = {
    type: 'text' as const,
    text: conversation.context.text,
    cache_control: CACHE,
  };
  return { role: 'user', content: [recording, asked] };
}

/**
 * The request for the next question: static instructions, the masked recording, earlier turns,
 * then the new question. Nothing before the new question changes between turns.
 */
export function buildRequest(
  conversation: Conversation,
  question: string,
  model: AiModelId,
): { params: AskParams; turn: MessageParam } {
  const turn = userTurn(conversation, question);
  const params: AskParams = {
    model,
    max_tokens: MAX_ANSWER_TOKENS,
    thinking: { type: 'adaptive' },
    output_config: { effort: ANSWER_EFFORT },
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: CACHE }],
    messages: [...conversation.turns, turn],
  };
  return { params, turn };
}

/** Blocks a fallback model cannot take back when they come before the hand-over. */
const BEFORE_FALLBACK_DROPPED = new Set(['thinking', 'redacted_thinking', 'tool_use']);

/**
 * The answer as it must be sent back next time. After a hand-over to a fallback model, the
 * thinking written before the last hand-over is left out, and the hand-over block stays in place.
 */
export function echoContent(content: ContentBlock[]): ContentBlock[] {
  const lastFallback = content.findLastIndex((b) => b.type === 'fallback');
  if (lastFallback < 0) return content;
  return content.filter((b, i) => i >= lastFallback || !BEFORE_FALLBACK_DROPPED.has(b.type));
}

/** Keeps a finished question and answer. Called only for answers that were not stopped or declined. */
export function commitTurn(
  conversation: Conversation,
  turn: MessageParam,
  content: ContentBlock[],
): void {
  conversation.turns.push(turn, { role: 'assistant', content: echoContent(content) });
}
