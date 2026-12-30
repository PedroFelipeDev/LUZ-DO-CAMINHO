import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../api/chat';

const SSE = 'data: {"candidates":[{"content":{"parts":[{"text":"oi"}]},"finishReason":"STOP"}]}\n\n';
let calls: { url: string; init: RequestInit }[];
let replies: Record<string, () => Response>;

const ask = (body: unknown, authorization = 'Bearer synthetic') =>
  POST(new Request('http://localhost/api/chat', { method: 'POST', headers: { authorization }, body: JSON.stringify(body) }));
const question = { messages: [{ role: 'user', text: 'O que é graça?' }] };
const calledGemini = () => calls.some((c) => c.url.includes('generativelanguage'));

beforeEach(() => {
  vi.stubEnv('SUPABASE_URL', 'https://fake.supabase.test');
  vi.stubEnv('SUPABASE_ANON_KEY', 'synthetic-anon');
  vi.stubEnv('GEMINI_API_KEY', 'synthetic-gemini');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  calls = [];
  replies = {
    '/auth/v1/user': () => Response.json({ id: 'a' }),
    consume_ai_request: () => Response.json('ok'),
    generativelanguage: () => new Response(SSE),
  };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Object.entries(replies).find(([k]) => url.includes(k))![1]();
  });
});

describe('POST /api/chat (LDC-001)', () => {
  it('streams a reply and keeps the key in the server request only', async () => {
    const response = await ask(question);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(SSE);
    expect(JSON.stringify([...response.headers])).not.toContain('synthetic-gemini');
    const gemini = calls.find((c) => c.url.includes('generativelanguage'))!;
    expect(gemini.url).not.toContain('synthetic-gemini');
    expect(new Headers(gemini.init.headers).get('x-goog-api-key')).toBe('synthetic-gemini');
  });

  it.each([
    ['no token', ''],
    ['not a bearer token', 'Basic abc'],
  ])('rejects %s before calling any service', async (_, authorization) => {
    expect((await ask(question, authorization)).status).toBe(401);
    expect(calls).toEqual([]);
  });

  it('rejects an invalid session', async () => {
    replies['/auth/v1/user'] = () => new Response('{}', { status: 401 });
    expect((await ask(question)).status).toBe(401);
    expect(calledGemini()).toBe(false);
  });

  it.each([
    ['daily_limit', 429, 'daily_limit'],
    ['slow_down', 429, 'slow_down'],
    ['app_limit', 503, 'app_limit'],
    ['sign_in_required', 503, 'unavailable'],
    [true, 503, 'unavailable'],
  ])('stops when the allowance answers %s', async (answer, status, error) => {
    replies.consume_ai_request = () => Response.json(answer);
    const response = await ask(question);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
    expect(calledGemini()).toBe(false);
  });

  it('refuses requests that another site makes in the browser (LDC-047)', async () => {
    const response = await POST(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { authorization: 'Bearer synthetic', 'sec-fetch-site': 'cross-site' },
      body: JSON.stringify(question),
    }));
    expect(response.status).toBe(403);
    expect(calls).toEqual([]);
  });

  it('reads the body only for a real session, and stops at the size limit (LDC-047)', async () => {
    let sent = 0;
    const endless = () => new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { authorization: 'Bearer synthetic' },
      body: new ReadableStream({ pull: (c) => { sent += 50_000; c.enqueue(new Uint8Array(50_000).fill(32)); } }, { highWaterMark: 0 }),
      duplex: 'half',
    } as RequestInit);
    replies['/auth/v1/user'] = () => new Response('{}', { status: 401 });
    expect((await POST(endless())).status).toBe(401);
    expect(sent).toBe(0);
    replies['/auth/v1/user'] = () => Response.json({ id: 'a' });
    expect((await POST(endless())).status).toBe(413);
    expect(sent).toBeLessThan(800_000);
    expect(calls.some((c) => c.url.includes('consume_ai_request'))).toBe(false);
  });

  it('limits the size, time and content of replies (LDC-047)', async () => {
    await ask(question);
    const { init } = calls.find((c) => c.url.includes('generativelanguage'))!;
    const body = JSON.parse(String(init.body));
    expect(body.generationConfig.maxOutputTokens).toBe(8192);
    expect(body.safetySettings).toHaveLength(4);
    expect(body.systemInstruction.parts[0].text).toContain('188');
    expect(calls.every((c) => c.init.signal)).toBe(true);
  });

  it('refuses to spend the key when the limit cannot be checked', async () => {
    replies.consume_ai_request = () => new Response('{}', { status: 404 });
    expect((await ask(question)).status).toBe(503);
    expect(calledGemini()).toBe(false);
  });

  it.each([
    ['nothing', null],
    ['an empty list', { messages: [] }],
    ['an unknown role', { messages: [{ role: 'system', text: 'x' }] }],
    ['a reply as the last turn', { messages: [{ role: 'model', text: 'x' }] }],
    ['an oversized question', { messages: [{ role: 'user', text: 'x'.repeat(4001) }] }],
    ['too many turns', { messages: Array(52).fill({ role: 'user', text: 'x' }) }],
  ])('rejects %s', async (_, body) => {
    expect((await ask(body)).status).toBe(400);
    expect(calledGemini()).toBe(false);
  });

  it('hides upstream error details', async () => {
    replies.generativelanguage = () => new Response('secret detail', { status: 500 });
    const response = await ask(question);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('secret');
  });
});
