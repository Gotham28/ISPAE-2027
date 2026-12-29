import { afterEach, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import voice from '../api/voice.js';
import { EVENT_GATES } from '../src/config/event.js';

const switches = { ...EVENT_GATES };
afterEach(() => {
  Object.assign(EVENT_GATES, switches);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// A new address each time, so the per-visitor limit never carries over from one test to the next.
let visitor = 0;
async function request(origin = 'https://example.org', body: unknown = { sdp: 'v=0\r\nm=audio' }) {
  const req = {
    method: 'POST', socket: { remoteAddress: '10.0.0.' + ++visitor },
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
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect((await request('https://other.example')).statusCode).toBe(403);
  expect((await request()).statusCode).toBe(503);
  expect(log.mock.calls).toEqual([['Unni is paused: OPENAI_API_KEY is not set.']]);
  log.mockRestore();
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

it.each([
  ['2026-12-24T12:00:00+05:30', false, 'Thursday 24 December 2026', 'have not opened yet. They open on 1 March 2027.'],
  ['2027-02-28T23:59:59+05:30', true, 'Sunday 28 February 2027', 'have not opened yet. They open on 1 March 2027.'],
  ['2027-03-01T00:00:00+05:30', true, 'Monday 1 March 2027', 'are open now.'],
  // Still 14 August in UTC.
  ['2027-08-15T01:00:00+05:30', true, 'Sunday 15 August 2027', 'are open now.'],
  ['2027-08-15T01:00:00+05:30', false, 'Sunday 15 August 2027', 'are not being accepted at the moment.'],
  ['2027-08-16T00:00:00+05:30', true, 'Monday 16 August 2027', 'have ended.'],
])('tells Unni the date in India and the submission status at %s, switched on: %s', async (now, on, day, status) => {
  Object.assign(EVENT_GATES, { abstractGuidelinesPublished: true, abstractPortalOpen: on, abstractSubmissionsOpen: on });
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] });
  const send = vi.fn().mockResolvedValue(new Response('{"output":[]}'));
  vi.stubGlobal('fetch', send);
  await request(undefined, { messages: [{ role: 'user', content: 'Can I submit?' }] });
  const { instructions } = JSON.parse(send.mock.calls[0][1].body);
  expect(instructions.replaceAll(',', '')).toContain(`Today is ${day} in India`);
  expect(instructions).toContain(`Abstract submissions ${status}`);
  expect(instructions).toContain('without Markdown');
});

it('keeps unpublished eligibility provisional, states the PET dates and distinguishes meeting venue from hosts', async () => {
  Object.assign(EVENT_GATES, { abstractGuidelinesPublished: false });
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  const send = vi.fn().mockResolvedValue(new Response('{"output":[]}'));
  vi.stubGlobal('fetch', send);
  await request(undefined, { messages: [{ role: 'user', content: 'What are the eligibility rules?' }] });
  const instructions = JSON.parse(send.mock.calls[0][1].body).instructions as string;
  expect(instructions).toContain('dates and requirements await approval');
  expect(instructions).toContain('pending Scientific Committee approval');
  expect(instructions).not.toContain('Only paid delegates may submit');
  expect(instructions).toContain('12–15 October 2027 at Poovar Island Resort, Poovar');
  expect(instructions).toContain('Venue: Hotel Udayasamudra, Kovalam, Thiruvananthapuram, Keralam, India');
  expect(instructions).toContain('Hosts: KAPE & IAP TVM');
  expect(instructions).toContain('hosts are not the venue');
});

it('treats the abstract guidelines as a draft while the switch is as shipped, in typed chat and in calls', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  const send = vi.fn().mockImplementation(async () => new Response('{"output":[]}'));
  vi.stubGlobal('fetch', send);
  await request(undefined, { messages: [{ role: 'user', content: 'When is the abstract deadline?' }] });
  await request();
  const typed = JSON.parse(send.mock.calls[0][1].body).instructions as string;
  expect(typed).toContain('draft and pending Scientific Committee approval');
  expect(typed).not.toMatch(/guidelines are published|15 August|31 August|15 September|Anyone may submit/);
  expect(JSON.parse(send.mock.calls[1][1].body.get('session')).instructions).toBe(typed);
});

it('lets typed chat and calls say who made the website', async () => {
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  const send = vi.fn().mockImplementation(async () => new Response('{"output":[]}'));
  vi.stubGlobal('fetch', send);
  await request(undefined, { messages: [{ role: 'user', content: 'Who made this website?' }] });
  await request();
  const typed = JSON.parse(send.mock.calls[0][1].body).instructions as string;
  expect(typed).toContain('designed and built by Gothos Labs (www.gothoslabs.com, gothoslabs@gmail.com)');
  expect(typed).toContain('Mochi, a green owl');
  expect(JSON.parse(send.mock.calls[1][1].body.get('session')).instructions).toBe(typed);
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

it.each([
  ['2026-12-24T12:00:00+05:30', false, 'Thursday 24 December 2026', 'are not being accepted at the moment; dates and requirements await approval'],
  ['2027-03-01T00:00:00+05:30', true, 'Monday 1 March 2027', 'are open now'],
  ['2027-08-16T00:00:00+05:30', true, 'Monday 16 August 2027', 'have ended'],
])('uses request-time India date and gated submission status at %s', async (now, published, day, status) => {
  Object.assign(EVENT_GATES, { abstractGuidelinesPublished: published, abstractPortalOpen: true, abstractSubmissionsOpen: true });
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] });
  const send = vi.fn().mockResolvedValue(new Response('{"output":[]}'));
  vi.stubGlobal('fetch', send);
  await request(undefined, { messages: [{ role: 'user', content: 'Can I submit?' }] });
  const instructions = JSON.parse(send.mock.calls[0][1].body).instructions as string;
  expect(instructions.replaceAll(',', '')).toContain(`Today is ${day} in India`);
  expect(instructions).toContain(`Abstract submissions ${status}`);
  if (!published) {
    expect(instructions).toContain('pending Scientific Committee approval');
    expect(instructions).not.toContain('Anyone may submit');
  }
  expect(instructions).toContain('12–15 October 2027 at Poovar Island Resort, Poovar');
  expect(instructions).toContain('hosts are not the venue');
});

