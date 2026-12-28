import { SYSTEM_INSTRUCTION } from './_lib/prompt.js';

/**
 * Streams a Gemini reply to a signed-in user.
 * The API key stays on the server; each user has a daily allowance enforced in the database.
 */

const MAX_MESSAGES = 51;
const MAX_USER_CHARS = 4_000;
const MAX_TOTAL_CHARS = 100_000;
const DEFAULT_MODEL = 'gemini-3-flash-preview';

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

const fail = (status: number, code: string) =>
  Response.json({ error: code }, { status, headers: { 'cache-control': 'no-store' } });

const parseTurns = (body: unknown): ChatTurn[] | null => {
  const messages = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) return null;
  let total = 0;
  for (const m of messages) {
    if ((m?.role !== 'user' && m?.role !== 'model') || typeof m.text !== 'string' || !m.text.trim()) return null;
    if (m.role === 'user' && m.text.length > MAX_USER_CHARS) return null;
    total += m.text.length;
  }
  if (total > MAX_TOTAL_CHARS || messages[messages.length - 1].role !== 'user') return null;
  return messages.map(({ role, text }) => ({ role, text }));
};

export async function POST(request: Request): Promise<Response> {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!supabaseUrl || !anonKey || !geminiKey) {
    console.error('Chat endpoint is missing environment variables');
    return fail(503, 'not_configured');
  }

  const authorization = request.headers.get('authorization') ?? '';
  if (!/^Bearer \S+$/.test(authorization)) return fail(401, 'sign_in_required');

  const turns = parseTurns(await request.json().catch(() => null));
  if (!turns) return fail(400, 'invalid_request');

  const asUser = { apikey: anonKey, authorization, 'content-type': 'application/json' };
  try {
    const user = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: asUser });
    if (user.status === 401 || user.status === 403) return fail(401, 'sign_in_required');
    if (!user.ok) return fail(503, 'unavailable');

    const quota = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_quota`, {
      method: 'POST',
      headers: asUser,
      body: '{}',
    });
    if (!quota.ok) {
      console.error('Quota check failed', quota.status);
      return fail(503, 'unavailable');
    }
    if ((await quota.json()) !== true) return fail(429, 'daily_limit');

    const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      {
        method: 'POST',
        headers: { 'x-goog-api-key': geminiKey, 'content-type': 'application/json' },
        signal: request.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
          generationConfig: { temperature: 0.7, candidateCount: 1 },
        }),
      },
    );
    if (!upstream.ok || !upstream.body) {
      console.error('Gemini request failed', upstream.status);
      return fail(502, 'ai_unavailable');
    }
    return new Response(upstream.body, {
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (error) {
    console.error('Chat endpoint failed', error instanceof Error ? error.name : 'unknown');
    return fail(502, 'ai_unavailable');
  }
}
