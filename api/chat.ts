import { SYSTEM_INSTRUCTION } from './_lib/prompt.js';

/**
 * Streams a Gemini reply to a signed-in user.
 * The API key stays on the server; the allowances per minute, per day and for the whole app
 * are enforced in the database.
 */

const MAX_MESSAGES = 51;
const MAX_USER_CHARS = 4_000;
const MAX_TOTAL_CHARS = 100_000;
/** Enough for MAX_TOTAL_CHARS of accented text in JSON. */
const MAX_BODY_BYTES = 600_000;
/** Includes the tokens the model spends thinking. */
const MAX_OUTPUT_TOKENS = 8_192;
const SUPABASE_TIMEOUT_MS = 8_000;
/** Below maxDuration in vercel.json. */
const GEMINI_TIMEOUT_MS = 100_000;
const SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  // Less strict, so that somebody in crisis gets the guidance in the prompt instead of silence
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
];
const DEFAULT_MODEL = 'gemini-3-flash-preview';

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

const fail = (status: number, code: string) =>
  Response.json({ error: code }, { status, headers: { 'cache-control': 'no-store' } });

/** Reads the body as JSON, giving up as soon as it is larger than any valid request. */
const readJson = async (request: Request): Promise<{ tooLarge: boolean; body: unknown }> => {
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
    size += part.value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader!.cancel();
      return { tooLarge: true, body: null };
    }
    text += decoder.decode(part.value, { stream: true });
  }
  try {
    return { tooLarge: false, body: JSON.parse(text + decoder.decode()) };
  } catch {
    return { tooLarge: false, body: null };
  }
};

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

  // Browsers always send this header and pages cannot change it: other sites may not use the endpoint
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return fail(403, 'forbidden');

  const authorization = request.headers.get('authorization') ?? '';
  if (!/^Bearer \S+$/.test(authorization)) return fail(401, 'sign_in_required');

  const asUser = { apikey: anonKey, authorization, 'content-type': 'application/json' };
  try {
    const user = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: asUser,
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
    });
    if (user.status === 401 || user.status === 403) return fail(401, 'sign_in_required');
    if (!user.ok) return fail(503, 'unavailable');

    // Read only once the session is known to be real
    const { tooLarge, body } = await readJson(request);
    if (tooLarge) return fail(413, 'too_large');
    const turns = parseTurns(body);
    if (!turns) return fail(400, 'invalid_request');

    const quota = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_ai_request`, {
      method: 'POST',
      headers: asUser,
      body: '{}',
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
    });
    if (!quota.ok) {
      console.error('Quota check failed', quota.status);
      return fail(503, 'unavailable');
    }
    const allowance: unknown = await quota.json();
    if (allowance === 'slow_down' || allowance === 'daily_limit') return fail(429, allowance);
    if (allowance === 'app_limit') {
      console.error('Daily limit of the whole app reached');
      return fail(503, 'app_limit');
    }
    if (allowance !== 'ok') return fail(503, 'unavailable');

    const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      {
        method: 'POST',
        headers: { 'x-goog-api-key': geminiKey, 'content-type': 'application/json' },
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(GEMINI_TIMEOUT_MS)]),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
          safetySettings: SAFETY_SETTINGS,
          generationConfig: { temperature: 0.7, candidateCount: 1, maxOutputTokens: MAX_OUTPUT_TOKENS },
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
