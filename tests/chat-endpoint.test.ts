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
    consume_ai_quota: () => Response.json(true),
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

  it('enforces the daily limit', async () => {
    replies.consume_ai_quota = () => Response.json(false);
    expect((await ask(question)).status).toBe(429);
    expect(calledGemini()).toBe(false);
  });

  it('refuses to spend the key when the limit cannot be checked', async () => {
    replies.consume_ai_quota = () => new Response('{}', { status: 404 });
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
