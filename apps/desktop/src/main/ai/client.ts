import Anthropic from '@anthropic-ai/sdk';
import type { StreamAnswer } from './ask';
import { API_BASE_URL } from './limits';

/**
 * Streams answers from the Claude API with the person's own key. Everything is set explicitly,
 * so the SDK never picks up a key, token or address from the environment instead.
 */
export function claudeStream(apiKey: string): StreamAnswer {
  const client = new Anthropic({ apiKey, authToken: null, baseURL: API_BASE_URL });
  return async (params, onText, signal) => {
    const stream = client.beta.messages.stream(params, { signal });
    stream.on('text', (delta) => onText(delta));
    return stream.finalMessage();
  };
}
