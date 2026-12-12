import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { loadFixture } from '../../../../../packages/core/test/fixtures';
import { runAsk, type StreamAnswer } from './ask';
import { buildAiContext } from './context';
import { newConversation, type AskParams } from './conversation';
import { ANSWER_EFFORT, FALLBACK_BETA, MAX_ANSWER_TOKENS } from './limits';
import { CANARY, PERSON, plant } from './test/canary';

type Message = Anthropic.Beta.Messages.BetaMessage;
type Block = Message['content'][number];

function message(content: Block[], extra: Partial<Message> = {}): Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason: 'end_turn',
    stop_details: null,
    stop_sequence: null,
    usage: {} as Message['usage'],
    ...extra,
  } as Message;
}

const text = (t: string) => ({ type: 'text', text: t, citations: null }) as Block;

/** A fake Claude: records each request and answers from a list. The network is never used. */
function fakeClaude(answers: Array<Message | Error>) {
  const sent: AskParams[] = [];
  const stream: StreamAnswer = (params, onText) => {
    sent.push(structuredClone(params));
    const next = answers.shift();
    if (!next || next instanceof Error) return Promise.reject(next ?? new Error('no answer'));
    onText('partial');
    return Promise.resolve(next);
  };
  return { sent, stream };
}

function job(conversation: ReturnType<typeof newConversation>, stream: StreamAnswer, q: string) {
  const signal = new AbortController().signal;
  return {
    conversation,
    question: q,
    model: 'claude-opus-5-5' as const,
    stream,
    onText: () => {},
    signal,
  };
}

const conversationFor = () =>
  newConversation(buildAiContext(plant(loadFixture('saml-loop-staging'))));

describe('runAsk', () => {
  it('sends the model, effort, fallback and cache marks, without sampling settings', async () => {
    const claude = fakeClaude([message([text('Step 3 failed.')])]);
    const result = await runAsk(job(conversationFor(), claude.stream, 'Why did this fail?'));
    expect(result).toEqual({
      ok: true,
      answer: 'Step 3 failed.',
      answeredBy: 'Answered by Claude Opus 5.5',
    });
    const params = claude.sent[0]!;
    expect(params).toMatchObject({
      model: 'claude-opus-5-5',
      max_tokens: MAX_ANSWER_TOKENS,
      output_config: { effort: ANSWER_EFFORT },
      betas: [FALLBACK_BETA],
      fallbacks: 'default',
    });
    expect(params).not.toHaveProperty('temperature');
    expect(params).not.toHaveProperty('top_p');
    expect(params).not.toHaveProperty('top_k');
    expect(JSON.stringify(params.system)).toContain('"cache_control":{"type":"ephemeral"}');
    expect(JSON.stringify(params.messages[0])).toContain('"cache_control":{"type":"ephemeral"}');
  });

  it('keeps the cached prefix byte for byte across questions', async () => {
    const conversation = conversationFor();
    const claude = fakeClaude([message([text('First.')]), message([text('Second.')])]);
    await runAsk(job(conversation, claude.stream, 'Why did this fail?'));
    await runAsk(job(conversation, claude.stream, 'What should I tell the backend team?'));
    const [first, second] = claude.sent as [AskParams, AskParams];
    expect(JSON.stringify(second.system)).toBe(JSON.stringify(first.system));
    expect(JSON.stringify(second.messages[0])).toBe(JSON.stringify(first.messages[0]));
    expect(second.messages).toHaveLength(3);
    expect(second.messages[1]).toEqual({ role: 'assistant', content: [text('First.')] });
  });

  it('never sends a planted secret or email in any request', async () => {
    const conversation = conversationFor();
    const claude = fakeClaude([message([text('One.')]), message([text('Two.')])]);
    await runAsk(job(conversation, claude.stream, 'Explain the sign-in step by step'));
    await runAsk(job(conversation, claude.stream, 'Is anything here a security risk?'));
    const everything = JSON.stringify(claude.sent);
    expect(everything).not.toContain(CANARY);
    expect(everything).not.toContain(PERSON);
  });

  it('does not keep a declined question, and says it was declined', async () => {
    const conversation = conversationFor();
    const refusal = message([], {
      stop_reason: 'refusal',
      stop_details: {
        type: 'refusal',
        category: 'cyber',
        explanation: null,
      } as Message['stop_details'],
    });
    const claude = fakeClaude([refusal]);
    const result = await runAsk(job(conversation, claude.stream, 'Why did this fail?'));
    expect(result).toMatchObject({ ok: false, reason: 'refused' });
    expect(conversation.turns).toHaveLength(0);
  });

  it('does not keep a stopped question', async () => {
    const conversation = conversationFor();
    const claude = fakeClaude([new Anthropic.APIUserAbortError()]);
    const result = await runAsk(job(conversation, claude.stream, 'Why did this fail?'));
    expect(result).toMatchObject({ ok: false, reason: 'stopped' });
    expect(conversation.turns).toHaveLength(0);
  });

  it('turns SDK errors into plain sentences without their own text', async () => {
    const refused = new Anthropic.AuthenticationError(
      401,
      undefined,
      `bad key ${CANARY}`,
      new Headers(),
    );
    const offline = new Anthropic.APIConnectionError({ message: `offline ${CANARY}` });
    const claude = fakeClaude([refused, offline]);
    const a = await runAsk(job(conversationFor(), claude.stream, 'Why?'));
    const b = await runAsk(job(conversationFor(), claude.stream, 'Why?'));
    expect(a).toEqual({
      ok: false,
      reason: 'error',
      message: 'Your API key was refused. Check it in Settings.',
    });
    expect(b).toMatchObject({ message: 'Could not reach Claude. Check your connection.' });
  });

  it('names the fallback model and drops thinking written before the hand-over', async () => {
    const conversation = conversationFor();
    const thinking = { type: 'thinking', thinking: '', signature: 'sig' } as Block;
    const handOver = {
      type: 'fallback',
      from: { model: 'claude-opus-5-5' },
      to: { model: 'claude-opus-4-8' },
    } as unknown as Block;
    const answer = message([thinking, handOver, text('Answer.')], { model: 'claude-opus-4-8' });
    const claude = fakeClaude([answer]);
    const result = await runAsk(job(conversation, claude.stream, 'Why?'));
    expect(result).toMatchObject({ ok: true, answeredBy: 'Answered by Claude Opus 4.8' });
    expect(conversation.turns[1]).toEqual({
      role: 'assistant',
      content: [handOver, text('Answer.')],
    });
  });
});
