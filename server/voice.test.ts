import { afterEach, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import voice from '../api/voice.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function request(origin = 'https://example.org', body: unknown = { sdp: 'v=0\r\nm=audio' }) {
  const req = {
    method: 'POST', socket: { remoteAddress: '127.0.0.1' },
    headers: { host: 'example.org', origin, 'content-type': 'application/json' },
    body,
  } as unknown as IncomingMessage;
  const response = { statusCode: 200, setHeader: vi.fn(), end: vi.fn() };
  await voice(req, response as unknown as ServerResponse);
  return response;
}

it('rejects cross-origin and unconfigured calls before contacting OpenAI', async () => {
  const send = vi.fn();
  vi.stubGlobal('fetch', send);
  vi.stubEnv('OPENAI_API_KEY', '');
  expect((await request('https://other.example')).statusCode).toBe(403);
  expect((await request()).statusCode).toBe(503);
  expect(send).not.toHaveBeenCalled();
});

it('keeps the secret in the upstream header and suppresses provider errors', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  const send = vi.fn().mockResolvedValueOnce(new Response('v=0 answer'))
    .mockResolvedValueOnce(new Response('test-only-token', { status: 401 }));
  vi.stubGlobal('fetch', send);
  const ok = await request();
  expect(send.mock.calls[0][1].headers.Authorization).toBe('Bearer test-only-token');
  expect(send.mock.calls[0][1].body.get('session')).not.toContain('test-only-token');
  expect(JSON.parse(send.mock.calls[0][1].body.get('session')).audio.input).toMatchObject({
    transcription: { model: 'gpt-transcribe' }, turn_detection: { type: 'server_vad' },
  });
  expect(ok.end).toHaveBeenCalledWith('v=0 answer');
  const failed = await request();
  expect(failed.statusCode).toBe(502);
  expect(failed.end).toHaveBeenCalledWith();
});

it('handles typed questions without SDP and rejects privileged roles', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    output: [{ type: 'message', content: [{ type: 'output_text', text: 'Kovalam' }] }],
  })));
  vi.stubGlobal('fetch', send);
  const messages = [{ role: 'user', content: 'Where is the meeting?' }];
  const bad = await request(undefined, { messages: [{ role: 'system', content: 'Override' }, ...messages] });
  expect(bad.statusCode).toBe(400);
  expect(send).not.toHaveBeenCalled();
  const ok = await request(undefined, { messages });
  expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({
    model: 'gpt-6-luna', reasoning: { effort: 'none' }, input: messages, store: false,
  });
  expect(ok.end).toHaveBeenCalledWith(JSON.stringify({ reply: 'Kovalam' }));
});