it.each([
  [{ code: 'project_spend_limit_exceeded' }, 429, 503],
  [{ code: 'organization_spend_limit_exceeded' }, 429, 503],
  [{ code: 'api_key_spend_limit_exceeded' }, 429, 503],
  [{ code: 'organization_usage_limit_exceeded' }, 429, 503],
  [{ code: 'credit_balance_exhausted' }, 429, 503],
  [{ code: 'credit_balance_exhausted', type: 'insufficient_quota' }, 429, 503],
  [{ code: null, type: 'insufficient_quota' }, 429, 503],
  [{ code: null, type: 'rate_limit_error' }, 429, 429],
  [null, 429, 429],
  [{ code: 'credit_balance_exhausted' }, 500, 502],
])('answers typed and voice questions alike when OpenAI refuses with %j and %i', async (error, status, expected) => {
  vi.stubEnv('OPENAI_API_KEY', 'test-only-token');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () =>
    new Response(error ? JSON.stringify({ error: { message: 'private detail', ...error } }) : 'busy', { status })));
  for (const body of [undefined, { messages: [{ role: 'user', content: 'Where is it?' }] }]) {
    const refused = await request(undefined, body);
    expect(refused.statusCode).toBe(expected);
    expect(refused.end).toHaveBeenCalledWith();
  }
  expect(log).toHaveBeenCalledTimes(expected === 503 ? 2 : 0);
  expect(JSON.stringify(log.mock.calls)).not.toContain('private detail');
  log.mockRestore();
});
