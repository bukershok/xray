import { describe, expect, it, vi } from 'vitest';
import { createClient } from './client';
import { createSplitter, type PipeMessage } from './messages';

const bytes = (text: string) => Buffer.from(text, 'utf8');

function collect() {
  const seen: PipeMessage[] = [];
  const tooLarge = vi.fn();
  return { seen, tooLarge, feed: createSplitter((m) => seen.push(m), tooLarge) };
}

describe('createSplitter', () => {
  it('reads messages that arrive in pieces, also when a character is cut in two', () => {
    const { seen, feed } = collect();
    const whole = bytes(`${JSON.stringify({ method: 'Page.x', params: { title: 'שלום €' } })}\0`);
    const cut = whole.indexOf(bytes('€')) + 1; // inside the three bytes of the euro sign
    feed(whole.subarray(0, cut));
    expect(seen).toEqual([]);
    feed(whole.subarray(cut));
    expect(seen).toEqual([
      { kind: 'event', event: { method: 'Page.x', params: { title: 'שלום €' } } },
    ]);
  });

  it('reads several messages from one chunk and drops what is not a message', () => {
    const { seen, feed } = collect();
    feed(bytes('{"id":1,"result":{"a":1}}\0not json\0{"other":true}\0{"method":"A.b"}\0'));
    expect(seen.map((m) => m.kind)).toEqual(['reply', 'event']);
  });
});

function fakePipe() {
  const written: string[] = [];
  let listener: (chunk: Buffer) => void = () => undefined;
  return {
    written,
    answer: (message: object) => listener(bytes(`${JSON.stringify(message)}\0`)),
    ends: {
      write: (text: string) => void written.push(text),
      onData: (l: (chunk: Buffer) => void) => void (listener = l),
    },
  };
}

describe('createClient', () => {
  it('matches each answer to its command and passes events on', async () => {
    const pipe = fakePipe();
    const client = createClient(pipe.ends);
    const events: string[] = [];
    client.onEvent((e) => events.push(`${e.method}@${e.sessionId}`));
    const first = client.send('Browser.getVersion');
    const second = client.send('Network.enable', { a: 1 }, 'S1');
    expect(JSON.parse(pipe.written[1]!.slice(0, -1))).toEqual({
      id: 2,
      method: 'Network.enable',
      params: { a: 1 },
      sessionId: 'S1',
    });
    pipe.answer({ method: 'Target.targetCreated', params: {}, sessionId: 'S1' });
    pipe.answer({ id: 2, result: {} });
    pipe.answer({ id: 1, result: { product: 'Chrome/1' } });
    await expect(first).resolves.toEqual({ product: 'Chrome/1' });
    await expect(second).resolves.toEqual({});
    expect(events).toEqual(['Target.targetCreated@S1']);
  });

  it('rejects when Chrome answers with an error', async () => {
    const pipe = fakePipe();
    const sent = createClient(pipe.ends).send('Nope.nope');
    pipe.answer({ id: 1, error: { message: 'not found' } });
    await expect(sent).rejects.toThrow('Chrome refused a command: not found');
  });

  it('rejects waiting commands when Chrome is gone, and every command after that', async () => {
    const pipe = fakePipe();
    const client = createClient(pipe.ends);
    const sent = client.send('Page.enable');
    client.close('Chrome was closed.');
    await expect(sent).rejects.toThrow('Chrome was closed.');
    await expect(client.send('Page.enable')).rejects.toThrow('Chrome was closed.');
  });

  it('rejects a command that Chrome never answers', async () => {
    vi.useFakeTimers();
    const sent = createClient(fakePipe().ends, 1000).send('Page.enable');
    const failed = expect(sent).rejects.toThrow('Chrome did not answer in time (Page.enable).');
    await vi.advanceTimersByTimeAsync(1000);
    await failed;
    vi.useRealTimers();
  });
});
